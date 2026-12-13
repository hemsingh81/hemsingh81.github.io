---
title: Ch 2 · Async, threads and memory
track: .NET & Azure
date: 2026-12-12
summary: How ParcelPath's tracking API went from a 14-second p99 at lunchtime on 1 December to a steady sub-300 ms, covering the thread pool and how it injects threads, sync-over-async starvation and how to prove it with dotnet-counters, dotnet-stack and dotnet-trace, the async state machine, Task vs ValueTask, ConfigureAwait in ASP.NET Core, cancellation, timeouts and deadline budgets, bounded channels and backpressure, Span, Memory and ArrayPool, Workstation, Server and DATAS garbage collection, and what .NET reads from a container's CPU and memory limits on Azure Container Apps.
---

## In short

A .NET web server is a small kitchen with a few cooks. The **thread pool** is the cooks. Every request, and every piece of code that runs after an `await`, is a ticket that a cook must pick up. If a cook stands at the oven waiting for one dish, that cook can't take another ticket. When every cook is waiting, the tickets pile up, including the tickets that would finish the dishes they're waiting for. That is **thread pool starvation**, and **sync-over-async** (`.Result`, `.Wait()`, `GetAwaiter().GetResult()` on a task) is its most common cause.

The pieces, from code to container:

1. **The thread pool** starts with as many worker threads as the process sees processors. Past that minimum it adds threads slowly: Learn's starvation tutorial shows a quick rise to 2–3 times the core count, then **1–2 threads a second**. A pool that has to grow from 1 to 130 threads takes minutes, while requests queue.
2. **`async`/`await`** turns a method into a state machine. At an `await` on unfinished work, the method returns its thread to the pool and resumes later on whichever thread is free. One thread can serve hundreds of requests that are waiting on the network.
3. **`Task` vs `ValueTask`**: return `Task` by default. Use `ValueTask` on hot paths that usually finish synchronously, and only await it once.
4. **`ConfigureAwait(false)`** matters in libraries that might run under a UI or classic ASP.NET context. ASP.NET Core has no synchronisation context, so in app code it changes nothing.
5. **Cancellation** is cooperative: pass the `CancellationToken` everywhere, give each downstream call a **budget**, and let the request timeout middleware cancel the whole request.
6. **Bounded channels** give in-process queues a size, so a burst slows producers down (**backpressure**) instead of eating memory.
7. **`Span<T>`, `Memory<T>` and `ArrayPool<T>`** cut allocations on hot paths. Spans can't cross an `await`; pooled arrays must be returned once and cleared if they held personal data.
8. **The GC**: ASP.NET Core uses **Server GC** by default. Since **.NET 9**, Server GC turns on **DATAS**, which starts with one heap and sizes the heap to the app's live data. .NET 8 services don't get DATAS unless they opt in.
9. **Containers**: .NET reads the CPU limit (rounded up) for `Environment.ProcessorCount`, which sizes the thread pool, and the memory limit, which sets the GC **heap hard limit to 75%** by default. A 0.5 vCPU replica sees **one processor and starts with one worker thread**.

ParcelPath's result after this chapter: the tracking API is async from endpoint to socket, every downstream call has a budget, the delivery window degrades instead of blocking, replicas are sized so the runtime sees at least two processors, and an alert fires when the thread pool queue stays above zero. In the load test at the peak-week rate (about 2,500 lookups a second) with a slow carrier stub, p99 held at **240 ms** against the **300 ms** target (illustrative).

## The 14-second Tuesday

### Tuesday 1 December, morning: a one-line improvement

At 12:10 on your first day, a graph on Sumedha's second monitor showed a number nobody at ParcelPath had seen before: **14 seconds** for one parcel lookup. The CPU graph beside it was almost flat. Two hours earlier, the change that caused it had looked like the smallest, kindest improvement of the week.

You joined ParcelPath on Tuesday 1 December, two weeks before peak week. **Shirish Kamble**, the CTO, gave you the tour in one sentence: "Peak starts on the 15th, and `tracking-api` is the thing the whole country refreshes." The full first week is told in [the ParcelPath story](#net-story); this chapter takes its first incident apart.

`tracking-api` is an ASP.NET Core minimal API on **.NET 10**, on Azure Container Apps. Retailers embed it in their "where's my parcel?" pages and mobile apps call it after every push notification. At the top of peak it serves about **9 million lookups an hour** (illustrative), roughly **2,500 a second**. Its p99 target is **300 ms**.

That morning a change by **Prachi Naik**, a developer in her first year, went live: **Devika Menon** had asked for the carrier's **estimated delivery window** on the tracking page. `tracking-api` builds each response through a chain of `ITrackingEnricher` classes. The interface was written six years ago and is synchronous: `void Enrich(TrackingView view)`. The delivery window comes from a `DeliveryWindowProvider` in the shared `ParcelPath.Common` library, which calls the carriers' ETA APIs through an async client. Inside a synchronous chain, Prachi joined the two the way thousands of developers have:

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
- **Thirty-one unit tests** passed. The carrier client in those tests was a mock that returned a completed task, so `.GetAwaiter().GetResult()` never waited.
- **The pipeline** had no load test and no approval gate. At **10:40** the new revision of `tracking-api` took all the traffic.

### Tuesday 12:10: fourteen seconds

Lunchtime is a daily peak for tracking: people check on parcels from their phones. By 11:55 traffic was heading for about **4 million lookups an hour**, roughly **1,100 a second** (illustrative), across `tracking-api`'s **12 replicas**, and every lookup whose delivery window wasn't already cached now held a pool thread while it waited for a carrier.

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

*Every lookup that needed a delivery window kept a pool thread until the carrier answered. Each replica started with one.*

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
    12.14 : First retailer calls Devika
    12.20 : Sumedha runs dotnet-counters on one replica
    12.27 : Thread pool queue in the thousands
    12.31 : Tushar moves traffic to the previous revision
    12.38 : p99 back under 300 ms
```

**Sumedha Bhosle**, the staff engineer who owns `tracking-api`, was on call. You sat next to her on your first day. The dashboards were green apart from latency, which was the strange part:

- **p99 climbed in steps**, not a smooth curve: about 2 s, then 6 s, then 14 s.
- **CPU sat at 18%.** Nothing was busy.
- **Azure SQL and Redis were healthy.** Their dependency durations in Application Insights didn't move.
- **The carrier ETA calls** took a few hundred milliseconds, 240 ms on a typical lookup. Nowhere near 14 seconds.
- **Scaling out made nothing better.** The HTTP concurrency rule took `tracking-api` from 12 replicas to its maximum of **30**. Each new replica pulled a large image, started, and starved within seconds; readiness probes served by the same starved pool timed out, and restarted replicas began again at one worker thread.

At 12:20 Sumedha opened a console on one replica and ran `dotnet-counters`. By 12:27 two numbers had named the cause: the thread pool queue was in the thousands, and the thread count was climbing by a handful a second. The deployment history showed one change since the morning. At **12:31** **Tushar Jadhav**, the platform lead, moved all traffic to the previous revision; by 12:38 p99 was back under 300 ms.

### Tuesday afternoon: proving it

Naming the cause isn't the same as understanding it. That afternoon you and Sumedha set out to measure the mechanism, so the fix could be tested against it.

**Yatin Shirodkar**, the test and quality lead, rebuilt lunchtime in the load-test environment: one replica at **0.5 vCPU and 1 Gi**, its share of the 11:55 traffic curve, and a stub carrier answering in 240 ms with a slow tail. Tushar ran the same image locally with `--cpus=0.5 --memory=1g` and attached the diagnostic tools through a shared diagnostic port. Within two minutes `dotnet-counters` reproduced what Sumedha had seen:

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

*Illustrative values from the reproduction. One processor, 41 threads after three minutes, and nearly 4,000 work items waiting.*

- **`dotnet.process.cpu.count` was 1.** A 0.5 vCPU limit rounds up to one processor, so the pool's minimum was **one worker thread**.
- **The thread count rose by one or two a second.** That is the documented starvation behaviour.
- **The queue held thousands of items** while completed work items barely moved.
- **Lock contention and GC pauses were low.** Not locks, not the GC.

Then `dotnet-stack report` showed dozens of threads with the same top frames: `ManualResetEventSlim.Wait`, `Task.InternalWaitCore`, `Task<T>.GetResultCore`, `DeliveryWindowProvider.GetWindow`. A search of `ParcelPath.Common` found forty more `.GetAwaiter().GetResult()` calls waiting for their turn.

The arithmetic matched lunchtime. Before scale-out, each of the 12 replicas took about **90 requests a second** (illustrative). With carrier calls at about 240 ms, a replica needed about **90 × 0.24 ≈ 22 threads** just to stand still, more whenever the carrier's tail slowed. It started with one and, past the first few, added one or two a second, while the queue grew behind it. Every new or restarted replica started again at one. That is why scale-out, which spread the load more thinly, still didn't help.

> **Aha!** CPU was low *because* the problem was waiting, not working. A thread blocked in `GetResult()` costs nothing on the CPU graph and everything on the latency graph. "p99 up, CPU down" is the signature of starvation.

### What the review found

The review on Wednesday was blameless, and Sumedha opened it by saying so. Prachi had written exactly the code the interface invited. The findings were about the system:

1. **A synchronous interface over async I/O.** `ITrackingEnricher` forced every enricher to block. Two older enrichers already did the same thing with Redis calls; they had just been fast enough to hide it.
2. **Replicas too small for the runtime.** At 0.5 vCPU, .NET sees one processor: one starting worker thread and, because the GC sees a single CPU, Workstation GC instead of Server GC. Nobody had chosen that; it was the template's default.
3. **Tests that couldn't fail.** Mocks returned completed tasks, so blocking never blocked, and the pipeline had no load test at all.
4. **No signal for the real problem.** The service exported HTTP metrics but not the thread pool's queue length.
5. **Probes shared the starved pool.** Restarts reset each replica to one thread, which turned a slow lunchtime into a sawtooth.
6. **No guard in the build.** No analyser flagged `.GetAwaiter().GetResult()` in request code, and the shared library had forty more.

**Harshad Vyas**, the security engineer, added a seventh: the team's first idea on Tuesday afternoon was to take full memory dumps from production, and those dumps would have held customer names and addresses. Dumps are personal data. (The governance side is in [Governing production dumps after a root debug container](#sa-m20/h-q981-governing-production-dumps-after-a-root-debug-container).)

The plan you agreed with Shirish and Sumedha before peak week:

- **Async all the way**: `ITrackingEnricher` becomes `ValueTask EnrichAsync(TrackingView, CancellationToken)`.
- **Budgets, not hopes**: an 800 ms request timeout, and a 250 ms budget for the delivery window, after which the page shows "delivery window updating".
- **Shed load you can't serve**: a concurrency limiter that answers 503 quickly instead of queueing for 14 seconds.
- **Replicas the runtime can use**: 2 vCPU and 4 Gi instead of 0.5 vCPU and 1 Gi, within the same 12 to 30 replica range.
- **Measure what matters**: export the `System.Runtime` meter and alert on the thread pool queue.
- **Guard the build**: analysers for sync-over-async and for dropped cancellation tokens.
- **Test the real shape**: a burst load test with a slow carrier stub, run in the pipeline before every release in December.

Prachi asked to own the last two. By January she had the analyser rules on in every ParcelPath repository and had written the tracking API's first load-test gate.

## How it works under the hood

### The kitchen: threads, the pool and the queue

Think of each replica as a kitchen.

- **Threads are cooks.** Creating one is slow, and each one costs memory for its stack, so you don't hire a cook per ticket.
- **The thread pool is the brigade.** It keeps a set of cooks and hands them tickets.
- **Work items are tickets.** A new request is a ticket. So is "carry on with this method now that the HTTP response has arrived".
- **The queue is the rail where tickets wait.** The pool has a global queue, and each worker also has a local queue that other workers can steal from.

On Linux, a small number of dedicated threads watch the sockets. When bytes arrive, they don't run your code; they put a ticket on the rail that says "resume the method that was awaiting this socket". A worker thread must pick it up.

That last detail is the whole trap. When a worker blocks in `.Result`, it waits for a task that can only complete when *another* worker picks up the resume ticket. If every worker is blocked the same way, the resume tickets queue behind new requests, and nothing finishes until the pool adds more threads.

Where the analogy breaks: a real cook waiting at the oven would spot the ticket for their own dish on the rail and pick it up. A blocked thread can't. It isn't looking at the rail at all; it's parked inside `.Result` until someone else finishes the job for it.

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

*The response arrived in 240 ms. The code that would have used it waited for a free cook.*

> **Boundary check:** the kitchen explains *waiting* trouble. It doesn't describe a kitchen where every cook is genuinely busy chopping (CPU-bound saturation). There, more threads make things worse, not better: the fix is less work per request or more CPU, and the CPU graph is at 100%, not 18%.

**Edge cases and exceptions:**

- **Timers need cooks too.** Timer callbacks, `Task.Delay` completions and `CancelAfter` all run their work on pool threads. During starvation, a 250 ms budget fires late, because the ticket that cancels it waits on the same rail. Budgets limit healthy slowness; they can't rescue a starved pool.
- **Probes queue with everything else.** A readiness or liveness request is just another ticket. On a starved replica it times out, the platform restarts the container, and the new process starts again with a minimum-sized pool. That was the sawtooth on 1 December.
- **One blocking call is enough.** It doesn't take a whole service written badly. One synchronous wait on a path that runs on most requests, multiplied by traffic, can empty the pool.

### How the pool adds threads

**In plain English:** the pool keeps a small number of threads ready and adds more only reluctantly, because extra threads cost memory and CPU time even when they do nothing. That reluctance is a feature until something blocks.

**The everyday analogy:** a temp agency that sends extra cooks one at a time, about a second apart, however long the queue at the door. Sensible on a normal evening. On a night when every cook is stuck waiting, the queue grows far faster than the agency sends help. Where the analogy breaks: the agency has a fast lane. When it can see a cook blocked waiting on a task, it sends the first few extra cooks straight away; only then does the delay set in.

The pool's rules, from Learn's threading configuration and starvation tutorial:

- **The minimum is the processor count.** Below the minimum, the pool creates threads on demand without delay. `Environment.ProcessorCount` is the number of processors the process may use: the node's cores, reduced by CPU affinity and by a CPU limit **rounded up**. A 0.5 vCPU replica sees 1; a 2 vCPU replica sees 2.
- **Above the minimum it's deliberately slow.** Starvation detection adds threads gradually. Learn's tutorial shows the count rising quickly to 2–3 times the core count, then by **1–2 threads a second**.
- **Hill climbing** tunes the thread count for throughput when the pool isn't starving. It nudges the count up and down and keeps changes that help.
- **The blocking heuristic** (since .NET 6) injects threads faster when a worker blocks waiting for a task, the exact sync-over-async case. It adds threads without delay up to a factor of the processor count above the minimum, then adds a growing delay per thread, capped by `MaxDelayMs`.
- **Memory pressure slows injection further**, unless you set `System.Threading.ThreadPool.Blocking.IgnoreMemoryUsage`.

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

*The pool is designed for short CPU work, not for parking threads. Anything that blocks pays the injection delay.*

Why so slow? Because more threads aren't free. Each one needs a stack (8 MB reserved by default on Linux, committed only as it's touched), adds context switching, and gives the GC another stack to scan. A pool that injected threads instantly would turn every blocking bug into a memory bug.

> **Boundary check:** thread injection is a safety net for occasional blocking, not a capacity plan. It recovers in seconds to minutes, while a lunchtime burst arrives in seconds. If your design needs the pool to grow to cope with normal traffic, the design is blocking.

**Edge cases and exceptions:**

- **No CPU limit means a huge minimum.** On AKS with a CPU request but no limit, .NET sees every core on the node, so a 64-core node gives a pool minimum of 64 and, under classic Server GC, up to 64 heaps. Set a limit, or `DOTNET_PROCESSOR_COUNT`, so the runtime plans for the CPU the pod actually gets.
- **Fractional limits round up.** A 1.5 vCPU limit gives `ProcessorCount` 2. The runtime plans for two processors while the quota gives one and a half, so under CPU-bound load you see throttling rather than idle time. That's usually fine; just know which number the dashboards show.
- **The floor applies per process.** `MinThreads` of 16 on 30 replicas is 480 threads' worth of stacks across the fleet, which is part of why ParcelPath dated the peak-week floor for removal.

The knobs, all in Learn's threading configuration page:

| Setting | Where | What it does |
|---|---|---|
| `System.Threading.ThreadPool.MinThreads` | runtimeconfig, or MSBuild `ThreadPoolMinThreads` | Raises the floor. `DOTNET_ThreadPool_ForceMinWorkerThreads` (hex) is the environment variable, from .NET 10 |
| `System.Threading.ThreadPool.MaxThreads` | runtimeconfig, or MSBuild `ThreadPoolMaxThreads` | Caps the pool. Rarely useful; a cap can deadlock blocking code |
| `...Blocking.ThreadsToAddWithoutDelay_ProcCountFactor` | runtimeconfig | How many threads above the minimum the blocking heuristic adds at once |
| `...Blocking.DelayStepMs`, `...MaxDelayMs` | runtimeconfig | The growing delay after that |
| `System.Threading.DefaultStackSize` | runtimeconfig, .NET 10 | Stack size for threads the runtime creates |

> **Watch out!** Raising `MinThreads` is a bandage, not a fix. It buys you threads to block, at the cost of memory, context switches and GC stack scanning. ParcelPath set a floor of 16 for peak week only, with a dated ticket to remove it, *after* the code was fixed. Setting it to 500 instead of fixing the code is how teams end up with 900 threads and an OOMKill.

### Sync-over-async, and its cousins

**In plain English:** sync-over-async means calling something that would happily wait without a thread, and then forcing a thread to sit and wait for it anyway.

**The everyday analogy:** phoning a bank, being offered "we'll call you back in ten minutes", and refusing: you stay on hold, holding the line. Where the analogy breaks: when you stay on hold, only you are stuck. A blocked pool thread is a shared cook, so every customer behind you waits too.

Sync-over-async is any synchronous wait on unfinished async work:

- `task.Result`, `task.Wait()`, `task.GetAwaiter().GetResult()`, `Task.WaitAll(...)`.
- A synchronous wrapper inside a library, such as a `Get()` method that calls `GetAsync().Result`. You inherit it without seeing it ([One SDK that deadlocks on Framework and starves on Core](#sa-m09/h-q403-one-sdk-that-deadlocks-on-framework-and-starves-on-core)).
- `Task.Run(() => SomethingSync()).Result`: moves the blocking to a different pool thread and adds a second one to the bill ([Task.Run and 2,000 threads for a sync MES port](#sa-m09/h-q407-task-run-and-2-000-threads-for-a-sync-mes-port)).
- A lazy initialiser that blocks the first caller on a network call, such as a token fetch ([Lazy token fetch stalls new App Service instances](#sa-m09/h-q402-lazy-token-fetch-stalls-new-app-service-instances)).

Its cousins block a pool thread on something other than a task:

- **Synchronous I/O**: `Stream.Read`, `File.ReadAllText`, a synchronous ADO.NET call, or `Console.WriteLine` when the console logger's queue is full ([Threads blocked on console logging after a log agent swap](#sa-m20/h-q984-threads-blocked-on-console-logging-after-a-log-agent-swap)).
- **Locks held across slow work**, and `SemaphoreSlim.Wait()` instead of `WaitAsync()`.
- **`Thread.Sleep`** in request code.

On .NET Framework with classic ASP.NET or a UI, sync-over-async can **deadlock** outright, because the continuation wants the one thread that's blocked. On ASP.NET Core there's no such context, so it doesn't deadlock. It starves instead, which is slower to notice and harder to prove.

A worked example: the same delivery-window call written three ways, at the replica's 90 requests a second and a 240 ms carrier call (illustrative).

| How it's written | Pool threads held while the carrier answers | Threads needed at 90 req/s |
|---|---|---|
| `GetEtaAsync(...).GetAwaiter().GetResult()` | One, for the whole 240 ms | About 22 |
| `Task.Run(() => GetEtaAsync(...)).Result` | Still one blocked caller, plus a hop through another pool thread to start the call | At least 22, plus the extra hops |
| `await GetEtaAsync(...)` | None while waiting | Under one busy thread |

**Edge cases and exceptions:**

- **Constructors can't be async.** That's the most common hiding place for `.Result`: a constructor that fetches a token or warms a cache. Move the work to an async factory, or to a hosted service's `StartAsync`.
- **Synchronous `Dispose` over async work.** A `Dispose` that calls `FlushAsync().Wait()` blocks a pool thread on every disposal. Implement `IAsyncDisposable` and use `await using`.
- **Third-party SDKs with sync and async twins.** Calling the synchronous method of a client that is async inside is sync-over-async you didn't write. Prefer the async method, and check the SDK's docs for which one is the real implementation.

> **Mini-challenge:** `carrier-gateway` has this, written years ago to get a token for one carrier's API. It works perfectly on a warm replica. What happens on six cold replicas at lunchtime, and what else goes wrong if the token endpoint is down for a minute?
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
> On a cold replica, the first request blocks a pool thread in `.Result` while the token is fetched, and every other request that needs the token blocks on the `Lazy<T>` lock behind it. That's a pile of blocked threads on a pool that starts small: 1 December's shape, at start-up. Worse, the default `Lazy<T>` mode caches an exception thrown by its factory. If the token endpoint is down for that minute, the replica remembers the failure for its whole life and every call fails until it restarts. Fix: fetch tokens asynchronously with caching and refresh (the Azure SDK credential types do this for Entra ID tokens), or initialise in a hosted service's `StartAsync` and keep the token in a holder that can be refreshed.
>
> </details>

### async and await: the state machine

**In plain English:** an `async` method can pause in the middle, give its thread back, and later carry on from exactly where it stopped, possibly on a different thread.

**The everyday analogy:** a bookmark. You stop reading at the end of a chapter, put the book down and do something else. Later, anyone in the house could pick the book up at the bookmark and carry on. Where the analogy breaks: a bookmark is free. The first time a method really pauses, its state is copied to the heap, which costs a small allocation.

When you write an `async` method, the C# compiler rewrites it into a **state machine**: a struct with a `MoveNext()` method, fields for your locals, and an integer that remembers which `await` it reached.

What happens at an `await`:

1. The method calls `GetAwaiter()` on the awaited task and checks **`IsCompleted`**.
2. **If it's already complete** (a cache hit, a buffered read), the method carries on synchronously. No thread switch, no allocation.
3. **If it isn't**, the state machine stores its state, registers `MoveNext` as the continuation, and **returns**. The thread goes back to the pool. On the first real suspension, the state machine is boxed onto the heap so it can outlive the stack frame.
4. **When the awaited work completes**, the continuation is queued to the pool. Any free worker calls `MoveNext()`, which jumps to the saved state and carries on.
5. The **`ExecutionContext`** flows across the gap, so `AsyncLocal<T>` values (trace context, the current activity) are still there. `[ThreadStatic]` values are not, because you may be on a different thread ([ThreadStatic tenant leaks across awaits](#sa-m09/h-q416-threadstatic-tenant-leaks-across-awaits)).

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

So the async version of the delivery-window enricher needs a thread only for the microseconds of CPU work before and after the call. With carrier calls at 240 ms and 90 requests a second, the replica needs roughly **90 × 0.003 s of CPU ≈ 0.3 of a core** (illustrative), not 22 blocked threads, and that stays true when the carrier slows to seconds.

Two consequences matter for design:

- **Exceptions live in the task.** An `async` method never throws to its caller synchronously after its first `await`; the exception surfaces when the task is awaited. A task nobody awaits swallows its exception ([Fire-and-forget audit writes that vanish silently](#sa-m09/h-q415-fire-and-forget-audit-writes-that-vanish-silently)).
- **`async void`** has no task to hold the exception, so a failure crashes the process. Use it only for event handlers.

> **Boundary check:** `async` makes waiting cheap. It doesn't make CPU work faster, and it doesn't make code thread-safe. Two operations you start in parallel can run on two threads at once, so shared state still needs a lock or, better, no sharing.

**Edge cases and exceptions:**

- **Returning a task without awaiting it changes `using`.** `using var client = ...; return client.GetAsync(url);` disposes the client before the call finishes. If a method has a `using`, a `try` or a lock, keep the `async` and the `await`.
- **The code before the first `await` runs on the caller's thread.** Heavy CPU work there runs synchronously, which is how start-up used to be blocked in `BackgroundService` before .NET 10.
- **`AsyncLocal<T>` flows down, not back up.** A value set inside an awaited method isn't visible to the caller afterwards. Set context (such as the current retailer) before you call, not inside the callee.

> **Interview tip:** when asked "does `await` create a thread?", say no. It *releases* one. The work that the `await` waits on (a socket, a timer) needs no thread while it's pending; a thread is borrowed again only to run the continuation.

**Runtime Async** shipped with **.NET 11** (GA on 10 November 2026, an STS release with C# 15). The runtime itself understands async methods, instead of relying only on the compiler-generated state machine, which promises cleaner stack traces and cheaper suspensions. It changes the cost of `await`, not the rules in this chapter. ParcelPath stays on .NET 10 LTS through peak; check the current docs for how a project opts in before relying on it.

### ConfigureAwait in ASP.NET Core

**In plain English:** `ConfigureAwait(false)` says "when this finishes, carry on wherever is convenient". It only matters where there's somewhere *inconvenient* to come back to, and ASP.NET Core has nowhere like that.

**The everyday analogy:** coming back from lunch to your own assigned desk, versus hot-desking. In a hot-desking office, "please return me to my own desk" means nothing; there are no assigned desks. Where the analogy breaks: libraries don't know which office they'll be used in, so they still ask to hot-desk, just in case.

A **synchronisation context** decides where a continuation runs. A WPF or WinForms app has one that sends continuations back to the UI thread. Classic ASP.NET on .NET Framework had one per request. `ConfigureAwait(false)` says "I don't need to come back to the context; run my continuation anywhere."

**ASP.NET Core has no synchronisation context.** Continuations already run on any pool thread. So:

- **In application code** (endpoints, services, hosted services), `ConfigureAwait(false)` changes nothing. ParcelPath doesn't require it, and the analyser rule CA2007 stays off for app projects.
- **In shared libraries** that might run under a UI or .NET Framework host, keep using `ConfigureAwait(false)`. `ParcelPath.Common` is consumed by a Windows warehouse tool, so it keeps CA2007 on.
- **It doesn't fix sync-over-async on ASP.NET Core.** It fixes the *deadlock* on .NET Framework, by letting the continuation avoid the blocked thread. The blocked thread is still blocked.
- **.NET 8 added `ConfigureAwaitOptions`**: `ForceYielding` always yields, even if the task is complete, and `SuppressThrowing` awaits a task without rethrowing its exception. Both are useful in infrastructure code and surprising in business code.

The reverse migration needs care: removing `ConfigureAwait(false)` from code that still runs on .NET Framework can bring the deadlock back ([ConfigureAwait false breaks a legacy ASP.NET site](#sa-m09/h-q413-configureawait-false-breaks-a-legacy-asp-net-site)).

**Edge case:** `ConfigureAwait(false)` affects only the `await` it's attached to, and only if that await actually suspends. If the first awaited task is already complete, the method is still on the original context for the rest of its code, which is why libraries put it on every `await`, not just the first.

### Task vs ValueTask

**In plain English:** both types represent "a result that may arrive later". `Task` is the safe everyday choice; `ValueTask` saves an allocation in some hot paths, in exchange for strict rules about using it once.

**The everyday analogy:** a `Task` is a printed receipt: photocopy it, hand it round, check it twice. A pooled `ValueTask` is a cloakroom token. Once you've redeemed it, the cloakroom reissues it to the next guest, and if you present it again you might walk off with their coat. Where the analogy breaks: many `ValueTask`s aren't pooled at all, so misuse often "works" in tests and fails only under load.

A `Task` is a class. Each async method that suspends allocates one, plus the boxed state machine. For most code that's fine: the allocation is tiny compared with a network call.

A `ValueTask` is a struct that holds either a result directly, a `Task`, or an `IValueTaskSource` that can be pooled and reused. It saves the allocation when the method **usually completes synchronously**: a cache hit, a buffered read, a channel that already has an item.

The rules, from the .NET team's guidance:

| Do | Don't |
|---|---|
| Await a `ValueTask` exactly once | Await it twice, or call `AsTask()` twice |
| Call `.AsTask()` once if you need to store it, combine it or await it later | Store it in a field or a cache and hand it to several callers |
| Use it for hot paths that usually complete synchronously | Use it everywhere "for performance" in a public SDK |
| Check `IsCompletedSuccessfully` before reading `.Result` | Read `.Result` or `GetAwaiter().GetResult()` before it completes |

Why the rules are strict: a `ValueTask` backed by a pooled source is **recycled** after its first await. A second await may read *someone else's* result. That is a data leak, not just a bug ([Cached pooled ValueTask leaks tenant flags](#sa-m09/h-q411-cached-pooled-valuetask-leaks-tenant-flags)). Analyser rule CA2012 catches the common misuses.

ParcelPath's choice: `ITrackingEnricher.EnrichAsync` returns `ValueTask`, because three of its five enrichers finish synchronously on a cache hit, and it's called on every lookup. Everything else returns `Task`. A blanket switch across an SDK is rarely worth it ([Reviewing a blanket Task to ValueTask SDK switch](#sa-m09/h-q412-reviewing-a-blanket-task-to-valuetask-sdk-switch)).

**Edge cases and exceptions:**

- **Non-generic `Task` is already cheap when it completes synchronously.** An `async Task` method that finishes without suspending returns a cached completed task, with no allocation. The saving from `ValueTask` is mainly for `ValueTask<TResult>` with results that can't be cached, and for pooled sources on the asynchronous path. For a non-generic interface like `EnrichAsync`, the choice is mostly about keeping the door open; measure before claiming a win.
- **`Task.WhenAll` needs tasks.** Combining `ValueTask`s means calling `.AsTask()` on each, once, which gives back the allocation you saved. Don't pick `ValueTask` for methods that are usually combined.
- **Debugging is different.** A `ValueTask` stored "to look at later" in a debugger watch or a log statement counts as consuming it. CA2012 catches the common shapes.

### Cancellation, timeouts and budgets

**In plain English:** cancellation lets the caller say "stop, I no longer need this", and a budget is a cancellation that fires on a timer. Neither does anything unless the code being cancelled listens.

**The everyday analogy:** kitchen timers. Each cook gets one set for their dish; when it rings, they plate what they have ("delivery window updating") and move on. A cook wearing headphones never hears the timer, which is what code that ignores the token does. Where the analogy breaks: a ringing timer can't un-cook a dish. Cancelling a call that already reached the carrier doesn't undo what the carrier did.

A `CancellationToken` is a polite request to stop. Nothing is cancelled unless the code checks the token or passes it to something that does: `HttpClient`, EF Core, `Task.Delay`, `Channel` reads and writes.

Where tokens come from in ASP.NET Core:

- **`HttpContext.RequestAborted`** fires when the client disconnects. A minimal API endpoint that declares a `CancellationToken` parameter gets this token.
- **The request timeouts middleware** (`AddRequestTimeouts`, `UseRequestTimeouts`, `WithRequestTimeout`) cancels that same token when an endpoint's limit is reached. It doesn't abort the request: your code sees the cancellation, and if it doesn't produce a response, the default is **504**. A policy can set another status code. It doesn't trigger with a debugger attached, and it must come after `UseRouting` when you call that explicitly.
- **`IHostApplicationLifetime.ApplicationStopping`** and a `BackgroundService`'s `stoppingToken` fire at shutdown.

How to build a timeout correctly:

- **Linked sources** combine the request's token with a per-call budget: `CreateLinkedTokenSource(ct)` then `CancelAfter(250 ms)`. Dispose them, or their registrations pile up on long-lived tokens ([Linked cancellation sources never disposed](#sa-m09/h-q423-linked-cancellation-sources-never-disposed)).
- **`Task.WaitAsync(timeout, ct)`** stops *waiting* for a task. It doesn't stop the task. Use it only when the work itself can't be cancelled.
- **`Task.WhenAny(work, Task.Delay(...))`** has the same flaw: the losing call keeps running and keeps its connection ([WhenAny timeouts that never cancel the call](#sa-m09/h-q410-whenany-timeouts-that-never-cancel-the-call)).
- **`HttpClient.Timeout`** defaults to **100 seconds**. That is a backstop, not a budget. The per-call budget belongs in a token or a resilience pipeline (Ch 5, [HttpClient, resilience and caching](#net-http-resilience)).

A **deadline budget** gives each hop a share of the caller's time, and lets optional work degrade instead of fail. The general pattern, including propagating a deadline across services, is in [Timeouts and deadline propagation](#sd-resilience/h-timeouts-and-deadline-propagation). ParcelPath's tracking budget:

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

*Required data has a budget and fails the request if it's missed. Optional data has a budget and degrades.*

Cancellation must also reach fan-outs: if a page calls five carriers in parallel, each call needs the linked token, and the losers must be cancelled when the page has what it needs ([Flowing cancellation through a supplier fan-out](#sa-m09/h-q409-flowing-cancellation-through-a-supplier-fan-out)).

> **Watch out!** Catch `OperationCanceledException` only where you mean to. The pattern `catch (OperationCanceledException) when (!ct.IsCancellationRequested)` means "my budget expired, but the caller is still waiting", so degrade. If the caller's token fired, let the exception go: nobody is listening for the answer.

A worked example: one lookup at peak on a day when one carrier is slow. Timings illustrative.

| Time | What happens |
|---|---|
| 0 ms | Request arrives; the 800 ms timeout starts |
| 12 ms | Snapshot from Redis, inside its 50 ms budget |
| 97 ms | History from Azure SQL, inside its 200 ms budget |
| 97 ms | Delivery window call to the slow carrier starts, with a 250 ms budget |
| 347 ms | Budget fires; the HTTP call is cancelled and its connection released; the window shows "updating" |
| 350 ms | 200 response sent |

Without the budget, the same request would have waited for the carrier's 1.8 s answer (illustrative), or for `HttpClient`'s 100-second default.

**Edge cases and exceptions:**

- **Cancelling a write leaves the outcome unknown.** If a budget cancels a call that books a collection, the carrier may still have booked it. Cancellation is safe for reads; writes need an idempotency key before you retry.
- **Budgets fire late on a starved pool**, as the kitchen section explains. They protect you from slow dependencies, not from your own blocking.
- **A token checked only at the start does little.** CPU-heavy loops should check `ct.ThrowIfCancellationRequested()` every so often, or a cancelled request keeps a core busy to the end.

> **Boundary check:** a budget bounds how long *you* wait. It doesn't bound the dependency's work, it doesn't make a slow dependency fast, and on its own it doesn't stop you calling a dependency that's already failing. That last job is a circuit breaker's, in Ch 5.

### Concurrency limits inside a process

**In plain English:** a concurrency limit caps how many requests are being worked on at once, so a burst becomes a short queue and then fast refusals, instead of thousands of half-finished requests competing for everything.

**The everyday analogy:** a restaurant with 40 tables and a short bench by the door. When the bench is full, the host says "sorry, we're full tonight" straight away, instead of letting a hundred people stand in the dining room. Where the analogy breaks: diners leave when they're refused. Clients often retry at once, so a refusal should carry `Retry-After`.

Async removes the thread cost of waiting. It doesn't remove the cost of the *thing* you're waiting on. Without a limit, a burst turns into 5,000 concurrent calls to the carrier, 5,000 open SQL commands, or 5,000 response buffers in memory.

The in-process tools:

- **`SemaphoreSlim.WaitAsync`** around a scarce resource. Always release in `finally`, and pass the token to `WaitAsync`, or a cancelled waiter can leak a permit ([SemaphoreSlim permits leaked by a cancellation path](#sa-m09/h-q405-semaphoreslim-permits-leaked-by-a-cancellation-path)).
- **`Parallel.ForEachAsync`** with `MaxDegreeOfParallelism` for fan-out over a list. Not `Parallel.ForEach` with an async lambda: that's `async void`, unbounded, and nothing waits for it ([Parallel ForEach with async lambdas floods the database](#sa-m09/h-q414-parallel-foreach-with-async-lambdas-floods-the-database)).
- **The ASP.NET Core rate limiting middleware** with a **concurrency limiter** at the edge of the app. When the replica is full, it answers fast with 503 instead of queueing. The four built-in limiters are compared in [Service: ASP.NET Core's four built-in limiters](#sd-resilience/h-service-asp-net-core-s-four-built-in-limiters), and the reasoning in [Load shedding and admission control](#sd-resilience/h-load-shedding-and-admission-control).

A worked example with Little's law, for one 2 vCPU replica at peak (illustrative). Normal: 85 requests a second × 0.24 s ≈ 20 in flight. Worst case allowed by the budgets: 85 × 0.8 s ≈ 68 in flight. The limiter's 400 permits are far above both, on purpose. It does nothing on a normal day, or on a day when the budgets are working. It bites only when something without a budget hangs, which is exactly when you want fast 503s instead of a second 14-second Tuesday.

**Edge cases and exceptions:**

- **Queue time sits outside the timeout in this order.** In implementation section 2, `UseRateLimiter` runs before `UseRequestTimeouts`, so time spent in the limiter's queue doesn't count against the 800 ms. Keep `QueueLimit` short, or swap the order if queue time must count.
- **Limits are per replica.** 400 permits on 30 replicas is 12,000 in flight across the fleet. Downstream limits, such as the SQL connection pool's default maximum of 100 per replica, often bind first.

### Channels and backpressure

**In plain English:** a channel is a queue inside one process. One part of the code puts items in, another takes them out, and a bounded channel decides what happens when it's full.

**The everyday analogy:** a conveyor belt from the loading door to the sorting machine. When the belt is full, the person loading either waits (`Wait`) or throws parcels off the end (the drop modes). Where the analogy breaks: parcels on a real belt survive a power cut. Items in a channel vanish when the process restarts.

A `Channel<T>` is an async producer-consumer queue. Writers call `WriteAsync`, readers call `ReadAllAsync` or `WaitToReadAsync` plus `TryRead`. It is the right tool for handing work from a request to a background worker inside one process.

The choices that matter:

- **Bounded or unbounded.** `Channel.CreateUnbounded` never pushes back: a burst becomes memory, and a slow consumer becomes an OOMKill ([Unbounded channel loses acknowledged meter readings](#sa-m09/h-q441-unbounded-channel-loses-acknowledged-meter-readings)). `Channel.CreateBounded` has a capacity.
- **`FullMode`** for a full bounded channel:
  - `Wait`: writers wait asynchronously. This is backpressure: the producer slows down.
  - `DropOldest`, `DropNewest`: drop an item already in the channel. Fine for telemetry or the latest-position-wins data, never for anything you've acknowledged.
  - `DropWrite`: drop the item being written. An overload `CreateBounded(options, itemDropped)` tells you what was dropped.
  
  Which one is a business decision, not a technical one ([Full mode for billable usage events](#sa-m09/h-q442-full-mode-for-billable-usage-events)).
- **`SingleReader` and `SingleWriter`** enable faster implementations, but only if they're true ([SingleReader broken by four parallel readers](#sa-m09/h-q444-singlereader-broken-by-four-parallel-readers)).
- **The consumer's death** must be visible. If the reading `BackgroundService` throws and stops, a bounded channel fills and every writer waits forever ([Dead channel consumer hangs every writer](#sa-m09/h-q443-dead-channel-consumer-hangs-every-writer)).
- **Prioritised channels.** .NET 9 added `Channel.CreateUnboundedPrioritized`, which reads items in priority order. It is unbounded, so it needs another limit in front of it.

Backpressure only works if it reaches the real producer. Carriers post bursts of scan events to `carrier-gateway`, which publishes them to Service Bus for `scan-ingest-worker`. The bounded channel's "full" signal becomes an HTTP **503 with `Retry-After`**, so the carrier slows down. The broader design of backpressure between services is in [Backpressure](#sd-resilience/h-backpressure).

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

*The request is acknowledged only after Service Bus has the scan, so a crash loses nothing that was acknowledged. A full buffer pushes back to the carrier.*

An in-memory channel is not durable. If losing what's in it on a restart is unacceptable, put a broker first, or acknowledge only after the durable write, as above ([In-process channel or Service Bus for returns](#sa-m09/h-q445-in-process-channel-or-service-bus-for-returns)). Service Bus itself is covered in the Messaging track: [Service Bus](#messaging-service-bus).

A worked example, with illustrative numbers: a carrier's depot comes back online and posts 8,000 queued scans in one second to one `carrier-gateway` replica. The publisher sends batches of 100, each taking about 20 ms, so it drains about 5,000 scans a second. The 2,000-place buffer fills in well under a second. Writers wait up to 100 ms for space; the ones that still don't fit get 503 with `Retry-After: 2`. The carrier retries those two seconds later, by which time the buffer has drained. Nothing acknowledged was lost, and memory never grew past 2,000 envelopes.

**Edge cases and exceptions:**

- **Giving up doesn't un-write.** If a carrier's request is cancelled after its scan entered the buffer, the scan is still published, and the carrier's retry publishes it again. `scan-ingest-worker` must treat scans as idempotent, keyed on the carrier's scan ID ([Messaging · Ch 2 · Delivery, ordering and idempotency](#messaging-delivery)).
- **One oversized scan fails the whole batch.** `TryAddMessage` returns `false`, the batch throws, and all 100 senders get a 503, again on every retry. Reject oversized scans at the endpoint, or send them on their own.
- **Shutdown with items in the buffer.** At `SIGTERM` the publisher's token fires and it stops reading. Requests still waiting are cancelled, so their carriers retry against another replica. Nothing acknowledged is lost, as long as acknowledgement waits for Service Bus.

> **Boundary check:** a bounded channel smooths bursts inside one process. It isn't durable, it isn't shared between replicas, and it can't absorb a sustained overload; only a broker, more consumers or less traffic can.

### Span, Memory and ArrayPool

**In plain English:** these types let you work on pieces of existing memory, or borrow memory and give it back, instead of allocating new arrays and strings for every request.

**The everyday analogy:** a `Span<T>` is a window onto a shelf, not a copy of the shelf. `ArrayPool<T>` is a crate-hire firm: you borrow crates, use them, return them, and if they held someone's post, you empty them first. Where the analogy breaks: a hire firm checks crates on return. The pool checks nothing: return one twice or keep using it after returning it, and two borrowers share it silently.

Allocation isn't free on a hot path: every allocation brings the next gen0 GC closer, and big ones go to the large object heap. Three types let you work with memory without allocating.

- **`Span<T>`** and **`ReadOnlySpan<T>`** are a view over contiguous memory: part of an array, a string, a `stackalloc` buffer or native memory. Slicing a span allocates nothing. A span is a `ref struct`, so it lives only on the stack: it can't be a field of a class, can't be boxed, and **can't be used across an `await`**. Since C# 13 you can declare one in an `async` method, but not use it after an `await`.
- **`Memory<T>`** and **`ReadOnlyMemory<T>`** are the heap-friendly version. Store them in fields and pass them across awaits; call `.Span` when you need to work on the data.
- **`ArrayPool<T>.Shared`** rents arrays and takes them back. `Rent(n)` returns an array of **at least** n elements, often bigger, so always track the length you used.

Rules ParcelPath writes into review checklists:

- **Return every rented array exactly once**, in `finally`. Returning twice hands the same array to two callers.
- **Never return an array while something still uses it**, such as a pending write that holds a slice ([Returning a rented array while its slice is in flight](#sa-m09/h-q437-returning-a-rented-array-while-its-slice-is-in-flight)).
- **Clear on return when it held personal data**: `Return(array, clearArray: true)`. Otherwise the next renter can read the previous customer's address ([Rented buffers leak contract text between tenants](#sa-m09/h-q436-rented-buffers-leak-contract-text-between-tenants)). This was Harshad's rule for the label-printing Functions app.
- **Size `stackalloc` from a constant, never from input.** A stack overflow kills the process and can't be caught ([Stackalloc sized from an untrusted length field](#sa-m09/h-q438-stackalloc-sized-from-an-untrusted-length-field)).

**C# 14** makes spans easier to use: it adds first-class conversions between arrays, `Span<T>` and `ReadOnlySpan<T>`, so span-based extension methods and generic inference work on arrays without casts. The .NET 10 JIT can also stack-allocate some small objects and arrays that don't escape a method (check the current docs for the exact cases). Both reduce allocations without code changes; neither replaces measuring.

**Edge cases and exceptions:**

- **`Rent` gives you at least what you asked for.** Writing or sending `rented.Length` bytes instead of the length you wrote ships the previous renter's leftovers. That's the label war story below.
- **`stackalloc` in a loop keeps growing the stack.** Stack memory is released when the method returns, not at the end of each iteration. Allocate once, before the loop.
- **Pooling very large or very rare buffers buys little.** The pool shines for frequent, similar sizes. For one-off large buffers, a plain allocation or a stream is simpler and just as fast.

> **Boundary check:** spans and pools reduce allocations; they don't reduce work. If a profile shows the time is in a network call or a database, no amount of span code will move p99.

> **Aha!** Spans make code *faster*; they rarely make a service *scale*. The tracking API's starvation had nothing to do with allocations. Reach for spans after a profile shows allocation or GC cost on a hot path, not as a first response to latency.

### The GC in one picture

**In plain English:** the garbage collector frees memory your code no longer uses, and it's fastest when most objects die young.

**The everyday analogy:** a restaurant's bins. The small kitchen bin (gen0) is emptied every few minutes. The big bin out the back (gen2) is emptied weekly. Bulky items (the large object heap) go in a skip that's only emptied with the weekly collection. Where the analogy breaks: emptying a bin doesn't stop the kitchen; a GC briefly pauses managed threads, even if background collection keeps most of gen2's work concurrent.

The .NET GC is **generational**. Most objects die young, so it collects young objects often and old ones rarely.

- **Gen0** is where new small objects go. Each heap has a gen0 **budget**; when it's used up, a gen0 GC runs. Survivors move to gen1, then gen2.
- **Gen2** holds long-lived data: caches, singletons, configuration. Full (gen2) GCs are mostly done in the **background**, concurrently with your threads.
- **The large object heap (LOH)** takes objects of **85,000 bytes** or more. It's collected only with gen2 and isn't compacted by default, so churning big arrays causes gen2 GCs and fragmentation. A JSON response built as one big string or `byte[]` is the classic culprit; stream it instead.
- **The pinned object heap (POH)** holds arrays allocated as pinned, so pinning them doesn't fragment gen0.

Every GC briefly pauses managed threads. `dotnet.gc.pause.time` is the total pause time since start; its rate over a minute tells you the share of time lost to pauses. (The `System.Runtime` meter in .NET 9+ has no "% time in GC" counter; derive it from the pause time.)

A worked example (illustrative): an older version of the history endpoint built each response as one string of about 120 KB. That's over the 85,000-byte threshold, so every response went to the large object heap. At 85 responses a second, that's about 10 MB a second of large objects, collected only with gen2, so gen2 GCs ran far more often than the service's real long-lived data justified. Streaming the JSON to the response removed the large allocations, and gen2 collections dropped back to occasional.

**Edge cases and exceptions:**

- **The threshold is in bytes, not characters.** A string of about 42,500 characters is already 85,000 bytes, because .NET strings use two bytes per character.
- **`GC.Collect()` in request code makes things worse.** It forces work the GC would have scheduled better, and on Server GC it can stall every heap. Remove it unless a measurement says otherwise.

### Workstation, Server and DATAS

**In plain English:** the three modes differ in how many heaps the GC keeps and who does the collecting. That decides how much memory a service holds on to and how its pauses behave under load.

**The everyday analogy:** Workstation GC is one cleaner for the whole office, who stops what they're doing when someone calls. Server GC is a cleaner per floor, each with their own cupboard. DATAS is a facilities manager who starts with one cleaner and hires more only when the mess keeps outpacing them. Where the analogy breaks: hiring takes time. During a sudden burst, DATAS may run a few GCs before it adds heaps.

| Mode | Heaps | Default for | Suits |
|---|---|---|---|
| **Workstation** | One, collected on the thread that triggered it | Console and desktop apps; also any process that sees **one CPU** | Small replicas, many instances, low allocation rates |
| **Server** | One heap and one dedicated GC thread per logical CPU | ASP.NET Core apps (the Web SDK turns it on) | Throughput on dedicated machines |
| **Server + DATAS** | Starts with **one**, grows and shrinks with load | Server GC on **.NET 9 and later** | Bursty services in memory-constrained containers |

What DATAS changes, from Learn:

- **It sizes the heap to the app.** The gen0 budget is capped from the long-lived data size, so the heap stays roughly proportional to live data instead of to the machine's cores.
- **It starts with one heap** and adds heaps when GC cost rises. During a sudden jump in load, allocating threads can wait for a few GCs while heap count catches up.
- **It aims at a cost target.** The Throughput Cost Percentage (TCP) defaults to **2%**. `System.GC.DTargetTCP` changes it; .NET 10 adds `DGen0GrowthPercent`, `DGen0GrowthMinFactor` and `DGen0GrowthMaxFactor` to tune the gen0 budget.
- **The trade**: on Learn's TechEmpower benchmarks, **2–3% lower peak RPS for over 80% less working set**, with many more gen0 and gen1 GCs.
- **Turn it off** with `System.GC.DynamicAdaptationMode = 0` (or `DOTNET_GCDynamicAdaptationMode=0`, MSBuild `GarbageCollectionAdaptationMode`). Setting `GCHeapCount` also disables it. Do that only after measuring, per service.

The ParcelPath consequences:

- **The tracking API on .NET 10 has DATAS**, so a 2 vCPU replica's heap tracks its live data, not its cores.
- **The 11 services still on .NET 8 don't.** They run classic Server GC, so when they're upgraded (Ch 1, [What's new in .NET 10 and C# 14](#net-modern-dotnet)) their memory profile changes. Capacity numbers measured on .NET 8 replicas don't carry over; re-measure after the upgrade. Opting .NET 8 services into DATAS during peak week is a change you don't need.
- **A replica that sees one CPU runs Workstation GC**, whatever the project file says. Log `GCSettings.IsServerGC` and `Environment.ProcessorCount` at start-up so nobody has to guess.

> **Boundary check:** GC mode is a tuning decision with single-digit percentage effects on throughput, and much larger effects on memory. It never fixes blocking, leaks or unbounded queues. Change it only after a burst test shows the GC is the bottleneck.

The deeper per-service decision (DATAS tuned, classic Server GC, or Workstation) is worked through in [DATAS versus Server GC for burst latency](#sa-m09/h-q427-datas-versus-server-gc-for-burst-latency), and the failure mode of turning DATAS off on big nodes in [Disabling DATAS sizes the GC to the node](#sa-m09/h-q426-disabling-datas-sizes-the-gc-to-the-node).

### Containers: what .NET reads from the cgroup

**In plain English:** when a .NET process starts in a container, it reads the container's CPU and memory limits and sizes the thread pool and the GC from them. Choose the limits, and you've chosen the runtime's behaviour.

**The everyday analogy:** moving into a furnished flat. You measure the rooms on day one and buy furniture to fit. Where the analogy breaks: .NET measures once, at start-up. On Container Apps that's fine, because a size change creates a new revision and new processes; on a platform that resizes a running container in place, the runtime's plan can be out of date.

.NET is container-aware, and it makes its decisions from the limits the container reports. The Kubernetes view (requests, limits, CFS throttling, the OOM killer) is taught in [.NET in containers: GC settings that matter](#k8s-pod-lifecycle/h-net-in-containers-gc-settings-that-matter) and [OOMKilled: what the kernel sees](#k8s-pod-lifecycle/h-oomkilled-what-the-kernel-sees). In short:

- **CPU limit → `Environment.ProcessorCount`**, rounded up. That sizes the thread pool's minimum and, under Server GC, the maximum heap count. With no CPU limit, the process sees every core on the host. `DOTNET_PROCESSOR_COUNT` overrides it.
- **Memory limit → GC heap hard limit.** With a memory limit and no explicit setting, the heap hard limit is the larger of **20 MB or 75% of the limit**. The other 25% is for everything the GC doesn't own: thread stacks, native allocations (TLS, sockets, SQL client buffers), JIT-compiled code and the runtime.
- **The GC limit protects only the GC heap.** If the managed heap hits it, you get an `OutOfMemoryException` you can log. If native memory or stacks push the *process* over the container limit, the kernel kills it with no exception and no dump ([OOMKilled with a small managed heap](#sa-m09/h-q428-oomkilled-with-a-small-managed-heap)).

On **Azure Container Apps**, the CPU and memory you choose for a container become its limits. The consumption profile offers fixed CPU and memory pairs; check the current list for your workload profile. ParcelPath's lesson from 1 December is about what the runtime does with those numbers:

| Replica size (illustrative) | ProcessorCount | Pool minimum | GC | Heap hard limit |
|---|---|---|---|---|
| 0.5 vCPU, 1 Gi | 1 | 1 thread | Workstation | 768 MiB |
| 1 vCPU, 2 Gi | 1 | 1 thread | Workstation | 1.5 GiB |
| 2 vCPU, 4 Gi | 2 | 2 threads | Server with DATAS | 3 GiB |

The two older services on **App Service** see the instance's processors and memory, shared with any other app in the same plan. Server GC there sizes itself to the instance; with several apps per plan, consider DATAS (on .NET 9+) or Workstation GC, and measure.

> **Try this yourself:** run any ASP.NET Core app in Docker with `--cpus=0.5`, then with `--cpus=2`, and log `Environment.ProcessorCount`, `GCSettings.IsServerGC` and `ThreadPool.GetMinThreads` at start-up. Then hit a deliberately blocking endpoint with 200 concurrent requests and watch `dotnet.thread_pool.thread.count` with `dotnet-counters`. The difference between the two runs is 1 December's lunchtime in miniature.

> **Boundary check:** the cgroup tells .NET its limits, not its neighbours. On a shared node, CPU throttling from the platform's quota looks like slowness inside the app, and `ProcessorCount` won't explain it. Watch the platform's throttling metrics alongside the runtime's.

**Edge cases and exceptions:**

- **An explicit hard limit replaces the 75% rule.** `DOTNET_GCHeapHardLimit` (bytes, in hex) or `HeapHardLimitPercent` wins over the default. A value copied from a bigger replica's settings can exceed a smaller container's limit, and then the kernel, not the GC, has the last word.
- **The limit is read once.** A process started before a limit was set, or moved between sizes without a restart, keeps its original plan. Log the GC's available memory at start-up, as implementation section 5 does, so a mismatch is visible.

Memory leaks are the other half of container memory, and they look the same from outside: the working set climbs until the kernel ends it. The common .NET shapes, each with a worked answer in Module 9:

- **An unbounded static cache** keyed by request data ([Unbounded static cache keyed by tracking URLs](#sa-m09/h-q419-unbounded-static-cache-keyed-by-tracking-urls)).
- **Event handlers** on a long-lived object that root short-lived ones ([Singleton event roots a million finished handlers](#sa-m09/h-q420-singleton-event-roots-a-million-finished-handlers)).
- **Undisposed timers and linked cancellation sources.**

## Boundaries, trade-offs and anti-patterns

### When to use it

- **`async` all the way** for any code that waits on I/O: HTTP, SQL, Redis, Service Bus, Blob Storage, files.
- **`ValueTask`** on hot interfaces where most calls complete synchronously, after measuring, and only where callers await once.
- **Per-call budgets** on every downstream call, and degradation for optional data.
- **The request timeouts middleware** on every public endpoint, with a status code your clients understand.
- **A concurrency limiter** in front of work a replica can't scale past, so overload becomes fast 503s.
- **Bounded channels** for in-process hand-offs, with the "full" signal mapped to backpressure the producer can see.
- **`Span<T>` and `ArrayPool<T>`** in parsers, serialisers and buffer-heavy paths that a profile shows are allocation-bound.
- **DATAS (the .NET 9+ default)** for most services in containers.

### When NOT to use it

- **`.Result`, `.Wait()` or `GetAwaiter().GetResult()` in request code.** The only safe places are `Main` before the host starts, and code that genuinely has no async caller, and even there prefer async `Main`.
- **`Task.Run` in ASP.NET Core to "make it async".** It moves blocking to another pool thread and adds a hop. Use it for CPU-bound work you must take off a UI thread, which ASP.NET Core doesn't have.
- **`async void`**, except event handlers.
- **`MinThreads` as the fix.** It's a bandage with a removal date.
- **Unbounded channels or queues** in front of a slower consumer.
- **`ValueTask` everywhere**, or cached and shared `ValueTask` instances.
- **`ConfigureAwait(false)` sprinkled through ASP.NET Core app code** as if it fixed blocking.
- **Spans and pooling in code that isn't hot.** They make code harder to read and pooled-buffer bugs are security bugs.
- **Turning DATAS off fleet-wide** to win a benchmark.
- **Sub-1-vCPU replicas for latency-critical ASP.NET Core APIs** that might block anywhere, including in libraries you don't control.

### Hard boundaries and costs

- **The pool adds threads slowly on purpose.** Above the minimum, starvation recovery takes seconds to minutes. Bursts outrun it.
- **The minimum is the processor count**, which is the rounded-up CPU limit in a container. Small replicas start with tiny pools.
- **Async isn't free.** A suspended method allocates its state machine and a task; a few hundred nanoseconds per `await` is typical. Against a network call, that's noise.
- **A span can't cross an `await`.** Restructure into a synchronous helper, or use `Memory<T>`.
- **A `ValueTask` can be consumed once.**
- **Cancellation is cooperative.** Code that ignores the token runs to completion, holding its connection.
- **`WaitAsync` and `WhenAny` stop waiting, not working.**
- **The GC hard limit covers the GC heap only**; native memory and stacks share the other 25%.
- **DATAS trades a few per cent of peak throughput** and some burst latency for a much smaller heap.
- **Chiseled images have no shell.** Diagnostics come from outside the container: a diagnostic port, a dotnet-monitor sidecar, or exported metrics.

> **How to choose:** write async from the endpoint to the socket and ban synchronous waits in the build. Give every call a budget and every in-process queue a bound, and turn "full" into a fast, honest error. Size replicas so the runtime sees at least two processors for latency-critical APIs, keep the .NET 9+ GC defaults unless a measurement says otherwise, and export the thread pool queue length so starvation pages someone before retailers do.

> **Mini-challenge:** In January, Devika asks for the delivery window on every lookup, not "updating" on slow-carrier days. The simplest change is raising its budget from 250 ms to 2 seconds. The code is async, so threads aren't the problem. Do you agree?
>
> <details><summary>Answer</summary>
>
> Not as asked. Threads are fine: an awaited call holds none. But the p99 target is 300 ms, and on a slow-carrier day every lookup for that carrier would wait up to 2 seconds, so the target breaks for exactly the parcels people are anxious about. In-flight requests per replica also rise (Little's law: 85 a second × 2 s is about 170), along with open connections to the carrier. Offer a design change instead: refresh delivery windows in the background when scan events arrive, cache them with their age, and show the cached window ("as of 10 minutes ago") when the live call misses its budget. Devika gets a window on nearly every lookup; the request path keeps its 250 ms budget.
>
> </details>

## Runbooks, commands and formulas

### Runbook: is it thread pool starvation?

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

*Start from metrics you already export, confirm with stacks, and only then reach for dumps.*

The signature, in order of how cheaply you can see it:

1. **Request duration rises while dependency durations don't.** The gap is time spent queueing inside the process.
2. **`dotnet.thread_pool.queue.length` stays above zero** and **`dotnet.thread_pool.thread.count` climbs by one or two a second**, with CPU well under 100%.
3. **`dotnet.thread_pool.work_item.count`** (completed items, a counter) grows slowly compared with normal.
4. **Stacks** show many pool threads in `GetResultCore`, `InternalWaitCore`, `ManualResetEventSlim.Wait` or `Monitor.Wait`.

**Edge cases and exceptions:**

- **Connection pool exhaustion looks similar from outside.** p99 up, CPU low, dependencies "normal". But with async code, requests waiting for one of SqlClient's default 100 pooled connections hold no thread, so the thread pool queue stays at zero. Check the database client's pool metrics, and look for connections that aren't disposed.
- **Locks give a flat, high thread count, not a climbing one**, and stacks in `Monitor.Enter`. The runbook's right-hand branch.

### Commands

`dotnet-counters` reads the `System.Runtime` meter on .NET 9+ apps and falls back to the older EventCounters on .NET 8, where the names differ (`ThreadPool Queue Length`, `ThreadPool Thread Count`). From .NET 10 SDK 10.0.100 you can run the tools without installing them, through `dnx`.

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

The ASP.NET Core and networking signals that sit next to the runtime ones:

| Meter | Instrument | What it tells you during starvation |
|---|---|---|
| `Microsoft.AspNetCore.Hosting` | `http.server.active_requests` | Requests in flight pile up |
| `Microsoft.AspNetCore.Server.Kestrel` | `kestrel.queued_connections`, `kestrel.queued_requests` | Connections or HTTP/2 streams waiting to start |
| `Microsoft.AspNetCore.RateLimiting` | `aspnetcore.rate_limiting.queued_requests`, `aspnetcore.rate_limiting.requests` | The limiter is queueing or rejecting |
| `System.Net.Http` | `http.client.request.time_in_queue` | Outbound calls waiting for a connection, a different problem |
| `System.Net.Http` | `http.client.request.duration` | The dependency's own time, to compare with request time |

When the problem is a hang rather than a slow-down, a dump answers what stacks can't. `dotnet-dump analyze` with `threadpool`, `parallelstacks` and `dumpasync` is walked through in [Weekly hang with an empty sync-block table](#sa-m20/h-q976-weekly-hang-with-an-empty-sync-block-table) and [dumpasync and the 100-second reservations hang](#sa-m20/h-q977-dumpasync-and-the-100-second-reservations-hang). Treat every dump as personal data.

**Getting the tools to a chiseled container.** On 1 December Sumedha could open a console on a replica because `tracking-api` still ran on a large SDK-based image. Once it moves to a chiseled image ([Ch 7](#net-hosting-aot)), there's no shell to exec into, so plan to attach from outside:

- **Reproduce at the same limits** (`--cpus`, `--memory`) in a test environment, with the app started with `DOTNET_DiagnosticPorts` pointing at a socket on a shared volume. That's how ParcelPath measured the mechanism on the afternoon of 1 December.
- **Run dotnet-monitor as a sidecar** sharing a volume with the app, with collection rules that trigger on counters. On Container Apps, a sidecar container and a shared ephemeral volume play the role a native sidecar plays on AKS (shape only — check the current Container Apps docs). The AKS version is in [Evidence before an OOMKill in chiseled pods](#sa-m20/h-q980-evidence-before-an-oomkill-in-chiseled-pods).
- **Export the metrics all the time**, so most incidents never need a tool at all (implementation 6, below).

### KQL: request time versus dependency time

The quickest production proof needs no tools, only Application Insights. If requests slow down while their dependencies don't, the time went to queueing in the process. Shape only — check your table and column names; the query language is taught in [KQL for production forensics](#sre-kql).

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

On Tuesday this showed `p99InProcessMs` tracking `p99RequestMs` almost exactly. Remember that sampled telemetry under-counts; read shapes, not totals.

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

**Threads an async design needs** is about the CPU time, not the waiting time:

```text
busy threads ~= requests per second x CPU seconds each

Peak week after the fix, per replica (illustrative):
  2,500 req/s over 30 replicas = ~85 req/s
  85 req/s x 0.003 s CPU  = ~0.3 busy threads
  in-flight requests      = 85 x 0.24 = ~20
  (in flight, but holding no thread while they wait)
```

**Queue wait during starvation**: when work arrives faster than it completes, the queue grows every second. If a replica completes 30 requests a second and 90 arrive, the queue grows by 60 a second; after 30 seconds a new request waits behind about 1,800 items, which at 30 a second is a 60-second wait. In practice probes fail and clients give up before that. The point is the shape: **starvation latency grows with time, not just with load**, which is why p99 climbed in steps.

**Container memory budget**:

```text
limit                      L
GC heap hard limit         0.75 x L  (default)
left for everything else   0.25 x L
  thread stacks            threads x touched stack
  native                   TLS, sockets, drivers
  runtime                  JIT code, assemblies
```

For a 4 Gi replica that's 3 GiB for the GC heap and 1 GiB for the rest. A service that hosts a native library may need the GC's share lowered (`System.GC.HeapHardLimitPercent`), never the other way round without measuring.

```mermaid
pie title tracking-api replica memory at peak, 4 GiB limit, MiB, illustrative
  "GC heap committed" : 1380
  "Thread stacks touched" : 40
  "Native: TLS, sockets, SQL client" : 210
  "Runtime, JIT code, assemblies" : 170
  "Headroom" : 2296
```

*After the fix, the heap tracks live data under DATAS and the replica has plenty of headroom. Before the fix, 130 blocked requests each held response buffers too.*

> **Mini-challenge:** after the fix, a 2 vCPU replica handles about 85 requests a second at peak with p99 240 ms. Someone proposes going back to 0.5 vCPU replicas and raising the maximum from 30 to 120, "because the code is async now". What do you check before agreeing?
>
> <details><summary>Answer</summary>
>
> Three things. First, **every** blocking path, not just the delivery-window enricher: libraries, logging, a lazy token fetch, any synchronous Redis or SQL call. At 0.5 vCPU the pool starts with one thread, so a single remaining blocking call on a slow day brings 1 December back; at 2 vCPU there's more room for the injection to catch up. Second, the **GC mode**: a replica that sees one processor runs Workstation GC, which is fine for small heaps but changes pause behaviour, so measure the burst p99, not the average. Third, **per-replica overheads**: four times the replicas means four times the connection pools, caches, warm-up and probes, and more connections to Azure SQL and Redis. If a burst load test with a slow `carrier-gateway` passes at 0.5 vCPU with a thread pool queue at zero, it's a valid cost choice; if it doesn't, the 2 vCPU size is buying resilience, not just CPU. The broader version of this decision is in [Two-vCPU or eight-vCPU pods for a .NET API](#sa-m09/h-q435-two-vcpu-or-eight-vcpu-pods-for-a-net-api).
>
> </details>

### Template: the async review checklist

ParcelPath added this to the pull request template for every service that serves requests:

| Check | Why |
|---|---|
| No `.Result`, `.Wait()`, `GetAwaiter().GetResult()` or `Task.WaitAll` outside `Main` | Sync-over-async starves the pool |
| Every async method that does I/O takes a `CancellationToken` and passes it on | Cancelled requests stop doing work |
| Every downstream call has a budget (token or resilience pipeline) | No call can take the request's whole time |
| No `async void` except event handlers | Exceptions crash the process |
| No fire-and-forget without an owner that observes failures | Unobserved exceptions vanish |
| `ValueTask` is awaited once, never stored or shared | Pooled sources are recycled |
| Channels and queues are bounded, with a stated full behaviour | Bursts become backpressure, not memory |
| `SemaphoreSlim` released in `finally`, waited with the token | Permits don't leak |
| Rented arrays returned once, in `finally`; cleared if they held personal data | No double return, no data leak |
| `stackalloc` sized from a constant | No stack overflow from input |
| No `[ThreadStatic]` state read across an `await` | You may resume on another thread |

## Azure and code implementation

### 1. C#: async all the way through the enricher chain

The interface changes first, then each enricher. This touched 14 files in the tracking API and the `ParcelPath.Common` package.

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

The enrichers run in sequence because two of them depend on earlier ones. If they were independent, `Task.WhenAll` over `AsTask()` calls, each with the same token, would run them in parallel.

> **Watch out!** When an interface goes async, check its *callers'* callers. One `IHostedService.StartAsync` in the tracking API called the old synchronous `Warm()` method of the snapshot cache and blocked start-up; in .NET 10 the right fix was to make warm-up genuinely async and let the host start ([Cache warm-up no longer blocks start-up in .NET 10](#sa-m09/h-q447-cache-warm-up-no-longer-blocks-start-up-in-net-10)).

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

The minimal API's `CancellationToken` parameter is `HttpContext.RequestAborted`, which the timeout middleware cancels at 800 ms. The limiter's `PermitLimit` came from Yatin's load test: the in-flight count at which p99 started to rise, with margin. Distributed limits across replicas, and limits per retailer, are a separate design ([Distributed limits: Azure Managed Redis](#sd-resilience/h-distributed-limits-azure-managed-redis)).

### 3. C#: the scan buffer with real backpressure

`carrier-gateway` applies the same ideas to writes. Carriers post scans to it in bursts; it publishes them to Service Bus, where `scan-ingest-worker` picks them up. It acknowledges a scan only after Service Bus accepts it, batches sends for efficiency, and pushes back when its buffer is full.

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

Register `ScanBuffer` as a singleton and `ScanPublisher` with `AddHostedService`. Since .NET 6, an unhandled exception in a `BackgroundService` stops the host by default, which is what you want here: a dead publisher with a full buffer would hang every writer. The `RunContinuationsAsynchronously` flag matters more than it looks: without it, completing 100 waiting requests would run their continuations on the publisher's thread, one after another ([Inline TaskCompletionSource continuations freeze the feed](#sa-m09/h-q404-inline-taskcompletionsource-continuations-freeze-the-feed)). Graceful shutdown with work in flight is in [Ten-minute batches killed on every deployment](#sa-m09/h-q448-ten-minute-batches-killed-on-every-deployment); Service Bus batching and settlement are in [Service Bus](#messaging-service-bus).

### 4. C#: spans and pooled buffers where they earn their keep

Tracking numbers arrive from retailers with spaces, dashes and lower case. Normalising them happens on every lookup, so it's worth doing without allocating more than the final cache key.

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

The `label-print` Azure Functions app (isolated worker) renders PDF labels into pooled buffers. Labels contain names and addresses, so Harshad's rule applies:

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

`Render` is synchronous and takes a `Span<byte>`; the `await` uses `Memory<byte>`. The array goes back only after the write has finished.

### 5. Container Apps: replica size and runtime settings

Tushar changed the tracking API's container from 0.5 vCPU and 1 Gi to 2 vCPU and 4 Gi, keeping the same 12 to 30 replica range. Shape only — check the current docs for the API version and the CPU and memory pairs your workload profile allows.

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

- **Liveness checks only the process.** `/healthz/live` doesn't call Redis, SQL or the carrier, so a slow dependency can't get healthy replicas restarted. Readiness may check dependencies. The general rules are in [5. C#: probe endpoints and graceful shutdown in ASP.NET Core](#k8s-pod-lifecycle/h-5-c-probe-endpoints-and-graceful-shutdown-in-asp-net-core).
- **GC values in environment variables are hexadecimal.** `0x10` is 16. `DOTNET_GCHeapHardLimitPercent=70` would mean 0x70, which is 112.
- **The GC is left at its defaults**: Server GC from the Web SDK, DATAS from .NET 10, hard limit 75% of 4 Gi. The tracking API has little native memory, so there's nothing to tune. `label-print`, which hosts a native PDF library, lowers `System.GC.HeapHardLimitPercent` instead.

The project file records the intent, so a reviewer doesn't have to know the defaults:

```xml
<PropertyGroup>
  <TargetFramework>net10.0</TargetFramework>
  <!-- Defaults for ASP.NET Core, stated on purpose -->
  <ServerGarbageCollection>true</ServerGarbageCollection>
  <ConcurrentGarbageCollection>true</ConcurrentGarbageCollection>
  <!-- DATAS is on by default with Server GC on .NET 9+: do not set GarbageCollectionAdaptationMode -->
</PropertyGroup>
```

And the app logs what the runtime actually chose, once, at start-up:

```csharp
var minWorkers = 0;
ThreadPool.GetMinThreads(out minWorkers, out _);
app.Logger.LogInformation(
    "Runtime: processors {Processors}, server GC {ServerGc}, min worker threads {MinWorkers}, GC heap limit {HeapLimit} bytes",
    Environment.ProcessorCount, System.Runtime.GCSettings.IsServerGC, minWorkers,
    GC.GetGCMemoryInfo().TotalAvailableMemoryBytes);
```

### 6. OpenTelemetry: export the runtime meters and alert on the queue

On .NET 9+, the runtime publishes the `System.Runtime` meter itself; the OpenTelemetry SDK only needs to listen to it by name. The pipeline (distro, Collector, sampling) is ParcelPath's standard one, taught in [Getting it into Azure: the distros, SDK 3.x and direct OTLP](#sre-otel/h-getting-it-into-azure-the-distros-sdk-3-x-and-direct-otlp).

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

The alert ParcelPath added for every request-serving service:

| Signal | Condition (illustrative) | Severity |
|---|---|---|
| `dotnet.thread_pool.queue.length` | above 50 on any replica for 2 minutes | Page the owning team |
| `dotnet.thread_pool.thread.count` | above 8 × processors for 10 minutes | Ticket: something blocks |
| `aspnetcore.rate_limiting.requests` with a rejection result | above 1% of requests for 5 minutes | Page: capacity or a stuck dependency |
| `dotnet.process.memory.working_set` minus `dotnet.gc.last_collection.memory.committed_size` | rising for 1 hour | Ticket: native growth |

Alert design, burn rates and routing are the SRE track's subject: [SLIs, SLOs, SLAs and error budgets](#sre-slos) and [Azure Monitor architecture and cost](#sre-azure-monitor).

### 7. The build: analysers that catch it before review

Rules are cheaper than reviews. ParcelPath's shared `.editorconfig` for request-serving projects:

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

The `VSTHRD` rules come from the `Microsoft.VisualStudio.Threading.Analyzers` package (shape only — check the current rule list and severities). With `TreatWarningsAsErrors` in the pipeline, Prachi's delivery-window change would have failed the build with a message that explained why, which is a far kinder teacher than a 14-second lunchtime. The pipeline side, and the burst load test as a release gate, belong to Ch 9 and Ch 10: [Azure DevOps multi-stage YAML pipelines](#net-azure-devops) and [Testing and quality gates for .NET services](#net-testing).

### Production checklist

- [ ] No synchronous waits on tasks in request code; analysers enforce it as errors.
- [ ] Every I/O method takes and forwards a `CancellationToken`.
- [ ] Every public endpoint has a request timeout policy; every downstream call has a budget.
- [ ] Optional data degrades on budget expiry; required data fails fast.
- [ ] A concurrency limiter protects each replica, with a short queue and a 503.
- [ ] In-process queues are bounded, with a documented full behaviour.
- [ ] Liveness probes don't touch dependencies.
- [ ] Latency-critical APIs run on replicas where the runtime sees at least two processors, or have passed a burst test at a smaller size.
- [ ] Start-up logs processors, GC mode, pool minimum and the GC memory limit.
- [ ] `System.Runtime`, Hosting, Kestrel, rate limiting and HTTP client meters are exported.
- [ ] Alerts fire on the thread pool queue and on native memory growth.
- [ ] Any `MinThreads` floor has an owner and a removal date.
- [ ] Rented buffers holding personal data are cleared on return.
- [ ] A burst load test with a slow dependency runs before every release in peak season.
- [ ] Dumps are treated as personal data, with a documented capture and deletion process.

## War stories

> **War story:** *The 14-second Tuesday.* ParcelPath's own, on your first day. One `.GetAwaiter().GetResult()` on a carrier ETA call, written into a synchronous interface, tested against completed tasks and never load-tested. At lunchtime, about 4 million lookups an hour, each 0.5 vCPU replica started with one worker thread and needed dozens. p99 rose in steps to 14 s at 12:10 with CPU at 18%, scale-out from 12 to 30 replicas added more starving replicas, and probes on the starved pool restarted them. `dotnet-counters` named the cause at 12:27, a rollback at 12:31 ended it, and `dotnet-stack` proved the mechanism that afternoon. **Lesson:** "p99 up, CPU low" is starvation until proven otherwise. Make interfaces async, size replicas for the runtime, and export the queue length.

> **War story:** *The floor that became the ceiling.* A team elsewhere fixed a starvation incident by setting `MinThreads` to 1,000 and moved on. Two years later the service ran 700 threads at steady state, its memory had crept to the container limit, and a deployment that added a native library pushed it over. Every pod was OOMKilled within an hour. The original blocking call was still there. **Lesson:** a thread pool floor is a bandage. Put a removal date on it and fix the blocking code behind it.

> **War story:** *The address on someone else's label.* A label service rented buffers from `ArrayPool<byte>.Shared` and returned them without clearing. A rendering bug that wrote fewer bytes than it reported sent the tail of the previous label, with another customer's address, to a printer. **Lesson:** a pooled buffer is shared memory. Track the length you wrote, and clear buffers that held personal data when you return them.

> **War story:** *The queue that ate the pod.* An ingest service put incoming events on an unbounded channel and acknowledged them at once. A downstream slowdown let the channel grow to millions of items; the pod was OOMKilled and every acknowledged event in memory was lost. **Lesson:** bound every in-process queue, decide what "full" means for the business, and acknowledge only what's durable.

## Interview corner

**Q1. Why does sync-over-async cause high latency with low CPU, and why doesn't scaling out fix it?**

Each request takes a pool thread and blocks it in `.Result` while the I/O is in flight. The I/O completes on the network, but its continuation needs a pool thread too, and they're all blocked, so it queues behind new requests. The pool starts at the processor count and, past that, adds threads slowly, about one or two a second after a quick initial rise, so latency grows with time while CPU stays low because the threads are waiting, not working. Scaling out adds replicas that each start with a tiny pool, get their share of the burst at once, and starve the same way; if probes share the pool, restarts make it worse. The fix is async all the way; a higher `MinThreads` is a temporary bandage. I'd prove it with `dotnet-counters` (queue length up, thread count climbing slowly) and `dotnet-stack` (threads in `GetResultCore`).

**Q2. When would you return `ValueTask` instead of `Task`?**

When the method is hot and usually completes synchronously, such as a cache hit or a buffered read, and callers will await it exactly once. It avoids allocating a task on the synchronous path and can be backed by a pooled source on the async path. The costs are rules: never await it twice, never store it, never read `.Result` before it completes, because a pooled source is recycled and a second consumer can read another caller's result. For public APIs and most application code I return `Task`; I'd only switch after a profile shows the allocations matter.

**Q3. Do you need `ConfigureAwait(false)` in ASP.NET Core?**

Not in application code. ASP.NET Core has no synchronisation context, so continuations already run on any pool thread and `ConfigureAwait(false)` changes nothing. In libraries that might run under WPF, WinForms or classic ASP.NET, I still use it, because there it avoids deadlocks and unnecessary hops back to the context. It never fixes sync-over-async on ASP.NET Core: the blocked thread is still blocked. .NET 8's `ConfigureAwaitOptions` adds `ForceYielding` and `SuppressThrowing` for infrastructure code.

**Q4. How do you implement a timeout on a downstream call correctly?**

With cancellation, not by abandoning the wait. I create a linked token source from the request's token, call `CancelAfter` with the call's budget, pass the linked token to the call, and dispose the source. If the budget expires while the request is still alive, I degrade for optional data or fail fast for required data; if the request's own token fired, I let the exception propagate. `Task.WhenAny` with a delay, or `WaitAsync`, only stop waiting: the call keeps running and holding its connection. At the endpoint, the request timeouts middleware cancels `RequestAborted` at the endpoint's limit, and `HttpClient.Timeout`'s 100-second default stays as a backstop.

**Q5. Bounded or unbounded channel, and which full mode?**

Bounded, almost always. An unbounded channel turns a slow consumer into unbounded memory and eventually an OOMKill, losing whatever was acknowledged. The full mode is a business choice: `Wait` applies backpressure and is right when the producer can slow down or be told to retry, as with ParcelPath's carrier webhooks returning 503 with `Retry-After`; `DropOldest` or `DropNewest` suit data where the latest value wins, such as positions or telemetry; nothing that's been acknowledged or billed may be dropped. I'd also make sure the consumer's failure stops the host or is alerted on, because a dead consumer with a full bounded channel hangs every writer.

**Q6. A container is OOMKilled but the managed heap is well under its limit. What's happening?**

The GC's heap hard limit, 75% of the container limit by default, only covers the GC heap. The kernel counts the whole process: native allocations from TLS, drivers or native libraries, thread stacks, JIT code and the runtime. If those grow, typically with concurrency, the process crosses the container limit and the kernel kills it with no exception and no dump. I'd compare `dotnet.process.memory.working_set` with `dotnet.gc.last_collection.memory.committed_size` to see the non-GC share, bound concurrency, budget the 25% explicitly, and capture evidence from outside the container before the limit, for example with a dotnet-monitor sidecar.

**Q7. What is DATAS, and when would you turn it off?**

Dynamic Adaptation To Application Sizes: a Server GC mode, on by default since .NET 9, that starts with one heap, grows and shrinks the heap count with load, and caps the gen0 budget from the live data size, so the heap tracks the app rather than the machine's cores. Learn's benchmarks show 2–3% lower peak throughput for over 80% less working set. I'd keep it on for most containerised services. For a latency-critical, bursty service with dedicated memory headroom I'd first tune it (a lower target TCP, larger gen0 growth in .NET 10), and only if the burst p99 still misses the SLO would I switch that one service to classic Server GC, with a memory limit and a bounded heap count. I'd never turn it off fleet-wide to win a benchmark.

## Check your understanding

1. **p99 latency is up, CPU is at 18% and every dependency's duration looks normal. What's your first measurement?**

<details><summary>Answer</summary>

The thread pool: `dotnet.thread_pool.queue.length` and `dotnet.thread_pool.thread.count`. A queue above zero with a slowly climbing thread count is starvation; then `dotnet-stack` shows where threads are blocked.

</details>

2. **A container has a 1.5 vCPU limit. What does `Environment.ProcessorCount` return, and why does it matter?**

<details><summary>Answer</summary>

2, because the limit is rounded up. It sets the thread pool's minimum and, with Server GC, the maximum heap count. At 0.5 or 1 vCPU it would be 1: one starting worker and Workstation GC.

</details>

3. **Does `ConfigureAwait(false)` fix sync-over-async in an ASP.NET Core app?**

<details><summary>Answer</summary>

No. ASP.NET Core has no synchronisation context, so there's no deadlock to fix; the blocked thread is still blocked and the pool still starves. The fix is to await all the way.

</details>

4. **You wrap a carrier call in `Task.WhenAny(call, Task.Delay(250))`. The delay wins. What is the carrier call doing?**

<details><summary>Answer</summary>

Still running, and still holding its connection. `WhenAny` stops waiting, not working. Pass a linked token with `CancelAfter` to the call itself so it's really cancelled.

</details>

5. **A bounded channel for billable usage events is full. `Wait` or `DropOldest`?**

<details><summary>Answer</summary>

`Wait`, with the full signal turned into backpressure the producer can see (a 503 with `Retry-After`, or a slower read from the broker). Dropping is only for data where the latest value wins, never for anything acknowledged or billed.

</details>

6. **A 4 Gi container is OOMKilled while the GC heap sits at 1.2 GiB. Where do you look?**

<details><summary>Answer</summary>

Outside the GC heap: native memory (TLS, drivers, native libraries), thread stacks and the runtime share the 25% the GC doesn't own. Compare working set with the GC's committed size over time, and bound whatever grows with concurrency.

</details>

## Key takeaways

1. **"p99 up, CPU low" means waiting, not working.** Check the thread pool queue first.
2. **Sync-over-async starves the pool** on ASP.NET Core; it deadlocks on .NET Framework. Ban `.Result` and `.Wait()` in request code with analysers.
3. **The pool's minimum is the processor count**, which is the CPU limit rounded up. A 0.5 vCPU replica starts with one worker and Workstation GC.
4. **Past the minimum, threads arrive slowly by design.** `MinThreads` is a dated bandage, never the fix.
5. **`await` releases a thread.** Async needs threads for CPU time, not for waiting time.
6. **Return `Task` by default; `ValueTask` on hot, mostly synchronous paths**, awaited once.
7. **`ConfigureAwait(false)` is for libraries**; ASP.NET Core has no context to escape.
8. **Every call gets a budget, every request gets a timeout**, and optional data degrades instead of failing.
9. **Bound every in-process queue** and turn "full" into backpressure the producer can see.
10. **Spans and pooling are for proven hot paths**; return rented buffers once and clear personal data.
11. **DATAS is the .NET 9+ default for Server GC**; .NET 8 services don't have it, so re-measure memory after upgrading.
12. **The GC heap gets 75% of the container limit**; stacks, native memory and the runtime share the rest.
13. **Prove it with `dotnet-counters`, `dotnet-stack` and `dotnet-trace`**, and export the same meters so the next incident is a graph, not a hunt.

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
