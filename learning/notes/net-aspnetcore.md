---
title: Ch 3 · ASP.NET Core minimal APIs, middleware and DI
track: .NET & Azure
date: 2026-12-12
summary: How a cache made singleton to make it work captured a scoped DbContext and showed one retailer another retailer's logo and returns address at ParcelPath, and the ASP.NET Core 10 knowledge that stops it happening again, covering the hosting model and request pipeline, middleware order (exception handling, HSTS, routing, authentication, rate limiting, output caching), minimal APIs and controllers with route groups, endpoint filters, TypedResults and .NET 10 built-in validation, DI lifetimes, captive dependencies and scope validation in every environment, keyed services, options validated on start, ProblemDetails and the .NET 10 exception-handler change, the built-in rate limiter, built-in OpenAPI generation (3.1 by default in .NET 10), health checks, and a Microsoft.Identity.Web recap.
---

## In short

ASP.NET Core is a small engine with three big moving parts. If you understand those three parts, most production bugs in an API stop being mysterious.

1. **The host.** `WebApplication.CreateBuilder` builds a generic host: configuration, logging, a dependency injection (DI) container and the Kestrel web server. `Build()` freezes the container. `Run()` starts the hosted services and the server, and handles graceful shutdown on `SIGTERM`.
2. **The pipeline.** Each request passes through a chain of **middleware**, in the order you wrote them in `Program.cs`, and the response passes back the other way. Order is behaviour. The exception handler must come first, authentication must come before authorisation, and a rate limiter that partitions by retailer must come after authentication.
3. **The container.** Every service has a **lifetime**. A **singleton** lives as long as the process, a **scoped** service lives for one request, and a **transient** service is created every time it's asked for. A longer-lived service must never hold a shorter-lived one. If it does, it creates a **captive dependency**: the scoped object, here a `DbContext` with a retailer filter, is silently promoted to live for the whole process.

ParcelPath learned point 3 the hard way. On Wednesday 2 December 2026, a retailer's tracking page showed another retailer's logo and returns address. The cause was a cache in `retailer-config-api` that had been made a singleton to make it actually cache, and so captured a scoped `DbContext` that every request on the replica then shared. The default safety net, **scope validation**, only runs when the environment is named `Development`. ParcelPath's laptops, tests, staging and production were all named something else.

The fixes, and the rest of this chapter:

- **Scope validation and build-time validation in every environment**, and a test that resolves every registered service.
- **Minimal APIs** in **route groups**, with **endpoint filters**, **`TypedResults`**, and the **built-in validation** that .NET 10 adds (`AddValidation()`).
- **Options** bound and **validated on start**, so a bad setting fails the deployment rather than the 2 a.m. request.
- **ProblemDetails** for every error, with the **.NET 10 change** that an `IExceptionHandler` which handles an exception now suppresses the middleware's own exception logs.
- The **built-in rate limiter**, partitioned by verified retailer identity and returning 429 (its default is 503), with counters that are per instance.
- **Built-in OpenAPI document generation** (`AddOpenApi`, since .NET 9), which produces **OpenAPI 3.1** by default in .NET 10.
- **Health checks** split into liveness and readiness, and **Microsoft.Identity.Web** for token validation.

> 🔗 **Deep dive:** this chapter teaches the framework. Token validation itself is in [JWT bearer validation with Microsoft.Identity.Web](#sec-tokens/h-2-jwt-bearer-validation-with-microsoft-identity-web), API authorisation flaws are in [BOLA and IDOR](#sec-owasp-web-api/h-1-bola-and-idor-is-this-object-yours), and the encyclopedia's answer on the same bug in a pricing service is [Q463: Singleton rules cache captures a DbContext](#sa-m10/h-q463-singleton-rules-cache-captures-a-dbcontext).

## The branding that belonged to someone else

### Tuesday 1 December: the cache that never cached

You arrive at ParcelPath on Tuesday 1 December 2026, two weeks before peak. **Shirish Kamble**, the CTO who hired you, gives you a one-line brief: "Get us through peak week without making the news." By lunchtime `tracking-api` has stalled at peak-like load, and the afternoon goes on that incident ([Ch 2](#net-async-memory)).

There's a quieter service you haven't looked at yet. `retailer-config-api` holds each retailer's **rules**: display name, logo, colours, support contact, returns address and notification settings. Retailers' tracking pages call it for their own branding block, and `tracking-api` calls it to label every response. It belongs to the retailer-integrations squad, in **Devika Menon**'s product area.

Its hot path goes through a class called `RetailerRulesCache`. Back in October (illustrative), a developer on the squad noticed something odd while profiling: the cache's hit rate was zero. The class was registered as **scoped**, so every request got a new, empty cache, filled it, and threw it away. The fix looked obvious, and it was a one-line diff:

```csharp
// before: a new, empty "cache" for every request
builder.Services.AddScoped<RetailerRulesCache>();
// after: one cache per replica, shared by every request
builder.Services.AddSingleton<RetailerRulesCache>();
```

Two reviewers approved it. The hit rate went to 99% (illustrative), and database calls from `retailer-config-api` fell by two orders of magnitude. Everyone was pleased. Nobody looked at the constructor:

```csharp
public sealed class RetailerRulesCache(ParcelDbContext db, ILogger<RetailerRulesCache> log)
{
    private readonly ConcurrentDictionary<string, CachedRules> _entries = new();

    public async Task<RetailerRules> GetAsync(string retailerId, CancellationToken ct)
    {
        if (_entries.TryGetValue(retailerId, out var hit) && !hit.Expired) return hit.Rules;

        db.CurrentRetailerId = retailerId;   // the global query filter reads this property
        var rules = await db.RetailerRules.AsNoTracking().SingleAsync(ct);   // "the filter picks the retailer"
        _entries[retailerId] = new(rules, DateTimeOffset.UtcNow.AddMinutes(10));
        return rules;
    }
}
```

While the class was scoped, this code was safe: one request, one context, one retailer. As a singleton, it holds **one `ParcelDbContext` for the whole replica**, shared by every request on every thread. And the retailer it queries for is a property on that shared object.

### Wednesday 2 December, 10:05: a retailer sees another retailer's logo

On Wednesday morning, early Christmas orders push traffic higher than anything since last December. At 09:58, Container Apps scales `retailer-config-api` out to six more replicas (illustrative). Each new replica starts with an empty cache, so for its first few minutes almost every request is a cache miss that goes to the database through the shared context, many of them at the same moment.

At 10:05, Devika takes a call from the e-commerce lead at a homeware retailer. There's no hello. "Why is your tracking page telling my customers to send their returns to somebody else's warehouse?" Devika opens the page while the lead is still talking: a sports retailer's logo sits where the homeware logo should be, above a returns address in another city. A shopper has already rung the homeware retailer to ask why their parcel should go back to a sports shop.

Devika pulls in **Sumedha Bhosle**, who owns `tracking-api` and knows how it calls `retailer-config-api`, and **Harshad Vyas**, the security engineer. Harshad treats it as a data incident from the first minute: one retailer's configuration has been served to another retailer, and the next field along in that same table could have been something that mattered more.

### 10:21: branding off, and the questions

At 10:21, Sumedha switches the retailer-branding feature flag off, so tracking pages fall back to neutral ParcelPath branding, and restarts every `retailer-config-api` replica to empty the caches. The wrong logos disappear. The bug doesn't: the flag only hides it.

Two questions follow. Harshad asks "how many?" Shirish asks "why now?"

"How many" takes until the evening. `retailer-config-api` logged the caller's retailer on every request, but not the retailer whose rules it returned. Harshad's team rebuilds the answer from database telemetry and cache timings. Between 09:58 and 10:21, about 340 tracking-page loads across 9 retailers (illustrative) showed another retailer's branding. Each wrong entry stayed in a replica's cache for up to its 10-minute expiry, which is why one retailer saw it "for a few minutes". No shopper's personal data was in the rules table, so this wasn't a personal-data breach. Harshad still notifies the affected retailers, as their contracts require.

"Why now" has a sharper answer, and you find it by 11:40. The singleton had been live since October. The race it contains only fires when two cache misses for **different** retailers hit the **same** replica within a few milliseconds of each other. That almost never happens on a warm replica at normal traffic. Wednesday's scale-out at near-peak traffic created six cold replicas at once.

### 16:40: the hotfix

The code fix is one line: put `AddScoped` back. It throws the cache away again, but it closes the leak, and Devika wants branding back on before the evening traffic. At 16:40 the hotfix reaches production. How it got there, through an old classic release pipeline with production rights and no approval step, is a second incident, and it's the crisis of [Ch 9](#net-azure-devops). This chapter is about why the bug existed and how to stop the next one.

### What the review found

On Thursday morning you run the review for the leak. **Prachi Naik**, in her first year and still raw from Tuesday, asks the question you want everyone to ask: "How did it pass every test for two months?" That's the right question, and it has a precise answer.

```mermaid
flowchart TB
  subgraph REP["One retailer-config-api replica"]
    S1["RetailerRulesCache<br/>singleton"] --> D1["ParcelDbContext<br/>resolved from the root scope,<br/>shared by every request"]
    D1 --> P1["CurrentRetailerId<br/>one property, many writers"]
  end
  QA["Request for retailer A<br/>cache miss"] --> S1
  QB["Request for retailer B<br/>cache miss, same moment"] --> S1
  D1 --> SQL["Azure SQL Database<br/>query filter uses whichever<br/>retailer was written last"]
  SQL --> OUT["Retailer A's entry holds<br/>retailer B's logo and<br/>returns address for 10 minutes"]
```

*One shared context, one mutable retailer property, two concurrent cache misses.*

Here's the chain, step by step:

1. **The singleton is built from the root container.** When a singleton is first resolved, the container resolves its dependencies from the **root scope**, not from the current request's scope.
2. **`ParcelDbContext` is scoped.** `AddDbContext` registers it as scoped. Resolved from the root scope, it's never disposed until the app shuts down, so it's "effectively promoted to singleton", in Microsoft's words. Every request on the replica now shares it.
3. **The retailer lives on the shared object.** The cache writes `CurrentRetailerId`, then runs a query whose global filter reads that property when the query executes.
4. **Two misses race.** Request A writes A. Before A's query is built, request B writes B. A's query runs with B's filter, and B's rules are stored under A's key for 10 minutes.
5. **Most of the time the race loses quietly.** When both queries overlap on the context, EF Core's concurrency check throws instead, and the request fails.

```mermaid
sequenceDiagram
  participant A as Request for retailer A
  participant B as Request for retailer B
  participant C as Shared ParcelDbContext
  participant DB as Azure SQL
  A->>C: set CurrentRetailerId to A
  B->>C: set CurrentRetailerId to B
  A->>DB: rules query, filter now reads B
  DB-->>A: retailer B rules
  A->>A: cache B rules under key A for 10 minutes
  B->>C: rules query while the context may still be busy
  C-->>B: second operation exception, or B rules
```

There were two symptoms that pointed at the bug for two months, but nobody joined them up:

- About 30 a day (illustrative) `InvalidOperationException`s said "A second operation was started on this context instance before a previous operation completed". A `DbContext` isn't thread-safe, and that message means two requests used one instance at once. A catch-all logged them at Warning, and they'd been filed as noise.
- Some other methods on the cache used tracking queries, so the shared context's change tracker kept every entity it had ever loaded, and the replicas' working set crept up between deployments.

### Why "review more carefully" is the wrong fix

The obvious reaction is to tell reviewers to look harder at lifetime changes. That won't work at 40 services, and it blames people for a gap in the system. The framework has a check that rejects this exact registration at start-up: **scope validation**. It's on by default only when the host environment is `Development`. At ParcelPath:

- Developers run services with `ASPNETCORE_ENVIRONMENT=Local`, a convention from the days when `appsettings.Development.json` pointed at shared cloud resources.
- **Yatin Shirodkar**'s integration tests use `WebApplicationFactory` with the environment set to `Testing`, seed one retailer and send one request at a time.
- The staging load test, which **Tushar Jadhav**'s platform team runs, uses one synthetic retailer token.
- Production is `Production`.

So the check never ran anywhere, and no test ever sent two retailers at once. The developer and both reviewers did what the system allowed. The system has to change, not the people.

The 16:40 hotfix closed the leak by going back to scoped, which also brought back the zero hit rate. The actions you agree on Thursday fix the design, not just the line:

| # | Action | Owner | Done by |
|---|---|---|---|
| 1 | Turn on `ValidateScopes` and `ValidateOnBuild` in every environment, through the hosting extensions in `ParcelPath.Common` | Tushar | Mon 7 Dec |
| 2 | Add a container test that resolves every registered service inside a scope, in CI | Yatin | Mon 7 Dec |
| 3 | Add a two-retailer isolation test: concurrent cold-cache requests for different retailers | Yatin | Tue 8 Dec |
| 4 | Make `RetailerContext` fail closed: set once by middleware from the validated token, throw if read before it's set | Sumedha | Tue 8 Dec |
| 5 | Rebuild the cache properly: an immutable snapshot per retailer in a singleton, loaded through a context created per load | Sumedha | Tue 8 Dec |
| 6 | Add an endpoint filter that rejects any response whose data belongs to a retailer other than the caller, plus a metric and an alert | Sumedha | Wed 9 Dec |
| 7 | Alert on any `DbContext` concurrency exception, in every service | Tushar | Wed 9 Dec |
| 8 | Retailer notifications and the incident record | Harshad | Fri 4 Dec |

```mermaid
timeline
  title retailer-config-api, the branding leak
  October : RetailerRulesCache becomes a singleton : Hit rate 0 to 99 percent
  October to December : Concurrency warnings filed as noise
  2 December 09.58 : Scale-out creates six cold replicas
  2 December 10.05 : A retailer calls Devika
  2 December 10.21 : Branding flag off, replicas restarted
  2 December 16.40 : Unapproved hotfix back to scoped, see Ch 9
  3 December : Review and eight actions
  7 December : Scope validation on in every environment
```

## How it works under the hood

### The hosting model: from Program.cs to a listening socket

**In plain English:** the host is the part of your app that exists before any request does. It reads configuration, builds the DI container, starts background work and the web server, and later shuts them all down tidily.

Think of the host as a theatre. Configuration is the script, the DI container is the cast list, middleware is the stage crew passing each scene along, and Kestrel is the front door where the audience arrives. Nothing performs until `Run()`. Where the analogy breaks: a theatre can recast a part between shows. The DI container can't. After `Build()`, the cast list is frozen until the process restarts.

```mermaid
flowchart TB
  A["WebApplication.CreateBuilder"] --> B["Configuration sources<br/>appsettings, environment JSON,<br/>env vars, command line"]
  B --> C["builder.Services<br/>registrations only"]
  C --> D["builder.Build<br/>container created,<br/>ValidateOnBuild runs here"]
  D --> E["app.Use and app.Map<br/>pipeline and endpoints"]
  E --> F["app.Run"]
  F --> G["Hosted services start"]
  G --> H["Kestrel listens on 8080<br/>in .NET container images"]
  H --> I["SIGTERM"]
  I --> J["ApplicationStopping,<br/>drain up to ShutdownTimeout"]
  J --> K["Hosted services stop,<br/>root container disposed"]
```

What `WebApplication.CreateBuilder` does for you:

- **Configuration**, in order, with later sources winning: `appsettings.json`, `appsettings.{Environment}.json`, user secrets (in `Development` only), environment variables, then command-line arguments. The environment name comes from `ASPNETCORE_ENVIRONMENT` or `DOTNET_ENVIRONMENT`. If neither is set, it's `Production`.
- **Logging** providers: console, debug and EventSource, plus EventLog on Windows.
- **The DI container**, with scope validation and build validation turned on **only when the environment is `Development`**. That one line in the docs was ParcelPath's incident.

A worked example: the same `retailer-config-api` image, started under each of ParcelPath's environment names.

| `ASPNETCORE_ENVIRONMENT` | Scope validation by default | User secrets loaded | `appsettings.{env}.json` it looks for |
|---|---|---|---|
| `Local` (laptops) | Off | No | `appsettings.Local.json` |
| `Testing` (Yatin's suite) | Off | No | `appsettings.Testing.json` |
| `Staging` | Off | No | `appsettings.Staging.json` |
| `Production` | Off | No | `appsettings.Production.json` |
| `Development` (used by nobody) | **On** | Yes | `appsettings.Development.json` |

The one row with the safety net switched on was the one row nobody used.
- **Kestrel**, the cross-platform web server. .NET container images listen on port 8080 by default.

`Build()` creates the container. From that moment, registrations are frozen. If `ValidateOnBuild` is on, `Build()` tries to create the call site for every registered service, and with `ValidateScopes` it also rejects scoped services injected into singletons. That's why it's the cheapest place to catch a lifetime bug: before the first request, in the pipeline that deploys the service.

`Run()` starts the hosted services, then the server. Since .NET 8, `IHostedLifecycleService` gives you `StartingAsync` and `StartedAsync` hooks. In .NET 10, `BackgroundService` runs **all** of `ExecuteAsync` on a background thread. Previously, the synchronous code before the first `await` ran on the start-up thread and blocked other services. If you relied on that, move the work into `StartAsync`.

Shutdown is just as important for an API that scales in and out all day. On `SIGTERM`, the host raises `ApplicationStopping`, then Kestrel stops accepting new connections and gives in-flight requests until the **shutdown timeout** (30 seconds by default) to finish. Then hosted services stop and the root container disposes its singletons. If your platform kills the container sooner than that timeout, requests are cut off mid-flight. Match the two numbers. The Kubernetes view of the same dance is in [Probe endpoints and graceful shutdown in ASP.NET Core](#k8s-pod-lifecycle/h-5-c-probe-endpoints-and-graceful-shutdown-in-asp-net-core).

> **Boundary check:** the host gives you defaults, not decisions. It doesn't know your platform's grace period, which environment names you use, or which checks you need outside `Development`. Every default that matters in production deserves an explicit line in `Program.cs`.

**Edge cases and exceptions:**

- **Environment names are case-insensitive; file names on Linux are not.** `ASPNETCORE_ENVIRONMENT=production` makes `IsProduction()` true, but the container looks for `appsettings.production.json`, and `appsettings.Production.json` is silently skipped. Use the exact casing everywhere.
- **Two variables, one winner.** If both `DOTNET_ENVIRONMENT` and `ASPNETCORE_ENVIRONMENT` are set, a web app uses `ASPNETCORE_ENVIRONMENT`. Set one, explicitly, in the container app (implementation section 6 does).
- **The platform's grace period beats your timeout.** If the platform kills the container before the host's shutdown timeout ends, in-flight requests are cut off. Check the platform's termination grace period and set `HostOptions.ShutdownTimeout` a little below it.

> **Watch out!** .NET 10 marks `WebHostBuilder`, `IWebHost` and `WebHost` obsolete. Two of ParcelPath's older services still use `Startup` classes on the web host. Move them to `WebApplication.CreateBuilder` as part of the .NET 10 upgrade in [Ch 1](#net-modern-dotnet).

### The request pipeline: an onion of middleware

**In plain English:** every request walks through the same short corridor of components, in a fixed order, and the response walks back out the same way. Any component can stop the walk and answer on its own.

**The everyday analogy:** departures at an airport: check-in, security, passport control, the gate. Arrivals come back through the same building in reverse. Where the analogy breaks: in an airport, a problem at the gate is the gate's problem. In the pipeline, the outer layers wrap the inner ones, so the first desk (the exception handler) also sees the gate's failures on the way back out.

Middleware is a chain of functions, and each one receives the request and a `next` delegate. It can do work, call `next`, then do more work on the way back out. Or it can short-circuit, writing a response without calling `next`. Microsoft's docs describe it as running in the order you add it for the request, and in reverse for the response.

```text
request  -> ExceptionHandler -> Hsts -> Routing
         -> Authentication -> Authorization
         -> RetailerResolution -> RateLimiter
         -> OutputCache -> endpoint
response <- the same layers, inside out
```

Three things about the onion catch people out:

1. **The outer layer sees everything the inner layers do.** That's why the exception handler goes first. It wraps the whole chain, so an exception thrown anywhere inside becomes a ProblemDetails response.
2. **Once the response has started, headers are locked.** Middleware that tries to set a header after `next` has started writing the body throws. Check `Response.HasStarted`, or use `Response.OnStarting`.
3. **Conventional middleware classes are created once.** A class passed to `app.UseMiddleware<T>()` is constructed once for the life of the app. Inject a scoped service into its **constructor** and you've built the incident again. Put scoped services in the `InvokeAsync` parameters instead, or implement `IMiddleware` (factory-based middleware), which is resolved per request.

`WebApplication` also adds middleware for you. It inserts `UseRouting` near the start if you didn't call it, `UseAuthentication` and `UseAuthorization` right after routing if those services are registered, and `UseEndpoints` at the end. That's convenient until you need something to run between routing and authentication, or before routing. Then call them explicitly, so the order on the page is the order that runs.

A worked example: a retailer's script calls `GET /v1/retailers/me/rules` with an expired token.

1. **Exception handler:** wraps the rest and waits.
2. **HSTS, forwarded headers:** add a header and fix up the scheme and client IP.
3. **Routing:** matches the endpoint in the `/v1/retailers/me` group and attaches its metadata.
4. **Authentication:** the token fails validation. Authentication doesn't reject anything; it leaves `HttpContext.User` anonymous.
5. **Authorisation:** the group's `retailer` policy needs an authenticated caller with the role, so it short-circuits with a 401 challenge and an empty body.
6. **On the way out:** status code pages see an empty 401 and write a ProblemDetails body.

Retailer resolution, the rate limiter and the handler never run. That's correct, and it has a consequence: a flood of requests with bad tokens never touches the per-retailer limiter, which is why the coarse per-IP limit lives at the edge.

**Edge cases and exceptions:**

- **An exception after the response has started can't become a problem response.** The exception handler can only rewrite a response that hasn't begun. A streaming endpoint that fails halfway gives the client a truncated body; the handler logs and rethrows. Design streamed responses so a truncated one is detectable.
- **Terminal middleware hides later middleware.** Anything mapped as terminal (health checks on their path, static files) answers before later middleware runs. That's why probes need `AllowAnonymous()` and `DisableRateLimiting()` metadata, not a position trick.
- **`app.Use` before `UseRouting` sees no endpoint.** `context.GetEndpoint()` is `null` there, so middleware that reads endpoint metadata must sit after routing.

### Middleware order, and why each position matters

This is ParcelPath's standard order for an API, with the reason for each position:

```mermaid
flowchart TB
  M1["1 ExceptionHandler and StatusCodePages<br/>wraps everything, returns ProblemDetails"] --> M2["2 HSTS<br/>outside Development only"]
  M2 --> M3["3 ForwardedHeaders<br/>before anything reads scheme or client IP"]
  M3 --> M4["4 Routing<br/>chooses the endpoint and its metadata"]
  M4 --> M5["5 Authentication<br/>sets HttpContext.User"]
  M5 --> M6["6 Authorization<br/>applies policies from endpoint metadata"]
  M6 --> M7["7 Retailer resolution<br/>maps the verified client to a retailer"]
  M7 --> M8["8 RateLimiter<br/>partitions by verified retailer"]
  M8 --> M9["9 OutputCache<br/>after auth, varies by retailer"]
  M9 --> M10["10 Endpoint<br/>filters, validation, handler"]
```

- **Exception handling first.** In production, `UseExceptionHandler` catches anything thrown later and, with `AddProblemDetails`, writes an RFC 9457 problem response. The developer exception page is added automatically only in `Development`.
- **HSTS** adds `Strict-Transport-Security`. It matters most to browsers; for an API called server to server it's cheap insurance. For APIs, don't rely on HTTP-to-HTTPS **redirects** either: a client that sent a token over plain HTTP has already leaked it. Turn off plain HTTP at the ingress (in Container Apps, set the ingress to refuse insecure traffic).
- **Forwarded headers** before anything that reads the scheme or the client IP. Behind Container Apps ingress or Front Door, the app sees the proxy's connection, not the caller's.
- **Routing** picks the endpoint. Everything after it can read the endpoint's **metadata**: its authorisation policy, rate-limit policy and cache policy.
- **Authentication, then authorisation.** Authentication works out who the caller is. Authorisation decides whether they're allowed to call this endpoint. Swap them and every policy sees an anonymous user.
- **Rate limiting after routing** whenever you use endpoint-specific policies (`RequireRateLimiting` or `[EnableRateLimiting]`), which Microsoft's docs require. ParcelPath also puts it **after authentication**, because it partitions by the verified retailer. A limiter that runs before authentication can only partition by something the caller typed, which is the trap in [Q484: Spoofed tenant header drains a rival quota](#sa-m10/h-q484-spoofed-tenant-header-drains-a-rival-quota). Put a coarse per-IP limit at the edge instead.
- **Output caching** after `UseRouting`, `UseCors`, `UseAuthentication` and `UseAuthorization`, as the docs require. ParcelPath puts it after the rate limiter, so every call counts against the retailer's quota, including cache hits. The alternative, cache before limiter, makes hits free. That's a business choice, so write it down.

A worked example: what each misplacement in ParcelPath's order would actually do.

| Mistake | What retailers would see |
|---|---|
| `UseAuthorization` before `UseAuthentication` | Every protected call fails: the policy sees an anonymous caller |
| `UseRateLimiter` before authentication and retailer resolution | Every call to a `per-retailer` endpoint fails with a 500: the partition reads `RetailerContext`, which throws because no retailer is set yet |
| `UseOutputCache` before `UseAuthorization` | A cached response can be served before authorisation has looked at the caller |
| `UseExceptionHandler` last | Exceptions from earlier middleware escape as bare 500s with no problem body and no trace ID |
| `UseForwardedHeaders` after anything that reads client IP | Every caller appears to have the ingress's address, so per-IP limits share one bucket |

> **Boundary check:** the right order doesn't make each component correctly configured. `UseForwardedHeaders` with default options trusts only loopback proxies, so behind Container Apps ingress it ignores the forwarded headers until you configure the known proxy ranges (shape only, as the implementation section notes).

> **Aha!** Output caching by default **doesn't cache authenticated requests** or responses that set cookies. Every `tracking-api` call carries a retailer token, so caching it needs a custom policy, and that policy must vary by retailer. If it doesn't, you've built the same cross-retailer leak with a cache instead of a `DbContext`. Output caching and HybridCache in depth are in [Ch 5](#net-http-resilience); the general patterns are in [ASP.NET Core output caching](#sd-caching/h-asp-net-core-output-caching).

> **Mini-challenge:** To "reject floods earlier", a developer moves `app.UseRateLimiter()` up to just after `app.UseRouting()`, above authentication. Tests pass locally because the test suite calls only the probes and the OpenAPI document. What happens in staging, and is it a security hole?
>
> <details><summary>Answer</summary>
>
> Every request to the `/v1/retailers/me` group fails with a 500. The `per-retailer` policy resolves `RetailerContext` to choose a partition, and reading `RetailerId` before the resolution middleware has set it throws. It isn't a security hole, because `RetailerContext` fails closed: it throws instead of guessing a retailer. That's the design working. Had the partition read a retailer ID from a header instead, the same move would have "worked" and let any caller spend a rival's quota. Move the limiter back after retailer resolution, and add a test that calls a real group endpoint, not just the probes.
>
> </details>

### Endpoint routing and metadata

Since ASP.NET Core 3.0, routing is split in two. `UseRouting` **matches** the request to an endpoint and stores it on the `HttpContext`. The endpoint **executes** at the end of the pipeline. Everything in between can read the matched endpoint's metadata with `context.GetEndpoint()`.

That split is what makes per-endpoint policies work. `RequireAuthorization("retailer")`, `RequireRateLimiting("per-retailer")` and `CacheOutput("tracking")` don't run anything themselves. They attach metadata, and the matching middleware reads it. So a policy with no middleware does nothing, and middleware placed before routing can't see per-endpoint policies.

**The everyday analogy:** luggage tags. Check-in (routing) ties tags to your bag: "fragile", "priority", "Leeds". Each later desk reads the tag it cares about. A "priority" tag with no priority desk in the airport does nothing at all. Where the analogy breaks: a missing desk in an airport is obvious. `RequireRateLimiting("per-retailer")` with no `UseRateLimiter()` in the pipeline compiles, runs and limits nothing, silently.

> **Boundary check:** metadata is a request, not an enforcement. Only the middleware that reads it enforces anything, which is why Template 2 applies the whole pipeline through one shared extension method.

### Minimal APIs and controllers: the same pipeline, two programming models

Both run on the same host, the same routing and the same middleware. They differ in how you write the endpoint, and in what happens between routing and your code.

| | Minimal APIs | Controllers |
|---|---|---|
| Shape | Lambdas or static methods mapped with `MapGet`, `MapPost` | Classes with action methods and attributes |
| Organisation | `MapGroup` route groups, extension methods per feature | Controller classes, areas, conventions |
| Cross-cutting code | Endpoint filters (`IEndpointFilter`) | Action, resource, result and exception filters |
| Validation | Built in from .NET 10 with `AddValidation()` | `[ApiController]` automatic 400 with model state |
| Return types | `TypedResults` and `Results<T1, T2>` unions | `ActionResult<T>`, `IActionResult` |
| Native AOT | Supported, with the request delegate generator | Not supported |
| OpenAPI | Built-in generator reads the types directly | Built-in generator, through API Explorer |
| Best for | New services, small surfaces, AOT, high throughput | Large existing estates, heavy MVC filter use |

ParcelPath's rule is simple. **New services use minimal APIs. Existing controller services stay as they are** unless there's another reason to touch them. Rewriting hundreds of working actions "for speed" is rarely the best use of a peak-season team; the encyclopedia argues the numbers in [Q477: Moving 600 controller actions to minimal APIs for speed](#sa-m10/h-q477-moving-600-controller-actions-to-minimal-apis-for-speed).

**Edge cases and exceptions:**

- **Both models can live in one app.** `AddControllers` plus `MapControllers` alongside `MapGroup` works, and the fallback authorisation policy covers both. Migrate one feature at a time, not the whole service.
- **Validation differs between them.** `[ApiController]` returns its automatic 400 from model state; minimal APIs need `AddValidation()` on .NET 10. A service with both has two validation paths, so test both.

### Route groups, endpoint filters and TypedResults

**In plain English:** a route group lets you say something once ("all of these need a retailer token and the per-retailer limit") instead of on every endpoint. A filter wraps the handler to check or change what goes in and comes out. `TypedResults` makes the possible responses part of the method's type.

**The everyday analogy:** an office floor with a keycard reader on its door. Every room on that floor needs the card. A room built in the lobby needs nothing, however confidential its contents. Where the analogy breaks: floors don't nest, but groups do. A group inside a group gets both groups' conventions, which is useful and occasionally surprising.

A **route group** is a prefix plus a set of conventions applied to every endpoint mapped on it. `MapGroup("/v1").RequireAuthorization("retailer")` means every endpoint in the group needs the policy. That's only true for endpoints mapped **on the group**. An endpoint mapped on `app` gets nothing, which is how [Q478: Six endpoints outside the group ship anonymous](#sa-m10/h-q478-six-endpoints-outside-the-group-ship-anonymous) happened. ParcelPath sets an authorisation **fallback policy** so an endpoint with no metadata needs an authenticated caller, and marks the few public ones (probes) with `AllowAnonymous()`.

An **endpoint filter** wraps the handler, like middleware for one endpoint or one group. It sees the bound arguments, can short-circuit with a result, and can inspect the result on the way out. Filters run in the order they're added, outer first. ParcelPath uses one filter for the lesson of this incident: a **response ownership check** that compares the retailer on the returned data with the caller's retailer, and returns a 500 problem, increments a metric and logs at Error if they differ. It's a last line of defence, not the primary control, but it would have turned a two-hour silent leak into an alert in seconds.

**`TypedResults`** returns concrete result types (`Ok<T>`, `NotFound`, `ValidationProblem`). Declare the handler's return type as a union, such as `Results<Ok<RetailerRulesView>, NotFound>`, and two things happen. The compiler stops you returning something you didn't declare, and the OpenAPI generator documents every response without extra attributes. Prefer `TypedResults` to `Results` in new code.

**Edge cases and exceptions:**

- **Filters never see what middleware rejected.** A 401 from authorisation or a 429 from the limiter is written before the endpoint runs, so no endpoint filter sees it. Log and measure those in middleware, not in filters.
- **The ownership filter sees values, not streams.** It can inspect an `Ok<T>` value. A handler that streams a file or writes to the response directly bypasses it. Keep retailer data in typed results, or check ownership before streaming.
- **Filter order is outer first.** Filters added on the group run before filters added on the endpoint. Put the cheap rejecting filters outside the expensive ones.

```mermaid
sequenceDiagram
  participant K as Kestrel and middleware
  participant G as Route group conventions
  participant F1 as RetailerScope filter
  participant V as Validation filter
  participant H as Handler
  K->>G: matched endpoint with group metadata
  G->>F1: authorised caller
  F1->>V: retailer present and active
  V->>V: DataAnnotations on query, headers and body
  V-->>K: 400 ProblemDetails if invalid
  V->>H: valid arguments
  H-->>F1: Results of Ok or NotFound
  F1->>F1: data retailer equals caller retailer
  F1-->>K: response, or 500 problem and a metric if not
```

### Validation in .NET 10 minimal APIs

**In plain English:** validation checks that a request is well formed before your code runs: required fields present, lengths sensible, formats right. If not, the caller gets a 400 that lists what's wrong.

**The everyday analogy:** a post room that won't accept a parcel with no postcode. It checks the label, quickly and without opening anything. Where the analogy breaks: the post room never asks whether you're allowed to send to that address. Validation doesn't either; that's authorisation.

Before .NET 10, minimal APIs didn't validate anything. You called a validator by hand or used a library. .NET 10 adds **built-in validation**:

- Call `builder.Services.AddValidation()`. A source generator discovers the types used by your minimal API handlers, so it works with Native AOT.
- It validates **query parameters, headers and request bodies** using `DataAnnotations` attributes, your own `ValidationAttribute` subclasses and `IValidatableObject`. Records are supported.
- An invalid request gets a **400 Bad Request** with validation details, shaped as ProblemDetails. You can customise the response through `IProblemDetailsService`.
- Turn it off for one endpoint with `.DisableValidation()`.
- The generator only discovers types in the assembly that calls `AddValidation()`. If your endpoints live in another assembly, call it there too.
- The APIs moved to the `Microsoft.Extensions.Validation` namespace and package during the .NET 10 cycle, with type forwards in place.

Two gaps to know about. Route values aren't in the list, so constrain them in the route template instead (`{orderRef:length(1,35)}`). And unknown JSON properties are ignored by default, because `System.Text.Json` skips unmapped members. If a misspelt field should be an error rather than silently dropped, set `UnmappedMemberHandling` to `Disallow`.

A worked example: a retailer's admin screen sends `PUT /v1/retailers/me/returns-address` with `Town` empty and `Postcode` as `ls1 4ap`. `SetReturnsAddress` never runs. The caller gets one 400 problem listing two errors: `Town` is required, and `Postcode` doesn't match the pattern. The second one is a surprise. `ls1 4ap` is a real postcode, typed in lower case, and the pattern in implementation section 4 only accepts capitals.

**Edge cases and exceptions:**

- **Case and spacing in real-world formats.** Normalise before validating (upper-case the postcode in the client, or accept lower case in the pattern and upper-case on save). Rejecting valid input is a bug too.
- **A missing `required` member fails earlier.** C# `required` properties are enforced by `System.Text.Json` during deserialisation, before validation runs, so the caller gets a 400 without the per-field list. Check what your version returns and decide whether you want `required`, `[Required]` or both.
- **Validation is synchronous and local.** It can't ask the database whether a value is unique or belongs to the caller. Those checks live in the handler or the data layer.

> **Boundary check:** validation proves the request is well formed. It doesn't prove it's allowed, sensible or safe to store. A perfectly valid returns address can still belong to the wrong retailer if your data layer lets it.

> **Interview tip:** if asked "how do you validate input in a minimal API?", say: on .NET 10, `AddValidation()` with DataAnnotations or `IValidatableObject`, which returns a 400 problem response; before .NET 10, an endpoint filter or a library. Then add that validation checks shape, not ownership. "Is this order yours?" is an authorisation question for the data layer, as [BOLA and IDOR](#sec-owasp-web-api/h-1-bola-and-idor-is-this-object-yours) explains.

### DI lifetimes: three promises

**In plain English:** when you register a service, you also say how long one instance lasts and who shares it. Getting that wrong doesn't crash anything. It quietly makes one request's data visible to another.

**The everyday analogy:** a hotel. The **lift** is a singleton: one per building, shared by every guest, for the life of the hotel. Your **room key card** is scoped: valid for your stay, for you alone. A **paper cup** at the water cooler is transient: a new one each time. A captive dependency is gluing one guest's key card inside the lift, so every guest who rides it opens that guest's room. Where the analogy breaks: a hotel's key cards expire on their own. The DI container only checks lifetimes when scope validation is on.

A lifetime is a promise about how long an instance lives and who shares it.

| Lifetime | Created | Shared by | Disposed | ParcelPath examples |
|---|---|---|---|---|
| Singleton | First resolution | Every request, every thread | App shutdown | `RetailerRulesSnapshot`, `HybridCache`, Azure SDK clients, `IOptionsMonitor` |
| Scoped | Once per scope, one scope per HTTP request | Everything in that request | End of the request | `ParcelDbContext`, `RetailerContext`, `IOptionsSnapshot` |
| Transient | Every resolution | Nobody | End of the scope that created it | Small stateless helpers |

The rule follows from the promises: **a service may depend only on services that live at least as long as it does.**

A worked example: `retailer-config-api`'s registrations after the fix, read against the rule.

| Registration | Lifetime | Depends on | Legal? |
|---|---|---|---|
| `RetailerRulesSnapshot` | Singleton | Nothing | Yes |
| `RetailerRulesRefresher` | Singleton (hosted) | `IServiceScopeFactory`, the snapshot, `IOptionsMonitor` | Yes: all singletons |
| `ParcelDbContext` | Scoped | `RetailerContext` (scoped), options | Yes: same lifetime |
| `RetailerContext` | Scoped | Nothing | Yes |
| The old `RetailerRulesCache` | Singleton | `ParcelDbContext` (scoped) | **No**: the incident |

```mermaid
flowchart LR
  T["Transient"] -->|"may use"| S["Scoped"]
  T -->|"may use"| G["Singleton"]
  S -->|"may use"| G
  G -.->|"never: captive dependency"| S
  G -.->|"avoid: transient lives forever"| T
  G -->|"instead, per unit of work"| F["IServiceScopeFactory<br/>or IDbContextFactory"]
```

The arrows that go the wrong way:

- **Singleton holds scoped.** The scoped service is created once, in the root scope, and lives for ever. A `DbContext` becomes shared, not thread-safe and an ever-growing cache. Any per-request value stored on it, such as the retailer a query filter reads, is now shared by every request on every thread. This is ParcelPath's incident.
- **Singleton holds transient.** Less dangerous, but the transient now lives for ever too. If it's `IDisposable` and resolved from the root, the root container also keeps it until shutdown, which is a slow memory leak.
- **Scoped resolved from the root provider.** `app.Services.GetRequiredService<ParcelDbContext>()` at start-up gives you a root-scoped context. Create a scope with `app.Services.CreateScope()` (or `CreateAsyncScope()` when services implement `IAsyncDisposable`) and dispose it.

When a singleton or a background service genuinely needs scoped work, it creates a **scope per unit of work** with `IServiceScopeFactory`, or, for EF Core, a context per unit of work from `IDbContextFactory<T>`. One scope per message or per timer tick, never one per process. [Ch 4](#net-efcore) covers context factories and pooling; [Q464](#sa-m10/h-q464-pooled-dbcontext-keeps-the-previous-tenant) shows how `DbContext` pooling leaks tenant state in a different way.

> **Boundary check:** lifetimes govern instances, not data. A perfectly scoped service that copies a value into a static field, or a singleton cache keyed by the wrong thing, leaks just as well. Lifetime rules are necessary for isolation, never sufficient.

**Edge cases and exceptions:**

- **Typed `HttpClient`s captured by a singleton** keep one handler for ever, so they stop picking up DNS changes. Inject `IHttpClientFactory` into singletons, or register the client's consumer as transient or scoped.
- **`IDisposable` transients resolved from the root** are tracked by the root until shutdown: a slow leak that looks like a memory problem, not a DI one.
- **A scope per message, not per process.** A background consumer that creates one scope at start-up and reuses it has rebuilt the captive dependency by hand, with no container to warn it.

### Captive dependencies and the root scope

Why does a singleton get the root scope's instance? Because singletons are cached at the root. When the container first builds a singleton, it builds the singleton's dependencies from the root scope too, whichever request happened to trigger it. The request scope exists, but the singleton never sees it.

That's why every request on a replica shared one `ParcelDbContext`, and why the leak needed two cache misses for different retailers on the same replica at the same moment. There's a worse variant. If the context had read the retailer **once, in its constructor**, the first request to reach the singleton after start-up would have fixed the retailer for the life of the replica: first caller wins, for everyone, all day.

There's a subtler version without a `DbContext`. `IHttpContextAccessor` is a singleton that reads the current request through an `AsyncLocal`. Reading it **at call time** is correct per request. Reading it **in a constructor** and storing the value is only correct as long as the object is scoped. One lifetime change later, the stored value is wrong. Microsoft's DI guidance says to avoid static access to `HttpContext` for this kind of reason. ParcelPath's fixed `RetailerContext` doesn't read `HttpContext` at all. Middleware sets it from the validated token, once per request.

A worked example, on one cold replica at 09:58 on Wednesday (timings illustrative):

1. **09:58:02.110:** the first request after start-up needs `RetailerRulesCache`. The container builds the singleton and, for its constructor, builds a `ParcelDbContext` from the root scope. That context will live until the replica stops.
2. **09:58:02.140:** a cache miss for R-HOME writes `CurrentRetailerId = "R-HOME"` on the shared context.
3. **09:58:02.142:** a cache miss for R-SPORT, on another thread, writes `"R-SPORT"` on the same context.
4. **09:58:02.145:** R-HOME's query is built and reads the filter value: `"R-SPORT"`.
5. **For the next 10 minutes:** R-HOME's cache entry holds R-SPORT's logo and returns address.

Three milliseconds of overlap, ten minutes of wrong branding. That ratio is why the bug hid for two months.

> **Mini-challenge:** With `ValidateScopes` and `ValidateOnBuild` both on, which of these does the host reject at `Build()`, which fail later, and which are fine?
>
> 1. `AddSingleton<RetailerRulesSnapshot>()`, no constructor parameters.
> 2. `AddSingleton<IRetailerRegistry, CachedRetailerRegistry>()`, where the constructor takes `IOptionsSnapshot<RegistryOptions>`.
> 3. `AddSingleton<IRetailerRegistry>(sp => new CachedRetailerRegistry(sp.GetRequiredService<ParcelDbContext>()))`.
> 4. A scoped `RetailerContext` taken as an `InvokeAsync` parameter by conventional middleware.
>
> <details><summary>Answer</summary>
>
> 1 is fine. 2 is rejected at `Build()`: `IOptionsSnapshot<T>` is scoped, so it's a captive dependency the validator can see. 3 passes `Build()`, because the dependency is hidden in a lambda, and then throws on first resolution, when the lambda asks the root provider for a scoped `ParcelDbContext`. That's on the first request that needs the registry, not at deployment, which is why the container test resolves everything in CI. 4 is fine: `InvokeAsync` parameters are resolved per request.
>
> </details>

### Scope validation: what it checks and when it runs

**In plain English:** scope validation is the container checking your lifetime promises for you, either when it builds (`ValidateOnBuild`) or when a service is resolved (`ValidateScopes`).

**The everyday analogy:** a smoke alarm wired to work only in the show home. Every real house on the estate has one on the ceiling, and none of them will ever beep. ParcelPath's houses were called `Local`, `Testing`, `Staging` and `Production`.

Scope validation has two switches on `ServiceProviderOptions`:

- **`ValidateScopes`** throws when a scoped service is resolved from the root provider, and when a scoped service is injected into a singleton.
- **`ValidateOnBuild`** checks, at `Build()`, that every registered service can be constructed. Combined with `ValidateScopes`, it reports captive dependencies before the app takes traffic.

Both are on by default **only in `Development`**. Turn them on everywhere:

```csharp
builder.Host.UseDefaultServiceProvider(o =>
{
    o.ValidateScopes = true;
    o.ValidateOnBuild = true;
});
```

With that on, the October diff would never have reached review. The service would have refused to start on the developer's laptop with an error of this shape: `Cannot consume scoped service 'ParcelDbContext' from singleton 'RetailerRulesCache'.`

What it doesn't catch:

- **Factory registrations.** `AddSingleton(sp => new X(sp.GetRequiredService<Y>()))` hides the dependency inside a lambda, so `ValidateOnBuild` can't see it. `ValidateScopes` still throws at run time when the lambda resolves a scoped service from the root provider, but only when that code path runs.
- **Service location through `IHttpContextAccessor`.** `HttpContext.RequestServices.GetRequiredService<T>()` cached in a field bypasses validation entirely.
- **Open generics**, which are validated when a closed type is first resolved.
- **Captured values rather than services**, like a retailer ID copied into a singleton's field.

So scope validation is necessary, not sufficient. ParcelPath adds a CI test that builds the host and resolves every registered service type inside a scope, and the two-retailer isolation test that would have caught the leak whatever its cause.

> **Boundary check:** scope validation checks the container's graph, nothing else. It can't see captured values, service location or factory lambdas until they run, and it says nothing about whether two tenants' data can mix. Treat a clean `Build()` as "no obvious lifetime mistakes", not "isolated".

> **Mini-challenge:** a `BackgroundService` that drains a Service Bus queue takes `ParcelDbContext` in its constructor. With `ValidateScopes` on, what happens, and what's the fix?

<details><summary>Answer</summary>

Hosted services are singletons, so the host refuses to start: the container rejects a scoped service injected into a singleton. Inject `IServiceScopeFactory` (or `IDbContextFactory<ParcelDbContext>`) and create one scope or one context per message, disposing it when the message is done. The encyclopedia's version is [Q449](#sa-m09/h-q449-captive-scoped-tariff-rules-in-a-hosted-service).

</details>

### Keyed services

**In plain English:** keyed services let you register several implementations of the same interface under different labels, and ask for one by its label.

**The everyday analogy:** a print room with one tray for thermal labels and one for paper, each with a label on the front. The job says which tray. Where the analogy breaks: a print room clerk would notice a job marked "Thermal" when the tray says "thermal". The container won't: string keys are compared exactly.

Sometimes you have several implementations of one interface and each caller needs a specific one. Before .NET 8, you wrote a factory or a dictionary. Since .NET 8, **keyed services** are built in:

- Register with `AddKeyedSingleton<TService, TImpl>(key)`, `AddKeyedScoped` or `AddKeyedTransient`. The key can be any object with sensible equality, not just a string.
- Resolve with `[FromKeyedServices(key)]` on a constructor parameter, a minimal API handler parameter, a SignalR hub method, or middleware's constructor or `InvokeAsync`. Or call `GetRequiredKeyedService<T>(key)`.
- `KeyedService.AnyKey` registers a fallback for keys with no explicit registration.

ParcelPath uses keyed services for label rendering in the label-printing Functions app: `"zpl"` for thermal printers and `"pdf"` for retailers who print on paper. The key arrives with each label job, so the code resolves `GetRequiredKeyedService<ILabelRenderer>(job.Format)` inside the job's scope.

Two cautions:

- **Lifetimes apply per key.** A keyed singleton that takes a scoped dependency is just as captive as an unkeyed one.
- **.NET 10 behaviour change.** Calling `GetKeyedService()` (singular) with `KeyedService.AnyKey` now throws `InvalidOperationException`, because `AnyKey` shouldn't resolve a single service. `GetKeyedServices(AnyKey)` returns only the services registered with a specific key. Check any code that relied on the old behaviour during the upgrade.

**Edge cases and exceptions:**

- **An unknown key throws.** A label job with format `"epl"` makes `GetRequiredKeyedService` throw, and the job fails. Validate the format when the job is accepted, or register a deliberate fallback with `KeyedService.AnyKey` that fails with a clear message.
- **String keys are case-sensitive.** `"ZPL"` and `"zpl"` are different keys. Normalise keys at the edge, or use an enum.

### The options pattern and validation on start

**In plain English:** the options pattern turns loose configuration strings into typed classes, and validation on start checks those classes before the app takes any traffic.

**The everyday analogy:** a pilot's pre-flight checklist. You check the fuel on the stand, not over the Atlantic. Where the analogy breaks: settings can change in flight. Values that reload after start-up are validated again when they reload, not before take-off.

Configuration arrives as strings from JSON files, environment variables and Azure App Configuration. The **options pattern** binds a section to a class, so code asks for `IOptions<RetailerRulesOptions>` instead of reading `"RetailerRules:RefreshInterval"`.

The three interfaces carry three lifetimes:

| Interface | Lifetime | Reloads? | Use it for |
|---|---|---|---|
| `IOptions<T>` | Singleton | No, read once | Settings that never change while running |
| `IOptionsSnapshot<T>` | Scoped | Yes, recomputed per request | Per-request consistency; never inject into a singleton |
| `IOptionsMonitor<T>` | Singleton | Yes, with change notifications | Singletons that need current values |

`IOptionsSnapshot<T>` is scoped, so injecting it into a singleton is another captive dependency, and scope validation catches it. It also reruns the whole bind-and-validate pipeline in every request scope, which Microsoft's docs flag as a measurable cost for complex options. On the hot path, prefer `IOptionsMonitor<T>`.

**Validate on start.** By default, options are validated the first time someone reads `.Value`, which might be the first request after a deployment, or the first request that takes a rare code path at 2 a.m. Chain `.ValidateOnStart()` (or use `AddOptionsWithValidateOnStart<T>()`), and the host refuses to start with bad configuration. On Container Apps, a revision that won't start never passes its probes, so it never takes traffic. The bad setting fails the deployment, not the customer.

```csharp
builder.Services.AddOptionsWithValidateOnStart<TrackingOptions>()
    .BindConfiguration(TrackingOptions.Section)
    .ValidateDataAnnotations();
```

`ValidateDataAnnotations` uses reflection. For Native AOT and faster start-up, use the **compile-time options validation source generator**: mark a `partial` class that implements `IValidateOptions<T>` with `[OptionsValidator]` and register it. `[ValidateObjectMembers]` and `[ValidateEnumeratedItems]` make validation recurse into nested objects and collections, which plain DataAnnotations don't do.

**Edge cases and exceptions:**

- **Reloaded values can still fail at runtime.** With `IOptionsMonitor<T>` and a reloading source such as Azure App Configuration, a bad value pushed after start-up is validated when it's read, and the read throws `OptionsValidationException` mid-request. Guard reloadable settings with the same validation and an alert, and roll out configuration changes like code.
- **Nested objects aren't validated by default.** `[Required]` on a nested class's property is ignored unless you recurse into it (`[ValidateObjectMembers]` with the source generator, or your own validator).
- **A missing section binds to defaults.** If `RetailerRules` is absent, binding succeeds with every property at its default, and a `TimeSpan` refresh interval of zero is a busy loop waiting to happen. Put a `[Range]` on anything where the default is dangerous.

> **Boundary check:** validation on start proves the settings are well formed when the process starts. It can't prove a connection string points at the right database, or that a key will still be valid tomorrow. Readiness checks and alerts cover those.

### ProblemDetails and exception handling

**In plain English:** ProblemDetails is a standard JSON shape for errors, so every caller can parse every failure the same way and quote one reference to support.

**The everyday analogy:** a standard complaint form with a reference number. Whatever went wrong, the customer gets the same form, and support can find the case from the number. Where the analogy breaks: a complaint form invites detail. A problem response must not: what you leave out (stack traces, SQL) matters as much as what you put in.

Every error from every ParcelPath API should look the same to a retailer's developer: an `application/problem+json` body with `type`, `title`, `status`, `detail` and `instance`, plus a `traceId` to quote to support. That's **ProblemDetails**, from RFC 9457 (which replaced RFC 7807).

The pieces:

- **`builder.Services.AddProblemDetails()`** registers `IProblemDetailsService`. `CustomizeProblemDetails` adds the trace ID and anything else you want on every problem.
- **`app.UseExceptionHandler()`** turns unhandled exceptions into a 500 problem response. Without a path argument, it relies on the problem details service.
- **`app.UseStatusCodePages()`** gives empty 4xx and 5xx responses, like a bare 404 or 401, a problem body too.
- **`IExceptionHandler`** (since .NET 8), registered with `AddExceptionHandler<T>()`, lets you map known exceptions to specific problems, such as a timeout to 504 or a concurrency conflict to 409. Handlers run in registration order until one returns `true`.

> **Watch out!** In **.NET 10**, when an `IExceptionHandler` returns `true` from `TryHandleAsync`, the exception handler middleware **no longer writes its own exception logs and telemetry**. If your handler doesn't log, handled exceptions vanish from your logs after the upgrade. Either log in the handler or set `ExceptionHandlerOptions.SuppressDiagnosticsCallback` to return `false` to restore the old behaviour.

Never put `exception.Message` or a stack trace in `detail` outside `Development`. Exception messages contain SQL, file paths and sometimes data. The security view is [Security misconfiguration and mishandled exceptions](#sec-owasp-web-api/h-10-security-misconfiguration-and-mishandled-exceptions).

And notice what ParcelPath's incident did with its warning signs: the `DbContext` concurrency exception was caught, logged at Warning and swallowed. A concurrency exception on a `DbContext` is never noise. ParcelPath's handler now maps it to a 500 problem and logs it at Error, and an alert fires on any occurrence.

A worked example: the response a retailer's developer gets for the invalid returns address in the validation section (shape illustrative):

```json
{
  "type": "https://tools.ietf.org/html/rfc9110#section-15.5.1",
  "title": "One or more validation errors occurred.",
  "status": 400,
  "errors": {
    "Town": ["The Town field is required."],
    "Postcode": ["The field Postcode must match the regular expression ..."]
  },
  "traceId": "4bf92f3577b34da6a3ce929d0e0e4736"
}
```

They quote the `traceId`, and support finds the whole request in Azure Monitor in seconds.

**Edge cases and exceptions:**

- **Handler order matters.** `IExceptionHandler`s run in registration order until one returns `true`. Register specific handlers before general ones, or a catch-all swallows the concurrency exception before `DbConcurrencyExceptionHandler` sees it.
- **Status code pages turn empty 4xx and 5xx responses into problems**, including a bare 404 for an unmatched route. That's what you want for an API; a browser-facing app may want HTML instead.
- **A 500 problem is still a 500.** Mapping an exception to a tidy body doesn't make it handled in the business sense. Count them, and alert on the ones that mean shared state or data risk.

### The built-in rate limiter

**In plain English:** the rate limiter decides, per request, whether this caller has had their share for now. If not, it answers with a rejection instead of running the endpoint.

**The everyday analogy:** a bouncer with a clicker at each door of a club. Each bouncer counts only their own door, so a club with 30 doors admits up to 30 times what one door allows. Where the analogy breaks: bouncers can glance at each other's queues. Replicas share nothing at all.

`Microsoft.AspNetCore.RateLimiting` (since .NET 7) gives you four algorithms: **fixed window**, **sliding window**, **token bucket** and **concurrency**. The first three cap requests per period. Concurrency caps requests **in flight** and doesn't care about time. The algorithms themselves are explained in [Part A: Rate limiting](#sd-resilience/h-part-a-rate-limiting); here's what's specific to ASP.NET Core:

- **Policies**: a global limiter (`options.GlobalLimiter`) applies to every request; named policies apply where you attach them with `RequireRateLimiting` or `[EnableRateLimiting]`. `[DisableRateLimiting]` turns both off for an endpoint.
- **Partitions**: `RateLimitPartition.GetTokenBucketLimiter(key, ...)` gives each key its own bucket. Each distinct key creates and caches a limiter, so a key the caller controls is a memory attack. Partition only on **bounded, verified** values.
- **Rejections**: the default `RejectionStatusCode` is **503**, which tells clients and gateways that your service is down. Set **429** and add a `Retry-After` header in `OnRejected` from the lease's `RetryAfter` metadata.
- **Per instance**: counters live in memory in each replica. A limit of 100 a minute across three replicas is up to 300 a minute. As Container Apps scales `tracking-api` out for peak, the effective limit rises with it.

That last point decides ParcelPath's design. **Contract quotas per retailer live at the gateway**, where one counter sees all traffic. The in-app limiter is a **per-replica safety valve**: a token bucket per retailer, sized so one retailer's runaway script can't take a whole replica, plus a concurrency limit on the expensive history endpoint. The three layers are in [Where to limit: three layers](#sd-resilience/h-where-to-limit-three-layers).

```text
peak lookups      9,000,000 / hour  = 2,500 / s
replicas at peak  30 (the maximum)
average per replica           =   ~83 / s
largest retailer share        =   30 %
largest retailer per replica  =   ~25 / s
in-app bucket per retailer    =    75 / s  (3x headroom)
```

The bucket is three times the expected share so normal bursts pass, while a broken client looping at hundreds a second hits 429 on every replica.

The policy in implementation section 1 encodes exactly this: a refill of 75 tokens a second per retailer, with a bucket of 150 so a two-second burst passes.

**Edge cases and exceptions:**

- **`QueueLimit = 0` means "reject now".** That's right for an API with callers who retry with `Retry-After`. A queue would hold requests, and threads' worth of memory, for callers who may already have timed out.
- **Scale-out raises the ceiling.** At 4 replicas the per-retailer valve allows 4 × 75 a second; at 30, 30 × 75. The valve protects replicas, never the contract.
- **Clients that ignore `Retry-After` keep hitting 429s.** That costs you little: rejections are cheap. Watch the rejection metric per retailer and talk to the owner of any script that lives at the limit.

> **Boundary check:** the in-app limiter protects one replica from one noisy retailer. It isn't a quota system, a DDoS defence or a fairness guarantee across replicas. Those belong to the gateway and the edge.

### OpenAPI document generation in .NET 9 and 10

Since **.NET 9**, ASP.NET Core generates OpenAPI documents itself, with the `Microsoft.AspNetCore.OpenApi` package. The .NET 9 templates dropped Swashbuckle.

- `builder.Services.AddOpenApi()` and `app.MapOpenApi()` serve the document at `/openapi/v1.json`. Pass a name to `AddOpenApi("internal")` for more documents.
- In **.NET 10**, the default is **OpenAPI 3.1** with JSON Schema draft 2020-12. Set `OpenApiVersion` to get 3.0 if a downstream tool can't read 3.1 yet. (.NET 11, released in November 2026 as an STS release, moves the default to 3.2.)
- **YAML** is served by mapping a route ending `.yaml`: `app.MapOpenApi("/openapi/{documentName}.yaml")`.
- **XML doc comments** flow into the document when `GenerateDocumentationFile` is on, for handlers written as methods, not lambdas.
- **Transformers** (document, operation and schema) adjust the output: add security schemes, servers or examples.
- **Build-time generation**: add `Microsoft.Extensions.ApiDescription.Server` and the document is written during `dotnet build`. ParcelPath commits it and diffs it in every pull request, so a breaking contract change is visible in review. The build runs your `Program.cs` against a mock server, so guard start-up code that reaches real resources.
- **No UI is included.** Add Swagger UI or Scalar separately if you want one.
- **`WithOpenApi()` is deprecated in .NET 10.** Use the built-in metadata methods and transformers instead.
- It works with trimming and Native AOT.

The document endpoint has no authorisation by default. ParcelPath maps it in `Development` only, and publishes the build-time document to the retailer developer portal instead of exposing it from production.

**Edge cases and exceptions:**

- **Build-time generation runs your start-up code.** A `Program.cs` that fetches a Key Vault secret or opens a database connection at start-up fails the build on an agent without access. Keep start-up free of network calls, or guard them for document generation.
- **Lambdas lose their XML comments.** Handlers written as lambdas appear in the document without summaries. That's one reason implementation section 4 uses static methods.

> **Boundary check:** the generated document describes what the code declares, not what it does. A handler that returns a status code it never declared won't appear in it; `TypedResults` unions are what keep the two in step.

### Health checks

**In plain English:** health checks let the platform ask your app three yes-or-no questions, and act on the answers: restart it, send it traffic, or wait.

**The everyday analogy:** a hospital ward. Liveness is the nurse checking for a pulse. Readiness is "fit to work a shift today?" A nurse with a cold has a pulse but shouldn't be on the ward; you don't resuscitate them, you send them home. Where the analogy breaks: on the ward, one sick nurse doesn't make every nurse sick. If every replica's readiness checks the same database, one database blip makes them all "unfit" at once.

Health checks answer platform questions, so design them around the questions:

- **Liveness**: "is this process stuck?" If it fails, the platform restarts the container. It must **not** check dependencies. If Azure SQL Database has a bad minute and liveness checks it, every replica restarts at once and you've turned a blip into an outage, as [Why a liveness probe that checks the database kills the whole cluster](#k8s-pod-lifecycle/h-why-a-liveness-probe-that-checks-the-database-kills-the-whole-cluster) shows.
- **Readiness**: "should this replica get traffic now?" It can check critical dependencies, cheaply and with short timeouts.
- **Startup**: "has it finished starting?" It holds off the other probes while the app warms up.

In ASP.NET Core, `AddHealthChecks()` registers checks, each with tags, and `MapHealthChecks(path, options)` exposes them with a `Predicate` that selects checks by tag. `AddDbContextCheck<T>()`, from `Microsoft.Extensions.Diagnostics.HealthChecks.EntityFrameworkCore`, runs a cheap query through the context. Health-check middleware is terminal when the path matches. Mark probe endpoints `AllowAnonymous()` and exclude them from rate limiting and from tracing.

**Edge cases and exceptions:**

- **Shared dependencies in readiness fail together.** If Azure SQL Database has a bad minute and every replica's readiness checks it, every replica leaves rotation at once and callers get errors from the ingress. `retailer-config-api` serves from its snapshot, so once the snapshot is loaded it can stay ready through a short SQL blip. Weigh dropping the SQL check from readiness after the first load.
- **Slow checks become failures.** A readiness check without its own short timeout can exceed the probe's timeout during a slowdown. Give each check a timeout below the probe's.
- **Probes behind authentication fail as 401s**, which the platform reads as unhealthy. That's why the probes in implementation section 1 are anonymous.

### Authentication with Microsoft.Identity.Web (recap)

Retailers call `tracking-api` and `retailer-config-api` with Entra ID access tokens from the client-credentials flow. The API validates them with **Microsoft.Identity.Web** (4.19.0 at the time of writing, targeting .NET 8, 9 and 10), which wraps the JWT bearer handler: `AddAuthentication().AddMicrosoftIdentityWebApi(configuration.GetSection("AzureAd"))`. Under it, the handler fetches signing keys from the metadata document, refreshes them automatically (every 12 hours, and on an unknown key ID, at most every 5 minutes) and validates issuer, audience, lifetime and signature.

Two framework points matter for this chapter:

- **Identity is only the first half.** A valid token says which client application is calling. ParcelPath maps the token's client ID claim to a retailer in its own registry, in middleware, after authentication. It never takes the retailer from a header or the request body.
- **Authorisation policies are metadata.** `RequireAuthorization("retailer")` on the group requires the app role; the fallback policy covers anything left unmarked.

> 🔗 **Deep dive:** token anatomy and validation are in [Tokens under the hood](#sec-tokens); the client-credentials flow is in [Client credentials: when there's no user](#sec-oauth-flows/h-client-credentials-when-there-s-no-user); multi-tenant issuer validation is in [Single-tenant vs multi-tenant, and why tid matters](#sec-entra-authz/h-single-tenant-vs-multi-tenant-and-why-tid-matters). Managed identity for the API's own outbound calls is in [Ch 6](#net-azure-sdk-identity).

## Boundaries, trade-offs and anti-patterns

### When to use it

- **Minimal APIs with route groups** for every new HTTP service, especially if Native AOT is on the table.
- **Controllers** where an estate already depends on MVC filters, conventions or model binding customisations.
- **Scoped** for anything that holds per-request state: `DbContext`, tenant or retailer context, unit of work.
- **Singleton** for immutable data, thread-safe clients (Azure SDK clients, `HttpClient` through the factory) and caches designed for concurrency.
- **Keyed services** when the choice of implementation is known at registration time or arrives as a bounded key.
- **`ValidateOnStart`** for every options class, and **scope validation** in every environment.
- **The in-app rate limiter** as a per-replica safety valve; the gateway for contract quotas.
- **Build-time OpenAPI** as a reviewed contract artefact.

### When NOT to use it

- **Don't make a class a singleton to save allocations** without reading every constructor parameter, recursively. Split out the immutable part instead.
- **Don't read `HttpContext` in a constructor.** Read it per call, or better, have middleware populate a scoped context.
- **Don't inject scoped services into conventional middleware constructors.** Use `InvokeAsync` parameters or `IMiddleware`.
- **Don't partition a rate limiter on a header**, a query string or an unauthenticated client IP that the caller controls.
- **Don't cache authenticated responses** without varying by tenant, and test that the vary works.
- **Don't put dependency checks in liveness.**
- **Don't expose the OpenAPI document or the developer exception page** from production.
- **Don't swallow `DbContext` concurrency exceptions.** They mean shared state.

### Hard boundaries and costs

- **Scope validation is Development-only by default.** If your environments use other names, you have no lifetime checks unless you turn them on.
- **`ValidateOnBuild` adds start-up time** proportional to the number of registrations. Measure it; for ParcelPath's largest service it was well under a second (illustrative), cheap against a two-hour leak.
- **Validation can't see into factory lambdas** or service location.
- **Rate-limit counters are per instance.** The effective limit is the configured limit multiplied by the replica count.
- **The default rate-limit rejection is 503**, not 429.
- **Output caching skips authenticated requests by default.**
- **.NET 10 minimal API validation covers query, headers and body**, not route values, and only for types the generator can see in the calling assembly.
- **.NET 10 suppresses exception-handler diagnostics** when an `IExceptionHandler` handles the exception.
- **.NET 10 obsoletes `WebHostBuilder`, `IWebHost`, `WebHost` and `IActionContextAccessor`**, and deprecates `WithOpenApi()`.
- **`BackgroundService.ExecuteAsync` runs entirely in the background in .NET 10.** Start-up work that must block belongs in `StartAsync`.

> **How to choose:** default to scoped for anything stateful and singleton only for immutable or explicitly thread-safe objects. Turn on `ValidateScopes` and `ValidateOnBuild` everywhere, and prove tenant isolation with a two-tenant test rather than trusting review. Order the pipeline as exceptions, HSTS, forwarded headers, routing, authentication, authorisation, tenant resolution, rate limiting, output caching, endpoints. Validate options on start, return ProblemDetails for every error, rate-limit by verified identity, and treat the OpenAPI document as a reviewed contract.

> **Mini-challenge:** In January, the retailer-integrations squad wants output caching on `GET /v1/retailers/me/rules` to save CPU. Their draft policy caches for 60 seconds and varies by route only. The response is already served from an in-memory snapshot. Approve, change or decline?
>
> <details><summary>Answer</summary>
>
> Decline as drafted: varying by route only means every retailer shares one cache entry for `/v1/retailers/me/rules`, which is Wednesday's leak rebuilt in a different component. Then ask whether caching earns anything at all. The handler already reads a frozen dictionary, so the saving is tiny. If the squad still wants it, the policy must vary by the verified retailer, sit after authentication and authorisation, and come with a two-retailer test that proves the vary works.
>
> </details>

## Templates, checklists and tests

### Template 1: the lifetime decision table

Use this in design reviews and pull requests that add or change a registration.

| Question | If yes | If no |
|---|---|---|
| Does it hold per-request or per-tenant state? | Scoped | Next question |
| Does it wrap a `DbContext`, unit of work or transaction? | Scoped, or a factory per unit of work | Next question |
| Is it immutable after construction, or explicitly thread-safe? | Singleton | Scoped or transient |
| Does any constructor parameter, at any depth, have a shorter lifetime? | Not a singleton | Singleton is allowed |
| Does it read `HttpContext`, claims or headers in its constructor? | Scoped only, and better refactored | Fine |
| Is it disposable and short-lived? | Scoped, or transient resolved from a scope | Fine |

### Template 2: the pipeline order contract

Every ParcelPath API's `Program.cs` follows this order. The hosting extensions in `ParcelPath.Common` expose `app.UseParcelPathPipeline()`, which applies steps 1 to 9 in this order, so services can't get it wrong.

| Step | Call | Why here |
|---|---|---|
| 1 | `UseExceptionHandler()`, `UseStatusCodePages()` | Wraps everything; every error becomes a problem |
| 2 | `UseHsts()` outside Development | Response header for browsers |
| 3 | `UseForwardedHeaders()` | Before anything reads scheme or client IP |
| 4 | `UseRouting()` | Endpoint and its metadata known from here on |
| 5 | `UseAuthentication()` | Sets `HttpContext.User` |
| 6 | `UseAuthorization()` | Uses endpoint policies and the fallback policy |
| 7 | `UseMiddleware<RetailerResolutionMiddleware>()` | Verified client to retailer, once per request |
| 8 | `UseRateLimiter()` | After routing for endpoint policies; after identity for partitions |
| 9 | `UseOutputCache()` | After routing, CORS and auth, as required |
| 10 | `Map...` endpoints and health checks | Terminal |

### Template 3: the DI change review checklist

Paste this into the pull request template for any change to a `Program.cs` or a `ServiceCollection` extension:

- [ ] For every lifetime **lengthened** (transient to scoped, scoped to singleton), list every constructor dependency and its lifetime, recursively.
- [ ] No singleton or hosted service takes a `DbContext`, `RetailerContext`, `IOptionsSnapshot` or any other scoped service.
- [ ] No constructor reads `IHttpContextAccessor.HttpContext`.
- [ ] No new factory lambda resolves scoped services from the root.
- [ ] Conventional middleware takes scoped services in `InvokeAsync`, not its constructor.
- [ ] The container test and the concurrent two-retailer isolation test pass.
- [ ] Any new options class has `ValidateOnStart`.

### Template 4: the two-retailer isolation test

This is the test that would have caught the incident regardless of cause. It runs in Yatin's integration suite against a real SQL Server in a container ([Ch 10](#net-testing) covers Testcontainers and `WebApplicationFactory`). The key is the shape of the traffic: two retailers, many requests at once, starting from a cold cache, repeated on fresh hosts.

```csharp
public sealed class RetailerIsolationTests
{
    [Theory, Repeat(20)]   // a fresh host each time, so every run starts cold
    public async Task Concurrent_cold_requests_never_cross_retailers(int _)
    {
        await using var factory = new RetailerConfigApiFactory();   // environment: Production
        await factory.SeedAsync(
            RetailerRules.For("R-HOME", logo: "home.svg", returnsPostcode: "LS1 4AP"),
            RetailerRules.For("R-SPORT", logo: "sport.svg", returnsPostcode: "M1 1AE"));

        var home = factory.ClientFor("R-HOME");     // token for that retailer's app registration
        var sport = factory.ClientFor("R-SPORT");

        var calls = Enumerable.Range(0, 200).Select(i => i % 2 == 0
            ? Fetch(home, "R-HOME", "home.svg")
            : Fetch(sport, "R-SPORT", "sport.svg"));
        await Task.WhenAll(calls);

        static async Task Fetch(HttpClient client, string retailer, string logo)
        {
            var view = await client.GetFromJsonAsync<RetailerRulesView>("/v1/retailers/me/rules");
            Assert.Equal(retailer, view!.RetailerId);
            Assert.Equal(logo, view.LogoFile);
        }
    }
}
```

*Shape only — `Repeat` stands in for whatever repetition your test framework offers; xUnit v3 and MSTest differ, see [Ch 10](#net-testing).* A race like this one fails some runs, not all, so repeat the test and treat a single failure as a real one, never as flakiness.

Run it with the factory's environment set to `Production`, not `Development`, so it exercises the same container options as production.

### Template 5: the container test

```csharp
[Fact]
public void Every_registered_service_resolves_inside_a_scope_with_validation_on()
{
    using var factory = new RetailerConfigApiFactory().WithWebHostBuilder(b => b.UseEnvironment("Production"));
    var services = factory.Services;   // Build() has already run ValidateOnBuild

    var collection = factory.RegisteredServices;   // captured in ConfigureTestServices
    using var scope = services.CreateScope();
    foreach (var d in collection.Where(d => !d.ServiceType.ContainsGenericParameters && !d.IsKeyedService))
    {
        _ = scope.ServiceProvider.GetService(d.ServiceType);   // throws on captive or missing dependencies
    }
}
```

*Shape only — check the current docs for the cleanest way to capture the `IServiceCollection` in your test factory.*

### Commands

```bash
# Which environment is each revision really running in?
az containerapp show -g rg-parcelpath-prod -n retailer-config-api \
  --query "properties.template.containers[0].env[?name=='ASPNETCORE_ENVIRONMENT']"

# Generate the OpenAPI document at build time and diff it in the PR
dotnet build -c Release
git diff --exit-code -- src/RetailerConfigApi/RetailerConfigApi.json

# Watch rate-limit and request metrics live on one replica
dotnet-counters monitor --process-id 1 --counters Microsoft.AspNetCore.Hosting,Microsoft.AspNetCore.RateLimiting
```

## Azure and code implementation

### 1. Program.cs for retailer-config-api

Every ParcelPath API now starts from the same template in `ParcelPath.Common`. This is it, written out in full for `retailer-config-api`.

```csharp
using System.Threading.RateLimiting;
using Microsoft.AspNetCore.Authentication.JwtBearer;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Diagnostics.HealthChecks;
using Microsoft.Extensions.Diagnostics.HealthChecks;
using Microsoft.Identity.Web;

var builder = WebApplication.CreateBuilder(args);

// 1. Lifetime checks in every environment, not just Development.
builder.Host.UseDefaultServiceProvider(o =>
{
    o.ValidateScopes = true;
    o.ValidateOnBuild = true;
});

// 2. Options, validated before the first request.
builder.Services.AddOptionsWithValidateOnStart<RetailerRulesOptions>()
    .BindConfiguration(RetailerRulesOptions.Section)
    .ValidateDataAnnotations();

// 3. Identity: Entra ID tokens, a retailer app role, deny by default.
builder.Services.AddAuthentication(JwtBearerDefaults.AuthenticationScheme)
    .AddMicrosoftIdentityWebApi(builder.Configuration.GetSection("AzureAd"));
builder.Services.AddAuthorizationBuilder()
    .AddPolicy("retailer", p => p.RequireRole("RetailerConfig.ReadWrite"))
    .SetFallbackPolicy(new AuthorizationPolicyBuilder().RequireAuthenticatedUser().Build());

// 4. Data and per-request state.
builder.Services.AddDbContext<ParcelDbContext>(o =>
    o.UseAzureSql(builder.Configuration.GetConnectionString("Parcel")));
builder.Services.AddScoped<RetailerContext>();
builder.Services.AddSingleton<IRetailerRegistry, CachedRetailerRegistry>();
builder.Services.AddSingleton<RetailerRulesSnapshot>();      // immutable data only, no DbContext
builder.Services.AddHostedService<RetailerRulesRefresher>(); // one scope per refresh

// 5. Errors, validation, OpenAPI.
builder.Services.AddProblemDetails(o => o.CustomizeProblemDetails = ctx =>
    ctx.ProblemDetails.Extensions["traceId"] = System.Diagnostics.Activity.Current?.TraceId.ToString()
                                              ?? ctx.HttpContext.TraceIdentifier);
builder.Services.AddExceptionHandler<DbConcurrencyExceptionHandler>();
builder.Services.AddValidation();
builder.Services.AddOpenApi();

// 6. Per-replica safety valve, partitioned by verified retailer.
builder.Services.AddRateLimiter(o =>
{
    o.RejectionStatusCode = StatusCodes.Status429TooManyRequests;   // default is 503
    o.OnRejected = (ctx, _) =>
    {
        if (ctx.Lease.TryGetMetadata(MetadataName.RetryAfter, out var retry))
            ctx.HttpContext.Response.Headers.RetryAfter = ((int)Math.Ceiling(retry.TotalSeconds)).ToString();
        return ValueTask.CompletedTask;
    };
    o.AddPolicy("per-retailer", http =>
    {
        var retailer = http.RequestServices.GetRequiredService<RetailerContext>();
        return RateLimitPartition.GetTokenBucketLimiter(retailer.RetailerId, _ => new TokenBucketRateLimiterOptions
        {
            TokenLimit = 150,      // two seconds of burst
            TokensPerPeriod = 75,  // 3x the largest retailer's per-replica share
            ReplenishmentPeriod = TimeSpan.FromSeconds(1),
            QueueLimit = 0,
        });
    });
});

// 7. Health: liveness has no dependencies; readiness checks SQL and the snapshot.
builder.Services.AddHealthChecks()
    .AddCheck("self", () => HealthCheckResult.Healthy(), tags: ["live"])
    .AddDbContextCheck<ParcelDbContext>("sql", tags: ["ready"])
    .AddCheck<SnapshotLoadedCheck>("rules-snapshot", tags: ["ready"]);

var app = builder.Build();

// Pipeline: order is behaviour.
app.UseExceptionHandler();
app.UseStatusCodePages();
if (!app.Environment.IsDevelopment()) app.UseHsts();
app.UseForwardedHeaders();
app.UseRouting();
app.UseAuthentication();
app.UseAuthorization();
app.UseMiddleware<RetailerResolutionMiddleware>();
app.UseRateLimiter();

if (app.Environment.IsDevelopment()) app.MapOpenApi();

app.MapHealthChecks("/healthz/live", new HealthCheckOptions { Predicate = c => c.Tags.Contains("live") })
   .AllowAnonymous().DisableRateLimiting();
app.MapHealthChecks("/healthz/ready", new HealthCheckOptions { Predicate = c => c.Tags.Contains("ready") })
   .AllowAnonymous().DisableRateLimiting();

app.MapRetailerConfigEndpoints();
app.Run();
```

The readiness check on the snapshot means a new replica takes no traffic until its first load has finished, so it never serves from an empty cache. Output caching is left out until the per-retailer policy in [Ch 5](#net-http-resilience) is tested; when it's added, `UseOutputCache()` goes after `UseRateLimiter()`. Configure `ForwardedHeadersOptions` with the known proxy ranges for your ingress (shape only — check the current docs, as .NET 10 obsoletes `KnownNetworks` in favour of a new property).

### 2. The retailer context, fail closed

In the old design, the retailer for the query filter was a settable property on the `DbContext`, written by whichever code was about to query. The new design separates them. `RetailerContext` is a plain scoped holder. Middleware sets it once, from the verified token. Reading it before it's set throws, and setting it twice throws, so a code path that skips resolution, or tries to switch retailer mid-request, fails loudly instead of using someone else's retailer.

```csharp
public sealed class RetailerContext
{
    // C# 14 field keyword: no hand-written backing field.
    public string RetailerId
    {
        get => field ?? throw new InvalidOperationException("Retailer not resolved for this request.");
        set => field = field is null ? value : throw new InvalidOperationException("Retailer already set.");
    }
}

public sealed class RetailerResolutionMiddleware(RequestDelegate next)
{
    public async Task InvokeAsync(HttpContext http, RetailerContext retailer, IRetailerRegistry registry)
    {
        // Scoped services arrive per request in InvokeAsync, never in the constructor.
        if (http.GetEndpoint()?.Metadata.GetMetadata<IAllowAnonymous>() is null
            && http.User.Identity?.IsAuthenticated == true)
        {
            var clientId = http.User.FindFirst("azp")?.Value ?? http.User.FindFirst("appid")?.Value;
            if (clientId is null || registry.FindByClientId(clientId) is not { IsActive: true } r)
            {
                await Results.Problem(statusCode: 403, title: "Unknown or inactive retailer").ExecuteAsync(http);
                return;
            }
            retailer.RetailerId = r.RetailerId;
        }
        await next(http);
    }
}
```

The `DbContext` takes the holder and has no settable retailer at all. The filter reads a context member, so EF Core evaluates it for each query from that context's own holder:

```csharp
public sealed class ParcelDbContext(DbContextOptions<ParcelDbContext> options, RetailerContext retailer)
    : DbContext(options)
{
    public DbSet<RetailerRulesRow> RetailerRules => Set<RetailerRulesRow>();
    private string CurrentRetailerId => retailer.RetailerId;

    protected override void OnModelCreating(ModelBuilder b) =>
        b.Entity<RetailerRulesRow>().HasQueryFilter(r => r.RetailerId == CurrentRetailerId);
}
```

*Shape only — check [Ch 4](#net-efcore) for named query filters in EF Core 10 and for database row-level security as defence in depth.*

### 3. The cache, rebuilt

The hit rate that started all this is kept, without sharing a context. The singleton holds only **immutable data**: one frozen dictionary of every retailer's rules, swapped atomically. A background service refreshes it, creating a **new scope for every refresh**. Requests never touch EF Core at all. This is the same shape as the encyclopedia's fix in [Q463](#sa-m10/h-q463-singleton-rules-cache-captures-a-dbcontext).

```csharp
using System.Collections.Frozen;

public sealed class RetailerRulesSnapshot
{
    private volatile FrozenDictionary<string, RetailerRules>? _current;

    public bool IsLoaded => _current is not null;
    public RetailerRules? Find(string retailerId) => _current?.GetValueOrDefault(retailerId);
    public void Publish(FrozenDictionary<string, RetailerRules> next) => _current = next;
}

public sealed class RetailerRulesRefresher(IServiceScopeFactory scopes, RetailerRulesSnapshot snapshot,
    IOptionsMonitor<RetailerRulesOptions> options, ILogger<RetailerRulesRefresher> log) : BackgroundService
{
    protected override async Task ExecuteAsync(CancellationToken ct)
    {
        using var timer = new PeriodicTimer(options.CurrentValue.RefreshInterval);
        do
        {
            try
            {
                await using var scope = scopes.CreateAsyncScope();          // one scope per refresh
                var db = scope.ServiceProvider.GetRequiredService<ParcelDbContext>();
                var rows = await db.RetailerRules.AsNoTracking()
                    .IgnoreQueryFilters()                                    // the one reviewed all-retailer read
                    .Select(r => new RetailerRules(r.RetailerId, r.DisplayName, r.LogoFile, r.ReturnsAddress))
                    .ToListAsync(ct);
                snapshot.Publish(rows.ToFrozenDictionary(r => r.RetailerId));
            }
            catch (Exception ex) when (ex is not OperationCanceledException)
            {
                log.LogError(ex, "Rules refresh failed; keeping the previous snapshot");
            }
        } while (await timer.WaitForNextTickAsync(ct));
    }
}
```

Why this is safe: `RetailerRulesSnapshot` depends on nothing, so it's a legal singleton. The refresher is a singleton too, but it holds only `IServiceScopeFactory`, which is a singleton, and creates and disposes a scope each time. And the request path looks rules up **by the verified retailer key**, so there's no shared, mutable "current retailer" anywhere. The trade-off is staleness: a retailer's new logo appears within one refresh interval (60 seconds, illustrative), which Devika agreed was fine for branding.

### 4. Endpoints: groups, filters, TypedResults and validation

```csharp
public static class RetailerConfigEndpoints
{
    public static IEndpointRouteBuilder MapRetailerConfigEndpoints(this IEndpointRouteBuilder app)
    {
        var me = app.MapGroup("/v1/retailers/me")
            .RequireAuthorization("retailer")
            .RequireRateLimiting("per-retailer")
            .AddEndpointFilter<ResponseOwnershipFilter>()
            .WithTags("Retailer configuration");

        me.MapGet("/rules", GetRules).WithName("GetRetailerRules");
        me.MapPut("/returns-address", SetReturnsAddress).WithName("SetReturnsAddress");
        return app;
    }

    /// <summary>Returns the calling retailer's branding and returns address.</summary>
    static Results<Ok<RetailerRulesView>, NotFound> GetRules(RetailerContext retailer, RetailerRulesSnapshot rules) =>
        rules.Find(retailer.RetailerId) is { } r ? TypedResults.Ok(RetailerRulesView.From(r)) : TypedResults.NotFound();

    /// <summary>Replaces the calling retailer's returns address.</summary>
    static async Task<Results<NoContent, NotFound>> SetReturnsAddress(
        ReturnsAddressRequest request, IRetailerRulesWriter writer, CancellationToken ct) =>
        await writer.SetReturnsAddressAsync(request, ct) ? TypedResults.NoContent() : TypedResults.NotFound();
}

public sealed class ReturnsAddressRequest
{
    [Required, StringLength(100, MinimumLength = 1)] public required string Line1 { get; init; }
    [StringLength(100)] public string? Line2 { get; init; }
    [Required, StringLength(60, MinimumLength = 1)] public required string Town { get; init; }
    [Required, RegularExpression(@"^[A-Z]{1,2}[0-9][A-Z0-9]? ?[0-9][A-Z]{2}$")] public required string Postcode { get; init; }
}
```

There's no retailer ID in the route, the query or the body. The retailer is always the caller, taken from `RetailerContext`, so one retailer can't even ask for another's rules. With `AddValidation()` registered, an empty `Town` or a malformed `Postcode` never reaches `SetReturnsAddress`; the caller gets a 400 problem listing each field. The handlers are methods, not lambdas, so their XML comments reach the OpenAPI document.

The response ownership filter is the last line of defence from action 6. `RetailerRulesView`, like every response type that carries retailer data, implements `IRetailerOwned`:

```csharp
public sealed class ResponseOwnershipFilter(RetailerContext retailer, IsolationMetrics metrics,
    ILogger<ResponseOwnershipFilter> log) : IEndpointFilter
{
    public async ValueTask<object?> InvokeAsync(EndpointFilterInvocationContext ctx, EndpointFilterDelegate next)
    {
        var result = await next(ctx);
        if (result is IValueHttpResult { Value: IRetailerOwned owned }
            && owned.RetailerIds.Any(id => id != retailer.RetailerId))
        {
            metrics.TenantMismatch.Add(1);
            log.LogError("Response for {Caller} contained data owned by another retailer", retailer.RetailerId);
            return TypedResults.Problem(statusCode: 500, title: "Response withheld");
        }
        return result;
    }
}
```

Endpoint filters are created per invocation through the request's services, so scoped dependencies like `RetailerContext` are safe here (shape only — check the current docs for filter activation and for unwrapping `Results<...>` unions, which implement `INestedHttpResult`).

### 5. Exception handling that logs, in .NET 10

```csharp
public sealed class DbConcurrencyExceptionHandler(ILogger<DbConcurrencyExceptionHandler> log,
    IProblemDetailsService problems) : IExceptionHandler
{
    public async ValueTask<bool> TryHandleAsync(HttpContext http, Exception ex, CancellationToken ct)
    {
        if (ex is not InvalidOperationException ioe || !ioe.Message.Contains("second operation"))
            return false;

        // .NET 10: returning true suppresses the middleware's own diagnostics, so log here.
        log.LogError(ex, "DbContext used concurrently: shared context suspected");
        http.Response.StatusCode = StatusCodes.Status500InternalServerError;
        return await problems.TryWriteAsync(new()
        {
            HttpContext = http,
            Exception = ex,
            ProblemDetails = { Title = "Internal error", Status = 500 },
        });
    }
}
```

Matching on message text is brittle; it's here because EF Core throws a plain `InvalidOperationException` for this case. Pair it with an alert on the log event.

### 6. Health probes and environment on Azure Container Apps

The container app sets the environment name explicitly and wires the probes to the split endpoints. *Shape only — check the current Container Apps Bicep reference for property names and the current API version.*

```bicep
resource retailerConfigApi 'Microsoft.App/containerApps@2024-03-01' = {
  name: 'retailer-config-api'
  location: location
  properties: {
    environmentId: acaEnvironment.id
    configuration: {
      ingress: { external: false, targetPort: 8080, allowInsecure: false }
    }
    template: {
      containers: [
        {
          name: 'retailer-config-api'
          image: image
          env: [
            { name: 'ASPNETCORE_ENVIRONMENT', value: 'Production' }
          ]
          probes: [
            { type: 'Startup',   httpGet: { path: '/healthz/live',  port: 8080 }, periodSeconds: 3,  failureThreshold: 10 }
            { type: 'Liveness',  httpGet: { path: '/healthz/live',  port: 8080 }, periodSeconds: 10, failureThreshold: 3 }
            { type: 'Readiness', httpGet: { path: '/healthz/ready', port: 8080 }, periodSeconds: 5,  failureThreshold: 3 }
          ]
        }
      ]
      scale: { minReplicas: 4, maxReplicas: 30 }
    }
  }
}
```

Infrastructure as code itself is covered in the Azure Infrastructure track's [IaC chapter](#az-iac); the choice between Container Apps and AKS is in [AKS vs Azure Container Apps](#k8s-aks-vs-aca).

### 7. The pipeline gate

Tushar adds one stage to every service's Azure DevOps pipeline: build, then run the container test and the isolation test with `ASPNETCORE_ENVIRONMENT=Production`. A captive dependency now fails the pull request. The pipeline mechanics are in [Ch 9](#net-azure-devops).

```yaml
- script: |
    dotnet test tests/RetailerConfigApi.IntegrationTests \
      --filter "Category=Container|Category=Isolation" \
      -e ASPNETCORE_ENVIRONMENT=Production
  displayName: Lifetime and retailer isolation gate
```

### Production checklist

- [ ] `ValidateScopes` and `ValidateOnBuild` are on in every environment through the hosting extensions in `ParcelPath.Common`.
- [ ] A container test resolves every registered service in a scope, in CI, with the environment set to `Production`.
- [ ] A two-tenant isolation test runs in CI, concurrently and against cold caches.
- [ ] No singleton, hosted service or conventional middleware constructor takes a scoped service.
- [ ] No constructor reads `HttpContext`; tenant identity is set by middleware from verified claims and fails closed.
- [ ] The pipeline order matches Template 2, applied by one shared extension method.
- [ ] Every options class validates on start; Native AOT services use the options validation source generator.
- [ ] Every error is ProblemDetails with a trace ID; no exception text leaves the service outside Development.
- [ ] `IExceptionHandler`s log what they handle (the .NET 10 diagnostics change).
- [ ] `DbContext` concurrency exceptions alert at Error.
- [ ] Rate limiter returns 429 with `Retry-After`, partitions by verified retailer, and contract quotas live at the gateway.
- [ ] Output caching of authenticated responses varies by tenant, with a test that proves it.
- [ ] Liveness checks no dependencies; readiness checks critical ones with short timeouts; probes bypass auth, rate limits and tracing.
- [ ] The OpenAPI document is generated at build time, diffed in PRs, and not served from production.
- [ ] A response-ownership filter or equivalent emits a tenant-mismatch metric, with an alert on any non-zero value.

## War stories

> **War story:** *The cache that started working.* ParcelPath's own week one. A `RetailerRulesCache` had a zero hit rate because it was scoped, so a developer made it a singleton, and it worked: 99% hits. It also captured a root-scoped `ParcelDbContext` that every request then shared, with the retailer for the query filter stored on it. Two months later, a scale-out at near-peak traffic created cold replicas, two cache misses raced, and a retailer's tracking page showed another retailer's logo and returns address. The `DbContext` concurrency warnings had been in the logs the whole time. **Lesson:** turn on scope validation everywhere, alert on any `DbContext` concurrency exception, and prove tenant isolation with concurrent, cold-cache tests rather than trusting review.

> **War story:** *The middleware with a memory.* A team wrote request-logging middleware that took a scoped `ICorrelationContext` in its constructor. Conventional middleware is built once, so every request logged the correlation ID of the very first request after start-up. Support spent a week chasing "duplicate" requests that were really thousands of different ones. **Lesson:** scoped services go in `InvokeAsync` parameters, or use `IMiddleware`. Scope validation catches this one at start-up.

> **War story:** *503 means down.* A public API added the built-in rate limiter with default options. When a partner's script misbehaved, the limiter correctly rejected it with the default 503. The partner's client treated 503 as an outage and retried immediately, and the gateway's health logic read the burst of 503s as an unhealthy backend and pulled healthy instances out of rotation. **Lesson:** set `RejectionStatusCode` to 429 and send `Retry-After`; a limit is not a failure. The client side of this is in [Telling callers they've been limited](#sd-resilience/h-telling-callers-they-ve-been-limited).

> **War story:** *The setting that waited for Saturday.* A service read a carrier's webhook signing key through `IOptions<T>.Value` inside the webhook handler only. A configuration change on Friday left the key empty. Everything passed health checks, and the first webhook, at 03:00 on Saturday, threw `OptionsValidationException` and kept throwing until Monday. **Lesson:** `ValidateOnStart`, so the bad revision never takes traffic.

## Interview corner

**Q1. Explain the three DI lifetimes in ASP.NET Core and the rule that connects them.**

Singleton is one instance for the process, scoped is one per scope, which in ASP.NET Core is one per HTTP request, and transient is a new instance per resolution. The rule is that a service may only depend on services that live at least as long as it does. A singleton that takes a scoped service captures it: the scoped instance is resolved from the root scope and lives for ever. With a `DbContext`, that means a shared, non-thread-safe context with an ever-growing change tracker. With anything holding tenant identity, it means one request's identity used for another's query. When a singleton or background service needs scoped work, it creates a scope or a context per unit of work through `IServiceScopeFactory` or `IDbContextFactory`.

**Q2. Scope validation exists. Why didn't it stop ParcelPath's leak, and what would you change?**

`ValidateScopes` and `ValidateOnBuild` are on by default only when the environment is `Development`. ParcelPath ran locally as `Local`, tests as `Testing`, and deployed as `Staging` and `Production`, so the check never ran. I'd turn both on in every environment with `UseDefaultServiceProvider`, through the hosting extensions in `ParcelPath.Common` so 40 services get it at once, and accept a small start-up cost. Then I'd add what validation can't see: a CI test that resolves every registration in a scope, a ban on reading `HttpContext` in constructors, and an isolation test that sends two tenants concurrently against cold caches, because the incident's real risk was tenant data, not lifetimes.

**Q3. Walk me through your middleware order for a multi-tenant API, and justify two positions.**

Exception handler and status code pages first, HSTS, forwarded headers, routing, authentication, authorisation, tenant resolution, rate limiter, output cache, then endpoints. The exception handler is outermost because it can only catch what runs inside it. The rate limiter comes after routing because endpoint-specific policies need the matched endpoint's metadata, which Microsoft's docs require, and after authentication because I partition by verified tenant. A limiter before authentication can only partition on something the caller typed, so an attacker can spend a rival's quota. Output caching comes after authentication and authorisation, again as the docs require, and its policy must vary by tenant, because the default skips authenticated requests for exactly this reason.

**Q4. Minimal APIs or controllers for a new service, and what changed in .NET 10?**

Minimal APIs for new services. They run on the same pipeline, support Native AOT through the request delegate generator, and with route groups, endpoint filters and `TypedResults` the code stays organised and self-documenting. .NET 10 closes the main gap: `AddValidation()` adds source-generated validation of query, headers and body with DataAnnotations and `IValidatableObject`, returning a 400 problem. It also makes OpenAPI 3.1 the default document version, adds YAML output, deprecates `WithOpenApi`, and suppresses exception-handler diagnostics when an `IExceptionHandler` handles the exception. I wouldn't rewrite a large controller estate just for speed; the gain is usually small next to database and network time.

**Q5. How do you rate-limit a public API that runs on 30 autoscaling replicas?**

In two layers. Contract quotas per customer go at a gateway, where one counter sees all traffic, because ASP.NET Core's limiter keeps counters in memory per instance, so the effective limit is the configured limit times the replica count, and it moves as you scale. In the app, I use the built-in limiter as a per-replica safety valve: a token bucket partitioned by the verified customer identity, with bounded keys, a concurrency limiter on expensive endpoints, `RejectionStatusCode` set to 429 instead of the default 503, and `Retry-After` from the lease metadata. Health probes are excluded from it.

**Q6. What do you put in liveness and readiness checks, and why?**

Liveness answers "is this process stuck?", so it checks nothing external; if it checked the database, a database blip would restart every replica at once. Readiness answers "should this replica get traffic?", so it checks critical dependencies cheaply with short timeouts, and a failing replica is taken out of rotation rather than killed. A startup probe holds the others off while the app warms up. In ASP.NET Core I tag checks and map `/healthz/live` and `/healthz/ready` with predicates on the tags, allow them anonymously, and keep them out of rate limiting and tracing.

## Check your understanding

1. **ParcelPath's services run as `Local`, `Testing`, `Staging` and `Production`. In which of them does scope validation run by default?**

<details><summary>Answer</summary>

None. It runs by default only in `Development`. Turn on `ValidateScopes` and `ValidateOnBuild` explicitly with `UseDefaultServiceProvider`.

</details>

2. **A singleton takes `IOptionsSnapshot<T>` in its constructor. What happens with validation on, and what should it take instead?**

<details><summary>Answer</summary>

`Build()` rejects it, because `IOptionsSnapshot<T>` is scoped. A singleton that needs current values takes `IOptionsMonitor<T>`.

</details>

3. **Conventional middleware needs the scoped `RetailerContext`. Where does it get it?**

<details><summary>Answer</summary>

As a parameter of `InvokeAsync`, which is resolved per request, or by implementing `IMiddleware`. Never through the constructor: conventional middleware is built once for the life of the app.

</details>

4. **The built-in rate limiter rejects a request. What status code does it send by default, and what should it send?**

<details><summary>Answer</summary>

503 by default, which callers and gateways read as "down". Set `RejectionStatusCode` to 429 and add `Retry-After` from the lease's metadata.

</details>

5. **After the .NET 10 upgrade, handled exceptions vanish from your logs. Why?**

<details><summary>Answer</summary>

In .NET 10, when an `IExceptionHandler` returns `true`, the exception handler middleware no longer writes its own diagnostics. Log inside the handler, or set `SuppressDiagnosticsCallback` to return `false`.

</details>

6. **Your liveness probe checks Azure SQL Database. What happens during a two-minute database failover?**

<details><summary>Answer</summary>

Every replica fails liveness and the platform restarts them all at once, turning a database blip into an outage of your service. Liveness checks only the process; dependencies belong in readiness, and even there, think about what happens when they all fail together.

</details>

## Key takeaways

1. **The host builds the container once, at `Build()`.** That's the cheapest moment to catch a lifetime bug.
2. **Middleware order is behaviour.** Exceptions, HSTS, forwarded headers, routing, authentication, authorisation, tenant, rate limiting, output cache, endpoints.
3. **A service may depend only on services that live at least as long.** A singleton holding a scoped `DbContext` shares it, and its tenant, with everyone.
4. **Scope validation is Development-only by default.** Turn on `ValidateScopes` and `ValidateOnBuild` in every environment, and test what they can't see.
5. **Never read `HttpContext` in a constructor.** Set tenant identity once, from verified claims, and fail closed.
6. **Minimal APIs, route groups, endpoint filters and `TypedResults`** for new services; .NET 10 adds built-in validation with `AddValidation()`.
7. **Validate options on start**, so bad configuration fails the deployment, not the 3 a.m. request.
8. **ProblemDetails for every error**, and in .NET 10, log inside your `IExceptionHandler`.
9. **Rate-limit with 429, by verified identity, per replica**; contract quotas belong at the gateway.
10. **OpenAPI is built in since .NET 9 and 3.1 by default in .NET 10.** Generate it at build time and review it as a contract.

## Sources

- Microsoft Learn: [What's new in ASP.NET Core in .NET 10](https://learn.microsoft.com/en-us/aspnet/core/release-notes/aspnetcore-10.0) (validation, OpenAPI 3.1 and YAML, exception handler diagnostics, server-sent events)
- Microsoft Learn: [Breaking changes in ASP.NET Core 10](https://learn.microsoft.com/en-us/aspnet/core/breaking-changes/10/overview) and [Breaking changes in .NET 10](https://learn.microsoft.com/en-us/dotnet/core/compatibility/10.0)
- Microsoft Learn: [BackgroundService runs all of ExecuteAsync as a Task](https://learn.microsoft.com/en-us/dotnet/core/compatibility/extensions/10.0/backgroundservice-executeasync-task)
- Microsoft Learn: [ASP.NET Core middleware](https://learn.microsoft.com/en-us/aspnet/core/fundamentals/middleware/) (middleware order, automatic middleware in WebApplication)
- Microsoft Learn: [Dependency injection in ASP.NET Core](https://learn.microsoft.com/en-us/aspnet/core/fundamentals/dependency-injection) and [Dependency injection in .NET](https://learn.microsoft.com/en-us/dotnet/core/extensions/dependency-injection/overview) (scope validation, keyed services, scope scenarios)
- Microsoft Learn: [.NET Generic Host](https://learn.microsoft.com/en-us/dotnet/core/extensions/generic-host) (builder defaults, lifecycle events, shutdown timeout)
- Microsoft Learn: [Options pattern in .NET](https://learn.microsoft.com/en-us/dotnet/core/extensions/options) and [Compile-time options validation source generation](https://learn.microsoft.com/en-us/dotnet/core/extensions/options-validation-generator)
- Microsoft Learn: [Rate limiting middleware in ASP.NET Core](https://learn.microsoft.com/en-us/aspnet/core/performance/rate-limit) and [RateLimiterOptions.RejectionStatusCode](https://learn.microsoft.com/en-us/dotnet/api/microsoft.aspnetcore.ratelimiting.ratelimiteroptions.rejectionstatuscode)
- Microsoft Learn: [Generate OpenAPI documents](https://learn.microsoft.com/en-us/aspnet/core/fundamentals/openapi/aspnetcore-openapi)
- Microsoft Learn: [Handle errors in ASP.NET Core APIs](https://learn.microsoft.com/en-us/aspnet/core/fundamentals/error-handling-api) and [Health checks in ASP.NET Core](https://learn.microsoft.com/en-us/aspnet/core/host-and-deploy/health-checks)
- Microsoft Learn: [Output caching middleware in ASP.NET Core](https://learn.microsoft.com/en-us/aspnet/core/performance/caching/output)
- Microsoft Learn: [Health probes in Azure Container Apps](https://learn.microsoft.com/en-us/azure/container-apps/health-probes)
- Microsoft Learn: [Protected web API: code configuration](https://learn.microsoft.com/en-us/entra/identity-platform/scenario-protected-web-api-app-configuration) and the [Microsoft.Identity.Web releases](https://github.com/AzureAD/microsoft-identity-web/releases)
- IETF: [RFC 9457, Problem Details for HTTP APIs](https://www.rfc-editor.org/rfc/rfc9457)
