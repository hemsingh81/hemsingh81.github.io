---
title: Module 9 answers · .NET / C# Runtime, Memory & Concurrency Internals (Q401–Q450)
track: Solution Architect Interview Encyclopedia
date: 2026-12-10
summary: Full architectural answers to the Module 9 scenarios on thread pool starvation and sync-over-async, async correctness and cancellation, memory leaks and disposal, GC modes and container memory limits, Span and ArrayPool on hot paths, and Channel and hosted-service lifetimes, each with the root cause, the production fix, the trade-offs and a bar-raiser follow-up.
---

## In short

This page holds the full answers to Module 9 of the [Solution Architect Interview Encyclopedia](#sa-index-2). The questions cover what the .NET 10 runtime is really doing underneath an Azure service: thread pool starvation, sync-over-async and deadlocks; async correctness, cancellation and concurrency bugs; memory leaks, disposal and resource lifetime; GC modes, generations, the large and pinned object heaps and container memory limits; `Span<T>`, `Memory<T>` and `ArrayPool` on hot paths; and `Channel<T>`, `BackgroundService` and hosted-service lifetimes.

**All 50 answers are here: Q401–Q450.** The titles are also listed in [Index Part 2](#sa-index-2/h-module-9-net-c-runtime-memory-concurrency-internals-q401-q450). Earlier modules: [Module 1 answers](#sa-m01) (compute and serverless), [Module 2 answers](#sa-m02) (AKS and containers), [Module 3 answers](#sa-m03) (cloud networking and hybrid), [Module 4 answers](#sa-m04) (edge, load balancing and API gateways), [Module 5 answers](#sa-m05) (microservices and distributed patterns), [Module 6 answers](#sa-m06) (messaging and event streaming), [Module 7 answers](#sa-m07) (GenAI, LLMs and RAG) and [Module 8 answers](#sa-m08) (AI agents and Responsible AI).

Runtime behaviour, defaults and configuration names were checked against Microsoft Learn and official .NET documentation in December 2026, and the pages relied on are listed under Sources. Defaults change between .NET versions: anything that could not be confirmed is marked "check the current docs", and code snippets marked "shape only" show the idea rather than a tested API call. All companies and numbers in the scenarios are invented.

## How each answer is built

| Part | What you get |
|---|---|
| **Scenario** | The production situation, word for word from the index. |
| **1. Root cause / core challenge** | What is really happening, the hidden limit or coupling, and how to prove it with a metric, log or query. |
| **2. Production architectural fix** | Mitigate first, then the durable fix, then the guardrail, with the exact Azure settings and a short snippet where it helps. |
| **3. Key trade-offs** | What the fix costs and when you would choose differently. |
| **Follow-up** | The bar-raiser's next question, with a 2–3 sentence answer. |

> **Interview tip:** Answer out loud before you read. Spend 30 seconds on the root cause and how you would prove it, two minutes on the fix in order, and 30 seconds on trade-offs. Interviewers notice when you jump to a bigger SKU before naming the real limit.

## Thread pool starvation, sync-over-async and deadlocks (Q401–Q408)

### Q401. Sync-over-async starves the checkout thread pool

> **Scenario.** A global ticketing marketplace's .NET 10 checkout API on AKS calls an async pricing client with `.GetAwaiter().GetResult()`; at an on-sale burst, p99 climbs in steps from 180 ms to 40 s while CPU sits at 25%, and adding pods barely helps. What is the root cause, and what is the fix?

#### Architectural answer

**1. Root cause / core challenge**

This is thread pool starvation caused by sync-over-async. Each checkout request takes a pool thread and then parks it inside `GetResult()` while the pricing call is in flight. The pricing call does finish on the network, but the code that completes its task also needs a pool thread. Every thread is blocked waiting for that work, so it queues behind them.

The pool doesn't rescue you quickly:

- **It starts small.** By default the minimum is the processor count. In a container that is the CPU limit rounded up, so a pod with a 2-CPU limit starts with 2 threads.
- **Past the minimum it adds threads slowly.** Learn's starvation tutorial shows the count rising fast to 2–3 times the core count, then by 1–2 threads a second. The .NET 6+ blocking heuristic injects faster for task waits, but only for a set number of threads beyond the minimum. After that it adds a stepped delay, capped at `MaxDelayMs`, and slows further under memory pressure.
- **The p99 rises in steps.** Each step is one more round of queueing while the pool catches up. CPU stays at 25% because the threads are waiting, not working.

Adding pods barely helps. Each new pod has its own small pool, gets its share of the burst at once and starves the same way. A CPU-based HPA never fires at 25%, and probes served by the starved pool time out, pushing load onto fewer pods.

How to prove it:

- `dotnet-counters monitor` shows `dotnet.thread_pool.thread.count` climbing slowly, `dotnet.thread_pool.queue.length` high and `dotnet.thread_pool.work_item.count` low.
- `dotnet-stack report` shows hundreds of pool threads in `Task.GetResultCore` → `ManualResetEventSlim.Wait` under the pricing client.
- In Application Insights, the pricing dependency stays near its normal duration (say 120 ms, illustrative) while request duration hits 40 s. The time is spent queueing inside the process.

```mermaid
flowchart LR
  A["On-sale burst"] --> B["Request takes<br/>a pool thread"]
  B --> C["GetResult blocks<br/>the thread"]
  C --> D["Pricing reply needs a<br/>free pool thread"]
  D --> E["Work queue grows"]
  E --> F["Pool adds threads<br/>slowly past minimum"]
  F --> G["p99 climbs in steps<br/>CPU stays low"]
  F --> B
```

**2. Production architectural fix**

1. **Bandage today: raise the floor.** Set `System.Threading.ThreadPool.MinThreads` in runtimeconfig, or `DOTNET_ThreadPool_ForceMinWorkerThreads` in .NET 10, to the steady thread count measured under load (say 200, illustrative). Learn calls this a temporary workaround with costs: oversubscription, context switching, GC stack walking and memory.
2. **Shed load you can't serve.** Add the ASP.NET Core concurrency limiter with a short queue, so excess requests get a fast 503 instead of a 40-second hang.
3. **Durable fix: go async all the way.** Make the controller, the checkout service and the pricing call `async Task` and `await` every step. Learn's ASP.NET Core best practices say it plainly: don't call `Task.Wait` or `.Result`, and don't use `Task.Run` to hide a blocking call.
4. **Scale on the right signal.** Drive the HPA from request concurrency or queue length (KEDA or a custom metric), not CPU. Serve probes from a cheap endpoint.
5. **Guardrails.** Export the thread pool queue length through OpenTelemetry and alert when it stays above zero for a minute. Ban `.Result`, `.Wait()` and `GetAwaiter().GetResult()` with an analyser, for example VSTHRD002 from Microsoft.VisualStudio.Threading.Analyzers (shape only — check the current docs). Replay the on-sale curve in a load test before every sale.

```csharp
// Before: blocks a pool thread for every in-flight pricing call
var price = _pricing.QuoteAsync(basket, ct).GetAwaiter().GetResult();

// After: the thread goes back to the pool while pricing is in flight
public async Task<IResult> Checkout(Basket basket, CancellationToken ct)
{
    var price = await _pricing.QuoteAsync(basket, ct);
    return Results.Ok(await _orders.PlaceAsync(basket, price, ct));
}
```

**3. Key trade-offs**

- **MinThreads** buys time within an hour, but it hides the bug and costs memory and context switches. Remove it once the code is async.
- **Async all the way** touches every layer and interface that calls pricing. It is the only fix that lets one pod do its share of the work.
- **Load shedding** turns hangs into fast, honest errors, but someone must agree how much traffic to reject.

#### Follow-up question and quick answer

> **Follow-up:** Why didn't the .NET 6+ blocking heuristic save you?
>
> **Quick answer:** It only adds threads without delay up to a set factor of the processor count above the minimum. After that every new thread waits a growing delay, and the rate slows further under memory pressure. On a 2-CPU pod hit by thousands of concurrent requests, that ramp is far slower than the burst, so it makes starvation shorter but doesn't stop it.

> 🔗 **Go deeper:** [Load shedding and admission control](#sd-resilience/h-load-shedding-and-admission-control) · [The HPA: a controller with a formula](#k8s-autoscaling/h-the-hpa-a-controller-with-a-formula) · [Health checks: liveness vs readiness](#services-observability/h-step-9-health-checks-liveness-vs-readiness)

### Q402. Lazy token fetch stalls new App Service instances

> **Scenario.** A UK retail bank's App Service Premium v4 API scales from 4 to 16 instances, and each new instance serves 12 s p99 for 90 seconds because hundreds of first requests block on a synchronous token fetch behind a `Lazy`. Do you raise the thread pool minimum, add warm-up, or change the code, and why?

#### Architectural answer

**1. Root cause / core challenge**

A cold instance gets a wave of requests at once, and the code builds a queue out of them.

- **`Lazy<T>` serialises the first call.** The default mode, `ExecutionAndPublication`, uses a lock so that one thread runs the factory. Every other request thread blocks on that lock until it finishes.
- **The factory is sync-over-async.** It fetches a token synchronously from the managed identity endpoint. In resilient mode, `ManagedIdentityCredential` retries up to five times with backoff starting at 0.8 s, so one slow first fetch can take seconds.
- **The blocked threads starve the pool.** Hundreds of requests each hold a pool thread, and the new instance starts with a minimum equal to its core count. If the token call completes asynchronously underneath, its continuation needs a free thread too. The pool then grows slowly, as in [Q401](#sa-m09/h-q401-sync-over-async-starves-the-checkout-thread-pool), and that is the 90 seconds.
- **Traffic arrives before the app is ready.** App Service pings the health check path on scale-out. If that path doesn't touch the token, the instance looks ready while it is still cold.

There is a hidden second bug. When `Lazy<T>` has a factory in this mode, it **caches the exception**. One failed token fetch would break that instance until it restarts.

How to prove it:

- In Application Insights, chart p99 by `cloud_RoleInstance` against instance start time.
- Check the managed identity token dependency duration in each instance's first minute.
- A dump or `dotnet-stack` shows threads blocked in `Lazy` initialisation, with one thread inside `GetToken`.

**2. Production architectural fix**

Change the code. Add warm-up as well, because it is cheap. Raise the minimum only as a short bandage.

1. **Warm-up now.** Point Health check at `/health/ready` and return 200 only once the token cache holds a token. Health check pings this path on scale-out, so new instances get traffic only when warm. Also set the warm-up path (`WEBSITE_WARMUP_PATH` on Linux, `applicationInitialization` on Windows), as in [Q3](#sa-m01/h-q3-90-seconds-of-503s-under-automatic-scaling).
2. **Use the SDK's cache.** Create one `ManagedIdentityCredential` and register it with `UseCredential`. Learn says reusing the instance hits the MSAL token cache, and Azure Core clients refresh proactively from `RefreshOn`. Every call then awaits a cached token.
3. **For custom tokens, initialise asynchronously.** Use an `AsyncLazy` built on `Lazy<Task<T>>` that resets when the task faults, or a hosted service that fetches at start-up and refreshes in the background. The request path `await`s and never blocks.
4. **Guardrails.** Alert on first-minute p99 per instance. Run a scale-out test in staging that adds instances under load. Ban `.Result` and sync token calls with an analyser.

```csharp
// Shape only: an async-initialised token cache that never caches a failure
sealed class TokenCache(TokenCredential cred, string scope)
{
    Lazy<Task<AccessToken>> _t = new(() => Fetch(cred, scope));
    public async Task<string> GetAsync(CancellationToken ct)
    {
        var cur = _t;
        try { return (await cur.Value.WaitAsync(ct)).Token; }
        catch when (cur.Value.IsFaulted)
        {
            Interlocked.CompareExchange(ref _t, new(() => Fetch(cred, scope)), cur);
            throw;
        }
    }
    static Task<AccessToken> Fetch(TokenCredential c, string s) =>
        c.GetTokenAsync(new TokenRequestContext([s]), default).AsTask();
}
```

Refresh before expiry belongs in a background loop, or leave it to the Azure SDK clients.

**3. Key trade-offs**

| Option | What it fixes | Cost |
| --- | --- | --- |
| Raise MinThreads | Shortens starvation on every instance | Threads still queue on the `Lazy` lock. Oversubscription and memory. Hides the bug |
| Warm-up and readiness | No user traffic hits a cold instance | Slower time-to-traffic. A failing token endpoint stops scale-out |
| Async token cache | Removes the blocking entirely | Code change and tests in a regulated release cycle |

#### Follow-up question and quick answer

> **Follow-up:** What happens if the managed identity endpoint is failing when a new instance starts?
>
> **Quick answer:** Readiness stays false, so the instance takes no traffic, and the existing instances carry on with their cached tokens. Because the cache resets on fault, the next probe retries the fetch, which a plain `Lazy` with a factory would never do. Alert on readiness failures rather than letting scale-out fail silently.

> 🔗 **Go deeper:** [Q9. Health check evicting healthy instances](#sa-m01/h-q9-health-check-evicting-healthy-instances) · [Health checks: liveness vs readiness](#services-observability/h-step-9-health-checks-liveness-vs-readiness)

### Q403. One SDK that deadlocks on Framework and starves on Core

> **Scenario.** An insurer's shared claims SDK serves a new .NET 10 API and a legacy ASP.NET (.NET Framework 4.8) portal on App Service; after `.Result` was added inside a property getter, the legacy portal hangs every request while the .NET 10 API merely slows under load. Why do the symptoms differ, and what is the fix?

#### Architectural answer

**1. Root cause / core challenge**

It is the same bug in both apps: a getter that blocks on async I/O. The two hosts schedule the rest of the async method differently, so the bug shows up differently.

- **Legacy ASP.NET has a request `SynchronizationContext`.** An `await` inside the SDK captures that context and later tries to resume on it. The context lets only one piece of code run at a time, and the thread holding it is stuck in `.Result`, waiting for the very method that can't resume. Each waits for the other, so **every** request deadlocks, even at one user per minute.
- **ASP.NET Core has no `SynchronizationContext`.** The continuation runs on any pool thread, so each call completes. But each call blocks one pool thread for the whole I/O. Under load that becomes thread pool starvation, as in [Q401](#sa-m09/h-q401-sync-over-async-starves-the-checkout-thread-pool), so the API slows down instead of hanging.

A property getter makes it worse. Callers, serialisers and debuggers read properties casually, so the blocking call runs in places nobody expects.

How to prove it:

- **Portal:** take a memory dump from App Service diagnostics and open it in Visual Studio. Parallel Stacks shows every request thread in `Task.Wait` under the getter, with no thread doing I/O.
- **API:** `dotnet-counters` shows the thread count climbing and the queue length growing under load.
- **Timing:** the hang starts with the deployment of the new SDK version on both apps.

**2. Production architectural fix**

1. **Contain.** Pin the portal and the API to the previous SDK version and redeploy. That needs no code change.
2. **Fix the SDK's contract.** Properties must never do I/O. Replace the getter with `Task<ClaimSummary> GetSummaryAsync(CancellationToken ct)`, or load the value in an async factory and expose it as plain data.
3. **Make library awaits context-free.** Add `ConfigureAwait(false)` to every `await` inside the SDK. The ConfigureAwait FAQ gives this as the rule for general-purpose library code. It stops SDK continuations from queueing back to the portal's request context. It is hygiene, not a licence to block.
4. **Offer sync APIs only if they are truly sync.** If the portal needs a synchronous method, implement it with synchronous I/O all the way down. Otherwise don't offer one. Never wrap the async path in `.Result` inside the library.
5. **Move the portal's callers to async.** MVC 5 and Web API 2 support `async Task<ActionResult>` actions, so convert the controllers that use the SDK. Where a boundary can't change yet, use one documented bridge: `Task.Run(() => sdk.GetSummaryAsync(ct)).GetAwaiter().GetResult()` escapes the context. It still costs a blocked thread, so treat it as temporary.
6. **Guardrails.**
   - Multi-target the SDK for `net48` and `net10.0`.
   - Add a CI test that runs SDK calls under a single-threaded test `SynchronizationContext` with a timeout, so a context-capturing await fails the build.
   - Add an analyser rule against `.Result` and `.Wait()` (shape only — check the current docs).

```csharp
// Before: I/O hidden in a getter, sync-over-async
public ClaimSummary Summary => _client.GetSummaryAsync(_id).Result;

// After: an explicit async API with context-free awaits
public async Task<ClaimSummary> GetSummaryAsync(CancellationToken ct = default)
{
    var dto = await _client.GetSummaryAsync(_id, ct).ConfigureAwait(false);
    return Map(dto);
}
```

**3. Key trade-offs**

- **A breaking API change** forces both consumers to change, so ship it as a new major version with the old getter marked `[Obsolete]`, never silently.
- **`ConfigureAwait(false)` everywhere** adds noise and is easy to miss once. The CI context test catches what review misses.
- **The `Task.Run` bridge** unblocks the portal quickly, but it doubles the threads per call. Keep it off hot paths and give it a removal date.
- **A dual sync and async API** doubles the code to test. If the portal is retiring soon, offer async only and accept the controller changes.

#### Follow-up question and quick answer

> **Follow-up:** Why not just add `ConfigureAwait(false)` inside the SDK and keep the getter?
>
> **Quick answer:** It only prevents the deadlock if every `await` down the chain uses it, including in third-party code. The FAQ says it guarantees no queueing back to the context, not that code never runs there. Even then, the thread blocked in `.Result` stays blocked, so the .NET 10 API still starves under load. The fix is not blocking.

> 🔗 **Go deeper:** [Pattern: Timeout](#dp-resilience/h-pattern-timeout)

### Q404. Inline TaskCompletionSource continuations freeze the feed

> **Scenario.** A retail FX app's pricing service bridges a callback-based market-data feed to async code with `TaskCompletionSource`; under load the feed thread sometimes freezes for minutes, because awaiting code resumes inline on it and waits for a lock that thread already holds. What is the root cause, and which option and design rule fix it?

#### Architectural answer

**1. Root cause / core challenge**

By default, a `TaskCompletionSource` can run its awaiting continuations **synchronously, on the thread that completes it**. Here that thread is the feed's callback thread. It also completes the task while holding the order-book lock, a `SemaphoreSlim(1)`. So the feed thread:

1. takes the book lock;
2. calls `tcs.SetResult(tick)`;
3. runs the awaiting pricing code inline, which reaches a synchronous `_bookLock.Wait()`;
4. waits forever for a permit it already holds. `SemaphoreSlim` has no owner and is not re-entrant. A `lock` would have re-entered silently and corrupted the book's invariants instead.

The freeze happens only "sometimes" because inline execution needs the awaiter to be registered before completion, which happens more often under load. It lasts "minutes" because the wait has a long timeout, or a watchdog eventually restarts the feed. During that time no ticks arrive, so customers are quoted stale FX prices.

How to prove it:

- Run `dotnet-stack report`, or take a dump, during a freeze. The feed thread's stack reads: vendor callback → `TrySetResult` → `Task.RunContinuations` → `AsyncStateMachineBox.MoveNext` → `PricingService.Reprice` → `SemaphoreSlim.Wait`. That one stack proves it.
- Plot the gap between ticks: it spikes in step with the freezes.

```mermaid
sequenceDiagram
  participant F as Feed thread
  participant L as Book lock
  participant P as Pricing continuation
  F->>L: acquire
  F->>P: SetResult runs the continuation inline
  P->>L: Wait for the lock
  Note over F,L: The feed thread is waiting for itself
  L--xP: never released, no ticks flow
```

**2. Production architectural fix**

1. **Use the option.** Create every bridging TCS with `TaskCreationOptions.RunContinuationsAsynchronously`, available since .NET Framework 4.6. Continuations then go to the thread pool, and `SetResult` returns at once. The ASP.NET Core async guidance says to always do this.
2. **Adopt the design rule: never complete, signal or call out while holding a lock.** Under the lock, decide *what* to complete and copy it out. Release the lock, then call `TrySetResult`. The same applies to raising events and invoking callbacks.
3. **Decouple the feed thread entirely.** The callback should only enqueue. Write ticks to a bounded `Channel<T>` with a drop-oldest policy, because a stale tick is worthless, and let an async consumer reprice. The feed thread then never runs your code (shape only — check the current docs).
4. **Remove sync waits from async paths.** Swap `_bookLock.Wait()` for `await _bookLock.WaitAsync(ct)` with a timeout, and never hold the lock across an `await` that might call back.
5. **Guardrails.**
   - Ban the TCS constructors that take no options, using BannedApiAnalyzers.
   - Alert on the tick gap, for example more than 2 s during market hours (illustrative).
   - Add a stress test that completes from inside the lock and asserts no deadlock.

```csharp
private readonly TaskCompletionSource<Tick> _next =
    new(TaskCreationOptions.RunContinuationsAsynchronously);

void OnFeedTick(Tick tick)               // runs on the vendor's feed thread
{
    TaskCompletionSource<Tick>[] toComplete;
    lock (_gate)                          // only bookkeeping under the lock
    {
        toComplete = _waiters.ToArray();
        _waiters.Clear();
    }
    foreach (var w in toComplete)         // complete outside the lock
        w.TrySetResult(tick);
}
```

**3. Key trade-offs**

- **An extra hop.** Async continuations add a thread pool hop per completion. The cost is tiny next to a frozen feed, but it shows up in microbenchmarks.
- **Ordering.** Continuations dispatched to the pool can run out of order. If pricing needs tick order, use a single-reader channel rather than many TCS waiters.
- **Dropped ticks.** Drop-oldest discards stale ticks under pressure. That suits prices, but it is wrong for trade confirmations, which need a bounded wait-mode channel and backpressure.
- **Lock discipline** is a team rule that one future edit can break. That is why the analyser ban and the stress test matter.

#### Follow-up question and quick answer

> **Follow-up:** Wouldn't `ConfigureAwait(false)` on the awaiting side fix it?
>
> **Quick answer:** No. With no `SynchronizationContext` there is nothing to avoid, and the continuation can still run inline on whichever thread completes the task. Only the producer can force asynchronous continuations, by creating the TCS with `RunContinuationsAsynchronously`. Fix it where the task is created.

> 🔗 **Go deeper:** [Backpressure](#sd-resilience/h-backpressure)

### Q405. SemaphoreSlim permits leaked by a cancellation path

> **Scenario.** A clinic-scheduling SaaS throttles calls to a partner booking API with a `SemaphoreSlim` of 20; over about six days its capacity silently shrinks until every booking waits forever, and only a pod restart clears it. A cancellation path skips the release. How do you find it, fix it and make the pattern safe by construction?

#### Architectural answer

**1. Root cause / core challenge**

A `SemaphoreSlim` is a counter, not a lock with an owner. `Release()` must be called exactly once for each successful acquire, and nothing enforces it. The code acquires and then calls the partner. On the happy path it releases at the end, but an `OperationCanceledException` skips that line. The cancellation can come from a client disconnect, an `HttpClient` timeout or a cancelled request token, landing after the acquire and during the partner call. Each time it does, one permit is lost for good.

Twenty permits over about six days is roughly 3.3 leaks a day per pod. That is a rare path, typically hit only when the partner is slow enough that callers give up. When `CurrentCount` reaches 0, every `WaitAsync()` with no timeout queues forever. A restart creates a fresh semaphore, which is why only a restart clears it.

The opposite bug is just as common. Putting `WaitAsync(ct)` *inside* the `try` means a cancellation before the acquire still runs `Release()` in `finally`. That silently adds permits beyond 20 and overloads the partner.

**2. Production architectural fix**

**Find it.**

1. **Expose the counter.** Publish `20 - CurrentCount` as an `ObservableGauge` (permits in use), per pod. Compare it with actual in-flight partner calls from dependency telemetry. Permits in use with zero calls in flight is the leak, and its slope gives the leak rate.
2. **Correlate.** Count `OperationCanceledException` at the partner call site per day. It should match the leak rate.
3. **Confirm in a dump.** `dotnet-dump analyze` shows the semaphore's count at 0 with a long list of async waiters, and no thread "holding" it. A semaphore has no owner to blame, so the fix comes from code search: every `WaitAsync` not immediately followed by `try { … } finally { Release(); }`.

**Fix it.**

4. **Stop-gap.** Use a timeout overload, so callers fail fast with a retryable 503 instead of waiting forever. Alert when available permits stay below 5 for 10 minutes (illustrative). Schedule rolling restarts until the fix ships.
5. **The correct shape.** Acquire *before* `try`, release in `finally`. A cancelled acquire throws before the `try`, so it never releases a permit it didn't get.

**Make it safe by construction.**

6. **Use a lease, not a counter.** `System.Threading.RateLimiting.ConcurrencyLimiter` (`PermitLimit = 20`, `QueueLimit`, `QueueProcessingOrder`) returns a `RateLimitLease`. You check `IsAcquired`, and `using` disposes it, which returns the permit on every path. `GetStatistics()` gives `CurrentAvailablePermits` and `CurrentQueuedCount` for metrics. Better still, put `AddConcurrencyLimiter` in the partner's resilience pipeline (Microsoft.Extensions.Resilience, built on Polly) with a timeout in front. Then no handler code touches permits at all.
7. **Guardrails.** Ban raw `SemaphoreSlim` for throttling with BannedApiAnalyzers. Add a test that cancels at every await point and asserts available permits return to 20.

```csharp
// Shape only: check the current docs
var limiter = new ConcurrencyLimiter(new ConcurrencyLimiterOptions
{
    PermitLimit = 20, QueueLimit = 200,
    QueueProcessingOrder = QueueProcessingOrder.OldestFirst
});

public async Task<Booking> BookAsync(Slot slot, CancellationToken ct)
{
    using RateLimitLease lease = await limiter.AcquireAsync(1, ct);
    if (!lease.IsAcquired) throw new PartnerBusyException(); // maps to 503
    return await _partner.BookAsync(slot, ct);   // lease returns on every path
}
```

**3. Key trade-offs**

- **Fail-fast timeouts** turn silent hangs into visible 503s. The booking UI must retry or tell the clinic to try again, which is a product decision.
- **A bounded queue** caps memory and wait time, but rejects work during partner slowness.
- **Per-pod limits** are not a global limit. Twenty per pod across 6 pods is 120 concurrent calls. If the partner's contract is 20 in total, you need a shared limiter (for example in API Management or Redis), which adds latency and a dependency.
- **Library limiters** cost a package and a new way of working, but they remove a whole class of hand-written bugs.

#### Follow-up question and quick answer

> **Follow-up:** Why not set a maximum count on the semaphore so over-release throws?
>
> **Quick answer:** `new SemaphoreSlim(20, 20)` does turn the *over*-release bug into a `SemaphoreFullException`, and that is worth doing. It does nothing for this leak, which is a missing release. Only `finally` or a disposable lease guarantees the release, and only the in-use metric shows you a leak before users do.

> 🔗 **Go deeper:** [Q241. Bulkheads between PDF exports and dashboards](#sa-m05/h-q241-bulkheads-between-pdf-exports-and-dashboards) · [Pattern: Bulkhead](#dp-resilience/h-pattern-bulkhead) · [Bulkheads: isolate the blast radius](#sd-resilience/h-bulkheads-isolate-the-blast-radius)

### Q406. Nested inventory update deadlocks a SemaphoreSlim

> **Scenario.** A gaming studio replaced `lock` with a `SemaphoreSlim` of 1 so its player-inventory service could await inside the critical section; now about one request in 50,000 hangs forever, always when a reward grant triggers a nested update to the same player's inventory. What is the root cause, and how do you redesign the locking?

#### Architectural answer

**1. Root cause / core challenge**

The two primitives differ in one property that the change ignored: **re-entrancy**.

- **`lock` is re-entrant.** Learn says the thread that holds the lock "can acquire and release the lock multiple times". So the old nested reward update went straight through on the same thread.
- **`SemaphoreSlim` has no owner.** Learn says it "doesn't enforce thread or task identity" on `Wait`, `WaitAsync` or `Release`. A count of 1 is just a counter. When the outer update holds the permit and awaits a reward handler that calls `WaitAsync` for the same player, the inner call waits for a release that only the outer call can make, and the outer call is waiting for the inner one. That is a self-deadlock, with no timeout, so it hangs forever.

It is rare because it needs a reward grant that fires inside the critical section *and* targets the same player.

Re-entrancy also hid a second bug. Under `lock`, the nested update wrote in the middle of the outer read-modify-write, and the outer update then saved its stale copy, which could silently lose the reward.

To prove it:

- Take a dump of a hung pod and run `dotnet-dump analyze` with `dumpasync`. You will see two state machines for the same player ID: one suspended on the reward handler, one suspended on `SemaphoreSlim.WaitAsync`.
- In traces, every hung request has a reward span nested inside an inventory span for the same player.

```mermaid
sequenceDiagram
  participant U as Inventory update
  participant L as Player lock count 1
  participant G as Reward handler
  U->>L: WaitAsync, count goes 1 to 0
  U->>U: add item, player levels up
  U->>G: raise reward and await it
  G->>L: WaitAsync for the same player
  Note over U,G: G waits for a release that only U can make, and U waits for G
```

**2. Production architectural fix**

1. **Stop the infinite hang.** Use `WaitAsync(TimeSpan, CancellationToken)`, which returns `false` on timeout. On `false`, fail the request with a retryable error, log the player ID and call path, and alert. Never enter the section without the permit.
2. **Take the lock once, at the top.** Split each operation into a public method that acquires the lock and an internal `...Locked` method that assumes the lock is held. A reward grant inside the section calls the `Locked` variant, so all changes land in one read-modify-write. Better still, make rewards **data**: the update returns a list of deltas, applies them together and commits once.
3. **Or move side effects after the commit.** If the reward must run its own workflow, publish a "level reached" event after the release, using an outbox if it must not be lost. The nested call disappears.
4. **For high-contention players, use a per-key actor.** Shard players across N single-reader `Channel<T>` loops by a hash of the player ID, so each shard handles one message at a time without a lock. A handler may *enqueue* a follow-up for the same player but must never *await* it, or you rebuild the deadlock.
5. **Fix the cross-pod hole as well.** An in-process semaphore serialises only one pod. With several replicas, two pods can update the same player at once. Make the store the real guard with optimistic concurrency, such as a Cosmos DB ETag or a SQL `rowversion`, and retry on conflict.
6. **Add guardrails.** Test a level-up reward granted during an update, and track lock wait time per operation.

```csharp
// Shape only: one permit per player, taken once, never re-entered
public async Task ApplyAsync(Guid player, Change c, CancellationToken ct)
{
    var gate = _gates.GetOrAdd(player, _ => new SemaphoreSlim(1, 1));
    if (!await gate.WaitAsync(TimeSpan.FromSeconds(5), ct))
        throw new LockTimeoutException(player);   // alert, never proceed
    try
    {
        var inv = await _store.LoadAsync(player, ct);
        var deltas = ApplyLocked(inv, c);          // rewards return deltas, no re-lock
        await _store.SaveAsync(inv, deltas, inv.ETag, ct);   // optimistic check too
    }
    finally { gate.Release(); }
}
```

**3. Key trade-offs**

- **Lock once with internal methods** is the smallest change, but every new code path must respect the `Locked` naming convention.
- **Rewards after commit** make the reward eventually consistent. The player may see the item a moment before the reward.
- **Actors per shard** remove locks and order work per player, but a slow message blocks its whole shard.
- **Optimistic concurrency** works across pods, but hot players can retry repeatedly. Keep the in-process gate to reduce conflicts, not to guarantee correctness.

#### Follow-up question and quick answer

> **Follow-up:** Why not build a re-entrant async lock that tracks its owner in an `AsyncLocal`?
>
> **Quick answer:** `AsyncLocal` values flow into every child task, so two concurrent children forked inside the section both look like the owner and enter together, breaking mutual exclusion. Re-entrancy would also bring back the hidden lost-update bug. Fix the call structure instead.

> 🔗 **Go deeper:** [Optimistic concurrency with ETags: no lost updates](#sd-consistency/h-optimistic-concurrency-with-etags-no-lost-updates) · [Why a key gives you ordering](#messaging-delivery/h-why-a-key-gives-you-ordering)

### Q407. Task.Run and 2,000 threads for a sync MES port

> **Scenario.** A manufacturer is porting a 400,000-line synchronous .NET Framework MES integration layer to .NET 10 on Container Apps, and the team proposes wrapping calls in `Task.Run` and raising the thread pool minimum to 2,000 instead of going async all the way. Which path do you choose, and how do you sequence the migration?

#### Architectural answer

**1. Root cause / core challenge**

The proposal treats a symptom. `Task.Run` around a blocking call does not remove the block. It moves it to another thread pool thread. Learn's ASP.NET Core guidance is blunt: don't call `Task.Run` and immediately await it, and don't use it to make a synchronous API asynchronous, because "Even if the scheduled code would block a thread, `Task.Run` does not prevent that."

A minimum of 2,000 threads hides starvation by paying for it up front:

- **Memory.** Each thread has a stack. Learn gives the default stack size as 1.5 MB on Windows and 8 MB on Linux. Most of that is reserved address space, not resident memory, but committed stack pages and per-thread runtime state add up. Measure it against the replica's memory limit.
- **CPU.** Thousands of runnable threads mean context switching, and every GC must suspend them and scan their stacks.
- **Load on downstream systems.** 2,000 blocked threads can mean 2,000 concurrent calls to the ERP, database or historian. Those systems are usually the real bottleneck.
- **Lost signal.** Learn notes that a thread count that settles above about three times the core count "usually indicates the application code is blocking". With 2,000 threads pre-created, you lose that alarm.

The real goal is **bounded concurrency at the edge, with async I/O where the waiting happens**.

To prove where the time goes:

- In `dotnet-counters`, check `dotnet.thread_pool.thread.count` and `dotnet.thread_pool.queue.length` under a production-like load.
- On .NET 9 and later, collect a `dotnet-trace` with `--clrevents waithandle`. The WaitHandleWait events rank the exact sync-over-async and lock sites that block.

**2. Production architectural fix**

Choose async, but sequence it so the port ships first.

1. **Port without changing behaviour.** Move to .NET 10 with the code still synchronous. Accept a *bounded* `System.Threading.ThreadPool.MinThreads` as a temporary crutch, sized by Little's law rather than by guesswork. Illustrative: 150 messages/s × 0.8 s of blocking ≈ 120 threads per replica, not 2,000.
2. **Cap concurrency at the entry point.** Set the Service Bus processor's maximum concurrent calls, or put a rate limiter in front of the HTTP endpoints, to match that thread budget. Scale **out** with replicas on queue length, not **up** with threads.
3. **Build the backlog from data.** Rank the WaitHandleWait stacks by count × duration. The top 20 sites are usually a handful of I/O edges: ADO.NET, HTTP or SOAP clients, file shares and PLC gateways.
4. **Strangle by call path, from the leaf up.** For each hot path, make the I/O leaf async, then every caller up to the entry point, and pass a `CancellationToken` all the way. Keep the old synchronous path alongside it for callers you have not converted yet. Never bridge the two with `.Result` in the middle, because a half-async path is worse than either. Switch traffic per path with a feature flag.
5. **Ratchet with analysers.** Turn on CA1849 (it flags `.Wait()`, `.Result` and `GetAwaiter().GetResult()` inside async methods, and is off by default) and CA2016 (forward the token) as errors in converted projects. Fail the build if the count of blocking calls rises.
6. **Lower the crutch.** As each path converts, reduce `MinThreads` back towards the default. Alert when the thread count stays above about three times the core count.

The crutch goes in `runtimeconfig.template.json` as a measured, temporary value, with a ticket to remove it:

```json
{ "configProperties": { "System.Threading.ThreadPool.MinThreads": 120 } }
```

**3. Key trade-offs**

| Path | Gain | Cost |
| --- | --- | --- |
| `Task.Run` and 2,000 threads | No code change | Memory and context switching, overloads downstream systems, hides starvation, still blocks |
| Bounded min threads with capped concurrency | Ships the port quickly and predictably | More replicas, so it costs more while code stays sync |
| Async by call path | Few threads, scales with I/O wait, cancellable | Long refactor, two code paths for a while, needs review discipline |

Staying synchronous is acceptable for low-volume paths, such as nightly batch jobs, if concurrency is capped. Convert only where blocking time dominates.

#### Follow-up question and quick answer

> **Follow-up:** The thread pool already injects threads faster for blocking Task waits since .NET 6. Why not let it cope?
>
> **Quick answer:** Faster injection shortens starvation but doesn't remove it. Learn still describes a slow climb with low CPU, and the climb restarts after every scale-out or restart. You keep paying memory and context switching for threads that only wait. Async removes the waiting threads, and injection becomes a safety net instead of the design.

> 🔗 **Go deeper:** [Little's Law: the most useful equation you'll ever learn](#services-scale/h-little-s-law-the-most-useful-equation-you-ll-ever-learn) · [Q235. Stalled strangler at 70 percent](#sa-m05/h-q235-stalled-strangler-at-70-percent)

### Q408. ReDoS on benefit reference number validation

> **Scenario.** A public-sector benefits portal validates reference numbers with hand-written backtracking regular expressions; a penetration tester submits 40 crafted strings and saturates the thread pool for 10 minutes, taking all 12 instances offline. What is the vulnerability, and which .NET regex options and design controls close it?

#### Architectural answer

**1. Root cause / core challenge**

This is **ReDoS**: regular-expression denial of service through catastrophic backtracking.

A pattern such as `^([A-Z0-9]+-?)+$` has a nested quantifier with an optional separator. For an input like `AAAA…A!`, the engine can split the run of letters between the inner and outer loops in exponentially many ways, and it tries every split before it concludes there is no match. Learn warns that a near-matching input can make a regex appear to stop responding "over the course of hours or even days".

Three defaults turned this into an outage:

- **No timeout.** The default match timeout is `Regex.InfiniteMatchTimeout`, so a match never gives up.
- **The match is CPU-bound and synchronous on a request thread.** Each crafted request pins a core. Forty strings across 12 instances is about three or four per instance, enough to saturate a small instance's cores. The thread pool then adds threads, which only compete for the same cores. Health probes time out and the instances are pulled.
- **No length limit.** The cost grows with input length, and nothing bounded it.

To prove it:

- In `dotnet-counters`, CPU is near 100%, `dotnet.thread_pool.queue.length` climbs, and throughput collapses.
- A `dotnet-stack report` shows threads deep inside `System.Text.RegularExpressions` frames called from the validator.
- Replay one crafted string in a unit test with a stopwatch. Adding characters should roughly double the time.

**2. Production architectural fix**

1. **Contain at the edge now.** Add a WAF rate-limit rule per client IP on the validation endpoints, and reject reference-number fields longer than the real format allows. This buys time but doesn't fix anything, because one request can still burn a core.
2. **Bound the input in code.** A reference number is short and fixed-format. Check the length before any regex runs (for example, reject more than 16 characters), which bounds the worst case absolutely.
3. **Rewrite the pattern to be unambiguous.** Use something like `^[A-Z]{2}\d{6}[A-D]$`, with no nested quantifiers and no overlapping alternatives. For a fixed format, a few lines of span-based parsing are faster still and can't backtrack at all.
4. **Use `RegexOptions.NonBacktracking` for anything else that sees untrusted input.** It was introduced in .NET 7 and "guarantees linear-time processing in the length of the input". It has limits: it doesn't support atomic groups, backreferences, balancing groups, conditionals, lookarounds or `\G`, and it can't be combined with `RightToLeft` or `ECMAScript`. It also reports only the last capture of a group inside a loop.
5. **Set timeouts everywhere.** Pass a timeout on each `Regex` (for example, 100 ms), and set a process-wide default at start-up with `AppDomain.CurrentDomain.SetData("REGEX_DEFAULT_MATCH_TIMEOUT", …)` before any regex is created. Treat `RegexMatchTimeoutException` as invalid input (HTTP 400) and count it as a security signal.
6. **Generate the regex at compile time.** `[GeneratedRegex]` (.NET 7+) is the recommended default and shows you the generated matching code. Learn notes the generator can't emit a custom engine for `NonBacktracking` and falls back to a cached `Regex` instance. That still works, but you don't get generated code for that pattern.
7. **Add guardrails.** Run a CI test that feeds every pattern adversarial near-matches under a time budget. Ban `new Regex(userInput)`: Learn is explicit that neither timeouts nor `NonBacktracking` protect you against untrusted *patterns*.

```csharp
// Shape only: check the GeneratedRegex timeout overload in current docs
public static partial class RefNo
{
    [GeneratedRegex(@"^[A-Z]{2}\d{6}[A-D]$", RegexOptions.None, matchTimeoutMilliseconds: 100)]
    private static partial Regex Format();

    public static bool IsValid(string? s) =>
        s is { Length: 9 } && Format().IsMatch(s);   // length check first
}
```

**3. Key trade-offs**

- **`NonBacktracking`** gives a linear-time guarantee but drops lookarounds and backreferences, and its performance differs from the backtracking engines, so benchmark it. Use it on untrusted input, not as a blanket default.
- **Timeouts** turn a hang into an error, but a very short timeout can reject valid input under CPU pressure. Size it from measured p99 match times.
- **Hand parsing** is fastest and can't backtrack, but every format change becomes a code change.
- **WAF rules** reduce load but can't see backtracking cost, and they can block legitimate users who share an office IP address.

#### Follow-up question and quick answer

> **Follow-up:** Would `RegexOptions.Compiled` or the source generator alone have saved you?
>
> **Quick answer:** No. Both run the same backtracking algorithm faster, so the cost is still exponential. Only an unambiguous pattern, `NonBacktracking`, a length limit or a timeout changes the worst case.

> 🔗 **Go deeper:** [11. Rate limiting, resource consumption and business flows](#sec-owasp-web-api/h-11-rate-limiting-resource-consumption-and-business-flows) · [Edge: Front Door WAF rate-limit rule](#sd-resilience/h-edge-front-door-waf-rate-limit-rule) · [Q199. Oversized nested JSON bodies under the rate limit](#sa-m04/h-q199-oversized-nested-json-bodies-under-the-rate-limit)

## Async correctness, cancellation and concurrency bugs (Q409–Q418)

### Q409. Flowing cancellation through a supplier fan-out

> **Scenario.** A travel metasearch API fans out to six supplier calls per search; users abandon about 40% of searches after 3 s, but the service runs every abandoned call to completion and spends half its peak capacity on answers nobody reads. How do you flow cancellation end to end, and where must you deliberately not cancel?

#### Architectural answer

**1. Root cause / core challenge**

Cancellation in .NET is cooperative. Learn says each listener "is responsible for noticing the request and responding to it". Here nobody listens:

- ASP.NET Core exposes `HttpContext.RequestAborted`, which "notifies when the connection underlying this request is aborted". But the supplier client takes no token, or receives `CancellationToken.None`, so each `HttpClient` call runs until the supplier answers or `HttpClient.Timeout` fires (100 s by default).
- **Abandonment may never reach the API.** Learn doesn't document that Azure Front Door or Application Gateway forward a browser's disconnect to the origin. Their connections to the origin are separate and often reused. Assume `RequestAborted` will *not* fire when a user closes a tab or starts a new search, and test what your edge actually does.

Why does 40% of searches cost half the capacity? Capacity follows Little's law: concurrent calls = rate × duration. Abandoned searches are, by definition, the slow ones, so they hold a far larger share of call-seconds than their share of searches.

To prove it:

- In Application Insights, compare supplier dependency calls that complete after the parent request ended against all supplier calls.
- At the edge, count client closes. Front Door's access log records a client-closed connection as `HttpStatusCode` 499.
- Watch the `System.Net.Http` `current-requests` counter stay high after user traffic drops.

**2. Production architectural fix**

1. **Use one token tree per search.** The root is the request token. Minimal API handlers get it by declaring a `CancellationToken` parameter, which binds to `RequestAborted`. Add an overall deadline with the request timeouts middleware: `WithRequestTimeout` cancels `RequestAborted` when it fires, but it doesn't abort the request by itself, so your code must observe the token.
2. **Give each supplier a linked source with its own budget.** Use `CreateLinkedTokenSource(requestToken)` with `CancelAfter`, pass the token into every `SendAsync` and every body read, and dispose the source.
3. **Add an explicit cancel signal, because the edge may hide disconnects.** Give each search an ID. When the client starts a new search or leaves the page, it sends a cancel, or the new search supersedes the old one. The API keeps a registry of search ID → source. With several replicas, broadcast cancels through Redis pub/sub or keep each search on one replica.
4. **Return partial results.** Stream offers as they arrive (server-sent events or `IAsyncEnumerable<T>`) and close at the deadline with whatever suppliers have answered. A cancelled supplier is a normal outcome, not an error. Log it at information level and record it as a metric.
5. **Decide deliberately where *not* to cancel:**
   - **Side effects.** A price-lock, hold or booking call must not be tied to the request token. Cancelling mid-flight leaves an unknown outcome at the supplier. Run it with its own timeout and its own token, then confirm or compensate.
   - **Shared work.** If identical searches are coalesced into one supplier call, one user leaving must not cancel it for the others. Reference-count the waiters.
   - **Valuable late answers.** For hot routes, let a nearly finished call complete in the background under a short, separate budget and write it to the cache. Bound this, or you rebuild the original problem.
6. **Add guardrails.** Turn on CA2016 (forward the token). Load-test with 40% of connections closed at 3 s and assert that supplier calls drop.

```mermaid
flowchart TD
  C["Browser or app"] --> FD["Azure Front Door"]
  FD --> API["Search API<br/>RequestAborted token"]
  X["Cancel by search ID"] --> API
  API --> D["Search deadline<br/>request timeout policy"]
  D --> S1["Supplier A<br/>linked token, own budget"]
  D --> S2["Suppliers B to F<br/>linked token each"]
  S1 --> R["Stream partial results"]
  S2 --> R
  API --> H["Hold or booking call<br/>own token, not the request token"]
  API --> K["Cache fill for hot routes<br/>detached, short budget"]
```

*Read-only fan-out inherits the search's cancellation. Side effects and shared work deliberately don't.*

**3. Key trade-offs**

- **Explicit cancel messages** add a client contract and a registry, but they are the only reliable signal behind proxies that pool their connections to the origin.
- **Cancelling in-flight HTTP calls** can close connections and cost new TLS handshakes. Watch the connection churn that follows.
- **Per-supplier budgets** cut tail latency but drop slow suppliers' offers, which can hurt conversion. Tune the budgets per supplier from measured latency.
- **Background cache fills** recover some value but need a hard cap.

#### Follow-up question and quick answer

> **Follow-up:** How do you prove in production that cancellation really propagates?
>
> **Quick answer:** Count supplier calls cancelled per abandoned search, which should approach six, and check that outbound `current-requests` drops within a second of a burst of cancels. Then run a chaos test that kills client connections and asserts on both.

> 🔗 **Go deeper:** [Timeouts and deadline propagation](#sd-resilience/h-timeouts-and-deadline-propagation) · [Q232. Mobile BFF fan-out with deadlines and partial responses](#sa-m05/h-q232-mobile-bff-fan-out-with-deadlines-and-partial-responses) · [9. Graceful degradation: bend, don't break](#services-scale/h-9-graceful-degradation-bend-don-t-break)

### Q410. WhenAny timeouts that never cancel the call

> **Scenario.** An open-banking aggregator enforces a 2 s budget per partner with `Task.WhenAny(call, Task.Delay(2000))`; responses look on time, yet memory and outbound connections climb all day, and partners report traffic from requests the aggregator says it abandoned. What is the root cause, and what is the correct timeout pattern in .NET 10?

#### Architectural answer

**1. Root cause / core challenge**

`Task.WhenAny` tells you which task finished first. It doesn't stop the other one. When `Task.Delay` wins, the code moves on, but the partner call carries on with no token:

- **The call keeps running.** It holds its connection, request and response buffers and its async state until the partner answers or `HttpClient.Timeout` fires. Learn gives that default as 100 seconds.
- **It may retry.** If the client uses the standard resilience handler, its defaults allow a 30 s total timeout and three retries, so an abandoned call can hit the partner up to four times. That explains the partners' reports.
- **Connections grow.** Every slow call that is still running needs its own connection, so a struggling partner gets *more* connections, not fewer. `SocketsHttpHandler.MaxConnectionsPerServer` is effectively unbounded unless you set it (check the current docs), and on App Service or NAT this pushes towards SNAT exhaustion.
- **Errors go unseen.** Exceptions from abandoned tasks are never observed, so nothing logs them.

Little's law gives the size of the leak. Illustrative: 20 abandoned calls a second, each living up to 30 s, means about 600 phantom calls in flight per instance.

`Task.WaitAsync(TimeSpan)` (.NET 6+) has the same trap. Learn describes the returned task as "representing the asynchronous wait": it times out the *wait*, not the work.

To prove it:

- The `System.Net.Http` counters `current-requests` and `http11-connections-current-total` keep rising while successful partner calls per second stay flat.
- Application Insights shows partner dependency durations far beyond 2 s for requests that returned on time.
- Match the partners' request IDs to your "timed out" log lines.

**2. Production architectural fix**

1. **Pass a token that actually cancels the call.** Link it to the caller's token, set `CancelAfter`, and give it to every call, including the body read. Learn says per-request `CancellationTokenSource` timeouts and `HttpClient.Timeout` both apply, and the shorter one wins.
2. **Better, put the budget in the resilience pipeline.** Polly's timeout strategy wraps the incoming token in a new one and cancels it when time is up. That is still cooperative: the inner call must honour the token. Configure each partner's client explicitly. The standard handler's defaults (30 s total, 10 s per attempt, three retries) are far too long for a 2 s budget. Set a total timeout of 2 s, a shorter per-attempt timeout, and retries only for idempotent GETs.
3. **Keep `HttpClient.Timeout` as a backstop**, set just above the pipeline total, so a missed token still can't produce a 100 s phantom call.
4. **Cap connections per partner.** Set `MaxConnectionsPerServer`, or use a rate limiter, so one slow partner queues requests or fails fast instead of opening sockets without limit.
5. **Treat a timed-out write as unknown.** For payment initiation, a cancelled POST may still have run. Use idempotency keys and a status check before any retry, as in [Q243](#sa-m05/h-q243-per-attempt-timeouts-that-duplicate-transfer-posts).
6. **Add guardrails.** Ban `WhenAny` with `Task.Delay` and `WaitAsync(TimeSpan)` on I/O through a code review rule or a custom analyser. Alert when a partner's dependency duration exceeds its budget.

```csharp
// Shape only: check option names in the http-resilience docs
services.AddHttpClient<PartnerClient>(c => c.Timeout = TimeSpan.FromSeconds(5))
    .AddStandardResilienceHandler(o =>
    {
        o.TotalRequestTimeout.Timeout = TimeSpan.FromSeconds(2);
        o.AttemptTimeout.Timeout = TimeSpan.FromMilliseconds(900);
        o.Retry.MaxRetryAttempts = 1;
        o.Retry.DisableForUnsafeHttpMethods();   // never replay POSTs
    });

// Without the pipeline: the token, not WhenAny, enforces the budget
using var cts = CancellationTokenSource.CreateLinkedTokenSource(ct);
cts.CancelAfter(TimeSpan.FromSeconds(2));
using var resp = await http.GetAsync(url, cts.Token);
var body = await resp.Content.ReadFromJsonAsync<Accounts>(cts.Token);
```

**3. Key trade-offs**

- **Real cancellation** frees resources at 2 s. Cancelling an HTTP/1.1 request usually closes its connection, so expect more handshakes while a partner is slow.
- **A pipeline timeout** centralises budgets per partner. You must also tune the circuit breaker, because the standard defaults assume much longer calls.
- **Per-attempt timeouts with retries** can duplicate writes. Restrict retries to safe methods, or use idempotency keys.
- **Connection caps** protect you and the partner, but under a partner slowdown they add queueing delay that counts against the 2 s budget.

#### Follow-up question and quick answer

> **Follow-up:** Why not just set `HttpClient.Timeout` to 2 s?
>
> **Quick answer:** It is one blunt ceiling per client instance, and it can't be changed after the first request. It also wraps the whole send, so the retries inside the resilience handler share those 2 s without any per-attempt control. Use it as a backstop above the pipeline, and let the pipeline and linked tokens enforce the budget per call.

> 🔗 **Go deeper:** [Pattern: Timeout](#dp-resilience/h-pattern-timeout) · [Step 5: Polly v8 resilience with Microsoft.Extensions.Http.Resilience](#services-resilience/h-step-5-polly-v8-resilience-with-microsoft-extensions-http-resilience) · [Q135. SNAT exhaustion on App Service payment calls](#sa-m03/h-q135-snat-exhaustion-on-app-service-payment-calls)

### Q411. Cached pooled ValueTask leaks tenant flags

> **Scenario.** A SaaS feature-flag client returns `ValueTask` backed by a pooled source; a teammate caches those `ValueTask` instances in a dictionary to de-duplicate concurrent lookups, and now about 0.01% of requests throw `InvalidOperationException` or receive another tenant's flags. What is the root cause, and what are the rules for consuming a `ValueTask`?

#### Architectural answer

**1. Root cause / core challenge**

A `Task` is a promise you can share. A pooled `ValueTask` is a one-shot ticket. When a lookup completes asynchronously, the client hands out a `ValueTask<Flags>` that points at a reusable `IValueTaskSource` object plus a short token, the operation's version. Once the first awaiter reads the result, the client resets the source and returns it to the pool for the next lookup, which may be for a different tenant.

The dictionary stores the struct, so it keeps the reference and the old token. A later request that awaits the cached entry is now talking to an object that has moved on:

- If the source checks the token, the version no longer matches, and the call throws `InvalidOperationException`.
- If the check misses, because the source is hand-rolled or the second await races the reset, the awaiter reads whatever that object now holds: another tenant's flags.

Learn is blunt about this. A `ValueTask<TResult>` "may only be awaited once". You must never await it twice, call `AsTask` twice, read `.Result` before completion or more than once, or mix these techniques. "If you do any of the above, the results are undefined." The rate is low because it needs a hit on an already-recycled entry, so it grows with load.

To prove it:

- Turn on CA2012 ("Use ValueTasks correctly"). It flags `ValueTask` values stored in locals or fields instead of awaited directly.
- Run a stress test with 64 concurrent lookups across two tenants, and assert that the tenant ID inside each payload matches the caller. It reproduces in minutes.

```mermaid
sequenceDiagram
  participant A as Request tenant A
  participant D as Dictionary
  participant S as Pooled source
  participant B as Request tenant B
  A->>D: miss, store ValueTask with token 7
  A->>S: await, read flags A
  S->>S: reset to token 8, back to pool
  B->>S: new lookup for tenant B
  A->>D: second request hits cached entry
  D->>S: await with stale token 7
  S-->>D: throws, or returns tenant B flags
```

*The cache outlives the ticket. The pooled object is reused, and the stale handle reads someone else's result.*

**2. Production architectural fix**

1. **Contain the leak.** Remove the `ValueTask` cache and await each call directly. Make every flags payload carry its tenant ID, and fail closed to safe defaults if it doesn't match the caller. Treat the cross-tenant reads as a data incident: find the affected requests from the logs and follow your breach process.
2. **De-duplicate with a `Task`, not a `ValueTask`.** Call `AsTask()` exactly once, inside a `Lazy`, and share the resulting `Task`. Key on tenant and flag set together. Remove the entry when it completes, so a failure is never cached.
3. **Cache values, not tasks.** Keep resolved flags in a value cache with a TTL. HybridCache documents stampede protection, and you await its `GetOrCreateAsync` result once, directly.
4. **Guardrails.** Raise CA2012 to an error, ban `ValueTask` in fields and collections in review, and keep the two-tenant test in CI.

```csharp
// Shape only: in-flight de-duplication that is safe to await many times
private readonly ConcurrentDictionary<(string Tenant, string Set), Lazy<Task<Flags>>> _inflight = new();

public Task<Flags> GetAsync(string tenant, string set)
{
    var key = (tenant, set);
    var lazy = _inflight.GetOrAdd(key, k => new Lazy<Task<Flags>>(
        () => _client.GetFlagsAsync(k.Tenant, k.Set).AsTask(),   // AsTask once
        LazyThreadSafetyMode.ExecutionAndPublication));
    var task = lazy.Value;
    task.ContinueWith(_ => _inflight.TryRemove(new(key, lazy)),
        TaskScheduler.Default);                                    // never cache faults
    return task;                                                   // a Task can be awaited by many
}
```

The consumption rules, in one line each:

- Await it directly, once.
- If you need it more than once, call `AsTask()` once, or `Preserve()` once, and share that.
- Read `.Result` only after `IsCompletedSuccessfully` is true.
- Convert with `AsTask()` before you pass it to `Task.WhenAll` or `WhenAny`.

**3. Key trade-offs**

- **`AsTask()` allocates** a `Task` for each in-flight miss. That cost is small, because cache hits never reach this path.
- **Removing entries on completion** can let a burst after completion start a fresh lookup. The value cache absorbs that.
- **Failing closed on a tenant mismatch** serves default flags, so some features switch off. That beats showing a customer another tenant's configuration.

#### Follow-up question and quick answer

> **Follow-up:** Could the flags client have made this misuse impossible instead of undefined?
>
> **Quick answer:** It can make misuse fail loudly. A pooled source should always validate the token, so a stale await throws instead of returning someone else's data. For multi-tenant data, it can also skip pooling on the asynchronous path and wrap a `Task`. You lose some allocation savings, but a fault is far cheaper than a leak.

> 🔗 **Go deeper:** [Stampede fixes](#sd-caching/h-stampede-fixes) · [Q216. Cross-tenant replay of cached idempotency keys](#sa-m05/h-q216-cross-tenant-replay-of-cached-idempotency-keys)

### Q412. Reviewing a blanket Task to ValueTask SDK switch

> **Scenario.** A platform team wants to switch every public async method in its 60-package internal .NET SDK from `Task` to `ValueTask` after one benchmark showed 30% fewer allocations in a hot cache path. As the reviewing architect, where do you allow it, where do you refuse, and what evidence do you ask for?

#### Architectural answer

**1. Root cause / core challenge**

One microbenchmark on a cache-hit path is being turned into a contract change across 60 packages. Three things are being confused.

- **Where `ValueTask` pays.** Learn's guidance is that the default return type "should be" `Task` or `Task<TResult>`. Use `ValueTask<TResult>` "only if performance analysis proves it worthwhile". It saves an allocation when the result is usually ready synchronously, or when asynchronous completions reuse pooled sources. Otherwise it wraps a `Task` anyway, copies a bigger struct, and makes the caller's state machine larger.
- **The compatibility cost.** Learn's library change rules list "Changing the type of a member", including a return value, as disallowed. It is a binary break. Every consumer must recompile. A dependency graph that mixes old and new package versions fails at run time with missing-method errors.
- **The semantic cost.** With `Task`, consumers may store it, await it twice, pass it to `WhenAll` or read `.Result`. With a pooled `ValueTask`, each of those is undefined behaviour ([Q411](#sa-m09/h-q411-cached-pooled-valuetask-leaks-tenant-flags)). Learn also says the non-generic `ValueTask` "is not recommended for most scenarios".

A 30% cut in allocations on one path says nothing about GC count or p99 for a real service.

**2. Production architectural fix**

1. **Refuse the blanket switch.** No return-type changes in minor versions. Anything accepted ships in a major version with a migration note.
2. **Try the cheap fix first.** On the cache path, store the completed `Task<T>` in the cache, or keep a cached `Task.FromResult` for each entry. Hits then allocate nothing, and the API doesn't change. For methods that return `Task`, return `Task.CompletedTask` on the synchronous path.
3. **Allow `ValueTask` narrowly:**
   - on new methods or new overloads, on measured hot paths where synchronous completion dominates (cache hits, buffered reads);
   - where you implement a pooled `IValueTaskSource` (`PoolingAsyncValueTaskMethodBuilder` exists from .NET 6);
   - freely on internal methods, which are not a contract.
4. **For interfaces and virtual members**, decide case by case. You are choosing for every implementer, so ask whether *their* implementations will complete synchronously.
5. **Ask for evidence:**
   - BenchmarkDotNet with `[MemoryDiagnoser]` on .NET 10, at hit ratios of 100%, 90% and 0%;
   - the production synchronous-completion ratio for each candidate method;
   - a load test showing a change in allocation rate (dotnet-counters), GC count and p99;
   - a scan of consumer repos for stored tasks, double awaits, `WhenAll` and `.Result`.
6. **Guardrails.** Turn on package validation (`EnablePackageValidation`) against the last released version, so return-type changes fail the build. Set CA2012 to error in the SDK and recommend it to consumers. Record the policy in an ADR and an API review checklist.

```csharp
// Shape only: compare at realistic hit ratios
[MemoryDiagnoser]
public class FlagLookup
{
    [Params(1.0, 0.9, 0.0)] public double HitRatio;
    [Benchmark(Baseline = true)] public Task<Flags> TaskApi() => _taskClient.GetAsync(NextKey());
    [Benchmark] public async ValueTask<Flags> ValueTaskApi() => await _vtClient.GetAsync(NextKey());
    [Benchmark] public Task<Flags> CachedTask() => _cachedTaskClient.GetAsync(NextKey());
}
```

**3. Key trade-offs**

| Option | Gain | Cost |
| --- | --- | --- |
| Blanket switch | Fewer allocations on sync paths | Binary break across 60 packages, new misuse class, bigger state machines |
| Cache completed `Task` | Same win on hits, no API change | Holds one `Task` per cache entry |
| Targeted `ValueTask` overloads | Win where measured | Two shapes to document and test |
| Pooled `IValueTaskSource` | Allocation-free async path | Hard to write, easy to misuse |

#### Follow-up question and quick answer

> **Follow-up:** `IAsyncEnumerator.MoveNextAsync` and `DisposeAsync` return `ValueTask`. Why is it fine there?
>
> **Quick answer:** The language consumes those: `await foreach` and `await using` await each result exactly once. They are called in tight loops where synchronous completion is common, and implementers reuse objects. The consumption pattern is fixed, so the hazard doesn't reach application code. A general SDK method has no such guarantee.

### Q413. ConfigureAwait false breaks a legacy ASP.NET site

> **Scenario.** A university's legacy ASP.NET (.NET Framework) admissions site on App Service adds `ConfigureAwait(false)` everywhere for "performance"; within a day, intermittent null-reference errors appear on `HttpContext.Current` and some offer letters render in the wrong culture. Why, and what `ConfigureAwait` policy do you set for application code versus shared libraries?

#### Architectural answer

**1. Root cause / core challenge**

Legacy ASP.NET runs request code inside `AspNetSynchronizationContext`. When an await resumes through that context, it restores the original request's identity and culture before running the rest of the method. That is also what makes `HttpContext.Current` valid on whichever pool thread picks the request up.

`ConfigureAwait(false)` tells the await not to queue back to that context. The rest of the method runs on a bare thread-pool thread:

- **`HttpContext.Current` is null.** Any page, controller or helper that reads it after the await throws `NullReferenceException`. The Toub ConfigureAwait FAQ warns that doing this "is likely going to result in problems".
- **Culture can be wrong.** From .NET Framework 4.6, culture flows with the `ExecutionContext`, but only for apps that target 4.6 or later. If the site's target is older, the continuation runs in the thread's default culture. Even on 4.6 or later, a culture helper that reads the applicant's language from `HttpContext.Current` gets null and falls back to the default. Offer letters then format in en-US or the server's culture.
- **It is intermittent.** `ConfigureAwait(false)` only matters when the awaited task is still incomplete. Fast or cached completions carry on synchronously on the request thread with the context intact. So failures follow latency.

The "performance" gain is skipping a context hop. That is tiny next to the I/O the request was waiting for.

To prove it:

- Match failing stack frames to lines just after awaits that gained `ConfigureAwait(false)` in the diff.
- Log `HttpContext.Current != null`, `CultureInfo.CurrentUICulture` and the thread ID after each await on one test page.
- Check `<httpRuntime targetFramework>` in web.config. Below 4.5, the task-friendly synchronisation context is off, and the .NET team says async/await behaviour is "undefined".

**2. Production architectural fix**

1. **Revert in the application layer.** Remove `ConfigureAwait(false)` from pages, controllers, handlers and any method that touches `HttpContext.Current`, `Session`, `User`, culture or the response. The FAQ's rule: in app-level code, don't use it.
2. **Fix the runtime target.** Set `<httpRuntime targetFramework="4.8" />` after you test, so the async pipeline and culture flow are well defined.
3. **Make libraries context-free.** Shared libraries use `ConfigureAwait(false)` on every await, and they never read `HttpContext.Current` or ambient culture. Pass what they need explicitly: the applicant's `CultureInfo`, the user ID, the correlation ID.
4. **Capture first, await later.** In actions, read request values into locals before the first await.
5. **Render letters with an explicit culture.** Use `string.Format(culture, ...)` or `ToString("D", culture)` with the culture stored on the applicant record, not the thread.
6. **Guardrails.**
   - Enable CA2007 only for library projects. Learn says it is "intended for libraries" and generally suppressed for application code. Its `output_kind` option scopes it to DLLs.
   - Ban `HttpContext.Current` in libraries with BannedApiAnalyzers.
   - Add tests that render a letter in two cultures with artificial latency on each await.

```csharp
// Shape only: library code is context-free and culture-explicit
public async Task<string> RenderOfferAsync(Applicant a, CultureInfo culture, CancellationToken ct)
{
    var offer = await _repo.GetOfferAsync(a.Id, ct).ConfigureAwait(false);
    return string.Format(culture, _template, a.Name, offer.StartDate, offer.Fee);
}
```

ASP.NET Core is different: it has no `SynchronizationContext`, so `ConfigureAwait(false)` changes nothing there. CA2007 notes this too. Inject the request data you need rather than reaching for ambient state.

**3. Key trade-offs**

- **No `ConfigureAwait(false)` in app code** keeps correctness, at a negligible context-hop cost.
- **Explicit culture and user parameters** widen method signatures, but they make libraries testable and safe to share with a .NET 10 API.
- **Raising `targetFramework`** turns on several quirks-mode changes at once. Regression-test before you flip it.
- **A full ASP.NET Core migration** removes the context problem entirely, but it is a programme of work, not a hotfix.

#### Follow-up question and quick answer

> **Follow-up:** The site still deadlocks in one place where a page calls `.Result` on a library method. Does `ConfigureAwait(false)` in the library help?
>
> **Quick answer:** Only if *every* await in that library call chain uses it. Then the blocked request thread isn't needed to finish the task, and the deadlock goes away. But that is a fragile crutch. The fix is to make the page async (`RegisterAsyncTask` in Web Forms, or an async action in MVC) and await all the way up.

### Q414. Parallel ForEach with async lambdas floods the database

> **Scenario.** An e-commerce catalogue importer calls `Parallel.ForEach` with an async lambda to push 2 million products; the job reports success in 40 seconds, the database is hit by 30,000 concurrent writes, and one malformed product crashes the whole worker process. What is the root cause, and how do you rewrite it with bounded concurrency?

#### Architectural answer

**1. Root cause / core challenge**

`Parallel.ForEach` takes an `Action<T>`. An async lambda passed there becomes an **async void** delegate. Learn's async guidance names this exact trap.

Each delegate runs only until its first incomplete await, the database call, and then returns. `Parallel.ForEach` counts the item as done. So:

- **"Success" means "started".** The loop ends when 2 million delegates have *begun*. 2,000,000 ÷ 40 s = 50,000 starts per second, while the writes are still in flight.
- **Nothing bounds concurrency.** `MaxDegreeOfParallelism` limits only the synchronous part. By Little's law, in-flight writes = start rate × write latency. At an illustrative 0.6 s latency under load, 50,000/s × 0.6 s ≈ 30,000 concurrent writes. Slower writes push it higher.
- **One bad item kills the process.** An async void method has no `Task` to hold its exception. Learn says it is raised on the `SynchronizationContext` that was active when the method started. A worker has none, so it is rethrown on a thread-pool thread. An unhandled exception there terminates the process. Any writes still in flight die with it, and nobody knows which items landed.

To prove it:

- In Application Insights, the "import complete" trace comes before most database dependency calls.
- The database's active requests and connections spike at job start.
- The crash log shows an unhandled exception thrown from an async method on a pool thread.

**2. Production architectural fix**

1. **Contain.** Stop the scheduled job and treat the last run as partial. Make writes idempotent upserts keyed on SKU, so a re-run is safe.
2. **Use `Parallel.ForEachAsync` (.NET 6 and later).** It takes a `Func<T, CancellationToken, ValueTask>`, so each body is awaited. Set `MaxDegreeOfParallelism` from the database's capacity. Without it, Learn says it runs at most `ProcessorCount` at once.
3. **Batch with a bulk API.** Use `Chunk(500)` and send each batch as one call: `SqlBulkCopy` into a staging table and then a `MERGE` on Azure SQL, or bulk execution in the Cosmos DB SDK. With 16 workers × 500 rows, the database sees 16 writes in flight, not 30,000 (illustrative sizing; tune it against DTU, vCore or RU headroom).
4. **Handle failure per item:**
   - Validate before writing. Send malformed products to a reject table with the reason, as poison handling.
   - Retry transient errors only, with jittered backoff.
   - If a batch fails for a non-transient reason, split it to isolate the bad rows.
   - An exception you don't catch now faults the awaited `Task` instead of killing the process. It also ends the run, so catch per batch.
5. **Report honestly.** Done means written + rejected = read. Otherwise, exit non-zero.
6. **Guardrails.**
   - Add an analyzer that flags async lambdas converted to void-returning delegates. VSTHRD101 in Microsoft.VisualStudio.Threading.Analyzers is one; check the current rule list.
   - Log `AppDomain.UnhandledException` and collect crash dumps.
   - Load-test the job against a database copy at its concurrency cap.

```csharp
// Shape only: check names against the current docs
var options = new ParallelOptions { MaxDegreeOfParallelism = 16, CancellationToken = ct };
await Parallel.ForEachAsync(ReadProducts(path).Chunk(500), options, async (batch, token) =>
{
    var (valid, rejects) = Validator.Split(batch);
    await _rejects.WriteAsync(rejects, token);            // poison rows, with reasons
    try
    {
        await _retry.ExecuteAsync(t => _repo.BulkUpsertAsync(valid, t), token);
        Metrics.Written.Add(valid.Length);
    }
    catch (Exception ex) when (!token.IsCancellationRequested)
    {
        await _rejects.WriteBatchFailureAsync(batch, ex, token);   // bisect offline
    }
});
```

**3. Key trade-offs**

- **A concurrency cap** makes the job take minutes rather than "40 seconds". It was never really 40 seconds, and the database stays usable for shoppers.
- **Bulk staging plus `MERGE`** is the fastest path, but it moves validation and conflict rules into SQL, which you must test.
- **Reject-and-continue** finishes the catalogue but can publish it with missing products. Set a reject threshold that fails the run.
- **A Channels pipeline** (reader → validate → batch → bounded writers) gives finer back-pressure per stage. Use it when stages have very different speeds.

#### Follow-up question and quick answer

> **Follow-up:** Why not build 2 million tasks and `await Task.WhenAll`?
>
> **Quick answer:** It fixes the exception and completion problems, because every task is awaited and failures are aggregated. But concurrency is still unbounded, and you hold 2 million tasks and their payloads in memory. Bound it with `ForEachAsync`, a `SemaphoreSlim` or a bounded channel.

> 🔗 **Go deeper:** [Backpressure: how the system says "slow down"](#messaging-operations/h-backpressure-how-the-system-says-slow-down) · [What makes a message "poison"](#messaging-failures/h-what-makes-a-message-poison)

### Q415. Fire-and-forget audit writes that vanish silently

> **Scenario.** A wealth-management platform writes regulatory audit events fire-and-forget to keep trade latency low; quarterly reconciliation finds 0.3% of client actions missing from the audit trail, with no error in any log. Why were the failures invisible, and how do you design audit writes that are both fast and provably complete?

#### Architectural answer

**1. Root cause / core challenge**

The code does `_ = _audit.WriteAsync(evt);`. The discard drops the only handle to the outcome.

When the write fails, its exception is stored on the `Task`, and nobody awaits it. The runtime raises `TaskScheduler.UnobservedTaskException` only later, when the task is finalised. Learn says the process "does not terminate by default", and nothing logs unless you subscribe. So the failures leave no trace.

Several mechanisms add up to the 0.3%:

- **Transient errors** from the audit store, such as throttling or timeouts, with no retry, because nobody awaits the write.
- **Shutdown and scale-in.** The host waits, up to its shutdown timeout (30 s by default), for requests and hosted services. It does not wait for untracked tasks, so in-flight writes die with the pod.
- **Lifetime bugs.** A request-scoped `DbContext` is disposed when the response ends, so the background write throws `ObjectDisposedException`.

The deeper flaw is a **dual write**. The trade commits in one system and the audit record goes to another, with nothing tying the two together.

To prove it:

- Join the trade ledger to the audit store on action ID to list the gaps.
- In KQL, cluster the gaps against pod restarts, deployments and audit-store dependency failures.

**2. Production architectural fix**

1. **See it now.** Add the `UnobservedTaskException` handler, plus a metric and a log entry. Backfill the missing 0.3% from the trade ledger, marked as reconstructed. Whether that, and any notification to the regulator, is acceptable is a question for compliance under the firm's record-keeping rules. Don't assume.
2. **Make it one write: a transactional outbox.** Insert the audit event into an outbox table in the *same* Azure SQL transaction as the client action. If the trade commits, its audit record exists. The latency cost is one extra local insert, not a network call to another system.
3. **Relay durably.** A `BackgroundService` relay publishes outbox rows to Service Bus, with the event ID as the message ID, so the writer can be idempotent. It then marks the rows sent. An audit writer stores them in tamper-evident storage: a Storage Account with immutability policies, or an Azure SQL ledger table.
4. **Use a buffer only where an outbox can't reach.** If an action has no local transaction, use a bounded `Channel<T>` with `FullMode = Wait`, never a `Drop*` mode. Feed a batching writer with retries and a durable dead-letter, and drain it on shutdown. Raise `HostOptions.ShutdownTimeout` to fit under the pod's grace period. Remember that memory is lost on a crash, so this is a latency buffer, not proof.
5. **Prove completeness.**
   - Give each source a gapless sequence number.
   - Run hourly reconciliation of actions against audit records by ID, and alert when the difference is not zero.
   - Track outbox age and backlog, and dead-letter count.
6. **Guardrails.**
   - Ban discarded tasks in audit code with an analyzer for unobserved async results, such as VSTHRD110 (check the current rule list), plus review.
   - Run a chaos test that kills pods mid-trade and asserts the gap stays zero.

```mermaid
flowchart LR
  api["Trade API"] --> sql["Azure SQL<br/>trade row + outbox row<br/>one transaction"]
  sql --> relay["Outbox relay<br/>BackgroundService"]
  relay --> sb["Service Bus"]
  sb --> writer["Audit writer<br/>idempotent by event ID"]
  writer --> store["Storage Account<br/>immutable audit store"]
  sql --> recon["Hourly reconciliation"]
  store --> recon
  recon --> alert["Alert if gap is not zero"]
```

*Completeness comes from the shared transaction plus reconciliation.*

```csharp
// Shape only: one SaveChanges, one transaction
db.ClientActions.Add(action);
db.AuditOutbox.Add(AuditEvent.From(action, sequence: action.Sequence));
await db.SaveChangesAsync(ct);   // both rows or neither
```

**3. Key trade-offs**

| Option | Latency | Completeness | Cost |
| --- | --- | --- | --- |
| Fire-and-forget | Lowest | None provable | Silent loss |
| Synchronous write to audit store | Highest, coupled availability | Strong | Audit outage stops trading |
| Outbox in trade transaction | One local insert | Provable with reconciliation | Relay to run and monitor |
| Bounded channel only | Low | Lost on crash | Fine for telemetry, not for regulatory audit |

#### Follow-up question and quick answer

> **Follow-up:** Compliance says the audit record must exist before the client sees "trade accepted". Does the outbox meet that?
>
> **Quick answer:** Yes, if the outbox row counts as the system of record at commit. It is durable, transactional and reconciled. The immutable store lags by seconds, and you publish that lag as an SLO. If compliance insists on the external store specifically, you must write to it synchronously and accept that its outages halt trading.

> 🔗 **Go deeper:** [The insight: make it one write](#messaging-outbox/h-the-insight-make-it-one-write) · [Step 10: reconciliation, the safety net](#services-resilience/h-step-10-reconciliation-the-safety-net) · [Q211. Dual writes that lose and invent orders](#sa-m05/h-q211-dual-writes-that-lose-and-invent-orders)

### Q416. ThreadStatic tenant leaks across awaits

> **Scenario.** A multi-tenant HR SaaS keeps the current tenant ID in a `[ThreadStatic]` field set by middleware; after the repository layer went fully async, a customer sees another company's payslip header and logs show tenant IDs changing mid-request. What is the root cause, and how do you carry ambient context safely across awaits?

#### Architectural answer

**1. Root cause / core challenge**

A `[ThreadStatic]` field belongs to a **thread**, not to a **request**. Learn puts it plainly: each thread has its own copy, and if you read the field on a different thread, you get a different value.

While the repository was synchronous, each request ran on one pool thread, so the bug stayed hidden. Now each `await` that doesn't complete straight away hands the rest of the method to whichever pool thread is free. That thread's slot still holds the tenant of the last request whose middleware ran on it. Clean-up is just as wrong: a `finally` that clears the field may run on another thread and wipe someone else's tenant.

```mermaid
sequenceDiagram
  participant A as Request A, tenant 17
  participant T1 as Pool thread 1
  participant T2 as Pool thread 2
  participant B as Request B, tenant 42
  A->>T1: middleware sets field to 17
  T1-->>A: await database call, thread released
  B->>T2: middleware sets field to 42
  T2-->>B: await, thread released
  Note over T2: A's database call completes
  T2->>A: A resumes on thread 2 and reads 42
```

*The value stays with the thread. The request moves on without it.*

To prove it:

- Log the thread ID, trace ID, token tenant claim and ambient tenant at every layer. Count the requests where the two tenants differ: that is your exposure measure.
- Reproduce it: run two tenants concurrently with `await Task.Yield()` in the repository, and assert that every row matches the caller's tenant.

**2. Production architectural fix**

1. **Contain it as a data breach.** Roll back to the last synchronous build, or hotfix queries to read the tenant from the token claim. Keep the logs, and use the mismatch counter to list affected tenants and records. As the SaaS vendor you're probably the **processor**, so tell the affected customers (the controllers) without undue delay. The ICO's 72-hour clock, where risk to people is likely, is for your DPO and legal team to judge.
2. **Make the tenant a scoped service.** Middleware resolves the tenant once, from the validated claim, into a scoped `ITenantContext`, and it can be set only once. Because DI scopes follow the request rather than the thread, an await can't swap the tenant.
3. **Enforce the tenant in the data layer.** Inject the context into the `DbContext` and add a global query filter. With EF Core 10, give it a name so that `IgnoreQueryFilters` can skip soft-delete without ever skipping the tenant filter. If you use DbContext pooling, the constructor doesn't run for each lease, so set the tenant per lease as Learn's pooling guidance shows (check the current docs).
4. **Add a second wall in Azure SQL Database.** Row-level security filter and block predicates on `TenantId` read `SESSION_CONTEXT`, which an EF Core connection interceptor sets with `sp_set_session_context` and `@read_only = 1`, as in Learn's middle-tier example. A missed filter in code then returns nothing, not another company's data.
5. **Add guardrails.** Ban `[ThreadStatic]` and `ThreadLocal` in application code with an analyser rule. Run the two-tenant test in CI. Every cache key includes the tenant, as in [Q216](#sa-m05/h-q216-cross-tenant-replay-of-cached-idempotency-keys).

```csharp
// Shape only: check the EF Core query filter and pooling docs
public sealed class TenantContext : ITenantContext
{
    public string Id { get; private set; } = "";
    public void Set(string id) =>
        Id = Id == "" ? id : throw new InvalidOperationException("Tenant already set");
}

public class HrDb(DbContextOptions<HrDb> o, ITenantContext t) : DbContext(o)
{
    private readonly string _tenant = t.Id;
    protected override void OnModelCreating(ModelBuilder b) =>
        b.Entity<Payslip>().HasQueryFilter("Tenant", p => p.TenantId == _tenant);
}
```

**3. Key trade-offs**

| Option | Gain | Cost |
| --- | --- | --- |
| `AsyncLocal<T>` swap | One-line fix. Flows across awaits | Still hidden global state. It also flows into any background work started from the request |
| Scoped `ITenantContext` | Explicit, testable, follows the request | Touches every constructor that needs the tenant |
| EF global filter | No query can forget the tenant | Bypassed by raw SQL and by `IgnoreQueryFilters` |
| SQL row-level security | Holds even when the code is wrong | Predicate cost on every query, harder debugging, connection set-up |

#### Follow-up question and quick answer

> **Follow-up:** Why not just change the field to `AsyncLocal<T>` and ship tonight?
>
> **Quick answer:** As a stopgap, fine. Learn describes `AsyncLocal<T>` as ambient data local to an asynchronous control flow, so it survives the thread hop. But it is still invisible state: it flows into any `Task.Run` started inside the request, and nothing in the data layer enforces it. Ship it tonight if you must, then move to a scoped context plus row-level security.

> 🔗 **Go deeper:** [Q42. Tenant isolation end to end](#sec-interview-tier3/h-q42-vaultpay-is-a-multi-tenant-saas-design-tenant-isolation-end-to-end-from-sign-in-to-the-database-for-40-000-merchants-including-a-few-large-enterprises-with-their-own-entra-tenants) · [What breaks propagation](#services-observability/h-what-breaks-propagation-the-usual-suspects)

### Q417. Concurrent Dictionary writes pin four cores

> **Scenario.** A fleet-telematics API's singleton keeps vehicle state in a plain `Dictionary` written by concurrent requests; twice a week one pod pins four cores at 100% indefinitely, fails its health probes and is restarted, with nothing in the logs. What is the root cause, and which concurrent data structure or design replaces it?

#### Architectural answer

**1. Root cause / core challenge**

Learn's thread-safety note for `Dictionary<TKey,TValue>` allows many readers only while nothing modifies the dictionary. For reads mixed with writes, you must add your own synchronisation. Two requests that insert at once, especially while the dictionary is resizing, can corrupt its internal `buckets`, `entries` and `next` chains. A chain can end up pointing back into itself.

On .NET Framework, a lookup that walked such a cycle spun forever: 100% of a core, no exception and so no log. That is the classic picture. **On .NET 10 the premise needs a correction.** The current runtime source guards every chain walk. After more steps than there are entries, it throws `InvalidOperationException` with the message "Operations that change non-concurrent collections must have exclusive access…". So a .NET 10 pod that spins forever with nothing logged usually has one of these causes:

- **A swallowed exception.** A `catch { }` around the state update, or a retry-until-success loop. Each retry walks up to the whole entry count again. With an illustrative 200,000 vehicles, that is 200,000 steps per call before the throw, repeated for every request that hits the corrupt bucket.
- **Corruption without a cycle.** Lost updates, duplicate keys or a wrong `Count` send your own loop (`while (!TryAdd…)`) spinning.

Four cores busy means probe requests queue behind them, liveness fails, and the restart destroys the evidence.

To prove it:

- `dotnet.exceptions` (.NET 9+) counts thrown exceptions by `error.type`, even swallowed ones. Look for `InvalidOperationException` rising on the sick pod.
- Before it restarts, relax the liveness probe for a while and run `dotnet-dump collect`. In `dotnet-dump analyze`, `parallelstacks` or `clrstack -all` should show four threads in `Dictionary` `FindValue` or `TryInsert`, or in your retry loop.

**2. Production architectural fix**

1. **Mitigate.** Replace the field with `ConcurrentDictionary<string, VehicleState>`, remove the silent `catch`, and alert on the exception counter.
2. **Fix the read-modify-write race too.** A concurrent dictionary makes each call safe. It doesn't make `state[id] = Update(state[id])` atomic, so that pattern still loses updates. Store **immutable** records and use `AddOrUpdate` with a **pure** update function. Learn notes that the delegate runs outside the dictionary's internal lock, so it can run more than once. It must not mutate the existing value, which Learn's own sample does. Alternatively, use `TryUpdate` compare-and-swap.
3. **If order matters per vehicle** (an odometer, out-of-order GPS fixes), route each vehicle's updates to a partitioned single writer fed by a `Channel<T>`, as in [Q418](#sa-m09/h-q418-locking-choices-for-20-000-seat-holds-a-second).
4. **Put the truth somewhere durable.** Each pod's singleton only sees the requests that reach that pod. Treat it as a cache, and keep fleet state in Redis or Cosmos DB.
5. **Add guardrails.** A review rule or analyser: no mutable non-concurrent collections in singleton fields. A stress test that hammers the store from 32 threads, starting from a tiny capacity so it resizes often. A liveness probe that doesn't share the request thread pool's queue.

```csharp
private readonly ConcurrentDictionary<string, VehicleState> _state = new();

public VehicleState Apply(Telemetry t) =>
    _state.AddOrUpdate(
        t.VehicleId,
        static (_, t) => VehicleState.From(t),
        static (_, current, t) => current.With(t),  // pure: returns a new record
        t);
```

**3. Key trade-offs**

| Option | Best for | Cost |
| --- | --- | --- |
| `lock` around `Dictionary` | Small state, short sections | Contention at peak. Every reader waits too |
| `ConcurrentDictionary` | Many writers, independent keys | More memory. Compound updates still need care |
| `ImmutableDictionary` with swap | Read-mostly, rare writes | Allocates on every write |
| Single writer per partition | Ordered per-key updates | A component to run. Hops add latency |

#### Follow-up question and quick answer

> **Follow-up:** Can you keep reads lock-free and only lock the writes?
>
> **Quick answer:** Not with `Dictionary`. Learn allows concurrent readers only while the collection isn't being modified, so a reader during a resize can see torn state. Lock both reads and writes, use `ConcurrentDictionary`, or publish immutable snapshots that readers fetch with one volatile read.

> 🔗 **Go deeper:** [Probes: three questions, three consequences](#k8s-pod-lifecycle/h-probes-three-questions-three-consequences) · [Step 8: metrics and alerts that wake the right person](#services-observability/h-step-8-metrics-and-alerts-that-wake-the-right-person)

### Q418. Locking choices for 20,000 seat holds a second

> **Scenario.** A greenfield stadium seat-map service must apply 20,000 seat holds a second to shared in-memory state for each event. Compare `lock`, the .NET 9+ `System.Threading.Lock`, `SemaphoreSlim`, immutable snapshot swaps with `Interlocked`, and a single-writer actor per event fed by a `Channel<T>`. Which do you choose, and why?

#### Architectural answer

**1. Root cause / core challenge**

A hold is a read-check-write: is the seat free, is it already held, is the buyer under the limit? Two holds for one seat must never both succeed, so each event needs **one serial order** of writes. Serial isn't slow: 20,000 holds a second means a budget of 1 s ÷ 20,000 = **50 µs per hold**. An in-memory check-and-mark takes far less than that. The real risks are elsewhere:

- **Contention.** Many request threads fighting for one lock.
- **Work inside the critical section.** Logging, I/O or persistence while the lock is held.
- **Ownership across pods.** Two pods each holding "the" state means double-sold seats, whichever primitive you choose.

The five options compared:

- **`lock` (Monitor).** Cheap when uncontended, and fine at moderate load. Waiting threads spin and then block thread pool threads. You can't `await` inside it.
- **`System.Threading.Lock` (.NET 9+).** Learn says the `lock` statement uses it when the expression's type is exactly `Lock`, and that `EnterScope` or `lock` "might also have performance benefits" over `Enter`/`Exit`. A value typed as `object` silently falls back to `Monitor`. The semantics are the same: thread-affine, no await inside. Treat it as an upgrade to a lock, not a new design.
- **`SemaphoreSlim(1,1)`.** Waits asynchronously, so threads aren't blocked. It costs more per acquire, isn't re-entrant and has no owner, so one missed `Release` shrinks capacity forever. Only worth it if the critical section must await, and it shouldn't.
- **Immutable snapshot plus `Interlocked.CompareExchange`.** Ideal for the **read path**, where thousands of viewers render the seat map without locks. As a **write path** it fails. Every hold copies or rebuilds part of a 60,000-seat map (illustrative). Under contention most compare-and-swap attempts lose and redo that work.
- **A single-writer actor per event.** A bounded `Channel<T>` with `SingleReader = true`. Learn says the creator's promises let the channel work more efficiently. One loop owns plain arrays with no locks, applies holds in batches, persists each batch, then answers the callers.

**2. Production architectural fix**

Choose **a single writer per event, with immutable snapshots for readers**:

1. **Own each event in exactly one place.** Route holds by event ID to the owner pod, using consistent hashing or a lease. The same principle shards a hot Durable Entity in [Q30](#sa-m01/h-q30-sharding-a-hot-seat-inventory-entity). If one event outgrows one writer, shard it by stand or section, one actor each.
2. **Bound the queue.** If `TryWrite` fails because the queue is full (with `FullMode = Wait` it returns `false` at once), return 503 with `Retry-After` straight away rather than queueing past the buyer's patience.
3. **Make a hold durable before it's acknowledged.** Append each batch to Event Hubs or Cosmos DB, then complete the callers. Holds carry a TTL so abandoned ones expire, as in [Q205](#sa-m05/h-q205-abandoned-seat-holds-during-an-on-sale-spike).
4. **Measure.** Watch queue depth, batch size, p99 hold latency and the `dotnet.monitor.lock_contentions` metric. Learn says that metric reports `Monitor.LockContentionCount`. Check whether it covers `System.Threading.Lock` on your runtime. If it doesn't, use contention events in `dotnet-trace`.

```mermaid
flowchart LR
  P1["Hold requests<br/>any pod"] --> R["Route by event ID<br/>to owner pod"]
  R --> Q["Bounded Channel<br/>one per event"]
  Q --> W["Single writer loop<br/>owns seat arrays"]
  W --> L["Event Hubs<br/>hold log"]
  W --> S["Immutable snapshot<br/>swapped by reference"]
  S --> V["Seat-map readers<br/>no locks"]
  W --> A["Callers answered<br/>held or rejected"]
```

```csharp
// Shape only: one loop per event. Each TaskCompletionSource is created with
// RunContinuationsAsynchronously so callers never resume on this loop
while (await reader.WaitToReadAsync(stop))
{
    batch.Clear();
    while (batch.Count < 256 && reader.TryRead(out var cmd)) batch.Add(cmd);
    var outcomes = seats.Apply(batch);              // plain arrays, no locks
    await holdLog.AppendAsync(outcomes, stop);      // durable before ack
    Volatile.Write(ref _snapshot, seats.Snapshot());
    foreach (var o in outcomes) o.Reply.TrySetResult(o.Result);
}
```

**3. Key trade-offs**

| Option | Throughput at 20k/s | Main risk |
| --- | --- | --- |
| `lock` or `Lock` | Good if sections are tiny | Convoys, blocked threads, no await |
| `SemaphoreSlim` | Lower | Leaked releases, no owner |
| Snapshot plus CAS | Poor for writes | Retry storms, allocation |
| Channel actor | High, batched | Routing, ownership failover, an extra hop |

Choose a plain `Lock` instead when state is small, there's one pod, and nothing slow happens inside the section.

#### Follow-up question and quick answer

> **Follow-up:** The owner pod dies mid-on-sale. What happens to the holds?
>
> **Quick answer:** The lease expires and another pod takes the event. It rebuilds state by replaying the hold log from the last snapshot, then starts accepting writes. Callers whose batch wasn't persisted get a timeout and retry with the same idempotency key, so a replayed hold is never applied twice.

> 🔗 **Go deeper:** [Q248. Per-account sequencing instead of wall clocks](#sa-m05/h-q248-per-account-sequencing-instead-of-wall-clocks) · [Queue-based load levelling](#services-scale/h-queue-based-load-levelling-the-restaurant-ticket-rail) · [Bulkheads: isolate the blast radius](#sd-resilience/h-bulkheads-isolate-the-blast-radius)

## Memory leaks, disposal and resource lifetime (Q419–Q425)

### Q419. Unbounded static cache keyed by tracking URLs

> **Scenario.** A price-comparison site memoises search results in a static `ConcurrentDictionary` keyed by the full query string, which includes a per-click tracking parameter; working set grows 1.5 GB a day, and pods are OOMKilled every 30 hours. What is the root cause, and how do you bound an in-process cache properly?

#### Architectural answer

**1. Root cause / core challenge**

This isn't a cache. It's a log of every search, held in memory:

- **A static field is a GC root.** Everything reachable from it lives as long as the process. The GC can't collect what the code still references.
- **The key is effectively unique per click.** The tracking parameter makes each request a new key, so the hit ratio is close to zero and every entry is written once and never read again.
- **There's no eviction.** Nothing has a size limit or an expiry.

The numbers fit: 1.5 GB a day × 30 ⁄ 24 ≈ 1.9 GB of growth when the kernel kills the pod, so the container limit sits around the baseline plus that. In a container, Learn says the GC heap hard limit defaults to 75% of the container memory limit. The process therefore dies one of two ways: an `OutOfMemoryException` at the heap limit, or a kernel OOMKill when heap plus native memory crosses the cgroup limit.

To prove it:

- `dotnet.gc.last_collection.heap.size` for gen2 climbs in a straight line and never falls back after full GCs.
- Take two `dotnet-gcdump collect` snapshots a few hours apart from one pod taken out of rotation. Learn warns that collection triggers a gen2 GC that can pause a large heap. Compare them in Visual Studio. Strings and the result type grow, rooted by the static dictionary.
- Log a sample of keys, then count raw keys against keys with the tracking parameter removed. The ratio is your wasted memory.

**2. Production architectural fix**

1. **Normalise the key today.** Build it from an **allow-list** of parameters that change the results (query, category, sort, page, filters), in a fixed order. Never use a deny-list: the next campaign adds a new tracking parameter. Learn advises against raw external input as cache keys for exactly this reason. Then do a rolling restart.
2. **Replace the static dictionary with a bounded cache.** Use a dedicated `MemoryCache` with `SizeLimit`, wrapped in your own singleton class. Learn warns that a size-limited **shared** `IMemoryCache` breaks other libraries, because every entry must then set a size. The units are yours: approximate bytes per entry, or 1 per entry for a simple count. Add an absolute expiry, because prices go stale. Learn says that when the limit is reached a new entry isn't cached, and `Compact` evicts expired entries first, then low priority, then least recently used.
3. **Add stampede protection and sharing.** `HybridCache` (`Microsoft.Extensions.Caching.Hybrid`) runs the factory once per key per instance. Its defaults reject keys over 1,024 characters and payloads over 1 MB. With Redis as L2 it shares results across pods. Its L1 is a `MemoryCache`, so you still need to bound that memory (check the current docs for how to supply a size-limited one).
4. **Add guardrails.** Track the hit ratio, evictions and the cache size gauge. Alert on the slope of the gen2 heap. Load-test with a random tracking parameter on every request, and assert that memory plateaus.

```csharp
// Shape only: budget and parameter list are illustrative
public sealed class SearchCache
{
    private static readonly string[] Keep = ["q", "cat", "sort", "page", "max"];
    private readonly MemoryCache _cache = new(new MemoryCacheOptions
        { SizeLimit = 400L * 1024 * 1024 });           // about 400 MB budget

    public static string Key(IQueryCollection q) => "search:" + string.Join('&',
        Keep.Where(q.ContainsKey).Select(k => $"{k}={q[k]}"));

    public void Put(string key, SearchResult r) => _cache.Set(key, r,
        new MemoryCacheEntryOptions
        {
            Size = r.ApproxBytes,
            AbsoluteExpirationRelativeToNow = TimeSpan.FromMinutes(5)
        });
}
```

**3. Key trade-offs**

- **Byte-based sizing** is only an estimate. Under-count and the pod still grows. Over-count and you cache less than you could. Measure real sizes from a gcdump once.
- **Short expiry** keeps prices fresh but lowers the hit ratio. Base it on how fast the supplier feeds change, not on memory.
- **Per-pod L1** duplicates hot results on every pod. A Redis L2 adds a hop and a cost, but softens cold starts after a deployment.
- **An allow-list** needs maintenance when product adds a filter. A forgotten parameter returns wrong results, so test the key builder.

#### Follow-up question and quick answer

> **Follow-up:** Why not cache through weak references and let the GC decide?
>
> **Quick answer:** A weak reference only survives until the next collection that finds it unreachable. On a busy server that happens every few seconds, so the hit ratio collapses exactly when you need it. Learn says the ASP.NET Core cache doesn't trim under memory pressure either. Bounding memory is a budget you set explicitly.

> 🔗 **Go deeper:** [OOMKilled: what the kernel sees](#k8s-pod-lifecycle/h-oomkilled-what-the-kernel-sees) · [.NET in containers: GC settings that matter](#k8s-pod-lifecycle/h-net-in-containers-gc-settings-that-matter) · [Caching at every layer](#services-scale/h-caching-at-every-layer)

### Q420. Singleton event roots a million finished handlers

> **Scenario.** A parcel-dispatch app's scoped request handlers subscribe to a singleton `FleetStatusChanged` event and never unsubscribe; memory rises 200 MB an hour, and raising the event now takes 4 s because it invokes over a million handlers from finished requests. What is the root cause, and which subscription patterns are safe?

#### Architectural answer

**1. Root cause / core challenge**

`fleet.FleetStatusChanged += OnChanged` stores a delegate whose target is the handler instance, inside an object that lives as long as the process. Learn's weak-event article describes exactly this: the subscription creates a strong reference from the event source to the listener. Unless the handler is removed, the listener lives as long as the source does.

When the request ends, DI calls `Dispose` on the scoped handler. **Disposing doesn't remove references.** The handler, and everything it holds, stays reachable from the singleton: the `DbContext`, request data, captured closures. Hence 200 MB an hour.

Raising the event is a synchronous loop over the whole invocation list. 4 s ÷ 1,000,000 ≈ **4 µs per dead handler**, each one probably touching a disposed `DbContext` and throwing. All of it runs on the thread that raised the event.

Subscribing also gets slower. Delegates are immutable, so each `+=` builds a new invocation list by copying every existing entry. That costs O(n) per subscription and grows quadratically over time. Under concurrency, the compiler's compare-exchange loop for field-like events can redo that copy.

Scope validation doesn't catch this. It flags a singleton that takes a scoped service in its constructor, not a scoped object that subscribes itself at run time.

To prove it:

- In `dotnet-dump analyze`, run `dumpheap -stat -type DispatchHandler`. The count should roughly match the requests served since start-up.
- Run `gcroot` on one instance. Expect the singleton, then its `EventHandler`, then the invocation `object[]`, then the handler. `dumpdelegate` confirms the target.
- Two `dotnet-gcdump` snapshots an hour apart show the 200 MB delta in handler graphs.

**2. Production architectural fix**

1. **Mitigate.** Unsubscribe in `Dispose`, which DI calls at the end of the scope. Roll the pods to drop the million dead delegates.
2. **Make subscriptions disposable by design.** Replace the raw event with a hub whose `Subscribe` returns an `IDisposable`, the same contract `IObservable<T>` uses. Tie each subscription to the request with `using`, or register on `HttpContext.RequestAborted`. A subscription can't outlive its owner without someone writing code to make it so.
3. **Ask whether requests should subscribe at all.** Usually the real need is "recompute dispatch plans when the fleet changes". That is a job for **one** long-lived consumer: a `BackgroundService` reading a `Channel<T>` that the fleet tracker publishes to. One subscriber, not one per request. For pushing changes to drivers' screens, use SignalR groups.
4. **Never run subscriber code inline.** `Publish` takes a snapshot of the subscribers, wraps each call in try/catch, or simply writes to a channel and returns. A slow or broken subscriber can then never stall the publisher.
5. **Treat weak events as a UI tool.** `WeakEventManager` is WPF-only. Hand-rolled weak-reference lists still collect dead entries until something sweeps them, and handlers keep firing until the GC happens to collect them. That's non-deterministic, so it's the wrong fit for a server.
6. **Add guardrails.** Export a subscriber-count gauge and alert when it grows with traffic. Add a test that runs 10,000 scopes, forces a GC and asserts that a `WeakReference` to a handler is dead. Add a review rule: scoped types never `+=` on singleton events.

```csharp
// Shape only
public sealed class FleetStatusHub
{
    private readonly ConcurrentDictionary<long, Action<FleetStatus>> _subs = new();
    private long _next;

    public IDisposable Subscribe(Action<FleetStatus> onChange)
    {
        var id = Interlocked.Increment(ref _next);
        _subs[id] = onChange;
        return new Subscription(() => _subs.TryRemove(id, out _));
    }

    public void Publish(FleetStatus s)
    {
        foreach (var h in _subs.Values)
            try { h(s); } catch (Exception ex) { _log.HandlerFailed(ex); }
    }
}
```

**3. Key trade-offs**

| Pattern | Safe because | Cost |
| --- | --- | --- |
| Unsubscribe in `Dispose` | Deterministic removal | Relies on every author remembering |
| Disposable subscription hub | Lifetime is explicit and testable | A small custom type, or Rx as a dependency |
| One consumer on a `Channel<T>` | No per-request subscribers at all | Asynchronous, so a request can't react to the change mid-flight |
| Weak events | Listener can be collected | Non-deterministic, still invoked until collected |

#### Follow-up question and quick answer

> **Follow-up:** Wouldn't making the handler a singleton fix the leak?
>
> **Quick answer:** It fixes the count, because there's now one subscriber, but then the handler can't use scoped services such as the `DbContext` without capturing them as captive dependencies. Make the singleton subscriber create a fresh DI scope per notification with `IServiceScopeFactory`, and dispose that scope when the work is done.

> 🔗 **Go deeper:** [Q418. Locking choices for 20,000 seat holds a second](#sa-m09/h-q418-locking-choices-for-20-000-seat-holds-a-second) · [Step 8: metrics and alerts that wake the right person](#services-observability/h-step-8-metrics-and-alerts-that-wake-the-right-person)

### Q421. XmlSerializer per message leaks assemblies

> **Scenario.** A customs-declaration integration on .NET 10 constructs a new `XmlSerializer` with a custom root attribute for every SOAP message; memory and the loaded-assembly count climb for days, full GCs reclaim nothing, and a managed heap snapshot looks innocent. Why does this leak, and how do you fix it?

#### Architectural answer

**1. Root cause / core challenge**

The leak isn't on the GC heap, which is why the snapshot looks clean.

To make serialisation fast, `XmlSerializer` generates a dynamic assembly with IL for the type's reader and writer. Learn's "Dynamically generated assemblies" remark says the infrastructure reuses those assemblies **only** for `XmlSerializer(Type)` and `XmlSerializer(Type, String)`. With any other constructor, including `XmlSerializer(Type, XmlRootAttribute)`, "multiple versions of the same assembly are generated and never unloaded". The .NET 10 source confirms it: that constructor calls `GenerateTempAssembly` every time and emits a fresh assembly named `Microsoft.GeneratedCode`.

So every SOAP message leaves behind:

- a new assembly's metadata and types in the runtime's loader heaps;
- the JIT-compiled code for its methods.

All of this is native memory. Nothing on the managed heap points to it, so a full GC has nothing to reclaim, and a `dotnet-gcdump` snapshot, which shows only the GC heap, looks normal. There's a CPU cost too: every message pays for code generation and JIT.

To prove it:

- In `dotnet-counters monitor System.Runtime`, `dotnet.assembly.count` climbs with message volume and never falls. `dotnet.jit.compiled_methods` climbs in step, long after warm-up.
- In a `dotnet-dump`, `dumpdomain` lists thousands of `Microsoft.GeneratedCode` assemblies, and `eeheap` shows the loader heaps growing.
- Working set minus `dotnet.gc.last_collection.heap.size` shows the gap widening every day.

**2. Production architectural fix**

1. **Mitigate now.** Do a rolling restart on a schedule, with headroom below the memory limit. A generated assembly can't be unloaded, so only a restart gets the memory back.
2. **Cache one serializer per shape.** Learn's own fix is to cache serializers, with a key that covers every constructor argument. `XmlSerializer` is documented as thread safe, so one instance can serve all requests. Key it by (type, root element name, namespace), not by the `XmlRootAttribute` instance, which doesn't compare by value. Wrap the factory in `Lazy` so a race doesn't generate two assemblies.
3. **Use the cached constructor where you can.** If a type always has the same root, put `[XmlRoot]` on the class and use `XmlSerializer(Type)`, which the runtime caches for you.
4. **Bound the key space.** Root names must come from a fixed list per customs authority, never from the incoming message. Otherwise the cache becomes the next leak.
5. **Guardrails.**
   - Ban the non-caching constructors outside the factory, for example with Microsoft.CodeAnalysis.BannedApiAnalyzers.
   - Alert on the slope of `dotnet.assembly.count` after warm-up.
   - Add a soak test that sends 100,000 messages and asserts the assembly count stays flat.

```csharp
// Shape only: verify against your own types
static readonly ConcurrentDictionary<(Type, string, string), Lazy<XmlSerializer>> Cache = new();

public static XmlSerializer For(Type type, string root, string ns) =>
    Cache.GetOrAdd((type, root, ns), k => new Lazy<XmlSerializer>(() =>
        new XmlSerializer(k.Item1, new XmlRootAttribute(k.Item2) { Namespace = k.Item3 })))
    .Value;
```

**3. Key trade-offs**

- **The cache** costs one generated assembly per shape, paid once. That's tiny next to one per message, but the first message of each shape is slow, so warm the known shapes at start-up.
- **Restarts** buy time but hide the slope, so keep the assembly-count alert in place even after the fix.
- **Moving to a different serialiser** (a source-generated or hand-written `XmlWriter` path) avoids dynamic code altogether. It's worth it only if this path is hot enough for code generation to matter after caching.

#### Follow-up question and quick answer

> **Follow-up:** Why not load each generated serializer into a collectible `AssemblyLoadContext` and unload it?
>
> **Quick answer:** You don't control where `XmlSerializer` emits its assembly. In the .NET 10 source it follows the target type's load context, so the generated code is collectible only if your contract types live in a collectible context. That redesign is far bigger than a dictionary. Caching removes the leak at the source.

> 🔗 **Go deeper:** [OOMKilled: what the kernel sees](#k8s-pod-lifecycle/h-oomkilled-what-the-kernel-sees) · [Step 8: metrics and alerts that wake the right person](#services-observability/h-step-8-metrics-and-alerts-that-wake-the-right-person)

### Q422. Undisposed session timers pin classrooms

> **Scenario.** An edtech virtual-classroom service creates a `System.Threading.Timer` per classroom session for heartbeats and never disposes it when the session ends; ended sessions, with their audio buffers, never become collectible, and pods lose about 1 GB a day. Why do timers keep objects alive, and how do you fix the lifetime?

#### Architectural answer

**1. Root cause / core challenge**

The runtime keeps an active timer alive from a global timer queue. That queue holds the callback delegate and its `state`, and through them whatever they reference.

Learn adds a subtlety: a `Timer` object with no references *is* collectable, even while active. In .NET the public `Timer` wraps an internal holder whose finaliser removes the queue entry when the `Timer` itself is collected. So a timer nobody references cleans itself up. The bug here is a **cycle anchored at a GC root**:

- the timer queue (rooted) → the queue entry → the callback `session.SendHeartbeat` → the `ClassroomSession`;
- the `ClassroomSession` → its `_heartbeat` field → the `Timer`.

Because the session holds the timer, the `Timer` never becomes unreachable, its finaliser never runs, and the queue entry never goes away. Every ended session stays alive with its audio buffers and keeps sending heartbeats for a classroom that no longer exists.

As an illustration, 2 MB of buffers per session leaking 500 ended sessions a day per pod is 1 GB a day.

To prove it:

- `dotnet.timer.count` (the same value as `Timer.ActiveCount`) rises all day while live sessions stay flat.
- In a dump, `timerinfo` lists thousands of timers pointing at `SendHeartbeat`.
- `gcroot` on an ended `ClassroomSession` shows the path from the timer queue.

```mermaid
flowchart LR
  Q["Timer queue<br/>GC root"] --> E["Queue entry<br/>active timer"]
  E --> CB["Callback delegate"]
  CB --> S["Ended ClassroomSession"]
  S --> B["Audio buffers"]
  S --> T["Timer field"]
  T --> H["Timer holder<br/>finaliser never runs"]
  H --> E
```

*The session holds the timer that the queue uses to hold the session, so nothing in the cycle can ever be collected.*

**2. Production architectural fix**

1. **Contain.** Make `EndSession` dispose the timer, and deploy. Learn notes that callbacks can still fire after `Dispose()`. Use `Dispose(WaitHandle)`, which Learn says signals once all callbacks have completed, before you release the buffers, and make the callback check a `closed` flag.
2. **Tie the timer's lifetime to the session's.** `ClassroomSession` implements `IAsyncDisposable`. The hub that owns sessions disposes them on end, on disconnect timeout and on pod shutdown, from a `finally` block, not from the happy path only.
3. **Better: drop per-session timers.** Run one shared heartbeat scheduler, a `BackgroundService` with a single `PeriodicTimer`. Each tick, it walks a `ConcurrentDictionary` of live sessions. Ending a session is just `TryRemove`. There's no timer to forget, and the memory rule becomes "in the dictionary or gone".
4. **If a session needs its own cadence,** use an async loop: `using var t = new PeriodicTimer(period)` and `while (await t.WaitForNextTickAsync(session.Ended))`. Cancelling the session's token ends the loop, and `using` disposes the timer. The lifetime now lives in code you can read. `PeriodicTimer` also takes a `TimeProvider`, so tests can run time faster.
5. **Guardrails.**
   - Alert when `dotnet.timer.count` divided by active sessions drifts above 1.
   - In CI, open and close 10,000 sessions, force a GC, and assert that both counts return to baseline.

**3. Key trade-offs**

| Option | Gain | Cost |
| --- | --- | --- |
| Dispose per-session timer | Smallest change | Relies on every end path remembering to dispose |
| Shared scheduler | One timer, trivial lifetime | Heartbeats fire in waves. A slow send must not block the tick, so fan out with bounded concurrency |
| `PeriodicTimer` loop | Clear, cancellable | One pending await per session. Fine at thousands, measure at hundreds of thousands |
| Weak-reference callback | Library-safe | Harder to reason about. Hides the missing dispose instead of fixing it |

#### Follow-up question and quick answer

> **Follow-up:** Would `System.Timers.Timer` have avoided this?
>
> **Quick answer:** No. It uses a `System.Threading.Timer` internally, and its `Elapsed` handlers hold the session the same way. The fix is ownership: something with a clear end must dispose the timer, or no per-session timer should exist.

> 🔗 **Go deeper:** [Scaling WebSockets: the connection is state](#sd-scaling/h-scaling-websockets-the-connection-is-state) · [.NET in containers: GC settings that matter](#k8s-pod-lifecycle/h-net-in-containers-gc-settings-that-matter)

### Q423. Linked cancellation sources never disposed

> **Scenario.** A media firm's transcoding API creates a linked `CancellationTokenSource` from the request token and the host's stopping token on every request and never disposes it; after a week, each pod holds gigabytes of callback registrations. Why does this leak, and what is the fix?

#### Architectural answer

**1. Root cause / core challenge**

A linked source works by subscribing to its parents. In the .NET 10 source, `CreateLinkedTokenSource(token1, token2)` builds an internal `Linked2CancellationTokenSource` that calls `Register` on **both** parent tokens, passing itself as the callback state. Only its `Dispose` unregisters those callbacks. Nothing else does: not completion, not going out of scope, not the GC.

The two parents have very different lifetimes:

- **The request token.** Its source belongs to the request, so once the server is finished with that source, that half of the registration can be collected with it.
- **The host's stopping token** (`IHostApplicationLifetime.ApplicationStopping`, or a `BackgroundService` stopping token). It lives as long as the process. Its callback list holds a node for every linked source ever created. Each node roots the linked source, and through it every callback registered on the *linked* token: HTTP handler registrations, `Task.Delay` timers, and closures that capture job objects.

So each request leaves a small, permanent tail. As an illustration, about 1 KB rooted per request at 1 million requests a day per pod is about 7 GB after a week. Nothing is wrong with the GC. The memory is reachable from a root that never dies.

To prove it:

- In two `dotnet-gcdump` snapshots an hour apart, the counts of `Linked2CancellationTokenSource` and `CancellationTokenSource+CallbackNode` grow in step with request volume.
- `gcroot` on one of them leads back to the stopping token's source.
- `dotnet.gc.last_collection.heap.size` for `gen2` rises linearly. Unlike Q421, the GC heap *does* show this leak.

**2. Production architectural fix**

1. **Fix the line.** `using var linked = CancellationTokenSource.CreateLinkedTokenSource(ct, stopping);`. Disposing unregisters from both parents. Roll out and restart pods to clear what has already leaked.
2. **Ask whether you need the link at all.** In ASP.NET Core, when the host stops, Kestrel stops taking requests and aborts the ones still running after the shutdown timeout (30 s by default), and that abort cancels the request token. Linking the stopping token to request work only helps if you need to cancel *earlier* than that. Often you can pass `HttpContext.RequestAborted` alone.
3. **Move long work out of the request.** A transcode that outlives its HTTP request should be a job: the API writes to a queue, and a `BackgroundService` processes it under `stoppingToken`. Give each job one linked source with `CancelAfter(budget)`, created and disposed inside the job.
4. **Put a guardrail in the build.** Raise CA2000 ("Dispose objects before losing scope") to an error for `CancellationTokenSource`. Add a review rule too: a source you create, you dispose. A token you receive, you never dispose.
5. **Monitor.** Track gen2 heap size per pod against request count. A soak test that sends 100,000 requests and then forces a GC should leave no `Linked2CancellationTokenSource` instances behind.

```csharp
// Shape only
app.MapPost("/transcode", async (Job job, HttpContext http,
    IHostApplicationLifetime life, Transcoder t) =>
{
    using var linked = CancellationTokenSource.CreateLinkedTokenSource(
        http.RequestAborted, life.ApplicationStopping);
    linked.CancelAfter(TimeSpan.FromSeconds(20));
    return await t.RunAsync(job, linked.Token);
});
```

**3. Key trade-offs**

- **`using` everywhere** is nearly free. The only trap is disposing a source while work started with its token is still running in the background. Dispose only after you await that work.
- **Dropping the stopping-token link** simplifies the code, but in-flight requests then get the full shutdown timeout. That's fine if it is shorter than the pod's termination grace period.
- **Moving work to a queue** adds a component and changes the API to 202-and-poll. It's the right call when jobs often outlive client timeouts.

#### Follow-up question and quick answer

> **Follow-up:** If undisposed linked sources leak, why doesn't every `new CancellationTokenSource()` leak too?
>
> **Quick answer:** A plain source registers on no one, so when nothing references it the GC collects it. Only a source with a pending `CancelAfter` stays rooted, by its timer, until it fires or is disposed. The leak needs a long-lived parent holding a registration, and that is exactly what linking creates.

> 🔗 **Go deeper:** [Timeouts and deadlines](#services-resilience/h-timeouts-and-deadlines) · [The termination sequence: the race behind the 15-second errors](#k8s-pod-lifecycle/h-the-termination-sequence-the-race-behind-the-15-second-errors)

### Q424. Async-only writer behind a sync scope

> **Scenario.** A connected-car telemetry worker's buffered blob writer implements only `IAsyncDisposable`, but the worker disposes its per-batch DI scope with a plain `using`, which throws at disposal and skips the final flush; about 0.2% of readings are lost at every shutdown. What went wrong, and how do you make disposal safe for async resources?

#### Architectural answer

**1. Root cause / core challenge**

The DI container has two disposal paths, and the worker chose the wrong one.

A plain `using` on an `IServiceScope` calls the scope's synchronous `Dispose`. In the .NET 10 source, that method walks the scope's disposables. For any that is not `IDisposable`, it throws `InvalidOperationException` with the message "'BufferedBlobWriter' type only implements IAsyncDisposable. Use DisposeAsync to dispose the container." The writer's `DisposeAsync`, where its final flush lives, never runs.

Why only at shutdown? A likely path, which you should confirm in the logs:

- In normal batches, the code calls `FlushAsync` explicitly before the scope ends. The exception at disposal is caught and logged by the loop, and the team learns to treat it as noise.
- On SIGTERM, the stopping token cancels the batch mid-write. The explicit flush is skipped, and the code relies on disposal to flush. Disposal throws, and the buffered tail is lost: about 0.2% of a shutdown window's readings.
- Learn's `DisposeAsync` guidance warns about exactly this. If a type implements `IAsyncDisposable` but not `IDisposable` and a consumer calls only `Dispose`, the resource leaks.

There's a second race. The generic host's `ShutdownTimeout` and Kubernetes' `terminationGracePeriodSeconds` both default to 30 s. Even a correct flush can be cut off by SIGKILL.

To prove it:

- Logs show the `InvalidOperationException` at every shutdown.
- The count of readings accepted minus readings committed, per pod, jumps only at pod termination.
- The loss lines up with rollouts and scale-in events.

**2. Production architectural fix**

1. **Use the async path.** Write `await using var scope = scopeFactory.CreateAsyncScope();`. `AsyncServiceScope` calls the container's `DisposeAsync`, which awaits each service's `DisposeAsync`.
2. **Flush explicitly, with its own deadline.** Don't make disposal your commit point. In a `finally` block, call `await writer.FlushAsync(flushCts.Token)`, where `flushCts` is a *new* source with `CancelAfter(10 s)`, not the already-cancelled stopping token.
3. **Make the writer safe under both disposal paths.** Implement both interfaces, following Learn's pattern. `DisposeAsync` flushes. `Dispose` does a bounded best-effort synchronous flush, or records the dropped count as a metric and logs it at error level. It must never be silent.
4. **Make loss recoverable, not just rare.** Checkpoint the source (Event Hubs or IoT Hub) only after the blob commit succeeds, as in [Q283](#sa-m06/h-q283-checkpoint-ahead-of-parallel-purchase-credits). Then readings that a SIGKILL drops are delivered again on restart. Name blobs by partition and offset range so a replay overwrites instead of duplicating.
5. **Order the shutdown budget.** Flush deadline < `HostOptions.ShutdownTimeout` < `terminationGracePeriodSeconds`, for example 10 s < 25 s < 45 s (illustrative). Stop pulling new batches first.
6. **Guardrails.**
   - Track readings accepted, committed and dropped at shutdown as metrics, and reconcile per device hour.
   - A test starts the host, writes 1,000 readings, sends SIGTERM and asserts that 1,000 are committed.

```csharp
// Shape only
await using var scope = scopes.CreateAsyncScope();
var writer = scope.ServiceProvider.GetRequiredService<BufferedBlobWriter>();
try { await ProcessBatchAsync(batch, writer, stoppingToken); }
finally
{
    using var flushCts = new CancellationTokenSource(TimeSpan.FromSeconds(10));
    await writer.FlushAsync(flushCts.Token);   // commit point
    await checkpointer.CheckpointAsync(batch.LastOffset, flushCts.Token);
}
```

**3. Key trade-offs**

| Choice | Gain | Cost |
| --- | --- | --- |
| `CreateAsyncScope` | Correct disposal | Every caller must use `await using`, so enforce it in review or with an analyser |
| Sync `Dispose` that flushes | Safe under old callers | A blocking call on shutdown. Keep it bounded |
| Checkpoint after commit | Loss becomes replay | Duplicates on restart, so writes must be idempotent |
| Longer grace period | Room to flush | Slower rollouts and scale-in |

#### Follow-up question and quick answer

> **Follow-up:** Why not make the writer a singleton so the host disposes it asynchronously at shutdown?
>
> **Quick answer:** The host disposes the root provider asynchronously, so a singleton would flush, but only at the very end and inside the same 30 s budget. You'd also lose per-batch commit points, so a crash mid-run still loses the whole buffer. Keep the explicit flush and checkpoint per batch. Disposal is the backstop, not the commit.

> 🔗 **Go deeper:** [5. C#: probe endpoints and graceful shutdown in ASP.NET Core](#k8s-pod-lifecycle/h-5-c-probe-endpoints-and-graceful-shutdown-in-asp-net-core) · [Graceful shutdown: leaving without slamming the door](#sd-scaling/h-graceful-shutdown-leaving-without-slamming-the-door) · [Q95. Dapr orders lost on Container Apps scale-in](#sa-m02/h-q95-dapr-orders-lost-on-container-apps-scale-in)

### Q425. Card data and API keys in crash dumps

> **Scenario.** A payments processor's AKS crash dumps are uploaded automatically to a shared storage account for vendor support, and an internal audit finds card-scheme API keys and decrypted card numbers as plain strings in the heap. How do you reduce secret exposure in .NET process memory, and what must change about dump handling?

#### Architectural answer

**1. Root cause / core challenge**

There are two failures: what the process holds, and where its memory goes.

- **Managed strings can't be wiped.** Learn's `SecureString` remarks say a `String` is immutable and you can't control when it leaves memory. Because string memory isn't pinned, the GC may *copy* it when compacting. Every `Substring`, JSON property, log template and header value of a PAN or an API key creates another copy. Even after collection, the bytes stay in freed heap memory until something overwrites them.
- **The dumps captured everything.** When `DOTNET_DbgEnableMiniDump=1`, `DOTNET_DbgMiniDumpType` defaults to `2` (`Heap`): "all memory except for mapped images". The platform then copied those dumps automatically to a shared account that a vendor can read. In practice, that is an uncontrolled copy of cardholder data and live credentials.

`SecureString` is not the answer. Learn recommends against it for new development and points to "an opaque handle to credentials that are stored outside of the process".

To prove it:

- Check the pod spec for the `DOTNET_Dbg*` variables.
- Run `strings` over a sample dump and match a card-number pattern.
- Review the storage account's access logs to see who has read the dumps.

**2. Production architectural fix**

1. **Contain (incident).** Stop the upload job. Move the existing dumps into a locked container, restrict access to the incident team, then delete them under your retention and evidence rules. Rotate every card-scheme API key that appears in them, and follow your incident process for PAN exposure. That includes asking your QSA (PCI assessor) whether dumps that hold PANs count as stored account data and bring the storage account into PCI DSS scope. They very likely do.
2. **Collect smaller dumps by default.** Set `DOTNET_DbgMiniDumpType=3` (`Triage`). Learn describes it as `Mini` with "personal user information, such as paths and passwords" removed. That isn't a PAN scrubber: stacks are still included, and a `stackalloc` buffer is still visible. Take `Heap` or `Full` dumps only on demand, with an approved break-glass request.
3. **Keep dumps in a locked-down store.** Use a dedicated storage account with a private endpoint, Entra-only access (shared keys disabled), customer-managed keys and diagnostic logs. Grant just-in-time access through PIM, and auto-delete after a short window (14 days, illustrative).
4. **Never hand raw dumps to the vendor.** Analyse them in-house and share stacks, `dumpheap -stat` output and exception details.
5. **Keep PANs out of this service.** Tokenise at the edge. This service handles tokens, and a small, separately scoped tokenisation service detokenises only when sending to the scheme. Keep keys in Key Vault Premium or Managed HSM, and run encrypt, decrypt, unwrap and sign operations *in the service*, so key-encryption keys never enter process memory.
6. **Isolate the secrets that must exist.** Move scheme calls into a small egress process or sidecar with dumps disabled. Have it fetch the API key from Key Vault through managed identity. An HTTP header ends up as a string anyway, so shrink its lifetime and its blast radius rather than pretending you can hide it.
7. **Where a PAN must be decrypted in managed code,** decrypt into a pinned buffer (`GC.AllocateArray<byte>(n, pinned: true)`) so compaction can't copy it. Parse it with `Utf8JsonReader` into spans, never into `string`. Wipe it in `finally` with `CryptographicOperations.ZeroMemory`. When you return pooled buffers, pass `clearArray: true`.

```mermaid
flowchart LR
  P["Payments pod<br/>tokens only"] --> T["Tokenisation service<br/>no dumps"]
  T --> K["Key Vault"]
  P -- "Triage dumps only" --> S["Storage Account<br/>private, CMK, 14-day delete"]
  S --> A["Incident team via PIM"]
  A -- "stacks and stats, never raw dumps" --> V["Vendor"]
```

*PANs and keys stay in the tokenisation service, and only small, redacted artefacts reach the vendor.*

**3. Key trade-offs**

- **Triage dumps** often can't explain heap-related crashes. You'll sometimes need a controlled `Heap` dump, which needs a process, not a default.
- **Remote key operations** add latency and a call to Key Vault for each operation, with throttling limits. Cache data-encryption keys wrapped, and unwrap them sparingly.
- **Zeroing buffers** narrows the exposure window but can't remove copies in libraries you don't own. That's why architecture (tokenisation and isolation) matters more than code hygiene.

#### Follow-up question and quick answer

> **Follow-up:** Can't you just turn crash dumps off?
>
> **Quick answer:** For the tokenisation and egress processes, yes. For the main service, Triage dumps keep crash diagnosis at low risk. The audit finding is about default dump depth and uncontrolled sharing, not about dumps existing.

> 🔗 **Go deeper:** [Key Vault: for the secrets that must exist](#sec-managed-identity/h-key-vault-for-the-secrets-that-must-exist) · [PCI scope reduction: don't protect card numbers you never touch](#ea-governance/h-pci-scope-reduction-don-t-protect-card-numbers-you-never-touch) · [Template 5: leaked-secret runbook](#sec-managed-identity/h-template-5-leaked-secret-runbook)

## GC modes, generations, LOH/POH and container memory limits (Q426–Q435)

### Q426. Disabling DATAS sizes the GC to the node

> **Scenario.** After a .NET 10 upgrade, a retail order-service team disabled DATAS for a slightly better load-test score; now its 60 pods per 64-core AKS node, with no CPU limits, each hold 1.8 GB at 50 RPS, and nodes evict pods. Why is the GC sizing itself to the node, and what is the fix?

#### Architectural answer

**1. Root cause / core challenge**

The team switched off the one feature that sized the heap to the app, then gave the GC nothing else to size against.

- **Server GC scales with CPUs, not with load.** Server GC is the default for ASP.NET Core apps. Learn says Server GC gives each logical CPU its own heap and dedicated GC thread, and sets its allocation budget "based on throughput, not application size". With no CPU limit and no affinity, the process may use all 64 cores, so each pod gets 64 heaps, each with its own gen0 budget. That is why 50 RPS needs 1.8 GB.
- **DATAS was the brake.** DATAS has been on by default since .NET 9, but only for Server GC. It starts with one heap, adds heaps only when the GC cost demands it, and caps the gen0 budget from the long-lived data size. Many teams first meet it on the .NET 8 to .NET 10 jump, so the density plan of 60 pods per node was probably made against DATAS-sized pods.
- **The node maths fails.** 60 × 1.8 GB = 108 GB before the OS and system pods. On top of that run 60 × 64 = 3,840 heaps, each with a GC thread and a background GC thread, on 64 cores. When node memory runs short, the kubelet evicts first the pods whose usage most exceeds their requests. These pods have low requests, so they go first.
- **The load-test gain was small.** On Learn's benchmarks, DATAS cost 2–3% peak RPS for over 80% less working set.

To prove it:

- Log `GC.GetConfigurationVariables()` at start-up. Expect a heap count of 64 and no hard limit.
- Compare `dotnet.gc.last_collection.memory.committed_size` with the pod's memory request.
- Check kubelet eviction events against `container_memory_working_set_bytes`.

**2. Production architectural fix**

1. **Turn DATAS back on.** Remove `DOTNET_GCDynamicAdaptationMode=0`, or `System.GC.DynamicAdaptationMode` in the runtime config. This is a config-only rollout, so canary it on one node pool first.
2. **Give every pod a memory contract.** Set the memory request to the measured steady-state working set plus headroom, and set the limit equal to the request. In a container with a memory limit, the default heap hard limit is 75% of that limit, so the GC finally knows its box. Memory request equal to limit also keeps a pod from being the first to be evicted.
3. **Bound the CPUs the runtime sees.** Choose one way:
   - Set a CPU limit (`Environment.ProcessorCount` becomes the limit rounded up). Watch CFS throttling ([Q51](#sa-m02/h-q51-payment-p99-spikes-on-a-shared-pool)).
   - Keep no CPU limit and let DATAS choose the heap count.
   - If you must stay on classic Server GC, set `GCHeapCount` together with `GCNoAffinitize=true`. With affinity left on, every pod pins its GC threads to processors 0 to n-1, so 60 pods pile onto the same cores. Setting `GCHeapCount` also disables DATAS.
4. **Fix the benchmark.** Re-run the load test at production density: 60 pods on one node, with p99 and memory per pod, not peak RPS from one pod on an idle node.
5. **Add guardrails.** Reject Deployments without memory requests and limits, log the GC mode and heap count at start-up, and alert when GC committed memory passes the request.

```yaml
# Shape only: illustrative sizes, measure your own
resources:
  requests: { cpu: "500m", memory: "1Gi" }
  limits:   { memory: "1Gi" }        # GC hard limit defaults to 75% = 768 MiB
env:
  - name: DOTNET_GCDynamicAdaptationMode
    value: "1"                       # or remove the override entirely
```

**3. Key trade-offs**

| Option | Gain | Cost |
| --- | --- | --- |
| DATAS on, no CPU limit | Heap tracks live data; no throttling | A few per cent peak throughput; heap count ramps on bursts |
| CPU limit | Bounds heaps, threads and the thread pool | CFS throttling at the limit |
| `GCHeapCount` with no affinity | Predictable classic Server GC | DATAS disabled; you own the tuning |
| Workstation GC | Smallest footprint; Learn suggests it for hundreds of instances | One heap; slower GCs on big heaps |

#### Follow-up question and quick answer

> **Follow-up:** Why not keep DATAS off and just set `GCHeapHardLimit` to 1 GB?
>
> **Quick answer:** The cap bounds the commit, but each pod still runs 64 heaps and about 128 GC threads. As the heap nears the cap, the GC collects harder and harder. You swap evictions for GC CPU burn and possible OOM exceptions. Heap count is the real lever, and DATAS sets it for you.

> 🔗 **Go deeper:** [.NET in containers: GC settings that matter](#k8s-pod-lifecycle/h-net-in-containers-gc-settings-that-matter) · [Requests and limits: the reservation and the bouncer](#k8s-pod-lifecycle/h-requests-and-limits-the-reservation-and-the-bouncer) · [CFS throttling: why a CPU limit hurts when the node is idle](#k8s-pod-lifecycle/h-cfs-throttling-why-a-cpu-limit-hurts-when-the-node-is-idle)

### Q427. DATAS versus Server GC for burst latency

> **Scenario.** A sports-streaming platform's live-scores service moved to .NET 10, and memory fell 60% but burst p99 rose from 8 ms to 14 ms; the SRE lead wants DATAS switched off fleet-wide. What is DATAS trading away, and how do you choose per service between DATAS, classic Server GC and Workstation GC?

#### Architectural answer

**1. Root cause / core challenge**

DATAS is doing what it was designed to do: it trades a small, bounded amount of throughput for a heap sized to the app. The live-scores service hits the two moments where that trade shows.

- **A fixed GC cost target.** DATAS aims for a Throughput Cost Percentage (TCP) of 2% by default. TCP counts GC pauses plus the time allocations wait. To keep the heap near the long-lived data size, it uses smaller gen0 budgets, so Learn's benchmarks show far more gen0 and gen1 GCs.
- **Ramp-up during bursts.** Learn says DATAS starts with one heap. When load goes from light to heavy, it "takes a few GCs" before the heap count rises, and allocating threads wait in the meantime. A goal turns a quiet service into a burst within a second. That is exactly the case where the burst p99 grows from 8 ms to 14 ms while the steady-state p50 doesn't move.
- **The prize is real.** A 60% cut in memory across the fleet means fewer nodes. Switching DATAS off everywhere throws that away to fix one service's p99.

To prove the 6 ms is GC:

- Capture a `dotnet-trace` with GC events across a burst. Line up pause times and heap-count changes with slow requests.
- Watch `dotnet.gc.collections` (gen0) and the rate of `dotnet.gc.pause.time` during bursts, compared with quiet periods.
- Canary one pod with DATAS off. If its burst p99 doesn't recover, the cause is elsewhere, for example thread-pool injection.

**2. Production architectural fix**

1. **Decide against the SLO, per service.** If 14 ms is still inside the live-scores latency objective, keep DATAS and bank the memory.
2. **Tune DATAS before abandoning it.**
   - Lower `GCDTargetTCP`, for example to 1. DATAS then accepts less GC cost and grows sooner. The GC team suggests this for throughput-sensitive apps.
   - In .NET 10, `GCDGen0GrowthPercent` and `GCDGen0GrowthMinFactor` raise the gen0 budget ceiling, so you get fewer GCs per burst.
   - Re-measure the burst p99 and the memory after each change.
3. **Use classic Server GC only where it earns its memory.** That means latency-critical, burst-heavy services with dedicated headroom. Set `GCDynamicAdaptationMode=0`, a memory limit (so the 75% default hard limit applies), and a bounded heap count, as in [Q426](#sa-m09/h-q426-disabling-datas-sizes-the-gc-to-the-node).
4. **Use Workstation GC for small replicas.** It suits services on about one vCPU, or with many replicas and low allocation rates. Learn notes that the runtime always uses Workstation GC on a machine with one logical CPU.
5. **Make the choice a declared, tested setting.** Record the GC mode per service in its deployment manifest. Run a burst load test, not a steady-rate test, in CI, and gate on burst p99 and memory per replica.

```mermaid
flowchart TD
  A["Service p99 regressed after DATAS"] --> B{"Still inside the SLO?"}
  B -->|"Yes"| K["Keep DATAS<br/>bank the memory"]
  B -->|"No"| C["Tune DATAS<br/>lower TCP, raise gen0 budget"]
  C --> D{"Burst p99 back in the SLO?"}
  D -->|"Yes"| K
  D -->|"No"| E{"Dedicated memory headroom?"}
  E -->|"Yes"| F["Classic Server GC<br/>memory limit, bounded heaps"]
  E -->|"No"| G["Scale out or pre-scale<br/>before known peaks"]
  H["About one vCPU or many small replicas"] --> W["Workstation GC"]
```

*Tuning comes before opting out, and the fleet default stays DATAS.*

**3. Key trade-offs**

- **DATAS, tuned:** keeps most of the memory saving, but a lower TCP means a larger heap. Measure the result; don't assume it.
- **Classic Server GC:** fastest under sustained bursts, but its heap scales with cores. Without limits it repeats Q426.
- **Workstation GC:** smallest and simplest. A single GC thread makes large heaps pause longer.
- **Per-service modes:** add configuration drift. Keep one default (DATAS) and a short, reviewed list of exceptions.

#### Follow-up question and quick answer

> **Follow-up:** Kick-offs are scheduled. Can you avoid the ramp-up instead of disabling DATAS?
>
> **Quick answer:** Yes. Scale replicas out on a schedule before kick-off, so each pod's burst share is smaller. Keep the tuned TCP, so DATAS grows heaps sooner. Learn documents no setting that pins DATAS to a minimum heap count, so pre-scaling the replicas is the reliable lever.

> 🔗 **Go deeper:** [.NET in containers: GC settings that matter](#k8s-pod-lifecycle/h-net-in-containers-gc-settings-that-matter) · [SLIs, SLOs, SLAs and error budgets](#services-scale/h-slis-slos-slas-and-error-budgets) · [Overprovisioning: keeping staff in the back room](#k8s-autoscaling/h-overprovisioning-keeping-staff-in-the-back-room)

### Q428. OOMKilled with a small managed heap

> **Scenario.** A SaaS document-conversion service on AKS is OOMKilled at a 4 GiB limit while its managed heap never exceeds 2.2 GB; it uses a native PDF library and runs 300 threads. Why does the GC's heap hard limit not protect you, and how do you budget managed, native and stack memory in a container?

#### Architectural answer

**1. Root cause / core challenge**

The kernel and the GC count different things.

- **The GC limit covers the GC only.** Learn defines the heap hard limit as the maximum commit for "the GC heap and GC bookkeeping". In a container with no explicit setting, it defaults to 75% of the limit, here 3 GiB. The managed heap at 2.2 GB is comfortably inside it, so the GC sees nothing wrong.
- **The kernel counts everything.** The cgroup charges the whole process: native heap allocations from the PDF library, thread stacks, JIT-compiled code, runtime data structures and memory-mapped files. A 4 GiB limit is about 4.29 GB. With 2.2 GB managed, roughly 2.1 GB is left, and the native side exceeded it.
- **Thread stacks.** Learn says the default stack for .NET threads on Linux is 8 MB. Pages are committed only when touched, so 300 threads don't cost 2.4 GB up front. A PDF renderer that recurses deeply on complex documents touches far more than a web handler, though.
- **Native memory scales with concurrency.** 300 threads suggests 300 conversions can run at once. Native memory per conversion × concurrency is the real curve, and nothing bounds it. glibc can also keep per-thread malloc arenas that hold freed memory.

To prove it:

- Compare `dotnet.process.memory.working_set` with `dotnet.gc.last_collection.memory.committed_size`. The gap is non-GC memory, and it should rise with active conversions.
- `dotnet-gcdump` will look innocent, because it sees only managed objects.
- Read `/proc/<pid>/smaps_rollup` or run `pmap` in the pod to see anonymous native regions.
- Plot the number of conversions in flight against the gap.

**2. Production architectural fix**

1. **Bound concurrency now.** Put conversions behind a bounded `Channel<T>` or a `SemaphoreSlim` of N per pod. Derive N from the measured native peak per document: N = (limit − managed cap − stacks − runtime overhead − headroom) ÷ native peak per job. Reject or queue the rest. Replace the 300 blocking threads with N workers.
2. **Budget explicitly.** Write the budget down and enforce each line:
   - **Managed:** set `System.GC.HeapHardLimitPercent` (for example 40%) so the GC defends its share and collects before it crowds native memory.
   - **Stacks:** in .NET 10, `System.Threading.DefaultStackSize` sets the stack size for threads the runtime creates. Threads the native library creates keep their own size.
   - **Native:** N × the measured peak per job.
   - **Headroom:** 10–15% (illustrative) for the runtime, JIT code and spikes.
3. **Release native memory on time.** Dispose every library handle in `using` blocks. Never leave it to finalisers. If small managed wrappers hold large native buffers, call `GC.AddMemoryPressure`, so the GC knows what they cost.
4. **Isolate the native library.** Run conversions in a separate worker Deployment fed by Service Bus. A native leak or bad document then OOMKills a worker, the message retries, and the API stays up. Recycle workers after a set number of jobs if the library leaks slowly. Consider `MALLOC_ARENA_MAX` for arena bloat, and load test before you rely on it.
5. **Add guardrails.** Alert on working set minus GC committed. Run a pathological-document load test at full N. Set the memory request equal to the limit.

```json
// runtimeconfig.template.json. Shape only: values illustrative
{
  "configProperties": {
    "System.GC.HeapHardLimitPercent": 40,
    "System.Threading.DefaultStackSize": 1048576
  }
}
```

**3. Key trade-offs**

- **A concurrency cap** lowers peak throughput per pod. Scale out on queue depth instead (KEDA), which costs more pods but keeps each one predictable.
- **A lower GC limit** means more frequent GCs when the managed side is busy. Measure the `% time in GC`.
- **Smaller stacks** risk a stack overflow on deeply nested documents, which kills the process. Test with the worst documents you have.
- **A separate worker process** adds a queue, a deployment and serialisation cost. It is worth it whenever native code can take the process down.

#### Follow-up question and quick answer

> **Follow-up:** Why not just raise the limit to 8 GiB?
>
> **Quick answer:** Unbounded concurrency means native memory grows with load, so a bigger limit only moves the cliff, and a slow native leak still reaches it. Raise the limit only after N is bounded and the budget is measured. Then the right size is arithmetic, not hope.

> 🔗 **Go deeper:** [OOMKilled: what the kernel sees](#k8s-pod-lifecycle/h-oomkilled-what-the-kernel-sees) · [.NET in containers: GC settings that matter](#k8s-pod-lifecycle/h-net-in-containers-gc-settings-that-matter) · [Flex concurrency versus instance memory](#sa-m01/h-q18-flex-concurrency-versus-instance-memory-for-images)

### Q429. Keeping a 3 GB catalogue in process

> **Scenario.** An e-learning platform wants its 3 GB course catalogue cached in process on 4 GiB Container Apps replicas to avoid Azure Managed Redis costs; a pilot shows back-to-back Gen2 collections and 70% lower throughput long before any OOM. Do you keep it in process, shrink it or move it out?

#### Architectural answer

**1. Root cause / core challenge**

The cache doesn't just use the heap; it is the heap.

- **It fills the GC's whole allowance.** In a container, the default heap hard limit is 75% of the memory limit: 0.75 × 4 GiB = 3 GiB. The catalogue alone takes roughly all of that. Every request's short-lived allocations have to fit in what is left, so the GC runs out of room constantly.
- **High memory load makes the GC aggressive.** Learn says that when memory load reaches 90% (the default `GCHighMemPercent`), the GC becomes more aggressive about full, compacting GCs. In a container, "physical memory" means the container limit. A 3 GB cache plus runtime overhead sits near that line permanently.
- **A full GC costs time in proportion to the live data.** Each gen2 collection must mark the whole 3 GB object graph: millions of objects and references. Back-to-back gen2s spend the CPU that should serve requests. That is the 70% throughput loss, long before any OOM.
- **A refresh doubles it.** Rebuilding the catalogue briefly needs the old and new copies together, about 6 GB in a 4 GiB box.
- **The memory is paid for N times.** Every replica holds its own 3 GB copy, so ten replicas pay for 30 GB to cache one catalogue.

To prove it:

- Watch `dotnet.gc.collections` for gen2.
- Compare `dotnet.gc.last_collection.heap.size` for gen2 with the hard limit.
- Read the trigger reasons in a `dotnet-trace` GC capture.
- Note that throughput recovers when the cache is disabled.

**2. Production architectural fix**

**Shrink, then move out, then keep a small hot tier in process.**

1. **Measure what the 3 GB is.** Often it is object overhead: strings, lists and navigation graphs. The serialised catalogue may be a fraction of that. Store reference-free representations (arrays of structs, or serialised `byte[]` blobs per course), so the GC has less to trace. The LOH guide notes that arrays without references need no tracing. Use frozen or read-only collections for lookups.
2. **Put the full catalogue in Azure Managed Redis as L2, behind HybridCache.** HybridCache gives you an in-process L1, an out-of-process L2 and stampede protection: one factory call per key per instance. Note two limits. `MaximumPayloadBytes` defaults to 1 MB, so cache per course or per page, not the whole catalogue. And invalidation doesn't reach other servers' L1, so keep `LocalCacheExpiration` short.
3. **Size L1 for the hot set.** If 5% of courses serve most traffic (measure it), L1 holds maybe 150 MB (illustrative), which the GC handles easily. Mark cached types `sealed` with `[ImmutableObject(true)]`, so HybridCache can reuse instances instead of deserialising on every hit.
4. **Serve what you can from the edge.** Catalogue pages change rarely. Rendered pages or JSON can be cached at Azure Front Door, which takes load off every tier.
5. **Add guardrails.** A budget test in CI: gen2 rate and `% time in GC` under load, with an alert when the gen2 heap passes 40% of the container limit (illustrative).

```csharp
// Shape only: check names on Learn's HybridCache page
builder.Services.AddStackExchangeRedisCache(o =>
    o.Configuration = builder.Configuration.GetConnectionString("catalogue"));
builder.Services.AddHybridCache(o =>
{
    o.DefaultEntryOptions = new HybridCacheEntryOptions
    {
        Expiration = TimeSpan.FromHours(6),
        LocalCacheExpiration = TimeSpan.FromMinutes(5)
    };
});
```

**3. Key trade-offs**

| Option | Gain | Cost |
| --- | --- | --- |
| In process, 3 GB | No network hop | GC thrash, N copies, unsafe refresh |
| Bigger replicas (Dedicated profile) | Quick relief | Pays N × 3 GB; gen2 still marks 3 GB |
| Shrunk L1 plus Managed Redis L2 | One shared copy, stable GC | Redis tier cost, a network hop per L1 miss, serialisation |
| Off-heap or memory-mapped file | No GC tracing | Custom code, harder updates |

The cost argument is replica memory × N against one Redis instance with a replica for high availability. Redis wins as soon as N is more than a handful.

#### Follow-up question and quick answer

> **Follow-up:** A course page needs 40 catalogue lookups. Won't Redis make it slower?
>
> **Quick answer:** Forty sequential round trips is a modelling problem. Cache the composed page or course aggregate as one entry, and let L1 absorb the hot ones. For the rest, batch reads with a multi-get. One L2 round trip per page is cheaper than 70% of your throughput lost to gen2.

> 🔗 **Go deeper:** [Code: caching with Azure Managed Redis](#services-data/h-code-caching-with-azure-managed-redis) · [Caching at every layer](#services-scale/h-caching-at-every-layer) · [.NET in containers: GC settings that matter](#k8s-pod-lifecycle/h-net-in-containers-gc-settings-that-matter)

### Q430. LOH churn from buffered photo uploads

> **Scenario.** A UK online estate agency's photo-upload API reads each 2–20 MB upload into a fresh `byte[]`; at weekend peaks, Gen2 collections run every few seconds, most of the heap is fragmented free space, and p99 reaches 3 s. What is happening in the large object heap, and how do you redesign the buffering?

#### Architectural answer

**1. Root cause / core challenge**

Every upload makes several short-lived large objects, and the LOH is the most expensive place to put garbage.

- **Every buffer is a large object.** Objects of 85,000 bytes or more go on the LOH. Every 2–20 MB buffer qualifies. If the code first copies the request into a `MemoryStream` and then calls `ToArray()`, the stream grows by doubling, so one upload can allocate several large arrays plus the final copy.
- **LOH allocations trigger gen2.** Learn says the LOH is collected only with gen2. When LOH allocations exceed the LOH budget, a gen2 GC runs, even though gen2 itself barely changed. In a trace, these GCs show the trigger reason `AllocLarge`.
- **Sweeping leaves gaps.** By default the GC sweeps the LOH into a free list rather than compacting it. Mixed 2–20 MB sizes leave holes that the next 18 MB request can't use, so the heap grows and most of it is free space.
- **Clearing costs time too.** The runtime zeroes every new object. Learn estimates about 16 ms to clear one 16 MB object on a 2 GHz machine, before any GC.

The p99 of 3 s comes from requests that wait behind repeated gen2 pauses, on top of the copying and clearing.

To prove it:

- Watch `dotnet.gc.last_collection.heap.fragmentation.size` and `heap.size` for `gc.heap.generation=loh`, and the gen2 rate.
- Capture `dotnet-trace` GC events and confirm the trigger reason is AllocLarge with low LOH survival.
- Use the allocation stacks to point at the upload handler.

**2. Production architectural fix**

1. **Stop buffering whole files in the API.** The durable fix is the Valet Key pattern from [Q159](#sa-m04/h-q159-slow-mobile-uploads-time-out-at-the-edge). The API issues a short-lived, single-blob, create-and-write user delegation SAS, and the browser uploads straight to Blob Storage. The photo bytes never enter the .NET heap.
2. **If the API must proxy, stream.** Disable form model binding. Read multipart sections with `MultipartReader`, and pass each section's stream to `BlobClient.UploadAsync` with bounded transfer options. Learn's upload guide warns that buffered `IFormFile` uploads spill to disk above 64 KB and that a single `MemoryStream` is unsuitable for files over 50 MB. Check with a GC trace that the SDK's chunk buffers don't become fresh LOH arrays.
3. **Pool what you must hold.** Thumbnail and EXIF work happens later, in a Blob-triggered worker, and needs bytes in memory. There, use `RecyclableMemoryStream`, which pools blocks to avoid LOH allocations (treat `ToArray()` as a bug), or an `ArrayPool<byte>` sized for the largest photo. Cap how many photos one worker processes at once.
4. **Defragment once, after the fix.** Set `GCSettings.LargeObjectHeapCompactionMode = CompactOnce` during a quiet period to reclaim the holes left behind. Don't schedule it: a full blocking compaction of a large LOH is itself a pause.
5. **Add guardrails.** Alert on the LOH fragmentation ratio and on gen2 GCs per minute. Add a code-review rule against `ToArray()` and fresh `new byte[]` in request paths. Run a weekend-peak load test with real photo sizes.

```mermaid
flowchart LR
  subgraph before["Before"]
    B1["Request body"] --> B2["MemoryStream grows by doubling"]
    B2 --> B3["ToArray copy, 2 to 20 MB"]
    B3 --> B4["LOH budget exceeded<br/>gen2 GC"]
  end
  subgraph after["After"]
    A1["API issues single-blob SAS"] --> A2["Browser uploads directly"]
    A2 --> A3["Storage Account"]
    A3 --> A4["Worker with pooled buffers"]
  end
```

*After the fix, the API handles only a SAS, and a bounded worker touches the pixels.*

**3. Key trade-offs**

- **Valet Key** moves validation to after the upload. You need a quarantine container, a malware scan and size checks on `BlobCreated` before a photo goes live.
- **Streaming through the API** keeps one trust boundary but keeps the API in the data path. Its bandwidth and connection time still scale with photo size.
- **Pools** hold memory even when idle, and a rented buffer that is returned twice or used after return corrupts data. Wrap rent and return in `using`-style helpers.
- **`GCConserveMemory` (1–9)** makes the GC compact the LOH automatically when it is too fragmented. That helps as a backstop, but it costs more GCs and doesn't stop the churn.

#### Follow-up question and quick answer

> **Follow-up:** Why not raise `GCLOHThreshold` above 20 MB so the buffers stay in gen0?
>
> **Quick answer:** Then 20 MB arrays burn through the gen0 budget in a few requests, so you trade gen2s for a storm of gen0 and gen1 GCs. Any buffer that survives a GC is copied during compaction. The zeroing cost doesn't change, and the runtime may cap the value anyway. Raising the threshold moves the churn; only streaming or pooling removes it.

> 🔗 **Go deeper:** [.NET in containers: GC settings that matter](#k8s-pod-lifecycle/h-net-in-containers-gc-settings-that-matter) · [Slow mobile uploads time out at the edge](#sa-m04/h-q159-slow-mobile-uploads-time-out-at-the-edge)

### Q431. Mid-life crisis objects in an ad bidder

> **Scenario.** An ad-tech bidder keeps each auction's state in memory for 60 seconds before dropping it; the objects survive into Gen2, and full blocking collections every 90 seconds add 250 ms stalls that miss the 100 ms bid deadline. What GC pattern is this, and how do you change object lifetimes to fix it?

#### Architectural answer

**1. Root cause / core challenge**

This is the **mid-life crisis** pattern. The generational GC bets that objects die young or live for ever. Auction state does neither: it survives enough Gen0 and Gen1 collections to be promoted to Gen2, then dies. Only a Gen2 GC, which is a full collection, can reclaim it.

Three costs pile up:

- **Every ephemeral GC copies the auction state.** GC work is roughly proportional to the memory that survives, so Gen0 and Gen1 pauses grow too.
- **Gen2 fills with short-lived garbage.** At an illustrative 20,000 auctions a second × 60 s × 2 KB, about 2.4 GB of Gen2 turns over every minute. The Gen2 budget runs out every 90 seconds or so.
- **Background GC cannot fix it.** It marks Gen2 concurrently but only sweeps, so dead auction state leaves holes. When fragmentation makes it worthwhile, the GC chooses a full blocking, compacting collection: your 250 ms stall.

To prove it:

- `dotnet-trace collect --profile gc-collect` (low overhead). In PerfView's GCStats, look for Gen2 GCs marked as blocking rather than background. Check high Gen1 survival rates and the promoted MB on each Gen1 GC.
- In the .NET 9+ runtime metrics, compare `dotnet.gc.collections` for `gen2` with `dotnet.gc.last_collection.heap.fragmentation.size` for `gen2`, which should rise between full GCs.
- Line up `dotnet.gc.pause.time` with bid timeouts per minute. The two spikes should match.

```mermaid
flowchart LR
  A["Bid request<br/>auction state allocated"] --> B["Frequent Gen0 GCs"]
  B -->|"still referenced"| C["Promoted to Gen1"]
  C -->|"still referenced"| D["Promoted to Gen2"]
  D -->|"60 s later"| E["State dropped<br/>dead in Gen2"]
  E --> F["Background GC sweeps<br/>holes, no compaction"]
  F --> G["Fragmentation and budget<br/>trigger full blocking GC"]
  G --> H["250 ms pause<br/>bids miss the deadline"]
```

*The objects are too old for cheap Gen0 collection and too young to stay in Gen2.*

**2. Production architectural fix**

1. **Mitigate tonight.** Check that background GC (`System.GC.Concurrent`, on by default) is still on. Set `GCSettings.LatencyMode = GCLatencyMode.SustainedLowLatency`. Learn says it suppresses foreground Gen2 GCs, but it does not compact, so the heap grows and fragments, and a low-memory notification still forces a blocking Gen2. Give the pods headroom and treat this as a bandage.
2. **Split the state by lifetime.** The bid decision needs a few fields for a few milliseconds. The 60-second record exists only for win notices and billing. Keep request objects strictly request-scoped, so they die in Gen0.
3. **Make the 60-second record permanent storage that you overwrite.** Use a ring of 60 one-second buckets, each a pre-allocated array of structs with no reference fields, plus a pre-sized `Dictionary<ulong,int>` index that you clear and never reallocate. The arrays sit in Gen2 for ever and are overwritten in place, so no new objects are promoted. Replace string IDs with 64-bit hashes or dictionary-encoded integers.
4. **Or move the record out of the process.** If a win-notice lookup can afford a network hop, write it to Azure Managed Redis with a 60-second TTL.
5. **Add guardrails.** Alert on any blocking Gen2. Run a CI soak test at production allocation rates, and fail the build if p99 pause time regresses.

```csharp
// Shape only: fixed-capacity, reference-free retention ring
public struct AuctionRecord { public ulong Id; public long BidMicros; public int CampaignId; }

public sealed class AuctionRing
{
    private readonly AuctionRecord[][] _buckets = new AuctionRecord[60][];
    private readonly Dictionary<ulong, int>[] _index = new Dictionary<ulong, int>[60];
    private readonly int[] _count = new int[60];

    public AuctionRing(int perSecond)
    {
        for (int i = 0; i < 60; i++)
        { _buckets[i] = new AuctionRecord[perSecond]; _index[i] = new(perSecond); } // allocated once
    }
    // On each new second s: _count[s % 60] = 0 and _index[s % 60].Clear(), never reallocate
}
```

**3. Key trade-offs**

- **SustainedLowLatency** is quick to turn on but costs memory and builds up fragmentation. It hides the pattern and does not remove it.
- **A struct ring** removes the GC cost but has a fixed capacity (drop and count overflows), needs careful concurrency and reads worse than a class per auction.
- **Object pooling** suits state that must stay as reference types. Pooled objects live in Gen2 permanently, but a missed reset leaks one auction's data into the next.
- **An external store** frees the heap entirely, but it adds latency, cost and a dependency to the win-notice path.

#### Follow-up question and quick answer

> **Follow-up:** Would more GC heaps or switching DATAS off make the 250 ms go away?
>
> **Quick answer:** No. More heaps run the mark and compact work in parallel, but that work still scales with the data that survives, and this pattern keeps manufacturing survivors. Change the lifetimes so objects either die in Gen0 or live for ever, then tune.

> 🔗 **Go deeper:** [Avoiding garbage-collection pauses in .NET](#fin-matching-engine/h-5-avoiding-garbage-collection-pauses-in-net) · [.NET in containers: GC settings that matter](#k8s-pod-lifecycle/h-net-in-containers-gc-settings-that-matter)

### Q432. Pinned receive buffers fragmenting Gen0

> **Scenario.** A telecom signalling gateway allocates a pinned receive buffer per connection for long-lived socket reads; after connections double, Gen0 can no longer compact around the pins, GC count triples and memory fragments. How do pinned objects cause this, and how do the pinned object heap and pooled buffers fix it?

#### Architectural answer

**1. Root cause / core challenge**

Each connection allocates an ordinary `byte[]` on the small object heap and pins it, through a pinned `GCHandle` or an outstanding overlapped read, for as long as the connection lives. That can be hours. The GC cannot move a pinned object. When it compacts Gen0, it must leave every pin where it is, and the dead space in front of each pin becomes a free gap.

The GC architect's memory guide explains what happens next. The GC **demotes** pinned objects to keep them in Gen0, so that allocations can reuse the gaps between them. But it does not demote without limit, because every pin left in Gen0 has to be re-examined on every Gen0 GC. With thousands of long-lived pins scattered through short-lived allocations:

- Gen0 becomes mostly fragmentation. Allocations squeeze into gaps, each GC reclaims less contiguous space, and the budget runs out sooner: GC count triples.
- Pins that get promoted carry their fragmentation into Gen1 and Gen2.
- Doubling the connections doubled the pins and scattered them further, so the cost grew faster than the load.

To prove it:

- `dotnet-dump analyze`, then `gchandles`. Look at the count of Pinned and AsyncPinned handles. Then run `dumpheap -stat` and check the size of `Free`.
- Watch `dotnet.gc.last_collection.heap.fragmentation.size` for `gen0` and `gen1`, and the Gen0 rate in `dotnet.gc.collections`.
- PerfView GCStats from a `gc-collect` trace shows Gen0 fragmentation per GC. Its Pinned Stacks view, from a trace with the `gchandle` keyword, shows who pins and for how long.

**2. Production architectural fix**

1. **Move the pins off the compacting heap.** Learn says `GC.AllocateArray<T>(length, pinned: true)` allocates on the **pinned object heap** (POH), which arrived in .NET 5. POH objects never move, need no `GCHandle`, and are collected with Gen2. In .NET 7 and earlier, `T` must not contain references. `byte` is fine on any version.
2. **Pool, and pin in batches.** The memory guide's rule is "pin early, pin in batches". One POH allocation per connection still churns the POH. Instead, allocate large slabs at start-up, carve them into fixed blocks, and rent a block per read. Kestrel does this already: its `PinnedBlockMemoryPool` allocates blocks with `GC.AllocateUninitializedArray<byte>(..., pinned: true)`.
3. **Use the framework's I/O stack.** Rebuild the read loop on System.IO.Pipelines, giving the `Pipe` a `MemoryPool<byte>` backed by POH blocks. If you can host on Kestrel's connection middleware, you inherit its pool.
4. **Don't hold a buffer while a connection is idle.** Rent the block when data arrives and return it after parsing. Where your transport supports it, a zero-byte read lets an idle connection wait without owning a buffer (shape only — check the current docs for your socket API).
5. **Guard against it coming back.** Ban `GCHandle.Alloc(..., GCHandleType.Pinned)` outside the pool in code review. Alert on Gen0 fragmentation, POH size (`dotnet.gc.last_collection.heap.size` with `poh`) and pinned-handle counts in soak tests.

```csharp
// Shape only: POH slabs carved into blocks, rented per read
public sealed class PinnedBlockPool
{
    private const int BlockSize = 4096, BlocksPerSlab = 256;
    private readonly ConcurrentQueue<Memory<byte>> _free = new();

    public Memory<byte> Rent()
    {
        if (_free.TryDequeue(out var block)) return block;
        byte[] slab = GC.AllocateUninitializedArray<byte>(BlockSize * BlocksPerSlab, pinned: true);
        for (int i = 1; i < BlocksPerSlab; i++)
            _free.Enqueue(slab.AsMemory(i * BlockSize, BlockSize));
        return slab.AsMemory(0, BlockSize);
    }

    public void Return(Memory<byte> block) => _free.Enqueue(block); // caller must not touch it again
}
```

**3. Key trade-offs**

| Choice | Gain | Cost |
| --- | --- | --- |
| POH per connection | Gen0 compacts again | POH still churns, and frees only at Gen2 |
| POH slab pool | Few pins, none scattered | Memory sized for peak; a pool that never shrinks needs eviction |
| Pipelines or Kestrel transport | Pooling, backpressure, less custom code | Rewrite of the read loop |
| Rent on data arrival | Idle connections cost no buffer | More rent and return calls, and use-after-return risk |

POH memory is not compacted. If the pool grows during a storm and you never evict, the extra memory stays. Track rent and return counts, and evict surplus slabs slowly, as Kestrel's pool does.

#### Follow-up question and quick answer

> **Follow-up:** Why not pin only for the duration of each read with `Memory<byte>.Pin()`?
>
> **Quick answer:** Short pins in Gen0 are cheap, and the POH design note says to leave very short-lived pins there. But on a signalling link a pending read can wait for minutes, so a "per read" pin is really a long-lived pin. Long-lived buffers belong on the POH, rented from a pool.

> 🔗 **Go deeper:** [Q431. Mid-life crisis objects in an ad bidder](#sa-m09/h-q431-mid-life-crisis-objects-in-an-ad-bidder) · [.NET in containers: GC settings that matter](#k8s-pod-lifecycle/h-net-in-containers-gc-settings-that-matter)

### Q433. A blocked finaliser behind a native driver

> **Scenario.** A manufacturing IoT gateway wraps a vendor's native driver in classes with finalisers; one finaliser blocks on a lock held by a stuck device thread, memory climbs 300 MB an hour, and Gen2 collections reclaim almost nothing. What is the root cause, and how do you redesign native clean-up around `SafeHandle` and `IDisposable`?

#### Architectural answer

**1. Root cause / core challenge**

In CoreCLR, finalisers run one after another on a dedicated finaliser thread. Learn is explicit about the failure mode: if one finaliser blocks indefinitely, for example on a lock it can never obtain, other finalisers might never run.

The chain of events:

1. A device thread takes the driver's internal lock and hangs on device I/O.
2. A wrapper's finaliser calls the driver's close function, which waits for that lock. The finaliser thread is now stuck for good.
3. Every later GC finds more dead finalisable wrappers. To run their finalisers it must keep them alive, so it **promotes** them, with everything they reference, into the "ready for finalization" queue.
4. The queue never drains. Gen2 GCs see that memory as reachable from the finalise queue and reclaim almost nothing, and the native memory behind the handles is never freed. Hence 300 MB an hour.

The design faults: clean-up logic lives in finalisers, and it can block.

To prove it, take two `dotnet-dump collect` dumps an hour apart and run:

- `finalizequeue`. "Ready for finalization" is normally near 0. Here it is large and growing.
- `clrthreads`, to find the finaliser thread, then `setthread` and `clrstack`. It sits in your wrapper's `Finalize`, inside the driver call.
- `syncblk`, if the wait is on a managed monitor, to show which thread owns it. For a native lock, take the native stack with lldb or WinDbg, because `dotnet-dump` shows no native frames.
- In metrics, working set grows faster than `dotnet.gc.last_collection.heap.size`. That gap is native memory.

```mermaid
sequenceDiagram
  participant D as Device thread
  participant F as Finaliser thread
  participant G as GC
  D->>D: takes driver lock, then hangs on device I/O
  G->>F: dead wrappers queued, ready for finalisation
  F->>D: finaliser calls driver close, waits for the lock
  Note over F: blocked for good, the queue never drains
  G->>G: each GC promotes more dead finalisable wrappers
  Note over G: their buffers stay reachable, Gen2 frees almost nothing
```

**2. Production architectural fix**

1. **Contain.** Add a finaliser-health probe: a sentinel object whose finaliser stamps a timestamp and re-registers itself. If the stamp goes stale across several GCs, liveness fails and the pod restarts before its memory limit (shape only).
2. **Wrap every native handle in a `SafeHandle`.** Learn recommends this over writing finalisers. `ReleaseHandle` is called exactly once, only for a valid handle, and "must never fail". Keep it to a single non-blocking free call: no locks, no logging, no other managed objects.
3. **Make disposal the normal path.** Wrapper classes become sealed `IDisposable` types with **no finaliser**, and their `Dispose` disposes the `SafeHandle`. Owners use `using` or a DI scope. The `SafeHandle`'s own finaliser is only a safety net.
4. **Move blocking clean-up off the finaliser path.** If the vendor's close can block, `Dispose` hands the session to a dedicated clean-up worker that calls close with a timeout and counts failures.
5. **Put timeouts on device calls,** so a stuck device thread is detected and its session marked dead.
6. **Isolate the driver in its own process,** a small host or sidecar behind gRPC or a named pipe. A hung driver then costs one host restart, not the gateway's memory. It is the only reliable way to reclaim native state from code you cannot fix.

```csharp
// Shape only: VendorNative names are placeholders
internal sealed class DeviceSessionHandle : SafeHandleZeroOrMinusOneIsInvalid
{
    private DeviceSessionHandle() : base(ownsHandle: true) { }

    protected override bool ReleaseHandle()
        => VendorNative.FreeSessionMemory(handle) == 0; // non-blocking; never takes locks
}

public sealed class DeviceSession : IDisposable
{
    private readonly DeviceSessionHandle _handle;
    private readonly CleanupWorker _cleanup;
    internal DeviceSession(DeviceSessionHandle h, CleanupWorker c) { _handle = h; _cleanup = c; }

    public void Dispose() => _cleanup.CloseWithTimeout(_handle); // blocking close off the caller's path
}
```

**3. Key trade-offs**

- **`SafeHandle`** adds a reference count to each P/Invoke call. The cost is tiny, and it stops a handle from being freed while a call is still using it.
- **A clean-up worker** adds a thread to monitor, and its timeout can leak a session on purpose. A counted leak beats a frozen finaliser thread.
- **Out-of-process isolation** adds IPC latency and another process to deploy. Choose it when a closed-source driver is known to hang.
- **The finaliser probe** catches the symptom whatever the cause, but each restart drops active device sessions.

#### Follow-up question and quick answer

> **Follow-up:** Could you call `GC.WaitForPendingFinalizers` or add a second finaliser thread to unblock the queue?
>
> **Quick answer:** No. `WaitForPendingFinalizers` just blocks your calling thread behind the same stuck finaliser, and the runtime gives you no way to add finaliser threads. Remove blocking work from finalisation, and isolate code that can hang.

> 🔗 **Go deeper:** [Bulkheads: isolate the blast radius](#sd-resilience/h-bulkheads-isolate-the-blast-radius) · [Probes: three questions, three consequences](#k8s-pod-lifecycle/h-probes-three-questions-three-consequences)

### Q434. Full compacting GC on a 90 GB graph

> **Scenario.** A UK card issuer's fraud-detection service holds a 90 GB in-memory transaction graph in one .NET 10 process; background GC copes until a burst forces a full compacting collection, and a 9-second pause triggers cascading timeouts. Do you tune the GC, move data off the managed heap, or shard into smaller processes, and why?

#### Architectural answer

**1. Root cause / core challenge**

The pause is the price of the data's **shape**, not of a bad setting.

- **Background GC delays the bill.** It marks Gen2 concurrently and only sweeps, so Gen2 fragments. Learn says that above the high-memory threshold (90% by default, between 90% and 97% on machines with 80 GB or more) the GC turns aggressive about full, compacting collections. A burst pushes load over that line and the GC compacts, blocking.
- **That pause scales with live data.** GC work is roughly proportional to what survives. Billions of small node and edge objects are the worst case: every reference traced, every object moved, every pointer fixed. Server GC parallelises across heaps, but 9 seconds for 90 GB is still about 10 GB a second.
- **One process means one blast radius.** Every request in flight waits 9 seconds, and callers' retries turn the pause into a cascade.

To prove it, collect a `gc-collect` trace across a burst. The long GC is Gen2 with a blocking type, its promoted bytes are close to the whole heap, and its trigger reason points at memory load or allocation. Line up `dotnet.gc.pause.time` with the timeout spike.

**2. Production architectural fix**

The answer is all three, in this order, because each one buys time for the next. Tuning alone only makes the cliff rarer.

1. **Contain (days).**
   - Run at least two replicas with hedged requests and a deadline, so a paused replica is skipped.
   - Keep memory headroom below the high-memory threshold, and set `SustainedLowLatency` at peak, accepting a bigger, more fragmented heap.
   - Don't set `GCConserveMemory`. Learn says it trades more GCs and possibly longer pauses for a smaller heap: the wrong direction.
2. **Change the representation (weeks).** Rebuild the graph as a few large arrays of reference-free structs:
   - nodes as `Txn` structs;
   - edges in compressed sparse row form, as arrays of `int` indexes;
   - strings dictionary-encoded to integers.

   An array of structs with no references is one object the GC never traces inside, so marking 90 GB becomes marking a few hundred arrays. To leave the GC entirely, use `NativeMemory.Alloc` (.NET 6+) or a memory-mapped snapshot, which also speeds restarts. Budget that memory in the container limit; the GC can't see it.
3. **Shard (quarter).** Partition the graph by a key that keeps most traversals local, such as clusters of linked accounts and devices. Eight shards of about 11 GB each (illustrative) bound both the pause and the blast radius. A query that crosses shards scatters, gathers and degrades gracefully when it hits its deadline. Give each shard two replicas.
4. **Guardrail.** Make "maximum GC pause" an SLO, and alert on any pause over 200 ms (illustrative). In a canary, force a blocking compacting GC with `GC.Collect(2, GCCollectionMode.Forced, blocking: true, compacting: true)` and prove that hedging hides it.

```csharp
// Shape only: the graph as reference-free arrays
public readonly record struct Txn(long AccountId, long MerchantId, long AmountMinor, long Ticks);

public sealed class TxnGraph
{
    private readonly Txn[][] _nodes;       // chunked, for example 16M nodes per chunk
    private readonly int[][] _edgeStart;   // CSR: edges of node i are targets[start[i] .. start[i + 1]]
    private readonly int[][] _edgeTarget;  // node indexes, never object references

    public TxnGraph(Txn[][] nodes, int[][] starts, int[][] targets)
        => (_nodes, _edgeStart, _edgeTarget) = (nodes, starts, targets);
}
```

**3. Key trade-offs**

| Option | What it fixes | What it costs |
| --- | --- | --- |
| GC tuning | Makes full GCs rarer | Keeps the 9 s cliff; more memory |
| Struct arrays or off-heap | Removes most GC work | Rewrite; unsafe code or manual lifetimes; harder debugging |
| Sharding | Bounds pause and blast radius | Cross-shard queries, rebalancing, more pods to run |
| External graph or key-value store | No GC at all | A network hop on every traversal, which is hard inside a fraud-scoring budget |

Choose an external store when traversals are shallow and the latency budget allows a few round trips. Keep the in-memory struct graph when scoring needs deep, multi-hop walks in milliseconds.

#### Follow-up question and quick answer

> **Follow-up:** .NET 7 moved the GC to regions. Don't regions make this go away?
>
> **Quick answer:** No. Learn describes regions as a change in how the GC heap reserves and represents memory on 64-bit Windows and Linux. A full blocking compaction still has to trace and move everything live. Pause length follows the size and shape of the live data, so reduce the number of references, then shard.

> 🔗 **Go deeper:** [Avoiding garbage-collection pauses in .NET](#fin-matching-engine/h-5-avoiding-garbage-collection-pauses-in-net) · [Choosing a shard key](#sd-replication-sharding/h-choosing-a-shard-key) · [Q431. Mid-life crisis objects in an ad bidder](#sa-m09/h-q431-mid-life-crisis-objects-in-an-ad-bidder)

### Q435. Two-vCPU or eight-vCPU pods for a .NET API

> **Scenario.** A property-management SaaS must choose between 2-vCPU and 8-vCPU pods for its .NET 10 API on AKS at the same total capacity. How do pod size, GC heap count, thread pool behaviour and noisy neighbours change the answer, and what would you measure before deciding?

#### Architectural answer

**1. Root cause / core challenge**

Forty 2-vCPU pods and ten 8-vCPU pods (illustrative, 80 vCPU each) are not the same system. The .NET runtime sizes itself from the CPU it sees at start-up:

- **Processor count.** Learn says `Environment.ProcessorCount` returns the CPU limit rounded up, fixed for the life of the process. With no CPU limit it sees the whole node.
- **Thread pool.** The default minimum worker threads equals the processor count. A 2-vCPU pod gets 2 threads before the pool's injection heuristics start adding threads slowly. Any blocking call or burst queues work sooner than it would on an 8-vCPU pod.
- **GC.** ASP.NET Core uses Server GC by default, with one heap and one GC thread per logical CPU. DATAS has been on by default since .NET 9, so it is on in .NET 10. It starts with one heap and grows towards the core count. A 2-vCPU pod should therefore run at most 2 heaps, close to Workstation GC (confirm with `GC.GetConfigurationVariables()`). An 8-vCPU pod collects in parallel but holds a bigger heap.
- **CFS quota.** A 2-vCPU limit is 200 ms of CPU per 100 ms period. A GC plus a burst of requests can spend that quickly, and then every thread waits for the next period. A small pod has no idle cores of its own to absorb the burst.
- **Noisy neighbours.** More, smaller pods mean more co-tenants per node, and contention for cache, memory bandwidth and disk that requests don't reserve (see [Q51](#sa-m02/h-q51-payment-p99-spikes-on-a-shared-pool)).
- **Per-pod overhead is paid N times.** Runtime baseline, JIT warm-up, caches, sidecars and connection pools: 40 database pools instead of 10.

Large pods have their own costs. Losing one of ten removes 10% of capacity, against 2.5% for one of forty. Scaling also moves in coarser steps.

**2. Production architectural fix**

1. **Make the runtime see the pod.** Set explicit CPU requests. If you run without CPU limits, set `DOTNET_PROCESSOR_COUNT` so the GC and thread pool don't size themselves to a 64-core node. Log `Environment.ProcessorCount` and `GC.GetGCMemoryInfo()` at start-up.
2. **Load-test both shapes at equal total vCPU** with Azure Load Testing, using the production request mix, a steady phase and a 1.5× burst. Measure:
   - p50, p99 and p99.9 at target RPS, and the RPS per vCPU at the point where p99 breaks the SLO;
   - CFS throttle ratio per pod;
   - the share of time paused in GC (`dotnet.gc.pause.time` rate) and Gen2 count;
   - `dotnet.thread_pool.queue.length` and thread count, as an early sign of starvation;
   - memory per RPS: working set divided by throughput, multiplied out to node bin packing after DaemonSets and system reserve;
   - readiness time and the p99 of new pods during scale-out;
   - a kill drill: delete one pod at peak and record the p99 impact.
3. **Tune each shape before comparing.** Remove any sync-over-async first, or the 2-vCPU pods lose for the wrong reason. Keep DATAS on unless the trace shows allocation waits at burst. Learn notes that DATAS always starts with one heap and needs a few GCs to add heaps when load rises.
4. **Decide with a rule.** Pick the cheapest shape that meets p99 at 1.5× burst with a throttle ratio near zero. Often that is the middle, 4 vCPU. Re-run the test on every .NET or node-SKU upgrade.

```promql
# Throttle ratio per pod (cAdvisor; check your scrape profile keeps these series)
sum by (pod) (rate(container_cpu_cfs_throttled_periods_total{container="api"}[5m]))
  / sum by (pod) (rate(container_cpu_cfs_periods_total{container="api"}[5m]))

# Fraction of wall time paused in GC (exported name may differ, check your OTel exporter)
rate(dotnet_gc_pause_time_seconds_total{service="api"}[5m])
```

**3. Key trade-offs**

| | 2 vCPU | 8 vCPU |
| --- | --- | --- |
| Burst absorption | Poor: throttled sooner, few threads | Good: bursts share the pod's own cores |
| GC | Small heaps, near Workstation GC | Parallel GC, bigger heap |
| Blast radius | 2.5% of capacity per pod | 10% per pod |
| Overhead | Baseline paid 40 times | Paid 10 times |
| Scheduling | Packs easily | Needs larger nodes; risk of stranded capacity |

#### Follow-up question and quick answer

> **Follow-up:** Why not just remove CPU limits and let pods burst?
>
> **Quick answer:** That removes CFS throttling. But without a pinned processor count the runtime sizes the GC and thread pool to the whole node, and bursts now borrow from neighbours. Use requests for scheduling, set `DOTNET_PROCESSOR_COUNT`, and watch node-level contention instead of per-pod throttling.

> 🔗 **Go deeper:** [CFS throttling: why a CPU limit hurts when the node is idle](#k8s-pod-lifecycle/h-cfs-throttling-why-a-cpu-limit-hurts-when-the-node-is-idle) · [.NET in containers: GC settings that matter](#k8s-pod-lifecycle/h-net-in-containers-gc-settings-that-matter) · [VPA: right-sizing the requests](#k8s-autoscaling/h-vpa-right-sizing-the-requests)

## `Span<T>`, `Memory<T>` and `ArrayPool` on hot paths (Q436–Q440)

### Q436. Rented buffers leak contract text between tenants

> **Scenario.** A multi-tenant contract-redaction service rents buffers from `ArrayPool.Shared` and writes responses from the whole rented array rather than only the bytes it filled; a customer finds fragments of another tenant's contract at the end of a downloaded file. What are the mistakes, and how do you use pooled buffers safely?

#### Architectural answer

**1. Root cause / core challenge**

Three facts about the pool combined with one coding mistake.

- **A rented array is a capacity, not a count.** Learn says `Rent` returns an array "at least `minimumLength` in length", and that it "may not be zero-initialized". Ask for 70,000 bytes and you may get a bigger bucket.
- **Returned arrays keep their contents.** `Return(array, clearArray: false)` is the default. Learn says the contents are then "left unchanged", so the next caller to rent that array sees the previous caller's bytes.
- **The shared pool is process-wide.** The next renter is any request on the pod, so the previous tenant's request is the likely one.
- **The bug:** the handler wrote `buffer` instead of `buffer.AsMemory(0, written)`. Everything after `written` is someone else's document. It may even be the *unredacted* original, if the redactor's input buffers come from the same pool.

This is a cross-tenant data breach, not a formatting bug. Treat it that way from the first hour.

To prove it:

- Compare each download's `Content-Length` with the document length stored at redaction time. Affected responses are longer, and their sizes tend to cluster at a few array sizes, not at document sizes.
- Reproduce it in a unit test. Rent, fill with a canary, return, rent again, write 100 bytes, serialise the whole array. The canary appears.

**2. Production architectural fix**

1. **Contain within hours.**
   - Ship the one-line slice fix, or turn off downloads until it's live.
   - Revoke outstanding download links and purge any CDN or browser-cache copies you control.
   - Use the length comparison above to list every affected download, with both the receiving and the exposed tenant.
2. **Run the breach process.** Your customers are probably the controllers of the contract data and you are their processor. The ICO's guide says a processor must tell the controller without undue delay. The controller then decides whether to report to the ICO, which is due within 72 hours of becoming aware, where feasible. Your DPO and legal team own this. Engineering supplies the exact list of affected files.
3. **Fix every call site, not just this one.** Each rent site must carry the count of bytes written and pass on only `rented.AsMemory(0, written)`. Better still, hide raw arrays behind APIs that track the count for you: `ArrayBufferWriter<byte>`'s `WrittenMemory`, or write straight to `HttpResponse.BodyWriter`, where `GetMemory` and `Advance` make "bytes written" explicit.
4. **Clear sensitive buffers.** Return contract bytes with `clearArray: true`. Learn says the pool then clears the array before anyone else can rent it. For extra isolation, give document bytes their own pool from `ArrayPool<byte>.Create()`, so that logging or JSON code never rents a buffer that once held a contract.
5. **Build guardrails.**
   - Hash every produced file at redaction time, and refuse to serve a response whose length or hash differs.
   - Add a "dirty pool" test that pre-fills the pool with a canary string and fails if any output contains it.
   - Ban direct use of `ArrayPool<byte>.Shared` outside one small wrapper. A banned-API analyser rule can enforce this, as can a review check.

```csharp
// Shape only: check the current docs
byte[] rented = DocumentPool.Rent(estimatedSize);           // ArrayPool<byte>.Create()
try
{
    int written = redactor.Write(document, rented);          // returns bytes filled
    await response.Body.WriteAsync(rented.AsMemory(0, written), ct);
}
finally
{
    DocumentPool.Return(rented, clearArray: true);           // contract text: wipe it
}
```

**3. Key trade-offs**

| Option | Gain | Cost |
| --- | --- | --- |
| Slice to bytes written | Fixes the bug | Every call site needs discipline, so wrap it |
| `clearArray: true` | Defence in depth | Clears the whole array on every return. That's cheap next to I/O, but not free |
| A dedicated document pool | Non-document code never sees contract bytes | More memory held in a second pool |
| One pool per tenant | Feels safe | Memory grows with the number of tenants, and it doesn't fix the bug: one user of a tenant could still see another user's file |
| No pooling | Simplest | Arrays of 85,000 bytes or more go on the LOH, so you get Gen2 churn at volume |

#### Follow-up question and quick answer

> **Follow-up:** Would `clearArray: true` alone have prevented the incident?
>
> **Quick answer:** It would have turned the leak into trailing zeros: a corrupt file instead of exposed data. That's still a bug, and the hash check would catch it. Clearing happens only on `Return`, so it doesn't help with a double return or use after return. Slicing is the fix; clearing is the backstop.

> 🔗 **Go deeper:** [Q216. Cross-tenant replay of cached idempotency keys](#sa-m05/h-q216-cross-tenant-replay-of-cached-idempotency-keys) · [Hard boundaries and security traps](#sec-owasp-web-api/h-hard-boundaries-and-security-traps)

### Q437. Returning a rented array while its slice is in flight

> **Scenario.** A commodities broker's market-data normaliser returns rented arrays to the pool as soon as it hands a `Memory<byte>` slice to a downstream async stage; about one tick in 10 million arrives with a corrupted price that no test reproduces. What is the root cause, and how do ownership patterns such as `IMemoryOwner<T>` prevent it?

#### Architectural answer

**1. Root cause / core challenge**

This is a use-after-free in managed code. A `Memory<byte>` is only a view. It doesn't keep the array out of the pool. After the normaliser calls `Return`, the pool can rent the same array to the next tick, and the next tick can overwrite the bytes while the downstream stage is still parsing the price.

Learn says using an array after returning it "is a high-severity security issue" that can cause data corruption and leaks. The `Memory<T>` guidelines frame it as **ownership and lease**:

- a buffer has one owner;
- a consumer may use it only during its lease;
- Rule #4: when a method takes a `Memory<T>` and returns a Task, the caller must not reuse or release the buffer until that Task completes.

The normaliser broke this by returning the array at hand-off time, not at completion time.

**Why it's rare:** corruption needs three things to line up:

- the downstream stage is still reading;
- the same pooled array is rented again, usually on the same core;
- the new owner writes over the exact price bytes before they are read.

Most of the time the read wins the race. That's why unit tests, which run single-threaded with an idle pool, never see it.

To prove it:

- Log a checksum of the raw frame at receive time and again at parse time. Mismatches equal the corruption rate.
- Run a soak test with a "poisoning" pool wrapper that fills arrays with `0xDD` on `Return` and delays their reuse. The bug then reproduces within minutes.

```mermaid
sequenceDiagram
  participant N as Normaliser
  participant P as ArrayPool
  participant D as Downstream stage
  N->>P: Rent array A
  N->>D: hand off slice of A
  N->>P: Return A too early
  P-->>N: next tick rents A
  N->>N: write next tick into A
  D->>D: parse price from A, now overwritten
```

*The slice outlives the rental. The fix moves `Return` to the point where the last consumer finishes.*

**2. Production architectural fix**

1. **Contain it.** As a stopgap, copy the slice (`ToArray()`) at the hand-off. That is Learn's "defensive copy" option. It costs an allocation per tick. Add a sanity check on the consumer side, such as a price band against the last tick, that quarantines an outlier instead of publishing it.
2. **Make ownership explicit.** Rent from `MemoryPool<byte>.Shared`, which returns an `IMemoryOwner<byte>`, and pass the **owner** downstream, not the `Memory<byte>`. Rule #8: a method that takes an `IMemoryOwner<T>` accepts ownership. Rule #7: whoever holds it must either dispose of it or transfer it, but never both. The last stage disposes of it, and the normaliser never touches it again.
3. **Fan-out needs a count.** If two stages read the same frame, wrap the owner in a small reference-counted holder. Each stage releases it, and the last release disposes of it.
4. **Prefer a framework that owns the buffers.** For socket ingestion, `System.IO.Pipelines` manages buffers for you. Learn warns that using a `ReadOnlySequence<T>` after `AdvanceTo` "might result in memory corruption (use after free)". So parse ticks into value types *before* `AdvanceTo`, and pass parsed structs, not slices, to async stages.
5. **Guardrails.**
   - Run CI and soak tests with the poisoning pool enabled.
   - Make the code-review rule "no `Return` in a method that passes a slice to anything async".
   - Keep the checksum metric in production as a canary.

```csharp
// Shape only: check the current docs
IMemoryOwner<byte> owner = MemoryPool<byte>.Shared.Rent(frameLength);
int n = Normalise(raw, owner.Memory.Span);
await channel.Writer.WriteAsync(new Tick(owner, n), ct);  // ownership moves here
// normaliser must not touch owner after this line

// downstream stage
using var _ = tick;                      // Tick.Dispose disposes of the owner
Publish(Parse(tick.Owner.Memory.Span[..tick.Length]));
```

**3. Key trade-offs**

- **Defensive copy:** trivially correct, but it adds one allocation per tick. At high tick rates, that may undo the reason for pooling.
- **Ownership transfer:** correct and allocation-light, but every stage must honour the dispose contract, including on error and cancellation paths. A missed dispose is only a pool miss (a leak, not corruption), which is the safer failure.
- **Parse before hand-off:** the strongest option, because no buffer crosses an `await`. It needs the downstream contract to change to typed ticks.
- **Reference counting:** handles fan-out, but adds subtle code.

#### Follow-up question and quick answer

> **Follow-up:** Can a test ever prove this class of bug is gone?
>
> **Quick answer:** Not by sampling the happy path. Make violations loud: a poisoning pool that scribbles on returned arrays and delays their reuse turns a one-in-10-million race into a near-certain failure in CI.

> 🔗 **Go deeper:** [1. The pre-trade risk pipeline: ordered, short-circuiting, allocation-free](#fin-risk-settlement/h-1-the-pre-trade-risk-pipeline-ordered-short-circuiting-allocation-free)

### Q438. Stackalloc sized from an untrusted length field

> **Scenario.** A shipping-documents API uses `stackalloc` sized from a length field in uploaded binary files to avoid heap allocations; one malformed file triggers a stack overflow that no `try/catch` can stop, and replicas crash-loop as the client retries. What is the vulnerability, and what is the safe pattern?

#### Architectural answer

**1. Root cause / core challenge**

This is a remote denial of service through uncontrolled resource consumption: the attacker controls the stack.

- **The length field decides the allocation.** `stackalloc byte[header.Length]` with a value of, say, 50 million asks for 50 MB of stack, far more than a thread's stack holds (the exact size depends on the OS and the thread). Learn's `stackalloc` page says that if you allocate too much, a `StackOverflowException` is thrown. Its rule for user-derived lengths is to *both* forbid negative values *and* cap the maximum.
- **You can't catch it.** Learn's `StackOverflowException` page says you can't catch it with `try`/`catch`, and the process is terminated by default. Your global exception handler, the 400 response and the error log never run. The pod simply dies.
- **The retry turns one file into an outage.** The client gets a connection reset, which looks transient, so it retries. The load balancer sends the retry to the next replica, which dies too. Kubernetes restarts each pod with back-off, and a few retries keep every replica in `CrashLoopBackOff`.

There is a related trap: `stackalloc` memory is uninitialised. Learn says its content is "undefined", so reading past the bytes you filled leaks stack data.

To prove it:

- Pod events show restarts with no managed exception logged.
- Enable crash dumps with `DOTNET_DbgEnableMiniDump=1`. The faulting stack ends in the parser's `stackalloc` frame.
- Ingress logs show the same request body hash just before each restart.

**2. Production architectural fix**

1. **Stop the loop now.** Block the offending client or route with a temporary WAF or API Management rule, and ask the client to stop retrying 5xx responses for this endpoint.
2. **Validate the length field before any allocation.** Reject values that are negative, larger than the remaining payload, or above the format's documented maximum. Return a 422 response.
3. **Use the documented safe pattern.** Use `stackalloc` only below a small constant, and fall back to `ArrayPool` above it. Learn notes the cap applies only to the `stackalloc` branch, so the pool branch needs its own upper limit.
4. **Quarantine poison inputs that kill the process.** You can't log the failure after a crash, so write a "parsing" marker (body hash plus attempt count) to Azure Managed Redis or Table Storage *before* parsing, and clear it afterwards. If an upload arrives whose hash has an orphaned marker, return a 422 response and send the file to a quarantine container for analysis.
5. **Isolate untrusted parsing.** Move binary parsing out of the API process into a queue-fed worker, so a crash costs one worker and one message. Repeat failures go to a dead-letter queue.
6. **Guardrails.**
   - Fuzz the parser in CI with mutated real files.
   - Add a rule that every `stackalloc` with a non-constant size needs a cap and a review.
   - Alert on restart rate per deployment.

```csharp
// Shape only: pattern from the stackalloc docs
const int MaxStack = 512;                      // conservative, illustrative
if (len < 0 || len > MaxRecord || len > payload.Length - pos)
    return ParseResult.Invalid("bad length");  // 422, never a crash

byte[]? rented = null;
Span<byte> buf = len <= MaxStack
    ? stackalloc byte[MaxStack]
    : (rented = ArrayPool<byte>.Shared.Rent(len));
try   { Decode(payload.Slice(pos, len), buf[..len]); }
finally { if (rented is not null) ArrayPool<byte>.Shared.Return(rented); }
```

```mermaid
flowchart LR
  up["Upload arrives"] --> mark["Write parsing marker<br/>body hash, attempts"]
  mark --> seen{"Orphaned marker<br/>for this hash?"}
  seen -- "yes" --> rej["Return 422 and copy<br/>file to quarantine"]
  seen -- "no" --> val{"Length valid<br/>and under cap?"}
  val -- "no" --> rej
  val -- "yes" --> parse["Parse with stack or pool buffer"]
  parse --> clear["Clear marker, return 200"]
```

*A crash leaves the marker behind, so the retry is rejected instead of killing the next replica.*

**3. Key trade-offs**

- **Cap plus pool fallback:** keeps the speed win for small records. Large records cost a rent and return.
- **Worker isolation:** contains crashes, but adds a queue, asynchronous status for the client, and another deployable.
- **Poison markers:** cost one extra write per upload. The marker store becomes a dependency, so let parsing continue if it's down.
- **Removing `stackalloc` entirely:** simplest and safe. Choose it unless profiling shows the allocation matters.

#### Follow-up question and quick answer

> **Follow-up:** Why not raise the thread stack size so the allocation fits?
>
> **Quick answer:** The attacker picks the number, so any stack size you choose can be exceeded by a bigger length field. The defence is to validate the length against the payload and cap `stackalloc`, never to enlarge the target.

> 🔗 **Go deeper:** [Q239. Retry amplification across five layers](#sa-m05/h-q239-retry-amplification-across-five-layers) · [What makes a message "poison"](#messaging-failures/h-what-makes-a-message-poison) · [11. Rate limiting, resource consumption and business flows](#sec-owasp-web-api/h-11-rate-limiting-resource-consumption-and-business-flows)

### Q439. Timing-safe HMAC checks for payment webhooks

> **Scenario.** After a performance refactor, a card-payments webhook endpoint verifies HMAC signatures with `SequenceEqual` on spans, and a security review flags a timing side channel that could let an attacker forge signatures byte by byte. Is the risk real over the network, and what is the correct .NET primitive and verification design?

#### Architectural answer

**1. Root cause / core challenge**

`SequenceEqual` is built to be fast, so it stops at the first difference. Verification time therefore depends on how many leading bytes of the attacker's guess are correct.

The attack works like this:

1. Fix a forged payload, for example "payment captured".
2. Try all 256 values for the first signature byte, and time many requests for each.
3. The value that runs slightly longer is the right one. Move on to the next byte.

That's 256 candidates per byte, each timed many times, instead of 2^256 guesses for the whole MAC.

**Is it real over the network?** The difference per byte is nanoseconds, and network jitter is far larger. But jitter is noise, not protection. Averaging enough samples removes noise, and an attacker in the same cloud region has much less of it. In current runtimes `SequenceEqual` is typically vectorised and compares in chunks, which makes the signal coarser. That is an implementation detail, not a security property.

The bar-raiser answer: the risk is hard to exploit and cheap to remove, so remove it. The standard expectation for MAC checks is constant-time comparison.

There's a second, quieter problem. A valid signature on its own doesn't stop **replay**. An attacker who captures one genuine "payment captured" webhook can send it again tomorrow.

To prove the side channel exists, run a local benchmark that times verification for guesses with 0 to 31 correct leading bytes. You'll see time rise as more bytes match. Then look for bursts of failed signatures from one source in the webhook logs.

**2. Production architectural fix**

1. **Use the right primitive.** `CryptographicOperations.FixedTimeEquals`. Learn says it compares "in an amount of time that depends on the length of the sequences, but not their values". It returns false early only when the lengths differ, and length isn't secret.
2. **Compare fixed-length bytes, not strings.**
   - Decode the header into a 32-byte buffer and reject any other length at once.
   - Compute the expected MAC with `HMACSHA256.HashData` into a stack buffer.
   - Then compare the two.
   - Never compare hex or Base64 strings with `==`.
3. **Sign the raw body.** Verify against the exact bytes received, before any JSON parsing. Re-serialised JSON won't match, and parsing unauthenticated input first widens the attack surface.
4. **Add replay protection.**
   - Require a signed timestamp (part of the signed string, not a separate header) and reject anything outside a short tolerance window that you set.
   - Record each event ID in a store with a TTL longer than that window, and treat repeats as duplicates, as in [Q273](#sa-m06/h-q273-forged-refund-event-on-an-anonymous-webhook).
   - Then re-fetch payment state from the provider before acting on money.
5. **Rotate keys safely.** During rotation, verify against the current and the previous secret, each with `FixedTimeEquals`. Keep the secrets in Key Vault, loaded through managed identity.
6. **Guardrails.**
   - Rate-limit and alert on signature failures per source IP.
   - Add a lint or review rule that bans `SequenceEqual` and `==` on anything named signature, MAC, hash or token.
   - Note that the .NET 11 API reference lists a static `HMACSHA256.Verify`. Evaluate it when you upgrade from .NET 10. On .NET 10, use the pattern below.

```csharp
// Shape only: check the current docs
static bool IsAuthentic(ReadOnlySpan<byte> key, ReadOnlySpan<byte> signedBytes,
                        string sigHex)
{
    if (sigHex.Length != 64) return false;                 // 32 bytes as hex
    Span<byte> given = stackalloc byte[32];
    if (Convert.FromHexString(sigHex, given, out _, out int w) != OperationStatus.Done
        || w != 32) return false;

    Span<byte> expected = stackalloc byte[32];
    HMACSHA256.HashData(key, signedBytes, expected);       // signedBytes = timestamp + "." + raw body
    return CryptographicOperations.FixedTimeEquals(expected, given);
}
```

**3. Key trade-offs**

- **`FixedTimeEquals`:** the cost is negligible next to computing the HMAC, so there's no performance case for `SequenceEqual` here at all.
- **Timestamp window:** a tight window limits replay but rejects legitimate deliveries the provider delayed or retried. Size it from the provider's retry policy.
- **Event-ID store:** stops exact replays, but adds a dependency. Decide whether to fail open or closed when it's down. For money, fail closed and let the provider retry.
- **Rate limiting:** makes the timing attack slower and noisier, but it isn't a fix on its own.

#### Follow-up question and quick answer

> **Follow-up:** Should you also hide whether the failure was a bad length or a bad MAC?
>
> **Quick answer:** Yes. Return the same 401 response and similar timing for every failure, and keep the detail in internal logs. The length is public, so revealing it costs little. Still, one uniform response is simpler to reason about and test.

> 🔗 **Go deeper:** [3. The webhook handler: verify, store, acknowledge](#fin-payments/h-3-the-webhook-handler-verify-store-acknowledge) · [Mitigation T02: verifying the partner webhook](#sec-threat-modeling/h-mitigation-t02-verifying-the-partner-webhook)

### Q440. Span rewrite or bigger nodes for an EDI parser

> **Scenario.** A freight-forwarding EDI parser allocates 2 GB of substrings a minute and spends 30% of its CPU in GC; one team proposes a rewrite to `ReadOnlySpan<char>` and System.IO.Pipelines, another proposes larger nodes. How do you decide, what do you rewrite first, and how do you keep the code maintainable?

#### Architectural answer

**1. Root cause / core challenge**

The parser makes a new string for every segment, element and component: `Split`, then `Substring`, then `Trim`, then `int.Parse`. Two forces turn this into a 30% GC tax:

- **Rate:** about 33 MB a second of garbage (2 GB ÷ 60 s) keeps Gen0 collecting constantly.
- **Survival:** substrings often outlive the line they came from, because the parser builds a whole interchange object graph before emitting it. They get promoted to Gen1 and Gen2, which are more expensive to collect. If a whole file is read into one string, anything of 85,000 bytes or more lands on the LOH, which is collected only with Gen2.

**Larger nodes don't remove the cause.** They add cores to absorb the tax, but allocations per message don't change, so roughly 30% of whatever you buy still goes to GC. A rewrite removes the work.

Decide with data:

- **`dotnet-counters`:** watch `time-in-gc`, `alloc-rate` and the Gen0, Gen1 and Gen2 counts. The .NET 9+ `System.Runtime` meter exports `dotnet.gc.heap.total_allocated` and `dotnet.gc.pause.time` to OpenTelemetry.
- **`dotnet-trace --profile gc-verbose`:** Learn says it "tracks GC collections and samples object allocations". Open the allocation stacks in PerfView or Visual Studio. Rank call sites by bytes allocated.
- **Survival:** high Gen1 and Gen2 counts relative to Gen0 mean objects are surviving. Fix lifetimes as well as rates.

**2. Production architectural fix**

1. **Buy time cheaply, but only if needed.** Scale out by a node or two while the rewrite happens, and treat it as a cost with an end date.
2. **Rewrite the hot core first, behind a stable seam.** Keep the public output, the typed segment model, unchanged. Replace only the tokeniser and field readers:
   - Tokenise with `ReadOnlySpan<char>`. .NET 9 added `Split` and `SplitAny` on spans that enumerate `Range` values without allocating.
   - Parse numbers and dates straight from spans with `int.TryParse(ReadOnlySpan<char>, …)` or the `decimal` and `DateOnly` equivalents.
   - Map repeated values, such as segment tags, qualifiers and port or unit codes, through a `Dictionary<string,string>` alternate lookup (`GetAlternateLookup<ReadOnlySpan<char>>()`, .NET 9+). Each code then resolves to one cached string with no allocation per field.
   - Materialise strings only for fields that leave the parser, such as names and free text.
3. **Then fix I/O.** Read files and streams with `PipeReader.Create(stream)` and parse each message out of the `ReadOnlySequence<byte>` before `AdvanceTo`, as in [Q437](#sa-m09/h-q437-returning-a-rented-array-while-its-slice-is-in-flight). This removes the read-whole-file strings and LOH buffers. Parse UTF-8 bytes directly where the format allows it, and don't decode to `char` first.
4. **Prove equivalence.** Run old and new parsers side by side on a corpus of real interchanges and compare the outputs field by field. Fuzz the tokeniser, because span code makes off-by-one errors easy.
5. **Keep it maintainable.**
   - Confine span and Pipelines code to one tokeniser assembly with exhaustive tests. The rest stays ordinary C#.
   - Add a BenchmarkDotNet suite with `[MemoryDiagnoser]` to CI, and fail the build if bytes allocated per interchange regress beyond a budget you set.
6. **Measure before and after.** Compare GC % of CPU, allocation rate, p99 latency per interchange, and cost per million messages. Then give back the temporary nodes.

```csharp
// Shape only: check the current docs
static readonly Dictionary<string, string>.AlternateLookup<ReadOnlySpan<char>> Codes =
    KnownCodes.GetAlternateLookup<ReadOnlySpan<char>>();

foreach (Range r in segment.Split('+'))
{
    ReadOnlySpan<char> el = segment[r];
    if (Codes.TryGetValue(el, out string? code)) sink.Code(code);   // no new string
    else if (int.TryParse(el, out int n)) sink.Number(n);
    else sink.Text(el.ToString());                                  // only when it leaves
}
```

**3. Key trade-offs**

| Option | Gain | Cost |
| --- | --- | --- |
| Larger nodes | Hours to deliver, no code risk | The tax stays at about 30% and grows with traffic. Recurring cost |
| Span tokeniser only | Removes most bytes for a small, testable change | `ref struct` rules: no spans across `await` and no span fields in classes |
| Full Pipelines rewrite | Lowest allocations, streaming | Biggest risk, and fewer engineers can maintain it |
| Code lookup table | No allocation for repeated values | The table needs versioning when code lists change |

Choose larger nodes alone only if the parser retires within months.

#### Follow-up question and quick answer

> **Follow-up:** The profile shows Gen0 is cheap and most GC time is Gen2. Does the span rewrite still help?
>
> **Quick answer:** Only partly. Then the problem is survival: the parser holds the whole interchange graph, or reads whole files into LOH strings. Stream messages out as you parse them, so each dies young, and use Pipelines for file I/O. The span work reduces the volume, but the lifetime change removes the Gen2 cost.

> 🔗 **Go deeper:** [Continuous profiling: where the code spends its time](#sre-pillars/h-continuous-profiling-where-the-code-spends-its-time) · [.NET in containers: GC settings that matter](#k8s-pod-lifecycle/h-net-in-containers-gc-settings-that-matter)

## `Channel<T>`, BackgroundService and hosted-service lifetimes (Q441–Q450)

### Q441. Unbounded channel loses acknowledged meter readings

> **Scenario.** A water utility's smart-meter API on Container Apps queues readings in an unbounded `Channel<T>` and returns HTTP 202; when the database slows for 15 minutes, replicas grow to 7 GB and are OOMKilled, losing 2 million acknowledged readings. What should the channel's bounds, full mode and acknowledgement contract be?

#### Architectural answer

**1. Root cause / core challenge**

The 202 promised durability that the design never had. On an unbounded channel, `TryWrite` always returns `true` unless the writer has been completed. Learn says writes to an unbounded channel are performed synchronously because there is always room. So the API said "accepted" the moment a reading reached the replica's heap.

An unbounded queue is still bounded, just by the container's memory limit, and you find that limit with an OOM kill. When the database slowed, the consumer's drain rate fell below the arrival rate and the backlog grew in a straight line. Rough arithmetic: 2 million readings in 15 minutes is about 2,200 readings a second across the fleet. The kernel then killed each replica with no warning. SIGKILL runs no `StopAsync` and no drain, so every buffered reading went with the process. HTTP autoscaling made it worse: new replicas only opened more heap buffers in front of the same slow database. If the head-end deletes a reading once it gets a 202, those readings exist nowhere now. [Q296](#sa-m06/h-q296-buffered-producer-loses-70-000-events-on-oom-kill) is the same trade with the Event Hubs buffered producer.

To prove it:

- The Container Apps system logs show the replicas restarting with an out-of-memory reason at the times of the database slowdown.
- Working set rises in step with database latency, and readings persisted per minute fall while 202s per minute stay flat.
- 202s minus rows persisted, per replica, up to each kill time, adds up to about 2 million.

**2. Production architectural fix**

1. **Bound the channel, and size it in time, not bytes.** Capacity is drain rate per replica times the seconds of buffering you accept. Illustrative: 500 readings a second times 10 seconds is 5,000 items. Leave `FullMode` at its default, `Wait`. Writers never await space in the request path. They call `TryWrite`, which Learn says returns `false` immediately when a `Wait`-mode channel is full.
2. **Shed load honestly.** When the write fails, return 503 with a `Retry-After` header. The head-end keeps the reading and retries with back-off. A rejection is visible and recoverable. A silent loss is neither.
3. **Change the acknowledgement contract: 202 means durable.** Put a durable log between the API and the database. Event Hubs suits meter telemetry, with the meter ID as the partition key. The channel becomes a group-commit buffer. Requests wait while the batcher sends a batch, and each one gets its 202 only after Event Hubs accepts that batch. A separate consumer writes to the database at whatever pace the database allows.
4. **Make retries harmless.** Use meter ID plus reading timestamp as the idempotency key, with an upsert in the database. Retries after a 503 or a timeout then never double-count.
5. **Guardrails.** Track channel depth (bounded channels support `Reader.Count`), the 503 rate, and accepted versus persisted counts per minute. Alert when depth stays above half of capacity. Ask the head-end whether it still holds the lost interval data so you can backfill it.

```csharp
// Shape only: check names in the Channels and Event Hubs docs
var lane = Channel.CreateBounded<(Reading R, TaskCompletionSource Ack)>(
    new BoundedChannelOptions(5_000) { FullMode = BoundedChannelFullMode.Wait,
                                       SingleReader = true });

app.MapPost("/readings", async (Reading r, CancellationToken ct) =>
{
    var ack = new TaskCompletionSource(TaskCreationOptions.RunContinuationsAsynchronously);
    if (!lane.Writer.TryWrite((r, ack)))
        return Results.StatusCode(503);           // plus a Retry-After header
    await ack.Task.WaitAsync(TimeSpan.FromSeconds(5), ct); // timeout -> 503
    return Results.Accepted();                    // only after Event Hubs said yes
});
// Batcher: read up to 500 items, one SendAsync to Event Hubs, then
// TrySetResult on every ack, or TrySetException on every ack if the send fails.
```

**3. Key trade-offs**

| Choice | Gain | Cost |
| --- | --- | --- |
| Bounded channel with 503 | Memory is capped and rejections are visible | Clients must retry, and you need a retry contract with the head-end |
| Durable acknowledgement | A 202 survives OOM kills and deployments | Adds a broker round trip per batch, plus an Event Hubs namespace to run |
| Group commit | Fewer, larger sends | Each request waits for its batch, so tune batch size against latency |
| `DropOldest` instead | Never blocks | Silent loss. Wrong for metered water |

#### Follow-up question and quick answer

> **Follow-up:** Why not keep the unbounded channel and just set a higher memory limit?
>
> **Quick answer:** That only moves the cliff. A 15-minute slowdown at 2,200 readings a second is about 2 million items whatever the limit, and the next slowdown can be longer. Without a bound you can't make a promise, and without a durable acknowledgement the promise you make is false.

> 🔗 **Go deeper:** [Queue-based load levelling](#services-scale/h-queue-based-load-levelling-the-restaurant-ticket-rail) · [At-least-once: ack after](#messaging-delivery/h-at-least-once-ack-after) · [Bulkheads, fallbacks and load shedding](#services-resilience/h-bulkheads-fallbacks-and-load-shedding)

### Q442. Full mode for billable usage events

> **Scenario.** A greenfield SaaS usage-metering pipeline must choose how its bounded `Channel<T>` behaves when full: wait and slow the API, drop the oldest events, or spill to durable storage. Finance says billable events must never vanish; product says API latency must never suffer. Which do you choose, and why?

#### Architectural answer

**1. Root cause / core challenge**

None of the three in-memory options meets both demands, because the buffer itself is the problem. A channel lives in one process. Whatever full mode you pick, a crash, OOM kill or deployment drops everything in it.

Here is what each `BoundedChannelFullMode` really does:

- **`Wait`** (the default). `WriteAsync` waits for space and `TryWrite` returns `false`. No loss while the process lives, but the API slows exactly when metering falls behind. That breaks product's rule.
- **`DropOldest`, `DropNewest`, `DropWrite`.** Learn says these remove the oldest or newest item, or drop the item being written. In the runtime source, the write still returns `true` in these modes. The caller believes the event was recorded. That breaks finance's rule, and quietly.
- **Spill in the `itemDropped` callback.** The `CreateBounded(options, itemDropped)` overload, available since .NET 6, calls an `Action<T>`. The runtime invokes it synchronously on the writer's thread. Spilling to a remote store there means blocking I/O in the request path. Spilling to the container's local disk is only as durable as that replica.

So the real question isn't the full mode. It's where a billable event first becomes durable. Product's rule also needs restating as a budget, for example "p99 must not rise by more than X ms". "Never suffer" can't be measured.

**2. Production architectural fix**

1. **Split the lanes by consequence.** Billable usage events go on the durable lane. Operational telemetry, such as latency samples and feature-usage analytics, goes on an in-memory lane.
2. **Billable lane: make it durable before you return.** The best option is a transactional outbox. Write the usage event in the same database transaction as the operation that earns it, so the event exists if and only if the work happened. See [Q211](#sa-m05/h-q211-dual-writes-that-lose-and-invent-orders). Where an operation has no transaction, await a send to Event Hubs or Service Bus with a deterministic event ID. That costs one broker round trip. Measure it against the latency budget, and batch with group commit as in [Q441](#sa-m09/h-q441-unbounded-channel-loses-acknowledged-meter-readings) if it doesn't fit.
3. **Decide the failure policy with finance.** If the durable store is unavailable, either reject the call, which costs availability, or serve it and record it in a recovery log, which risks revenue leakage. Write down that choice. It is a business decision, not a channel setting.
4. **Telemetry lane: never slow the API.** Use a bounded channel in `DropOldest` mode with an `itemDropped` callback that only increments a counter, which is cheap and synchronous.
5. **Reconcile.** Each day, compare billable events against API gateway request logs per tenant, and alert on any gap.

```csharp
// Telemetry lane: lossy by design, every loss counted
var telemetry = Channel.CreateBounded<Sample>(
    new BoundedChannelOptions(10_000) { FullMode = BoundedChannelFullMode.DropOldest },
    static _ => Metrics.TelemetryDropped.Add(1));   // keep it tiny: runs on the writer

// Billable lane: durable before the response (shape only: check the Event Hubs docs)
await producer.SendAsync(new[] { ToEventData(usage, id: usage.OperationId) },
                         new SendEventOptions { PartitionKey = usage.TenantId }, ct);
```

**3. Key trade-offs**

| Option | Finance | Product | Verdict |
| --- | --- | --- | --- |
| `Wait` | Safe until a crash | Latency spikes when metering lags | No |
| Drop modes | Silent loss | Fine | Telemetry only |
| Spill in callback | Local disk, or sync I/O | Blocking writes | No |
| Outbox or awaited broker send | Durable | A small, fixed cost per call | Billable events |

The durable lane adds a broker or an outbox relay to run. Choose differently only if finance agrees that estimated billing within a stated tolerance is acceptable.

#### Follow-up question and quick answer

> **Follow-up:** Can we aggregate usage in memory, for example a count per tenant per minute, to cut broker traffic?
>
> **Quick answer:** Only if each aggregate is made durable before you rely on it. A crash loses up to one window per replica. Safer: send raw events durably and aggregate downstream, or use an outbox row per operation and aggregate when the relay runs.

> 🔗 **Go deeper:** [The transactional outbox: the dual-write trap](#services-resilience/h-the-transactional-outbox-the-dual-write-trap) · [Q296. Buffered producer loses 70,000 events on OOM kill](#sa-m06/h-q296-buffered-producer-loses-70-000-events-on-oom-kill)

### Q443. Dead channel consumer hangs every writer

> **Scenario.** A ride-hailing dispatch service's single `Channel<T>` consumer throws on one malformed event and exits its `ReadAllAsync` loop; within minutes the bounded channel fills, every `WriteAsync` in the API awaits forever, and requests hang with no errors logged. Walk me through the failure and the supervision pattern you would add.

#### Architectural answer

**1. Root cause / core challenge**

There are three faults in a row.

1. **One item ended the loop.** The consumer was `await foreach (var e in reader.ReadAllAsync(ct)) Handle(e);` with no try/catch around each item. A malformed event threw, the exception left the loop, and the consumer task faulted.
2. **Nobody observed the fault.** If this loop had been a `BackgroundService.ExecuteAsync` awaited by the host, .NET 6 and later would log the exception and, by default, stop the host. The silence tells you it was started fire-and-forget, for example `_ = Task.Run(ConsumeAsync)`, or with `BackgroundServiceExceptionBehavior.Ignore`. Either way the faulted task just sat there. (Host-level crash behaviour is a separate design question, covered later in this module.)
3. **The channel never learnt that its reader had died.** Nothing called `Complete`, so the channel stayed open. In `Wait` mode, `WriteAsync` on a full channel waits for space. With no reader, space never comes. Requests waited for their callers' timeouts. Nothing threw, so nothing was logged, and the health endpoint stayed green because the process was alive.

```mermaid
sequenceDiagram
  participant A as API request
  participant C as Bounded channel
  participant W as Consumer
  W->>C: ReadAllAsync loop
  A->>C: WriteAsync event 1
  C-->>W: event 1, malformed
  W--xW: throws, loop exits, task faults
  A->>C: WriteAsync events 2 to N
  Note over C: Fills to capacity, no reader
  A->>C: WriteAsync event N plus 1
  Note over A,C: Waits for space that never comes
```

To prove it: `dotnet-dump analyze` then `dumpasync` shows hundreds of state machines parked in the bounded channel's write path. The consumer task is `Faulted`, the channel's `Reader.Count` is pinned at capacity, and the "events processed" counter flat-lines at the time of the malformed event.

**2. Production architectural fix**

1. **Isolate each item.** Wrap each item in its own try/catch. Malformed or permanently invalid events go to a poison store, such as a table, a blob or a Service Bus dead-letter queue, with the reason and the raw payload, and the loop carries on. Transient errors get a bounded retry with back-off.
2. **Supervise the loop.** Run it from a `BackgroundService` so the host owns it. An outer loop catches anything unexpected, logs it, backs off and restarts. After N restarts in a window, stop trying to heal.
3. **Fail the writers, don't strand them.** When the supervisor gives up, call `Writer.TryComplete(ex)`. Learn says a closed channel throws `ChannelClosedException`, so writers fail fast and the API returns 503.
4. **Bound every write.** Use `WriteAsync(item, ct)` with a token linked to the request and a short timeout, for example 200 ms (illustrative). Or use `TryWrite` and return 503. No request should ever await without a limit.
5. **Make health mean progress.** The consumer stamps a last-progress time. A health check reports unhealthy when the backlog is above zero and there has been no progress for 30 seconds (illustrative). Wire it to readiness to shed traffic, and to liveness to restart the replica.

```csharp
protected override async Task ExecuteAsync(CancellationToken stop)
{
    for (int restarts = 0; !stop.IsCancellationRequested; restarts++)
    {
        try
        {
            await foreach (var e in _reader.ReadAllAsync(stop))
            {
                try { await HandleAsync(e, stop); _health.Progress(); }
                catch (Exception ex) when (IsPermanent(ex)) { await _poison.SaveAsync(e, ex, stop); }
            }
            return;                                   // channel completed normally
        }
        catch (OperationCanceledException) when (stop.IsCancellationRequested) { return; }
        catch (Exception ex)
        {
            _log.LogError(ex, "Dispatch consumer crashed, restart {N}", restarts);
            if (restarts >= 5) { _writer.TryComplete(ex); throw; }  // fail loud
            await Task.Delay(TimeSpan.FromSeconds(1 << restarts), stop);
        }
    }
}
```

**3. Key trade-offs**

- **Poison parking** keeps dispatch moving. It needs an owner, a replay tool and an alert, or it becomes a silent loss of its own.
- **Restarting in-process** hides crash loops unless you count restarts and alert on them.
- **`TryComplete` with an exception** turns a hang into 503s. That's louder, but clients can retry against a healthy replica.
- **Short write timeouts** shed load early during bursts. Tune them against the p99 latency you are prepared to accept.

#### Follow-up question and quick answer

> **Follow-up:** Why not catch everything at item level and never restart?
>
> **Quick answer:** Item-level catches handle bad data. They can't handle a broken dependency, such as a disposed client or exhausted connections, which fails every item. Without a supervisor and a restart budget, you'd poison-park the whole stream. Classify the error, park permanent failures, retry transient ones, and escalate when everything is failing.

> 🔗 **Go deeper:** [What makes a message "poison"](#messaging-failures/h-what-makes-a-message-poison) · [Probes: three questions, three consequences](#k8s-pod-lifecycle/h-probes-three-questions-three-consequences) · [Q255. Poison amendments in an ordered portfolio session](#sa-m06/h-q255-poison-amendments-in-an-ordered-portfolio-session)

### Q444. SingleReader broken by four parallel readers

> **Scenario.** A courier platform set `SingleReader = true` on a `Channel<T>` for speed, then later scaled to four parallel readers to cut lag; parcels are now occasionally processed twice or skipped. Why, and how do you scale channel consumers while keeping per-parcel ordering?

#### Architectural answer

**1. Root cause / core challenge**

`SingleReader = true` is a promise you make to the channel, not a setting it enforces. Learn defines it as a guarantee that "there will only ever be at most one read operation at a time". The remarks say the channel "may be able to optimize certain operations" because of it. Nothing checks the promise at run time, so breaking it doesn't throw. It just corrupts.

In the current runtime source, `Channel.CreateUnbounded` with `SingleReader = true` returns a `SingleConsumerUnboundedChannel`. It stores items in a queue that, per its own comments, "supports at most one writer and one reader at a time". Writers are synchronised, but reads aren't. Four readers racing on the dequeue can both take the same item (processed twice) or move past one (skipped). The class also keeps a single slot for a waiting reader, and its source comment says a second waiter means the channel "is being used erroneously", so it cancels the outstanding read. That can end a `ReadAllAsync` loop on a spurious cancellation. Bounded channels ignore the flag today, but that is an implementation detail: the documented contract is the promise.

There's a second, separate bug. With four competing readers, even correctly configured, events for one parcel run concurrently. "Out for delivery" can commit after "delivered".

To prove it:

- Check which factory and options build the channel.
- Group processed events by event ID and look for counts of 2, and for sequence gaps per parcel.
- Reproduce it in a stress test: four readers on a `SingleReader` unbounded channel, with a million sequenced items.

**2. Production architectural fix**

1. **Stop the corruption.** Set `SingleReader = false`, or go back to one reader. That fixes the data structure, but not the ordering.
2. **Partition by key.** Create N bounded channels, each with exactly one reader, so `SingleReader = true` is true again. The writer routes each event by a stable hash of the parcel ID modulo N. Each parcel always lands on the same lane, so its events stay in order, and you get N-way parallelism.
3. **Keep consumers idempotent anyway.** Dedupe on event ID, and apply a parcel version check so that an older status can't overwrite a newer one. Upstream delivery is at-least-once in any case.
4. **Order across replicas too.** In-process lanes only order events inside one pod. Upstream, route each parcel to one consumer: Service Bus sessions with `SessionId` set to the parcel ID, or an Event Hubs partition key. See [Q278](#sa-m06/h-q278-eight-partitions-outgrown-with-per-match-ordering) for sizing partitions under per-key ordering.
5. **Guardrails.** Build channels only through one factory that sets `SingleReader` from the actual reader count. Track per-lane depth, so you can see skew, and run a concurrency test in CI.

```csharp
// Shape only
sealed class ParcelLanes
{
    private readonly Channel<ScanEvent>[] _lanes;
    public ParcelLanes(int n) => _lanes = Enumerable.Range(0, n)
        .Select(_ => Channel.CreateBounded<ScanEvent>(new BoundedChannelOptions(2_000)
            { SingleReader = true, FullMode = BoundedChannelFullMode.Wait }))
        .ToArray();

    public ValueTask WriteAsync(ScanEvent e, CancellationToken ct) =>
        _lanes[(int)(StableHash(e.ParcelId) % (uint)_lanes.Length)].Writer.WriteAsync(e, ct);

    public IEnumerable<ChannelReader<ScanEvent>> Readers => _lanes.Select(l => l.Reader);
}
// Start one consumer task per reader. Never two on the same lane.
```

**3. Key trade-offs**

- **Partitioned lanes** keep order per parcel, but one busy key can saturate a lane. Parcel keys are fine-grained, so the skew is usually small. Depot-level keys would not be.
- **N is fixed at start-up.** Changing it re-routes keys, so drain the lanes before you resize.
- **`SingleReader = false` with competing readers** is simpler and scales evenly, but it is only safe when order doesn't matter or the consumers are fully commutative.
- **Partitioning in the broker** (sessions or partitions) adds a service, but it orders events across pods, not just within one.

#### Follow-up question and quick answer

> **Follow-up:** Can you use `string.GetHashCode` for the lane hash?
>
> **Quick answer:** Within one process it is consistent, so routing works. But .NET randomises string hashing per process, so lane numbers differ between replicas and restarts, which spoils logs and any persisted mapping. Use a stable hash such as xxHash or FNV over the parcel ID bytes.

> 🔗 **Go deeper:** [Why a key gives you ordering](#messaging-delivery/h-why-a-key-gives-you-ordering) · [Choose the smallest unit that needs ordering](#messaging-delivery/h-choose-the-smallest-unit-that-needs-ordering)

### Q445. In-process channel or Service Bus for returns

> **Scenario.** A greenfield e-commerce returns service handles 300 returns a minute that must never be lost, and the team debates an in-process `Channel<T>` pipeline inside the API pods versus Azure Service Bus feeding a separate worker. Which do you choose, what does each cost, and what would change your mind?

#### Architectural answer

**1. Root cause / core challenge**

This is a durability decision, not a throughput one. 300 returns a minute is 5 a second, which is trivial for either option. "Must never be lost" rules out any design where the only copy of the work is in a pod's memory.

An in-process channel loses its contents whenever the process ends without draining:

- **OOM kills and crashes.** SIGKILL runs no clean-up.
- **Deployments and scale-in.** Container Apps sends SIGTERM and then SIGKILL after 30 seconds, and the host's own shutdown timeout also defaults to 30 seconds. A refund call stuck on a slow payment provider doesn't finish in time.
- **Node or zone loss.**

A channel also has no retry state, no dead-letter queue and no visibility across pods, and it couples the API's scaling to the worker's.

Service Bus accepts a message durably before `SendMessageAsync` returns. Peek-lock gives at-least-once delivery. Learn's maximum delivery count defaults to 10, after which the message moves to the dead-letter queue, where it stays until someone handles it. That is the same guarantee [Q257](#sa-m06/h-q257-receive-and-delete-jobs-lost-in-a-node-pool-upgrade) lost by switching to receive-and-delete.

There's a hidden trap in the Service Bus design too: a dual write. If the API commits the return row and then sends the message, a crash between the two loses the work or invents it ([Q211](#sa-m05/h-q211-dual-writes-that-lose-and-invent-orders)).

**2. Production architectural fix**

Choose Service Bus, fed by a transactional outbox.

1. **Commit once.** The API writes the return and an outbox row in one database transaction, then returns 202.
2. **Relay.** A relay publishes outbox rows to a Service Bus queue. Set `MessageId` to the return ID and turn on duplicate detection. Learn's default window is 10 minutes, and it needs Standard or Premium. A relay retry then doesn't create a second message.
3. **Worker.** A separate Container App uses a `ServiceBusProcessor` in peek-lock mode and settles every message on every path. It is idempotent on the return ID, using an inbox table ([Q217](#sa-m05/h-q217-inbox-table-for-a-scaled-out-points-consumer)). A KEDA `azure-servicebus` scale rule scales it on queue length.
4. **Poison handling.** Messages that fail validation are dead-lettered with a reason. Alert on dead-letter count above zero, and give operations a replay runbook.
5. **Reconcile.** A daily job finds returns that are "accepted" but have had no refund or label after an SLA, for example 4 hours (illustrative).

```mermaid
flowchart LR
  api["Returns API"] --> db["Azure SQL Database<br/>return row plus outbox row"]
  db --> relay["Outbox relay"]
  relay --> sb["Service Bus"]
  sb --> worker["Returns worker<br/>peek-lock, idempotent"]
  worker --> pay["Refund and label providers"]
  sb --> dlq["Dead-letter queue<br/>alert and replay"]
```

**3. Key trade-offs**

| | In-process channel | Outbox plus Service Bus |
| --- | --- | --- |
| Loss on crash or deploy | Yes | No: the database and the broker are durable |
| Latency to start work | Microseconds | Relay poll plus a broker hop: seconds at worst, fine for returns |
| Retries and dead-letter queue | Hand-built | Built in |
| Cost | No new infrastructure | A namespace (Standard, or Premium for isolation), a relay and a worker app |
| Operations | Simple until it fails | Dead-letter ownership, lock tuning, idempotency |

What would change my mind:

- **The work is best-effort or can be rebuilt**, such as cache warming or analytics. Then a channel is fine.
- **The database row is already the queue.** If a worker sweeps "pending" rows at 5 a second, you can use a channel only to wake that worker sooner, with the table as the source of truth.
- **Volume grows to streaming scale and needs replay.** Then use Event Hubs.

#### Follow-up question and quick answer

> **Follow-up:** Why not skip the outbox and send to Service Bus inside the request, before writing the database?
>
> **Quick answer:** That reverses the dual write. Now a message can exist for a return the database never saved, and the worker acts on a phantom. The outbox makes "return saved" and "work queued" one atomic fact. The relay adds seconds, not risk.

> 🔗 **Go deeper:** [The transactional outbox: the dual-write trap](#services-resilience/h-the-transactional-outbox-the-dual-write-trap) · [PeekLock: a library loan with a due date](#messaging-service-bus/h-peeklock-a-library-loan-with-a-due-date) · [Dead-letter queues: the lost-property office](#messaging-failures/h-dead-letter-queues-the-lost-property-office)

### Q446. One poison message stops every mortgage pod

> **Scenario.** A building society's mortgage API hosts five `BackgroundService` workers; one worker's unhandled exception on a malformed message stops the whole host, and all 12 pods crash-loop, taking the customer-facing API down for 25 minutes. What is the default behaviour, and how do you isolate worker failures without hiding them?

#### Architectural answer

**1. Root cause / core challenge**

The default did exactly what it says. Since .NET 6, an exception that escapes `ExecuteAsync` is logged and, by default, **stops the host**. `HostOptions.BackgroundServiceExceptionBehavior` defaults to `StopHost`; the alternative is `Ignore`. Learn's reasoning is that unhandled exceptions "shouldn't be ignored". Before .NET 6 the exception was lost and the worker went silently dead.

Three design choices turned one bad message into an outage:

- **One process, two jobs.** The workers share a host with Kestrel. When the host stops, the API stops with it.
- **No per-message boundary.** The parse error escaped the receive loop, so a data problem became a process problem.
- **Redelivery spreads the crash.** The message was never completed, so after the lock expired the queue delivered it to another pod, which also died. Each delivery takes one more pod down until the message finally dead-letters or every pod is in `CrashLoopBackOff` with exponential back-off. 25 minutes is roughly deliveries multiplied by lock expiry and restart back-off.

To prove it:

- Look for the host's "BackgroundService failed" error followed by "Application is shutting down" in every pod's logs.
- Check that the restart timestamps line up with the message's delivery count on Service Bus.
- Confirm the dead-lettered message ID is the same in each crash.

**2. Production architectural fix**

1. **Stop the bleed.** Dead-letter or move the message by hand, or scale the workers to zero with a flag, so the API pods stay up.
2. **Put a boundary round each message.** Permanent errors, such as malformed input, are dead-lettered with a reason. Transient errors are abandoned so they retry. Only cancellation leaves the loop. The pattern is in [Q255](#sa-m06/h-q255-poison-amendments-in-an-ordered-portfolio-session).
3. **Split the deployment.** Run the workers as a separate Deployment from the same image, with a flag that registers only the hosted services. The API runs no workers. A worker crash then restarts a worker pod, never the customer path, and each scales on its own signal (KEDA on queue length for workers, HTTP for the API).
4. **Keep `StopHost` in the worker deployment.** A crash restart is honest supervision there, and Kubernetes already counts and alerts on it. Use `Ignore` only with a **heartbeat health check** per worker, because `Ignore` brings back the old silently-dead worker.
5. **Make the failure visible.** Expose a poison-message counter, alert on dead-letter depth and on worker restarts, and include the message ID and reason in the dead-letter properties.
6. **Guardrail.** Add a contract test that sends malformed messages to every worker and asserts that the host keeps running and the message lands in the dead-letter queue.

```csharp
// Shape only: check names in the Azure.Messaging.ServiceBus docs
protected override async Task ExecuteAsync(CancellationToken ct)
{
    while (!ct.IsCancellationRequested)
    {
        var msg = await _receiver.ReceiveMessageAsync(cancellationToken: ct);
        if (msg is null) continue;
        try
        {
            var cmd = RateChange.Parse(msg.Body);          // may throw
            await _handler.HandleAsync(cmd, ct);
            await _receiver.CompleteMessageAsync(msg, ct);
        }
        catch (FormatException ex)                          // permanent
        {
            await _receiver.DeadLetterMessageAsync(msg, "Malformed", ex.Message, ct);
            _poison.Add(1);
        }
        catch (Exception ex) when (ex is not OperationCanceledException)
        {
            _log.LogError(ex, "Transient failure on {Id}", msg.MessageId);
            await _receiver.AbandonMessageAsync(msg, cancellationToken: ct);
        }
        _heartbeat.Beat(nameof(RateChangeWorker));
    }
}
```

**3. Key trade-offs**

| Choice | Gain | Cost |
| --- | --- | --- |
| Separate worker Deployment | The API's blast radius excludes workers | A second Deployment, probes and scaling rules to run |
| `StopHost` in workers | Failures are loud and restarts are counted | A poison loop still burns restarts if step 2 is missing |
| `Ignore` with heartbeat | One bad worker doesn't stop the other four | Needs a health check per worker, or it fails silently |
| Classifying exceptions | Bad data parks and good data flows | Someone has to own the dead-letter queue |

Keep workers in the API process only when they are tiny, stateless and a crash really should take the pod down.

#### Follow-up question and quick answer

> **Follow-up:** Why not wrap the whole of `ExecuteAsync` in try/catch and restart the loop forever?
>
> **Quick answer:** That catches everything, including bugs in your own code, and the message is retried forever. You get a hot loop with no restart count and no alert. Catch per message, classify the error, and when the loop itself fails, let it fail loudly in a deployment that can afford it.

> 🔗 **Go deeper:** [What makes a message "poison"](#messaging-failures/h-what-makes-a-message-poison) · [Step 9: health checks, liveness vs readiness](#services-observability/h-step-9-health-checks-liveness-vs-readiness)

### Q447. Cache warm-up no longer blocks start-up in .NET 10

> **Scenario.** After a hospital-style shift-rostering API moves to .NET 10, a worker that warms its rules cache synchronously at the top of `ExecuteAsync` no longer delays start-up; pods pass readiness and serve 15 seconds of wrong shift rules after every deployment. What changed in the host, and where does mandatory start-up work belong?

#### Architectural answer

**1. Root cause / core challenge**

The premise is right. The .NET 10 breaking-changes page says `BackgroundService` now runs **all** of `ExecuteAsync` on a background thread. Before .NET 10, the synchronous part before the first `await` ran on the main thread during start-up and blocked the other services from starting.

The team relied on that accident without knowing it:

- Learn says hosted services' `StartAsync` runs **before** the server starts, and in sequence. In .NET 8, the synchronous warm-up ran inside `BackgroundService.StartAsync`. So Kestrel didn't listen until the cache was full, and the readiness probe couldn't pass early.
- In .NET 10, `StartAsync` returns at once. Kestrel listens, the readiness probe (which checks nothing about the cache) passes, and requests read an empty or default rule set for about 15 seconds.
- The ordering was never a contract. A warm-up that had been written as `await LoadAsync()` would have had the same bug on .NET 8.

The second fault is that the API **serves a default** when the cache is empty, instead of refusing. Wrong rosters are worse than a 503.

To prove it:

- Log the cache-loaded timestamp and the "Now listening" timestamp, and compare them across the .NET 8 and .NET 10 images.
- Count responses whose rules version is null or default in the first 20 seconds after pod start.

**2. Production architectural fix**

1. **Fail closed now.** If the cache has no loaded version, the rules endpoints return 503 with `Retry-After`. Never serve defaults.
2. **Move mandatory work to where start-up waits.** The breaking-change page names the options: the constructor, an override of `StartAsync` that works before calling `base.StartAsync`, `IHostedLifecycleService` (`StartingAsync` runs before every `StartAsync`), or a plain `IHostedService`. Prefer a small `IHostedService` registered first, which awaits the load with a deadline.
3. **Gate readiness on the real condition as well.** Add a health check tagged `ready` that reports Unhealthy until the cache has a version, and map the readiness probe to `/healthz/ready`. Keep liveness free of dependencies. That is Learn's `StartupHealthCheck` pattern, and it protects you even if someone later makes start-up concurrent.
4. **Keep start-up bounded.** Put a timeout on the load. If it fails, the host fails to start and the rollout stops, instead of hanging.
5. **Guardrail.** Add an integration test that starts the host, fires a request immediately, and asserts either the correct version or 503. Read the .NET breaking-changes page for every runtime upgrade.

```csharp
// Shape only: register before the workers
public sealed class RulesWarmup(IRulesCache cache) : IHostedService
{
    public async Task StartAsync(CancellationToken ct)
    {
        using var cts = CancellationTokenSource.CreateLinkedTokenSource(ct);
        cts.CancelAfter(TimeSpan.FromSeconds(60));       // illustrative bound
        await cache.LoadAsync(cts.Token);                 // server waits for this
    }
    public Task StopAsync(CancellationToken ct) => Task.CompletedTask;
}

builder.Services.AddHostedService<RulesWarmup>();
builder.Services.AddHealthChecks()
    .AddCheck<RulesCacheReadyCheck>("rules", tags: ["ready"]);
```

**3. Key trade-offs**

- **Blocking start-up** makes pods slower to listen. Readiness and the start-up probe's thresholds must allow for the load time, or pods restart during warm-up.
- **Readiness gating alone** keeps the server listening early, so you can still see it in metrics, but anything that calls a pod without checking readiness still needs the 503 guard.
- **`ServicesStartConcurrently = true`** speeds start-up but removes the ordering that step 2 relies on, so the health gate becomes essential.
- **Lazy loading on first request** avoids start-up cost, but it moves the latency spike and failure onto a user.

#### Follow-up question and quick answer

> **Follow-up:** The rules change during the day. Does warm-up at start-up solve freshness?
>
> **Quick answer:** No. It only fixes the empty window. Refresh on a timer or a change event, swap the whole rule set atomically, stamp every response with the rules version, and keep serving the last good version if a refresh fails, with an alert. Treat staleness as a metric, not a surprise. The failure-isolation side of hosted workers is in [Q446](#sa-m09/h-q446-one-poison-message-stops-every-mortgage-pod).

> 🔗 **Go deeper:** [Probes: three questions, three consequences](#k8s-pod-lifecycle/h-probes-three-questions-three-consequences) · [Step 9: health checks, liveness vs readiness](#services-observability/h-step-9-health-checks-liveness-vs-readiness)

### Q448. Ten-minute batches killed on every deployment

> **Scenario.** A pensions administrator's annual-statement worker on AKS processes 10-minute batches; on every deployment, the host's shutdown timeout and the pod's termination grace period both expire mid-batch, and re-run batches send duplicate statements. How do you design graceful shutdown, checkpoints and timeouts across the host and the platform?

#### Architectural answer

**1. Root cause / core challenge**

Two 30-second clocks are racing a 10-minute unit of work, and the unit isn't safe to repeat.

- **The host clock.** `HostOptions.ShutdownTimeout` defaults to 30 seconds (5 seconds in .NET 5 and earlier). On SIGTERM the host cancels `stoppingToken` and waits for `ExecuteAsync`. When the timeout expires, Learn says remaining services stop "even if they're still processing".
- **The platform clock.** Kubernetes' `terminationGracePeriodSeconds` defaults to 30 seconds, and a `preStop` hook runs inside that time. After it, the kubelet sends SIGKILL. With both set to 30 seconds and the host's clock starting slightly later, SIGKILL usually wins, so even the clean-up logging is lost.
- **The real bug: the checkpoint is per batch.** Progress is saved only when a batch finishes. A batch killed at minute 7 restarts from the beginning and re-sends every statement it already sent. No timeout setting fixes that, because a node failure or OOMKill never gives you a grace period at all.

To prove it, join the `Killing` events in the pod events or AKS control-plane logs with the statement-send log. The duplicates' first and second send times should straddle a deployment, and every duplicated batch should have a start time without a completion record.

**2. Production architectural fix**

1. **Make sending idempotent first.** Each statement has a deterministic key, such as `stmt:{memberId}:{taxYear}:{version}`. The sender records the key in a sent table under a unique constraint, and checks it before calling the print or email provider. Pass the key to the provider if it supports one. This makes re-runs harmless, as in [Q202](#sa-m05/h-q202-crash-safe-payout-steps-and-idempotent-transfers).
2. **Checkpoint per item, not per batch.** Workers claim small leased units (for example, 50 members), mark each statement sent as they go, and a restarted pod resumes from the cursor and skips sent keys.
3. **On SIGTERM, stop claiming and finish the current item.** `stoppingToken` stops new claims. The in-flight item gets its own short deadline, well under the shutdown timeout.
4. **Align the clocks.** Set the item deadline below `ShutdownTimeout`, and set `terminationGracePeriodSeconds` above `preStop` plus `ShutdownTimeout` plus a margin. For example (illustrative): 20-second items, 45-second host timeout, 60-second grace period. Don't stretch the grace period to 11 minutes: it slows every rollout and node drain, and still doesn't cover SIGKILL.
5. **Take the annual run off the deployment path.** Run it as a KEDA `ScaledJob` or a Kubernetes Job. KEDA's default rollout terminates existing Jobs when the ScaledJob changes. `rollout.strategy: gradual` leaves running Jobs alone and starts only new ones on the new spec. See [Q98](#sa-m02/h-q98-nine-hour-nightly-job-draining-service-bus) for sizing such jobs.
6. **Guardrail.** Alert on any statement key sent twice (expect zero), and run a chaos test that kills a worker mid-batch and asserts no duplicates.

```mermaid
sequenceDiagram
  participant K as Kubelet
  participant H as Host
  participant W as Statement worker
  participant D as Store
  K->>H: SIGTERM, grace period 60 s
  H->>W: stoppingToken cancelled
  W->>W: stop claiming new items
  W->>D: finish current item, record sent key
  W->>D: save cursor
  W-->>H: ExecuteAsync returns
  H-->>K: process exits before SIGKILL
  Note over K,D: A new pod resumes from the cursor and skips sent keys
```

*Shutdown becomes a short, bounded wait, and correctness comes from the keys, not from finishing in time.*

```csharp
// Shape only
while (!stoppingToken.IsCancellationRequested)
{
    var item = await _store.ClaimNextAsync(_runId, stoppingToken);  // leased
    if (item is null) break;
    using var cap = new CancellationTokenSource(TimeSpan.FromSeconds(20));
    var key = $"stmt:{item.MemberId}:{item.TaxYear}:{item.Version}";
    await _sender.SendOnceAsync(key, item.Render(), cap.Token);      // dedupe
    await _store.MarkSentAsync(item.Id, key, cap.Token);             // checkpoint
}
```

**3. Key trade-offs**

- **Per-item checkpoints** add a write per statement. At annual-statement volumes that is cheap next to a duplicate posted to a pensioner.
- **A sent table** must live as long as the risk of a re-run, and needs a retention rule.
- **Jobs instead of a long-running worker** separate batch from deploys, but add job history, retry limits and a separate scaler to run.
- **A longer grace period** is fine for minutes-long items, but it delays node upgrades. Size it to one item, not to a batch.

#### Follow-up question and quick answer

> **Follow-up:** The print provider takes 90 seconds to acknowledge and has no idempotency key. Now what?
>
> **Quick answer:** Write the intent to an outbox before calling, put your statement key in the provider's reference field, and on an unknown outcome query the provider by reference before re-sending. Then the item deadline can be short, because an interrupted send is resolved by lookup, not by waiting.

> 🔗 **Go deeper:** [The termination sequence: the race behind the 15-second errors](#k8s-pod-lifecycle/h-the-termination-sequence-the-race-behind-the-15-second-errors) · [The rules for idempotency keys](#messaging-delivery/h-the-rules-for-idempotency-keys) · [Q257. Receive-and-delete jobs lost in a node-pool upgrade](#sa-m06/h-q257-receive-and-delete-jobs-lost-in-a-node-pool-upgrade)

### Q449. Captive scoped tariff rules in a hosted service

> **Scenario.** A ferry operator's pricing worker, a `BackgroundService`, takes a scoped tariff-rules service in its constructor; scope validation runs only in Development, so production has run for four months on rules loaded at start-up and under-charges after every tariff change. What is the root cause, and what is the correct scope-per-iteration pattern?

#### Architectural answer

**1. Root cause / core challenge**

This is a **captive dependency**. `AddHostedService` registers the worker as a **singleton**, and Learn says no scope is created for a hosted service by default. The scoped tariff service was resolved from the root provider when the worker was built, and then lived as long as the process. Learn's service-lifetimes page warns that resolving a scoped service from a singleton "causes the scoped service to behave like a singleton". Whatever rules it loaded at start-up were used until the next deployment, so every tariff change between deployments went unpriced.

Why nothing caught it:

- The default builders enable **scope validation and `ValidateOnBuild` only when the environment is Development**. In Development, resolving the scoped service from the root throws, so the error should have appeared there. If it didn't, the usual reasons are a custom environment name (such as "Local") or the worker being switched off locally. Find out which.
- The service probably also holds a `DbContext`, which is scoped too, so it shares one change tracker across four months of iterations. That brings growing memory, stale tracked entities and thread-safety risk.

To prove it:

- Log the tariff version used per pricing run. It should stay flat between deployments and step up only at deployment.
- Join fares to the tariff-effective dates to size the under-charge.
- Start the service with `ValidateScopes` on, and expect an `InvalidOperationException` that names the worker and the service.

**2. Production architectural fix**

1. **Contain.** Restart the workers to pick up today's tariff, and reconcile under-charged bookings with finance. Whether to re-bill customers is a commercial decision, not a technical one.
2. **Create a scope per unit of work.** Inject `IServiceScopeFactory`, and in each iteration create an async scope, resolve the tariff service and pricer, do the work, and dispose the scope. This is Learn's documented pattern for scoped services in a `BackgroundService`.
3. **Make freshness explicit.** Inside the scope, load the rules by version: check a cheap version stamp or ETag, and reload only when it changes. Or invalidate on a "tariff published" event. If you need plain configuration, use `IOptionsMonitor<T>`, which is a singleton that returns current values. `IOptionsSnapshot<T>` is scoped and can't be injected into a singleton.
4. **Validate in every environment.** Turn on `ValidateScopes` and `ValidateOnBuild` in production too, so a captive dependency fails at start-up, not after four months.
5. **Guardrail.** Stamp every price with its tariff version, and alert when the version in use lags the latest published version by more than one cycle. Add a CI test that builds the host with validation on.

```csharp
// Shape only: check names on Learn
public sealed class PricingWorker(IServiceScopeFactory scopes) : BackgroundService
{
    protected override async Task ExecuteAsync(CancellationToken ct)
    {
        using var timer = new PeriodicTimer(TimeSpan.FromSeconds(30));
        do
        {
            await using var scope = scopes.CreateAsyncScope();
            var rules  = scope.ServiceProvider.GetRequiredService<ITariffRules>();
            var pricer = scope.ServiceProvider.GetRequiredService<FarePricer>();
            var tariff = await rules.CurrentAsync(ct);     // version-checked load
            await pricer.RepriceOpenSailingsAsync(tariff, ct);
        } while (await timer.WaitForNextTickAsync(ct));
    }
}

// Program.cs (web host): validate in all environments
builder.Host.UseDefaultServiceProvider(o =>
{
    o.ValidateScopes = true;
    o.ValidateOnBuild = true;
});
```

**3. Key trade-offs**

- **A scope per iteration** costs a few allocations and one `DbContext` per loop, which is negligible at a 30-second cadence. At thousands of iterations a second, scope per batch instead.
- **Validation in production** adds a little start-up time. `ValidateOnBuild` also builds every registration, so factories with side effects show up early, and that is a feature.
- **Version-checked reloads** add a cheap query each cycle. Event-driven invalidation removes the polling but adds a message path that can itself fail, so keep a slow timer as a backstop.

#### Follow-up question and quick answer

> **Follow-up:** Could you just register the tariff service as a singleton with an internal refresh timer?
>
> **Quick answer:** You could, if it owns no scoped dependencies and is thread-safe. It must load a complete rule set and swap it atomically. But then you have rebuilt `IOptionsMonitor` by hand, and any `DbContext` inside it becomes captive again. Keep data access scoped and cache only the immutable rule snapshot as a singleton.

> 🔗 **Go deeper:** [Step 10: reconciliation, the safety net](#services-resilience/h-step-10-reconciliation-the-safety-net)

### Q450. Resumable and provable GDPR erasure across stores

> **Scenario.** A public-sector records platform runs GDPR erasure as a hosted service; when pods stop mid-run, `ExecuteAsync` honours cancellation and exits, leaving some citizens erased from the case store but still present in search indexes and exports. What is the compliance risk, and how do you make erasure resumable and provable?

#### Architectural answer

**1. Root cause / core challenge**

Erasure across several stores is a **distributed operation with no transaction**, and the worker kept its progress only in memory. Honouring cancellation was correct. The design made cancellation unsafe.

- **The steps aren't atomic.** Deleting from the case store, the search index and the export area are three separate calls. A stop between them leaves a partial state.
- **The worker deletes the system of record first.** If the next run finds its work by querying the case store, a citizen already removed there will **never be found again**. The copies in search and exports are orphaned for good.
- **There is no evidence.** Nothing records which stores were cleaned, when, or how that was checked.

The compliance risk is real; confirm the exact position with your DPO and legal advisers. The ICO says you must act on an erasure request "without undue delay" and at the latest within one month, extendable by two months for complex requests. You must also tell recipients you disclosed the data to, unless that is impossible or takes disproportionate effort. Telling a citizen they are erased while search still returns them means you are still processing data with no lawful basis, and you cannot show compliance under the accountability principle.

To prove the scale, find subjects with an erasure request whose ID is absent from the case store but still matches in the search index or export manifests.

**2. Production architectural fix**

1. **Contain.** Reconcile every past erasure request against search, exports and caches, finish the missing steps, and decide with the DPO whether any incident needs reporting.
2. **Record the request durably before deleting anything.** Keep an erasure ledger: request ID, a salted hash or pseudonymous subject key, due date, and one step row per store with status, attempts and timestamps. The ledger, not the case store, drives the work.
3. **Delete derived copies first and the system of record last.** Clear search, exports and caches, then the case store. The work list survives an interruption, and no copy outlives its source.
4. **Make every step idempotent.** Each step is "delete by key", and it succeeds if the item is already gone. A resumed run repeats steps safely, the same per-step persistence as [Q202](#sa-m05/h-q202-crash-safe-payout-steps-and-idempotent-transfers).
5. **Resume by lease.** Workers claim requests with an expiring lease. On SIGTERM, a worker finishes the current step and releases the lease, and any pod picks the request up. A Durable Functions orchestration is an alternative if you want the state machine managed for you.
6. **Verify, then record completion.** Re-query every store for the subject key, record the evidence (store, query, result count, time), and only then mark the request complete and reply to the citizen. Tell export recipients. Keep backups "beyond use", as the ICO puts it, and keep an erasure replay list to apply on restore. Event-sourced stores need crypto-shredding: see [Q223](#sa-m05/h-q223-crypto-shredding-erasure-across-projections-and-a-lake).
7. **Guardrail.** Alert on requests nearing their due date, and run a weekly job that samples completed requests and re-checks every store.

```mermaid
stateDiagram-v2
  [*] --> Received
  Received --> Planned: step rows written
  Planned --> ErasingCopies: search, exports, caches
  ErasingCopies --> ErasingCopies: pod stops, step resumes
  ErasingCopies --> ErasingRecord: all copies gone
  ErasingRecord --> Verifying
  Verifying --> ErasingCopies: a copy is found
  Verifying --> Completed: every store checked
  Completed --> [*]
```

*The ledger survives every stop. A request only reaches Completed after verification, so "erased" is a fact you can show.*

**3. Key trade-offs**

- **The ledger keeps a trace of the subject.** Minimise it to a salted hash and dates, and agree its retention with the DPO as evidence of compliance.
- **Deleting derived copies first** means a short window where the case exists but is unsearchable. That is the safe direction.
- **Verification queries** add load and code for every new store. Make "has an erasure step and a verifier" part of the definition of done for any new store.
- **Durable Functions versus a ledger table:** the orchestrator gives you replay and timers but adds a framework. A table plus leases is simpler for a handful of steps.

#### Follow-up question and quick answer

> **Follow-up:** A new analytics team copies case data into a lake next quarter. How does erasure stay complete?
>
> **Quick answer:** Make registration a gate. No new store receives personal data until it is in the erasure catalogue with a delete step and a verifier, and the ledger plans steps from that catalogue. A data-lineage scan that finds unregistered copies fails the release.

> 🔗 **Go deeper:** [The Saga pattern](#services-resilience/h-the-saga-pattern) · [Step 10: reconciliation, the safety net](#services-resilience/h-step-10-reconciliation-the-safety-net)


> **Module 9 is complete.** Module 10 (.NET web APIs, data access and high-throughput services, Q451–Q500) comes next; its titles are in [Index Part 2](#sa-index-2/h-module-10-net-web-apis-data-access-high-throughput-services-q451-q500).

## Sources

- [Debug ThreadPool starvation (.NET)](https://learn.microsoft.com/en-us/dotnet/core/diagnostics/debug-threadpool-starvation)
- [Threading config settings (.NET)](https://learn.microsoft.com/en-us/dotnet/core/runtime-config/threading)
- [The managed thread pool](https://learn.microsoft.com/en-us/dotnet/standard/threading/the-managed-thread-pool)
- [ThreadPool.SetMinThreads](https://learn.microsoft.com/en-us/dotnet/api/system.threading.threadpool.setminthreads)
- [Environment.ProcessorCount](https://learn.microsoft.com/en-us/dotnet/api/system.environment.processorcount)
- [ASP.NET Core best practices](https://learn.microsoft.com/en-us/aspnet/core/fundamentals/best-practices)
- [ConfigureAwait FAQ (.NET Blog)](https://devblogs.microsoft.com/dotnet/configureawait-faq/)
- [Async/Await best practices (MSDN Magazine)](https://learn.microsoft.com/en-us/archive/msdn-magazine/2013/march/async-await-best-practices-in-asynchronous-programming)
- [ASP.NET Core async guidance](https://github.com/davidfowl/AspNetCoreDiagnosticScenarios/blob/master/AsyncGuidance.md)
- [LazyThreadSafetyMode](https://learn.microsoft.com/en-us/dotnet/api/system.threading.lazythreadsafetymode)
- [Azure Identity authentication best practices (.NET)](https://learn.microsoft.com/en-us/dotnet/azure/sdk/authentication/best-practices)
- [Azure Identity credential chains (.NET)](https://learn.microsoft.com/en-us/dotnet/azure/sdk/authentication/credential-chains)
- [App Service Health check](https://learn.microsoft.com/en-us/azure/app-service/monitor-instances-health-check)
- [TaskCreationOptions](https://learn.microsoft.com/en-us/dotnet/api/system.threading.tasks.taskcreationoptions)
- [SemaphoreSlim.WaitAsync](https://learn.microsoft.com/en-us/dotnet/api/system.threading.semaphoreslim.waitasync)
- [ConcurrencyLimiter](https://learn.microsoft.com/en-us/dotnet/api/system.threading.ratelimiting.concurrencylimiter)
- [ConcurrencyLimiterOptions](https://learn.microsoft.com/en-us/dotnet/api/system.threading.ratelimiting.concurrencylimiteroptions)
- [RateLimiterStatistics](https://learn.microsoft.com/en-us/dotnet/api/system.threading.ratelimiting.ratelimiterstatistics)
- [Introduction to resilient app development (.NET)](https://learn.microsoft.com/en-us/dotnet/core/resilience/)
- [lock statement (re-entrancy, no await in body)](https://learn.microsoft.com/en-us/dotnet/csharp/language-reference/statements/lock)
- [SemaphoreSlim class (no thread or task identity)](https://learn.microsoft.com/en-us/dotnet/api/system.threading.semaphoreslim)
- [SOS debugging extension (dumpasync)](https://learn.microsoft.com/en-us/dotnet/core/diagnostics/sos-debugging-extension)
- [CA1849: Call async methods when in an async method](https://learn.microsoft.com/en-us/dotnet/fundamentals/code-analysis/quality-rules/ca1849)
- [CA2016: Forward the CancellationToken parameter](https://learn.microsoft.com/en-us/dotnet/fundamentals/code-analysis/quality-rules/ca2016)
- [Well-known EventCounters in .NET](https://learn.microsoft.com/en-us/dotnet/core/diagnostics/available-counters)
- [Best practices for regular expressions in .NET](https://learn.microsoft.com/en-us/dotnet/standard/base-types/best-practices-regex)
- [Regular expression options (NonBacktracking mode)](https://learn.microsoft.com/en-us/dotnet/standard/base-types/regular-expression-options)
- [Regular expression source generators](https://learn.microsoft.com/en-us/dotnet/standard/base-types/regular-expression-source-generators)
- [HttpContext.RequestAborted](https://learn.microsoft.com/en-us/dotnet/api/microsoft.aspnetcore.http.httpcontext.requestaborted)
- [Minimal API parameter binding (CancellationToken)](https://learn.microsoft.com/en-us/aspnet/core/fundamentals/minimal-apis/parameter-binding)
- [Request timeouts middleware in ASP.NET Core](https://learn.microsoft.com/en-us/aspnet/core/performance/timeouts)
- [Cancellation in managed threads](https://learn.microsoft.com/en-us/dotnet/standard/threading/cancellation-in-managed-threads)
- [Monitor Azure Front Door (access log 499)](https://learn.microsoft.com/en-us/azure/frontdoor/monitor-front-door)
- [Task.WaitAsync method](https://learn.microsoft.com/en-us/dotnet/api/system.threading.tasks.task.waitasync)
- [HttpClient.Timeout property](https://learn.microsoft.com/en-us/dotnet/api/system.net.http.httpclient.timeout)
- [SocketsHttpHandler.MaxConnectionsPerServer](https://learn.microsoft.com/en-us/dotnet/api/system.net.http.socketshttphandler.maxconnectionsperserver)
- [Build resilient HTTP apps (standard handler defaults)](https://learn.microsoft.com/en-us/dotnet/core/resilience/http-resilience)
- [Polly timeout strategy](https://www.pollydocs.org/strategies/timeout.html)
- [ValueTask of TResult struct remarks (consumption rules, default to Task)](https://learn.microsoft.com/en-us/dotnet/api/system.threading.tasks.valuetask-1)
- [CA2012: Use ValueTasks correctly](https://learn.microsoft.com/en-us/dotnet/fundamentals/code-analysis/quality-rules/ca2012)
- [ManualResetValueTaskSourceCore (Version, Reset)](https://learn.microsoft.com/en-us/dotnet/api/system.threading.tasks.sources.manualresetvaluetasksourcecore-1)
- [Understanding the Whys, Whats, and Whens of ValueTask](https://devblogs.microsoft.com/dotnet/understanding-the-whys-whats-and-whens-of-valuetask/)
- [PoolingAsyncValueTaskMethodBuilder (.NET 6+)](https://learn.microsoft.com/en-us/dotnet/api/system.runtime.compilerservices.poolingasyncvaluetaskmethodbuilder-1)
- [.NET API changes that affect compatibility](https://learn.microsoft.com/en-us/dotnet/core/compatibility/library-change-rules)
- [.NET Package Validation](https://learn.microsoft.com/en-us/dotnet/fundamentals/apicompat/package-validation/overview)
- [It's All About the SynchronizationContext (MSDN Magazine)](https://learn.microsoft.com/en-us/archive/msdn-magazine/2011/february/msdn-magazine-parallel-computing-it-s-all-about-the-synchronizationcontext)
- [All about httpRuntime targetFramework](https://devblogs.microsoft.com/dotnet/all-about-httpruntime-targetframework/)
- [Retargeting changes for .NET Framework 4.6.x (culture flows across async)](https://learn.microsoft.com/en-us/dotnet/framework/migration-guide/retargeting/4.6.x)
- [CultureInfo: culture and task-based asynchronous operations](https://learn.microsoft.com/en-us/dotnet/fundamentals/runtime-libraries/system-globalization-cultureinfo)
- [CA2007: Do not directly await a Task](https://learn.microsoft.com/en-us/dotnet/fundamentals/code-analysis/quality-rules/ca2007)
- [Parallel.ForEachAsync](https://learn.microsoft.com/en-us/dotnet/api/system.threading.tasks.parallel.foreachasync)
- [Exceptions in managed threads](https://learn.microsoft.com/en-us/dotnet/standard/threading/exceptions-in-managed-threads)
- [TaskScheduler.UnobservedTaskException](https://learn.microsoft.com/en-us/dotnet/api/system.threading.tasks.taskscheduler.unobservedtaskexception)
- [Channels in .NET (BoundedChannelFullMode)](https://learn.microsoft.com/en-us/dotnet/core/extensions/channels)
- [.NET Generic Host (shutdown)](https://learn.microsoft.com/en-us/dotnet/core/extensions/generic-host)
- [ThreadStaticAttribute class](https://learn.microsoft.com/en-us/dotnet/api/system.threadstaticattribute)
- [AsyncLocal class](https://learn.microsoft.com/en-us/dotnet/api/system.threading.asynclocal-1)
- [EF Core global query filters](https://learn.microsoft.com/en-us/ef/core/querying/filters)
- [EF Core multi-tenancy](https://learn.microsoft.com/en-us/ef/core/miscellaneous/multitenancy)
- [Row-level security (SQL Server and Azure SQL)](https://learn.microsoft.com/en-us/sql/relational-databases/security/row-level-security)
- [ICO: personal data breaches, a guide](https://ico.org.uk/for-organisations/report-a-breach/personal-data-breach/personal-data-breaches-a-guide/)
- [Dictionary class, thread safety](https://learn.microsoft.com/en-us/dotnet/api/system.collections.generic.dictionary-2)
- [Dictionary.cs runtime source (concurrent-operation guard)](https://github.com/dotnet/runtime/blob/main/src/libraries/System.Private.CoreLib/src/System/Collections/Generic/Dictionary.cs)
- [Add and remove items from a ConcurrentDictionary](https://learn.microsoft.com/en-us/dotnet/standard/collections/thread-safe/how-to-add-and-remove-items)
- [System.Threading.Lock class](https://learn.microsoft.com/en-us/dotnet/api/system.threading.lock)
- [Monitor.LockContentionCount](https://learn.microsoft.com/en-us/dotnet/api/system.threading.monitor.lockcontentioncount)
- [.NET runtime metrics](https://learn.microsoft.com/en-us/dotnet/core/diagnostics/built-in-metrics-runtime)
- [dotnet-dump](https://learn.microsoft.com/en-us/dotnet/core/diagnostics/dotnet-dump)
- [dotnet-gcdump](https://learn.microsoft.com/en-us/dotnet/core/diagnostics/dotnet-gcdump)
- [Cache in-memory in ASP.NET Core](https://learn.microsoft.com/en-us/aspnet/core/performance/caching/memory)
- [HybridCache library in ASP.NET Core](https://learn.microsoft.com/en-us/aspnet/core/performance/caching/hybrid)
- [GC runtime configuration (heap hard limit)](https://learn.microsoft.com/en-us/dotnet/core/runtime-config/garbage-collector)
- [Dependency injection guidelines](https://learn.microsoft.com/en-us/dotnet/core/extensions/dependency-injection/guidelines)
- [Weak event patterns (WPF)](https://learn.microsoft.com/en-us/dotnet/desktop/wpf/events/weak-event-patterns)
- [XmlSerializer: dynamically generated assemblies](https://learn.microsoft.com/en-us/dotnet/api/system.xml.serialization.xmlserializer)
- [XmlSerializer.cs, .NET 10 source](https://github.com/dotnet/runtime/blob/release/10.0/src/libraries/System.Private.Xml/src/System/Xml/Serialization/XmlSerializer.cs)
- [Serialization Compilation.cs, .NET 10 source](https://github.com/dotnet/runtime/blob/release/10.0/src/libraries/System.Private.Xml/src/System/Xml/Serialization/Compilation.cs)
- [System.Threading.Timer class](https://learn.microsoft.com/en-us/dotnet/api/system.threading.timer)
- [Timer.cs, .NET 10 source (TimerHolder)](https://github.com/dotnet/runtime/blob/release/10.0/src/libraries/System.Private.CoreLib/src/System/Threading/Timer.cs)
- [PeriodicTimer class](https://learn.microsoft.com/en-us/dotnet/api/system.threading.periodictimer)
- [CancellationTokenSource.CreateLinkedTokenSource](https://learn.microsoft.com/en-us/dotnet/api/system.threading.cancellationtokensource.createlinkedtokensource)
- [How to listen for multiple cancellation requests](https://learn.microsoft.com/en-us/dotnet/standard/threading/how-to-listen-for-multiple-cancellation-requests)
- [CancellationTokenSource.cs, .NET 10 source](https://github.com/dotnet/runtime/blob/release/10.0/src/libraries/System.Private.CoreLib/src/System/Threading/CancellationTokenSource.cs)
- [HostOptions.cs, .NET 10 source](https://github.com/dotnet/runtime/blob/release/10.0/src/libraries/Microsoft.Extensions.Hosting/src/HostOptions.cs)
- [Dependency injection guidelines: disposal](https://learn.microsoft.com/en-us/dotnet/core/extensions/dependency-injection-guidelines)
- [ServiceProviderEngineScope.cs, .NET 10 source](https://github.com/dotnet/runtime/blob/release/10.0/src/libraries/Microsoft.Extensions.DependencyInjection/src/ServiceLookup/ServiceProviderEngineScope.cs)
- [DI Strings.resx: AsyncDisposableServiceDispose](https://github.com/dotnet/runtime/blob/release/10.0/src/libraries/Microsoft.Extensions.DependencyInjection/src/Resources/Strings.resx)
- [ServiceProviderServiceExtensions.CreateAsyncScope, .NET 10 source](https://github.com/dotnet/runtime/blob/release/10.0/src/libraries/Microsoft.Extensions.DependencyInjection.Abstractions/src/ServiceProviderServiceExtensions.cs)
- [Implement a DisposeAsync method](https://learn.microsoft.com/en-us/dotnet/standard/garbage-collection/implementing-disposeasync)
- [Kubernetes pod lifecycle: termination](https://kubernetes.io/docs/concepts/workloads/pods/pod-lifecycle/)
- [Collect dumps on crash](https://learn.microsoft.com/en-us/dotnet/core/diagnostics/collect-dumps-crash)
- [SecureString class remarks](https://learn.microsoft.com/en-us/dotnet/fundamentals/runtime-libraries/system-security-securestring)
- [CryptographicOperations.ZeroMemory](https://learn.microsoft.com/en-us/dotnet/api/system.security.cryptography.cryptographicoperations.zeromemory)
- [About keys: Azure Key Vault](https://learn.microsoft.com/en-us/azure/key-vault/keys/about-keys)
- [DATAS (Learn)](https://learn.microsoft.com/en-us/dotnet/standard/garbage-collection/datas)
- [Workstation vs server GC (Learn)](https://learn.microsoft.com/en-us/dotnet/standard/garbage-collection/workstation-server-gc)
- [Preparing for the .NET 10 GC (.NET Blog)](https://devblogs.microsoft.com/dotnet/preparing-for-dotnet-10-gc/)
- [GCHeapCount element (Learn)](https://learn.microsoft.com/en-us/dotnet/framework/configure-apps/file-schema/runtime/gcheapcount-element)
- [ASP.NET Core memory management and GC (Learn)](https://learn.microsoft.com/en-us/aspnet/core/performance/memory)
- [Node-pressure eviction (Kubernetes docs)](https://kubernetes.io/docs/concepts/scheduling-eviction/node-pressure-eviction/)
- [mallopt and MALLOC_ARENA_MAX (man7)](https://man7.org/linux/man-pages/man3/mallopt.3.html)
- [Containers in Azure Container Apps, CPU and memory (Learn)](https://learn.microsoft.com/en-us/azure/container-apps/containers)
- [Large object heap (Learn)](https://learn.microsoft.com/en-us/dotnet/standard/garbage-collection/large-object-heap)
- [Upload files in ASP.NET Core (Learn)](https://learn.microsoft.com/en-us/aspnet/core/mvc/models/file-uploads)
- [Microsoft.IO.RecyclableMemoryStream (GitHub)](https://github.com/microsoft/Microsoft.IO.RecyclableMemoryStream)
- [GC fundamentals: generations, promotion, LOH](https://learn.microsoft.com/en-us/dotnet/standard/garbage-collection/fundamentals)
- [Background garbage collection](https://learn.microsoft.com/en-us/dotnet/standard/garbage-collection/background-gc)
- [GC latency modes (SustainedLowLatency)](https://learn.microsoft.com/en-us/dotnet/standard/garbage-collection/latency)
- [.NET memory performance analysis (GC architect's guide)](https://github.com/Maoni0/mem-doc/blob/master/doc/.NETMemoryPerformanceAnalysis.md)
- [Internals of the POH (devblogs)](https://devblogs.microsoft.com/dotnet/internals-of-the-poh/)
- [GC.AllocateArray (pinned)](https://learn.microsoft.com/en-us/dotnet/api/system.gc.allocatearray)
- [Kestrel MemoryPoolBlock source (pinned allocation)](https://source.dot.net/Interop.FunctionalTests/src/Shared/Buffers.MemoryPool/MemoryPoolBlock.cs.html)
- [Object.Finalize remarks](https://learn.microsoft.com/en-us/dotnet/api/system.object.finalize)
- [Implement a Dispose method and SafeHandle](https://learn.microsoft.com/en-us/dotnet/standard/garbage-collection/implementing-dispose)
- [SafeHandle.ReleaseHandle](https://learn.microsoft.com/en-us/dotnet/api/system.runtime.interopservices.safehandle.releasehandle)
- [dotnet-trace profiles (gc-collect)](https://learn.microsoft.com/en-us/dotnet/core/diagnostics/dotnet-trace)
- [NativeMemory class](https://learn.microsoft.com/en-us/dotnet/api/system.runtime.interopservices.nativememory)
- [What's new in .NET 10 runtime](https://learn.microsoft.com/en-us/dotnet/core/whats-new/dotnet-10/runtime)
- [DOTNET_PROCESSOR_COUNT override (.NET 6 compatibility note)](https://learn.microsoft.com/en-us/dotnet/core/compatibility/core-libraries/6.0/environment-processorcount-on-windows)
- [Kubernetes resource management (CPU limits enforced by throttling)](https://kubernetes.io/docs/concepts/configuration/manage-resources-containers/)
- [Azure Monitor default Prometheus metrics (cAdvisor CFS series)](https://learn.microsoft.com/en-us/azure/azure-monitor/containers/prometheus-metrics-scrape-default)
- [ArrayPool Rent](https://learn.microsoft.com/en-us/dotnet/api/system.buffers.arraypool-1.rent)
- [ArrayPool Return and clearArray](https://learn.microsoft.com/en-us/dotnet/api/system.buffers.arraypool-1.return)
- [Memory and Span usage guidelines](https://learn.microsoft.com/en-us/dotnet/standard/memory-and-spans/memory-t-usage-guidelines)
- [System.IO.Pipelines](https://learn.microsoft.com/en-us/dotnet/standard/io/pipelines)
- [stackalloc expression](https://learn.microsoft.com/en-us/dotnet/csharp/language-reference/operators/stackalloc)
- [StackOverflowException](https://learn.microsoft.com/en-us/dotnet/api/system.stackoverflowexception)
- [CryptographicOperations.FixedTimeEquals](https://learn.microsoft.com/en-us/dotnet/api/system.security.cryptography.cryptographicoperations.fixedtimeequals)
- [HMACSHA256 class (HashData)](https://learn.microsoft.com/en-us/dotnet/api/system.security.cryptography.hmacsha256)
- [HMACSHA256.Verify (.NET 11)](https://learn.microsoft.com/en-us/dotnet/api/system.security.cryptography.hmacsha256.verify)
- [What's new in .NET 9 libraries (span Split, alternate lookup)](https://learn.microsoft.com/en-us/dotnet/core/whats-new/dotnet-9/libraries)
- [ChannelOptions.SingleReader](https://learn.microsoft.com/en-us/dotnet/api/system.threading.channels.channeloptions.singlereader)
- [Channel.CreateBounded overloads](https://learn.microsoft.com/en-us/dotnet/api/system.threading.channels.channel.createbounded)
- [Runtime source: Channel.cs factory](https://github.com/dotnet/runtime/blob/main/src/libraries/System.Threading.Channels/src/System/Threading/Channels/Channel.cs)
- [Runtime source: SingleConsumerUnboundedChannel](https://github.com/dotnet/runtime/blob/main/src/libraries/System.Threading.Channels/src/System/Threading/Channels/SingleConsumerUnboundedChannel.cs)
- [Runtime source: BoundedChannel](https://github.com/dotnet/runtime/blob/main/src/libraries/System.Threading.Channels/src/System/Threading/Channels/BoundedChannel.cs)
- [.NET 6 breaking change: BackgroundService exception handling](https://learn.microsoft.com/en-us/dotnet/core/compatibility/core-libraries/6.0/hosting-exception-handling)
- [.NET 10 breaking change: BackgroundService runs all of ExecuteAsync as a task](https://learn.microsoft.com/en-us/dotnet/core/compatibility/extensions/10.0/backgroundservice-executeasync-task)
- [HostOptions.ShutdownTimeout](https://learn.microsoft.com/en-us/dotnet/api/microsoft.extensions.hosting.hostoptions.shutdowntimeout)
- [Container Apps application lifecycle (SIGTERM, 30 s to SIGKILL)](https://learn.microsoft.com/en-us/azure/container-apps/application-lifecycle-management)
- [Scaling in Azure Container Apps (azure-servicebus KEDA rule)](https://learn.microsoft.com/en-us/azure/container-apps/scale-app)
- [Service Bus dead-letter queues and max delivery count](https://learn.microsoft.com/en-us/azure/service-bus-messaging/service-bus-dead-letter-queues)
- [Service Bus duplicate detection](https://learn.microsoft.com/en-us/azure/service-bus-messaging/duplicate-detection)
- [BackgroundServiceExceptionBehavior enum](https://learn.microsoft.com/en-us/dotnet/api/microsoft.extensions.hosting.backgroundserviceexceptionbehavior)
- [Background tasks with hosted services in ASP.NET Core](https://learn.microsoft.com/en-us/aspnet/core/fundamentals/host/hosted-services?view=aspnetcore-10.0)
- [.NET Generic Host in ASP.NET Core (shutdown timeout, default builder validation)](https://learn.microsoft.com/en-us/aspnet/core/fundamentals/host/generic-host?view=aspnetcore-10.0)
- [Health checks in ASP.NET Core (readiness and liveness)](https://learn.microsoft.com/en-us/aspnet/core/host-and-deploy/health-checks?view=aspnetcore-10.0)
- [Use scoped services within a BackgroundService](https://learn.microsoft.com/en-us/dotnet/core/extensions/scoped-service)
- [Service lifetimes (dependency injection)](https://learn.microsoft.com/en-us/dotnet/core/extensions/dependency-injection/service-lifetimes)
- [Options pattern in .NET](https://learn.microsoft.com/en-us/dotnet/core/extensions/options)
- [Kubernetes: Termination of Pods](https://kubernetes.io/docs/concepts/workloads/pods/pod-termination/)
- [KEDA ScaledJob specification (rollout strategy)](https://keda.sh/docs/2.18/reference/scaledjob-spec/)
- [ICO: Right to erasure](https://ico.org.uk/for-organisations/uk-gdpr-guidance-and-resources/individual-rights/individual-rights/right-to-erasure/)
