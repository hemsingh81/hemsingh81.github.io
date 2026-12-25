---
title: Ch 3 · ASP.NET Core minimal APIs, middleware and DI
track: .NET & Azure
date: 2026-12-12
summary: A cache was made a singleton (one instance for the whole app) so that it would work. It held on to a scoped DbContext (database session meant for one request). One retailer then saw another retailer's logo and returns address at ParcelPath. This chapter teaches the ASP.NET Core 10 knowledge that stops it happening again. Topics: the hosting model and request pipeline; middleware order (exception handling, HSTS, routing, authentication, rate limiting, output caching); minimal APIs and controllers with route groups; endpoint filters, TypedResults and .NET 10 built-in validation; DI lifetimes, captive dependencies and scope validation in every environment; keyed services; options validated on start; ProblemDetails and the .NET 10 exception-handler change; the built-in rate limiter; built-in OpenAPI generation (3.1 by default in .NET 10); health checks; and a Microsoft.Identity.Web recap.
---

You sell lamps. One morning you open your own tracking page, and the logo of a sports shop looks back at you. Nobody broke in, and every test is green. After this chapter, you can follow a request through an ASP.NET Core API and find the places where one customer's data can reach another customer.

## Learning objectives

After reading this page, you'll be able to:

- Explain the host, the middleware pipeline and the DI container
- Choose the right lifetime for a service
- Find captive dependencies with scope validation and build validation
- Build minimal APIs with validation, ProblemDetails, rate limits and health checks

## In short

ASP.NET Core is a small engine with three big parts. If you understand these three parts, most production bugs in an API become easy to explain.

1. **The host.** `WebApplication.CreateBuilder` builds a generic host. It has configuration, logging, a dependency injection (DI) container and the Kestrel web server. `Build()` freezes the container. `Run()` starts the hosted services (background tasks) and the server. It also shuts down cleanly on `SIGTERM` (the "please stop" signal).
2. **The pipeline.** Each request passes through a chain of **middleware** (small steps that handle a request). They run in the order you wrote them in `Program.cs`. The response passes back the other way. Order changes behaviour. The exception handler must come first. Authentication must come before authorisation. A rate limiter that counts per retailer must come after authentication.
3. **The container.** Every service has a **lifetime**. A **singleton** lives as long as the process. A **scoped** service lives for one request. A **transient** service is new every time somebody asks for it. A longer-lived service must never hold a shorter-lived one. If it does, you get a **captive dependency**. Here, the scoped object is a `DbContext` with a retailer filter. It then lives for the whole process, and nobody is told.

ParcelPath learned point 3 in a painful way. On Wednesday 2 December 2026, a retailer's tracking page showed another retailer's logo and returns address. The cause was a cache in `retailer-config-api`.

Someone made it a singleton so that it would really cache. So it held on to one scoped `DbContext`, which every request on the replica (running copy of the app) then shared.

The default safety net is **scope validation**. It only runs when the environment is named `Development`. ParcelPath's laptops, tests, staging and production all had other names.

Here are the fixes, and the rest of this chapter:

- **Scope validation and build-time validation in every environment**, plus a test that creates every registered service.
- **Minimal APIs** in **route groups**, with **endpoint filters**, **`TypedResults`**, and the **built-in validation** that .NET 10 adds (`AddValidation()`).
- **Options** (typed settings) bound and **validated on start**. A bad setting then fails the deployment, not the 2 a.m. request.
- **ProblemDetails** (a standard error format) for every error. Note the **.NET 10 change**: when an `IExceptionHandler` handles an exception, the middleware no longer writes its own exception logs.
- The **built-in rate limiter**. It counts per verified retailer and returns 429 (its default is 503). Each instance keeps its own counters.
- **Built-in OpenAPI document generation** (`AddOpenApi`, since .NET 9). In .NET 10 it produces **OpenAPI 3.1** by default.
- **Health checks** split into liveness ("is it alive?") and readiness ("can it take traffic?"). **Microsoft.Identity.Web** checks tokens.

> 🔗 **Deep dive:** this chapter teaches the framework. Token checking itself is in [JWT bearer validation with Microsoft.Identity.Web](#sec-tokens/h-2-jwt-bearer-validation-with-microsoft-identity-web). API authorisation flaws are in [BOLA and IDOR](#sec-owasp-web-api/h-1-bola-and-idor-is-this-object-yours). The encyclopedia answers the same bug in a pricing service in [Q463: Singleton rules cache captures a DbContext](#sa-m10/h-q463-singleton-rules-cache-captures-a-dbcontext).

## Words you need

| Word | Simple meaning |
|---|---|
| Host | The part of the app that sets everything up and runs it |
| Middleware | One step in the chain that every request passes through |
| Pipeline | The whole chain of middleware, in order |
| Endpoint | One URL and method that your code answers |
| DI (dependency injection) | The framework creates objects and hands them to your code |
| Lifetime | How long one object lives, and who shares it |
| Singleton / scoped / transient | One per app / one per request / a new one every time |
| Captive dependency | A long-lived object that holds on to a short-lived one |
| DbContext | EF Core's database session. Not safe to share between requests. |
| Replica | One running copy of the app |
| Cache hit / miss | The data was in the cache / it was not |
| Rate limit | A cap on how many calls one caller may make |
| Options | Settings loaded into a typed class |
| Token | A signed pass that shows who the caller is |

## The branding that belonged to someone else

The story starts with good news: a cache that finally does its job.

### Tuesday 1 December: the cache that never cached

You arrive at ParcelPath on Tuesday 1 December 2026. Peak week (the busiest week) is two weeks away. **Vikram** is the CTO who hired you. He gives you one line: "Get us through peak week without making the news." By lunchtime `tracking-api` has stopped responding at a load close to peak. You spend the afternoon on that incident ([Ch 2](#net-async-memory)).

There is a quieter service you have not looked at yet. `retailer-config-api` holds each retailer's **rules**: display name, logo, colours, support contact, returns address and notification settings. Retailers' tracking pages call it to get their own branding. `tracking-api` calls it to label every response. It belongs to the retailer-integrations squad, in **Divya**'s product area.

Its busiest code path goes through a class called `RetailerRulesCache`. Back in October (illustrative), a developer on the squad was profiling (measuring) the code. They saw something odd: the cache never had a hit.

The class was registered as **scoped**. So every request got a new, empty cache, filled it, and threw it away. The fix looked obvious. It was a one-line change:

```csharp
// before: a new, empty "cache" for every request
builder.Services.AddScoped<RetailerRulesCache>();
// after: one cache per replica, shared by every request
builder.Services.AddSingleton<RetailerRulesCache>();
```

Two reviewers approved it. The hit rate went to 99% (illustrative). Database calls from `retailer-config-api` became about 100 times fewer (two orders of magnitude). Everyone was pleased. Nobody looked at the constructor:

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

While the class was scoped, this code was safe: one request, one context, one retailer. As a singleton, it holds **one `ParcelDbContext` for the whole replica**. Every request on every thread shares it. And the retailer it asks for is a property on that shared object.

### Wednesday 2 December, 10:05: a retailer sees another retailer's logo

On Wednesday morning, early Christmas orders bring more traffic than at any time since last December. At 09:58, Azure Container Apps adds six more replicas of `retailer-config-api` (illustrative). Each new replica starts with an empty cache.

So in its first few minutes, almost every request is a cache miss. Each miss goes to the database through the shared context, and many happen at the same moment.

At 10:05, the e-commerce lead at a homeware retailer phones Divya. There is no hello. "Why is your tracking page telling my customers to send their returns to somebody else's warehouse?" Divya opens the page while the lead is still talking.

A sports retailer's logo sits where the homeware logo should be. Below it is a returns address in another city. One shopper has already phoned the homeware retailer.

They asked why their parcel should go back to a sports shop.

Divya brings in **Kavita** and **Sanjay**. Kavita owns `tracking-api` and knows how it calls `retailer-config-api`. Sanjay is the security engineer. From the first minute, Sanjay treats it as a data incident. One retailer's settings were shown to another retailer. The next field in that same table could have been something more serious.

### 10:21: branding off, and the questions

At 10:21, Kavita switches off the retailer-branding feature flag (an on/off switch for a feature). Tracking pages now show plain ParcelPath branding. Kavita also restarts every `retailer-config-api` replica to empty the caches. The wrong logos disappear. The bug is still there. The flag only hides it.

Two questions follow. Sanjay asks, "How many?" Vikram asks, "Why now?"

Answering "how many" takes until the evening. `retailer-config-api` logged the caller's retailer on every request. It did not log whose rules it returned. Sanjay's team works out the answer from database telemetry (recorded measurements) and cache timings. Between 09:58 and 10:21, about 340 tracking-page loads across 9 retailers (illustrative) showed another retailer's branding.

Each wrong entry stayed in a replica's cache until it expired, at most 10 minutes. That is why one retailer saw it "for a few minutes". The rules table held no shopper's personal data, so this was not a personal-data breach. Sanjay still tells the affected retailers, because their contracts require it.

"Why now" has a clearer answer, and you find it by 11:40. The singleton had been live since October. The bug is a race (the result depends on timing).

It only happens when two cache misses for **different** retailers hit the **same** replica within a few milliseconds. On a warm replica at normal traffic, that almost never happens. On Wednesday, traffic was near peak, and six cold replicas started at once.

### 16:40: the hotfix

The code fix is one line: put `AddScoped` back. This throws the cache away again, but it closes the leak. Divya wants branding back on before the evening traffic.

At 16:40 the hotfix (urgent fix) reaches production. It got there through an old classic release pipeline with production rights and no approval step. That is a second incident, and it is the subject of [Ch 9](#net-azure-devops).

This chapter is about why the bug existed and how to stop the next one.

### What the review found

On Thursday morning you run the review of the leak. **Neha** is in her first year and still shaken from Tuesday. She asks the question you want everyone to ask: "How did it pass every test for two months?"
It is the right question, and it has an exact answer.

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

*One shared context, one retailer property that can change, two cache misses at the same time.*

Here is the chain, step by step:

1. **The singleton is built from the root container.** The first time a singleton is needed, the container creates its dependencies from the **root scope** (the app-wide scope). It does not use the current request's scope.
2. **`ParcelDbContext` is scoped.** `AddDbContext` registers it as scoped. When it comes from the root scope, nothing disposes of it until the app shuts down. In Microsoft's words, it is "effectively promoted to singleton". Every request on the replica now shares it.
3. **The retailer lives on the shared object.** The cache sets `CurrentRetailerId`. Then it runs a query. The query's global filter (a condition EF adds to every query) reads that property when the query runs.
4. **Two misses race.** Request A writes A. Before A's query is built, request B writes B. A's query now runs with B's filter. B's rules are saved under A's key for 10 minutes.
5. **Most of the time the race fails quietly.** When both queries use the context at once, EF Core's concurrency check throws an error, and the request fails.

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

Two signs pointed at the bug for two months, but nobody connected them:

- About 30 times a day (illustrative), there was an `InvalidOperationException`: "A second operation was started on this context instance before a previous operation completed". A `DbContext` is not thread-safe. That message means two requests used one instance at once. A catch-all logged these as Warnings, and people treated them as noise.
- Some other methods on the cache used tracking queries (EF remembers each loaded object). So the shared context kept every object it had ever loaded. The replicas' memory use slowly grew between deployments.

### Why "review more carefully" is the wrong fix

"Then we check lifetime changes more carefully from now on," says a developer on the squad. Deepak doesn't agree: "In 40 services, on a Friday afternoon? Two good people read this line, and both said yes." So care isn't what was missing. There's a gap in the system.

The framework has a check that rejects this exact registration at start-up: **scope validation**. By default it is on only when the host environment is `Development`. At ParcelPath:

- Developers run services with `ASPNETCORE_ENVIRONMENT=Local`. This habit comes from the days when `appsettings.Development.json` pointed at shared cloud resources.
- **Deepak**'s integration tests use `WebApplicationFactory` with the environment set to `Testing`. They load one retailer and send one request at a time.
- **Manoj**'s platform team runs the staging load test. It uses one fake retailer token.
- Production is named `Production`.

So the check never ran anywhere. No test ever sent two retailers at once. The developer and both reviewers did what the system allowed. The system has to change, not the people.

The 16:40 hotfix closed the leak by going back to scoped. That also brought back the zero hit rate. The actions you agree on Thursday fix the design, not only that line:

| # | Action | Owner | Done by |
|---|---|---|---|
| 1 | Turn on `ValidateScopes` and `ValidateOnBuild` in every environment. Do it through the shared hosting extensions in `ParcelPath.Common`. | Manoj | Mon 7 Dec |
| 2 | Add a CI test that creates every registered service inside a scope | Deepak | Mon 7 Dec |
| 3 | Add a two-retailer isolation test: requests for different retailers at the same time, with an empty cache | Deepak | Tue 8 Dec |
| 4 | Make `RetailerContext` fail closed (refuse when unsure). Middleware sets it once, from the checked token. It throws if read before that. | Kavita | Tue 8 Dec |
| 5 | Rebuild the cache properly. A singleton holds a read-only copy per retailer. Each load uses its own new context. | Kavita | Tue 8 Dec |
| 6 | Add an endpoint filter that blocks any response with another retailer's data. Add a metric and an alert. | Kavita | Wed 9 Dec |
| 7 | Alert on any `DbContext` concurrency exception, in every service | Manoj | Wed 9 Dec |
| 8 | Retailer notifications and the incident record | Sanjay | Fri 4 Dec |

```mermaid
timeline
  title retailer-config-api, the branding leak
  October : RetailerRulesCache becomes a singleton : Hit rate 0 to 99 percent
  October to December : Concurrency warnings filed as noise
  2 December 09.58 : Scale-out creates six cold replicas
  2 December 10.05 : A retailer calls Divya
  2 December 10.21 : Branding flag off, replicas restarted
  2 December 16.40 : Unapproved hotfix back to scoped, see Ch 9
  3 December : Review and eight actions
  7 December : Scope validation on in every environment
```

## How it works under the hood

You follow a request from start-up to the endpoint. The wrong logo comes from the part about lifetimes.

> [!IMPORTANT]
> A service may only depend on services that live at least as long as it does.

### The hosting model: from Program.cs to a listening socket

**In plain English:** the host is the part of your app that exists before any request arrives. It reads configuration and builds the DI container. It starts background work and the web server. Later it shuts them all down cleanly.

Think of the host as a theatre. Configuration is the script. The DI container is the cast list.

Middleware is the stage crew who pass each scene along. Kestrel is the front door where the audience comes in. Nothing happens on stage until `Run()`.

Where this comparison fails: a theatre can change who plays a part between shows. The DI container cannot. After `Build()`, the cast list is fixed until the process restarts.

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

`WebApplication.CreateBuilder` does this for you:

- **Configuration**, loaded in order. A later source wins over an earlier one: `appsettings.json`, `appsettings.{Environment}.json`, user secrets (only in `Development`), environment variables, then command-line arguments. The environment name comes from `ASPNETCORE_ENVIRONMENT` or `DOTNET_ENVIRONMENT`. If neither is set, it is `Production`.
- **Logging** outputs: console, debug and EventSource, plus EventLog on Windows.
- **The DI container**. Scope validation and build validation are on **only when the environment is `Development`**. That one line in the docs caused ParcelPath's incident.

Example: the same `retailer-config-api` image, started with each of ParcelPath's environment names.

| `ASPNETCORE_ENVIRONMENT` | Scope validation by default | User secrets loaded | `appsettings.{env}.json` it looks for |
|---|---|---|---|
| `Local` (laptops) | Off | No | `appsettings.Local.json` |
| `Testing` (Deepak's suite) | Off | No | `appsettings.Testing.json` |
| `Staging` | Off | No | `appsettings.Staging.json` |
| `Production` | Off | No | `appsettings.Production.json` |
| `Development` (used by nobody) | **On** | Yes | `appsettings.Development.json` |

The only row with the safety net switched on was the row nobody used.

"So `Local` is not a kind of `Development`?" asks Neha. "Not for the framework," says Manoj. "It compares one word, and we picked another one."
- **Kestrel**, the web server that runs on any operating system. .NET container images listen on port 8080 by default.

`Build()` creates the container. From then on, you cannot add registrations. If `ValidateOnBuild` is on, `Build()` checks that every registered service can be created. With `ValidateScopes` too, it rejects scoped services injected into singletons. This is the cheapest place to catch a lifetime bug: before the first request, in the pipeline that deploys the service.

`Run()` starts the hosted services, then the server. Since .NET 8, `IHostedLifecycleService` gives you `StartingAsync` and `StartedAsync` hooks (methods called at those moments). In .NET 10, `BackgroundService` runs **all** of `ExecuteAsync` on a background thread.

Before, the code up to the first `await` ran on the start-up thread and held up other services. If you relied on that, move the work into `StartAsync`.

Shutdown matters just as much for an API that adds and removes copies all day. On `SIGTERM`, the host raises `ApplicationStopping`. Then Kestrel stops taking new connections.

Requests already running get until the **shutdown timeout** (30 seconds by default) to finish. Then hosted services stop, and the root container disposes its singletons. If your platform kills the container before that timeout, requests are cut off in the middle.

Make the two numbers match. The Kubernetes view of the same steps is in [Probe endpoints and graceful shutdown in ASP.NET Core](#k8s-pod-lifecycle/h-5-c-probe-endpoints-and-graceful-shutdown-in-asp-net-core).

> **Boundary check:** the host gives you defaults, not decisions. It does not know your platform's grace period (time allowed before a kill). It does not know your environment names, or which checks you need outside `Development`. Set every default that matters in production with a clear line in `Program.cs`.

**Edge cases and exceptions:**

- **Environment names ignore upper and lower case. File names on Linux do not.** `ASPNETCORE_ENVIRONMENT=production` makes `IsProduction()` true. But the container looks for `appsettings.production.json`, and `appsettings.Production.json` is skipped with no message. Use the exact same letter case everywhere.
- **Two variables, one winner.** If both `DOTNET_ENVIRONMENT` and `ASPNETCORE_ENVIRONMENT` are set, a web app uses `ASPNETCORE_ENVIRONMENT`. Set one, clearly, in the container app (implementation section 6 does).
- **The platform's grace period wins over your timeout.** If the platform kills the container before the host's shutdown timeout ends, running requests are cut off. Check the platform's termination grace period. Set `HostOptions.ShutdownTimeout` a little below it.

> **Watch out!** .NET 10 marks `WebHostBuilder`, `IWebHost` and `WebHost` obsolete (old, to be removed). Two of ParcelPath's older services still use `Startup` classes on the web host. Move them to `WebApplication.CreateBuilder` during the .NET 10 upgrade in [Ch 1](#net-modern-dotnet).

### The request pipeline: an onion of middleware

**In plain English:** every request walks through the same short corridor of components, in a fixed order. The response walks back out the same way. Any component can stop the walk and answer by itself.

**The everyday comparison:** leaving from an airport: check-in, security, passport control, the gate. Arriving passengers come back through the same building in reverse. Where this comparison fails: in an airport, a problem at the gate stays at the gate.

In the pipeline, outer layers surround inner ones. So the first desk (the exception handler) also sees the gate's failures on the way back out.

Middleware is a chain of functions. Each one receives the request and a `next` delegate (a function that runs the rest of the chain). It can do work, call `next`, then do more work on the way back.

Or it can short-circuit: write a response and not call `next`. For example, the rate limiter answers a script that asks too often, and the endpoint never hears about it. Microsoft's docs say it runs in the order you add it for the request, and in reverse for the response.

```text
request  -> ExceptionHandler -> Hsts -> Routing
         -> Authentication -> Authorization
         -> RetailerResolution -> RateLimiter
         -> OutputCache -> endpoint
response <- the same layers, inside out
```

Three things about these layers surprise people:

1. **An outer layer sees everything the inner layers do.** That is why the exception handler goes first. It surrounds the whole chain. An exception thrown anywhere inside becomes a ProblemDetails response.
2. **Once the response has started, headers are locked.** If `next` has started writing the body, middleware that then sets a header throws an error. Check `Response.HasStarted`, or use `Response.OnStarting`.
3. **Conventional middleware classes are created once.** A class passed to `app.UseMiddleware<T>()` is built one time for the life of the app. If you inject a scoped service into its **constructor**, you have rebuilt the incident. Put scoped services in the `InvokeAsync` parameters instead. Or implement `IMiddleware` (factory-based middleware), which is created per request.

`WebApplication` also adds some middleware for you. If you did not call `UseRouting`, it adds it near the start. If the services are registered, it adds `UseAuthentication` and `UseAuthorization` right after routing.

It adds `UseEndpoints` at the end. That is handy until you need something to run between routing and authentication, or before routing. Then call them yourself, so the order in your code is the order that runs.

Example: a retailer's script calls `GET /v1/retailers/me/rules` with an expired token.

1. **Exception handler:** surrounds the rest and waits.
2. **HSTS, forwarded headers:** add a header, and correct the scheme (http or https) and client IP.
3. **Routing:** finds the endpoint in the `/v1/retailers/me` group and attaches its metadata (settings stored on the endpoint).
4. **Authentication:** the token fails the check. Authentication does not reject anything. It leaves `HttpContext.User` anonymous (no known user).
5. **Authorisation:** the group's `retailer` policy needs a signed-in caller with the role. So it stops here with a 401 challenge and an empty body.
6. **On the way out:** status code pages see an empty 401 and write a ProblemDetails body.

Kavita stops at step 5. "Then our limiter never counts these calls?" Correct. Retailer lookup, the rate limiter and the handler never run. A flood of bad tokens moves no counter. That is why the rough per-IP limit sits at the edge (in front of the app).

**Edge cases and exceptions:**

- **An exception after the response has started cannot become a problem response.** The exception handler can only rewrite a response that has not begun. If a streaming endpoint fails halfway, the client gets a cut-off body. The handler logs and throws again. Design streamed responses so the client can tell when one is cut off.
- **Terminal middleware hides later middleware.** Anything that ends the request (health checks on their path, static files) answers before later middleware runs. That is why probes need `AllowAnonymous()` and `DisableRateLimiting()` metadata, not a clever position.
- **`app.Use` before `UseRouting` sees no endpoint.** `context.GetEndpoint()` is `null` there. So middleware that reads endpoint metadata must come after routing.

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

- **Exception handling first.** In production, `UseExceptionHandler` catches anything thrown later. With `AddProblemDetails`, it writes an RFC 9457 problem response. The developer exception page is added automatically only in `Development`.
- **HSTS** adds the `Strict-Transport-Security` header (tells browsers to use HTTPS only). It matters most to browsers. For an API called by servers, it is cheap extra safety. For APIs, do not rely on HTTP-to-HTTPS **redirects** either. A client that sent a token over plain HTTP has already leaked it. Turn off plain HTTP at the ingress (the entry point). In Container Apps, set the ingress to refuse insecure traffic.
- **Forwarded headers** go before anything that reads the scheme or the client IP. Behind Container Apps ingress or Front Door, the app sees the proxy's connection, not the caller's.
- **Routing** picks the endpoint. Everything after it can read the endpoint's **metadata**: its authorisation policy, rate-limit policy and cache policy.
- **Authentication, then authorisation.** Authentication finds out who the caller is. Authorisation decides whether they may call this endpoint. Swap them, and every policy sees an anonymous user.
- **Rate limiting after routing** whenever you use per-endpoint policies (`RequireRateLimiting` or `[EnableRateLimiting]`). Microsoft's docs require this. ParcelPath also puts it **after authentication**, because it counts by the verified retailer. A limiter before authentication can only count by something the caller typed. That trap is in [Q484: Spoofed tenant header drains a rival quota](#sa-m10/h-q484-spoofed-tenant-header-drains-a-rival-quota). Put a rough per-IP limit at the edge instead.
- **Output caching** goes after `UseRouting`, `UseCors`, `UseAuthentication` and `UseAuthorization`, as the docs require. ParcelPath puts it after the rate limiter. So every call counts against the retailer's quota, including cache hits. The other choice, cache before limiter, makes cache hits free. That is a business choice, so write it down.

Example: what each wrong position would do in ParcelPath's order.

| Mistake | What retailers would see |
|---|---|
| `UseAuthorization` before `UseAuthentication` | Every protected call fails. The policy sees an anonymous caller. |
| `UseRateLimiter` before authentication and retailer resolution | Every call to a `per-retailer` endpoint fails with a 500. The limiter reads `RetailerContext`, which throws because no retailer is set yet. |
| `UseOutputCache` before `UseAuthorization` | A cached response can be sent before authorisation has checked the caller |
| `UseExceptionHandler` last | Exceptions from earlier middleware come out as plain 500s, with no problem body and no trace ID |
| `UseForwardedHeaders` after anything that reads client IP | Every caller seems to have the ingress's address, so per-IP limits share one counter |

> **Boundary check:** the right order does not mean each component is set up correctly. With default options, `UseForwardedHeaders` trusts only loopback proxies (on the same machine). So behind Container Apps ingress it ignores the forwarded headers until you set the known proxy ranges (shape only, as the implementation section notes).

> **Aha!** By default, output caching **does not cache authenticated requests** or responses that set cookies. Every `tracking-api` call carries a retailer token, so caching it needs a custom policy. That policy must keep a separate copy per retailer. If it does not, you have built the same cross-retailer leak with a cache instead of a `DbContext`. Output caching and HybridCache in depth are in [Ch 5](#net-http-resilience). The general patterns are in [ASP.NET Core output caching](#sd-caching/h-asp-net-core-output-caching).

> **Mini-challenge:** A developer wants to "reject floods earlier". They move `app.UseRateLimiter()` up to just after `app.UseRouting()`, above authentication. Tests pass on their machine, because the tests call only the probes and the OpenAPI document. What happens in staging, and is it a security hole?
>
> <details><summary>Answer</summary>
>
> Every request to the `/v1/retailers/me` group fails with a 500. The `per-retailer` policy uses `RetailerContext` to choose a counter. Reading `RetailerId` before the resolution middleware has set it throws an error. It is not a security hole, because `RetailerContext` fails closed: it throws and does not guess a retailer. That is the design working. Suppose the limiter had read a retailer ID from a header. Then the same move would have "worked", and any caller could use up a rival's quota. Move the limiter back after retailer resolution. Add a test that calls a real group endpoint, not only the probes.
>
> </details>

### Endpoint routing and metadata

Since ASP.NET Core 3.0, routing has two parts. `UseRouting` **matches** the request to an endpoint and stores it on the `HttpContext`. The endpoint **runs** at the end of the pipeline. Everything in between can read the matched endpoint's metadata with `context.GetEndpoint()`.

That split is what makes per-endpoint policies work. `RequireAuthorization("retailer")`, `RequireRateLimiting("per-retailer")` and `CacheOutput("tracking")` do not run anything by themselves. They attach metadata, and the matching middleware reads it. So a policy with no middleware does nothing. And middleware placed before routing cannot see per-endpoint policies.

**The everyday comparison:** luggage tags. Check-in (routing) ties tags to your bag: "fragile", "priority", "Leeds". Each later desk reads the tag it cares about.

A "priority" tag does nothing at all if the airport has no priority desk. Where this comparison fails: a missing desk in an airport is easy to see. `RequireRateLimiting("per-retailer")` with no `UseRateLimiter()` in the pipeline compiles, runs and limits nothing. Nothing warns you.

> **Boundary check:** metadata is a request, not enforcement. Only the middleware that reads it enforces anything. That is why Template 2 applies the whole pipeline through one shared extension method.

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

ParcelPath's rule is simple. **New services use minimal APIs. Existing controller services stay as they are**, unless there is another reason to change them.

Vikram asks why. "If the new way is better, why do we keep the old one?" Kavita answers with a question: "Which retailer will notice?" Hundreds of actions work today, and peak season is near. A rewrite "for speed" is rarely a good use of the team now. The encyclopedia works through the numbers in [Q477: Moving 600 controller actions to minimal APIs for speed](#sa-m10/h-q477-moving-600-controller-actions-to-minimal-apis-for-speed).

**Edge cases and exceptions:**

- **Both models can live in one app.** `AddControllers` plus `MapControllers` next to `MapGroup` works, and the fallback authorisation policy covers both. Move one feature at a time, not the whole service.
- **Validation is different in each.** `[ApiController]` returns its automatic 400 from model state. Minimal APIs need `AddValidation()` on .NET 10. A service with both has two validation paths, so test both.

### Route groups, endpoint filters and TypedResults

**In plain English:** a route group lets you say something once for many endpoints, such as "all of these need a retailer token and the per-retailer limit". A filter surrounds the handler and can check or change what goes in and comes out. `TypedResults` makes the possible responses part of the method's type.

**The everyday comparison:** an office floor with a keycard reader on its door. Every room on that floor needs the card. A room built in the lobby needs no card, however secret its contents.

Where this comparison fails: floors do not sit inside floors, but groups can. A group inside a group gets the rules of both. That is useful, and sometimes surprising.

A **route group** is a URL prefix plus a set of rules applied to every endpoint mapped on it. `MapGroup("/v1").RequireAuthorization("retailer")` means every endpoint in the group needs the policy. That is only true for endpoints mapped **on the group**.

An endpoint mapped on `app` gets nothing. That is how [Q478: Six endpoints outside the group ship anonymous](#sa-m10/h-q478-six-endpoints-outside-the-group-ship-anonymous) happened.

ParcelPath sets an authorisation **fallback policy**, so an endpoint with no metadata still needs a signed-in caller. The few public endpoints (probes) are marked with `AllowAnonymous()`.

An **endpoint filter** surrounds the handler, like middleware for one endpoint or one group. It sees the arguments passed to the handler. It can return a result early, and it can check the result on the way out. Filters run in the order you add them, outer first.

ParcelPath uses one filter because of this incident: a **response ownership check**. It compares the retailer on the returned data with the caller's retailer. If they differ, it returns a 500 problem, increases a metric and logs an Error.

It is a last line of defence, not the main control. But it would have turned a two-hour silent leak into an alert within seconds.

**`TypedResults`** returns exact result types (`Ok<T>`, `NotFound`, `ValidationProblem`). Declare the handler's return type as a union (a list of allowed types), such as `Results<Ok<RetailerRulesView>, NotFound>`. Two things then happen. The compiler stops you returning something you did not declare. And the OpenAPI generator documents every response without extra attributes. In new code, choose `TypedResults` over `Results`.

**Edge cases and exceptions:**

- **Filters never see what middleware rejected.** A 401 from authorisation or a 429 from the limiter is written before the endpoint runs. So no endpoint filter sees it. Log and measure those in middleware, not in filters.
- **The ownership filter sees values, not streams.** It can check an `Ok<T>` value. A handler that streams a file, or writes to the response directly, gets past it. Keep retailer data in typed results, or check ownership before streaming.
- **Filter order is outer first.** Filters on the group run before filters on the endpoint. Put the cheap filters that reject requests outside the expensive ones.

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

**In plain English:** validation checks that a request is well formed before your code runs. Required fields are present, lengths make sense and formats are right. If not, the caller gets a 400 that lists what is wrong.

**The everyday comparison:** a post room that will not take a parcel with no postcode. It checks the label quickly and opens nothing. Where this comparison fails: the post room never asks whether you are allowed to send to that address. Validation does not ask either. That is authorisation.

Before .NET 10, minimal APIs did not validate anything. You called a validator by hand or used a library. .NET 10 adds **built-in validation**:

- Call `builder.Services.AddValidation()`. A source generator (code written at build time) finds the types your minimal API handlers use. So it works with Native AOT.
- It validates **query parameters, headers and request bodies**. It uses `DataAnnotations` attributes, your own `ValidationAttribute` subclasses and `IValidatableObject`. Records are supported.
- An invalid request gets a **400 Bad Request** with the details, in ProblemDetails format. You can change the response through `IProblemDetailsService`.
- Turn it off for one endpoint with `.DisableValidation()`.
- The generator only finds types in the assembly (compiled project) that calls `AddValidation()`. If your endpoints live in another assembly, call it there too.
- During the .NET 10 cycle, the APIs moved to the `Microsoft.Extensions.Validation` namespace and package. Type forwards are in place, so old references still work.

There are two gaps to know. Route values are not in the list, so limit them in the route template instead (`{orderRef:length(1,35)}`). And unknown JSON properties are ignored by default, because `System.Text.Json` skips members it cannot match. If a misspelt field should be an error and not silently dropped, set `UnmappedMemberHandling` to `Disallow`.

Example: a retailer's admin screen sends `PUT /v1/retailers/me/returns-address` with `Town` empty and `Postcode` as `ls1 4ap`. `SetReturnsAddress` never runs. The caller gets one 400 problem that lists two errors. `Town` is required, and `Postcode` does not match the pattern.

The second error is a surprise. `ls1 4ap` is a real postcode, typed in lower case. The pattern in implementation section 4 only accepts capital letters.

**Edge cases and exceptions:**

- **Capitals and spaces in real formats.** Clean the input before validating. Make the postcode upper case in the client, or accept lower case in the pattern and convert it when you save. Rejecting valid input is also a bug.
- **A missing `required` member fails earlier.** `System.Text.Json` enforces C# `required` properties while reading the JSON, before validation runs. So the caller gets a 400 without the list of fields. Check what your version returns. Decide whether you want `required`, `[Required]` or both.
- **Validation is synchronous and local.** It cannot ask the database whether a value is unique or belongs to the caller. Those checks go in the handler or the data layer.

> **Boundary check:** validation proves the request is well formed. It does not prove the request is allowed, sensible or safe to save. A perfectly valid returns address can still be saved for the wrong retailer if your data layer allows it.

> **Interview tip:** if asked "how do you validate input in a minimal API?", say this. On .NET 10, use `AddValidation()` with DataAnnotations or `IValidatableObject`, which returns a 400 problem response. Before .NET 10, use an endpoint filter or a library. Then add that validation checks shape, not ownership. "Is this order yours?" is an authorisation question for the data layer, as [BOLA and IDOR](#sec-owasp-web-api/h-1-bola-and-idor-is-this-object-yours) explains.

### Status codes for bad input, broken rules and clashes

A request can be wrong in different ways. Each way needs its own place to check it and its own answer.

**Check in layers.** First, some input is wrong on its own, such as a parcel weight of zero. You need no database to see it. Check it at the edge, answer 400, and list every wrong field at once. Second, some input is fine in itself but breaks a rule today, such as a pickup slot that's now full. Your business code checks this and answers 409 (conflict) with a clear error code. Some teams use 422 for broken rules. Pick one and use it everywhere. Third, some things must be unique, such as a retailer's booking reference. Two requests can both check and both see "free". So only a unique index in the database is safe. Catch that one database error and turn it into 409. To test it, send the same booking twice at the same moment. One must succeed and one must get 409.

This table shows the three layers for a booking.

| Problem | Where you check | Answer |
|---|---|---|
| Weight is zero | Validation at the edge | 400 with all fields |
| Pickup slot is full | Business code | 409 or 422 with a code |
| Reference already used | Unique index | 409 |

**PUT and PATCH.** PUT means "here is the complete new version". A field that's missing is treated as empty. So a client that sends only the new phone number can wipe the retailer's email. In C#, a missing property and a property sent as `null` both become `null`. A missing `bool` silently becomes `false`.

You have three repairs. Mark fields in the PUT body as `required`, so a forgotten field gets a 400. Or offer PATCH, which changes only the fields that were sent. Your code must then keep "not sent" apart from "sent as empty". Or add a small clear action, such as "change phone number". That one is often best, because the reason for the change is obvious. To check your design, send a body with one field left out, then read the record back.

### PUT replaces the whole thing, PATCH changes part

**PUT** means "make the resource exactly this". The body is the complete new state. **PATCH** means "change only what I send".

Think of a form. PUT hands in a fresh form that replaces the old one, so an empty box is empty. PATCH is a note that says "new phone number", and nothing else moves.

The trouble starts in C#. If a PUT body has no `email`, the property is simply `null`. The server can't see whether the client forgot it or wanted to clear it. If it saves the object as it is, the email is gone.

You have three good options:

| Option | How it behaves |
|---|---|
| Strict PUT | Every field must be present, or the call gets a 400 |
| A small endpoint | `PUT /retailers/{id}/phone` changes one value |
| PATCH | Only the fields sent are changed |

For strict PUT, mark fields with `required`. `System.Text.Json` then rejects a body that leaves one out. A client can still send `null`, so validate that too.

```csharp
public sealed record RetailerContact
{
    public required string Phone { get; init; }
    public required string? Email { get; init; }   // must be sent, may be null
}
```

For PATCH, say which format you accept. In **JSON Merge Patch**, a missing field means "keep it" and `null` means "remove it". A plain C# class loses that difference, so use a patch type that keeps it.

Also protect against two clients writing at once. Send an `ETag` (a version tag) and ask for it back in `If-Match`.

**The common mistake** is to call an endpoint PUT and treat missing fields as "keep". Clients can't guess your private rule. Follow the normal meaning, and write it in the API description.

### JSON settings that your clients depend on

JSON is a contract. A small change in how you read or write it can break a caller, often without any error.

**Changing serialiser.** `System.Text.Json` is stricter than Newtonsoft.Json and guesses less. Suppose you move an old service across. Newtonsoft attributes such as `[JsonProperty]` are now ignored, so use `[JsonPropertyName]`. Public fields are skipped unless you set `IncludeFields` or `[JsonInclude]`. Private setters need `[JsonInclude]` too. Unknown properties are ignored by default. So a partner that sends an old field name gets no error, and your property stays empty. Before you switch, save real request bodies. Read them with both libraries and compare the objects.

**Reuse the options object.** `System.Text.Json` studies each type once, then keeps that work in a cache linked to the `JsonSerializerOptions` object. A helper that writes `new JsonSerializerOptions` on every call can lose that work. Recent .NET versions can share the cache between objects with the same settings. But a new custom converter object each time can stop the match, and then the work is repeated. Copying an options object doesn't copy its cache either. Keep one `static readonly` instance per set of settings. A profiler shows the fault as heavy time in serialiser metadata code, not in writing bytes.

**New enum values.** Say you add the status `HeldAtCustoms` to a tracking response. Your server is happy. A partner app with a fixed list of statuses may fail to read the whole document, not just that field. A new value in a request is safe, because old clients never send it. A new value in a response is a contract change. So say from the first version that the list can grow. Ask clients to map unknown values to "Other". Before you add a value, test an old client against it, and tell partners in advance.

### Large file uploads: stream them, don't buffer

`IFormFile` is easy to use, but it collects the whole file before your handler runs. Files over 64 KB go to a temporary file on the instance's disk. That's fine for a small proof-of-delivery photo. It's risky for large files.

Picture 30 retailers each sending a 1 GB shipment file at once (for illustration). The instance needs about 30 GB of temporary disk, shared with logs and the app. A full disk or busy disk then slows requests that have nothing to do with uploads.

There's a second trap. Kestrel limits a request body to about 28.6 MB by default, and multipart forms have their own limit. To allow big files, people often raise these limits for the whole app. Now every endpoint accepts huge bodies.

Do this instead:

- Let the client upload straight to Blob Storage with a short-lived, write-only link. Your API only creates the link and records the result. This is usually the best choice.
- If the file must pass through your API, read it with `MultipartReader` and copy each part's stream to storage as it arrives. Don't bind `IFormFile`, and don't copy the file into a `MemoryStream`.
- Raise the size limit only on the upload endpoint.
- Limit how many uploads run at the same time.

To see that it works, send several large files together in a test. Memory and temporary disk should stay nearly flat, and your other endpoints should stay as fast as before.

### DI lifetimes: three promises

**In plain English:** when you register a service, you also say how long one object lives and who shares it. A wrong choice does not crash anything. It quietly shows one request's data to another.

**The everyday comparison:** a hotel. The **lift** is a singleton: one per building, shared by every guest, for the life of the hotel. Your **room key card** is scoped: valid for your stay, for you only.

A **paper cup** at the water cooler is transient: a new one each time. A captive dependency is like gluing one guest's key card inside the lift. Then every guest in the lift opens that guest's room.

Where this comparison fails: hotel key cards expire by themselves. The DI container only checks lifetimes when scope validation is on.

A lifetime is a promise about how long an object lives and who shares it. For example, `RetailerContext` promises: "I live for one request, and nobody else sees me."

| Lifetime | Created | Shared by | Disposed | ParcelPath examples |
|---|---|---|---|---|
| Singleton | First resolution | Every request, every thread | App shutdown | `RetailerRulesSnapshot`, `HybridCache`, Azure SDK clients, `IOptionsMonitor` |
| Scoped | Once per scope, one scope per HTTP request | Everything in that request | End of the request | `ParcelDbContext`, `RetailerContext`, `IOptionsSnapshot` |
| Transient | Every resolution | Nobody | End of the scope that created it | Small stateless helpers |

Neha tries it in their own words: "A singleton exists only once, so it's the safest one?" "Once also means shared," says Kavita. "Ask who else has it in their hands right now." So the rule follows from the promises: **a service may only depend on services that live at least as long as it does.**

Example: the registrations in `retailer-config-api` after the fix, checked against the rule.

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

These are the wrong directions:

- **Singleton holds scoped.** The scoped service is created once, in the root scope, and lives for ever. A `DbContext` then becomes shared, although it is not thread-safe, and it grows like a cache that never empties. Any per-request value stored on it is now shared by every request on every thread. One example is the retailer that a query filter reads. This is ParcelPath's incident.
- **Singleton holds transient.** Less dangerous, but the transient now lives for ever too. If it is `IDisposable` and comes from the root, the root container also keeps it until shutdown. That is a slow memory leak.
- **Scoped taken from the root provider.** `app.Services.GetRequiredService<ParcelDbContext>()` at start-up gives you a root-scoped context. Instead, create a scope with `app.Services.CreateScope()` and dispose of it. Use `CreateAsyncScope()` when services implement `IAsyncDisposable`.

Sometimes a singleton or a background service really needs scoped work. Then it creates a **scope for each unit of work** with `IServiceScopeFactory`. For EF Core, it can create a context for each unit of work from `IDbContextFactory<T>`. Use one scope per message or per timer tick, never one per process. [Ch 4](#net-efcore) covers context factories and pooling. [Q464](#sa-m10/h-q464-pooled-dbcontext-keeps-the-previous-tenant) shows a different way that `DbContext` pooling leaks one tenant's data.

> **Boundary check:** lifetimes control objects, not data. A correctly scoped service can copy a value into a static field and leak it. A singleton cache with the wrong key leaks just as badly. Lifetime rules are needed for isolation, but they are never enough on their own.

**Edge cases and exceptions:**

- **A singleton that holds a typed `HttpClient`** keeps one handler for ever. So it stops noticing DNS changes. Inject `IHttpClientFactory` into singletons, or register the class that uses the client as transient or scoped.
- **`IDisposable` transients taken from the root** are kept by the root until shutdown. It is a slow leak that looks like a memory problem, not a DI problem.
- **A scope per message, not per process.** A background consumer that creates one scope at start-up and reuses it has built the captive dependency by hand. No container will warn it.

### Captive dependencies and the root scope

Why does a singleton get the root scope's object? Because singletons are stored at the root. When the container first builds a singleton, it also builds its dependencies from the root scope. It does not matter which request caused it. The request scope exists, but the singleton never sees it.

That is why every request on a replica shared one `ParcelDbContext`. It is also why the leak needed two cache misses for different retailers on the same replica at the same moment. A worse version is possible.

Suppose the context had read the retailer **once, in its constructor**. Then the first request to reach the singleton after start-up would fix the retailer for the life of the replica. The first caller would win, for everyone, all day.

There is a quieter version without a `DbContext`. `IHttpContextAccessor` is a singleton that reads the current request through an `AsyncLocal` (a value that follows one async call chain). Reading it **when you need it** is correct for each request.

Reading it **in a constructor** and storing the value is only correct while the object is scoped. Change the lifetime later, and the stored value is wrong. For this kind of reason, Microsoft's DI guidance says to avoid static access to `HttpContext`.

ParcelPath's fixed `RetailerContext` does not read `HttpContext` at all. Middleware sets it from the checked token, once per request.

Example: one cold replica at 09:58 on Wednesday (timings illustrative):

1. **09:58:02.110:** the first request after start-up needs `RetailerRulesCache`. The container builds the singleton. For its constructor, it builds a `ParcelDbContext` from the root scope. That context will live until the replica stops.
2. **09:58:02.140:** a cache miss for R-HOME sets `CurrentRetailerId = "R-HOME"` on the shared context.
3. **09:58:02.142:** a cache miss for R-SPORT, on another thread, sets `"R-SPORT"` on the same context.
4. **09:58:02.145:** R-HOME's query is built and reads the filter value: `"R-SPORT"`.
5. **For the next 10 minutes:** R-HOME's cache entry holds R-SPORT's logo and returns address.

Three milliseconds of overlap caused ten minutes of wrong branding. Deepak looks at the times for a while. "My tests send one request, wait for the answer, and send the next. They could run for a year and never see this." That is why the bug stayed hidden for two months.

> **Mini-challenge:** `ValidateScopes` and `ValidateOnBuild` are both on. Which of these does the host reject at `Build()`, which fail later, and which are fine?
>
> 1. `AddSingleton<RetailerRulesSnapshot>()`, no constructor parameters.
> 2. `AddSingleton<IRetailerRegistry, CachedRetailerRegistry>()`, where the constructor takes `IOptionsSnapshot<RegistryOptions>`.
> 3. `AddSingleton<IRetailerRegistry>(sp => new CachedRetailerRegistry(sp.GetRequiredService<ParcelDbContext>()))`.
> 4. A scoped `RetailerContext` taken as an `InvokeAsync` parameter by conventional middleware.
>
> <details><summary>Answer</summary>
>
> 1 is fine. 2 is rejected at `Build()`: `IOptionsSnapshot<T>` is scoped, so the validator can see the captive dependency. 3 passes `Build()`, because the dependency is hidden inside a lambda (inline function). It throws on first use, when the lambda asks the root provider for a scoped `ParcelDbContext`. That happens on the first request that needs the registry, not at deployment. That is why the container test creates everything in CI. 4 is fine: `InvokeAsync` parameters are created per request.
>
> </details>

### Scope validation: what it checks and when it runs

**In plain English:** scope validation means the container checks your lifetime promises for you. It can check when the app is built (`ValidateOnBuild`) or when a service is requested (`ValidateScopes`).

**The everyday comparison:** a smoke alarm that only works in the show home. Every real house on the street has one on the ceiling, and none of them will ever beep. ParcelPath's houses were named `Local`, `Testing`, `Staging` and `Production`.

Scope validation has two switches on `ServiceProviderOptions`:

- **`ValidateScopes`** throws when a scoped service is taken from the root provider, and when a scoped service is injected into a singleton.
- **`ValidateOnBuild`** checks, at `Build()`, that every registered service can be created. Together with `ValidateScopes`, it reports captive dependencies before the app takes traffic.

By default, both are on **only in `Development`**. Turn them on everywhere:

```csharp
builder.Host.UseDefaultServiceProvider(o =>
{
    o.ValidateScopes = true;
    o.ValidateOnBuild = true;
});
```

With this on, the October change would never have reached review. The service would have refused to start on the developer's laptop, with an error like this: `Cannot consume scoped service 'ParcelDbContext' from singleton 'RetailerRulesCache'.`

What it does not catch:

- **Factory registrations.** `AddSingleton(sp => new X(sp.GetRequiredService<Y>()))` hides the dependency inside a lambda, so `ValidateOnBuild` cannot see it. `ValidateScopes` still throws while the app runs, when the lambda takes a scoped service from the root provider. But that only happens if that code runs.
- **Asking for services through `IHttpContextAccessor`.** If you store `HttpContext.RequestServices.GetRequiredService<T>()` in a field, validation never sees it.
- **Open generics** (types like `Repository<T>`). They are checked only when a specific type is first requested.
- **Copied values, not services**, such as a retailer ID copied into a singleton's field.

So scope validation is needed, but not enough. ParcelPath adds a CI test that builds the host and creates every registered service type inside a scope. It also adds the two-retailer isolation test. That test would have caught the leak, whatever its cause.

> **Boundary check:** scope validation checks the container's map of dependencies and nothing else. It cannot see copied values, direct service lookups or factory lambdas until they run. It says nothing about whether two tenants' data can mix. A clean `Build()` means "no obvious lifetime mistakes", not "isolated".

> **Mini-challenge:** a `BackgroundService` reads messages from a Service Bus queue. It takes `ParcelDbContext` in its constructor. With `ValidateScopes` on, what happens, and what is the fix?

<details><summary>Answer</summary>

Hosted services are singletons. So the host refuses to start, because the container rejects a scoped service injected into a singleton. Inject `IServiceScopeFactory` (or `IDbContextFactory<ParcelDbContext>`) instead. Create one scope or one context for each message, and dispose of it when the message is done. The encyclopedia's version is [Q449](#sa-m09/h-q449-captive-scoped-tariff-rules-in-a-hosted-service).

</details>

### Keyed services

**In plain English:** keyed services let you register several versions of the same interface under different labels. You then ask for one by its label.

**The everyday comparison:** a print room with one tray for thermal labels and one for paper, each with a name on the front. The job says which tray. Where this comparison fails: a print room worker would understand a job marked "Thermal" when the tray says "thermal". The container will not. String keys are compared exactly.

Sometimes one interface has several implementations, and each caller needs a certain one. Before .NET 8, you wrote a factory or a dictionary. Since .NET 8, **keyed services** are built in:

- Register with `AddKeyedSingleton<TService, TImpl>(key)`, `AddKeyedScoped` or `AddKeyedTransient`. The key can be any object that can be compared properly, not only a string.
- Ask for it with `[FromKeyedServices(key)]` on a constructor parameter, a minimal API handler parameter, a SignalR hub method, or middleware's constructor or `InvokeAsync`. Or call `GetRequiredKeyedService<T>(key)`.
- `KeyedService.AnyKey` registers a fallback for keys that have no registration of their own.

ParcelPath uses keyed services to draw labels in the label-printing Functions app. `"zpl"` is for thermal printers, and `"pdf"` is for retailers who print on paper. The key arrives with each label job. So the code calls `GetRequiredKeyedService<ILabelRenderer>(job.Format)` inside the job's scope.

Two cautions:

- **Lifetimes apply to each key.** A keyed singleton that takes a scoped dependency is captive, just like one without a key.
- **.NET 10 behaviour change.** Calling `GetKeyedService()` (singular) with `KeyedService.AnyKey` now throws `InvalidOperationException`, because `AnyKey` should not return one single service. `GetKeyedServices(AnyKey)` returns only the services registered with a specific key. During the upgrade, check any code that relied on the old behaviour.

**Edge cases and exceptions:**

- **An unknown key throws.** A label job with format `"epl"` makes `GetRequiredKeyedService` throw, and the job fails. Check the format when the job is accepted. Or register a fallback on purpose with `KeyedService.AnyKey` that fails with a clear message.
- **String keys are case-sensitive.** `"ZPL"` and `"zpl"` are different keys. Make all keys the same form where they enter the system, or use an enum (a fixed list of values).

### The options pattern and validation on start

**In plain English:** the options pattern turns loose setting strings into typed classes. Validation on start checks those classes before the app takes any traffic.

**The everyday comparison:** a pilot's checklist before take-off. You check the fuel on the ground, not over the ocean. Where this comparison fails: settings can change during the flight. Values that reload after start-up are checked again when they reload, not before take-off.

Settings arrive as strings from JSON files, environment variables and Azure App Configuration. The **options pattern** copies one section into a class. Code then asks for `IOptions<RetailerRulesOptions>` and does not read `"RetailerRules:RefreshInterval"` itself.

There are three interfaces, with three lifetimes:

| Interface | Lifetime | Reloads? | Use it for |
|---|---|---|---|
| `IOptions<T>` | Singleton | No, read once | Settings that never change while running |
| `IOptionsSnapshot<T>` | Scoped | Yes, recomputed per request | Per-request consistency; never inject into a singleton |
| `IOptionsMonitor<T>` | Singleton | Yes, with change notifications | Singletons that need current values |

`IOptionsSnapshot<T>` is scoped. So injecting it into a singleton is another captive dependency, and scope validation catches it. It also repeats the whole copy-and-check process in every request. Microsoft's docs say this has a real cost for complex options. On busy paths, choose `IOptionsMonitor<T>`.

**Validate on start.** By default, options are checked the first time someone reads `.Value`. That might be the first request after a deployment, or a rare code path at 2 a.m. Add `.ValidateOnStart()` (or use `AddOptionsWithValidateOnStart<T>()`). The host then refuses to start with bad settings. On Container Apps, a revision (version) that will not start never passes its probes, so it gets no traffic. The bad setting fails the deployment, not the customer.

```csharp
builder.Services.AddOptionsWithValidateOnStart<TrackingOptions>()
    .BindConfiguration(TrackingOptions.Section)
    .ValidateDataAnnotations();
```

`ValidateDataAnnotations` uses reflection (reading type details while the app runs). For Native AOT and faster start-up, use the **source generator for options validation**, which writes the checks at build time. Mark a `partial` class that implements `IValidateOptions<T>` with `[OptionsValidator]` and register it. `[ValidateObjectMembers]` and `[ValidateEnumeratedItems]` also check nested objects and collections. Plain DataAnnotations do not do that.

**Edge cases and exceptions:**

- **Reloaded values can still fail while running.** Take `IOptionsMonitor<T>` with a reloading source such as Azure App Configuration. A bad value sent after start-up is checked when it is read, and the read throws `OptionsValidationException` in the middle of a request. Protect reloadable settings with the same checks and an alert. Release setting changes as carefully as code.
- **Nested objects are not checked by default.** `[Required]` on a property of a nested class is ignored unless you check into it. Use `[ValidateObjectMembers]` with the source generator, or your own validator.
- **A missing section gives default values.** If `RetailerRules` is missing, binding still succeeds, with every property at its default. A refresh `TimeSpan` of zero then means a loop that never pauses. Add `[Range]` to any property where the default is dangerous.

> **Boundary check:** validation on start proves the settings are well formed when the process starts. It cannot prove that a connection string points at the right database. It cannot prove a key will still work tomorrow. Readiness checks and alerts cover those.

### One unhandled error in a background worker

A `BackgroundService` runs beside your endpoints, **inside the same process**. It feels like a separate job, but it shares the fate of the app.

Think of one fuse box for the whole house. A fault in the garage can put the kitchen in the dark.

Since .NET 6, if an exception escapes `ExecuteAsync`, the host logs it and then **stops**, by default. This is on purpose. Before, the worker died quietly and the app looked healthy while the work was never done.

So handle errors **inside the loop**, one item at a time. Don't skip every `OperationCanceledException`, because a timeout can throw one too. Check the stop token instead.

```csharp
protected override async Task ExecuteAsync(CancellationToken stop)
{
    using var timer = new PeriodicTimer(TimeSpan.FromMinutes(5));
    while (await timer.WaitForNextTickAsync(stop))
    {
        foreach (var id in await _store.ExpiredDraftIdsAsync(stop))
        {
            try { await _store.RemoveDraftAsync(id, stop); }
            catch (Exception ex) when (!stop.IsCancellationRequested)
            {
                _log.LogError(ex, "Could not remove draft {DraftId}", id);
            }
        }
    }
}
```

This example also needs care around the list call, because a database error there escapes too.

For one bad item that fails every time, count the failures. After a few tries, mark it and skip it, and raise an alert.

You can set `BackgroundServiceExceptionBehavior.Ignore`, but then you're back to silent death. If you use it, watch a "last successful run" time.

If the job is heavy or risky, run it as a separate worker or a scheduled job. Then a crash can't take the API down.

### ProblemDetails and exception handling

**In plain English:** ProblemDetails is a standard JSON shape for errors. Every caller can read every failure the same way, and can quote one reference to support.

**The everyday comparison:** a standard complaint form with a reference number. Whatever went wrong, the customer gets the same form, and support finds the case by the number. Where this comparison fails: a complaint form asks for lots of detail.

A problem response must not give it. What you leave out (stack traces, SQL) matters as much as what you put in.

Every error from every ParcelPath API should look the same to a retailer's developer. It is an `application/problem+json` body with `type`, `title`, `status`, `detail` and `instance`, plus a `traceId` to quote to support. That is **ProblemDetails**, from RFC 9457 (which replaced RFC 7807).

The parts:

- **`builder.Services.AddProblemDetails()`** registers `IProblemDetailsService`. `CustomizeProblemDetails` adds the trace ID, and anything else you want on every problem.
- **`app.UseExceptionHandler()`** turns unhandled exceptions into a 500 problem response. With no path argument, it relies on the problem details service.
- **`app.UseStatusCodePages()`** also gives a problem body to empty 4xx and 5xx responses, such as a plain 404 or 401.
- **`IExceptionHandler`** (since .NET 8) is registered with `AddExceptionHandler<T>()`. It lets you turn known exceptions into specific problems, such as a timeout into 504 or a concurrency conflict into 409. Handlers run in the order registered, until one returns `true`.

> **Watch out!** In **.NET 10**, when an `IExceptionHandler` returns `true` from `TryHandleAsync`, the exception handler middleware **no longer writes its own exception logs and telemetry**. If your handler does not log, handled exceptions disappear from your logs after the upgrade. Either log in the handler, or set `ExceptionHandlerOptions.SuppressDiagnosticsCallback` to return `false` to get the old behaviour back.

Never put `exception.Message` or a stack trace in `detail` outside `Development`. Exception messages contain SQL, file paths and sometimes data. For example, one failed query can tell a stranger the names of your tables. The security view is [Security misconfiguration and mishandled exceptions](#sec-owasp-web-api/h-10-security-misconfiguration-and-mishandled-exceptions).

Notice what happened to the warning signs in ParcelPath's incident. The `DbContext` concurrency exception was caught, logged at Warning and then ignored. A concurrency exception on a `DbContext` is never noise. ParcelPath's handler now turns it into a 500 problem and logs it at Error. An alert fires every time it happens.

Example: the response a retailer's developer gets for the invalid returns address in the validation section (shape illustrative):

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

Divya likes the last field best. "No more emails that only say 'it doesn't work'." With the `traceId`, support finds the whole request in Azure Monitor within seconds.

**Edge cases and exceptions:**

- **Handler order matters.** `IExceptionHandler`s run in the order registered until one returns `true`. Register specific handlers before general ones. If not, a catch-all takes the concurrency exception before `DbConcurrencyExceptionHandler` sees it.
- **Status code pages turn empty 4xx and 5xx responses into problems**, including a plain 404 for a route that does not exist. That is what you want for an API. An app used in a browser may want HTML instead.
- **A 500 problem is still a 500.** A tidy error body does not mean the business problem is handled. Count these, and alert on the ones that mean shared state or a data risk.

### The built-in rate limiter

**In plain English:** the rate limiter checks, for each request, whether this caller has used up their share for now. If so, it sends a rejection and does not run the endpoint.

**The everyday comparison:** a door guard with a counter at each door of a club. Each guard counts only their own door. So a club with 30 doors lets in up to 30 times what one door allows. Where this comparison fails: guards can look at each other's queues. Replicas share nothing at all.

`Microsoft.AspNetCore.RateLimiting` (since .NET 7) gives you four algorithms (methods of counting): **fixed window**, **sliding window**, **token bucket** and **concurrency**. The first three limit requests per time period. Concurrency limits how many requests run **at the same time**, whatever the time. [Part A: Rate limiting](#sd-resilience/h-part-a-rate-limiting) explains the algorithms. These points are specific to ASP.NET Core:

- **Policies**: a global limiter (`options.GlobalLimiter`) applies to every request. Named policies apply where you attach them with `RequireRateLimiting` or `[EnableRateLimiting]`. `[DisableRateLimiting]` turns both off for one endpoint.
- **Partitions** (separate counters): `RateLimitPartition.GetTokenBucketLimiter(key, ...)` gives each key its own bucket. Each new key creates and stores a limiter. So if the caller controls the key, they can fill your memory. Partition only on values that are **limited in number and verified**.
- **Rejections**: the default `RejectionStatusCode` is **503**. That tells clients and gateways your service is down. Set **429**. Add a `Retry-After` header in `OnRejected` from the lease's `RetryAfter` metadata.
- **Per instance**: each replica keeps its own counters in memory. A limit of 100 a minute across three replicas is up to 300 a minute. When Container Apps adds `tracking-api` replicas for peak, the real limit grows too.

"So when I promise a retailer 100 calls a minute, who counts them?" asks Divya. Not the replicas: each one knows only its own calls. That decides ParcelPath's design. **Contract quotas per retailer are enforced at the gateway**, where one counter sees all traffic. The limiter inside the app is a **safety valve for each replica**.

It is a token bucket per retailer, sized so one retailer's out-of-control script cannot take over a whole replica. It also limits how many calls run at once on the costly history endpoint. The three layers are in [Where to limit: three layers](#sd-resilience/h-where-to-limit-three-layers).

```text
peak lookups      9,000,000 / hour  = 2,500 / s
replicas at peak  30 (the maximum)
average per replica           =   ~83 / s
largest retailer share        =   30 %
largest retailer per replica  =   ~25 / s
in-app bucket per retailer    =    75 / s  (3x headroom)
```

The bucket is three times the expected share. So normal bursts get through. A broken client that loops hundreds of times a second gets 429 on every replica.

The policy in implementation section 1 does exactly this. It refills 75 tokens a second per retailer, with a bucket of 150, so a two-second burst gets through.

**Edge cases and exceptions:**

- **`QueueLimit = 0` means "reject now".** That is right for an API whose callers retry using `Retry-After`. A queue would hold requests, and use memory, for callers who may already have given up.
- **Adding replicas raises the limit.** At 4 replicas the per-retailer valve allows 4 × 75 a second. At 30, it allows 30 × 75. The valve protects replicas, never the contract.
- **Clients that ignore `Retry-After` keep getting 429s.** This costs you little, because rejecting is cheap. Watch the rejection metric per retailer. Talk to the owner of any script that always sits at the limit.

> **Boundary check:** the in-app limiter protects one replica from one noisy retailer. It is not a quota system. It is not a DDoS (flood attack) defence. It does not guarantee fairness across replicas. Those jobs belong to the gateway and the edge.

### OpenAPI document generation in .NET 9 and 10

Since **.NET 9**, ASP.NET Core creates OpenAPI documents (a description of your API) by itself, with the `Microsoft.AspNetCore.OpenApi` package. The .NET 9 templates removed Swashbuckle.

- `builder.Services.AddOpenApi()` and `app.MapOpenApi()` serve the document at `/openapi/v1.json`. Pass a name to `AddOpenApi("internal")` for more documents.
- In **.NET 10**, the default is **OpenAPI 3.1** with JSON Schema draft 2020-12. Set `OpenApiVersion` to get 3.0 if another tool cannot read 3.1 yet. (.NET 11, released in November 2026 as an STS, short-term support, release, moves the default to 3.2.)
- **YAML** is served by mapping a route ending `.yaml`: `app.MapOpenApi("/openapi/{documentName}.yaml")`.
- **XML doc comments** appear in the document when `GenerateDocumentationFile` is on, for handlers written as methods, not lambdas.
- **Transformers** (for the document, operation and schema) change the output: add security schemes, servers or examples.
- **Build-time generation**: add `Microsoft.Extensions.ApiDescription.Server`, and the document is written during `dotnet build`. ParcelPath commits it and compares it in every pull request. So a breaking contract change shows up in review. The build runs your `Program.cs` against a fake server. So protect start-up code that reaches real resources.
- **No web page (UI) is included.** Add Swagger UI or Scalar yourself if you want one.
- **`WithOpenApi()` is deprecated (being removed) in .NET 10.** Use the built-in metadata methods and transformers instead.
- It works with trimming and Native AOT.

By default, the document endpoint needs no authorisation. ParcelPath maps it in `Development` only. It publishes the build-time document to the retailer developer portal, and does not expose it from production.

**Edge cases and exceptions:**

- **Build-time generation runs your start-up code.** A `Program.cs` may read a Key Vault secret or open a database at start-up. Then the build fails on an agent without access. Keep network calls out of start-up, or skip them while the document is generated.
- **Lambdas lose their XML comments.** Handlers written as lambdas appear in the document without summaries. That is one reason implementation section 4 uses static methods.

> **Boundary check:** the generated document describes what the code declares, not what it does. If a handler returns a status code it never declared, the document will not show it. `TypedResults` unions keep the two matching.

### Health checks

**In plain English:** health checks let the platform ask your app three yes-or-no questions. Then it acts on the answers: restart it, send it traffic, or wait.

**The everyday comparison:** a hospital ward. Liveness is checking that a nurse has a pulse. Readiness is asking "are you fit to work today?" A nurse with a cold has a pulse but should not be on the ward.

You do not try to revive them. You send them home. Where this comparison fails: on a ward, one sick nurse does not make every nurse sick.

If every replica's readiness checks the same database, one short database problem makes them all "unfit" at once.

Health checks answer the platform's questions, so design them around those questions:

- **Liveness**: "is this process stuck?" If it fails, the platform restarts the container. It must **not** check other services. Say Azure SQL Database has a bad minute and liveness checks it. Then every replica restarts at once, and a short problem becomes an outage. See [Why a liveness probe that checks the database kills the whole cluster](#k8s-pod-lifecycle/h-why-a-liveness-probe-that-checks-the-database-kills-the-whole-cluster).
- **Readiness**: "should this replica get traffic now?" It can check important dependencies, cheaply and with short timeouts.
- **Startup**: "has it finished starting?" It delays the other probes while the app warms up. For example, `retailer-config-api` first loads every retailer's rules, and nobody should restart it during that time.

In ASP.NET Core, `AddHealthChecks()` registers checks, each with tags. `MapHealthChecks(path, options)` exposes them, and a `Predicate` picks checks by tag. `AddDbContextCheck<T>()` runs a cheap query through the context. It comes from `Microsoft.Extensions.Diagnostics.HealthChecks.EntityFrameworkCore`. Health-check middleware ends the request when the path matches. Mark probe endpoints `AllowAnonymous()`. Leave them out of rate limiting and tracing.

**Edge cases and exceptions:**

- **Shared dependencies in readiness fail together.** Say Azure SQL Database has a bad minute and every replica's readiness checks it. Then every replica stops getting traffic at once, and callers get errors from the ingress. `retailer-config-api` serves from its snapshot (copy in memory). Once the snapshot is loaded, it can stay ready through a short SQL problem. Consider removing the SQL check from readiness after the first load.
- **Slow checks become failures.** A readiness check without its own short timeout can take longer than the probe's timeout when things slow down. Give each check a timeout shorter than the probe's.
- **Probes behind authentication fail with 401**, and the platform reads that as unhealthy. That is why the probes in implementation section 1 allow anonymous calls.

### Authentication with Microsoft.Identity.Web (recap)

Retailers call `tracking-api` and `retailer-config-api` with Entra ID access tokens from the client-credentials flow (an app signs in as itself). The API checks them with **Microsoft.Identity.Web** (4.19.0 at the time of writing, targeting .NET 8, 9 and 10).

It wraps the JWT bearer handler: `AddAuthentication().AddMicrosoftIdentityWebApi(configuration.GetSection("AzureAd"))`. Underneath, the handler gets signing keys from the metadata document. It refreshes them by itself: every 12 hours, and when it sees an unknown key ID, at most every 5 minutes. It checks issuer, audience, lifetime and signature.

"The token is valid. So we're done?" asks Neha. Sanjay says no: "It tells you who rings the bell. It doesn't tell you which door they may open." Two points follow from that:

- **Identity is only the first half.** A valid token says which client application is calling. ParcelPath's middleware, after authentication, maps the token's client ID claim to a retailer in its own list. It never takes the retailer from a header or the request body.
- **Authorisation policies are metadata.** `RequireAuthorization("retailer")` on the group requires the app role. The fallback policy covers anything left unmarked.

> 🔗 **Deep dive:** the parts of a token and how to check them are in [Tokens under the hood](#sec-tokens). The client-credentials flow is in [Client credentials: when there's no user](#sec-oauth-flows/h-client-credentials-when-there-s-no-user). Checking the issuer in multi-tenant apps is in [Single-tenant vs multi-tenant, and why tid matters](#sec-entra-authz/h-single-tenant-vs-multi-tenant-and-why-tid-matters). Managed identity for the API's own outgoing calls is in [Ch 6](#net-azure-sdk-identity).

## Boundaries, trade-offs and anti-patterns

Every tool in this chapter has a place where it hurts. For example, a singleton cache is fast, until it holds something that belongs to one request.

### When to use it

Neha wants one rule that fits on a sticky note. "Ask what the object remembers," says Kavita. "If it remembers one caller, it's scoped."

- **Minimal APIs with route groups** for every new HTTP service, especially if you may use Native AOT.
- **Controllers** where existing code already depends on MVC filters, conventions or custom model binding.
- **Scoped** for anything that holds data for one request: `DbContext`, tenant or retailer context, unit of work.
- **Singleton** for data that never changes, thread-safe clients (Azure SDK clients, `HttpClient` through the factory) and caches built for many threads.
- **Keyed services** when you know the choice at registration time, or it arrives as a key from a fixed set.
- **`ValidateOnStart`** for every options class, and **scope validation** in every environment.
- **The in-app rate limiter** as a safety valve on each replica, and the gateway for contract quotas.
- **Build-time OpenAPI** as a contract file that people review.

### When NOT to use it

"But it's such a small class," a developer protests at the first point. "Small outside," says Manoj. "Look at what its constructor asks for."

- **Do not make a class a singleton to save memory** before you read every constructor parameter, and their parameters too. Instead, move the part that never changes into its own class.
- **Do not read `HttpContext` in a constructor.** Read it on each call. Better, let middleware fill a scoped context.
- **Do not inject scoped services into conventional middleware constructors.** Use `InvokeAsync` parameters or `IMiddleware`.
- **Do not count rate limits by a header**, a query string or an unverified client IP that the caller controls.
- **Do not cache authenticated responses** without a separate copy per tenant, and test that this works.
- **Do not put dependency checks in liveness.**
- **Do not expose the OpenAPI document or the developer exception page** from production.
- **Do not hide `DbContext` concurrency exceptions.** They mean something is shared.

### Hard boundaries and costs

"What does all this cost us?" asks Vikram. Very little time, and a few surprises: many of these points are defaults that you don't expect.

- **Scope validation is on only in Development by default.** If your environments have other names, you have no lifetime checks unless you turn them on.
- **`ValidateOnBuild` adds start-up time** that grows with the number of registrations. Measure it. For ParcelPath's largest service it was well under a second (illustrative). That is cheap compared with a two-hour leak.
- **Validation cannot see inside factory lambdas** or direct service lookups.
- **Rate-limit counters are per instance.** The real limit is the set limit multiplied by the number of replicas.
- **The default rate-limit rejection is 503**, not 429.
- **Output caching skips authenticated requests by default.**
- **.NET 10 minimal API validation covers query, headers and body**, not route values. It only covers types the generator can see in the calling assembly.
- **.NET 10 stops exception-handler logging and telemetry** when an `IExceptionHandler` handles the exception.
- **.NET 10 marks `WebHostBuilder`, `IWebHost`, `WebHost` and `IActionContextAccessor` obsolete**, and deprecates `WithOpenApi()`.
- **In .NET 10, all of `BackgroundService.ExecuteAsync` runs in the background.** Start-up work that must finish first belongs in `StartAsync`.

> **How to choose:** use scoped for anything that holds state. Use singleton only for objects that never change or are clearly thread-safe. Turn on `ValidateScopes` and `ValidateOnBuild` everywhere. Prove tenant isolation with a two-tenant test, and do not rely on review. Order the pipeline as: exceptions, HSTS, forwarded headers, routing, authentication, authorisation, tenant resolution, rate limiting, output caching, endpoints. Validate options on start. Return ProblemDetails for every error. Rate-limit by verified identity. Treat the OpenAPI document as a contract that people review.

> **Mini-challenge:** In January, the retailer-integrations squad wants output caching on `GET /v1/retailers/me/rules` to save CPU. Their draft policy caches for 60 seconds and keeps one copy per route only. The response already comes from a copy held in memory. Do you approve, change or decline?
>
> <details><summary>Answer</summary>
>
> Decline it as written. One copy per route means every retailer shares one cache entry for `/v1/retailers/me/rules`. That is Wednesday's leak again in a different component. Then ask if caching helps at all. The handler already reads a frozen (read-only) dictionary, so the saving is tiny. If the squad still wants it, the policy must keep a separate copy per verified retailer. It must come after authentication and authorisation. It needs a two-retailer test that proves this works.
>
> </details>

## Templates, checklists and tests

Copy these into your own project. Start with the first one: it's only six questions.

### Template 1: the lifetime decision table

Use this in design reviews and pull requests that add or change a registration. For example, try it with the old `RetailerRulesCache`. The second question already says scoped, or a factory.

| Question | If yes | If no |
|---|---|---|
| Does it hold data for one request or one tenant? | Scoped | Next question |
| Does it wrap a `DbContext`, unit of work or transaction? | Scoped, or a factory per unit of work | Next question |
| Does it never change after it is built, or is it clearly thread-safe? | Singleton | Scoped or transient |
| Does any constructor parameter, at any depth, live for a shorter time? | Not a singleton | Singleton is allowed |
| Does it read `HttpContext`, claims or headers in its constructor? | Scoped only, and better to change the code | Fine |
| Is it disposable and short-lived? | Scoped, or transient taken from a scope | Fine |

### Template 2: the pipeline order contract

Every ParcelPath API's `Program.cs` follows this order. The hosting extensions in `ParcelPath.Common` provide `app.UseParcelPathPipeline()`. It applies steps 1 to 9 in this order, so services cannot get it wrong.

| Step | Call | Why here |
|---|---|---|
| 1 | `UseExceptionHandler()`, `UseStatusCodePages()` | Surrounds everything; every error becomes a problem |
| 2 | `UseHsts()` outside Development | Response header for browsers |
| 3 | `UseForwardedHeaders()` | Before anything reads scheme or client IP |
| 4 | `UseRouting()` | Endpoint and its metadata known from here on |
| 5 | `UseAuthentication()` | Sets `HttpContext.User` |
| 6 | `UseAuthorization()` | Uses endpoint policies and the fallback policy |
| 7 | `UseMiddleware<RetailerResolutionMiddleware>()` | Verified client to retailer, once per request |
| 8 | `UseRateLimiter()` | After routing for endpoint policies; after identity for counters |
| 9 | `UseOutputCache()` | After routing, CORS and auth, as required |
| 10 | `Map...` endpoints and health checks | Ends the request |

### Template 3: the DI change review checklist

Paste this into the pull request template for any change to a `Program.cs` or a `ServiceCollection` extension. The first box is the one that nobody had in October:

- [ ] For every lifetime made **longer** (transient to scoped, scoped to singleton), list every constructor dependency and its lifetime, and theirs too.
- [ ] No singleton or hosted service takes a `DbContext`, `RetailerContext`, `IOptionsSnapshot` or any other scoped service.
- [ ] No constructor reads `IHttpContextAccessor.HttpContext`.
- [ ] No new factory lambda takes scoped services from the root.
- [ ] Conventional middleware takes scoped services in `InvokeAsync`, not its constructor.
- [ ] The container test and the two-retailer isolation test (requests at the same time) pass.
- [ ] Any new options class has `ValidateOnStart`.

### Template 4: the two-retailer isolation test

This test would have caught the incident, whatever its cause. It runs in Deepak's integration tests against a real SQL Server in a container. ([Ch 10](#net-testing) covers Testcontainers and `WebApplicationFactory`.) What matters is the shape of the traffic. There are two retailers and many requests at once. They start with an empty cache, and repeat on new hosts.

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

*Shape only — `Repeat` stands for whatever repeat feature your test framework has. xUnit v3 and MSTest are different; see [Ch 10](#net-testing).* A race like this fails some runs, not all. So repeat the test. Treat a single failure as a real one, never as a flaky (random) test.

Run it with the factory's environment set to `Production`, not `Development`. Then it uses the same container options as production.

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

*Shape only — check the current docs for the cleanest way to get the `IServiceCollection` in your test factory.*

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

Here is the fixed service in code. If you have only five minutes, read sections 2 and 3, the context and the cache.

> [!WARNING]
> Scope validation is on only in Development by default. Turn it on in every environment.

### 1. Program.cs for retailer-config-api

Every ParcelPath API now starts from the same template in `ParcelPath.Common`. Here it is, written out in full for `retailer-config-api`.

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

The readiness check on the snapshot means a new replica takes no traffic until its first load is done. So it never serves from an empty cache. Output caching is left out until the per-retailer policy in [Ch 5](#net-http-resilience) is tested.

When you add it, put `UseOutputCache()` after `UseRateLimiter()`. Set `ForwardedHeadersOptions` with the known proxy ranges for your ingress. (Shape only — check the current docs, as .NET 10 marks `KnownNetworks` obsolete in favour of a new property.)

### 2. The retailer context, fail closed

In the old design, the retailer for the query filter was a property on the `DbContext` that any code could set. "And if nobody sets it?" asks Sanjay. Then the old code used whatever was there before. The new code must stop instead.

`RetailerContext` is a simple scoped holder. Middleware sets it once, from the checked token. Reading it before it is set throws an error.

Setting it twice also throws. So code that skips the lookup, or tries to change retailer during a request, fails loudly and never uses another retailer.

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

The `DbContext` receives the holder and has no retailer that can be set. The filter reads a member of the context. So EF Core works it out again for each query, from that context's own holder:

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

*Shape only — check [Ch 4](#net-efcore) for named query filters in EF Core 10. Also check database row-level security there (the database also blocks other rows), as a second layer of defence.*

### 3. The cache, rebuilt

We keep the high hit rate that started all this, without sharing a context. The singleton holds only **data that never changes**: one frozen dictionary of every retailer's rules. A new one replaces it in a single step.

A background service refreshes it and creates a **new scope for every refresh**. Requests never touch EF Core at all. This is the same shape as the encyclopedia's fix in [Q463](#sa-m10/h-q463-singleton-rules-cache-captures-a-dbcontext).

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

Why this is safe:

- `RetailerRulesSnapshot` depends on nothing, so it is a legal singleton.
- The refresher is a singleton too. It holds only `IServiceScopeFactory`, which is also a singleton. It creates and disposes of a scope each time.
- The request code looks up rules **by the verified retailer key**. So there is no shared "current retailer" that can change.

The cost is old data for a short time. A retailer's new logo appears within one refresh interval (60 seconds, illustrative). Divya agreed this is fine for branding.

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

There is no retailer ID in the route, the query or the body. The retailer is always the caller, taken from `RetailerContext`. So one retailer cannot even ask for another's rules.

With `AddValidation()` registered, an empty `Town` or a wrong `Postcode` never reaches `SetReturnsAddress`. The caller gets a 400 problem that lists each field. The handlers are methods, not lambdas, so their XML comments appear in the OpenAPI document.

The response ownership filter is the last line of defence, from action 6. `RetailerRulesView`, like every response type with retailer data, implements `IRetailerOwned`:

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

Endpoint filters are created for each call using the request's services. So scoped dependencies like `RetailerContext` are safe here. (Shape only — check the current docs for how filters are created, and how to open up `Results<...>` unions, which implement `INestedHttpResult`.)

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

Matching on the message text is fragile. It is here because EF Core throws a plain `InvalidOperationException` for this case. Add an alert on the log event.

### 6. Health probes and environment on Azure Container Apps

The container app sets the environment name clearly and connects the probes to the two separate endpoints. *Shape only — check the current Container Apps Bicep reference for property names and the current API version.*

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

Infrastructure as code (IaC) is covered in the Azure Infrastructure track's [IaC chapter](#az-iac). The choice between Container Apps and AKS is in [AKS vs Azure Container Apps](#k8s-aks-vs-aca).

### 7. The pipeline gate

Manoj adds one stage to every service's Azure DevOps pipeline. It builds, then runs the container test and the isolation test with `ASPNETCORE_ENVIRONMENT=Production`. A captive dependency now fails the pull request. The pipeline details are in [Ch 9](#net-azure-devops).

```yaml
- script: |
    dotnet test tests/RetailerConfigApi.IntegrationTests \
      --filter "Category=Container|Category=Isolation" \
      -e ASPNETCORE_ENVIRONMENT=Production
  displayName: Lifetime and retailer isolation gate
```

### Production checklist

- [ ] `ValidateScopes` and `ValidateOnBuild` are on in every environment through the hosting extensions in `ParcelPath.Common`.
- [ ] A container test creates every registered service in a scope, in CI, with the environment set to `Production`.
- [ ] A two-tenant isolation test runs in CI, with requests at the same time and empty caches.
- [ ] No singleton, hosted service or conventional middleware constructor takes a scoped service.
- [ ] No constructor reads `HttpContext`. Middleware sets tenant identity from verified claims, and it fails closed.
- [ ] The pipeline order matches Template 2, applied by one shared extension method.
- [ ] Every options class validates on start. Native AOT services use the options validation source generator.
- [ ] Every error is ProblemDetails with a trace ID. No exception text leaves the service outside Development.
- [ ] `IExceptionHandler`s log what they handle (the .NET 10 diagnostics change).
- [ ] `DbContext` concurrency exceptions alert at Error.
- [ ] The rate limiter returns 429 with `Retry-After` and counts by verified retailer. Contract quotas are at the gateway.
- [ ] Output caching of authenticated responses keeps a separate copy per tenant, with a test that proves it.
- [ ] Liveness checks no dependencies. Readiness checks the important ones with short timeouts. Probes skip auth, rate limits and tracing.
- [ ] The OpenAPI document is generated at build time, compared in PRs, and not served from production.
- [ ] A response-ownership filter (or similar) records a tenant-mismatch metric, with an alert on any value above zero.

## War stories

Four stories, and in every one the system looked healthy at first. Try to guess the cause before you reach the lesson.

> **War story:** *The cache that started working.* This is ParcelPath's own week one. A `RetailerRulesCache` had a zero hit rate because it was scoped. So a developer made it a singleton, and it worked: 99% hits. It also held on to a root-scoped `ParcelDbContext` that every request then shared. The retailer for the query filter was stored on it. Two months later, a scale-out near peak traffic created empty replicas. Two cache misses raced, and a retailer's tracking page showed another retailer's logo and returns address. The `DbContext` concurrency warnings had been in the logs all along. **Lesson:** turn on scope validation everywhere. Alert on any `DbContext` concurrency exception. Prove tenant isolation with tests that send requests together on an empty cache, and do not rely on review.

> **War story:** *The middleware with a memory.* A team wrote request-logging middleware that took a scoped `ICorrelationContext` in its constructor. Conventional middleware is built once. So every request logged the correlation ID (tracking number) of the very first request after start-up. Support spent a week chasing "duplicate" requests that were really thousands of different ones. **Lesson:** put scoped services in `InvokeAsync` parameters, or use `IMiddleware`. Scope validation catches this one at start-up.

> **War story:** *503 means down.* A public API added the built-in rate limiter with default settings. A partner's script went wrong, and the limiter correctly rejected it with the default 503. The partner's client read 503 as an outage and tried again at once. The gateway's health logic read the burst of 503s as an unhealthy backend and removed healthy instances. **Lesson:** set `RejectionStatusCode` to 429 and send `Retry-After`. A limit is not a failure. The client side of this is in [Telling callers they've been limited](#sd-resilience/h-telling-callers-they-ve-been-limited).

> **War story:** *The setting that waited for Saturday.* A service read a carrier's webhook signing key through `IOptions<T>.Value`, only inside the webhook handler. A settings change on Friday left the key empty. All health checks passed. The first webhook, at 03:00 on Saturday, threw `OptionsValidationException`, and it kept failing until Monday. **Lesson:** use `ValidateOnStart`, so the bad revision never takes traffic.

## Interview corner

Use this section to practise. Each question comes with a model answer, so try your own answer first.

**Q1. Explain the three DI lifetimes in ASP.NET Core and the rule that connects them.**

There is one instance of a singleton per process. There is one scoped instance per scope, which in ASP.NET Core means one per HTTP request. A transient is a new instance every time. The rule is that a service may only depend on services that live at least as long as it does.

A singleton that takes a scoped service captures it. The scoped object comes from the root scope and lives for ever. With a `DbContext`, that means a shared context that is not thread-safe, with a change tracker that keeps growing.

With tenant identity, it means one request's identity is used for another request's query. When a singleton or background service needs scoped work, it creates a scope or a context for each unit of work, with `IServiceScopeFactory` or `IDbContextFactory`.

**Q2. Scope validation exists. Why didn't it stop ParcelPath's leak, and what would you change?**

`ValidateScopes` and `ValidateOnBuild` are on by default only when the environment is `Development`. ParcelPath ran `Local` on laptops and `Testing` in tests, and deployed as `Staging` and `Production`. So the check never ran.

I would turn both on in every environment with `UseDefaultServiceProvider`. I would do it in the hosting extensions in `ParcelPath.Common`, so all 40 services get it at once, and accept a small start-up cost. Then I would cover what validation cannot see.

A CI test creates every registration inside a scope. Reading `HttpContext` in constructors is banned. An isolation test sends two tenants at the same time against empty caches.

The real risk in the incident was tenant data, not lifetimes.

**Q3. Walk me through your middleware order for a multi-tenant API, and justify two positions.**

The order is: exception handler and status code pages, HSTS, forwarded headers, routing, authentication, authorisation, tenant resolution, rate limiter, output cache, then endpoints.

The exception handler is outermost, because it can only catch what runs inside it. The rate limiter comes after routing, because per-endpoint policies need the matched endpoint's metadata, as Microsoft's docs require. It also comes after authentication, because I count by verified tenant.

A limiter before authentication can only count by something the caller typed, so an attacker can use up a rival's quota. Output caching comes after authentication and authorisation, again as the docs require. Its policy must keep a separate copy per tenant, which is why the default skips authenticated requests.

**Q4. Minimal APIs or controllers for a new service, and what changed in .NET 10?**

Minimal APIs for new services. They run on the same pipeline and support Native AOT through the request delegate generator. With route groups, endpoint filters and `TypedResults`, the code stays organised and describes itself.

.NET 10 closes the main gap. `AddValidation()` adds source-generated validation of query, headers and body, using DataAnnotations and `IValidatableObject`, and returns a 400 problem. .NET 10 also makes OpenAPI 3.1 the default version, adds YAML output and deprecates `WithOpenApi`.

And it stops exception-handler diagnostics when an `IExceptionHandler` handles the exception. I would not rewrite a large set of controllers only for speed. The gain is usually small compared with database and network time.

**Q5. How do you rate-limit a public API that runs on 30 autoscaling replicas?**

In two layers. Contract quotas per customer go at a gateway, where one counter sees all traffic. ASP.NET Core's limiter keeps counters in memory in each instance. So the real limit is the set limit times the number of replicas, and it changes as you scale.

Inside the app, I use the built-in limiter as a safety valve on each replica. It is a token bucket per verified customer identity, with a limited set of keys. I add a concurrency limiter on costly endpoints.

I set `RejectionStatusCode` to 429, not the default 503, and send `Retry-After` from the lease metadata. Health probes are left out of it.

**Q6. What do you put in liveness and readiness checks, and why?**

Liveness answers "is this process stuck?". So it checks nothing outside the process. If it checked the database, a short database problem would restart every replica at once.

Readiness answers "should this replica get traffic?". It checks important dependencies cheaply, with short timeouts. A failing replica stops getting traffic but is not killed.

A startup probe holds back the other probes while the app warms up. In ASP.NET Core, I tag the checks and map `/healthz/live` and `/healthz/ready` with predicates on the tags. I allow anonymous calls to them, and leave them out of rate limiting and tracing.

## Check your understanding

1. **ParcelPath's services run as `Local`, `Testing`, `Staging` and `Production`. In which of them does scope validation run by default?**

<details><summary>Answer</summary>

None. By default it runs only in `Development`. Turn on `ValidateScopes` and `ValidateOnBuild` yourself with `UseDefaultServiceProvider`.

</details>

2. **A singleton takes `IOptionsSnapshot<T>` in its constructor. What happens with validation on, and what should it take instead?**

<details><summary>Answer</summary>

`Build()` rejects it, because `IOptionsSnapshot<T>` is scoped. A singleton that needs current values should take `IOptionsMonitor<T>`.

</details>

3. **Conventional middleware needs the scoped `RetailerContext`. Where does it get it?**

<details><summary>Answer</summary>

As a parameter of `InvokeAsync`, which is filled per request, or by implementing `IMiddleware`. Never through the constructor, because conventional middleware is built once for the life of the app.

</details>

4. **The built-in rate limiter rejects a request. What status code does it send by default, and what should it send?**

<details><summary>Answer</summary>

By default 503, which callers and gateways read as "down". Set `RejectionStatusCode` to 429 and add `Retry-After` from the lease's metadata.

</details>

5. **After the .NET 10 upgrade, handled exceptions disappear from your logs. Why?**

<details><summary>Answer</summary>

In .NET 10, when an `IExceptionHandler` returns `true`, the exception handler middleware no longer writes its own diagnostics. Write the log inside the handler, or set `SuppressDiagnosticsCallback` to return `false`.

</details>

6. **Your liveness probe checks Azure SQL Database. What happens during a two-minute database failover?**

<details><summary>Answer</summary>

Every replica fails liveness, and the platform restarts them all at once. A database problem becomes an outage of your service. Liveness should check only the process. Dependencies belong in readiness, and even there, think about what happens when all replicas fail together.

</details>

## Key takeaways

1. **The host builds the container once, at `Build()`.** That is the cheapest moment to catch a lifetime bug.
2. **Middleware order changes behaviour.** Exceptions, HSTS, forwarded headers, routing, authentication, authorisation, tenant, rate limiting, output cache, endpoints.
3. **A service may only depend on services that live at least as long.** A singleton that holds a scoped `DbContext` shares it, and its tenant, with everyone.
4. **By default, scope validation is on only in Development.** Turn on `ValidateScopes` and `ValidateOnBuild` in every environment, and test what they cannot see.
5. **Never read `HttpContext` in a constructor.** Set tenant identity once, from verified claims, and fail closed.
6. Use **minimal APIs, route groups, endpoint filters and `TypedResults`** for new services. .NET 10 adds built-in validation with `AddValidation()`.
7. **Validate options on start**, so bad settings fail the deployment, not the 3 a.m. request.
8. **Use ProblemDetails for every error.** In .NET 10, log inside your `IExceptionHandler`.
9. **Return 429 when you rate-limit, count by verified identity, and remember limits are per replica.** Contract quotas belong at the gateway.
10. **OpenAPI is built in since .NET 9, and 3.1 is the default in .NET 10.** Generate it at build time and review it as a contract.

## Next steps

- [Ch 4 · EF Core 10 data access and performance](#net-efcore)
- [Ch 2 · Async, threads and memory](#net-async-memory)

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
- Microsoft Learn: [How to instantiate JsonSerializerOptions](https://learn.microsoft.com/en-us/dotnet/standard/serialization/system-text-json/configure-options)
- Microsoft Learn: [Upload files in ASP.NET Core](https://learn.microsoft.com/en-us/aspnet/core/mvc/models/file-uploads)
