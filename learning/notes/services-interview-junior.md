---
title: Interview bank · Junior and mid-level
track: Services
date: 2026-12-01
summary: Twenty fundamentals questions on service-based architecture and Azure, each with a short answer, a full SwiftBite-based answer, realistic interviewer follow-ups, what great candidates add, and red flags.
---

## In short

This is part 1 of the Architect's Interview Bank: **20 fundamentals questions (Q1–Q20)** for junior and mid-level roles. Every question has a 30-second answer, a full answer built on the SwiftBite story, the follow-ups interviewers actually ask, and the difference between a pass and a great answer. Part 2 covers [Senior (Q21–Q40)](#services-interview-senior) and part 3 covers [Principal and architect (Q41–Q60)](#services-interview-principal).

## How to use this bank

Here's a secret most candidates never hear: **interviewers don't score definitions.** Anyone can memorise "a circuit breaker stops calling a failing service". What gets you hired is showing you understand *why it exists, what it costs, and what breaks when it goes wrong*.

When I sit on the interviewer side of the table, I listen for five things:

| What I score | What a weak answer sounds like | What a strong answer sounds like |
|---|---|---|
| **Structure** | A stream of facts in random order | "Let me define it, show an example, then cover the trade-offs" |
| **Trade-offs** | "X is better" | "X wins when…, but you pay with…" |
| **Azure specifics** | "Use a queue" | "Service Bus queue, with sessions for ordering and the DLQ for poison messages" |
| **Failure thinking** | Only the happy path | "And when the broker is down, this happens, and we recover like this" |
| **Communication** | Jargon soup | A story an engineer *and* a product manager could follow |

### The four-step answer framework

Use this for any question longer than a definition. It works for juniors and principals alike; only the depth changes.

```mermaid
flowchart TB
  C["1 · Clarify<br/>What scale, which users, what constraints?"]
  D["2 · Design<br/>The simplest thing that solves it"]
  T["3 · Trade-offs<br/>What you gain and what you give up"]
  F["4 · Failure modes<br/>What breaks, how you detect it, how you recover"]
  C --> D --> T --> F
```

> **Aha!** Step 4 is where juniors become mid-level. Almost every candidate can describe the happy path. Very few say, unprompted, "and if this call times out, the user might be charged twice, so I'd add an idempotency key." Say it unprompted and you've just jumped a level.

### How to practise

1. Read the **short answer** out loud. Time yourself: it should take about 30 seconds.
2. Explain the **full answer** in 2–3 minutes without looking, using SwiftBite (or your own project) as the example.
3. Ask a friend to fire the **follow-ups** at you. That's where real interviews are won or lost.
4. Check yourself against **red flags**. If you'd have said one of them, re-read the matching chapter.

### What "junior" and "mid-level" mean here

| Level | What the interviewer expects |
|---|---|
| **Junior** | Correct definitions, one solid example, awareness that trade-offs exist |
| **Mid-level** | Correct definitions, real examples from your work, the main trade-offs, at least one failure mode and how Azure helps |

---

## Monolith and decomposition

### Q1. What is a monolith, what are microservices, and when would you choose each?

**Short answer:** A monolith is one deployable unit that contains all the features, usually with one shared database. Microservices split the system into small services that are deployed independently and each own their data. Start with a well-structured monolith; move to services when team size, very different scaling needs or deployment fear make the single unit the bottleneck.

**Full answer:**

On launch day, SwiftBite was a single ASP.NET Core app, `SwiftBite.Web`, on Azure App Service with one Azure SQL database (see [Chapter 1](#services-monolith)). Ordering, menus, payments and notifications all lived in one codebase. A call from "place order" to "send confirmation" was a method call, and saving an order plus its payment record was one ACID transaction. Simple, fast, cheap.

Then SwiftBite grew to 40 engineers and 500,000 users ([Chapter 2](#services-breaking-monolith)). Six teams queued for one release train, the build took 50 minutes, and a bug in Promotions took down checkout. That's the moment the trade-off flips.

| Dimension | Monolith | Microservices |
|---|---|---|
| **Deployment** | One unit; every change ships everything | Each service ships on its own schedule |
| **Scaling** | Scale the whole app, even if only menus are busy | Scale only the hot service (Catalog at dinner time) |
| **Data** | One database, ACID transactions everywhere | Database per service, eventual consistency between them |
| **Failure isolation** | One memory leak can take down everything | A failing service can be isolated (if you design for it) |
| **Team autonomy** | Teams step on each other | Teams own services end to end |
| **Operational cost** | One thing to deploy, monitor and secure | Many pipelines, dashboards, identities and networks |
| **Debugging** | One stack trace, one log file | Distributed tracing needed ([Chapter 4](#services-observability)) |
| **Calls between parts** | In-process, nanoseconds, never "timeout" | Network calls: latency, timeouts, retries, partial failure |

There's a middle ground that most companies should visit first: the **modular monolith**, one deployable with strictly enforced internal modules. And there's **service-based architecture**: a handful of coarse-grained services (say 4–8), sometimes still sharing a database, before going fully fine-grained.

**Signals it's time to split:** many teams blocked on one release, parts with very different load profiles, one bug taking everything down, very long builds, or a part with special compliance needs (Payments and card data).

**Signals to stay put:** a small team, a domain you don't understand yet, and no CI/CD, automation or observability. Microservices without those are a distributed monolith: all the pain of both worlds.

**Follow-up:** *"Your startup has five developers. The CEO read a blog post and wants microservices. What do you say?"*

I'd say: "Let's get the *benefit* without the *tax*." Build a modular monolith with clear module boundaries, one deploy, solid CI/CD, tests and Application Insights from day one. Define the seams (Ordering, Catalog, Payments) so that extracting one later is cheap. Then agree on triggers to revisit, such as more than three teams, a module with ten times the load of the others, or release conflicts every week. Five developers running 15 services spend their week on plumbing, not features.

**Follow-up:** *"What exactly is a modular monolith, and why do people call it the best of both worlds?"*

It's one deployable app whose internals are split into modules with enforced boundaries: separate projects, `internal` types, each module owning its own tables (ideally its own schema), and modules talking only through public interfaces or in-process events. You keep ACID transactions, one deployment and simple debugging, but your code is already shaped like services. You can enforce the boundaries with architecture tests (for example NetArchTest or ArchUnitNET) so nobody quietly reaches into another module's tables.

**Follow-up:** *"Is 'micro' about the number of lines of code?"*

No. It's about **independent deployability** and owning **one business capability**. A service can be 500 lines or 50,000. The right size is "one team can own it, and changing it rarely forces changes elsewhere."

**What great candidates add:**
- Conway's law: your architecture will mirror your team structure, so design both together.
- Microservices are an **organisational scaling tool** as much as a technical one.
- The prerequisites (automation, observability, on-call maturity) come *before* the split, not after.

**Red flags:**
- "Microservices are always better" or "monoliths don't scale".
- Sizing services by lines of code, or one service per database table.
- No mention of data: splitting code but not data is the classic trap.

---

## Data

### Q2. What does "eventual consistency" mean, and where would you accept it?

**Short answer:** Copies of data in different places don't agree instantly, but once updates stop, they all converge to the same value. Accept it where a short delay is harmless (menus, ratings, dashboards, recommendations). Refuse it at the exact moment a decision depends on correctness (charging money, confirming stock), and re-check against the source of truth there.

**Full answer:**

In SwiftBite's monolith, when Spice Route Kitchen changed the price of its butter chicken, one `UPDATE` changed it everywhere at once. That's **strong consistency**: one database, one transaction.

After the split ([Chapter 3](#services-data)), Catalog owns the menu in its own Azure SQL database and publishes a `MenuItemPriceChanged` event. A read model in Cosmos DB (what the mobile app actually reads) updates a moment later. For that moment, a customer might see the old price. That's **eventual consistency**.

| Where it's fine | Where it isn't (without extra care) |
|---|---|
| Menu shown in the app | The price actually charged at checkout |
| Restaurant ratings | A customer's wallet balance |
| Rider's position on the map | Whether an order was paid |
| Analytics dashboards | Whether a promo code has already been used |

**How to make eventual consistency safe:**
- **Re-validate at the decision point.** Ordering re-reads the price from Catalog (or a price token) when the order is placed, so the "stale" read never becomes a wrong charge.
- **Show honest states.** "Payment processing…" is truthful; "Paid!" before you know is not.
- **Read your own writes.** Users expect to see their *own* change immediately (see the follow-up).
- **Idempotent consumers and version numbers**, so out-of-order or duplicate events don't corrupt data.

**Follow-up:** *"A customer updates their address and immediately places an order, but the order uses the old address. How do you fix it?"*

That's a broken **read-your-own-writes** guarantee. Options: have the app send the address it just saved as part of the order request; or have Ordering read from the owner (Customer Accounts) rather than a lagging replica for this one field; or, with Cosmos DB, use **session consistency** and pass the session token so the user's own writes are always visible to them. Other users seeing the change a second later is fine; *this* user must see it now.

**Follow-up:** *"How long is 'eventually'?"*

Don't guess, measure it. Track end-to-end event latency (time the event was enqueued vs time the read model applied it) and replication lag, set a target such as "99% of updates visible within 2 seconds", and alert when you miss it. Normally it's milliseconds to seconds, but under failure (a consumer down for an hour) it's unbounded, so the design must cope with that too.

**What great candidates add:**
- Consistency is a **business decision**, not just a technical one. Ask the product owner "how stale is acceptable here?"
- Sometimes you **compensate instead of prevent**: refund an oversold item rather than lock the whole menu.

**Red flags:**
- "Eventual consistency means the data might be wrong forever."
- Using it for money with no re-validation or compensation.

### Q3. Explain caching. What is cache-aside, and what can go wrong?

**Short answer:** A cache keeps a copy of frequently read data in fast storage (memory or Redis) to cut latency and database load. With cache-aside, the app checks the cache first; on a miss it reads the database and stores the result with an expiry (TTL); on a write it updates the database and removes the cached entry. Things go wrong through stale data, stampedes when popular keys expire, and the cache quietly becoming a dependency you can't live without.

**Full answer:**

At one million users, **about 90% of SwiftBite's database load was menu reads** ([Chapter 3](#services-data)). Menus change a few times a day but are read millions of times. Perfect cache material.

Caches exist at several layers:

| Layer | Azure / .NET option | Good for |
|---|---|---|
| Edge / CDN | Azure Front Door caching | Images, static menu JSON, public pages |
| Gateway | API Management `cache-lookup` / `cache-store` | Identical GET responses for many users |
| In-process (L1) | `IMemoryCache` | Ultra-fast, per instance, small data |
| Distributed (L2) | Azure Managed Redis | Shared across instances, survives deploys |
| Both | `HybridCache` (.NET 9+) | L1 + L2 together, with stampede protection |

```csharp
// Cache-aside with HybridCache (shape only: check names against the package version you install)
app.MapGet("/restaurants/{id}/menu", async (string id, HybridCache cache, CatalogReader db, CancellationToken ct) =>
    await cache.GetOrCreateAsync(
        $"menu:v1:{id}",                                    // versioned key
        async token => await db.LoadMenuAsync(id, token),   // only runs on a miss
        new HybridCacheEntryOptions { Expiration = TimeSpan.FromMinutes(5) },
        cancellationToken: ct));
```

The read path and the write path, side by side:

```mermaid
flowchart LR
  req["GET menu"] --> look{"In the cache?"}
  look -->|"hit"| ret["Return the cached menu"]
  look -->|"miss"| db["Read the Catalog database"]
  db --> store["Store in cache<br/>with a 5-minute TTL"]
  store --> ret
  upd["Restaurant edits its menu"] --> write["Write to the database"]
  write --> del["Delete the cached entry<br/>next read is a miss"]
```

| What goes wrong | What it looks like | Fix |
|---|---|---|
| **Stale data** | Old price shown after an update | Delete on write + TTL as a safety net |
| **Stampede** | Popular key expires, 1,000 requests hit the DB at once | Request coalescing, locks, jittered TTLs |
| **Hot key** | One famous restaurant's menu overloads one Redis shard | Local L1 copy, key replication |
| **Cache outage** | Redis down, DB suddenly takes 10x load and falls over | Treat cache as optional; protect the DB |
| **Wrong key** | User A sees User B's basket | Never cache per-user data under shared keys |

**Follow-up:** *"Redis goes down at the dinner peak. What happens?"*

If the code treats the cache as mandatory, every request falls through to Azure SQL and the database collapses: an outage caused by a cache. The design should treat the cache as an optimisation: short timeouts on cache calls, a circuit breaker so you stop waiting on a dead Redis, an in-memory L1 that keeps serving the hottest keys, and rate limiting or load shedding to protect the database. Use a zone-redundant Redis with replicas so it's rare in the first place, and alert on it.

**Follow-up:** *"How do you stop 1,000 requests all rebuilding the same expired key?"*

Request coalescing: only one caller rebuilds and everyone else waits for that result. `HybridCache` does this for you within an instance. Add jitter to TTLs so keys don't all expire together, and consider refresh-ahead (rebuild shortly before expiry) for the very hottest keys.

**Follow-up:** *"What should you never cache?"*

Anything where staleness is dangerous at decision time (payment status, stock at checkout), and any per-user or sensitive data under a key that isn't scoped to that user.

**What great candidates add:**
- Measure the **hit ratio**. A cache with 20% hits is mostly overhead.
- Version your keys (`menu:v2:{id}`) so a data-shape change doesn't deserialise old entries into new code.

**Red flags:**
- "Cache everything forever."
- No TTL, or the cache treated as the source of truth.

---

## Observability

### Q4. What is a correlation ID, and why do distributed systems need one?

**Short answer:** A unique ID attached to one user request, passed along every hop (HTTP headers, message properties) and written into every log line and span, so you can pull together everything that happened for that request across all services. Today the standard is the W3C Trace Context trace ID, carried in the `traceparent` header.

**Full answer:**

Saturday night at two million users ([Chapter 4](#services-observability)): Ananya's checkout fails. **Twelve services logged errors.** Which of the 40,000 error lines in that minute belong to *her* request? Without a shared ID, engineers tried to match timestamps by hand for three hours.

In the monolith, this was easy: one process, one log file, and ASP.NET Core's `HttpContext.TraceIdentifier` tied the lines together. In a distributed system, the ID has to **travel**.

A `traceparent` header looks like this:

```text
traceparent: 00-4bf92f3577b34da6a3ce929d0e0e4736-00f067aa0ba902b7-01
             │  │                                │                └ flags (01 = sampled)
             │  │                                └ parent span ID (this hop)
             │  └ trace ID (the same for the whole request)
             └ version
```

How it flows in .NET on Azure:
- **ASP.NET Core and `HttpClient`** create and propagate `traceparent` automatically when OpenTelemetry is enabled (`builder.Services.AddOpenTelemetry().UseAzureMonitor()`).
- **Azure Service Bus SDK** puts the trace context into message application properties, so the consumer continues the same trace.
- **`ILogger`** log lines automatically get the current `TraceId` and `SpanId`, so logs and traces line up.

Then one KQL query in Log Analytics finds everything for Ananya's request:

```kusto
union AppRequests, AppDependencies, AppExceptions, AppTraces
| where OperationId == "4bf92f3577b34da6a3ce929d0e0e4736"
| project TimeGenerated, AppRoleName, ItemType = Type, Name, Success, ResultCode, Message
| order by TimeGenerated asc
```

> **Aha!** The trace ID tells you *which request*. A **business ID** (the order number ORD-7781) tells you *which customer story*. Log both: add `OrderId` as a span attribute or log scope so support can search by the thing customers actually quote.

**Follow-up:** *"Where does the ID get created?"*

At the edge: the first component that sees the request (the gateway or the first service) creates it if none arrived. The mobile app can send one too. Accept it if it's well-formed, but don't trust it for anything security-related. Azure Front Door also adds its own `X-Azure-Ref` reference, which is useful to log when you're chasing edge problems.

**Follow-up:** *"How does the ID survive a hop through a message queue?"*

It travels in the message's application properties (`traceparent`, or `Diagnostic-Id` in older SDKs). The consumer reads it and starts a new span whose parent (or link) is the producer's span. Azure SDKs do this automatically, but **custom** messaging code must copy it explicitly. Forgetting this is the number one reason traces "break" at the queue.

**Follow-up:** *"Should you return the ID to the client?"*

Yes. Return the trace ID in a response header and show it on error screens ("Something went wrong. Reference: 4bf92f35…"). When Ananya calls support, they paste it into Log Analytics and see her whole journey in seconds.

**What great candidates add:**
- The difference between a **trace** (the whole request) and a **span** (one operation within it).
- **Sampling** must keep or drop *whole* traces, not random spans (see [Q26](#services-interview-senior)).

**Red flags:**
- Each service generating its own new GUID (that's not correlation, it's confetti).
- "We correlate by timestamp."

### Q5. What does Application Insights give you out of the box?

**Short answer:** Application Insights is the application performance monitoring (APM) feature of Azure Monitor. It collects requests, dependencies, exceptions, logs and metrics, and shows them as an Application Map, end-to-end transaction views, live metrics, availability tests and alerts, all queryable with KQL in a Log Analytics workspace. With the Azure Monitor OpenTelemetry Distro, turning it on is one line of code.

**Full answer:**

```csharp
// Program.cs (shape only)
builder.Services.AddOpenTelemetry().UseAzureMonitor();
// reads APPLICATIONINSIGHTS_CONNECTION_STRING from configuration
```

| Feature | What it shows you | SwiftBite use |
|---|---|---|
| **Requests** | Rate, duration, failures per endpoint | `POST /orders` p95 latency at dinner time |
| **Dependencies** | Outgoing SQL, HTTP, Service Bus, Redis calls | "PayFlow calls take 4 seconds tonight" |
| **Exceptions** | Stack traces grouped by type | New `NullReferenceException` after a deploy |
| **Traces (logs)** | `ILogger` output, correlated to requests | The log lines of Ananya's failed checkout |
| **Custom events and metrics** | Business signals | Orders per minute, payment success rate |
| **Application Map** | Services and dependencies as a live diagram | Which service is red right now |
| **Transaction search / end-to-end view** | One request across all services, as a timeline | The 12-service checkout trace |
| **Live Metrics** | Real-time stream during a deploy or incident | Watching error rate during a canary |
| **Availability tests** | Synthetic checks from several Azure regions | "Is checkout reachable from outside?" |
| **Alerts, smart detection, workbooks** | Notifications and dashboards | Page on-call when failures spike |

With **workspace-based** Application Insights, the data lands in Log Analytics tables (`AppRequests`, `AppDependencies`, `AppExceptions`, `AppTraces`), so you can join it with platform logs from Container Apps, API Management or SQL.

**Follow-up:** *"The monitoring bill doubled after you enabled Application Insights everywhere. Why, and what do you do?"*

Ingestion volume. Usual culprits: debug-level logs in production, every health-probe request recorded, chatty dependencies, and huge custom properties. Fixes: sampling for traces, minimum log levels per category, filtering out health-check requests, cheaper table plans for verbose logs, retention settings, and a daily cap as a last resort (a cap *drops* data, so it's a safety net, not a strategy). [Chapter 11](#services-scale) covers the cost side.

**Follow-up:** *"What's the difference between Azure Monitor, Log Analytics and Application Insights?"*

Azure Monitor is the umbrella service. A Log Analytics workspace is the store plus the KQL query engine. Application Insights is the APM experience on top, and in workspace-based mode it stores its data in that workspace.

**What great candidates add:**
- Add business context as attributes (`OrderId`, `RestaurantId`, app version) so you can slice failures by what matters.
- Never put personal data or secrets in telemetry.
- Ingestion can use Microsoft Entra ID authentication so random clients can't send fake telemetry.

**Red flags:**
- "We look at log files on the server."
- Logging full request bodies with customer data.

### Q6. What are health checks, and what's the difference between liveness and readiness?

**Short answer:** Health checks are endpoints the platform calls to decide whether an instance should receive traffic or be restarted. **Liveness** asks "is this process alive, or stuck?", and a failure triggers a restart. **Readiness** asks "can it serve traffic right now?", and a failure takes it out of rotation. Keep liveness shallow; check dependencies in readiness only with great care.

**Full answer:**

```csharp
// shape only: AddSqlServer comes from the AspNetCore.HealthChecks.SqlServer package
builder.Services.AddHealthChecks()
    .AddCheck("self", () => HealthCheckResult.Healthy(), tags: ["live"])
    .AddSqlServer(builder.Configuration.GetConnectionString("Orders")!, tags: ["ready"]);

app.MapHealthChecks("/health/live",  new HealthCheckOptions { Predicate = r => r.Tags.Contains("live") });
app.MapHealthChecks("/health/ready", new HealthCheckOptions { Predicate = r => r.Tags.Contains("ready") });
```

| Probe | Question | On failure | Azure examples |
|---|---|---|---|
| **Liveness** | Is the process alive? | Restart the instance | Container Apps and AKS liveness probes |
| **Readiness** | Can it take traffic now? | Stop sending traffic | Container Apps and AKS readiness probes; App Service Health check removes instances from the load balancer |
| **Startup** | Has it finished booting? | Wait, don't kill it yet | Container Apps and AKS startup probes |
| **External** | Can customers reach it? | Alert, or fail over the region | Application Insights availability tests; Front Door origin health probes |

> **Production war story:** SwiftBite's Ordering readiness check once called PayFlow. One evening PayFlow got slow, every Ordering instance reported "not ready", and the load balancer removed *all* of them. A partial PayFlow slowdown became a total Ordering outage, **caused by the health check**. The lesson: readiness should check what *this instance* needs to function, never optional or external dependencies.

**Follow-up:** *"Should the health check verify the database?"*

Never in liveness: a database blip would restart every instance in a loop. In readiness it's a judgement call. If all instances share one database, failing readiness when it's down just removes every instance, and returning a fast, friendly error is often better. If the check is useful, keep it lightweight, give it a short timeout and cache its result for a few seconds.

**Follow-up:** *"What's a startup probe for?"*

Slow-starting apps (warming caches, loading models) would fail liveness while booting and get killed in a loop. A startup probe tells the platform "don't run liveness until I've started."

**What great candidates add:**
- Health endpoints shouldn't leak details (versions, connection strings) to the internet.
- App Service's Health check feature only helps if you run at least two instances.

**Red flags:**
- A health endpoint that always returns 200.
- Deep dependency checks in liveness.

---

## Resilience

### Q7. Which HTTP methods are idempotent, and why does it matter?

**Short answer:** Idempotent means doing the operation once or many times leaves the server in the same state. By the HTTP specification, GET, HEAD, OPTIONS, TRACE, PUT and DELETE are idempotent; POST isn't, and PATCH isn't guaranteed. It matters because networks fail and clients retry, and only idempotent operations are safe to repeat blindly.

**Full answer:**

| Method | Safe (no state change)? | Idempotent? | SwiftBite example |
|---|---|---|---|
| GET | Yes | Yes | Get the menu |
| HEAD / OPTIONS | Yes | Yes | CORS preflight |
| PUT | No | Yes | Set delivery instructions to "leave at door" |
| DELETE | No | Yes | Remove an item from the basket |
| POST | No | **No** | Place order, charge card |
| PATCH | No | Not guaranteed | Depends on the patch: "set" yes, "add 1" no |

Idempotent is about **state**, not the response: `DELETE /basket/items/42` returns 204 the first time and 404 the second, but the basket ends up the same.

[Chapter 5](#services-resilience) opens with the expensive version of this lesson. PayFlow timed out, the client retried the **POST**, and Ananya was charged twice for ORD-7781. The fix: make POST idempotent with an **idempotency key**.

```csharp
// shape only
app.MapPost("/orders", async (
    [FromHeader(Name = "Idempotency-Key")] string? key,
    PlaceOrder cmd, OrderService orders, CancellationToken ct) =>
{
    if (string.IsNullOrWhiteSpace(key))
        return Results.BadRequest("Idempotency-Key header is required.");

    // Unique index on (CustomerId, IdempotencyKey): a retry returns the original result
    var result = await orders.PlaceOnceAsync(cmd.CustomerId, key, cmd, ct);
    return Results.Created($"/orders/{result.OrderId}", result);
});
```

Here's what the key buys you when a response gets lost:

```mermaid
sequenceDiagram
  participant App as Mobile app
  participant Ord as Ordering
  participant DB as Orders database
  App->>Ord: POST /orders with Idempotency-Key K1
  Ord->>DB: Save the order, unique on customer and key
  DB-->>Ord: Saved as ORD-7781
  Ord--xApp: Response lost, the app times out
  App->>Ord: Retry POST /orders with the same key K1
  Ord->>DB: Already placed for this customer and key?
  DB-->>Ord: Yes, ORD-7781
  Ord-->>App: The original result, no second order
```

**Follow-up:** *"Is `PUT /orders/{id}/tip` with body `{ "amount": 5 }` idempotent? What about `POST /orders/{id}/tip/increment`?"*

The PUT sets the tip to 5 however many times you send it, so it's idempotent. The increment adds each time, so it isn't: three retries give the rider a 15 tip. Design APIs around **setting state** where you can.

**Follow-up:** *"Where does the client get the idempotency key?"*

The client generates a UUID per **logical action** (one tap on "Place order") and reuses it for every retry of *that* action. A genuinely new order gets a new key. If the key is generated per HTTP attempt, it protects nothing.

**Follow-up:** *"Who else must honour the key?"*

Everyone down the line: pass a key to PayFlow (payment providers support idempotency keys for exactly this reason), and make message consumers idempotent too. One idempotent layer above a non-idempotent one still double-charges.

**What great candidates add:**
- There's an IETF draft standardising the `Idempotency-Key` HTTP header.
- Same key with a *different* body should be rejected, not silently replayed.

**Red flags:**
- "We just turn off retries." (Then timeouts become lost orders instead of double orders.)
- Confusing "safe" with "idempotent".

### Q8. What is retry with exponential backoff and jitter? When should you not retry?

**Short answer:** Retry transient failures, waiting longer between attempts (for example 0.5 s, 1 s, 2 s), plus a random "jitter" so thousands of clients don't retry in sync. Don't retry permanent errors (400, 401, 403, 404, validation failures), non-idempotent operations without an idempotency key, or a dependency that's clearly down. Stopping calls to a dead dependency is the circuit breaker's job.

**Full answer:**

**Transient** (worth retrying): timeouts, connection resets, 408, 429 (respect `Retry-After`), 500, 502, 503, 504.
**Permanent** (retrying just wastes time): 400, 401, 403, 404, 409, 422.

In modern .NET you rarely hand-roll this. `Microsoft.Extensions.Http.Resilience` (built on Polly v8) gives you a tested pipeline:

```csharp
// shape only: check names against the package version you install
builder.Services.AddHttpClient<PayFlowClient>(c => c.BaseAddress = new Uri("https://api.payflow.example"))
    .AddStandardResilienceHandler();   // total timeout, retry, circuit breaker, attempt timeout

// Or tune it yourself:
builder.Services.AddHttpClient<CatalogClient>()
    .AddResilienceHandler("catalog", pipeline =>
    {
        pipeline.AddRetry(new HttpRetryStrategyOptions
        {
            MaxRetryAttempts = 3,
            BackoffType = DelayBackoffType.Exponential,
            UseJitter = true,
            Delay = TimeSpan.FromMilliseconds(500)
        });
        pipeline.AddTimeout(TimeSpan.FromSeconds(2));
    });
```

> **Watch out!** Azure SDK clients (Service Bus, Cosmos DB, Storage, Key Vault) **already retry** with their own policies. Wrapping them in another retry loop multiplies attempts. Tune the SDK's options instead.

**Follow-up:** *"Three layers each retry three times. What happens during an outage?"*

Each layer makes four attempts (one plus three retries), so the bottom dependency sees 4 × 4 × 4 = **64 calls per user request**, right when it's struggling. That's a retry storm, and it keeps a recovering service down. Retry at **one** layer (usually the one closest to the failing call), let the others fail fast, and use retry budgets (cap retries to a percentage of traffic).

**Follow-up:** *"PayFlow returns 429 with `Retry-After: 10`. Your policy says retry after 2 seconds. Which wins?"*

`Retry-After` wins: the server is telling you exactly when it can cope. The .NET resilience handler can honour the header. Retrying sooner gets you rate-limited harder or blocked.

**Follow-up:** *"How do you test your retry logic?"*

Inject faults. Polly v8 includes chaos strategies (fault, latency and outcome injection) you can switch on in test environments, and Azure Chaos Studio can inject faults into real Azure resources. Then check the behaviour in Application Insights: attempts, delays and the final outcome.

**What great candidates add:**
- A **total timeout budget**: three retries of a 10-second call means a 40-second user wait. Is that acceptable?
- Retries and idempotency are a pair: never one without the other.

**Red flags:**
- Infinite retries, or immediate retries in a tight loop.
- Retrying 400s "just in case".

### Q9. What is a dead-letter queue (DLQ), and what do you do with messages that land there?

**Short answer:** A DLQ is a side queue that holds messages that couldn't be processed: too many failed attempts, expired, or explicitly rejected. It stops one "poison" message from blocking a queue or looping forever. You alert on it, find the cause, fix it, then deliberately replay or discard the messages.

**Full answer:**

In **Azure Service Bus**, every queue and every topic subscription has a built-in dead-letter sub-queue (`<queue>/$deadletterqueue`). Messages go there when:
- the delivery count exceeds `MaxDeliveryCount`,
- the message's time-to-live expires (if dead-lettering on expiry is enabled),
- a subscription filter fails to evaluate, or
- your code dead-letters it explicitly, with a reason.

SwiftBite example: the Notifications service receives an `OrderPlaced` event with a malformed phone number. Retrying will never fix it, so dead-letter it straight away with a reason:

```csharp
// shape only
catch (InvalidPhoneNumberException ex)
{
    await args.DeadLetterMessageAsync(args.Message,
        deadLetterReason: "InvalidPhoneNumber",
        deadLetterErrorDescription: ex.Message);
}
```

| Service | Dead-letter support |
|---|---|
| **Service Bus** | Built-in DLQ per queue and subscription, with reason and description |
| **Event Grid** | Can dead-letter undeliverable events to a Blob Storage container |
| **Event Hubs** | No DLQ: it's a log. You build your own "parking" stream or store |

**Running it in production:**
1. **Alert** on the dead-lettered message count metric. A DLQ nobody watches is a black hole.
2. **Triage** with a runbook: read the reason, the payload and the trace ID.
3. **Fix** the cause (code bug, bad data, missing configuration).
4. **Replay** with a tool that resubmits to the main queue, or **discard** deliberately, with a record of why.

The life of one Service Bus message, including both ways into the DLQ and both ways out:

```mermaid
stateDiagram-v2
  state "Being processed" as Processing
  [*] --> Active: message sent
  Active --> Processing: consumer receives it
  Processing --> Completed: processed successfully
  Processing --> Active: abandoned or failed, delivery count goes up
  Processing --> DeadLettered: poison, dead-lettered with a reason
  Active --> DeadLettered: MaxDeliveryCount exceeded, or TTL expired
  DeadLettered --> Active: cause fixed, message replayed
  DeadLettered --> Discarded: discarded on purpose, reason recorded
  Completed --> [*]
  Discarded --> [*]
```

**Follow-up:** *"The DLQ has 40,000 messages after a bad deploy. Do you replay them all?"*

Not blindly. First deploy the fix and confirm it with a few messages. Check that consumers are idempotent (some messages may have half-succeeded). Then replay in batches with a rate limit so you don't flood downstream services. And check business relevance: an "Your rider is 2 minutes away" notification from six hours ago should be **discarded**, not sent.

**Follow-up:** *"How do you treat transient failures differently from poison messages?"*

Transient (database briefly unavailable): let the message be retried (abandon it, or schedule redelivery with backoff). Poison (data that can never be processed): dead-letter immediately with a clear reason, because burning ten delivery attempts helps nobody.

**What great candidates add:**
- Messages in the DLQ don't expire on their own, so set a retention and cleanup process.
- Every message type needs a named owner for its DLQ.

**Red flags:**
- "We never look at it."
- Catching every exception and completing the message so "the queue stays clean" (that's silently losing orders).

---

## Messaging

### Q10. Synchronous vs asynchronous communication: what's the difference, and when do you use each?

**Short answer:** Synchronous: the caller sends a request and waits for the answer (HTTP, gRPC). It's simple and immediate, but if the callee is slow or down, so is the caller. Asynchronous: the caller sends a message or event and carries on (Service Bus, Event Grid). It's decoupled and resilient, but the result arrives later and debugging is harder. Use sync when you need an answer now; use async for side effects and work that can happen later.

**Full answer:**

[Chapter 6](#services-messaging)'s crisis: at four million users, checkout called Catalog, which called Delivery, which called Notifications, all synchronously. Notifications had an outage, and **nobody could place an order**, because confirming an order was waiting on sending an SMS.

```mermaid
flowchart TB
  subgraph SYNC["Synchronous chain: every link must be up"]
    O1["Ordering"] --> C1["Catalog"] --> D1["Delivery"] --> N1["Notifications"]
  end
  subgraph ASYNC["Asynchronous: publish and move on"]
    O2["Ordering"] -->|"OrderPlaced"| T["Service Bus topic"]
    T --> D2["Delivery"]
    T --> N2["Notifications"]
    T --> P2["Promotions"]
  end
```

> **Aha!** Availability multiplies along a synchronous chain. Four services that are each up 99.9% of the time give a chain that's up about 99.6% of the time (0.999 × 0.999 × 0.999 × 0.999). Every synchronous hop you add makes the whole thing less reliable.

| | Synchronous (REST, gRPC) | Asynchronous (queues, topics, events) |
|---|---|---|
| **Coupling in time** | Both must be up at once | Producer and consumer independent |
| **Answer** | Immediate | Later (or never, if you don't track it) |
| **Failure** | Callee down means caller fails | Messages wait until the consumer recovers |
| **Load spikes** | Pass straight through | Absorbed by the queue (load levelling) |
| **Debugging** | Simple call stack | Needs tracing across the broker |
| **Best for** | Queries needing a result now | Commands and side effects that can wait |

**Follow-up:** *"The mobile app needs to know the order was placed. If you go async, how does the user get the result?"*

Accept the command synchronously and process it asynchronously: `POST /orders` returns **202 Accepted** with the order ID and status "Pending". The app then gets updates by polling `GET /orders/{id}`, or by a push channel (SignalR, Azure Web PubSub, or a mobile push notification) when the status changes to "Confirmed".

**Follow-up:** *"So is calling another service over HTTP always bad?"*

No. Reading data you need right now (checking a live price, validating a promo code) is a fine synchronous call, with timeouts, caching and a circuit breaker. The problems come from **long chains** and **using synchronous calls for side effects** that could have been events.

**What great candidates add:**
- Request–reply over messaging exists too (reply queues, correlation IDs) when you need async *and* an answer.
- Async moves complexity: from "is it up?" to "did it happen, and in what order?"

**Red flags:**
- "Make everything async" (now simple lookups need a message broker and a state machine).
- "Async is faster." (It's more resilient, not faster per request.)

### Q11. What's the difference between a queue and a topic?

**Short answer:** A queue is point-to-point: each message is processed by **one** consumer, and multiple consumer instances compete to share the load. A topic is publish–subscribe: each message is copied to **every** subscription, so several independent consumers each get their own copy. In Azure Service Bus that's queues versus topics with subscriptions.

**Full answer:**

SwiftBite uses both:
- **Queue** `dispatch-requests`: ten Delivery worker instances compete for messages. Each delivery is assigned exactly once. That's the **competing consumers** pattern.
- **Topic** `order-events` with subscriptions `notifications`, `promotions`, `delivery` and `analytics`: every interested service gets its own copy of `OrderPlaced`, and they don't know about each other.

```mermaid
flowchart TB
  subgraph Q["Queue: one message, one consumer"]
    QP["Ordering"] --> QQ["dispatch-requests queue"]
    QQ --> W1["Delivery worker 1"]
    QQ --> W2["Delivery worker 2"]
  end
  subgraph T["Topic: one message, a copy per subscription"]
    TP["Ordering"] --> TT["order-events topic"]
    TT --> S1["notifications subscription"]
    TT --> S2["promotions subscription"]
    TT --> S3["analytics subscription"]
  end
```

| | Queue | Topic + subscriptions |
|---|---|---|
| **Who gets a message** | One consumer | Every subscription gets a copy |
| **Scaling** | Add consumer instances to share load | Each subscription scales its own consumers |
| **Typical message** | Command: "Assign a rider to ORD-7781" | Event: "ORD-7781 was placed" |
| **Filtering** | Not needed | SQL or correlation filters per subscription |

Service Bus subscriptions can **filter**: for example, the `vip-notifications` subscription only receives events where `CustomerTier = 'Gold'`.

**Follow-up:** *"How do you guarantee ordering for all messages about the same order?"*

Use Service Bus **sessions** with `SessionId = OrderId`. Messages in a session are delivered in order, and only one consumer handles a session at a time, while different orders still process in parallel. (In Event Hubs, the equivalent is using the order ID as the partition key.)

**Follow-up:** *"A new service subscribes next month. Does it get the old messages?"*

No. A Service Bus subscription only receives messages published after it exists. If you need replay of history, that's a job for Event Hubs (which keeps events for a retention period) or an event store.

**What great candidates add:**
- Naming conventions: commands are imperative ("AssignRider"), events are past tense ("OrderPlaced").
- Event Grid topics (push delivery) and Event Hubs (a stream read by consumer groups) are other flavours of pub/sub; see [Q31](#services-interview-senior).

**Red flags:**
- Thinking subscribers on a topic *share* messages like a queue.
- Using a topic for a command that must be handled exactly once by one service.

---

## Gateways and APIs

### Q12. REST vs gRPC: when would you choose each?

**Short answer:** REST (HTTP + JSON) is universal, readable, cache-friendly and works in every browser, which makes it right for public, partner and web APIs. gRPC (HTTP/2 + Protocol Buffers) is compact, fast, strongly typed with generated clients and supports streaming, which makes it great for high-volume internal service-to-service calls. Browsers need gRPC-Web to use it.

**Full answer:**

| | REST | gRPC |
|---|---|---|
| **Format** | JSON text | Protobuf binary (smaller, faster to parse) |
| **Transport** | HTTP/1.1 or HTTP/2 | HTTP/2 |
| **Contract** | OpenAPI (optional, often drifts) | `.proto` file (required, code generated) |
| **Streaming** | Workarounds (SSE, WebSockets) | Built in: server, client and bidirectional |
| **Browser support** | Native | Needs gRPC-Web |
| **Caching** | HTTP caching, CDNs, APIM cache | Not HTTP-cacheable |
| **Debugging** | curl, browser dev tools | Special tools (grpcurl, Postman) |
| **Best for** | Public, partner and mobile APIs | Internal, high-throughput, streaming |

SwiftBite keeps its **public mobile and partner APIs as REST** behind API Management. Internally, Delivery streams rider locations to the tracking service with gRPC:

```proto
syntax = "proto3";

service RiderLocations {
  rpc StreamLocations (TrackRequest) returns (stream Location);
}

message TrackRequest { string order_id = 1; }
message Location {
  double lat = 1;
  double lng = 2;
  int64 at_unix_ms = 3;
}
```

In .NET, `Grpc.AspNetCore` hosts it. Hosting needs **HTTP/2 end to end**: on Azure Container Apps you set the app's ingress transport to HTTP/2, and AKS handles it natively. Check each gateway and load balancer in the path for gRPC support before you commit.

**Follow-up:** *"Can you expose the same service as both gRPC and REST?"*

Yes. ASP.NET Core's **gRPC JSON transcoding** maps gRPC methods to REST endpoints using HTTP annotations in the `.proto` file, so internal callers get gRPC and external ones get JSON.

**Follow-up:** *"How do you version gRPC contracts safely?"*

Add new fields (old clients ignore them). Never reuse or renumber a field: mark removed numbers as `reserved`. For a truly breaking change, add a new service or package version (`swiftbite.delivery.v2`) and run both until clients move.

**What great candidates add:**
- GraphQL is a third option, useful for flexible aggregation for UIs.
- Contract-first design (OpenAPI or proto first, then code) prevents drift.

**Red flags:**
- "gRPC is faster, so use it everywhere," including public browser APIs.

### Q13. What does an API gateway do, and why not let clients call services directly?

**Short answer:** An API gateway is the single front door for clients. It routes requests to the right service and handles cross-cutting concerns: authentication, rate limiting, TLS, caching, request transformation, versioning and analytics. Without one, clients are tied to your internal layout and every service re-implements security. On Azure that's API Management, usually behind Azure Front Door.

**Full answer:**

At five million users ([Chapter 7](#services-gateways)), SwiftBite's mobile app called **nine services directly**. Every service re-implemented token checks (three of them slightly wrong), a scraper hammered the menu API, and moving a service meant shipping a new app version and waiting weeks for users to update.

```mermaid
flowchart TB
  M["Mobile and web apps"] --> FD["Azure Front Door + WAF<br/>global edge, TLS, DDoS, caching"]
  P["Partner restaurants"] --> FD
  FD --> APIM["API Management<br/>auth, rate limits, routing, versions"]
  APIM --> ORD["Ordering"]
  APIM --> CAT["Catalog"]
  APIM --> DEL["Delivery"]
```

A taste of an APIM policy that validates the token and rate-limits each caller:

```xml
<inbound>
  <base />
  <validate-jwt header-name="Authorization" failed-validation-httpcode="401" require-scheme="Bearer">
    <openid-config url="https://{your-authority}/v2.0/.well-known/openid-configuration" />
    <audiences><audience>api://swiftbite-orders</audience></audiences>
  </validate-jwt>
  <rate-limit-by-key calls="100" renewal-period="60"
      counter-key="@(context.Subscription?.Key ?? context.Request.IpAddress)" />
</inbound>
```

| Component | What it's for |
|---|---|
| **Azure Front Door** | Global entry point: anycast edge, TLS, WAF, caching, routing between regions |
| **API Management** | API product layer: auth, keys, quotas, transformations, versions, developer portal |
| **Load balancer / Application Gateway** | Spreading traffic across instances in a region (Layer 4 or Layer 7) |

The Azure Architecture Center names three gateway jobs: **routing** (one endpoint, many services), **offloading** (auth, TLS, rate limits in one place) and **aggregation** (combine several calls into one).

**Follow-up:** *"Isn't the gateway a single point of failure?"*

It's a single *logical* entry point, so you make it physically redundant: APIM with multiple units across availability zones (and multiple regions on Premium), behind Front Door. Keep it stateless and keep business logic out of it, so it's easy to scale and hard to break.

**Follow-up:** *"What's the difference between an API gateway and a Backend for Frontend?"*

The gateway is general: cross-cutting concerns for all clients. A BFF is client-specific: a small backend that shapes and aggregates data for one UI (the mobile app's home screen in one call). BFFs usually sit *behind* the gateway. [Q33](#services-interview-senior) goes deeper.

**What great candidates add:**
- Gateways hide internal changes: you can split, merge or move services without breaking clients.
- Gateway configuration is code: keep policies in Git and deploy them through a pipeline.

**Red flags:**
- Putting order or pricing logic into gateway policies.
- "The gateway checks the token, so services don't need to." (See [Q39](#services-interview-senior).)

---

## Compute

### Q14. Azure App Service vs Azure Functions: when do you use each?

**Short answer:** App Service hosts always-on web apps and APIs on a plan you pay for by instance, with deployment slots, autoscale and long-running requests. Functions run event-triggered code (HTTP, queue, timer, Event Grid, Cosmos DB change feed) and, on consumption-style plans, scale to zero and bill per execution. APIs with steady traffic suit App Service (or Container Apps); spiky, event-driven glue suits Functions.

**Full answer:**

| | App Service | Azure Functions |
|---|---|---|
| **Programming model** | A normal web app or API | Functions wired to triggers and bindings |
| **Scaling** | Instances on a plan; autoscale rules | Event-driven; can scale to zero |
| **Cost model** | Pay for the plan, used or not | Consumption-style: per execution and resources; Premium and Dedicated: per instance |
| **Cold start** | None (always on) | Possible on scale-from-zero; reduced with always-ready or pre-warmed instances |
| **Long-running work** | Fine for web requests; background via WebJobs | Execution limits vary by plan; use Durable Functions for workflows |
| **Best for** | Web apps, APIs, portals | Queue processing, timers, file handling, webhooks |

**Functions hosting plans:**
- **Flex Consumption** (generally available, Linux only): event-driven scale with optional always-ready instances and VNet support.
- **Premium:** pre-warmed instances, VNet integration, no cold start.
- **Dedicated:** runs on an App Service plan you already pay for.
- **Consumption:** the original plan. The Linux Consumption option retires on **30 September 2028**, so new Linux work should use Flex Consumption.

SwiftBite's choices: the **Partner Portal** runs on App Service (steady traffic, deployment slots); the **notification sender** and **menu image resizer** run on Functions:

```csharp
// .NET isolated worker (shape only)
public class SendOrderNotification(INotifier notifier)
{
    [Function(nameof(SendOrderNotification))]
    public async Task Run(
        [ServiceBusTrigger("order-events", "notifications", Connection = "ServiceBus")] OrderPlaced evt)
        => await notifier.SendAsync(evt.CustomerId, $"Order {evt.OrderId} confirmed!");
}
```

With identity-based connections, `ServiceBus` can point to the namespace and use the function's managed identity: no connection string with a key.

**Follow-up:** *"A function needs to run a 20-minute job. Any problem?"*

Possibly. Execution time limits depend on the plan, so check them. For long work, use **Durable Functions** (orchestrations that checkpoint and resume, fan-out/fan-in), a Premium or Dedicated plan, or move it to a Container Apps job.

**Follow-up:** *"How do you avoid cold starts for a latency-sensitive API on Functions?"*

Use always-ready instances on Flex Consumption or pre-warmed instances on Premium. Or ask whether it should be a Function at all: a steady, latency-sensitive API is often happier on App Service or Container Apps.

**What great candidates add:**
- Container Apps is a third option that blends both: containers, HTTP and event scaling, scale to zero ([Chapter 8](#services-compute)).
- Bindings remove boilerplate but hide behaviour: know what retries and batching they do.

**Red flags:**
- "Functions are always cheaper." (At steady high load, per-execution pricing can cost more than instances.)

### Q15. Containers vs virtual machines: what's the difference?

**Short answer:** A virtual machine virtualises hardware and runs a full guest operating system, so it's heavyweight (minutes to boot, gigabytes in size). A container packages the app and its dependencies, shares the host's kernel, and starts in seconds. Containers give you one consistent artefact that runs the same everywhere; VMs give stronger isolation and full control of the OS.

**Full answer:**

| | Virtual machine | Container |
|---|---|---|
| **Isolates** | Hardware (hypervisor) | Processes (shared kernel) |
| **Includes** | Full OS + app | App + dependencies only |
| **Size** | Gigabytes | Megabytes to hundreds of MB |
| **Start time** | Minutes | Seconds |
| **Isolation strength** | Strong | Good, but the kernel is shared |
| **Azure options** | Virtual Machines, VM Scale Sets | Container Apps, AKS, App Service for containers, Container Instances |

The picture interviewers expect you to draw. Each VM carries its own OS; containers share one kernel:

```mermaid
flowchart TB
  subgraph vmside["Two virtual machines"]
    va["Ordering app"] --- vo1["Guest OS"]
    vb["Catalog app"] --- vo2["Guest OS"]
    vo1 --- hv["Hypervisor"]
    vo2 --- hv
  end
  subgraph ctside["Two containers"]
    ca["Ordering container<br/>app and dependencies"] --- rt["Container runtime"]
    cb["Catalog container<br/>app and dependencies"] --- rt
    rt --- k["Shared host OS kernel"]
  end
  hv --- hw1["Host hardware"]
  k --- hw2["Host hardware"]
```

A multi-stage Dockerfile for SwiftBite's Ordering service:

```dockerfile
# shape only: use the .NET version you target
FROM mcr.microsoft.com/dotnet/sdk:10.0 AS build
WORKDIR /src
COPY . .
RUN dotnet publish src/Ordering.Api -c Release -o /app

FROM mcr.microsoft.com/dotnet/aspnet:10.0
WORKDIR /app
COPY --from=build /app .
# .NET images ship a non-root user
USER $APP_UID
ENTRYPOINT ["dotnet", "Ordering.Api.dll"]
```

Images are pushed to **Azure Container Registry**, scanned, and the *same* image is promoted from test to production.

**Follow-up:** *"Is it safe to run untrusted code in containers side by side?"*

Not on its own: the shared kernel is a weaker boundary than a hypervisor. For untrusted or multi-tenant code, use stronger sandboxing, such as separate node pools, AKS pod sandboxing, or Container Apps dynamic sessions built for running untrusted code.

**Follow-up:** *"Why are containers such a good fit for microservices?"*

Each service ships as an **immutable artefact** with its own runtime version, starts fast enough to autoscale, and runs identically on a laptop, in CI and in production. Platforms like Container Apps and AKS give every service the same deployment, scaling and networking model.

**What great candidates add:**
- Don't use `latest` tags in production; pin by version or digest.
- Run as non-root, keep images small, and scan them (Defender for Cloud scans container registries).

**Red flags:**
- "Containers are just small VMs."
- Building a different image per environment.

---

## Deployments

### Q16. What are App Service deployment slots, and how do they enable zero-downtime deploys?

**Short answer:** Slots are live copies of your app (for example "staging") with their own hostnames, running in the same App Service plan. You deploy to staging, warm it up and test it, then **swap**: production traffic moves to the already-warm instances with no cold start. If something's wrong, you swap back.

**Full answer:**

- Slots need the **Standard tier or higher**.
- Each slot has its own configuration. Settings marked as **deployment slot settings** ("sticky") stay with the slot during a swap. Use them for anything that must not move, such as a staging database connection.
- **During a swap**, App Service applies the target slot's settings to the source slot's instances, restarts and warms them up (respecting application initialisation and the Health check path), and only then switches routing.
- **Swap with preview** pauses after the settings are applied, so you can validate before completing.
- **Auto-swap** swaps automatically after a successful deployment to the slot.
- **Testing in production** can route a percentage of traffic to a slot.

```bash
az webapp deployment slot swap \
  --resource-group rg-swiftbite \
  --name app-partner-portal \
  --slot staging \
  --target-slot production
```

Here's the order of events in a swap, and the swap back:

```mermaid
sequenceDiagram
  participant Pipe as Pipeline
  participant New as New version, staging slot
  participant Old as Old version, production slot
  participant Users as Customers
  Pipe->>New: Deploy and smoke test on the staging hostname
  Pipe->>New: Start the swap, apply production's settings
  New->>New: Restart and warm up, Health check path passes
  Note over New,Old: Only now does routing switch
  Users->>New: Production traffic, no cold start
  Note over Old: Old version waits, warm, in the staging slot
  opt Errors spike five minutes later
    Pipe->>Old: Swap back
    Users->>Old: Production traffic again within seconds
  end
```

**Follow-up:** *"The swap went fine, but five minutes later errors spike. How do you roll back?"*

Swap again: the old version is sitting warm in the staging slot, so rollback takes seconds. The catch is the database. If the new release changed the schema in a breaking way, the old code won't work against it. That's why schema changes must be backward-compatible (expand and contract, [Q38](#services-interview-senior)).

**Follow-up:** *"Someone discovers the staging slot was pointing at the production database. How do you prevent that?"*

Make the connection setting sticky to each slot, give each slot its own managed identity with permissions only to its own database, and check the configuration in the deployment pipeline. Defence in depth: even a wrong setting then fails with "access denied" instead of writing test data to production.

**What great candidates add:**
- Slots **share the plan's compute**, so load testing a staging slot steals capacity from production.
- Warm-up matters: configure the paths to hit so the first real user doesn't pay for JIT compilation and cache loading.

**Red flags:**
- "Slots are separate environments with their own scale." (They share the plan.)

### Q17. Blue-green vs rolling deployment: what's the difference?

**Short answer:** Rolling replaces instances gradually, old to new, in place. It's cheap, but both versions serve traffic during the rollout, and rolling back means another rollout. Blue-green stands up a complete new environment (green) next to the old one (blue), tests it, then switches all traffic at once. Rollback is an instant switch back, but you briefly need double capacity.

**Full answer:**

| | Rolling update | Blue-green |
|---|---|---|
| **How** | Replace instances a few at a time | Second full environment, then switch |
| **Extra capacity** | Little (a surge of a few instances) | Up to double, briefly |
| **Mixed versions live** | Yes, during the rollout | Only during the switch moment |
| **Rollback** | Another rollout (minutes) | Flip back (seconds) |
| **Testing before users** | Limited | Full test of green before switching |
| **Azure examples** | AKS Deployments (`maxSurge`, `maxUnavailable`) | App Service slots; Container Apps revisions switched 0% to 100%; Front Door switching origins |

A **canary** is the cautious middle path: send 5% to the new version, watch, then increase ([Chapter 9](#services-deployments), [Q37](#services-interview-senior)).

**Follow-up:** *"Which strategy would you use for the Payments service?"*

Blue-green or a canary with automatic rollback. Payments needs the fastest possible rollback and a chance to test the new version (including a real low-value transaction against the PayFlow sandbox or a test merchant) before customers touch it. And the database changes must work for both versions.

**Follow-up:** *"Both strategies run old and new code against the same database. What does that force on schema changes?"*

Every schema change must be compatible with both the current and the next version: add before you remove, and never rename in one step. That's the expand and contract pattern ([Q38](#services-interview-senior)).

**What great candidates add:**
- Rolling updates with long-lived connections (WebSockets, SignalR) need graceful draining.
- Feature flags decouple **deploy** from **release**: ship the code dark, then turn it on gradually.

**Red flags:**
- Forgetting the database entirely.
- "Blue-green means two databases." (Usually it's two app environments sharing one.)

---

## Security

### Q18. Managed identity vs connection string with a password: why prefer managed identity?

**Short answer:** A managed identity gives an Azure resource its own Microsoft Entra ID identity. Azure creates and rotates its credentials, and your code gets tokens through `DefaultAzureCredential`. No secret in configuration means nothing to leak, rotate or forget. A connection string with a password or key is a secret that *will* leak eventually, as SwiftBite learned in [Chapter 10](#services-security).

**Full answer:**

At eight million users, an engineer pushed a SQL connection string to a public GitHub repository. Within minutes, automated scanners had it. With managed identities, there's **nothing to push**.

| | System-assigned | User-assigned |
|---|---|---|
| **Lifecycle** | Created and deleted with the resource | Independent Azure resource |
| **Sharing** | One resource only | Can be attached to several resources |
| **Good for** | A single app with its own permissions | Pre-provisioned permissions, many replicas, blue-green swaps |

```csharp
// Service Bus with managed identity (shape only)
var credential = new DefaultAzureCredential();
var serviceBus = new ServiceBusClient("sb-swiftbite.servicebus.windows.net", credential);
```

```text
// Azure SQL with Microsoft Entra authentication: no password anywhere
Server=tcp:sql-swiftbite.database.windows.net;Database=orders;Authentication=Active Directory Default;
```

```sql
-- In the orders database: give the app's identity least privilege
CREATE USER [ca-ordering] FROM EXTERNAL PROVIDER;
ALTER ROLE db_datareader ADD MEMBER [ca-ordering];
ALTER ROLE db_datawriter ADD MEMBER [ca-ordering];
```

Then assign Azure roles narrowly, for example **Azure Service Bus Data Sender** on just the `order-events` topic. On a developer laptop, `DefaultAzureCredential` falls back to your own `az login` or Visual Studio identity, so the same code works everywhere.

**Follow-up:** *"What about things outside Azure, like GitHub Actions deploying to Azure?"*

Use **workload identity federation**: GitHub's OIDC token is exchanged for an Entra token for a specific app registration or managed identity, with no stored secret. The trust is scoped to the repository, branch or environment.

**Follow-up:** *"PayFlow only supports an API key. Now what?"*

Some secrets are unavoidable. Store the key in **Key Vault**, let the app read it with its managed identity, and plan rotation (see Q19 below). The goal is "**no secrets except the truly unavoidable ones, and those live only in Key Vault**".

**Follow-up:** *"Twenty Container Apps: one shared user-assigned identity or one each?"*

It's a trade-off. A shared identity is simpler (assign roles once, works across revisions) but breaks least privilege: one compromised app gets everyone's access. One identity per service is safer and the usual recommendation, ideally automated with Bicep so it isn't painful.

**What great candidates add:**
- Managed identity plus private endpoints plus RBAC is the core of a "zero-password" architecture.
- GitHub secret scanning and push protection catch leaks before they land.

**Red flags:**
- "Our repo is private, so connection strings in `appsettings.json` are fine."
- Giving the app identity Owner or Contributor "to make it work".

### Q19. What is Azure Key Vault, and how should apps use it?

**Short answer:** Key Vault is a managed, hardware-backed store for secrets, keys and certificates, with access control, audit logs, soft delete and rotation support. Apps read secrets at runtime with their managed identity, either directly or through Key Vault references in App Service, Functions or App Configuration. Secrets never live in code or in pipeline variables.

**Full answer:**

- **Use the Azure RBAC permission model.** Apps get **Key Vault Secrets User** (read only); humans and pipelines that manage secrets get **Key Vault Secrets Officer**. Nobody needs "Administrator" day to day.
- **Turn on soft delete and purge protection**, so a deleted secret or vault can be recovered.
- **Use a private endpoint** and disable public access in production.
- **Send diagnostic logs** to Log Analytics: who read which secret, when.
- **Use rotation and events:** Key Vault can raise Event Grid events such as "secret near expiry" to trigger rotation.

Ways to consume it:

```text
// App Service / Functions app setting as a Key Vault reference
PayFlow__ApiKey = @Microsoft.KeyVault(SecretUri=https://kv-swiftbite-prod.vault.azure.net/secrets/PayFlowApiKey/)
```

```csharp
// Or load secrets into .NET configuration at startup (shape only)
builder.Configuration.AddAzureKeyVault(
    new Uri("https://kv-swiftbite-prod.vault.azure.net/"),
    new DefaultAzureCredential());
```

A common pattern is one vault per application per environment, so permissions and blast radius stay small.

**Follow-up:** *"Key Vault is throttling your service. Why?"*

The app is almost certainly reading a secret **on every request**. Key Vault isn't a per-request database. Load secrets at startup or cache them with a refresh interval, or use references, which the platform caches for you.

**Follow-up:** *"How do you rotate the PayFlow API key without downtime?"*

Use two valid keys at the provider (primary and secondary). Create the new key, store it as a new secret version, let the apps pick it up (references refresh periodically, or trigger a refresh through App Configuration), confirm traffic uses the new key, and only then revoke the old one. Automate it and alert on expiry.

**What great candidates add:**
- Prefer managed identity over storing *any* Azure credential in Key Vault: the best secret is one that doesn't exist.
- Separate vaults for production and non-production, with different access.

**Red flags:**
- Fetching secrets per request.
- Giving every app access to every vault.

---

## Scale and cost

### Q20. Horizontal vs vertical scaling: what's the difference, and which do microservices prefer?

**Short answer:** Vertical scaling (scale up) means a bigger machine with more CPU and memory: simple, no code change, but it has a ceiling, often needs a restart and remains a single point of failure. Horizontal scaling (scale out) means more instances behind a load balancer: nearly unlimited and resilient, but the app must be stateless. Microservices are designed to scale out, each service independently.

**Full answer:**

On cricket-final night ([Chapter 11](#services-scale)), SwiftBite's Catalog service scaled from 4 to 60 instances to serve menus, while Payments only needed a few more. That's the superpower of independent horizontal scaling.

| | Vertical (scale up) | Horizontal (scale out) |
|---|---|---|
| **How** | Bigger SKU or tier | More instances |
| **Limit** | The largest machine available | Mostly your architecture and budget |
| **Downtime** | Often a restart | None, if done right |
| **Resilience** | Still one box | Survives instance failures |
| **Code requirements** | None | Stateless: sessions, files and locks stored outside the instance |
| **Azure examples** | App Service tier, Azure SQL vCores | App Service instance count, Container Apps replicas, AKS pods and nodes |

To scale out, an app must be **stateless**: no in-memory sessions (use tokens or Redis), no local files (use Blob Storage), and no in-memory locks (use the database or a distributed lock).

A Container Apps scale rule that adds replicas based on concurrent HTTP requests:

```bicep
// shape only
scale: {
  minReplicas: 2
  maxReplicas: 30
  rules: [
    {
      name: 'http-concurrency'
      http: { metadata: { concurrentRequests: '50' } }
    }
  ]
}
```

**Follow-up:** *"You scaled Ordering from 4 to 40 instances and the database fell over. Why?"*

The bottleneck moved. Forty instances each opening a connection pool means many times more connections and concurrent queries hitting one Azure SQL database. Fixes: right-size connection pools, add caching, use read replicas for reads, move write spikes onto a queue (**queue-based load levelling**), and scale the database tier. Always scale the app *and* check what it leans on.

**Follow-up:** *"When is vertical scaling the right answer?"*

When it's the quickest safe fix during an incident, for stateful systems that are hard to scale out (a relational primary database is the classic case), or when a workload simply needs a lot of memory on one machine. Many teams scale the database up while scaling the apps out.

**What great candidates add:**
- Always set a **maximum** replica count, or a bug (or an attack) becomes a huge bill.
- Scale on the right signal: queue length for workers, concurrency for APIs, CPU only as a fallback.

**Red flags:**
- In-memory sessions with scale-out.
- Autoscale with no upper limit.

---

## Rapid-fire round

1. **What does `202 Accepted` mean?** The request was accepted for processing, but it isn't finished yet.
2. **Which status code means "rate limited"?** 429 Too Many Requests, ideally with a `Retry-After` header.
3. **What is a poison message?** A message that fails every time it's processed, so retrying never helps.
4. **What's the W3C header that carries trace context?** `traceparent` (with optional `tracestate`).
5. **What is a sticky slot setting?** An App Service setting that stays with its slot during a swap.
6. **What is KEDA?** Kubernetes Event-driven Autoscaling: it scales on events like queue length. Container Apps uses it under the hood.
7. **What does `DefaultAzureCredential` do?** It tries a chain of credential sources (environment, managed identity, developer tools) and uses the first that works.
8. **What is a TTL?** Time-to-live: how long a cache entry or message lives before it expires.
9. **Event vs command in one line?** An event says something happened (past tense, many listeners); a command asks for something to happen (one handler).
10. **What is a circuit breaker?** A guard that stops calling a failing dependency for a while, so you fail fast and give it time to recover.

**Next:** [Interview bank · Senior (Q21–Q40)](#services-interview-senior), where the questions shift from "what is it?" to "how would you design it, and what would you trade?"

## Sources

- Microsoft Learn: Azure Architecture Center, *Cloud design patterns* (Retry, Circuit Breaker, Competing Consumers, Gateway Routing, Gateway Offloading, Gateway Aggregation, Queue-Based Load Leveling).
- Microsoft Learn: *Build resilient HTTP apps* (`Microsoft.Extensions.Http.Resilience`).
- Microsoft Learn: *Azure Monitor OpenTelemetry Distro* and *Application Insights overview*.
- Microsoft Learn: *Service Bus dead-letter queues*, *Service Bus queues, topics and subscriptions*, *Message sessions*.
- Microsoft Learn: *Health checks in ASP.NET Core*; *Monitor App Service instances using Health check*; *Health probes in Azure Container Apps*.
- Microsoft Learn: *Set up staging environments in Azure App Service* (deployment slots).
- Microsoft Learn: *Azure Functions hosting options* and *Flex Consumption plan*.
- Microsoft Learn: *Managed identities for Azure resources*; *Azure Key Vault best practices*; *Key Vault references for App Service and Azure Functions*.
- W3C: *Trace Context* recommendation.
- IETF: RFC 9110, *HTTP Semantics* (safe and idempotent methods); *The Idempotency-Key HTTP Header Field* (draft).
- Sam Newman, *Building Microservices* (2nd edition).
- Martin Fowler, *MonolithFirst* and *Microservices* articles.
