---
title: Interview · Tier 2, performance, resilience, identity and pipelines
track: .NET & Azure
date: 2026-12-12
summary: Twenty applied .NET on Azure questions, from thread-pool starvation, ValueTask, allocations and GC in containers to EF Core query shape and concurrency, the standard resilience handler, retry storms, HybridCache, Azure SDK client and credential lifetimes, Key Vault and App Configuration refresh, images and Native AOT, the Functions isolated worker, multi-stage YAML with approvals, workload identity federation and Testcontainers, each with a ParcelPath answer and interviewer follow-ups.
---

## In short

This is part 2 of the .NET & Azure interview bank: **Q19–Q38**. [Tier 1](#net-interview-tier1) asked "do you know how C#, async, ASP.NET Core and EF Core work?" Tier 2 asks the question a hiring panel for a senior or lead role really cares about: **can you keep a .NET service fast, stable and safely shipped when real traffic arrives?**

Every full answer is set at ParcelPath, the UK parcel-tracking and delivery-booking platform you joined as principal engineer on Tuesday 1 December 2026. Peak week starts on Tuesday 15 December. At the top of peak the platform serves about 9 million tracking lookups an hour (illustrative), across around 40 .NET services, most of them ASP.NET Core APIs on Azure Container Apps.

The questions cover:

- **runtime performance:** thread-pool starvation, `Task` vs `ValueTask`, allocations on hot paths, and GC modes inside container limits;
- **data access:** N+1 and cartesian explosions in EF Core, compiled queries and bulk updates, and optimistic concurrency;
- **resilience and caching:** the standard resilience handler, retry storms and socket exhaustion, and HybridCache stampede protection;
- **Azure SDK and identity:** client and credential lifetimes, deterministic credential chains, and Key Vault and App Configuration refresh;
- **hosting:** small container images, Native AOT trade-offs and the Azure Functions isolated worker model;
- **shipping:** multi-stage YAML with environments, approvals and checks, workload identity federation, integration tests with Testcontainers, and EF Core migrations in a pipeline.

> **Aha!** In Tier 2, every good answer has **a number and a mechanism**. "We used async" scores little. "The tracking API held 400 pool threads blocked in `.Result` while the pool added a thread or two a second, so the p99 climbed in steps to 14 s with CPU at 18%" scores well, because it shows you saw it happen and know why.

## How to use this tier

### How answers are scored

| What they score | What it sounds like when you get it right |
|---|---|
| **Mechanism** | You explain what the runtime, the library or the platform actually does, step by step. |
| **Evidence** | You name the counter, trace, query or log that proves your theory before you change anything. |
| **Defaults** | You know the shipped defaults (timeouts, retry counts, refresh intervals) and when they're wrong for you. |
| **Blast radius** | You say what breaks at 40 services and peak traffic, not just on one laptop. |
| **Proportionality** | You don't reach for Native AOT, a cache or a new pipeline tool when a one-line fix will do. |

### The answer framework

Same five beats as [Tier 1](#net-interview-tier1), with a measurement on every step:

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
| [Tier 3](#net-interview-tier3) | Q39–Q56 | Principal scenarios on .NET at scale |

Where ParcelPath's Tier 2 problems sat in your first week:

```mermaid
quadrantChart
  title ParcelPath Tier 2 problems in week one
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

Keep the [cheat sheet and decision matrix](#net-cheatsheet) open. For the story behind every answer, start with [the ParcelPath story](#net-story).

> **Try this yourself:** for each question, answer the interviewer follow-ups first, before reading the full answer. If you can handle the follow-ups, you own the topic. If you can't, the full answer tells you which mechanism you were missing.

---

## Runtime performance

### Q19. What is thread-pool starvation? Why did ParcelPath's tracking API reach a 14-second p99 with CPU at 18%?

**Short answer:** Thread-pool starvation happens when pool threads are **blocked waiting** instead of working, so queued work (including the continuations that would unblock them) can't run. The pool adds threads slowly once it passes its minimum, so latency climbs in steps while CPU stays low. The usual cause is **sync-over-async**: `.Result`, `.Wait()` or `GetAwaiter().GetResult()` on an async call. Prove it with `dotnet-counters` (thread count rising slowly, queue length high) and a stack dump. Fix it by going async all the way; raising `MinThreads` is a bandage.

**Full answer:**

On Friday 4 December, a load test at peak rate pushed tracking-api's p99 from its 300 ms target to **14 s**. CPU sat at 18%. The service scaled from its usual 12 replicas to its maximum of 30, and the p99 barely moved. The trigger was a small, reasonable-looking change by Prachi Naik, in her first year: a helper on the tracking path called an async carrier-ETA client with `.Result` because the calling method wasn't async. Review passed it, no analyser flagged it, and the unit tests (which used a mock that completed instantly) were green. The system allowed it; the fix was to the system.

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

1. **Every request blocks one pool thread** while the carrier call is in flight.
2. **The continuation that would finish the call also needs a pool thread.** Under load there isn't one, so it queues behind the blocked threads.
3. **The pool starts small.** The minimum is the processor count, which in a container is the CPU limit rounded up. A 1-vCPU Container Apps replica starts with very few threads.
4. **Past the minimum, injection is slow.** Learn's starvation tutorial shows the count rising by roughly one or two threads a second once it's past a few times the core count. Each step of the p99 is a round of queueing while the pool catches up.
5. **Scale-out doesn't help much.** Each new replica has its own small pool, gets its share of the burst at once and starves the same way. CPU-based scaling never fires at 18%.

**How you prove it** (Sumedha Bhosle ran this on a staging replica):

```bash
# Thread count climbs slowly, queue length stays high, completed items stay low
dotnet-counters monitor -n ParcelPath.Tracking.Api \
  --counters System.Runtime

# Hundreds of threads parked in the same frame
dotnet-stack report -n ParcelPath.Tracking.Api
```

The stacks showed hundreds of threads in `Task.GetResultCore` under the carrier client. Application Insights showed the carrier dependency at its normal duration while request duration hit seconds: the time was spent **queueing inside the process**, not on the network.

**The fix, in order:**

| Step | What | Why |
|---|---|---|
| Today | Raise the floor: `System.Threading.ThreadPool.MinThreads` in runtimeconfig | Buys hours; costs memory and context switches |
| Today | Concurrency limiter with a short queue | Fast 503s instead of 14-second hangs |
| This week | `async` all the way from endpoint to client | The only fix that lets one replica do its share |
| Guardrail | Ban `.Result` and `.Wait()` with an analyser, export queue length, alert on it | Keeps it fixed |

```csharp
// Before: blocks a pool thread for every in-flight carrier call
var eta = _carrier.GetEtaAsync(parcelId, ct).Result;

// After: the thread returns to the pool while the call is in flight
app.MapGet("/parcels/{id}", async (string id, TrackingService svc, CancellationToken ct) =>
    await svc.GetTrackingAsync(id, ct) is { } view ? Results.Ok(view) : Results.NotFound());
```

> **War story:** the deepest version of this, with the .NET 6+ blocking heuristic and why it shortens starvation but doesn't stop it, is [SA Q401](#sa-m09/h-q401-sync-over-async-starves-the-checkout-thread-pool). The chapter version with ParcelPath's full timeline is [Ch 2 · Async, threads and memory](#net-async-memory).

**What great candidates add:**
- Probes served by a starved pool time out too, so the platform restarts healthy-but-starved replicas and pushes load onto fewer of them. Serve probes from a cheap endpoint.
- `Task.Run` around a blocking call doesn't fix starvation; it moves the blocked thread somewhere else in the same pool.
- Scale on request concurrency or queue length, not CPU, for I/O-bound APIs.

**Red flags:**
- "Add more replicas" or "increase CPU" as the fix.
- "`ConfigureAwait(false)` fixes it." It fixes the classic UI or legacy ASP.NET deadlock, not pool starvation in ASP.NET Core.
- Not knowing how to tell starvation from a slow dependency.

**Interviewer follow-up:** *Why didn't raising `MinThreads` to 500 permanently solve it?*

**Answer:** It hides the bug and moves the limit. Each thread costs stack memory and GC stack-walking time, and hundreds of runnable threads on one or two vCPUs cause context switching that raises latency for everyone. At a bigger burst you starve again, just later. It's a bandage for the day of the incident, removed once the code is async.

**Interviewer follow-up:** *A library you depend on only has a synchronous API. What do you do?*

**Answer:** First, look for an async alternative or a newer version. If there isn't one, isolate it: run the blocking calls on a small, bounded dedicated set of threads (or a separate worker behind a queue) so they can't consume the request pool, cap concurrency with a `SemaphoreSlim`, and put a timeout around it. Document it as a known risk with an owner.

---

### Q20. `Task` vs `ValueTask`: when does `ValueTask` pay off, and what are its rules?

**Short answer:** `ValueTask<T>` avoids allocating a `Task<T>` when a method **usually completes synchronously**, such as a cache hit. It pays off only on hot paths where that's the common case and you've measured allocation pressure. It comes with strict rules: **await it once, never concurrently, and never block on it before it completes.** If you need to do any of those things, call `.AsTask()`. Public APIs default to `Task` unless profiling says otherwise.

**Full answer:**

ParcelPath's tracking service reads parcel status through a small in-process cache in front of Redis. At peak, about 85% of lookups hit the in-process cache (illustrative). With `Task<TrackingView>`, every call allocates a task object even when the answer is already in memory (the runtime caches a few completed tasks, such as `Task.CompletedTask` and some booleans, but not arbitrary results).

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

**The rules, and why they exist.** A `ValueTask` may be backed by a pooled, reusable `IValueTaskSource`. Once you've awaited it, the source can be recycled for another operation. So:

| Don't | Because | Instead |
|---|---|---|
| Await the same `ValueTask` twice | The backing object may already serve another call | Await once, store the result |
| Await it from two places concurrently | Same: one consumer only | `.AsTask()` and share the `Task` |
| `.Result` or `.GetAwaiter().GetResult()` before it completes | Undefined behaviour for pooled sources | Await it, or check `IsCompletedSuccessfully` first |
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
- An async method returning `ValueTask` still allocates a state machine box when it actually awaits something incomplete. `[AsyncMethodBuilder(typeof(PoolingAsyncValueTaskMethodBuilder<>))]` can pool those boxes, but pooled state can leak between calls if you're careless; measure before you reach for it.
- Changing a public interface from `Task` to `ValueTask` is a breaking change for callers who `WhenAll` or cache the result. See the review of exactly that in [SA Q412](#sa-m09/h-q412-reviewing-a-blanket-task-to-valuetask-sdk-switch), and a pooled-state leak in [SA Q411](#sa-m09/h-q411-cached-pooled-valuetask-leaks-tenant-flags).
- `IAsyncEnumerable<T>` and many framework I/O APIs (sockets, pipes, streams' `ReadAsync(Memory<byte>)`) already use `ValueTask` for this reason.

**Red flags:**
- "`ValueTask` is always faster, so use it everywhere."
- Awaiting a `ValueTask` in a retry loop more than once.
- No measurement before or after.

**Interviewer follow-up:** *How would you show the change was worth it?*

**Answer:** A BenchmarkDotNet run with `[MemoryDiagnoser]` on the hot method for bytes allocated per call, then in a load test the `dotnet.gc.heap.total_allocated` rate and gen0 collection count at the same request rate. If allocation rate and gen0 GCs drop and p99 doesn't regress, keep it. If neither moves, revert: the API cost isn't worth it.

**Interviewer follow-up:** *Can a `ValueTask` hide a sync-over-async bug?*

**Answer:** It can make one more dangerous. Code that calls `.Result` on a `ValueTask` usually works in tests (the cache hit completes synchronously) and then fails or blocks on the slow path in production. The analyser rule that bans blocking on tasks should cover `ValueTask` too.

---

### Q21. How do you cut allocations on a hot path, and when shouldn't you bother?

**Short answer:** Measure first: allocation rate, gen0 GC frequency and the top allocating call stacks. Then remove the big, avoidable allocations in order: **serialiser and options set-up per request**, intermediate strings and `ToList()` copies, boxing, closures, and large temporary buffers. Use `Span<T>` and `stackalloc` for small, bounded parsing, `ArrayPool<T>` for larger temporary buffers, source-generated `System.Text.Json`, and frozen collections for read-mostly lookups. Don't bother where the path isn't hot or allocation isn't the bottleneck: readable code wins.

**Full answer:**

After the starvation fix, Sumedha's profile of the tracking API at 2,500 requests a second (9 million an hour) showed allocation, not CPU, as the next limit: frequent gen0 collections and a high allocation rate. The top allocators, in a `dotnet-trace` with GC allocation events:

| Hot spot | Why it allocated | Fix |
|---|---|---|
| `new JsonSerializerOptions()` in a helper | Options rebuilt per call, metadata cache rebuilt too | One static options instance, source-generated context |
| Tracking-event history built with LINQ and `ToList()` twice | Two copies of every list | One pass, pre-sized list |
| Parcel ID parsing with `Split` and `Substring` | A string per segment | `ReadOnlySpan<char>` slicing |
| Carrier code to display name lookup in a `Dictionary` built per request | Rebuilt every time | `FrozenDictionary` built once at start-up |
| Event payload buffer of 64 KB per response | Large object heap above 85,000 bytes | `ArrayPool<byte>.Shared` or stream directly |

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
- `Span<T>` is a `ref struct`: it lives on the stack. C# 13 relaxed the old rule, so a span local is allowed inside an `async` method as long as it isn't used across an `await`. C# 14 adds first-class implicit conversions between arrays and spans (check the current docs for the exact rules).
- `stackalloc` only for **small, bounded** sizes. Never size it from untrusted input ([SA Q438](#sa-m09/h-q438-stackalloc-sized-from-an-untrusted-length-field)).
- `ArrayPool<T>` returns an array **at least** as big as you asked, possibly dirty. Track the real length, return it exactly once, never use it after returning, and clear it if it held anything sensitive ([SA Q436](#sa-m09/h-q436-rented-buffers-leak-contract-text-between-tenants)).

```mermaid
flowchart LR
  M["Measure allocation rate<br/>and gen0 GCs"] --> H{"Is the path hot<br/>and GC visible in p99?"}
  H -->|"No"| K["Keep readable code"]
  H -->|"Yes"| A["Remove per-request set-up<br/>and needless copies"]
  A --> B["Spans for small parsing,<br/>pools for big buffers"]
  B --> R["Re-measure under load"]
```

**What great candidates add:**
- The biggest wins are usually boring: a cached serialiser, no `ToList()` on a list, streaming a response instead of buffering it.
- Allocation reductions show up as fewer gen0 GCs and smaller p99 tails, not higher average throughput. Measure the tail.
- .NET 10's JIT keeps improving escape analysis (some small objects can be stack-allocated); don't hand-optimise what the runtime now does for you. Check the release notes per version.

**Red flags:**
- Rewriting a whole service with spans "for performance" without a profile.
- `stackalloc` sized by a request header.
- Returning a pooled array and keeping a slice of it.

**Interviewer follow-up:** *What's the large object heap, and why did the 64 KB buffer matter?*

**Answer:** Objects of 85,000 bytes or more go on the LOH, which is collected only with gen2 and isn't compacted by default. Allocating a big buffer per request fills it quickly and forces expensive gen2 collections. Renting from a pool, or streaming without a big buffer, removes the churn.

**Interviewer follow-up:** *When is a Span rewrite the wrong investment?*

**Answer:** When the time is spent elsewhere: waiting on SQL, Redis or a carrier. A CPU or allocation optimisation on a path that's 95% I/O wait changes nothing users see. The profile decides.

---

### Q22. Server GC, Workstation GC and DATAS: how does the GC behave in a container, and how do you size a .NET replica on Container Apps?

**Short answer:** ASP.NET Core uses **Server GC** by default: a heap and GC thread per logical CPU, tuned for throughput. Since .NET 9, **DATAS** (dynamic adaptation to application sizes) is on by default with Server GC: it starts with one heap and grows heaps only when GC cost demands it, keeping memory close to the live data size. Inside a container, the runtime reads the **CPU limit** (the processor count becomes the limit rounded up) and the **memory limit** (the default GC heap hard limit is 75% of it). So size the replica with real limits, keep DATAS unless burst latency proves otherwise, and use Workstation GC for tiny, low-traffic replicas.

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
| **Server GC with DATAS** (default since .NET 9) | Starts at one, grows with GC cost | Most APIs on Container Apps and AKS | A few GCs of ramp-up on sudden bursts |
| **Classic Server GC** (`GCDynamicAdaptationMode=0`) | One per CPU | Latency-critical, bursty services with dedicated memory | Without limits, memory scales with cores, not load |
| **Workstation GC** | One | About one vCPU, many small replicas, low allocation rate | Longer pauses on big heaps |

**ParcelPath's sizing rules**, written into the service template by Tushar Jadhav's platform team:

1. **Always set CPU and memory per replica.** Container Apps requires them; on AKS, make requests and limits mandatory by policy.
2. **Leave DATAS on.** Log `GC.GetConfigurationVariables()` at start-up so you can see the mode and heap limit in every replica's first log line.
3. **Measure working set under a burst**, not a steady-rate test. Size memory to the burst plus headroom.
4. **Leave non-GC memory room.** The 75% hard limit leaves a quarter for native memory, thread stacks, the JIT and TLS buffers. Big native consumers (image libraries, some database drivers) need more.
5. **Prefer more small replicas for I/O-bound APIs.** Many 1-vCPU replicas scale out faster and fail smaller than a few 4-vCPU replicas, but they each carry fixed overhead: measure both ([SA Q435](#sa-m09/h-q435-two-vcpu-or-eight-vcpu-pods-for-a-net-api)).

```xml
<!-- Explicit, reviewable GC settings in the project file -->
<PropertyGroup>
  <ServerGarbageCollection>true</ServerGarbageCollection>
  <ConcurrentGarbageCollection>true</ConcurrentGarbageCollection>
  <!-- DATAS stays on by default with Server GC in .NET 9 and later -->
</PropertyGroup>
```

> 🔗 **Deep dive:** the container mechanics (cgroups, CFS throttling, why a CPU limit can hurt an idle node) are in [Kubernetes: .NET in containers, GC settings that matter](#k8s-pod-lifecycle/h-net-in-containers-gc-settings-that-matter). Turning DATAS off and sizing to the node is [SA Q426](#sa-m09/h-q426-disabling-datas-sizes-the-gc-to-the-node); DATAS vs Server GC for burst latency is [SA Q427](#sa-m09/h-q427-datas-versus-server-gc-for-burst-latency).

**What great candidates add:**
- An out-of-memory restart with a small managed heap usually means native memory, not the GC ([SA Q428](#sa-m09/h-q428-oomkilled-with-a-small-managed-heap)).
- The System.Runtime meter in .NET 9+ has no "% time in GC" counter; use GC pause time and collection counts instead.
- DATAS can be tuned (for example a lower GC cost target) before you abandon it.

**Red flags:**
- "Turn off Server GC to save memory" with no measurement.
- No memory limit, then surprise when replicas are killed at peak.
- Setting `GCHeapCount` without knowing it disables DATAS.

**Interviewer follow-up:** *Your p99 rose 4 ms after the .NET 10 upgrade and memory fell 50%. Keep DATAS?*

**Answer:** If the p99 is still inside the 300 ms target, yes, and bank the memory as fewer replicas or cheaper profiles. If it isn't, tune DATAS first, then pre-scale replicas before known peaks, and only then consider classic Server GC for that one service, with a memory limit and a recorded exception.

**Interviewer follow-up:** *How do you tell GC pauses apart from thread-pool queueing in the p99?*

**Answer:** Line up GC pause events from a trace (or the pause-time counter) with slow requests. If slow requests coincide with gen2 or long gen0/gen1 pauses, it's the GC. If pauses are short but the thread-pool queue length is high, it's queueing (see Q19).

---

## Data access with EF Core

### Q23. The tracking page fires 120 queries per request. How do you find and fix N+1 and cartesian explosion in EF Core?

**Short answer:** **N+1** is one query for a list, then one more per item, usually from lazy loading or a loop that queries inside it. **Cartesian explosion** is the opposite mistake: one query that `Include`s several collections, so the database returns rows multiplied across every collection. Find both by logging or tracing the SQL per request. Fix N+1 with **projection** (`Select` into a DTO) or eager loading; fix the explosion with **projection** or `AsSplitQuery()`. Projection is usually the best fix for both, because it fetches only the columns the page needs.

**Full answer:**

Devika Menon's retailer-integration team reported that the retailer tracking widget was slow for parcels with long histories. A trace of one request to `GET /parcels/{id}/timeline` showed **120 SQL calls**. The code:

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

About 40 events, each touching two navigations: roughly 1 + 1 + 40 × 2 queries, each a network round trip to Azure SQL. A first attempt to fix it went too far the other way:

```csharp
// Overcorrection: one query, rows multiplied across collections
var parcel = await db.Parcels
    .Include(p => p.Events).ThenInclude(e => e.Scans)
    .Include(p => p.Events).ThenInclude(e => e.Depot)
    .Include(p => p.Notifications)
    .SingleAsync(p => p.Id == id, ct);
```

With 40 events, an average of 5 scans each and 30 notifications, the joined result is about 40 × 5 × 30 = **6,000 rows** for a page that shows 40 lines (illustrative numbers). That's the cartesian explosion.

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

EF Core translates the navigations inside `Select` into joins and a correlated count in **one** query returning 40 rows. When you genuinely need full entity graphs with several collections, `AsSplitQuery()` sends one query per collection instead of one multiplied join.

| Tool | Fixes | Cost |
|---|---|---|
| Projection with `Select` | N+1 and explosion; fetches only needed columns | You write DTOs |
| `Include` | N+1 for one collection | Explosion if you include several collections |
| `AsSplitQuery()` | Explosion | Several round trips; no consistent snapshot across them unless you use a suitable isolation level ([SA Q453](#sa-m10/h-q453-split-queries-tear-order-totals-during-an-on-sale)) |
| Turning off lazy loading | Hidden N+1 | You must load deliberately (good) |

**Guardrails Yatin Shirodkar's team added:**
- A test that counts SQL commands per endpoint with an EF Core interceptor, and fails if `GET /parcels/{id}/timeline` exceeds a budget (say 3).
- EF Core's warning for multiple collection includes without a split mode, treated as an error in the test configuration (check the current docs for the event ID and configuration).
- Lazy-loading proxies removed from the tracking services.

> 🔗 **Deep dive:** [Ch 4 · EF Core 10 data access and performance](#net-efcore) walks through the full ParcelPath fix. Reading the resulting SQL plans is in [Databases: reading execution plans](#db-execution-plans); the five-includes version at scale is [SA Q452](#sa-m10/h-q452-five-includes-and-a-cartesian-explosion), and lazy loading turning a statement into 900 queries is [SA Q451](#sa-m10/h-q451-lazy-loading-proxies-turn-a-statement-into-900-queries).

**What great candidates add:**
- Find it in telemetry, not only in code review: OpenTelemetry SQL spans per request show the count straight away ([SRE track: OpenTelemetry](#sre-otel)).
- Index the filter and sort columns (`ParcelId`, `OccurredAt`); a perfect query shape on a table scan is still slow.
- Never return entities from an API: serialisers walk navigations and can trigger lazy loads, or leak columns ([SA Q455](#sa-m10/h-q455-entities-on-the-wire-and-a-serialiser-that-queries)).

**Red flags:**
- "Add `Include` everywhere."
- Fixing it with a cache and leaving 120 queries behind the cache.
- Not knowing that split queries can see inconsistent data between their round trips.

**Interviewer follow-up:** *Why is projection better than `Include` plus `AsNoTracking()`?*

**Answer:** `AsNoTracking()` removes change-tracking overhead but still materialises full entities with every column. Projection changes the SQL itself: fewer columns, fewer joins, less data over the wire, no entity materialisation. For read-only pages, projection is the bigger win.

**Interviewer follow-up:** *When would you make `AsSplitQuery()` the default for a context?*

**Answer:** When most queries load graphs with several collections and you've accepted the consistency trade-off, you can set split queries in the provider options and opt back into single queries per query. For ParcelPath's read APIs, projection made it unnecessary; the default stays single queries.

---

### Q24. When do compiled queries, compiled models, no-tracking queries and `ExecuteUpdate` help, and how do you prove it?

**Short answer:** Each removes a specific cost. **No-tracking** removes change-tracker work on read-only queries. **Compiled queries** (`EF.CompileAsyncQuery`) skip LINQ expression processing on very hot queries. **Compiled models** cut start-up time for big models. **`ExecuteUpdate` and `ExecuteDelete`** run set-based SQL without loading entities. Prove each with a benchmark and a production counter, because most services don't need all four.

**Full answer:**

| Technique | The cost it removes | When ParcelPath used it |
|---|---|---|
| `AsNoTracking()` | Identity resolution and snapshots for every entity | All read endpoints on the tracking API |
| `EF.CompileAsyncQuery` | Expression tree hashing and cache lookup per call | The single hottest query: status by parcel ID, thousands of calls a second |
| Compiled model (`dotnet ef dbcontext optimize`) | Model building at start-up | booking-api, whose large model slowed new replicas |
| `ExecuteUpdateAsync` / `ExecuteDeleteAsync` | Loading rows into memory to change or delete them | Marking delivered parcels as archived, nightly |
| `DbContext` pooling | Allocating and configuring a context per request | Tracking API (watch for state leaking: [SA Q464](#sa-m10/h-q464-pooled-dbcontext-keeps-the-previous-tenant)) |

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

`ExecuteUpdate` bypasses the change tracker: no interceptors on `SaveChanges`, no concurrency-token check unless you add it to the `Where`, and entities already loaded in the context don't see the change. EF Core 10 also lets you write the setters as a normal lambda rather than an expression tree, which makes conditional updates easier (shape only — check the current docs).

**Proving it.** A BenchmarkDotNet harness against a SQL Server container for the micro-cost, then the production signal: request duration and CPU per request on the endpoint at the same traffic. Sumedha's rule: if the endpoint's p99 doesn't move, the change doesn't ship, however good the benchmark looks.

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
- Parameterise values: literal constants in a query create a new cache entry per value and defeat the query cache ([SA Q457](#sa-m10/h-q457-literal-constants-defeat-the-query-cache)).
- Compiled models must be regenerated when the model changes; put it in the build, or a stale model breaks at runtime ([SA Q458](#sa-m10/h-q458-fourteen-second-model-build-on-every-new-replica)).
- For extreme hot paths, Dapper or raw SQL on the same connection is a legitimate tool ([SA Q468](#sa-m10/h-q468-ef-core-dapper-or-both-for-procurement)).

**Red flags:**
- Compiled queries everywhere "for speed".
- Using `ExecuteUpdate` on rows with a concurrency token and forgetting the token check.
- "EF Core is slow, let's rewrite in Dapper" with no profile.

**Interviewer follow-up:** *Why didn't `ExecuteUpdate` fire your audit interceptor?*

**Answer:** Because it doesn't go through `SaveChanges`. The audit interceptor hooked `SavingChanges`. For set-based updates you either audit with a command interceptor, a database trigger or temporal table, or write the audit rows in the same transaction yourself.

**Interviewer follow-up:** *How big must a model be before a compiled model is worth it?*

**Answer:** There's no fixed number; measure the time to the first query on a cold replica. If model building takes a noticeable share of start-up (seconds, not milliseconds) and you scale out often, it pays. For a 20-entity service, it usually doesn't.

---

### Q25. How do you handle concurrency in EF Core? Two depot scanners update the same parcel at once.

**Short answer:** Use **optimistic concurrency**: a concurrency token (on SQL Server, a `rowversion` column mapped with `[Timestamp]` or `IsRowVersion()`) is added to the `WHERE` of every update. If another writer changed the row first, zero rows are affected and EF Core throws `DbUpdateConcurrencyException`. You then **decide**: reload and retry, merge field by field, or return 409 Conflict to the caller. Pessimistic locks are for short, contended critical sections only.

**Full answer:**

At a sorting depot, two scanners can report the same parcel within milliseconds, and scan-ingest-worker processes both events in parallel: one says "arrived at depot", the other "out for delivery". Without a token, the last writer wins and the timeline can go backwards.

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

The retry loop, with a bound:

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
| Reload and reapply | The change is a command that can be re-evaluated | Scan events, with "newer event wins" |
| Merge per property | Different fields changed by different actors | Delivery instructions vs address corrections |
| 409 Conflict to the client | A human made the edit and must see the new state | A retailer editing a booking in the portal, using the token as an ETag |
| Pessimistic lock (`UPDLOCK`) | Very short, very contended sections | Allocating the last delivery slot in a van |

**What great candidates add:**
- Expose the token as an HTTP `ETag` and require `If-Match` on updates, so the same check reaches the browser.
- Idempotency is a separate problem: a redelivered scan message should be detected by its message or scan ID, not by the concurrency token ([Messaging: delivery, ordering and idempotency](#messaging-delivery)).
- If you use `EnableRetryOnFailure` (the SQL execution strategy) with your own transaction, wrap the unit of work in `CreateExecutionStrategy().ExecuteAsync(...)` or it throws ([SA Q462](#sa-m10/h-q462-retrying-strategy-rejects-explicit-transactions)).

**Red flags:**
- "Wrap it in a serialisable transaction" for every update.
- Catching `DbUpdateConcurrencyException` and calling `SaveChanges` again without reloading.
- Unbounded retry loops.

> 🔗 **Deep dive:** locking, isolation levels and deadlocks are taught in [Databases: concurrency, locking and deadlocks](#db-concurrency); the Cosmos DB equivalent is [optimistic concurrency with ETags](#db-concurrency/h-cosmos-db-optimistic-concurrency-with-etags).

**Interviewer follow-up:** *Why not just use the scan timestamp as the concurrency token?*

**Answer:** Two scans can carry the same timestamp, clocks on scanners drift, and a token must change on **every** update, including ones that don't touch the timestamp. `rowversion` is maintained by the database on every write, so it can't be forgotten. Keep the event time as business logic ("newer wins") and the row version as the concurrency check.

**Interviewer follow-up:** *Does `ExecuteUpdate` respect the concurrency token?*

**Answer:** Not automatically. It runs the `WHERE` you give it. Add the token to the filter yourself and check the affected row count.

---

## Resilience and caching

### Q26. Walk me through the standard resilience handler. How would you configure it for a carrier API?

**Short answer:** `AddStandardResilienceHandler()` from `Microsoft.Extensions.Http.Resilience` wraps an `HttpClient` in five Polly v8 strategies, outermost first: **rate limiter** (1,000 concurrent permits, queue 0), **total timeout** (30 s), **retry** (3 retries, exponential backoff with jitter, 2 s base delay), **circuit breaker** (10% failure ratio, minimum throughput 100, 30 s sampling, 5 s break) and **attempt timeout** (10 s). Those defaults are generic. For a carrier API behind a 300 ms p99 target, shrink the timeouts, retry only safe or idempotent calls, and add only one handler per client.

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

Why this order: the **rate limiter** is the bulkhead, so excess calls fail fast instead of queueing. The **total timeout** bounds the whole operation including every retry. The **retry** sits outside the **circuit breaker**, so an open breaker fails a retry attempt immediately rather than calling a sick carrier. The **attempt timeout** is innermost, so each single try is bounded and a slow attempt counts as a failure for the breaker.

The retry and the breaker handle HTTP 5xx, 408 and 429, plus `HttpRequestException` and Polly's `TimeoutRejectedException`. By default the handler **retries every HTTP method**, including `POST`.

carrier-gateway's outbound client calls an external carrier API whose own p99 is about 400 ms (illustrative). tracking-api calls carrier-gateway and must answer inside 300 ms p99, using a cached ETA if the carrier is slow. The defaults (10 s per attempt, 30 s total) would hold a request open for half a minute. Configured:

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

The tracking endpoint doesn't wait for the full 2 s: it calls the carrier with its own short deadline (a linked `CancellationTokenSource`) and falls back to the last known ETA from cache. The resilience handler protects the carrier and the socket pool; the endpoint protects the user.

| Setting | Default | ParcelPath carrier client | Why |
|---|---|---|---|
| Attempt timeout | 10 s | 800 ms | About 2 × the carrier's p99 |
| Total timeout | 30 s | 2 s | Leaves room for one retry |
| Retries | 3 | 1, safe methods only | Retries multiply load at every layer (Q27) |
| Circuit breaker sampling | 30 s | 10 s | Faster reaction at peak |
| Rate limiter permits | 1,000 | 200 per replica | Cap in-flight calls to one carrier |

> **Watch out!** The options validator checks relationships between settings: for example the circuit breaker's sampling duration must be at least double the attempt timeout, and the attempt timeout can't exceed the total. A bad combination fails at start-up, which is good; check the current docs for the exact rules.

**One handler per client.** ParcelPath's service defaults added the standard handler to every client through `ConfigureHttpClientDefaults`. A team then added another handler to its own client, so calls went through **two** retry layers. Learn's guidance is to add one resilience handler and avoid stacking; use `RemoveAllResilienceHandlers()` before adding a custom one.

> 🔗 **Deep dive:** the patterns themselves (timeout, retry with jitter, circuit breaker, bulkhead and Polly's ordering rule) are taught in [Design Patterns: the order inside one pipeline](#dp-resilience/h-the-order-inside-one-pipeline-polly-s-rule) and [Services: Polly v8 with Microsoft.Extensions.Http.Resilience](#services-resilience/h-step-5-polly-v8-resilience-with-microsoft-extensions-http-resilience). The ParcelPath chapter is [Ch 5 · HttpClient, resilience and caching](#net-http-resilience).

**What great candidates add:**
- The **hedging handler** (`AddStandardHedgingHandler`) sends a second attempt in parallel when the first is slow. Great for idempotent reads against replicas; never for writes.
- Make settings reloadable from configuration (named options with reloads enabled) so you can widen a timeout at peak without a deploy.
- Use `IHttpClientFactory` (typed or named clients) so handlers and connections are pooled and rotated; don't `new HttpClient()` per call ([SA Q465](#sa-m10/h-q465-httpclient-per-call-exhausts-sockets-on-aks)).

**Red flags:**
- Leaving 30-second totals on a user-facing path.
- Retrying a `POST` that books a delivery slot without an idempotency key.
- "We use Polly" without knowing where the retry sits relative to the breaker.

**Interviewer follow-up:** *The carrier returns 429 with a `Retry-After` header. What should happen?*

**Answer:** Respect it. The HTTP retry options can use the `Retry-After` value as the delay (check the current docs for the option and its default). If `Retry-After` is longer than the remaining total timeout, don't retry at all: fail fast and fall back to the cached ETA. Also tell the carrier-integration owner, because sustained 429s mean ParcelPath needs a higher quota or should reduce call volume with caching.

**Interviewer follow-up:** *Why put the rate limiter outermost?*

**Answer:** It's the bulkhead. When the carrier slows down, in-flight calls pile up; without a cap they consume sockets, memory and threads until the whole replica suffers. Rejecting at the edge of the pipeline keeps one sick dependency from taking down the tracking API.

---

### Q27. What is a retry storm? How did ParcelPath's carrier slowdown become one, and how do you stop it?

**Short answer:** A retry storm is when **retries multiply load on a dependency that's already struggling**. Each layer retries independently, so three layers making four attempts each can turn one user tap into 64 calls. The dependency gets slower, more calls time out, and more retries fire. Stop it by **retrying at one layer only**, using **short attempt timeouts with backoff and jitter**, a **circuit breaker**, a **bulkhead**, **deadline propagation**, a **fallback**, and an **idempotency key** on anything that changes state.

**Full answer:**

On Tuesday 15 December, the first evening of peak week, retailers sent "choose your delivery slot" emails and shoppers tapped through in large numbers. At 18:40, Carrier A's estimates and booking API slowed from about 400 ms to 6–9 s (illustrative). The chain at the time:

```mermaid
flowchart LR
  M["Mobile app<br/>retries on error"] --> B["booking-api on App Service<br/>hand-written retry loop,<br/>HttpClient per call"]
  B --> G["carrier-gateway<br/>standard handler,<br/>retries every method"]
  G --> X["Carrier A API<br/>6 to 9 s"]
```

One booking tap could become 4 × 4 × 4 = **64** calls to Carrier A, because each of the three layers made up to four attempts (one plus three retries). The amplification:

| Layer | Attempts per incoming call | Calls reaching Carrier A per booking tap |
|---|---|---|
| carrier-gateway only | 4 | 4 |
| Plus booking-api | 4 × 4 | 16 |
| Plus mobile app | 4 × 4 × 4 | 64 |

Three things turned a slow carrier into an incident:
1. **Timeouts longer than the user's patience.** booking-api's client waited up to 100 s (the `HttpClient` default), so retries were still running long after the shopper had tapped again, adding another 64.
2. **SNAT exhaustion.** booking-api created a new `HttpClient` per call. On App Service, each new outbound connection to the same public address takes a SNAT port from a small per-instance budget; by 19:05 calls failed with `SocketException` even when the gateway would have answered ([SA Q987](#sa-m20/h-q987-snat-exhaustion-despite-ihttpclientfactory) covers the SNAT side).
3. **Blind `POST` retries.** Some bookings succeeded at Carrier A after booking-api had given up waiting. The retry loop sent the `POST` again, and so did the gateway's standard handler, which retries every method by default. By the end of the evening there were **41 duplicate slot bookings** (illustrative).

**The fix:**

```mermaid
flowchart LR
  M["Mobile app<br/>no automatic retry<br/>on timeouts"] --> B["booking-api<br/>IHttpClientFactory, no retry,<br/>short deadline"]
  B --> G["carrier-gateway<br/>safe methods: 1 retry with jitter<br/>POST: idempotency key<br/>breaker and bulkhead"]
  G --> X["Carrier A API"]
```

1. **One retry owner.** Only carrier-gateway retries, once, with jitter, and only safe methods (`DisableForUnsafeHttpMethods`). booking-api and the app don't retry timeouts.
2. **Idempotency for bookings.** booking-api generates an idempotency key per booking attempt and sends the same key on every try; carrier-gateway passes it to Carrier A where supported and deduplicates on its own side where not.
3. **Clients from `IHttpClientFactory`.** Pooled, reused connections end the SNAT drain on App Service.
4. **Deadlines flow down.** booking-api passes its remaining budget as a cancellation token and a header; the gateway won't start an attempt that can't finish in time.
5. **Breaker and bulkhead.** The gateway's breaker opens on a failing carrier; the rate limiter caps concurrent calls per carrier so one carrier can't exhaust the gateway.
6. **Fallback and honest errors.** The app shows "Carrier A is busy, try again in a minute" instead of a spinner, and honours the `Retry-After` the gateway passes back.
7. **Retry budget.** Polly has no built-in retry budget across calls; ParcelPath approximated one in the gateway with the breaker plus a cap on retries per second (a rate limiter on the retry path). The full design is in [Ch 5](#net-http-resilience).

> **Aha!** Retries are a **loan** taken against the dependency's spare capacity. When the dependency has no spare capacity, every retry is a loan it can't repay.

> 🔗 **Deep dive:** the general theory is [System Design Q31: how retries cause outages](#sd-interview-tier2/h-q31-how-should-retries-work-and-how-do-retries-cause-outages) and [Architecture: retry trade-offs](#arch-resilience/h-retry-trade-offs-pros-cons). Don't re-teach it in the interview; apply it to the .NET stack. The minute-by-minute timeline is in [Ch 5 · HttpClient, resilience and caching](#net-http-resilience).

**What great candidates add:**
- Mobile and browser clients retry too (and users tap again). Server-side budgets must assume the client will retry.
- Alert on the **ratio** of attempts to requests per dependency. A ratio climbing from 1.0 to 1.5 is a retry storm starting.
- A timeout on a `POST` doesn't mean the write failed. Without an idempotency key, "retry on timeout" means "maybe do it twice".

**Red flags:**
- "Add more retries so fewer requests fail."
- Retrying in every layer "to be safe".
- Scaling out booking-api as the fix: it bought SNAT ports for an hour and added more retrying callers.

**Interviewer follow-up:** *How would you know, from telemetry, that retries were the problem?*

**Answer:** Compare the count of outbound calls from carrier-gateway to Carrier A with the count of booking requests arriving at booking-api. At normal times the ratio is about 1; that evening it was many times higher. Distributed traces showed several dependency spans per request for the same operation. Carrier A's 429s, the SNAT detector on App Service and the duplicate bookings confirmed it.

**Interviewer follow-up:** *Carrier A recovers. Why might it fall over again straight away?*

**Answer:** Everything that was waiting retries at once: breakers close together, queued work floods in, and shoppers who saw errors all tap again. Use jitter on backoff and break durations, ramp traffic back (the breaker's half-open state lets a trickle through first), and keep the per-carrier rate limiter in place during recovery.

---

### Q28. HybridCache: how does it work, what does its stampede protection cover, and what doesn't it cover?

**Short answer:** `HybridCache` (package `Microsoft.Extensions.Caching.Hybrid`) combines an in-process **L1** (`MemoryCache`) with an optional out-of-process **L2** (any `IDistributedCache`, such as Redis). `GetOrCreateAsync` checks L1, then L2, then calls your factory and writes both. It guarantees **only one concurrent caller per key runs the factory within one instance**; others wait for that result. That coordination **doesn't extend to other instances**, even with the same L2. Tags give logical invalidation, and removal reaches the current instance and L2 but **not other instances' L1**.

**Full answer:**

ParcelPath caches the "service alerts" banner per region (for example "Snow is delaying deliveries in the Highlands"). Every tracking page shows it, so at peak the key is read thousands of times a second. When the entry expired, every waiting request on every replica rebuilt it from Azure SQL at once: a **stampede**.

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

What HybridCache gives you, and what it doesn't:

| It does | It doesn't |
|---|---|
| Coalesce concurrent misses for a key **within one instance** | Coordinate across replicas: 60 replicas can still run 60 factory calls |
| Two levels with one API and serialisation (System.Text.Json by default) | Push invalidations to other replicas' L1 |
| Tag-based invalidation (`RemoveByTagAsync`), recorded as "ignore entries created before now" | Physically delete tagged entries; old values remain until they expire |
| Refuse oversized values (1 MB) and long keys (1,024 characters) by default, and log them | Protect you from user-controlled keys flooding the cache |

So with 60 tracking replicas, the worst case on expiry is 60 factory calls, not thousands. For ParcelPath that was acceptable for alerts. For the truly hot, expensive keys it wasn't, and the team added:

1. **A short L1 and a longer L2**, so most L1 misses land on Redis, not SQL.
2. **Jitter on L1 expiry** per replica, so replicas don't expire together.
3. **A single refresher** for the handful of hottest keys, which rewrites L2 with `SetAsync` before it expires, so replicas almost never miss L2.
4. **Short L1 for anything that must change quickly**, because a removal only reaches L1 on the replica that issued it.

> **Watch out!** Mutable cached objects. By default HybridCache deserialises a fresh copy per caller, like `IDistributedCache`. If you mark a type `sealed` and `[ImmutableObject(true)]`, it may reuse one instance across callers; only do that for truly immutable types.

> 🔗 **Deep dive:** stampede, penetration and avalanche in general are in [System Design: the cache stampede](#sd-caching/h-6-failure-mode-1-the-cache-stampede-thundering-herd). Cross-node coordination with a lease and a last-known-good copy is [SA Q518](#sa-m11/h-q518-hybridcache-stampede-protection-stops-at-the-pod).

**What great candidates add:**
- Don't build keys from raw user input; random keys turn the cache into a denial-of-service vector.
- Cache negative results ("no alerts") with a short lifetime, or a missing region hammers the database ([SA Q523](#sa-m11/h-q523-random-id-probes-bypass-the-cache-into-cosmos-db)).
- HybridCache isn't a session store or a lock service. Use Redis directly for those.

**Red flags:**
- "HybridCache prevents stampedes", full stop.
- Long L1 lifetimes for data that must be invalidated quickly across replicas.
- Caching per-user tracking data under a key that doesn't include the parcel or user.

**Interviewer follow-up:** *Output caching or HybridCache for the public tracking page?*

**Answer:** Both, at different layers. Output caching (or Front Door caching) stores the **whole HTTP response** for anonymous, identical requests: a few seconds of output cache on `GET /parcels/{id}` absorbs refresh storms from the same parcel. HybridCache stores **data** your code composes into many different responses, such as alerts and depot names. Never output-cache responses that vary by user without keying on what varies.

**Interviewer follow-up:** *A region's alert changes. How fast do all replicas see it?*

**Answer:** The replica that calls `RemoveByTagAsync` or `RemoveAsync` sees it immediately, and L2 is updated. Other replicas see it when their L1 entry expires: up to the L1 lifetime (30 s plus jitter here). If that's too slow, broadcast invalidations (for example over Redis pub/sub) or keep L1 shorter for that data.

---

## The Azure SDK, identity and configuration

### Q29. How should you manage Azure SDK client and credential lifetimes in an ASP.NET Core service?

**Short answer:** Azure SDK clients (`SecretClient`, `BlobServiceClient`, `ServiceBusClient`, `CosmosClient` and friends) are **thread-safe and designed to be reused**: create one per resource per app and register them as **singletons**, ideally with `AddAzureClients`. Create **one credential** and share it, because each credential instance has its own token cache. Clients that hold connections (`ServiceBusClient`, `CosmosClient`) must be long-lived and disposed only at shutdown. Creating clients or credentials per request causes slow requests, connection churn and token-endpoint throttling.

**Full answer:**

The 40-second start-up in your first week traced back to a leftover service principal environment variable (Q30; the full story is in [Ch 6](#net-azure-sdk-identity)). While fixing it, the team also found how booking-api built its clients:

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

Every booking opened a new AMQP connection, fetched a new token and leaked the connection. Under load, Service Bus connection counts climbed and the managed identity endpoint started throttling token requests.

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

`AddAzureClients` (in `Microsoft.Extensions.Azure`) registers clients as singletons, wires SDK logging into `ILogger`, and lets you configure retries centrally (check the current docs for method names per client package).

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
| `SecretClient`, `BlobServiceClient`, `TableServiceClient` | Singleton per endpoint | HTTP pipeline and connection pooling inside; thread-safe |
| `ServiceBusClient` | Singleton per namespace | Owns the AMQP connection; senders and receivers share it |
| `ServiceBusSender`, `ServiceBusProcessor` | Long-lived | Each holds a link; creating one per message is slow |
| `CosmosClient` | Singleton per account | Holds connections and routing metadata; Cosmos DB guidance is explicit about this |
| `TokenCredential` | Singleton | Token cache lives in the instance |

**What great candidates add:**
- Azure SDK clients have their **own retry policy** (`ClientOptions.Retry`). Don't wrap SDK calls in another Polly retry, or you've built Q27 again.
- Dispose `ServiceBusClient` and processors on shutdown so in-flight messages complete and locks are released; the DI container does this for singletons it created.
- Mock with the SDK's model factories and virtual methods, not by wrapping every client in your own interface.

**Red flags:**
- `new BlobServiceClient(...)` inside a request handler.
- A credential per client "to keep them independent".
- Polly retries around SDK calls that already retry.

**Interviewer follow-up:** *Two Key Vaults, one per region. Still singletons?*

**Answer:** Yes, one singleton per vault. Register named clients (`AddSecretClient(...).WithName("uksouth")`) and resolve them through `IAzureClientFactory<SecretClient>`. Singleton means "one per endpoint per app", not "one for everything".

**Interviewer follow-up:** *Why might the first request after start-up still be slow?*

**Answer:** The first call through each client fetches a token and opens connections. Warm them up during start-up (a hosted service that calls a cheap operation on each client before readiness passes), so the first customer doesn't pay for it.

---

### Q30. Production authenticated as the wrong identity. How do credential chains work, and how do you make production deterministic?

**Short answer:** `DefaultAzureCredential` tries a **chain** in order: environment variables, workload identity, managed identity, then developer tools (Visual Studio, VS Code, Azure CLI, Azure PowerShell, Azure Developer CLI) and the broker; the first that works wins. Leftover environment variables therefore beat the managed identity. In production, use **`ManagedIdentityCredential` with an explicit client ID**, or limit the chain with `AZURE_TOKEN_CREDENTIALS` (`prod`, `dev`, or a single credential name from `Azure.Identity` 1.15.0). Keep `DefaultAzureCredential` for laptops.

**Full answer:**

Harshad Vyas found it on your second day. booking-api's Container App still had `AZURE_CLIENT_ID`, `AZURE_TENANT_ID` and `AZURE_CLIENT_SECRET` set from a test months earlier. `DefaultAzureCredential` found them **first**, so production authenticated as an old app registration with a client secret, not as the service's user-assigned managed identity. Everything worked. The secret was valid for another five weeks (illustrative). Nobody knew.

The current order for .NET (check the [Learn page](https://learn.microsoft.com/dotnet/azure/sdk/authentication/credential-chains) before quoting it, as it changes):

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

Learn's own usage guidance is to replace `DefaultAzureCredential` with a specific credential once deployed, for three reasons: hard to debug, slower (it tries credentials that will fail), and unpredictable (anyone who can set environment variables changes its behaviour).

ParcelPath's composition root:

```csharp
TokenCredential credential = builder.Environment.IsDevelopment()
    ? new ChainedTokenCredential(new AzureCliCredential(), new VisualStudioCredential())
    : new ManagedIdentityCredential(
        ManagedIdentityId.FromUserAssignedClientId(builder.Configuration["Identity:ClientId"]!));
```

If you'd rather keep `DefaultAzureCredential` everywhere (some libraries insist on it), constrain it per environment:

| `AZURE_TOKEN_CREDENTIALS` | Effect |
|---|---|
| `prod` | Only the deployed-service credentials (environment, workload identity, managed identity) |
| `dev` | Only the developer-tool credentials |
| `ManagedIdentityCredential` | Only that credential (individual names need `Azure.Identity` 1.15.0 or later) |

A constructor overload of `DefaultAzureCredential` can require the variable to be set to a supported value, so a missing setting fails at start-up instead of silently widening the chain.

**The guardrails Harshad added:**
- A start-up log line naming the credential type and client ID in use (never the token).
- An Azure Policy and a pipeline check that fail if `AZURE_CLIENT_SECRET` appears in any Container App's environment.
- Entra sign-in logs for service principals, with an alert when a production app registration signs in with a client secret.

> 🔗 **Deep dive:** the security side of this (detection, audit evidence, why developer credentials in production mean a person's access is used by a service) is [Security Q30: the pitfalls of DefaultAzureCredential](#sec-interview-tier2/h-q30-what-are-the-pitfalls-of-defaultazurecredential-in-production) and [DefaultAzureCredential vs ManagedIdentityCredential](#sec-managed-identity/h-defaultazurecredential-vs-managedidentitycredential). Don't re-teach managed identity concepts in a .NET interview; show the code path and the guardrail.

**What great candidates add:**
- With several user-assigned identities on one Container App, an unspecified client ID is ambiguous. Always pass it.
- `ChainedTokenCredential` is the "build up" alternative: list exactly the credentials you want, in order.
- Turn on Azure.Identity logging (event source `Azure-Identity`) when debugging a chain: it prints each credential tried and which was selected.

**Red flags:**
- "`DefaultAzureCredential` everywhere, it just works."
- Baking a developer's `az login` state into an image.
- Detecting the environment by probing ("if managed identity works, we're in Azure") instead of explicit configuration.

**Interviewer follow-up:** *How did the leftover variables turn into a 40-second start-up?*

**Answer:** The full timeline is in [Ch 6](#net-azure-sdk-identity). In outline: the variables sent every start-up token request down the client-secret path as an old app registration that no longer had the access the service needed, so the start-up configuration load from App Configuration and Key Vault was refused and retried until it reached its time-outs, about 40 s per replica. Removing the variables and using one explicit, shared `ManagedIdentityCredential` took start-up back to a few seconds and made the failure mode a clear, immediate error instead of a slow one.

**Interviewer follow-up:** *A developer says the app works locally but fails in Azure with "CredentialUnavailable". First checks?*

**Answer:** Is a managed identity actually assigned to the Container App, and is the client ID in configuration the right one? Does that identity have a role assignment on the target resource (data-plane role, for example Key Vault Secrets User)? Has the role assignment propagated (it can take a few minutes)? Then read the Azure.Identity log for the exact failure.

---

### Q31. How do you load and refresh Key Vault secrets and App Configuration settings in a .NET service, without restarts or start-up storms?

**Short answer:** Put **settings and feature flags in App Configuration** and **secrets in Key Vault**, referenced from App Configuration. Load them through the App Configuration provider with a managed identity, select only your service's keys by **prefix and label**, and enable refresh with `ConfigureRefresh` (watch all selected keys with `RegisterAll`, or one **sentinel** key), whose minimum interval defaults to **30 seconds**. Add the middleware so refresh is triggered by requests, read values through `IOptionsMonitor` or `IOptionsSnapshot` (not `IOptions`), and set a separate refresh interval for Key Vault references. Avoid loading an entire vault at start-up.

**Full answer:**

Even after the leftover credential from Q30 was removed, booking-api's start-up was slower than it should be. It used the Key Vault configuration provider against a **shared** vault holding about 600 secrets for many services (illustrative). The provider listed every secret and fetched each one, one request at a time, on every replica start. At a scale-out of 20 replicas that's thousands of Key Vault calls in a minute, Key Vault throttling (429s) and retries, which is exactly when you need new replicas fast.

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

How refresh actually behaves, per Learn:
- It's **request-driven**: the middleware checks at most once per refresh interval, only while requests arrive. An idle app doesn't refresh.
- The check runs **asynchronously**: the request that triggers it may still see old values; later requests see new ones.
- If the check fails, the app keeps its **cached** configuration and tries again later.
- `IOptions<T>` reads once at start-up and never changes. Use `IOptionsSnapshot<T>` (per request) or `IOptionsMonitor<T>` (singletons, with change callbacks).

For **non-web workers** (background services, queue consumers), there's no request middleware: get an `IConfigurationRefresher` and call `TryRefreshAsync()` on a timer. Functions apps in the isolated worker model have their own App Configuration worker package with a middleware (check the current docs).

| Option | Refresh | Good for | Watch |
|---|---|---|---|
| App Configuration provider with Key Vault references | Request-driven, interval you set | Settings, flags, secrets that rotate | Must select by prefix and label |
| Platform Key Vault references (Container Apps secrets, App Service settings) | Platform-managed (check the current docs per platform) | Connection secrets the app reads once | Often needs a new revision or restart to pick up a change |
| Key Vault configuration provider directly | Optional reload interval | Small, service-owned vaults | Loads the whole vault unless filtered |
| Managed identity instead of a secret | Nothing to refresh | Azure SQL, Service Bus, Storage, Redis | The best answer where the service supports it |

**What great candidates add:**
- The best secret is **no secret**. Most of booking-api's "secrets" were connection strings that a managed identity replaced. What was left in Key Vault was third-party carrier API keys.
- One vault per service per environment, with Azure RBAC, keeps both blast radius and start-up load small ([Key Vault: for the secrets that must exist](#sec-managed-identity/h-key-vault-for-the-secrets-that-must-exist)).
- Rotation must reach the process: a refreshed configuration value doesn't help a client that captured the old key at construction ([SA Q909](#sa-m19/h-q909-csi-rotation-reaches-files-but-not-processes)). Re-read through `IOptionsMonitor` or rebuild the client on change.
- Watch `IOptionsMonitor.OnChange` registrations in loops; they can leak ([SA Q978](#sa-m20/h-q978-config-refresh-leaks-change-token-registrations)).

**Red flags:**
- `IOptions<T>` with dynamic configuration, then surprise that nothing changes.
- A 1-second refresh interval across 40 services and hundreds of replicas.
- Reading Key Vault on every request.

**Interviewer follow-up:** *Sentinel key or `RegisterAll`?*

**Answer:** `RegisterAll` watches every selected key and reloads when any changes; it's simplest and what Learn's current tutorial uses. A **sentinel** key (`Register("Booking:Sentinel", refreshAll: true)`) reloads only when you bump that one key, which lets you change several related settings and apply them together as a set. ParcelPath uses a sentinel for the carrier-routing settings, where a half-applied change would be dangerous, and `RegisterAll` elsewhere.

**Interviewer follow-up:** *Key Vault is throttling at peak. What do you check?*

**Answer:** Who's calling and how often: per-request secret reads, the configuration provider at every replica start, or many short-lived clients. Cache secrets in memory, load at start-up only what the service needs, refresh on an interval, and replace secrets with managed identity where possible. [SA Q901](#sa-m19/h-q901-key-vault-429s-during-a-checkout-on-sale) works through a full on-sale example.

---

## Hosting: images, Native AOT and Functions

### Q32. ParcelPath's images are 900 MB and scale-out is slow at peak. How do you build a small, fast-starting .NET container image?

**Short answer:** Use a **multi-stage build** (SDK image to build, runtime image to run) or `dotnet publish -t:PublishContainer`, on a **chiseled** Ubuntu runtime image (no shell, no package manager, non-root by default). Order layers so dependencies restore before code copies, keep build tools and test assets out of the final image, consider **ReadyToRun** to cut JIT work at start-up, and measure the whole cold-start path: image pull, runtime start, app warm-up and readiness. Image size mostly costs **pull time** on new nodes; start-up time is usually the app's own work.

**Full answer:**

Tushar Jadhav's team traced a scale-out event on Tuesday 8 December. A new tracking-api replica took over a minute to take traffic (illustrative). The split:

| Phase | Before | Cause |
|---|---|---|
| Image pull | Most of it | 900 MB image built on the full SDK image, with test projects and a `node_modules` folder copied in; about 120 MB after the fixes below |
| Runtime and host start | Seconds | JIT for every method on the start-up path |
| App start-up | Tens of seconds | The leftover service principal variables (Q30) and a full Key Vault load (Q31) |
| Readiness | Seconds | Probe waited on a cold cache warm-up |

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

**The levers and their trade-offs:**

| Lever | Gain | Cost |
|---|---|---|
| Chiseled runtime image | Much smaller, fewer CVEs, non-root, no shell | No shell to `exec` into; globalisation needs the `-extra` variant or invariant mode |
| Multi-stage build, `.dockerignore` | No SDK, tests or source in the final image | None worth mentioning |
| Layer order (restore before copy) | Faster builds; unchanged layers already cached on nodes | Discipline in the Dockerfile |
| ReadyToRun | Less JIT at start-up | Bigger files; tiered compilation still re-JITs hot methods |
| Native AOT on `runtime-deps` chiseled | Smallest image, fastest start (Q33) | Real compatibility limits |
| Minimum replicas above zero at peak | No cold start for the first requests | You pay for idle replicas |

> **Watch out!** The chiseled image has no ICU by default. If the app formats dates and currency for UK users with culture-specific rules, use the `-extra` variant (which includes ICU and time zone data) or test carefully with invariant globalisation. ParcelPath's tracking API shows "Wednesday 16 December" in English only, so it uses invariant mode; booking-api uses `-extra`.

> 🔗 **Deep dive:** how layers, OverlayFS and image pulls work is taught in [Kubernetes: building small images, multi-stage .NET 10](#k8s-containers/h-building-small-images-multi-stage-net-10) and [chiseled and distroless images](#k8s-containers/h-chiseled-and-distroless-images). Scanning and signing are in [Security: signing and verifying images](#sec-devsecops/h-signing-and-verifying-images). The ParcelPath chapter is [Ch 7 · Containers, Native AOT and where .NET runs](#net-hosting-aot).

**What great candidates add:**
- Keep the registry in the same region as the Container Apps environment, so pulls stay on the regional backbone.
- Pin base images by digest in production builds and rebuild on base-image patches, so "smaller" doesn't mean "stale".
- Readiness should mean "can serve real traffic", which includes warmed clients, but not a 30-second cache preload: warm lazily or in the background.

**Red flags:**
- Building on the SDK image and shipping it.
- "We'll add `curl` to the image for health checks."
- Optimising image size while start-up spends 20 seconds probing credentials.

**Interviewer follow-up:** *How do you debug a chiseled container that has no shell?*

**Answer:** Don't exec into it. Use the platform's log stream and OpenTelemetry first. For deeper work, use a debug sidecar or ephemeral container that shares the process namespace (on AKS), or `dotnet-monitor` as a sidecar to collect dumps and traces over its API. On Container Apps, check the current docs for the supported diagnostics options. Production dumps need governance: they contain secrets and personal data ([SA Q981](#sa-m20/h-q981-governing-production-dumps-after-a-root-debug-container)).

**Interviewer follow-up:** *ReadyToRun or Native AOT for the tracking API?*

**Answer:** ReadyToRun first. It's a publish flag, compatible with everything the API uses, and cuts start-up JIT. Native AOT is a bigger change with compatibility limits (Q33). ParcelPath measured both on a branch: ReadyToRun plus a chiseled image and the credential fix took cold start well inside the target, so AOT wasn't needed for the tracking API.

---

### Q33. Native AOT: what do you gain, what breaks, and which ParcelPath services should use it?

**Short answer:** Native AOT compiles the app ahead of time to a **single native executable**: no JIT, faster start-up, lower memory, and a small image on the `runtime-deps` base. The price is **no runtime code generation** and limited reflection: everything must be **trimmable**. In ASP.NET Core, minimal APIs, gRPC and JWT authentication are supported; MVC controllers, Razor Pages and Blazor Server aren't, and EF Core's AOT support is limited (check the current docs). JSON must use **source generation**. Choose it per service where start-up and density matter and the dependencies are AOT-clean.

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
| Start-up | JIT on first calls (ReadyToRun helps) | Fastest; no JIT |
| Memory | Higher | Lower |
| Peak throughput | Often best, thanks to dynamic PGO | Good; can be a little lower than JIT with dynamic PGO (measure) |
| Image | Runtime image plus app | `runtime-deps` plus one executable |
| Reflection, dynamic code | Everything works | Limited; must be statically discoverable |
| Diagnostics | Full tooling | Some tools limited (check the current docs) |
| Build | Fast | Slower; per platform |

ParcelPath's assessment, service by service:

| Service | Decision | Why |
|---|---|---|
| webhook-dispatcher (small minimal API and worker, scales from zero) | **AOT** | Cold start dominates; tiny surface; AOT-clean dependencies |
| tracking-api | JIT with ReadyToRun | Uses EF Core heavily; JIT's peak throughput matters at 2,500 requests a second |
| booking-api | JIT | MVC controllers and a reflection-heavy validation library |
| label-print (Functions app) | JIT | PDF library not trim-safe |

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

> **War story:** the classic AOT failure is a JSON type that isn't in the source-generated context: tests run on the JIT build pass, and the AOT build returns empty JSON or fails at runtime. ParcelPath runs the integration test suite **against the published AOT binary** in the pipeline for AOT services. The same failure at scale is [SA Q479](#sa-m10/h-q479-native-aot-returns-empty-json-that-jit-tests-missed); the mandate-vs-per-service decision is [SA Q480](#sa-m10/h-q480-native-aot-as-a-mandate-versus-service-by-service).

**What great candidates add:**
- Trim and AOT warnings (the `IL2xxx` and `IL3xxx` families) are the contract. A warning you suppress is a runtime failure you've scheduled.
- AOT changes the **hosting cost curve**: more replicas per node, faster scale-from-zero. It doesn't make a slow database query faster.
- Check each dependency: many Azure SDK and Microsoft.Extensions libraries are annotated for trimming, but not all third-party packages are.

**Red flags:**
- "AOT everything for performance."
- Suppressing trim warnings to get a green build.
- Testing only the JIT build of an AOT service.

**Interviewer follow-up:** *webhook-dispatcher needs to read from Service Bus. Is that a problem?*

**Answer:** Check whether the Service Bus client package is AOT-compatible in the version you use (publish and read the warnings). If it isn't clean, either keep webhook-dispatcher on JIT, or split the Service Bus consumer into a JIT worker and keep only the hot HTTP path on AOT. The answer comes from the build output, not from assumptions.

**Interviewer follow-up:** *Does Native AOT remove the need for a GC?*

**Answer:** No. AOT removes the JIT, not the garbage collector. The same GC modes and container-limit rules from Q22 apply.

---

### Q34. Azure Functions isolated worker: what changed from the in-process model, and how did you migrate label-print?

**Short answer:** **Support for the in-process model ended on 10 November 2026**, the same day as .NET 8. In the **isolated worker model**, your code runs in a **separate .NET process** from the Functions host, so you choose the .NET version (including .NET 10), own `Program.cs`, dependency injection and middleware, and can use **ASP.NET Core integration** for HTTP triggers. Migration means new packages (`Microsoft.Azure.Functions.Worker.*` instead of `Microsoft.Azure.WebJobs.*`), new binding attributes and output-binding shapes, `FUNCTIONS_WORKER_RUNTIME=dotnet-isolated`, and a slot swap so the code and runtime setting change together.

**Full answer:**

label-print, ParcelPath's label-printing Functions app, takes booking messages from Service Bus, renders a shipping label (PDF and printer formats) and writes it to Blob Storage. On 1 December it was still on the in-process model and .NET 8, both out of support for three weeks.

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

The code change, in shape:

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
| .NET version | Tied to the host | Your choice of supported versions, including .NET 10 |
| Start-up | `FunctionsStartup` class | `Program.cs` with the generic host |
| Middleware | Not available | Supported |
| Packages | `Microsoft.Azure.WebJobs.Extensions.*` | `Microsoft.Azure.Functions.Worker.Extensions.*` |
| Output bindings | `IAsyncCollector<T>`, `out` parameters | Return values, or a class with several output properties |
| JSON | Newtonsoft.Json | System.Text.Json by default |
| Logging filters | `host.json` | `host.json` for host logs; your code's logs filtered in `Program.cs` |

**The migration plan Tushar ran:**
1. Convert the project and packages; fix the build errors binding by binding.
2. **JSON attributes.** Booking messages used Newtonsoft's `[JsonProperty]`. System.Text.Json ignores those silently and binds defaults. Yatin's contract test with a real message payload caught it before deployment.
3. Run locally with Core Tools v4 against the Service Bus emulator or a dev namespace.
4. In Azure, set `FUNCTIONS_WORKER_RUNTIME` to `dotnet-isolated` on the **staging slot**, deploy there, test, then **swap**. Changing the setting and the code separately in production leaves a mismatch error window.

**Where Functions fits at all.** Functions is right for event-driven, bursty, short work with rich triggers (like label printing). The long-running, always-busy APIs belong on Container Apps. Container Apps can also host Functions; check the current docs for the hosting options and plans (including Flex Consumption) before choosing.

> 🔗 **Deep dive:** where each workload belongs is in [Ch 7 · Containers, Native AOT and where .NET runs](#net-hosting-aot), and the platform comparison is in [Kubernetes: AKS vs Azure Container Apps](#k8s-aks-vs-aca).

**What great candidates add:**
- Isolated worker adds a hop between host and worker; ASP.NET Core integration reduces the HTTP overhead. Measure cold start on your plan before and after.
- Use **managed identity connections** for triggers (`Bus__fullyQualifiedNamespace` style settings) instead of connection strings (check the current docs for the setting names per extension).
- Service Bus trigger concurrency and prefetch live in `host.json`; a label renderer that's CPU-heavy needs those tuned down, not up.

**Red flags:**
- "In-process still works, so it's fine." It's out of support: no security fixes.
- Migrating and switching `FUNCTIONS_WORKER_RUNTIME` directly in production.
- Not knowing that output bindings changed shape.

**Interviewer follow-up:** *A function migrated to isolated throws "Synchronous operations are disallowed". Why?*

**Answer:** With ASP.NET Core integration, request and response streams follow ASP.NET Core's rule that synchronous I/O is disallowed (because it can starve the thread pool). Replace `ReadToEnd` and `Write` with their async versions. `AllowSynchronousIO` exists as a compatibility switch, but it's a bandage, for the same reason as Q19.

**Interviewer follow-up:** *Why not move label printing into the booking API as a background service?*

**Answer:** You could, with a `BackgroundService` reading Service Bus. But label rendering is bursty and CPU-heavy, and scaling the whole booking API to render labels wastes money and couples failure domains. Functions (or a separate Container Apps job or worker scaled on queue length) scales the renderer independently. The decision is about scaling and blast radius, not about technology.

---

## Shipping: pipelines, identity and tests

### Q35. A hotfix reached production without approval through a classic release pipeline. Design the multi-stage YAML pipeline that replaces it.

**Short answer:** One **multi-stage YAML** pipeline per service, built from a **platform-owned template** with `extends`: build and test once, publish one immutable artefact (an image digest), then deploy that same artefact through `deployment` jobs targeting **environments** (staging, then production). Put the controls on the **resources**, not in the YAML: **approvals** and **branch control** on the production environment, a **Required template** check and approvals on the production service connection, and an **exclusive lock**. Then disable creation of classic release pipelines and retire the old one, so there's no second road to production.

**Full answer:**

On Wednesday 2 December at 16:40, a hotfix for retailer-config-api (the fix for the branding leak) went to production from a classic release pipeline nobody had looked at in a year. Its production stage had no pre-deployment approvers configured, and the Azure service connection it used had no checks. Tushar's team had built approvals for the new YAML pipelines, but the old road was still open. Nobody did anything wrong on purpose; the system allowed it.

The principle: **checks belong to the resource owner.** Approvals and checks aren't defined in YAML, so a pipeline author can't remove them by editing the file. Every stage that uses a protected resource (an environment, a service connection, an agent pool, a variable group, a secure file, a repository) waits until all checks on it pass.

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

The platform template (excerpt, shape only — check the current task versions):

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
| Approval (a group, not one person; no self-approval) | Production environment | Unreviewed deploys |
| Branch control (`refs/heads/main`, protected) | Production environment and service connection | Deploys from feature branches |
| Required template | Production service connection | Any pipeline that doesn't extend the approved template using the production credentials |
| Exclusive lock (`lockBehavior: sequential`) | Production environment | Two runs deploying over each other (the default behaviour is `runLatest`) |
| Business hours | Production environment | Routine deploys at 03:00 in peak week |
| Query Azure Monitor alerts | Production environment | Deploying into an active incident |
| Disable classic release pipeline creation | Organisation settings | A second, uncontrolled road |

The **hotfix path** is the same pipeline, faster: a hotfix branch merged to `main` through a pull request, a smaller approver group on call, and (only if needed) a resource administrator using **Bypass check**, which is recorded with their name. There's no separate classic pipeline "for emergencies".

> **Watch out!** Approvals and checks are a YAML-pipelines feature. Don't assume a check you put on a service connection also guards an old classic release that uses the same connection; classic releases have their own approval settings. Check the current docs, then remove the classic path rather than relying on it.

> 🔗 **Deep dive:** the pipeline threat model (who can change what, and how a compromised step is contained) is [Security: STRIDE for the build pipeline](#sec-devsecops/h-template-2-stride-threat-model-for-the-build-pipeline). The full ParcelPath walkthrough is [Ch 9 · Azure DevOps multi-stage YAML pipelines](#net-azure-devops).

**What great candidates add:**
- Build once, deploy the **same digest** everywhere. Rebuilding per environment means production runs something staging never tested.
- Managed DevOps Pools default to a fresh agent every time, which limits what a compromised job can leave behind for the next one.
- Turn on Azure DevOps auditing (off by default, still marked preview, 90-day retention) and stream it somewhere you keep longer.

**Red flags:**
- Approvals implemented as a YAML step that asks for confirmation.
- One service connection with Owner on every subscription, shared by all pipelines.
- "We keep the classic pipeline for emergencies."

**Interviewer follow-up:** *How do you stop a developer editing the YAML to skip the production stage's checks?*

**Answer:** They can't skip the checks, because checks live on the environment and service connection, not in YAML. What they could do is write a new pipeline that uses the production service connection directly; the **Required template** check on that connection blocks it, because the new pipeline doesn't extend the approved template. Branch policies on the template repo make the template itself reviewed code.

**Interviewer follow-up:** *Peak week freeze: how do you enforce it without stopping critical fixes?*

**Answer:** A business-hours check or an Invoke REST API check against a change calendar on the production environment, plus a named emergency approver group. Critical fixes still go through the same pipeline with an approval from that group; the freeze changes **who** approves and **when**, not **whether** checks run.

---

### Q36. What is workload identity federation in an Azure DevOps service connection, and what changes in 2027?

**Short answer:** A **workload identity federation** service connection lets a pipeline job get an Entra token **without any secret**: Azure DevOps issues a short-lived OIDC token for the job, and Entra trusts it through a **federated identity credential** on an app registration or a user-assigned managed identity, matching the **issuer**, **subject** (identifying the service connection) and **audience**. It went GA in February 2024. Connections created with the original **Azure DevOps issuer** must be converted to the **Microsoft Entra issuer** before **1 July 2027**, when the Azure DevOps issuer retires.

**Full answer:**

Before December, ParcelPath's service connections used service principals with client secrets, rotated by hand once a year. One expired during a deploy in October.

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

What the trust looks like, in shape (the exact issuer and subject are shown on the service connection when you create or convert it; copy them from there, not from memory):

| Field | Azure DevOps issuer (retiring) | Entra issuer (target) |
|---|---|---|
| Issuer | `https://vstoken.dev.azure.com/<organisation-id>` | An Entra issuer URL for your tenant (shape only — check the current docs) |
| Subject | `sc://<organisation>/<project>/<service-connection>` | An Entra-format identifier for the connection (shape only) |
| Audience | `api://AzureADTokenExchange` | `api://AzureADTokenExchange` |

**ParcelPath's set-up:**
- **One identity per environment**: a user-assigned managed identity for staging and one for production, each with its own federated credential and its own role assignments (Container Apps contributor on the production resource group, not Owner on the subscription).
- **Checks on the production service connection** (Q35), because federation removes **secret leakage**, not **pipeline misuse**: anyone who can run a job with the connection gets the token.
- **Conversion tracked**: an inventory of every connection and its issuer, with a conversion date before peak 2027 and well before 1 July 2027.

> 🔗 **Deep dive:** federation itself (issuers, subjects, why a branch-wide subject is dangerous, the GitHub and AKS equivalents) is taught in [Security: workload identity federation](#sec-managed-identity/h-workload-identity-federation-trust-a-token-from-somewhere-else) and [Security Q31](#sec-interview-tier2/h-q31-what-is-workload-identity-federation-and-how-does-it-remove-secrets-from-github-actions-and-aks). The infrastructure side is in [Azure: Bicep vs Terraform](#az-iac).

**What great candidates add:**
- Put the federated credential on a **user-assigned managed identity** created in IaC: it can't have a secret added later.
- Inside the job, tasks such as `AzureCLI@2` sign in for you; if you need the token for your own tooling, the task can expose it for that step only (check the task docs) and it must never be logged.
- Converting a connection changes the subject and issuer Entra expects; do it per connection and test with a no-op deploy.

**Red flags:**
- "The secret is in a secret variable, so it's safe."
- One federated identity with rights to every environment.
- Not knowing the issuer retirement date when you own the pipelines.

**Interviewer follow-up:** *A job in a pull-request build uses the production connection. What stops it?*

**Answer:** Branch control and the Required template check on the production connection, plus approvals. A PR build runs from a non-main branch and from whatever YAML the PR contains; branch control fails it before the stage starts, and the Required template check fails if the YAML doesn't extend the approved template.

**Interviewer follow-up:** *What still needs a secret after federation?*

**Answer:** Things outside Entra: a third-party carrier API key, a signing key for a partner, a registry outside Azure that doesn't support OIDC. Those go in Key Vault, read with the pipeline's federated identity at run time, never stored in the pipeline.

---

### Q37. A regression passed 2,000 mocked unit tests. How do you write integration tests with `WebApplicationFactory` and Testcontainers that are fast and not flaky?

**Short answer:** Test the service **through HTTP** with `WebApplicationFactory<Program>`, against **real dependencies in containers** started by Testcontainers (SQL Server, Redis, and where possible a messaging emulator), with external HTTP partners replaced by a stub server or a fake handler. Start containers **once per test collection**, apply real migrations, reset data between tests, make every test own its data, and control time with `TimeProvider`. Run them in the pipeline on agents with Docker. They catch what mocks can't: SQL translation, migrations, serialisation, middleware order and DI lifetimes.

**Full answer:**

The regression: a change to the EF Core query behind `GET /parcels/{id}` used a C# method that EF Core couldn't translate, and in one branch it evaluated rows in memory. Every unit test mocked the repository, so all 2,000 passed. Yatin Shirodkar's answer wasn't "more unit tests"; it was a thin layer of **real** tests at the service boundary.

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
| Container start time | One set of containers per collection or assembly, not per test |
| Tests interfering | Each test creates its own parcel IDs; a reset step (for example a library that deletes in dependency order) between classes |
| Time-dependent logic | `TimeProvider` injected everywhere; `FakeTimeProvider` in tests |
| External partners | Stub handlers or a stub server; never call a real carrier from CI |
| Waiting for readiness | Testcontainers wait strategies, never `Thread.Sleep` |
| Flaky tests | Quarantine with an owner and a date, track the flake rate per test, fail the build on new flakes |

**Where they run.** Microsoft-hosted Ubuntu agents have Docker. ParcelPath's Managed DevOps Pools image includes Docker for the integration stage (check the current docs for container support on your pool images). Integration tests run in the **build stage** before the image is published; contract and smoke tests run **against staging** after deploy.

> **Watch out!** A SQL Server container isn't Azure SQL Database. It's close enough for query translation, migrations and most behaviour, but features and defaults can differ. Keep a small smoke suite against a real Azure SQL Database in staging.

> 🔗 **Deep dive:** the full ParcelPath test strategy (pyramid, xUnit v3, MSTest and Microsoft.Testing.Platform, contract tests, gates) is [Ch 10 · Testing and quality gates for .NET services](#net-testing). Testing messaging consumers is in [Messaging: schemas, testing and migration](#messaging-schemas).

**What great candidates add:**
- Integration tests also catch **DI lifetime** mistakes (a scoped `DbContext` captured by a singleton) if you enable scope validation in the test host, as Development does by default.
- Run the AOT services' tests against the published AOT build (Q33).
- Count SQL commands per endpoint in tests to stop N+1 coming back (Q23).

**Red flags:**
- An in-memory database provider standing in for SQL Server: it doesn't translate SQL at all.
- Tests that depend on order or on a shared "test parcel".
- Calling real partner sandboxes from every CI run.

**Interviewer follow-up:** *Why not EF Core's in-memory provider or SQLite?*

**Answer:** The in-memory provider runs LINQ in memory, so untranslatable queries pass. SQLite translates SQL, but a different dialect from SQL Server, with different types, collations and functions. The regression ParcelPath had was exactly a translation problem. A SQL Server container tests the real translation for the cost of a few seconds per collection.

**Interviewer follow-up:** *The integration stage takes 12 minutes. What do you do?*

**Answer:** Measure where the time goes. Usually: containers started per class (share them), migrations rerun per test (run once, reset data instead), and tests run serially (parallelise collections, each with its own database). Split the suite so pull requests run the fast, high-value tests, and the full suite runs on `main` before deploy.

---

### Q38. How do you ship EF Core migrations through the pipeline without breaking running replicas?

**Short answer:** Generate the migration as an **artefact at build time** (an idempotent SQL script or a migration bundle), review it, and apply it in a **dedicated pipeline step before the app rollout**, using the pipeline's federated identity with schema-change rights. Make every migration **backward compatible** with the version still running (expand, migrate, contract). Never call `Database.Migrate()` at start-up across many replicas.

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
| Idempotent SQL script | Reviewable SQL; DBA-friendly; run with `sqlcmd` or a SQL task | Long scripts need lock and timeout settings |
| Migration bundle | One executable; runs EF Core's logic; no SDK on the agent | Less visible SQL; review the generated script too |
| `Database.Migrate()` at start-up | Simple for a single instance | Many replicas race; a crash loop if it fails ([SA Q473](#sa-m10/h-q473-start-up-migrations-crash-loop-24-replicas)) |

**The compatibility rule.** During a rolling update, old and new replicas run together against the **same** schema. So a migration in release N must work with the code in release N−1. Renaming a column becomes: add the new column (expand), write both and backfill in batches, switch reads, then drop the old column in a **later** release (contract).

**ParcelPath's guardrails:**
- The migration step runs under the production service connection, so Q35's approvals cover schema changes too.
- A pipeline check fails the build if a migration drops or renames a column in the same release that stops using it.
- Large backfills run as a separate, throttled job, not inside the migration.

> 🔗 **Deep dive:** expand and contract, lock timeouts and throttled backfills are taught in [Databases: zero-downtime schema changes](#db-schema-migrations/h-expand-and-contract-the-four-phases). Don't re-teach them; show how the .NET pipeline applies them.

**What great candidates add:**
- Give the app's runtime identity **data** rights only, and the pipeline's migration identity **schema** rights. A compromised app can't drop tables.
- Test migrations in the integration suite (Q37) by applying them to an empty database **and** to a copy of the previous schema with data.
- Keep migrations small and frequent; a single migration that rewrites a 200-million-row table at peak is an incident.

**Red flags:**
- "The app migrates itself on start-up" for a multi-replica service.
- Destructive changes in the same release as the code change.
- No review of the generated SQL.

**Interviewer follow-up:** *A migration fails halfway in production. Now what?*

**Answer:** The app rollout hasn't started, because the migration step runs first and the stage stops on failure. Old replicas are still serving on the old schema. Check what applied (the migrations history table and the script's transaction boundaries), fix forward with a new migration or complete it manually under change control. Don't run "down" migrations blindly in production; most real rollbacks are forward fixes.

**Interviewer follow-up:** *Why not let each service team run migrations from their laptops with an approval?*

**Answer:** Because a laptop isn't reproducible, isn't audited and needs a human with standing production schema rights. The pipeline gives one recorded path, a reviewed artefact, approvals and a short-lived federated identity.

---

## Rapid-fire round

| Question | One-line answer |
|---|---|
| Starvation signature? | Thread count climbing slowly, queue length high, CPU low, p99 in steps. |
| Bandage for starvation? | Raise `MinThreads`; remove it once the code is async. |
| `ValueTask` rules? | Await once, never concurrently, never block before completion; else `.AsTask()`. |
| LOH threshold? | 85,000 bytes. |
| Default GC for ASP.NET Core? | Server GC; DATAS on by default since .NET 9. |
| Default GC heap hard limit in a container? | 75% of the memory limit. |
| N+1 fix? | Project with `Select`; avoid lazy loading. |
| Cartesian explosion fix? | Projection, or `AsSplitQuery()` (accept the consistency trade-off). |
| Optimistic concurrency on SQL Server? | `rowversion` token, catch `DbUpdateConcurrencyException`, reload or 409. |
| Standard resilience handler order? | Rate limiter, total timeout, retry, circuit breaker, attempt timeout. |
| Its default timeouts? | 30 s total, 10 s per attempt. |
| Its default retries? | 3, exponential, jitter, 2 s base delay, all methods (disable for unsafe ones). |
| Its breaker defaults? | 10% failure ratio, 100 minimum throughput, 30 s sampling, 5 s break. |
| Retry storm cure? | One retry owner, short timeouts, breaker, bulkhead, deadline, fallback. |
| HybridCache stampede scope? | One factory call per key **per instance**, not across replicas. |
| HybridCache size defaults? | 1 MB payload, 1,024-character key. |
| Azure SDK client lifetime? | Singleton per endpoint; one shared credential. |
| `DefaultAzureCredential` first credential? | Environment variables, so leftovers win. |
| `AZURE_TOKEN_CREDENTIALS`? | `prod`, `dev`, or one credential name (1.15.0+). |
| App Configuration default refresh interval? | 30 seconds, request-driven with the middleware. |
| `IOptions<T>` with dynamic config? | Never updates; use `IOptionsSnapshot` or `IOptionsMonitor`. |
| Chiseled images? | No shell or package manager, non-root; `-extra` for ICU. |
| Native AOT and MVC? | Not supported; minimal APIs and gRPC are. |
| Functions in-process end of support? | 10 November 2026. |
| .NET 11? | Released 10 November 2026, STS, supported to 14 November 2028; ParcelPath targets .NET 10 LTS. |
| Exclusive lock default? | `runLatest`. |
| Azure DevOps issuer for federated connections retires? | 1 July 2027; convert to the Entra issuer. |
| Integration tests against? | Real SQL Server in a container, not the in-memory provider. |
| Migrations at start-up? | No; a reviewed artefact applied by the pipeline first. |

## Where to go next

- [Tier 1](#net-interview-tier1): C#, async, ASP.NET Core and EF Core basics.
- [Tier 3](#net-interview-tier3): principal scenarios on .NET at scale.
- [Cheat sheet and .NET on Azure decision matrix](#net-cheatsheet) and [the ParcelPath story](#net-story).
- Chapters: [what's new in .NET 10 and C# 14](#net-modern-dotnet), [async, threads and memory](#net-async-memory), [ASP.NET Core](#net-aspnetcore), [EF Core 10](#net-efcore), [HttpClient, resilience and caching](#net-http-resilience), [Azure SDK and identity](#net-azure-sdk-identity), [containers and Native AOT](#net-hosting-aot), [Aspire](#net-aspire), [Azure DevOps pipelines](#net-azure-devops), [testing](#net-testing).
- Related tracks: [Security Tier 2](#sec-interview-tier2), [System Design Tier 2](#sd-interview-tier2), [Design Patterns: resilience](#dp-resilience), [Databases: schema migrations](#db-schema-migrations), [Kubernetes: AKS vs Container Apps](#k8s-aks-vs-aca), and the Solution Architect answers on [.NET runtime](#sa-m09), [web APIs and data access](#sa-m10) and [caching](#sa-m11).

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
