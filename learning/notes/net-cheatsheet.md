---
title: Cheat sheet and .NET on Azure decision matrix
track: .NET & Azure
date: 2026-12-12
summary: One page to keep open in design reviews, incidents and interviews. It has the .NET support dates and upgrade checklist, async rules, DI lifetimes, how to choose an EF Core query shape, HttpClient and resilience defaults, how to choose caching and credentials, hosting and test-type tables, an AOT readiness checklist, Aspire in short, a pipeline YAML skeleton and a list of diagnostic commands.
---

Two minutes before the design review, Manoj stops you in the corridor. "The new service: Container Apps or Functions? Just say it." With this page open, you don't have to guess. You find the choice, the default or the command in one table, and the chapter that explains why.

## Learning objectives

After reading this page, you'll be able to:

- Choose a .NET version, a host, a cache and a credential for a service
- Find the default timeouts, retries and lifetimes quickly
- Choose the kind of test that catches a given bug
- Find the right diagnostic command when a service is slow or stuck

## In short

ParcelPath's engineers keep this page open during peak. It does not teach. The chapters do that. This page **decides**: which .NET version, DI lifetime, query shape, timeout, cache, credential, host, test and diagnostic command. Every section ends with the chapter that explains why.

Four things on this page end most arguments:

1. **The support dates.** Support for .NET 8 and .NET 9 ended on 10 November 2026. When you arrived on 1 December, eleven of ParcelPath's 40 services were still on .NET 8. That is not a task for later. These systems get no security fixes.
2. **The resilience defaults table.** Most "the carrier API took us down" stories come from a retry policy that nobody read. The standard handler's numbers are below, with the maths that shows how they become a retry storm (a flood of repeated calls).
3. **The hosting table.** App Service, Container Apps, Functions and AKS are each best somewhere. The table says where, for a .NET team.
4. **The diagnostics command list.** The four `dotnet-*` tools, with the profile names and options that exist *today*. Half of the blog posts you find still use `--profile cpu-sampling` with `dotnet-trace collect`. That profile does not exist for that command any more.

Platforms change. As of 12 December 2026:

- .NET 10 is the current LTS (long-term support) release.
- .NET 11 was released on 10 November 2026 as an STS (standard-term support) release.
- C# 14 ships with .NET 10, and C# 15 with .NET 11.
- EF Core 10 is the LTS data layer.
- Aspire is at 17.0.2.

Default settings change between minor versions. So use everything here as a starting point, and check the current docs before you build.

## How to use this page

Start with your question. The table sends you to the section that answers it.

> [!NOTE]
> Defaults change between minor versions. Treat this page as a starting point and check the current docs.

| Your question | Go to |
|---|---|
| "Which .NET version, and what does the upgrade involve?" | [Support lifecycle and the upgrade checklist](#net-cheatsheet/h-support-lifecycle-and-the-upgrade-checklist) |
| "Why does the API stop responding when the thread count goes up?" | [Async, threads and memory](#net-cheatsheet/h-async-threads-and-memory-do-and-don-t) |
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
| "The pod is slow, hung (stuck) or leaking memory. What do I run?" | [Diagnostics command card](#net-cheatsheet/h-the-diagnostics-command-card) |
| "Give me everything in one table." | [The .NET on Azure decision matrix](#net-cheatsheet/h-the-net-on-azure-decision-matrix) |

### The numbers everyone quotes

| Number | Value | Where it comes from |
|---|---|---|
| Peak tracking lookups | 9 million an hour (illustrative), about 2,500 a second | Retailer tracking pages plus mobile push, peak week |
| Services | 40: 37 on Azure Container Apps, 2 on App Service, 1 Functions app (`label-print`) | Mostly ASP.NET Core APIs and workers |
| Services you will hear named | `tracking-api`, `scan-ingest-worker`, `carrier-gateway`, `booking-api`, `retailer-config-api`, `webhook-dispatcher`, `label-print` | The [ParcelPath story](#net-story) |
| Services on .NET 10 at the start | 29 | |
| Services on .NET 8 at the start | 11 | No support since 10 November 2026 |
| Tracking API p99 target | 300 ms | Kavita's SLO |
| Tracking API p99 at the opening incident | 14 s | [The ParcelPath story](#net-story) |
| Your first day | Tuesday 1 December 2026 | |
| Peak week starts | Tuesday 15 December 2026 | |

## Support lifecycle and the upgrade checklist

Use this to see which versions are supported and what to check when you upgrade.

### LTS and STS at a glance

Even-numbered releases are **LTS** (three years of support). Odd-numbered releases are **STS**, which now get two years of support. A new major version is released every November.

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

> **Aha!** STS now lasts 24 months. So support for .NET 10 and .NET 11 ends on the *same day*. Choosing .NET 11 gives you new features, not more time. That is why ParcelPath uses .NET 10 as the standard. A team may choose 11 only with a good reason.

### Which version should this service run?

Find your row, and you're done. For example, a new service with no special wish gets .NET 10, like all the others.

| Situation | Run | Why |
|---|---|---|
| Any production service today | **.NET 10** | Current LTS, the most support time left, and EF Core 10 and Aspire 17 need it |
| A service that needs a specific .NET 11 feature | .NET 11, with a named owner | Same end date as 10. You will need one more major upgrade later |
| Still on .NET 8 or 9 | Upgrade now | No security fixes since 10 November 2026 |
| Azure Functions on the in-process model | Move to the **isolated worker** on .NET 10 | In-process support ended on 10 November 2026 |
| A shared library used by both old and new services | Multi-target (build for several versions), for example `net10.0;netstandard2.0` | Each user of the library can upgrade when ready |

### The .NET 8 to .NET 10 upgrade checklist

The 11 services are moved to .NET 10 on a branch and tested in staging before the 15 December freeze. Then they are released in waves (groups) in January 2027:

- first the services on the tracking path
- `label-print` to the isolated worker at the same time
- the two App Service APIs last

1. **Fix the SDK version.** Add or update `global.json` to a 10.0.1xx SDK, so every laptop and build agent builds the same way.
2. **Change the target.** `<TargetFramework>net10.0</TargetFramework>`. Turn on `<TreatWarningsAsErrors>` for the new analyser warnings only after the first successful build.
3. **Update packages together.** `Microsoft.Extensions.*`, `Microsoft.AspNetCore.*` and `Microsoft.EntityFrameworkCore.*` move to 10.x as one group. Mixing major versions is the most common reason an upgrade fails.
4. **Check for unsafe and old packages.** Run `dotnet list package --vulnerable` and then `dotnet list package --outdated`, as two separate commands.
5. **Read the breaking-change pages** for .NET 10, ASP.NET Core 10 and EF Core 10 before you fix any test. Three changes that will affect ParcelPath:
   - **Container base images:** the `10.0` tags are Ubuntu 24.04 ("noble"). There are no Debian images for .NET 10 at all. So any Dockerfile with a `-bookworm-slim` tag needs a new base image.
   - **EF Core 10 on Azure SQL:** with `UseAzureSql` or compatibility level 170, JSON columns use the new `json` type by default. The first migration converts your `nvarchar` JSON columns. Plan it as a database change, not only a package update.
   - **EF Core 10 lists as parameters:** `ids.Contains(x.Id)` now becomes separate scalar (single-value) parameters by default, with some padding, and not `OPENJSON`. Query plans change, so watch the busiest queries.
6. **Run the load test again** against the p99 target (300 ms), not only the unit tests. Changes in GC, thread pool and JIT (compiling at run time) show up under load, not in CI (the automatic build).
7. **Build the image again** on the new base, scan it, and compare its size with the old one.
8. **Release to part of the traffic first** with a revision split (Container Apps) or a slot swap (App Service). Watch errors and latency through one traffic peak, then move all traffic.
9. **Delete the old target.** Remove `net8.0` from multi-target lists when nothing uses it any more.

> **Watch out!** "It compiles on .NET 10" does not mean "it is upgraded". The upgrade is done when:
>
> - the service runs the new image in production
> - the old image can no longer be deployed from the registry
> - the support dashboard shows zero services on a runtime with no support

### C# 14 in one table

None of these is needed for the upgrade itself. Take one when it makes your code easier to read. For example, the third row saves you a whole `if`.

| Feature | One line | Use it for |
|---|---|---|
| Extension members | `extension(T x) { ... }` blocks add extension properties, static extension members and operators | Easy-to-read helpers on types you do not own |
| `field` keyword | Refer to the compiler-generated backing field inside an accessor | Validation in setters without a hand-written field |
| Null-conditional assignment | `customer?.Order = GetCurrentOrder();` | Removes repeated `if (x is not null)` code. `++` and `--` are not allowed |
| `nameof` with unbound generics | `nameof(List<>)` is `"List"` | Logging and diagnostics |
| Implicit span conversions | Arrays and spans convert more naturally | Reading text on busy paths without new memory |
| Modifiers on simple lambda parameters | `(text, out result) => ...` without types | Delegates with `out` or `ref` parameters |
| Partial constructors and events | Source generators can supply the implementation | Generator-heavy code |
| User-defined compound assignment | Overload `+=` directly | Number and buffer types that change their own value |

More detail: [Ch 1 · What's new in .NET 10 and C# 14](#net-modern-dotnet).

## Async, threads and memory: do and don't

Use this to check async code and container memory settings.

### Async do and don't

| Do | Don't | Why |
|---|---|---|
| `await` all the way from the endpoint to the I/O call | `.Result`, `.Wait()` or `GetAwaiter().GetResult()` on a request path | Sync-over-async holds one pool thread for each request. At 2,500 lookups a second, the pool cannot add threads fast enough. This caused the 14 s p99 |
| Accept a `CancellationToken` and pass it to every async call | Ignore `HttpContext.RequestAborted` | Requests that the caller gave up on keep doing database work |
| Use `Task.WhenAll` for independent calls, with a limit | Start 50 calls at once for every request | Many parallel calls multiply the load on the carrier API |
| Use `Parallel.ForEachAsync` with `MaxDegreeOfParallelism` | `Parallel.ForEach` with an async lambda | The async lambda becomes `async void`, so nothing waits for it |
| Use `Channel<T>` or a `BackgroundService` for queued work | `Task.Run` from a request without waiting for it | Exceptions that nobody sees, and lost work at shutdown |
| Use `SemaphoreSlim.WaitAsync` and release in `finally` | `lock` around an `await` | The compiler rejects it for a good reason: a monitor lock cannot continue across an await |
| Use `ValueTask` only on busy paths that often finish without waiting | Await a `ValueTask` twice, or store it | A pooled (reused) `ValueTask` may already be in use again |
| Use `ConfigureAwait(false)` in libraries | Worry about it in ASP.NET Core app code | ASP.NET Core has no synchronisation context (no special thread to return to) |

```csharp
// The tracking API's fix, in shape: async end to end, cancellation flows down.
app.MapGet("/track/{parcelId}", async (string parcelId, ITrackingService svc, CancellationToken ct) =>
    await svc.GetAsync(parcelId, ct) is { } view ? Results.Ok(view) : Results.NotFound());
```

> **Interview tip:** You may be asked "how do you spot thread pool starvation?". Say three things:
>
> - `dotnet.thread_pool.queue.length` goes up in `dotnet-counters`.
> - `dotnet.thread_pool.thread.count` goes up slowly.
> - A hang dump (memory snapshot) shows most threads waiting in `Task.Wait` or `GetResult`.
>
> Then say how you would find the blocking call, not how you would raise the minimum thread count.

### GC and container settings

Keep the default until you have measured something. For example, `tracking-api` runs with DATAS on.

| Setting | Default | When to change it |
|---|---|---|
| GC flavour for ASP.NET Core apps | Server GC (the Web SDK sets it) | Workstation only for tiny sidecars |
| DATAS (dynamic adaptation: the GC changes its own heap count) | On by default since .NET 9 (with Server GC) | Turn off with `DOTNET_GCDynamicAdaptationMode=0` only if you measured that latency gets worse during traffic bursts |
| Heap hard limit in a container with a memory limit | The larger of 20 MB or 75% of the container limit (`GCHeapHardLimitPercent`) | Lower it when the pod also holds large native (non-.NET) buffers |
| Large object heap threshold | 85,000 bytes | Rarely. Fix the allocation instead |
| `DOTNET_GCConserveMemory` | 0 (off); valid 1 to 9 | Pods with little memory. Start between 5 and 7 |

> 🔗 **Deep dive:** The Solution Architect encyclopedia has full answers for these failures in production. See [Q401 · sync-over-async starves the thread pool](#sa-m09/h-q401-sync-over-async-starves-the-checkout-thread-pool) and [Q428 · OOMKilled with a small managed heap](#sa-m09/h-q428-oomkilled-with-a-small-managed-heap). Also see [Q435 · two-vCPU or eight-vCPU pods](#sa-m09/h-q435-two-vcpu-or-eight-vcpu-pods-for-a-net-api).

More detail: [Ch 2 · Async, threads and memory](#net-async-memory).

## ASP.NET Core: DI lifetimes and the middleware order

Use this to pick a service lifetime and to put middleware in the right order.

### DI lifetime chooser

Ask one question: how long must this object live? For example, a `DbContext` lives for one request, and an Azure SDK client as long as the app.

| Lifetime | One instance per | Use it for | Never |
|---|---|---|---|
| **Singleton** | Application | Services with no state that are safe to use from many threads; Azure SDK clients; `HybridCache`; options monitors; holders of compiled queries | Take a scoped service, such as a `DbContext`, in its constructor |
| **Scoped** | Request (or explicit scope) | `DbContext` (the `AddDbContext` default), unit-of-work, information about the user of this request | Get it from the root provider or from a singleton |
| **Transient** | Each time it is asked for | Small helpers with no state; classes that use a typed `HttpClient` | Hold expensive resources, or anything `IDisposable` that you create in large numbers |

**The captive-dependency rule:** a service may depend on services with the *same or longer* lifetime, never a shorter one. A singleton that holds a scoped `DbContext` keeps the first request's context for ever. This bug showed one retailer another retailer's logo and return address in [Ch 3](#net-aspnetcore).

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
| Typed `HttpClient` held by a singleton | Not detected | Inject `IHttpClientFactory`, or set `PooledConnectionLifetime` |

### The middleware order

The order matters, because each middleware only sees what the earlier ones let through.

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

The last column is where ParcelPath says no to a default. For example, a retailer over the limit gets 429 and a time to come back.

| Thing | Default | What ParcelPath sets |
|---|---|---|
| Status returned when the rate limiter rejects | **503** Service Unavailable | `RejectionStatusCode = 429` plus a `Retry-After` header in `OnRejected` |
| Rate limiter scope | Each instance counts on its own, in memory | Limits per retailer at the gateway. Limits inside the process only as a backup |
| OpenAPI | `AddOpenApi()` and `MapOpenApi()`, OpenAPI 3.1 documents in .NET 10 | The document is created at build time and compared in the pipeline |
| Errors | `AddProblemDetails()` gives RFC 9457-style responses | Every 4xx and 5xx uses problem details. Never send stack traces to callers |
| Validation | Built into minimal APIs in .NET 10 with `AddValidation()` | Data annotations on request DTOs (data objects). Business rules in the handler |

More detail: [Ch 3 · ASP.NET Core minimal APIs, middleware and DI](#net-aspnetcore).

## The EF Core 10 query-shape chooser

Start with one question: do you only read? For example, the tracking page only reads, and does it all day. So it takes the first row and the fourth: a projection, compiled.

| You need | Use | Watch out for |
|---|---|---|
| A read-only DTO for an API response | **Projection** (read only the needed fields) with `Select` into the DTO, which includes `AsNoTracking` | Do not return entities. Serialisers can trigger lazy loads (hidden extra queries) |
| One entity plus one collection | `Include`, single query | Fine when the collection is small |
| One entity plus two or more collections | `AsSplitQuery()`, or read each collection separately | A single query that `Include`s several collections causes a cartesian explosion (far too many rows). Split queries can read data that does not match, unless you use a transaction |
| The same busy query thousands of times a second | `EF.CompileAsyncQuery` | Single-value parameters only; one model |
| Update or delete many rows | `ExecuteUpdateAsync` or `ExecuteDeleteAsync` | Skips the change tracker and `SaveChanges` interceptors. In EF 10, the setter can be a normal lambda with `if` statements |
| A left join | The new `LeftJoin` operator | Method syntax only. Query syntax does not support it yet |
| Optimistic concurrency (detect that someone else changed the row) | A `rowversion` concurrency token | Handle `DbUpdateConcurrencyException`. Retry the whole business action, not only the SQL |
| Something that LINQ cannot express well | `FromSql` with an interpolated string, or Dapper on the same connection | `FromSqlRaw` with joined strings. EF 10 now warns about it |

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
| SqlClient `Max Pool Size` | 100 connections per pool | 2,500 lookups a second at 20 ms each needs about 50 open connections at the same time, over all instances. One slow carrier call inside a transaction uses them all up |
| `EnableRetryOnFailure` | Off unless you call it; 6 retries, up to 30 s delay when on | Explicit `BeginTransaction` needs `CreateExecutionStrategy().ExecuteAsync(...)` |
| EF internal query cache | `IMemoryCache` with a size limit of 10,240 | Constants instead of parameters fill it. Watch the query cache hit-rate metric |
| Logging of values written into the SQL | Hidden as `?` in EF 10 | Use `EnableSensitiveDataLogging` only on a developer machine |

### Migrations in the pipeline

1. At build time, create an **idempotent script** (safe to run again) with `dotnet ef migrations script --idempotent`, or a **migration bundle** with `dotnet ef migrations bundle`.
2. Review the script in the pull request, like code.
3. Apply it in its own pipeline stage, with its own approval, **before** the new app version is released.
4. Never call `Database.Migrate()` at start-up when there are several replicas. For example, 12 replicas that start together would all try to change the same table.
5. Split changes that delete or break things into expand and contract steps (add the new, move, then remove the old).

> 🔗 **Deep dive:** For expand and contract in general, see [Databases Ch 9 · Expand and contract: the four phases](#db-schema-migrations/h-expand-and-contract-the-four-phases). Production failures: [Q451 · lazy loading turns one statement into 900 queries](#sa-m10/h-q451-lazy-loading-proxies-turn-a-statement-into-900-queries). [Q452 · five Includes and a cartesian explosion](#sa-m10/h-q452-five-includes-and-a-cartesian-explosion). [Q453 · split queries tear totals](#sa-m10/h-q453-split-queries-tear-order-totals-during-an-on-sale). And [Q473 · start-up migrations crash-loop 24 replicas](#sa-m10/h-q473-start-up-migrations-crash-loop-24-replicas).

More detail: [Ch 4 · EF Core 10 data access and performance](#net-efcore).

## HttpClient and resilience defaults

Use this to see what the standard handler does before you change it.

### Which HttpClient pattern

The last row is the one to look for in old code. For example, ParcelPath found it in two services in week one.

| Pattern | Use when | Lifetime rule |
|---|---|---|
| **Typed client** via `AddHttpClient<TClient>` | One other API per class. ParcelPath's default | The client is transient. Do not hold it in a singleton |
| **Named client** via `IHttpClientFactory.CreateClient(name)` | A singleton needs to call another service | Create a client for each operation. It is cheap |
| **Long-lived static `HttpClient`** with `SocketsHttpHandler` | No DI, or a library | Set `PooledConnectionLifetime` (for example 2 minutes), so it notices DNS changes |
| `new HttpClient()` per call | Never | You run out of sockets and SNAT ports (outgoing network ports) |

| Knob | Default |
|---|---|
| `HttpClient.Timeout` | 100 seconds |
| `IHttpClientFactory` handler lifetime | 2 minutes |
| `SocketsHttpHandler.PooledConnectionLifetime` | Infinite unless you set it |

### The standard resilience handler

`AddStandardResilienceHandler()` from `Microsoft.Extensions.Http.Resilience` adds five strategies in layers. The first one in the table is the outer layer:

| Order | Strategy | Default |
|---|---|---|
| 1 | Rate limiter (concurrency: calls at the same time) | 1,000 permits, queue 0 |
| 2 | Total request timeout | 30 s, across all attempts |
| 3 | Retry | 3 retries, exponential backoff (longer wait each time), jitter (random delay) on, 2 s base delay. Retries 5xx, 408, 429, `HttpRequestException` and `TimeoutRejectedException` |
| 4 | Circuit breaker (stops calls after many failures) | Opens when 10% of calls fail, with at least 100 calls, measured over a 30 s window. Stays open for 5 s |
| 5 | Attempt timeout | 10 s per attempt |

`AddStandardHedgingHandler()` uses something different. It has a total timeout of 30 s, then hedging (send an extra try without waiting for the first to fail; 1 to 10 attempts, 2 s delay). Then, for each endpoint, it has a rate limiter, a circuit breaker and a 10 s attempt timeout.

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

**The retry-storm maths.** With the defaults, one slow carrier request can hold a tracking request for up to 30 s. Each incoming request can become up to four outgoing requests. At peak, a carrier may slow to 10 s per call.

Then 2,500 lookups a second become thousands of outgoing calls at the same time, and each one holds a socket. That is the crisis in Ch 5.

`carrier-gateway` changes the defaults for carrier calls. The shape is:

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
| Attempt timeout shorter than the caller's own time limit | An API with a 300 ms p99 cannot wait 10 s for anyone |
| Total timeout shorter than the incoming request's timeout | If not, retries continue for a caller who has already left |
| Retry only idempotent (safe to repeat) calls | `DisableForUnsafeHttpMethods()` turns retries off for POST, PUT, PATCH, DELETE and CONNECT |
| One resilience handler per client | Handlers on top of each other multiply the retries |
| Circuit breaker sampling window at least twice the attempt timeout | The options check rejects anything shorter |

> 🔗 **Deep dive:** Retry budgets, backoff and jitter in general: [System Design Ch 8 · Retries done right](#sd-resilience/h-retries-done-right-backoff-jitter-and-budgets) and [How bad is a retry storm?](#sd-resilience/h-how-bad-is-a-retry-storm). The order of strategies: [Design Patterns Ch 9 · Polly's rule](#dp-resilience/h-the-order-inside-one-pipeline-polly-s-rule). Socket failures in production: [Q465](#sa-m10/h-q465-httpclient-per-call-exhausts-sockets-on-aks) and [Q987](#sa-m20/h-q987-snat-exhaustion-despite-ihttpclientfactory).

More detail: [Ch 5 · HttpClient, resilience and caching](#net-http-resilience).

## The caching chooser

Ask first who may see the answer. For example, a depot list is the same for everybody, so output caching is enough. A tracking view goes into `HybridCache`.

| Option | Where the data lives | Stampede protection | Cross-instance invalidation | Use it for |
|---|---|---|---|---|
| `IMemoryCache` | This process | No | No | Small reference data, one copy per instance |
| **`HybridCache`** | Process memory, plus an `IDistributedCache` (shared cache) such as Redis if you register one | Yes, per instance: only one caller per key builds the value | Removes from the local and shared cache. Memory copies on other instances stay until they expire | ParcelPath's default for tracking views |
| Output caching | Process memory, or Redis via `AddStackExchangeRedisOutputCache` | Yes, resource locking is on by default | Remove by tag with `EvictByTagAsync` | Whole GET responses for anonymous (not signed in) users, such as depot lists |
| Response caching | The client and proxies, controlled by HTTP headers | No | No | Public content that rarely changes |
| `IDistributedCache` direct | Redis | No | Yes, it is shared | Old code. Better to use `HybridCache` on top |

| Default | `HybridCache` | Output caching |
|---|---|---|
| Expiry | Set `Expiration` and `LocalCacheExpiration` yourself. Do not trust the defaults | 60 s (`DefaultExpirationTimeSpan`) |
| Size limits | Entry 1 MB (`MaximumPayloadBytes`), key 1,024 characters | Store 100 MB, body 64 MB |
| What is cached | Whatever the factory (the function that builds the value) returns | Only 200 responses to GET or HEAD. Not authenticated requests, and not responses that set cookies |
| Tags | `RemoveByTagAsync` is logical: older entries are treated as not found | `EvictByTagAsync` |

```csharp
builder.Services.AddHybridCache(o => o.DefaultEntryOptions = new HybridCacheEntryOptions
{
    Expiration = TimeSpan.FromSeconds(30),          // Redis copy
    LocalCacheExpiration = TimeSpan.FromSeconds(10) // in-process copy, shorter
});
```

**Redis on Azure.** The Basic, Standard and Premium tiers of Azure Cache for Redis retire on 30 September 2028. You already cannot create new caches in those tiers. Enterprise and Enterprise Flash retire earlier, in March 2027.

Microsoft's pages do not agree on the exact day, so check before you plan. ParcelPath moves to **Azure Managed Redis** in January, after peak.

> **Watch out!** Do not change the policy to output-cache tracking data for signed-in retailer calls unless the cache key includes the retailer. A shared cache key leaks data, very quickly.

> 🔗 **Deep dive:** Patterns, TTLs (time to live) and stampede fixes in general: [System Design Ch 6 · .NET: HybridCache as the default](#sd-caching/h-net-hybridcache-as-the-default) and [The cache stampede](#sd-caching/h-6-failure-mode-1-the-cache-stampede-thundering-herd). The plan to move Redis: [Azure Services Q27](#azs-interview-tier2/h-q27-azure-cache-for-redis-is-retiring-how-would-you-plan-horizoncloud-s-migration-to-azure-managed-redis).

More detail: [Ch 5 · HttpClient, resilience and caching](#net-http-resilience).

## The credential chooser and Azure SDK rules

The question is where the code runs, not who wrote it. For example, `tracking-api` uses a managed identity in Azure and your own sign-in on your laptop.

| Where the code runs | Credential | Why |
|---|---|---|
| Container Apps, App Service, Functions | `ManagedIdentityCredential` with the **user-assigned** client ID | Always behaves the same, fails clearly, and does not try a list of options |
| AKS pod | `WorkloadIdentityCredential` | A federated (trusted, short-lived) token from the cluster |
| Azure DevOps pipeline step | The service connection's **workload identity federation**, via `AzureCLI@2` | No secret stored in the pipeline |
| Developer laptop | `DefaultAzureCredential`, or a `ChainedTokenCredential` of `VisualStudioCredential` and `AzureCliCredential` | Easy setup is fine where no user is waiting |
| Integration tests in CI | The pipeline's federated identity, with access to test resources only | Never a developer's account |
| Anything | Never a client secret in config | It will leak. See the security track |

`DefaultAzureCredential` tries these in order: Environment, Workload Identity, Managed Identity, Visual Studio, Visual Studio Code, Azure CLI, Azure PowerShell, Azure Developer CLI, then Broker. The interactive browser option is off by default. Each failed try costs time and adds noise to the logs.

An old `AZURE_CLIENT_SECRET` left on a host is used first, and nobody is told.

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

You may have to keep `DefaultAzureCredential` in shared code. Then set `AZURE_TOKEN_CREDENTIALS` on the host:

- `prod` keeps only the credentials for deployed services.
- `dev` keeps only developer tools.
- A single credential name, such as `ManagedIdentityCredential` (Azure.Identity 1.15.0 and later), limits the chain to that one.

| Azure SDK rule | Default or fact |
|---|---|
| Client lifetime | Clients are safe to share between threads: one singleton per resource, never one per request |
| Azure.Core retry | 3 retries, exponential, 0.8 s base delay, 1 minute maximum delay, 100 s network timeout |
| Key Vault access model | Azure RBAC for new vaults; grant `Key Vault Secrets User` per vault or per secret |
| App Configuration refresh | Every 30 s by default (`SetRefreshInterval`), triggered by requests through `UseAzureAppConfiguration()`; read values through `IOptionsSnapshot<T>` or `IOptionsMonitor<T>`, not `IOptions<T>` |
| Token fetch at start-up | Get it early in a hosted service, not only when the first request arrives |

> **War story:** ParcelPath's 40-second start-up in [Ch 6](#net-azure-sdk-identity) was caused by `DefaultAzureCredential` in production. It found an environment credential with an expired secret left on the host. Then it waited on endpoints that did not exist in that container. Nobody chose that secret. The chain chose it for them.

> 🔗 **Deep dive:** How managed identity tokens are issued and cached: [Security Ch 4 · DefaultAzureCredential vs ManagedIdentityCredential](#sec-managed-identity/h-defaultazurecredential-vs-managedidentitycredential) and the [managed identity chooser](#sec-cheatsheet/h-managed-identity-system-assigned-or-user-assigned). The same late token fetch failing in production is [Q402](#sa-m09/h-q402-lazy-token-fetch-stalls-new-app-service-instances).

More detail: [Ch 6 · The Azure SDK, passwordless identity and configuration](#net-azure-sdk-identity).

## The hosting chooser

Ask what wakes the service up. For example, a message in a queue wakes `label-print`, so it's a function. `tracking-api` answers all day, so it runs on Container Apps.

| Question | App Service | Container Apps | Functions (isolated worker) | AKS |
|---|---|---|---|---|
| **What you ship** | Code or a container | A container | Functions code | Containers plus Kubernetes manifests |
| **Scale model** | Instances, autoscale rules | Replicas with KEDA-based rules (scaling on events), can go down to zero | Runs when events arrive; Flex Consumption or Premium | Pods, HPA, KEDA, cluster autoscaler |
| **Safe release** | Deployment slots and swap | Revisions with traffic splitting | Slots on some plans | Whatever you build: rollouts, Gateway API weights |
| **What you manage** | Nothing below the app | Nothing below the app; environments and workload profiles | Nothing below the app | The cluster, upgrades, node pools, add-ons |
| **Best for at ParcelPath** | The two older web apps, until they move | The other 37 services; the default | `label-print` started by queue messages | Nothing yet. Use it only if they need something that ACA hides |
| **.NET specifics** | Built-in runtime stacks or containers | Any image; chiseled images welcome | Isolated worker on .NET 10; in-process support ended 10 November 2026 | Any image |
| **Do not choose it when** | You need many small services or scale to zero | You need control of the cluster, custom operators or DaemonSets | HTTP APIs that run for a long time with steady traffic | The team does not have people to run a platform |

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

**Functions dates to know.** Support for the in-process model ended on 10 November 2026. The Linux Consumption plan retires on 30 September 2028 and gets no new language versions. Flex Consumption replaces it, and it is Linux-only.

### Image and start-up quick reference

Take the smallest image that has what you need. For example, a service that calculates with time zones needs `-extra`.

| Lever | Default or fact | Effect |
|---|---|---|
| Base image tag `10.0` | Ubuntu 24.04 "noble" | There are no Debian images for .NET 10 |
| `-noble-chiseled` | No shell, no package manager, no ICU (culture data) or tzdata (time zone data), non-root | Smallest Core CLR image. Needs `InvariantGlobalization` |
| `-noble-chiseled-extra` | Chiseled plus ICU and tzdata | When you need cultures or time zones |
| Non-root user and port | Non-root since .NET 8; listens on 8080 | Set the ingress target port to 8080 |
| `<PublishReadyToRun>true</PublishReadyToRun>` | Code compiled in advance; JIT still available | Faster start, bigger files |
| `<PublishTrimmed>true</PublishTrimmed>` | Removes unused code | Smaller. Test for code that uses reflection and may break |
| `<PublishAot>true</PublishAot>` | A native program, no JIT | Fastest start, lowest memory. See the checklist below |

> 🔗 **Deep dive:** [Kubernetes Ch 11 · The decision playbook](#k8s-aks-vs-aca/h-the-decision-playbook) compares Container Apps and AKS on twelve points. Building images is covered in [Kubernetes Ch 1 · Chiseled and distroless images](#k8s-containers/h-chiseled-and-distroless-images) and [The .NET 10 Dockerfile](#k8s-containers/h-1-the-net-10-dockerfile).

More detail: [Ch 7 · Containers, Native AOT and where .NET runs](#net-hosting-aot).

## Native AOT readiness checklist

Check every line before you set `PublishAot` on a service. One "no" is enough to stop. For example, one MVC controller ends the discussion at point 1.

1. **It is a minimal API, gRPC service or worker.** These are not supported: MVC controllers, Razor Pages, Blazor Server, Session, SPA middleware, OData and authentication other than JWT.
2. **The build has zero AOT and trim warnings,** including warnings from NuGet packages. A warning means it may fail at run time.
3. **Every JSON type is in a `JsonSerializerContext`,** and the context is added to `TypeInfoResolverChain`. Without this, `System.Text.Json` uses reflection, which is not available.
4. **It uses `WebApplication.CreateSlimBuilder`,** and you know what is missing: HTTPS endpoints in Kestrel, HTTP/3, IIS integration, regex route rules and some logging providers.
5. **Data access is safe for AOT.** Check the EF Core docs for current Native AOT and precompiled-query support before you depend on it. Dapper-style code generation or plain ADO.NET is safer today.
6. **No code is created at run time:** no `Reflection.Emit`, no dynamic proxies, no loading assemblies by name.
7. **Libraries that you own are marked** with `<IsAotCompatible>true</IsAotCompatible>`, so their analysers run in their own builds.
8. **The integration tests run on the AOT build,** not only on the JIT build. The two can behave differently.
9. **Start-up time and memory were measured** against the ReadyToRun build. If AOT does not clearly win, do not accept its limits.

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

More detail: [Ch 7 · Containers, Native AOT and where .NET runs](#net-hosting-aot).

## Aspire at a glance

Read each row as a pair. For example, the dashboard helps you while you develop, but it doesn't watch production for you.

| Aspire is | Aspire isn't |
|---|---|
| An **app host**: a program that describes your services, databases, caches and queues, and starts them together on your machine | A runtime that your services need in production |
| **Service defaults**: one shared project that adds OpenTelemetry, health checks, service discovery (services finding each other) and HTTP resilience to every service | A replacement for your production monitoring system |
| **Integrations**: packages that connect Redis, SQL, Service Bus and more, with health checks and telemetry | A replacement for Bicep or Terraform for the long-lived platform |
| A **dashboard** for logs, traces and metrics while you develop | A service mesh (a network layer between services) |
| A **way to deploy**, through the Aspire CLI or `azd`, to Container Apps and other targets | Required: services must still run without it |

| Fact (December 2026) | Value |
|---|---|
| Name | Aspire. It removed ".NET" from its name at Aspire 13 |
| Current release | Aspire 17.0.2 (16 December 2026); 17.0.0 shipped 18 November 2026 |
| Minimum .NET for the tools | .NET 10. The services it starts do not all have to move to .NET 10 |
| Adding a project | Registration by path and standard `Microsoft.NET.Sdk` app hosts. `AddProject` and `Aspire.AppHost.Sdk` are deprecated (old, to be removed) but still work |
| CLI commands you will use | `aspire new`, `aspire run`, `aspire deploy`, `aspire update`, `aspire doctor`. `azd up` is still a way to deploy |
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

> **Aha!** At ParcelPath, the real benefit of Aspire was not deployment. A new hire could run the tracking services on day one instead of day three. And service defaults gave every service the same telemetry and resilience, without 40 copies of the same `Program.cs`.

More detail: [Ch 8 · Aspire for local development and deployment](#net-aspire).

## Azure DevOps pipeline YAML skeleton

Every ParcelPath service follows this shape. Approvals, checks and locks are set on the **environments**, not in the YAML. So the person who writes the pipeline cannot remove them. For example, you can edit every line of this file, and `tracking-prod` still asks for its approval.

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
| No classic release pipelines left | The first emergency fix skipped approval through one |
| Every production stage uses an environment with approvals and an exclusive lock (one run at a time) | The environment enforces the checks, no matter who edits the YAML |
| Required template check, with pipelines that use `extends` from a central template | Teams cannot skip the scan or test stages |
| Service connections use workload identity federation, limited to one resource group | No secrets. Change to the Entra issuer before the Azure DevOps issuer retires on 1 July 2027 |
| Secrets come from variable groups linked to Key Vault, never from plain variables | They are hidden in logs and changed in one place |
| Branch policy on `main`: build validation, required reviewers | Nothing is merged without tests |
| Migrations run as their own step before the app rolls out | See the EF section |
| Auditing turned on in the organisation settings | It is off by default and still marked preview, and keeps data for 90 days. Send it to a place that keeps it longer |

> 🔗 **Deep dive:** Federated identity for pipelines: [Security Ch 9 · A federated identity for the pipeline](#sec-devsecops/h-1-a-federated-identity-for-the-pipeline-no-client-secret) and [Infrastructure Ch 6 · Secretless CI/CD](#az-iac/h-secretless-ci-cd-with-workload-identity-federation). SBOMs (lists of what is in the software) and signing: [SBOM: the ingredients label](#sec-devsecops/h-sbom-the-ingredients-label). Canary releases (a small share of traffic first): [Services Ch 9 · Canary releases and traffic splitting](#services-deployments/h-strategy-4-canary-releases-and-traffic-splitting).

More detail: [Ch 9 · Azure DevOps multi-stage YAML pipelines](#net-azure-devops).

## The test-type chooser

Start from the bug, not from the tool. For example, two middleware steps in the wrong order show up in the second row, never in the first.

| Test type | Catches | Tooling | Runs | ParcelPath budget |
|---|---|---|---|---|
| **Unit** | Logic errors in one class | xUnit v3 or MSTest on Microsoft.Testing.Platform | Every build | Seconds; thousands of tests |
| **In-process integration** | DI setup, middleware order, serialisation (turning objects into data), routing, sign-in policies | `WebApplicationFactory<TEntryPoint>` | Every build | Under 2 minutes |
| **Integration with real dependencies** | SQL translation, migrations, Redis behaviour, transactions | Testcontainers for .NET (SQL Server, Redis; check the module list for Service Bus) | Every pull request | Under 10 minutes |
| **Contract** | A provider (the API) breaking what a consumer (the caller) expects | Consumer-driven contracts such as Pact; OpenAPI diff | Every pull request on both sides | Fast |
| **End-to-end smoke** | The deployed system connected together | A few HTTP checks against staging | After each deploy to staging | Minutes |
| **Load** | p99 at peak, connection pool running out, GC pauses | Azure Load Testing or k6 against staging | Before peak and after runtime upgrades | At least one run at 2,500 lookups a second |
| **Resilience** | Retry storms, breaker settings, timeouts | Cause faults on purpose in a fake carrier service | Weekly and before peak | |

| Runner fact | Value |
|---|---|
| `dotnet test` modes in the .NET 10 SDK | VSTest (default) and Microsoft.Testing.Platform |
| Opt in to MTP mode | `global.json`: `"test": { "runner": "Microsoft.Testing.Platform" }` |
| MTP mode minimum | Microsoft.Testing.Platform 1.7 |
| Override in .NET 11 | `DOTNET_TEST_RUNNER=Microsoft.Testing.Platform` |
| Filter syntax | Framework-specific: xUnit uses `--filter-trait`, MSTest uses `--filter` |

**Control of flaky tests** (tests that fail randomly). A test that fails and then passes on retry goes into quarantine (set aside) with an owner and an end date. It does not just get a retry every time. Deepak's rule: quarantine is a loan, not a gift.

> **Mini-challenge:** A new bug passed 2,000 unit tests that used mocks. It was an EF Core query that worked with the in-memory provider and failed on Azure SQL. Which row of the table would have caught it, and why did a unit test not catch it?
>
> <details><summary>Answer</summary>
>
> Integration with real dependencies: Testcontainers running SQL Server. The in-memory provider does not turn LINQ into SQL at all. So it cannot find a translation problem or a collation (text sorting and comparing) difference. Mocks only prove that the code calls the mock in the way the mock expects.
>
> </details>

> 🔗 **Deep dive:** Testing that trace context is passed on, as a contract test: [Observability Ch 2 · Template 3: the propagation contract test](#sre-otel/h-template-3-the-propagation-contract-test).

More detail: [Ch 10 · Testing and quality gates for .NET services](#net-testing).

## The diagnostics command card

Start with what you see, not with the tool that you like. For example, a slow replica gets `dotnet-counters` first, because it only reads numbers.

Install once with `dotnet tool install --global <tool>`. Or run without installing from the .NET 10 SDK with `dnx dotnet-counters ...`. All four tools need the same user as the target process (or root). On Linux they also need the same `TMPDIR`.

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
| `dotnet-counters ps` | Lists .NET processes that you can connect to |
| `dotnet-counters monitor -p <pid> --counters System.Runtime,Microsoft.AspNetCore.Hosting` | Live view of runtime and request counters |
| `dotnet-counters monitor -p <pid> --counters System.Runtime[dotnet.thread_pool.queue.length,dotnet.thread_pool.thread.count]` | Only the signs of starvation |
| `dotnet-counters collect -p <pid> --format csv -o counters.csv --refresh-interval 5` | Records to a file (`csv` or `json`) |
| `dotnet-counters monitor --counters System.Runtime -- dotnet exec app.dll` | Watches from start-up |

On .NET 9 and later, read these counters first (the `System.Runtime` meter):

- `dotnet.thread_pool.queue.length`
- `dotnet.thread_pool.thread.count`
- `dotnet.gc.pause.time`
- `dotnet.gc.last_collection.heap.size`
- `dotnet.monitor.lock_contentions`
- `dotnet.process.memory.working_set`

This meter has no "% time in GC" counter. That was in the old EventCounter, which you still see for apps on .NET 8 or earlier.

### dotnet-trace

| Command | What it does |
|---|---|
| `dotnet-trace collect -p <pid> --duration 00:00:00:30` | Default profiles `dotnet-common` plus `dotnet-sampled-thread-time`; `dd:hh:mm:ss` format |
| `dotnet-trace collect -p <pid> --profile gc-verbose` | GC collections plus sampled allocations |
| `dotnet-trace collect -p <pid> --profile database` | ADO.NET and EF Core commands |
| `dotnet-trace collect --format Speedscope -- dotnet exec app.dll` | Traces start-up; formats are `NetTrace` (default), `Speedscope`, `Chromium` |
| `sudo dotnet-trace collect-linux -p <pid>` | Real kernel CPU sampling plus native frames; defaults to `dotnet-common` plus `cpu-sampling` |
| `dotnet-trace list-profiles` | Shows the profiles your tool version has |
| `dotnet-trace report trace.nettrace topN -n 20` | Methods that used the most time in their own code, shown in the terminal |

| `collect` profiles | `collect-linux` profiles |
|---|---|
| `dotnet-common`, `dotnet-sampled-thread-time`, `gc-verbose`, `gc-collect`, `database` | `dotnet-common`, `cpu-sampling`, `thread-time`, `gc-verbose`, `gc-collect`, `database` |

> **Watch out!** `--profile cpu-sampling` does not exist for `dotnet-trace collect` any more. It was removed because it sampled every thread, busy or not. Use the default profiles to see total elapsed time, or `collect-linux` for true CPU sampling. `collect-linux` needs all of these:
>
> - Linux kernel 6.4 or later with user events
> - root (`CAP_PERFMON` or `CAP_SYS_ADMIN`)
> - glibc 2.27 or later
> - a .NET 10 or later target
>
> The buffer in memory is 256 MB by default. When it is full, events are thrown away. The app is not blocked.

### dotnet-dump

| Command | What it does |
|---|---|
| `dotnet-dump collect -p <pid>` | Writes a **Full** dump by default |
| `dotnet-dump collect -p <pid> --type Heap` | Types are `Full`, `Heap`, `Mini` and `Triage` (Triage removes personal data) |
| `dotnet-dump analyze <file>` | Opens the SOS shell (the debugger commands) |
| `dotnet-dump analyze <file> -c "clrstack -all" -c exit` | Runs commands without you typing them |

| SOS command | Answers |
|---|---|
| `threadpool`, `threadpoolqueue` | Is the pool starved, and what is waiting in the queue? |
| `clrstack -all`, `parallelstacks` | Where is every thread waiting? |
| `dumpasync` | Which async state machines (paused async methods) are stuck, and on what? |
| `syncblk` | Who holds which lock? |
| `dumpheap -stat`, `gcroot <address>` | What fills the heap (memory), and what keeps it in memory? |
| `pe` | What was the exception? |
| `analyzeoom`, `eeheap` | Why did the memory allocation fail, and where is the runtime's own memory? |

> **Watch out!** A Full or Heap dump reads the whole process memory. In a container near its memory limit, this can get the container OOM-killed (stopped for using too much memory). `dotnet-dump` also needs `ptrace`, so the container may need `SYS_PTRACE`. Dumps contain secrets and customer data. Sanjay's rule: they go to a locked storage account that deletes them after 7 days, never a shared drive.

### dotnet-gcdump

| Command | What it does |
|---|---|
| `dotnet-gcdump collect -p <pid> -o before.gcdump` | Only the objects and their links. Much smaller than a dump |
| `dotnet-gcdump collect -p <pid> --timeout 60` | Default timeout is 30 s |
| `dotnet-gcdump report before.gcdump` | Heap statistics in the terminal |

It forces a **full gen 2 GC** (the most complete garbage collection) to walk the heap. This pauses the process. While it runs, the target also holds up to 256 MB of events. Take two, some minutes apart, and compare them in Visual Studio or PerfView. Opening `.gcdump` files needs Windows.

### Dumps on crash and in chiseled containers

| Variable | Value |
|---|---|
| `DOTNET_DbgEnableMiniDump` | `1` to write a dump when the process crashes |
| `DOTNET_DbgMiniDumpType` | `1` Mini, `2` Heap (default), `3` Triage, `4` Full |
| `DOTNET_DbgMiniDumpName` | Path with `%p` (PID), `%e` (executable), `%h` (host), `%t` (time); default `/tmp/coredump.<pid>` |
| `DOTNET_EnableCrashReport` | `1` for a JSON crash report next to the dump (not on Windows) |

Chiseled images have no shell, so you cannot `exec` into them and install a tool. Point the dump path at a mounted volume (a shared disk). Or run the tools from a sidecar (a helper container) that shares the process namespace and `/tmp`. Native AOT apps support full dumps only.

> 🔗 **Deep dive:** Real production cases: [Q974 · crash dump from restarting pods](#sa-m20/h-q974-crash-dump-from-net-10-pods-restarting-on-aks) and [Q977 · dumpasync and a 100-second hang](#sa-m20/h-q977-dumpasync-and-the-100-second-reservations-hang). Also [Q980 · evidence before an OOMKill in chiseled pods](#sa-m20/h-q980-evidence-before-an-oomkill-in-chiseled-pods) and [Q983 · CPU doubled after a refactor](#sa-m20/h-q983-validation-refactor-doubles-cpu-with-no-errors). Also [Q984 · threads blocked on console logging](#sa-m20/h-q984-threads-blocked-on-console-logging-after-a-log-agent-swap). The last one is about the console logger's queue. `MaxQueueLength` is 2,500 and `QueueFullMode` is set to `Wait`. So a slow log agent blocks request threads. For telemetry setup, see [Observability Ch 2 · The distros, SDK 3.x and direct OTLP](#sre-otel/h-getting-it-into-azure-the-distros-sdk-3-x-and-direct-otlp).

> **Try this yourself:** On a laptop, run any ASP.NET Core app. In an endpoint, put a `Thread.Sleep(200)` inside `Task.Run(...).Wait()`. Send it 200 requests at the same time. Watch `dotnet.thread_pool.queue.length` in `dotnet-counters monitor`. Then take a dump and run `threadpool` and `clrstack -all`. You have just repeated the first incident in ten minutes.

More detail: [Ch 2 · Async, threads and memory](#net-async-memory) for the runtime side, and Module 20 of the encyclopedia for live debugging in production.

### Native crashes: access violation in a vendor DLL

An access violation means code touched memory that it may not touch. In native code, .NET usually can't catch it, so the process just dies. The crash shows where it failed, not who caused it.

Suppose a label-printing service calls a vendor's native DLL and dies now and then under load (for illustration). There are three usual suspects:

| Suspect | Typical mistake |
|---|---|
| Your interop code | Wrong buffer size, wrong `P/Invoke` signature, or a callback delegate that was collected |
| The vendor's code | It writes past the end of its own buffer |
| Both | The DLL isn't thread-safe, and you call it from many threads |

Work in this order:

1. **Capture a full dump** at the crash. On Linux or in containers, set `DOTNET_DbgEnableMiniDump=1` and choose a full dump type. On Windows, use Windows Error Reporting local dumps.
2. **Read the native and managed stacks** in WinDbg or `lldb`. Note that damaged memory often crashes later, somewhere innocent.
3. **Check your side**: every signature, size and string setting. Keep delegates alive for as long as native code may call them.
4. **Ask the vendor** whether calls may run in parallel. Until you know, allow one at a time.
5. **Contain it.** Run the DLL in a separate small process, so a crash loses one job, not the whole service.

To confirm a fix, replay the same load in a test for longer than the usual time between crashes.

## The .NET on Azure decision matrix

The whole page in one table. A team gets the ParcelPath default without a design review. You may do something different, but you must write down the reason. For example, a team that wants AKS writes down the Kubernetes feature that it needs.

| Decision | ParcelPath default | Do something different when | Chapter |
|---|---|---|---|
| Runtime | .NET 10 LTS | A .NET 11 feature is worth one more upgrade | [Ch 1](#net-modern-dotnet) |
| Language | C# 14, nullable on, warnings as errors in CI | Never below the SDK's default | [Ch 1](#net-modern-dotnet) |
| Request path | Async end to end, `CancellationToken` everywhere | Never | [Ch 2](#net-async-memory) |
| GC | Server GC with DATAS | Your measurements show that latency in traffic bursts is worse | [Ch 2](#net-async-memory) |
| API style | Minimal APIs, route groups, problem details | Large existing MVC apps keep controllers until AOT matters | [Ch 3](#net-aspnetcore) |
| DI | Constructor injection; scope validation on in CI | Background work creates its own scope | [Ch 3](#net-aspnetcore) |
| Data access | EF Core 10 projections, `AsNoTracking`, pooled contexts | Dapper on the same connection for a busy report | [Ch 4](#net-efcore) |
| Migrations | Idempotent script or bundle, separate stage, expand and contract | Never at start-up | [Ch 4](#net-efcore) |
| Outbound HTTP | Typed clients with a tuned standard resilience handler | Hedging for read-only calls to endpoints that have copies | [Ch 5](#net-http-resilience) |
| Caching | `HybridCache` over Azure Managed Redis | Output cache for anonymous, shared GET responses | [Ch 5](#net-http-resilience) |
| Identity | User-assigned managed identity, `ManagedIdentityCredential` | AKS pods use workload identity | [Ch 6](#net-azure-sdk-identity) |
| Config | App Configuration plus Key Vault references, 30 s refresh | Static settings stay in `appsettings.json` | [Ch 6](#net-azure-sdk-identity) |
| Hosting | Azure Container Apps | Functions for event-driven work; AKS only with a platform team | [Ch 7](#net-hosting-aot) |
| Images | `aspnet:10.0-noble-chiseled`, non-root, port 8080 | `-extra` when cultures or time zones matter | [Ch 7](#net-hosting-aot) |
| AOT | ReadyToRun by default. Native AOT per service after the checklist | Services that scale from zero, with a measured benefit | [Ch 7](#net-hosting-aot) |
| Local dev | Aspire app host and service defaults | Never required to run a service | [Ch 8](#net-aspire) |
| Pipelines | Multi-stage YAML, `extends` templates, environments with checks | Never classic releases | [Ch 9](#net-azure-devops) |
| Pipeline identity | Workload identity federation, Entra issuer | Never secrets | [Ch 9](#net-azure-devops) |
| Tests | Unit plus `WebApplicationFactory` plus Testcontainers plus contracts | Load and resilience tests before peak and after upgrades | [Ch 10](#net-testing) |
| Diagnostics | Counters first, then trace, dump or gcdump | `collect-linux` when you need the real CPU picture | [Ch 2](#net-async-memory) |

## Rules of thumb

These short rules help when you have no time to read a chapter.

**Runtime and language**

1. Use LTS for production. Use STS when a feature is worth the extra upgrade. Since 2026, STS gives no extra support time.
2. An upgrade is finished when the old image cannot be deployed, not when the build is green.
3. Read the breaking-change page before the release notes. Release notes show the good things. The breaking-change page saves your weekends.

**Async and memory**

4. One `.Result` on a request path can bring down a service at peak. Look for it in code review, as you would look for a password written in the code.
5. Raising `ThreadPool.SetMinThreads` treats the sign, not the cause. Find the blocking call.
6. Pass the `CancellationToken`. Work for a caller who has left is wasted.
7. In a container, the GC chooses its size from the memory limit. Set an honest limit.

**APIs and data**

8. Dependencies only point to equal or longer lifetimes: singleton to singleton, scoped to singleton or scoped. Never singleton to scoped.
9. Return DTOs, not entities.
10. Two collection `Include`s in one query make a cartesian product. It will hurt when real data arrives.
11. `ExecuteUpdateAsync` skips your interceptors. If your audit trail (record of changes) uses them, it is skipped too.
12. Migrations are deployments. Give them a stage, a review and an approval.

**Calling other services**

13. Every outgoing call has an attempt timeout shorter than your own time limit, and a total timeout shorter than your caller's.
14. Retries add load at exactly the worst moment for the other service. Retry only idempotent calls, once, with jitter.
15. One resilience handler per client. Two handlers make a retry storm.
16. Cache keys include everything that changes the answer. Put the retailer first.

**Azure**

17. `ManagedIdentityCredential` in production, `DefaultAzureCredential` on laptops.
18. Azure SDK clients are singletons. A client per request is a socket leak and a token fetch per request.
19. Container Apps until you can name the Kubernetes feature you need.
20. Chiseled images have no shell. Plan how you will diagnose problems before an incident, not during it.

**Shipping and testing**

21. Put approvals on environments, not in YAML that the requester can edit.
22. No pipeline holds a secret. Use federation, or nothing.
23. Mocks prove that you called the mock. Real dependencies in containers prove that the query works.
24. A flaky test has an owner and an end date, or you delete it.
25. Run a load test after every runtime upgrade, at the real peak rate: 2,500 lookups a second for the tracking API.

**Diagnostics**

26. Counters first, because they are free. Traces next. Dumps last, and keep them private.
27. `dotnet-gcdump` pauses the process with a full GC. Never run it on the busiest pod at the top of peak.
28. Check `dotnet-trace list-profiles` before you copy a command from an old blog post.

## Next steps

- [The ParcelPath story and cross-link map](#net-story)
- [Ch 1 · What's new in .NET 10 and C# 14](#net-modern-dotnet)
- [Ch 2 · Async, threads and memory](#net-async-memory)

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
- Aspire releases 17.0.0 to 17.0.2 (github.com/microsoft/aspire/releases).
- Microsoft Learn, "Testing with dotnet test" (learn.microsoft.com/dotnet/core/testing/unit-testing-with-dotnet-test).
- Microsoft Learn, diagnostics tools: dotnet-counters, dotnet-trace, dotnet-dump, dotnet-gcdump and "Collect dumps on crash" (learn.microsoft.com/dotnet/core/diagnostics).
- Microsoft Learn, Azure Pipelines: environments, approvals and checks, exclusive lock, Managed DevOps Pools, workload identity federation service connections and auditing (learn.microsoft.com/azure/devops).
