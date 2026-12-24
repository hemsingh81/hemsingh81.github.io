---
title: Interview bank · Junior and mid-level
track: Services
date: 2026-12-01
summary: Twenty basic questions on service-based architecture and Azure. Each has a short answer, a full answer based on SwiftBite, real follow-up questions, what great candidates add, and warning signs.
---

"What is a monolith, and when would you choose one?" asks the interviewer. Then it's quiet. One second. Two seconds. You know the definition, but is that what they want to hear?

After these twenty questions, you know how to begin: a short answer, then an example, then what can go wrong.

## Learning objectives

After reading this page, you'll be able to:

- Answer basic questions on monoliths, data and messaging
- Explain common safety patterns, such as retries and dead-letter queues
- Choose between common Azure services
- Structure a spoken answer and handle follow-up questions

## In short

This is part 1 of the Architect's Interview Bank: **20 basic questions (Q1–Q20)** for junior and mid-level jobs. Every question has:

- a 30-second answer;
- a full answer based on the SwiftBite story;
- the follow-up questions that interviewers really ask;
- the difference between a pass and a great answer.

Part 2 covers [Senior (Q21–Q40)](#services-interview-senior). Part 3 covers [Principal and architect (Q41–Q60)](#services-interview-principal).

## How to use this bank

Here is something most candidates never hear: **interviewers do not score definitions.** Anyone can learn "a circuit breaker stops calling a failing service" by heart. You get the job when you show that you understand *why it exists, what it costs, and what breaks when it goes wrong*.

When I am the interviewer, I listen for five things:

| What I score | What a weak answer sounds like | What a strong answer sounds like |
|---|---|---|
| **Structure** | Many facts in random order | "Let me define it, show an example, then explain the trade-offs" |
| **Trade-offs** | "X is better" | "X wins when…, but you pay with…" |
| **Azure specifics** | "Use a queue" | "Service Bus queue, with sessions for ordering and the DLQ (dead-letter queue) for poison messages (messages that always fail)" |
| **Failure thinking** | Only the path where everything works | "And when the broker (message server) is down, this happens, and we recover like this" |
| **Communication** | Many technical words mixed together | A story that an engineer *and* a product manager can follow |

### The four-step answer framework

Use this for any question that needs more than a definition. It works for juniors and principals. Only the depth is different.

For example, "Should we cache the menus?" First ask how often they change. Then say: a cache with an expiry time. The trade-off: a menu can be old for a moment. And last: what if the cache is down?

```mermaid
flowchart TB
  C["1 · Clarify<br/>What scale, which users, what constraints?"]
  D["2 · Design<br/>The simplest thing that solves it"]
  T["3 · Trade-offs<br/>What you gain and what you give up"]
  F["4 · Failure modes<br/>What breaks, how you detect it, how you recover"]
  C --> D --> T --> F
```

> **Aha!** Step 4 is where a junior becomes mid-level. Almost every candidate can describe the path where everything works.
> Very few say this without being asked: "if this call times out, the user might be charged twice. So I would add an idempotency key (a key that makes repeats safe)." Say this without being asked and you are one level higher.

### How to practise

1. Read the **short answer** aloud. Time yourself: it should take about 30 seconds.
2. Explain the **full answer** in 2–3 minutes without looking. Use SwiftBite (or your own project) as the example.
3. Ask a friend to ask you the **follow-ups** quickly. Real interviews are won or lost there.
4. Check yourself against the **red flags** (warning signs). If you would have said one of them, read the matching chapter again.

### What "junior" and "mid-level" mean here

| Level | What the interviewer expects |
|---|---|
| **Junior** | Correct definitions, one solid example, knowing that trade-offs exist |
| **Mid-level** | Correct definitions, real examples from your work, the main trade-offs, at least one way it can fail and how Azure helps |

---

## Monolith and decomposition

### Q1. What is a monolith, what are microservices, and when would you choose each?

> **The idea:** The real question is what you deploy. A monolith ships as one unit, while microservices ship separately and own their data. Choose by the problem you have, not by fashion.

**Short answer:** A monolith is one app that you deploy (release) as a whole, with all the features, usually with one shared database. Microservices split the system into small services. Each one is deployed on its own and owns its data.

Start with a well-organised monolith. Move to services when the single app becomes the thing that slows you down. The team is too big, parts need very different scaling, or people are afraid to deploy.

**Full answer:**

On launch day, SwiftBite was one ASP.NET Core app, `SwiftBite.Web`, on Azure App Service with one Azure SQL database (see [Chapter 1](#services-monolith)). Ordering, menus, payments and notifications were all in one codebase. A call from "place order" to "send confirmation" was a normal method call.

Saving an order and its payment record was one ACID transaction (all or nothing). It was simple, fast and cheap.

Then SwiftBite grew to 40 engineers and 500,000 users ([Chapter 2](#services-breaking-monolith)). Six teams waited for one shared release. The build took 50 minutes. A bug in Promotions broke checkout. That is the moment when the choice changes.

| Dimension | Monolith | Microservices |
|---|---|---|
| **Deployment** | One unit; every change ships everything | Each service ships on its own schedule |
| **Scaling** | Scale the whole app, even if only menus are busy | Scale only the hot service (Catalog at dinner time) |
| **Data** | One database, ACID transactions everywhere | Database per service, eventual consistency between them |
| **Failure isolation** | One memory leak can bring down everything | A failing service can be kept apart (if you design for it) |
| **Team autonomy** (freedom) | Teams get in each other's way | Teams own services from start to end |
| **Operational cost** | One thing to deploy, monitor and secure | Many pipelines, dashboards, identities and networks |
| **Debugging** | One stack trace, one log file | You need distributed tracing ([Chapter 4](#services-observability)) |
| **Calls between parts** | Inside one process, nanoseconds, never "timeout" | Network calls: delay, timeouts, retries, partial failure |

There is a middle way that most companies should try first: the **modular monolith**. It is one app, with strict internal modules. There is also **service-based architecture**: a few large services (say 4–8), sometimes still sharing one database, before going to very small services.

**Signs that it is time to split:**

- many teams wait for one release;
- parts have very different load;
- one bug brings everything down;
- builds take very long;
- one part has special legal or security rules (Payments and card data).

**Signs to stay as you are:** a small team and a business area you do not understand yet. Also no CI/CD (automatic build and release), automation or observability (ability to see what happens inside). Microservices without these become a distributed monolith: all the problems of both.

**Follow-up:** *"Your startup has five developers. The CEO read a blog post and wants microservices. What do you say?"*

I would say: "Let's get the *benefit* without the *extra cost*." Build a modular monolith with clear module borders and one deploy. Add good CI/CD, tests and Application Insights from day one. Define the borders (Ordering, Catalog, Payments), so it is cheap to take one out later.

Then agree when to think again. Examples: more than three teams, one module with ten times the load of the others, or release conflicts every week. Five developers who run 15 services spend their week on infrastructure, not features.

**Follow-up:** *"What exactly is a modular monolith, and why do people call it the best of both worlds?"*

It is one app that is deployed as a whole, but split inside into modules with strict borders. Each module is a separate project, uses `internal` types and owns its own tables (ideally its own schema).

Modules talk only through public interfaces or events inside the app. You keep ACID transactions, one deployment and easy debugging, but your code already looks like services. You can protect the borders with architecture tests (for example NetArchTest or ArchUnitNET). Then nobody can quietly use another module's tables.

**Follow-up:** *"Is 'micro' about the number of lines of code?"*

No. It is about **independent deployability** (you can release it on its own) and owning **one business capability** (one thing the business does). A service can be 500 lines or 50,000. The right size is "one team can own it, and changing it rarely forces changes somewhere else."

**What great candidates add:**
- Conway's law: your system design will copy your team structure, so design both together.
- Microservices are a tool for **growing the organisation**, as much as a technical tool.
- The things you need first (automation, observability, mature on-call) come *before* the split, not after.

**Red flags:**
- "Microservices are always better" or "monoliths don't scale".
- Sizing services by lines of code, or one service per database table.
- No mention of data: splitting code but not data is the classic trap.

---

## Data

"May data be old?" asks Anita. The candidate shakes their head. "Never. Data must always be right."

"Always? Even the number of stars that a restaurant has?"

"No. The stars may be a minute old. But the price must be right when I pay."

The first answer was one rule for everything. The second asks what a delay would harm.

### Q2. What does "eventual consistency" mean, and where would you accept it?

> **The idea:** When data is copied to several places, the copies change at different moments. Ask one thing: does a short delay cause harm here?

**Short answer:** Copies of data in different places do not match at once. When updates stop, they all become the same value. Accept this where a short delay does no harm (menus, ratings, dashboards, suggestions).

Do not accept it at the exact moment when a decision depends on correct data (charging money, confirming stock). At that moment, check again with the source of truth (the main data).

**Full answer:**

In SwiftBite's monolith, Spice Route Kitchen could change the price of its butter chicken with one `UPDATE`, and it changed everywhere at once. That is **strong consistency**: one database, one transaction.

After the split ([Chapter 3](#services-data)), Catalog owns the menu in its own Azure SQL database and publishes a `MenuItemPriceChanged` event. A read model (a copy built for reading) in Cosmos DB, which the mobile app really reads, updates a moment later. In that moment, a customer might see the old price. That is **eventual consistency**.

| Where it is fine | Where it is not (without extra care) |
|---|---|
| Menu shown in the app | The price actually charged at checkout |
| Restaurant ratings | A customer's wallet balance |
| Rider's position on the map | Whether an order was paid |
| Analytics dashboards | Whether a promo code has already been used |

**How to make eventual consistency safe:**
- **Check again at the decision point.** When the order is placed, Ordering reads the price again from Catalog (or uses a price token). So an old value never becomes a wrong charge.
- **Show honest states.** "Payment processing…" is true. "Paid!" before you know is not.
- **Read your own writes.** Users expect to see their *own* change at once (see the follow-up).
- **Idempotent consumers and version numbers**, so events that arrive twice or in the wrong order do not damage data.

**Follow-up:** *"A customer updates their address and immediately places an order, but the order uses the old address. How do you fix it?"*

That breaks the **read-your-own-writes** promise. There are three options:

- The app sends the address it just saved as part of the order request.
- For this one field, Ordering reads from the owner (Customer Accounts), not from a copy that is behind.
- With Cosmos DB, use **session consistency** and send the session token, so users always see their own writes.

It is fine if other users see the change a second later. *This* user must see it now.

**Follow-up:** *"How long is 'eventually'?"*

Do not guess; measure it. Track the time from when the event was put in the queue to when the read model applied it, and the replication lag (how far copies are behind). Set a target such as "99% of updates visible within 2 seconds", and alert when you miss it.

Normally it takes milliseconds to seconds. During a failure (a consumer down for an hour) there is no limit, so the design must handle that too.

**What great candidates add:**
- Consistency is a **business decision**, not only a technical one. Ask the product owner "how old can this data be?"
- Sometimes you **fix it afterwards** instead of preventing it: refund an item that was sold twice, rather than lock the whole menu.

**Red flags:**
- "Eventual consistency means the data might be wrong for ever."
- Using it for money with no second check and no way to fix mistakes.

### Q3. Explain caching. What is cache-aside, and what can go wrong?

> **The idea:** A cache keeps a nearby copy of data you read often. It saves work, but the copy can become old.

**Short answer:** A cache keeps a copy of often-read data in fast storage (memory or Redis). This makes answers faster and reduces database load. With cache-aside, the app checks the cache first.

If the data is not there (a miss), it reads the database and saves the result with an expiry time (TTL). On a write, it updates the database and removes the cached entry. Problems come from old data, stampedes (many requests rebuilding the same data at once) when popular keys expire, and the system starting to depend on the cache.

**Full answer:**

At one million users, **about 90% of SwiftBite's database load was menu reads** ([Chapter 3](#services-data)). Menus change a few times a day but are read millions of times. They are perfect for a cache.

There are caches at several layers:

| Layer | Azure / .NET option | Good for |
|---|---|---|
| Edge / CDN | Azure Front Door caching | Images, static menu JSON, public pages |
| Gateway | API Management `cache-lookup` / `cache-store` | Identical GET responses for many users |
| In-process (L1) | `IMemoryCache` | Ultra-fast, per instance, small data |
| Distributed (L2) | Azure Managed Redis | Shared by all copies of the app, stays after deploys |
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

Here are the read path and the write path, side by side:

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
| **Stampede** | A popular key expires, and 1,000 requests hit the database at once | Join the requests into one, locks, random TTLs |
| **Hot key** | One famous restaurant's menu overloads one Redis shard (part) | A local L1 copy, copies of the key |
| **Cache outage** | Redis is down, the database suddenly gets 10x load and fails | Treat the cache as optional; protect the database |
| **Wrong key** | User A sees User B's basket | Never cache per-user data under shared keys |

**Follow-up:** *"Redis goes down at the dinner peak. What happens?"*

If the code requires the cache, every request goes to Azure SQL and the database fails. So a cache causes an outage. The design should treat the cache only as a speed improvement:

- short timeouts on cache calls;
- a circuit breaker, so you stop waiting for a dead Redis;
- a local memory cache (L1) that keeps serving the most popular keys;
- rate limiting or load shedding (refusing some requests) to protect the database.

Use a zone-redundant Redis with replicas so this happens rarely, and set an alert on it.

**Follow-up:** *"How do you stop 1,000 requests all rebuilding the same expired key?"*

Request coalescing: only one caller rebuilds, and the others wait for that result. `HybridCache` does this for you inside one app copy. Add jitter (a random part) to TTLs so keys do not all expire together. For the busiest keys, think about refresh-ahead (rebuild shortly before expiry).

**Follow-up:** *"What should you never cache?"*

Anything where old data is dangerous at the moment of a decision (payment status, stock at checkout). Also personal or sensitive data under a key that is not limited to that user.

**What great candidates add:**
- Measure the **hit ratio** (share of requests answered by the cache). A cache with 20% hits is mostly extra work: for example, 80 of 100 reads still go to the database.
- Put versions in your keys (`menu:v2:{id}`). Then, when the data shape changes, new code does not read old entries.

**Red flags:**
- "Cache everything forever."
- No TTL, or the cache treated as the source of truth.

---

## Observability

"Geeta's checkout failed. How do you find out why?" asks Anita.

"I'd look in the log," says the candidate.

"In which one? Twelve services wrote errors in that minute."

A thin answer names a tool. A good one says how you find **one** customer in all those lines.

### Q4. What is a correlation ID, and why do distributed systems need one?

> **The idea:** One request leaves log lines in many services. A shared ID is the label that lets you collect all of them.

**Short answer:** A unique ID for one user request. It is passed on at every step (HTTP headers, message properties) and written into every log line and span (one timed step). Then you can find everything that happened for that request in all services.

Today the standard is the W3C Trace Context trace ID, sent in the `traceparent` header.

**Full answer:**

Saturday night at two million users ([Chapter 4](#services-observability)): Geeta's checkout fails. **Twelve services logged errors.** There were 40,000 error lines in that minute. Which belong to *her* request? Without a shared ID, engineers matched times by hand for three hours.

In the monolith, this was easy: one process, one log file, and ASP.NET Core's `HttpContext.TraceIdentifier` connected the lines. In a distributed system, the ID has to **travel**.

A `traceparent` header looks like this:

```text
traceparent: 00-4bf92f3577b34da6a3ce929d0e0e4736-00f067aa0ba902b7-01
             │  │                                │                └ flags (01 = sampled)
             │  │                                └ parent span ID (this hop)
             │  └ trace ID (the same for the whole request)
             └ version
```

How it flows in .NET on Azure:
- **ASP.NET Core and `HttpClient`** create and pass on `traceparent` automatically when OpenTelemetry (a standard for traces) is turned on (`builder.Services.AddOpenTelemetry().UseAzureMonitor()`).
- **Azure Service Bus SDK** puts the trace data into the message's application properties, so the consumer continues the same trace.
- **`ILogger`** log lines automatically get the current `TraceId` and `SpanId`, so logs and traces match.

Then one KQL query in Log Analytics finds everything about Geeta's request:

```kusto
union AppRequests, AppDependencies, AppExceptions, AppTraces
| where OperationId == "4bf92f3577b34da6a3ce929d0e0e4736"
| project TimeGenerated, AppRoleName, ItemType = Type, Name, Success, ResultCode, Message
| order by TimeGenerated asc
```

> **Aha!** The trace ID tells you *which request*. A **business ID** (the order number ORD-7781) tells you *which customer's story*. Log both. Add `OrderId` as a span attribute or log scope, so support can search by the number that customers really tell them.

**Follow-up:** *"Where does the ID get created?"*

At the edge: the first part that sees the request (the gateway or the first service) creates it if none arrived. The mobile app can send one too. Accept it if it has the right format, but do not trust it for anything about security.

Azure Front Door also adds its own `X-Azure-Ref` reference. Logging it helps when you look for problems at the edge.

**Follow-up:** *"How does the ID survive a hop through a message queue?"*

It travels in the message's application properties (`traceparent`, or `Diagnostic-Id` in older SDKs). The consumer reads it and starts a new span. Its parent (or link) is the sender's span.

Azure SDKs do this automatically. But **custom** messaging code must copy it itself. Forgetting this is the most common reason why traces "break" at the queue.

**Follow-up:** *"Should you return the ID to the client?"*

Yes. Return the trace ID in a response header and show it on error screens ("Something went wrong. Reference: 4bf92f35…"). When Geeta calls support, they paste it into Log Analytics and see her whole journey in seconds.

**What great candidates add:**
- The difference between a **trace** (the whole request) and a **span** (one step inside it).
- **Sampling** (keeping only some data) must keep or drop *whole* traces, not random spans (see [Q26](#services-interview-senior)).

**Red flags:**
- Each service creating its own new GUID. That does not connect anything.
- "We correlate by timestamp."

### Q5. What does Application Insights give you out of the box?

> **The idea:** Application Insights watches your running app for you. It records requests, errors and calls to other systems, so you can see what is slow or broken.

**Short answer:** Application Insights is the application performance monitoring (APM) part of Azure Monitor. It collects requests, dependencies (calls to other systems), exceptions (errors), logs and metrics. It shows them as an Application Map, end-to-end transaction views, live metrics, availability tests and alerts.

You can query all of it with KQL in a Log Analytics workspace. With the Azure Monitor OpenTelemetry Distro, you turn it on with one line of code.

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
| **Traces (logs)** | `ILogger` output, correlated to requests | The log lines of Geeta's failed checkout |
| **Custom events and metrics** | Business signals | Orders per minute, payment success rate |
| **Application Map** | Services and dependencies as a live diagram | Which service is red right now |
| **Transaction search / end-to-end view** | One request across all services, as a timeline | The 12-service checkout trace |
| **Live Metrics** | A live view during a deploy or incident | Watching the error rate during a canary (a small first release) |
| **Availability tests** | Test requests from several Azure regions | "Can checkout be reached from outside?" |
| **Alerts, smart detection, workbooks** | Notifications and dashboards | Call the on-call person when failures jump |

With **workspace-based** Application Insights, the data goes into Log Analytics tables (`AppRequests`, `AppDependencies`, `AppExceptions`, `AppTraces`). So you can join it with platform logs from Container Apps, API Management or SQL.

**Follow-up:** *"The monitoring bill doubled after you enabled Application Insights everywhere. Why, and what do you do?"*

It is the amount of data sent in. The usual causes are debug logs in production, every health check request being recorded, very talkative dependencies and very large custom properties. The fixes:

- sampling for traces;
- a minimum log level for each category;
- removing health check requests;
- cheaper table plans for very detailed logs;
- retention settings (how long data is kept);
- a daily limit as a last choice. A limit *throws data away*, so it is a safety net, not a plan.

[Chapter 11](#services-scale) covers the cost side.

**Follow-up:** *"What's the difference between Azure Monitor, Log Analytics and Application Insights?"*

Azure Monitor is the overall service. A Log Analytics workspace is the data store plus the KQL query engine. Application Insights is the APM layer on top. In workspace-based mode it keeps its data in that workspace.

**What great candidates add:**
- Add business facts as attributes (`OrderId`, `RestaurantId`, app version), so you can split failures by what matters.
- Never put personal data or secrets in telemetry (the data the app sends about itself).
- Ingestion (sending data in) can use Microsoft Entra ID sign-in, so random clients cannot send fake data.

**Red flags:**
- "We look at log files on the server."
- Logging full request bodies with customer data.

### Q6. What are health checks, and what's the difference between liveness and readiness?

> **The idea:** The platform needs to ask two different things. Should it restart this copy, and should it send traffic to it?

**Short answer:** Health checks are addresses the platform calls to decide whether a copy of the app should receive traffic or be restarted. **Liveness** asks "is this process alive, or stuck?", and a failure causes a restart.

**Readiness** asks "can it serve traffic right now?", and a failure removes it from the traffic list. Keep liveness simple. Check other systems in readiness only with great care. For example, a copy that is still filling its cache is alive, but not ready.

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
| **Readiness** | Can it take traffic now? | Stop sending traffic | Container Apps and AKS readiness probes; App Service Health check removes copies from the load balancer |
| **Startup** | Has it finished starting? | Wait, do not kill it yet | Container Apps and AKS startup probes |
| **External** | Can customers reach it? | Alert, or fail over the region | Application Insights availability tests; Front Door origin health probes |

> **Production war story:** SwiftBite's Ordering readiness check once called PayFlow. One evening PayFlow became slow. Every Ordering copy reported "not ready", and the load balancer removed *all* of them. A partly slow PayFlow became a complete Ordering outage, **caused by the health check**.
>
> The lesson: readiness should check what *this copy* needs to work, never optional or outside systems.

**Follow-up:** *"Should the health check verify the database?"*

Never in liveness: a short database problem would restart every copy again and again. In readiness it depends. Say all copies share one database.

If readiness fails when the database is down, every copy is removed. A fast, friendly error message is often better. If the check is useful, keep it light, give it a short timeout and keep its result for a few seconds.

**Follow-up:** *"What's a startup probe for?"*

Apps that start slowly (filling caches, loading models) would fail liveness while starting and be killed again and again. A startup probe tells the platform "do not run liveness until I have started."

**What great candidates add:**
- Health endpoints should not show details (versions, connection strings) to the internet.
- App Service's Health check feature only helps if you run at least two copies.

**Red flags:**
- A health endpoint that always returns 200.
- Deep checks of other systems in liveness.

---

## Resilience

"The payment call gets no answer. What do you do?" asks Anita.

"I'd try again," says the candidate. That isn't wrong, and Anita waits.

"Hmm. If PayFlow already took the money, Geeta pays twice. So first I need to know that a repeat is safe."

Nobody asked for that. It makes the answer strong.

### Q7. Which HTTP methods are idempotent, and why does it matter?

> **The idea:** A network can fail after the server has done the work. Then the client tries again, so you must know which operations are safe to repeat.

**Short answer:** Idempotent means that doing an operation once or many times leaves the server in the same state. In the HTTP standard, GET, HEAD, OPTIONS, TRACE, PUT and DELETE are idempotent. POST is not, and PATCH is not guaranteed.

This matters because networks fail and clients try again. Only idempotent operations are safe to repeat without thinking.

**Full answer:**

| Method | Safe (no state change)? | Idempotent? | SwiftBite example |
|---|---|---|---|
| GET | Yes | Yes | Get the menu |
| HEAD / OPTIONS | Yes | Yes | CORS preflight |
| PUT | No | Yes | Set delivery instructions to "leave at door" |
| DELETE | No | Yes | Remove an item from the basket |
| POST | No | **No** | Place order, charge card |
| PATCH | No | Not guaranteed | Depends on the patch: "set" yes, "add 1" no |

Idempotent is about **state**, not the response. `DELETE /basket/items/42` returns 204 the first time and 404 the second time, but the basket ends up the same.

[Chapter 5](#services-resilience) starts with an expensive example. PayFlow timed out, the client retried the **POST**, and Geeta was charged twice for ORD-7781. The fix is to make POST idempotent with an **idempotency key** (a unique ID for one action).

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

Here is what the key gives you when a response is lost:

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

The PUT sets the tip to 5 however many times you send it, so it is idempotent. The increment adds each time, so it is not: three retries give the rider a 15 tip. Where you can, design APIs that **set a value**.

**Follow-up:** *"Where does the client get the idempotency key?"*

The client creates a UUID (a unique ID) for each **logical action** (one tap on "Place order"). It uses the same one for every retry of *that* action. A really new order gets a new key. If a new key is made for every HTTP attempt, it protects nothing.

**Follow-up:** *"Who else must honour the key?"*

Everyone further down the line. Pass a key to PayFlow (payment providers support idempotency keys for this reason), and make message consumers idempotent too. If one layer is idempotent but the layer below is not, the customer can still be charged twice.

**What great candidates add:**
- There is an IETF draft (a proposed standard) for the `Idempotency-Key` HTTP header.
- The same key with a *different* body should be rejected, not silently answered again.

**Red flags:**
- "We just turn off retries." (Then timeouts become lost orders instead of double orders.)
- Confusing "safe" with "idempotent".

### Q8. What is retry with exponential backoff and jitter? When should you not retry?

> **The idea:** Some failures pass if you wait a moment. Waiting longer each time, with a little randomness, avoids a crowd of retries. Other errors will never pass.

**Short answer:** Retry temporary failures, waiting longer between attempts (for example 0.5 s, 1 s, 2 s). Add random "jitter" so that thousands of clients do not all retry at the same moment. Do not retry:

- permanent errors (400, 401, 403, 404, validation failures);
- non-idempotent operations without an idempotency key;
- a system that is clearly down. Stopping calls to a dead system is the circuit breaker's job.

**Full answer:**

**Transient** (temporary, worth retrying): timeouts, connection resets, 408, 429 (obey `Retry-After`), 500, 502, 503, 504.
**Permanent** (retrying only wastes time): 400, 401, 403, 404, 409, 422.

In modern .NET you rarely write this yourself. `Microsoft.Extensions.Http.Resilience` (built on Polly v8, a resilience library) gives you a tested pipeline:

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

> **Watch out!** Azure SDK clients (Service Bus, Cosmos DB, Storage, Key Vault) **already retry** with their own rules. Putting another retry loop around them multiplies the attempts. Change the SDK's settings instead.

**Follow-up:** *"Three layers each retry three times. What happens during an outage?"*

Each layer makes four attempts (one plus three retries). So the lowest system sees 4 × 4 × 4 = **64 calls for one user request**, just when it is struggling. That is a retry storm (too many retries at once).

It stops a recovering service from coming back. Retry in **one** layer only (usually the one closest to the failing call). Let the others fail quickly.

Use retry budgets (limit retries to a percentage of traffic).

**Follow-up:** *"PayFlow returns 429 with `Retry-After: 10`. Your policy says retry after 2 seconds. Which wins?"*

`Retry-After` wins: the server tells you exactly when it can cope. The .NET resilience handler can obey the header. If you retry sooner, you are limited more strongly or blocked.

**Follow-up:** *"How do you test your retry logic?"*

Add faults on purpose. Polly v8 has chaos strategies (adding faults, delays and false results) that you can switch on in test environments. Azure Chaos Studio can add faults to real Azure resources. Then check in Application Insights: the attempts, the waits and the final result.

**What great candidates add:**
- A **total time budget**: three retries of a 10-second call means a user waits 40 seconds. Is that acceptable?
- Retries and idempotency go together: never use one without the other.

**Red flags:**
- Retries with no limit, or immediate retries in a tight loop.
- Retrying 400s "just in case".

### Q9. What is a dead-letter queue (DLQ), and what do you do with messages that land there?

> **The idea:** Some messages fail every time. Moving them aside lets the other messages continue, and you can study the bad one later.

**Short answer:** A DLQ is a side queue for messages that could not be processed: too many failed tries, expired, or rejected on purpose. It stops one "poison" message (one that always fails) from blocking a queue or looping for ever.

You set an alert on it, find the cause and fix it. Then you choose to send the messages again or delete them.

**Full answer:**

In **Azure Service Bus**, every queue and every topic subscription has a built-in dead-letter sub-queue (`<queue>/$deadletterqueue`). Messages go there when:
- the delivery count exceeds `MaxDeliveryCount`,
- the message's time-to-live expires (if dead-lettering on expiry is enabled),
- a subscription filter fails to evaluate, or
- your code dead-letters it explicitly, with a reason.

A SwiftBite example: the Notifications service receives an `OrderPlaced` event with a badly written phone number. Retrying will never fix it. So move it to the DLQ at once, with a reason:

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
| **Event Hubs** | No DLQ: it is a log. You build your own "parking" stream or store |

**Running it in production:**
1. **Alert** on the count of dead-lettered messages. If nobody watches a DLQ, messages disappear without anyone knowing.
2. **Triage** (sort and check) with a runbook (step-by-step guide): read the reason, the content and the trace ID.
3. **Fix** the cause (code bug, bad data, missing configuration).
4. **Replay** with a tool that sends the message to the main queue again, or **discard** it on purpose and record why.

Here is the life of one Service Bus message. It shows both ways into the DLQ and both ways out:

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

Not without checking. First release the fix and test it with a few messages. Check that consumers are idempotent (some messages may have half worked).

Then send them again in batches with a speed limit, so you do not flood the services behind. Also check if they still make sense. A message "Your rider is 2 minutes away" from six hours ago should be **thrown away**, not sent.

**Follow-up:** *"How do you treat transient failures differently from poison messages?"*

Transient (the database is away for a short time): let the message be tried again (abandon it, or schedule it again with backoff). Poison (data that can never be processed): move it to the DLQ at once with a clear reason. Trying ten times helps nobody.

**What great candidates add:**
- Messages in the DLQ do not expire by themselves, so set a rule for keeping and cleaning them.
- Every message type needs a named owner for its DLQ.

**Red flags:**
- "We never look at it."
- Catching every error and marking the message as done so "the queue stays clean" (this silently loses orders).

---

## Messaging

"I'd send messages everywhere," says a candidate. "Then no service ever waits."

"Geeta wants to know if her promo code works," says Anita. "Is that a message too?"

"No, she's looking at the screen. There I'd ask directly. But nobody has to wait for an SMS before the kitchen may cook."

So ask who is waiting for the answer. Then the choice is easy.

### Q10. Synchronous vs asynchronous communication: what's the difference, and when do you use each?

> **The idea:** The key difference is waiting. In a synchronous call you wait for the answer; with a message you carry on.

**Short answer:** With synchronous calls, the caller sends a request and waits for the answer (HTTP, gRPC). It is simple and immediate, but if the other service is slow or down, so is the caller.

With asynchronous messages, the caller sends a message or event and continues (Service Bus, Event Grid). The services are less tied together and survive failures better. But the result arrives later, and debugging is harder.

Use sync when you need an answer now. Use async for extra effects and work that can happen later.

**Full answer:**

[Chapter 6](#services-messaging)'s crisis happened at four million users. Checkout called Catalog, which called Delivery, which called Notifications, all synchronously. Notifications had an outage, and **nobody could place an order**. Confirming an order was waiting for an SMS to be sent.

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

> **Aha!** Along a synchronous chain, availability multiplies. Four services that are each up 99.9% of the time give a chain that is up about 99.6% of the time (0.999 × 0.999 × 0.999 × 0.999). Every synchronous step you add makes the whole chain less reliable.

| | Synchronous (REST, gRPC) | Asynchronous (queues, topics, events) |
|---|---|---|
| **Coupling in time** | Both must be up at the same time | Sender and receiver are independent |
| **Answer** | Immediate | Later (or never, if you don't track it) |
| **Failure** | If the other service is down, the caller fails | Messages wait until the receiver recovers |
| **Load spikes** | Go straight through | The queue holds them (load levelling) |
| **Debugging** | Simple call stack | Needs tracing through the broker |
| **Best for** | Queries needing a result now | Commands and side effects that can wait |

**Follow-up:** *"The mobile app needs to know the order was placed. If you go async, how does the user get the result?"*

Accept the request synchronously and process it asynchronously. `POST /orders` returns **202 Accepted** with the order ID and the status "Pending". The app then gets news in one of two ways.

It asks `GET /orders/{id}` again and again (polling). Or the server pushes it (SignalR, Azure Web PubSub, or a phone notification) when the status changes to "Confirmed".

**Follow-up:** *"So is calling another service over HTTP always bad?"*

No. Reading data that you need right now (a live price, a promo code check) is a fine synchronous call, with timeouts, caching and a circuit breaker. Problems come from **long chains** and from **using synchronous calls for extra effects** that could have been events.

**What great candidates add:**
- Request and reply over messaging also exist (reply queues, correlation IDs), when you need async *and* an answer.
- Async moves the difficulty: from "is it up?" to "did it happen, and in what order?"

**Red flags:**
- "Make everything async" (then simple lookups need a message broker and a state machine).
- "Async is faster." (It survives failures better; it is not faster for one request.)

### Q11. What's the difference between a queue and a topic?

> **The idea:** Think about who receives a message. A queue gives it to one worker, and a topic gives a copy to every subscriber.

**Short answer:** A queue is point-to-point: **one** consumer processes each message, and several copies of the consumer share the work. A topic is publish–subscribe: each message is copied to **every** subscription, so several independent consumers each get their own copy. In Azure Service Bus, these are queues and topics with subscriptions.

**Full answer:**

SwiftBite uses both:
- **Queue** `dispatch-requests`: ten Delivery worker copies compete for messages. Each delivery is assigned exactly once. This is the **competing consumers** pattern.
- **Topic** `order-events` with subscriptions `notifications`, `promotions`, `delivery` and `analytics`: every service that wants it gets its own copy of `OrderPlaced`. They do not know about each other.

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
| **Scaling** | Add consumer copies to share the load | Each subscription scales its own consumers |
| **Typical message** | Command: "Assign a rider to ORD-7781" | Event: "ORD-7781 was placed" |
| **Filtering** | Not needed | SQL or correlation filters per subscription |

Service Bus subscriptions can **filter** messages. For example, the `vip-notifications` subscription only receives events where `CustomerTier = 'Gold'`.

**Follow-up:** *"How do you guarantee ordering for all messages about the same order?"*

Use Service Bus **sessions** with `SessionId = OrderId`. Messages in a session arrive in order, and only one consumer handles a session at a time. Different orders are still processed at the same time. (In Event Hubs, you do the same by using the order ID as the partition key.)

**Follow-up:** *"A new service subscribes next month. Does it get the old messages?"*

No. A Service Bus subscription only receives messages published after it was created. If you need to replay old events, use Event Hubs (which keeps events for a set time) or an event store.

**What great candidates add:**
- Naming rules: commands are instructions ("AssignRider"); events are in the past tense ("OrderPlaced").
- Event Grid topics (which push events) and Event Hubs (a stream that consumer groups read) are other kinds of pub/sub; see [Q31](#services-interview-senior).

**Red flags:**
- Thinking that subscribers to a topic *share* messages like a queue.
- Using a topic for a command that must be handled exactly once by one service.

---

## Gateways and APIs

### Q12. REST vs gRPC: when would you choose each?

> **The idea:** Both let services talk. REST is easy to use from anywhere, while gRPC is compact and fast between your own services.

**Short answer:** REST (HTTP + JSON) works everywhere, is easy to read, can be cached and works in every browser. So it is right for public, partner and web APIs. gRPC (HTTP/2 + Protocol Buffers) is small, fast, strongly typed with generated client code, and supports streaming (a continuous flow of messages).

So it is very good for busy internal calls between services. Browsers need gRPC-Web to use it.

**Full answer:**

| | REST | gRPC |
|---|---|---|
| **Format** | JSON text | Protobuf binary (smaller, faster to parse) |
| **Transport** | HTTP/1.1 or HTTP/2 | HTTP/2 |
| **Contract** (the agreed API shape) | OpenAPI (optional, often falls out of date) | `.proto` file (required, code is generated) |
| **Streaming** | Workarounds (SSE, WebSockets) | Built in: server, client and bidirectional |
| **Browser support** | Native | Needs gRPC-Web |
| **Caching** | HTTP caching, CDNs, APIM cache | Cannot use HTTP caching |
| **Debugging** | curl, browser dev tools | Special tools (grpcurl, Postman) |
| **Best for** | Public, partner and mobile APIs | Internal, high-volume, streaming |

SwiftBite keeps its **public mobile and partner APIs as REST** behind API Management. Inside, Delivery streams rider locations to the tracking service with gRPC:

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

In .NET, `Grpc.AspNetCore` hosts it. It needs **HTTP/2 from end to end**. On Azure Container Apps you set the app's ingress (incoming traffic) transport to HTTP/2, and AKS supports it directly. Check that every gateway and load balancer on the way supports gRPC before you decide.

**Follow-up:** *"Can you expose the same service as both gRPC and REST?"*

Yes. ASP.NET Core's **gRPC JSON transcoding** (translation) maps gRPC methods to REST endpoints using HTTP notes in the `.proto` file. So internal callers get gRPC and outside callers get JSON.

**Follow-up:** *"How do you version gRPC contracts safely?"*

Add new fields (old clients ignore them). Never reuse or renumber a field; mark removed numbers as `reserved`. For a change that really breaks clients, add a new service or package version (`swiftbite.delivery.v2`) and run both until the clients have moved.

**What great candidates add:**
- GraphQL is a third choice. It is useful when a screen needs data combined in flexible ways.
- Contract-first design (write OpenAPI or proto first, then code) stops the two drifting apart.

**Red flags:**
- "gRPC is faster, so use it everywhere," including public browser APIs.

### Q13. What does an API gateway do, and why not let clients call services directly?

> **The idea:** Clients should not need to know how your services are arranged. A gateway gives them one door and handles shared checks there.

**Short answer:** An API gateway is the single front door for clients. It sends requests to the right service. It also handles shared concerns: authentication, rate limiting, TLS, caching, changing requests, versioning and usage data.

Without one, clients depend on how your services are laid out, and every service builds security again. On Azure the gateway is API Management, usually behind Azure Front Door.

**Full answer:**

At five million users ([Chapter 7](#services-gateways)), SwiftBite's mobile app called **nine services directly**. Every service wrote its own token checks (three of them slightly wrong). A scraper (a program that copies data) kept hitting the menu API. Moving a service meant releasing a new app version and waiting weeks for users to update.

```mermaid
flowchart TB
  M["Mobile and web apps"] --> FD["Azure Front Door + WAF<br/>global edge, TLS, DDoS, caching"]
  P["Partner restaurants"] --> FD
  FD --> APIM["API Management<br/>auth, rate limits, routing, versions"]
  APIM --> ORD["Ordering"]
  APIM --> CAT["Catalog"]
  APIM --> DEL["Delivery"]
```

Here is a small part of an APIM policy that checks the token and limits the request rate of each caller:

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
| **Azure Front Door** | Global entry point: edge locations near users, TLS, WAF, caching, routing between regions |
| **API Management** | The API product layer: sign-in, keys, usage limits, changing requests, versions, developer website |
| **Load balancer / Application Gateway** | Spreads traffic over copies in one region (Layer 4 or Layer 7, network or HTTP level) |

The Azure Architecture Center names three gateway jobs. They are **routing** (one address, many services) and **offloading** (sign-in, TLS and rate limits in one place). The third is **aggregation** (joining several calls into one).

**Follow-up:** *"Isn't the gateway a single point of failure?"*

It is one *logical* entry point, so you make several physical copies of it. Use APIM with several units across availability zones (and several regions on Premium), behind Front Door. Keep it stateless and keep business logic out of it. Then it is easy to scale and hard to break.

**Follow-up:** *"What's the difference between an API gateway and a Backend for Frontend?"*

The gateway is general: it handles shared concerns for all clients. A BFF (Backend for Frontend) is made for one client. It is a small backend that shapes and combines data for one screen (the mobile app's home screen in one call). BFFs usually sit *behind* the gateway. [Q33](#services-interview-senior) goes deeper.

**What great candidates add:**
- Gateways hide internal changes: you can split, join or move services without breaking clients.
- Gateway settings are code: keep policies in Git and release them through a pipeline.

**Red flags:**
- Putting order or pricing logic into gateway policies.
- "The gateway checks the token, so services don't need to." (See [Q39](#services-interview-senior).)

---

## Compute

### Q14. Azure App Service vs Azure Functions: when do you use each?

> **The idea:** Ask what starts the code. A web app waits for requests all the time, while a function runs when an event arrives.

**Short answer:** App Service runs web apps and APIs that are always on, on a plan that you pay for per server. It has deployment slots, autoscale and long requests. Functions run code when an event happens (HTTP, queue, timer, Event Grid, Cosmos DB change feed).

On consumption-style plans they can scale to zero and you pay for each run. APIs with steady traffic fit App Service (or Container Apps). Code that reacts to events with uneven traffic fits Functions. For example, the menu image resizer starts when a restaurant uploads a photo.

**Full answer:**

| | App Service | Azure Functions |
|---|---|---|
| **Programming model** | A normal web app or API | Functions connected to triggers and bindings |
| **Scaling** | Instances on a plan; autoscale rules | Event-driven; can scale to zero |
| **Cost model** | Pay for the plan, used or not | Consumption-style: per execution and resources; Premium and Dedicated: per instance |
| **Cold start** (slow first request) | None (always on) | Possible when starting from zero; reduced with always-ready or pre-warmed instances |
| **Long-running work** | Fine for web requests; background via WebJobs | Execution limits vary by plan; use Durable Functions for workflows |
| **Best for** | Web apps, APIs, portals | Queue processing, timers, file handling, webhooks |

**Functions hosting plans:**
- **Flex Consumption** (generally available, Linux only): scales by events, with optional always-ready instances and VNet support.
- **Premium:** pre-warmed instances (started early), VNet integration, no cold start.
- **Dedicated:** runs on an App Service plan that you already pay for.
- **Consumption:** the original plan. The Linux Consumption option retires on **30 September 2028**, so new Linux work should use Flex Consumption.

SwiftBite's choices: the **Partner Portal** runs on App Service (steady traffic, deployment slots). The **notification sender** and the **menu image resizer** run on Functions:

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

With identity-based connections, `ServiceBus` can point to the namespace and use the function's managed identity. So there is no connection string with a key.

**Follow-up:** *"A function needs to run a 20-minute job. Any problem?"*

Possibly. The time limit depends on the plan, so check it. For long work, use **Durable Functions** (workflows that save their progress and can split and join work). Or use a Premium or Dedicated plan, or move the work to a Container Apps job.

**Follow-up:** *"How do you avoid cold starts for a latency-sensitive API on Functions?"*

Use always-ready instances on Flex Consumption or pre-warmed instances on Premium. Or ask if it should be a Function at all. A steady API that must be fast is often better on App Service or Container Apps.

**What great candidates add:**
- Container Apps is a third choice that mixes both: containers, scaling by HTTP and events, scale to zero ([Chapter 8](#services-compute)).
- Bindings remove repeated code, but they hide behaviour. Learn what retries and batching they do.

**Red flags:**
- "Functions are always cheaper." (At steady high load, per-execution pricing can cost more than instances.)

### Q15. Containers vs virtual machines: what's the difference?

> **The idea:** The difference is what gets copied. A virtual machine carries a whole operating system, and a container shares the host's core.

**Short answer:** A virtual machine (VM) imitates hardware and runs a full operating system of its own. So it is heavy: minutes to start and gigabytes in size. A container packs the app and what it needs, shares the host's kernel (the core of the operating system), and starts in seconds.

Containers give you one package that runs the same everywhere. VMs give stronger separation and full control of the operating system.

**Full answer:**

| | Virtual machine | Container |
|---|---|---|
| **Isolates** | Hardware (hypervisor) | Processes (shared kernel) |
| **Includes** | Full OS + app | App + dependencies only |
| **Size** | Gigabytes | Megabytes to hundreds of MB |
| **Start time** | Minutes | Seconds |
| **Isolation strength** | Strong | Good, but the kernel is shared |
| **Azure options** | Virtual Machines, VM Scale Sets | Container Apps, AKS, App Service for containers, Container Instances |

Here is the picture that interviewers expect you to draw. Each VM has its own operating system; containers share one kernel:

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

Here is a multi-stage Dockerfile (build instructions) for SwiftBite's Ordering service:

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

Images are pushed to **Azure Container Registry** and scanned for problems. The *same* image is then moved from test to production.

**Follow-up:** *"Is it safe to run untrusted code in containers side by side?"*

Not by itself. A shared kernel is a weaker wall than a hypervisor (the layer that runs VMs). For code you do not trust, or code from many customers, use stronger separation. Examples: separate node pools, AKS pod sandboxing, or Container Apps dynamic sessions, which are built to run untrusted code.

**Follow-up:** *"Why are containers such a good fit for microservices?"*

Each service is shipped as a package that never changes (an **immutable artefact**) with its own runtime version. It starts fast enough to autoscale, and runs the same on a laptop, in CI and in production. Platforms such as Container Apps and AKS give every service the same way to deploy, scale and network.

**What great candidates add:**
- Do not use `latest` tags in production; fix the version or digest (content ID).
- Run as non-root, keep images small, and scan them (Defender for Cloud scans container registries).

**Red flags:**
- "Containers are just small VMs."
- Building a different image per environment.

---

## Deployments

"Something is wrong with the new version. I swap back, and all is good," says the candidate.

"And the database?" asks Anita. "Does it swap back too?"

It doesn't. A thin answer never gets to the database. In the next two answers, watch when it comes in.

### Q16. What are App Service deployment slots, and how do they enable zero-downtime deploys?

> **The idea:** A slot is a second live copy of your app. You prepare the new version there, then swap it into production.

**Short answer:** Slots are live copies of your app (for example "staging") with their own web addresses, running on the same App Service plan. You deploy to staging, start it up and test it, then **swap**.

Production traffic moves to the servers that are already started, with no cold start. If something is wrong, you swap back.

**Full answer:**

- Slots need the **Standard tier or higher**.
- Each slot has its own settings. Settings marked as **deployment slot settings** ("sticky") stay with the slot during a swap. Use them for anything that must not move, such as a staging database connection.
- **During a swap**, App Service applies the target slot's settings to the source slot's servers. It restarts and warms them up (following application initialisation and the Health check path). Only then does it move the traffic.
- **Swap with preview** stops after the settings are applied, so you can check before you finish.
- **Auto-swap** swaps automatically after a successful deployment to the slot.
- **Testing in production** can send a percentage of traffic to a slot.

```bash
az webapp deployment slot swap \
  --resource-group rg-swiftbite \
  --name app-partner-portal \
  --slot staging \
  --target-slot production
```

Here is the order of events in a swap, and the swap back:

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

Swap again. The old version is waiting, already started, in the staging slot, so rollback takes seconds. The problem is the database. If the new release changed the schema (table design) in a breaking way, the old code will not work with it. So schema changes must work with old code (expand and contract, [Q38](#services-interview-senior)).

**Follow-up:** *"Someone discovers the staging slot was pointing at the production database. How do you prevent that?"*

Make the connection setting sticky to each slot. Give each slot its own managed identity with rights only to its own database. Check the settings in the deployment pipeline. This is defence in depth: even a wrong setting then fails with "access denied" instead of writing test data to production.

**What great candidates add:**
- Slots **share the plan's compute**, so load testing a staging slot takes capacity from production.
- Warm-up matters. Set the paths to call, so the first real user does not wait for code compiling (JIT) and cache loading.

**Red flags:**
- "Slots are separate environments with their own scale." (They share the plan.)

### Q17. Blue-green vs rolling deployment: what's the difference?

> **The idea:** Both release without stopping the service. They differ in whether old and new run mixed, and in how fast you can go back.

**Short answer:** Rolling replaces copies of the app a few at a time, old to new, in the same place. It is cheap, but both versions serve traffic during the release, and rollback needs another release.

Blue-green builds a complete new environment (green) next to the old one (blue), tests it, then moves all traffic at once. Rollback is an instant switch back, but you need double capacity for a short time.

**Full answer:**

| | Rolling update | Blue-green |
|---|---|---|
| **How** | Replace instances a few at a time | Second full environment, then switch |
| **Extra capacity** | Little (a few extra copies) | Up to double, for a short time |
| **Mixed versions live** | Yes, during the release | Only at the moment of the switch |
| **Rollback** | Another release (minutes) | Switch back (seconds) |
| **Testing before users** | Limited | Full test of green before switching |
| **Azure examples** | AKS Deployments (`maxSurge`, `maxUnavailable`) | App Service slots; Container Apps revisions switched 0% to 100%; Front Door switching origins |

A **canary** is the careful middle way: send 5% to the new version, watch, then increase ([Chapter 9](#services-deployments), [Q37](#services-interview-senior)).

**Follow-up:** *"Which strategy would you use for the Payments service?"*

Blue-green, or a canary with automatic rollback. Payments needs the fastest possible rollback. It also needs a chance to test the new version before customers use it. This includes a real small-value payment against the PayFlow test system or a test merchant. And database changes must work with both versions.

**Follow-up:** *"Both strategies run old and new code against the same database. What does that force on schema changes?"*

Every schema change must work with both the current and the next version. Add before you remove, and never rename in one step. That is the expand and contract pattern ([Q38](#services-interview-senior)).

**What great candidates add:**
- Rolling releases with long-lived connections (WebSockets, SignalR) need to let connections finish first (draining).
- Feature flags separate **deploy** from **release**: put the code live but hidden, then turn it on step by step.

**Red flags:**
- Forgetting the database entirely.
- "Blue-green means two databases." (Usually it's two app environments sharing one.)

---

## Security

### Q18. Managed identity vs connection string with a password: why prefer managed identity?

> **The idea:** A password in a setting can be copied and leaked. A managed identity lets the app sign in without you holding any secret.

**Short answer:** A managed identity gives an Azure resource its own Microsoft Entra ID identity. Azure creates and changes its credentials, and your code gets tokens through `DefaultAzureCredential`. With no secret in the settings, there is nothing to leak, change or forget.

A connection string with a password or key is a secret that *will* leak one day, as SwiftBite learned in [Chapter 10](#services-security).

**Full answer:**

At eight million users, an engineer pushed a SQL connection string to a public GitHub repository. Within minutes, automatic scanners had it. With managed identities, there is **nothing to push**.

| | System-assigned | User-assigned |
|---|---|---|
| **Lifecycle** | Created and deleted with the resource | Independent Azure resource |
| **Sharing** | One resource only | Can be attached to several resources |
| **Good for** | A single app with its own permissions | Permissions set up in advance, many copies, blue-green swaps |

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

Then give Azure roles that are as narrow as possible, for example **Azure Service Bus Data Sender** on only the `order-events` topic. On a developer laptop, `DefaultAzureCredential` uses your own `az login` or Visual Studio identity instead. So the same code works everywhere.

**Follow-up:** *"What about things outside Azure, like GitHub Actions deploying to Azure?"*

Use **workload identity federation**. GitHub's OIDC token is exchanged for an Entra token for one app registration or managed identity, with no stored secret. The trust is limited to the repository, branch or environment.

**Follow-up:** *"PayFlow only supports an API key. Now what?"*

Some secrets cannot be avoided. Store the key in **Key Vault**, let the app read it with its managed identity, and plan how to change it (see Q19 below). The goal is "**no secrets except the ones we truly cannot avoid, and those are kept only in Key Vault**".

**Follow-up:** *"Twenty Container Apps: one shared user-assigned identity or one each?"*

It is a trade-off. A shared identity is simpler (assign roles once, works across revisions) but breaks least privilege: if one app is taken over, the attacker gets everyone's access. One identity per service is safer and is the usual advice. Automate it with Bicep, so it is not painful.

**What great candidates add:**
- Managed identity plus private endpoints plus RBAC is the core of a "zero-password" architecture.
- GitHub secret scanning and push protection catch leaks before they reach GitHub.

**Red flags:**
- "Our repo is private, so connection strings in `appsettings.json` are fine."
- Giving the app identity Owner or Contributor "to make it work".

### Q19. What is Azure Key Vault, and how should apps use it?

> **The idea:** Secrets should live in one protected place with a record of who read them. Apps fetch them while running instead of storing them in code.

**Short answer:** Key Vault is a managed store for secrets, keys and certificates, backed by special hardware. It has access control, audit logs, soft delete and support for rotation. Apps read secrets while they run, using their managed identity.

They read directly, or through Key Vault references in App Service, Functions or App Configuration. Secrets are never kept in code or in pipeline variables.

**Full answer:**

- **Use the Azure RBAC permission model.** Apps get **Key Vault Secrets User** (read only). People and pipelines that manage secrets get **Key Vault Secrets Officer**. Nobody needs "Administrator" for daily work.
- **Turn on soft delete and purge protection**, so a deleted secret or vault can be recovered.
- **Use a private endpoint** and disable public access in production.
- **Send diagnostic logs** to Log Analytics: who read which secret, when.
- **Use rotation and events:** Key Vault can send Event Grid events such as "secret near expiry" to start rotation.

Ways to use it:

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

A common pattern is one vault for each application in each environment. Then permissions and blast radius (possible damage) stay small. For example, somebody who gets into the Catalog vault doesn't find the PayFlow key there.

**Follow-up:** *"Key Vault is throttling your service. Why?"*

The app is almost certainly reading a secret **on every request**. Key Vault is not a database to call on each request. Load secrets at start-up, or keep them in memory and refresh them sometimes. Or use references, which the platform keeps for you.

**Follow-up:** *"How do you rotate the PayFlow API key without downtime?"*

Use two valid keys at the provider (primary and secondary).

1. Create the new key and store it as a new secret version.
2. Let the apps pick it up (references refresh from time to time, or start a refresh through App Configuration).
3. Check that traffic uses the new key.
4. Only then cancel the old one.

Automate this and set an alert before expiry.

**What great candidates add:**
- Prefer managed identity to storing *any* Azure credential in Key Vault: the best secret is one that does not exist.
- Separate vaults for production and non-production, with different access.

**Red flags:**
- Fetching secrets per request.
- Giving every app access to every vault.

---

## Scale and cost

### Q20. Horizontal vs vertical scaling: what's the difference, and which do microservices prefer?

> **The idea:** You can make one machine bigger, or add more machines. These have different limits and different needs from your app.

**Short answer:** Vertical scaling (scale up) means a bigger machine with more CPU and memory. It is simple and needs no code change. But it has a limit, often needs a restart, and one machine is still a single point of failure.

Horizontal scaling (scale out) means more copies behind a load balancer. It has almost no limit and survives failures, but the app must be stateless. Microservices are built to scale out, each service on its own.

**Full answer:**

On cricket-final night ([Chapter 11](#services-scale)), SwiftBite's Catalog service grew from 4 to 60 copies to serve menus, while Payments needed only a few more. That is the great strength of scaling each service on its own.

| | Vertical (scale up) | Horizontal (scale out) |
|---|---|---|
| **How** | Bigger SKU or tier | More instances |
| **Limit** | The largest machine available | Mostly your architecture and budget |
| **Downtime** | Often a restart | None, if done right |
| **Resilience** | Still one machine | Survives the failure of a copy |
| **Code requirements** | None | Stateless: sessions, files and locks kept outside the copy |
| **Azure examples** | App Service tier, Azure SQL vCores | App Service instance count, Container Apps replicas, AKS pods and nodes |

To scale out, an app must be **stateless**. For example, copy 1 keeps Geeta's basket in its memory. Her next tap goes to copy 2, and the basket is empty. So keep no sessions in memory (use tokens or Redis) and no local files (use Blob Storage). Keep no locks in memory (use the database or a distributed lock).

Here is a Container Apps scale rule that adds copies based on the number of HTTP requests at the same time:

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

The slow point moved. Forty copies, each with its own connection pool, mean many more connections and queries at once on one Azure SQL database. Fixes:

- choose correct pool sizes;
- add caching;
- use read replicas for reads;
- move bursts of writes onto a queue (**queue-based load levelling**);
- make the database tier bigger.

Always scale the app *and* check what it depends on.

**Follow-up:** *"When is vertical scaling the right answer?"*

- When it is the quickest safe fix during an incident.
- For systems with stored data that are hard to scale out (the main relational database is the classic case).
- When a job simply needs a lot of memory on one machine.

Many teams scale the database up while they scale the apps out.

**What great candidates add:**
- Always set a **maximum** number of copies, or a bug (or an attack) becomes a huge bill.
- Scale on the right signal: queue length for workers, requests at the same time for APIs, CPU only as a last choice.

**Red flags:**
- In-memory sessions with scale-out.
- Autoscale with no upper limit.

---

## Rapid-fire round

Cover the answers with your hand. One line is enough, but say it aloud.

1. **What does `202 Accepted` mean?** The request was accepted, but the work is not finished yet.
2. **Which status code means "rate limited"?** 429 Too Many Requests, ideally with a `Retry-After` header.
3. **What is a poison message?** A message that fails every time it is processed, so retrying never helps.
4. **What's the W3C header that carries trace context?** `traceparent` (with optional `tracestate`).
5. **What is a sticky slot setting?** An App Service setting that stays with its slot during a swap.
6. **What is KEDA?** Kubernetes Event-driven Autoscaling: it scales on events such as queue length. Container Apps uses it inside.
7. **What does `DefaultAzureCredential` do?** It tries several ways to sign in, one after another (environment, managed identity, developer tools), and uses the first that works.
8. **What is a TTL?** Time-to-live: how long a cache entry or message lives before it expires.
9. **Event vs command in one line?** An event says something happened (past tense, many listeners); a command asks for something to happen (one handler).
10. **What is a circuit breaker?** A guard that stops calling a failing system for a while. You fail quickly and give it time to recover.

**Next:** [Interview bank · Senior (Q21–Q40)](#services-interview-senior). There the questions change from "what is it?" to "how would you design it, and what would you trade?"

## Summary

- Start with a short answer, then give an example and a trade-off.
- A timeout or retry can repeat work, so make actions safe to repeat.
- Accept delayed data only where it does no harm.
- Use synchronous calls when you need the answer now, and messages otherwise.
- Prefer identities over stored passwords.

## Next steps

- [Interview bank · Senior](#services-interview-senior)
- [The SwiftBite story](#services-story)
- [Chapter 1 · The humble monolith](#services-monolith)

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
