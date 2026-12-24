---
title: Interview · Tier 2, performance, resilience, identity and pipelines
track: .NET & Azure
date: 2026-12-12
summary: Twenty practical .NET on Azure questions, from thread-pool starvation, ValueTask, allocations and GC in containers to EF Core query shape and concurrency, the standard resilience handler, retry storms, HybridCache, Azure SDK client and credential lifetimes, Key Vault and App Configuration refresh, images and Native AOT, the Functions isolated worker, multi-stage YAML with approvals, workload identity federation and Testcontainers. Each one has a ParcelPath answer and interviewer follow-ups.
---

Your first answer was good. The interviewer nods, writes something down and asks: "And how do you know that?" This page is about that second question. Afterwards, you can answer it with a number, the mechanism behind it, and a fix that stays fixed.

## Learning objectives

After reading this page, you'll be able to:

- Explain thread pool starvation and how to prove it
- Fix slow data access and risky retry settings
- Choose safe credential, configuration and container setups
- Explain how to ship code and database changes safely

## In short

This is part 2 of the .NET & Azure interview questions: **Q19–Q38**.

[Tier 1](#net-interview-tier1) asked "do you know how C#, async, ASP.NET Core and EF Core work?" Tier 2 asks what a hiring panel for a senior or lead role really cares about. **Can you keep a .NET service fast, stable and safely released when real traffic arrives?**

Every full answer is set at ParcelPath. This is a UK parcel-tracking and delivery-booking platform. You joined it as principal engineer on Tuesday 1 December 2026. Peak week starts on Tuesday 15 December. At the busiest time:

- the platform serves about 9 million tracking lookups an hour (illustrative);
- it has around 40 .NET services, mostly ASP.NET Core APIs on Azure Container Apps.

The questions cover:

- **runtime performance:** thread-pool starvation, `Task` vs `ValueTask`, allocations on busy paths, and GC modes inside container limits;
- **data access:** N+1 and cartesian explosions in EF Core, compiled queries and bulk updates, and optimistic concurrency;
- **resilience (coping with failures) and caching:** the standard resilience handler, retry storms and socket exhaustion, and HybridCache stampede protection;
- **Azure SDK and identity:** client and credential lifetimes, predictable credential chains, and Key Vault and App Configuration refresh;
- **hosting:** small container images, Native AOT costs and gains, and the Azure Functions isolated worker model;
- **releasing:** multi-stage YAML with environments, approvals and checks, workload identity federation, integration tests with Testcontainers, and EF Core migrations in a pipeline.

> **Aha!** In Tier 2, every good answer has **a number and a mechanism** (how it works).
>
> "We used async" scores little.
>
> This scores well, because it shows you saw it happen and know why. "The tracking API held 400 pool threads blocked in `.Result`. The pool added only a thread or two a second. So the p99 climbed in steps to 14 s with CPU at 18%".

## How to use this tier

### How answers are scored

Look at the second row first. For example, "I think it was the thread pool" is an opinion. "The queue grew while the CPU stayed at 18%" is evidence.

| What they score | What it sounds like when you get it right |
|---|---|
| **Mechanism** | You explain what the runtime, the library or the platform really does, step by step. |
| **Evidence** | Before you change anything, you name the counter, trace, query or log that proves your idea. |
| **Defaults** | You know the built-in defaults (timeouts, retry counts, refresh times) and when they are wrong for you. |
| **Blast radius** | You say what breaks (how far the damage goes) with 40 services and peak traffic, not only on one laptop. |
| **Proportionality** | You do not reach for Native AOT, a cache or a new pipeline tool when a one-line fix is enough. |

### The answer framework

Use the same five steps as in [Tier 1](#net-interview-tier1), and add a measurement to every step:

```mermaid
flowchart TB
  S["1 · Symptom<br/>What the user or the SLO saw"]
  E["2 · Evidence<br/>Counter, trace, query plan or log"]
  M["3 · Mechanism<br/>Why the runtime or library behaves this way"]
  F["4 · Fix and trade-off<br/>Short-term relief, durable fix, the cost"]
  G["5 · Guardrail<br/>Analyser, test, gate or alert so it stays fixed"]
  S --> E --> M --> F --> G
```

### The three parts of the bank

| Part | Questions | Level |
|---|---|---|
| [Tier 1](#net-interview-tier1) | Q1–Q18 | C#, async, ASP.NET Core and EF Core basics |
| **Tier 2 (this page)** | Q19–Q38 | Performance, resilience, identity, hosting and pipelines |
| [Tier 3](#net-interview-tier3) | Q39–Q56 | Principal-level situations with .NET at large scale |

Where ParcelPath's Tier 2 problems happened, in your first week and in peak week:

```mermaid
quadrantChart
  title ParcelPath Tier 2 problems, December 2026
  x-axis Rare at peak --> Hit every peak hour
  y-axis Low impact --> High impact
  quadrant-1 Fix before peak
  quadrant-2 Design out
  quadrant-3 Backlog
  quadrant-4 Hygiene
  Sync over async starvation: [0.88, 0.95]
  N plus 1 tracking queries: [0.82, 0.80]
  Carrier retry storm: [0.55, 0.88]
  Cache stampede on hot keys: [0.60, 0.70]
  Wrong credential in prod: [0.25, 0.78]
  900 MB images slow scale out: [0.70, 0.62]
  Unapproved hotfix path: [0.20, 0.85]
  Mocked only tests: [0.45, 0.55]
```

Keep the [cheat sheet and decision matrix](#net-cheatsheet) open. To read the story behind every answer, start with [the ParcelPath story](#net-story).

> **Try this yourself:** for each question, answer the interviewer follow-ups first, before you read the full answer. If you can handle the follow-ups, you know the topic. If you cannot, the full answer shows which part you were missing.

---

## Runtime performance

### Q19. What is thread-pool starvation? Why did ParcelPath's tracking API reach a 14-second p99 with CPU at 18%?

> **The idea:** Starvation means all the threads are busy waiting, not working. So requests pile up while the CPU stays low.

**Short answer:** Thread-pool starvation happens when pool threads are **blocked and waiting** instead of working. So waiting work cannot run, including the continuations that would free those threads. Once the pool is past its minimum size, it adds threads slowly. So latency goes up in steps while CPU stays low.

The usual cause is **sync-over-async**: `.Result`, `.Wait()` or `GetAwaiter().GetResult()` on an async call.

- Prove it with `dotnet-counters` (thread count rising slowly, long queue) and a stack dump (a list of what each thread is doing).
- Fix it by using async all the way.
- Raising `MinThreads` only hides it for a while.

**Full answer:**

On Tuesday 1 December at 12:10, the lunchtime load pushed tracking-api's p99 from its 300 ms target to **14 s**.

- CPU stayed at 18%.
- The service scaled from its usual 12 replicas (running copies) to its maximum of 30. The p99 hardly moved.

The cause was a small change that looked sensible. It was made by Neha, who is in her first year. A helper on the tracking path called an async carrier-ETA client (ETA means expected arrival time) with `.Result`, because the calling method was not async.

Review passed it. No analyser flagged it. The unit tests were green, because they used a mock (fake) that finished at once. The system allowed it, so the fix was to the system.

What happens underneath:

```mermaid
sequenceDiagram
  participant R as Incoming request
  participant T as Pool thread
  participant C as Carrier ETA client
  participant Q as Pool work queue
  participant P as Thread injector
  R->>T: Run the tracking handler
  T->>C: Start async call, then block on Result
  C-->>Q: Response arrives, continuation queued
  Q-->>T: Needs a free pool thread, none free
  P->>Q: Adds threads slowly past the minimum
  Q-->>T: Continuation finally runs, thread unblocks
  T-->>R: Response after seconds of queueing
```

1. **Every request blocks one pool thread** while the carrier call is running.
2. **The continuation that would finish the call also needs a pool thread.** Under load there is none, so it waits behind the blocked threads.
3. **The pool starts small.** The minimum is the processor count. In a container, this is the CPU limit rounded up. A 1-vCPU Container Apps replica starts with very few threads.
4. **Past the minimum, adding threads is slow.** Learn has a starvation tutorial. It shows that past a few times the number of cores, the count rises by about one or two threads a second. Each step in the p99 is one round of waiting while the pool catches up.
5. **Adding replicas does not help much.** Each new replica has its own small pool. It gets its share of the burst at once and starves the same way. CPU-based scaling never starts at 18%.

**How you prove it** (Kavita ran this on a staging replica):

```bash
# Thread count climbs slowly, queue length stays high, completed items stay low
dotnet-counters monitor -n ParcelPath.Tracking.Api \
  --counters System.Runtime

# Hundreds of threads parked in the same frame
dotnet-stack report -n ParcelPath.Tracking.Api
```

The stacks showed hundreds of threads in `Task.GetResultCore` under the carrier client. Application Insights showed that the carrier call took its normal time, while the whole request took seconds. So the time was spent **waiting in a queue inside the process**, not on the network.

**The fix, in order:**

| Step | What | Why |
|---|---|---|
| Today | Raise the minimum: `System.Threading.ThreadPool.MinThreads` in runtimeconfig | Buys a few hours. Costs memory and context switches |
| Today | Concurrency limiter with a short queue | Fast 503 errors instead of 14-second waits |
| This week | `async` all the way from endpoint to client | The only fix that lets one replica do its share |
| Guardrail | Ban `.Result` and `.Wait()` with an analyser. Export queue length and alert on it | Keeps it fixed |

```csharp
// Before: blocks a pool thread for every in-flight carrier call
var eta = _carrier.GetEtaAsync(parcelId, ct).Result;

// After: the thread returns to the pool while the call is in flight
app.MapGet("/parcels/{id}", async (string id, TrackingService svc, CancellationToken ct) =>
    await svc.GetTrackingAsync(id, ct) is { } view ? Results.Ok(view) : Results.NotFound());
```

> **War story:** the deepest version of this is [SA Q401](#sa-m09/h-q401-sync-over-async-starves-the-checkout-thread-pool). It explains the .NET 6+ blocking heuristic (a rule of thumb in the runtime), and why it shortens starvation but does not stop it. The chapter version, with ParcelPath's full timeline, is [Ch 2 · Async, threads and memory](#net-async-memory).

**What great candidates add:**
- Health probes (health checks) served by a starved pool time out too. So the platform restarts replicas that are healthy but starved, and fewer replicas get all the load. Serve probes from a cheap endpoint.
- `Task.Run` around a blocking call does not fix starvation. It only moves the blocked thread to another place in the same pool.
- For APIs that mostly wait on I/O, scale on the number of running requests or on queue length, not on CPU.

**Red flags:**
- "Add more replicas" or "increase CPU" as the fix.
- "`ConfigureAwait(false)` fixes it." It fixes the classic deadlock in UI apps or old ASP.NET. It does not fix pool starvation in ASP.NET Core.
- Not knowing how to tell starvation apart from a slow dependency (a service you call).

**Interviewer follow-up:** *Why didn't raising `MinThreads` to 500 permanently solve it?*

**Answer:** It hides the bug and moves the limit. Each thread costs stack memory, and GC time to scan its stack. Hundreds of threads ready to run on one or two vCPUs cause constant switching between threads, which makes everyone slower.

With a bigger burst you starve again, only later. It is emergency help for the day of the incident. Remove it once the code is async.

**Interviewer follow-up:** *A library you depend on only has a synchronous API. What do you do?*

**Answer:** First, look for an async option or a newer version. If there is none, keep it apart:

- run the blocking calls on a small, limited set of their own threads (or a separate worker behind a queue). Then they cannot use up the request pool;
- limit how many run at once with a `SemaphoreSlim`;
- put a timeout around it.

Write it down as a known risk, with an owner.

---

### Q20. `Task` vs `ValueTask`: when does `ValueTask` pay off, and what are its rules?

> **The idea:** `ValueTask` can save memory when a result is usually ready at once. In exchange, you must follow strict rules when you use it.

**Short answer:** `ValueTask<T>` avoids creating a `Task<T>` object when a method **usually finishes without waiting**, such as a cache hit. It helps only on busy paths where that is the normal case, and where you have measured memory pressure.

It has strict rules:

- **await it once**;
- **never from two places at once**;
- **never block on it before it finishes.**

If you need to do any of those, call `.AsTask()`. Public APIs use `Task` by default, unless profiling (measuring) says otherwise.

**Full answer:**

ParcelPath's tracking service reads parcel status through a small in-memory cache in front of Redis. At peak, about 85% of lookups are found in the in-memory cache (illustrative).

With `Task<TrackingView>`, every call creates a task object, even when the answer is already in memory. The runtime reuses a few finished tasks, such as `Task.CompletedTask` and some booleans, but not every result.

```csharp
public sealed class TrackingReader(IMemoryCache local, ITrackingStore store)
{
    // Hot path: most calls finish synchronously from memory
    public ValueTask<TrackingView?> GetAsync(string parcelId, CancellationToken ct)
    {
        if (local.TryGetValue(parcelId, out TrackingView? view))
            return ValueTask.FromResult(view);           // no Task allocation

        return new ValueTask<TrackingView?>(LoadAsync(parcelId, ct)); // slow path wraps a Task
    }

    private async Task<TrackingView?> LoadAsync(string parcelId, CancellationToken ct)
    {
        var view = await store.GetAsync(parcelId, ct);
        if (view is not null) local.Set(parcelId, view, TimeSpan.FromSeconds(10));
        return view;
    }
}
```

**The rules, and why they exist.** A `ValueTask` may rely on a shared, reusable `IValueTaskSource`. After you await it, that object can be reused for another operation. So:

| Don't | Because | Instead |
|---|---|---|
| Await the same `ValueTask` twice | The object behind it may already serve another call | Await once and keep the result |
| Await it from two places at once | Same reason: only one reader | `.AsTask()` and share the `Task` |
| `.Result` or `.GetAwaiter().GetResult()` before it finishes | Undefined behaviour for reused sources | Await it, or check `IsCompletedSuccessfully` first |
| Put it in `Task.WhenAll` directly | `WhenAll` takes tasks | `.AsTask()` each one |

```mermaid
flowchart TB
  Q1{"Is this a hot path<br/>you have measured?"}
  Q1 -->|"No"| T["Return Task"]
  Q1 -->|"Yes"| Q2{"Does it usually<br/>complete synchronously?"}
  Q2 -->|"No"| T
  Q2 -->|"Yes"| Q3{"Will callers await once<br/>and never share it?"}
  Q3 -->|"No"| T
  Q3 -->|"Yes"| V["Return ValueTask"]
```

**What great candidates add:**
- An async method that returns `ValueTask` still creates a state machine object on the heap when it really has to wait. `[AsyncMethodBuilder(typeof(PoolingAsyncValueTaskMethodBuilder<>))]` can reuse those objects. But reused state can leak between calls if you are careless. Measure before you use it.
- Changing a public interface from `Task` to `ValueTask` breaks callers who use `WhenAll` or store the result. See a review of exactly that in [SA Q412](#sa-m09/h-q412-reviewing-a-blanket-task-to-valuetask-sdk-switch), and a leak from reused state in [SA Q411](#sa-m09/h-q411-cached-pooled-valuetask-leaks-tenant-flags).
- `IAsyncEnumerable<T>` and many I/O APIs in the framework (sockets, pipes, streams' `ReadAsync(Memory<byte>)`) already use `ValueTask` for this reason.

**Red flags:**
- "`ValueTask` is always faster, so use it everywhere."
- Awaiting a `ValueTask` more than once in a retry loop.
- No measurement before or after.

**Interviewer follow-up:** *How would you show the change was worth it?*

**Answer:** Measure in two places:

- a BenchmarkDotNet run with `[MemoryDiagnoser]` on the busy method, to see bytes created per call;
- a load test at the same request rate, watching the `dotnet.gc.heap.total_allocated` rate and the number of gen0 collections (cleanups of new objects).

If memory use and gen0 GCs go down and p99 does not get worse, keep it. If neither changes, undo it. The extra rules are not worth it.

**Interviewer follow-up:** *Can a `ValueTask` hide a sync-over-async bug?*

**Answer:** It can make one more dangerous. Code that calls `.Result` on a `ValueTask` usually works in tests, because the cache hit finishes at once. Then it fails or blocks on the slow path in production. The analyser rule that bans blocking on tasks should also cover `ValueTask`.

---

### Q21. How do you cut allocations on a hot path, and when shouldn't you bother?

> **The idea:** An allocation is memory your code creates, which must be cleaned up later. Measure first, then remove the biggest waste on busy paths.

**Short answer:** Measure first: how fast memory is created, how often gen0 GC runs, and which code creates the most. Then remove the large, unnecessary allocations in this order:

- **serialiser and options set-up on every request**;
- extra strings and `ToList()` copies;
- boxing, closures, and large temporary buffers.

Useful tools:

- `Span<T>` and `stackalloc` for small parsing with a known limit;
- `ArrayPool<T>` for larger temporary buffers;
- source-generated `System.Text.Json`;
- frozen collections for lookups that are mostly read.

Do not bother if the path is not busy, or memory is not the limit. Then readable code wins.

**Full answer:**

After the starvation fix, Kavita profiled the tracking API at 2,500 requests a second (9 million an hour). The next limit was memory creation, not CPU. There were many gen0 collections and a high allocation rate. She used a `dotnet-trace` with GC allocation events. The biggest sources:

| Hot spot | Why it allocated | Fix |
|---|---|---|
| `new JsonSerializerOptions()` in a helper | Options built again on every call, so the metadata cache was built again too | One static options object, with a source-generated context |
| Tracking-event history built with LINQ and `ToList()` twice | Two copies of every list | One pass, with the list size set in advance |
| Parcel ID parsing with `Split` and `Substring` | A new string for each part | Slicing with `ReadOnlySpan<char>` |
| A `Dictionary` from carrier code to display name, built per request | Built again every time | A `FrozenDictionary` built once at start-up |
| An event payload buffer of 64 KB per response | Above 85,000 bytes it goes on the large object heap | `ArrayPool<byte>.Shared`, or stream directly |

```csharp
// Source-generated JSON: no reflection at runtime, AOT-friendly
[JsonSerializable(typeof(TrackingView))]
internal partial class TrackingJson : JsonSerializerContext;

// Span-based parsing of "PP-2026-00012345": no substrings
static bool TryParseParcelId(ReadOnlySpan<char> id, out int year, out int serial)
{
    year = serial = 0;
    return id.Length == 16
        && id.StartsWith("PP-")
        && int.TryParse(id.Slice(3, 4), out year)
        && int.TryParse(id.Slice(8), out serial);
}

// Read-mostly lookup built once
static readonly FrozenDictionary<string, string> CarrierNames =
    new Dictionary<string, string> { ["CA"] = "Carrier A", ["CB"] = "Carrier B" }
        .ToFrozenDictionary(StringComparer.OrdinalIgnoreCase);
```

**The rules for the sharp tools:**
- `Span<T>` is a `ref struct`: it lives on the stack. C# 13 relaxed the old rule. So a span local is allowed inside an `async` method, if you do not use it across an `await`. C# 14 adds automatic conversions between arrays and spans (check the current docs for the exact rules).
- Use `stackalloc` only for **small sizes with a fixed limit**. Never take the size from input you do not trust ([SA Q438](#sa-m09/h-q438-stackalloc-sized-from-an-untrusted-length-field)).
- `ArrayPool<T>` gives you an array **at least** as big as you asked for, and it may contain old data. So:
  - track the real length yourself;
  - return it exactly once, and never use it after that;
  - clear it if it held anything sensitive ([SA Q436](#sa-m09/h-q436-rented-buffers-leak-contract-text-between-tenants)).

```mermaid
flowchart LR
  M["Measure allocation rate<br/>and gen0 GCs"] --> H{"Is the path hot<br/>and GC visible in p99?"}
  H -->|"No"| K["Keep readable code"]
  H -->|"Yes"| A["Remove per-request set-up<br/>and needless copies"]
  A --> B["Spans for small parsing,<br/>pools for big buffers"]
  B --> R["Re-measure under load"]
```

**What great candidates add:**
- The biggest gains are usually boring ones: a cached serialiser, no `ToList()` on a list, streaming a response instead of building it all in memory first.
- Less allocation shows up as fewer gen0 GCs and fewer very slow requests, not as higher average throughput. Measure the slowest requests.
- .NET 10's JIT keeps getting better at escape analysis (some small objects can go on the stack). Do not tune by hand what the runtime now does for you. Check the release notes for each version.

**Red flags:**
- Rewriting a whole service with spans "for performance" without a profile.
- A `stackalloc` size taken from a request header.
- Returning a pooled array and keeping a slice of it.

**Interviewer follow-up:** *What's the large object heap, and why did the 64 KB buffer matter?*

**Answer:** Objects of 85,000 bytes or more go on the LOH (large object heap). It is cleaned only during gen2 (the full, expensive cleanup), and is not compacted by default. Creating a big buffer for each request fills it quickly and forces costly gen2 collections.

Borrowing from a pool, or streaming without a big buffer, removes this waste.

**Interviewer follow-up:** *When is a Span rewrite the wrong investment?*

**Answer:** When the time is spent somewhere else: waiting for SQL, Redis or a carrier. Saving CPU or memory on a path that is 95% I/O waiting changes nothing that users see. The profile decides.

---

### Q22. Server GC, Workstation GC and DATAS: how does the GC behave in a container, and how do you size a .NET replica on Container Apps?

> **The idea:** The garbage collector sizes itself from what it can see inside the container. So the CPU and memory limits change how it behaves.

**Short answer:** ASP.NET Core uses **Server GC** by default. It has one heap and one GC thread per logical CPU, and is tuned for high throughput.

Since .NET 9, **DATAS** (dynamic adaptation to application sizes) is on by default with Server GC. It starts with one heap and adds heaps only when GC cost needs it. This keeps memory close to the size of the live data.

Inside a container, the runtime reads:

- the **CPU limit** (the processor count becomes the limit, rounded up);
- the **memory limit** (by default, the GC heap can use at most 75% of it).

So give each replica real limits. Keep DATAS unless latency during bursts shows you must not. Use Workstation GC for very small replicas with little traffic.

**Full answer:**

tracking-api runs between 12 and 30 Container Apps replicas, each with 1 vCPU and 2 GiB (illustrative). What the runtime sees:

```mermaid
flowchart TB
  subgraph replica["One Container Apps replica"]
    L["Limits: 1 vCPU, 2 GiB"]
    P["Processor count: 1"]
    H["GC heap hard limit:<br/>75 percent of 2 GiB"]
    G["Server GC with DATAS:<br/>heap count adapts to load"]
  end
  L --> P
  L --> H
  P --> G
  H --> G
  G --> O{"Working set near<br/>the memory limit?"}
  O -->|"Yes"| K["Container restarted<br/>for out of memory"]
  O -->|"No"| S["Steady state"]
```

| Mode | Heaps | Best for | Watch out |
|---|---|---|---|
| **Server GC with DATAS** (default since .NET 9) | Starts at one, grows with GC cost | Most APIs on Container Apps and AKS | A few GCs to warm up after a sudden burst |
| **Classic Server GC** (`GCDynamicAdaptationMode=0`) | One per CPU | Bursty services where latency is critical and memory is their own | Without limits, memory grows with the number of cores, not with load |
| **Workstation GC** | One | About one vCPU, many small replicas, low allocation rate | Longer pauses on big heaps |

**ParcelPath's sizing rules.** Manoj's platform team wrote them into the service template:

1. **Always set CPU and memory per replica.** Container Apps requires them. On AKS, use policy to make requests and limits required.
2. **Leave DATAS on.** Log `GC.GetConfigurationVariables()` at start-up. Then the first log line of every replica shows the mode and heap limit.
3. **Measure memory in use during a burst**, not in a steady-rate test. Size memory for the burst plus spare room.
4. **Leave room for memory outside the GC.** The 75% hard limit leaves a quarter for native memory, thread stacks, the JIT and TLS buffers. Heavy native users (image libraries, some database drivers) need more.
5. **For APIs that mostly wait on I/O, prefer more small replicas.** Many 1-vCPU replicas scale out faster, and each failure is smaller than with a few 4-vCPU replicas. But each has a fixed overhead. Measure both ([SA Q435](#sa-m09/h-q435-two-vcpu-or-eight-vcpu-pods-for-a-net-api)).

```xml
<!-- Explicit, reviewable GC settings in the project file -->
<PropertyGroup>
  <ServerGarbageCollection>true</ServerGarbageCollection>
  <ConcurrentGarbageCollection>true</ConcurrentGarbageCollection>
  <!-- DATAS stays on by default with Server GC in .NET 9 and later -->
</PropertyGroup>
```

> 🔗 **Deep dive:** to see how containers work here (cgroups, CFS throttling, why a CPU limit can slow you even on an idle node), read [Kubernetes: .NET in containers, GC settings that matter](#k8s-pod-lifecycle/h-net-in-containers-gc-settings-that-matter). Turning DATAS off and sizing to the node is [SA Q426](#sa-m09/h-q426-disabling-datas-sizes-the-gc-to-the-node). DATAS vs Server GC for latency during bursts is [SA Q427](#sa-m09/h-q427-datas-versus-server-gc-for-burst-latency).

**What great candidates add:**
- A restart for out-of-memory with a small managed heap usually means native memory, not the GC ([SA Q428](#sa-m09/h-q428-oomkilled-with-a-small-managed-heap)).
- The System.Runtime meter in .NET 9+ has no "% time in GC" counter. Use GC pause time and collection counts instead.
- You can tune DATAS (for example, a lower GC cost target) before you give up on it.

**Red flags:**
- "Turn off Server GC to save memory", with no measurement.
- No memory limit, and then surprise when replicas are killed at peak.
- Setting `GCHeapCount` without knowing that it turns DATAS off.

**Interviewer follow-up:** *Your p99 rose 4 ms after the .NET 10 upgrade and memory fell 50%. Keep DATAS?*

**Answer:** If the p99 is still within the 300 ms target, yes. Use the memory saving for fewer replicas or cheaper sizes. If it is not within target:

1. tune DATAS first;
2. then add replicas before known busy times;
3. only then think about classic Server GC for that one service, with a memory limit and a written exception.

**Interviewer follow-up:** *How do you tell GC pauses apart from thread-pool queueing in the p99?*

**Answer:** Put the GC pause events from a trace (or the pause-time counter) next to the slow requests on a timeline. If slow requests happen at the same time as gen2 pauses or long gen0/gen1 pauses, it is the GC. If pauses are short but the thread-pool queue is long, it is queueing (see Q19).

---

## Data access with EF Core

### Q23. The tracking page fires 120 queries per request. How do you find and fix N+1 and cartesian explosion in EF Core?

> **The idea:** N+1 sends far too many small queries. A cartesian explosion sends one query that returns far too many rows.

**Short answer:**

- **N+1** is one query for a list, then one more for each item. It usually comes from lazy loading, or a loop with a query inside.
- **Cartesian explosion** is the opposite mistake. One query `Include`s several collections, so the database returns a row for every combination.

Find both by logging or tracing the SQL for each request. Fix N+1 with **projection** (`Select` into a DTO) or eager loading. Fix the explosion with **projection** or `AsSplitQuery()`. Projection is usually the best fix for both, because it reads only the columns the page needs.

**Full answer:**

Divya's retailer-integration team said that the retailer tracking widget was slow for parcels with long histories. A trace of one request to `GET /parcels/{id}/timeline` showed **120 SQL calls**. The code:

```csharp
// Before: lazy loading proxies turn each navigation into a query
var parcel = await db.Parcels.SingleAsync(p => p.Id == id, ct);
var timeline = parcel.Events                      // 1 query for events
    .Select(e => new EventDto(
        e.OccurredAt,
        e.Depot.Name,                             // 1 query per event for the depot
        e.Scans.Count))                           // 1 query per event for scans
    .ToList();
```

There were about 40 events, and each one touched two navigations (links to related data). That is about 1 + 1 + 40 × 2 queries. Each one is a network round trip to Azure SQL. The first try to fix it went too far the other way:

```csharp
// Overcorrection: one query, rows multiplied across collections
var parcel = await db.Parcels
    .Include(p => p.Events).ThenInclude(e => e.Scans)
    .Include(p => p.Events).ThenInclude(e => e.Depot)
    .Include(p => p.Notifications)
    .SingleAsync(p => p.Id == id, ct);
```

Say there are 40 events, with on average 5 scans each, and 30 notifications. Then the joined result is about 40 × 5 × 30 = **6,000 rows**, for a page that shows 40 lines (illustrative numbers). That is the cartesian explosion.

```mermaid
flowchart LR
  subgraph nplus1["N plus 1"]
    A1["1 query: parcel"] --> A2["1 query: events"]
    A2 --> A3["40 queries: depots"]
    A2 --> A4["40 queries: scan counts"]
  end
  subgraph cart["Cartesian explosion"]
    B1["1 query with<br/>3 collection joins"] --> B2["6,000 rows<br/>for 40 lines"]
  end
  subgraph proj["Projection"]
    C1["1 query, only<br/>needed columns"] --> C2["40 rows"]
  end
```

**The fix: project what the page needs.**

```csharp
var timeline = await db.ParcelEvents
    .AsNoTracking()
    .Where(e => e.ParcelId == id)
    .OrderBy(e => e.OccurredAt)
    .Select(e => new EventDto(e.OccurredAt, e.Depot.Name, e.Scans.Count()))
    .ToListAsync(ct);
```

EF Core turns the navigations inside `Select` into joins and a correlated count (a count for each row) in **one** query that returns 40 rows. Sometimes you really need full entity graphs with several collections. Then `AsSplitQuery()` sends one query per collection instead of one multiplied join.

| Tool | Fixes | Cost |
|---|---|---|
| Projection with `Select` | N+1 and explosion. Reads only the needed columns | You write DTOs |
| `Include` | N+1 for one collection | Explosion if you include several collections |
| `AsSplitQuery()` | Explosion | Several round trips. No single consistent view across them unless you use a suitable isolation level ([SA Q453](#sa-m10/h-q453-split-queries-tear-order-totals-during-an-on-sale)) |
| Turning off lazy loading | Hidden N+1 | You must load data on purpose (this is good) |

**Guardrails that Deepak's team added:**
- A test counts the SQL commands for each endpoint, using an EF Core interceptor. It fails if `GET /parcels/{id}/timeline` goes over a budget (say 3).
- EF Core warns about several collection includes with no split mode. In the test setup, this warning is an error (check the current docs for the event ID and setup).
- Lazy-loading proxies were removed from the tracking services.

> 🔗 **Deep dive:** [Ch 4 · EF Core 10 data access and performance](#net-efcore) goes through the full ParcelPath fix. To read the SQL plans, see [Databases: reading execution plans](#db-execution-plans). The five-includes case at large scale is [SA Q452](#sa-m10/h-q452-five-includes-and-a-cartesian-explosion). Lazy loading that turns one statement into 900 queries is [SA Q451](#sa-m10/h-q451-lazy-loading-proxies-turn-a-statement-into-900-queries).

**What great candidates add:**
- Find it in telemetry (the data the live system sends), not only in code review. OpenTelemetry SQL spans for each request show the count at once ([SRE track: OpenTelemetry](#sre-otel)).
- Add indexes for the columns you filter and sort on (`ParcelId`, `OccurredAt`). Even a perfect query is slow if it scans the whole table.
- Never return entities from an API. Serialisers follow navigations. They can start lazy loads or leak columns ([SA Q455](#sa-m10/h-q455-entities-on-the-wire-and-a-serialiser-that-queries)).

**Red flags:**
- "Add `Include` everywhere."
- Hiding it with a cache and leaving 120 queries behind the cache.
- Not knowing that split queries can see data that changed between their round trips.

**Interviewer follow-up:** *Why is projection better than `Include` plus `AsNoTracking()`?*

**Answer:** `AsNoTracking()` removes the cost of change tracking, but it still builds full entities with every column. Projection changes the SQL itself: fewer columns, fewer joins, less data sent, and no entities built. For read-only pages, projection is the bigger gain.

**Interviewer follow-up:** *When would you make `AsSplitQuery()` the default for a context?*

**Answer:** When most queries load several collections, and you accept the consistency cost. Then you can set split queries in the provider options, and choose single queries for particular queries. For ParcelPath's read APIs, projection made this unnecessary. The default stays single queries.

---

### Q24. When do compiled queries, compiled models, no-tracking queries and `ExecuteUpdate` help, and how do you prove it?

> **The idea:** Each of these features removes one specific cost. Know which cost you have before you pick one, and measure the result.

**Short answer:** Each one removes a specific cost.

- **No-tracking** removes change-tracker work on read-only queries.
- **Compiled queries** (`EF.CompileAsyncQuery`) skip the work of processing the LINQ expression on very busy queries.
- **Compiled models** make start-up faster for big models.
- **`ExecuteUpdate` and `ExecuteDelete`** run SQL on many rows at once, without loading entities.

Prove each with a benchmark (a speed test) and a counter in production, because most services do not need all four.

**Full answer:**

| Technique | The cost it removes | When ParcelPath used it |
|---|---|---|
| `AsNoTracking()` | Identity resolution and snapshots for every entity | All read endpoints on the tracking API |
| `EF.CompileAsyncQuery` | Hashing the expression tree and looking up the cache on every call | The single busiest query: status by parcel ID, thousands of calls a second |
| Compiled model (`dotnet ef dbcontext optimize`) | Building the model at start-up | booking-api, whose large model made new replicas slow |
| `ExecuteUpdateAsync` / `ExecuteDeleteAsync` | Loading rows into memory to change or delete them | Marking delivered parcels as archived, every night |
| `DbContext` pooling | Creating and setting up a context for each request | Tracking API (watch for state leaking: [SA Q464](#sa-m10/h-q464-pooled-dbcontext-keeps-the-previous-tenant)) |

```csharp
// Compiled query for the hottest lookup
private static readonly Func<TrackingDb, string, CancellationToken, Task<StatusDto?>> StatusById =
    EF.CompileAsyncQuery((TrackingDb db, string id, CancellationToken ct) =>
        db.Parcels.AsNoTracking()
          .Where(p => p.Id == id)
          .Select(p => new StatusDto(p.Id, p.Status, p.UpdatedAt))
          .SingleOrDefault());

// Set-based archive: one UPDATE statement, no entities loaded
var archived = await db.Parcels
    .Where(p => p.Status == ParcelStatus.Delivered && p.UpdatedAt < cutoff)
    .ExecuteUpdateAsync(s => s.SetProperty(p => p.Archived, true), ct);
```

`ExecuteUpdate` skips the change tracker. So:

- no `SaveChanges` interceptors run;
- there is no concurrency-token check, unless you add it to the `Where`;
- entities already loaded in the context do not see the change.

EF Core 10 also lets you write the setters as a normal lambda, not an expression tree. This makes updates with conditions easier (shape only — check the current docs).

**Proving it.** First, a BenchmarkDotNet test against a SQL Server container for the small cost. Then the signal from production: request time and CPU per request on that endpoint, at the same traffic. Kavita's rule: if the endpoint's p99 does not move, do not release the change, even if the benchmark looks great.

```mermaid
flowchart TB
  P["Profile shows EF Core<br/>overhead on a hot path"] --> Q{"Which cost?"}
  Q -->|"Change tracking"| N["AsNoTracking<br/>or projection"]
  Q -->|"Query compilation"| C["Compiled query"]
  Q -->|"Model build at start-up"| M["Compiled model"]
  Q -->|"Load then save in a loop"| X["ExecuteUpdate<br/>or ExecuteDelete"]
  Q -->|"The SQL itself"| S["Fix the query shape<br/>and indexes first"]
```

**What great candidates add:**
- Use parameters for values. Fixed values written into a query create a new cache entry for each value and defeat the query cache ([SA Q457](#sa-m10/h-q457-literal-constants-defeat-the-query-cache)).
- You must generate compiled models again when the model changes. Put this in the build. If not, an old model breaks at run time ([SA Q458](#sa-m10/h-q458-fourteen-second-model-build-on-every-new-replica)).
- For extremely busy paths, Dapper (a small, fast data library) or raw SQL on the same connection is a fair choice ([SA Q468](#sa-m10/h-q468-ef-core-dapper-or-both-for-procurement)).

**Red flags:**
- Compiled queries everywhere "for speed".
- Using `ExecuteUpdate` on rows with a concurrency token and forgetting to check the token.
- "EF Core is slow, let's rewrite in Dapper", with no profile.

**Interviewer follow-up:** *Why didn't `ExecuteUpdate` fire your audit interceptor?*

**Answer:** Because it does not go through `SaveChanges`. The audit interceptor was connected to `SavingChanges`. For updates on many rows, you have these choices:

- audit with a command interceptor;
- use a database trigger or temporal table (a table that keeps history);
- write the audit rows yourself in the same transaction.

**Interviewer follow-up:** *How big must a model be before a compiled model is worth it?*

**Answer:** There is no fixed number. Measure the time to the first query on a new replica. If building the model takes a large part of start-up (seconds, not milliseconds) and you scale out often, it is worth it. For a service with 20 entities, it usually is not.

---

### Q25. How do you handle concurrency in EF Core? Two depot scanners update the same parcel at once.

> **The idea:** Optimistic concurrency takes no lock. Instead, it checks at save time whether someone else changed the row first.

**Short answer:** Use **optimistic concurrency** (no lock; check for changes when you save). A concurrency token is added to the `WHERE` of every update. On SQL Server, this is a `rowversion` column mapped with `[Timestamp]` or `IsRowVersion()`.

If someone else changed the row first, zero rows are updated, and EF Core throws `DbUpdateConcurrencyException`. Then you **decide**:

- load again and retry;
- merge field by field;
- or return 409 Conflict to the caller.

Use pessimistic locks (lock first) only for short, busy critical sections.

**Full answer:**

At a sorting depot, two scanners can report the same parcel within milliseconds. scan-ingest-worker processes both events at the same time. One says "arrived at depot". The other says "out for delivery". Without a token, the last writer wins, and the timeline can go backwards.

> **Interviewer:** "The last one wins. Isn't that the newest news?"
>
> **Candidate:** "Not always. For example, one scanner loses its signal for a minute. Then the older scan is saved last."

```csharp
public sealed class Parcel
{
    public required string Id { get; init; }
    public ParcelStatus Status { get; private set; }
    public DateTimeOffset StatusAt { get; private set; }

    [Timestamp] public byte[] RowVersion { get; private set; } = [];

    public bool TryAdvance(ParcelStatus next, DateTimeOffset at)
    {
        if (at <= StatusAt) return false;   // older event: ignore, don't go backwards
        Status = next; StatusAt = at; return true;
    }
}
```

```mermaid
sequenceDiagram
  participant A as Scanner A handler
  participant B as Scanner B handler
  participant DB as Azure SQL Database
  A->>DB: Read parcel, RowVersion v1
  B->>DB: Read parcel, RowVersion v1
  A->>DB: UPDATE where RowVersion is v1
  DB-->>A: 1 row, RowVersion now v2
  B->>DB: UPDATE where RowVersion is v1
  DB-->>B: 0 rows affected
  B->>B: DbUpdateConcurrencyException
  B->>DB: Reload v2, reapply if the event is newer
```

The retry loop, with a limit:

```csharp
for (var attempt = 1; ; attempt++)
{
    var parcel = await db.Parcels.SingleAsync(p => p.Id == scan.ParcelId, ct);
    if (!parcel.TryAdvance(scan.Status, scan.At)) return ScanResult.Ignored;
    try
    {
        await db.SaveChangesAsync(ct);
        return ScanResult.Applied;
    }
    catch (DbUpdateConcurrencyException) when (attempt < 3)
    {
        db.ChangeTracker.Clear();   // drop stale state and try again with fresh data
    }
}
```

| Strategy | When | ParcelPath example |
|---|---|---|
| Reload and apply again | The change is a command that you can judge again | Scan events, where "newer event wins" |
| Merge field by field | Different people change different fields | Delivery instructions vs address corrections |
| 409 Conflict to the client | A person made the edit and must see the new state | A retailer editing a booking in the portal, using the token as an ETag |
| Pessimistic lock (`UPDLOCK`) | Very short sections with a lot of competition | Giving out the last delivery slot in a van |

**What great candidates add:**
- Show the token as an HTTP `ETag` (a version tag) and require `If-Match` on updates. Then the browser gets the same check.
- Repeated messages are a different problem. Detect a scan that is delivered again by its message ID or scan ID, not by the concurrency token ([Messaging: delivery, ordering and idempotency](#messaging-delivery)).
- If you use `EnableRetryOnFailure` (the SQL execution strategy) with your own transaction, put the whole unit of work inside `CreateExecutionStrategy().ExecuteAsync(...)`. If not, it throws an error ([SA Q462](#sa-m10/h-q462-retrying-strategy-rejects-explicit-transactions)).

**Red flags:**
- "Wrap it in a serialisable transaction" (the strictest level) for every update.
- Catching `DbUpdateConcurrencyException` and calling `SaveChanges` again without loading again.
- Retry loops with no limit.

> 🔗 **Deep dive:** locking, isolation levels and deadlocks (two transactions waiting for each other) are taught in [Databases: concurrency, locking and deadlocks](#db-concurrency). The Cosmos DB version is [optimistic concurrency with ETags](#db-concurrency/h-cosmos-db-optimistic-concurrency-with-etags).

**Interviewer follow-up:** *Why not just use the scan timestamp as the concurrency token?*

**Answer:** Two scans can have the same timestamp. Clocks on scanners are not exact. And a token must change on **every** update, also when the timestamp does not change.

The database itself updates `rowversion` on every write, so nobody can forget it. Keep the event time for business logic ("newer wins"). Use the row version for the concurrency check.

**Interviewer follow-up:** *Does `ExecuteUpdate` respect the concurrency token?*

**Answer:** Not by itself. It runs the `WHERE` that you give it. Add the token to the filter yourself, and check how many rows were updated.

---

## Resilience and caching

### Q26. Walk me through the standard resilience handler. How would you configure it for a carrier API?

> **The idea:** The handler puts several safety rules around each HTTP call. Know the defaults before you change them for a partner.

**Short answer:** `AddStandardResilienceHandler()` from `Microsoft.Extensions.Http.Resilience` wraps an `HttpClient` in five Polly v8 strategies (rules for handling failure). From outside to inside:

| Order | Strategy | Default |
|---|---|---|
| 1 | **rate limiter** | 1,000 calls at once, queue 0 |
| 2 | **total timeout** | 30 s |
| 3 | **retry** | 3 retries, growing delays with jitter (random part), 2 s base delay |
| 4 | **circuit breaker** (stops calls to a failing service for a while) | 10% failure ratio, at least 100 calls, 30 s sampling window, 5 s break |
| 5 | **attempt timeout** | 10 s |

These defaults are general ones. For a carrier API behind a 300 ms p99 target:

- make the timeouts shorter;
- retry only calls that are safe, or idempotent (safe to repeat);
- add only one handler per client.

**Full answer:**

```mermaid
flowchart LR
  C["HttpClient call"] --> RL["1 · Rate limiter<br/>1,000 permits, queue 0"]
  RL --> TT["2 · Total timeout<br/>30 s"]
  TT --> RT["3 · Retry<br/>3 retries, exponential, jitter"]
  RT --> CB["4 · Circuit breaker<br/>10 percent failures, 100 calls, 30 s"]
  CB --> AT["5 · Attempt timeout<br/>10 s"]
  AT --> N["Network call to the carrier"]
```

Why this order:

- The **rate limiter** is the bulkhead (it limits how much one part can use). Extra calls fail fast instead of waiting.
- The **total timeout** limits the whole operation, including every retry.
- The **retry** is outside the **circuit breaker**. So when the breaker is open, a retry fails at once and does not call a sick carrier.
- The **attempt timeout** is innermost. So each single try has a limit, and a slow try counts as a failure for the breaker.

The retry and the breaker react to HTTP 5xx, 408 and 429, plus `HttpRequestException` and Polly's `TimeoutRejectedException`. By default, the handler **retries every HTTP method**, including `POST`.

carrier-gateway calls an external carrier API. That API's own p99 is about 400 ms (illustrative). tracking-api calls carrier-gateway and must answer within 300 ms p99. If the carrier is slow, it uses a cached ETA.

The defaults (10 s per try, 30 s total) would hold a request open for half a minute. Here is the new setup:

```csharp
builder.Services.AddHttpClient<CarrierEtaClient>(c =>
        c.BaseAddress = new Uri(builder.Configuration["Carriers:EtaBaseUrl"]!))
    .AddStandardResilienceHandler(o =>
    {
        o.AttemptTimeout.Timeout = TimeSpan.FromMilliseconds(800);
        o.TotalRequestTimeout.Timeout = TimeSpan.FromSeconds(2);
        o.Retry.MaxRetryAttempts = 1;
        o.Retry.Delay = TimeSpan.FromMilliseconds(100);
        o.Retry.DisableForUnsafeHttpMethods();          // no retries for POST, PUT, PATCH, DELETE
        o.CircuitBreaker.SamplingDuration = TimeSpan.FromSeconds(10);
        o.CircuitBreaker.MinimumThroughput = 50;
        o.RateLimiter.DefaultRateLimiterOptions.PermitLimit = 200;  // per replica bulkhead
    });
```

The tracking endpoint does not wait the full 2 s. It calls the carrier with its own short deadline (a linked `CancellationTokenSource`). If that passes, it uses the last known ETA from the cache. The resilience handler protects the carrier and the socket pool. The endpoint protects the user.

| Setting | Default | ParcelPath carrier client | Why |
|---|---|---|---|
| Attempt timeout | 10 s | 800 ms | About 2 × the carrier's p99 |
| Total timeout | 30 s | 2 s | Leaves room for one retry |
| Retries | 3 | 1, safe methods only | Retries multiply load at every layer (Q27) |
| Circuit breaker sampling | 30 s | 10 s | Reacts faster at peak |
| Rate limiter permits | 1,000 | 200 per replica | Limits calls in progress to one carrier |

> **Watch out!** The options validator checks that settings fit together. For example, the circuit breaker's sampling window must be at least twice the attempt timeout. The attempt timeout cannot be longer than the total. A bad setup fails at start-up, which is good. Check the current docs for the exact rules.

**One handler per client.** ParcelPath's service defaults added the standard handler to every client through `ConfigureHttpClientDefaults`. Then one team added another handler to its own client. So its calls went through **two** retry layers. Learn's advice is to add one resilience handler and not stack them. Use `RemoveAllResilienceHandlers()` before you add your own.

> 🔗 **Deep dive:** the patterns are timeout, retry with jitter, circuit breaker, bulkhead and Polly's ordering rule. See [Design Patterns: the order inside one pipeline](#dp-resilience/h-the-order-inside-one-pipeline-polly-s-rule). Also see [Services: Polly v8 with Microsoft.Extensions.Http.Resilience](#services-resilience/h-step-5-polly-v8-resilience-with-microsoft-extensions-http-resilience). The ParcelPath chapter is [Ch 5 · HttpClient, resilience and caching](#net-http-resilience).

**What great candidates add:**
- The **hedging handler** (`AddStandardHedgingHandler`) sends a second try at the same time when the first is slow. This is great for reads that are safe to repeat, against replicas. Never use it for writes.
- Make settings reloadable from configuration (named options with reload turned on). Then you can make a timeout longer at peak without a deployment.
- Use `IHttpClientFactory` (typed or named clients), so handlers and connections are shared and replaced. Do not use `new HttpClient()` on every call ([SA Q465](#sa-m10/h-q465-httpclient-per-call-exhausts-sockets-on-aks)).

**Red flags:**
- Keeping 30-second totals on a path that users wait for.
- Retrying a `POST` that books a delivery slot without an idempotency key (an ID that lets the server spot repeats).
- "We use Polly", without knowing where the retry sits compared with the breaker.

**Interviewer follow-up:** *The carrier returns 429 with a `Retry-After` header. What should happen?*

**Answer:** Obey it. (429 means "too many requests".) The HTTP retry options can use the `Retry-After` value as the delay (check the current docs for the option and its default). If `Retry-After` is longer than the time left in the total timeout, do not retry at all.

Fail fast and use the cached ETA. Also tell the owner of the carrier integration. Repeated 429s mean ParcelPath needs a higher limit, or should make fewer calls by caching.

**Interviewer follow-up:** *Why put the rate limiter outermost?*

**Answer:** It is the bulkhead. When the carrier slows down, calls in progress pile up. Without a limit, they use up sockets, memory and threads until the whole replica suffers. Saying no at the entry of the pipeline stops one sick dependency from taking down the tracking API.

---

### Q27. What is a retry storm? How did ParcelPath's carrier slowdown become one, and how do you stop it?

> **The idea:** Retries add load just when a service is struggling. If several layers retry, the calls multiply.

**Short answer:** A retry storm is when **retries multiply the load on a service that is already struggling**. Each layer retries by itself. So three layers with four tries each can turn one user tap into 64 calls. The service gets slower, more calls time out, and more retries start.

Stop it with:

- **retries at one layer only**;
- **short timeouts per try, with backoff (longer waits each time) and jitter**;
- a **circuit breaker** and a **bulkhead**;
- **deadline propagation** (pass the time limit down to each service);
- a **fallback** (a backup answer);
- an **idempotency key** on anything that changes data.

**Full answer:**

On Tuesday 15 December, the first evening of peak week, retailers sent "choose your delivery slot" emails. Many shoppers tapped the link. At 18:40, Carrier A's estimates and booking API slowed from about 400 ms to 6–9 s (illustrative). The chain of calls at the time:

```mermaid
flowchart LR
  M["Mobile app<br/>retries on error"] --> B["booking-api on App Service<br/>hand-written retry loop,<br/>HttpClient per call"]
  B --> G["carrier-gateway<br/>standard handler,<br/>retries every method"]
  G --> X["Carrier A API<br/>6 to 9 s"]
```

One booking tap could become 4 × 4 × 4 = **64** calls to Carrier A. Each of the three layers made up to four tries (one plus three retries). How the number grew:

| Layer | Attempts per incoming call | Calls reaching Carrier A per booking tap |
|---|---|---|
| carrier-gateway only | 4 | 4 |
| Plus booking-api | 4 × 4 | 16 |
| Plus mobile app | 4 × 4 × 4 | 64 |

> **Interviewer:** "You found three layers that retry. Is that everybody?"
>
> **Candidate:** "No. There's a fourth one, with a thumb. The shopper taps again."

Three things turned a slow carrier into an incident:

1. **Timeouts longer than the user would wait.** booking-api's client waited up to 100 s (the `HttpClient` default). So retries were still running long after the shopper had tapped again, which added another 64.
2. **SNAT exhaustion** (running out of outbound ports). booking-api created a new `HttpClient` for every call. On App Service, each new connection to the same public address takes a SNAT port from a small budget for each instance. By 19:05, calls failed with `SocketException`, even when the gateway could have answered ([SA Q987](#sa-m20/h-q987-snat-exhaustion-despite-ihttpclientfactory) covers the SNAT side).
3. **Blind `POST` retries.** Some bookings worked at Carrier A after booking-api had stopped waiting. The retry loop sent the `POST` again. So did the gateway's standard handler, which retries every method by default. By the end of the evening there were **41 duplicate slot bookings** (illustrative).

**The fix:**

```mermaid
flowchart LR
  M["Mobile app<br/>no automatic retry<br/>on timeouts"] --> B["booking-api<br/>IHttpClientFactory, no retry,<br/>short deadline"]
  B --> G["carrier-gateway<br/>safe methods: 1 retry with jitter<br/>POST: idempotency key<br/>breaker and bulkhead"]
  G --> X["Carrier A API"]
```

1. **One owner for retries.** Only carrier-gateway retries, once, with jitter, and only safe methods (`DisableForUnsafeHttpMethods`). booking-api and the app do not retry timeouts.
2. **Idempotency for bookings.** booking-api creates an idempotency key for each booking attempt and sends the same key on every try. carrier-gateway passes it to Carrier A where Carrier A supports it. Where it does not, the gateway removes repeats itself.
3. **Clients from `IHttpClientFactory`.** Shared, reused connections stop the SNAT drain on App Service.
4. **Deadlines flow down.** booking-api passes the time it has left, as a cancellation token and a header. The gateway will not start a try that cannot finish in time.
5. **Breaker and bulkhead.** The gateway's breaker opens when a carrier is failing. The rate limiter limits calls at once per carrier, so one carrier cannot use up the gateway.
6. **Fallback and honest errors.** The app shows "Carrier A is busy, try again in a minute", not a spinning icon. It obeys the `Retry-After` that the gateway passes back.
7. **Retry budget** (a limit on total retries). Polly has no built-in retry budget across calls. ParcelPath built something close to it in the gateway: the breaker plus a limit on retries per second (a rate limiter on the retry path). The full design is in [Ch 5](#net-http-resilience).

> **Aha!** A retry is a **loan** from the service's spare capacity. When the service has no spare capacity, it cannot pay back any of these loans.

> 🔗 **Deep dive:** the general theory is [System Design Q31: how retries cause outages](#sd-interview-tier2/h-q31-how-should-retries-work-and-how-do-retries-cause-outages) and [Architecture: retry trade-offs](#arch-resilience/h-retry-trade-offs-pros-cons). Do not teach it again in the interview. Apply it to the .NET tools. The minute-by-minute timeline is in [Ch 5 · HttpClient, resilience and caching](#net-http-resilience).

**What great candidates add:**
- Mobile and browser clients retry too (and users tap again). Server-side budgets must expect the client to retry.
- Alert on the **ratio** of tries to requests for each dependency. A ratio rising from 1.0 to 1.5 is a retry storm starting.
- A timeout on a `POST` does not mean the write failed. Without an idempotency key, "retry on timeout" means "maybe do it twice".

**Red flags:**
- "Add more retries so fewer requests fail."
- Retrying in every layer "to be safe".
- Adding more booking-api instances as the fix. It gave more SNAT ports for an hour and added more callers that retry.

**Interviewer follow-up:** *How would you know, from telemetry, that retries were the problem?*

**Answer:** Compare the number of calls from carrier-gateway to Carrier A with the number of booking requests that reach booking-api. In normal times the ratio is about 1. That evening it was many times higher.

Distributed traces (the path of one request across services) showed several calls to the dependency per request for the same operation. Carrier A's 429s, the SNAT detector on App Service and the duplicate bookings confirmed it.

**Interviewer follow-up:** *Carrier A recovers. Why might it fall over again straight away?*

**Answer:** Everything that was waiting retries at once. Breakers close together, queued work rushes in, and shoppers who saw errors all tap again. So:

- use jitter on backoff and break times;
- bring traffic back slowly (the breaker's half-open state lets a few calls through first);
- keep the rate limiter for each carrier on during recovery.

---

### Q28. HybridCache: how does it work, what does its stampede protection cover, and what doesn't it cover?

> **The idea:** A hybrid cache keeps data in local memory and optionally in a shared store. Its protection against repeated loading has a limit.

**Short answer:** `HybridCache` (package `Microsoft.Extensions.Caching.Hybrid`) combines two cache levels:

- **L1**: in memory inside the process (`MemoryCache`);
- **L2** (optional): outside the process, any `IDistributedCache`, such as Redis.

`GetOrCreateAsync` checks L1, then L2, then calls your factory (your function that loads the data) and writes both.

It guarantees that **only one caller per key runs the factory at a time, inside one instance**. The others wait for that result. This **does not work across instances**, even with the same L2.

Tags let you mark groups of entries as old. A removal reaches this instance and L2, but **not the L1 of other instances**.

**Full answer:**

ParcelPath caches the "service alerts" banner for each region (for example "Snow is delaying deliveries in the Highlands"). Every tracking page shows it. So at peak the key is read thousands of times a second.

When the entry expired, every waiting request on every replica built it again from Azure SQL at the same time. This is a **stampede**.

```csharp
builder.Services.AddStackExchangeRedisCache(o =>
    o.Configuration = builder.Configuration.GetConnectionString("redis"));   // L2

builder.Services.AddHybridCache(o =>
{
    o.MaximumPayloadBytes = 1024 * 1024;           // default is 1 MB
    o.DefaultEntryOptions = new HybridCacheEntryOptions
    {
        Expiration = TimeSpan.FromMinutes(5),      // L2 lifetime
        LocalCacheExpiration = TimeSpan.FromSeconds(30)
    };
});

public sealed class AlertsService(HybridCache cache, AlertsDb db)
{
    public ValueTask<RegionAlerts> GetAsync(string region, CancellationToken ct) =>
        cache.GetOrCreateAsync(
            $"alerts:{region}",
            async token => await db.LoadAlertsAsync(region, token),
            tags: ["alerts"],
            cancellationToken: ct);
}
```

```mermaid
flowchart TB
  R["Many requests on one replica"] --> L1{"L1 in-process hit?"}
  L1 -->|"Yes"| OK["Return"]
  L1 -->|"No"| L2{"L2 Redis hit?"}
  L2 -->|"Yes"| W1["Fill L1, return"]
  L2 -->|"No"| F["One factory call per key<br/>per replica, others wait"]
  F --> SQL["Azure SQL Database"]
  F --> W2["Write L2 and L1"]
```

What HybridCache gives you, and what it does not:

| It does | It doesn't |
|---|---|
| Joins misses for one key that happen at the same time **inside one instance** | Coordinate across replicas: 60 replicas can still run 60 factory calls |
| Two levels with one API and serialisation (System.Text.Json by default) | Send removals to the L1 of other replicas |
| Marking by tag (`RemoveByTagAsync`), stored as "ignore entries created before now" | Delete tagged entries for real. Old values stay until they expire |
| Refuse values that are too big (1 MB) and keys that are too long (1,024 characters) by default, and log them | Protect you from a flood of keys that users control |

So with 60 tracking replicas, the worst case on expiry is 60 factory calls, not thousands. For ParcelPath that was fine for alerts. For the very busy, expensive keys it was not. The team added:

1. **A short L1 and a longer L2**, so most L1 misses go to Redis, not SQL.
2. **Jitter (a random extra) on L1 expiry** in each replica, so replicas do not expire together.
3. **A single refresher** for the few busiest keys. It writes L2 again with `SetAsync` before it expires, so replicas almost never miss L2.
4. **A short L1 for anything that must change quickly**, because a removal only reaches L1 on the replica that made it.

> **Watch out!** Cached objects that can change. By default, HybridCache creates a new copy for each caller, like `IDistributedCache`. If you mark a type `sealed` and `[ImmutableObject(true)]`, it may give the same object to many callers. Only do that for types that really cannot change.

> 🔗 **Deep dive:** stampede, penetration and avalanche (three ways a cache fails) are explained in [System Design: the cache stampede](#sd-caching/h-6-failure-mode-1-the-cache-stampede-thundering-herd). Coordination across machines with a lease and a last-known-good copy is [SA Q518](#sa-m11/h-q518-hybridcache-stampede-protection-stops-at-the-pod).

**What great candidates add:**
- Do not build keys from raw user input. Random keys let an attacker use the cache to stop your service (denial of service).
- Cache "nothing found" results ("no alerts") for a short time. If not, a missing region hits the database again and again ([SA Q523](#sa-m11/h-q523-random-id-probes-bypass-the-cache-into-cosmos-db)).
- HybridCache is not a session store or a lock service. Use Redis directly for those.

**Red flags:**
- "HybridCache prevents stampedes", with nothing more.
- Long L1 lifetimes for data that must be removed quickly on all replicas.
- Caching tracking data for each user under a key that does not include the parcel or user.

**Interviewer follow-up:** *Output caching or HybridCache for the public tracking page?*

**Answer:** Both, at different layers.

- Output caching (or Front Door caching) stores the **whole HTTP response** for requests that are the same and have no signed-in user. A few seconds of output cache on `GET /parcels/{id}` absorbs many refreshes of the same parcel.
- HybridCache stores **data** that your code puts into many different responses, such as alerts and depot names.

Never output-cache responses that differ by user without putting the difference in the key.

**Interviewer follow-up:** *A region's alert changes. How fast do all replicas see it?*

**Answer:** The replica that calls `RemoveByTagAsync` or `RemoveAsync` sees it at once, and L2 is updated. Other replicas see it when their L1 entry expires: up to the L1 lifetime (30 s plus jitter here).

If that is too slow, send removal messages to all replicas (for example with Redis pub/sub), or keep L1 shorter for that data.

---

## The Azure SDK, identity and configuration

### Q29. How should you manage Azure SDK client and credential lifetimes in an ASP.NET Core service?

> **The idea:** A client and a credential are built to be reused. Creating them for every request wastes time and connections.

**Short answer:** Azure SDK clients (`SecretClient`, `BlobServiceClient`, `ServiceBusClient`, `CosmosClient` and others) are **thread-safe and made to be reused**. Create one per resource per app and register each as a **singleton**, best with `AddAzureClients`.

Create **one credential** (the sign-in object) and share it, because each credential object has its own token cache. Clients that hold connections (`ServiceBusClient`, `CosmosClient`) must live a long time, and be disposed only at shutdown.

Creating clients or credentials for every request causes slow requests, many short connections and throttling (slowing down) by the token endpoint.

**Full answer:**

The 40-second start-up in your first week came from an old environment variable for a service principal (app sign-in account). Someone had left it behind (Q30; the full story is in [Ch 6](#net-azure-sdk-identity)). While fixing it, the team also saw how booking-api built its clients:

```csharp
// Before: per-request clients and credentials
public async Task<IResult> Book(BookingRequest req)
{
    var cred = new DefaultAzureCredential();                    // new token cache each time
    var bus = new ServiceBusClient(_ns, cred);                  // new AMQP connection each time
    await using var sender = bus.CreateSender("bookings");
    await sender.SendMessageAsync(new ServiceBusMessage(BinaryData.FromObjectAsJson(req)));
    return Results.Accepted();                                  // bus never disposed: leaked connection
}
```

Every booking opened a new AMQP connection, asked for a new token and leaked the connection. Under load, the number of Service Bus connections grew, and the managed identity endpoint started to throttle token requests.

```csharp
// After: one credential, singleton clients, registered once
TokenCredential credential = new ManagedIdentityCredential(
    ManagedIdentityId.FromUserAssignedClientId(builder.Configuration["Identity:ClientId"]!));

builder.Services.AddAzureClients(clients =>
{
    clients.UseCredential(credential);
    clients.AddServiceBusClientWithNamespace(builder.Configuration["ServiceBus:Namespace"]!);
    clients.AddSecretClient(new Uri(builder.Configuration["KeyVault:Uri"]!));
    clients.AddBlobServiceClient(new Uri(builder.Configuration["Storage:BlobUri"]!));
});

// A sender per queue is also safe to reuse; cache it as a singleton
builder.Services.AddSingleton(sp =>
    sp.GetRequiredService<ServiceBusClient>().CreateSender("bookings"));
```

`AddAzureClients` (in `Microsoft.Extensions.Azure`):

- registers clients as singletons;
- connects SDK logging to `ILogger`;
- lets you set retries in one place (check the current docs for method names for each client package).

```mermaid
flowchart LR
  subgraph app["Booking service replica"]
    CR["One credential<br/>with token cache"]
    SB["ServiceBusClient<br/>singleton"]
    KV["SecretClient<br/>singleton"]
    BL["BlobServiceClient<br/>singleton"]
  end
  CR --> SB
  CR --> KV
  CR --> BL
  SB --> SBN["Service Bus"]
  KV --> KVN["Key Vault"]
  BL --> ST["Storage Account"]
  CR --> EN["Microsoft Entra ID"]
```

| Client | Lifetime | Why |
|---|---|---|
| `SecretClient`, `BlobServiceClient`, `TableServiceClient` | Singleton per endpoint | Contains the HTTP pipeline and connection pooling. Thread-safe |
| `ServiceBusClient` | Singleton per namespace | Owns the AMQP connection. Senders and receivers share it |
| `ServiceBusSender`, `ServiceBusProcessor` | Long-lived | Each holds a link. Creating one per message is slow |
| `CosmosClient` | Singleton per account | Holds connections and routing information. The Cosmos DB guidance says this clearly |
| `TokenCredential` | Singleton | The token cache lives in the object |

**What great candidates add:**
- Azure SDK clients have their **own retry rules** (`ClientOptions.Retry`). Do not wrap SDK calls in another Polly retry, or you create the Q27 problem again.
- Dispose `ServiceBusClient` and processors at shutdown, so messages in progress finish and locks are released. The DI container does this for singletons it created.
- For tests, fake the SDK with its model factories and virtual methods. Do not wrap every client in your own interface.

**Red flags:**
- `new BlobServiceClient(...)` inside a request handler.
- One credential per client "to keep them independent".
- Polly retries around SDK calls that already retry.

**Interviewer follow-up:** *Two Key Vaults, one per region. Still singletons?*

**Answer:** Yes, one singleton per vault. Register named clients (`AddSecretClient(...).WithName("uksouth")`) and get them through `IAzureClientFactory<SecretClient>`. Singleton means "one per endpoint per app", not "one for everything".

**Interviewer follow-up:** *Why might the first request after start-up still be slow?*

**Answer:** The first call through each client gets a token and opens connections. Warm them up during start-up. A hosted service calls a cheap operation on each client before the readiness check passes. Then the first customer does not pay the cost.

---

### Q30. Production authenticated as the wrong identity. How do credential chains work, and how do you make production deterministic?

> **The idea:** A credential chain tries several ways to sign in and takes the first that works. That can be the wrong one.

**Short answer:** `DefaultAzureCredential` tries a **chain** (a list of sign-in methods) in order. The first one that works wins:

1. environment variables;
2. workload identity;
3. managed identity;
4. developer tools (Visual Studio, VS Code, Azure CLI, Azure PowerShell, Azure Developer CLI);
5. the broker.

So old environment variables that were left behind beat the managed identity.

To make production predictable (deterministic), do one of these:

- use **`ManagedIdentityCredential` with a clear client ID**;
- or limit the chain with `AZURE_TOKEN_CREDENTIALS` (`prod`, `dev`, or one credential name from `Azure.Identity` 1.15.0).

Keep `DefaultAzureCredential` for laptops.

**Full answer:**

Sanjay found this on your second day. booking-api's Container App still had `AZURE_CLIENT_ID`, `AZURE_TENANT_ID` and `AZURE_CLIENT_SECRET` set from a test months before. `DefaultAzureCredential` found them **first**. So production signed in as an old app registration with a password (client secret), not as the service's user-assigned managed identity.

Everything worked. The secret was still valid for five more weeks (illustrative). Nobody knew.

The current order for .NET (it changes, so check the [Learn page](https://learn.microsoft.com/dotnet/azure/sdk/authentication/credential-chains) before you quote it):

```mermaid
flowchart TB
  D["DefaultAzureCredential"] --> E["1 · Environment<br/>client secret or certificate"]
  E -->|"not configured"| W["2 · Workload identity"]
  W -->|"not configured"| MI["3 · Managed identity"]
  MI -->|"not available"| DEV["4 to 8 · Developer tools<br/>Visual Studio, VS Code,<br/>Azure CLI, PowerShell, azd"]
  DEV -->|"none signed in"| BR["Broker, then fail<br/>with an aggregate error"]
  E -->|"configured"| WRONG["Token for whatever<br/>the variables describe"]
  MI -->|"available"| RIGHT["Token for the<br/>managed identity"]
```

Learn's own advice is to replace `DefaultAzureCredential` with a specific credential once the app is deployed. There are three reasons:

- it is hard to debug;
- it is slower, because it tries credentials that will fail;
- it is unpredictable: anyone who can set environment variables changes what it does.

ParcelPath's composition root (the place where the app sets up its services):

```csharp
TokenCredential credential = builder.Environment.IsDevelopment()
    ? new ChainedTokenCredential(new AzureCliCredential(), new VisualStudioCredential())
    : new ManagedIdentityCredential(
        ManagedIdentityId.FromUserAssignedClientId(builder.Configuration["Identity:ClientId"]!));
```

Some libraries insist on `DefaultAzureCredential`. If you keep it everywhere, limit it for each environment:

| `AZURE_TOKEN_CREDENTIALS` | Effect |
|---|---|
| `prod` | Only the credentials for deployed services (environment, workload identity, managed identity) |
| `dev` | Only the developer-tool credentials |
| `ManagedIdentityCredential` | Only that credential (single names need `Azure.Identity` 1.15.0 or later) |

One constructor version of `DefaultAzureCredential` can require the variable to have a supported value. Then a missing setting fails at start-up, and does not silently widen the chain.

**The guardrails Sanjay added:**
- A start-up log line that names the credential type and client ID in use (never the token).
- An Azure Policy and a pipeline check that fail if `AZURE_CLIENT_SECRET` appears in any Container App's environment.
- An alert from Entra sign-in logs for service principals, when a production app registration signs in with a client secret.

> 🔗 **Deep dive:** for the security side, see [Security Q30: the pitfalls of DefaultAzureCredential](#sec-interview-tier2/h-q30-what-are-the-pitfalls-of-defaultazurecredential-in-production) and [DefaultAzureCredential vs ManagedIdentityCredential](#sec-managed-identity/h-defaultazurecredential-vs-managedidentitycredential). It covers how to detect it and the audit evidence. It covers why developer credentials in production mean a service uses a person's access. Do not teach managed identity basics again in a .NET interview. Show the code path and the guardrail.

**What great candidates add:**
- One Container App can have several user-assigned identities. Then, without a client ID, it is not clear which one to use. Always pass it.
- `ChainedTokenCredential` is the "build it up" option: you list exactly the credentials you want, in order.
- To debug a chain, turn on Azure.Identity logging (event source `Azure-Identity`). It prints each credential tried and which one was chosen.

**Red flags:**
- "`DefaultAzureCredential` everywhere, it just works."
- Building a developer's `az login` sign-in into an image.
- Guessing the environment by testing ("if managed identity works, we're in Azure") instead of clear configuration.

**Interviewer follow-up:** *How did the leftover variables turn into a 40-second start-up?*

**Answer:** The full timeline is in [Ch 6](#net-azure-sdk-identity). In short:

- the variables sent every start-up token request down the client-secret path, as an old app registration;
- that registration no longer had the access the service needed;
- so loading configuration from App Configuration and Key Vault at start-up was refused, and retried until it timed out, about 40 s per replica.

The team removed the variables and used one shared `ManagedIdentityCredential`. Start-up went back to a few seconds. A failure now gives a clear error at once, instead of being slow.

**Interviewer follow-up:** *A developer says the app works locally but fails in Azure with "CredentialUnavailable". First checks?*

**Answer:** Check in this order:

1. Is a managed identity really assigned to the Container App? Is the client ID in configuration the right one?
2. Does that identity have a role assignment (permission) on the target resource? It needs a data-plane role (access to the data), for example Key Vault Secrets User.
3. Has the role assignment taken effect? It can take a few minutes.

Then read the Azure.Identity log for the exact failure.

---

### Q31. How do you load and refresh Key Vault secrets and App Configuration settings in a .NET service, without restarts or start-up storms?

> **The idea:** Settings and secrets belong in different stores. Loading and refreshing them should not slow start-up or need a restart.

**Short answer:**

- Put **settings and feature flags in App Configuration**, and **secrets in Key Vault**, linked from App Configuration.
- Load them with the App Configuration provider and a managed identity.
- Select only your service's keys by **prefix and label**.
- Turn on refresh with `ConfigureRefresh`. Watch all selected keys with `RegisterAll`, or one **sentinel** key. The shortest refresh interval is **30 seconds** by default.
- Add the middleware, so requests start the refresh.
- Read values through `IOptionsMonitor` or `IOptionsSnapshot`, not `IOptions`.
- Set a separate refresh interval for Key Vault references.
- Do not load a whole vault at start-up.

**Full answer:**

Even after the old credential from Q30 was removed, booking-api started more slowly than it should. It used the Key Vault configuration provider on a **shared** vault with about 600 secrets for many services (illustrative). On every replica start, the provider listed every secret and fetched each one, one request at a time.

With a scale-out of 20 replicas, that is thousands of Key Vault calls in a minute. Then come Key Vault throttling (429s) and retries. This happens exactly when you need new replicas fast.

ParcelPath's target design:

```mermaid
flowchart LR
  subgraph svc["Booking service replica"]
    P["App Configuration provider<br/>Select Booking colon star, label prod"]
    O["IOptionsMonitor<br/>BookingOptions"]
    MW["UseAzureAppConfiguration<br/>middleware"]
  end
  P --> AC["App Configuration store"]
  P -->|"Key Vault references only"| KV["Key Vault"]
  MW -->|"refresh check at most<br/>every 30 s"| AC
  P --> O
```

```csharp
builder.Configuration.AddAzureAppConfiguration(o =>
{
    o.Connect(new Uri(builder.Configuration["AppConfig:Endpoint"]!), credential)
     .Select("Booking:*", "prod")                        // only this service's keys
     .Select("Shared:*", "prod")
     .ConfigureKeyVault(kv =>
     {
         kv.SetCredential(credential);
         kv.SetSecretRefreshInterval(TimeSpan.FromHours(1)); // re-read referenced secrets
     })
     .ConfigureRefresh(r => r
         .RegisterAll()                                  // reload if any selected key changes
         .SetRefreshInterval(TimeSpan.FromSeconds(30)))  // the default; shown for clarity
     .UseFeatureFlags();
});

builder.Services.AddAzureAppConfiguration();             // refresh services
builder.Services.Configure<BookingOptions>(builder.Configuration.GetSection("Booking"));

var app = builder.Build();
app.UseAzureAppConfiguration();                          // early in the pipeline
```

How refresh really works, according to Learn:
- **Requests start it.** The middleware checks at most once per refresh interval, and only while requests arrive. An app with no traffic does not refresh.
- The check runs **in the background**. The request that starts it may still see old values. Later requests see new ones.
- If the check fails, the app keeps its **cached** configuration and tries again later.
- `IOptions<T>` reads once at start-up and never changes. Use `IOptionsSnapshot<T>` (per request) or `IOptionsMonitor<T>` (singletons, with change callbacks).

**Non-web workers** (background services, queue consumers) have no request middleware. Get an `IConfigurationRefresher` and call `TryRefreshAsync()` on a timer. Functions apps in the isolated worker model have their own App Configuration worker package with a middleware (check the current docs).

| Option | Refresh | Good for | Watch |
|---|---|---|---|
| App Configuration provider with Key Vault references | Started by requests, at an interval you set | Settings, flags, secrets that change regularly | You must select by prefix and label |
| Platform Key Vault references (Container Apps secrets, App Service settings) | Managed by the platform (check the current docs for each platform) | Connection secrets the app reads once | Often needs a new revision or restart to see a change |
| Key Vault configuration provider directly | Optional reload interval | Small vaults owned by one service | Loads the whole vault unless you filter |
| Managed identity instead of a secret | Nothing to refresh | Azure SQL, Service Bus, Storage, Redis | The best answer where the service supports it |

**What great candidates add:**
- The best secret is **no secret**. Most of booking-api's "secrets" were connection strings, and a managed identity replaced them. Only third-party carrier API keys stayed in Key Vault.
- Use one vault per service per environment, with Azure RBAC (role-based permissions). This limits the damage and the start-up load ([Key Vault: for the secrets that must exist](#sec-managed-identity/h-key-vault-for-the-secrets-that-must-exist)).
- A changed secret (rotation) must reach the running process. A refreshed value does not help a client that stored the old key when it was created ([SA Q909](#sa-m19/h-q909-csi-rotation-reaches-files-but-not-processes)). Read it again through `IOptionsMonitor`, or rebuild the client when it changes.
- Watch `IOptionsMonitor.OnChange` registrations inside loops. They can leak ([SA Q978](#sa-m20/h-q978-config-refresh-leaks-change-token-registrations)).

**Red flags:**
- `IOptions<T>` with configuration that changes, then surprise that nothing changes.
- A 1-second refresh interval across 40 services and hundreds of replicas.
- Reading Key Vault on every request.

**Interviewer follow-up:** *Sentinel key or `RegisterAll`?*

**Answer:**

- `RegisterAll` watches every selected key and reloads when any of them changes. It is the simplest, and the current Learn tutorial uses it.
- A **sentinel** key (`Register("Booking:Sentinel", refreshAll: true)`) reloads only when you change that one key. So you can change several related settings and apply them together.

ParcelPath uses a sentinel for the carrier-routing settings, where a half-applied change would be dangerous. It uses `RegisterAll` everywhere else.

**Interviewer follow-up:** *Key Vault is throttling at peak. What do you check?*

**Answer:** Find out who is calling and how often: secret reads on every request, the configuration provider at every replica start, or many short-lived clients. Then:

- cache secrets in memory;
- load at start-up only what the service needs;
- refresh at an interval;
- replace secrets with managed identity where you can.

[SA Q901](#sa-m19/h-q901-key-vault-429s-during-a-checkout-on-sale) goes through a full example from a big sale.

---

## Hosting: images, Native AOT and Functions

### Q32. ParcelPath's images are 900 MB and scale-out is slow at peak. How do you build a small, fast-starting .NET container image?

> **The idea:** A smaller image downloads faster, so new replicas can serve sooner. Build with the SDK, but run on a small runtime image.

**Short answer:**

- Use a **multi-stage build** (an SDK image to build, a runtime image to run), or `dotnet publish -t:PublishContainer`.
- Run on a **chiseled** Ubuntu runtime image: very small, with no shell and no package manager, and not running as root by default.
- Order the layers so dependencies restore before the code is copied.
- Keep build tools and test files out of the final image.
- Think about **ReadyToRun** (code compiled partly in advance) to reduce JIT work at start-up.
- Measure the whole cold start: image download, runtime start, app warm-up and readiness.

Image size mostly costs **download time** on new nodes. Start-up time is usually the app's own work.

**Full answer:**

On Tuesday 8 December, Manoj's team looked at a scale-out. A new tracking-api replica took more than a minute to start serving traffic (illustrative). Where the time went:

| Phase | Before | Cause |
|---|---|---|
| Image pull | Most of it | A 900 MB image built on the full SDK image, with test projects and a `node_modules` folder copied in. About 120 MB after the fixes below |
| Runtime and host start | Seconds | The JIT compiled every method on the start-up path |
| App start-up | Tens of seconds | The old service principal variables (Q30) and a full Key Vault load (Q31) |
| Readiness | Seconds | The probe waited for an empty cache to warm up |

```mermaid
flowchart LR
  subgraph build["Build stage, SDK image"]
    R["Restore<br/>packages first"] --> B["Publish Release<br/>for linux-x64"]
  end
  subgraph run["Final stage, chiseled runtime"]
    A["App files only,<br/>non-root user"]
  end
  B --> A
  A --> ACR["Azure Container Registry"]
  ACR --> ACA["Azure Container Apps"]
```

```dockerfile
# Build stage
FROM mcr.microsoft.com/dotnet/sdk:10.0 AS build
WORKDIR /src
COPY ["src/Tracking.Api/Tracking.Api.csproj", "src/Tracking.Api/"]
COPY ["Directory.Packages.props", "nuget.config", "./"]
RUN dotnet restore "src/Tracking.Api/Tracking.Api.csproj" -r linux-x64
COPY src/ src/
RUN dotnet publish "src/Tracking.Api/Tracking.Api.csproj" -c Release -r linux-x64 \
    --no-restore --self-contained false -p:PublishReadyToRun=true -o /app

# Final stage: chiseled, no shell, runs as the non-root 'app' user
FROM mcr.microsoft.com/dotnet/aspnet:10.0-noble-chiseled
WORKDIR /app
COPY --from=build /app .
ENTRYPOINT ["./Tracking.Api"]
```

Or without a Dockerfile, using the SDK's container support:

```bash
dotnet publish src/Tracking.Api -c Release -r linux-x64 \
  -t:PublishContainer -p:ContainerFamily=noble-chiseled \
  -p:ContainerRepository=parcelpath/tracking-api
```

**The options and their costs:**

| Lever | Gain | Cost |
|---|---|---|
| Chiseled runtime image | Much smaller, fewer known security holes (CVEs), not root, no shell | No shell to `exec` into. Globalisation needs the `-extra` version or invariant mode |
| Multi-stage build, `.dockerignore` | No SDK, tests or source in the final image | None worth mentioning |
| Layer order (restore before copy) | Faster builds. Unchanged layers are already saved on nodes | You must keep the Dockerfile in good order |
| ReadyToRun | Less JIT work at start-up | Bigger files. Tiered compilation still compiles busy methods again |
| Native AOT on `runtime-deps` chiseled | Smallest image, fastest start (Q33) | Real compatibility limits |
| Minimum replicas above zero at peak | No cold start for the first requests | You pay for replicas that do nothing |

> **Watch out!** By default, the chiseled image has no ICU (the library for language and region rules). Some apps format dates and money for UK users with culture rules. Then use the `-extra` version (it includes ICU and time zone data), or test carefully with invariant globalisation. ParcelPath's tracking API shows "Wednesday 16 December" in English only, so it uses invariant mode. booking-api uses `-extra`.

> 🔗 **Deep dive:** how layers, OverlayFS and image downloads work is taught in [Kubernetes: building small images, multi-stage .NET 10](#k8s-containers/h-building-small-images-multi-stage-net-10) and [chiseled and distroless images](#k8s-containers/h-chiseled-and-distroless-images). Scanning and signing are in [Security: signing and verifying images](#sec-devsecops/h-signing-and-verifying-images). The ParcelPath chapter is [Ch 7 · Containers, Native AOT and where .NET runs](#net-hosting-aot).

**What great candidates add:**
- Keep the image registry in the same region as the Container Apps environment, so downloads stay on the network inside the region.
- Fix base images by digest (exact ID) in production builds, and build again when the base image is patched. Then "smaller" does not mean "old".
- Readiness should mean "can serve real traffic". That includes warmed-up clients, but not a 30-second cache load. Warm caches later or in the background.

**Red flags:**
- Building on the SDK image and releasing that image.
- "We'll add `curl` to the image for health checks."
- Making the image smaller while start-up spends 20 seconds trying credentials.

**Interviewer follow-up:** *How do you debug a chiseled container that has no shell?*

**Answer:** Do not try to `exec` into it. First use the platform's log stream and OpenTelemetry. For deeper work:

- on AKS, use a debug sidecar (helper container) or a temporary container that shares the process namespace;
- or use `dotnet-monitor` as a sidecar to collect dumps and traces over its API.

On Container Apps, check the current docs for the supported diagnostics options. Production dumps need rules, because they contain secrets and personal data ([SA Q981](#sa-m20/h-q981-governing-production-dumps-after-a-root-debug-container)).

**Interviewer follow-up:** *ReadyToRun or Native AOT for the tracking API?*

**Answer:** ReadyToRun first. It is one publish setting, it works with everything the API uses, and it cuts JIT work at start-up. Native AOT is a bigger change with compatibility limits (Q33).

ParcelPath measured both on a branch. ReadyToRun, a chiseled image and the credential fix brought cold start well inside the target. So the tracking API did not need AOT.

---

### Q33. Native AOT: what do you gain, what breaks, and which ParcelPath services should use it?

> **The idea:** Native AOT turns the app into native code before it runs. You gain fast start-up, but you lose code generation at run time.

**Short answer:** Native AOT (ahead of time) compiles the app fully before it runs, into **one native program file**.

- Gains: no JIT, faster start-up, less memory, and a small image on the `runtime-deps` base.
- Costs: **no code generation at run time** and limited reflection. Everything must be **trimmable** (unused code can be safely removed).

In ASP.NET Core:

- supported: minimal APIs, gRPC and JWT authentication;
- not supported: MVC controllers, Razor Pages and Blazor Server;
- EF Core's AOT support is limited (check the current docs).

JSON must use **source generation** (code written at build time). Choose AOT service by service, where start-up time and memory per replica matter and the libraries work with AOT.

**Full answer:**

```mermaid
flowchart TB
  Q1{"Does start-up or memory<br/>per replica really matter?"}
  Q1 -->|"No"| JIT["Stay on JIT,<br/>ReadyToRun if start-up hurts"]
  Q1 -->|"Yes"| Q2{"Minimal APIs or workers,<br/>no MVC or Razor?"}
  Q2 -->|"No"| JIT
  Q2 -->|"Yes"| Q3{"Zero trim and AOT warnings<br/>across all dependencies?"}
  Q3 -->|"No"| FIX["Fix or replace the dependency,<br/>or stay on JIT"]
  Q3 -->|"Yes"| AOT["Native AOT<br/>with tests run on the AOT build"]
```

| | JIT, framework-dependent | Native AOT |
|---|---|---|
| Start-up | JIT on first calls (ReadyToRun helps) | Fastest. No JIT |
| Memory | Higher | Lower |
| Peak throughput | Often best, thanks to dynamic PGO (tuning while running) | Good. Can be a little lower than JIT with dynamic PGO (measure) |
| Image | Runtime image plus app | `runtime-deps` plus one program file |
| Reflection, dynamic code | Everything works | Limited. Must be discoverable at build time |
| Diagnostics | Full tools | Some tools are limited (check the current docs) |
| Build | Fast | Slower. One build per platform |

ParcelPath's assessment, service by service:

| Service | Decision | Why |
|---|---|---|
| webhook-dispatcher (small minimal API and worker, scales from zero) | **AOT** | Cold start matters most. Very small code. Libraries work with AOT |
| tracking-api | JIT with ReadyToRun | Uses EF Core a lot. JIT's peak throughput matters at 2,500 requests a second |
| booking-api | JIT | MVC controllers and a validation library that uses much reflection |
| label-print (Functions app) | JIT | The PDF library is not safe to trim |

```xml
<PropertyGroup>
  <PublishAot>true</PublishAot>
  <InvariantGlobalization>true</InvariantGlobalization>
  <!-- Treat trim and AOT warnings as errors so they can't ship -->
  <TreatWarningsAsErrors>true</TreatWarningsAsErrors>
</PropertyGroup>
```

```csharp
var builder = WebApplication.CreateSlimBuilder(args);    // trimmed-down defaults for AOT
builder.Services.ConfigureHttpJsonOptions(o =>
    o.SerializerOptions.TypeInfoResolverChain.Insert(0, WebhookJson.Default));

var app = builder.Build();
app.MapPost("/dispatch", (DispatchRequest r) => Results.Accepted());   // illustrative
app.Run();

[JsonSerializable(typeof(DispatchRequest))]
internal partial class WebhookJson : JsonSerializerContext;
```

> **War story:** the classic AOT failure is a JSON type that is missing from the source-generated context. Tests run on the JIT build pass. The AOT build returns empty JSON or fails while running. So, for AOT services, ParcelPath runs the integration tests **against the published AOT program** in the pipeline. The same failure at large scale is [SA Q479](#sa-m10/h-q479-native-aot-returns-empty-json-that-jit-tests-missed). The choice between one rule for all and a choice per service is [SA Q480](#sa-m10/h-q480-native-aot-as-a-mandate-versus-service-by-service).

**What great candidates add:**
- Trim and AOT warnings (the `IL2xxx` and `IL3xxx` groups) are a promise. A warning you hide is a run-time failure that will happen later.
- AOT changes the **hosting cost**: more replicas per node and faster scaling from zero. It does not make a slow database query faster.
- Check each dependency. Many Azure SDK and Microsoft.Extensions libraries are marked safe for trimming, but not all third-party packages are.

**Red flags:**
- "AOT everything for performance."
- Hiding trim warnings to make the build pass.
- Testing only the JIT build of an AOT service.

**Interviewer follow-up:** *webhook-dispatcher needs to read from Service Bus. Is that a problem?*

**Answer:** Check if the Service Bus client package works with AOT in the version you use: publish and read the warnings. If there are warnings, you have two options:

- keep webhook-dispatcher on JIT;
- or move the Service Bus consumer into a JIT worker, and keep only the busy HTTP path on AOT.

The answer comes from the build output, not from guesses.

**Interviewer follow-up:** *Does Native AOT remove the need for a GC?*

**Answer:** No. AOT removes the JIT, not the garbage collector. The same GC modes and container-limit rules from Q22 apply.

---

### Q34. Azure Functions isolated worker: what changed from the in-process model, and how did you migrate label-print?

> **The idea:** In the isolated model, your code runs in its own process, apart from the Functions host. So you control more of it.

**Short answer:** **Support for the in-process model ended on 10 November 2026**, the same day as .NET 8.

In the **isolated worker model**, your code runs in a **separate .NET process** from the Functions host. So you:

- choose the .NET version (including .NET 10);
- own `Program.cs`, dependency injection and middleware;
- can use **ASP.NET Core integration** for HTTP triggers.

To migrate, you change:

- packages (`Microsoft.Azure.Functions.Worker.*` instead of `Microsoft.Azure.WebJobs.*`);
- binding attributes (how a function connects to inputs and outputs) and output-binding shapes;
- `FUNCTIONS_WORKER_RUNTIME=dotnet-isolated`;
- and you use a slot swap, so the code and the runtime setting change together.

**Full answer:**

label-print is ParcelPath's label-printing Functions app. It takes booking messages from Service Bus, creates a shipping label (PDF and printer formats) and writes it to Blob Storage. On 1 December it was still on the in-process model and .NET 8. Both had been out of support for three weeks.

```mermaid
flowchart LR
  subgraph before["In-process model"]
    H1["Functions host process<br/>your code loaded inside"]
  end
  subgraph after["Isolated worker model"]
    H2["Functions host process<br/>triggers and bindings"] <-->|"gRPC"| W["Worker process<br/>your code, .NET 10,<br/>your DI and middleware"]
  end
  SB["Service Bus"] --> H2
  W --> ST["Storage Account"]
```

The code change, in outline:

```csharp
// Program.cs (isolated worker, .NET 10)
var host = new HostBuilder()
    .ConfigureFunctionsWebApplication()          // ASP.NET Core integration
    .ConfigureServices(s =>
    {
        s.AddApplicationInsightsTelemetryWorkerService();
        s.ConfigureFunctionsApplicationInsights();
        s.AddAzureClients(c => { c.UseCredential(credential); /* ... */ });
    })
    .Build();
host.Run();

// The function: [Function] replaces [FunctionName]; output binding moves to the return value
public sealed class PrintLabel(ILabelRenderer renderer, ILogger<PrintLabel> log)
{
    [Function("PrintLabel")]
    [BlobOutput("labels/{BookingId}.pdf", Connection = "LabelStorage")]
    public async Task<byte[]> Run(
        [ServiceBusTrigger("bookings", Connection = "Bus")] BookingMessage msg,
        CancellationToken ct)
    {
        log.LogInformation("Rendering label for {BookingId}", msg.BookingId);
        return await renderer.RenderPdfAsync(msg, ct);
    }
}
```

| Area | In-process | Isolated worker |
|---|---|---|
| Process | Inside the host | Separate worker process |
| .NET version | Tied to the host | You choose a supported version, including .NET 10 |
| Start-up | `FunctionsStartup` class | `Program.cs` with the generic host |
| Middleware | Not available | Supported |
| Packages | `Microsoft.Azure.WebJobs.Extensions.*` | `Microsoft.Azure.Functions.Worker.Extensions.*` |
| Output bindings | `IAsyncCollector<T>`, `out` parameters | Return values, or a class with several output properties |
| JSON | Newtonsoft.Json | System.Text.Json by default |
| Logging filters | `host.json` | `host.json` for host logs. Your code's logs are filtered in `Program.cs` |

**The migration plan Manoj ran:**
1. Convert the project and packages. Fix the build errors, one binding at a time.
2. **JSON attributes.** Booking messages used Newtonsoft's `[JsonProperty]`. System.Text.Json ignores those without any error and fills in default values. Deepak's contract test with a real message caught this before deployment.
3. Run it locally with Core Tools v4, against the Service Bus emulator or a dev namespace.
4. In Azure, set `FUNCTIONS_WORKER_RUNTIME` to `dotnet-isolated` on the **staging slot**, deploy there, test, then **swap**. If you change the setting and the code separately in production, there is a time when they do not match, and you get errors.

**Where Functions fits at all.** Functions is right for short work that starts on events and comes in bursts, with many trigger types (like label printing). APIs that run a long time and are always busy belong on Container Apps.

Container Apps can also host Functions. Check the current docs for the hosting options and plans (including Flex Consumption) before you choose.

> 🔗 **Deep dive:** where each workload belongs is in [Ch 7 · Containers, Native AOT and where .NET runs](#net-hosting-aot). The platform comparison is in [Kubernetes: AKS vs Azure Container Apps](#k8s-aks-vs-aca).

**What great candidates add:**
- Isolated worker adds one step between host and worker. ASP.NET Core integration makes the HTTP cost smaller. Measure cold start on your plan before and after.
- Use **managed identity connections** for triggers (settings like `Bus__fullyQualifiedNamespace`), not connection strings (check the current docs for the setting names for each extension).
- How many messages a Service Bus trigger handles at once, and how many it fetches early (prefetch), are set in `host.json`. A label creator that uses a lot of CPU needs these turned down, not up.

**Red flags:**
- "In-process still works, so it's fine." It is out of support: no security fixes.
- Migrating and changing `FUNCTIONS_WORKER_RUNTIME` directly in production.
- Not knowing that output bindings changed shape.

**Interviewer follow-up:** *A function migrated to isolated throws "Synchronous operations are disallowed". Why?*

**Answer:** With ASP.NET Core integration, request and response streams follow ASP.NET Core's rule: synchronous I/O is not allowed, because it can starve the thread pool. Replace `ReadToEnd` and `Write` with their async versions. `AllowSynchronousIO` exists as a setting for old code. But it only hides the problem, for the same reason as in Q19.

**Interviewer follow-up:** *Why not move label printing into the booking API as a background service?*

**Answer:** You could, with a `BackgroundService` that reads Service Bus. But label creation comes in bursts and uses a lot of CPU. Scaling the whole booking API to create labels wastes money.

It also means one failure can affect both. Functions (or a separate Container Apps job, or a worker that scales on queue length) scales the label creator alone. The decision is about scaling and how far damage spreads, not about technology.

---

## Shipping: pipelines, identity and tests

### Q35. A hotfix reached production without approval through a classic release pipeline. Design the multi-stage YAML pipeline that replaces it.

> **The idea:** The safety checks must sit where a pipeline edit can't remove them. Build once, then promote the same artefact.

**Short answer:**

- Use one **multi-stage YAML** pipeline per service.
- Build it from a **template owned by the platform team**, with `extends`.
- Build and test once. Publish one artefact that never changes (an image digest).
- Deploy that same artefact through `deployment` jobs that target **environments** (staging, then production).
- Put the controls on the **resources**, not in the YAML:
  - **approvals** and **branch control** on the production environment;
  - a **Required template** check and approvals on the production service connection;
  - an **exclusive lock**.
- Then turn off creating classic release pipelines and retire the old one. Then there is no second road to production.

**Full answer:**

On Wednesday 2 December at 16:40, a hotfix (urgent fix) for retailer-config-api went to production. It fixed the branding leak. It went through a classic release pipeline that nobody had looked at for a year.

- Its production stage had no approvers before deployment.
- The Azure service connection it used had no checks.

Manoj's team had built approvals for the new YAML pipelines, but the old road was still open. Nobody did anything wrong on purpose. The system allowed it.

The rule: **checks belong to the owner of the resource.** Approvals and checks are not written in YAML. So the pipeline author cannot remove them by editing the file. Every stage that uses a protected resource waits until all checks on it pass.

Protected resources are: an environment, a service connection, an agent pool, a variable group, a secure file, a repository.

```mermaid
flowchart LR
  B["Build and test<br/>one image digest"] --> S["Deploy to staging<br/>environment parcelpath-staging"]
  S --> V["Smoke and contract tests<br/>against staging"]
  V --> C{"Checks on production<br/>environment and connection"}
  C -->|"Approved, main branch,<br/>required template, lock"| P["Deploy to production<br/>environment parcelpath-prod"]
  C -->|"Rejected or timed out"| X["Stage not run"]
```

The service repo contains almost nothing:

```yaml
# azure-pipelines.yml in the tracking-api repo
trigger:
  branches:
    include: [ main ]
resources:
  repositories:
    - repository: platform
      type: git
      name: Platform/pipeline-templates
      ref: refs/tags/v3
extends:
  template: service-pipeline.yml@platform
  parameters:
    serviceName: tracking-api
```

The platform template (part of it, shape only — check the current task versions):

```yaml
parameters:
  - name: serviceName
    type: string
stages:
  - stage: Build
    jobs:
      - job: build
        pool: { name: parcelpath-managed-pool }
        steps:
          - script: dotnet test --configuration Release
          - script: echo "build and push the image, record its digest"
  - stage: Production
    dependsOn: Staging
    condition: and(succeeded(), eq(variables['Build.SourceBranch'], 'refs/heads/main'))
    lockBehavior: sequential
    jobs:
      - deployment: deploy
        environment: parcelpath-prod
        strategy:
          runOnce:
            deploy:
              steps:
                - task: AzureCLI@2
                  inputs:
                    azureSubscription: sc-parcelpath-prod
                    scriptType: bash
                    scriptLocation: inlineScript
                    inlineScript: >
                      az containerapp update -n ${{ parameters.serviceName }}
                      -g rg-parcelpath-prod --image $(imageRef)
```

The controls, and where each one lives:

| Control | On | What it stops |
|---|---|---|
| Approval (a group, not one person; you cannot approve your own) | Production environment | Deployments nobody reviewed |
| Branch control (`refs/heads/main`, protected) | Production environment and service connection | Deployments from feature branches |
| Required template | Production service connection | Any pipeline that does not extend the approved template from using the production credentials |
| Exclusive lock (`lockBehavior: sequential`) | Production environment | Two runs deploying over each other (the default behaviour is `runLatest`) |
| Business hours | Production environment | Normal deployments at 03:00 in peak week |
| Query Azure Monitor alerts | Production environment | Deploying during a live incident |
| Disable classic release pipeline creation | Organisation settings | A second road with no controls |

The **hotfix path** is the same pipeline, only faster:

- merge a hotfix branch to `main` through a pull request;
- a smaller group of on-call approvers approves;
- only if needed, a resource administrator uses **Bypass check**. It is recorded with their name.

There is no separate classic pipeline "for emergencies".

> **Watch out!** Approvals and checks are a feature of YAML pipelines. A check on a service connection may not protect an old classic release that uses the same connection. Classic releases have their own approval settings. Do not assume. Check the current docs, then remove the classic path instead of depending on it.

> 🔗 **Deep dive:** the pipeline threat model is about who can change what, and how you limit the damage from a hacked step. See [Security: STRIDE for the build pipeline](#sec-devsecops/h-template-2-stride-threat-model-for-the-build-pipeline). The full ParcelPath walk-through is [Ch 9 · Azure DevOps multi-stage YAML pipelines](#net-azure-devops).

**What great candidates add:**
- Build once, and deploy the **same digest** everywhere. If you build again for each environment, production runs something that staging never tested.
- Managed DevOps Pools give a new agent (build machine) every time by default. This limits what a hacked job can leave for the next one.
- Turn on Azure DevOps auditing (off by default, still marked preview, kept for 90 days). Send it to a place where you keep it longer.

**Red flags:**
- Approvals built as a YAML step that asks "are you sure?".
- One service connection with Owner rights on every subscription, shared by all pipelines.
- "We keep the classic pipeline for emergencies."

**Interviewer follow-up:** *How do you stop a developer editing the YAML to skip the production stage's checks?*

**Answer:** They cannot skip the checks, because the checks live on the environment and service connection, not in YAML. They could write a new pipeline that uses the production service connection directly. The **Required template** check on that connection blocks it, because the new pipeline does not extend the approved template.

Branch policies on the template repo mean the template itself is reviewed code.

**Interviewer follow-up:** *Peak week freeze: how do you enforce it without stopping critical fixes?*

**Answer:** Put one of these on the production environment:

- a business-hours check;
- or an Invoke REST API check against a change calendar.

Add a named group of emergency approvers. Critical fixes still go through the same pipeline, with approval from that group. The freeze changes **who** approves and **when**, not **whether** checks run.

---

### Q36. What is workload identity federation in an Azure DevOps service connection, and what changes in 2027?

> **The idea:** Federation lets a pipeline sign in with a short-lived token. There is no stored secret to leak or expire.

**Short answer:** A **workload identity federation** service connection lets a pipeline job get an Entra token **with no secret at all**.

- Azure DevOps gives the job a short-lived OIDC token.
- Entra trusts it through a **federated identity credential** (a trust rule) on an app registration or a user-assigned managed identity.
- The rule matches the **issuer** (who made the token), the **subject** (which service connection it is) and the **audience** (who it is for).

It became generally available (GA) in February 2024. Some connections were created with the original **Azure DevOps issuer**. You must convert them to the **Microsoft Entra issuer** before **1 July 2027**, when the Azure DevOps issuer is retired.

**Full answer:**

Before December, ParcelPath's service connections used service principals with client secrets. People changed the secrets by hand once a year. One expired during a deployment in October.

```mermaid
sequenceDiagram
  participant J as Pipeline job
  participant ADO as Azure DevOps
  participant E as Microsoft Entra ID
  participant ARM as Azure Resource Manager
  J->>ADO: Use service connection sc-parcelpath-prod
  ADO-->>J: Short-lived OIDC token for this connection
  J->>E: Exchange it as a client assertion
  E->>E: Match issuer, subject and audience to a federated credential
  E-->>J: Entra access token, about an hour
  J->>ARM: Update the Container App
```

This is what the trust looks like, in outline. The exact issuer and subject are shown on the service connection when you create or convert it. Copy them from there, not from memory.

| Field | Azure DevOps issuer (retiring) | Entra issuer (target) |
|---|---|---|
| Issuer | `https://vstoken.dev.azure.com/<organisation-id>` | An Entra issuer URL for your tenant (shape only — check the current docs) |
| Subject | `sc://<organisation>/<project>/<service-connection>` | An ID for the connection in Entra format (shape only) |
| Audience | `api://AzureADTokenExchange` | `api://AzureADTokenExchange` |

**ParcelPath's set-up:**
- **One identity per environment**: a user-assigned managed identity for staging and one for production. Each has its own federated credential and its own role assignments (Container Apps contributor on the production resource group, not Owner on the subscription).
- **Checks on the production service connection** (Q35). Federation removes **leaked secrets**, not **misuse of the pipeline**. Anyone who can run a job with the connection gets the token.
- **Conversion is tracked**: a list of every connection and its issuer, with a date to convert before the 2027 peak and well before 1 July 2027.

> 🔗 **Deep dive:** federation itself is taught in [Security: workload identity federation](#sec-managed-identity/h-workload-identity-federation-trust-a-token-from-somewhere-else) and [Security Q31](#sec-interview-tier2/h-q31-what-is-workload-identity-federation-and-how-does-it-remove-secrets-from-github-actions-and-aks). This covers issuers, subjects, the GitHub and AKS versions, and why a subject that covers a whole branch is dangerous. The infrastructure side is in [Azure: Bicep vs Terraform](#az-iac).

**What great candidates add:**
- Put the federated credential on a **user-assigned managed identity** created in IaC (infrastructure as code). Nobody can add a secret to it later.
- Inside the job, tasks such as `AzureCLI@2` sign in for you. If your own tool needs the token, the task can give it to that step only (check the task docs). Never log it.
- Converting a connection changes the subject and issuer that Entra expects. Do it one connection at a time, and test with a deployment that changes nothing.

**Red flags:**
- "The secret is in a secret variable, so it's safe."
- One federated identity with rights to every environment.
- Not knowing the date the issuer is retired, when you own the pipelines.

**Interviewer follow-up:** *A job in a pull-request build uses the production connection. What stops it?*

**Answer:** Branch control, the Required template check and approvals on the production connection. A pull request (PR) build runs from a branch that is not main, with whatever YAML the PR contains. Branch control fails it before the stage starts. The Required template check fails if the YAML does not extend the approved template.

**Interviewer follow-up:** *What still needs a secret after federation?*

**Answer:** Things outside Entra: a third-party carrier API key, a signing key for a partner, a registry outside Azure that does not support OIDC. Put those in Key Vault. The pipeline reads them with its federated identity while it runs. Never store them in the pipeline.

---

### Q37. A regression passed 2,000 mocked unit tests. How do you write integration tests with `WebApplicationFactory` and Testcontainers that are fast and not flaky?

> **The idea:** A test is only as good as what it runs against. Real dependencies in containers catch what mocks can't.

**Short answer:** A regression is something that worked before and is now broken. A flaky test passes and fails at random.

- Test the service **through HTTP** with `WebApplicationFactory<Program>`.
- Use **real dependencies in containers**, started by Testcontainers (SQL Server, Redis, and if possible a messaging emulator).
- Replace external HTTP partners with a stub (fake) server or handler.
- Start containers **once per test collection**, apply real migrations, and reset data between tests.
- Make every test own its data, and control time with `TimeProvider`.
- Run them in the pipeline on agents that have Docker.

They catch what mocks cannot: SQL translation, migrations, serialisation, middleware order and DI lifetimes.

**Full answer:**

The regression: someone changed the EF Core query behind `GET /parcels/{id}`. It used a C# method that EF Core could not turn into SQL. In one branch, it processed rows in memory.

Every unit test used a fake repository, so all 2,000 passed.

> **Interviewer:** "So what did 2,000 green tests prove?"
>
> **Candidate:** "That our fake does what we told it to do."

Deepak's answer was not "more unit tests". It was a thin layer of **real** tests at the edge of the service.

```mermaid
flowchart TB
  subgraph test["Test process"]
    T["xUnit test"] --> F["WebApplicationFactory<br/>Program, real middleware and DI"]
  end
  F --> SQLC["SQL Server container<br/>real migrations applied"]
  F --> RC["Redis container"]
  F --> STUB["Stub carrier API<br/>no network to real partners"]
```

```csharp
// Shared fixture: one SQL Server and one Redis per test collection (xUnit v3 shape)
public sealed class TrackingApiFixture : IAsyncLifetime
{
    private readonly MsSqlContainer _sql =
        new MsSqlBuilder("mcr.microsoft.com/mssql/server:2022-latest").Build();   // shape only — check the current Testcontainers docs
    private readonly RedisContainer _redis =
        new RedisBuilder("redis:7-alpine").Build();                               // shape only

    public WebApplicationFactory<Program> Factory { get; private set; } = null!;

    public async ValueTask InitializeAsync()
    {
        await Task.WhenAll(_sql.StartAsync(), _redis.StartAsync());

        Factory = new WebApplicationFactory<Program>().WithWebHostBuilder(b =>
        {
            b.UseSetting("ConnectionStrings:tracking", _sql.GetConnectionString());
            b.UseSetting("ConnectionStrings:redis", _redis.GetConnectionString());
            b.ConfigureTestServices(s =>
            {
                s.AddSingleton<TimeProvider>(new FakeTimeProvider(
                    new DateTimeOffset(2026, 12, 15, 9, 0, 0, TimeSpan.Zero)));
                s.AddHttpClient<CarrierEtaClient>()
                 .ConfigurePrimaryHttpMessageHandler(() => new StubCarrierHandler());
            });
        });

        using var scope = Factory.Services.CreateScope();
        await scope.ServiceProvider.GetRequiredService<TrackingDb>().Database.MigrateAsync();
    }

    public async ValueTask DisposeAsync()
    {
        await Factory.DisposeAsync();
        await _sql.DisposeAsync();
        await _redis.DisposeAsync();
    }
}

public sealed class TimelineTests(TrackingApiFixture fx) : IClassFixture<TrackingApiFixture>
{
    [Fact]
    public async Task Timeline_uses_at_most_three_queries_and_is_ordered()
    {
        var parcelId = await TestData.CreateParcelWithEventsAsync(fx.Factory, events: 40);
        using var client = fx.Factory.CreateClient();

        var timeline = await client.GetFromJsonAsync<TimelineDto>(
            $"/parcels/{parcelId}/timeline", TestContext.Current.CancellationToken);

        Assert.Equal(40, timeline!.Events.Count);
        Assert.True(timeline.Events.SequenceEqual(timeline.Events.OrderBy(e => e.OccurredAt)));
    }
}
```

**How ParcelPath keeps them fast and stable:**

| Problem | Control |
|---|---|
| Containers start slowly | One set of containers per collection or assembly, not per test |
| Tests disturb each other | Each test creates its own parcel IDs. A reset step (for example a library that deletes in dependency order) runs between classes |
| Logic that depends on time | `TimeProvider` injected everywhere. `FakeTimeProvider` in tests |
| External partners | Stub handlers or a stub server. Never call a real carrier from CI |
| Waiting until things are ready | Testcontainers wait strategies, never `Thread.Sleep` |
| Flaky tests | Move them aside with an owner and a date, track the failure rate for each test, and fail the build on new flaky tests |

**Where they run.** Microsoft-hosted Ubuntu agents have Docker. ParcelPath's Managed DevOps Pools image includes Docker for the integration stage (check the current docs for container support on your pool images). Integration tests run in the **build stage**, before the image is published. Contract and smoke tests (quick basic checks) run **against staging** after deployment.

> **Watch out!** A SQL Server container is not Azure SQL Database. It is close enough for query translation, migrations and most behaviour, but features and defaults can differ. Keep a small set of smoke tests against a real Azure SQL Database in staging.

> 🔗 **Deep dive:** see [Ch 10 · Testing and quality gates for .NET services](#net-testing) for the full ParcelPath test strategy. It covers the test pyramid, xUnit v3, MSTest and Microsoft.Testing.Platform, contract tests and gates. Testing message consumers is in [Messaging: schemas, testing and migration](#messaging-schemas).

**What great candidates add:**
- Integration tests also catch **DI lifetime** mistakes (a singleton that keeps a scoped `DbContext`). For this, turn on scope validation in the test host, as Development does by default.
- Run the AOT services' tests against the published AOT build (Q33).
- Count SQL commands per endpoint in tests, so N+1 does not come back (Q23).

**Red flags:**
- Using an in-memory database provider instead of SQL Server. It does not translate to SQL at all.
- Tests that depend on running order, or on one shared "test parcel".
- Calling real partner test systems from every CI run.

**Interviewer follow-up:** *Why not EF Core's in-memory provider or SQLite?*

**Answer:** The in-memory provider runs LINQ in memory, so queries that cannot become SQL still pass. SQLite does translate to SQL, but it speaks a different kind of SQL from SQL Server, with different types, collations (text sorting rules) and functions.

ParcelPath's regression was exactly a translation problem. A SQL Server container tests the real translation, and costs only a few seconds per collection.

**Interviewer follow-up:** *The integration stage takes 12 minutes. What do you do?*

**Answer:** First measure where the time goes. The usual causes and fixes:

- containers started for each class: share them;
- migrations run again for each test: run them once and reset data instead;
- tests run one after another: run collections in parallel, each with its own database.

Split the tests. Pull requests run the fast, most useful tests. The full set runs on `main` before deployment.

---

### Q38. How do you ship EF Core migrations through the pipeline without breaking running replicas?

> **The idea:** Old and new versions of your app run at the same time during a release. So a schema change must work for both.

**Short answer:**

- Create the migration as an **artefact at build time** (an idempotent SQL script or a migration bundle), and review it.
- Apply it in its **own pipeline step before the app goes out**. Use the pipeline's federated identity, with rights to change the schema.
- Make every migration **work with the version that is still running** (expand, migrate, contract).
- Never call `Database.Migrate()` at start-up across many replicas.

**Full answer:**

```mermaid
flowchart LR
  B["Build: generate<br/>idempotent script or bundle"] --> R["Review the SQL<br/>in the pull request"]
  R --> S["Staging: apply,<br/>then deploy the app"]
  S --> P["Production: approval,<br/>apply migration step"]
  P --> D["Roll out the app<br/>old and new versions overlap"]
  D --> C["Later release:<br/>contract step removes old columns"]
```

```bash
# Build stage: produce artefacts, don't touch any database
dotnet ef migrations script --idempotent --project src/Tracking.Data \
  --output $(Build.ArtifactStagingDirectory)/migrations/tracking.sql
dotnet ef migrations bundle --project src/Tracking.Data --self-contained \
  --target-runtime linux-x64 --output $(Build.ArtifactStagingDirectory)/migrations/efbundle
```

| Approach | Strength | Watch |
|---|---|---|
| Idempotent SQL script | SQL you can review. Easy for a DBA. Run with `sqlcmd` or a SQL task | Long scripts need lock and timeout settings |
| Migration bundle | One program file. Runs EF Core's logic. No SDK needed on the agent | The SQL is less visible. Review the generated script too |
| `Database.Migrate()` at start-up | Simple for one instance | Many replicas compete. A crash loop if it fails ([SA Q473](#sa-m10/h-q473-start-up-migrations-crash-loop-24-replicas)) |

**The compatibility rule.** During a rolling update, old and new replicas run together against the **same** schema. So a migration in release N must work with the code in release N−1. Renaming a column becomes these steps:

1. add the new column (expand);
2. write to both, and copy old data in batches (backfill);
3. switch reads to the new column;
4. drop the old column in a **later** release (contract).

**ParcelPath's guardrails:**
- The migration step runs under the production service connection. So Q35's approvals cover schema changes too.
- A pipeline check fails the build if a migration drops or renames a column in the same release that stops using it.
- Large backfills run as a separate job with a speed limit, not inside the migration.

> 🔗 **Deep dive:** expand and contract, lock timeouts and limited-speed backfills are taught in [Databases: zero-downtime schema changes](#db-schema-migrations/h-expand-and-contract-the-four-phases). Do not teach them again. Show how the .NET pipeline uses them.

**What great candidates add:**
- Give the app's identity rights to **data** only, and the pipeline's migration identity rights to the **schema**. Then a hacked app cannot drop tables.
- Test migrations in the integration tests (Q37). Apply them to an empty database **and** to a copy of the old schema with data.
- Keep migrations small and frequent. One migration that rewrites a table of 200 million rows at peak is an incident.

**Red flags:**
- "The app migrates itself on start-up" for a service with many replicas.
- Changes that destroy data in the same release as the code change.
- No review of the generated SQL.

**Interviewer follow-up:** *A migration fails halfway in production. Now what?*

**Answer:** The new app has not started going out, because the migration step runs first and the stage stops on failure. Old replicas still serve on the old schema. Then:

- check what was applied (the migrations history table and the transaction limits in the script);
- fix it with a new migration, or finish it by hand under change control.

Do not run "down" migrations blindly in production. Most real rollbacks are fixes that move forward.

**Interviewer follow-up:** *Why not let each service team run migrations from their laptops with an approval?*

**Answer:** Because a laptop run cannot be repeated exactly, is not recorded, and needs a person with permanent rights to change the production schema. The pipeline gives one recorded path, a reviewed artefact, approvals and a short-lived federated identity.

---

## Rapid-fire round

After each answer, ask yourself the second question. For example: the default heap limit in a container is 75%. And 75% of what? If you can say it, go on to the next row.

| Question | One-line answer |
|---|---|
| Starvation signature? | Thread count rising slowly, long queue, low CPU, p99 going up in steps. |
| Bandage for starvation? | Raise `MinThreads`. Remove it once the code is async. |
| `ValueTask` rules? | Await once, never from two places at once, never block before it finishes. If not, use `.AsTask()`. |
| LOH threshold? | 85,000 bytes. |
| Default GC for ASP.NET Core? | Server GC. DATAS on by default since .NET 9. |
| Default GC heap hard limit in a container? | 75% of the memory limit. |
| N+1 fix? | Project with `Select`. Avoid lazy loading. |
| Cartesian explosion fix? | Projection, or `AsSplitQuery()` (accept the consistency cost). |
| Optimistic concurrency on SQL Server? | `rowversion` token, catch `DbUpdateConcurrencyException`, reload or 409. |
| Standard resilience handler order? | Rate limiter, total timeout, retry, circuit breaker, attempt timeout. |
| Its default timeouts? | 30 s total, 10 s per attempt. |
| Its default retries? | 3, growing delays, jitter, 2 s base delay, all methods (turn off for unsafe ones). |
| Its breaker defaults? | 10% failure ratio, 100 minimum calls, 30 s sampling, 5 s break. |
| Retry storm cure? | One retry owner, short timeouts, breaker, bulkhead, deadline, fallback. |
| HybridCache stampede scope? | One factory call per key **per instance**, not across replicas. |
| HybridCache size defaults? | 1 MB value, 1,024-character key. |
| Azure SDK client lifetime? | Singleton per endpoint. One shared credential. |
| `DefaultAzureCredential` first credential? | Environment variables, so old leftovers win. |
| `AZURE_TOKEN_CREDENTIALS`? | `prod`, `dev`, or one credential name (1.15.0+). |
| App Configuration default refresh interval? | 30 seconds, started by requests through the middleware. |
| `IOptions<T>` with dynamic config? | Never updates. Use `IOptionsSnapshot` or `IOptionsMonitor`. |
| Chiseled images? | No shell or package manager, not root. `-extra` for ICU. |
| Native AOT and MVC? | Not supported. Minimal APIs and gRPC are. |
| Functions in-process end of support? | 10 November 2026. |
| .NET 11? | Released 10 November 2026, STS, supported to 14 November 2028. ParcelPath targets .NET 10 LTS. |
| Exclusive lock default? | `runLatest`. |
| Azure DevOps issuer for federated connections retires? | 1 July 2027. Convert to the Entra issuer. |
| Integration tests against? | A real SQL Server in a container, not the in-memory provider. |
| Migrations at start-up? | No. The pipeline applies a reviewed artefact first. |

## Where to go next

- [Tier 1](#net-interview-tier1): C#, async, ASP.NET Core and EF Core basics.
- [Tier 3](#net-interview-tier3): principal-level situations with .NET at large scale.
- [Cheat sheet and .NET on Azure decision matrix](#net-cheatsheet) and [the ParcelPath story](#net-story).
- Chapters: [what's new in .NET 10 and C# 14](#net-modern-dotnet), [async, threads and memory](#net-async-memory), [ASP.NET Core](#net-aspnetcore), [EF Core 10](#net-efcore). Also [HttpClient, resilience and caching](#net-http-resilience), [Azure SDK and identity](#net-azure-sdk-identity), [containers and Native AOT](#net-hosting-aot). Also [Aspire](#net-aspire), [Azure DevOps pipelines](#net-azure-devops), [testing](#net-testing).
- Related tracks: [Security Tier 2](#sec-interview-tier2), [System Design Tier 2](#sd-interview-tier2), [Design Patterns: resilience](#dp-resilience). Also [Databases: schema migrations](#db-schema-migrations) and [Kubernetes: AKS vs Container Apps](#k8s-aks-vs-aca). Also the Solution Architect answers on [.NET runtime](#sa-m09), [web APIs and data access](#sa-m10) and [caching](#sa-m11).

## Summary

- Start from the symptom and prove the cause with tools.
- Blocked threads give high latency with low CPU.
- Give one layer in each call chain the job of retrying.
- Reuse clients and credentials, and choose production credentials on purpose.
- Put release controls on resources, and test against real dependencies.

## Next steps

- [Interview · Tier 3, principal scenarios on .NET at scale](#net-interview-tier3)
- [Ch 5 · HttpClient, resilience and caching](#net-http-resilience)
- [Ch 10 · Testing and quality gates for .NET services](#net-testing)

## Sources

- .NET support policy: https://dotnet.microsoft.com/platform/support/policy/dotnet-core
- Debug thread pool starvation: https://learn.microsoft.com/dotnet/core/diagnostics/debug-threadpool-starvation
- ASP.NET Core best practices (avoid blocking calls): https://learn.microsoft.com/aspnet/core/fundamentals/best-practices
- Understanding the whys, whats and whens of ValueTask: https://devblogs.microsoft.com/dotnet/understanding-the-whys-whats-and-whens-of-valuetask/
- Memory and span usage guidelines: https://learn.microsoft.com/dotnet/standard/memory-and-spans/memory-t-usage-guidelines
- Workstation and server garbage collection: https://learn.microsoft.com/dotnet/standard/garbage-collection/workstation-server-gc
- DATAS (dynamic adaptation to application sizes): https://learn.microsoft.com/dotnet/standard/garbage-collection/datas
- Runtime configuration options for garbage collection: https://learn.microsoft.com/dotnet/core/runtime-config/garbage-collector
- EF Core performance: https://learn.microsoft.com/ef/core/performance/
- EF Core single vs split queries: https://learn.microsoft.com/ef/core/querying/single-split-queries
- EF Core handling concurrency conflicts: https://learn.microsoft.com/ef/core/saving/concurrency
- EF Core ExecuteUpdate and ExecuteDelete: https://learn.microsoft.com/ef/core/saving/execute-insert-update-delete
- EF Core applying migrations (scripts and bundles): https://learn.microsoft.com/ef/core/managing-schemas/migrations/applying
- Build resilient HTTP apps (standard resilience and hedging handler defaults): https://learn.microsoft.com/dotnet/core/resilience/http-resilience
- HybridCache library in ASP.NET Core: https://learn.microsoft.com/aspnet/core/performance/caching/hybrid
- Credential chains in the Azure Identity library for .NET: https://learn.microsoft.com/dotnet/azure/sdk/authentication/credential-chains
- Dependency injection with the Azure SDK for .NET: https://learn.microsoft.com/dotnet/azure/sdk/dependency-injection
- Lifetime management and thread-safety guarantees of Azure SDK .NET clients: https://devblogs.microsoft.com/azure-sdk/lifetime-management-and-thread-safety-guarantees-of-azure-sdk-net-clients/
- Use dynamic configuration in an ASP.NET Core app (App Configuration): https://learn.microsoft.com/azure/azure-app-configuration/enable-dynamic-configuration-aspnet-core
- .NET container images: https://learn.microsoft.com/dotnet/core/docker/container-images
- Containerize a .NET app with dotnet publish: https://learn.microsoft.com/dotnet/core/containers/sdk-publish
- ASP.NET Core support for Native AOT: https://learn.microsoft.com/aspnet/core/fundamentals/native-aot
- Migrate C# apps from the in-process to the isolated worker model: https://learn.microsoft.com/azure/azure-functions/migrate-dotnet-to-isolated-model
- Azure Pipelines approvals and checks: https://learn.microsoft.com/azure/devops/pipelines/process/approvals
- Connect to Azure with an Azure Resource Manager service connection (workload identity federation): https://learn.microsoft.com/azure/devops/pipelines/library/connect-to-azure
- Integration tests in ASP.NET Core: https://learn.microsoft.com/aspnet/core/test/integration-tests
- Testcontainers for .NET: https://dotnet.testcontainers.org/
