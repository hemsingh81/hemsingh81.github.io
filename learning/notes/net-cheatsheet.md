---
title: Cheat sheet and .NET on Azure decision matrix
track: .NET & Azure
date: 2026-12-12
summary: One page to keep open in design reviews, incidents and interviews, with the .NET support calendar and upgrade checklist, async rules, DI lifetimes, the EF Core query-shape chooser, HttpClient and resilience defaults, caching and credential choosers, the hosting matrix, an AOT readiness checklist, Aspire at a glance, a pipeline YAML skeleton, the test-type chooser and a diagnostics command card.
---

## In short

This is the page ParcelPath's engineers keep pinned during peak. It doesn't teach. The chapters do that. It **decides**: which .NET version, which DI lifetime, which query shape, which timeout, which cache, which credential, which host, which test, which diagnostic command. Every section ends with the chapter that explains why.

Four things on this page settle most arguments:

1. **The support calendar.** .NET 8 and .NET 9 both left support on 10 November 2026. Eleven of ParcelPath's 40 services were still on .NET 8 when you arrived on 1 December. That isn't a backlog item; it's an unpatched estate.
2. **The resilience defaults table.** Most "the carrier API took us down" stories are a retry policy nobody read. The standard handler's numbers are printed below, with the arithmetic that turns them into a retry storm.
3. **The hosting matrix.** App Service, Container Apps, Functions and AKS each win somewhere. The matrix says where, for a .NET team.
4. **The diagnostics command card.** The four `dotnet-*` tools with the profile names and options that exist *today*. Half the blog posts you'll find still use `--profile cpu-sampling` with `dotnet-trace collect`, which no longer exists for that verb.

Platforms move. As of 12 December 2026: .NET 10 is the current LTS, .NET 11 shipped on 10 November 2026 as an STS release, C# 14 ships with .NET 10 and C# 15 with .NET 11, EF Core 10 is the LTS data layer, and Aspire is at 17.0.1. Defaults change between minor versions, so treat everything here as a starting point and check the current docs before you build.

## How to use this page

| You're asking | Go to |
|---|---|
| "Which .NET version, and what does the upgrade involve?" | [Support lifecycle and the upgrade checklist](#net-cheatsheet/h-support-lifecycle-and-the-upgrade-checklist) |
| "Why does the API stall when the thread count climbs?" | [Async, threads and memory](#net-cheatsheet/h-async-threads-and-memory-do-and-don-t) |
| "Singleton, scoped or transient?" | [DI lifetimes and the middleware order](#net-cheatsheet/h-asp-net-core-di-lifetimes-and-the-middleware-order) |
| "Include, split query, projection or raw SQL?" | [The EF Core query-shape chooser](#net-cheatsheet/h-the-ef-core-10-query-shape-chooser) |
| "What timeout and retry should this client have?" | [HttpClient and resilience defaults](#net-cheatsheet/h-httpclient-and-resilience-defaults) |
| "Memory cache, HybridCache, output cache or Redis?" | [The caching chooser](#net-cheatsheet/h-the-caching-chooser) |
| "Which credential in production?" | [The credential chooser](#net-cheatsheet/h-the-credential-chooser-and-azure-sdk-rules) |
| "App Service, Container Apps, Functions or AKS?" | [The hosting chooser](#net-cheatsheet/h-the-hosting-chooser) |
| "Can this service go Native AOT?" | [AOT readiness checklist](#net-cheatsheet/h-native-aot-readiness-checklist) |
| "What does Aspire do, and what doesn't it do?" | [Aspire at a glance](#net-cheatsheet/h-aspire-at-a-glance) |
| "What should a pipeline look like?" | [Pipeline YAML skeleton](#net-cheatsheet/h-azure-devops-pipeline-yaml-skeleton) |
| "Which kind of test catches this bug?" | [The test-type chooser](#net-cheatsheet/h-the-test-type-chooser) |
| "The pod is slow, hung or leaking. What do I run?" | [Diagnostics command card](#net-cheatsheet/h-the-diagnostics-command-card) |
| "Give me the whole thing on one table." | [The .NET on Azure decision matrix](#net-cheatsheet/h-the-net-on-azure-decision-matrix) |

### The numbers everyone quotes

| Number | Value | Where it comes from |
|---|---|---|
| Peak tracking lookups | 9 million an hour (illustrative), about 2,500 a second | Retailer tracking pages plus mobile push, peak week |
| Services | 40: 37 on Azure Container Apps, 2 on App Service, 1 Functions app (`label-print`) | Mostly ASP.NET Core APIs and workers |
| Services you'll hear named | `tracking-api`, `scan-ingest-worker`, `carrier-gateway`, `booking-api`, `retailer-config-api`, `webhook-dispatcher`, `label-print` | The [ParcelPath story](#net-story) |
| Services on .NET 10 at the start | 29 | |
| Services on .NET 8 at the start | 11 | Out of support since 10 November 2026 |
| Tracking API p99 target | 300 ms | Sumedha Bhosle's SLO |
| Tracking API p99 at the opening incident | 14 s | [The ParcelPath story](#net-story) |
| Your first day | Tuesday 1 December 2026 | |
| Peak week starts | Tuesday 15 December 2026 | |

## Support lifecycle and the upgrade checklist

### LTS and STS at a glance

Even-numbered releases are **LTS** (three years). Odd-numbered releases are **STS**, now supported for two years. A new major version ships every November.

| Version | Type | Released | Latest patch (as of 12 Dec 2026) | End of support |
|---|---|---|---|---|
| .NET 11 | STS | 10 November 2026 | 11.0.1 (8 December 2026) | 14 November 2028 |
| .NET 10 | LTS | 11 November 2025 | 10.0.16 (8 December 2026) | 14 November 2028 |
| .NET 9 | STS | 12 November 2024 | 9.0.23 (final) | **10 November 2026** |
| .NET 8 | LTS | 14 November 2023 | 8.0.34 (final) | **10 November 2026** |
| .NET 6 | LTS | 8 November 2021 | 6.0.36 (final) | 12 November 2024 |

```mermaid
gantt
  title .NET support windows, as of December 2026
  dateFormat YYYY-MM-DD
  axisFormat %Y
  section LTS
  NET 8 LTS, ended :done, n8, 2023-11-14, 2026-11-10
  NET 10 LTS, current :active, n10, 2025-11-11, 2028-11-14
  section STS
  NET 9 STS, ended :done, n9, 2024-11-12, 2026-11-10
  NET 11 STS :n11, 2026-11-10, 2028-11-14
```

> **Aha!** Since STS moved to 24 months, .NET 10 and .NET 11 end support on the *same day*. Picking .NET 11 buys new features, not a longer runway. That's why ParcelPath standardises on .NET 10 and lets a team opt into 11 only with a reason.

### Which version should this service run?

| Situation | Run | Why |
|---|---|---|
| Any production service today | **.NET 10** | Current LTS, longest runway, what EF Core 10 and Aspire 17 require |
| A service that needs a specific .NET 11 feature | .NET 11, with a named owner | Same end date as 10; you take on one extra major upgrade later |
| Still on .NET 8 or 9 | Upgrade now | No security patches since 10 November 2026 |
| Azure Functions on the in-process model | Move to the **isolated worker** on .NET 10 | In-process support ended on 10 November 2026 |
| A shared library used by both old and new services | Multi-target, for example `net10.0;netstandard2.0` | Lets consumers upgrade on their own schedule |

### The .NET 8 to .NET 10 upgrade checklist

The 11 services are branched and tested on .NET 10 in staging before the 15 December freeze, then shipped in waves in January 2027: the tracking-path services first, `label-print` to the isolated worker alongside them, the two App Service APIs last.

1. **Pin the SDK.** Add or update `global.json` to a 10.0.1xx SDK so every laptop and agent builds the same way.
2. **Change the target.** `<TargetFramework>net10.0</TargetFramework>`. Turn on `<TreatWarningsAsErrors>` for the new analyser warnings only after the first green build.
3. **Update packages together.** `Microsoft.Extensions.*`, `Microsoft.AspNetCore.*` and `Microsoft.EntityFrameworkCore.*` move to 10.x as a set. Mixed majors are the most common upgrade failure.
4. **Check for vulnerable and stale packages.** Run `dotnet list package --vulnerable` and then `dotnet list package --outdated`, as two separate commands.
5. **Read the breaking-change pages** for .NET 10, ASP.NET Core 10 and EF Core 10 before you fix a single test. Three that bite ParcelPath:
   - **Container base images:** the `10.0` tags are Ubuntu 24.04 ("noble"). Debian images aren't shipped for .NET 10 at all, so any Dockerfile using a `-bookworm-slim` tag needs a new base.
   - **EF Core 10 on Azure SQL:** with `UseAzureSql` or compatibility level 170, JSON columns default to the new `json` type, and the first migration converts existing `nvarchar` JSON columns. Plan it as a schema change, not a package bump.
   - **EF Core 10 parameterised collections:** `ids.Contains(x.Id)` now translates to padded scalar parameters by default, not `OPENJSON`. Query plans change; watch the hot queries.
6. **Re-run the load test** against the p99 target (300 ms), not just the unit tests. GC, thread pool and JIT changes show up under load, not in CI.
7. **Rebuild the image** on the new base, scan it, and check its size against the old one.
8. **Deploy behind a revision split** (Container Apps) or a slot swap (App Service), watch the error and latency SLIs for one traffic peak, then promote.
9. **Delete the old target.** Remove `net8.0` from multi-target lists once nothing consumes it.

> **Watch out!** "It compiles on .NET 10" isn't "it's upgraded". The upgrade is done when the service runs the new image in production, the old image is gone from the registry's deploy path, and the support dashboard shows zero services on an unsupported runtime.

### C# 14 in one table

| Feature | One line | Use it for |
|---|---|---|
| Extension members | `extension(T x) { ... }` blocks add extension properties, static extension members and operators | Readable helpers on types you don't own |
| `field` keyword | Refer to the compiler-generated backing field inside an accessor | Validation in setters without a hand-written field |
| Null-conditional assignment | `customer?.Order = GetCurrentOrder();` | Removes `if (x is not null)` boilerplate; `++` and `--` aren't allowed |
| `nameof` with unbound generics | `nameof(List<>)` is `"List"` | Logging and diagnostics |
| Implicit span conversions | Arrays and spans convert more naturally | Allocation-free parsing on hot paths |
| Modifiers on simple lambda parameters | `(text, out result) => ...` without types | Delegates with `out` or `ref` parameters |
| Partial constructors and events | Source generators can supply the implementation | Generator-heavy code |
| User-defined compound assignment | Overload `+=` directly | Numeric and buffer types that mutate in place |

Depth: [Ch 1 · What's new in .NET 10 and C# 14](#net-modern-dotnet).

## Async, threads and memory: do and don't

### Async do and don't

| Do | Don't | Why |
|---|---|---|
| `await` all the way from the endpoint to the I/O call | `.Result`, `.Wait()` or `GetAwaiter().GetResult()` on a request path | Sync-over-async parks a pool thread per request; at 2,500 lookups a second the pool can't inject threads fast enough. This was the 14 s p99 |
| Accept a `CancellationToken` and pass it to every async call | Ignore `HttpContext.RequestAborted` | Abandoned requests keep doing database work |
| Use `Task.WhenAll` for independent calls, with a bound | Fire 50 calls at once per request | Fan-out multiplies load on the carrier API |
| Use `Parallel.ForEachAsync` with `MaxDegreeOfParallelism` | `Parallel.ForEach` with an async lambda | The async lambda becomes `async void`; nothing waits for it |
| Use `Channel<T>` or a `BackgroundService` for queued work | `Task.Run` fire-and-forget from a request | Unobserved exceptions, lost work on shutdown |
| Use `SemaphoreSlim.WaitAsync` and release in `finally` | `lock` around an `await` | It doesn't compile for a reason; a monitor can't span an await |
| Use `ValueTask` only on hot paths that often complete synchronously | Await a `ValueTask` twice, or store it | A pooled `ValueTask` may already be reused |
| Use `ConfigureAwait(false)` in libraries | Worry about it in ASP.NET Core app code | ASP.NET Core has no synchronisation context |

```csharp
// The tracking API's fix, in shape: async end to end, cancellation flows down.
app.MapGet("/track/{parcelId}", async (string parcelId, ITrackingService svc, CancellationToken ct) =>
    await svc.GetAsync(parcelId, ct) is { } view ? Results.Ok(view) : Results.NotFound());
```

> **Interview tip:** When asked "how do you spot thread pool starvation?", say three things: `dotnet.thread_pool.queue.length` climbing in `dotnet-counters`, `dotnet.thread_pool.thread.count` creeping up slowly, and a hang dump where most threads sit in `Task.Wait` or `GetResult`. Then say how you'd find the blocking call, not how you'd raise the minimum thread count.

### GC and container settings

| Setting | Default | When to change it |
|---|---|---|
| GC flavour for ASP.NET Core apps | Server GC (the Web SDK sets it) | Workstation only for tiny sidecars |
| DATAS (dynamic adaptation) | On by default since .NET 9 (with Server GC) | Turn off with `DOTNET_GCDynamicAdaptationMode=0` only if you've measured that burst latency suffers |
| Heap hard limit in a container with a memory limit | The larger of 20 MB or 75% of the container limit (`GCHeapHardLimitPercent`) | Lower it when the pod also holds large native buffers |
| Large object heap threshold | 85,000 bytes | Rarely; fix the allocation instead |
| `DOTNET_GCConserveMemory` | 0 (off); valid 1 to 9 | Memory-tight pods; start between 5 and 7 |

> 🔗 **Deep dive:** The production versions of these failures are worked answers in the Solution Architect encyclopedia: [Q401 · sync-over-async starves the thread pool](#sa-m09/h-q401-sync-over-async-starves-the-checkout-thread-pool), [Q428 · OOMKilled with a small managed heap](#sa-m09/h-q428-oomkilled-with-a-small-managed-heap) and [Q435 · two-vCPU or eight-vCPU pods](#sa-m09/h-q435-two-vcpu-or-eight-vcpu-pods-for-a-net-api).

Depth: [Ch 2 · Async, threads and memory](#net-async-memory).

## ASP.NET Core: DI lifetimes and the middleware order

### DI lifetime chooser

| Lifetime | One instance per | Use it for | Never |
|---|---|---|---|
| **Singleton** | Application | Stateless, thread-safe services; Azure SDK clients; `HybridCache`; options monitors; compiled-query holders | Capture a scoped service, such as a `DbContext`, in its constructor |
| **Scoped** | Request (or explicit scope) | `DbContext` (the `AddDbContext` default), unit-of-work, per-request user context | Resolve from the root provider or from a singleton |
| **Transient** | Resolution | Lightweight, stateless helpers; typed `HttpClient` consumers | Hold expensive resources or anything `IDisposable` you create in large numbers |

**The captive-dependency rule:** a service may depend on services with the *same or longer* lifetime, never shorter. A singleton holding a scoped `DbContext` keeps the first request's context for ever. That's the bug that showed one retailer another retailer's logo and returns address in [Ch 3](#net-aspnetcore).

```csharp
// A singleton that genuinely needs scoped work creates its own scope.
public sealed class DepotWarmup(IServiceScopeFactory scopes) : BackgroundService
{
    protected override async Task ExecuteAsync(CancellationToken ct)
    {
        await using var scope = scopes.CreateAsyncScope();
        var db = scope.ServiceProvider.GetRequiredService<TrackingDb>();
        // ... use db, then let the scope dispose it
    }
}
```

| Safety net | Default | ParcelPath rule |
|---|---|---|
| Scope validation (`ValidateScopes`) | On in the Development environment | Also on in CI integration tests |
| Build-time validation (`ValidateOnBuild`) | On in the Development environment | Also on in CI integration tests |
| Typed `HttpClient` captured in a singleton | Not detected | Inject `IHttpClientFactory`, or set `PooledConnectionLifetime` |

### The middleware order

Order matters because each middleware only sees what earlier ones let through.

```text
UseExceptionHandler / UseStatusCodePages
UseHsts (non-Development only)
UseHttpsRedirection
UseRouting          (explicit when later items need it)
UseCors
UseAuthentication
UseAuthorization
UseRateLimiter      (after UseRouting for endpoint policies)
UseOutputCache      (after CORS, authN and authZ)
Map... endpoints
```

### Minimal API defaults worth knowing

| Thing | Default | What ParcelPath sets |
|---|---|---|
| Rate limiter rejection status | **503** Service Unavailable | `RejectionStatusCode = 429` plus a `Retry-After` header in `OnRejected` |
| Rate limiter scope | Per instance, counters in memory | Per-retailer limits at the gateway; in-process limits only as a backstop |
| OpenAPI | `AddOpenApi()` and `MapOpenApi()`, OpenAPI 3.1 documents in .NET 10 | Document generated at build time and diffed in the pipeline |
| Errors | `AddProblemDetails()` gives RFC 9457-style responses | Every 4xx and 5xx is problem details; no stack traces outward |
| Validation | Built into minimal APIs in .NET 10 with `AddValidation()` | Data annotations on request DTOs; domain rules in the handler |

Depth: [Ch 3 · ASP.NET Core minimal APIs, middleware and DI](#net-aspnetcore).

## The EF Core 10 query-shape chooser

| You need | Use | Watch out for |
|---|---|---|
| A read-only DTO for an API response | **Projection** with `Select` into the DTO, `AsNoTracking` implied | Don't return entities; serialisers can trigger lazy loads |
| One entity plus one collection | `Include`, single query | Fine at small fan-out |
| One entity plus two or more collections | `AsSplitQuery()`, or project each collection separately | Single-query `Include` of several collections is the cartesian explosion; split queries can read inconsistent data without a transaction |
| The same hot query thousands of times a second | `EF.CompileAsyncQuery` | Scalar parameters only; one model |
| Update or delete many rows | `ExecuteUpdateAsync` or `ExecuteDeleteAsync` | Bypasses the change tracker and `SaveChanges` interceptors; in EF 10 the setter can be a normal lambda with `if` statements |
| A left join | The new `LeftJoin` operator | Method syntax only; query syntax doesn't support it yet |
| Optimistic concurrency | A `rowversion` concurrency token | Handle `DbUpdateConcurrencyException`; retry the business operation, not the SQL |
| Something LINQ can't express well | `FromSql` with an interpolated string, or Dapper on the same connection | `FromSqlRaw` with concatenation; EF 10 now warns on it |

```mermaid
flowchart TD
  q1{"Is the result read-only<br/>for a response?"}
  q2{"More than one<br/>collection navigation?"}
  q3{"Run thousands of<br/>times a second?"}
  q4{"Changing many rows<br/>at once?"}
  proj["Projection with Select<br/>into a DTO"]
  split["AsSplitQuery or<br/>separate projections"]
  comp["EF.CompileAsyncQuery<br/>on the projection"]
  bulk["ExecuteUpdateAsync or<br/>ExecuteDeleteAsync"]
  track["Tracked query plus<br/>SaveChangesAsync"]
  q1 -->|"yes"| q2
  q2 -->|"yes"| split
  q2 -->|"no"| q3
  q3 -->|"yes"| comp
  q3 -->|"no"| proj
  q1 -->|"no, I'm writing"| q4
  q4 -->|"yes"| bulk
  q4 -->|"no"| track
```

### EF Core and SqlClient defaults

| Thing | Default | Note |
|---|---|---|
| Query splitting | Single query | Set per query with `AsSplitQuery()`, or globally with `UseQuerySplittingBehavior` |
| `AddDbContextPool` pool size | 1,024 contexts | Pooled contexts are reused: never keep tenant or user state in fields set by `OnConfiguring` |
| SqlClient `Max Pool Size` | 100 connections per pool | 2,500 lookups a second at 20 ms each needs about 50 open connections per instance at once. One slow carrier call inside a transaction drains it |
| `EnableRetryOnFailure` | Off unless you call it; 6 retries, up to 30 s delay when on | Explicit `BeginTransaction` needs `CreateExecutionStrategy().ExecuteAsync(...)` |
| EF internal query cache | `IMemoryCache` with a size limit of 10,240 | Constants instead of parameters fill it; watch the query cache hit-rate metric |
| Logging of inlined constants | Redacted as `?` in EF 10 | `EnableSensitiveDataLogging` only on a developer machine |

### Migrations in the pipeline

1. Generate an **idempotent script** (`dotnet ef migrations script --idempotent`) or a **migration bundle** (`dotnet ef migrations bundle`) at build time.
2. Review the script in the pull request like code.
3. Apply it in its own pipeline stage, with its own approval, **before** the new app version rolls out.
4. Never call `Database.Migrate()` at start-up across replicas.
5. Break destructive changes into expand and contract steps.

> 🔗 **Deep dive:** Expand and contract in general is in [Databases Ch 9 · Expand and contract: the four phases](#db-schema-migrations/h-expand-and-contract-the-four-phases). Production failures: [Q451 · lazy loading turns one statement into 900 queries](#sa-m10/h-q451-lazy-loading-proxies-turn-a-statement-into-900-queries), [Q452 · five Includes and a cartesian explosion](#sa-m10/h-q452-five-includes-and-a-cartesian-explosion), [Q453 · split queries tear totals](#sa-m10/h-q453-split-queries-tear-order-totals-during-an-on-sale) and [Q473 · start-up migrations crash-loop 24 replicas](#sa-m10/h-q473-start-up-migrations-crash-loop-24-replicas).

Depth: [Ch 4 · EF Core 10 data access and performance](#net-efcore).

## HttpClient and resilience defaults

### Which HttpClient pattern

| Pattern | Use when | Lifetime rule |
|---|---|---|
| **Typed client** via `AddHttpClient<TClient>` | One downstream API per class; ParcelPath's default | The client is transient; don't capture it in a singleton |
| **Named client** via `IHttpClientFactory.CreateClient(name)` | A singleton needs to call out | Create a client per operation; it's cheap |
| **Long-lived static `HttpClient`** with `SocketsHttpHandler` | No DI, or a library | Set `PooledConnectionLifetime` (for example 2 minutes) so DNS changes are seen |
| `new HttpClient()` per call | Never | Exhausts sockets and SNAT ports |

| Knob | Default |
|---|---|
| `HttpClient.Timeout` | 100 seconds |
| `IHttpClientFactory` handler lifetime | 2 minutes |
| `SocketsHttpHandler.PooledConnectionLifetime` | Infinite unless you set it |

### The standard resilience handler

`AddStandardResilienceHandler()` from `Microsoft.Extensions.Http.Resilience` stacks five strategies, outermost first:

| Order | Strategy | Default |
|---|---|---|
| 1 | Rate limiter (concurrency) | 1,000 permits, queue 0 |
| 2 | Total request timeout | 30 s, across all attempts |
| 3 | Retry | 3 retries, exponential backoff, jitter on, 2 s base delay; handles 5xx, 408, 429, `HttpRequestException` and `TimeoutRejectedException` |
| 4 | Circuit breaker | Opens at a 10% failure ratio, minimum throughput 100, over a 30 s sampling window; breaks for 5 s |
| 5 | Attempt timeout | 10 s per attempt |

`AddStandardHedgingHandler()` instead uses: total timeout 30 s, hedging (1 to 10 attempts, 2 s delay), then per-endpoint rate limiter, circuit breaker and 10 s attempt timeout.

```mermaid
flowchart LR
  api["carrier-gateway<br/>calls a carrier"]
  rl["1 Rate limiter<br/>1,000 concurrent"]
  tt["2 Total timeout<br/>30 s"]
  rt["3 Retry<br/>3 times, 2 s base"]
  cb["4 Circuit breaker<br/>10 percent over 30 s"]
  at["5 Attempt timeout<br/>10 s"]
  carrier["Carrier API"]
  api --> rl --> tt --> rt --> cb --> at --> carrier
```

**The retry-storm arithmetic.** With the defaults, one slow carrier request can hold a tracking request for up to 30 s, and each incoming request can become up to four outgoing ones. At peak, a carrier that slows to 10 s per call turns 2,500 lookups a second into thousands of concurrent outbound calls, and every one of them holds a socket. That's the Ch 5 crisis.

`carrier-gateway`'s override for carrier calls, in shape:

```csharp
builder.Services.AddHttpClient<CarrierClient>(c => c.BaseAddress = new("https://carrier.example/"))
    .AddStandardResilienceHandler(o =>
    {
        o.AttemptTimeout.Timeout = TimeSpan.FromSeconds(2);
        o.TotalRequestTimeout.Timeout = TimeSpan.FromSeconds(5);
        o.CircuitBreaker.SamplingDuration = TimeSpan.FromSeconds(10); // at least 2x the attempt timeout
        o.Retry.MaxRetryAttempts = 1;
        o.Retry.DisableForUnsafeHttpMethods();                        // no retried label bookings
    });
```

| Rule | Why |
|---|---|
| Attempt timeout below the caller's own budget | A 300 ms p99 API can't wait 10 s for anyone |
| Total timeout below the inbound request timeout | Otherwise retries carry on for a caller who's gone |
| Retries only on idempotent calls | `DisableForUnsafeHttpMethods()` turns them off for POST, PUT, PATCH, DELETE and CONNECT |
| One resilience handler per client | Stacking handlers multiplies retries |
| Circuit breaker sampling at least double the attempt timeout | The options validator rejects anything shorter |

> 🔗 **Deep dive:** Retry budgets, backoff and jitter in general are in [System Design Ch 8 · Retries done right](#sd-resilience/h-retries-done-right-backoff-jitter-and-budgets) and [How bad is a retry storm?](#sd-resilience/h-how-bad-is-a-retry-storm). Strategy order is in [Design Patterns Ch 9 · Polly's rule](#dp-resilience/h-the-order-inside-one-pipeline-polly-s-rule). Socket failures in production: [Q465](#sa-m10/h-q465-httpclient-per-call-exhausts-sockets-on-aks) and [Q987](#sa-m20/h-q987-snat-exhaustion-despite-ihttpclientfactory).

Depth: [Ch 5 · HttpClient, resilience and caching](#net-http-resilience).

## The caching chooser

| Option | Where the data lives | Stampede protection | Cross-instance invalidation | Use it for |
|---|---|---|---|---|
| `IMemoryCache` | This process | No | No | Small, per-instance reference data |
| **`HybridCache`** | Process memory, plus an `IDistributedCache` such as Redis if registered | Yes, per instance: one caller per key runs the factory | Removes from the local and distributed cache; other instances' memory copies stay until they expire | ParcelPath's default for tracking views |
| Output caching | Process memory, or Redis via `AddStackExchangeRedisOutputCache` | Yes, resource locking is on by default | Tag eviction with `EvictByTagAsync` | Whole anonymous GET responses, such as depot lists |
| Response caching | The client and proxies, via HTTP headers | No | No | Static-ish public content |
| `IDistributedCache` direct | Redis | No | Yes, it's shared | Legacy code; prefer `HybridCache` on top |

| Default | `HybridCache` | Output caching |
|---|---|---|
| Expiry | Set `Expiration` and `LocalCacheExpiration` explicitly; don't rely on the defaults | 60 s (`DefaultExpirationTimeSpan`) |
| Size limits | Entry 1 MB (`MaximumPayloadBytes`), key 1,024 characters | Store 100 MB, body 64 MB |
| What's cached | Whatever the factory returns | Only 200 responses to GET or HEAD; not authenticated requests; not responses that set cookies |
| Tags | `RemoveByTagAsync` is logical: older entries are treated as misses | `EvictByTagAsync` |

```csharp
builder.Services.AddHybridCache(o => o.DefaultEntryOptions = new HybridCacheEntryOptions
{
    Expiration = TimeSpan.FromSeconds(30),          // Redis copy
    LocalCacheExpiration = TimeSpan.FromSeconds(10) // in-process copy, shorter
});
```

**Redis on Azure.** Azure Cache for Redis Basic, Standard and Premium retire on 30 September 2028, and new caches in those tiers are already blocked. Enterprise and Enterprise Flash retire earlier, in March 2027 (Microsoft's pages disagree on the exact day; check before you plan). ParcelPath moves to **Azure Managed Redis** in January, after peak.

> **Watch out!** Never put tracking data in the output cache for authenticated retailer calls by overriding the policy without varying the key by retailer. A shared cache key is a data leak with good latency.

> 🔗 **Deep dive:** Patterns, TTLs and stampede fixes in general are in [System Design Ch 6 · .NET: HybridCache as the default](#sd-caching/h-net-hybridcache-as-the-default) and [The cache stampede](#sd-caching/h-6-failure-mode-1-the-cache-stampede-thundering-herd). The Redis migration plan is [Azure Services Q27](#azs-interview-tier2/h-q27-azure-cache-for-redis-is-retiring-how-would-you-plan-horizoncloud-s-migration-to-azure-managed-redis).

Depth: [Ch 5 · HttpClient, resilience and caching](#net-http-resilience).

## The credential chooser and Azure SDK rules

| Where the code runs | Credential | Why |
|---|---|---|
| Container Apps, App Service, Functions | `ManagedIdentityCredential` with the **user-assigned** client ID | Deterministic; fails loudly; no chain to walk |
| AKS pod | `WorkloadIdentityCredential` | Federated token from the cluster |
| Azure DevOps pipeline step | The service connection's **workload identity federation**, via `AzureCLI@2` | No secret stored in the pipeline |
| Developer laptop | `DefaultAzureCredential`, or a `ChainedTokenCredential` of `VisualStudioCredential` and `AzureCliCredential` | Convenience is fine where nobody's waiting |
| Integration tests in CI | The pipeline's federated identity, scoped to test resources | Never a developer's account |
| Anything | Never a client secret in config | It will leak; see the security track |

`DefaultAzureCredential` tries, in order: Environment, Workload Identity, Managed Identity, Visual Studio, Visual Studio Code, Azure CLI, Azure PowerShell, Azure Developer CLI, then Broker. Interactive browser is off by default. Each miss costs time and log noise, and a stray `AZURE_CLIENT_SECRET` on a host silently wins.

```mermaid
flowchart TD
  a{"Running on an Azure<br/>compute service?"}
  b{"Is it an AKS pod<br/>with workload identity?"}
  c{"Is it a pipeline<br/>or another cloud?"}
  mi["ManagedIdentityCredential<br/>user-assigned client ID"]
  wi["WorkloadIdentityCredential"]
  wif["Federated credential<br/>via the service connection"]
  dac["DefaultAzureCredential<br/>developer machines only"]
  a -->|"yes"| b
  b -->|"yes"| wi
  b -->|"no"| mi
  a -->|"no"| c
  c -->|"yes"| wif
  c -->|"no, a laptop"| dac
```

```csharp
TokenCredential credential = builder.Environment.IsDevelopment()
    ? new DefaultAzureCredential()
    : new ManagedIdentityCredential(
        ManagedIdentityId.FromUserAssignedClientId(builder.Configuration["Identity:ClientId"]!));

builder.Services.AddAzureClients(clients =>
{
    clients.AddSecretClient(new Uri(builder.Configuration["KeyVault:Uri"]!));
    clients.AddServiceBusClientWithNamespace(builder.Configuration["ServiceBus:Namespace"]!);
    clients.UseCredential(credential);
});
```

If you must keep `DefaultAzureCredential` in shared code, set `AZURE_TOKEN_CREDENTIALS` on the host: `prod` keeps only the deployed-service credentials, `dev` keeps only developer tools, and a single credential name such as `ManagedIdentityCredential` (Azure.Identity 1.15.0 and later) pins the chain to one.

| Azure SDK rule | Default or fact |
|---|---|
| Client lifetime | Clients are thread-safe: one singleton per resource, never per request |
| Azure.Core retry | 3 retries, exponential, 0.8 s base delay, 1 minute maximum delay, 100 s network timeout |
| Key Vault access model | Azure RBAC for new vaults; grant `Key Vault Secrets User` per vault or per secret |
| App Configuration refresh | Every 30 s by default (`SetRefreshInterval`), triggered by requests through `UseAzureAppConfiguration()`; read values through `IOptionsSnapshot<T>` or `IOptionsMonitor<T>`, not `IOptions<T>` |
| Token fetch at start-up | Warm it in a hosted service, not lazily in the first request |

> **War story:** ParcelPath's 40-second start-up in [Ch 6](#net-azure-sdk-identity) was `DefaultAzureCredential` in production walking past an environment credential with an expired secret left on the host, then waiting on endpoints that didn't exist in that container. Nobody chose that secret. The chain chose it for them.

> 🔗 **Deep dive:** How managed identity tokens are issued and cached is in [Security Ch 4 · DefaultAzureCredential vs ManagedIdentityCredential](#sec-managed-identity/h-defaultazurecredential-vs-managedidentitycredential) and the [managed identity chooser](#sec-cheatsheet/h-managed-identity-system-assigned-or-user-assigned). The lazy-token failure in production is [Q402](#sa-m09/h-q402-lazy-token-fetch-stalls-new-app-service-instances).

Depth: [Ch 6 · The Azure SDK, passwordless identity and configuration](#net-azure-sdk-identity).

## The hosting chooser

| Question | App Service | Container Apps | Functions (isolated worker) | AKS |
|---|---|---|---|---|
| **What you ship** | Code or a container | A container | Functions code | Containers plus Kubernetes manifests |
| **Scale model** | Instances, autoscale rules | Replicas with KEDA-based rules, scale to zero | Event-driven; Flex Consumption or Premium | Pods, HPA, KEDA, cluster autoscaler |
| **Deploy safety** | Deployment slots and swap | Revisions with traffic splitting | Slots on some plans | Whatever you build: rollouts, Gateway API weights |
| **What you run** | Nothing below the app | Nothing below the app; environments and workload profiles | Nothing below the app | The cluster, upgrades, node pools, add-ons |
| **Best for at ParcelPath** | The two older web apps, until they move | The other 37 services; the default | `label-print` on queue triggers | Nothing yet; a candidate only if they need what ACA hides |
| **.NET specifics** | Built-in runtime stacks or containers | Any image; chiseled images welcome | Isolated worker on .NET 10; in-process support ended 10 November 2026 | Any image |
| **Choose against it when** | You need many small services or scale to zero | You need cluster-level control, custom operators or DaemonSets | Long-running HTTP APIs with steady traffic | The team can't staff a platform |

```mermaid
flowchart TD
  q1{"Triggered by events,<br/>short-lived work?"}
  q2{"Needs Kubernetes APIs,<br/>operators or node control?"}
  q3{"One web app with<br/>no container pipeline?"}
  fn["Azure Functions<br/>isolated worker"]
  aks["Azure Kubernetes Service"]
  app["App Service"]
  aca["Azure Container Apps"]
  q1 -->|"yes"| fn
  q1 -->|"no"| q2
  q2 -->|"yes"| aks
  q2 -->|"no"| q3
  q3 -->|"yes"| app
  q3 -->|"no"| aca
```

**Functions dates to know.** In-process model support ended on 10 November 2026. The Linux Consumption plan retires on 30 September 2028 and gets no new language stacks; Flex Consumption is the replacement, and it's Linux-only.

### Image and start-up quick reference

| Lever | Default or fact | Effect |
|---|---|---|
| Base image tag `10.0` | Ubuntu 24.04 "noble" | Debian images don't exist for .NET 10 |
| `-noble-chiseled` | No shell, no package manager, no ICU or tzdata, non-root | Smallest Core CLR image; needs `InvariantGlobalization` |
| `-noble-chiseled-extra` | Chiseled plus ICU and tzdata | When you need cultures or time zones |
| Non-root user and port | Non-root since .NET 8; listens on 8080 | Set the ingress target port to 8080 |
| `<PublishReadyToRun>true</PublishReadyToRun>` | Precompiled code, JIT still available | Faster start, bigger files |
| `<PublishTrimmed>true</PublishTrimmed>` | Removes unused code | Smaller; test for reflection breaks |
| `<PublishAot>true</PublishAot>` | Native executable, no JIT | Fastest start, smallest memory; see the checklist below |

> 🔗 **Deep dive:** Container Apps against AKS on twelve dimensions is in [Kubernetes Ch 11 · The decision playbook](#k8s-aks-vs-aca/h-the-decision-playbook). Image building is in [Kubernetes Ch 1 · Chiseled and distroless images](#k8s-containers/h-chiseled-and-distroless-images) and [The .NET 10 Dockerfile](#k8s-containers/h-1-the-net-10-dockerfile).

Depth: [Ch 7 · Containers, Native AOT and where .NET runs](#net-hosting-aot).

## Native AOT readiness checklist

Tick every line before you set `PublishAot` on a service.

1. **It's a minimal API, gRPC service or worker.** MVC controllers, Razor Pages, Blazor Server, Session, SPA middleware, OData and non-JWT authentication aren't supported.
2. **The build has zero AOT and trim warnings,** including warnings from NuGet packages. A warning means it may fail at run time.
3. **Every JSON type is in a `JsonSerializerContext`** and the context is inserted into `TypeInfoResolverChain`. Without it, `System.Text.Json` falls back to reflection, which isn't available.
4. **It uses `WebApplication.CreateSlimBuilder`,** and you know what's missing: HTTPS endpoints in Kestrel, HTTP/3, IIS integration, regex route constraints, some logging providers.
5. **Data access is AOT-safe.** Check the EF Core docs for current Native AOT and precompiled-query support before relying on it; Dapper-style code generation or plain ADO.NET is the safer path today.
6. **No runtime code generation:** no `Reflection.Emit`, no dynamic proxies, no assembly loading by name.
7. **Libraries you own are marked** with `<IsAotCompatible>true</IsAotCompatible>`, so their analysers run in their own builds.
8. **The AOT build runs the integration tests,** not just the JIT build. Behaviour can differ.
9. **Start-up and memory were measured** against the ReadyToRun build. If AOT doesn't win clearly, don't take on its constraints.

| ASP.NET Core feature | Native AOT |
|---|---|
| gRPC, CORS, health checks, HTTP logging, JWT authentication, localisation, output caching, rate limiting, request decompression, response caching and compression, rewrite, static files, WebSockets | Supported |
| Minimal APIs, SignalR | Partial |
| Blazor Server, MVC, OData, other authentication, Session, SPA | Not supported |

```xml
<PropertyGroup>
  <TargetFramework>net10.0</TargetFramework>
  <PublishAot>true</PublishAot>
  <InvariantGlobalization>true</InvariantGlobalization>
</PropertyGroup>
```

> 🔗 **Deep dive:** [Q479 · AOT returns empty JSON that JIT tests missed](#sa-m10/h-q479-native-aot-returns-empty-json-that-jit-tests-missed) and [Q480 · AOT as a mandate versus service by service](#sa-m10/h-q480-native-aot-as-a-mandate-versus-service-by-service).

Depth: [Ch 7 · Containers, Native AOT and where .NET runs](#net-hosting-aot).

## Aspire at a glance

| Aspire is | Aspire isn't |
|---|---|
| An **app host**: a program that describes your services, databases, caches and queues, and starts them together locally | A runtime your services depend on in production |
| **Service defaults**: one shared project that adds OpenTelemetry, health checks, service discovery and HTTP resilience to every service | A replacement for your production observability back end |
| **Integrations**: packages that wire up Redis, SQL, Service Bus and more, with health checks and telemetry | A replacement for Bicep or Terraform for the long-lived platform |
| A **dashboard** for logs, traces and metrics while you develop | A service mesh |
| A **deployment path** through the Aspire CLI or `azd` to Container Apps and other targets | Mandatory: services must still run without it |

| Fact (December 2026) | Value |
|---|---|
| Name | Aspire; it dropped ".NET" from its name at Aspire 13 |
| Current release | Aspire 17.0.1 (4 December 2026); 17.0.0 shipped 18 November 2026 |
| Minimum .NET for the tooling | .NET 10; orchestrated services don't all have to retarget |
| Project registration | Path-based registration and standard `Microsoft.NET.Sdk` app hosts; `AddProject` and `Aspire.AppHost.Sdk` are deprecated but still work |
| CLI commands you'll use | `aspire new`, `aspire run`, `aspire deploy`, `aspire update`, `aspire doctor`; `azd up` remains a deployment route |
| Kubernetes deployment | Stable packages; needs Helm 4.0.0 or later |

```mermaid
mindmap
  root((Aspire at ParcelPath))
    App host
      tracking-api
      booking-api
      carrier-gateway
      scan-ingest-worker
      Azure SQL container
      Redis container
      Service Bus emulator
    Service defaults
      OpenTelemetry
      Health checks
      Service discovery
      Standard resilience handler
    Dashboard
      Traces across services
      Structured logs
    Deploy
      aspire deploy
      azd up
```

> **Aha!** Aspire's real win at ParcelPath wasn't deployment. It was the new hire who ran the tracking stack on day one instead of day three, and the service defaults that put the same telemetry and resilience into every service without 40 copies of the same `Program.cs`.

Depth: [Ch 8 · Aspire for local development and deployment](#net-aspire).

## Azure DevOps pipeline YAML skeleton

The shape every ParcelPath service follows. Approvals, checks and locks live on the **environments**, not in the YAML, so a pipeline author can't remove them.

```yaml
# azure-pipelines.yml (shape only — check task versions in the current docs)
trigger:
  branches:
    include: [main]
pr:
  branches:
    include: [main]

variables:
  - group: tracking-api-settings          # non-secret values only
  - name: buildConfiguration
    value: Release

stages:
- stage: Build
  jobs:
  - job: build
    pool:
      name: parcelpath-managed-pool        # Managed DevOps Pool: fresh agent each run by default
    steps:
    - task: UseDotNet@2
      inputs:
        packageType: sdk
        useGlobalJson: true
    - script: dotnet restore --locked-mode
    - script: dotnet build -c $(buildConfiguration) --no-restore
    - script: dotnet test -c $(buildConfiguration) --no-build
    - script: dotnet ef migrations script --idempotent -o $(Build.ArtifactStagingDirectory)/migrate.sql
    - task: AzureCLI@2
      displayName: Build and push image
      inputs:
        azureSubscription: sc-acr-wif      # workload identity federation, no secret
        scriptType: bash
        scriptLocation: inlineScript
        inlineScript: az acr build -r parcelpathacr -t tracking-api:$(Build.BuildId) .
    - publish: $(Build.ArtifactStagingDirectory)
      artifact: drop

- stage: Staging
  dependsOn: Build
  jobs:
  - deployment: deploy
    environment: tracking-staging          # checks configured on the environment
    strategy:
      runOnce:
        deploy:
          steps:
          - template: templates/deploy-aca.yml
            parameters:
              app: tracking-api-stg

- stage: Production
  dependsOn: Staging
  condition: and(succeeded(), eq(variables['Build.SourceBranch'], 'refs/heads/main'))
  lockBehavior: sequential                 # default for an exclusive lock is runLatest
  jobs:
  - deployment: deploy
    environment: tracking-prod             # approvals, business hours, exclusive lock
    strategy:
      runOnce:
        deploy:
          steps:
          - template: templates/deploy-aca.yml
            parameters:
              app: tracking-api
```

| Checklist item | Why |
|---|---|
| No classic release pipelines left | The opening hotfix bypassed approval through one |
| Every production stage targets an environment with approvals and an exclusive lock | Checks are enforced by the environment, whoever edits the YAML |
| Required template check, with pipelines using `extends` from a central template | Teams can't skip the scan or test stages |
| Service connections use workload identity federation, scoped to one resource group | No secrets; convert to the Entra issuer before the Azure DevOps issuer retires on 1 July 2027 |
| Secrets come from Key Vault-linked variable groups, never plain variables | Masked in logs and rotated centrally |
| Branch policy on `main`: build validation, required reviewers | Nothing merges untested |
| Migrations run as their own step before the app rolls out | See the EF section |
| Auditing turned on in the organisation settings | It's off by default and still marked preview, with 90-day retention; stream it somewhere longer |

> 🔗 **Deep dive:** Federated pipeline identity is in [Security Ch 9 · A federated identity for the pipeline](#sec-devsecops/h-1-a-federated-identity-for-the-pipeline-no-client-secret) and [Infrastructure Ch 6 · Secretless CI/CD](#az-iac/h-secretless-ci-cd-with-workload-identity-federation). SBOMs and signing are in [SBOM: the ingredients label](#sec-devsecops/h-sbom-the-ingredients-label). Canary strategy is in [Services Ch 9 · Canary releases and traffic splitting](#services-deployments/h-strategy-4-canary-releases-and-traffic-splitting).

Depth: [Ch 9 · Azure DevOps multi-stage YAML pipelines](#net-azure-devops).

## The test-type chooser

| Test type | Catches | Tooling | Runs | ParcelPath budget |
|---|---|---|---|---|
| **Unit** | Logic errors in one class | xUnit v3 or MSTest on Microsoft.Testing.Platform | Every build | Seconds; thousands of tests |
| **In-process integration** | DI wiring, middleware order, serialisation, routing, auth policies | `WebApplicationFactory<TEntryPoint>` | Every build | Under 2 minutes |
| **Integration with real dependencies** | SQL translation, migrations, Redis behaviour, transactions | Testcontainers for .NET (SQL Server, Redis; check the module list for Service Bus) | Every pull request | Under 10 minutes |
| **Contract** | A provider breaking a consumer's expectations | Consumer-driven contracts such as Pact; OpenAPI diff | Every pull request on both sides | Fast |
| **End-to-end smoke** | The deployed system wired together | A handful of HTTP checks against staging | After each staging deploy | Minutes |
| **Load** | p99 under peak, pool exhaustion, GC pauses | Azure Load Testing or k6 against staging | Before peak and after runtime upgrades | At least one run at 2,500 lookups a second |
| **Resilience** | Retry storms, breaker settings, timeouts | Fault injection against a test carrier stub | Weekly and before peak | |

| Runner fact | Value |
|---|---|
| `dotnet test` modes in the .NET 10 SDK | VSTest (default) and Microsoft.Testing.Platform |
| Opt in to MTP mode | `global.json`: `"test": { "runner": "Microsoft.Testing.Platform" }` |
| MTP mode minimum | Microsoft.Testing.Platform 1.7 |
| Override in .NET 11 | `DOTNET_TEST_RUNNER=Microsoft.Testing.Platform` |
| Filter syntax | Framework-specific: xUnit uses `--filter-trait`, MSTest uses `--filter` |

**Flaky-test control.** A test that fails and then passes on retry goes into quarantine with an owner and an expiry date. It doesn't get a blanket retry. Yatin Shirodkar's rule: quarantine is a loan, not a gift.

> **Mini-challenge:** The regression that passed 2,000 mocked unit tests was an EF Core query that worked against the in-memory provider and failed on Azure SQL. Which row of the table would have caught it, and why didn't a unit test?
>
> <details><summary>Answer</summary>
>
> Integration with real dependencies: Testcontainers running SQL Server. The in-memory provider doesn't translate LINQ to SQL at all, so it can't catch a translation or collation difference. Mocks only prove that the code calls the mock the way the mock expects.
>
> </details>

> 🔗 **Deep dive:** Propagation as a contract test is in [Observability Ch 2 · Template 3: the propagation contract test](#sre-otel/h-template-3-the-propagation-contract-test).

Depth: [Ch 10 · Testing and quality gates for .NET services](#net-testing).

## The diagnostics command card

Install once with `dotnet tool install --global <tool>`, or run without installing from the .NET 10 SDK with `dnx dotnet-counters ...`. All four tools need the same user as the target process (or root), and on Linux the same `TMPDIR`.

```mermaid
flowchart TD
  s{"What does the<br/>pod look like?"}
  slow["Slow or high latency"]
  hang["Hung, requests pile up"]
  mem["Memory keeps growing"]
  crash["Crashes or restarts"]
  c1["dotnet-counters monitor<br/>thread pool, GC, exceptions"]
  t1["dotnet-trace collect<br/>default profiles, 30 to 60 s"]
  d1["dotnet-dump collect<br/>then clrstack, threadpool"]
  g1["dotnet-gcdump collect<br/>twice, compare"]
  e1["DbgEnableMiniDump<br/>dump on crash"]
  s --> slow --> c1 --> t1
  s --> hang --> d1
  s --> mem --> g1
  s --> crash --> e1
```

### dotnet-counters

| Command | What it does |
|---|---|
| `dotnet-counters ps` | Lists .NET processes you can attach to |
| `dotnet-counters monitor -p <pid> --counters System.Runtime,Microsoft.AspNetCore.Hosting` | Live view of runtime and request counters |
| `dotnet-counters monitor -p <pid> --counters System.Runtime[dotnet.thread_pool.queue.length,dotnet.thread_pool.thread.count]` | Just the starvation signals |
| `dotnet-counters collect -p <pid> --format csv -o counters.csv --refresh-interval 5` | Records to a file (`csv` or `json`) |
| `dotnet-counters monitor --counters System.Runtime -- dotnet exec app.dll` | Watches from start-up |

Counters to read first on .NET 9 and later (the `System.Runtime` meter): `dotnet.thread_pool.queue.length`, `dotnet.thread_pool.thread.count`, `dotnet.gc.pause.time`, `dotnet.gc.last_collection.heap.size`, `dotnet.monitor.lock_contentions`, `dotnet.process.memory.working_set`. There's no "% time in GC" counter on the meter; that was the old EventCounter, which you'll still see for apps on .NET 8 or earlier.

### dotnet-trace

| Command | What it does |
|---|---|
| `dotnet-trace collect -p <pid> --duration 00:00:00:30` | Default profiles `dotnet-common` plus `dotnet-sampled-thread-time`; `dd:hh:mm:ss` format |
| `dotnet-trace collect -p <pid> --profile gc-verbose` | GC collections plus sampled allocations |
| `dotnet-trace collect -p <pid> --profile database` | ADO.NET and EF Core commands |
| `dotnet-trace collect --format Speedscope -- dotnet exec app.dll` | Traces start-up; formats are `NetTrace` (default), `Speedscope`, `Chromium` |
| `sudo dotnet-trace collect-linux -p <pid>` | Real kernel CPU sampling plus native frames; defaults to `dotnet-common` plus `cpu-sampling` |
| `dotnet-trace list-profiles` | Shows the profiles your tool version has |
| `dotnet-trace report trace.nettrace topN -n 20` | Top methods by exclusive time, in the terminal |

| `collect` profiles | `collect-linux` profiles |
|---|---|
| `dotnet-common`, `dotnet-sampled-thread-time`, `gc-verbose`, `gc-collect`, `database` | `dotnet-common`, `cpu-sampling`, `thread-time`, `gc-verbose`, `gc-collect`, `database` |

> **Watch out!** `--profile cpu-sampling` no longer exists for `dotnet-trace collect`. It was removed because it sampled every thread, busy or not. Use the default profiles for wall-clock time, or `collect-linux` for true CPU sampling. `collect-linux` needs Linux kernel 6.4 or later with user events, root (`CAP_PERFMON` or `CAP_SYS_ADMIN`), glibc 2.27 or later and a .NET 10 or later target. The in-memory buffer defaults to 256 MB, and events are dropped, not blocked, when it fills.

### dotnet-dump

| Command | What it does |
|---|---|
| `dotnet-dump collect -p <pid>` | Writes a **Full** dump by default |
| `dotnet-dump collect -p <pid> --type Heap` | Types are `Full`, `Heap`, `Mini` and `Triage` (Triage removes personal data) |
| `dotnet-dump analyze <file>` | Opens the SOS shell |
| `dotnet-dump analyze <file> -c "clrstack -all" -c exit` | Runs commands non-interactively |

| SOS command | Answers |
|---|---|
| `threadpool`, `threadpoolqueue` | Is the pool starved, and what's queued? |
| `clrstack -all`, `parallelstacks` | Where is every thread waiting? |
| `dumpasync` | Which async state machines are stuck, and on what? |
| `syncblk` | Who holds which lock? |
| `dumpheap -stat`, `gcroot <address>` | What fills the heap, and what keeps it alive? |
| `pe` | What was the exception? |
| `analyzeoom`, `eeheap` | Why did the allocation fail, and where's the runtime's own memory? |

> **Watch out!** A Full or Heap dump pages in the whole process. In a container near its memory limit, collecting the dump can get the container OOM-killed. `dotnet-dump` also needs `ptrace`, so the container may need `SYS_PTRACE`. Dumps hold secrets and customer data: Harshad Vyas's rule is that they go to a locked storage account with a 7-day lifecycle rule, never a shared drive.

### dotnet-gcdump

| Command | What it does |
|---|---|
| `dotnet-gcdump collect -p <pid> -o before.gcdump` | Object graph only; much smaller than a dump |
| `dotnet-gcdump collect -p <pid> --timeout 60` | Default timeout is 30 s |
| `dotnet-gcdump report before.gcdump` | Heap statistics in the terminal |

It triggers a **full gen 2 GC** to walk the heap, which pauses the process, and the target buffers up to 256 MB of events while it does. Take two, minutes apart, and compare them in Visual Studio or PerfView (opening `.gcdump` files needs Windows).

### Dumps on crash and in chiseled containers

| Variable | Value |
|---|---|
| `DOTNET_DbgEnableMiniDump` | `1` to write a dump when the process crashes |
| `DOTNET_DbgMiniDumpType` | `1` Mini, `2` Heap (default), `3` Triage, `4` Full |
| `DOTNET_DbgMiniDumpName` | Path with `%p` (PID), `%e` (executable), `%h` (host), `%t` (time); default `/tmp/coredump.<pid>` |
| `DOTNET_EnableCrashReport` | `1` for a JSON crash report next to the dump (not on Windows) |

Chiseled images have no shell, so you can't `exec` in and install a tool. Point the dump path at a mounted volume, or run the tools from a sidecar that shares the process namespace and `/tmp`. Native AOT apps support full dumps only.

> 🔗 **Deep dive:** Worked production cases: [Q974 · crash dump from restarting pods](#sa-m20/h-q974-crash-dump-from-net-10-pods-restarting-on-aks), [Q977 · dumpasync and a 100-second hang](#sa-m20/h-q977-dumpasync-and-the-100-second-reservations-hang), [Q980 · evidence before an OOMKill in chiseled pods](#sa-m20/h-q980-evidence-before-an-oomkill-in-chiseled-pods), [Q983 · CPU doubled after a refactor](#sa-m20/h-q983-validation-refactor-doubles-cpu-with-no-errors) and [Q984 · threads blocked on console logging](#sa-m20/h-q984-threads-blocked-on-console-logging-after-a-log-agent-swap). That last one is the console logger's queue: `MaxQueueLength` 2,500 with `QueueFullMode` set to `Wait`, so a slow log agent blocks request threads. Telemetry wiring is in [Observability Ch 2 · The distros, SDK 3.x and direct OTLP](#sre-otel/h-getting-it-into-azure-the-distros-sdk-3-x-and-direct-otlp).

> **Try this yourself:** On a laptop, run any ASP.NET Core app, put a `Thread.Sleep(200)` inside `Task.Run(...).Wait()` in an endpoint, and hit it with 200 concurrent requests. Watch `dotnet.thread_pool.queue.length` in `dotnet-counters monitor`, then take a dump and run `threadpool` and `clrstack -all`. You've just reproduced the opening incident in ten minutes.

Depth: [Ch 2 · Async, threads and memory](#net-async-memory) for the runtime side, and the encyclopedia's Module 20 for live debugging in production.

## The .NET on Azure decision matrix

The whole page on one table. The ParcelPath default is what a team gets without a design review. Deviating is allowed; it needs a reason written down.

| Decision | ParcelPath default | Deviate when | Chapter |
|---|---|---|---|
| Runtime | .NET 10 LTS | A .NET 11 feature pays for one extra upgrade | [Ch 1](#net-modern-dotnet) |
| Language | C# 14, nullable on, warnings as errors in CI | Never below the SDK's default | [Ch 1](#net-modern-dotnet) |
| Request path | Async end to end, `CancellationToken` everywhere | Never | [Ch 2](#net-async-memory) |
| GC | Server GC with DATAS | Measured burst latency says otherwise | [Ch 2](#net-async-memory) |
| API style | Minimal APIs, route groups, problem details | Large existing MVC apps keep controllers until AOT matters | [Ch 3](#net-aspnetcore) |
| DI | Constructor injection; scope validation on in CI | Background work creates its own scope | [Ch 3](#net-aspnetcore) |
| Data access | EF Core 10 projections, `AsNoTracking`, pooled contexts | Dapper on the same connection for a hot report | [Ch 4](#net-efcore) |
| Migrations | Idempotent script or bundle, separate stage, expand and contract | Never at start-up | [Ch 4](#net-efcore) |
| Outbound HTTP | Typed clients with a tuned standard resilience handler | Hedging for read-only calls to replicated endpoints | [Ch 5](#net-http-resilience) |
| Caching | `HybridCache` over Azure Managed Redis | Output cache for anonymous, shared GET responses | [Ch 5](#net-http-resilience) |
| Identity | User-assigned managed identity, `ManagedIdentityCredential` | AKS pods use workload identity | [Ch 6](#net-azure-sdk-identity) |
| Config | App Configuration plus Key Vault references, 30 s refresh | Static settings stay in `appsettings.json` | [Ch 6](#net-azure-sdk-identity) |
| Hosting | Azure Container Apps | Functions for event-driven work; AKS only with a platform team | [Ch 7](#net-hosting-aot) |
| Images | `aspnet:10.0-noble-chiseled`, non-root, port 8080 | `-extra` when cultures or time zones matter | [Ch 7](#net-hosting-aot) |
| AOT | ReadyToRun by default; Native AOT per service after the checklist | Scale-from-zero services with a measured win | [Ch 7](#net-hosting-aot) |
| Local dev | Aspire app host and service defaults | Never required to run a service | [Ch 8](#net-aspire) |
| Pipelines | Multi-stage YAML, `extends` templates, environments with checks | Never classic releases | [Ch 9](#net-azure-devops) |
| Pipeline identity | Workload identity federation, Entra issuer | Never secrets | [Ch 9](#net-azure-devops) |
| Tests | Unit plus `WebApplicationFactory` plus Testcontainers plus contracts | Load and resilience tests before peak and after upgrades | [Ch 10](#net-testing) |
| Diagnostics | Counters first, then trace, dump or gcdump | `collect-linux` when you need on-CPU truth | [Ch 2](#net-async-memory) |

## Rules of thumb

**Runtime and language**

1. LTS for production. STS when a feature pays for the extra upgrade, and since 2026 the STS buys no extra support time.
2. An upgrade is finished when the old image can't be deployed, not when the build is green.
3. Read the breaking-change page before the release notes. The release notes sell; the breaking-change page saves weekends.

**Async and memory**

4. One `.Result` on a request path can sink a service at peak. Search for it in code review the way you'd search for a hard-coded password.
5. Raising `ThreadPool.SetMinThreads` treats the symptom. Find the blocking call.
6. Pass the `CancellationToken`. Work for a caller who has gone is pure waste.
7. In a container, the GC sizes itself from the memory limit. Set the limit honestly.

**APIs and data**

8. Lifetimes only point outwards: singleton to singleton, scoped to singleton or scoped. Never singleton to scoped.
9. Return DTOs, not entities.
10. Two collection `Include`s in one query is a cartesian product waiting for real data.
11. `ExecuteUpdateAsync` skips your interceptors. If an audit trail depends on them, it skips your audit trail too.
12. Migrations are deployments. They get a stage, a review and an approval.

**Calling other services**

13. Every outbound call has an attempt timeout shorter than your own budget, and a total timeout shorter than your caller's.
14. Retries multiply load exactly when the dependency can least afford it. Retry idempotent calls, once, with jitter.
15. One resilience handler per client. Two is a retry storm with extra steps.
16. Cache keys include everything that changes the answer, retailer first.

**Azure**

17. `ManagedIdentityCredential` in production, `DefaultAzureCredential` on laptops.
18. Azure SDK clients are singletons. A client per request is a socket leak and a token fetch per request.
19. Container Apps until you can name the Kubernetes feature you need.
20. Chiseled images have no shell. Plan your diagnostics before the incident, not during it.

**Shipping and testing**

21. Approvals live on environments, not in YAML that the requester can edit.
22. No pipeline holds a secret. Federation or nothing.
23. Mocks prove you called the mock. Real dependencies in containers prove the query works.
24. A flaky test has an owner and an expiry date, or it gets deleted.
25. Load-test after every runtime upgrade at the real peak rate: 2,500 lookups a second for the tracking API.

**Diagnostics**

26. Counters first; they're free. Traces next. Dumps last, and they're confidential.
27. `dotnet-gcdump` pauses the process with a full GC. Never on the hottest pod at the top of the peak.
28. Check `dotnet-trace list-profiles` before you paste a command from an old blog post.

## Sources

- Microsoft, ".NET and .NET Core Support Policy" (dotnet.microsoft.com/platform/support/policy/dotnet-core), checked 12 December 2026.
- Microsoft Learn, "What's new in C# 14" (learn.microsoft.com/dotnet/csharp/whats-new/csharp-14).
- Microsoft Learn, "What's New in EF Core 10", "Advanced Performance Topics" and "Connection Resiliency" (learn.microsoft.com/ef/core).
- Microsoft Learn, ".NET 10 default container images use Ubuntu" breaking change (learn.microsoft.com/dotnet/core/compatibility/containers/10.0/default-images-use-ubuntu) and ".NET container images" (learn.microsoft.com/dotnet/core/docker/container-images).
- Microsoft Learn, "Service lifetimes" (learn.microsoft.com/dotnet/core/extensions/dependency-injection/service-lifetimes) and "Use the IHttpClientFactory" (learn.microsoft.com/dotnet/core/extensions/httpclient-factory).
- Microsoft Learn, "Build resilient HTTP apps: Key development patterns" (learn.microsoft.com/dotnet/core/resilience/http-resilience).
- Microsoft Learn, "HybridCache library in ASP.NET Core", "Output caching middleware" and "Rate limiting middleware" (learn.microsoft.com/aspnet/core/performance); `RateLimiterOptions.RejectionStatusCode` API reference.
- Microsoft Learn, "ASP.NET Core support for Native AOT" (learn.microsoft.com/aspnet/core/fundamentals/native-aot).
- Microsoft Learn, "Garbage collector config settings" (learn.microsoft.com/dotnet/core/runtime-config/garbage-collector).
- Microsoft Learn, "Credential chains in the Azure Identity library for .NET" (learn.microsoft.com/dotnet/azure/sdk/authentication/credential-chains); Azure SDK for .NET source, `Azure.Core` `RetryOptions` (github.com/Azure/azure-sdk-for-net).
- Microsoft Learn, "Use dynamic configuration in an ASP.NET Core app" (learn.microsoft.com/azure/azure-app-configuration/enable-dynamic-configuration-aspnet-core).
- Microsoft Learn, Azure Functions: "Migrate .NET apps from the in-process model to the isolated worker model" and "Consumption plan hosting" (learn.microsoft.com/azure/azure-functions).
- Microsoft Learn, "Azure Cache for Redis retirement FAQ" (learn.microsoft.com/azure/azure-cache-for-redis/retirement-faq).
- Aspire releases 17.0.0 and 17.0.1 (github.com/microsoft/aspire/releases).
- Microsoft Learn, "Testing with dotnet test" (learn.microsoft.com/dotnet/core/testing/unit-testing-with-dotnet-test).
- Microsoft Learn, diagnostics tools: dotnet-counters, dotnet-trace, dotnet-dump, dotnet-gcdump and "Collect dumps on crash" (learn.microsoft.com/dotnet/core/diagnostics).
- Microsoft Learn, Azure Pipelines: environments, approvals and checks, exclusive lock, Managed DevOps Pools, workload identity federation service connections and auditing (learn.microsoft.com/azure/devops).
