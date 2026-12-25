---
title: Ch 2 · Async, threads and memory
track: .NET & Azure
date: 2026-12-12
summary: How ParcelPath's tracking API went from a 14-second p99 at lunch time on 1 December to a steady time under 300 ms. It covers the thread pool and how it adds threads, sync-over-async starvation and how to prove it with dotnet-counters, dotnet-stack and dotnet-trace, the async state machine, Task vs ValueTask, ConfigureAwait in ASP.NET Core, cancellation, timeouts and time budgets, bounded channels and backpressure, Span, Memory and ArrayPool, Workstation, Server and DATAS garbage collection, and what .NET reads from a container's CPU and memory limits on Azure Container Apps.
---

Fourteen seconds for one parcel, and the CPU is bored: 18%. Nothing has crashed, the database is healthy, and still the phones ring. How can a server be so slow while it does almost nothing? After this chapter, you can find the reason on your own servers, repair it, and let the build stop it next time.

## Learning objectives

After reading this page, you'll be able to:

- Explain why sync-over-async starves the thread pool
- Find starvation with `dotnet-counters`, `dotnet-stack` and `dotnet-trace`
- Choose between `Task` and `ValueTask`
- Fix slow calls with budgets, timeouts and bounded channels
- Explain what .NET reads from a container's CPU and memory limits

## In short

A .NET web server is like a small kitchen with a few cooks. The **thread pool** (a shared set of worker threads) is the cooks. Every request is a ticket that a cook must pick up. So is every piece of code that runs after an `await`.

If a cook stands at the oven waiting for one dish, that cook cannot take another ticket. When every cook is waiting, the tickets pile up. These include the tickets that would finish the dishes the cooks are waiting for.

That is **thread pool starvation**. Its most common cause is **sync-over-async** (`.Result`, `.Wait()`, `GetAwaiter().GetResult()` on a task: stopping a thread until async work ends).

The parts, from code to container:

1. **The thread pool** starts with as many worker threads as the number of processors that the process sees. Above that minimum, it adds threads slowly. Learn's starvation tutorial shows a quick rise to 2–3 times the core count, then **1–2 threads a second**. A pool that must grow from 1 to 130 threads takes minutes, while requests wait.
2. **`async`/`await`** turns a method into a state machine (code that remembers where it stopped). At an `await` on unfinished work, the method gives its thread back to the pool. Later it continues on any free thread. One thread can serve hundreds of requests that are waiting on the network.
3. **`Task` vs `ValueTask`**: return `Task` by default. Use `ValueTask` on busy paths that usually finish without waiting, and await it only once.
4. **`ConfigureAwait(false)`** matters in libraries that may run under a UI or classic ASP.NET context. ASP.NET Core has no synchronisation context, so in app code it changes nothing.
5. **Cancellation** only works if the code cooperates. Pass the `CancellationToken` everywhere. Give each call to another service a **budget** (time limit). Let the request timeout middleware cancel the whole request.
6. **Bounded channels** give queues inside the process a size limit. So a burst slows down the senders (**backpressure**) and does not use up memory.
7. **`Span<T>`, `Memory<T>` and `ArrayPool<T>`** reduce memory allocations on busy paths. A span cannot continue across an `await`. A pooled array must be returned once, and cleared if it held personal data.
8. **The GC** (garbage collector): ASP.NET Core uses **Server GC** by default. Since **.NET 9**, Server GC turns on **DATAS**. DATAS starts with one heap and sizes the heap to the data the app is using. .NET 8 services only get DATAS if they turn it on.
9. **Containers**: .NET reads the CPU limit (rounded up) for `Environment.ProcessorCount`, which sets the size of the thread pool. It reads the memory limit, which sets the GC **heap hard limit to 75%** by default. A 0.5 vCPU replica sees **one processor and starts with one worker thread**.

ParcelPath's result after this chapter:

- The tracking API is async all the way from the endpoint to the network.
- Every call to another service has a budget.
- If the delivery window is slow, the page shows less, and nothing blocks.
- Replicas are big enough for the runtime to see at least two processors.
- An alert fires when the thread pool queue stays above zero.

In the load test at the peak-week rate (about 2,500 lookups a second) with a slow fake carrier, p99 stayed at **240 ms**. The target is **300 ms** (illustrative).

## Words you need

| Word | Simple meaning |
|---|---|
| Thread | A worker that runs code |
| Thread pool | A shared set of threads that .NET reuses |
| Starvation | All threads are busy waiting, so new work cannot start |
| Blocking | Holding a thread while it does nothing but wait |
| `await` | Wait without holding a thread |
| Continuation | The rest of a method that runs after the wait |
| Token | A `CancellationToken`: the signal to stop |
| Budget | The most time one call may take |
| Replica | One running copy of a service |
| GC | Garbage collector: it frees memory that is no longer used |
| Heap | The memory area where objects live |
| Allocation | Taking new memory for an object |
| Backpressure | Telling the sender to slow down |
| p99 | 99 out of 100 requests are faster than this time |
| Dump | A copy of a process's memory, saved to a file |

## The 14-second Tuesday

This story starts with one small change. It shows how that change made the tracking API very slow at lunch time.

### Tuesday 1 December, morning: a one-line improvement

At 12:10 on your first day, a graph on Kavita's second screen showed a number that nobody at ParcelPath had seen before: **14 seconds** for one parcel lookup. The CPU graph next to it was almost flat.

Two hours earlier, the change that caused it looked like the smallest and most helpful change of the week.

You joined ParcelPath on Tuesday 1 December, two weeks before peak week. **Vikram**, the CTO, gave you the tour in one sentence. "Peak starts on the 15th, and `tracking-api` is the page that the whole country refreshes." [The ParcelPath story](#net-story) tells the full first week. This chapter studies its first incident in detail.

`tracking-api` is an ASP.NET Core minimal API on **.NET 10**, running on Azure Container Apps. Retailers use it in their "where is my parcel?" pages, and mobile apps call it after every push notification. At the highest point of peak, it answers about **9 million lookups an hour** (illustrative), about **2,500 a second**. Its p99 target is **300 ms**.

That morning, a change by **Neha**, a developer in her first year, went live. **Divya** had asked for the carrier's **estimated delivery window** on the tracking page.

- `tracking-api` builds each response with a chain of `ITrackingEnricher` classes (each adds some data).
- The interface was written six years ago and is synchronous: `void Enrich(TrackingView view)`.
- The delivery window comes from a `DeliveryWindowProvider` in the shared `ParcelPath.Common` library.
- It calls the carriers' ETA (arrival time) APIs through an async client.

Inside a synchronous chain, Neha connected the two in the way that thousands of developers have:

```csharp
// What shipped, in ParcelPath.Common: shape only
public DeliveryWindow? GetWindow(Parcel parcel)
{
    // Blocks a thread-pool thread until the carrier answers
    var eta = _carrierEta
        .GetEtaAsync(parcel.CarrierCode, parcel.TrackingNumber)
        .GetAwaiter().GetResult();

    return eta is null ? null : DeliveryWindow.From(eta);
}
```

Everything around her said yes:

- **The review** passed. A senior engineer approved it.
- **Thirty-one unit tests** passed. The carrier client in those tests was a mock that returned an already finished task, so `.GetAwaiter().GetResult()` never waited.
- **The pipeline** had no load test and no approval gate. At **10:40** the new revision of `tracking-api` took all the traffic.

### Tuesday 12:10: fourteen seconds

Lunch time is a daily peak for tracking: people check their parcels on their phones. By 11:55, traffic was rising towards about **4 million lookups an hour**, about **1,100 a second** (illustrative), across the **12 replicas** of `tracking-api`.

Some delivery windows were not in the cache yet. Each of those lookups now held a pool thread while it waited for a carrier.

```mermaid
flowchart LR
  R["Retailer pages<br/>and mobile apps"] --> FD["Azure Front Door"]
  FD --> CA["Azure Container Apps<br/>tracking-api, .NET 10"]
  subgraph REP["Inside one replica, 0.5 vCPU and 1 Gi"]
    TP["Thread pool<br/>starts with 1 worker"]
    EN["DeliveryWindowProvider<br/>GetResult on the ETA call"]
  end
  CA --> TP
  TP --> EN
  EN -->|"holds the worker"| TP
  CA --> RD["Azure Cache for Redis<br/>tracking snapshots"]
  CA --> SQL["Azure SQL Database<br/>parcel history"]
  EN --> CX["Carrier ETA APIs<br/>external"]
```

*Every lookup that needed a delivery window kept a pool thread until the carrier answered. Each replica started with only one.*

```mermaid
timeline
  title Tuesday 1 December, the 14-second lunchtime
  section Morning
    10.40 : New tracking-api revision takes all traffic
  section 11.55 to 12.12
    11.55 : Lunch traffic rises, p99 passes 2 s
    12.10 : p99 reaches 14 s, CPU 18 percent
    12.12 : Container Apps scales from 12 to 30 replicas
  section 12.14 to 12.38
    12.14 : First retailer calls Divya
    12.20 : Kavita runs dotnet-counters on one replica
    12.27 : Thread pool queue in the thousands
    12.31 : Manoj moves traffic to the previous revision
    12.38 : p99 back under 300 ms
```

**Kavita**, the staff engineer who owns `tracking-api`, was on call. You sat next to her on your first day. The strange part was that the dashboards were green except for latency:

- **p99 rose in steps**, not in a smooth line: about 2 s, then 6 s, then 14 s.
- **CPU sat at 18%.** Nothing was busy.
- **Azure SQL and Redis were healthy.** Their call times in Application Insights did not change.
- **The carrier ETA calls** took a few hundred milliseconds, 240 ms for a typical lookup. That is nowhere near 14 seconds.
- **Scaling out did not help at all.** The rule based on HTTP requests increased `tracking-api` from 12 replicas to its maximum of **30**. Each new replica downloaded a large image, started, and starved within seconds. The readiness probes (health checks) used the same starved pool, so they timed out. The restarted replicas began again with one worker thread.

At 12:20 Kavita opened a console on one replica and ran `dotnet-counters`. By 12:27, two numbers showed the cause: the thread pool queue was in the thousands, and the thread count was rising by a few every second.

The deployment history showed only one change since the morning. At **12:31**, **Manoj**, the platform lead, moved all traffic to the previous revision. By 12:38 p99 was back under 300 ms.

### Tuesday afternoon: proving it

Knowing the cause is not the same as understanding it. That afternoon, you and Kavita decided to measure how it happened, so you could test the fix against it.

**Deepak**, the test and quality lead, recreated lunch time in the load-test environment. He used one replica with **0.5 vCPU and 1 Gi**. It got its share of the 11:55 traffic. A fake carrier answered in 240 ms, with some slower answers.

Manoj ran the same image on his machine with `--cpus=0.5 --memory=1g` and connected the diagnostic tools through a shared diagnostic port. Within two minutes, `dotnet-counters` showed the same thing Kavita had seen:

```text
[System.Runtime]  replica at 0.5 vCPU, 3 min into burst
dotnet.process.cpu.count ({cpu})                    1
dotnet.thread_pool.thread.count ({thread})         41
dotnet.thread_pool.queue.length ({work_item})   3,870
dotnet.thread_pool.work_item.count ({work_item})
                                     (rising slowly)
dotnet.monitor.lock_contentions ({contention})     12
dotnet.gc.pause.time (s)                         0.31
```

*Illustrative values from the repeat test. One processor, 41 threads after three minutes, and almost 4,000 work items waiting.*

- **`dotnet.process.cpu.count` was 1.** A 0.5 vCPU limit is rounded up to one processor, so the pool's minimum was **one worker thread**.
- **The thread count rose by one or two a second.** This is the documented behaviour during starvation.
- **The queue held thousands of items**, while the number of finished items hardly moved.
- **Lock contention (threads waiting for locks) and GC pauses were low.** So the cause was not locks and not the GC.

Then `dotnet-stack report` (which lists what each thread is doing) showed dozens of threads at the same place: `ManualResetEventSlim.Wait`, `Task.InternalWaitCore`, `Task<T>.GetResultCore`, `DeliveryWindowProvider.GetWindow`. A search of `ParcelPath.Common` found forty more `.GetAwaiter().GetResult()` calls that could cause the same problem.

The maths matched lunch time.

- Before scaling out, each of the 12 replicas took about **90 requests a second** (illustrative).
- Carrier calls took about 240 ms.
- So a replica needed about **90 × 0.24 ≈ 22 threads** just to keep up, and more when the slow carrier answers got slower.
- It started with one. After the first few, it added one or two a second, while the queue grew.

Every new or restarted replica started again with one thread. That is why scaling out did not help, even though each replica then got less load.

> **Aha!** CPU was low *because* the problem was waiting, not working. A thread blocked in `GetResult()` costs nothing on the CPU graph and everything on the latency graph. "p99 up, CPU down" is the typical sign of starvation.

### What the review found

The review on Wednesday was blameless (it did not blame a person), and Kavita said so at the start. Neha had written exactly the code that the interface pushed her to write. The findings were about the system:

1. **A synchronous interface over async I/O.** `ITrackingEnricher` forced every enricher to block. Two older enrichers already did the same with Redis calls. Those calls were just fast enough to hide it.
2. **Replicas too small for the runtime.** At 0.5 vCPU, .NET sees one processor. That means one starting worker thread, and Workstation GC instead of Server GC, because the GC sees one CPU. Nobody chose this. It was the template's default.
3. **Tests that could not fail.** Mocks returned finished tasks, so blocking never blocked. And the pipeline had no load test at all.
4. **No signal for the real problem.** The service exported HTTP numbers but not the length of the thread pool queue.
5. **Probes used the same starved pool.** Each restart reset a replica to one thread. So a slow lunch time went up and down like the teeth of a saw.
6. **No check in the build.** No analyser reported `.GetAwaiter().GetResult()` in request code, and the shared library had forty more.

**Sanjay**, the security engineer, added a seventh. The team's first idea on Tuesday afternoon was to take full memory dumps from production. Those dumps would contain customer names and addresses. Dumps are personal data. (The rules for this are in [Governing production dumps after a root debug container](#sa-m20/h-q981-governing-production-dumps-after-a-root-debug-container).)

This is the plan you agreed with Vikram and Kavita before peak week:

- **Async all the way**: `ITrackingEnricher` becomes `ValueTask EnrichAsync(TrackingView, CancellationToken)`.
- **Time limits, not hopes**: an 800 ms request timeout, and a 250 ms budget for the delivery window. After that, the page shows "delivery window updating".
- **Refuse load that you cannot serve**: a concurrency limiter (limit on requests at once) that returns 503 quickly instead of making requests wait for 14 seconds.
- **Replicas the runtime can use**: 2 vCPU and 4 Gi instead of 0.5 vCPU and 1 Gi, with the same range of 12 to 30 replicas.
- **Measure what matters**: export the `System.Runtime` meter (runtime numbers) and alert on the thread pool queue.
- **Protect the build**: analysers that find sync-over-async and cancellation tokens that are not passed on.
- **Test the real shape**: a load test with traffic bursts and a slow fake carrier, run in the pipeline before every release in December.

Neha asked to own the last two. By January, she had turned on the analyser rules in every ParcelPath repository and had written the tracking API's first load-test gate.

## How it works under the hood

You start with the thread pool, the shared set of workers. Then you learn async, cancellation, memory and the garbage collector.

> [!TIP]
> If p99 is up and CPU is low, check the thread pool queue first.

### The kitchen: threads, the pool and the queue

Think of each replica as a kitchen.

- **Threads are cooks.** Creating one is slow, and each one uses memory for its stack. So you do not hire a new cook for every ticket.
- **The thread pool is the team of cooks.** It keeps a set of cooks and gives them tickets.
- **Work items are tickets.** A new request is a ticket. So is "continue this method now, because the HTTP response has arrived".
- **The queue is the rail where tickets wait.** The pool has a global queue. Each worker also has a local queue, and other workers can take work from it.

On Linux, a few special threads watch the network connections. When data arrives, they do not run your code. They put a ticket on the rail that says "continue the method that was waiting for this connection". A worker thread must pick it up.

That last detail is the whole trap. A worker blocked in `.Result` is waiting for a task. That task can only finish when *another* worker picks up the "continue" ticket. If every worker is blocked in the same way, those tickets wait behind new requests. Nothing finishes until the pool adds more threads.

The comparison is not perfect. A real cook at the oven would see the ticket for their own dish and pick it up. A blocked thread cannot. It is not looking at the rail at all. It is stuck inside `.Result` until someone else finishes the job for it.

```mermaid
sequenceDiagram
  participant K as Kestrel
  participant Q as Pool queue
  participant W as Pool worker
  participant IO as Socket thread
  participant C as Carrier ETA API
  K->>Q: Ticket for a new request
  Q->>W: Worker takes the request
  W->>C: Send GET eta
  W->>W: .Result blocks this worker
  C-->>IO: Response bytes arrive
  IO->>Q: Ticket to resume the HTTP call
  Note over Q: Every worker is blocked in .Result
  Note over Q: The resume ticket waits behind new requests
  Q-->>W: Runs only when a new thread is injected
  W-->>K: Response, seconds later
```

*The response arrived in 240 ms. The code that needed it waited for a free cook.*

> **Boundary check:** the kitchen explains problems with *waiting*. It does not describe a kitchen where every cook is really busy cutting food (the CPU is full). There, more threads make things worse. The fix is less work per request or more CPU, and the CPU graph is at 100%, not 18%.

**Edge cases and exceptions:**

- **Timers need cooks too.** Timer callbacks, finished `Task.Delay` calls and `CancelAfter` all run on pool threads. During starvation, a 250 ms budget fires late, because the ticket that cancels it waits on the same rail. Budgets limit normal slowness. They cannot save a starved pool.
- **Probes wait like everything else.** A readiness or liveness request (health check) is just another ticket. On a starved replica it times out, the platform restarts the container, and the new process starts again with the smallest pool. That caused the saw-tooth pattern on 1 December.
- **One blocking call is enough.** The whole service does not need to be written badly. One synchronous wait on a path that most requests use, multiplied by traffic, can empty the pool.

### How the pool adds threads

**In plain English:** the pool keeps a small number of threads ready and adds more only slowly. This is because extra threads use memory and CPU time even when they do nothing. This is a good thing until something blocks.

**An everyday comparison:** an agency sends extra cooks one at a time, about one second apart, however long the queue at the door is. That is sensible on a normal evening. On a night when every cook is stuck waiting, the queue grows much faster than the agency sends help.

The comparison is not perfect: the agency has a fast lane. When it sees a cook blocked while waiting for a task, it sends the first few extra cooks at once. Only after that does the delay start.

The pool's rules, from Learn's threading configuration and starvation tutorial:

- **The minimum is the processor count.** Below the minimum, the pool creates threads when needed, with no delay. `Environment.ProcessorCount` is the number of processors the process may use. It is the server's cores, reduced by CPU affinity (which cores it may use). It is also reduced by a CPU limit **rounded up**. A 0.5 vCPU replica sees 1. A 2 vCPU replica sees 2.
- **Above the minimum it is slow on purpose.** Starvation detection adds threads slowly. Learn's tutorial shows the count rising quickly to 2–3 times the core count, then by **1–2 threads a second**.
- **Hill climbing** adjusts the thread count for the most work done when the pool is not starving. It moves the count up and down a little and keeps the changes that help.
- **The blocking rule** (since .NET 6) adds threads faster when a worker blocks while waiting for a task, which is exactly the sync-over-async case. It adds threads with no delay up to a multiple of the processor count above the minimum. Then it adds a growing delay for each thread, up to `MaxDelayMs`.
- **Low memory makes adding threads even slower**, unless you set `System.Threading.ThreadPool.Blocking.IgnoreMemoryUsage`.

```mermaid
flowchart TD
  A["Ticket queued"] --> B{"Idle worker?"}
  B -->|"Yes"| C["Runs at once"]
  B -->|"No"| D{"Below MinThreads?"}
  D -->|"Yes"| E["New thread at once"]
  D -->|"No"| F{"Worker blocked<br/>in a task wait?"}
  F -->|"Yes"| G["Blocking heuristic:<br/>fast up to a factor of cores,<br/>then a growing delay"]
  F -->|"No"| H["Starvation detection:<br/>about 1 to 2 threads a second"]
  G --> I["High memory use<br/>slows injection more"]
  H --> I
```

*The pool is designed for short CPU work, not for holding waiting threads. Anything that blocks pays the delay for new threads.*

"Why so slowly?" Neha asked. "If all the cooks are stuck, send a hundred new ones!"

"And where do they all stand?" Kavita asked. Threads are not free. Each one needs a stack (8 MB reserved by default on Linux, used only as needed).

More threads mean more switching between them, and one more stack for the GC to check. A pool that added threads at once would turn every blocking bug into a memory bug.

> **Boundary check:** adding threads is a safety net for blocking that happens now and then. It is not a plan for capacity. It recovers in seconds to minutes, but a lunch-time burst arrives in seconds. If your design needs the pool to grow to handle normal traffic, the design is blocking.

**Edge cases and exceptions:**

- **No CPU limit means a very large minimum.** On AKS with a CPU request but no limit, .NET sees every core on the node. A 64-core node gives a pool minimum of 64 and, with classic Server GC, up to 64 heaps. Set a limit, or `DOTNET_PROCESSOR_COUNT`, so the runtime plans for the CPU that the pod really gets.
- **Part limits are rounded up.** A 1.5 vCPU limit gives `ProcessorCount` 2. The runtime plans for two processors, but the limit gives one and a half. So under heavy CPU load you see throttling (the platform slows the app) instead of idle time. That is usually fine. Just know which number the dashboards show.
- **The minimum applies to each process.** `MinThreads` of 16 on 30 replicas means stacks for 480 threads across all replicas. That is one reason why ParcelPath set a date to remove the peak-week minimum.

These are the settings, all on Learn's threading configuration page:

| Setting | Where | What it does |
|---|---|---|
| `System.Threading.ThreadPool.MinThreads` | runtimeconfig, or MSBuild `ThreadPoolMinThreads` | Raises the minimum. `DOTNET_ThreadPool_ForceMinWorkerThreads` (hex) is the environment variable, from .NET 10 |
| `System.Threading.ThreadPool.MaxThreads` | runtimeconfig, or MSBuild `ThreadPoolMaxThreads` | Limits the pool size. Rarely useful. A limit can deadlock (permanently freeze) blocking code |
| `...Blocking.ThreadsToAddWithoutDelay_ProcCountFactor` | runtimeconfig | How many threads above the minimum the blocking rule adds at once |
| `...Blocking.DelayStepMs`, `...MaxDelayMs` | runtimeconfig | The growing delay after that |
| `System.Threading.DefaultStackSize` | runtimeconfig, .NET 10 | Stack size for threads the runtime creates |

> **Watch out!** Raising `MinThreads` hides the problem. It does not fix it. It gives you more threads to block, and costs memory, thread switching and GC work. ParcelPath set a minimum of 16 for peak week only, *after* the code was fixed, with a dated ticket to remove it. Some teams set it to 500 and do not fix the code. That is how they end up with 900 threads and an OOMKill (the container is stopped for using too much memory).

### When more threads stop helping

A processor core runs one thread at a time. So the useful number of threads depends on **what the threads do**.

Think of a kitchen with four cookers. Eight cooks can work if some are waiting for water to boil. Forty cooks who all need a cooker just get in each other's way.

| The work | What limits it | What helps |
|---|---|---|
| Mostly waiting (database, HTTP) | Connections and the other system | `async`, plus a limit on calls at once |
| Mostly calculating (images, compression) | The number of cores | About as many workers as cores, then more machines |
| All on one main thread | One core | Move the heavy work off that thread, or run more copies |

**Too many threads.** When all cores are busy, an extra thread adds no work. The processor spends time switching between threads, and each thread needs memory. Total output can even fall.

**One single thread.** Some runtimes, such as Node.js, run your code on one main thread. In a .NET service you get the same effect with one consumer loop or one lock that everything needs. On a machine with four cores, one full core shows as only **25% CPU**. The graph looks calm while requests queue.

So don't trust the average. Look at CPU per core or per thread, at queue length and at waiting time.

**What to do first:** ask whether the work waits or calculates. Then change one number, run the same load test, and compare **items finished per second**, not the number of threads. For CPU work in .NET, start near `Environment.ProcessorCount`, which follows the container's CPU limit.

### Sync-over-async, and its cousins

**In plain English:** sync-over-async means you call something that could wait without a thread, and then you force a thread to sit and wait for it anyway.

**An everyday comparison:** you phone a bank and they offer "we will call you back in ten minutes". You refuse and stay on hold. The comparison is not perfect: when you stay on hold, only you are stuck. A blocked pool thread is a shared cook, so every customer behind you waits too.

Sync-over-async is any synchronous wait for async work that has not finished:

- `task.Result`, `task.Wait()`, `task.GetAwaiter().GetResult()`, `Task.WaitAll(...)`.
- A synchronous wrapper inside a library, such as a `Get()` method that calls `GetAsync().Result`. You get the problem without seeing it ([One SDK that deadlocks on Framework and starves on Core](#sa-m09/h-q403-one-sdk-that-deadlocks-on-framework-and-starves-on-core)).
- `Task.Run(() => SomethingSync()).Result`: this moves the blocking to a different pool thread and costs a second thread too ([Task.Run and 2,000 threads for a sync MES port](#sa-m09/h-q407-task-run-and-2-000-threads-for-a-sync-mes-port)).
- A lazy initialiser (set up on first use) that makes the first caller block on a network call, such as getting a token. See [Lazy token fetch stalls new App Service instances](#sa-m09/h-q402-lazy-token-fetch-stalls-new-app-service-instances).

Some related problems block a pool thread on something other than a task:

- **Synchronous I/O**: `Stream.Read`, `File.ReadAllText`, a synchronous ADO.NET call, or `Console.WriteLine` when the console logger's queue is full ([Threads blocked on console logging after a log agent swap](#sa-m20/h-q984-threads-blocked-on-console-logging-after-a-log-agent-swap)).
- **Locks held during slow work**, and `SemaphoreSlim.Wait()` instead of `WaitAsync()`.
- **`Thread.Sleep`** in request code.

On .NET Framework with classic ASP.NET or a UI, sync-over-async can **deadlock** (freeze for ever), because the continuation needs the one thread that is blocked. ASP.NET Core has no such context, so it does not deadlock. It starves instead. That is slower to notice and harder to prove.

An example: the same delivery-window call written in three ways, with 90 requests a second on the replica and a 240 ms carrier call (illustrative).

| How it's written | Pool threads held while the carrier answers | Threads needed at 90 req/s |
|---|---|---|
| `GetEtaAsync(...).GetAwaiter().GetResult()` | One, for the full 240 ms | About 22 |
| `Task.Run(() => GetEtaAsync(...)).Result` | Still one blocked caller, plus a jump through another pool thread to start the call | At least 22, plus the extra jumps |
| `await GetEtaAsync(...)` | None while waiting | Under one busy thread |

**Edge cases and exceptions:**

- **Constructors cannot be async.** That is the most common hiding place for `.Result`: a constructor that gets a token or fills a cache. Move the work to an async factory method, or to a hosted service's `StartAsync`.
- **Synchronous `Dispose` over async work.** A `Dispose` that calls `FlushAsync().Wait()` blocks a pool thread every time. Use `IAsyncDisposable` and `await using`.
- **Other companies' SDKs with sync and async versions.** If a client is async inside, calling its synchronous method is sync-over-async that you did not write. Prefer the async method, and check the SDK's docs to see which one is the real one.

> **Mini-challenge:** `carrier-gateway` has this code, written years ago to get a token for one carrier's API. It works perfectly on a warm (already running) replica. What happens on six new replicas at lunch time? What else goes wrong if the token server is down for a minute?
>
> ```csharp
> public sealed class CarrierTokenProvider(ITokenClient client)
> {
>     private readonly Lazy<string> _token =
>         new(() => client.GetTokenAsync().Result);   // shape only
>     public string Token => _token.Value;
> }
> ```
>
> <details><summary>Answer</summary>
>
> On a new replica, the first request blocks a pool thread in `.Result` while it gets the token. Every other request that needs the token blocks on the `Lazy<T>` lock behind it. That is a pile of blocked threads on a pool that starts small: the same shape as 1 December, but at start-up. Even worse, by default `Lazy<T>` remembers an exception from its factory. If the token server is down for that minute, the replica remembers the failure for its whole life, and every call fails until it restarts. Fix: get tokens asynchronously, with caching and refresh (the Azure SDK credential types do this for Entra ID tokens). Or get the token in a hosted service's `StartAsync` and keep it in an object that can be refreshed.
>
> </details>

### async and await: the state machine

**In plain English:** an `async` method can pause in the middle, give its thread back, and later continue from the same place, maybe on a different thread.

**An everyday comparison:** a bookmark. You stop reading at the end of a chapter, put the book down and do something else. Later, anyone in the house can pick up the book at the bookmark and continue.

The comparison is not perfect: a bookmark is free. The first time a method really pauses, its state is copied to the heap, which costs a small memory allocation.

When you write an `async` method, the C# compiler rewrites it as a **state machine**. This is a struct with a `MoveNext()` method and fields for your local variables. It also has a number that remembers which `await` it reached.

This is what happens at an `await`:

1. The method calls `GetAwaiter()` on the awaited task and checks **`IsCompleted`**.
2. **If it is already finished** (a cache hit, data already in a buffer), the method just continues. No thread switch and no allocation.
3. **If it is not**, the state machine saves its state, registers `MoveNext` as the continuation (what to run next) and **returns**. The thread goes back to the pool. At the first real pause, the state machine is copied to the heap, so it can live longer than the method call.
4. **When the awaited work finishes**, the continuation is put in the pool's queue. Any free worker calls `MoveNext()`, which jumps to the saved place and continues.
5. The **`ExecutionContext`** (background information) travels across the pause, so `AsyncLocal<T>` values (trace information, the current activity) are still there. `[ThreadStatic]` values are not, because you may be on a different thread ([ThreadStatic tenant leaks across awaits](#sa-m09/h-q416-threadstatic-tenant-leaks-across-awaits)).

```mermaid
stateDiagram-v2
  [*] --> Running: caller invokes GetEtaAsync
  Running --> CheckAwaiter: reaches an await
  CheckAwaiter --> Running: already complete, carry on
  CheckAwaiter --> Suspended: not complete, thread returns to pool
  Suspended --> Queued: awaited work completes
  Queued --> Running: any free worker calls MoveNext
  Running --> Completed: return sets the result
  Running --> Faulted: exception stored in the task
  Completed --> [*]
  Faulted --> [*]
```

*While the method is Suspended, it holds no thread at all. That is the whole point.*

So the async version of the delivery-window enricher needs a thread only briefly. It needs it for the microseconds of CPU work before and after the call. Carrier calls take 240 ms and there are 90 requests a second. The replica needs about **90 × 0.003 s of CPU ≈ 0.3 of a core** (illustrative), not 22 blocked threads.

That stays true when the carrier slows to several seconds.

Two results of this matter for design:

- **Exceptions are stored in the task.** After its first `await`, an `async` method never throws directly to its caller. The exception appears when someone awaits the task. If nobody awaits the task, the exception is lost ([Fire-and-forget audit writes that vanish silently](#sa-m09/h-q415-fire-and-forget-audit-writes-that-vanish-silently)).
- **`async void`** has no task to hold the exception, so a failure crashes the process. Use it only for event handlers.

> **Boundary check:** `async` makes waiting cheap. It does not make CPU work faster, and it does not make code thread-safe. Two operations that you start in parallel can run on two threads at once. So shared state still needs a lock, or better, no sharing.

**Edge cases and exceptions:**

- **Returning a task without awaiting it changes `using`.** `using var client = ...; return client.GetAsync(url);` disposes (closes) the client before the call finishes. If a method has a `using`, a `try` or a lock, keep the `async` and the `await`.
- **The code before the first `await` runs on the caller's thread.** Heavy CPU work there runs synchronously. This is how start-up used to be blocked in `BackgroundService` before .NET 10.
- **`AsyncLocal<T>` values go down, not back up.** A value set inside an awaited method is not visible to the caller afterwards. Set context (such as the current retailer) before you call, not inside the called method.

> **Interview tip:** if asked "does `await` create a thread?", say no. It *frees* one. The work that the `await` waits for (a network connection, a timer) needs no thread while it is pending. A thread is used again only to run the continuation.

**Runtime Async** shipped with **.NET 11** (GA on 10 November 2026, an STS release with C# 15). The runtime itself now understands async methods, and does not depend only on the state machine that the compiler creates.

This promises clearer stack traces and cheaper pauses. It changes the cost of `await`, not the rules in this chapter. ParcelPath stays on .NET 10 LTS through peak.

Check the current docs to see how a project turns it on before you depend on it.

### ConfigureAwait in ASP.NET Core

**In plain English:** `ConfigureAwait(false)` says "when this finishes, continue wherever is convenient". It only matters when there is an *inconvenient* place to return to, and ASP.NET Core has no such place.

**An everyday comparison:** after lunch you return to your own desk, or you use any free desk. In an office where nobody has a fixed desk, "please return me to my own desk" means nothing.

The comparison is not perfect: libraries do not know which office they will be used in, so they still ask for "any desk", to be safe.

A **synchronisation context** decides where a continuation runs. A WPF or WinForms app has one that sends continuations back to the UI (screen) thread. Classic ASP.NET on .NET Framework had one for each request. `ConfigureAwait(false)` says "I do not need to return to the context. Run my continuation anywhere."

**ASP.NET Core has no synchronisation context.** Continuations already run on any pool thread. So:

- **In application code** (endpoints, services, hosted services), `ConfigureAwait(false)` changes nothing. ParcelPath does not require it, and the analyser rule CA2007 is off for app projects.
- **In shared libraries** that may run under a UI or .NET Framework host, keep using `ConfigureAwait(false)`. A Windows warehouse tool uses `ParcelPath.Common`, so it keeps CA2007 on.
- **It does not fix sync-over-async on ASP.NET Core.** It fixes the *deadlock* on .NET Framework, by letting the continuation avoid the blocked thread. The blocked thread is still blocked.
- **.NET 8 added `ConfigureAwaitOptions`**: `ForceYielding` always pauses, even if the task is already finished, and `SuppressThrowing` awaits a task without throwing its exception. Both are useful in low-level code and surprising in business code.

Removing it needs care. If you remove `ConfigureAwait(false)` from code that still runs on .NET Framework, the deadlock can come back ([ConfigureAwait false breaks a legacy ASP.NET site](#sa-m09/h-q413-configureawait-false-breaks-a-legacy-asp-net-site)).

**Edge case:** `ConfigureAwait(false)` affects only the `await` that it is on, and only if that await really pauses. If the first awaited task is already finished, the rest of the method is still on the original context. That is why libraries put it on every `await`, not only the first one.

### Task vs ValueTask

**In plain English:** both types mean "a result that may arrive later". `Task` is the safe normal choice. `ValueTask` saves a memory allocation on some busy paths, but you must follow strict rules and use it only once.

**An everyday comparison:** a `Task` is a printed receipt. You can copy it, pass it around and check it twice. A pooled `ValueTask` is a ticket from a cloakroom (coat room).

After you use it, the cloakroom gives the same ticket to the next guest. If you show it again, you may walk away with their coat. The comparison is not perfect: many `ValueTask`s are not pooled at all, so wrong use often "works" in tests and fails only under load.

A `Task` is a class. Each async method that pauses creates one, plus the copied state machine. For most code that is fine: the allocation is very small compared with a network call.

A `ValueTask` is a struct. It holds either a result directly, a `Task`, or an `IValueTaskSource` that can be pooled and reused. It saves the allocation when the method **usually finishes without waiting**: a cache hit, data already in a buffer, a channel that already has an item.

These are the rules, from the .NET team's guidance:

| Do | Don't |
|---|---|
| Await a `ValueTask` exactly once | Await it twice, or call `AsTask()` twice |
| Call `.AsTask()` once if you need to store it, combine it or await it later | Store it in a field or a cache and hand it to several callers |
| Use it for busy paths that usually finish without waiting | Use it everywhere "for performance" in a public SDK |
| Check `IsCompletedSuccessfully` before reading `.Result` | Read `.Result` or `GetAwaiter().GetResult()` before it completes |

Why are the rules strict? A `ValueTask` that uses a pooled source is **recycled** after its first await. A second await may read *someone else's* result. That is a data leak, not only a bug ([Cached pooled ValueTask leaks tenant flags](#sa-m09/h-q411-cached-pooled-valuetask-leaks-tenant-flags)). Analyser rule CA2012 finds the common mistakes.

ParcelPath's choice: `ITrackingEnricher.EnrichAsync` returns `ValueTask`, because three of its five enrichers finish at once on a cache hit, and it is called on every lookup. Everything else returns `Task`. Changing a whole SDK is rarely worth it ([Reviewing a blanket Task to ValueTask SDK switch](#sa-m09/h-q412-reviewing-a-blanket-task-to-valuetask-sdk-switch)).

**Edge cases and exceptions:**

- **Plain `Task` is already cheap when it finishes at once.** An `async Task` method that finishes without pausing returns a stored finished task, with no allocation. `ValueTask` saves mostly for `ValueTask<TResult>` with results that cannot be cached, and for pooled sources on the waiting path. For a non-generic interface like `EnrichAsync`, the choice mostly keeps the option open. Measure before you claim a gain.
- **`Task.WhenAll` needs tasks.** To combine `ValueTask`s, you call `.AsTask()` on each one, once. That loses the allocation you saved. Do not choose `ValueTask` for methods that are usually combined.
- **Debugging is different.** Looking at a stored `ValueTask` in a debugger watch or a log line counts as using it. CA2012 finds the common cases.

### Cancellation, timeouts and budgets

**In plain English:** cancellation lets the caller say "stop, I do not need this any more". A budget is a cancellation that happens after a set time. Neither does anything unless the cancelled code listens.

**An everyday comparison:** kitchen timers. Each cook gets a timer for their dish. When it rings, they serve what they have ("delivery window updating") and move on.

A cook with headphones never hears it. That is code that ignores the token. The comparison is not perfect: a timer cannot un-cook a dish.

Cancelling a call that already reached the carrier does not undo what the carrier did.

A `CancellationToken` is a polite request to stop. Nothing is cancelled unless the code checks the token, or passes it to something that does: `HttpClient`, EF Core, `Task.Delay`, `Channel` reads and writes. For example, a shopper closes the page. Without the token, the database still looks for the parcel, and nobody reads the answer.

These are the sources of tokens in ASP.NET Core:

- **`HttpContext.RequestAborted`** fires when the client disconnects. A minimal API endpoint that has a `CancellationToken` parameter gets this token.
- **The request timeouts middleware** (`AddRequestTimeouts`, `UseRequestTimeouts`, `WithRequestTimeout`) cancels the same token when the endpoint's time limit is reached. It does not stop the request by force. Your code sees the cancellation. If it does not create a response, the default is **504**. A policy can set another status code. It does not work with a debugger attached. If you call `UseRouting` yourself, it must come after it.
- **`IHostApplicationLifetime.ApplicationStopping`** and a `BackgroundService`'s `stoppingToken` fire at shutdown.

This is how to build a timeout correctly:

- **Linked sources** join the request's token with a time budget for one call: `CreateLinkedTokenSource(ct)` then `CancelAfter(250 ms)`. Dispose them, or their registrations pile up on long-lived tokens ([Linked cancellation sources never disposed](#sa-m09/h-q423-linked-cancellation-sources-never-disposed)).
- **`Task.WaitAsync(timeout, ct)`** stops *waiting* for a task. It does not stop the task. Use it only when the work itself cannot be cancelled.
- **`Task.WhenAny(work, Task.Delay(...))`** has the same problem: the slower call keeps running and keeps its connection ([WhenAny timeouts that never cancel the call](#sa-m09/h-q410-whenany-timeouts-that-never-cancel-the-call)).
- **`HttpClient.Timeout`** is **100 seconds** by default. That is a last safety limit, not a budget. The budget for each call belongs in a token or a resilience pipeline (Ch 5, [HttpClient, resilience and caching](#net-http-resilience)).

A **deadline budget** gives each step a share of the caller's time, and lets optional work show less instead of failing. The general method, including passing a deadline on across services, is in [Timeouts and deadline propagation](#sd-resilience/h-timeouts-and-deadline-propagation). This is ParcelPath's tracking budget:

```mermaid
flowchart LR
  FD["Azure Front Door<br/>origin timeout"] --> RT["Request timeout policy<br/>800 ms, then 503"]
  RT --> SN["Snapshot from Redis<br/>budget 50 ms"]
  RT --> HS["History from Azure SQL<br/>budget 200 ms"]
  RT --> ET["Delivery window<br/>budget 250 ms, optional"]
  ET -->|"over budget"| DG["Degrade: window<br/>shown as updating"]
  SN --> RS["Response, p99 under 300 ms"]
  HS --> RS
  ET -->|"in budget"| RS
  DG --> RS
```

*Required data has a budget, and the request fails if it is missed. Optional data has a budget, and the page shows less if it is missed.*

Cancellation must also reach fan-outs (many parallel calls). If a page calls five carriers at the same time, each call needs the linked token. When the page has what it needs, cancel the other calls ([Flowing cancellation through a supplier fan-out](#sa-m09/h-q409-flowing-cancellation-through-a-supplier-fan-out)).

> **Watch out!** Catch `OperationCanceledException` only where you mean to. The pattern `catch (OperationCanceledException) when (!ct.IsCancellationRequested)` means "my budget ended, but the caller is still waiting", so show less. If the caller's token fired, let the exception continue: nobody is listening for the answer.

An example: one lookup at peak on a day when one carrier is slow. The times are illustrative.

| Time | What happens |
|---|---|
| 0 ms | Request arrives; the 800 ms timeout starts |
| 12 ms | Snapshot from Redis, inside its 50 ms budget |
| 97 ms | History from Azure SQL, inside its 200 ms budget |
| 97 ms | Delivery window call to the slow carrier starts, with a 250 ms budget |
| 347 ms | The budget ends. The HTTP call is cancelled and its connection is freed. The window shows "updating" |
| 350 ms | 200 response sent |

Without the budget, the same request would have waited 1.8 s for the carrier's answer (illustrative), or until `HttpClient`'s default of 100 seconds.

**Edge cases and exceptions:**

- **A cancelled write has an unknown result.** If a budget cancels a call that books a collection, the carrier may still have booked it. Cancelling is safe for reads. For writes, you need an idempotency key (so a repeat has no extra effect) before you retry.
- **Budgets fire late on a starved pool**, as the kitchen section explains. They protect you from slow services, not from your own blocking.
- **A token that is checked only at the start does little.** Loops that use a lot of CPU should call `ct.ThrowIfCancellationRequested()` from time to time. If not, a cancelled request keeps a core busy to the end.

> **Boundary check:** a budget limits how long *you* wait. It does not limit the other service's work, and it does not make a slow service fast. Alone, it does not stop you calling a service that is already failing. A circuit breaker does that, in Ch 5.

### Concurrency limits inside a process

**In plain English:** a concurrency limit sets how many requests can be worked on at once. So a burst becomes a short queue and then quick refusals, instead of thousands of half-done requests fighting for everything.

**An everyday comparison:** a restaurant has 40 tables and a short bench by the door. When the bench is full, the host says "sorry, we are full tonight" at once. A hundred people do not stand in the dining room.

The comparison is not perfect: diners leave when you refuse them. Clients often retry at once, so a refusal should include `Retry-After`.

Async removes the thread cost of waiting. It does not remove the cost of the *thing* you are waiting for. Without a limit, a burst becomes 5,000 calls to the carrier at once, 5,000 open SQL commands, or 5,000 response buffers in memory.

These are the tools inside the process:

- **`SemaphoreSlim.WaitAsync`** (a counter of free permits) around a limited resource. Always release it in `finally`, and pass the token to `WaitAsync`, or a cancelled waiter can lose a permit ([SemaphoreSlim permits leaked by a cancellation path](#sa-m09/h-q405-semaphoreslim-permits-leaked-by-a-cancellation-path)).
- **`Parallel.ForEachAsync`** with `MaxDegreeOfParallelism` for many calls over a list. Do not use `Parallel.ForEach` with an async lambda: that is `async void`, has no limit, and nothing waits for it ([Parallel ForEach with async lambdas floods the database](#sa-m09/h-q414-parallel-foreach-with-async-lambdas-floods-the-database)).
- **The ASP.NET Core rate limiting middleware** with a **concurrency limiter** at the front of the app. When the replica is full, it answers quickly with 503 instead of queueing. The four built-in limiters are compared in [Service: ASP.NET Core's four built-in limiters](#sd-resilience/h-service-asp-net-core-s-four-built-in-limiters), and the reasons are in [Load shedding and admission control](#sd-resilience/h-load-shedding-and-admission-control).

An example with Little's law, for one 2 vCPU replica at peak (illustrative):

- Normal: 85 requests a second × 0.24 s ≈ 20 requests in progress.
- Worst case that the budgets allow: 85 × 0.8 s ≈ 68 in progress.

The limiter's 400 permits are much higher than both, on purpose. It does nothing on a normal day, or on a day when the budgets work. It acts only when something with no budget stops responding. That is exactly when you want quick 503s and not a second 14-second Tuesday.

**Edge cases and exceptions:**

- **In this order, waiting time is outside the timeout.** In implementation section 2, `UseRateLimiter` runs before `UseRequestTimeouts`. So time in the limiter's queue does not count in the 800 ms. Keep `QueueLimit` short, or swap the order if queue time must count.
- **Limits are per replica.** 400 permits on 30 replicas means 12,000 requests in progress across all replicas. Limits further on often apply first, such as the SQL connection pool's default maximum of 100 per replica.

### Shared data: locks and thread-safe types

**In plain English:** many threads run your code at the same moment. If two of them change the same data, one change can be lost, or the data can break.

This matters most for a **singleton** (one object that all requests share), and for `static` fields. A scoped service belongs to one request, so it's usually safe.

**An everyday comparison:** two depot workers read "7 parcels" on a whiteboard, and each adds one. Both write "8", so one parcel is missing from the count.

Code has the same trap. `_scans++` looks like one step, but it's three: read, add, write. This is a **race condition** (the result depends on who is faster).

Choose your tool in this order:

1. **Don't share.** Keep the data inside the request, or in the database.
2. **Share data that never changes.** Build a new read-only copy, then replace the reference in one step.
3. **Use a thread-safe type**, such as `ConcurrentDictionary` or a `Channel`.
4. **Use a lock** when several fields must change together.

The table shows which tool fits which job.

| Job | Tool | Watch out for |
|---|---|---|
| Add to one number | `Interlocked.Increment` | It covers one value, not two values together |
| Change several fields together | `lock` on a `System.Threading.Lock` field (.NET 9 and later) | You can't use `await` inside it |
| Protect work that must `await` | `SemaphoreSlim` with 1 permit | It isn't re-entrant: the same caller can't take it twice |
| Cache by key | `ConcurrentDictionary` | The value factory can run more than once |

The code below shows a singleton in `tracking-api` that counts lookups and fetches each depot name only once.

```csharp
public sealed class DepotDirectory(IDepotClient client)
{
    private readonly ConcurrentDictionary<string, Lazy<Task<string>>> _names = new();
    private long _lookups;

    public async Task<string> GetNameAsync(string depotId)
    {
        Interlocked.Increment(ref _lookups);

        // GetOrAdd may create two Lazy objects. Only the stored one is ever started.
        var lazy = _names.GetOrAdd(depotId,
            id => new Lazy<Task<string>>(() => client.FetchNameAsync(id)));

        try { return await lazy.Value; }
        catch
        {
            // Don't keep a failed task for ever.
            _names.TryRemove(new KeyValuePair<string, Lazy<Task<string>>>(depotId, lazy));
            throw;
        }
    }
}
```

This works for a small, fixed set of keys, such as depots. For keys that come from users, use a cache with a size limit.

**When not to use a lock:** a lock lives inside one process. With 30 replicas, there are 30 separate locks. To stop two replicas changing one parcel, use the database: a concurrency token, or a conditional update.

> **Watch out!** The common mistake is to make each single call safe, but not the whole action. "Check if the key exists, then add it" is two calls. Another thread can act between them. Use one atomic call, such as `GetOrAdd` or `TryAdd`, or lock both steps.

### Code that works on x64 and fails on Arm64

The compiler and the processor may change the order of memory reads and writes. One thread never notices. Another thread can. **Arm64** processors are freer to do this than x64 processors. So a weak piece of code can run well on x64 for years and then fail on Arm64.

Think of two people who share a whiteboard. One writes the details and then ticks "ready". If the other can see the tick before the details, they act on half a message.

The risky shape is a **home-made shortcut without a lock**: one thread fills an object, sets a flag, and another thread reads the flag and then the data.

The safe tools are these:

| Tool | Use it for |
|---|---|
| `lock` | Any group of values that must change together |
| `Lazy<T>` | Creating something once, the first time it's needed |
| `Interlocked` | Swapping one reference or counter in one safe step |
| `Volatile.Write` and `Volatile.Read` | A flag with data behind it, when you know the rules |

The simplest design needs no flag at all. Build the new object completely, never change it again, and then swap one reference.

```csharp
// Fill the object fully first. Then publish it in one step.
var next = PricingRules.Load(source);   // not changed after this
Volatile.Write(ref _current, next);

// Readers take one local copy and use only that.
var rules = Volatile.Read(ref _current);
```

`Volatile` controls **order**. It doesn't make `count++` safe. Use `Interlocked.Increment` for that.

**Before you move to Arm64,** search for shared fields that are used without a lock. Run your load tests on Arm64 machines, and release to a small share of traffic first. A test that passes once proves little, because these faults are rare.

### Channels and backpressure

**In plain English:** a channel is a queue inside one process. One part of the code puts items in, another takes them out, and a bounded channel (one with a size limit) decides what happens when it is full.

**An everyday comparison:** a moving belt from the loading door to the sorting machine. When the belt is full, the person loading either waits (`Wait`) or throws parcels off the end (the drop modes). The comparison is not perfect: parcels on a real belt survive a power cut.

Items in a channel are lost when the process restarts.

Manoj didn't like the word "full". "Why don't we simply make it bigger?"

"A longer belt fills up, too," Kavita said. "Only later, and then you lose more parcels."

A `Channel<T>` is an async queue between a producer and a consumer. Writers call `WriteAsync`. Readers call `ReadAllAsync`, or `WaitToReadAsync` and then `TryRead`. It is the right tool to hand work from a request to a background worker inside one process.

These are the choices that matter:

- **Bounded or unbounded.** `Channel.CreateUnbounded` never pushes back: a burst becomes used memory, and a slow consumer becomes an OOMKill ([Unbounded channel loses acknowledged meter readings](#sa-m09/h-q441-unbounded-channel-loses-acknowledged-meter-readings)). `Channel.CreateBounded` has a maximum size.
- **`FullMode`** decides what happens when a bounded channel is full:
  - `Wait`: writers wait without blocking a thread. This is backpressure: the producer slows down.
  - `DropOldest`, `DropNewest`: remove an item that is already in the channel. Fine for telemetry, or data where only the latest position matters. Never for anything that you have acknowledged (confirmed).
  - `DropWrite`: drop the item being written. The method `CreateBounded(options, itemDropped)` tells you what was dropped.
  
  For example, a scan that says "delivered" must never be dropped. The position of a van may be, because the next one comes soon. Which one to use is a business decision, not a technical one ([Full mode for billable usage events](#sa-m09/h-q442-full-mode-for-billable-usage-events)).
- **`SingleReader` and `SingleWriter`** allow faster code, but only if they are true ([SingleReader broken by four parallel readers](#sa-m09/h-q444-singlereader-broken-by-four-parallel-readers)).
- **You must see when the consumer stops.** Say the reading `BackgroundService` throws and stops. The bounded channel fills up and every writer waits for ever ([Dead channel consumer hangs every writer](#sa-m09/h-q443-dead-channel-consumer-hangs-every-writer)).
- **Channels with priority.** .NET 9 added `Channel.CreateUnboundedPrioritized`, which reads items in priority order. It has no size limit, so put another limit in front of it.

Backpressure only works if it reaches the real producer. Carriers send bursts of scan events to `carrier-gateway`, which puts them on Service Bus for `scan-ingest-worker`. When the bounded channel is full, the carrier gets an HTTP **503 with `Retry-After`**, so it slows down. Backpressure between services is covered in [Backpressure](#sd-resilience/h-backpressure).

```mermaid
flowchart LR
  CW["Carrier webhooks<br/>bursty scan events"] --> EP["POST /v1/scans"]
  EP --> CH["Bounded channel<br/>capacity 2,000"]
  CH --> PB["ScanPublisher<br/>batches of up to 100"]
  PB --> SB["Service Bus"]
  SB -->|"batch accepted"| AK["Complete each<br/>waiting request: 202"]
  AK --> EP
  CH -->|"still full after 100 ms"| R5["503 with Retry-After,<br/>carrier retries later"]
```

*A request is confirmed only after Service Bus has the scan, so a crash loses nothing that was confirmed. A full buffer pushes back to the carrier.*

A channel in memory is not durable (it does not survive a restart). If losing its contents is not acceptable, put a message broker first, or confirm only after the durable write, as above ([In-process channel or Service Bus for returns](#sa-m09/h-q445-in-process-channel-or-service-bus-for-returns)). The Messaging track covers Service Bus: [Service Bus](#messaging-service-bus).

An example with illustrative numbers. A carrier's depot comes back online and sends 8,000 waiting scans in one second to one `carrier-gateway` replica.

- The publisher sends batches of 100, each in about 20 ms, so it clears about 5,000 scans a second.
- The buffer of 2,000 places fills in much less than a second.
- Writers wait up to 100 ms for space. Those that still do not fit get 503 with `Retry-After: 2`.
- The carrier retries them two seconds later. By then the buffer is empty again.

Nothing that was confirmed was lost, and memory never grew past 2,000 envelopes.

> **Why Service Bus, and not Event Hubs, for the scans?** A "delivered" scan must never get lost. Each one has its own result: saved, failed or try again. Service Bus tracks that and moves a bad scan to a dead-letter queue. Event Hubs is better for van positions, where the next one comes soon and many readers share the stream. **I'd change when** several teams want to read a week of scans again. [Duel in detail](#why-events/h-event-hubs-or-service-bus)

**Edge cases and exceptions:**

- **Giving up does not undo a write.** A carrier's request may be cancelled after its scan entered the buffer. The scan is still published, and the carrier's retry publishes it again. So `scan-ingest-worker` must handle a repeat safely, using the carrier's scan ID as the key ([Messaging · Ch 2 · Delivery, ordering and idempotency](#messaging-delivery)).
- **One scan that is too big fails the whole batch.** `TryAddMessage` returns `false`, the batch throws, and all 100 senders get a 503, again on every retry. Reject oversized scans at the endpoint, or send them alone.
- **Shutdown with items in the buffer.** At `SIGTERM` (the stop signal) the publisher's token fires and it stops reading. Requests that are still waiting are cancelled, so their carriers retry on another replica. Nothing confirmed is lost, as long as you confirm only after Service Bus accepts it.

> **Boundary check:** a bounded channel evens out bursts inside one process. It is not durable, it is not shared between replicas, and it cannot handle too much load for a long time. Only a broker, more consumers or less traffic can do that.

### Silent hangs: dead consumers, lost replies and regex

A service can stop working while CPU looks calm and nothing is logged. Or one core can be busy for ever. These four faults cause that.

**A consumer that dies.** One background loop reads jobs from a channel. One bad job throws, and the loop ends. Nobody reads any more. The bounded channel fills, and every writer waits for space that never comes. So put `try` and `catch` around each item, not only around the loop. Set the bad item aside and go on. If the loop itself dies, call `Writer.TryComplete(error)` so writers fail fast. Let the host see the failure, and alert on the queue length.

**Hangs with no blocked thread.** An async method that waits uses no thread. So thread stacks can look empty while hundreds of requests are stuck. Take a memory dump and run `dumpasync` in `dotnet-dump`. It lists the paused methods and what they wait for. Look for a pool connection, a network reply, or a `TaskCompletionSource` that nobody completes. `syncblk` shows only held `lock` objects, so an empty result proves little. A wait that ends after exactly 100 seconds points to the default `HttpClient` timeout.

**Memory order between threads.** Processors can show one thread's writes to another thread in a different order. Code that sets some data and then a `_ready` flag may work for years on x64. On Arm64, a reader can see the flag before the data. Don't publish with separate fields. Build the whole object first, then store it in one shared field, or use `Volatile`, `lock` or `Lazy<T>`. Stress tests on the same processor type as production help, but a clean run proves nothing.

**Regular expressions that explode.** A pattern with a repeat inside a repeat, such as `^([A-Z0-9]+-?)+$`, can try a huge number of ways to match. An input that almost matches, for example a long parcel code ending in `!`, keeps a core busy. A few such requests stall the service. Set a match timeout on every regex that sees user input. Limit the input length, and remove the nested repeat. `RegexOptions.NonBacktracking` is another option for many patterns. Test with long, nearly correct input and time it.

### Span, Memory and ArrayPool

**In plain English:** these types let you work on parts of memory that already exists. They also let you borrow memory and give it back. So you do not create new arrays and strings for every request.

**An everyday comparison:** a `Span<T>` is a window onto a shelf, not a copy of the shelf. `ArrayPool<T>` is a box rental company: you borrow boxes, use them and return them. If they held someone's letters, you empty them first. The comparison is not perfect: a rental company checks returned boxes. The pool checks nothing. If you return one twice, or keep using it after returning it, two users share it and nobody is told.

Vikram had read an article. "Spans make code faster. Why don't we use them everywhere?"

"Because our page waits for a carrier," Kavita said. "No span makes a carrier answer faster."

They do help on a busy path, because allocation is not free. Every allocation brings the next gen0 GC closer, and big ones go to the large object heap. For example, at 2,500 lookups a second, one extra string per lookup is 2,500 strings a second. Three types let you work with memory without allocating.

- **`Span<T>`** and **`ReadOnlySpan<T>`** are a view of one block of memory: part of an array, a string, a `stackalloc` buffer or native memory. Taking a slice of a span allocates nothing. A span is a `ref struct`, so it lives only on the stack. It cannot be a field of a class, cannot be boxed (copied to the heap) and **cannot be used across an `await`**. Since C# 13 you can declare one in an `async` method, but you cannot use it after an `await`.
- **`Memory<T>`** and **`ReadOnlyMemory<T>`** are the versions that can live on the heap. Store them in fields and pass them across awaits. Call `.Span` when you need to work on the data.
- **`ArrayPool<T>.Shared`** lends arrays and takes them back. `Rent(n)` returns an array with **at least** n elements, often more, so always keep track of the length you used.

ParcelPath puts these rules in its review checklists:

- **Return every rented array exactly once**, in `finally`. Returning twice hands the same array to two callers.
- **Never return an array while something still uses it.** An example is a write that has not finished and holds a slice ([Returning a rented array while its slice is in flight](#sa-m09/h-q437-returning-a-rented-array-while-its-slice-is-in-flight)).
- **Clear it when you return it, if it held personal data**: `Return(array, clearArray: true)`. If not, the next user can read the previous customer's address ([Rented buffers leak contract text between tenants](#sa-m09/h-q436-rented-buffers-leak-contract-text-between-tenants)). This was Sanjay's rule for the label-printing Functions app.
- **Set the size of `stackalloc` from a fixed number, never from input.** A stack overflow kills the process and cannot be caught ([Stackalloc sized from an untrusted length field](#sa-m09/h-q438-stackalloc-sized-from-an-untrusted-length-field)).

**C# 14** makes spans easier to use. Arrays, `Span<T>` and `ReadOnlySpan<T>` now convert to each other directly. So span methods and generic methods work on arrays without casts. The .NET 10 JIT can also put some small objects and arrays on the stack. They must never leave the method (check the current docs for the exact cases). Both reduce allocations without code changes. Neither one replaces measuring.

**Edge cases and exceptions:**

- **`Rent` gives you at least what you asked for.** Say you write or send `rented.Length` bytes, not the length you wrote. Then you send the previous user's leftover data. That is the label war story below.
- **`stackalloc` in a loop makes the stack grow.** Stack memory is freed when the method returns, not at the end of each loop turn. Allocate once, before the loop.
- **Pooling very large or very rare buffers helps little.** The pool is best for buffers of similar size that you need often. For a large buffer used once, a normal allocation or a stream is simpler and just as fast.

> **Boundary check:** spans and pools reduce allocations. They do not reduce work. If measurements show the time is spent in a network call or a database, no span code will change p99.

> **Aha!** Spans make code *faster*. They rarely make a service *scale*. The tracking API's starvation had nothing to do with allocations. Use spans after measurements show allocation or GC cost on a busy path, not as your first answer to latency.

### The GC in one picture

**In plain English:** the garbage collector frees memory that your code does not use any more. It is fastest when most objects live only a short time.

**An everyday comparison:** bins in a restaurant. The small kitchen bin (gen0) is emptied every few minutes. The big bin at the back (gen2) is emptied once a week.

Large items (the large object heap) go in a skip that is emptied only with the weekly collection. The comparison is not perfect: emptying a bin does not stop the kitchen. A GC pauses your .NET threads for a short time, even if most of the gen2 work runs in the background.

The .NET GC works in **generations** (age groups). Most objects die young, so it collects young objects often and old ones rarely.

- **Gen0** is where new small objects go. Each heap has a gen0 **budget** (size). When it is full, a gen0 GC runs. Objects that survive move to gen1, then gen2.
- **Gen2** holds long-lived data: caches, singletons, settings. Full (gen2) GCs mostly run in the **background**, at the same time as your threads.
- **The large object heap (LOH)** takes objects of **85,000 bytes** or more. It is collected only with gen2 and is not compacted (tidied) by default. So creating many big arrays causes gen2 GCs and leaves gaps in memory. A JSON response built as one big string or `byte[]` is the usual cause. Send it as a stream instead.
- **The pinned object heap (POH)** holds arrays created as pinned (they cannot move), so pinning does not leave gaps in gen0.

Every GC pauses .NET threads for a short time. `dotnet.gc.pause.time` is the total pause time since start. Its change over one minute shows how much time is lost to pauses. (The `System.Runtime` meter in .NET 9+ has no "% time in GC" counter. Calculate it from the pause time.)

An example (illustrative). An older version of the history endpoint built each response as one string of about 120 KB. That is more than 85,000 bytes, so every response went to the large object heap.

At 85 responses a second, that is about 10 MB of large objects every second, collected only with gen2. So gen2 GCs ran much more often than the service's real long-lived data needed. Streaming the JSON to the response removed the large allocations, and gen2 collections became rare again.

**Edge cases and exceptions:**

- **The limit is in bytes, not characters.** A string of about 42,500 characters is already 85,000 bytes, because .NET strings use two bytes per character.
- **`GC.Collect()` in request code makes things worse.** It forces work that the GC would plan better, and on Server GC it can stop every heap. Remove it unless a measurement says otherwise.

### What a big in-memory cache costs the collector

A cache inside your process is fast, because there's no network call. But every cached object lives on the same **managed heap** (the memory that the garbage collector looks after) as your request data.

Think of a kitchen where half the worktop holds stored boxes. You can still cook, but you're tidying all the time.

Three costs grow with the cache:

- **Less room.** A container has a memory limit. A large cache leaves little space below it, so the collector runs far more often.
- **Longer full collections.** Cached objects live long, so they end up in gen2 (the oldest group). A full collection has to look through all of them.
- **Churn.** When you reload the whole cache, the old copy and the new copy are both in memory for a while.

The table shows your choices, from smallest change to largest.

| Choice | Good when |
|---|---|
| Keep only the fields you read | Most of the data is never used |
| Set a size limit, and keep popular items | A small part gets most of the reads |
| Move it to a shared cache such as Redis | Many replicas would each hold a copy |
| Give the process more memory | You've measured, and the cost is acceptable |

A size limit in `MemoryCache` needs care. You give each entry a size, in your own unit. The cache doesn't measure bytes for you.

**An example (for illustration).** ParcelPath wants a 3 GB address list in a service with a 4 GB limit. By default, .NET lets its managed heap use only 75% of a container's limit. Here that is 3 GB, so the list leaves no room for requests. It's better to keep the busy postcodes inside the process and ask Redis or the database for the rest.

**The common mistake** is to watch only the hit rate. Watch gen2 collections, pause time and memory under load too.

### Workstation, Server and DATAS

**In plain English:** the three modes differ in how many heaps the GC keeps and who does the collecting. That decides how much memory a service keeps and how its pauses behave under load.

**An everyday comparison:** Workstation GC is one cleaner for the whole office, who stops their other work when someone calls. Server GC is one cleaner on each floor, each with their own cupboard. DATAS is a manager who starts with one cleaner and hires more only when the mess keeps growing faster than the cleaning.

The comparison is not perfect: hiring takes time. During a sudden burst, DATAS may run a few GCs before it adds heaps.

| Mode | Heaps | Default for | Suits |
|---|---|---|---|
| **Workstation** | One, collected on the thread that started the collection | Console and desktop apps; also any process that sees **one CPU** | Small replicas, many instances, few allocations |
| **Server** | One heap and one special GC thread for each logical CPU | ASP.NET Core apps (the Web SDK turns it on) | A lot of work on dedicated machines |
| **Server + DATAS** | Starts with **one**, grows and shrinks with load | Server GC on **.NET 9 and later** | Services with traffic bursts in containers with little memory |

This is what DATAS changes, from Learn:

- **It sizes the heap to the app.** The gen0 budget is limited by the size of long-lived data. So the heap stays about in line with the live data, not with the machine's number of cores.
- **It starts with one heap** and adds heaps when GC cost rises. During a sudden jump in load, threads that need memory can wait for a few GCs until the number of heaps catches up.
- **It aims at a cost target.** The Throughput Cost Percentage (TCP: the share of time spent on GC) is **2%** by default. `System.GC.DTargetTCP` changes it. .NET 10 adds `DGen0GrowthPercent`, `DGen0GrowthMinFactor` and `DGen0GrowthMaxFactor` to tune the gen0 budget.
- **The trade-off**: this is from Learn's TechEmpower tests. You get **2–3% lower peak RPS (requests per second) for over 80% less working set** (memory in use), with many more gen0 and gen1 GCs.
- **Turn it off** with `System.GC.DynamicAdaptationMode = 0` (or `DOTNET_GCDynamicAdaptationMode=0`, MSBuild `GarbageCollectionAdaptationMode`). Setting `GCHeapCount` also turns it off. Do this only after measuring, one service at a time.

"So we give away 2–3% of our top speed?" Manoj asked.

"On Microsoft's test," Kavita said. "For ours, I believe Deepak's numbers, not a table."

This means for ParcelPath:

- **The tracking API on .NET 10 has DATAS**, so the heap of a 2 vCPU replica follows its live data, not its cores.
- **The 11 services still on .NET 8 do not.** They run classic Server GC. So when they are upgraded (Ch 1, [What's new in .NET 10 and C# 14](#net-modern-dotnet)), their memory use changes. Capacity numbers measured on .NET 8 replicas are no longer valid. Measure again after the upgrade. You do not need to turn on DATAS for .NET 8 services during peak week.
- **A replica that sees one CPU runs Workstation GC**, whatever the project file says. Log `GCSettings.IsServerGC` and `Environment.ProcessorCount` at start-up, so nobody has to guess.

> **Boundary check:** GC mode is a tuning choice. It changes throughput by a few per cent and memory by much more. It never fixes blocking, memory leaks or queues with no limit. Change it only after a burst test shows that the GC is the bottleneck.

A deeper look at the choice for each service (tuned DATAS, classic Server GC or Workstation) is in [DATAS versus Server GC for burst latency](#sa-m09/h-q427-datas-versus-server-gc-for-burst-latency). What goes wrong when you turn DATAS off on big nodes is in [Disabling DATAS sizes the GC to the node](#sa-m09/h-q426-disabling-datas-sizes-the-gc-to-the-node).

### Containers: what .NET reads from the cgroup

**In plain English:** a .NET process starts in a container. It reads the container's CPU and memory limits. From them, it sets the size of the thread pool and the GC. When you choose the limits, you choose how the runtime behaves.

**An everyday comparison:** you move into an empty flat. You measure the rooms on the first day and buy furniture to fit. The comparison is not perfect: .NET measures only once, at start-up.

On Container Apps that is fine, because a size change creates a new revision and new processes. On a platform that resizes a running container, the runtime's plan can be out of date.

.NET knows that it is in a container and makes its decisions from the container's limits. The Kubernetes side (requests, limits, CFS throttling, the OOM killer) is taught in [.NET in containers: GC settings that matter](#k8s-pod-lifecycle/h-net-in-containers-gc-settings-that-matter) and [OOMKilled: what the kernel sees](#k8s-pod-lifecycle/h-oomkilled-what-the-kernel-sees). In short:

- **CPU limit → `Environment.ProcessorCount`**, rounded up. This sets the thread pool's minimum and, with Server GC, the maximum number of heaps. With no CPU limit, the process sees every core on the host. `DOTNET_PROCESSOR_COUNT` replaces the value.
- **Memory limit → GC heap hard limit.** Say you set a memory limit and no other setting. The heap hard limit is the larger of **20 MB or 75% of the limit**. The other 25% is for everything the GC does not manage. This is thread stacks, native memory (TLS, sockets, SQL client buffers), compiled code and the runtime.
- **The GC limit protects only the GC heap.** If the managed (.NET) heap reaches it, you get an `OutOfMemoryException` that you can log. Native memory or stacks may push the whole *process* over the container limit. Then the Linux kernel kills it, with no exception and no dump ([OOMKilled with a small managed heap](#sa-m09/h-q428-oomkilled-with-a-small-managed-heap)).

On **Azure Container Apps**, the CPU and memory that you choose for a container become its limits. The consumption profile offers fixed pairs of CPU and memory. Check the current list for your workload profile. ParcelPath's lesson from 1 December is about what the runtime does with these numbers:

| Replica size (illustrative) | ProcessorCount | Pool minimum | GC | Heap hard limit |
|---|---|---|---|---|
| 0.5 vCPU, 1 Gi | 1 | 1 thread | Workstation | 768 MiB |
| 1 vCPU, 2 Gi | 1 | 1 thread | Workstation | 1.5 GiB |
| 2 vCPU, 4 Gi | 2 | 2 threads | Server with DATAS | 3 GiB |

"Four times the processor," Vikram said. "Is that the price for one line of code?"

"No, that line we repair," you said. "This is the price for a replica that doesn't start a bad day with one thread."

The two older services on **App Service** see the instance's processors and memory, which they share with other apps in the same plan. Server GC there sizes itself to the instance. With several apps per plan, think about DATAS (on .NET 9+) or Workstation GC, and measure.

> **Try this yourself:** run any ASP.NET Core app in Docker with `--cpus=0.5`, then with `--cpus=2`. At start-up, log `Environment.ProcessorCount`, `GCSettings.IsServerGC` and `ThreadPool.GetMinThreads`. Then send 200 requests at once to an endpoint that blocks on purpose, and watch `dotnet.thread_pool.thread.count` with `dotnet-counters`. The difference between the two runs is a small copy of 1 December's lunch time.

> **Boundary check:** the container settings tell .NET its limits, not anything about other containers. On a shared server, CPU throttling by the platform looks like slowness inside the app, and `ProcessorCount` does not explain it. Watch the platform's throttling numbers together with the runtime's numbers.

**Edge cases and exceptions:**

- **An explicit hard limit replaces the 75% rule.** `DOTNET_GCHeapHardLimit` (bytes, in hex) or `HeapHardLimitPercent` replaces the default. A value copied from a bigger replica can be larger than a smaller container's limit. Then the kernel, not the GC, decides.
- **The limit is read once.** A process that started before a limit was set, or that changed size without a restart, keeps its first plan. Log the memory that the GC can use at start-up, as implementation section 5 does, so you can see a difference.

Memory leaks are the other half of container memory. From outside they look the same: memory use rises until the kernel kills the process. These are the common causes in .NET, each with a full answer in Module 9:

- **A static cache with no size limit**, with keys from request data ([Unbounded static cache keyed by tracking URLs](#sa-m09/h-q419-unbounded-static-cache-keyed-by-tracking-urls)).
- **Event handlers** on a long-lived object that keep short-lived objects in memory ([Singleton event roots a million finished handlers](#sa-m09/h-q420-singleton-event-roots-a-million-finished-handlers)).
- **Timers and linked cancellation sources that are never disposed.**

### Disposing: who owns connections, timers and handles

The garbage collector frees memory. It doesn't promptly close connections, files or timers. `Dispose` does that at a moment you choose.

**Ownership.** Whoever creates an object disposes it. Write `using` for things you make yourself. The DI container disposes what it creates, so never dispose an injected service. Some objects need async work to close, such as a writer that must flush its buffer. They offer `IAsyncDisposable`, and you use `await using`. A service scope that holds one must be async too: `await using var scope = factory.CreateAsyncScope();`. A plain `using` can throw at the end, and the last buffered data may be lost. Test a shutdown in the middle of a batch and count what arrived.

**Timers that keep objects alive.** Suppose each live tracking session starts a timer that calls a method on the session. The runtime holds an active timer's callback, and the callback holds the session. If the session also stores the timer, neither is ever freed. Ended sessions pile up and still send updates. So the session must dispose its timer when it ends, and something must call that disposal. In a test, open and close many sessions. Then count the session objects in a heap snapshot.

**One blocked finaliser stops them all.** A finaliser is clean-up code that the collector runs for a dead object. All finalisers run one after another on a single thread. If one waits for a lock or a slow device, the rest queue behind it. Their memory, and the native handles they wrap, are never freed. Don't put blocking work in a finaliser. Wrap native handles in `SafeHandle`, and dispose them yourself. In a dump, `finalizequeue` shows a "ready for finalization" count. If it keeps growing between two dumps, the finaliser thread is stuck. Check its stack.

### Hidden memory costs: string loops, pins, generated code

Some memory problems come from code that looks harmless.

**Strings in a loop.** A .NET string can't change. So `text += line` makes a new string and copies all the old text into it. With many lines, the copying grows much faster than the file. Double the lines and you get about four times the work. Big strings also land on the large object heap. `StringBuilder` collects the text in a buffer and avoids this. Better still, don't build the whole file in memory. Write each line to the output stream as you read it, as this export does:

```csharp
await using var writer = new StreamWriter(output);
await foreach (var row in rows.WithCancellation(ct))
    await writer.WriteLineAsync($"{row.OrderRef};{row.Status}");
```

**Pinned buffers.** Pinning tells the collector not to move an object, usually because native code holds its address. Think of one pinned receive buffer per open scanner connection, held for hours. The collector can't close the gaps around them. Gen0 fills with holes, and collections come more often. Allocate long-lived buffers once on the pinned object heap with `GC.AllocateArray<byte>(size, pinned: true)`, and reuse them from a pool. Then watch the fragmentation figure and the gen0 count.

**Generated code that never leaves.** `XmlSerializer` builds code at run time. .NET reuses it for the simple constructors, `XmlSerializer(Type)` and `XmlSerializer(Type, String)`. Other constructors can build new code on every call, and it's never unloaded. That memory is outside the managed heap, so a heap snapshot looks normal. The clue is an assembly count that keeps rising in `dotnet-counters`. Create each serialiser once and keep it in a `static` field or a small dictionary.

### Finding a memory leak with snapshots and dumps

First ask which memory is growing: the managed heap, or the rest of the process. Compare the heap size with the container's memory.

**Compare two snapshots.** If full collections free nothing, something still points to the objects. Take a `dotnet-gcdump` snapshot, wait a few hours, and take another. Sort by growth, not by size. A collection runs during capture, so take the pod out of traffic first. Think about what changed at the time the growth began. A common cause is signing up for change notices, such as `IOptionsMonitor.OnChange`, in a short-lived object and never disposing the sign-up. The long-lived monitor then keeps every one.

**Follow the path to the root.** Strings are near the top of almost any dump. They're the contents, not the cause. Look for your own types with impossible counts, such as 200,000 shipment view objects. Then use `gcroot` on a few of them. It shows the chain of references that keeps them, often ending at a static dictionary or an event. A dump contains real data and secrets, so lock it down and delete it afterwards.

**Native memory.** Say the process uses 3 GB but the .NET heap is 500 MB (for illustration). The rest may be libraries, thread stacks or compiled code. On Linux, the C library keeps several memory pools and may not return freed memory quickly. The pool count follows the machine's cores, not your container's limit. The `MALLOC_ARENA_MAX` environment variable limits it. Test this under load before you keep it.

**Collections that someone asks for.** Frequent gen2 collections with little allocation are a clue. A trace records a reason for each collection, and "induced" means code asked for it. Search your code and libraries for `GC.Collect`. Then check that the gen2 count falls.

## Boundaries, trade-offs and anti-patterns

Not every tool here fits every job. This section says when to use async and `ValueTask`, when not to, and what they cost.

### When to use it

"I have a lot of rules in my head already," Deepak said. "If I keep only one?"

"If the code waits for somebody else, it awaits," Kavita said. "The rest is detail."

- **`async` all the way** for any code that waits for I/O: HTTP, SQL, Redis, Service Bus, Blob Storage, files.
- **`ValueTask`** on busy interfaces where most calls finish at once, after you measure, and only where callers await it once.
- **A time budget** for every call to another service, and show less for optional data.
- **The request timeouts middleware** on every public endpoint, with a status code your clients understand.
- **A concurrency limiter** before work that a replica cannot handle more of, so overload becomes quick 503s.
- **Bounded channels** to hand work over inside the process, where "full" becomes backpressure that the producer can see.
- **`Span<T>` and `ArrayPool<T>`** in parsers, serialisers and code with many buffers, where measurements show that allocation is the problem.
- **DATAS (the default from .NET 9)** for most services in containers.

### When NOT to use it

- **`.Result`, `.Wait()` or `GetAwaiter().GetResult()` in request code.** The only safe places are `Main` before the host starts, and code with truly no async caller. Even there, prefer async `Main`.
- **`Task.Run` in ASP.NET Core to "make it async".** It moves the blocking to another pool thread and adds a jump. It is for CPU work that you must move off a UI thread, and ASP.NET Core has no UI thread.
- **`async void`**, except event handlers.
- **`MinThreads` as the fix.** It is a temporary patch with an end date.
- **Channels or queues with no size limit** in front of a slower consumer.
- **`ValueTask` everywhere**, or `ValueTask` objects that are cached and shared.
- **`ConfigureAwait(false)` added everywhere in ASP.NET Core app code**, as if it fixed blocking.
- **Spans and pooling in code that is not busy.** They make code harder to read, and bugs with pooled buffers are security bugs.
- **Turning DATAS off for all services** to get a better test score.
- **Replicas below 1 vCPU for ASP.NET Core APIs where latency matters** and code may block anywhere, including in libraries that you do not control.

### Hard boundaries and costs

- **The pool adds threads slowly on purpose.** Above the minimum, recovery from starvation takes seconds to minutes. Bursts are faster.
- **The minimum is the processor count**, which is the rounded-up CPU limit in a container. Small replicas start with very small pools.
- **Async is not free.** A paused method allocates its state machine and a task. A few hundred nanoseconds per `await` is normal. Compared with a network call, that is nothing.
- **A span cannot cross an `await`.** Move the work into a synchronous helper, or use `Memory<T>`.
- **You can use a `ValueTask` only once.**
- **Cancellation needs cooperation.** Code that ignores the token runs to the end and keeps its connection.
- **`WaitAsync` and `WhenAny` stop waiting, not working.** For example, the carrier's answer still arrives, and holds its connection until then, but nobody reads it.
- **The GC hard limit covers the GC heap only**; native memory and stacks share the other 25%.
- **DATAS gives up a few per cent of peak throughput**, and some latency in bursts, for a much smaller heap.
- **Chiseled images have no shell.** You diagnose from outside the container: a diagnostic port, a dotnet-monitor sidecar (helper container), or exported metrics.

> **How to choose:**
>
> - Write async from the endpoint to the network, and ban synchronous waits in the build.
> - Give every call a budget and every queue in the process a size limit. When it is full, return a fast, honest error.
> - Make replicas big enough for the runtime to see at least two processors, for APIs where latency matters.
> - Keep the GC defaults of .NET 9+ unless a measurement says otherwise.
> - Export the thread pool queue length, so starvation alerts someone before retailers notice.

> **Mini-challenge:** In January, Divya asks for the delivery window on every lookup, with no "updating" on days when a carrier is slow. The simplest change is to raise its budget from 250 ms to 2 seconds. The code is async, so threads are not the problem. Do you agree?
>
> <details><summary>Answer</summary>
>
> Not as asked. Threads are fine: an awaited call holds none. But the p99 target is 300 ms. On a slow-carrier day, every lookup for that carrier would wait up to 2 seconds. So the target fails for exactly the parcels that people are worried about. The number of requests in progress per replica also rises (Little's law: 85 a second × 2 s is about 170). So does the number of open connections to the carrier. Suggest a design change instead. Refresh delivery windows in the background when scan events arrive, and cache them with their age. When the live call misses its budget, show the cached window ("as of 10 minutes ago"). Divya gets a window on almost every lookup, and the request path keeps its 250 ms budget.
>
> </details>

## Runbooks, commands and formulas

Use this section when something is slow right now. It has a runbook, commands, a query, formulas and a review checklist.

### Runbook: is it thread pool starvation?

"Which tool do I start first?" Neha asked.

"None," Kavita said. "First, look at the numbers that we already have."

```mermaid
flowchart TD
  S["p99 up, CPU low,<br/>dependencies look normal"] --> A{"Thread pool queue<br/>above zero for minutes?"}
  A -->|"No"| X["Not starvation:<br/>check locks, GC pauses,<br/>connection pool waits"]
  A -->|"Yes"| B{"Thread count<br/>climbing slowly?"}
  B -->|"Yes"| C["Starvation:<br/>run dotnet-stack report"]
  B -->|"No, flat and high"| D["Check MaxThreads cap,<br/>lock contention, CPU limit"]
  C --> E{"Stacks stop in<br/>GetResultCore or Wait?"}
  E -->|"Yes"| F["Sync-over-async:<br/>find the caller, make it async"]
  E -->|"No"| G["Sync IO or locks:<br/>collect waithandle events"]
```

*Start with numbers that you already export, confirm with stacks (what each thread is doing), and only then use dumps.*

These are the signs, starting with the cheapest to see:

1. **Request time rises, but the time of calls to other services does not.** The difference is time spent waiting in a queue inside the process. For example, on 1 December a page took 14 seconds, and a typical carrier call took 240 ms.
2. **`dotnet.thread_pool.queue.length` stays above zero** and **`dotnet.thread_pool.thread.count` rises by one or two a second**, with CPU well below 100%.
3. **`dotnet.thread_pool.work_item.count`** (finished items, a counter) grows slowly compared with normal.
4. **Stacks** show many pool threads in `GetResultCore`, `InternalWaitCore`, `ManualResetEventSlim.Wait` or `Monitor.Wait`.

**Edge cases and exceptions:**

- **A full connection pool looks similar from outside.** p99 up, CPU low, other services "normal". But with async code, requests that wait for one of SqlClient's default 100 pooled connections hold no thread, so the thread pool queue stays at zero. Check the database client's pool numbers, and look for connections that are not disposed (closed).
- **Locks give a high, flat thread count, not a rising one**, and stacks in `Monitor.Enter`. This is the right-hand branch of the runbook.

### Commands

`dotnet-counters` reads the `System.Runtime` meter on .NET 9+ apps. On .NET 8 it uses the older EventCounters, where the names are different (`ThreadPool Queue Length`, `ThreadPool Thread Count`). From .NET 10 SDK 10.0.100 you can run the tools without installing them, through `dnx`.

```bash
# List .NET processes you can attach to
dnx dotnet-counters ps

# Starvation view: thread pool, CPU, contention, GC pauses
dnx dotnet-counters monitor -n TrackingApi --refresh-interval 1 \
  --counters "System.Runtime[dotnet.thread_pool.thread.count,dotnet.thread_pool.queue.length,dotnet.thread_pool.work_item.count,dotnet.process.cpu.count,dotnet.process.cpu.time,dotnet.monitor.lock_contentions,dotnet.gc.pause.time],Microsoft.AspNetCore.Hosting,Microsoft.AspNetCore.Server.Kestrel"

# Memory view: what the GC owns versus what the process uses
dnx dotnet-counters monitor -n TrackingApi \
  --counters "System.Runtime[dotnet.process.memory.working_set,dotnet.gc.last_collection.memory.committed_size,dotnet.gc.last_collection.heap.size,dotnet.gc.collections]"

# Record to a file for the incident review
dnx dotnet-counters collect -n TrackingApi --format csv -o burst.csv \
  --counters System.Runtime,Microsoft.AspNetCore.Hosting,System.Net.Http

# Where are the pool threads stuck?
dnx dotnet-stack report -n TrackingApi > stacks.txt

# Intermittent blocking: WaitHandleWait events (.NET 9+) for 30 seconds
dnx dotnet-trace collect -n TrackingApi --clrevents waithandle \
  --clreventlevel verbose --duration 00:00:30
```

These are the ASP.NET Core and network numbers that sit next to the runtime numbers:

| Meter | Instrument | What it tells you during starvation |
|---|---|---|
| `Microsoft.AspNetCore.Hosting` | `http.server.active_requests` | Requests in progress pile up |
| `Microsoft.AspNetCore.Server.Kestrel` | `kestrel.queued_connections`, `kestrel.queued_requests` | Connections or HTTP/2 streams that wait to start |
| `Microsoft.AspNetCore.RateLimiting` | `aspnetcore.rate_limiting.queued_requests`, `aspnetcore.rate_limiting.requests` | The limiter is queueing or rejecting |
| `System.Net.Http` | `http.client.request.time_in_queue` | Outgoing calls that wait for a connection, a different problem |
| `System.Net.Http` | `http.client.request.duration` | The other service's own time, to compare with the request time |

When the problem is a hang (nothing responds) and not a slowdown, a dump answers what stacks cannot. `dotnet-dump analyze` with `threadpool`, `parallelstacks` and `dumpasync` is shown step by step in [Weekly hang with an empty sync-block table](#sa-m20/h-q976-weekly-hang-with-an-empty-sync-block-table) and [dumpasync and the 100-second reservations hang](#sa-m20/h-q977-dumpasync-and-the-100-second-reservations-hang). Treat every dump as personal data.

**Using the tools with a chiseled container.** On 1 December Kavita could open a console on a replica, because `tracking-api` still ran on a large SDK-based image. After it moves to a chiseled (very small) image ([Ch 7](#net-hosting-aot)), there is no shell to enter. So plan to connect from outside:

- **Repeat the problem with the same limits** (`--cpus`, `--memory`) in a test environment. Start the app with `DOTNET_DiagnosticPorts` pointing at a socket on a shared volume (disk). This is how ParcelPath measured the problem on the afternoon of 1 December.
- **Run dotnet-monitor as a sidecar** that shares a volume with the app. Give it rules that collect data when a counter crosses a limit. On Container Apps, a sidecar container and a shared temporary volume do the job of a native sidecar on AKS. This is shape only — check the current Container Apps docs. The AKS version is in [Evidence before an OOMKill in chiseled pods](#sa-m20/h-q980-evidence-before-an-oomkill-in-chiseled-pods).
- **Export the metrics all the time**, so most incidents do not need a tool at all (implementation 6, below).

### KQL: request time versus dependency time

The quickest proof in production needs no tools, only Application Insights. If requests get slower but their calls to other services do not, the time was spent waiting in a queue in the process. This shows the shape only, so check your table and column names.

The query language is taught in [KQL for production forensics](#sre-kql).

```kusto
// Shape only: workspace-based Application Insights tables
let startTime = datetime(2026-12-01 11:30);
let endTime = datetime(2026-12-01 12:45);
AppRequests
| where TimeGenerated between (startTime .. endTime)
| where AppRoleName == "tracking-api" and Name startswith "GET /v1/tracking"
| join kind=leftouter (
    AppDependencies
    | where TimeGenerated between (startTime .. endTime)
    | where AppRoleName == "tracking-api"
    | summarize DepMs = sum(DurationMs) by OperationId
  ) on OperationId
| extend InProcessMs = DurationMs - coalesce(DepMs, 0.0)
| summarize p99RequestMs = percentile(DurationMs, 99),
            p99DependencyMs = percentile(DepMs, 99),
            p99InProcessMs = percentile(InProcessMs, 99)
  by bin(TimeGenerated, 1m)
| render timechart
```

On Tuesday this showed `p99InProcessMs` following `p99RequestMs` almost exactly. Remember that sampled telemetry (only some requests are recorded) counts too few. Look at the shape of the graph, not the totals.

### Formulas

**Threads a blocking design needs** (Little's law, L = λW):

```text
threads ~= requests per second x seconds blocked

Tuesday 1 December, per replica (illustrative):
  traffic            1,100 req/s over 12 replicas
  share per replica  ~90 req/s
  carrier ETA call   0.24 s, blocked in GetResult
  threads needed     90 x 0.24 = ~22, more on a slow tail
  pool minimum       1  (0.5 vCPU rounds up to 1)
  injection rate     ~1-2 threads/s past the first few
  time to catch up   10-20 s, while the queue grows;
                     restarts and new replicas repeat it
```

**Threads that an async design needs** depend on the CPU time, not the waiting time:

```text
busy threads ~= requests per second x CPU seconds each

Peak week after the fix, per replica (illustrative):
  2,500 req/s over 30 replicas = ~85 req/s
  85 req/s x 0.003 s CPU  = ~0.3 busy threads
  in-flight requests      = 85 x 0.24 = ~20
  (in flight, but holding no thread while they wait)
```

**Waiting time in the queue during starvation**: when work arrives faster than it finishes, the queue grows every second.

- A replica finishes 30 requests a second and 90 arrive.
- The queue grows by 60 a second.
- After 30 seconds, a new request waits behind about 1,800 items.
- At 30 a second, that is a 60-second wait.

In practice, probes fail and clients give up before that. The important point is the shape: **starvation latency grows with time, not only with load**. That is why p99 rose in steps.

**Container memory budget**:

```text
limit                      L
GC heap hard limit         0.75 x L  (default)
left for everything else   0.25 x L
  thread stacks            threads x touched stack
  native                   TLS, sockets, drivers
  runtime                  JIT code, assemblies
```

For a 4 Gi replica, that is 3 GiB for the GC heap and 1 GiB for the rest. A service that uses a native (non-.NET) library may need a smaller share for the GC (`System.GC.HeapHardLimitPercent`). Never make it larger without measuring.

```mermaid
pie title tracking-api replica memory at peak, 4 GiB limit, MiB, illustrative
  "GC heap committed" : 1380
  "Thread stacks touched" : 40
  "Native: TLS, sockets, SQL client" : 210
  "Runtime, JIT code, assemblies" : 170
  "Headroom" : 2296
```

*After the fix, the heap follows the live data with DATAS, and the replica has a lot of free space. Before the fix, 130 blocked requests also each held response buffers.*

> **Mini-challenge:** after the fix, a 2 vCPU replica handles about 85 requests a second at peak with a p99 of 240 ms. Someone suggests going back to 0.5 vCPU replicas and raising the maximum from 30 to 120, "because the code is async now". What do you check before you agree?
>
> <details><summary>Answer</summary>
>
> Three things. First, **every** blocking path, not only the delivery-window enricher: libraries, logging, a token fetched on first use, any synchronous Redis or SQL call. At 0.5 vCPU the pool starts with one thread, so one remaining blocking call on a slow day brings 1 December back. At 2 vCPU there is more room for new threads to catch up.
>
> Second, the **GC mode**: a replica that sees one processor runs Workstation GC. That is fine for small heaps, but it changes pause behaviour. So measure p99 during bursts, not the average.
>
> Third, **costs per replica**: four times the replicas means four times the connection pools, caches, warm-up work and probes, and more connections to Azure SQL and Redis.
>
> Run a burst load test with a slow `carrier-gateway` at 0.5 vCPU. If it passes with a thread pool queue of zero, it is a valid way to save money. If it does not, the 2 vCPU size is paying for safety, not only for CPU. For this decision in general, see [Two-vCPU or eight-vCPU pods for a .NET API](#sa-m09/h-q435-two-vcpu-or-eight-vcpu-pods-for-a-net-api).
>
> </details>

### Template: the async review checklist

ParcelPath added this to the pull request template for every service that answers requests. If you only have two minutes, check the first three rows. Each of them points straight at the change of 1 December:

| Check | Why |
|---|---|
| No `.Result`, `.Wait()`, `GetAwaiter().GetResult()` or `Task.WaitAll` outside `Main` | Sync-over-async starves the pool |
| Every async method that does I/O takes a `CancellationToken` and passes it on | Cancelled requests stop working |
| Every call to another service has a budget (token or resilience pipeline) | No call can use all the request's time |
| No `async void` except event handlers | Its exceptions crash the process |
| No fire-and-forget (start and do not wait) unless something watches for failures | Exceptions that nobody sees are lost |
| `ValueTask` is awaited once, never stored or shared | Pooled sources are reused |
| Channels and queues have a size limit, with a written rule for when full | Bursts become backpressure, not used memory |
| `SemaphoreSlim` released in `finally`, waited for with the token | Permits are not lost |
| Rented arrays returned once, in `finally`; cleared if they held personal data | No double return, no data leak |
| `stackalloc` size comes from a fixed number | Input cannot cause a stack overflow |
| No `[ThreadStatic]` value read across an `await` | You may continue on another thread |

## Azure and code implementation

Here the fixes become real code and settings.

> [!CAUTION]
> Don't call `.Result` or `.Wait()` in request code. It blocks a thread and can starve the pool.

### 1. C#: async all the way through the enricher chain

The interface changes first, then each enricher. This changed 14 files in the tracking API and the `ParcelPath.Common` package.

```csharp
// The new contract: async, cancellable, cheap when it completes synchronously
public interface ITrackingEnricher
{
    ValueTask EnrichAsync(TrackingView view, CancellationToken ct);
}

public sealed class DeliveryWindowEnricher(ICarrierEtaClient carrierEta,
    ILogger<DeliveryWindowEnricher> log)
    : ITrackingEnricher
{
    private static readonly TimeSpan Budget = TimeSpan.FromMilliseconds(250);

    public async ValueTask EnrichAsync(TrackingView view, CancellationToken ct)
    {
        using var budget = CancellationTokenSource.CreateLinkedTokenSource(ct);
        budget.CancelAfter(Budget);
        try
        {
            var eta = await carrierEta.GetEtaAsync(view.CarrierCode, view.TrackingNumber, budget.Token);
            view.EstimatedWindow = eta is null ? null : DeliveryWindow.From(eta);
        }
        catch (OperationCanceledException) when (!ct.IsCancellationRequested)
        {
            // Our budget expired but the caller is still waiting: degrade, don't fail
            view.EstimatedWindow = null;
            view.EstimatedWindowStatus = WindowStatus.Updating;
            log.LogWarning("Delivery window over budget for {Carrier}", view.Carrier);
        }
    }
}

// The orchestrator awaits each enricher; cache-hit enrichers finish synchronously
public sealed class TrackingService(
    ISnapshotStore snapshots, IEnumerable<ITrackingEnricher> enrichers)
{
    public async Task<TrackingView?> GetAsync(string trackingNumber, CancellationToken ct)
    {
        var view = await snapshots.GetAsync(trackingNumber, ct);
        if (view is null) return null;
        foreach (var enricher in enrichers)
            await enricher.EnrichAsync(view, ct);
        return view;
    }
}
```

The enrichers run one after another, because two of them depend on earlier ones. If they were independent, `Task.WhenAll` over `AsTask()` calls, each with the same token, would run them in parallel.

> **Watch out!** When an interface becomes async, check the *callers of its callers*. One `IHostedService.StartAsync` in the tracking API called the old synchronous `Warm()` method of the snapshot cache and blocked start-up. In .NET 10 the right fix was to make the warm-up truly async and let the host start ([Cache warm-up no longer blocks start-up in .NET 10](#sa-m09/h-q447-cache-warm-up-no-longer-blocks-start-up-in-net-10)).

### 2. C#: the endpoint, with a timeout and a concurrency limit

```csharp
using System.Threading.RateLimiting;
using Microsoft.AspNetCore.Http.Timeouts;

var builder = WebApplication.CreateBuilder(args);

builder.Services.AddRequestTimeouts(o =>
{
    o.AddPolicy("tracking", new RequestTimeoutPolicy
    {
        Timeout = TimeSpan.FromMilliseconds(800),
        TimeoutStatusCode = StatusCodes.Status503ServiceUnavailable
    });
});

builder.Services.AddRateLimiter(o =>
{
    o.RejectionStatusCode = StatusCodes.Status503ServiceUnavailable;
    o.AddConcurrencyLimiter("tracking-inflight", l =>
    {
        l.PermitLimit = 400;      // illustrative: measured per 2 vCPU replica
        l.QueueLimit = 100;       // short queue: wait briefly or fail fast
        l.QueueProcessingOrder = QueueProcessingOrder.OldestFirst;
    });
});

builder.Services.AddHttpClient<ICarrierEtaClient, CarrierEtaClient>(c =>
    c.BaseAddress = new Uri(builder.Configuration["Carriers:EtaBaseUrl"]!));
// Resilience handlers for this client are configured in Ch 5
builder.Services.AddScoped<ITrackingEnricher, DeliveryWindowEnricher>();  // not singleton: typed clients are transient

var app = builder.Build();

app.UseRouting();
app.UseRateLimiter();
app.UseRequestTimeouts();          // after UseRouting

app.MapGet("/v1/tracking/{trackingNumber}",
        async (string trackingNumber, TrackingService tracking, CancellationToken ct) =>
            await tracking.GetAsync(trackingNumber, ct) is { } view
                ? Results.Ok(view)
                : Results.NotFound())
   .WithRequestTimeout("tracking")
   .RequireRateLimiting("tracking-inflight");

app.Run();
```

The minimal API's `CancellationToken` parameter is `HttpContext.RequestAborted`, which the timeout middleware cancels at 800 ms. The limiter's `PermitLimit` came from Deepak's load test: the number of requests in progress at which p99 started to rise, plus some extra space.

Limits shared across replicas, and limits per retailer, are a separate design ([Distributed limits: Azure Managed Redis](#sd-resilience/h-distributed-limits-azure-managed-redis)).

### 3. C#: the scan buffer with real backpressure

`carrier-gateway` uses the same ideas for writes. Carriers send scans to it in bursts, and it puts them on Service Bus, where `scan-ingest-worker` picks them up. It confirms a scan only after Service Bus accepts it. It sends them in batches to save work, and pushes back when its buffer is full.

```csharp
using System.Threading.Channels;
using Azure.Messaging.ServiceBus;

public sealed record ScanEnvelope(CarrierScan Scan, TaskCompletionSource Done);

public sealed class ScanBuffer
{
    private readonly Channel<ScanEnvelope> _queue = Channel.CreateBounded<ScanEnvelope>(
        new BoundedChannelOptions(capacity: 2_000)
        {
            FullMode = BoundedChannelFullMode.Wait,   // backpressure, never drop
            SingleReader = true                       // exactly one ScanPublisher
        });

    public ChannelReader<ScanEnvelope> Reader => _queue.Reader;

    /// <returns>false if the buffer stayed full or publishing failed:
    /// the endpoint answers 503 with Retry-After.</returns>
    public async Task<bool> SubmitAsync(CarrierScan scan, CancellationToken ct)
    {
        // RunContinuationsAsynchronously: completing this must not run the
        // request's continuation inline on the publisher's thread
        var done = new TaskCompletionSource(TaskCreationOptions.RunContinuationsAsynchronously);

        using var wait = CancellationTokenSource.CreateLinkedTokenSource(ct);
        wait.CancelAfter(TimeSpan.FromMilliseconds(100));
        try
        {
            await _queue.Writer.WriteAsync(new ScanEnvelope(scan, done), wait.Token);
        }
        catch (OperationCanceledException) when (!ct.IsCancellationRequested)
        {
            return false;
        }

        try
        {
            await done.Task.WaitAsync(ct);   // acknowledged only once Service Bus has it
        }
        catch (Exception) when (!ct.IsCancellationRequested)
        {
            return false;                    // publish failed: 503, the carrier retries
        }
        return true;
    }
}

public sealed class ScanPublisher(ScanBuffer buffer, ServiceBusSender sender,
    ILogger<ScanPublisher> log) : BackgroundService
{
    protected override async Task ExecuteAsync(CancellationToken stoppingToken)
    {
        var batch = new List<ScanEnvelope>(capacity: 100);
        var reader = buffer.Reader;

        while (await reader.WaitToReadAsync(stoppingToken))
        {
            while (batch.Count < 100 && reader.TryRead(out var item))
                batch.Add(item);
            try
            {
                using ServiceBusMessageBatch messages =
                    await sender.CreateMessageBatchAsync(stoppingToken);
                foreach (var e in batch)
                {
                    if (!messages.TryAddMessage(ScanMessages.ToMessage(e.Scan)))
                        throw new InvalidOperationException("Scan batch exceeded the size limit");
                }
                await sender.SendMessagesAsync(messages, stoppingToken);
                foreach (var e in batch) e.Done.TrySetResult();
            }
            catch (Exception ex)
            {
                log.LogError(ex, "Publishing {Count} scans failed", batch.Count);
                foreach (var e in batch) e.Done.TrySetException(ex);   // carriers get 503 and retry
            }
            finally
            {
                batch.Clear();
            }
        }
    }
}

// Endpoint: 202 when durable, 503 with Retry-After when the buffer pushes back
app.MapPost("/v1/scans", async (CarrierScan scan, ScanBuffer buffer,
        HttpResponse response, CancellationToken ct) =>
{
    if (await buffer.SubmitAsync(scan, ct)) return Results.Accepted();
    response.Headers.RetryAfter = "2";
    return Results.StatusCode(StatusCodes.Status503ServiceUnavailable);
});
```

Register `ScanBuffer` as a singleton and `ScanPublisher` with `AddHostedService`. Since .NET 6, an exception that nobody handles in a `BackgroundService` stops the host by default. That is what you want here: a dead publisher with a full buffer would make every writer wait for ever.

The `RunContinuationsAsynchronously` flag matters more than it seems. Without it, finishing 100 waiting requests would run their next code on the publisher's thread, one after another ([Inline TaskCompletionSource continuations freeze the feed](#sa-m09/h-q404-inline-taskcompletionsource-continuations-freeze-the-feed)). Clean shutdown with work in progress is in [Ten-minute batches killed on every deployment](#sa-m09/h-q448-ten-minute-batches-killed-on-every-deployment).

Service Bus batching and message settlement are in [Service Bus](#messaging-service-bus).

### 4. C#: spans and pooled buffers where they earn their keep

Tracking numbers arrive from retailers with spaces, dashes and small letters. Cleaning them happens on every lookup. So it is worth doing without creating anything more than the final cache key.

```csharp
using System.Buffers;

public static class TrackingNumber
{
    private static readonly SearchValues<char> Allowed =
        SearchValues.Create("ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789");

    public const int MaxLength = 32;

    public static bool TryNormalise(ReadOnlySpan<char> raw, Span<char> dest, out int written)
    {
        written = 0;
        foreach (var c in raw)
        {
            if (c is ' ' or '-') continue;
            var upper = char.ToUpperInvariant(c);
            if (!Allowed.Contains(upper) || written == dest.Length) return false;
            dest[written++] = upper;
        }
        return written >= 8;
    }
}

// In the endpoint: a fixed-size stack buffer, never sized from the input
Span<char> buffer = stackalloc char[TrackingNumber.MaxLength];
if (!TrackingNumber.TryNormalise(trackingNumber, buffer, out var length))
    return Results.BadRequest();
var key = new string(buffer[..length]);   // the one allocation: the cache key
```

The `label-print` Azure Functions app (isolated worker) writes PDF labels into pooled buffers. Labels contain names and addresses, so Sanjay's rule applies:

```csharp
public async Task WriteLabelAsync(Label label, Stream output, CancellationToken ct)
{
    byte[] rented = ArrayPool<byte>.Shared.Rent(LabelRenderer.EstimateSize(label));
    try
    {
        int length = LabelRenderer.Render(label, rented);       // writes rented[0..length]
        await output.WriteAsync(rented.AsMemory(0, length), ct); // Memory, not Span, across await
    }
    finally
    {
        ArrayPool<byte>.Shared.Return(rented, clearArray: true); // personal data: clear it
    }
}
```

`Render` is synchronous and takes a `Span<byte>`. The `await` uses `Memory<byte>`. The array goes back only after the write has finished.

### 5. Container Apps: replica size and runtime settings

Manoj changed the tracking API's container from 0.5 vCPU and 1 Gi to 2 vCPU and 4 Gi, and kept the range of 12 to 30 replicas. This shows the shape only. Check the current docs for the API version and the CPU and memory pairs that your workload profile allows.

```bicep
// Shape only: check the current Microsoft.App API version and allowed sizes
resource trackingApi 'Microsoft.App/containerApps@2025-01-01' = {
  name: 'ca-tracking-api'
  location: location
  identity: { type: 'UserAssigned', userAssignedIdentities: { '${trackingIdentity.id}': {} } }
  properties: {
    environmentId: containerEnv.id
    template: {
      containers: [
        {
          name: 'tracking-api'
          image: '${acrLoginServer}/tracking-api:${imageTag}'
          resources: { cpu: json('2.0'), memory: '4Gi' }   // runtime sees 2 processors
          env: [
            // Peak-week floor only, removal ticket dated 31 January. Hex: 0x10 = 16
            { name: 'DOTNET_ThreadPool_ForceMinWorkerThreads', value: '0x10' }
          ]
          probes: [
            { type: 'Liveness',  httpGet: { path: '/healthz/live',  port: 8080 }, periodSeconds: 10 }
            { type: 'Readiness', httpGet: { path: '/healthz/ready', port: 8080 }, periodSeconds: 5 }
          ]
        }
      ]
      scale: {
        minReplicas: 12      // illustrative: pre-scaled for peak week
        maxReplicas: 30      // same range as before, bigger replicas
        rules: [
          { name: 'http-concurrency', http: { metadata: { concurrentRequests: '300' } } }
        ]
      }
    }
  }
}
```

Three details from the review:

- **Liveness checks only the process.** `/healthz/live` does not call Redis, SQL or the carrier, so a slow service cannot cause healthy replicas to restart. Readiness may check those services. The general rules are in [5. C#: probe endpoints and graceful shutdown in ASP.NET Core](#k8s-pod-lifecycle/h-5-c-probe-endpoints-and-graceful-shutdown-in-asp-net-core).
- **GC values in environment variables are hexadecimal.** `0x10` is 16. `DOTNET_GCHeapHardLimitPercent=70` would mean 0x70, which is 112.
- **The GC keeps its defaults**: Server GC from the Web SDK, DATAS from .NET 10, and a hard limit of 75% of 4 Gi. The tracking API uses little native memory, so there is nothing to tune. `label-print`, which uses a native PDF library, lowers `System.GC.HeapHardLimitPercent` instead.

The project file writes down the choice, so a reviewer does not need to know the defaults:

```xml
<PropertyGroup>
  <TargetFramework>net10.0</TargetFramework>
  <!-- Defaults for ASP.NET Core, stated on purpose -->
  <ServerGarbageCollection>true</ServerGarbageCollection>
  <ConcurrentGarbageCollection>true</ConcurrentGarbageCollection>
  <!-- DATAS is on by default with Server GC on .NET 9+: do not set GarbageCollectionAdaptationMode -->
</PropertyGroup>
```

The app also logs what the runtime really chose, once, at start-up:

```csharp
var minWorkers = 0;
ThreadPool.GetMinThreads(out minWorkers, out _);
app.Logger.LogInformation(
    "Runtime: processors {Processors}, server GC {ServerGc}, min worker threads {MinWorkers}, GC heap limit {HeapLimit} bytes",
    Environment.ProcessorCount, System.Runtime.GCSettings.IsServerGC, minWorkers,
    GC.GetGCMemoryInfo().TotalAvailableMemoryBytes);
```

### 6. OpenTelemetry: export the runtime meters and alert on the queue

On .NET 9+, the runtime publishes the `System.Runtime` meter itself. The OpenTelemetry SDK only needs to subscribe to it by name. The pipeline (distro, Collector, sampling) is ParcelPath's standard one, taught in [Getting it into Azure: the distros, SDK 3.x and direct OTLP](#sre-otel/h-getting-it-into-azure-the-distros-sdk-3-x-and-direct-otlp).

```csharp
// Shape only: the exporter comes from the team's standard OpenTelemetry set-up
builder.Services.AddOpenTelemetry()
    .WithMetrics(metrics => metrics
        .AddMeter("System.Runtime")                       // thread pool, GC, CPU, memory
        .AddMeter("Microsoft.AspNetCore.Hosting")         // http.server.*
        .AddMeter("Microsoft.AspNetCore.Server.Kestrel")  // kestrel.queued_*
        .AddMeter("Microsoft.AspNetCore.RateLimiting")    // limiter queue and rejections
        .AddMeter("System.Net.Http"));                    // http.client.*
```

This is the alert that ParcelPath added for every service that answers requests:

| Signal | Condition (illustrative) | Severity |
|---|---|---|
| `dotnet.thread_pool.queue.length` | above 50 on any replica for 2 minutes | Page the owning team |
| `dotnet.thread_pool.thread.count` | above 8 × processors for 10 minutes | Ticket: something is blocking |
| `aspnetcore.rate_limiting.requests` with a rejection result | above 1% of requests for 5 minutes | Page: capacity or a stuck dependency |
| `dotnet.process.memory.working_set` minus `dotnet.gc.last_collection.memory.committed_size` | rising for 1 hour | Ticket: native growth |

The SRE track covers alert design, burn rates and routing: [SLIs, SLOs, SLAs and error budgets](#sre-slos) and [Azure Monitor architecture and cost](#sre-azure-monitor).

### 7. The build: analysers that catch it before review

Rules are cheaper than reviews. This is ParcelPath's shared `.editorconfig` for projects that answer requests:

```ini
# Sync-over-async and friends
dotnet_diagnostic.CA1849.severity = error   # call async methods when in an async method
dotnet_diagnostic.CA2012.severity = error   # use ValueTasks correctly
dotnet_diagnostic.CA2016.severity = warning # forward the CancellationToken
dotnet_diagnostic.VSTHRD002.severity = error # avoid problematic synchronous waits
dotnet_diagnostic.VSTHRD100.severity = error # avoid async void methods

# ConfigureAwait: off for apps, on for libraries (set in the library's own .editorconfig)
dotnet_diagnostic.CA2007.severity = none
```

The `VSTHRD` rules come from the `Microsoft.VisualStudio.Threading.Analyzers` package (shape only — check the current rule list and severities). With `TreatWarningsAsErrors` in the pipeline, Neha's delivery-window change would have failed the build, with a message that explained why.

That is a much kinder teacher than a 14-second lunch time. Ch 9 and Ch 10 cover the pipeline side, and the burst load test as a release gate. See [Azure DevOps multi-stage YAML pipelines](#net-azure-devops) and [Testing and quality gates for .NET services](#net-testing).

### Production checklist

- [ ] No synchronous waits on tasks in request code. Analysers report them as errors.
- [ ] Every I/O method takes a `CancellationToken` and passes it on.
- [ ] Every public endpoint has a request timeout policy. Every call to another service has a budget.
- [ ] When the budget ends, optional data is left out, and required data fails fast.
- [ ] A concurrency limiter protects each replica, with a short queue and a 503.
- [ ] Queues in the process have a size limit, with written behaviour for when full.
- [ ] Liveness probes do not call other services.
- [ ] APIs where latency matters run on replicas where the runtime sees at least two processors, or have passed a burst test at a smaller size.
- [ ] Start-up logs the processors, GC mode, pool minimum and GC memory limit.
- [ ] `System.Runtime`, Hosting, Kestrel, rate limiting and HTTP client meters are exported.
- [ ] Alerts fire on the thread pool queue and on native memory growth.
- [ ] Any `MinThreads` floor has an owner and a removal date.
- [ ] Rented buffers that held personal data are cleared when returned.
- [ ] A burst load test with a slow dependency runs before every release in the peak season.
- [ ] Dumps are treated as personal data, with a written process to take and delete them.

## War stories

These short stories show what goes wrong when the ideas in this chapter are missed. Each one ends with a lesson you can reuse.

> **War story:** *The 14-second Tuesday.* This is ParcelPath's own, on your first day. One `.GetAwaiter().GetResult()` on a carrier ETA call, inside a synchronous interface, tested with finished tasks and never load-tested. At lunch time there were about 4 million lookups an hour. Each 0.5 vCPU replica started with one worker thread and needed dozens. p99 rose in steps to 14 s at 12:10, with CPU at 18%. Scaling from 12 to 30 replicas only added more starving replicas, and the probes on the starved pool restarted them. `dotnet-counters` showed the cause at 12:27, a rollback at 12:31 ended it, and `dotnet-stack` proved how it happened that afternoon. **Lesson:** treat "p99 up, CPU low" as starvation until you prove it is not. Make interfaces async, size replicas for the runtime, and export the queue length.

> **War story:** *The minimum that filled the container.* A team at another company fixed a starvation incident by setting `MinThreads` to 1,000, and moved on. Two years later, the service ran 700 threads all the time. Its memory had slowly grown to the container limit. Then a deployment that added a native library pushed it over. Every pod was OOMKilled within an hour. The first blocking call was still there. **Lesson:** a minimum on the thread pool is only a temporary patch. Set a date to remove it, and fix the blocking code behind it.

> **War story:** *The address on someone else's label.* A label service borrowed buffers from `ArrayPool<byte>.Shared` and returned them without clearing them. A bug wrote fewer bytes than it reported. So the end of the previous label, with another customer's address, was sent to a printer. **Lesson:** a pooled buffer is shared memory. Keep track of the length you wrote, and clear buffers with personal data when you return them.

> **War story:** *The queue that ate the pod.* A service that received events put them on a channel with no size limit and confirmed them at once. A slowdown further on let the channel grow to millions of items. The pod was OOMKilled, and every confirmed event in memory was lost. **Lesson:** give every queue in the process a size limit, decide what "full" means for the business, and confirm only what is safely stored.

## Interview corner

Use this section to practise. Each question comes with a model answer, so try your own answer first.

**Q1. Why does sync-over-async cause high latency with low CPU, and why doesn't scaling out fix it?**

Each request takes a pool thread and blocks it in `.Result` while the I/O is running. The I/O finishes on the network, but its continuation also needs a pool thread. All are blocked, so it waits behind new requests.

The pool starts with the processor count. After that, it adds threads slowly, about one or two a second after a quick first rise. So latency grows with time, while CPU stays low because the threads are waiting, not working.

Scaling out adds replicas that each start with a very small pool, get their share of the burst at once, and starve in the same way. If probes use the same pool, restarts make it worse.

The fix is async all the way. A higher `MinThreads` is only a temporary patch. I would prove it with `dotnet-counters` (queue length up, thread count rising slowly) and `dotnet-stack` (threads in `GetResultCore`).

**Q2. When would you return `ValueTask` instead of `Task`?**

When the method is called very often and usually finishes without waiting, such as a cache hit or a buffered read, and callers will await it exactly once. It avoids creating a task on the fast path, and can use a pooled source on the waiting path.

The price is strict rules: never await it twice, never store it, and never read `.Result` before it finishes. A pooled source is reused, so a second reader can get another caller's result. For public APIs and most app code, I return `Task`.

I would change only after measurements show that the allocations matter.

**Q3. Do you need `ConfigureAwait(false)` in ASP.NET Core?**

Not in application code. ASP.NET Core has no synchronisation context, so continuations already run on any pool thread, and `ConfigureAwait(false)` changes nothing. In libraries that may run under WPF, WinForms or classic ASP.NET, I still use it, because there it avoids deadlocks and extra jumps back to the context.

It never fixes sync-over-async on ASP.NET Core: the blocked thread is still blocked. .NET 8's `ConfigureAwaitOptions` adds `ForceYielding` and `SuppressThrowing` for low-level code.

**Q4. How do you implement a timeout on a downstream call correctly?**

With cancellation, not by giving up on the wait. I create a linked token source from the request's token, call `CancelAfter` with the call's budget, pass the linked token to the call, and dispose the source.

If the budget ends while the request is still alive, I show less for optional data, or fail fast for required data. If the request's own token fired, I let the exception continue.

`Task.WhenAny` with a delay, or `WaitAsync`, only stop the waiting: the call keeps running and keeps its connection. At the endpoint, the request timeouts middleware cancels `RequestAborted` at the endpoint's limit. `HttpClient.Timeout`'s default of 100 seconds stays as a last safety limit.

**Q5. Bounded or unbounded channel, and which full mode?**

Almost always bounded. An unbounded channel turns a slow consumer into memory with no limit, and finally an OOMKill, which loses everything that was confirmed. The full mode is a business choice.

`Wait` gives backpressure. It is right when the producer can slow down or be told to retry, as when ParcelPath's carrier webhooks get 503 with `Retry-After`. `DropOldest` or `DropNewest` suit data where only the latest value matters, such as positions or telemetry.

Nothing that has been confirmed or billed may be dropped. I would also make sure that a failed consumer stops the host or raises an alert. This is because a dead consumer with a full bounded channel makes every writer hang.

**Q6. A container is OOMKilled but the managed heap is well under its limit. What's happening?**

The GC's heap hard limit, by default 75% of the container limit, covers only the GC heap. The kernel counts the whole process: native memory from TLS, drivers or native libraries, thread stacks, compiled code and the runtime.

If these grow, usually with more requests at once, the process passes the container limit. The kernel kills it, with no exception and no dump. I would compare `dotnet.process.memory.working_set` with `dotnet.gc.last_collection.memory.committed_size` to see the part that is not GC.

I would limit the number of requests at once and plan the 25% on purpose. I would collect evidence from outside the container before the limit is reached, for example with a dotnet-monitor sidecar.

**Q7. What is DATAS, and when would you turn it off?**

Dynamic Adaptation To Application Sizes. It is a Server GC mode, on by default since .NET 9. It starts with one heap, grows and shrinks the number of heaps with load, and limits the gen0 budget from the size of live data.

So the heap follows the app, not the machine's cores. Learn's tests show 2–3% lower peak throughput for over 80% less working set.

I would keep it on for most services in containers. Take a service where latency matters, with traffic bursts and its own spare memory. There, I would first tune it (a lower target TCP, larger gen0 growth in .NET 10).

If p99 in bursts still misses the SLO, I would change that one service to classic Server GC. I would set a memory limit and a limited number of heaps. I would never turn it off for all services to get a better test score.

## Check your understanding

1. **p99 latency is up, CPU is at 18% and every other service's call time looks normal. What do you measure first?**

<details><summary>Answer</summary>

The thread pool: `dotnet.thread_pool.queue.length` and `dotnet.thread_pool.thread.count`. A queue above zero with a slowly rising thread count is starvation. Then `dotnet-stack` shows where the threads are blocked.

</details>

2. **A container has a 1.5 vCPU limit. What does `Environment.ProcessorCount` return, and why does it matter?**

<details><summary>Answer</summary>

2, because the limit is rounded up. It sets the thread pool's minimum and, with Server GC, the maximum number of heaps. At 0.5 or 1 vCPU it would be 1: one starting worker and Workstation GC.

</details>

3. **Does `ConfigureAwait(false)` fix sync-over-async in an ASP.NET Core app?**

<details><summary>Answer</summary>

No. ASP.NET Core has no synchronisation context, so there is no deadlock to fix. The blocked thread is still blocked, and the pool still starves. The fix is to await all the way.

</details>

4. **You wrap a carrier call in `Task.WhenAny(call, Task.Delay(250))`. The delay wins. What is the carrier call doing?**

<details><summary>Answer</summary>

It is still running, and still holding its connection. `WhenAny` stops the waiting, not the work. Pass a linked token with `CancelAfter` to the call itself, so it is really cancelled.

</details>

5. **A bounded channel for billable usage events is full. `Wait` or `DropOldest`?**

<details><summary>Answer</summary>

`Wait`, and turn the "full" signal into backpressure that the producer can see (a 503 with `Retry-After`, or slower reading from the broker). Dropping is only for data where only the latest value matters, never for anything confirmed or billed.

</details>

6. **A 4 Gi container is OOMKilled while the GC heap sits at 1.2 GiB. Where do you look?**

<details><summary>Answer</summary>

Outside the GC heap: native memory (TLS, drivers, native libraries), thread stacks and the runtime share the 25% that the GC does not manage. Compare the working set with the GC's committed size over time, and limit whatever grows with the number of requests at once.

</details>

## Key takeaways

1. **"p99 up, CPU low" means waiting, not working.** Check the thread pool queue first.
2. **Sync-over-async starves the pool** on ASP.NET Core. It deadlocks on .NET Framework. Use analysers to ban `.Result` and `.Wait()` in request code.
3. **The pool's minimum is the processor count**, which is the CPU limit rounded up. A 0.5 vCPU replica starts with one worker and Workstation GC.
4. **Above the minimum, threads arrive slowly on purpose.** `MinThreads` is a temporary patch with a date, never the fix.
5. **`await` frees a thread.** Async needs threads for CPU time, not for waiting time.
6. **Return `Task` by default.** Use `ValueTask` on busy paths that mostly finish at once, and await it once.
7. **`ConfigureAwait(false)` is for libraries**. ASP.NET Core has no context to leave.
8. **Every call gets a budget, every request gets a timeout**, and optional data is left out instead of failing.
9. **Give every queue in the process a size limit** and turn "full" into backpressure that the producer can see.
10. **Spans and pooling are for busy paths that you have measured.** Return rented buffers once and clear personal data.
11. **DATAS is the default for Server GC from .NET 9.** .NET 8 services do not have it, so measure memory again after you upgrade.
12. **The GC heap gets 75% of the container limit.** Stacks, native memory and the runtime share the rest.
13. **Prove it with `dotnet-counters`, `dotnet-stack` and `dotnet-trace`**, and export the same meters, so the next incident is a graph and not a search.

## Next steps

- [Ch 3 · ASP.NET Core minimal APIs, middleware and DI](#net-aspnetcore)
- [Ch 5 · HttpClient, resilience and caching](#net-http-resilience)

## Sources

- Microsoft Learn: [Debug ThreadPool starvation](https://learn.microsoft.com/en-us/dotnet/core/diagnostics/debug-threadpool-starvation) and [The managed thread pool](https://learn.microsoft.com/en-us/dotnet/standard/threading/the-managed-thread-pool)
- Microsoft Learn: [Threading config settings](https://learn.microsoft.com/en-us/dotnet/core/runtime-config/threading), including MinThreads, the blocking injection settings and `DefaultStackSize`
- Microsoft Learn: [ASP.NET Core best practices](https://learn.microsoft.com/en-us/aspnet/core/fundamentals/best-practices), on avoiding blocking calls
- Microsoft Learn: [.NET runtime metrics](https://learn.microsoft.com/en-us/dotnet/core/diagnostics/built-in-metrics-runtime), [ASP.NET Core built-in HTTP metrics](https://learn.microsoft.com/en-us/aspnet/core/metrics/http) and [System.Net metrics](https://learn.microsoft.com/en-us/dotnet/core/diagnostics/built-in-metrics-system-net)
- Microsoft Learn: [dotnet-counters](https://learn.microsoft.com/en-us/dotnet/core/diagnostics/dotnet-counters), [dotnet-stack](https://learn.microsoft.com/en-us/dotnet/core/diagnostics/dotnet-stack), [dotnet-trace](https://learn.microsoft.com/en-us/dotnet/core/diagnostics/dotnet-trace) and [dotnet-dump](https://learn.microsoft.com/en-us/dotnet/core/diagnostics/dotnet-dump)
- Microsoft Learn: [Garbage collector config settings](https://learn.microsoft.com/en-us/dotnet/core/runtime-config/garbage-collector), [Workstation and server garbage collection](https://learn.microsoft.com/en-us/dotnet/standard/garbage-collection/workstation-server-gc) and [Dynamic adaptation to application sizes (DATAS)](https://learn.microsoft.com/en-us/dotnet/standard/garbage-collection/datas)
- Microsoft Learn: [Fundamentals of garbage collection](https://learn.microsoft.com/en-us/dotnet/standard/garbage-collection/fundamentals) and [The large object heap](https://learn.microsoft.com/en-us/dotnet/standard/garbage-collection/large-object-heap)
- Microsoft Learn: [Environment.ProcessorCount behaviour on Windows](https://learn.microsoft.com/en-us/dotnet/core/compatibility/core-libraries/6.0/environment-processorcount-on-windows), including `DOTNET_PROCESSOR_COUNT`
- Microsoft Learn: [Request timeouts middleware in ASP.NET Core](https://learn.microsoft.com/en-us/aspnet/core/performance/timeouts) and [Rate limiting middleware in ASP.NET Core](https://learn.microsoft.com/en-us/aspnet/core/performance/rate-limit)
- Microsoft Learn: [System.Threading.Channels](https://learn.microsoft.com/en-us/dotnet/core/extensions/channels) and the [Channel class](https://learn.microsoft.com/en-us/dotnet/api/system.threading.channels.channel)
- Microsoft Learn: [Memory and span usage guidelines](https://learn.microsoft.com/en-us/dotnet/standard/memory-and-spans/memory-t-usage-guidelines) and [ArrayPool](https://learn.microsoft.com/en-us/dotnet/api/system.buffers.arraypool-1)
- Microsoft Learn: [What's new in C# 14](https://learn.microsoft.com/en-us/dotnet/csharp/whats-new/csharp-14) and [What's new in the .NET 11 runtime](https://learn.microsoft.com/en-us/dotnet/core/whats-new/dotnet-11/runtime), on Runtime Async
- Microsoft Learn: code analysis rules [CA1849](https://learn.microsoft.com/en-us/dotnet/fundamentals/code-analysis/quality-rules/ca1849), [CA2007](https://learn.microsoft.com/en-us/dotnet/fundamentals/code-analysis/quality-rules/ca2007), [CA2012](https://learn.microsoft.com/en-us/dotnet/fundamentals/code-analysis/quality-rules/ca2012) and [CA2016](https://learn.microsoft.com/en-us/dotnet/fundamentals/code-analysis/quality-rules/ca2016)
- Microsoft Learn: [Containers in Azure Container Apps](https://learn.microsoft.com/en-us/azure/container-apps/containers) and [Health probes in Azure Container Apps](https://learn.microsoft.com/en-us/azure/container-apps/health-probes)
- .NET Blog: Stephen Toub, [How async/await really works in C#](https://devblogs.microsoft.com/dotnet/how-async-await-really-works/), [ConfigureAwait FAQ](https://devblogs.microsoft.com/dotnet/configureawait-faq/) and [Understanding the whys, whats, and whens of ValueTask](https://devblogs.microsoft.com/dotnet/understanding-the-whys-whats-and-whens-of-valuetask/)
- GitHub: [Microsoft.VisualStudio.Threading analyzers](https://github.com/microsoft/vs-threading/blob/main/doc/analyzers/index.md), for the VSTHRD rules
- Solution Architect Interview Encyclopedia, Module 9: [.NET runtime and concurrency](#sa-m09), for the deep debugging answers linked throughout
- Microsoft Learn: [The lock statement](https://learn.microsoft.com/en-us/dotnet/csharp/language-reference/statements/lock) and [ConcurrentDictionary.GetOrAdd](https://learn.microsoft.com/en-us/dotnet/api/system.collections.concurrent.concurrentdictionary-2.getoradd).
