---
title: Interview bank · Senior
track: Services
date: 2026-12-01
summary: Twenty senior-level design and trade-off questions on microservices and Azure, from bounded contexts and sagas to canaries, expand-and-contract migrations and multi-region consistency, each with follow-ups, what great candidates add, and red flags.
---

## In short

This is part 2 of the Architect's Interview Bank: **20 senior questions (Q21–Q40)**. Junior questions ask "what is it?" Senior questions ask "**how would you design it, what would you trade, and what happens when it fails?**" Every question has a short answer, a full SwiftBite-based answer, tough follow-ups with answers, what great candidates add, and red flags. Part 1 is [Junior and mid-level (Q1–Q20)](#services-interview-junior); part 3 is [Principal and architect (Q41–Q60)](#services-interview-principal).

## How to use this bank

At senior level the bar moves. You're no longer rewarded for knowing the pattern; you're rewarded for knowing **when not to use it** and **what it costs**.

| What I score at senior level | Weak signal | Strong signal |
|---|---|---|
| **Structure** | Jumps straight to a pattern name | Clarifies the requirement, then designs |
| **Trade-offs** | One option presented as "the answer" | Two or three options compared, with a reasoned choice |
| **Azure specifics** | Generic boxes and arrows | Named services, tiers, settings and their limits |
| **Failure thinking** | "It retries" | "It retries at this layer only, it's idempotent because of this key, and if the broker is down the outbox holds the messages" |
| **Operability** | Ignores day 2 | Talks about alerts, dashboards, runbooks and on-call |
| **Pragmatism** | Over-engineers everything | "For SwiftBite at this size I'd start with X, and move to Y when Z happens" |

### The four-step framework, senior edition

```mermaid
flowchart TB
  C["1 · Clarify<br/>Scale, consistency needs, latency budget, team shape"]
  D["2 · Design<br/>Two or three options, pick one with reasons"]
  T["3 · Trade-offs<br/>Cost, complexity, consistency, operability"]
  F["4 · Failure modes<br/>Partial failure, duplicates, ordering, recovery, observability"]
  C --> D --> T --> F
```

> **Aha!** Senior interviewers love the phrase "**it depends, and here's what it depends on**." "It depends" on its own is a dodge. "It depends on whether you need read-your-own-writes; if you do, I'd use Cosmos DB session consistency, if not, eventual is cheaper" is a senior answer.

---

## Monolith and decomposition

### Q21. How do you decide where to draw service boundaries?

**Short answer:** Draw them around **business capabilities and bounded contexts**: areas with their own language, rules, data and rate of change, each owned by one team. Don't cut by entity (a CustomerService) or by technical layer (a "data service"). Validate a boundary by checking that most transactions stay inside it and that calls across it are few and coarse.

**Full answer:**

When SwiftBite broke up its monolith ([Chapter 2](#services-breaking-monolith)), the first draft had an `OrderService`, a `CustomerService` and a `RestaurantService`, one per table group. Within a month, every feature touched all three. The second draft followed the **language of the business**:

- In **Ordering**, an "order" is a basket, a price and a status.
- In **Delivery**, the same thing is a "delivery job" with a pickup point, a drop-off and a rider.
- In **Payments**, it's an "authorisation" and a "capture".
- In **Catalog**, a "restaurant" is menus and opening hours; in **Partner Portal**, it's a business account with payouts.

When the same word means different things to different people, you've found a **bounded context** boundary.

```mermaid
flowchart TB
  CAT["Catalog<br/>restaurants, menus, prices"]
  ORD["Ordering<br/>baskets, orders, order status"]
  PAY["Payments<br/>authorise, capture, refund"]
  DEL["Delivery<br/>dispatch, riders, tracking"]
  NOT["Notifications<br/>SMS, push, email"]
  PRO["Promotions<br/>codes, campaigns"]
  CAT -->|"published menu events"| ORD
  ORD -->|"OrderPlaced"| DEL
  ORD -->|"payment commands"| PAY
  ORD -->|"OrderPlaced"| NOT
  PRO -->|"discount rules"| ORD
```

**Tools that help:**
- **Event storming:** put domain events on a wall ("Order placed", "Rider assigned") and watch clusters form.
- **Context mapping:** label the relationships between contexts (customer–supplier, conformist, anti-corruption layer, published language).
- **Team topology:** one team should be able to own a context end to end (Conway's law works for you or against you).

| Good boundary signals | Bad boundary signals |
|---|---|
| Changes usually touch one service | Every feature changes three services together |
| Its own vocabulary and rules | Shared "God" entities used by everyone |
| Data it can own outright | Constant joins with another service's data |
| Coarse, infrequent calls to others | Chatty calls in loops (N+1 over the network) |
| Different rate of change or scaling | Same team, same release, same scaling: maybe one service |

**Follow-up:** *"Two contexts both need 'Restaurant' data. Do you duplicate it or share it?"*

Each context keeps its **own model** of a restaurant with only the fields it needs. Catalog owns the master record and publishes `RestaurantUpdated`; Delivery keeps a local copy of the pickup address and opening hours, Ordering keeps the name and minimum order. Duplication of *data* is fine; duplication of *ownership* isn't. Only Catalog writes restaurant facts.

**Follow-up:** *"How do you know you've cut in the wrong place?"*

Symptoms: features constantly need coordinated releases of two or three services, you keep inventing distributed transactions, services make chatty synchronous calls to each other, or two services keep reading each other's tables. The fix can be **merging** services. Undoing a bad split is a sign of maturity, not failure.

**Follow-up:** *"A team of eight engineers wants fifteen services. Your view?"*

Too many. Every service has a fixed cost (pipeline, dashboards, alerts, identity, on-call knowledge). A useful rule of thumb is one to three services per team. Start coarse; split when there's a real reason (different scaling, different change rate, different team).

**What great candidates add:**
- Boundaries follow **business capability**, which is more stable than org charts or features.
- Mention **autonomy** as the goal: a boundary is good if a team can ship without asking another team.

**Red flags:**
- One service per entity or table.
- "Nano-services" (a service per function).
- No mention of data ownership.

### Q22. Walk me through executing a Strangler Fig migration.

**Short answer:** Put a routing facade in front of the monolith, extract one capability at a time into a new service, route just that slice of traffic to it, prove it, then delete the old code. Repeat until the monolith withers away. The hard parts are choosing the order, moving the data, and actually finishing.

**Full answer:**

SwiftBite's sequence ([Chapter 2](#services-breaking-monolith)):

```mermaid
flowchart TB
  S1["1 · Add a facade<br/>Front Door, APIM or a YARP proxy in front of the monolith"]
  S2["2 · Pick a first slice<br/>Notifications: low risk, clear boundary"]
  S3["3 · Build the new service<br/>with an anti-corruption layer to the old model"]
  S4["4 · Move the data<br/>copy, sync, then switch ownership"]
  S5["5 · Shadow and compare<br/>run both, compare outputs"]
  S6["6 · Shift traffic gradually<br/>1%, 10%, 50%, 100%"]
  S7["7 · Delete the old code<br/>and repeat with the next slice"]
  S1 --> S2 --> S3 --> S4 --> S5 --> S6 --> S7
```

The facade can be as simple as a YARP reverse proxy config:

```json
{
  "ReverseProxy": {
    "Routes": {
      "notifications": {
        "ClusterId": "notifications-svc",
        "Match": { "Path": "/api/notifications/{**rest}" }
      },
      "everything-else": {
        "ClusterId": "monolith",
        "Match": { "Path": "{**catch-all}" }
      }
    },
    "Clusters": {
      "notifications-svc": { "Destinations": { "primary": { "Address": "https://notifications.internal.swiftbite.example/" } } },
      "monolith":          { "Destinations": { "primary": { "Address": "https://swiftbite-web.azurewebsites.net/" } } }
    }
  }
}
```

The order SwiftBite chose: **Notifications first** (low risk, few dependencies, easy to verify), then **Delivery tracking** (different scaling needs: GPS pings), and **Payments last** (highest risk, needs the most mature platform).

**Follow-up:** *"The capability's data lives in the monolith's database. How do you move it?"*

In phases, never with two uncontrolled writers:
1. The new service reads the monolith's data through an anti-corruption layer (a view or an API).
2. Copy the data into the new service's store and keep it in sync (change data capture, or events published by the monolith through an outbox).
3. Switch ownership: the new service becomes the only writer; the monolith reads through the service's API or events.
4. Drop the old tables once nothing reads them.

**Follow-up:** *"How do you choose the first slice?"*

Low business risk, few dependencies, clear value and an easy way to verify correctness. It's a learning exercise for the platform (pipelines, observability, identity) as much as an extraction. Never start with Payments.

**Follow-up:** *"Not everything is an HTTP request. What about background jobs inside the monolith?"*

Strangle them through events. The monolith publishes events (via an outbox), the new service subscribes and does the work, and a feature flag turns the old job off. Both can run in shadow mode for a while, comparing results before the switch.

**What great candidates add:**
- Set a **definition of done**: the old code is deleted. Half-strangled monoliths are the most expensive architecture there is.
- Track progress with a simple metric: the percentage of traffic or features served outside the monolith.

**Red flags:**
- "Big bang rewrite over six months."
- No plan for data, or two systems writing the same table "temporarily" with no end date.

---

## Data

### Q23. With a database per service, how do you query across services?

**Short answer:** Never join across service databases directly. Use **API composition** (a component calls several services and merges the results), **CQRS read models** (pre-built views fed by events), **replicating the fields you need** via events, or a separate **analytics store** for reporting. Choose by latency needs, freshness and how often the query runs.

**Full answer:**

SwiftBite's "My orders" screen needs the order (Ordering), restaurant name and logo (Catalog), rider name (Delivery) and payment status (Payments). That's four databases.

| Option | How it works | Pros | Cons | Best for |
|---|---|---|---|---|
| **API composition** | A BFF calls services in parallel and merges | Always fresh; simple to start | Latency of the slowest call; partial failure | Low-volume screens, detail pages |
| **CQRS read model** | Events build a denormalised view in its own store | Fast single read; resilient | Eventual consistency; projection code to maintain | High-traffic screens like "My orders" |
| **Data replication** | Each service keeps copies of the fields it needs | No runtime dependency | Duplicate data to keep in sync | Small reference data (restaurant names) |
| **Analytics store** | CDC or events into a lakehouse or warehouse | Heavy queries don't touch production | Delay, often minutes | Reporting and finance |

API composition with timeouts and graceful partial results:

```csharp
// shape only
public async Task<OrderView> GetOrderViewAsync(string orderId, CancellationToken ct)
{
    var order = await ordering.GetAsync(orderId, ct);   // must succeed

    // Non-critical parts run in parallel and degrade instead of failing the whole screen
    var restaurantTask = OrFallback(catalog.GetRestaurantSummaryAsync(order.RestaurantId, ct), RestaurantSummary.Unknown);
    var riderTask      = OrFallback(delivery.GetRiderSummaryAsync(orderId, ct), RiderSummary.Assigning);
    await Task.WhenAll(restaurantTask, riderTask);

    return new OrderView(order, restaurantTask.Result, riderTask.Result);
}

static async Task<T> OrFallback<T>(Task<T> call, T fallback)
{
    try { return await call; }
    catch (Exception ex) when (ex is HttpRequestException or TimeoutRejectedException or BrokenCircuitException)
    { return fallback; }
}
```

Each downstream client carries its own timeout and circuit breaker (see [Q30](#services-interview-senior)), so one slow service degrades a field instead of the whole screen.

**Follow-up:** *"The composed call fans out to five services and one is slow. What does the user see?"*

A complete screen with one field degraded ("Rider: assigning…"), not a spinner for 10 seconds. Per-call timeouts, fallbacks for non-critical fields, and caching of slow-changing parts. If the screen is very hot, move it to a read model so there's no fan-out at all.

**Follow-up:** *"Finance wants a nightly report joining orders, payments and payouts. Where does it run?"*

In an analytics store, fed by change data capture or events into a lakehouse (for example Microsoft Fabric). Reporting queries never run against service databases: that's precisely how SwiftBite's Friday outage happened in [Chapter 1](#services-monolith).

**What great candidates add:**
- Joins that are "easy" in a monolith become **product decisions** in microservices: how fresh does this screen really need to be?
- Read models can be rebuilt from events, which makes them disposable.

**Red flags:**
- "Give the reporting service read access to every database."
- Synchronous fan-out to ten services on every page load.

### Q24. What is CQRS, and when is it worth it?

**Short answer:** Command Query Responsibility Segregation separates the model that **changes** data (commands, validation, business rules) from the model that **reads** it (queries, denormalised views shaped for screens). It's worth it when reads vastly outnumber writes, or need a very different shape or store. It's overkill for simple CRUD.

**Full answer:**

SwiftBite's Catalog ([Chapter 3](#services-data)): restaurants edit menus a few times a day through the Partner Portal; customers read menus millions of times a night.

```mermaid
flowchart TB
  P["Partner Portal"] -->|"UpdateMenuItem command"| W["Catalog write model<br/>Azure SQL, normalised, validated"]
  W -->|"MenuChanged event via outbox"| B["Service Bus topic"]
  B --> PR["Projection worker"]
  PR --> R["Menu read model<br/>Cosmos DB, one document per restaurant,<br/>partition key restaurantId"]
  A["Mobile app"] -->|"GET menu"| R
```

| Level | What changes | When |
|---|---|---|
| **1 · Separate models, same database** | Different classes and queries for reads and writes | Clean code, no infrastructure cost |
| **2 · Separate read store** | Reads come from a denormalised store updated by events | Read-heavy, different shape or scale |
| **3 · CQRS + event sourcing** | The write side stores events as the source of truth | Audit-heavy domains, temporal queries |

**Trade-offs:** reads become blazing fast and scale independently, but the read model is **eventually consistent**, and you now maintain projection code and a second store.

**Follow-up:** *"A bug corrupted the read model. How do you rebuild it?"*

Projections must be **rebuildable**: replay events from the source (an event store or a retained stream) or re-project from the write database. Build a new read model version side by side (`menus-v2`), backfill it, verify it, switch reads over, then delete the old one: blue-green for data.

**Follow-up:** *"Is CQRS the same as event sourcing?"*

No. CQRS separates reads from writes. Event sourcing stores the sequence of events instead of current state. They pair well, but you can do either one alone, and most systems that need CQRS don't need event sourcing.

**Follow-up:** *"A restaurant changes a price, the customer sees the old one, then checks out. Who's right?"*

The **command side**. Ordering re-validates prices against Catalog's source of truth at checkout. If the price changed, the app shows "The price of Butter Chicken changed to 12.50" and asks the customer to confirm. The read model is for display; decisions use the authoritative data.

**What great candidates add:**
- CQRS can apply to **one part** of one service, not the whole system.
- Make the read model **idempotent and order-aware** (version numbers per aggregate), so duplicate or late events don't overwrite newer data.

**Red flags:**
- CQRS everywhere "for scalability".
- Treating the read model as the source of truth.

### Q25. Compare cache invalidation strategies.

**Short answer:** TTL expiry (simple, bounded staleness), delete on write (cache-aside), write-through (update cache and database together), write-behind (cache first, database later: risky), event-driven invalidation (react to change events), and versioned keys. In practice combine them: event-driven invalidation for freshness, TTL as a safety net, and stampede protection for hot keys.

**Full answer:**

| Strategy | How | Freshness | Risk | SwiftBite use |
|---|---|---|---|---|
| **TTL only** | Entries expire after N minutes | Stale up to N | Simple; staleness bounded | Restaurant list per area |
| **Delete on write** | Writer deletes the key after updating the DB | Fresh on next read | Race conditions (see follow-up) | Customer profile |
| **Write-through** | Writer updates DB and cache together | Fresh | Write latency; cache fills with unread data | Session-like data |
| **Write-behind** | Write to cache, flush to DB later | Fresh in cache | Data loss if the cache dies | Almost never for business data |
| **Event-driven** | Subscriber to `MenuChanged` deletes or refreshes keys | Near real time | Event lag; missed events | Menus across services |
| **Versioned keys** | Key includes a version (`menu:{id}:v{n}`) | Instant on version bump | Old entries linger until TTL | Menus after bulk edits |
| **CDN purge** | Purge Front Door cache paths | Fresh at the edge | Purge latency | Menu images |

**Stampede protection:** request coalescing (`HybridCache` does this per instance), jittered TTLs, and refresh-ahead for the hottest keys.

**Follow-up:** *"Describe a race where cache-aside serves stale data until the TTL expires."*

1. Reader A misses the cache and reads the **old** price from the database.
2. Writer B updates the price and deletes the cache key.
3. Reader A, slightly slow, writes the **old** price into the cache.

The same race as a sequence:

```mermaid
sequenceDiagram
  participant A as Reader A
  participant B as Writer B
  participant DB as Database
  participant C as Cache
  A->>C: Get the price
  C-->>A: Miss
  A->>DB: Read the price
  DB-->>A: Old price
  B->>DB: Update the price
  B->>C: Delete the key
  A->>C: Store the old price
  Note over C: Stale until the TTL expires
```

Now the cache holds stale data until the TTL. Mitigations: keep a TTL as a safety net (never infinite); store a version with the value and only overwrite if newer; or use a short lease or lock when repopulating after a write.

**Follow-up:** *"How do you invalidate in-memory (L1) caches across 30 instances?"*

Options: a backplane (Redis pub/sub) to broadcast invalidations, short L1 TTLs so staleness is bounded, tag-based invalidation in `HybridCache` (check your version), or simply not using L1 for volatile data. The cost of getting this wrong is users seeing different prices depending on which instance they hit.

**Follow-up:** *"When would you use write-behind?"*

Rarely, and only for data you can afford to lose or rebuild: counters, view counts, rate-limit tallies. Never for orders or payments.

**What great candidates add:**
- Measure staleness, not just hit ratio: how old is the data users actually see?
- Cache invalidation must be **owned** by the service that owns the data.

**Red flags:**
- "Infinite TTL plus delete on write is always enough."
- Write-behind for financial data.

---

## Observability

### Q26. How do you choose a sampling strategy for distributed tracing?

**Short answer:** **Head-based** sampling decides at the start of a request (keep 10%, say): cheap and consistent across services, but it may drop the rare failing request. **Tail-based** sampling decides after the trace finishes (keep all errors and slow traces, sample the rest): far better signal, but it needs a collector that buffers spans. Either way, every service must follow the same decision for a trace (parent-based sampling).

**Full answer:**

At two million users, SwiftBite's full tracing cost more than some of its services. Sampling was unavoidable; the question was which kind.

| | Head-based | Tail-based |
|---|---|---|
| **When it decides** | At the root span | After the whole trace completes |
| **Keeps all errors?** | No, only a percentage | Yes, by rule |
| **Infrastructure** | None (in the SDK) | A collector tier (OpenTelemetry Collector) holding spans in memory |
| **Cost** | Lowest | Collector compute plus ingestion of what's kept |
| **Consistency** | Easy: the `sampled` flag travels in `traceparent` | The collector must see all spans of a trace |
| **Best for** | High-volume, healthy traffic | Catching rare failures and slow outliers |

With the Azure Monitor OpenTelemetry Distro, fixed-percentage head sampling is one setting:

```csharp
// shape only: newer distro versions may also offer rate-limited sampling; check the docs
builder.Services.AddOpenTelemetry().UseAzureMonitor(o => o.SamplingRatio = 0.1f); // keep 10% of traces
```

Application Insights scales counts by the sampling rate, so request rates and failure percentages stay accurate even when only 10% of traces are stored. Metrics (pre-aggregated) aren't sampled.

For tail sampling, run an **OpenTelemetry Collector** (for example as a Container App or AKS deployment) with a tail-sampling processor, and export what it keeps to Azure Monitor.

**Follow-up:** *"You sampled at 5% and the one failing checkout trace you needed is gone. How do you fix that?"*

Keep **all errors**: tail-sampling rules ("keep if any span has an error or the duration is over 2 seconds"). Or use different rates per path: 100% for Payments, 5% for menu reads. Exceptions and error logs can be kept regardless, and they still carry the trace ID.

**Follow-up:** *"Service A samples at 10%, service B at 50%. What happens?"*

Broken traces: B records spans whose parents A threw away, and A keeps traces missing B's spans. Use a **parent-based sampler** so downstream services honour the `sampled` flag in `traceparent`, and set the rate once at the edge.

**Follow-up:** *"How do you keep logs and traces consistent under sampling?"*

Correlate logs to traces with the trace ID, and either sample logs by the same decision (log only for sampled traces at debug levels) or keep warning and error logs always. Never sample audit logs.

**What great candidates add:**
- Sampling is a **cost–signal trade-off**: decide which questions you need to answer (debug one checkout vs measure p99 latency) and sample for those.
- Watch the cost of the collector tier itself.

**Red flags:**
- "We sample 1% of all logs randomly."
- Sampling individual spans instead of whole traces.

---

## Resilience

### Q27. Saga: choreography vs orchestration, and how does compensation work?

**Short answer:** A saga is a sequence of **local transactions** across services; if a step fails, **compensating actions** undo the earlier steps in business terms (void the payment, cancel the order). In choreography, services react to each other's events with no central brain: loosely coupled but hard to follow. In orchestration, a coordinator tells each service what to do and tracks the state: explicit and observable, but central.

**Full answer:**

SwiftBite's checkout saga ([Chapter 5](#services-resilience)):

1. **Ordering:** create order ORD-7781 as `Pending`.
2. **Payments:** authorise payment with PayFlow.
3. **Partner Portal / Catalog:** Spice Route Kitchen accepts the order.
4. **Delivery:** assign a rider.
5. **Payments:** capture the payment; **Ordering:** mark `Confirmed`.

If the restaurant rejects (step 3), compensate: void the payment authorisation, mark the order `Cancelled`, notify Ananya.

```mermaid
flowchart TB
  O["Checkout orchestrator"] --> A["1 · Create order: Pending"]
  A --> B["2 · Authorise payment"]
  B --> C{"3 · Restaurant accepts?"}
  C -->|"yes"| D["4 · Assign rider"]
  D --> E["5 · Capture payment, confirm order"]
  C -->|"no"| X["Compensate: void authorisation"]
  X --> Y["Compensate: cancel order, notify customer"]
```

| | Choreography | Orchestration |
|---|---|---|
| **Control** | Distributed: each service reacts to events | Central coordinator |
| **Coupling** | Loose; services only know events | Coordinator knows every step |
| **Visibility** | Hard: the flow lives in many codebases | Easy: one place shows the state |
| **Changing the flow** | Touch several services | Change the orchestrator |
| **Risk** | Cyclic event chains, "who handles this?" | Orchestrator becomes a god service |
| **Best for** | Short flows, 2–4 steps | Long or business-critical flows |

Orchestration with Durable Functions:

```csharp
// shape only
[Function(nameof(CheckoutSaga))]
public static async Task<string> CheckoutSaga([OrchestrationTrigger] TaskOrchestrationContext ctx)
{
    var order = ctx.GetInput<CheckoutRequest>()!;
    var authId = await ctx.CallActivityAsync<string>("AuthorizePayment", order);
    try
    {
        await ctx.CallActivityAsync("ConfirmWithRestaurant", order);
        await ctx.CallActivityAsync("AssignRider", order);
        await ctx.CallActivityAsync("CapturePayment", authId);
        await ctx.CallActivityAsync("MarkConfirmed", order.OrderId);
        return "Confirmed";
    }
    catch (TaskFailedException)
    {
        await ctx.CallActivityAsync("VoidAuthorization", authId);  // compensation
        await ctx.CallActivityAsync("CancelOrder", order.OrderId);   // compensation
        return "Cancelled";
    }
}
```

Other Azure-friendly options: Dapr Workflow on Container Apps, MassTransit or NServiceBus sagas over Service Bus, or Logic Apps for integration-heavy flows.

**Key ideas:**
- **Compensation is business-level**, not a database rollback. You can't un-send an SMS; you send "Sorry, your order was cancelled."
- Use **semantic locks**: intermediate states like `Pending` that tell everyone the order isn't final yet.
- Find the **pivot transaction**: the step after which you don't compensate, you push forward with retries (once the rider has the food, you deliver).

**Follow-up:** *"The compensation itself fails: the refund API is down. Now what?"*

Compensations must be **retryable and idempotent**. A durable orchestrator retries with backoff and persists its state, so a crash doesn't lose the obligation. If retries run out, park it in a "needs attention" queue with an alert and a runbook. A compensation can be delayed; it must never be lost.

**Follow-up:** *"What if the orchestrator crashes halfway through?"*

Durable orchestrators persist their history. Durable Functions replays the orchestration from its stored event history and continues from the last completed step. Activities may run again after a crash, so they must be idempotent (pass the order ID as the idempotency key to PayFlow).

**Follow-up:** *"Why not just use a distributed transaction (two-phase commit)?"*

2PC holds locks across services while waiting for everyone, so one slow participant blocks the rest, and availability drops. Most cloud services (Service Bus plus Azure SQL plus a third-party payment API) can't take part in one global transaction anyway. Sagas trade atomicity for availability and accept intermediate states.

**What great candidates add:**
- Model the saga as a **state machine** and draw it before coding.
- Each saga instance should be **traceable**: one trace ID or saga ID through every step.

**Red flags:**
- "Rollback the other services' databases."
- Choreography for a ten-step flow nobody can draw.

### Q28. Explain the transactional outbox and inbox patterns.

**Short answer:** **Outbox:** write the business change *and* the outgoing message to the same local database in one transaction; a separate relay then publishes outbox rows to the broker. That fixes the "database committed but message lost" dual-write problem. **Inbox:** the consumer records processed message IDs in its own database, in the same transaction as its side effects, so duplicates are ignored. Together they give effectively-once processing on top of at-least-once delivery.

**Full answer:**

The **dual-write problem:** Ordering saves ORD-7781 to Azure SQL, then publishes `OrderPlaced` to Service Bus. If the process crashes between the two, the order exists but nobody knows about it: no rider, no notification. Publish first and crash before saving, and you get a phantom order.

```mermaid
flowchart TB
  API["Ordering API"] -->|"one local transaction"| DB["Orders table + Outbox table"]
  DB --> R["Outbox relay<br/>background worker or change feed"]
  R -->|"publish, then mark sent"| SB["Service Bus topic"]
  SB --> C["Consumer"]
  C -->|"one local transaction"| CDB["Side effects + Inbox table<br/>processed MessageIds"]
```

Writing the order and its message atomically with EF Core:

```csharp
// shape only
await using var tx = await db.Database.BeginTransactionAsync(ct);
db.Orders.Add(order);
db.Outbox.Add(new OutboxMessage
{
    Id = Guid.NewGuid(),
    Type = "OrderPlaced.v1",
    Payload = JsonSerializer.Serialize(new OrderPlaced(order.Id, order.CustomerId, order.Total)),
    AggregateId = order.Id
});
await db.SaveChangesAsync(ct);
await tx.CommitAsync(ct);
```

The relay claims unsent rows without blocking other relay instances:

```sql
-- shape only
SELECT TOP (50) Id, Type, Payload, AggregateId
FROM Outbox WITH (UPDLOCK, READPAST, ROWLOCK)
WHERE SentAt IS NULL
ORDER BY Id;
```

It publishes each one with `MessageId = OutboxMessage.Id` (so Service Bus duplicate detection can catch some repeats) and `SessionId = AggregateId` (for per-order ordering), then sets `SentAt`.

| Relay option | How | Notes |
|---|---|---|
| **Polling worker** | Background service queries the outbox | Simple; a little latency |
| **Change data capture** | Database change stream feeds the publisher | Lower latency; more moving parts |
| **Cosmos DB change feed** | Write the order and outbox item with a transactional batch in the same partition; the change feed processor publishes | Natural fit for Cosmos DB |
| **Libraries** | MassTransit or NServiceBus outbox; Dapr's outbox support | Less code, more framework |

**Follow-up:** *"The relay publishes, then crashes before marking the row as sent. What happens?"*

It publishes again after restart: **at-least-once**. That's why consumers need an **inbox** (or another idempotency mechanism). Setting `MessageId` to the outbox ID lets Service Bus duplicate detection drop repeats inside its window, but the inbox is the real guarantee.

**Follow-up:** *"What if the message broker itself is down for 30 minutes?"*

Orders keep succeeding: they're just written to the outbox. The relay retries with backoff, and when Service Bus returns, the backlog drains. Alert on **outbox age** (oldest unsent row) so you know the backlog exists, and make sure the drain doesn't flood consumers (publish rate limits). Surviving a broker outage is exactly why the outbox exists.

**Follow-up:** *"Does the outbox preserve ordering?"*

Within one relay reading in ID order, roughly yes. But with retries and parallel relays, guarantee ordering **per aggregate**: use Service Bus sessions keyed by order ID, or include a per-aggregate sequence number so consumers can detect and handle out-of-order events.

**What great candidates add:**
- Clean up sent outbox and old inbox rows on a schedule, or the tables grow forever.
- An inbox insert and the side effect must share **one** transaction; otherwise it's just a log.

**Red flags:**
- "We publish the message in a `finally` block."
- Assuming Service Bus guarantees exactly-once delivery to your handler.

### Q29. Design idempotency keys for a payments API that must handle concurrent duplicates.

**Short answer:** The client sends a unique key per logical operation. The server atomically **claims** the key (a unique constraint on customer plus key), stores a fingerprint of the request and a status, processes once, saves the response, and **replays the stored response** for any duplicate. A duplicate that arrives while the first is still running gets `409` with `Retry-After` (or waits). Pass the key on to the payment provider too.

**Full answer:**

This is [Chapter 5](#services-resilience)'s fix for Ananya's double charge.

```sql
CREATE TABLE IdempotencyRecords (
  CustomerId      UNIQUEIDENTIFIER NOT NULL,
  IdempotencyKey  NVARCHAR(64)     NOT NULL,
  RequestHash     BINARY(32)       NOT NULL,   -- SHA-256 of the canonical request body
  Status          TINYINT          NOT NULL,   -- 0 InProgress, 1 Completed, 2 Failed
  ResponseCode    INT              NULL,
  ResponseBody    NVARCHAR(MAX)    NULL,
  LockedUntil     DATETIME2        NULL,       -- lease for crash recovery
  CreatedAt       DATETIME2        NOT NULL DEFAULT SYSUTCDATETIME(),
  CONSTRAINT PK_IdempotencyRecords PRIMARY KEY (CustomerId, IdempotencyKey)
);
```

| Situation | Response |
|---|---|
| New key | Insert `InProgress`, process, store `Completed` and the response |
| Same key, same body, completed | Return the stored response (same status code and body) |
| Same key, **different** body | `422 Unprocessable Entity`: key reused for a different request |
| Same key, still in progress | `409 Conflict` with `Retry-After` (or wait briefly) |
| Same key, in progress, lease expired | Recovery path (see follow-up) |

The claim step relies on the database, not on application code checking first:

```csharp
// shape only
try
{
    db.Idempotency.Add(IdempotencyRecord.InProgress(customerId, key, requestHash, lease: TimeSpan.FromSeconds(30)));
    await db.SaveChangesAsync(ct);                       // unique PK: only one caller wins
}
catch (DbUpdateException ex) when (IsDuplicateKey(ex))  // SQL error 2627 / 2601
{
    return await HandleExistingAsync(customerId, key, requestHash, ct);
}

var payment = await payFlow.ChargeAsync(cmd, idempotencyKey: $"{customerId}:{key}", ct); // provider dedups too
await SaveCompletedAsync(customerId, key, payment, ct);
```

**Follow-up:** *"The server charged PayFlow, then crashed before saving `Completed`. The client retries. What happens?"*

The record is `InProgress` with a lease. Once the lease expires, the retry takes over and **asks PayFlow first**: because we sent PayFlow the same idempotency key, either repeating the charge call returns the original result instead of charging again, or we look up the payment by our reference. Then we save `Completed`. We never call "charge" with a new key during recovery.

**Follow-up:** *"Why not keep idempotency records in Redis? It's faster."*

Redis `SET key value NX EX` gives an atomic claim, and for low-stakes APIs it's fine. For payments, a cache that can evict or lose data on failover means a lost key, which means a double charge. Keep payment idempotency records in the **same database and transaction** as the payment record itself.

**Follow-up:** *"How long do you keep the keys?"*

Longer than any client's retry window, plus a margin: often 24 hours to a few days for checkout. Document it, and clean up with a scheduled job.

**What great candidates add:**
- Scope keys per customer (or per API client), so two customers can't collide or probe each other's keys.
- Return a header indicating the response was replayed, which helps debugging.

**Red flags:**
- "Check if the key exists, then insert": a race between two concurrent requests.
- Idempotency only at the API layer while the payment provider call isn't idempotent.

### Q30. How do you tune a circuit breaker?

**Short answer:** Decide the **failure threshold** (a failure ratio over a sampling window), **minimum throughput** (don't trip on two calls), **break duration** (the cool-off before testing again), **what counts as a failure** (5xx and timeouts, not 4xx), and the **scope** (per dependency, ideally per endpoint or host). Tune from real traffic, test with fault injection, and always pair it with a fallback.

**Full answer:**

```mermaid
flowchart TB
  CL["Closed<br/>calls flow, failures counted"] -->|"failure ratio over threshold"| OP["Open<br/>calls fail fast"]
  OP -->|"break duration ends"| HO["Half-open<br/>a few trial calls"]
  HO -->|"trial succeeds"| CL
  HO -->|"trial fails"| OP
```

```csharp
// shape only: Polly v8 via Microsoft.Extensions.Http.Resilience
builder.Services.AddHttpClient<PayFlowClient>()
    .AddResilienceHandler("payflow", b =>
    {
        b.AddTimeout(TimeSpan.FromSeconds(10));                    // total budget
        b.AddRetry(new HttpRetryStrategyOptions
        {
            MaxRetryAttempts = 2, UseJitter = true, BackoffType = DelayBackoffType.Exponential
        });
        b.AddCircuitBreaker(new HttpCircuitBreakerStrategyOptions
        {
            FailureRatio = 0.5,                                     // 50% of calls failing...
            MinimumThroughput = 20,                                 // ...out of at least 20 calls...
            SamplingDuration = TimeSpan.FromSeconds(30),            // ...in a 30-second window
            BreakDuration = TimeSpan.FromSeconds(15)                // then stay open for 15 seconds
        });
        b.AddTimeout(TimeSpan.FromSeconds(3));                      // per attempt
    });
```

The **order** of strategies matters: total timeout on the outside, then retry, then circuit breaker, then the per-attempt timeout. That way the breaker sees each attempt, and retries stop as soon as it opens. The standard resilience handler uses this order with sensible defaults; check the documentation for the current values before relying on them.

| Setting | Too low | Too high |
|---|---|---|
| **Failure ratio** | Trips on normal noise | Keeps hammering a dying service |
| **Minimum throughput** | Trips at 3 a.m. on two failed calls | Never trips on low-traffic paths |
| **Sampling duration** | Over-reacts to a blip | Reacts too slowly |
| **Break duration** | Flaps open and closed | Stays broken long after recovery |

**Follow-up:** *"The breaker is flapping open and closed every few seconds. Why?"*

The threshold is too sensitive (minimum throughput too low or window too short), the break duration is too short for the dependency to recover, or the half-open state lets too much traffic through at once. Lengthen the break, raise the minimum throughput, and add jitter so instances don't all probe at the same moment.

**Follow-up:** *"You have 40 instances, each with its own breaker state. Is that a problem?"*

Usually not: each instance learns the dependency's health within one sampling window, and that independence is robust. A shared breaker state (in Redis) adds a dependency and latency for little benefit. The exception is very low per-instance traffic, where no single instance sees enough calls to trip; there, scope breakers carefully or rely on gateway-level protection.

**Follow-up:** *"What do you do while the breaker is open?"*

Have a **fallback** that fits the business. For menus: serve cached data. For promotions: checkout continues without the discount suggestion. For Payments: fail fast with a clear message ("Payments are temporarily unavailable, try again in a minute"). Never silently drop the operation. Emit the breaker state as a metric so on-call sees "PayFlow breaker OPEN" on the dashboard.

**What great candidates add:**
- Breakers per **dependency endpoint**: one failing PayFlow region shouldn't block another.
- Combine with **bulkheads** (separate connection pools or concurrency limits per dependency) so one slow dependency can't use up all threads.

**Red flags:**
- Counting 404s and validation errors as failures.
- A breaker with no fallback and no alert.

---

## Messaging

### Q31. Service Bus vs Event Grid vs Event Hubs: how do you choose?

**Short answer:** **Service Bus** is enterprise messaging for commands and business events that must not be lost: queues, topics, sessions, transactions, DLQ. **Event Grid** is lightweight, push-based event routing for "something changed" notifications and Azure resource events. **Event Hubs** is a high-throughput streaming log with partitions, retention and replay, for telemetry like rider GPS pings. Many real systems use all three.

**Full answer:**

| | Service Bus | Event Grid | Event Hubs |
|---|---|---|---|
| **Model** | Broker: queues, topics, subscriptions | Event router: push (and pull with namespace topics) | Partitioned append-only log |
| **Message type** | Commands, business events | Discrete "something happened" notifications | Streams of telemetry or events |
| **Delivery** | Pull, peek-lock, at-least-once | Push with retries, at-least-once | Consumers read at their own offset |
| **Ordering** | FIFO per session | Not guaranteed | Per partition |
| **Replay** | No (once completed, it's gone) | No | Yes, within retention |
| **Dead-lettering** | Built in | To Blob Storage | None built in |
| **Throughput** | High | High fan-out | Very high (millions of events) |
| **Extras** | Transactions, duplicate detection, scheduling | CloudEvents, filtering, Azure system events, MQTT | Kafka endpoint, Capture to storage, schema registry |

SwiftBite uses each where it shines:

```mermaid
flowchart TB
  ORD["Ordering"] -->|"OrderPlaced, AssignRider"| SB["Service Bus<br/>topics and queues"]
  SB --> DEL["Delivery"]
  SB --> NOT["Notifications"]
  BLOB["Menu image uploaded<br/>to Blob Storage"] -->|"BlobCreated system event"| EG["Event Grid"]
  EG --> FN["Image resizer Function"]
  APP["Rider app GPS pings"] --> EH["Event Hubs<br/>partition key riderId"]
  EH --> TRK["Tracking service"]
  EH --> CAP["Capture to Data Lake"]
```

**How to choose:** "Is it a **command or business event** that must be processed reliably, maybe in order?" Service Bus. "Is it a **notification** that something changed, especially from Azure itself?" Event Grid. "Is it a **firehose** of data points I may want to replay or analyse?" Event Hubs.

**Follow-up:** *"Could you use Event Hubs for order events instead of Service Bus?"*

You could (it's how Kafka-style systems work), and replay is a real benefit. But you lose per-message settlement, built-in dead-lettering and scheduled delivery, and a poison message blocks its partition's progress unless you build your own parking logic. For business workflows like orders, Service Bus fits better. Event Hubs wins when you need replay, very high throughput, or Kafka compatibility.

**Follow-up:** *"Can Event Grid deliver the same event twice?"*

Yes: delivery is at-least-once, and retries happen if your endpoint is slow or returns errors. Handlers must be idempotent, deduplicating on the event's `id`.

**Follow-up:** *"How do you handle 50,000 rider GPS pings per second?"*

Event Hubs with enough partitions and capacity, partition key = rider ID (ordering per rider), consumers processing in batches, and **downsampling**: the tracking service keeps only the latest location per rider in Redis or Cosmos DB, while Capture archives the raw stream for analytics. Don't write every ping to a transactional database.

**What great candidates add:**
- Service Bus Premium for predictable performance, isolation and private networking at scale.
- Event Grid is ideal for **reacting to Azure resources** (blob created, Key Vault secret near expiry).

**Red flags:**
- "They're all just queues."
- Event Hubs for a low-volume command workflow that needs dead-lettering.

### Q32. How do you version events without breaking consumers?

**Short answer:** Prefer **additive, backward-compatible** changes: add optional fields; never remove, rename or change the meaning of existing ones. Make consumers **tolerant readers** that ignore what they don't know. Put a version in the event type or schema. For a genuinely breaking change, publish **v2 alongside v1** until every consumer has moved, then retire v1.

**Full answer:**

Events are a **public API** with consumers you may not even know about. A breaking change can silently stop Notifications, Promotions and Analytics at once.

| Change | Safe? | How to do it safely |
|---|---|---|
| Add an optional field | Yes | Consumers ignore it until they need it |
| Add a required field | No | Add as optional with a default first |
| Remove a field | No | Deprecate, track consumers, remove in v2 |
| Rename a field | No | Add the new name, populate both, remove the old later |
| Change a field's type or meaning | No | New field name or new event version |
| Change units (cents to dollars) | No, and dangerous | New field (`totalMinorUnits`) |

Using CloudEvents attributes to carry versions:

```json
{
  "specversion": "1.0",
  "type": "com.swiftbite.ordering.order-placed.v2",
  "source": "/ordering",
  "id": "8d2f3c1e-6f3a-4c1b-9d55-2b1f0d0c9a71",
  "time": "2026-12-01T19:42:10Z",
  "dataschema": "https://schemas.swiftbite.example/ordering/order-placed/v2.json",
  "data": {
    "orderId": "ORD-7781",
    "customerId": "c-1024",
    "restaurantId": "spice-route-kitchen",
    "totalMinorUnits": 2450,
    "currency": "USD"
  }
}
```

Supporting tools: a **schema registry** (Event Hubs has one, supporting Avro and JSON Schema), **contract tests** (consumer-driven contracts with Pact) in CI, and **AsyncAPI** documents describing what each service publishes.

**Follow-up:** *"Ordering wants to rename `total` to `totalAmount`. Walk me through it."*

Add `totalAmount` and keep populating `total` with the same value. Announce the deprecation, find every consumer (subscriptions list plus contract tests), help them switch, verify nobody reads `total` any more, then remove it, ideally as part of a planned v2.

**Follow-up:** *"How do you even know who consumes an event?"*

Service Bus subscriptions tell you who subscribes to a topic. Pair that with a catalog (AsyncAPI documents in a shared repo), contract tests that fail the producer's build if it breaks a consumer, and telemetry showing which services process which event types.

**Follow-up:** *"Thin events or fat events?"*

**Thin** (notification: "Order ORD-7781 changed", consumers call back for details) keeps events small and stable but creates runtime coupling and load on the source. **Fat** (event-carried state transfer: the event includes the data) lets consumers work independently but makes the event a bigger contract to version. SwiftBite uses fat events for core facts consumers need (order totals, restaurant ID) and thin ones for large or sensitive data.

**What great candidates add:**
- Never put **personal data** in events "just in case": every consumer then has to protect it.
- Event stores need **upcasters** that transform old event versions when replaying.

**Red flags:**
- "We'll coordinate a release with all consumers at once."
- No version anywhere in the event.

---

## Gateways and APIs

### Q33. How would you design a Backend for Frontend (BFF)?

**Short answer:** One backend per **client experience** (mobile app, web, possibly partner), owned by the team building that client. It aggregates and shapes calls to downstream services so the UI makes one round trip instead of nine, and handles client-specific concerns like sessions. Business rules stay in the domain services.

**Full answer:**

Before [Chapter 7](#services-gateways), SwiftBite's mobile home screen made **nine calls** on a 3G connection. After: one call to the **mobile BFF**.

```mermaid
flowchart TB
  MOB["Mobile app"] --> APIM["API Management"]
  WEB["Web app"] --> APIM
  APIM --> MBFF["Mobile BFF<br/>owned by the mobile team"]
  APIM --> WBFF["Web BFF<br/>cookie session, token handling"]
  MBFF --> CAT["Catalog"]
  MBFF --> ORD["Ordering"]
  MBFF --> PRO["Promotions"]
  WBFF --> CAT
  WBFF --> ORD
```

**Design rules:**
- **Aggregate and shape, don't decide.** The BFF combines "nearby restaurants + active order + promos" into one payload. Pricing and discount logic stay in Ordering and Promotions.
- **Parallel calls with timeouts and partial responses**, as in [Q23](#services-interview-senior).
- **Client-specific security:** the web BFF can keep tokens server-side and give the browser an HTTP-only cookie (the BFF pattern for SPAs), which reduces token theft from JavaScript.
- **Owned by the client team**, so UI changes don't wait for a backend team.
- **Cache per client:** the home screen payload can be cached briefly per area.

The **partner API** for restaurants is *not* a BFF. It's a public product with versioning, keys and quotas in API Management.

**Follow-up:** *"Version 3.2 of the mobile app is still used by 20% of customers. How does the BFF cope?"*

The BFF supports several client versions at once: the app sends its version in a header, the BFF shapes responses per version where needed, and feature flags hide features from old versions. Set a minimum supported version and use a forced-upgrade screen when old versions become too costly. The BFF is precisely where this mess belongs, so domain services stay clean.

**Follow-up:** *"Two BFFs both implement the same discount calculation. What's wrong?"*

Business logic has leaked into the BFFs. Now the web and mobile apps can show different prices. Move the rule into Promotions (or Ordering) and have both BFFs call it.

**Follow-up:** *"Why not do aggregation in API Management policies instead?"*

APIM can call multiple backends (`send-request`) and combine results, which is fine for something tiny. But branching logic, error handling and partial responses in XML policies become unmaintainable and hard to test. Keep the gateway thin; put aggregation in code.

**What great candidates add:**
- GraphQL (for example Hot Chocolate in .NET) as an alternative single flexible BFF, with its own trade-offs (query cost control, caching).
- A BFF per **experience**, not per device type, if the experiences are the same.

**Red flags:**
- One BFF shared by every client that slowly turns into a second monolith.
- BFFs talking to databases directly.

### Q34. Design rate limiting for a public API.

**Short answer:** Decide **who** you limit (API key or subscription, user, tenant, IP), the **algorithm** (token bucket for bursts, sliding window for fairness), **where** (edge WAF for abuse, API Management for products and quotas, the service for self-protection), and the **response** (`429` with `Retry-After`, and documented limits). Different tiers get different limits.

**Full answer:**

In [Chapter 7](#services-gateways), a scraper pulled every menu in Lakeview every few minutes, and the menu API slowed down for real customers.

| Algorithm | How it works | Good for | Watch out |
|---|---|---|---|
| **Fixed window** | N calls per minute, counter resets on the minute | Simple quotas | Bursts at window edges (2N in 2 seconds) |
| **Sliding window** | Counts over a rolling period | Fairness | Slightly more state |
| **Token bucket** | Tokens refill at a rate; each call spends one | Allowing short bursts | Tune bucket size and refill |
| **Concurrency limit** | Max requests in flight | Protecting expensive endpoints | Not a rate, a ceiling |

| Layer | Tool | Purpose |
|---|---|---|
| **Edge** | Front Door WAF rate-limit rules, bot protection | Stop abuse by IP or pattern before it reaches you |
| **Gateway** | APIM `rate-limit-by-key` and `quota-by-key` per product | Fair use per customer or partner tier |
| **Service** | ASP.NET Core rate limiter | Self-protection, whatever is in front |

```csharp
// shape only: in-process limits apply per instance
builder.Services.AddRateLimiter(o =>
{
    o.RejectionStatusCode = StatusCodes.Status429TooManyRequests;
    o.AddTokenBucketLimiter("menu", l =>
    {
        l.TokenLimit = 100;
        l.TokensPerPeriod = 50;
        l.ReplenishmentPeriod = TimeSpan.FromSeconds(1);
        l.QueueLimit = 0;
    });
});

app.UseRateLimiter();
app.MapGet("/restaurants/{id}/menu", GetMenu).RequireRateLimiting("menu");
```

The token bucket in that code, as a picture:

```mermaid
flowchart LR
  refill["Refill 50 tokens a second<br/>the bucket holds at most 100"] --> bucket[("Token bucket<br/>menu endpoint, per instance")]
  req["Menu request"] --> check{"Token left?"}
  bucket -.-> check
  check -->|"yes, spend one"| serve["Serve the menu"]
  check -->|"no, queue limit is 0"| reject["429 with Retry-After"]
```

**Follow-up:** *"The scraper rotates IP addresses. Now what?"*

IP limits alone won't work. Require an API key or sign-in for the full menu API, turn on WAF bot protection and managed rule sets, limit by behaviour (requests per key or per device), and make scraping cheap for you by caching menus at the edge. Your terms of service and legal options also exist.

**Follow-up:** *"How do you rate limit across regions?"*

Exact global counters need a shared store (Redis) and add latency to every request. Most teams accept **approximate, per-region limits** (for example, divide the limit across regions). Check how APIM counters behave in multi-region deployments before promising partners an exact number.

**Follow-up:** *"Rate limiting vs load shedding?"*

Rate limiting is **per-client fairness**: you've used your share. Load shedding is **self-preservation**: the service is overloaded, so it rejects the least important work first (analytics beacons before checkout), whoever sent it. You need both.

**What great candidates add:**
- Return headers that show the limit, remaining calls and reset time, so good clients can behave.
- Different limits per product tier in APIM: free partners, paid partners, internal apps.

**Red flags:**
- Rate limiting only in-process across 40 instances and calling it a global limit.
- Returning `500` or `503` instead of `429`.

### Q35. Which API Management policies would you use, and where?

**Short answer:** Policies run in four sections (`inbound`, `backend`, `outbound`, `on-error`) at four scopes (global, product, API, operation), combined with `<base />`. The everyday toolkit: `validate-jwt`, `rate-limit-by-key` and `quota-by-key`, `set-header` and `rewrite-uri`, `set-backend-service`, `cache-lookup` and `cache-store`, `cors`, `retry`, `validate-content`, and `mock-response`. Keep policies thin and in Git.

**Full answer:**

A realistic policy for SwiftBite's Orders API:

```xml
<policies>
  <inbound>
    <base />
    <cors allow-credentials="false">
      <allowed-origins><origin>https://app.swiftbite.example</origin></allowed-origins>
      <allowed-methods><method>GET</method><method>POST</method></allowed-methods>
    </cors>
    <validate-jwt header-name="Authorization" failed-validation-httpcode="401"
                  require-scheme="Bearer" output-token-variable-name="jwt">
      <openid-config url="https://{your-authority}/v2.0/.well-known/openid-configuration" />
      <audiences><audience>api://swiftbite-orders</audience></audiences>
    </validate-jwt>
    <rate-limit-by-key calls="60" renewal-period="60"
        counter-key="@(((Jwt)context.Variables["jwt"]).Subject)" />
    <set-header name="X-Correlation-Id" exists-action="skip">
      <value>@(context.RequestId.ToString())</value>
    </set-header>
    <set-backend-service backend-id="orders-backend" />
  </inbound>
  <backend>
    <forward-request timeout="10" />
  </backend>
  <outbound>
    <base />
    <set-header name="X-Powered-By" exists-action="delete" />
  </outbound>
  <on-error>
    <base />
    <set-header name="X-Trace-Id" exists-action="override">
      <value>@(context.RequestId.ToString())</value>
    </set-header>
  </on-error>
</policies>
```

| Policy | Section | Why |
|---|---|---|
| `cors` | inbound | Browser calls from the web app only |
| `validate-jwt` | inbound | Reject bad tokens before they reach services |
| `rate-limit-by-key` / `quota-by-key` | inbound | Fair use per user or partner |
| `set-header` | inbound / outbound | Correlation IDs in; hide server details out |
| `set-backend-service` | inbound | Route to a named backend (with load-balancing pools where supported) |
| `cache-lookup` / `cache-store` | inbound / outbound | Cache identical GETs (menus) |
| `forward-request timeout` | backend | Don't let a slow backend hold connections forever |
| `on-error` | on-error | Consistent error shape, trace ID for support |

Here's how a request moves through the four sections:

```mermaid
flowchart LR
  req["Client request"] --> inb["inbound<br/>global, product, API, operation<br/>joined by the base element"]
  inb --> back["backend<br/>forward-request with a timeout"]
  back --> outb["outbound<br/>hide server headers"]
  outb --> resp["Response to the client"]
  inb -.->|"validate-jwt fails"| err["on-error<br/>consistent error, trace ID"]
  back -.->|"forward-request times out"| err
  err -.-> resp
```

**Practical habits:**
- **Policy fragments** for reusable blocks (standard JWT validation used by every API).
- **Named values** for configuration, backed by **Key Vault** for secrets.
- **Revisions** to test policy changes safely before making them current, and **versions** for breaking API changes.
- **APIOps:** export policies to Git, review them in pull requests, and deploy through the pipeline.

**Follow-up:** *"The backend needs a secret API key from APIM. Where do you store it?"*

Best: no secret at all. Use APIM's **managed identity** with the `authentication-managed-identity` policy, and have the backend validate APIM's token. If a static key is unavoidable, store it as a **named value referencing Key Vault**, read through APIM's managed identity.

**Follow-up:** *"A policy change on Friday broke every API. How do you prevent that?"*

Treat policies as code: Git, pull-request review, automated deployment to a dev and test APIM instance first, smoke tests, then production, ideally using a **revision** you can test with a specific URL before making it current. No one edits production policies in the portal.

**Follow-up:** *"Should APIM call two services and merge their responses?"*

It *can* with `send-request`, but keep that minimal. Anything with logic, branching or partial-failure handling belongs in a BFF ([Q33](#services-interview-senior)).

**What great candidates add:**
- Know that policy errors (like a failed `validate-jwt`) flow into `on-error`, so a careless `on-error` can turn a clear `401` into a confusing `500`.
- APIM tiers differ in features (zones, multi-region, VNet, self-hosted gateway): check the tier matrix before designing.

**Red flags:**
- Business rules in policy expressions.
- Secrets pasted into policy XML.

---

## Compute

### Q36. Azure Container Apps vs AKS: how do you choose?

**Short answer:** **Container Apps** is serverless container hosting built on Kubernetes, with revisions, traffic splitting, KEDA autoscaling (including to zero), Dapr and managed ingress, and no cluster to operate. **AKS** gives the full Kubernetes API and control: custom operators, service mesh, node-level tuning, special hardware. Default to Container Apps; choose AKS when you need Kubernetes itself, or have a platform team to run it.

**Full answer:**

In [Chapter 8](#services-compute), one SwiftBite engineer wanted "Kubernetes for everything". The question that settled it: **"Which Kubernetes feature do we need that Container Apps doesn't give us?"** For most services, there wasn't one.

| | Azure Container Apps | Azure Kubernetes Service |
|---|---|---|
| **You manage** | Apps, revisions, scale rules | Cluster, node pools, upgrades, add-ons, policies |
| **Kubernetes API access** | No | Full |
| **Scaling** | KEDA-based HTTP and event rules, scale to zero | HPA, KEDA add-on, cluster autoscaler |
| **Traffic splitting** | Built in (revision weights) | Ingress, Gateway API, service mesh, Argo Rollouts |
| **Service-to-service** | Built-in discovery, optional Dapr | Kubernetes services, optional mesh (Istio-based add-on) |
| **Custom operators / CRDs** | No | Yes |
| **Hardware** | Consumption and dedicated workload profiles; GPU options exist (check availability) | Any VM size node pools, GPUs, spot nodes |
| **Ops effort** | Low | Medium to high |
| **Cost shape** | Per-second resources on consumption; dedicated profiles for steady load | Pay for nodes, whether busy or not |

**Choose AKS when** you need custom operators or CRDs, a full service mesh with fine-grained traffic policy, special scheduling or hardware, very large steady workloads where node-level efficiency pays off, or a multi-tenant internal platform. AKS Automatic narrows the operations gap (check its current status and limits).

**Follow-up:** *"Your security team wants encrypted service-to-service traffic. Container Apps or AKS?"*

Container Apps can encrypt traffic between apps inside an environment (check the environment's peer-traffic settings), which covers many requirements. If you need mesh features like per-service authorisation policies, mTLS with custom certificate authorities, or fine-grained traffic rules, AKS with the Istio-based service mesh add-on is the stronger fit.

**Follow-up:** *"When would you migrate a service from Container Apps to AKS?"*

When you hit a hard limit: a Kubernetes-native tool you must run (an operator), networking or scheduling control you can't get, or steady scale where dedicated nodes are clearly cheaper. Because both run containers, migration is mostly deployment manifests, not code, so starting on Container Apps isn't a trap.

**Follow-up:** *"At six million users, which is cheaper?"*

It depends on the load shape. Spiky or idle-heavy services are cheaper on Container Apps consumption (scale to zero, per-second billing). Steady, high-utilisation services can be cheaper on dedicated workload profiles or AKS nodes with reservations. Measure cost per service per month ([Chapter 11](#services-scale)) rather than arguing in general.

**What great candidates add:**
- The real cost of AKS is **people**: upgrades, CVE patching, add-on management and on-call.
- Mixing is normal: Functions for glue, Container Apps for most services, AKS for the few that need it.

**Red flags:**
- "Kubernetes is the industry standard, so we use AKS" with no specific need.
- "Container Apps can't do production." (It can.)

---

## Deployments

### Q37. How do you run a canary release with automatic rollback?

**Short answer:** Deploy the new version next to the old one, send it a small slice of traffic (1–5%), compare its health (error rate, latency and business KPIs) against the old version for a set number of requests, then increase traffic automatically if healthy, or send it back to 0% the moment a threshold is breached. The pipeline makes the decision, not a person staring at graphs.

**Full answer:**

[Chapter 9](#services-deployments)'s crisis: a Friday deploy of the new checkout broke Android payments for 40 minutes, and rollback took 30 more. A canary would have caught it with a fraction of users affected, and rolled back in seconds.

| Azure option | How traffic is split | Rollback |
|---|---|---|
| **Container Apps** | Revision weights (`95/5`) | Set the old revision to 100% |
| **AKS + Argo Rollouts or Flagger** | Weighted steps with automated analysis | Automatic abort on failed analysis |
| **App Service** | Slot traffic routing percentage | Route 0% to the slot, or swap back |
| **Front Door** | Weighted origins | Change weights |
| **API Management** | Backend pools with weights (check tier support) | Change weights |
| **Feature flags** | App Configuration percentage or targeting filters | Turn the flag off, no deploy needed |

```bash
# Container Apps: send 5% to the new revision (shape only)
az containerapp ingress traffic set -n ordering -g rg-swiftbite \
  --revision-weight ordering--v41=95 ordering--v42=5
```

The automated check compares versions (tag telemetry with the app version):

```kusto
AppRequests
| where TimeGenerated > ago(15m) and AppRoleName == "ordering"
| summarize total = count(), failed = countif(Success == false),
            p95 = percentile(DurationMs, 95) by AppVersion
| extend failureRate = todouble(failed) / total
```

The pipeline gate: if the new version's failure rate exceeds the old one's by more than an agreed margin (or p95 latency regresses), set its weight to 0 and fail the deployment. Otherwise, step up: 5%, 25%, 50%, 100%.

The same gate as a state diagram. Every step can only go up or straight to zero:

```mermaid
stateDiagram-v2
  state "New revision, 0% traffic" as Deployed
  state "5% canary" as Five
  state "25% of traffic" as TwentyFive
  state "50% of traffic" as Fifty
  state "100%, promoted" as Promoted
  state "Weight 0, deployment failed" as RolledBack
  [*] --> Deployed
  Deployed --> Five: pipeline sends the first slice
  Five --> TwentyFive: enough requests, gate passes
  TwentyFive --> Fifty: enough requests, gate passes
  Fifty --> Promoted: enough requests, gate passes
  Five --> RolledBack: failure rate or p95 worse than the old version
  TwentyFive --> RolledBack: gate fails
  Fifty --> RolledBack: gate fails
  Promoted --> [*]
  RolledBack --> [*]
```

**Follow-up:** *"The canary at 5% looked fine, but the bug only affects Android users, who are 3% of traffic. How do you catch that?"*

Segment the analysis by client platform and app version, not just overall error rate. Use **business KPIs** (payment success rate per platform), not only HTTP errors: the Android bug returned `200` with a failed payment. And consider **cohort canaries**: internal staff first, then one platform or one city.

**Follow-up:** *"What about the database during a canary?"*

Both versions run against the same database, so the schema must support both: expand and contract ([Q38](#services-interview-senior)). Also watch for data written by the new version that the old version can't read: a rollback then breaks things.

**Follow-up:** *"How long should each canary step last?"*

Long enough to see enough traffic to be meaningful, plus a **bake time** for slow-burn problems such as memory leaks or nightly jobs. Gate on a **minimum number of requests** (or orders) per step rather than a fixed number of minutes, especially at quiet times.

**What great candidates add:**
- Keep users **sticky** to one version during a canary, so their session doesn't flip between versions.
- Separate **deploy** from **release** with feature flags: the canary tests the code; the flag rollout tests the feature.

**Red flags:**
- "We watch the dashboard for 10 minutes and then click promote."
- Canary analysis based only on HTTP 5xx.

### Q38. How do you change a database schema with zero downtime?

**Short answer:** **Expand and contract** (also called parallel change): first add the new structure in a backward-compatible way; deploy code that writes to both and reads the new with a fallback; backfill; switch reads; stop writing the old; and only in a later release remove it. Every step must work with both the previous and the next app version.

**Full answer:**

SwiftBite's Ordering team wanted to replace `Orders.Total` (a decimal in dollars) with `TotalMinorUnits` (an integer in cents) and a `Currency` column.

| Release | Database | Application |
|---|---|---|
| **1 · Expand** | Add nullable `TotalMinorUnits` and `Currency` | No change |
| **2 · Dual write** | No change | Write both old and new columns; read old |
| **3 · Backfill** | Batch job fills the new columns for old rows | No change |
| **4 · Switch reads** | No change | Read new (fall back to old if null); still write both |
| **5 · Stop old writes** | No change | Write only new |
| **6 · Contract** | Drop `Total` | Remove fallback code |

Each release can be rolled back to the previous one safely, because the database supports both.

**Practicalities on Azure SQL:**
- Adding a nullable column is quick; adding a column with a default on a large table, or rebuilding indexes, needs care (online index operations, off-peak windows).
- **Backfill in small batches** (a few thousand rows per transaction), with throttling and a resumable watermark, to avoid long locks and log growth.
- Generate **idempotent migration scripts** (EF Core can produce them) and run them as a **pipeline step** before the app deploy.
- For Cosmos DB, schemas live in the documents: add a `schemaVersion` field and migrate lazily on read and write, or with a background job.

**Follow-up:** *"Why not run EF Core migrations at application startup?"*

Twenty instances starting at once all race to migrate. A long migration blocks startup, health checks fail, and the platform restarts the instances in a loop. Rollback is unclear, and the app's identity needs schema-change permissions it shouldn't have at runtime. Migrations belong in the pipeline, with a separate, more privileged identity.

**Follow-up:** *"The backfill touches 200 million rows. How do you run it safely?"*

As a resumable background job: process by key ranges in small batches, commit each batch, record a watermark so it can restart, throttle to protect production load, run off-peak, and monitor log space and DTU or vCore usage. Verify with counts and checksums before switching reads.

**Follow-up:** *"Can you roll back after the contract step?"*

Not easily: the old column is gone. That's why contract happens only after the new path has run in production long enough to be trusted, and why you keep point-in-time restore available as the last resort.

**What great candidates add:**
- The same rule applies to **events and APIs**: add, migrate, then remove ([Q32](#services-interview-senior)).
- Schema changes are **behaviour changes**: they go through the same review and canary discipline as code.

**Red flags:**
- `ALTER TABLE ... RENAME COLUMN` in the same release as the code change.
- "We schedule downtime on Sunday night." (At ten million users, someone is always ordering.)

---

## Security

### Q39. How should JWT validation work across many services?

**Short answer:** Validate tokens at the **gateway** (signature, issuer, audience, expiry) and again in **every service** (zero trust: never assume the internal network is safe), with each service checking its own audience and the scopes or roles needed for each operation. Service-to-service calls use the calling service's own identity (managed identity tokens) or an on-behalf-of exchange. Don't blindly forward user tokens everywhere.

**Full answer:**

```csharp
// Each service validates its own audience and scopes (shape only, Microsoft.Identity.Web)
builder.Services.AddAuthentication(JwtBearerDefaults.AuthenticationScheme)
    .AddMicrosoftIdentityWebApi(builder.Configuration.GetSection("AzureAd"));

builder.Services.AddAuthorizationBuilder()
    .AddPolicy("orders.read",  p => p.RequireScope("Orders.Read"))
    .AddPolicy("orders.write", p => p.RequireScope("Orders.Write"));

app.MapPost("/orders", PlaceOrder).RequireAuthorization("orders.write");
```

| Call type | Token | Example |
|---|---|---|
| **User to API** | User's access token, audience = the API | Ananya's app calls the Orders API |
| **Service to service, no user context** | App-only token from the caller's managed identity, checked by app role | Delivery's worker calls Catalog for pickup addresses |
| **Service to service, on behalf of a user** | On-behalf-of (OBO) token for the downstream audience | Ordering calls Payments, still acting as Ananya |
| **Customer sign-in** | Tokens from Microsoft Entra External ID | SwiftBite customer accounts |

**Validation essentials:**
- **Audience** per API (`api://swiftbite-orders`): a token for Catalog must not work on Payments.
- Signature keys from the authority's metadata, cached and **rotated** automatically (libraries handle key rollover).
- Small **clock skew** tolerance, short token lifetimes.
- **Authorise per operation** in the service, because only the service knows the business rule ("can this user cancel *this* order?").

**Follow-up:** *"APIM already validated the token. Why validate again in the service?"*

Because traffic can reach the service **without** going through APIM: a misconfigured route, an internal caller, an attacker inside the network. Zero trust means every service authenticates every request. Also, the gateway can check "valid token with Orders scope", but only Ordering can check "this order belongs to this customer".

**Follow-up:** *"Delivery needs to call Payments in the context of a user. How?"*

Use the **on-behalf-of** flow: Delivery exchanges the incoming user token for a token scoped to Payments that still carries the user's identity. Alternatively, Delivery calls with its own app-only token and passes the user ID explicitly, and Payments trusts Delivery's app role for that specific operation. OBO keeps the user's identity provable; app-only is simpler. Choose per operation, with least privilege.

**Follow-up:** *"How do you revoke a token before it expires?"*

JWTs are self-contained, so keep access tokens **short-lived** and rely on refresh tokens, which can be revoked. Microsoft Entra supports **continuous access evaluation** for supporting resources. For critical cases (a stolen admin token), a deny list checked at the gateway is a last resort.

**What great candidates add:**
- Don't stuff every permission into the token: tokens get huge and stale. Check fine-grained permissions in the service.
- Never forward a user's SwiftBite token to a third party like PayFlow; use your own credentials there.

**Red flags:**
- "The internal network is trusted, so services don't check tokens."
- One shared audience for every API.

---

## Scale and cost

### Q40. What are the basics of data consistency across multiple regions?

**Short answer:** Replicating data across regions forces a trade-off between **consistency, latency and availability**: CAP when the network partitions, and PACELC (latency vs consistency) the rest of the time. Most designs use **one write region with asynchronous replication** (fast, but a failover can lose recent writes) or **multi-region writes with conflict resolution**. Choose per type of data: strict for payments, relaxed for menus and rider locations.

**Full answer:**

On cricket-final night ([Chapter 11](#services-scale)), a regional outage forced SwiftBite to fail over. What each kind of data did depended on decisions made months earlier.

| Azure option | How it replicates | Consistency | Watch out |
|---|---|---|---|
| **Azure SQL failover groups / active geo-replication** | Asynchronous to secondary regions | Readable secondaries lag slightly | Failover can lose the last moments of writes (RPO above zero: check the documented targets) |
| **Cosmos DB, single write region** | Writes in one region, replicated to others | Choose a consistency level | Write latency from far regions |
| **Cosmos DB, multi-region writes** | Every region accepts writes | Conflicts resolved (last writer wins by default, or custom) | Strong consistency isn't available with multi-region writes |
| **Storage geo-redundancy** | Asynchronous copy to the paired region | Eventual | Failover is a deliberate operation |
| **Azure Managed Redis geo-replication** | Replicated caches across regions | Eventual | Check the feature's current status |

Cosmos DB consistency levels, from strongest to weakest:

| Level | Guarantee | SwiftBite use |
|---|---|---|
| **Strong** | Every read sees the latest committed write | Rarely worth the latency across regions |
| **Bounded staleness** | Reads lag by at most K versions or T time | Inventory-like counts |
| **Session** | Read-your-own-writes and monotonic reads within a session | Customer profile, order history (the common default) |
| **Consistent prefix** | Never see writes out of order | Activity feeds |
| **Eventual** | Converges eventually, no ordering guarantee | Rider location pings, ratings |

SwiftBite's choices: **Payments** writes to one region with a SQL failover group, because correctness matters more than write latency. The **Catalog read model** is in Cosmos DB in several regions with session consistency. **Rider locations** stay region-local and eventual, because a few seconds of loss is harmless.

**Follow-up:** *"Two regions accept writes, and the same order is updated in both. What happens?"*

A conflict. Cosmos DB resolves it by last writer wins (on a timestamp property by default) or a custom resolution procedure, which may silently drop one update. Better to **design conflicts out**: give each order a **home region** (where it was placed) that owns its writes, or use operations that commute (adding to a set rather than overwriting).

**Follow-up:** *"Azure SQL fails over to the secondary region with asynchronous replication. What's lost, and how do you recover?"*

Writes committed in the primary but not yet replicated: the RPO window. Recovery: reconcile against external systems of record (PayFlow's records of charges), use idempotency keys so retried requests don't double-apply, and communicate honestly with affected customers. Measure replication lag continuously so you know the size of the window.

**Follow-up:** *"What exactly does session consistency guarantee?"*

Within a session (the client passes a session token): you read your own writes, reads never go backwards in time, and writes are applied in order. Other sessions get eventual consistency. It's the sweet spot for user-facing data: Ananya always sees her own new address, while other readers may see it a moment later.

**What great candidates add:**
- Define **RPO and RTO per data type** with the business, then pick the technology.
- **Data residency** may limit which regions you can replicate to.
- Practise failover (game days, Chaos Studio): an untested failover plan is a hope, not a plan.

**Red flags:**
- "We'll use strong consistency everywhere across regions."
- Assuming failover loses nothing with asynchronous replication.

---

## Rapid-fire round

1. **What is a pivot transaction in a saga?** The point of no return: after it, you retry forward instead of compensating.
2. **What is an anti-corruption layer?** A translation layer that protects a new model from a legacy model's concepts.
3. **At-least-once delivery plus an idempotent consumer gives you…?** Effectively-once processing.
4. **What is a hot partition?** One partition key getting far more traffic than the others, which throttles that partition.
5. **What is the bulkhead pattern?** Isolating resources (pools, instances, concurrency limits) so one failure can't sink everything.
6. **What is a tolerant reader?** A consumer that ignores unknown fields and depends only on what it needs.
7. **What is parent-based sampling?** Child spans follow the sampling decision of their parent, so traces stay whole.
8. **What is head-of-line blocking in sessions?** A stuck message blocks every later message in the same session.
9. **What is a dark launch?** Deploying a feature that runs, or receives shadow traffic, without users seeing its results.
10. **RPO vs RTO?** RPO is how much data you can lose; RTO is how long you can be down.

**Next:** [Interview bank · Principal and architect (Q41–Q60)](#services-interview-principal), covering strategy, organisation design and full system-design scenarios.

## Sources

- Microsoft Learn: Azure Architecture Center, *Cloud design patterns* (Saga, Compensating Transaction, CQRS, Event Sourcing, Strangler Fig, Anti-Corruption Layer, Backends for Frontends, Rate Limiting, Bulkhead, Circuit Breaker).
- Microsoft Learn: *Choose between Azure messaging services: Event Grid, Event Hubs and Service Bus*.
- Microsoft Learn: *Durable Functions overview* and *Dapr Workflow* (Azure Container Apps).
- Microsoft Learn: *API Management policies reference*, *Error handling in API Management policies*, *APIOps*.
- Microsoft Learn: *Comparing Container Apps with other Azure container options*.
- Microsoft Learn: *Traffic splitting in Azure Container Apps*; *Azure Monitor OpenTelemetry sampling*.
- Microsoft Learn: *Consistency levels in Azure Cosmos DB*; *Multi-region writes and conflict resolution*; *Azure SQL failover groups*.
- Microsoft Learn: *Microsoft identity platform: on-behalf-of flow*; *Microsoft.Identity.Web*; *Continuous access evaluation*.
- Chris Richardson, microservices.io: *Saga*, *Transactional outbox*, *Idempotent consumer*, *API composition*.
- Martin Fowler: *StranglerFigApplication*, *ParallelChange*, *TolerantReader*, *CQRS*.
- Eric Evans, *Domain-Driven Design*; Vaughn Vernon, *Implementing Domain-Driven Design*.
- Sam Newman, *Building Microservices* (2nd edition) and *Monolith to Microservices*.
- Hector Garcia-Molina and Kenneth Salem, *Sagas* (1987).
- Google, *Site Reliability Engineering* (handling overload, cascading failures).
