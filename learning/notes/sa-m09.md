---
title: Module 9 answers · .NET / C# Runtime, Memory & Concurrency Internals (Q401–Q450)
track: Solution Architect Interview Encyclopedia
date: 2026-12-10
summary: Full answers to the Module 9 questions on thread pool starvation and blocking on async code, async correctness and cancellation, memory leaks and disposal, GC modes and container memory limits, Span and ArrayPool in busy code, and Channel and hosted service lifetimes. Each answer gives the root cause, the production fix, the trade-offs and a harder follow-up question.
---

This page answers 50 interview cases about how .NET behaves at run time. Threads, memory and clean-up explain many production failures that show no clear error.

## Learning objectives

After reading this page, you'll be able to:

- Recognise thread pool starvation, deadlocks and missing cancellation
- Write async code that handles errors, timeouts and shared state safely
- Find memory leaks caused by caches, events, timers and undisposed objects
- Choose garbage collection settings, buffers and background worker designs

## In short

This page has the full answers to Module 9 of the [Solution Architect Interview Encyclopedia](#sa-index-2). The questions are about what the .NET 10 runtime really does under an Azure service:

- Thread pool starvation (no free threads), sync-over-async (blocking on async code) and deadlocks.
- Async correctness, cancellation and concurrency bugs.
- Memory leaks, disposal and how long resources live.
- GC (garbage collector) modes and generations, the large and pinned object heaps, and container memory limits.
- `Span<T>`, `Memory<T>` and `ArrayPool` on hot paths (code that runs very often).
- `Channel<T>`, `BackgroundService` and hosted service lifetimes.

**All 50 answers are here: Q401–Q450.** The next module continues in [Module 10 answers](#sa-m10). The titles are also listed in [Index Part 2](#sa-index-2/h-module-9-net-c-runtime-memory-concurrency-internals-q401-q450). Earlier modules:

- [Module 1 answers](#sa-m01) (compute and serverless).
- [Module 2 answers](#sa-m02) (AKS and containers).
- [Module 3 answers](#sa-m03) (cloud networking and hybrid).
- [Module 4 answers](#sa-m04) (edge, load balancing and API gateways).
- [Module 5 answers](#sa-m05) (microservices and distributed patterns).
- [Module 6 answers](#sa-m06) (messaging and event streaming).
- [Module 7 answers](#sa-m07) (GenAI, LLMs and RAG).
- [Module 8 answers](#sa-m08) (AI agents and Responsible AI).

Runtime behaviour, default values and setting names were checked against Microsoft Learn and official .NET documentation in December 2026. The pages used are listed under Sources. Defaults change between .NET versions.

Anything that could not be confirmed is marked "check the current docs". Code marked "shape only" shows the idea, not a tested API call. All companies and numbers in the questions are made up.

## How each answer is built

| Part | What you get |
|---|---|
| **Scenario** | The production situation, word for word from the index. |
| **1. Root cause / core challenge** | What is really happening, and the hidden limit or link between parts. Also how to prove it with a metric, log or query. |
| **2. Production architectural fix** | First reduce the damage, then make the lasting fix, then add a guardrail (a safety check). It gives the exact Azure settings, and a short code sample where it helps. |
| **3. Key trade-offs** | What the fix costs, and when you would choose differently. |
| **Follow-up** | The next question from a strict senior interviewer, with a 2–3 sentence answer. |

> **Interview tip:** Answer out loud before you read. Spend 30 seconds on the root cause and how you would prove it. Spend two minutes on the fix, step by step. Spend 30 seconds on trade-offs. Interviewers notice when you jump to a bigger server size (SKU) before you name the real limit.

## Thread pool starvation, sync-over-async and deadlocks (Q401–Q408)

The **thread pool** is a shared set of worker threads. **Sync-over-async** means a thread stops and waits for async work, which can use up the pool.

### Q401. Sync-over-async starves the checkout thread pool

> **Scenario.** A global ticket site's .NET 10 checkout API on AKS calls an async price client with `.GetAwaiter().GetResult()`. When ticket sales start, p99 rises in steps from 180 ms to 40 s while CPU is at 25%. Adding pods hardly helps. What is the root cause, and what is the fix?

> **The idea:** A thread that waits on async work can't do anything else. Enough waiting threads and there's none left to finish the work, although CPU is low.

#### Architectural answer

**1. Root cause / core challenge**

This is thread pool starvation caused by sync-over-async. The thread pool is the shared set of worker threads.

- Each checkout request takes a pool thread.
- It then stops that thread inside `GetResult()` while the pricing call runs.
- The reply does arrive over the network. But the code that completes the task also needs a pool thread.
- Every thread is blocked, waiting for that work. So the work waits in a queue behind them.

The pool does not help you quickly:

- **It starts small.** By default the minimum equals the number of processors. In a container, that is the CPU limit rounded up. So a pod with a 2-CPU limit starts with 2 threads.
- **Above the minimum, it adds threads slowly.** Learn's starvation tutorial shows the count rising fast to 2–3 times the core count, then by 1–2 threads a second. .NET 6+ has a rule that adds threads faster when tasks block. It does this only for a set number of threads above the minimum. After that it waits longer before each new thread, up to `MaxDelayMs`. It slows even more when memory is short.
- **The p99 rises in steps.** Each step is one more round of waiting while the pool catches up. CPU stays at 25% because the threads are waiting, not working.

Adding pods hardly helps. Each new pod has its own small pool. It gets its share of the traffic at once and starves in the same way. A CPU-based HPA (Kubernetes autoscaler) never starts at 25%. Health probes run on the starved pool, so they time out. That pushes load onto fewer pods.

How to prove it:

- `dotnet-counters monitor` shows `dotnet.thread_pool.thread.count` rising slowly. It shows `dotnet.thread_pool.queue.length` high and `dotnet.thread_pool.work_item.count` low.
- `dotnet-stack report` shows hundreds of pool threads in `Task.GetResultCore` → `ManualResetEventSlim.Wait` under the pricing client.
- In Application Insights, the pricing call stays near its normal time (say 120 ms, illustrative). But the request time reaches 40 s. The time is spent waiting in a queue inside the process.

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

1. **Quick patch today: raise the minimum.** Set `System.Threading.ThreadPool.MinThreads` in runtimeconfig, or `DOTNET_ThreadPool_ForceMinWorkerThreads` in .NET 10. Use the steady thread count you measured under load (say 200, illustrative). Learn calls this a temporary workaround with costs. These are too many threads for the CPU, more context switching (swapping threads), slower GC stack walking and more memory.
2. **Refuse load you cannot serve.** Add the ASP.NET Core concurrency limiter with a short queue. Extra requests then get a fast 503 instead of a 40-second hang.
3. **Lasting fix: use async everywhere.** Make the controller, the checkout service and the pricing call `async Task`, and `await` every step. Learn's ASP.NET Core best practices say it clearly: don't call `Task.Wait` or `.Result`, and don't use `Task.Run` to hide a blocking call.
4. **Scale on the right signal.** Make the HPA scale on the number of running requests or queue length (KEDA or a custom metric), not CPU. Serve health probes from a cheap endpoint.
5. **Guardrails.** Export the thread pool queue length through OpenTelemetry. Alert when it stays above zero for a minute. Ban `.Result`, `.Wait()` and `GetAwaiter().GetResult()` with an analyser (a build-time code checker), for example VSTHRD002 from Microsoft.VisualStudio.Threading.Analyzers (shape only — check the current docs). Before every sale, run a load test with the same traffic shape as a sale opening.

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

- **MinThreads** buys time within an hour. But it hides the bug, and it costs memory and context switches. Remove it once the code is async.
- **Async everywhere** changes every layer and interface that calls pricing. It is the only fix that lets one pod do its full share of the work.
- **Refusing load** turns hangs into fast, honest errors. But someone must agree how much traffic to reject.

#### Follow-up question and quick answer

> **Follow-up:** Why didn't the .NET 6+ blocking rule save you?
>
> **Quick answer:** It adds threads without delay only up to a set multiple of the processor count above the minimum. After that, each new thread waits longer than the last, and it slows even more when memory is short. On a 2-CPU pod with thousands of requests at once, this is far slower than the traffic, so starvation gets shorter but does not stop.

> 🔗 **Go deeper:** [Load shedding and admission control](#sd-resilience/h-load-shedding-and-admission-control) · [The HPA: a controller with a formula](#k8s-autoscaling/h-the-hpa-a-controller-with-a-formula) · [Health checks: liveness vs readiness](#services-observability/h-step-9-health-checks-liveness-vs-readiness)

### Q402. Lazy token fetch stalls new App Service instances

> **Scenario.** A UK retail bank's App Service Premium v4 API grows from 4 to 16 instances. Each new one has 12 s p99 for 90 seconds, because hundreds of first requests wait on a blocking token fetch behind a `Lazy`. Do you raise the thread pool minimum, add warm-up or change the code, and why?

> **The idea:** `Lazy<T>` lets one thread create the value while the others wait, blocked. On a new instance, many requests arrive at once and all wait.

#### Architectural answer

**1. Root cause / core challenge**

A new (cold) instance gets many requests at once, and the code makes them wait in a line.

- **`Lazy<T>` lets only one thread do the first call.** The default mode is `ExecutionAndPublication`. It uses a lock so that one thread runs the factory (the method that creates the value). Every other request thread waits on that lock until it finishes.
- **The factory is sync-over-async.** It fetches a token from the managed identity endpoint in a blocking way. In resilient mode, `ManagedIdentityCredential` retries up to five times, with growing waits (backoff) starting at 0.8 s. So one slow first fetch can take seconds.
- **The blocked threads starve the pool.** Hundreds of requests each hold a pool thread. The new instance starts with a minimum equal to its core count. If the token call finishes asynchronously inside, the rest of its code also needs a free thread. The pool then grows slowly, as in [Q401](#sa-m09/h-q401-sync-over-async-starves-the-checkout-thread-pool). That is the 90 seconds.
- **Traffic arrives before the app is ready.** App Service calls the health check path when it scales out. If that path does not use the token, the instance looks ready while it is still cold.

There is also a hidden second bug. When `Lazy<T>` has a factory in this mode, it **saves the exception**. One failed token fetch would break that instance until it restarts.

How to prove it:

- In Application Insights, chart p99 by `cloud_RoleInstance` against the time each instance started.
- Check how long the managed identity token call takes in each instance's first minute.
- A memory dump or `dotnet-stack` shows threads blocked in `Lazy` setup, with one thread inside `GetToken`.

**2. Production architectural fix**

Change the code. Add warm-up (preparing the instance before traffic) too, because it is cheap. Raise the minimum only as a short patch.

1. **Warm-up now.** Point Health check at `/health/ready`. Return 200 only when the token cache holds a token. Health check calls this path on scale-out, so new instances get traffic only when warm. Also set the warm-up path (`WEBSITE_WARMUP_PATH` on Linux, `applicationInitialization` on Windows), as in [Q3](#sa-m01/h-q3-90-seconds-of-503s-under-automatic-scaling).
2. **Use the SDK's cache.** Create one `ManagedIdentityCredential` and register it with `UseCredential`. Learn says that reusing the instance uses the MSAL token cache. Azure Core clients also refresh early, using `RefreshOn`. Every call then awaits a cached token.
3. **For your own tokens, fetch them asynchronously.** Use an `AsyncLazy` built on `Lazy<Task<T>>` that resets when the task fails. Or use a hosted service that fetches at start-up and refreshes in the background. The request code uses `await` and never blocks.
4. **Guardrails.** Alert on the p99 of the first minute for each instance. In staging, run a scale-out test that adds instances under load. Ban `.Result` and blocking token calls with an analyser.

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

Refresh the token before it expires in a background loop, or leave this to the Azure SDK clients.

**3. Key trade-offs**

| Option | What it fixes | Cost |
| --- | --- | --- |
| Raise MinThreads | Makes starvation shorter on every instance | Threads still wait on the `Lazy` lock. Too many threads and more memory. Hides the bug |
| Warm-up and readiness | No user traffic reaches a cold instance | New instances take longer to get traffic. A failing token endpoint stops scale-out |
| Async token cache | Removes the blocking completely | Code change and tests, in a regulated release cycle |

#### Follow-up question and quick answer

> **Follow-up:** What happens if the managed identity endpoint is failing when a new instance starts?
>
> **Quick answer:** Readiness stays false, so the instance takes no traffic, and the old instances continue with their cached tokens. The cache resets when a fetch fails, so the next health check tries again, which a plain `Lazy` with a factory would never do. Alert on readiness failures, so that scale-out does not fail silently.

> 🔗 **Go deeper:** [Q9. Health check evicting healthy instances](#sa-m01/h-q9-health-check-evicting-healthy-instances) · [Health checks: liveness vs readiness](#services-observability/h-step-9-health-checks-liveness-vs-readiness)

### Q403. One SDK that deadlocks on Framework and starves on Core

> **Scenario.** An insurer's shared claims library is used by a new .NET 10 API and an old ASP.NET (.NET Framework 4.8) site on App Service. Someone added `.Result` inside a property getter. Now the old site hangs on every request, while the .NET 10 API only slows under load. Why the difference, and what is the fix?

> **The idea:** Old ASP.NET sends code after an `await` back to the request's context. .NET Core has no such rule. So the same blocking bug looks different in each.

#### Architectural answer

**1. Root cause / core challenge**

Both apps have the same bug: a property getter that blocks while it waits for async I/O. The two hosts run the rest of the async method differently. So the bug looks different in each.

- **Old ASP.NET has a request `SynchronizationContext`** (a rule that sends code back to the request). An `await` inside the SDK saves that context and later tries to continue on it. The context lets only one piece of code run at a time. The thread that holds it is stuck in `.Result`, waiting for the method that cannot continue. Each waits for the other. So **every** request deadlocks, even with one user per minute.
- **ASP.NET Core has no `SynchronizationContext`.** The continuation (the code after `await`) runs on any pool thread, so each call finishes. But each call blocks one pool thread for the whole I/O. Under load that becomes thread pool starvation, as in [Q401](#sa-m09/h-q401-sync-over-async-starves-the-checkout-thread-pool). So the API gets slow instead of hanging.

A property getter makes it worse. Callers, serialisers and debuggers read properties without thinking. So the blocking call runs in places nobody expects.

How to prove it:

- **Portal:** take a memory dump from App Service diagnostics and open it in Visual Studio. Parallel Stacks shows every request thread in `Task.Wait` under the getter, and no thread doing I/O.
- **API:** `dotnet-counters` shows the thread count rising and the queue getting longer under load.
- **Timing:** the hang starts when the new SDK version is deployed to both apps.

**2. Production architectural fix**

1. **Stop the damage.** Put the portal and the API back on the previous SDK version and redeploy. This needs no code change.
2. **Fix the SDK's design.** Properties must never do I/O. Replace the getter with `Task<ClaimSummary> GetSummaryAsync(CancellationToken ct)`. Or load the value in an async factory method and expose it as plain data.
3. **Make the library's awaits ignore the context.** Add `ConfigureAwait(false)` to every `await` inside the SDK. The ConfigureAwait FAQ gives this as the rule for general-purpose library code. It stops SDK continuations from going back to the portal's request context. This is good practice, but it does not make blocking safe.
4. **Offer sync APIs only if they are really sync.** If the portal needs a synchronous method, build it with synchronous I/O all the way down. Otherwise don't offer one. Never wrap the async code in `.Result` inside the library.
5. **Move the portal's callers to async.** MVC 5 and Web API 2 support `async Task<ActionResult>` actions, so convert the controllers that use the SDK. Where one place cannot change yet, use one documented bridge: `Task.Run(() => sdk.GetSummaryAsync(ct)).GetAwaiter().GetResult()` leaves the context behind. It still blocks a thread, so treat it as temporary.
6. **Guardrails.**
   - Build the SDK for both `net48` and `net10.0`.
   - Add a CI test that runs SDK calls under a single-threaded test `SynchronizationContext` with a timeout. An await that saves the context then fails the build.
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

- **A breaking API change** forces both apps to change. So release it as a new major version, with the old getter marked `[Obsolete]`. Never change it silently.
- **`ConfigureAwait(false)` everywhere** adds extra text, and it is easy to miss one. The CI context test catches what code review misses.
- **The `Task.Run` bridge** frees the portal quickly, but it uses twice as many threads per call. Keep it off busy code paths and give it a removal date.
- **Both a sync and an async API** means twice as much code to test. If the portal will be retired soon, offer async only and accept the controller changes.

#### Follow-up question and quick answer

> **Follow-up:** Why not just add `ConfigureAwait(false)` inside the SDK and keep the getter?
>
> **Quick answer:** It stops the deadlock only if every `await` down the chain uses it, including in third-party code. The FAQ says it guarantees that nothing is queued back to the context, not that code never runs there. Even then, the thread blocked in `.Result` stays blocked. So the .NET 10 API still starves under load. The real fix is to stop blocking.

> 🔗 **Go deeper:** [Pattern: Timeout](#dp-resilience/h-pattern-timeout)

### Q404. Inline TaskCompletionSource continuations freeze the feed

> **Scenario.** A currency exchange app's price service turns a callback-based price feed into async code with `TaskCompletionSource`. Under load, the feed thread sometimes freezes for minutes. The waiting code continues on that thread and waits for a lock the thread already holds. What is the root cause? Which option and design rule fix it?

> **The idea:** Completing a task by hand can run the waiting code at once, on your thread. If you hold a lock then, that code may wait for it.

#### Architectural answer

**1. Root cause / core challenge**

A `TaskCompletionSource` (TCS) is an object that you complete by hand to finish a task. By default, it can run the waiting code **at once, on the thread that completes it**. Here that thread is the price feed's callback thread.

It also completes the task while holding the order book lock, a `SemaphoreSlim(1)`. So the feed thread:

1. takes the book lock;
2. calls `tcs.SetResult(tick)`;
3. runs the waiting pricing code right there, which reaches a blocking `_bookLock.Wait()`;
4. waits forever for a permit (a free slot) that it already holds. `SemaphoreSlim` has no owner and does not let the same thread enter twice. A `lock` would have let it in again silently, and damaged the order book data instead.

The freeze happens only "sometimes". The code runs on the feed thread only if it started waiting before the task completed, and that happens more often under load. It lasts "minutes" because the wait has a long timeout, or a watchdog (a monitor process) restarts the feed in the end.

During that time no price ticks (updates) arrive. So customers get old currency exchange (FX) prices.

How to prove it:

- Run `dotnet-stack report`, or take a dump, during a freeze. The feed thread's stack reads: vendor callback → `TrySetResult` → `Task.RunContinuations` → `AsyncStateMachineBox.MoveNext` → `PricingService.Reprice` → `SemaphoreSlim.Wait`. That one stack proves it.
- Chart the time gap between ticks. It jumps at the same times as the freezes.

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

1. **Use the option.** Create every bridging TCS with `TaskCreationOptions.RunContinuationsAsynchronously`, available since .NET Framework 4.6. The waiting code then runs on the thread pool, and `SetResult` returns at once. The ASP.NET Core async guidance says to always do this.
2. **Follow one design rule: never complete, signal or call outside code while holding a lock.** Under the lock, decide *what* to complete and copy it out. Release the lock, then call `TrySetResult`. Do the same for raising events and calling callbacks.
3. **Separate the feed thread completely.** The callback should only add to a queue. Write ticks to a bounded `Channel<T>` (a queue with a size limit) that drops the oldest item when full, because an old price is useless. Let an async consumer recalculate prices. The feed thread then never runs your code (shape only — check the current docs).
4. **Remove blocking waits from async code.** Change `_bookLock.Wait()` to `await _bookLock.WaitAsync(ct)` with a timeout. Never hold the lock across an `await` that might call back.
5. **Guardrails.**
   - Ban the TCS constructors that take no options, using BannedApiAnalyzers.
   - Alert on the gap between ticks, for example more than 2 s during market hours (illustrative).
   - Add a stress test that completes the task from inside the lock and checks that there is no deadlock.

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

- **One extra step.** Running the waiting code asynchronously adds one move to the thread pool per completion. The cost is tiny compared with a frozen feed, but small benchmarks show it.
- **Order.** Code sent to the pool can run out of order. If pricing needs ticks in order, use a channel with one reader instead of many TCS waiters.
- **Dropped ticks.** Drop-oldest throws away old ticks when busy. That is fine for prices. It is wrong for trade confirmations, which need a bounded channel that makes the writer wait (backpressure).
- **The lock rule** is a team rule that one future change can break. That is why the analyser ban and the stress test matter.

#### Follow-up question and quick answer

> **Follow-up:** Wouldn't `ConfigureAwait(false)` on the awaiting side fix it?
>
> **Quick answer:** No. With no `SynchronizationContext` there is nothing to avoid, and the waiting code can still run on whichever thread completes the task. Only the side that completes the task can force it to run asynchronously, by creating the TCS with `RunContinuationsAsynchronously`. So fix it where the task is created.

> 🔗 **Go deeper:** [Backpressure](#sd-resilience/h-backpressure)

### Q405. SemaphoreSlim permits leaked by a cancellation path

> **Scenario.** A clinic scheduling software company limits calls to a partner booking API with a `SemaphoreSlim` of 20. Over about six days, the free slots slowly disappear until every booking waits forever, and only a pod restart helps. A cancel path skips the release. How do you find it, fix it and make this impossible?

> **The idea:** A semaphore counts free slots and has no owner. Every successful wait needs exactly one release, even when the call is cancelled.

#### Architectural answer

**1. Root cause / core challenge**

A `SemaphoreSlim` is a counter of free slots (permits), not a lock with an owner. You must call `Release()` exactly once for each successful acquire (take), and nothing forces this.

The code takes a permit and then calls the partner. When all goes well, it releases at the end. But an `OperationCanceledException` skips that line.

The cancel can come from a client disconnect, an `HttpClient` timeout or a cancelled request token. It happens after the permit is taken, during the partner call. Each time, one permit is lost for ever.

20 permits over about six days is about 3.3 lost permits a day per pod. That is a rare path. It usually happens only when the partner is so slow that callers give up.

When `CurrentCount` reaches 0, every `WaitAsync()` with no timeout waits for ever. A restart creates a new semaphore, so only a restart clears it.

The opposite bug is just as common. If `WaitAsync(ct)` is *inside* the `try`, a cancel before the acquire still runs `Release()` in `finally`. That silently adds permits above 20 and overloads the partner.

**2. Production architectural fix**

**Find it.**

1. **Show the counter.** Publish `20 - CurrentCount` as an `ObservableGauge` (permits in use), per pod. Compare it with the real number of partner calls running now, from dependency telemetry. Permits in use with no calls running is the leak. How fast that number rises gives the leak rate.
2. **Match it up.** Count `OperationCanceledException` per day where the partner is called. It should match the leak rate.
3. **Confirm in a dump.** `dotnet-dump analyze` shows the semaphore's count at 0, a long list of async waiters, and no thread "holding" it. A semaphore has no owner to blame. So you find the bug by searching the code. Look for every `WaitAsync` that is not followed at once by `try { … } finally { Release(); }`.

**Fix it.**

4. **Short-term patch.** Use the timeout version of the wait. Callers then fail fast with a 503 they can retry, instead of waiting for ever. Alert when free permits stay below 5 for 10 minutes (illustrative). Restart pods on a schedule until the fix is released.
5. **The correct shape.** Take the permit *before* `try`, and release it in `finally`. A cancelled acquire throws before the `try`, so it never releases a permit it did not get.

**Make it safe by design.**

6. **Use a lease, not a counter.** `System.Threading.RateLimiting.ConcurrencyLimiter` (`PermitLimit = 20`, `QueueLimit`, `QueueProcessingOrder`) returns a `RateLimitLease` (an object that holds the permit). You check `IsAcquired`, and `using` disposes it, which returns the permit on every path. `GetStatistics()` gives `CurrentAvailablePermits` and `CurrentQueuedCount` for metrics. Better still, put `AddConcurrencyLimiter` in the partner's resilience pipeline (Microsoft.Extensions.Resilience, built on Polly), with a timeout in front. Then no request code touches permits at all.
7. **Guardrails.** Ban plain `SemaphoreSlim` for throttling (limiting calls) with BannedApiAnalyzers. Add a test that cancels at every `await` and checks that free permits return to 20.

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

- **Fail-fast timeouts** turn silent hangs into visible 503s. The booking screen must retry or ask the clinic to try again. That is a product decision.
- **A queue with a limit** caps memory and waiting time. But it refuses work when the partner is slow.
- **Limits per pod** are not a total limit. 20 per pod across 6 pods is 120 calls at the same time. If the partner's contract is 20 in total, you need a shared limiter (for example in API Management or Redis). That adds delay and one more thing to depend on.
- **Library limiters** cost one package and a new way of working. But they remove a whole kind of hand-written bug.

#### Follow-up question and quick answer

> **Follow-up:** Why not set a maximum count on the semaphore so that one release too many throws?
>
> **Quick answer:** `new SemaphoreSlim(20, 20)` does turn the *extra* release bug into a `SemaphoreFullException`, and that is worth doing. It does nothing for this leak, which is a missing release. Only `finally` or a disposable lease makes sure of the release, and only the in-use metric shows you a leak before users see it.

> 🔗 **Go deeper:** [Q241. Bulkheads between PDF exports and dashboards](#sa-m05/h-q241-bulkheads-between-pdf-exports-and-dashboards) · [Pattern: Bulkhead](#dp-resilience/h-pattern-bulkhead) · [Bulkheads: isolate the blast radius](#sd-resilience/h-bulkheads-isolate-the-blast-radius)

### Q406. Nested inventory update deadlocks a SemaphoreSlim

> **Scenario.** A game company replaced `lock` with a `SemaphoreSlim` of 1, so its player inventory service could await inside the locked section. Now about one request in 50,000 hangs forever. This happens when a reward triggers a second update to the same inventory. What is the root cause, and how do you redesign the locking?

> **The idea:** With `lock`, the thread that holds it can take it again. A `SemaphoreSlim` can't tell who holds it, so a nested call waits for itself.

#### Architectural answer

**1. Root cause / core challenge**

The two locking tools differ in one way that the change ignored: **re-entrancy** (whether the holder can take the lock again).

- **`lock` is re-entrant.** Learn says the thread that holds the lock "can acquire and release the lock multiple times". So the old inner reward update went straight through on the same thread.
- **`SemaphoreSlim` has no owner.** Learn says it "doesn't enforce thread or task identity" on `Wait`, `WaitAsync` or `Release`. A count of 1 is just a counter. The outer update holds the permit and awaits a reward handler. That handler calls `WaitAsync` for the same player. The inner call waits for a release that only the outer call can make. The outer call is waiting for the inner one. So it blocks itself (self-deadlock), with no timeout, and hangs for ever.

It is rare because it needs a reward that happens inside the locked section *and* is for the same player.

Re-entrancy also hid a second bug. Under `lock`, the inner update wrote in the middle of the outer "read, change, save" steps. The outer update then saved its old copy, which could silently lose the reward.

To prove it:

- Take a dump of a hung pod and run `dotnet-dump analyze` with `dumpasync`. You will see two state machines (paused async methods) for the same player ID. One is paused on the reward handler, and one on `SemaphoreSlim.WaitAsync`.
- In traces, every hung request has a reward span (one timed step) inside an inventory span for the same player.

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

1. **Stop the endless hang.** Use `WaitAsync(TimeSpan, CancellationToken)`, which returns `false` on timeout. On `false`, fail the request with an error that can be retried. Log the player ID and call path, and alert. Never enter the locked section without the permit.
2. **Take the lock once, at the top.** Split each operation into two methods. A public method takes the lock. An internal `...Locked` method expects the lock to be already held. A reward inside the section calls the `Locked` method, so all changes happen in one "read, change, save". Better still, make rewards **data**: the update returns a list of changes, applies them together and saves once.
3. **Or move extra actions to after the save.** If the reward needs its own process, publish a "level reached" event after the release. Use an outbox (a table of events to send) if the event must not be lost. The nested call then disappears.
4. **For very busy players, use one worker per key (an actor).** Split players across N `Channel<T>` loops with one reader each, chosen by a hash of the player ID. Each group (shard) then handles one message at a time without a lock. A handler may *add to the queue* another message for the same player. It must never *await* it, or you create the deadlock again.
5. **Fix the gap between pods too.** A semaphore inside one process protects only that pod. With several copies (replicas), two pods can update the same player at once. Make the database the real protection with optimistic concurrency (save only if nobody changed it). Use a Cosmos DB ETag or a SQL `rowversion`, for example, and retry on conflict.
6. **Add guardrails.** Test a level-up reward that happens during an update. Track the time each operation waits for the lock.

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

- **Lock once, with internal methods** is the smallest change. But every new code path must follow the `Locked` naming rule.
- **Rewards after the save** mean the reward is correct a little later (eventually consistent). The player may see the change that caused it a moment before the reward item.
- **One actor per shard** removes locks and keeps each player's work in order. But one slow message blocks its whole shard.
- **Optimistic concurrency** works across pods, but busy players may need many retries. Keep the lock inside the process to reduce conflicts, not to guarantee correct data.

#### Follow-up question and quick answer

> **Follow-up:** Why not build a re-entrant async lock that remembers its owner in an `AsyncLocal`?
>
> **Quick answer:** `AsyncLocal` values are copied into every child task. So two child tasks started at the same time inside the section both look like the owner, and both enter together, which breaks the lock. Re-entrancy would also bring back the hidden lost-update bug, so fix the call structure instead.

> 🔗 **Go deeper:** [Optimistic concurrency with ETags: no lost updates](#sd-consistency/h-optimistic-concurrency-with-etags-no-lost-updates) · [Why a key gives you ordering](#messaging-delivery/h-why-a-key-gives-you-ordering)

### Q407. Task.Run and 2,000 threads for a sync MES port

> **Scenario.** A manufacturer is moving 400,000 lines of blocking .NET Framework factory system code to .NET 10 on Container Apps. The team wants to wrap calls in `Task.Run` and raise the thread pool minimum to 2,000, not go fully async. Which way do you choose, and in what order do you move?

> **The idea:** Wrapping blocking code in `Task.Run` moves the blocking to another thread; it doesn't remove it. Real gains need async all the way down.

#### Architectural answer

**1. Root cause / core challenge**

The proposal treats only the sign of the problem. `Task.Run` around a blocking call does not remove the blocking. It moves it to another thread pool thread.

Learn's ASP.NET Core guidance is very clear. Don't call `Task.Run` and await it at once. Don't use it to make a synchronous API asynchronous.

It says: "Even if the scheduled code would block a thread, `Task.Run` does not prevent that."

A minimum of 2,000 threads hides starvation by paying for it in advance:

- **Memory.** Each thread has a stack (its own memory area). Learn gives the default stack size as 1.5 MB on Windows and 8 MB on Linux. Most of that is only reserved address space, not real memory in use. But the used stack pages and the data for each thread add up. Measure it against the replica's memory limit.
- **CPU.** Thousands of threads ready to run mean much context switching. Also, every GC must pause them all and scan their stacks.
- **Load on other systems.** 2,000 blocked threads can mean 2,000 calls at the same time to the ERP, database or historian (the factory data store). Those systems are usually the real bottleneck.
- **Lost warning sign.** Learn notes that a thread count that stays above about three times the core count "usually indicates the application code is blocking". If you create 2,000 threads in advance, you lose that alarm.

The real goal is **a limit on how much work enters, with async I/O where the waiting happens**.

To prove where the time goes:

- In `dotnet-counters`, check `dotnet.thread_pool.thread.count` and `dotnet.thread_pool.queue.length` under load like production.
- On .NET 9 and later, collect a `dotnet-trace` with `--clrevents waithandle`. The WaitHandleWait events show which sync-over-async and lock places block the most.

**2. Production architectural fix**

Choose async, but in an order that lets you release the move to .NET 10 first.

1. **Move without changing behaviour.** Move to .NET 10 with the code still synchronous. Accept a *limited* `System.Threading.ThreadPool.MinThreads` as a temporary help. Work out its size with Little's law (work in progress = arrival rate × time per item), not by guessing. Illustrative: 150 messages/s × 0.8 s of blocking ≈ 120 threads per replica, not 2,000.
2. **Limit work at the entry point.** Set the maximum concurrent calls on the Service Bus processor to match that number of threads. For HTTP, put a rate limiter in front of the endpoints. Scale **out** with more replicas based on queue length, not **up** with more threads.
3. **Build the work list from data.** Rank the WaitHandleWait stacks by count × duration. The top 20 places are usually a few I/O points: ADO.NET, HTTP or SOAP clients, file shares and PLC gateways (links to factory machines).
4. **Replace one call path at a time, from the bottom up.** For each busy path, make the lowest I/O call async. Then make every caller above it async, up to the entry point, and pass a `CancellationToken` all the way. Keep the old synchronous path next to it for callers you have not changed yet. Never join the two with `.Result` in the middle, because a half-async path is worse than either one. Switch traffic for each path with a feature flag.
5. **Use analysers so it only gets better.** Turn on CA1849 and CA2016 as errors in changed projects. CA1849 finds `.Wait()`, `.Result` and `GetAwaiter().GetResult()` inside async methods, and is off by default. CA2016 asks you to pass the token on. Fail the build if the number of blocking calls goes up.
6. **Lower the temporary help.** As each path changes, reduce `MinThreads` back towards the default. Alert when the thread count stays above about three times the core count.

Put this temporary setting in `runtimeconfig.template.json` as a measured value, with a ticket to remove it:

```json
{ "configProperties": { "System.Threading.ThreadPool.MinThreads": 120 } }
```

**3. Key trade-offs**

| Path | Gain | Cost |
| --- | --- | --- |
| `Task.Run` and 2,000 threads | No code change | Memory and context switching, overloads other systems, hides starvation, still blocks |
| Limited minimum threads with limited work | Releases the move quickly and safely | More replicas, so it costs more while the code stays synchronous |
| Async one call path at a time | Few threads, handles more I/O waiting, can be cancelled | Long rework, two code paths for a while, needs careful code review |

It is fine to stay synchronous for paths with little traffic, such as nightly batch jobs, if you limit how much runs at once. Change only the places where blocking takes most of the time.

#### Follow-up question and quick answer

> **Follow-up:** Since .NET 6, the thread pool already adds threads faster when tasks block on waits. Why not let it handle this?
>
> **Quick answer:** Adding threads faster makes starvation shorter but does not remove it. Learn still describes a slow climb with low CPU, and the climb starts again after every scale-out or restart. You keep paying memory and context switching for threads that only wait. Async removes those threads, and adding threads becomes a safety net instead of the design.

> 🔗 **Go deeper:** [Little's Law: the most useful equation you'll ever learn](#services-scale/h-little-s-law-the-most-useful-equation-you-ll-ever-learn) · [Q235. Stalled strangler at 70 percent](#sa-m05/h-q235-stalled-strangler-at-70-percent)

### Q408. ReDoS on benefit reference number validation

> **Scenario.** A government benefits website checks reference numbers with hand-written backtracking regular expressions. A security tester sends 40 specially made strings, fills the thread pool for 10 minutes and takes all 12 instances offline. What is the weakness? Which .NET regex options and design controls close it?

> **The idea:** Some regular expressions try a huge number of ways to match certain text. An attacker can use that to hold every thread.

#### Architectural answer

**1. Root cause / core challenge**

This is **ReDoS** (regular expression denial of service). An attacker makes a regular expression (regex) run for a very long time through catastrophic backtracking (trying a huge number of ways to match).

Take a pattern such as `^([A-Z0-9]+-?)+$`. It has a repeat inside a repeat (nested quantifier), with an optional separator. For an input like `AAAA…A!`, the engine can split the run of letters between the inner and outer loops in a huge number of ways.

The number grows exponentially. It tries every split before it decides there is no match. Learn warns that an input that almost matches can make a regex seem to stop responding "over the course of hours or even days".

Three default settings turned this into an outage:

- **No timeout.** The default match timeout is `Regex.InfiniteMatchTimeout`, so a match never gives up.
- **The match uses only CPU and runs on a request thread.** Each attack request keeps one core busy. 40 strings across 12 instances is about three or four per instance. That is enough to fill the cores of a small instance. The thread pool then adds threads, which only compete for the same cores. Health probes time out and the instances are removed.
- **No length limit.** The cost grows with the input length, and nothing limited it.

To prove it:

- In `dotnet-counters`, CPU is near 100%, `dotnet.thread_pool.queue.length` rises, and very few requests finish.
- A `dotnet-stack report` shows threads deep inside `System.Text.RegularExpressions` code called from the validator.
- Run one attack string in a unit test with a stopwatch. Adding characters should roughly double the time.

**2. Production architectural fix**

1. **Block it at the front door now.** Add a WAF (web application firewall) rate limit per client IP on the validation endpoints. Reject reference number fields longer than the real format allows. This buys time but fixes nothing, because one request can still use a whole core.
2. **Limit the input in code.** A reference number is short and has a fixed format. Check the length before any regex runs (for example, reject more than 16 characters). This sets a hard limit on the worst case.
3. **Rewrite the pattern so it can match in only one way.** Use something like `^[A-Z]{2}\d{6}[A-D]$`, with no repeats inside repeats and no choices that overlap. For a fixed format, a few lines of parsing over a span are even faster and cannot backtrack at all.
4. **Use `RegexOptions.NonBacktracking` for anything else that reads input you do not trust.** It was added in .NET 7 and "guarantees linear-time processing in the length of the input". It has limits. It does not support atomic groups, backreferences, balancing groups, conditionals, lookarounds or `\G`. It cannot be combined with `RightToLeft` or `ECMAScript`. It also reports only the last capture of a group inside a loop.
5. **Set timeouts everywhere.** Pass a timeout on each `Regex` (for example, 100 ms). Set a default for the whole process at start-up with `AppDomain.CurrentDomain.SetData("REGEX_DEFAULT_MATCH_TIMEOUT", …)`, before any regex is created. Treat `RegexMatchTimeoutException` as invalid input (HTTP 400) and count it as a security warning.
6. **Generate the regex at build time.** `[GeneratedRegex]` (.NET 7+) is the recommended default and lets you see the matching code it creates. Learn notes that the generator cannot create its own engine for `NonBacktracking` and uses a cached `Regex` instance instead. That still works, but you get no generated code for that pattern.
7. **Add guardrails.** Run a CI test that gives every pattern hostile inputs that almost match, with a time limit. Ban `new Regex(userInput)`. Learn says clearly that neither timeouts nor `NonBacktracking` protect you from untrusted *patterns*.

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

- **`NonBacktracking`** guarantees that time grows only in line with input length. But it drops lookarounds and backreferences, and its speed differs from the backtracking engines, so measure it. Use it on untrusted input, not everywhere by default.
- **Timeouts** turn a hang into an error. But a very short timeout can reject valid input when the CPU is busy. Choose the value from the p99 match times you measure.
- **Parsing by hand** is the fastest and cannot backtrack. But every format change then needs a code change.
- **WAF rules** reduce load but cannot see the cost of backtracking. They can also block real users who share one office IP address.

#### Follow-up question and quick answer

> **Follow-up:** Would `RegexOptions.Compiled` or the source generator alone have saved you?
>
> **Quick answer:** No. Both run the same backtracking method faster, so the cost still grows exponentially. Only a pattern that can match in one way, `NonBacktracking`, a length limit or a timeout changes the worst case.

> 🔗 **Go deeper:** [11. Rate limiting, resource consumption and business flows](#sec-owasp-web-api/h-11-rate-limiting-resource-consumption-and-business-flows) · [Edge: Front Door WAF rate-limit rule](#sd-resilience/h-edge-front-door-waf-rate-limit-rule) · [Q199. Oversized nested JSON bodies under the rate limit](#sa-m04/h-q199-oversized-nested-json-bodies-under-the-rate-limit)

## Async correctness, cancellation and concurrency bugs (Q409–Q418)

These cases cover async mistakes that work in testing and fail under load: lost errors, ignored cancellation and shared data.

### Q409. Flowing cancellation through a supplier fan-out

> **Scenario.** A travel search API makes six supplier calls per search. Users leave about 40% of searches after 3 s, but the service finishes every one. Half of its peak capacity goes on answers nobody reads. How do you pass cancellation all the way through, and where must you deliberately not cancel?

> **The idea:** **Cancellation** is cooperative: code must notice the request and respond. If the token isn't passed on, work continues for nobody.

#### Architectural answer

**1. Root cause / core challenge**

In .NET, cancellation only works if code cooperates. Learn says each listener "is responsible for noticing the request and responding to it". Here nobody listens:

- ASP.NET Core gives you `HttpContext.RequestAborted`, which "notifies when the connection underlying this request is aborted". But the supplier client takes no cancellation token, or receives `CancellationToken.None`. So each `HttpClient` call runs until the supplier answers or `HttpClient.Timeout` stops it (100 s by default).
- **The API may never learn that the user left.** A browser may disconnect from Azure Front Door or Application Gateway. Learn does not document that they pass this on to the server behind them. Their connections to your server are separate and often reused. A user may close a tab or start a new search. Assume `RequestAborted` will *not* fire then. Test what your front door really does.

Why do 40% of searches use half of the capacity? Capacity follows Little's law: calls at the same time = arrival rate × duration. The searches that users leave are the slow ones. So they take a much larger share of call time than their share of searches.

To prove it:

- In Application Insights, compare supplier calls that finish after the parent request has ended with all supplier calls.
- At the front, count clients that close the connection. Front Door's access log records this as `HttpStatusCode` 499.
- Watch the `System.Net.Http` `current-requests` counter stay high after user traffic falls.

**2. Production architectural fix**

1. **Use one tree of tokens per search.** The root is the request token. Minimal API handlers get it by declaring a `CancellationToken` parameter, which is connected to `RequestAborted`. Add a total time limit with the request timeouts middleware. `WithRequestTimeout` cancels `RequestAborted` when the time is up. It does not stop the request by itself, so your code must check the token.
2. **Give each supplier a linked source with its own time budget.** Use `CreateLinkedTokenSource(requestToken)` with `CancelAfter`. Pass the token into every `SendAsync` and every body read, and dispose the source.
3. **Add a clear cancel signal, because the front door may hide disconnects.** Give each search an ID. When the client starts a new search or leaves the page, it sends a cancel, or the new search replaces the old one. The API keeps a list of search ID → source. With several replicas, send cancels to all of them through Redis pub/sub, or keep each search on one replica.
4. **Return part of the results.** Send offers as they arrive (server-sent events or `IAsyncEnumerable<T>`). At the deadline, close with what the suppliers have answered. A cancelled supplier is normal, not an error. Log it at information level and record it as a metric.
5. **Decide on purpose where *not* to cancel:**
   - **Actions that change something (side effects).** A price lock, hold or booking call must not use the request token. If you cancel in the middle, you don't know what the supplier did. Run it with its own timeout and token, then confirm or undo it.
   - **Shared work.** If identical searches are merged into one supplier call, one user leaving must not cancel it for the others. Count the users still waiting.
   - **Late answers that are still useful.** For popular routes, let a nearly finished call complete in the background and write it to the cache. Give it a short, separate time limit. Limit this, or you create the first problem again.
6. **Add guardrails.** Turn on CA2016 (pass the token on). Load test with 40% of connections closed at 3 s, and check that supplier calls go down.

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

*Calls that only read data are cancelled with the search. Actions that change data, and shared work, are not, on purpose.*

**3. Key trade-offs**

- **Explicit cancel messages** add a rule the client must follow and a list to keep. But they are the only reliable signal behind proxies that reuse their connections to your server.
- **Cancelling HTTP calls in progress** can close connections, which then need new TLS handshakes. Watch for many connections opening and closing afterwards.
- **A time budget per supplier** cuts the slowest response times (tail latency). But it drops offers from slow suppliers, which can reduce sales. Set each supplier's budget from its measured latency.
- **Filling the cache in the background** saves some value but needs a fixed upper limit.

#### Follow-up question and quick answer

> **Follow-up:** How do you prove in production that cancellation really reaches all the calls?
>
> **Quick answer:** Count the supplier calls cancelled for each search that a user left, which should be close to six. Check that outgoing `current-requests` falls within a second after many cancels at once. Then run a chaos test that cuts client connections and checks both.

> 🔗 **Go deeper:** [Timeouts and deadline propagation](#sd-resilience/h-timeouts-and-deadline-propagation) · [Q232. Mobile BFF fan-out with deadlines and partial responses](#sa-m05/h-q232-mobile-bff-fan-out-with-deadlines-and-partial-responses) · [9. Graceful degradation: bend, don't break](#services-scale/h-9-graceful-degradation-bend-don-t-break)

### Q410. WhenAny timeouts that never cancel the call

> **Scenario.** A banking data service gives each partner 2 s using `Task.WhenAny(call, Task.Delay(2000))`. Replies look on time, but memory and outgoing connections rise all day. Partners still see traffic from requests the service says it dropped. What is the root cause? What is the correct timeout pattern in .NET 10?

> **The idea:** `Task.WhenAny` tells you which task finished first. It doesn't stop the other one, so a timeout must also cancel the call.

#### Architectural answer

**1. Root cause / core challenge**

`Task.WhenAny` tells you which task finished first. It does not stop the other one. When `Task.Delay` wins, the code moves on, but the partner call continues with no cancellation token:

- **The call keeps running.** It keeps its connection, its request and response buffers and its async state until the partner answers or `HttpClient.Timeout` stops it. Learn gives that default as 100 seconds.
- **It may retry.** If the client uses the standard resilience handler, the defaults allow a 30 s total timeout and three retries. So a call that nobody waits for can reach the partner up to four times. That explains the partners' reports.
- **Connections increase.** Every slow call that is still running needs its own connection. So a partner in trouble gets *more* connections, not fewer. `SocketsHttpHandler.MaxConnectionsPerServer` has in practice no limit unless you set one (check the current docs). On App Service or NAT, this leads towards SNAT exhaustion (running out of outbound ports).
- **Errors are not seen.** Nobody reads the exceptions from abandoned tasks, so nothing logs them.

Little's law gives the size of the leak. Illustrative: 20 abandoned calls a second, each living up to 30 s, means about 600 useless calls in progress on each instance.

`Task.WaitAsync(TimeSpan)` (.NET 6+) has the same trap. Learn describes the returned task as "representing the asynchronous wait". It limits the time of the *wait*, not the work.

To prove it:

- The `System.Net.Http` counters `current-requests` and `http11-connections-current-total` keep rising, while successful partner calls per second stay flat.
- Application Insights shows partner calls that last far longer than 2 s, for requests that returned on time.
- Match the partners' request IDs to your "timed out" log lines.

**2. Production architectural fix**

1. **Pass a token that really cancels the call.** Link it to the caller's token, set `CancelAfter`, and give it to every call, including reading the body. Learn says both per-request `CancellationTokenSource` timeouts and `HttpClient.Timeout` apply, and the shorter one wins.
2. **Better, put the time budget in the resilience pipeline.** Polly's timeout strategy wraps the incoming token in a new one and cancels it when the time is up. This still needs cooperation: the inner call must obey the token. Configure each partner's client yourself. The standard handler's defaults (30 s total, 10 s per attempt, three retries) are far too long for a 2 s budget. Set a total timeout of 2 s and a shorter timeout per attempt. Retry only idempotent GETs (safe to repeat).
3. **Keep `HttpClient.Timeout` as a last safety net.** Set it just above the pipeline total. Then a missed token still cannot create a useless 100 s call.
4. **Limit connections per partner.** Set `MaxConnectionsPerServer`, or use a rate limiter. Then one slow partner makes requests wait or fail fast, instead of opening sockets without limit.
5. **Treat a timed-out write as unknown.** For starting a payment, a cancelled POST may still have run. Use idempotency keys and a status check before any retry, as in [Q243](#sa-m05/h-q243-per-attempt-timeouts-that-duplicate-transfer-posts).
6. **Add guardrails.** Ban `WhenAny` with `Task.Delay`, and `WaitAsync(TimeSpan)` on I/O, with a code review rule or your own analyser. Alert when a partner's call time is above its budget.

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

- **Real cancellation** frees resources at 2 s. Cancelling an HTTP/1.1 request usually closes its connection. So expect more handshakes while a partner is slow.
- **A pipeline timeout** keeps each partner's time budget in one place. You must also adjust the circuit breaker (stops calls to a failing partner), because the standard defaults expect much longer calls.
- **Per-attempt timeouts with retries** can create duplicate writes. Retry only safe methods, or use idempotency keys.
- **Connection limits** protect you and the partner. But when a partner is slow, they add waiting time that counts against the 2 s budget.

#### Follow-up question and quick answer

> **Follow-up:** Why not just set `HttpClient.Timeout` to 2 s?
>
> **Quick answer:** It is one rough upper limit for each client instance, and you cannot change it after the first request. It also covers the whole send. So the retries inside the resilience handler share those 2 s, with no control per attempt. Use it as a safety net above the pipeline, and let the pipeline and linked tokens control the time of each call.

> 🔗 **Go deeper:** [Pattern: Timeout](#dp-resilience/h-pattern-timeout) · [Step 5: Polly v8 resilience with Microsoft.Extensions.Http.Resilience](#services-resilience/h-step-5-polly-v8-resilience-with-microsoft-extensions-http-resilience) · [Q135. SNAT exhaustion on App Service payment calls](#sa-m03/h-q135-snat-exhaustion-on-app-service-payment-calls)

### Q411. Cached pooled ValueTask leaks tenant flags

> **Scenario.** A software company's feature flag client returns `ValueTask` backed by a pooled source. A developer stores these `ValueTask` objects in a dictionary to share lookups. Now about 0.01% of requests throw `InvalidOperationException` or get another customer's flags. What is the root cause, and what are the rules for using a `ValueTask`?

> **The idea:** A `Task` can be awaited many times and shared. A pooled `ValueTask` may be used only once, because its object is reused.

#### Architectural answer

**1. Root cause / core challenge**

A `Task` is a result you can share. A pooled `ValueTask` is a ticket you can use only once.

- When a lookup finishes asynchronously, the client gives you a `ValueTask<Flags>`.
- It points to a reusable `IValueTaskSource` object, plus a short token (the version of this operation).
- When the first waiter reads the result, the client resets the object. It puts it back in the pool for the next lookup, which may be for a different tenant.

The dictionary stores the struct, so it keeps the reference and the old token. A later request that awaits the cached entry is now talking to an object that has moved on:

- If the object checks the token, the version no longer matches, and the call throws `InvalidOperationException`.
- The check can miss, because the object is written by hand, or because the second await happens during the reset. Then the waiter reads whatever the object holds now: another tenant's flags.

Learn is very clear about this. A `ValueTask<TResult>` "may only be awaited once". You must never await it twice, call `AsTask` twice, read `.Result` before it completes or more than once, or mix these methods. "If you do any of the above, the results are undefined." The failure rate is low because it needs a hit on an entry that was already reused. So it grows with load.

To prove it:

- Turn on CA2012 ("Use ValueTasks correctly"). It finds `ValueTask` values stored in variables or fields instead of awaited at once.
- Run a stress test with 64 lookups at the same time across two tenants. Check that the tenant ID inside each result matches the caller. The bug appears in minutes.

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

*The cache lives longer than the ticket. The pooled object is reused, and the old handle reads someone else's result.*

**2. Production architectural fix**

1. **Stop the leak.** Remove the `ValueTask` cache and await each call directly. Put the tenant ID in every flags result. If it does not match the caller, use the safe default values (fail closed). Treat the reads across tenants as a data incident: find the affected requests in the logs and follow your data breach process.
2. **Share work with a `Task`, not a `ValueTask`.** Call `AsTask()` exactly once, inside a `Lazy`, and share the `Task` you get. Use tenant and flag set together as the key. Remove the entry when it completes, so a failure is never cached.
3. **Cache values, not tasks.** Keep the flag values in a value cache with a TTL (time to live). HybridCache documents stampede protection (only one caller loads a missing item). Await its `GetOrCreateAsync` result once, directly.
4. **Guardrails.** Make CA2012 an error, reject `ValueTask` in fields and collections in code review, and keep the two-tenant test in CI.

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

The rules for using a `ValueTask`, one line each:

- Await it directly, once.
- If you need it more than once, call `AsTask()` once, or `Preserve()` once, and share that.
- Read `.Result` only after `IsCompletedSuccessfully` is true.
- Change it with `AsTask()` before you pass it to `Task.WhenAll` or `WhenAny`.

**3. Key trade-offs**

- **`AsTask()` creates** a new `Task` object for each cache miss that is in progress. That cost is small, because cache hits never reach this code.
- **Removing entries when they complete** can let a group of later requests start a new lookup. The value cache handles that.
- **Failing closed on a tenant mismatch** returns default flags, so some features switch off. That is better than showing a customer another tenant's settings.

#### Follow-up question and quick answer

> **Follow-up:** Could the flags client have made this misuse impossible, instead of undefined?
>
> **Quick answer:** It can make misuse fail clearly. A pooled object should always check the token, so an old await throws instead of returning someone else's data. For data of many tenants, it can also skip pooling on the async path and wrap a `Task`. You lose some memory savings, but an error is far cheaper than a data leak.

> 🔗 **Go deeper:** [Stampede fixes](#sd-caching/h-stampede-fixes) · [Q216. Cross-tenant replay of cached idempotency keys](#sa-m05/h-q216-cross-tenant-replay-of-cached-idempotency-keys)

### Q412. Reviewing a blanket Task to ValueTask SDK switch

> **Scenario.** A platform team wants every public async method in its 60-package internal .NET library set to return `ValueTask`, not `Task`. One test showed 30% fewer memory allocations in a busy cache path. As the reviewing architect, where do you allow it, where do you refuse, and what proof do you ask for?

> **The idea:** `ValueTask` saves memory in some hot paths, but brings stricter usage rules. Change public methods only where measurements prove the gain.

#### Architectural answer

**1. Root cause / core challenge**

One small benchmark, on a path where the value is already in the cache, is being turned into a contract change across 60 packages. Three things are mixed up.

- **Where `ValueTask` helps.** Learn's guidance is that the default return type "should be" `Task` or `Task<TResult>`. Use `ValueTask<TResult>` "only if performance analysis proves it worthwhile". It saves one memory allocation when the result is usually ready at once, or when async completions reuse pooled objects. Otherwise it wraps a `Task` anyway, copies a bigger struct, and makes the caller's state machine larger.
- **The compatibility cost.** Learn's rules for library changes list "Changing the type of a member", including a return value, as not allowed. It is a binary break: every user of the library must rebuild. A project that mixes old and new package versions fails at run time with missing-method errors.
- **The behaviour cost.** With `Task`, users may store it, await it twice, pass it to `WhenAll` or read `.Result`. With a pooled `ValueTask`, each of those has undefined results ([Q411](#sa-m09/h-q411-cached-pooled-valuetask-leaks-tenant-flags)). Learn also says the non-generic `ValueTask` "is not recommended for most scenarios".

30% fewer allocations on one path says nothing about the number of GCs or the p99 of a real service.

**2. Production architectural fix**

1. **Say no to the change everywhere.** No return type changes in minor versions. Anything you accept goes into a major version, with a note on how to move.
2. **Try the cheap fix first.** On the cache path, store the completed `Task<T>` in the cache, or keep a cached `Task.FromResult` for each entry. Cache hits then allocate nothing, and the API does not change. For methods that return `Task`, return `Task.CompletedTask` on the path that finishes at once.
3. **Allow `ValueTask` only in narrow cases:**
   - on new methods or new overloads, on measured busy paths where the result is mostly ready at once (cache hits, buffered reads);
   - where you write a pooled `IValueTaskSource` (`PoolingAsyncValueTaskMethodBuilder` exists from .NET 6);
   - freely on internal methods, which are not a contract.
4. **For interfaces and virtual members**, decide one by one. You are choosing for everyone who implements them. So ask whether *their* code will finish synchronously.
5. **Ask for evidence:**
   - BenchmarkDotNet with `[MemoryDiagnoser]` on .NET 10, with cache hit rates of 100%, 90% and 0%;
   - for each candidate method, how often it finishes synchronously in production;
   - a load test that shows a change in allocation rate (dotnet-counters), GC count and p99;
   - a search of the users' code for stored tasks, double awaits, `WhenAll` and `.Result`.
6. **Guardrails.** Turn on package validation (`EnablePackageValidation`) against the last released version, so return type changes fail the build. Set CA2012 to error in the SDK and recommend it to users. Write the policy down in an ADR (architecture decision record) and an API review checklist.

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
| Change everything | Fewer allocations on sync paths | Binary break across 60 packages, a new kind of misuse, bigger state machines |
| Cache completed `Task` | Same gain on cache hits, no API change | Keeps one `Task` per cache entry |
| `ValueTask` overloads only where needed | Gain where you measured it | Two versions to document and test |
| Pooled `IValueTaskSource` | Async path with no allocations | Hard to write, easy to use wrongly |

#### Follow-up question and quick answer

> **Follow-up:** `IAsyncEnumerator.MoveNextAsync` and `DisposeAsync` return `ValueTask`. Why is it fine there?
>
> **Quick answer:** The C# language itself uses them: `await foreach` and `await using` await each result exactly once. They are called in tight loops where finishing at once is common, and the code that implements them reuses objects. The way they are used is fixed, so the danger does not reach your application code. A general SDK method gives no such guarantee.

### Q413. ConfigureAwait false breaks a legacy ASP.NET site

> **Scenario.** A university's old ASP.NET (.NET Framework) admissions site adds `ConfigureAwait(false)` everywhere for "speed". Within a day, some requests fail with null errors on `HttpContext.Current`, and some offer letters use the wrong language settings. Why? What `ConfigureAwait` rule do you set for app code and for shared libraries?

> **The idea:** In old ASP.NET, the context brings back the request's user and language settings after an `await`. `ConfigureAwait(false)` gives that up.

#### Architectural answer

**1. Root cause / core challenge**

Old ASP.NET runs request code inside `AspNetSynchronizationContext`. When an `await` continues through that context, it first restores the original request's identity and culture (language and format settings). Then the rest of the method runs. That is also what makes `HttpContext.Current` work on whichever pool thread takes the request.

`ConfigureAwait(false)` tells the `await` not to go back to that context. The rest of the method runs on a plain thread pool thread:

- **`HttpContext.Current` is null.** Any page, controller or helper that reads it after the `await` throws `NullReferenceException`. The Toub ConfigureAwait FAQ warns that doing this "is likely going to result in problems".
- **The culture can be wrong.** From .NET Framework 4.6, the culture travels with the `ExecutionContext`, but only for apps that target 4.6 or later. If the site targets an older version, the code after `await` runs in the thread's default culture. Even on 4.6 or later, a culture helper that reads the applicant's language from `HttpContext.Current` gets null and uses the default. Offer letters are then formatted in en-US or the server's culture.
- **It happens only sometimes.** `ConfigureAwait(false)` matters only when the awaited task is not yet complete. Fast or cached results continue at once on the request thread, with the context still there. So failures depend on how slow the calls are.

The "speed" gain is skipping one move back to the context. That is tiny compared with the I/O the request was waiting for.

To prove it:

- Match the failing stack lines to lines just after the awaits that got `ConfigureAwait(false)` in the diff (code change).
- On one test page, log `HttpContext.Current != null`, `CultureInfo.CurrentUICulture` and the thread ID after each `await`.
- Check `<httpRuntime targetFramework>` in web.config. Below 4.5, the task-friendly synchronisation context is off, and the .NET team says async/await behaviour is "undefined".

**2. Production architectural fix**

1. **Undo it in the application layer.** Remove `ConfigureAwait(false)` from pages, controllers, handlers and any method that uses `HttpContext.Current`, `Session`, `User`, culture or the response. The FAQ's rule: don't use it in application code.
2. **Fix the runtime target.** After testing, set `<httpRuntime targetFramework="4.8" />`. The async pipeline and the culture flow are then clearly defined.
3. **Make libraries ignore the context.** Shared libraries use `ConfigureAwait(false)` on every `await`, and never read `HttpContext.Current` or the thread's culture. Pass what they need as parameters: the applicant's `CultureInfo`, the user ID, the correlation ID (an ID that links the logs of one request).
4. **Read first, await later.** In actions, copy request values into local variables before the first `await`.
5. **Create letters with a stated culture.** Use `string.Format(culture, ...)` or `ToString("D", culture)` with the culture saved on the applicant record, not the thread's culture.
6. **Guardrails.**
   - Turn on CA2007 only for library projects. Learn says it is "intended for libraries" and is generally switched off for application code. Its `output_kind` option limits it to DLLs.
   - Ban `HttpContext.Current` in libraries with BannedApiAnalyzers.
   - Add tests that create a letter in two cultures, with an added delay on each `await`.

```csharp
// Shape only: library code is context-free and culture-explicit
public async Task<string> RenderOfferAsync(Applicant a, CultureInfo culture, CancellationToken ct)
{
    var offer = await _repo.GetOfferAsync(a.Id, ct).ConfigureAwait(false);
    return string.Format(culture, _template, a.Name, offer.StartDate, offer.Fee);
}
```

ASP.NET Core is different: it has no `SynchronizationContext`, so `ConfigureAwait(false)` changes nothing there. CA2007 says this too. Inject the request data you need, instead of reading hidden global values.

**3. Key trade-offs**

- **No `ConfigureAwait(false)` in application code** keeps the results correct. The cost of moving back to the context is too small to matter.
- **Passing culture and user as parameters** makes method signatures longer. But it makes libraries testable and safe to share with a .NET 10 API.
- **Raising `targetFramework`** changes several old compatibility behaviours at once. Run your tests again before you change it.
- **A full move to ASP.NET Core** removes the context problem completely. But it is a long programme of work, not a quick fix.

#### Follow-up question and quick answer

> **Follow-up:** The site still deadlocks in one place, where a page calls `.Result` on a library method. Does `ConfigureAwait(false)` in the library help?
>
> **Quick answer:** Only if *every* await in that library call chain uses it. Then the task can finish without the blocked request thread, and the deadlock goes away, but this breaks easily. The real fix is to make the page async, with `await` all the way up (`RegisterAsyncTask` in Web Forms, or an async action in MVC).

### Q414. Parallel ForEach with async lambdas floods the database

> **Scenario.** An online shop's product importer calls `Parallel.ForEach` with an async lambda to load 2 million products. It reports success in 40 seconds, the database gets 30,000 writes at once, and one bad product crashes the whole process. What is the root cause? How do you rewrite it with limited parallel work?

> **The idea:** `Parallel.ForEach` can't await an async lambda. Each one starts and returns early, so work runs without a limit and errors escape.

#### Architectural answer

**1. Root cause / core challenge**

`Parallel.ForEach` takes an `Action<T>`. If you give it an async lambda, it becomes an **async void** delegate (a method that returns nothing you can wait for). Learn's async guidance names this exact trap.

Each delegate runs only until its first `await` that is not complete, which is the database call, and then returns. `Parallel.ForEach` counts the item as done. So:

- **"Success" means "started".** The loop ends when 2 million delegates have *started*. 2,000,000 ÷ 40 s = 50,000 starts per second, while the writes are still running.
- **Nothing limits how many run together.** `MaxDegreeOfParallelism` limits only the synchronous part. By Little's law, writes in progress = start rate × write time. With an illustrative write time of 0.6 s under load, 50,000/s × 0.6 s ≈ 30,000 writes at the same time. Slower writes push this higher.
- **One bad item kills the process.** An async void method has no `Task` to hold its exception. Learn says the exception is raised on the `SynchronizationContext` that was active when the method started. A worker has none, so it is thrown again on a thread pool thread. An unhandled exception there ends the process. All writes still running are lost with it, and nobody knows which items were saved.

To prove it:

- In Application Insights, the "import complete" log line comes before most database calls.
- The database's active requests and connections jump when the job starts.
- The crash log shows an unhandled exception from an async method on a pool thread.

**2. Production architectural fix**

1. **Stop the damage.** Stop the scheduled job and treat the last run as only partly done. Make the writes idempotent upserts (insert or update) with SKU (product code) as the key. Then a second run is safe.
2. **Use `Parallel.ForEachAsync` (.NET 6 and later).** It takes a `Func<T, CancellationToken, ValueTask>`, so each body is awaited. Set `MaxDegreeOfParallelism` from what the database can handle. Without it, Learn says it runs at most `ProcessorCount` at once.
3. **Write in batches with a bulk API.** Use `Chunk(500)` and send each batch as one call. On Azure SQL, use `SqlBulkCopy` into a temporary (staging) table and then a `MERGE`. In Cosmos DB, use bulk execution in the SDK. With 16 workers × 500 rows, the database sees 16 writes in progress, not 30,000. This sizing is illustrative; adjust it to the free DTU, vCore or RU capacity).
4. **Handle failures item by item:**
   - Check each product before you write it. Send badly formed products to a reject table with the reason (handling poison items).
   - Retry only temporary errors, with waits that grow and have some randomness (jittered backoff).
   - If a batch fails for a permanent reason, split it to find the bad rows.
   - An exception you don't catch now fails the awaited `Task` instead of killing the process. It also ends the run, so catch errors for each batch.
5. **Report honestly.** Done means written + rejected = read. If not, end with a non-zero exit code.
6. **Guardrails.**
   - Add an analyser that finds async lambdas turned into delegates that return void. VSTHRD101 in Microsoft.VisualStudio.Threading.Analyzers is one; check the current rule list.
   - Log `AppDomain.UnhandledException` and collect crash dumps.
   - Load test the job against a copy of the database, at its limit of parallel work.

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

- **A limit on parallel work** makes the job take minutes, not "40 seconds". It never really took 40 seconds, and the database stays usable for shoppers.
- **Bulk staging plus `MERGE`** is the fastest way. But it moves the checks and conflict rules into SQL, which you must test.
- **Reject and continue** finishes the catalogue, but it can publish it with products missing. Set a limit of rejected items that makes the run fail.
- **A Channels pipeline** (reader → validate → batch → limited writers) controls the speed of each stage better (back-pressure). Use it when the stages have very different speeds.

#### Follow-up question and quick answer

> **Follow-up:** Why not create 2 million tasks and `await Task.WhenAll`?
>
> **Quick answer:** It fixes the exception and completion problems, because every task is awaited and all failures are collected. But there is still no limit on parallel work, and you keep 2 million tasks and their data in memory. Limit it with `ForEachAsync`, a `SemaphoreSlim` or a bounded channel.

> 🔗 **Go deeper:** [Backpressure: how the system says "slow down"](#messaging-operations/h-backpressure-how-the-system-says-slow-down) · [What makes a message "poison"](#messaging-failures/h-what-makes-a-message-poison)

### Q415. Fire-and-forget audit writes that vanish silently

> **Scenario.** A wealth management platform writes legal audit records without waiting (fire-and-forget) to keep trades fast. A quarterly check finds 0.3% of client actions missing from the audit record, with no errors in any log. Why were the failures hidden? How do you make audit writes fast and provably complete?

> **The idea:** If you don't await a task, you don't see it fail. Fire-and-forget hides errors and can lose work on shutdown.

#### Architectural answer

**1. Root cause / core challenge**

The code does `_ = _audit.WriteAsync(evt);` (fire-and-forget: start it and do not wait). The `_ =` throws away the only way to learn the result.

When the write fails, its exception is stored on the `Task`, and nobody awaits it. The runtime raises `TaskScheduler.UnobservedTaskException` only later, when the task is finalised (cleaned up by the GC). Learn says the process "does not terminate by default", and nothing is logged unless you subscribe to the event. So the failures leave no trace.

Several causes add up to the 0.3%:

- **Temporary errors** from the audit store, such as throttling (rate limiting) or timeouts, with no retry, because nobody awaits the write.
- **Shutdown and scale-in.** The host waits for requests and hosted services, up to its shutdown timeout (30 s by default). It does not wait for tasks that nobody tracks. So writes in progress are lost with the pod.
- **Lifetime bugs.** A `DbContext` that belongs to the request is disposed when the response ends. So the background write throws `ObjectDisposedException`.

The deeper problem is a **dual write** (two separate saves). The trade is saved in one system and the audit record goes to another, with nothing that links the two.

To prove it:

- Join the trade ledger to the audit store on action ID to list the missing records.
- In KQL, compare the times of the missing records with pod restarts, deployments and failed calls to the audit store.

**2. Production architectural fix**

1. **Make it visible now.** Add the `UnobservedTaskException` handler, plus a metric and a log entry. Fill in the missing 0.3% from the trade ledger, and mark them as rebuilt. Is that acceptable, and must the regulator be told? Compliance must answer this from the firm's record-keeping rules. Don't assume.
2. **Make it one write: a transactional outbox.** Insert the audit event into an outbox table (a table of messages to send). Do it in the *same* Azure SQL transaction as the client action. If the trade is saved, its audit record exists. The only extra delay is one local insert, not a network call to another system.
3. **Send the events reliably.** A `BackgroundService` relay sends outbox rows to Service Bus. It uses the event ID as the message ID, so the receiving writer can be idempotent. It then marks the rows as sent. An audit writer saves them in storage where changes can be detected or blocked (tamper-evident). Use a Storage Account with immutability policies, or an Azure SQL ledger table.
4. **Use a memory buffer only where an outbox is not possible.** Some actions have no local transaction. For them, use a bounded `Channel<T>` with `FullMode = Wait`, never a `Drop*` mode. Send it to a writer that works in batches, with retries and a saved dead-letter store (for failed items). Empty it on shutdown.

Raise `HostOptions.ShutdownTimeout`, but keep it inside the pod's grace period. Remember that memory is lost in a crash. So this buffer only reduces delay and is not proof.

5. **Prove that nothing is missing.**
   - Give each source a sequence number with no gaps.
   - Every hour, compare actions with audit records by ID, and alert when the difference is not zero.
   - Track the age and size of the outbox backlog, and the dead-letter count.
6. **Guardrails.**
   - Ban thrown-away tasks in audit code with an analyser for async results that nobody reads, such as VSTHRD110 (check the current rule list). Add code review too.
   - Run a chaos test that kills pods in the middle of trades and checks that the number of missing records stays zero.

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

*The shared transaction plus the regular comparison make sure nothing is missing.*

```csharp
// Shape only: one SaveChanges, one transaction
db.ClientActions.Add(action);
db.AuditOutbox.Add(AuditEvent.From(action, sequence: action.Sequence));
await db.SaveChangesAsync(ct);   // both rows or neither
```

**3. Key trade-offs**

| Option | Delay | Completeness | Cost |
| --- | --- | --- | --- |
| Fire-and-forget | Lowest | Cannot be proved | Silent loss |
| Synchronous write to audit store | Highest, and trading depends on the store | Strong | An audit outage stops trading |
| Outbox in trade transaction | One local insert | Can be proved with the comparison | A relay to run and monitor |
| Bounded channel only | Low | Lost in a crash | Fine for telemetry, not for a regulatory audit |

#### Follow-up question and quick answer

> **Follow-up:** Compliance says the audit record must exist before the client sees "trade accepted". Does the outbox meet that?
>
> **Quick answer:** Yes, if the outbox row counts as the official record at the moment it is saved. It is durable, part of the transaction and checked by comparison. The unchangeable store is a few seconds behind, which you publish as an SLO. If compliance insists on the external store itself, you must write to it synchronously and accept that its outages stop trading.

> 🔗 **Go deeper:** [The insight: make it one write](#messaging-outbox/h-the-insight-make-it-one-write) · [Step 10: reconciliation, the safety net](#services-resilience/h-step-10-reconciliation-the-safety-net) · [Q211. Dual writes that lose and invent orders](#sa-m05/h-q211-dual-writes-that-lose-and-invent-orders)

### Q416. ThreadStatic tenant leaks across awaits

> **Scenario.** An HR software service shared by many companies keeps the current company ID in a `[ThreadStatic]` field. After the data layer became fully async, a customer sees another company's payslip header. Logs show company IDs changing mid-request. What is the root cause? How do you carry this value safely across awaits?

> **The idea:** A `[ThreadStatic]` value belongs to a thread. After an `await`, a request may continue on another thread, with another request's value.

#### Architectural answer

**1. Root cause / core challenge**

A `[ThreadStatic]` field belongs to a **thread**, not to a **request**. Learn says it simply: each thread has its own copy, and if you read the field on a different thread, you get a different value.

While the repository was synchronous, each request ran on one pool thread, so the bug stayed hidden. Now, each `await` that does not finish at once gives the rest of the method to any free pool thread.

That thread's copy still holds the tenant of the last request whose middleware ran on it. Clean-up is wrong too: a `finally` that clears the field may run on another thread and delete someone else's tenant.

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

*The value stays with the thread. The request continues without it.*

To prove it:

- At every layer, log the thread ID, trace ID, the tenant claim in the token and the tenant in the thread field. Count the requests where the two tenants are different. That shows how much data was exposed.
- Repeat it in a test: run two tenants at the same time with `await Task.Yield()` in the repository. Check that every row matches the caller's tenant.

**2. Production architectural fix**

1. **Treat it as a data breach.** Go back to the last synchronous build, or quickly fix the queries to read the tenant from the token claim. Keep the logs, and use the mismatch count to list the affected tenants and records. As the SaaS supplier, you are probably the **processor**. So tell the affected customers (the controllers) without undue delay. The ICO's 72-hour time limit applies where there is likely to be risk to people. Your DPO (data protection officer) and legal team must judge that.
2. **Make the tenant a scoped service** (one object per request). Middleware reads the tenant once, from the validated claim, into a scoped `ITenantContext`, and it can be set only once. A DI (dependency injection) scope follows the request, not the thread. So an `await` cannot swap the tenant.
3. **Apply the tenant in the data layer.** Inject the context into the `DbContext` and add a global query filter (a filter added to every query). With EF Core 10, give the filter a name. Then `IgnoreQueryFilters` can skip the soft-delete filter without ever skipping the tenant filter. If you use DbContext pooling, the constructor does not run for each use. So set the tenant on each use, as Learn's pooling guidance shows (check the current docs).
4. **Add a second wall in Azure SQL Database.** Row-level security filter and block rules (predicates) on `TenantId` read `SESSION_CONTEXT`. An EF Core connection interceptor sets it with `sp_set_session_context` and `@read_only = 1`, as in Learn's middle-tier example. Then, if code misses a filter, it returns nothing, not another company's data.
5. **Add guardrails.** Ban `[ThreadStatic]` and `ThreadLocal` in application code with an analyser rule. Run the two-tenant test in CI. Put the tenant in every cache key, as in [Q216](#sa-m05/h-q216-cross-tenant-replay-of-cached-idempotency-keys).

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
| Swap to `AsyncLocal<T>` | One-line fix. The value follows awaits | Still hidden global state. It also passes into any background work started from the request |
| Scoped `ITenantContext` | Clear, testable, follows the request | Changes every constructor that needs the tenant |
| EF global filter | No query can forget the tenant | Raw SQL and `IgnoreQueryFilters` get past it |
| SQL row-level security | Works even when the code is wrong | Extra cost on every query, harder debugging, connection set-up |

#### Follow-up question and quick answer

> **Follow-up:** Why not just change the field to `AsyncLocal<T>` and release it tonight?
>
> **Quick answer:** As a short-term patch, that is fine. Learn describes `AsyncLocal<T>` as data that belongs to one async flow of code, so it stays correct when the thread changes. But it is still hidden state: it passes into any `Task.Run` started inside the request, and nothing in the data layer enforces it. Release it tonight if you must, then move to a scoped context plus row-level security.

> 🔗 **Go deeper:** [Q42. Tenant isolation end to end](#sec-interview-tier3/h-q42-vaultpay-is-a-multi-tenant-saas-design-tenant-isolation-end-to-end-from-sign-in-to-the-database-for-40-000-merchants-including-a-few-large-enterprises-with-their-own-entra-tenants) · [What breaks propagation](#services-observability/h-what-breaks-propagation-the-usual-suspects)

### Q417. Concurrent Dictionary writes pin four cores

> **Scenario.** A vehicle tracking API keeps vehicle state in a plain `Dictionary` that many requests write at once. Twice a week, one pod uses four cores at 100% forever, fails health checks and restarts, with nothing in the logs. What is the root cause? Which thread-safe structure or design replaces it?

> **The idea:** A normal `Dictionary` isn't safe when threads write at once. Its internal links can be damaged and a read can loop for ever.

#### Architectural answer

**1. Root cause / core challenge**

Learn's thread safety note for `Dictionary<TKey,TValue>` allows many readers only while nothing changes the dictionary. If you mix reads and writes, you must add your own locking. Two requests that add entries at the same time can damage its internal `buckets`, `entries` and `next` chains (linked lists). This is most likely while the dictionary is growing. A chain can end up pointing back to itself.

On .NET Framework, a lookup that followed such a loop ran for ever: 100% of a core, no exception and so no log. That is the classic picture. **On .NET 10, this picture needs a correction.** The current runtime source code protects every walk along a chain.

After more steps than there are entries, it throws `InvalidOperationException` with the message "Operations that change non-concurrent collections must have exclusive access…". So a .NET 10 pod that loops for ever with nothing in the logs usually has one of these causes:

- **A swallowed exception (caught and ignored).** A `catch { }` around the state update, or a loop that retries until it succeeds. Each retry can walk the full number of entries again. With an illustrative 200,000 vehicles, that is 200,000 steps per call before the throw. This repeats for every request that hits the damaged bucket.
- **Damage without a loop.** Lost updates, duplicate keys or a wrong `Count` make your own loop (`while (!TryAdd…)`) run for ever.

With four cores busy, health probe requests wait behind them. The liveness check (is the pod alive?) fails, and the restart destroys the evidence.

To prove it:

- `dotnet.exceptions` (.NET 9+) counts thrown exceptions by `error.type`, even the ignored ones. Look for `InvalidOperationException` rising on the sick pod.
- Before it restarts, relax the liveness probe for a while and run `dotnet-dump collect`. In `dotnet-dump analyze`, `parallelstacks` or `clrstack -all` should show four threads in `Dictionary` `FindValue` or `TryInsert`, or in your retry loop.

**2. Production architectural fix**

1. **Reduce the damage.** Replace the field with `ConcurrentDictionary<string, VehicleState>`, remove the silent `catch`, and alert on the exception counter.
2. **Fix the race in "read, change, write" too.** A concurrent dictionary makes each single call safe. It does not make `state[id] = Update(state[id])` happen as one step, so that code still loses updates. Store **immutable** records (objects that never change) and use `AddOrUpdate` with a **pure** update function (no side effects). Learn notes that the function runs outside the dictionary's internal lock, so it can run more than once. It must not change the existing value, although Learn's own sample does. Or use `TryUpdate`, which replaces the value only if it has not changed (compare-and-swap).
3. **If order matters for each vehicle** (a distance meter, GPS positions that arrive out of order), use one writer for each group (partition) of vehicles. Feed it with a `Channel<T>`, as in [Q418](#sa-m09/h-q418-locking-choices-for-20-000-seat-holds-a-second).
4. **Keep the real data somewhere durable.** Each pod's singleton sees only the requests that reach that pod. Treat it as a cache, and keep the fleet state in Redis or Cosmos DB.
5. **Add guardrails.** A review rule or analyser: no changeable, non-thread-safe collections in singleton fields. A stress test that hits the store from 32 threads. Start it with a very small size, so it grows often. A liveness probe that does not wait in the same thread pool queue as requests.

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
| `lock` around `Dictionary` | Small state, short locked sections | Waiting at busy times. Every reader waits too |
| `ConcurrentDictionary` | Many writers, keys that do not depend on each other | More memory. Updates with several steps still need care |
| `ImmutableDictionary` with swap | Mostly reads, few writes | Allocates memory on every write |
| One writer per partition | Updates in order for each key | A part to run. Extra steps add delay |

#### Follow-up question and quick answer

> **Follow-up:** Can you keep reads free of locks and lock only the writes?
>
> **Quick answer:** Not with `Dictionary`. Learn allows readers at the same time only while nothing is changing the collection, so a reader during a resize can see half-updated data. Lock both reads and writes, use `ConcurrentDictionary`, or publish unchanging copies (snapshots) that readers get with one volatile read.

> 🔗 **Go deeper:** [Probes: three questions, three consequences](#k8s-pod-lifecycle/h-probes-three-questions-three-consequences) · [Step 8: metrics and alerts that wake the right person](#services-observability/h-step-8-metrics-and-alerts-that-wake-the-right-person)

### Q418. Locking choices for 20,000 seat holds a second

> **Scenario.** A new stadium seat map service must apply 20,000 seat holds a second to shared memory per event. Compare `lock`, the .NET 9+ `System.Threading.Lock`, `SemaphoreSlim`, swapping unchangeable snapshots with `Interlocked`, and one writer per event fed by a `Channel<T>`. Which do you choose, and why?

> **The idea:** A seat hold is read, check, then write, and must never be split. What you need is one order of writes for each event.

#### Architectural answer

**1. Root cause / core challenge**

A hold is "read, check, write": is the seat free, is it already held, is the buyer under the limit? Two holds for one seat must never both succeed. So each event needs **one single order** of writes.

Doing writes one at a time is not slow. 20,000 holds a second gives each hold 1 s ÷ 20,000 = **50 µs per hold**. A check and mark in memory takes much less than that. The real risks are elsewhere:

- **Contention.** Many request threads fight for one lock.
- **Work inside the locked section.** Logging, I/O or saving while the lock is held.
- **Ownership across pods.** Two pods that each hold "the" state means seats sold twice, whichever locking tool you choose.

The five options compared:

- **`lock` (Monitor).** Cheap when nobody else wants it, and fine at medium load. Waiting threads first loop briefly (spin) and then block thread pool threads. You cannot `await` inside it.
- **`System.Threading.Lock` (.NET 9+).** Learn says the `lock` statement uses it when the type of the expression is exactly `Lock`. It says `EnterScope` or `lock` "might also have performance benefits" over `Enter`/`Exit`. A value typed as `object` silently uses `Monitor` instead. It behaves the same: tied to one thread, no `await` inside. Treat it as a better lock, not a new design.
- **`SemaphoreSlim(1,1)`.** Waits asynchronously, so threads are not blocked. Each take costs more. It is not re-entrant and has no owner, so one missed `Release` reduces capacity for ever. Use it only if the locked section must `await`, and it should not.
- **Unchanging snapshot plus `Interlocked.CompareExchange`.** Very good for the **read path**, where thousands of viewers draw the seat map without locks. As a **write path** it fails. Every hold copies or rebuilds part of a map of 60,000 seats (illustrative). When many writers compete, most compare-and-swap attempts lose and do that work again.
- **One writer per event (an actor).** A bounded `Channel<T>` with `SingleReader = true`. Learn says that this promise from the creator lets the channel work more efficiently. One loop owns plain arrays with no locks. It applies holds in batches, saves each batch, then answers the callers.

**2. Production architectural fix**

Choose **one writer per event, with unchanging snapshots for readers**:

1. **Give each event one owner, in one place only.** Send holds to the owner pod by event ID, using consistent hashing or a lease. Consistent hashing is a stable way to map IDs to pods. A lease is time-limited ownership. [Q30](#sa-m01/h-q30-sharding-a-hot-seat-inventory-entity) uses the same idea to split a busy Durable Entity. If one event is too big for one writer, split it by stand or section, with one actor each.
2. **Limit the queue.** With `FullMode = Wait`, `TryWrite` returns `false` at once when the queue is full. Then return 503 with `Retry-After` immediately, instead of making the buyer wait longer than they will accept.
3. **Save a hold before you confirm it.** Add each batch to Event Hubs or Cosmos DB, then complete the callers. Holds have a TTL, so abandoned ones expire, as in [Q205](#sa-m05/h-q205-abandoned-seat-holds-during-an-on-sale-spike).
4. **Measure.** Watch queue depth, batch size, p99 hold time and the `dotnet.monitor.lock_contentions` metric. Learn says that metric reports `Monitor.LockContentionCount`. Check whether it includes `System.Threading.Lock` on your runtime. If it does not, use the contention events in `dotnet-trace`.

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
| `lock` or `Lock` | Good if locked sections are tiny | Threads queue one behind another, blocked threads, no `await` |
| `SemaphoreSlim` | Lower | Missed releases, no owner |
| Snapshot plus CAS (compare-and-swap) | Poor for writes | Many retries at once, memory allocation |
| Channel actor | High, in batches | Routing, moving ownership after a failure, one extra network step |

Choose a plain `Lock` instead when the state is small, there is only one pod, and nothing slow happens inside the locked section.

#### Follow-up question and quick answer

> **Follow-up:** The owner pod dies in the middle of the ticket sale. What happens to the holds?
>
> **Quick answer:** The lease expires and another pod takes the event. It rebuilds the state by replaying the hold log from the last snapshot, then starts to accept writes. Callers whose batch was not saved get a timeout and retry with the same idempotency key, so a replayed hold is never applied twice.

> 🔗 **Go deeper:** [Q248. Per-account sequencing instead of wall clocks](#sa-m05/h-q248-per-account-sequencing-instead-of-wall-clocks) · [Queue-based load levelling](#services-scale/h-queue-based-load-levelling-the-restaurant-ticket-rail) · [Bulkheads: isolate the blast radius](#sd-resilience/h-bulkheads-isolate-the-blast-radius)

## Memory leaks, disposal and resource lifetime (Q419–Q425)

The garbage collector (**GC**) frees only objects that nothing refers to. These cases show what keeps objects alive by mistake.

### Q419. Unbounded static cache keyed by tracking URLs

> **Scenario.** A price comparison site caches search results in a static `ConcurrentDictionary`, keyed by the full query string. That string includes a tracking value that changes per click. Memory grows 1.5 GB a day, and pods are killed for out of memory every 30 hours. What is the root cause? How do you limit a cache in memory properly?

> **The idea:** A static field keeps everything it reaches alive. A cache with endless keys and no limit is just a growing list.

#### Architectural answer

**1. Root cause / core challenge**

This is not a cache. It is a list of every search, kept in memory:

- **A static field is a GC root** (a starting point that keeps objects alive). Everything you can reach from it lives as long as the process. The GC cannot free what the code still refers to.
- **The key is in practice new for each click.** The tracking parameter makes each request a new key. So almost no request finds its entry, and every entry is written once and never read again.
- **Nothing is ever removed (no eviction).** Nothing has a size limit or an expiry time.

The numbers fit. 1.5 GB a day × 30 ⁄ 24 ≈ 1.9 GB of growth by the time the kernel kills the pod. So the container limit is about the normal memory plus that.

In a container, Learn says the GC heap hard limit (maximum managed memory) is by default 75% of the container memory limit. So the process dies in one of two ways. It gets an `OutOfMemoryException` at the heap limit.

Or the kernel kills it (OOMKill) when heap plus native memory passes the cgroup (container) limit.

To prove it:

- `dotnet.gc.last_collection.heap.size` for gen2 (long-lived objects) rises in a straight line and never falls after full GCs.
- Take one pod out of traffic. Take two `dotnet-gcdump collect` snapshots a few hours apart. Learn warns that a collection starts a gen2 GC, which can pause a large heap. Compare them in Visual Studio. Strings and the result type grow, held by the static dictionary.
- Log a sample of keys. Then compare the number of raw keys with the number of keys after removing the tracking parameter. The ratio shows how much memory is wasted.

**2. Production architectural fix**

1. **Clean the key today.** Build it from an **allow-list** of the parameters that change the results (query, category, sort, page, filters), in a fixed order. Never use a deny-list (a list of things to remove): the next marketing campaign adds a new tracking parameter. For this reason, Learn advises against using raw outside input as cache keys. Then restart the pods one at a time.
2. **Replace the static dictionary with a limited cache.** Use a separate `MemoryCache` with `SizeLimit`, inside your own singleton class. Learn warns that a size limit on the **shared** `IMemoryCache` breaks other libraries, because then every entry must set a size. You choose the units: approximate bytes per entry, or 1 per entry for a simple count. Add an absolute expiry, because prices get old. Learn says that at the limit, a new entry is not cached. `Compact` removes expired entries first, then low priority ones, then the least recently used.
3. **Add stampede protection and sharing.** `HybridCache` (`Microsoft.Extensions.Caching.Hybrid`) runs the load method once per key on each instance. By default it rejects keys longer than 1,024 characters and values bigger than 1 MB. With Redis as L2 (the second, shared cache level), pods share results. Its L1 (the level in memory) is a `MemoryCache`, so you still need to limit that memory. Check the current docs for how to give it a size-limited one.
4. **Add guardrails.** Track the hit rate, removed entries and a cache size measure. Alert on how fast the gen2 heap grows. Load test with a random tracking parameter on every request, and check that memory stops growing.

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

- **Sizing by bytes** is only an estimate. If you count too low, the pod still grows. If you count too high, you cache less than you could. Measure real sizes from a gcdump once.
- **A short expiry** keeps prices fresh but lowers the hit rate. Choose it from how fast the supplier data changes, not from memory size.
- **A cache in each pod (L1)** stores the same popular results on every pod. A shared Redis level adds one network step and a cost. But it makes the slow start after a deployment less painful.
- **An allow-list** must be updated when the product team adds a filter. A forgotten parameter gives wrong results, so test the key builder.

#### Follow-up question and quick answer

> **Follow-up:** Why not cache through weak references and let the GC decide?
>
> **Quick answer:** A weak reference (one that does not keep the object alive) lasts only for a short time. The next collection that finds nothing else using the object removes it. On a busy server that happens every few seconds, so the hit rate falls exactly when you need the cache. Learn says the ASP.NET Core cache does not remove entries when memory is low either, so you must set the memory budget yourself.

> 🔗 **Go deeper:** [OOMKilled: what the kernel sees](#k8s-pod-lifecycle/h-oomkilled-what-the-kernel-sees) · [.NET in containers: GC settings that matter](#k8s-pod-lifecycle/h-net-in-containers-gc-settings-that-matter) · [Caching at every layer](#services-scale/h-caching-at-every-layer)

### Q420. Singleton event roots a million finished handlers

> **Scenario.** A parcel app's per-request handlers subscribe to a shared `FleetStatusChanged` event and never unsubscribe. Memory rises 200 MB an hour, and raising the event now takes 4 s, because it calls over a million handlers from old requests. What is the root cause? Which ways of subscribing are safe?

> **The idea:** Subscribing to an event gives the event's owner a reference to you. A long-lived owner keeps every subscriber alive until you unsubscribe.

#### Architectural answer

**1. Root cause / core challenge**

`fleet.FleetStatusChanged += OnChanged` stores a delegate (a pointer to a method) that points to the handler instance. It stores it inside an object that lives as long as the process. Learn's weak-event article describes exactly this: subscribing creates a strong reference from the event source to the listener.

Unless you remove the handler, the listener lives as long as the source.

When the request ends, DI calls `Dispose` on the scoped handler. **Disposing does not remove references.** The singleton can still reach the handler and everything it holds: the `DbContext`, request data and captured values. That gives the 200 MB an hour.

Raising the event is a synchronous loop over the whole list of subscribers. 4 s ÷ 1,000,000 ≈ **4 µs per dead handler**. Each one probably uses a disposed `DbContext` and throws. All of it runs on the thread that raised the event.

Subscribing also gets slower. Delegates cannot be changed. So each `+=` builds a new list of subscribers by copying every entry.

Each subscription costs O(n) (time grows with the list size), so the total grows with the square of the count. When many requests subscribe at once, the compiler's compare-exchange loop for simple events can do that copy again.

Scope validation does not catch this. It finds a singleton that takes a scoped service in its constructor. It does not find a scoped object that subscribes itself while running.

To prove it:

- In `dotnet-dump analyze`, run `dumpheap -stat -type DispatchHandler`. The count should be about the number of requests served since start-up.
- Run `gcroot` on one instance. Expect the singleton, then its `EventHandler`, then the subscriber `object[]`, then the handler. `dumpdelegate` confirms the target.
- Two `dotnet-gcdump` snapshots an hour apart show the 200 MB growth in handler objects.

**2. Production architectural fix**

1. **Reduce the damage.** Unsubscribe in `Dispose`, which DI calls at the end of the scope. Restart the pods to drop the million dead delegates.
2. **Make subscriptions disposable by design.** Replace the plain event with a hub whose `Subscribe` returns an `IDisposable`, the same contract that `IObservable<T>` uses. Tie each subscription to the request with `using`, or register on `HttpContext.RequestAborted`. Then a subscription cannot live longer than its owner unless someone writes code for that.
3. **Ask if requests should subscribe at all.** Usually the real need is "calculate the dispatch plans again when the fleet changes". That is a job for **one** long-running consumer: a `BackgroundService` that reads a `Channel<T>` where the fleet tracker writes. One subscriber, not one per request. To push changes to drivers' screens, use SignalR groups.
4. **Never run subscriber code directly inside publish.** `Publish` takes a copy of the subscriber list and puts try/catch around each call. Or it simply writes to a channel and returns. Then a slow or broken subscriber can never stop the publisher.
5. **Treat weak events as a tool for user interfaces.** `WeakEventManager` works only in WPF. A list of weak references that you write yourself still collects dead entries until something cleans it. Handlers also keep running until the GC happens to collect them. You cannot predict when, so it is the wrong choice for a server.
6. **Add guardrails.** Export the number of subscribers as a measure and alert when it grows with traffic. Add a test that runs 10,000 scopes, forces a GC and checks that a `WeakReference` to a handler is dead. Add a review rule: scoped types never `+=` on singleton events.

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

| Pattern | Why it is safe | Cost |
| --- | --- | --- |
| Unsubscribe in `Dispose` | Removal happens at a known time | Every developer must remember it |
| Disposable subscription hub | The lifetime is clear and testable | A small type of your own, or Rx (Reactive Extensions) as a dependency |
| One consumer on a `Channel<T>` | No subscribers per request at all | Asynchronous, so a running request cannot react to the change |
| Weak events | The listener can be collected | Unpredictable timing, still called until collected |

#### Follow-up question and quick answer

> **Follow-up:** Wouldn't making the handler a singleton fix the leak?
>
> **Quick answer:** It fixes the number, because there is now one subscriber. But then the handler cannot use scoped services such as the `DbContext` without keeping them for ever (captive dependencies). Let the singleton subscriber create a new DI scope for each notification with `IServiceScopeFactory`, and dispose that scope when the work is done.

> 🔗 **Go deeper:** [Q418. Locking choices for 20,000 seat holds a second](#sa-m09/h-q418-locking-choices-for-20-000-seat-holds-a-second) · [Step 8: metrics and alerts that wake the right person](#services-observability/h-step-8-metrics-and-alerts-that-wake-the-right-person)

### Q421. XmlSerializer per message leaks assemblies

> **Scenario.** A customs connection on .NET 10 creates a new `XmlSerializer` with a custom root name for every SOAP message. Memory and loaded assemblies grow for days, full clean-ups free nothing, and a heap snapshot looks normal. Why does this leak, and how do you fix it?

> **The idea:** Some leaks aren't in managed memory. `XmlSerializer` generates code, and some ways of creating it make new code every time.

#### Architectural answer

**1. Root cause / core challenge**

The leak is not on the GC heap (managed memory). That is why the snapshot looks clean.

To serialise fast, `XmlSerializer` creates a dynamic assembly (code built while the program runs), with IL (.NET intermediate code) that reads and writes the type. Learn's "Dynamically generated assemblies" note says these assemblies are reused **only** for `XmlSerializer(Type)` and `XmlSerializer(Type, String)`.

With any other constructor, including `XmlSerializer(Type, XmlRootAttribute)`, "multiple versions of the same assembly are generated and never unloaded". The .NET 10 source code confirms it. That constructor calls `GenerateTempAssembly` every time and creates a new assembly named `Microsoft.GeneratedCode`.

So every SOAP message leaves behind:

- the data and types of a new assembly, in the runtime's loader heaps (memory for loaded code);
- the JIT-compiled code (machine code) for its methods.

All of this is native memory (outside the GC). Nothing on the managed heap points to it. So a full GC has nothing to free, and a `dotnet-gcdump` snapshot, which shows only the GC heap, looks normal. There is a CPU cost too: every message pays for creating and compiling code.

To prove it:

- In `dotnet-counters monitor System.Runtime`, `dotnet.assembly.count` rises with the number of messages and never falls. `dotnet.jit.compiled_methods` rises with it, long after warm-up.
- In a `dotnet-dump`, `dumpdomain` lists thousands of `Microsoft.GeneratedCode` assemblies, and `eeheap` shows the loader heaps growing.
- Working set (memory in use) minus `dotnet.gc.last_collection.heap.size` shows the gap getting bigger every day.

**2. Production architectural fix**

1. **Reduce the damage now.** Restart the pods one at a time on a schedule, well before they reach the memory limit. A generated assembly cannot be unloaded, so only a restart gets the memory back.
2. **Cache one serializer for each shape.** Learn's own fix is to cache serializers, with a key that includes every constructor argument. `XmlSerializer` is documented as thread safe, so one instance can serve all requests. Use (type, root element name, namespace) as the key, not the `XmlRootAttribute` object, which is not compared by its values. Wrap the create method in `Lazy`, so two threads at once do not create two assemblies.
3. **Use the constructor with built-in caching where you can.** A type may always have the same root. Then put `[XmlRoot]` on the class and use `XmlSerializer(Type)`, which the runtime caches for you.
4. **Limit the number of keys.** Root names must come from a fixed list for each customs authority, never from the incoming message. If not, the cache becomes the next leak.
5. **Guardrails.**
   - Ban the constructors without caching outside this one factory class, for example with Microsoft.CodeAnalysis.BannedApiAnalyzers.
   - Alert on how fast `dotnet.assembly.count` rises after warm-up.
   - Add a long test (soak test) that sends 100,000 messages and checks that the assembly count stays flat.

```csharp
// Shape only: verify against your own types
static readonly ConcurrentDictionary<(Type, string, string), Lazy<XmlSerializer>> Cache = new();

public static XmlSerializer For(Type type, string root, string ns) =>
    Cache.GetOrAdd((type, root, ns), k => new Lazy<XmlSerializer>(() =>
        new XmlSerializer(k.Item1, new XmlRootAttribute(k.Item2) { Namespace = k.Item3 })))
    .Value;
```

**3. Key trade-offs**

- **The cache** costs one generated assembly for each shape, paid once. That is tiny compared with one per message. But the first message of each shape is slow, so warm up the known shapes at start-up.
- **Restarts** buy time but hide the growth. So keep the alert on the assembly count, even after the fix.
- **Changing to a different serialiser** (a source-generated or hand-written `XmlWriter`) avoids dynamic code completely. It is worth it only if this path is so busy that creating code still matters after caching.

#### Follow-up question and quick answer

> **Follow-up:** Why not load each generated serializer into a collectible `AssemblyLoadContext` (a load space you can unload) and unload it?
>
> **Quick answer:** You do not control where `XmlSerializer` puts its assembly. In the .NET 10 source it uses the load context of the target type. So the generated code can be collected only if your contract types are in a collectible context. That redesign is far bigger than a dictionary, and caching removes the leak at its source.

> 🔗 **Go deeper:** [OOMKilled: what the kernel sees](#k8s-pod-lifecycle/h-oomkilled-what-the-kernel-sees) · [Step 8: metrics and alerts that wake the right person](#services-observability/h-step-8-metrics-and-alerts-that-wake-the-right-person)

### Q422. Undisposed session timers pin classrooms

> **Scenario.** An online classroom service creates a `System.Threading.Timer` per class session for heartbeats and never disposes it. Ended sessions, with their audio buffers, are never freed, and pods lose about 1 GB a day. Why do timers keep objects alive, and how do you fix their lifetime?

> **The idea:** An active timer is held by the runtime, along with everything its callback refers to. Dispose it when the session ends.

#### Architectural answer

**1. Root cause / core challenge**

The runtime keeps an active timer alive from a global timer queue. That queue holds the callback delegate and its `state`, and through them everything they refer to.

Learn adds a fine point: a `Timer` object that nothing refers to *can* be collected, even while active. In .NET, the public `Timer` wraps an internal object. Its finaliser (clean-up run by the GC) removes the queue entry when the `Timer` itself is collected.

So a timer that nobody refers to cleans itself up. The bug here is a **loop of references held by a GC root**:

- the timer queue (a root) → the queue entry → the callback `session.SendHeartbeat` → the `ClassroomSession`;
- the `ClassroomSession` → its `_heartbeat` field → the `Timer`.

The session holds the timer. So the `Timer` is always reachable, its finaliser never runs, and the queue entry never goes away. Every ended session stays alive with its audio buffers. It keeps sending heartbeats for a classroom that no longer exists.

As an example, 2 MB of buffers per session, with 500 ended sessions left behind per day per pod, is 1 GB a day.

To prove it:

- `dotnet.timer.count` (the same value as `Timer.ActiveCount`) rises all day, while the number of live sessions stays flat.
- In a dump, `timerinfo` lists thousands of timers that point at `SendHeartbeat`.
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

*The session holds the timer, and the queue uses the timer to hold the session. So nothing in this loop can ever be collected.*

**2. Production architectural fix**

1. **Stop the damage.** Make `EndSession` dispose the timer, and deploy. Learn notes that callbacks can still run after `Dispose()`. Use `Dispose(WaitHandle)` before you free the buffers. Learn says it signals when all callbacks have finished. Also make the callback check a `closed` flag.
2. **Tie the timer's life to the session's life.** `ClassroomSession` implements `IAsyncDisposable`. The hub that owns the sessions disposes them when they end, when a disconnect times out and when the pod shuts down. It does this in a `finally` block, not only when all goes well.
3. **Better: remove the timer per session.** Run one shared heartbeat scheduler, a `BackgroundService` with a single `PeriodicTimer`. On each tick, it goes through a `ConcurrentDictionary` of live sessions. Ending a session is just `TryRemove`. There is no timer to forget, and the memory rule becomes "in the dictionary or gone".
4. **If a session needs its own timing,** use an async loop: `using var t = new PeriodicTimer(period)` and `while (await t.WaitForNextTickAsync(session.Ended))`. Cancelling the session's token ends the loop, and `using` disposes the timer. The lifetime is now visible in the code. `PeriodicTimer` also accepts a `TimeProvider`, so tests can make time run faster.
5. **Guardrails.**
   - Alert when `dotnet.timer.count` divided by active sessions moves above 1.
   - In CI, open and close 10,000 sessions, force a GC, and check that both counts go back to normal.

**3. Key trade-offs**

| Option | Gain | Cost |
| --- | --- | --- |
| Dispose the timer of each session | Smallest change | Every way of ending a session must remember to dispose |
| Shared scheduler | One timer, very simple lifetime | Heartbeats all go at once. A slow send must not block the tick, so send in parallel with a limit |
| `PeriodicTimer` loop | Clear, can be cancelled | One waiting `await` per session. Fine for thousands; measure for hundreds of thousands |
| Callback with a weak reference | Safe inside a library | Harder to understand. Hides the missing dispose instead of fixing it |

#### Follow-up question and quick answer

> **Follow-up:** Would `System.Timers.Timer` have avoided this?
>
> **Quick answer:** No. It uses a `System.Threading.Timer` inside, and its `Elapsed` handlers hold the session in the same way. The fix is ownership: something with a clear end must dispose the timer, or there should be no timer per session.

> 🔗 **Go deeper:** [Scaling WebSockets: the connection is state](#sd-scaling/h-scaling-websockets-the-connection-is-state) · [.NET in containers: GC settings that matter](#k8s-pod-lifecycle/h-net-in-containers-gc-settings-that-matter)

### Q423. Linked cancellation sources never disposed

> **Scenario.** A media firm's video converting API creates a linked `CancellationTokenSource` on every request and never disposes it. It links the request token and the host's stopping token. After a week, each pod holds gigabytes of callbacks. Why does this leak, and what is the fix?

> **The idea:** A linked cancellation source registers itself on its parent tokens. Only disposing it removes that registration.

#### Architectural answer

**1. Root cause / core challenge**

A linked token source (one that cancels when its parent cancels) works by subscribing to its parents. In the .NET 10 source code, `CreateLinkedTokenSource(token1, token2)` builds an internal `Linked2CancellationTokenSource`. It calls `Register` on **both** parent tokens and passes itself as the callback data.

Only its `Dispose` removes those callbacks. Nothing else does: not finishing the work, not going out of scope, not the GC.

The two parents live for very different times:

- **The request token.** Its source belongs to the request. So when the server has finished with that source, that half of the subscription can be collected with it.
- **The host's stopping token** (`IHostApplicationLifetime.ApplicationStopping`, or a `BackgroundService` stopping token). It lives as long as the process. Its callback list holds one entry for every linked source ever created. Each entry keeps the linked source alive. Through it, every callback registered on the *linked* token stays alive too: HTTP handler registrations, `Task.Delay` timers, and closures (lambdas) that hold job objects.

So each request leaves a small piece behind for ever. As an example, about 1 KB kept per request, at 1 million requests a day per pod, is about 7 GB after a week. The GC is working correctly. The memory can still be reached from a root that never dies.

To prove it:

- Take two `dotnet-gcdump` snapshots an hour apart. The counts of `Linked2CancellationTokenSource` and `CancellationTokenSource+CallbackNode` grow with the number of requests.
- `gcroot` on one of them leads back to the source of the stopping token.
- `dotnet.gc.last_collection.heap.size` for `gen2` rises in a straight line. Unlike Q421, the GC heap *does* show this leak.

**2. Production architectural fix**

1. **Fix the line.** `using var linked = CancellationTokenSource.CreateLinkedTokenSource(ct, stopping);`. Disposing removes the subscription from both parents. Release the change and restart pods to clear what has already leaked.
2. **Ask if you need the link at all.** In ASP.NET Core, when the host stops, Kestrel (the web server) stops accepting requests. It cuts off the ones still running after the shutdown timeout (30 s by default), and that cancels the request token. Linking the stopping token to request work helps only if you need to cancel *earlier* than that. Often you can pass only `HttpContext.RequestAborted`.
3. **Move long work out of the request.** A transcode (video conversion) that lasts longer than its HTTP request should be a job. The API writes to a queue, and a `BackgroundService` processes it under `stoppingToken`. Give each job one linked source with `CancelAfter(budget)`, created and disposed inside the job.
4. **Put a guardrail in the build.** Make CA2000 ("Dispose objects before losing scope") an error for `CancellationTokenSource`. Add a review rule too: if you create a source, you dispose it. If you receive a token, you never dispose it.
5. **Monitor.** Compare the gen2 heap size of each pod with the number of requests. A soak test that sends 100,000 requests and then forces a GC should leave no `Linked2CancellationTokenSource` objects.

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

- **`using` everywhere** costs almost nothing. The only trap is disposing a source while background work that uses its token is still running. Dispose only after you await that work.
- **Removing the link to the stopping token** makes the code simpler. But running requests then get the full shutdown timeout. That is fine if it is shorter than the pod's termination grace period (time allowed before the pod is killed).
- **Moving work to a queue** adds one more part. It also changes the API to "return 202, then the client checks for the result" (poll). It is the right choice when jobs often last longer than client timeouts.

#### Follow-up question and quick answer

> **Follow-up:** If linked sources that are not disposed leak, why doesn't every `new CancellationTokenSource()` leak too?
>
> **Quick answer:** A plain source subscribes to nothing, so when nothing refers to it the GC collects it. Only a source with a waiting `CancelAfter` stays alive, held by its timer, until the timer runs or the source is disposed. The leak needs a long-living parent that holds a subscription, and linking creates exactly that.

> 🔗 **Go deeper:** [Timeouts and deadlines](#services-resilience/h-timeouts-and-deadlines) · [The termination sequence: the race behind the 15-second errors](#k8s-pod-lifecycle/h-the-termination-sequence-the-race-behind-the-15-second-errors)

### Q424. Async-only writer behind a sync scope

> **Scenario.** A connected car data worker's blob writer supports only `IAsyncDisposable`, but the worker closes its per-batch DI scope with a plain `using`. This throws an error and skips the final save. About 0.2% of readings are lost at every shutdown. What went wrong? How do you close async resources safely?

> **The idea:** Some objects can only be closed asynchronously. Use `await using`, including for the scope that owns them.

#### Architectural answer

**1. Root cause / core challenge**

The DI container has two ways to dispose, and the worker chose the wrong one.

A plain `using` on an `IServiceScope` calls the scope's synchronous `Dispose`. In the .NET 10 source, that method goes through the scope's disposable objects. For any object that is not `IDisposable`, it throws `InvalidOperationException` with the message "'BufferedBlobWriter' type only implements IAsyncDisposable. Use DisposeAsync to dispose the container." The writer's `DisposeAsync`, which does its final flush (writes out the buffered data), never runs.

Why only at shutdown? This is a likely path. Confirm it in the logs:

- In normal batches, the code calls `FlushAsync` itself before the scope ends. The loop catches and logs the exception at dispose, and the team learns to ignore it as noise.
- On SIGTERM (the stop signal), the stopping token cancels the batch in the middle of a write. The code's own flush is skipped, and the code depends on disposal to flush. Disposal throws, and the last buffered data is lost: about 0.2% of the readings in a shutdown period.
- Learn's `DisposeAsync` guidance warns about exactly this. If a type implements `IAsyncDisposable` but not `IDisposable`, and the caller calls only `Dispose`, the resource leaks.

There is a second race. The generic host's `ShutdownTimeout` and Kubernetes' `terminationGracePeriodSeconds` are both 30 s by default. Even a correct flush can be cut off by SIGKILL (forced stop).

To prove it:

- Logs show the `InvalidOperationException` at every shutdown.
- For each pod, "readings accepted minus readings saved" jumps only when the pod stops.
- The loss happens at the same times as rollouts and scale-in events.

**2. Production architectural fix**

1. **Use the async way.** Write `await using var scope = scopeFactory.CreateAsyncScope();`. `AsyncServiceScope` calls the container's `DisposeAsync`, which awaits each service's `DisposeAsync`.
2. **Flush yourself, with its own time limit.** Do not depend on disposal to save the data. In a `finally` block, call `await writer.FlushAsync(flushCts.Token)`. Here `flushCts` is a *new* source with `CancelAfter(10 s)`, not the stopping token that is already cancelled.
3. **Make the writer safe with both ways of disposing.** Implement both interfaces, using Learn's pattern. `DisposeAsync` flushes. `Dispose` tries a synchronous flush with a time limit, or records the number of lost items as a metric and logs it at error level. It must never be silent.
4. **Make lost data recoverable, not only rare.** Save your position in the source (checkpoint) in Event Hubs or IoT Hub only after the blob save succeeds, as in [Q283](#sa-m06/h-q283-checkpoint-ahead-of-parallel-purchase-credits). Then readings lost to a SIGKILL are delivered again after restart. Name each blob by partition and offset range. Then a replay overwrites it instead of making a copy.
5. **Order the shutdown time limits.** Flush deadline < `HostOptions.ShutdownTimeout` < `terminationGracePeriodSeconds`, for example 10 s < 25 s < 45 s (illustrative). Stop taking new batches first.
6. **Guardrails.**
   - Record readings accepted, saved and dropped at shutdown as metrics, and compare them for each device and hour.
   - A test starts the host, writes 1,000 readings, sends SIGTERM and checks that 1,000 are saved.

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
| Sync `Dispose` that flushes | Safe with old callers | A blocking call during shutdown. Keep it limited |
| Checkpoint after save | Lost data is sent again | Duplicates after restart, so writes must be idempotent |
| Longer grace period | More time to flush | Slower rollouts and scale-in |

#### Follow-up question and quick answer

> **Follow-up:** Why not make the writer a singleton, so that the host disposes it asynchronously at shutdown?
>
> **Quick answer:** The host does dispose the root provider asynchronously, so a singleton would flush. But it would flush only at the very end and inside the same 30 s. You would also lose the save point after each batch, so a crash in the middle still loses the whole buffer. Keep your own flush and checkpoint for each batch, with disposal only as the last safety net.

> 🔗 **Go deeper:** [5. C#: probe endpoints and graceful shutdown in ASP.NET Core](#k8s-pod-lifecycle/h-5-c-probe-endpoints-and-graceful-shutdown-in-asp-net-core) · [Graceful shutdown: leaving without slamming the door](#sd-scaling/h-graceful-shutdown-leaving-without-slamming-the-door) · [Q95. Dapr orders lost on Container Apps scale-in](#sa-m02/h-q95-dapr-orders-lost-on-container-apps-scale-in)

### Q425. Card data and API keys in crash dumps

> **Scenario.** A payments company's AKS crash dumps (memory snapshots) upload automatically to shared storage for vendor support. An audit finds card network API keys and card numbers as plain text in memory. How do you reduce secrets in .NET memory, and what must change in how dumps are handled?

> **The idea:** A dump copies whatever is in memory, secrets included. Reduce what you hold, and protect dumps as sensitive data.

#### Architectural answer

**1. Root cause / core challenge**

There are two failures: what the process holds, and where its memory is copied to.

- **You cannot wipe managed strings.** Learn's `SecureString` notes say that a `String` cannot be changed, and you cannot control when it leaves memory. String memory is not pinned (fixed in place). So the GC may *copy* it when it compacts (moves objects together). Every `Substring`, JSON property, log template and header value of a PAN (card number) or an API key creates another copy. Even after collection, the bytes stay in free heap memory until something writes over them.
- **The dumps captured everything.** When `DOTNET_DbgEnableMiniDump=1`, `DOTNET_DbgMiniDumpType` is `2` (`Heap`) by default: "all memory except for mapped images". The platform then copied those dumps automatically to a shared account that a vendor can read. In practice, this is an uncontrolled copy of cardholder data and live passwords and keys.

`SecureString` is not the answer. Learn advises against it for new code and suggests "an opaque handle to credentials that are stored outside of the process".

To prove it:

- Check the pod spec for the `DOTNET_Dbg*` variables.
- Run `strings` on a sample dump and search for a card number pattern.
- Check the storage account's access logs to see who has read the dumps.

**2. Production architectural fix**

1. **Contain (this is an incident).** Stop the upload job. Move the existing dumps into a locked container, and let only the incident team in. Then delete them, following your retention and evidence rules. Change (rotate) every card scheme API key that appears in them. Follow your incident process for exposed card numbers. That includes asking your QSA (PCI assessor) a question. Do dumps that hold PANs count as stored account data, which brings the storage account under PCI DSS (card security rules)? They very likely do.
2. **Collect smaller dumps by default.** Set `DOTNET_DbgMiniDumpType=3` (`Triage`). Learn describes it as `Mini` with "personal user information, such as paths and passwords" removed. That does not clean out PANs: call stacks are still included, and a `stackalloc` buffer (memory on the stack) is still visible. Take `Heap` or `Full` dumps only when needed, with an approved emergency access (break-glass) request.
3. **Keep dumps in a locked store.** Use a separate storage account with a private endpoint and diagnostic logs. Allow access only through Entra (shared keys switched off). Use your own encryption keys (customer-managed keys). Give access only for a short time when needed, through PIM. Delete dumps automatically after a short period (14 days, illustrative).
4. **Never give raw dumps to the vendor.** Analyse them yourself and share call stacks, `dumpheap -stat` output and exception details.
5. **Keep PANs out of this service.** Replace card numbers with tokens (stand-in values) at the front door. This service handles only tokens. A small separate tokenisation service turns a token back into a card number only when sending to the card scheme. Keep keys in Key Vault Premium or Managed HSM. Do encrypt, decrypt, unwrap and sign *inside that service*, so the keys that protect other keys never enter process memory.
6. **Separate the secrets that must be in memory.** Move calls to the card scheme into a small outbound process or sidecar with dumps switched off. It gets the API key from Key Vault using managed identity. An HTTP header ends up as a string anyway. So make its life shorter and limit the damage it can cause, instead of pretending you can hide it.
7. **Where managed code must decrypt a PAN,** decrypt into a pinned buffer (`GC.AllocateArray<byte>(n, pinned: true)`), so compaction cannot copy it. Read it with `Utf8JsonReader` into spans, never into a `string`. Wipe it in `finally` with `CryptographicOperations.ZeroMemory`. When you return pooled buffers, pass `clearArray: true`.

```mermaid
flowchart LR
  P["Payments pod<br/>tokens only"] --> T["Tokenisation service<br/>no dumps"]
  T --> K["Key Vault"]
  P -- "Triage dumps only" --> S["Storage Account<br/>private, CMK, 14-day delete"]
  S --> A["Incident team via PIM"]
  A -- "stacks and stats, never raw dumps" --> V["Vendor"]
```

*PANs and keys stay in the tokenisation service, and only small cleaned files reach the vendor.*

**3. Key trade-offs**

- **Triage dumps** often cannot explain crashes related to the heap. Sometimes you will need a controlled `Heap` dump. That needs an approval process, not a default setting.
- **Key operations in a remote service** add delay and a Key Vault call for each operation, with rate limits. Keep data encryption keys cached in encrypted (wrapped) form, and unwrap them only when needed.
- **Wiping buffers** makes the risk period shorter. But it cannot remove copies made inside libraries you do not own. That is why the design (tokens and separation) matters more than careful code.

#### Follow-up question and quick answer

> **Follow-up:** Can't you just turn crash dumps off?
>
> **Quick answer:** For the tokenisation and outbound processes, yes. For the main service, Triage dumps still let you find the cause of crashes with low risk. The audit finding is about how much the default dump contains and about uncontrolled sharing, not about dumps existing.

> 🔗 **Go deeper:** [Key Vault: for the secrets that must exist](#sec-managed-identity/h-key-vault-for-the-secrets-that-must-exist) · [PCI scope reduction: don't protect card numbers you never touch](#ea-governance/h-pci-scope-reduction-don-t-protect-card-numbers-you-never-touch) · [Template 5: leaked-secret runbook](#sec-managed-identity/h-template-5-leaked-secret-runbook)

## GC modes, generations, LOH/POH and container memory limits (Q426–Q435)

The GC groups objects by age into **generations**, and keeps large ones apart. These cases cover its settings inside containers.

### Q426. Disabling DATAS sizes the GC to the node

> **Scenario.** After a .NET 10 upgrade, a shop team turned off DATAS (automatic heap sizing) for a slightly better load test score. Now each of 60 pods per 64-core node, with no CPU limits, holds 1.8 GB at 50 RPS, and nodes remove pods. Why does the GC size itself to the whole node, and what is the fix?

> **The idea:** **Server GC** sizes its work by the number of CPUs it sees. With no CPU limit, a small pod behaves as if it owns the whole node.

#### Architectural answer

**1. Root cause / core challenge**

The team switched off the one feature that sized the heap to fit the app. Then they gave the GC nothing else to size it from.

- **Server GC grows with the number of CPUs, not with the load.** Server GC is the default for ASP.NET Core apps. Learn says Server GC gives each logical CPU its own heap and its own GC thread. It sets the allocation budget (how much can be allocated before the next GC) "based on throughput, not application size". With no CPU limit and no affinity (no fixed list of cores), the process may use all 64 cores. So each pod gets 64 heaps, each with its own gen0 (new objects) budget. That is why 50 RPS needs 1.8 GB.
- **DATAS was the brake.** DATAS is a GC feature that sizes the heap to the app. It has been on by default since .NET 9, but only for Server GC. It starts with one heap, and adds heaps only when the cost of GC requires it. It limits the gen0 budget based on the size of long-lived data. Many teams first meet it when they move from .NET 8 to .NET 10. So the plan of 60 pods per node was probably made with pods sized by DATAS.
- **The node sums do not work.** 60 × 1.8 GB = 108 GB, before the operating system and system pods. On top of that there are 60 × 64 = 3,840 heaps, each with a GC thread and a background GC thread, on 64 cores. When the node is short of memory, the kubelet (the node's agent) first evicts (removes) the pods that use the most above their requests. These pods have low requests, so they go first.
- **The gain in the load test was small.** In Learn's benchmarks, DATAS cost 2–3% of peak RPS and gave over 80% less working set.

To prove it:

- Log `GC.GetConfigurationVariables()` at start-up. Expect a heap count of 64 and no hard limit.
- Compare `dotnet.gc.last_collection.memory.committed_size` (memory the GC has taken from the system) with the pod's memory request.
- Compare kubelet eviction events with `container_memory_working_set_bytes`.

**2. Production architectural fix**

1. **Turn DATAS back on.** Remove `DOTNET_GCDynamicAdaptationMode=0`, or `System.GC.DynamicAdaptationMode` in the runtime config. This is only a config change, so try it first on one node pool (canary).
2. **Give every pod a memory contract.** Set the memory request to the measured normal working set plus some spare. Set the limit equal to the request. In a container with a memory limit, the default heap hard limit is 75% of that limit. So the GC finally knows how much room it has. A memory request equal to the limit also means the pod is not among the first to be evicted.
3. **Limit the CPUs the runtime can see.** Choose one way:
   - Set a CPU limit (`Environment.ProcessorCount` becomes the limit rounded up). Watch CFS throttling (the kernel pausing the pod) ([Q51](#sa-m02/h-q51-payment-p99-spikes-on-a-shared-pool)).
   - Keep no CPU limit and let DATAS choose the number of heaps.
   - If you must stay on classic Server GC, set `GCHeapCount` together with `GCNoAffinitize=true`. With affinity on, every pod ties its GC threads to processors 0 to n-1, so 60 pods crowd onto the same cores. Setting `GCHeapCount` also turns off DATAS.
4. **Fix the benchmark.** Run the load test again at production density: 60 pods on one node. Measure p99 and memory per pod, not peak RPS from one pod on an empty node.
5. **Add guardrails.** Reject Deployments that have no memory requests and limits. Log the GC mode and heap count at start-up. Alert when GC committed memory goes above the request.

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
| DATAS on, no CPU limit | Heap follows the live data; no throttling | A few per cent less peak throughput; the heap count rises step by step in bursts |
| CPU limit | Limits heaps, threads and the thread pool | CFS throttling at the limit |
| `GCHeapCount` with no affinity | Classic Server GC that you can predict | DATAS off; the tuning is your job |
| Workstation GC | Smallest memory use; Learn suggests it for hundreds of instances | One heap; slower GCs on big heaps |

#### Follow-up question and quick answer

> **Follow-up:** Why not keep DATAS off and just set `GCHeapHardLimit` to 1 GB?
>
> **Quick answer:** The limit caps the committed memory, but each pod still runs 64 heaps and about 128 GC threads. As the heap gets close to the limit, the GC works harder and harder. You swap evictions for CPU spent on GC and possible out-of-memory errors. The number of heaps is the real control, and DATAS sets it for you.

> 🔗 **Go deeper:** [.NET in containers: GC settings that matter](#k8s-pod-lifecycle/h-net-in-containers-gc-settings-that-matter) · [Requests and limits: the reservation and the bouncer](#k8s-pod-lifecycle/h-requests-and-limits-the-reservation-and-the-bouncer) · [CFS throttling: why a CPU limit hurts when the node is idle](#k8s-pod-lifecycle/h-cfs-throttling-why-a-cpu-limit-hurts-when-the-node-is-idle)

### Q427. DATAS versus Server GC for burst latency

> **Scenario.** A sports live score service moved to .NET 10. Memory fell 60%, but p99 during bursts rose from 8 ms to 14 ms. The SRE lead wants DATAS turned off everywhere. What does DATAS give up, and how do you choose DATAS, classic Server GC or Workstation GC for each service?

> **The idea:** **DATAS** adjusts the heap size to the app. It gives up a little speed to use much less memory, so choose per service.

#### Architectural answer

**1. Root cause / core challenge**

DATAS is doing what it was designed to do. It gives up a small, limited amount of throughput to get a heap sized for the app. The live scores service hits the two moments where you can see that exchange.

- **A fixed target for GC cost.** By default, DATAS aims for a Throughput Cost Percentage (TCP, the share of time lost to GC) of 2%. TCP counts GC pauses plus the time that allocations wait. To keep the heap close to the size of long-lived data, it uses smaller gen0 budgets. So Learn's benchmarks show far more gen0 and gen1 GCs.
- **Slow growth during bursts.** Learn says DATAS starts with one heap. When load changes from light to heavy, it "takes a few GCs" before the heap count rises. The threads that allocate memory wait during that time. A goal turns a quiet service into a busy one within a second. That is exactly the case where the burst p99 grows from 8 ms to 14 ms, while the normal p50 does not move.
- **The gain is real.** 60% less memory across all services means fewer nodes. Turning DATAS off everywhere loses that only to fix the p99 of one service.

To prove that the extra 6 ms is GC:

- Record a `dotnet-trace` with GC events during a burst. Compare pause times and heap count changes with the slow requests.
- Watch `dotnet.gc.collections` (gen0) and how fast `dotnet.gc.pause.time` rises in bursts, compared with quiet times.
- Turn DATAS off on one test pod (canary). If its burst p99 does not recover, the cause is something else, for example the thread pool adding threads.

**2. Production architectural fix**

1. **Decide per service, using the SLO.** If 14 ms is still inside the latency target of the live scores service, keep DATAS and keep the memory saving.
2. **Tune DATAS before you give it up.**
   - Lower `GCDTargetTCP`, for example to 1. DATAS then accepts less GC cost and grows sooner. The GC team suggests this for apps that care about throughput.
   - In .NET 10, `GCDGen0GrowthPercent` and `GCDGen0GrowthMinFactor` raise the maximum gen0 budget, so you get fewer GCs in each burst.
   - Measure the burst p99 and the memory again after each change.
3. **Use classic Server GC only where it is worth its memory.** That means services where latency is critical, with many bursts and their own spare capacity. Set `GCDynamicAdaptationMode=0`, a memory limit (so the 75% default hard limit applies) and a limited heap count, as in [Q426](#sa-m09/h-q426-disabling-datas-sizes-the-gc-to-the-node).
4. **Use Workstation GC for small replicas.** It suits services with about one vCPU, or with many replicas and low allocation rates. Learn notes that the runtime always uses Workstation GC on a machine with one logical CPU.
5. **Make the choice a written, tested setting.** Record the GC mode of each service in its deployment manifest. In CI, run a load test with bursts, not a steady rate. Block the release on burst p99 and memory per replica.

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

*Try tuning before you switch DATAS off, and keep DATAS as the default for all services.*

**3. Key trade-offs**

- **DATAS, tuned:** keeps most of the memory saving, but a lower TCP means a bigger heap. Measure the result; do not assume it.
- **Classic Server GC:** the fastest under long bursts, but its heap grows with the number of cores. Without limits it repeats Q426.
- **Workstation GC:** the smallest and simplest. With a single GC thread, large heaps pause longer.
- **A different mode per service:** causes settings to drift apart. Keep one default (DATAS) and a short, reviewed list of exceptions.

#### Follow-up question and quick answer

> **Follow-up:** Match starts (kick-offs) are planned in advance. Can you avoid the slow growth without turning DATAS off?
>
> **Quick answer:** Yes. Add replicas on a schedule before kick-off, so each pod gets a smaller share of the burst. Keep the tuned TCP, so DATAS adds heaps sooner. Learn documents no setting that fixes a minimum heap count for DATAS, so adding replicas early is the reliable way.

> 🔗 **Go deeper:** [.NET in containers: GC settings that matter](#k8s-pod-lifecycle/h-net-in-containers-gc-settings-that-matter) · [SLIs, SLOs, SLAs and error budgets](#services-scale/h-slis-slos-slas-and-error-budgets) · [Overprovisioning: keeping staff in the back room](#k8s-autoscaling/h-overprovisioning-keeping-staff-in-the-back-room)

### Q428. OOMKilled with a small managed heap

> **Scenario.** A document converting service on AKS is killed for out of memory at a 4 GiB limit, but its managed heap never passes 2.2 GB. It uses a native PDF library and runs 300 threads. Why does the GC's hard limit not protect you? How do you plan managed, native and stack memory in a container?

> **The idea:** The GC limit covers only memory the GC manages. The container counts everything, including native libraries and thread stacks.

#### Architectural answer

**1. Root cause / core challenge**

The kernel and the GC count different things.

- **The GC limit covers only the GC.** Learn defines the heap hard limit as the maximum committed memory for "the GC heap and GC bookkeeping". In a container with no setting of your own, it is 75% of the limit by default, here 3 GiB. The managed heap of 2.2 GB is well inside it, so the GC sees no problem.
- **The kernel counts everything.** The cgroup (the container's resource limit) counts the whole process. That includes native memory from the PDF library, thread stacks, JIT-compiled code, the runtime's own data and memory-mapped files. A 4 GiB limit is about 4.29 GB. With 2.2 GB managed, about 2.1 GB is left, and the native side used more than that.
- **Thread stacks.** Learn says the default stack for .NET threads on Linux is 8 MB. Memory pages are used only when touched, so 300 threads do not cost 2.4 GB at the start. But a PDF renderer that calls itself many levels deep on complex documents touches far more than a web request does.
- **Native memory grows with the number of jobs running together.** 300 threads suggests that 300 conversions can run at the same time. Native memory per conversion × jobs running together is the real curve, and nothing limits it. glibc (the Linux C library) can also keep memory areas (arenas) for each thread that hold on to freed memory.

To prove it:

- Compare `dotnet.process.memory.working_set` with `dotnet.gc.last_collection.memory.committed_size`. The gap is memory outside the GC, and it should rise with the number of active conversions.
- `dotnet-gcdump` will show nothing wrong, because it sees only managed objects.
- In the pod, read `/proc/<pid>/smaps_rollup` or run `pmap` to see the native memory areas with no file behind them.
- Chart the number of conversions in progress against the gap.

**2. Production architectural fix**

1. **Limit the parallel work now.** Put conversions behind a bounded `Channel<T>` or a `SemaphoreSlim` of N per pod. Work out N from the native peak you measured for one document. Use N = (limit − managed cap − stacks − runtime overhead − headroom) ÷ native peak per job. Headroom means spare room. Reject or queue the rest. Replace the 300 blocking threads with N workers.
2. **Make a clear memory budget.** Write it down and enforce each line:
   - **Managed:** set `System.GC.HeapHardLimitPercent` (for example 40%). The GC then stays inside its share and collects before it takes room from native memory.
   - **Stacks:** in .NET 10, `System.Threading.DefaultStackSize` sets the stack size for threads that the runtime creates. Threads created by the native library keep their own size.
   - **Native:** N × the measured peak per job.
   - **Headroom:** 10–15% (illustrative) for the runtime, JIT code and sudden peaks.
3. **Free native memory on time.** Dispose every library handle in `using` blocks. Never leave it to finalisers. If small managed objects hold large native buffers, call `GC.AddMemoryPressure`, so the GC knows their real cost.
4. **Separate the native library.** Run conversions in a separate worker Deployment that reads from Service Bus. A native leak or a bad document then kills (OOMKills) only a worker. The message is retried, and the API stays up. If the library leaks slowly, restart workers after a set number of jobs. Think about `MALLOC_ARENA_MAX` if arenas grow too big, and load test before you depend on it.
5. **Add guardrails.** Alert on working set minus GC committed memory. Run a load test at the full N with the worst documents. Set the memory request equal to the limit.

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

- **A limit on parallel work** lowers the peak throughput of each pod. Instead, add pods based on queue depth (KEDA). This costs more pods but keeps each one predictable.
- **A lower GC limit** means GCs run more often when the managed side is busy. Measure the `% time in GC`.
- **Smaller stacks** risk a stack overflow on documents with very deep structure, which kills the process. Test with the worst documents you have.
- **A separate worker process** adds a queue, a deployment and the cost of serialising data. It is worth it whenever native code can bring the process down.

#### Follow-up question and quick answer

> **Follow-up:** Why not just raise the limit to 8 GiB?
>
> **Quick answer:** With no limit on parallel work, native memory grows with load. So a bigger limit only moves the point of failure, and a slow native leak still reaches it. Raise the limit only after N is limited and the budget is measured. Then you can calculate the right size instead of hoping.

> 🔗 **Go deeper:** [OOMKilled: what the kernel sees](#k8s-pod-lifecycle/h-oomkilled-what-the-kernel-sees) · [.NET in containers: GC settings that matter](#k8s-pod-lifecycle/h-net-in-containers-gc-settings-that-matter) · [Flex concurrency versus instance memory](#sa-m01/h-q18-flex-concurrency-versus-instance-memory-for-images)

### Q429. Keeping a 3 GB catalogue in process

> **Scenario.** An online learning platform wants its 3 GB course list cached in memory on 4 GiB Container Apps copies. This would avoid paying for Azure Managed Redis. A trial shows repeated full clean-ups (Gen2) and 70% lower speed long before any crash. Do you keep it in memory, make it smaller or move it out?

> **The idea:** A large cache takes room from everything else in the heap. When the heap is nearly full, the GC runs constantly.

#### Architectural answer

**1. Root cause / core challenge**

The cache does not only use the heap; it fills the whole heap.

- **It fills everything the GC is allowed to use.** In a container, the default heap hard limit is 75% of the memory limit: 0.75 × 4 GiB = 3 GiB. The catalogue alone takes about all of that. The short-lived objects of every request must fit in what is left. So the GC keeps running out of room.
- **High memory load makes the GC aggressive.** Learn says that when memory load reaches 90% (the default `GCHighMemPercent`), the GC does full, compacting GCs more aggressively. In a container, "physical memory" means the container limit. A 3 GB cache plus the runtime's own memory stays near that line all the time.
- **A full GC takes time in line with the amount of live data.** Each gen2 collection must visit the whole 3 GB of connected objects (object graph). That is millions of objects and references. Gen2 collections run one after another and use the CPU that should serve requests. That is the 70% loss in throughput, long before any out-of-memory error.
- **A refresh doubles it.** Rebuilding the catalogue needs the old and new copies together for a short time: about 6 GB in a 4 GiB space.
- **You pay for the memory N times.** Every replica keeps its own 3 GB copy. So ten replicas pay for 30 GB to cache one catalogue.

To prove it:

- Watch `dotnet.gc.collections` for gen2.
- Compare `dotnet.gc.last_collection.heap.size` for gen2 with the hard limit.
- Read the reasons that started each GC in a `dotnet-trace` GC recording.
- Check that throughput recovers when the cache is switched off.

**2. Production architectural fix**

**Make it smaller, then move it out, then keep a small set of popular items in the process.**

1. **Measure what the 3 GB really is.** Often it is extra cost of objects: strings, lists and links between objects. The serialised catalogue may be only a part of that size. Store data with no references inside (arrays of structs, or one serialised `byte[]` block for each course), so the GC has less to follow. The LOH guide notes that arrays without references do not need to be followed. Use frozen or read-only collections for lookups.
2. **Put the full catalogue in Azure Managed Redis as L2 (second cache level), behind HybridCache.** HybridCache gives you an L1 cache inside the process and an L2 cache outside it. It also gives stampede protection: one load call per key on each instance. Note two limits. `MaximumPayloadBytes` is 1 MB by default, so cache each course or page, not the whole catalogue. And removing an entry does not reach the L1 of other servers, so keep `LocalCacheExpiration` short.
3. **Size L1 for the popular items.** If 5% of courses get most of the traffic (measure it), L1 holds perhaps 150 MB (illustrative), which the GC handles easily. Mark cached types `sealed` with `[ImmutableObject(true)]`. HybridCache can then reuse the objects instead of deserialising on every hit.
4. **Serve what you can from the edge.** Catalogue pages change rarely. You can cache ready pages or JSON at Azure Front Door, which takes load off every layer.
5. **Add guardrails.** A budget test in CI: check the gen2 rate and `% time in GC` under load. Alert when the gen2 heap goes above 40% of the container limit (illustrative).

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
| In the process, 3 GB | No network call | The GC never rests, N copies, unsafe refresh |
| Bigger replicas (Dedicated profile) | Quick relief | Pays N × 3 GB; gen2 still visits 3 GB |
| Smaller L1 plus Managed Redis L2 | One shared copy, calm GC | Cost of the Redis tier, a network call for each L1 miss, serialisation |
| Off-heap or memory-mapped file | The GC does not scan it | Your own code, harder updates |

The cost argument compares replica memory × N with one Redis instance that has a copy for high availability. Redis wins as soon as N is more than a few.

#### Follow-up question and quick answer

> **Follow-up:** A course page needs 40 catalogue lookups. Won't Redis make it slower?
>
> **Quick answer:** Forty network calls one after another is a data design problem. Cache the whole built page, or all the course data together, as one entry, and let L1 keep the popular ones. For the rest, read many keys in one call (multi-get). One L2 network call per page costs far less than losing 70% of your throughput to gen2.

> 🔗 **Go deeper:** [Code: caching with Azure Managed Redis](#services-data/h-code-caching-with-azure-managed-redis) · [Caching at every layer](#services-scale/h-caching-at-every-layer) · [.NET in containers: GC settings that matter](#k8s-pod-lifecycle/h-net-in-containers-gc-settings-that-matter)

### Q430. LOH churn from buffered photo uploads

> **Scenario.** A UK property website's photo upload API reads each 2–20 MB upload into a new `byte[]`. At weekend peaks, Gen2 clean-ups run every few seconds, most memory is scattered free space, and p99 reaches 3 s. What is happening in the large object heap, and how do you redesign buffering?

> **The idea:** Large objects go on the **large object heap**, which is costly to clean. Creating a new one per upload produces the worst kind of garbage.

#### Architectural answer

**1. Root cause / core challenge**

Every upload creates several large objects that live a short time. The LOH (large object heap) is the most expensive place to put that garbage.

- **Every buffer is a large object.** Objects of 85,000 bytes or more go on the LOH. Every 2–20 MB buffer is that large. Suppose the code first copies the request into a `MemoryStream` and then calls `ToArray()`. The stream grows by doubling. So one upload can create several large arrays, plus the final copy.
- **LOH allocations start gen2 GCs.** Learn says the LOH is collected only together with gen2. When LOH allocations go over the LOH budget, a gen2 GC runs, even though gen2 itself hardly changed. In a trace, these GCs show the start reason `AllocLarge`.
- **Sweeping leaves gaps.** By default, the GC does not move LOH objects together (compact). It only notes the free spaces in a list (sweeping). Mixed sizes of 2–20 MB leave holes that the next 18 MB request cannot use. So the heap grows, and most of it is free space (fragmentation).
- **Clearing memory costs time too.** The runtime fills every new object with zeros. Learn estimates about 16 ms to clear one 16 MB object on a 2 GHz machine, before any GC.

The p99 of 3 s comes from requests that wait behind one gen2 pause after another, plus the copying and clearing.

To prove it:

- Watch `dotnet.gc.last_collection.heap.fragmentation.size` and `heap.size` for `gc.heap.generation=loh`, and the gen2 rate.
- Record `dotnet-trace` GC events. Confirm that the start reason is AllocLarge and that few LOH objects survive.
- Use the allocation call stacks to point to the upload handler.

**2. Production architectural fix**

1. **Stop holding whole files in the API.** The lasting fix is the Valet Key pattern from [Q159](#sa-m04/h-q159-slow-mobile-uploads-time-out-at-the-edge). The API gives out a short-lived user delegation SAS (a temporary access link) that can only create and write one blob. The browser then uploads straight to Blob Storage. The photo bytes never enter the .NET heap.
2. **If the API must pass the file through, stream it.** Turn off form model binding. Read the multipart sections with `MultipartReader`, and pass each section's stream to `BlobClient.UploadAsync` with limited transfer options. Learn's upload guide warns that buffered `IFormFile` uploads are written to disk above 64 KB. It also says a single `MemoryStream` is not suitable for files over 50 MB. Check with a GC trace that the SDK's chunk buffers do not become new LOH arrays.
3. **Pool (reuse) the memory you must hold.** A worker started by a new blob does the thumbnails and EXIF (photo data) later. It needs the bytes in memory. There, use `RecyclableMemoryStream`, which reuses blocks to avoid LOH allocations (treat `ToArray()` as a bug). Or use an `ArrayPool<byte>` sized for the largest photo. Limit how many photos one worker processes at the same time.
4. **Compact once, after the fix.** Set `GCSettings.LargeObjectHeapCompactionMode = CompactOnce` at a quiet time to get back the holes left behind. Don't run it on a schedule: a full blocking compaction of a large LOH is a pause in itself.
5. **Add guardrails.** Alert on the share of free space in the LOH and on gen2 GCs per minute. Add a code review rule against `ToArray()` and new `new byte[]` in request code. Run a weekend peak load test with real photo sizes.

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

*After the fix, the API handles only a SAS, and a worker with a limit processes the images.*

**3. Key trade-offs**

- **Valet Key** means you check the file after the upload, not before. You need a holding (quarantine) container, a malware scan and size checks on `BlobCreated` before a photo goes live.
- **Streaming through the API** keeps one security boundary, but the data still passes through the API. Its bandwidth use and connection time still grow with photo size.
- **Pools** keep memory even when idle. A rented buffer that is returned twice, or used after return, damages data. Wrap rent and return in helpers that work with `using`.
- **`GCConserveMemory` (1–9)** makes the GC compact the LOH automatically when there is too much free space in it. That helps as a safety net, but it costs more GCs and does not stop the constant allocation.

#### Follow-up question and quick answer

> **Follow-up:** Why not raise `GCLOHThreshold` above 20 MB, so that the buffers stay in gen0?
>
> **Quick answer:** Then 20 MB arrays use up the gen0 budget in a few requests. So you swap gen2 GCs for a flood of gen0 and gen1 GCs. Any buffer that survives a GC is copied during compaction. The cost of zeroing stays the same, and the runtime may limit the value anyway. Raising the limit only moves the problem; only streaming or pooling removes it.

> 🔗 **Go deeper:** [.NET in containers: GC settings that matter](#k8s-pod-lifecycle/h-net-in-containers-gc-settings-that-matter) · [Slow mobile uploads time out at the edge](#sa-m04/h-q159-slow-mobile-uploads-time-out-at-the-edge)

### Q431. Mid-life crisis objects in an ad bidder

> **Scenario.** An online ad bidding system keeps each auction's state for 60 seconds. The objects survive into Gen2 (the oldest group), and full blocking clean-ups every 90 seconds add 250 ms pauses. These miss the 100 ms bid limit. What GC pattern is this? How do you change object lifetimes to fix it?

> **The idea:** The GC expects objects to die young or live very long. Objects that die just after reaching the oldest generation are the costly case.

#### Architectural answer

**1. Root cause / core challenge**

This is the **mid-life crisis** pattern. The generational GC expects that objects die young or live for ever. Auction state does neither. It survives enough Gen0 and Gen1 collections to be moved up (promoted) to Gen2, and then it dies. Only a Gen2 GC, which is a full collection, can free it.

Three costs add up:

- **Every young (Gen0 or Gen1) GC copies the auction state.** GC work grows roughly in line with the memory that survives. So Gen0 and Gen1 pauses get longer too.
- **Gen2 fills with short-lived garbage.** Illustrative: 20,000 auctions a second × 60 s × 2 KB means about 2.4 GB of Gen2 is replaced every minute. The Gen2 budget runs out about every 90 seconds.
- **Background GC cannot fix it.** It marks Gen2 while the app runs, but it only sweeps (does not move objects). So dead auction state leaves holes. When there is enough free space between objects (fragmentation), the GC chooses a full, blocking, compacting collection. That is your 250 ms stop.

To prove it:

- Run `dotnet-trace collect --profile gc-collect` (low cost). In PerfView's GCStats, look for Gen2 GCs marked as blocking, not background. Check for high Gen1 survival rates, and the MB promoted on each Gen1 GC.
- In the .NET 9+ runtime metrics, compare `dotnet.gc.collections` for `gen2` with `dotnet.gc.last_collection.heap.fragmentation.size` for `gen2`. The fragmentation should rise between full GCs.
- Put `dotnet.gc.pause.time` next to bid timeouts per minute on a chart. The two peaks should match.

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

*The objects live too long for cheap Gen0 collection, and not long enough to stay in Gen2.*

**2. Production architectural fix**

1. **Reduce the damage tonight.** Check that background GC (`System.GC.Concurrent`, on by default) is still on. Set `GCSettings.LatencyMode = GCLatencyMode.SustainedLowLatency`. Learn says it holds back foreground (blocking) Gen2 GCs. But it does not compact, so the heap grows and fragments. A low memory warning still forces a blocking Gen2. Give the pods spare memory, and treat this as a short-term patch.
2. **Split the state by how long it lives.** The bid decision needs a few fields for a few milliseconds. The 60-second record exists only for win notices and billing. Keep request objects only for the request, so they die in Gen0.
3. **Make the 60-second record a fixed store that you overwrite.** Use a ring of 60 one-second buckets. Each bucket is an array of structs, created in advance, with no reference fields. Add a `Dictionary<ulong,int>` index with its size set in advance, which you clear and never create again. The arrays stay in Gen2 for ever and are overwritten in place, so no new objects are promoted. Replace string IDs with 64-bit hashes or integers looked up from a dictionary.
4. **Or move the record out of the process.** A win notice lookup may be able to accept a network call. If so, write the record to Azure Managed Redis with a 60-second TTL.
5. **Add guardrails.** Alert on any blocking Gen2. In CI, run a long test at production allocation rates, and fail the build if the p99 pause time gets worse.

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

- **SustainedLowLatency** is quick to turn on, but costs memory and builds up fragmentation. It hides the pattern and does not remove it.
- **A ring of structs** removes the GC cost. But it has a fixed size (drop and count the overflow) and needs careful thread safety. It is also harder to read than one class per auction.
- **Object pooling** suits state that must stay as classes. Pooled objects live in Gen2 permanently. But if you forget to reset one, data from one auction leaks into the next.
- **An external store** takes the data off the heap completely. But it adds delay, cost and one more dependency to the win notice path.

#### Follow-up question and quick answer

> **Follow-up:** Would more GC heaps, or turning DATAS off, make the 250 ms go away?
>
> **Quick answer:** No. More heaps do the mark and compact work in parallel. But the work still grows with the data that survives, and this pattern keeps creating survivors. Change the lifetimes so that objects either die in Gen0 or live for ever, and only then tune.

> 🔗 **Go deeper:** [Avoiding garbage-collection pauses in .NET](#fin-matching-engine/h-5-avoiding-garbage-collection-pauses-in-net) · [.NET in containers: GC settings that matter](#k8s-pod-lifecycle/h-net-in-containers-gc-settings-that-matter)

### Q432. Pinned receive buffers fragmenting Gen0

> **Scenario.** A telecom gateway gives each connection a pinned (cannot be moved) receive buffer for long socket reads. After connections double, Gen0 cannot compact around them, clean-ups triple and memory breaks into pieces. How do pinned objects cause this? How do the pinned object heap and reused buffers fix it?

> **The idea:** A **pinned** object can't be moved, so the GC can't close up the space around it. Keep pinned buffers in their own area and reuse them.

#### Architectural answer

**1. Root cause / core challenge**

Each connection creates a normal `byte[]` on the small object heap and pins it (tells the GC not to move it). The pin comes from a pinned `GCHandle` or from a read that is still waiting (overlapped read).

It lasts as long as the connection, which can be hours. The GC cannot move a pinned object. When it compacts Gen0, it must leave every pinned object where it is.

The dead space in front of each one becomes a free gap.

The memory guide by the GC architect explains what happens next. The GC **demotes** pinned objects (keeps them in Gen0), so that new allocations can reuse the gaps between them. But it cannot demote without limit, because every pin left in Gen0 must be checked again on every Gen0 GC. With thousands of long-lived pins spread among short-lived objects:

- Gen0 becomes mostly free gaps (fragmentation). New objects are squeezed into gaps, each GC frees less space in one piece, and the budget runs out sooner. So the number of GCs triples.
- Pins that are promoted take their fragmentation into Gen1 and Gen2.
- Doubling the connections doubled the pins and spread them more. So the cost grew faster than the load.

To prove it:

- Run `dotnet-dump analyze`, then `gchandles`. Look at the number of Pinned and AsyncPinned handles. Then run `dumpheap -stat` and check the size of `Free`.
- Watch `dotnet.gc.last_collection.heap.fragmentation.size` for `gen0` and `gen1`, and the Gen0 rate in `dotnet.gc.collections`.
- PerfView GCStats from a `gc-collect` trace shows Gen0 fragmentation for each GC. Its Pinned Stacks view, from a trace with the `gchandle` keyword, shows who pins and for how long.

**2. Production architectural fix**

1. **Move the pins off the heap that gets compacted.** Learn says `GC.AllocateArray<T>(length, pinned: true)` creates the array on the **pinned object heap** (POH), which arrived in .NET 5. POH objects never move, need no `GCHandle`, and are collected with Gen2. In .NET 7 and earlier, `T` must not contain references. `byte` is fine on any version.
2. **Pool, and pin in batches.** The memory guide's rule is "pin early, pin in batches". One POH allocation per connection still creates and frees memory on the POH all the time. Instead, create large blocks (slabs) at start-up, cut them into fixed-size pieces, and rent one piece for each read. Kestrel already does this: its `PinnedBlockMemoryPool` creates blocks with `GC.AllocateUninitializedArray<byte>(..., pinned: true)`.
3. **Use the framework's I/O tools.** Rebuild the read loop on System.IO.Pipelines, and give the `Pipe` a `MemoryPool<byte>` built on POH blocks. If you can run on Kestrel's connection middleware, you get its pool for free.
4. **Don't keep a buffer while a connection is idle.** Rent the piece when data arrives, and return it after reading the data. Where your network library supports it, a zero-byte read lets an idle connection wait without holding a buffer. This is shape only — check the current docs for your socket API.
5. **Stop it coming back.** In code review, ban `GCHandle.Alloc(..., GCHandleType.Pinned)` outside the pool. In long tests, alert on Gen0 fragmentation, POH size (`dotnet.gc.last_collection.heap.size` with `poh`) and the number of pinned handles.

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
| POH per connection | Gen0 compacts again | The POH still changes all the time, and frees only at Gen2 |
| POH slab pool | Few pins, none spread around | Memory sized for the peak; a pool that never shrinks needs a way to remove blocks |
| Pipelines or Kestrel transport | Pooling, backpressure, less code of your own | Rewrite of the read loop |
| Rent when data arrives | Idle connections use no buffer | More rent and return calls, and a risk of using a buffer after returning it |

POH memory is not compacted. If the pool grows during a flood of reconnections and you never remove blocks, the extra memory stays. Count rents and returns, and remove extra slabs slowly, as Kestrel's pool does.

#### Follow-up question and quick answer

> **Follow-up:** Why not pin only while each read runs, with `Memory<byte>.Pin()`?
>
> **Quick answer:** Short pins in Gen0 are cheap, and the POH design note says to leave very short-lived pins there. But on a signalling link, a read can wait for minutes, so a pin "per read" is really a long-lived pin. Long-lived buffers belong on the POH, rented from a pool.

> 🔗 **Go deeper:** [Q431. Mid-life crisis objects in an ad bidder](#sa-m09/h-q431-mid-life-crisis-objects-in-an-ad-bidder) · [.NET in containers: GC settings that matter](#k8s-pod-lifecycle/h-net-in-containers-gc-settings-that-matter)

### Q433. A blocked finaliser behind a native driver

> **Scenario.** A factory gateway wraps a vendor's native driver in classes with finalisers (last clean-up code). One finaliser waits on a lock held by a stuck device thread. Memory rises 300 MB an hour and Gen2 clean-ups free almost nothing. What is the root cause? How do you redesign clean-up with `SafeHandle` and `IDisposable`?

> **The idea:** **Finalisers** run one after another on one thread. If one blocks, all the others wait and their memory isn't freed.

#### Architectural answer

**1. Root cause / core challenge**

A finaliser is clean-up code that the GC runs for a dead object. In CoreCLR (the .NET runtime), finalisers run one after another on one special finaliser thread. Learn states the failure clearly: if one finaliser blocks for ever, for example on a lock it can never get, other finalisers might never run.

The chain of events:

1. A device thread takes the driver's internal lock and hangs on device I/O.
2. A wrapper's finaliser calls the driver's close function, which waits for that lock. The finaliser thread is now stuck for ever.
3. Every later GC finds more dead wrappers that have finalisers. To run their finalisers, it must keep them alive. So it **promotes** them, with everything they refer to, into the "ready for finalization" queue.
4. The queue never empties. Gen2 GCs see that memory as reachable from the finaliser queue and free almost nothing. The native memory behind the handles is never freed. That gives 300 MB an hour.

The design faults: clean-up code lives in finalisers, and it can block.

To prove it, take two `dotnet-dump collect` dumps an hour apart and run:

- `finalizequeue`. "Ready for finalization" is normally near 0. Here it is large and growing.
- `clrthreads`, to find the finaliser thread, then `setthread` and `clrstack`. It is stopped in your wrapper's `Finalize`, inside the driver call.
- `syncblk`, if it waits on a managed lock (monitor), to show which thread owns it. For a native lock, read the native stack with lldb or WinDbg, because `dotnet-dump` shows no native frames.
- In metrics, the working set grows faster than `dotnet.gc.last_collection.heap.size`. That gap is native memory.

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

1. **Stop the damage.** Add a health check for the finaliser thread. A marker object (sentinel) has a finaliser that writes the current time and registers itself again. If that time does not change across several GCs, the liveness check fails. The pod then restarts before it reaches its memory limit (shape only).
2. **Wrap every native handle in a `SafeHandle`** (a .NET class that closes a handle safely). Learn recommends this instead of writing finalisers. `ReleaseHandle` is called exactly once, only for a valid handle, and "must never fail". Keep it to one free call that cannot block: no locks, no logging, no other managed objects.
3. **Make disposal the normal way.** Wrapper classes become sealed `IDisposable` types with **no finaliser**, and their `Dispose` disposes the `SafeHandle`. Owners use `using` or a DI scope. The `SafeHandle`'s own finaliser is only a safety net.
4. **Keep blocking clean-up away from the finaliser thread.** If the vendor's close function can block, `Dispose` gives the session to a separate clean-up worker. The worker calls close with a timeout and counts failures.
5. **Put timeouts on device calls,** so a stuck device thread is found and its session marked as dead.
6. **Run the driver in its own process,** a small host or sidecar reached through gRPC or a named pipe. A hung driver then costs one host restart, not the gateway's memory. It is the only reliable way to get back native memory held by code you cannot fix.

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

- **`SafeHandle`** adds a use count to each P/Invoke call (call into native code). The cost is tiny, and it stops a handle from being freed while a call still uses it.
- **A clean-up worker** adds one thread to monitor. Its timeout can leak a session on purpose. A leak you count is better than a frozen finaliser thread.
- **A separate process** adds delay for calls between processes (IPC) and one more thing to deploy. Choose it when a driver without source code is known to hang.
- **The finaliser health check** catches the sign of the problem, whatever the cause. But each restart drops the active device sessions.

#### Follow-up question and quick answer

> **Follow-up:** Could you call `GC.WaitForPendingFinalizers` or add a second finaliser thread to unblock the queue?
>
> **Quick answer:** No. `WaitForPendingFinalizers` only blocks your own thread behind the same stuck finaliser, and the runtime gives you no way to add finaliser threads. Remove blocking work from finalisers, and separate code that can hang.

> 🔗 **Go deeper:** [Bulkheads: isolate the blast radius](#sd-resilience/h-bulkheads-isolate-the-blast-radius) · [Probes: three questions, three consequences](#k8s-pod-lifecycle/h-probes-three-questions-three-consequences)

### Q434. Full compacting GC on a 90 GB graph

> **Scenario.** A UK card company's fraud detection keeps a 90 GB transaction graph in one .NET 10 process. Background clean-up copes until a burst forces a full compacting clean-up, and a 9-second pause causes a chain of timeouts. Do you tune the GC, move data off the managed heap, or split into smaller processes? Why?

> **The idea:** The pause comes from the shape of the data: a huge number of objects to examine. Tuning can delay it, but not remove it.

#### Architectural answer

**1. Root cause / core challenge**

The long pause comes from the **shape** of the data, not from a bad setting.

- **Background GC only delays the cost.** It marks Gen2 while the app runs and only sweeps (does not move objects), so Gen2 fragments. Learn says that above the high memory threshold, the GC does full, compacting collections much more aggressively. The threshold is 90% by default, and between 90% and 97% on machines with 80 GB or more. A burst pushes the memory load over that line, and the GC compacts while everything is blocked.
- **That pause grows with the live data.** GC work is roughly in line with what survives. Billions of small node and edge objects are the worst case: every reference is followed, every object is moved, every pointer is updated. Server GC does this in parallel across heaps, but 9 seconds for 90 GB is still about 10 GB a second.
- **One process means everything is hit together.** Every running request waits 9 seconds. The callers' retries then turn the pause into a chain of failures.

To prove it, record a `gc-collect` trace during a burst. The long GC is Gen2 with a blocking type. Its promoted bytes are close to the whole heap, and its start reason points to memory load or allocation. Put `dotnet.gc.pause.time` next to the peak in timeouts.

**2. Production architectural fix**

The answer is all three steps, in this order, because each one buys time for the next. Tuning alone only makes the big pause happen less often.

1. **Reduce the damage (days).**
   - Run at least two replicas, with a deadline and hedged requests (send a second copy if the first is slow). A paused replica is then skipped.
   - Keep spare memory below the high memory threshold. Set `SustainedLowLatency` at busy times, and accept a bigger, more fragmented heap.
   - Don't set `GCConserveMemory`. Learn says it gives a smaller heap in exchange for more GCs and possibly longer pauses: the wrong direction.
2. **Change how the data is stored (weeks).** Rebuild the graph as a few large arrays of structs that contain no references:
   - nodes as `Txn` structs;
   - edges in compressed sparse row form (a compact layout), as arrays of `int` indexes;
   - strings replaced by integers through a dictionary.

   An array of structs with no references is one object, and the GC never looks inside it. So marking 90 GB becomes marking a few hundred arrays. To leave the GC completely, use `NativeMemory.Alloc` (.NET 6+) or a memory-mapped snapshot (a file read as memory), which also makes restarts faster. Include that memory in the container limit, because the GC cannot see it.
3. **Shard (split the data) (a quarter).** Split the graph by a key that keeps most walks inside one part, such as groups of linked accounts and devices. Eight shards of about 11 GB each (illustrative) limit both the pause and the damage from one failure. A query that crosses shards is sent to several and the answers are joined. When it reaches its deadline, it returns a reduced result instead of failing. Give each shard two replicas.
4. **Guardrail.** Make "maximum GC pause" an SLO, and alert on any pause over 200 ms (illustrative). On a test instance (canary), force a blocking compacting GC with `GC.Collect(2, GCCollectionMode.Forced, blocking: true, compacting: true)`. Prove that hedging hides it.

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
| GC tuning | Full GCs happen less often | The 9 s pause stays; more memory |
| Struct arrays or off-heap | Removes most GC work | Rewrite; unsafe code or freeing memory by hand; harder debugging |
| Sharding | Limits the pause and the damage | Queries across shards, moving data between shards, more pods to run |
| External graph or key-value store | No GC at all | A network call at every step of a walk, which is hard inside the time budget for fraud scoring |

Choose an external store when walks are short and the latency budget allows a few network calls. Keep the in-memory struct graph when scoring needs deep walks of many steps in milliseconds.

#### Follow-up question and quick answer

> **Follow-up:** .NET 7 moved the GC to regions (small memory areas). Don't regions make this go away?
>
> **Quick answer:** No. Learn describes regions as a change in how the GC heap reserves and represents memory on 64-bit Windows and Linux. A full blocking compaction still has to follow and move everything that is alive. The pause length follows the size and shape of the live data, so reduce the number of references, and then shard.

> 🔗 **Go deeper:** [Avoiding garbage-collection pauses in .NET](#fin-matching-engine/h-5-avoiding-garbage-collection-pauses-in-net) · [Choosing a shard key](#sd-replication-sharding/h-choosing-a-shard-key) · [Q431. Mid-life crisis objects in an ad bidder](#sa-m09/h-q431-mid-life-crisis-objects-in-an-ad-bidder)

### Q435. Two-vCPU or eight-vCPU pods for a .NET API

> **Scenario.** A property management software company must choose 2 CPU or 8 CPU pods for its .NET 10 API on AKS, with the same total capacity. How do pod size, GC heap count, thread pool behaviour and noisy neighbours change the answer? What would you measure first?

> **The idea:** .NET sizes heaps and threads from the CPUs it sees at start-up. A few large pods and many small ones behave differently.

#### Architectural answer

**1. Root cause / core challenge**

40 pods with 2 vCPU and 10 pods with 8 vCPU (illustrative, 80 vCPU each) are not the same system. The .NET runtime sets its sizes from the CPU it sees at start-up:

- **Processor count.** Learn says `Environment.ProcessorCount` returns the CPU limit rounded up, and it never changes while the process runs. With no CPU limit, the process sees the whole node.
- **Thread pool.** The default minimum number of worker threads equals the processor count. A 2-vCPU pod starts with 2 threads, and then the pool adds more slowly. With any blocking call or burst, work starts waiting sooner than on an 8-vCPU pod.
- **GC.** ASP.NET Core uses Server GC by default, with one heap and one GC thread for each logical CPU. DATAS has been on by default since .NET 9, so it is on in .NET 10. It starts with one heap and grows towards the core count. So a 2-vCPU pod should run at most 2 heaps, close to Workstation GC (confirm with `GC.GetConfigurationVariables()`). An 8-vCPU pod collects in parallel but keeps a bigger heap.
- **CFS quota (the Linux CPU time limit).** A 2-vCPU limit gives 200 ms of CPU time in each 100 ms period. A GC plus a burst of requests can use that up quickly, and then every thread waits for the next period. A small pod has no free cores of its own to take the burst.
- **Noisy neighbours.** More, smaller pods mean more other pods on each node. They compete for CPU cache, memory bandwidth and disk, which requests do not reserve (see [Q51](#sa-m02/h-q51-payment-p99-spikes-on-a-shared-pool)).
- **The cost of each pod is paid N times.** Basic runtime memory, JIT warm-up, caches, sidecars and connection pools: 40 database pools instead of 10.

Large pods have their own costs. Losing one of ten removes 10% of capacity, compared with 2.5% for one of forty. Scaling also moves in bigger steps.

**2. Production architectural fix**

1. **Make the runtime see the pod's real size.** Set CPU requests. If you run without CPU limits, set `DOTNET_PROCESSOR_COUNT`, so the GC and thread pool do not size themselves for a 64-core node. Log `Environment.ProcessorCount` and `GC.GetGCMemoryInfo()` at start-up.
2. **Load test both shapes with the same total vCPU** using Azure Load Testing. Use the production mix of requests, a steady phase and a burst of 1.5×. Measure:
   - p50, p99 and p99.9 at the target RPS, and the RPS per vCPU at the point where p99 breaks the SLO;
   - the CFS throttle ratio (share of periods where the pod was paused) for each pod;
   - the share of time paused in GC (how fast `dotnet.gc.pause.time` rises) and the Gen2 count;
   - `dotnet.thread_pool.queue.length` and the thread count, as an early sign of starvation;
   - memory per RPS: working set divided by throughput. Then work out how many pods fit on each node, after DaemonSets and memory reserved for the system;
   - time to become ready, and the p99 of new pods during scale-out;
   - a kill test: delete one pod at the peak and record the effect on p99.
3. **Tune each shape before you compare them.** Remove any sync-over-async first, or the 2-vCPU pods lose for the wrong reason. Keep DATAS on unless the trace shows threads waiting to allocate during bursts. Learn notes that DATAS always starts with one heap and needs a few GCs to add heaps when load rises.
4. **Decide with a rule.** Pick the cheapest shape that meets the p99 target at a 1.5× burst with a throttle ratio near zero. Often that is the middle size, 4 vCPU. Run the test again after every .NET or node size (SKU) upgrade.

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
| Handling bursts | Poor: throttled sooner, few threads | Good: bursts share the pod's own cores |
| GC | Small heaps, near Workstation GC | Parallel GC, bigger heap |
| Damage from one lost pod | 2.5% of capacity | 10% of capacity |
| Overhead | Basic cost paid 40 times | Paid 10 times |
| Scheduling | Easy to fit on nodes | Needs larger nodes; risk of capacity that cannot be used |

#### Follow-up question and quick answer

> **Follow-up:** Why not just remove CPU limits and let pods use extra CPU in bursts?
>
> **Quick answer:** That removes CFS throttling. But without a fixed processor count, the runtime sizes the GC and thread pool for the whole node. Also, bursts now borrow CPU from the other pods. Use requests for scheduling, set `DOTNET_PROCESSOR_COUNT`, and watch contention on the node instead of throttling in each pod.

> 🔗 **Go deeper:** [CFS throttling: why a CPU limit hurts when the node is idle](#k8s-pod-lifecycle/h-cfs-throttling-why-a-cpu-limit-hurts-when-the-node-is-idle) · [.NET in containers: GC settings that matter](#k8s-pod-lifecycle/h-net-in-containers-gc-settings-that-matter) · [VPA: right-sizing the requests](#k8s-autoscaling/h-vpa-right-sizing-the-requests)

## `Span<T>`, `Memory<T>` and `ArrayPool` on hot paths (Q436–Q440)

`Span<T>` and `Memory<T>` are views of memory that avoid copies. `ArrayPool` lets you reuse arrays.

### Q436. Rented buffers leak contract text between tenants

> **Scenario.** A contract redaction service shared by many customers borrows buffers from `ArrayPool.Shared`. It writes replies from the whole borrowed array, not only the bytes it filled. A customer finds parts of another customer's contract at the end of a file. What are the mistakes, and how do you use shared buffers safely?

> **The idea:** A rented array can be larger than you asked, and may hold old data. Use only the bytes you wrote.

#### Architectural answer

**1. Root cause / core challenge**

Three facts about the pool (a shared set of reusable arrays) combined with one coding mistake.

- **A rented array gives you space, not a count of your data.** Learn says `Rent` returns an array "at least `minimumLength` in length". It also says the array "may not be zero-initialized". Ask for 70,000 bytes and you may get a bigger one (from the next size group, or bucket).
- **Returned arrays keep their contents.** `Return(array, clearArray: false)` is the default. Learn says the contents are then "left unchanged". So the next caller that rents that array sees the previous caller's bytes.
- **The shared pool serves the whole process.** The next renter is any request on the pod, so it is likely to be a request from another tenant.
- **The bug:** the handler wrote `buffer` instead of `buffer.AsMemory(0, written)`. Everything after `written` is someone else's document. It may even be the *original text before redaction* (hiding of private parts), if the redactor's input buffers come from the same pool.

This is a data breach between tenants, not a formatting bug. Treat it that way from the first hour.

To prove it:

- Compare each download's `Content-Length` with the document length saved at redaction time. Affected responses are longer. Their sizes tend to be a few array sizes, not document sizes.
- Repeat it in a unit test. Rent an array and fill it with a marker value (canary). Return it, rent again, write 100 bytes and serialise the whole array. The marker appears.

**2. Production architectural fix**

1. **Contain within hours.**
   - Release the one-line fix that cuts the array to the right length, or turn off downloads until it is live.
   - Cancel the download links that are still open, and clear any CDN or browser cache copies that you control.
   - Use the length comparison above to list every affected download, with both the tenant who received it and the tenant whose data was shown.
2. **Run the breach process.** Your customers are probably the controllers of the contract data, and you are their processor. The ICO's guide says a processor must tell the controller without undue delay. The controller then decides whether to report to the ICO. A report is due within 72 hours of becoming aware, where possible. Your DPO and legal team own this. Engineering gives them the exact list of affected files.
3. **Fix every place that rents, not just this one.** Each must keep the count of bytes written and pass on only `rented.AsMemory(0, written)`. Better still, hide raw arrays behind APIs that keep the count for you. Use the `WrittenMemory` of `ArrayBufferWriter<byte>`. Or write straight to `HttpResponse.BodyWriter`, where `GetMemory` and `Advance` make "bytes written" clear.
4. **Clear sensitive buffers.** Return contract bytes with `clearArray: true`. Learn says the pool then clears the array before anyone else can rent it. For more separation, give document bytes their own pool from `ArrayPool<byte>.Create()`. Then logging or JSON code never rents a buffer that once held a contract.
5. **Build guardrails.**
   - Save a hash (fingerprint) of every file at redaction time. Refuse to send a response whose length or hash is different.
   - Add a "dirty pool" test that fills the pool with a marker string in advance and fails if any output contains it.
   - Ban direct use of `ArrayPool<byte>.Shared` outside one small wrapper class. A banned API analyser rule or a code review check can enforce this.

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
| Cut to the bytes written | Fixes the bug | Every place that rents needs care, so wrap it |
| `clearArray: true` | A second line of defence | Clears the whole array on every return. Cheap next to I/O, but not free |
| A separate pool for documents | Other code never sees contract bytes | More memory held in a second pool |
| One pool per tenant | Feels safe | Memory grows with the number of tenants, and it does not fix the bug: one user of a tenant could still see another user's file |
| No pooling | Simplest | Arrays of 85,000 bytes or more go on the LOH, so you get many Gen2 GCs at high volume |

#### Follow-up question and quick answer

> **Follow-up:** Would `clearArray: true` alone have stopped the incident?
>
> **Quick answer:** It would have turned the leak into zeros at the end of the file: a damaged file instead of exposed data. That is still a bug, and the hash check would catch it. Clearing happens only on `Return`, so it does not help if an array is returned twice or used after return. Cutting to the written length is the fix, and clearing is the safety net.

> 🔗 **Go deeper:** [Q216. Cross-tenant replay of cached idempotency keys](#sa-m05/h-q216-cross-tenant-replay-of-cached-idempotency-keys) · [Hard boundaries and security traps](#sec-owasp-web-api/h-hard-boundaries-and-security-traps)

### Q437. Returning a rented array while its slice is in flight

> **Scenario.** A commodity broker's price feed cleaner returns borrowed arrays to the pool as soon as it passes a `Memory<byte>` slice to a later async step. About one price update in 10 million has a damaged price that no test can repeat. What is the root cause? How do ownership types such as `IMemoryOwner<T>` prevent it?

> **The idea:** After you return an array to the pool, someone else can get it. Any view you kept still points at it.

#### Architectural answer

**1. Root cause / core challenge**

This is "use after free" in managed code (using memory that you have already given back). A `Memory<byte>` is only a view of an array. It does not keep the array out of the pool. After the normaliser calls `Return`, the pool can rent the same array to the next tick (price update). The next tick can write over the bytes while the next stage is still reading the price.

Learn says that using an array after you return it "is a high-severity security issue" that can damage and leak data. The `Memory<T>` guidelines describe this as **ownership and lease** (a time-limited right to use):

- a buffer has one owner;
- a consumer may use it only during its lease;
- Rule #4: when a method takes a `Memory<T>` and returns a Task, keep the buffer. Do not reuse or release it until that Task completes.

The normaliser broke this. It returned the array when it handed over the data, not when the work was finished.

**Why it is rare:** damage needs three things to happen together:

- the next stage is still reading;
- the same pooled array is rented again, usually on the same core;
- the new owner writes over exactly the price bytes before they are read.

Most of the time the read finishes first. That is why unit tests never see it, because they run on one thread with a pool that is not busy.

To prove it:

- Log a checksum (a number calculated from the bytes) of the raw message when it arrives and again when it is parsed. The share of mismatches is the damage rate.
- Run a long test with a "poisoning" pool wrapper. It fills arrays with `0xDD` on `Return` and delays their reuse. The bug then appears within minutes.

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

*The view lives longer than the rental. The fix moves `Return` to the point where the last user finishes.*

**2. Production architectural fix**

1. **Contain it.** As a short-term patch, copy the slice (`ToArray()`) when you hand it over. That is Learn's "defensive copy" option. It costs one memory allocation per tick. Add a sense check on the receiving side, such as an allowed price range compared with the last tick. Hold back a strange value instead of publishing it.
2. **Make ownership clear.** Rent from `MemoryPool<byte>.Shared`, which returns an `IMemoryOwner<byte>`, and pass the **owner** to the next stage, not the `Memory<byte>`. Rule #8: a method that takes an `IMemoryOwner<T>` accepts ownership. Rule #7: whoever holds it must either dispose it or pass it on, but never both. The last stage disposes it, and the normaliser never touches it again.
3. **Several readers need a count.** If two stages read the same message, wrap the owner in a small holder that counts references. Each stage releases it, and the last release disposes it.
4. **Prefer a framework that owns the buffers.** For reading from sockets, `System.IO.Pipelines` manages buffers for you. Learn warns that using a `ReadOnlySequence<T>` after `AdvanceTo` "might result in memory corruption (use after free)". So turn ticks into value types *before* `AdvanceTo`, and pass parsed structs, not slices, to async stages.
5. **Guardrails.**
   - Run CI tests and long tests with the poisoning pool switched on.
   - Make a code review rule: "no `Return` in a method that passes a slice to anything async".
   - Keep the checksum metric in production as an early warning.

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

- **Defensive copy:** clearly correct, but it adds one allocation per tick. With many ticks per second, that may remove the reason for pooling.
- **Passing ownership:** correct, with few allocations. But every stage must dispose as agreed, also when there is an error or a cancel. A missed dispose only means the array is not reused (a leak, not damaged data), which is the safer failure.
- **Parse before handing over:** the strongest option, because no buffer crosses an `await`. But the next stage must change to accept typed ticks.
- **Reference counting:** handles several readers, but adds tricky code.

#### Follow-up question and quick answer

> **Follow-up:** Can a test ever prove that this kind of bug is gone?
>
> **Quick answer:** Not by testing only the normal path. Make any breaking of the rules easy to see. Use a poisoning pool that writes over returned arrays and delays their reuse. A failure that happens once in 10 million then becomes almost certain in CI.

> 🔗 **Go deeper:** [1. The pre-trade risk pipeline: ordered, short-circuiting, allocation-free](#fin-risk-settlement/h-1-the-pre-trade-risk-pipeline-ordered-short-circuiting-allocation-free)

### Q438. Stackalloc sized from an untrusted length field

> **Scenario.** A shipping document API uses `stackalloc` (memory on the stack), sized from a length field inside uploaded files. One bad file causes a stack overflow that no `try/catch` can stop, and copies keep crashing as the client retries. What is the weakness, and what is the safe pattern?

> **The idea:** `stackalloc` uses the small stack of a thread. If outside input sets the size, one request can crash the process.

#### Architectural answer

**1. Root cause / core challenge**

This is a remote denial of service: an attacker outside can stop the service by using up a resource. Here the attacker controls how much stack memory is used.

- **The length field decides the allocation.** Suppose `stackalloc byte[header.Length]` gets a value of 50 million. It asks for 50 MB of stack (the small memory area of one thread), far more than a thread's stack holds. The exact size depends on the operating system and the thread. Learn's `stackalloc` page says that if you allocate too much, a `StackOverflowException` is thrown. Its rule for lengths that come from users is to do *both*: forbid negative values *and* limit the maximum.
- **You cannot catch it.** Learn's `StackOverflowException` page says you cannot catch it with `try`/`catch`, and by default the process ends. Your global error handler, the 400 response and the error log never run. The pod simply dies.
- **The retry turns one file into an outage.** The client gets a connection reset. That looks like a temporary error, so it retries. The load balancer sends the retry to the next replica, which dies too. Kubernetes restarts each pod with growing waits, and a few retries keep every replica in `CrashLoopBackOff` (the crash and restart loop).

There is a related trap: `stackalloc` memory is not cleared first. Learn says its content is "undefined". So reading past the bytes you filled leaks old stack data.

To prove it:

- Pod events show restarts with no .NET exception in the logs.
- Turn on crash dumps with `DOTNET_DbgEnableMiniDump=1`. The failing stack ends in the parser's `stackalloc` method.
- Ingress logs show the same hash of the request body just before each restart.

**2. Production architectural fix**

1. **Stop the loop now.** Block the client or route that causes it with a temporary WAF or API Management rule. Ask the client to stop retrying 5xx responses for this endpoint.
2. **Check the length field before any allocation.** Reject values that are negative, bigger than the data that is left, or above the maximum that the file format documents. Return a 422 response.
3. **Use the documented safe pattern.** Use `stackalloc` only below a small fixed size, and use `ArrayPool` above it. Learn notes that the size limit applies only to the `stackalloc` branch. So the pool branch needs its own upper limit.
4. **Isolate (quarantine) inputs that kill the process.** You cannot log the failure after a crash. So write a "parsing" marker (body hash plus attempt count) to Azure Managed Redis or Table Storage *before* parsing, and remove it afterwards. An upload may arrive whose hash already has a marker that was never removed. Then return a 422 response and send the file to a quarantine container to be studied.
5. **Separate the parsing of untrusted files.** Move binary parsing out of the API process into a worker that reads from a queue. A crash then costs one worker and one message. Messages that fail again and again go to a dead-letter queue.
6. **Guardrails.**
   - In CI, fuzz the parser (test it with damaged copies of real files).
   - Add a rule: every `stackalloc` with a size that is not a constant needs a limit and a review.
   - Alert on the restart rate of each deployment.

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

- **Size limit with a pool fallback:** keeps the speed gain for small records. Large records cost a rent and a return.
- **A separate worker:** contains crashes. But it adds a queue, a status that the client must check later, and one more thing to deploy.
- **Poison markers:** cost one extra write per upload. The marker store becomes something you depend on, so let parsing continue if it is down.
- **Removing `stackalloc` completely:** the simplest and safest. Choose it unless profiling (measuring) shows that the allocation matters.

#### Follow-up question and quick answer

> **Follow-up:** Why not make the thread stack bigger, so that the allocation fits?
>
> **Quick answer:** The attacker chooses the number, so a bigger length field can go past any stack size you choose. The defence is to check the length against the data and limit `stackalloc`, never to make the target bigger.

> 🔗 **Go deeper:** [Q239. Retry amplification across five layers](#sa-m05/h-q239-retry-amplification-across-five-layers) · [What makes a message "poison"](#messaging-failures/h-what-makes-a-message-poison) · [11. Rate limiting, resource consumption and business flows](#sec-owasp-web-api/h-11-rate-limiting-resource-consumption-and-business-flows)

### Q439. Timing-safe HMAC checks for payment webhooks

> **Scenario.** After a speed change, a card payment webhook checks HMAC signatures with `SequenceEqual` on spans. A security review says the timing could leak enough to fake a signature byte by byte. Is this a real risk over a network? What is the correct .NET method and checking design?

> **The idea:** An ordinary comparison stops at the first difference, so its time can leak information. Secrets need a fixed-time comparison.

#### Architectural answer

**1. Root cause / core challenge**

`SequenceEqual` is built to be fast, so it stops at the first difference. So the time to check a signature depends on how many of the first bytes in the attacker's guess are correct.

The attack works like this:

1. Choose a false message body, for example "payment captured".
2. Try all 256 values for the first signature byte, and time many requests for each.
3. The value that takes slightly longer is the right one. Move to the next byte.

That is 256 choices for each byte, each timed many times. Without the leak, it takes 2^256 guesses for the whole MAC (message authentication code, a signature made with a secret key).

**Is this real over a network?** The difference for each byte is nanoseconds, and random changes in network delay (jitter) are far bigger. But jitter is noise, not protection. Enough samples, averaged, remove the noise, and an attacker in the same cloud region has much less noise. In current runtimes, `SequenceEqual` usually compares many bytes in one step (vectorised), which makes the signal weaker. That is an internal detail, not a security guarantee.

The best senior answer: the risk is hard to use and cheap to remove, so remove it. The normal expectation for checking a MAC is a comparison that takes constant time.

There is a second, quieter problem. A valid signature alone does not stop **replay**. An attacker who captures one real "payment captured" webhook (a call that the provider sends to you) can send it again tomorrow.

To prove that the timing leak exists, run a local benchmark. Time the check for guesses with 0 to 31 correct first bytes. You will see the time rise as more bytes match. Then look in the webhook logs for bursts of failed signatures from one source.

**2. Production architectural fix**

1. **Use the right tool.** Use `CryptographicOperations.FixedTimeEquals`. Learn says it compares "in an amount of time that depends on the length of the sequences, but not their values". It returns false early only when the lengths differ, and the length is not secret.
2. **Compare bytes of a fixed length, not strings.**
   - Decode the header into a 32-byte buffer and reject any other length at once.
   - Calculate the expected MAC with `HMACSHA256.HashData` into a buffer on the stack.
   - Then compare the two.
   - Never compare hex or Base64 strings with `==`.
3. **Check the raw body.** Verify against the exact bytes you received, before any JSON parsing. JSON that you write out again will not match. Also, parsing input before you know who sent it gives an attacker more ways in.
4. **Add replay protection.**
   - Require a signed timestamp (part of the signed text, not a separate header). Reject anything outside a short time window that you set.
   - Save each event ID in a store with a TTL longer than that window. Treat repeats as duplicates, as in [Q273](#sa-m06/h-q273-forged-refund-event-on-an-anonymous-webhook).
   - Then fetch the payment status again from the provider before you act on money.
5. **Change keys safely (rotation).** During rotation, check against both the current and the previous secret, each with `FixedTimeEquals`. Keep the secrets in Key Vault, and load them using managed identity.
6. **Guardrails.**
   - Rate-limit and alert on signature failures per source IP.
   - Add a lint (code check) or review rule that bans `SequenceEqual` and `==` on anything named signature, MAC, hash or token.
   - Note that the .NET 11 API reference lists a static `HMACSHA256.Verify`. Look at it when you upgrade from .NET 10. On .NET 10, use the pattern below.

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

- **`FixedTimeEquals`:** the cost is tiny compared with calculating the HMAC. So there is no speed reason at all to use `SequenceEqual` here.
- **Time window:** a short window limits replay. But it rejects real messages that the provider delayed or retried. Choose its size from the provider's retry policy.
- **Event ID store:** stops exact replays, but adds one more thing to depend on. Decide what happens when it is down: accept all (fail open) or refuse all (fail closed). For money, fail closed and let the provider retry.
- **Rate limiting:** makes the timing attack slower and easier to notice, but it is not a fix by itself.

#### Follow-up question and quick answer

> **Follow-up:** Should you also hide whether the failure was a wrong length or a wrong MAC?
>
> **Quick answer:** Yes. Return the same 401 response with similar timing for every failure, and keep the details in internal logs. The length is public, so showing it costs little, but one single response is easier to understand and test.

> 🔗 **Go deeper:** [3. The webhook handler: verify, store, acknowledge](#fin-payments/h-3-the-webhook-handler-verify-store-acknowledge) · [Mitigation T02: verifying the partner webhook](#sec-threat-modeling/h-mitigation-t02-verifying-the-partner-webhook)

### Q440. Span rewrite or bigger nodes for an EDI parser

> **Scenario.** A freight company's EDI (business message) reader creates 2 GB of substrings a minute and spends 30% of CPU on clean-up. One team proposes a rewrite to `ReadOnlySpan<char>` and System.IO.Pipelines, another proposes bigger nodes. How do you decide, what do you rewrite first, and how do you keep the code easy to maintain?

> **The idea:** Each substring is a new object to clean up. A **span** reads part of a string without copying, at some cost in code complexity.

#### Architectural answer

**1. Root cause / core challenge**

The parser creates a new string for every segment, element and component (the parts of an EDI message). It does this with `Split`, then `Substring`, then `Trim`, then `int.Parse`. Two things turn this into 30% of time spent on GC:

- **Rate:** about 33 MB of garbage a second (2 GB ÷ 60 s) keeps Gen0 collecting all the time.
- **Survival:** substrings often live longer than the line they came from. This is because the parser builds all the objects of a whole interchange (file of messages) before it sends anything out. They are promoted to Gen1 and Gen2, which cost more to collect. If a whole file is read into one string, anything of 85,000 bytes or more goes on the LOH, which is collected only with Gen2.

**Bigger nodes do not remove the cause.** They add cores to pay the cost. But the allocations per message do not change, so about 30% of whatever you buy still goes to GC. A rewrite removes the work.

Decide with data:

- **`dotnet-counters`:** watch `time-in-gc`, `alloc-rate` and the Gen0, Gen1 and Gen2 counts. The .NET 9+ `System.Runtime` meter sends `dotnet.gc.heap.total_allocated` and `dotnet.gc.pause.time` to OpenTelemetry.
- **`dotnet-trace --profile gc-verbose`:** Learn says it "tracks GC collections and samples object allocations". Open the allocation call stacks in PerfView or Visual Studio. Sort the code locations by bytes allocated.
- **Survival:** high Gen1 and Gen2 counts compared with Gen0 mean that objects are surviving. Fix how long objects live, as well as how fast you create them.

**2. Production architectural fix**

1. **Buy time cheaply, but only if needed.** Add a node or two while the rewrite happens, and treat this as a cost with an end date.
2. **Rewrite the busy centre first, behind a stable interface.** Keep the public output (the typed segment model) the same. Replace only the tokeniser (the code that splits the text) and the field readers:
   - Split with `ReadOnlySpan<char>`. .NET 9 added `Split` and `SplitAny` on spans, which give `Range` positions one by one with no allocation.
   - Read numbers and dates straight from spans with `int.TryParse(ReadOnlySpan<char>, …)` or the `decimal` and `DateOnly` versions.
   - Some values repeat, such as segment tags, qualifiers and port or unit codes. Look them up with a `Dictionary<string,string>` alternate lookup (`GetAlternateLookup<ReadOnlySpan<char>>()`, .NET 9+). Each code then returns one cached string, with no allocation per field.
   - Create strings only for fields that leave the parser, such as names and free text.
3. **Then fix I/O.** Read files and streams with `PipeReader.Create(stream)`. Parse each message out of the `ReadOnlySequence<byte>` before `AdvanceTo`, as in [Q437](#sa-m09/h-q437-returning-a-rented-array-while-its-slice-is-in-flight). This removes the strings from reading whole files, and the LOH buffers. Where the format allows, parse UTF-8 bytes directly, and don't turn them into `char` first.
4. **Prove the result is the same.** Run the old and new parsers side by side on a set of real interchanges and compare the outputs field by field. Fuzz the tokeniser, because span code makes off-by-one errors easy.
5. **Keep it easy to maintain.**
   - Keep the span and Pipelines code in one tokeniser assembly with very thorough tests. The rest stays normal C#.
   - Add a BenchmarkDotNet test set with `[MemoryDiagnoser]` to CI. Fail the build if bytes allocated per interchange go above a budget you set.
6. **Measure before and after.** Compare the GC share of CPU, allocation rate, p99 time per interchange and cost per million messages. Then remove the temporary nodes.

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
| Larger nodes | Ready in hours, no code risk | GC stays at about 30% and grows with traffic. A cost every month |
| Span tokeniser only | Removes most allocated bytes with a small, testable change | `ref struct` rules: no spans across `await` and no span fields in classes |
| Full Pipelines rewrite | Fewest allocations, streaming | Biggest risk, and fewer engineers can maintain it |
| Code lookup table | No allocation for repeated values | The table needs versions when code lists change |

Choose larger nodes alone only if the parser will be retired within months.

#### Follow-up question and quick answer

> **Follow-up:** The profile shows that Gen0 is cheap and most GC time is Gen2. Does the span rewrite still help?
>
> **Quick answer:** Only partly. Then the problem is survival: the parser keeps the whole interchange in memory, or reads whole files into LOH strings. Send messages out as you parse them, so each one dies young, and use Pipelines for file I/O. The span work reduces the amount, but changing the lifetime removes the Gen2 cost.

> 🔗 **Go deeper:** [Continuous profiling: where the code spends its time](#sre-pillars/h-continuous-profiling-where-the-code-spends-its-time) · [.NET in containers: GC settings that matter](#k8s-pod-lifecycle/h-net-in-containers-gc-settings-that-matter)

## `Channel<T>`, BackgroundService and hosted-service lifetimes (Q441–Q450)

A **channel** is a queue inside one process. A **BackgroundService** runs long work beside your app.

### Q441. Unbounded channel loses acknowledged meter readings

> **Scenario.** A water company's smart meter API on Container Apps queues readings in an unlimited `Channel<T>` and returns HTTP 202. The database is slow for 15 minutes. Copies grow to 7 GB, are killed for out of memory and lose 2 million accepted readings. What limits, full-queue behaviour and acknowledgement rules should the channel have?

> **The idea:** An **unbounded** queue never says no, so memory grows until the process dies. And replying "accepted" promises the data is safe.

#### Architectural answer

**1. Root cause / core challenge**

The 202 (accepted) response promised that data was safe, but the design never made it safe. On an unbounded channel (a queue in memory with no size limit), `TryWrite` always returns `true` unless the writer has been completed.

Learn says writes to an unbounded channel happen synchronously, because there is always room. So the API said "accepted" as soon as a reading reached the replica's memory.

A queue with no limit still has a limit: the container's memory. You find that limit when the container is killed for using too much memory (OOM kill). When the database slowed down, the consumer handled items more slowly than they arrived, and the backlog grew in a straight line.

Rough sums: 2 million readings in 15 minutes is about 2,200 readings a second across all replicas. The kernel then killed each replica with no warning. SIGKILL runs no `StopAsync` and empties no queue, so every buffered reading was lost with the process.

HTTP autoscaling made it worse: new replicas only opened more memory buffers in front of the same slow database. The head-end (the system that sends the readings) may delete a reading once it gets a 202.

If so, those readings now exist nowhere. [Q296](#sa-m06/h-q296-buffered-producer-loses-70-000-events-on-oom-kill) is the same trade-off with the Event Hubs buffered producer.

To prove it:

- The Container Apps system logs show the replicas restarting with an out-of-memory reason at the times of the database slowdown.
- Working set rises with database delay. Readings saved per minute fall, while 202s per minute stay the same.
- For each replica, count 202s minus rows saved, up to the time it was killed. The total is about 2 million.

**2. Production architectural fix**

1. **Give the channel a limit, and set the size in time, not bytes.** Capacity is the handling rate of one replica times the seconds of buffering you accept. Illustrative: 500 readings a second times 10 seconds is 5,000 items. Leave `FullMode` at its default, `Wait`. Request code never awaits free space. It calls `TryWrite`, which Learn says returns `false` at once when a channel in `Wait` mode is full.
2. **Refuse load honestly.** When the write fails, return 503 with a `Retry-After` header. The head-end keeps the reading and retries with growing waits. You can see a rejection and recover from it. A silent loss gives you neither.
3. **Change what the reply means: 202 means safely stored.** Put a durable log (saved on disk) between the API and the database. Event Hubs suits meter data, with the meter ID as the partition key. The channel becomes a buffer that collects items and sends them together (group commit). Requests wait while the batch is sent. Each one gets its 202 only after Event Hubs accepts the batch. A separate consumer writes to the database at the speed the database can handle.
4. **Make retries harmless.** Use meter ID plus reading time as the idempotency key, with an upsert in the database. Retries after a 503 or a timeout then never count twice.
5. **Guardrails.** Track the channel depth (bounded channels support `Reader.Count`), the 503 rate, and accepted compared with saved counts per minute. Alert when the depth stays above half of capacity. Ask the head-end if it still has the lost time-period data, so you can fill the gap (backfill).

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
| Bounded channel with 503 | Memory has a limit and rejections are visible | Clients must retry, and you need an agreed retry rule with the head-end |
| Durable reply | A 202 survives OOM kills and deployments | Adds one call to the message broker per batch, plus an Event Hubs namespace to run |
| Group commit | Fewer, bigger sends | Each request waits for its batch, so balance batch size against waiting time |
| `DropOldest` instead | Never blocks | Silent loss. Wrong for metered water |

#### Follow-up question and quick answer

> **Follow-up:** Why not keep the unbounded channel and just set a higher memory limit?
>
> **Quick answer:** That only moves the point of failure. A 15-minute slowdown at 2,200 readings a second is about 2 million items whatever the limit is, and the next slowdown can be longer. Without a size limit you cannot promise anything, and without a durable reply the promise you make is false.

> 🔗 **Go deeper:** [Queue-based load levelling](#services-scale/h-queue-based-load-levelling-the-restaurant-ticket-rail) · [At-least-once: ack after](#messaging-delivery/h-at-least-once-ack-after) · [Bulkheads, fallbacks and load shedding](#services-resilience/h-bulkheads-fallbacks-and-load-shedding)

### Q442. Full mode for billable usage events

> **Scenario.** A new software usage billing pipeline uses a limited `Channel<T>`. When full, it could wait and slow the API, drop the oldest events, or save them to durable storage. Finance says billable events must never be lost. The product team says API speed must never suffer. Which do you choose, and why?

> **The idea:** Any queue in memory is lost when the process stops. If events must never be lost, save them durably first.

#### Architectural answer

**1. Root cause / core challenge**

None of the three options in memory meets both needs, because the buffer itself is the problem. A channel lives in one process. Whatever full mode you choose, a crash, OOM kill or deployment loses everything in it.

Here is what each `BoundedChannelFullMode` (what to do when the queue is full) really does:

- **`Wait`** (the default). `WriteAsync` waits for space, and `TryWrite` returns `false`. Nothing is lost while the process lives. But the API slows down exactly when metering (recording usage) falls behind. That breaks the product team's rule.
- **`DropOldest`, `DropNewest`, `DropWrite`.** Learn says these remove the oldest or newest item, or drop the item being written. In the runtime source code, the write still returns `true` in these modes. The caller thinks the event was recorded. That breaks the finance team's rule, and silently.
- **Save the dropped items in the `itemDropped` callback.** The `CreateBounded(options, itemDropped)` overload, available since .NET 6, calls an `Action<T>`. The runtime calls it synchronously on the writer's thread. Saving to a remote store there means blocking I/O in the request. Saving to the container's local disk is only as durable as that replica.

So the real question is not the full mode. It is where a billable event (one the customer pays for) first becomes safely stored. The product team's rule must also be restated as a budget, for example "p99 must not rise by more than X ms". "Never suffer" cannot be measured.

**2. Production architectural fix**

1. **Split events into two paths by what happens if they are lost.** Billable usage events go on the durable path. Operational telemetry, such as latency samples and feature usage analytics, goes on a path in memory.
2. **Billable path: store it durably before you return.** The best option is a transactional outbox. Write the usage event in the same database transaction as the operation that earns it. Then the event exists only if the work really happened, and always when it did. See [Q211](#sa-m05/h-q211-dual-writes-that-lose-and-invent-orders). Where an operation has no transaction, await a send to Event Hubs or Service Bus, with a fixed event ID. The same event must always get the same ID. That costs one call to the message broker. Measure it against the latency budget. If it does not fit, send in batches with group commit, as in [Q441](#sa-m09/h-q441-unbounded-channel-loses-acknowledged-meter-readings).
3. **Decide with finance what happens on failure.** If the durable store is down, you have two choices. Reject the call, which reduces availability. Or serve it and write it to a recovery log, which risks losing income. Write the choice down. It is a business decision, not a channel setting.
4. **Telemetry path: never slow the API.** Use a bounded channel in `DropOldest` mode, with an `itemDropped` callback that only adds to a counter. That is cheap and synchronous.
5. **Compare the records (reconcile).** Every day, compare billable events with the API gateway request logs for each tenant, and alert on any gap.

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
| `Wait` | Safe until a crash | Response times jump when metering falls behind | No |
| Drop modes | Silent loss | Fine | Telemetry only |
| Save in the callback | Local disk, or sync I/O | Writes block | No |
| Outbox or awaited send to the broker | Durable | A small, fixed cost per call | Billable events |

The durable path adds a broker or an outbox relay to run. Choose differently only if finance agrees that estimated bills, within a stated error limit, are acceptable.

#### Follow-up question and quick answer

> **Follow-up:** Can we add up usage in memory, for example a count per tenant per minute, to reduce traffic to the broker?
>
> **Quick answer:** Only if each total is stored durably before you depend on it. A crash loses up to one minute of counts for each replica. It is safer to send raw events durably and add them up later. Another way is to write an outbox row for each operation and add them up when the relay runs.

> 🔗 **Go deeper:** [The transactional outbox: the dual-write trap](#services-resilience/h-the-transactional-outbox-the-dual-write-trap) · [Q296. Buffered producer loses 70,000 events on OOM kill](#sa-m06/h-q296-buffered-producer-loses-70-000-events-on-oom-kill)

### Q443. Dead channel consumer hangs every writer

> **Scenario.** A taxi dispatch service has one `Channel<T>` consumer. It throws on one bad event and leaves its `ReadAllAsync` loop. Within minutes the channel fills, every `WriteAsync` in the API waits forever, and requests hang with no errors logged. Explain the failure and the supervision (watch and restart) pattern you would add.

> **The idea:** If the only consumer stops, writers wait for ever on a full queue. Handle errors per item and watch the consumer.

#### Architectural answer

**1. Root cause / core challenge**

There are three faults, one after another.

1. **One item ended the loop.** The consumer was `await foreach (var e in reader.ReadAllAsync(ct)) Handle(e);` with no try/catch around each item. A badly formed event threw an exception. The exception left the loop, and the consumer task failed.
2. **Nobody saw the failure.** Suppose this loop had been a `BackgroundService.ExecuteAsync` that the host awaits. Then .NET 6 and later would log the exception and, by default, stop the host. The silence tells you that it was started as fire-and-forget, for example `_ = Task.Run(ConsumeAsync)`, or with `BackgroundServiceExceptionBehavior.Ignore`. In both cases the failed task just stayed there. (How the whole host should react to a crash is a separate design question, covered later in this module.)
3. **The channel never learned that its reader had died.** Nothing called `Complete`, so the channel stayed open. In `Wait` mode, `WriteAsync` on a full channel waits for space. With no reader, space never comes. Requests waited until their callers gave up. Nothing threw, so nothing was logged. The health endpoint stayed green because the process was alive.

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

To prove it: run `dotnet-dump analyze` and then `dumpasync`. It shows hundreds of state machines (paused async methods) waiting in the write path of the bounded channel. The consumer task is `Faulted`. The channel's `Reader.Count` is stuck at capacity. The "events processed" counter stops rising at the time of the badly formed event.

**2. Production architectural fix**

1. **Handle each item separately.** Put its own try/catch around each item. Badly formed or permanently invalid events go to a store for bad items (poison store), with the reason and the raw data. This can be a table, a blob or a Service Bus dead-letter queue. The loop continues. Temporary errors get a limited number of retries with growing waits.
2. **Watch over the loop.** Run it from a `BackgroundService`, so that the host owns it. An outer loop catches anything unexpected, logs it, waits a little and restarts. After N restarts in a set time, stop trying to repair itself.
3. **Make writers fail; don't leave them waiting.** When the supervisor gives up, call `Writer.TryComplete(ex)`. Learn says a closed channel throws `ChannelClosedException`. So writers fail fast and the API returns 503.
4. **Put a time limit on every write.** Use `WriteAsync(item, ct)` with a token linked to the request and a short timeout, for example 200 ms (illustrative). Or use `TryWrite` and return 503. No request should ever wait without a limit.
5. **Make "healthy" mean "making progress".** The consumer records the time of its last progress. A health check reports unhealthy when items are waiting and there has been no progress for 30 seconds (illustrative). Connect it to readiness to stop new traffic, and to liveness to restart the replica.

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

- **Setting bad items aside** keeps the dispatch moving. It needs an owner, a tool to replay the items and an alert. Without them it becomes a silent loss too.
- **Restarting inside the process** hides repeated crashes unless you count the restarts and alert on them.
- **`TryComplete` with an exception** turns a hang into 503s. That is more visible, and clients can retry against a healthy replica.
- **Short write timeouts** refuse load early during bursts. Tune them against the p99 latency you are ready to accept.

#### Follow-up question and quick answer

> **Follow-up:** Why not catch everything for each item and never restart?
>
> **Quick answer:** A catch for each item handles bad data. It cannot handle a broken dependency, such as a disposed client or used-up connections. That makes every item fail. Without a supervisor and a restart limit, you would move the whole stream to the poison store. Sort the errors: set permanent failures aside, retry temporary ones, and raise the alarm when everything is failing.

> 🔗 **Go deeper:** [What makes a message "poison"](#messaging-failures/h-what-makes-a-message-poison) · [Probes: three questions, three consequences](#k8s-pod-lifecycle/h-probes-three-questions-three-consequences) · [Q255. Poison amendments in an ordered portfolio session](#sa-m06/h-q255-poison-amendments-in-an-ordered-portfolio-session)

### Q444. SingleReader broken by four parallel readers

> **Scenario.** A courier platform set `SingleReader = true` on a `Channel<T>` for speed. Later it added four parallel readers to reduce lag. Now parcels are sometimes processed twice or skipped. Why? How do you add consumers while keeping order for each parcel?

> **The idea:** `SingleReader` is your promise to the channel, not a lock it enforces. Break it and behaviour is undefined.

#### Architectural answer

**1. Root cause / core challenge**

`SingleReader = true` is a promise that you make to the channel, not a rule that it enforces. Learn defines it as a guarantee that "there will only ever be at most one read operation at a time".

The notes say the channel "may be able to optimize certain operations" because of it. Nothing checks the promise while the program runs. So breaking it does not throw an error. It just damages data.

In the current runtime source code, `Channel.CreateUnbounded` with `SingleReader = true` returns a `SingleConsumerUnboundedChannel`. It keeps items in a queue that, as its own comments say, "supports at most one writer and one reader at a time".

Writers are protected by a lock, but readers are not. Four readers that take from the queue at the same moment can both take the same item (processed twice) or jump past one (skipped). The class also keeps only one place for a waiting reader.

Its code comment says that a second waiter means the channel "is being used erroneously", so it cancels the earlier read. That can end a `ReadAllAsync` loop with an unexpected cancel. Bounded channels ignore the setting today.

But that is an internal detail: the documented contract is your promise.

There is a second, separate bug. With four readers that compete for items, even with correct settings, events for one parcel run at the same time. "Out for delivery" can be saved after "delivered".

To prove it:

- Check which create method and options build the channel.
- Group the processed events by event ID. Look for counts of 2, and for missing sequence numbers for each parcel.
- Repeat it in a stress test: four readers on a `SingleReader` unbounded channel, with a million numbered items.

**2. Production architectural fix**

1. **Stop the damage.** Set `SingleReader = false`, or go back to one reader. That fixes the data structure, but not the order.
2. **Split by key (partition).** Create N bounded channels (lanes), each with exactly one reader, so `SingleReader = true` is true again. The writer chooses the lane with a stable hash of the parcel ID modulo N. Each parcel always goes to the same lane. So its events stay in order, and N lanes work in parallel.
3. **Keep consumers idempotent anyway.** Remove duplicates using the event ID. Check the parcel's version, so that an older status cannot write over a newer one. Delivery from upstream can repeat messages (at-least-once) in any case.
4. **Keep order across pods too.** Lanes inside a process keep order only within one pod. Upstream, send each parcel to one consumer only: Service Bus sessions with `SessionId` set to the parcel ID, or an Event Hubs partition key. See [Q278](#sa-m06/h-q278-eight-partitions-outgrown-with-per-match-ordering) for how to choose the number of partitions when order per key matters.
5. **Guardrails.** Create channels only through one factory method that sets `SingleReader` from the real number of readers. Track the depth of each lane, so you can see uneven load, and run a test with many threads in CI.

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

- **Partitioned lanes** keep the order for each parcel. But one very busy key can fill a lane. There are very many parcel keys, so the load is usually quite even. With depot (warehouse) keys it would not be.
- **N is fixed at start-up.** Changing it moves keys to other lanes, so empty the lanes before you resize.
- **`SingleReader = false` with competing readers** is simpler and spreads load evenly. But it is safe only when order does not matter, or when items give the same result in any order.
- **Partitioning in the message broker** (sessions or partitions) adds a service, but it keeps order across pods, not only inside one.

#### Follow-up question and quick answer

> **Follow-up:** Can you use `string.GetHashCode` to choose the lane?
>
> **Quick answer:** Inside one process it always gives the same result, so routing works. But .NET makes string hashes random for each process. So lane numbers differ between replicas and after restarts, which makes logs confusing and breaks any saved mapping. Use a stable hash such as xxHash or FNV over the bytes of the parcel ID.

> 🔗 **Go deeper:** [Why a key gives you ordering](#messaging-delivery/h-why-a-key-gives-you-ordering) · [Choose the smallest unit that needs ordering](#messaging-delivery/h-choose-the-smallest-unit-that-needs-ordering)

### Q445. In-process channel or Service Bus for returns

> **Scenario.** A new online returns service handles 300 returns a minute that must never be lost. The team debates a `Channel<T>` pipeline inside the API pods against Azure Service Bus feeding a separate worker. Which do you choose, what does each cost, and what would change your mind?

> **The idea:** The question is what happens to work when a pod dies. An in-memory channel loses it; a broker keeps it.

#### Architectural answer

**1. Root cause / core challenge**

This is a decision about not losing data, not about speed. 300 returns a minute is 5 a second, which is very small for both options. "Must never be lost" rules out any design where the only copy of the work is in a pod's memory.

An in-process channel loses its contents when the process ends without emptying it first:

- **OOM kills and crashes.** SIGKILL runs no clean-up.
- **Deployments and scale-in.** Container Apps sends SIGTERM and then SIGKILL after 30 seconds. The host's own shutdown timeout is also 30 seconds by default. A refund call that is stuck on a slow payment provider does not finish in time.
- **Loss of a node or zone.**

A channel also has no retry state, no dead-letter queue and no view across pods. It also ties the scaling of the API to the scaling of the worker.

Service Bus stores a message safely before `SendMessageAsync` returns. Peek-lock (lock the message, delete it only after success) gives at-least-once delivery. Learn's maximum delivery count is 10 by default. After that the message moves to the dead-letter queue, where it stays until someone deals with it. [Q257](#sa-m06/h-q257-receive-and-delete-jobs-lost-in-a-node-pool-upgrade) lost exactly this guarantee by changing to receive-and-delete.

The Service Bus design has a hidden trap too: a dual write. Suppose the API saves the return row and then sends the message. A crash between the two loses the work. Sending before saving can create work that does not exist ([Q211](#sa-m05/h-q211-dual-writes-that-lose-and-invent-orders)).

**2. Production architectural fix**

Choose Service Bus, fed by a transactional outbox.

1. **Save once.** The API writes the return and an outbox row in one database transaction, then returns 202.
2. **Relay.** A relay sends the outbox rows to a Service Bus queue. Set `MessageId` to the return ID and turn on duplicate detection. Learn's default window for it is 10 minutes, and it needs the Standard or Premium tier. A relay retry then does not create a second message.
3. **Worker.** A separate Container App uses a `ServiceBusProcessor` in peek-lock mode. It completes, returns or dead-letters (settles) every message on every code path. It is idempotent on the return ID, using an inbox table of handled messages ([Q217](#sa-m05/h-q217-inbox-table-for-a-scaled-out-points-consumer)). A KEDA `azure-servicebus` scale rule adds or removes workers based on queue length.
4. **Handle bad messages.** Messages that fail checks are dead-lettered with a reason. Alert when the dead-letter count is above zero. Give the operations team written steps (a runbook) to replay them.
5. **Compare the records (reconcile).** A daily job finds some returns. They are "accepted" but have had no refund or label after a time limit (SLA), for example 4 hours (illustrative).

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
| Loss on crash or deploy | Yes | No: the database and the broker store data safely |
| Time to start work | Microseconds | Relay check interval plus one broker step: seconds at most, fine for returns |
| Retries and dead-letter queue | Build it yourself | Built in |
| Cost | No new infrastructure | A namespace (Standard, or Premium for separation), a relay and a worker app |
| Operations | Simple until it fails | Someone must own dead letters, lock tuning, idempotency |

What would change my mind:

- **The work does not have to succeed, or can be rebuilt**, such as filling a cache or analytics. Then a channel is fine.
- **The database row is already the queue.** A worker may scan "pending" rows at 5 a second. Then you can use a channel only to wake that worker sooner. The table stays the source of truth.
- **The volume grows to streaming size and needs replay.** Then use Event Hubs.

#### Follow-up question and quick answer

> **Follow-up:** Why not skip the outbox, and send to Service Bus inside the request, before you write to the database?
>
> **Quick answer:** That only reverses the dual write. Now a message can exist for a return that the database never saved, and the worker acts on something that does not exist. The outbox makes "return saved" and "work queued" one single fact, and the relay adds seconds, not risk.

> 🔗 **Go deeper:** [The transactional outbox: the dual-write trap](#services-resilience/h-the-transactional-outbox-the-dual-write-trap) · [PeekLock: a library loan with a due date](#messaging-service-bus/h-peeklock-a-library-loan-with-a-due-date) · [Dead-letter queues: the lost-property office](#messaging-failures/h-dead-letter-queues-the-lost-property-office)

### Q446. One poison message stops every mortgage pod

> **Scenario.** A building society's mortgage API runs five `BackgroundService` workers. One worker's unhandled error on a bad message stops the whole host. All 12 pods keep crashing, and the customer API is down for 25 minutes. What is the default behaviour, and how do you keep worker failures apart without hiding them?

> **The idea:** By default, an unhandled error in a `BackgroundService` stops the whole host. Catch failures per item and keep them visible.

#### Architectural answer

**1. Root cause / core challenge**

The default did exactly what it says. Since .NET 6, an exception that gets out of `ExecuteAsync` is logged and, by default, **stops the host**. `HostOptions.BackgroundServiceExceptionBehavior` is `StopHost` by default; the other choice is `Ignore`.

Learn's reason is that unhandled exceptions "shouldn't be ignored". Before .NET 6 the exception was lost, and the worker stopped silently.

Three design choices turned one bad message into an outage:

- **One process, two jobs.** The workers share a host with Kestrel (the web server). When the host stops, the API stops too.
- **No protection around each message.** The parse error got out of the receive loop. So a data problem became a process problem.
- **Sending the message again spreads the crash.** The message was never completed. So after the lock expired, the queue gave it to another pod, which also died. Each delivery takes one more pod down. This continues until the message goes to the dead-letter queue, or every pod is in `CrashLoopBackOff` with growing waits between restarts. 25 minutes is about the number of deliveries multiplied by the lock expiry time and restart wait.

To prove it:

- Look for the host's "BackgroundService failed" error, followed by "Application is shutting down", in every pod's logs.
- Check that the restart times match the message's delivery count on Service Bus.
- Confirm that the ID of the dead-lettered message is the same in each crash.

**2. Production architectural fix**

1. **Stop the damage.** Move the message to the dead-letter queue by hand, or scale the workers to zero with a setting (flag), so the API pods stay up.
2. **Put protection around each message.** Permanent errors, such as badly formed input, are dead-lettered with a reason. Temporary errors give the message back (abandon) so it is retried. Only cancellation leaves the loop. The pattern is in [Q255](#sa-m06/h-q255-poison-amendments-in-an-ordered-portfolio-session).
3. **Split the deployment.** Run the workers as a separate Deployment from the same image, with a flag that registers only the hosted services. The API runs no workers. A worker crash then restarts a worker pod, never the customer path. Each part scales on its own signal (KEDA on queue length for workers, HTTP for the API).
4. **Keep `StopHost` in the worker deployment.** There, a crash and restart is honest supervision, and Kubernetes already counts it and alerts on it. Use `Ignore` only with a **heartbeat health check** (a regular "still alive" signal) for each worker. This is because `Ignore` brings back the old worker that dies silently.
5. **Make the failure visible.** Publish a count of bad messages. Alert on the dead-letter queue depth and on worker restarts. Put the message ID and reason in the dead-letter properties.
6. **Guardrail.** Add a test that sends badly formed messages to every worker. It checks that the host keeps running and the message ends up in the dead-letter queue.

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
| Separate worker Deployment | A worker failure cannot take down the API | A second Deployment, probes and scaling rules to run |
| `StopHost` in workers | Failures are clear and restarts are counted | A bad message loop still causes restarts if step 2 is missing |
| `Ignore` with heartbeat | One broken worker does not stop the other four | Needs a health check per worker, or it fails silently |
| Sorting exceptions by type | Bad data is set aside and good data continues | Someone must own the dead-letter queue |

Keep workers in the API process only when they are tiny, keep no state, and a crash really should take the pod down.

#### Follow-up question and quick answer

> **Follow-up:** Why not wrap the whole of `ExecuteAsync` in try/catch and restart the loop for ever?
>
> **Quick answer:** That catches everything, including bugs in your own code, and the message is retried for ever. You get a fast endless loop with no restart count and no alert. Catch errors for each message and sort them, and when the loop itself fails, let it fail clearly in a deployment that can accept that.

> 🔗 **Go deeper:** [What makes a message "poison"](#messaging-failures/h-what-makes-a-message-poison) · [Step 9: health checks, liveness vs readiness](#services-observability/h-step-9-health-checks-liveness-vs-readiness)

### Q447. Cache warm-up no longer blocks start-up in .NET 10

> **Scenario.** A hospital staff scheduling API moves to .NET 10. A worker that loads its rules cache in a blocking way at the top of `ExecuteAsync` no longer delays start-up. Pods pass readiness checks and serve wrong shift rules for 15 seconds after every deployment. What changed in the host, and where should required start-up work go?

> **The idea:** From .NET 10, `ExecuteAsync` runs in the background from its first line. Work that must finish before serving needs another place.

#### Architectural answer

**1. Root cause / core challenge**

The idea in the question is correct. The .NET 10 breaking changes page says `BackgroundService` now runs **all** of `ExecuteAsync` on a background thread. Before .NET 10, the synchronous part before the first `await` ran on the main thread during start-up. It stopped the other services from starting until it finished.

The team depended on that accident without knowing it:

- Learn says the `StartAsync` methods of hosted services run **before** the server starts, one after another. In .NET 8, the synchronous warm-up ran inside `BackgroundService.StartAsync`. So Kestrel did not listen until the cache was full, and the readiness probe could not pass early.
- In .NET 10, `StartAsync` returns at once. Kestrel listens, and the readiness probe (which checks nothing about the cache) passes. Requests then read an empty or default set of rules for about 15 seconds.
- The order was never a promise. A warm-up written as `await LoadAsync()` would have had the same bug on .NET 8.

The second fault is that the API **returns a default** when the cache is empty, instead of refusing. Wrong rosters (staff shift plans) are worse than a 503.

To prove it:

- Log the time the cache finished loading and the time of the "Now listening" message. Compare them between the .NET 8 and .NET 10 images.
- In the first 20 seconds after a pod starts, count responses whose rules version is null or default.

**2. Production architectural fix**

1. **Refuse when not ready (fail closed) now.** If the cache has no loaded version, the rules endpoints return 503 with `Retry-After`. Never return default values.
2. **Move required work to a place where start-up waits for it.** The breaking change page names the options. Use the constructor, or override `StartAsync` and do the work before calling `base.StartAsync`. Or use `IHostedLifecycleService` (`StartingAsync` runs before every `StartAsync`), or a plain `IHostedService`. Prefer a small `IHostedService`, registered first, that awaits the load with a time limit.
3. **Make readiness check the real condition too.** Add a health check with the tag `ready` that reports Unhealthy until the cache has a version. Point the readiness probe at `/healthz/ready`. Keep the liveness check free of dependencies. This is Learn's `StartupHealthCheck` pattern. It protects you even if someone later makes services start at the same time.
4. **Put a limit on start-up.** Set a timeout on the load. If it fails, the host fails to start and the rollout stops, instead of hanging.
5. **Guardrail.** Add an integration test that starts the host, sends a request at once and checks for either the correct version or a 503. Read the .NET breaking changes page for every runtime upgrade.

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

- **Blocking start-up** makes pods start listening later. The limits of the readiness and start-up probes must allow for the load time, or pods restart during warm-up.
- **Only a readiness check** lets the server listen early, so you can still see it in metrics. But anything that calls a pod without checking readiness still needs the 503 check.
- **`ServicesStartConcurrently = true`** makes start-up faster, but removes the order that step 2 depends on. Then the health check becomes essential.
- **Loading on the first request (lazy loading)** avoids the start-up cost. But it moves the delay and the failure onto a user.

#### Follow-up question and quick answer

> **Follow-up:** The rules change during the day. Does warm-up at start-up keep the data fresh?
>
> **Quick answer:** No. It only closes the period when the cache is empty. Refresh on a timer or a change event, and swap the whole rule set in one step. Put the rules version on every response. Keep serving the last good version if a refresh fails, with an alert. Measure how old the data is, so it does not surprise you. Keeping hosted worker failures apart is covered in [Q446](#sa-m09/h-q446-one-poison-message-stops-every-mortgage-pod).

> 🔗 **Go deeper:** [Probes: three questions, three consequences](#k8s-pod-lifecycle/h-probes-three-questions-three-consequences) · [Step 9: health checks, liveness vs readiness](#services-observability/h-step-9-health-checks-liveness-vs-readiness)

### Q448. Ten-minute batches killed on every deployment

> **Scenario.** A pensions company's yearly statement worker on AKS processes 10-minute batches. On every deployment, the host shutdown timeout and the pod grace period both run out mid-batch. Re-run batches send duplicate statements. How do you design clean shutdown, checkpoints and timeouts across app and platform?

> **The idea:** A job longer than the shutdown time will be cut off. Save progress as you go, and make re-runs harmless.

#### Architectural answer

**1. Root cause / core challenge**

Two 30-second timers are racing against a job that takes 10 minutes, and the job is not safe to run again.

- **The host timer.** `HostOptions.ShutdownTimeout` is 30 seconds by default (5 seconds in .NET 5 and earlier). On SIGTERM, the host cancels `stoppingToken` and waits for `ExecuteAsync`. When the time runs out, Learn says the remaining services stop "even if they're still processing".
- **The platform timer.** Kubernetes' `terminationGracePeriodSeconds` is 30 seconds by default, and a `preStop` hook (a command run before stopping) uses part of that time. After it, the kubelet sends SIGKILL. With both set to 30 seconds, the host's timer starts a little later. So SIGKILL usually comes first, and even the clean-up logging is lost.
- **The real bug: progress is saved per batch.** Progress (the checkpoint) is saved only when a batch finishes. A batch killed at minute 7 starts again from the beginning and sends every statement again that it already sent. No timeout setting fixes that, because a node failure or OOMKill never gives you any time to stop.

To prove it, join the `Killing` events in the pod events or AKS control plane logs with the log of sent statements. The first and second send times of each duplicate should be on either side of a deployment. Every duplicated batch should have a start time with no completion record.

**2. Production architectural fix**

1. **Make sending idempotent first.** Each statement has a key that is always the same for the same statement, such as `stmt:{memberId}:{taxYear}:{version}`. The sender records the key in a "sent" table with a unique constraint. It checks the key before calling the print or email provider. Pass the key to the provider if the provider supports it. Running again then does no harm, as in [Q202](#sa-m05/h-q202-crash-safe-payout-steps-and-idempotent-transfers).
2. **Save progress per item, not per batch.** Workers take small units for a limited time (lease), for example 50 members. They mark each statement as sent as they go. A restarted pod continues from the saved position (cursor) and skips keys already sent.
3. **On SIGTERM, stop taking new work and finish the current item.** `stoppingToken` stops new claims. The current item gets its own short time limit, well under the shutdown timeout.
4. **Line up the timers.** Set the item time limit below `ShutdownTimeout`. Set `terminationGracePeriodSeconds` above `preStop` plus `ShutdownTimeout` plus some spare time. For example (illustrative): 20-second items, 45-second host timeout, 60-second grace period. Don't raise the grace period to 11 minutes: it slows every rollout and node drain (emptying a node), and still does not protect against SIGKILL.
5. **Keep the yearly run away from deployments.** Run it as a KEDA `ScaledJob` or a Kubernetes Job. By default, when the ScaledJob changes, KEDA stops the existing Jobs. With `rollout.strategy: gradual`, running Jobs are left alone and only new ones use the new settings. See [Q98](#sa-m02/h-q98-nine-hour-nightly-job-draining-service-bus) for how to size such jobs.
6. **Guardrail.** Alert on any statement key sent twice (expect zero). Run a chaos test that kills a worker in the middle of a batch and checks that there are no duplicates.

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

*Shutdown becomes a short wait with a limit, and correct results come from the keys, not from finishing in time.*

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

- **Saving progress per item** adds one write per statement. At the volume of yearly statements, that is cheap compared with a duplicate letter posted to a pensioner.
- **A "sent" table** must be kept as long as a re-run is possible, and needs a rule for how long to keep it.
- **Jobs instead of a long-running worker** separate the batch from deployments. But they add job history, retry limits and a separate scaler to run.
- **A longer grace period** is fine for items that take minutes, but it delays node upgrades. Size it for one item, not for a batch.

#### Follow-up question and quick answer

> **Follow-up:** The print provider takes 90 seconds to reply and has no idempotency key. What now?
>
> **Quick answer:** Write what you plan to send to an outbox before you call. Put your statement key in the provider's reference field. If the result is unknown, ask the provider by reference before you send again. The item time limit can then be short, because you resolve an interrupted send by looking it up, not by waiting.

> 🔗 **Go deeper:** [The termination sequence: the race behind the 15-second errors](#k8s-pod-lifecycle/h-the-termination-sequence-the-race-behind-the-15-second-errors) · [The rules for idempotency keys](#messaging-delivery/h-the-rules-for-idempotency-keys) · [Q257. Receive-and-delete jobs lost in a node-pool upgrade](#sa-m06/h-q257-receive-and-delete-jobs-lost-in-a-node-pool-upgrade)

### Q449. Captive scoped tariff rules in a hosted service

> **Scenario.** A ferry company's price worker, a `BackgroundService`, takes a scoped price rules service in its constructor. Scope checks run only in Development. So production has used rules loaded at start-up for four months and charges too little after every price change. What is the root cause? What is the correct pattern of one scope per loop?

> **The idea:** A singleton that keeps a scoped service keeps it for the life of the app. Create a new scope for each loop.

#### Architectural answer

**1. Root cause / core challenge**

This is a **captive dependency** (a short-lived service held for ever by a long-lived one). `AddHostedService` registers the worker as a **singleton**, and Learn says no scope is created for a hosted service by default.

The scoped tariff (price rules) service was created from the root provider when the worker was built. It then lived as long as the process. Learn's service lifetimes page warns that getting a scoped service from a singleton "causes the scoped service to behave like a singleton".

The rules loaded at start-up were used until the next deployment. So every tariff change between deployments was not applied to prices.

Why nothing caught it:

- The default builders turn on **scope validation and `ValidateOnBuild` only when the environment is Development**. In Development, getting the scoped service from the root throws an error, so the error should have appeared there. If it did not, the usual reasons are a custom environment name (such as "Local") or the worker being switched off locally. Find out which.
- The service probably also holds a `DbContext`, which is scoped too. So one change tracker is shared across four months of loops. That brings growing memory, old tracked objects and thread safety risk.

To prove it:

- Log the tariff version used in each pricing run. It should stay the same between deployments and change only at a deployment.
- Compare fares with the dates when each tariff took effect, to measure how much was under-charged.
- Start the service with `ValidateScopes` on. Expect an `InvalidOperationException` that names the worker and the service.

**2. Production architectural fix**

1. **Contain.** Restart the workers to load today's tariff, and check the under-charged bookings with the finance team. Whether to bill customers again is a business decision, not a technical one.
2. **Create a scope for each piece of work.** Inject `IServiceScopeFactory`. In each loop, create an async scope, get the tariff service and pricer from it, do the work, and dispose the scope. This is Learn's documented pattern for scoped services in a `BackgroundService`.
3. **Make freshness clear in the code.** Inside the scope, load the rules by version: check a cheap version number or ETag, and reload only when it changes. Or clear the cache on a "tariff published" event. If you need only plain configuration, use `IOptionsMonitor<T>`, which is a singleton that returns current values. `IOptionsSnapshot<T>` is scoped and cannot be injected into a singleton.
4. **Validate in every environment.** Turn on `ValidateScopes` and `ValidateOnBuild` in production too. A captive dependency then fails at start-up, not after four months.
5. **Guardrail.** Put the tariff version on every price. Alert when the version in use is more than one cycle behind the latest published version. Add a CI test that builds the host with validation on.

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

- **A scope for each loop** costs a few allocations and one `DbContext` per loop. That is very small when the loop runs every 30 seconds. At thousands of loops a second, use one scope per batch instead.
- **Validation in production** adds a little start-up time. `ValidateOnBuild` also builds every registration. So factory methods with side effects show up early, and that is a good thing.
- **Reloading only when the version changes** adds a cheap query in each cycle. Clearing on an event removes the regular checking. But it adds a message path that can fail too, so keep a slow timer as a safety net.

#### Follow-up question and quick answer

> **Follow-up:** Could you just register the tariff service as a singleton with its own refresh timer?
>
> **Quick answer:** You could, if it holds no scoped dependencies and is thread safe. It must load a complete rule set and swap it in one step. But then you have built `IOptionsMonitor` again by hand, and any `DbContext` inside it is captive again. Keep data access scoped, and cache only the unchanging copy of the rules as a singleton.

> 🔗 **Go deeper:** [Step 10: reconciliation, the safety net](#services-resilience/h-step-10-reconciliation-the-safety-net)

### Q450. Resumable and provable GDPR erasure across stores

> **Scenario.** A government records platform runs GDPR data deletion as a background service. When pods stop mid-run, `ExecuteAsync` accepts the cancel and exits. Some people are deleted from the case store but still in search indexes and exports. What is the legal risk? How do you make deletion restartable and provable?

> **The idea:** Deletion across several stores is one operation with no transaction. Record progress durably so it can resume and be proved.

#### Architectural answer

**1. Root cause / core challenge**

Erasing data (deleting a person's data) from several stores is **one operation spread over systems, with no transaction**. The worker kept its progress only in memory. Obeying the cancel was correct. The design made cancelling unsafe.

- **The steps do not happen as one.** Deleting from the case store, the search index and the export area takes three separate calls. A stop between them leaves it half done.
- **The worker deletes from the system of record first** (the main, official store). If the next run finds its work by searching the case store, a citizen already removed there will **never be found again**. The copies in search and exports stay for ever with no owner.
- **There is no proof.** Nothing records which stores were cleaned, when, or how that was checked.

The compliance risk is real. Confirm the exact position with your DPO and legal advisers. The ICO says you must act on an erasure request "without undue delay", and at the latest within one month.

This can be extended by two months for complex requests. You must also tell those you shared the data with, unless that is impossible or takes too much effort. Suppose you tell a citizen their data is erased while search still returns it.

Then you are still processing data with no lawful basis. You also cannot show that you follow the rules, as the accountability principle requires.

To measure the size of the problem, look for people with an erasure request. Find those who are gone from the case store but still appear in the search index or export lists (manifests).

**2. Production architectural fix**

1. **Contain.** Check every past erasure request against search, exports and caches. Finish the missing steps. Decide with the DPO whether any incident must be reported.
2. **Save the request safely before you delete anything.** Keep an erasure ledger (a record table). It holds the request ID, a salted hash or replacement key for the person and the due date. It has one row for each store's step, with status, attempts and times. The ledger, not the case store, drives the work.
3. **Delete the copies first and the system of record last.** Clear search, exports and caches, then the case store. The work list then survives a stop, and no copy lives longer than its source.
4. **Make every step idempotent.** Each step is "delete by key", and it succeeds if the item is already gone. A resumed run can safely repeat steps. This saves each step as in [Q202](#sa-m05/h-q202-crash-safe-payout-steps-and-idempotent-transfers).
5. **Resume using leases.** Workers claim requests with a lease (a claim that expires). On SIGTERM, a worker finishes the current step and releases the lease, and any pod can pick up the request. You can also use a Durable Functions orchestration if you want the steps and state managed for you.
6. **Check first, then record that it is complete.** Search every store again for the person's key. Record the proof (store, query, number of results, time). Only then mark the request complete and reply to the citizen. Tell those who received exports. Keep backups "beyond use", as the ICO calls it, and keep a list of erasures to apply again after a restore. Stores that keep all events (event sourced) need crypto-shredding (deleting the encryption key so the data cannot be read): see [Q223](#sa-m05/h-q223-crypto-shredding-erasure-across-projections-and-a-lake).
7. **Guardrail.** Alert on requests close to their due date. Run a weekly job that picks some completed requests and checks every store again.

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

*The ledger survives every stop. A request reaches Completed only after the check, so "erased" is a fact you can prove.*

**3. Key trade-offs**

- **The ledger keeps a small trace of the person.** Keep only a salted hash and dates. Agree with the DPO how long to keep it as proof of compliance.
- **Deleting copies first** means a short time when the case exists but cannot be found by search. That is the safe direction.
- **Check queries** add load, and code for every new store. Make "has an erasure step and a checker" part of the "definition of done" (the list of what finished means) for any new store.
- **Durable Functions or a ledger table:** the orchestrator gives you replay and timers but adds a framework. A table with leases is simpler for a small number of steps.

#### Follow-up question and quick answer

> **Follow-up:** Next quarter, a new analytics team will copy case data into a data lake. How does erasure stay complete?
>
> **Quick answer:** Make registration a required step before anything else. No new store receives personal data until it is in the erasure list (catalogue) with a delete step and a checker. The ledger plans its steps from that list. A scan of where data flows (data lineage) that finds unregistered copies blocks the release.

> 🔗 **Go deeper:** [The Saga pattern](#services-resilience/h-the-saga-pattern) · [Step 10: reconciliation, the safety net](#services-resilience/h-step-10-reconciliation-the-safety-net)


> **Module 9 is complete.** The answers continue in [Module 10 answers · .NET Web APIs, Data Access & High-Throughput Services](#sa-m10).

## Summary

- Don't block on async work, and release every lock or permit you take.
- Pass cancellation through, and await work so errors can't disappear.
- Most leaks come from long-lived references and missing disposal.
- Size memory for the container, counting more than the managed heap.
- Anything held only in process memory can be lost.

## Next steps

- [Module 10 answers, .NET APIs and data access](#sa-m10)
- [Index Part 2, Modules 6 to 10](#sa-index-2)
- [Module 20 answers, observability and live debugging](#sa-m20)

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
