---
title: Interview bank · Senior
track: Services
date: 2026-12-01
summary: Twenty senior questions on design and trade-offs for microservices and Azure, from bounded contexts and sagas to canary releases, expand-and-contract data changes and multi-region consistency. Each has follow-ups, what great candidates add, and warning signs.
---

Somebody writes an important letter, closes it and puts it in a coat pocket. A week later, it's still there. The writer has done everything right, and nobody has read a word.

Senior questions ask about such gaps. After these twenty, you can compare two or three designs, choose one, and say what it costs and what happens when it fails.

## Learning objectives

After reading this page, you'll be able to:

- Draw service boundaries and plan a migration
- Explain sagas, outbox, idempotency and CQRS
- Choose between Azure messaging and compute services
- Describe safe releases and database changes
- Compare options and defend your choice

## In short

This is part 2 of the Architect's Interview Bank: **20 senior questions (Q21–Q40)**. Junior questions ask "what is it?" Senior questions ask "**how would you design it, what would you give up, and what happens when it fails?**" Every question has:

- a short answer;
- a full answer based on SwiftBite;
- hard follow-up questions with answers;
- what great candidates add;
- red flags (warning signs).

Part 1 is [Junior and mid-level (Q1–Q20)](#services-interview-junior). Part 3 is [Principal and architect (Q41–Q60)](#services-interview-principal).

## How to use this bank

At senior level, the standard is higher. Knowing the pattern is no longer enough. You must know **when not to use it** and **what it costs**.

| What I score at senior level | Weak signal | Strong signal |
|---|---|---|
| **Structure** | Names a pattern immediately | Makes the requirement clear first, then designs |
| **Trade-offs** | One option shown as "the answer" | Two or three options compared, then a choice with reasons |
| **Azure specifics** | General boxes and arrows | Named services, tiers, settings and their limits |
| **Failure thinking** | "It retries" | "It retries at this layer only. It is safe to repeat because of this key. If the broker is down, the outbox keeps the messages" |
| **Operability** (running it) | Ignores life after release | Talks about alerts, dashboards, runbooks (step-by-step guides) and on-call |
| **Pragmatism** (being practical) | Makes everything too complex | "For SwiftBite at this size I would start with X, and move to Y when Z happens" |

### The four-step framework, senior edition

```mermaid
flowchart TB
  C["1 · Clarify<br/>Scale, consistency needs, latency budget, team shape"]
  D["2 · Design<br/>Two or three options, pick one with reasons"]
  T["3 · Trade-offs<br/>Cost, complexity, consistency, operability"]
  F["4 · Failure modes<br/>Partial failure, duplicates, ordering, recovery, observability"]
  C --> D --> T --> F
```

> **Aha!** Senior interviewers love the phrase "**it depends, and here is what it depends on**." "It depends" alone avoids the question. Here is a senior answer: "It depends on whether you need read-your-own-writes. If you do, I would use Cosmos DB session consistency. If not, eventual consistency is cheaper."

---

## Monolith and decomposition

The candidate draws three boxes in ten seconds: customers, restaurants, orders.

"Now a customer wants to order the same meal again with one tap," says Anita. "Which box changes?"

"All three," says the candidate.

"So who can release without asking the others?"

Nobody can. A thin answer draws the nouns. A strong one asks first what changes together.

### Q21. How do you decide where to draw service boundaries?

> **The idea:** A boundary should keep things that change together in one place. Look for business areas with their own words and rules.

**Short answer:** Draw borders around **business capabilities and bounded contexts**. A bounded context is an area with its own words, rules, data and speed of change, owned by one team. Do not cut by data object (a CustomerService) or by technical layer (a "data service").

Check a border like this: most transactions stay inside it, and calls across it are few and large rather than many and small.

**Full answer:**

When SwiftBite split its monolith ([Chapter 2](#services-breaking-monolith)), the first plan had an `OrderService`, a `CustomerService` and a `RestaurantService`, one for each group of tables. Within a month, every feature changed all three. The second plan followed the **words of the business**:

- In **Ordering**, an "order" is a basket, a price and a status.
- In **Delivery**, the same thing is a "delivery job" with a pickup point, a drop-off point and a rider.
- In **Payments**, it's an "authorisation" and a "capture".
- In **Catalog**, a "restaurant" is menus and opening hours. In **Partner Portal**, it is a business account that receives payments.

When the same word means different things to different people, you have found the border of a **bounded context**.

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
- **Event storming** (a workshop): put business events on a wall ("Order placed", "Rider assigned") and watch groups form.
- **Context mapping:** name the relationships between contexts (customer–supplier, conformist, anti-corruption layer, published language).
- **Team topology** (how teams are set up): one team should be able to own a context from start to end. Conway's law helps you or works against you.

| Good boundary signals | Bad boundary signals |
|---|---|
| Changes usually touch one service | Every feature changes three services together |
| Its own words and rules | Shared "God" objects that everyone uses |
| Data it can own completely | Constant joins with another service's data |
| Few, large calls to others | Many small calls in loops (N+1 over the network) |
| Changes at a different speed or needs different scaling | Same team, same release, same scaling: maybe it should be one service |

**Follow-up:** *"Two contexts both need 'Restaurant' data. Do you duplicate it or share it?"*

Each context keeps its **own model** of a restaurant, with only the fields it needs. Catalog owns the master record and publishes `RestaurantUpdated`. Delivery keeps a local copy of the pickup address and opening hours.

Ordering keeps the name and minimum order. Copying *data* is fine; sharing *ownership* is not. Only Catalog writes facts about restaurants.

**Follow-up:** *"How do you know you've cut in the wrong place?"*

The signs:

- features often need two or three services released together;
- you keep inventing transactions across services;
- services make many small synchronous calls to each other;
- two services keep reading each other's tables.

The fix can be to **join** services again. Undoing a bad split shows experience, not failure.

**Follow-up:** *"A team of eight engineers wants fifteen services. Your view?"*

Too many. Every service has a fixed cost (pipeline, dashboards, alerts, identity, on-call knowledge). A useful simple rule is one to three services per team. Start with large services. Split when there is a real reason (different scaling, different speed of change, different team).

**What great candidates add:**
- Borders follow **business capability**, which changes less often than organisation charts or features.
- Say that the goal is **autonomy** (freedom to act): a border is good if a team can release without asking another team. For example, Delivery changes how it finds a rider, and Ordering doesn't notice.

**Red flags:**
- One service per entity or table.
- "Nano-services" (one service for each function).
- No mention of data ownership.

### Q22. Walk me through executing a Strangler Fig migration.

> **The idea:** You replace an old system piece by piece while it keeps running. A layer in front decides whether the old or new code handles each request.

**Short answer:** Put a routing layer (facade) in front of the monolith. Take out one capability at a time into a new service, and send only that part of the traffic to it. Prove it works, then delete the old code.

Repeat until the monolith disappears. The hard parts are choosing the order, moving the data, and really finishing.

**Full answer:**

SwiftBite's order of steps ([Chapter 2](#services-breaking-monolith)):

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

The facade can be as simple as a settings file for YARP (a .NET reverse proxy):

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

The order SwiftBite chose:

1. **Notifications first** (low risk, few dependencies, easy to check).
2. Then **Delivery tracking** (needs different scaling, for GPS signals).
3. **Payments last** (highest risk, needs the most mature platform).

**Follow-up:** *"The capability's data lives in the monolith's database. How do you move it?"*

Move it in steps. Never have two writers that nobody controls:
1. The new service reads the monolith's data through an anti-corruption layer (a view or an API that translates).
2. Copy the data into the new service's store and keep it up to date (change data capture, or events that the monolith publishes through an outbox).
3. Change the owner: the new service becomes the only writer. The monolith reads through the service's API or events.
4. Delete the old tables when nothing reads them.

**Follow-up:** *"How do you choose the first slice?"*

Choose one with low business risk, few dependencies, clear value and an easy way to check that it is correct. It teaches the team about the platform (pipelines, observability, identity) as much as it moves code. Never start with Payments.

**Follow-up:** *"Not everything is an HTTP request. What about background jobs inside the monolith?"*

Move them out using events. The monolith publishes events (through an outbox). The new service receives them and does the work, and a feature flag turns the old job off. For a while, both can run side by side in "shadow mode" and you compare results before the switch.

**What great candidates add:**
- Set a **definition of done**: the old code is deleted. A monolith that is only half replaced is the most expensive design of all.
- Track progress with a simple number: the percentage of traffic or features that run outside the monolith.

**Red flags:**
- "Rewrite everything at once over six months."
- No plan for data, or two systems writing the same table "for now" with no end date.

---

## Data

"I'd use CQRS," says the candidate. "It scales."

"And what do you pay for it?" asks Anita.

"A second store that somebody must look after. And for a moment, the reader sees the old menu."

"Is that all right?"

"For the menu, yes. For the checkout, no." Anita writes down only the last sentence.

### Q23. With a database per service, how do you query across services?

> **The idea:** Each service's data is private, so you cannot join tables across them. You either ask each service or keep a prepared copy for reading.

**Short answer:** Never join across service databases directly. Use one of these:

- **API composition** (one part calls several services and joins the results);
- **CQRS read models** (views prepared in advance, filled by events);
- **copying the fields you need** through events;
- a separate **analytics store** for reports.

Choose by the speed you need, how new the data must be, and how often the query runs.

**Full answer:**

SwiftBite's "My orders" screen needs the order (Ordering), the restaurant name and logo (Catalog), the rider name (Delivery) and the payment status (Payments). That is four databases.

| Option | How it works | Pros | Cons | Best for |
|---|---|---|---|---|
| **API composition** | A BFF calls services at the same time and joins the results | Always fresh; easy to start | As slow as the slowest call; part can fail | Screens used rarely, detail pages |
| **CQRS read model** | Events build a ready-made view in its own store | One fast read; survives failures | Eventual consistency; code to maintain that builds the view | Busy screens such as "My orders" |
| **Data replication** | Each service keeps copies of the fields it needs | No dependency while running | Copied data to keep up to date | Small reference data (restaurant names) |
| **Analytics store** | CDC (change capture) or events into a data lakehouse or warehouse | Heavy queries do not touch production | Delay, often minutes | Reports and finance |

Here is API composition with timeouts that returns partial results in a safe way:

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

Each client to another service has its own timeout and circuit breaker (see [Q30](#services-interview-senior)). So one slow service spoils only one field, not the whole screen.

**Follow-up:** *"The composed call fans out to five services and one is slow. What does the user see?"*

A complete screen with one field reduced ("Rider: assigning…"), not a loading circle for 10 seconds. Use a timeout for each call, fallbacks for less important fields, and caching for data that changes slowly. If the screen is very busy, move it to a read model so there are no parallel calls at all.

**Follow-up:** *"Finance wants a nightly report joining orders, payments and payouts. Where does it run?"*

In an analytics store. It is filled by change data capture or events into a lakehouse (for example Microsoft Fabric). Report queries never run against service databases. That is exactly how SwiftBite's Friday outage happened in [Chapter 1](#services-monolith).

**What great candidates add:**
- Joins that are "easy" in a monolith become **product decisions** in microservices: how fresh does this screen really need to be?
- You can rebuild read models from events, so you can throw them away safely.

**Red flags:**
- "Give the reporting service read access to every database."
- Calling ten services synchronously on every page load.

### Q24. What is CQRS, and when is it worth it?

> **The idea:** Writing data and reading it often need different shapes. CQRS uses a separate model for each, which adds work, so the need must be real.

**Short answer:** Command Query Responsibility Segregation (CQRS) separates two models. One **changes** data (commands, checks, business rules). The other **reads** it (queries, ready-made views shaped for screens).
It is worth it when there are far more reads than writes, or reads need a very different shape or store. It is too much for simple create-read-update-delete (CRUD) apps.

**Full answer:**

SwiftBite's Catalog ([Chapter 3](#services-data)): restaurants edit menus a few times a day through the Partner Portal. Customers read menus millions of times a night.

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
| **1 · Separate models, same database** | Different classes and queries for reads and writes | Cleaner code, no infrastructure cost |
| **2 · Separate read store** | Reads come from a ready-made store updated by events | Many reads, different shape or scale |
| **3 · CQRS + event sourcing** | The write side stores events as the source of truth | Areas that need full history, or questions about past states |

**Trade-offs:** reads become very fast and scale on their own. But the read model is **eventually consistent** (a little behind), and you now maintain the code that builds it and a second store.

**Follow-up:** *"A bug corrupted the read model. How do you rebuild it?"*

You must be able to **rebuild** projections (read views). Replay events from the source (an event store or a kept stream), or build them again from the write database. Build a new version next to the old one (`menus-v2`), fill it, check it, move reads to it, then delete the old one. This is blue-green for data.

**Follow-up:** *"Is CQRS the same as event sourcing?"*

No. CQRS separates reads from writes. Event sourcing stores the list of events instead of the current state. They work well together, but you can use either one alone. Most systems that need CQRS do not need event sourcing.

**Follow-up:** *"A restaurant changes a price, the customer sees the old one, then checks out. Who's right?"*

The **command side** (the write side). At checkout, Ordering checks the price again against Catalog's source of truth. If the price changed, the app shows "The price of Butter Chicken changed to 12.50" and asks the customer to confirm. The read model is for showing; decisions use the trusted data.

**What great candidates add:**
- CQRS can be used in **one part** of one service, not in the whole system.
- Make the read model safe for repeats and order (version numbers for each aggregate, a group of related data). Then copied or late events do not overwrite newer data.

**Red flags:**
- Using CQRS everywhere "for scalability".
- Treating the read model as the source of truth.

### Q25. Compare cache invalidation strategies.

> **The idea:** A cached copy becomes wrong when the source changes. Each strategy is a different way to notice this or limit how long it lasts.

**Short answer:** The choices are:

- TTL expiry (simple; data can be old, but only for a limited time);
- delete on write (cache-aside);
- write-through (update cache and database together);
- write-behind (cache first, database later: risky);
- event-driven removal (react to change events);
- keys with versions.

In practice, combine them. Use events to keep data fresh, TTL as a safety net, and stampede protection for popular keys.

**Full answer:**

| Strategy | How | Freshness | Risk | SwiftBite use |
|---|---|---|---|---|
| **TTL only** | Entries expire after N minutes | Old for up to N | Simple; how old is limited | Restaurant list for each area |
| **Delete on write** | The writer deletes the key after updating the DB | Fresh on next read | Race conditions, where timing causes errors (see follow-up) | Customer profile |
| **Write-through** | The writer updates DB and cache together | Fresh | Slower writes; cache fills with data nobody reads | Session-like data |
| **Write-behind** | Write to cache, save to DB later | Fresh in cache | Data is lost if the cache dies | Almost never for business data |
| **Event-driven** | A receiver of `MenuChanged` deletes or refreshes keys | Almost real time | Event delay; missed events | Menus across services |
| **Versioned keys** | The key includes a version (`menu:{id}:v{n}`) | Immediate when the version changes | Old entries stay until TTL | Menus after many edits at once |
| **CDN purge** | Remove Front Door cache paths | Fresh at the edge | Removal takes time | Menu images |

**Stampede protection:** join requests into one (`HybridCache` does this inside one copy), add random time to TTLs, and refresh the busiest keys before they expire.

**Follow-up:** *"Describe a race where cache-aside serves stale data until the TTL expires."*

1. Reader A misses the cache and reads the **old** price from the database.
2. Writer B updates the price and deletes the cache key.
3. Reader A, a little slow, writes the **old** price into the cache.

Here is the same race as a sequence:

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

Now the cache holds old data until the TTL ends. There are ways to reduce this. Keep a TTL as a safety net (never infinite). For example, with a TTL of 60 seconds, the wrong price is gone after a minute at most. Store a version with the value and only overwrite it with a newer one. Or use a short lease or lock when filling the cache after a write.

**Follow-up:** *"How do you invalidate in-memory (L1) caches across 30 instances?"*

The options:

- a backplane (a shared channel, Redis pub/sub) that sends removal messages to all copies;
- short L1 TTLs, so data is old only for a short time;
- tag-based removal in `HybridCache` (check your version);
- or simply not using L1 for data that changes often.

If you get this wrong, users see different prices depending on which copy of the app answers them.

**Follow-up:** *"When would you use write-behind?"*

Rarely, and only for data you can afford to lose or rebuild: counters, view counts, rate-limit counts. Never for orders or payments.

**What great candidates add:**
- Measure how old the data is, not only the hit ratio. How old is the data that users really see?
- The service that owns the data must **own** cache removal too.

**Red flags:**
- "Infinite TTL plus delete on write is always enough."
- Write-behind for financial data.

---

## Observability

### Q26. How do you choose a sampling strategy for distributed tracing?

> **The idea:** Keeping every trace costs too much, so you keep some. The choice is whether to decide before or after you know how the request ended.

**Short answer:** **Head-based** sampling decides at the start of a request (keep 10%, for example). It is cheap and the same in all services, but it may throw away the rare failing request. **Tail-based** sampling decides after the trace ends (keep all errors and slow traces, and only some of the rest).

It gives much more useful data, but it needs a collector that holds spans. In both cases, every service must make the same decision for one trace (parent-based sampling).

**Full answer:**

At two million users, SwiftBite's full tracing cost more than some of its services. Sampling (keeping only part) had to happen. The question was which kind.

| | Head-based | Tail-based |
|---|---|---|
| **When it decides** | At the root span | After the whole trace completes |
| **Keeps all errors?** | No, only a percentage | Yes, by rule |
| **Infrastructure** | None (inside the SDK) | A collector layer (OpenTelemetry Collector) that holds spans in memory |
| **Cost** | Lowest | Collector compute, plus the cost of sending what is kept |
| **Consistency** | Easy: the `sampled` flag travels in `traceparent` | The collector must see all spans of a trace |
| **Best for** | Large, healthy traffic | Catching rare failures and very slow requests |

With the Azure Monitor OpenTelemetry Distro, head sampling with a fixed percentage is one setting:

```csharp
// shape only: newer distro versions may also offer rate-limited sampling; check the docs
builder.Services.AddOpenTelemetry().UseAzureMonitor(o => o.SamplingRatio = 0.1f); // keep 10% of traces
```

Application Insights multiplies counts by the sampling rate. So request rates and failure percentages stay correct even when only 10% of traces are stored. Metrics, which are already added up, are not sampled.

For tail sampling, run an **OpenTelemetry Collector** (for example as a Container App or an AKS deployment) with a tail-sampling processor. Send what it keeps to Azure Monitor.

**Follow-up:** *"You sampled at 5% and the one failing checkout trace you needed is gone. How do you fix that?"*

Keep **all errors**: tail-sampling rules ("keep if any span has an error or the time is over 2 seconds"). Or use different rates for different paths: 100% for Payments, 5% for menu reads. Errors and error logs can always be kept, and they still carry the trace ID.

**Follow-up:** *"Service A samples at 10%, service B at 50%. What happens?"*

You get broken traces. B records spans whose parents A threw away, and A keeps traces that are missing B's spans. Use a **parent-based sampler**, so later services obey the `sampled` flag in `traceparent`. Set the rate once, at the edge.

**Follow-up:** *"How do you keep logs and traces consistent under sampling?"*

Connect logs to traces with the trace ID. Then either sample logs with the same decision (at debug level, log only for sampled traces), or always keep warning and error logs. Never sample audit logs.

**What great candidates add:**
- Sampling is a trade-off between **cost and useful information**. Decide which questions you need to answer (debug one checkout, or measure p99 latency) and sample for them.
- Watch the cost of the collector layer itself.

**Red flags:**
- "We sample 1% of all logs randomly."
- Sampling individual spans instead of whole traces.

---

## Resilience

"The restaurant says no after the payment. What then?" asks Anita.

"We roll everything back," says the candidate.

"The SMS too? Geeta has already read it."

"No. I can only send a second one: sorry, your order was cancelled."

You can't undo everything. A senior answer plans what comes next.

### Q27. Saga: choreography vs orchestration, and how does compensation work?

> **The idea:** No single transaction covers several services. A saga runs local steps, and if one fails it undoes the earlier ones with new actions.

**Short answer:** A saga is a series of **local transactions** in several services. If a step fails, **compensating actions** undo the earlier steps in business terms (cancel the payment, cancel the order). In **choreography**, services react to each other's events, with nobody in charge: loosely tied, but hard to follow.

In **orchestration**, a coordinator (orchestrator) tells each service what to do and keeps the state: clear and easy to watch, but central.

**Full answer:**

SwiftBite's checkout saga ([Chapter 5](#services-resilience)):

1. **Ordering:** create order ORD-7781 as `Pending`.
2. **Payments:** authorise payment with PayFlow.
3. **Partner Portal / Catalog:** Spice Route Kitchen accepts the order.
4. **Delivery:** assign a rider.
5. **Payments:** capture the payment; **Ordering:** mark `Confirmed`.

If the restaurant says no (step 3), compensate: cancel the payment hold, mark the order `Cancelled`, and tell Geeta.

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
| **Control** | Spread out: each service reacts to events | A central coordinator |
| **Coupling** | Loose; services only know events | The coordinator knows every step |
| **Visibility** | Hard: the flow is spread over many codebases | Easy: one place shows the state |
| **Changing the flow** | Change several services | Change the orchestrator |
| **Risk** | Events that go in circles, "who handles this?" | The orchestrator grows too large and does everything |
| **Best for** | Short flows, 2–4 steps | Long flows or flows that matter a lot to the business |

Here is orchestration with Durable Functions:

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

Other choices that work well on Azure: Dapr Workflow on Container Apps, MassTransit or NServiceBus sagas over Service Bus, or Logic Apps for flows that connect many systems.

**Key ideas:**
- **Compensation is a business action**, not a database rollback. You cannot take back an SMS; you send "Sorry, your order was cancelled."
- Use **semantic locks**: middle states such as `Pending` that tell everyone the order is not final yet.
- Find the **pivot transaction** (the point of no return). After this step you do not undo. You move forward with retries (once the rider has the food, you deliver it).

**Follow-up:** *"The compensation itself fails: the refund API is down. Now what?"*

Compensations must be **safe to retry and idempotent**. A durable orchestrator retries with backoff and saves its state, so a crash does not lose the task. If all retries fail, put it in a "needs attention" queue with an alert and a runbook. A compensation can be late; it must never be lost.

**Follow-up:** *"What if the orchestrator crashes halfway through?"*

Durable orchestrators save their history. Durable Functions runs the orchestration again from its saved events and continues after the last finished step. Activities (the single steps) may run again after a crash, so they must be idempotent. Pass the order ID to PayFlow as the idempotency key.

**Follow-up:** *"Why not just use a distributed transaction (two-phase commit)?"*

2PC holds locks in all services while it waits for everyone. So one slow member blocks the others, and availability falls. Also, most cloud services (Service Bus, Azure SQL and an outside payment API together) cannot join one global transaction anyway. Sagas give up "all at once" to get availability, and accept middle states.

**What great candidates add:**
- Design the saga as a **state machine** (a set of states and moves) and draw it before you write code.
- You should be able to **trace** every saga run: one trace ID or saga ID through every step.

**Red flags:**
- "Roll back the other services' databases."
- Choreography for a ten-step flow nobody can draw.

### Q28. Explain the transactional outbox and inbox patterns.

> **The idea:** Saving data and sending a message are two separate writes, and one can fail. Both patterns record messages in the same database as the data.

**Short answer:** **Outbox:** save the business change *and* the message to send in the same local database, in one transaction. A separate relay (sender) then publishes the outbox rows to the broker. This fixes the dual-write problem: "database saved, but message lost".

**Inbox:** the receiver records the IDs of messages it has processed in its own database, in the same transaction as its effects, so copies are ignored. Together they give "effectively once" processing on top of at-least-once delivery (a message may arrive more than once).

**Full answer:**

The **dual-write problem:** Ordering saves ORD-7781 to Azure SQL and then publishes `OrderPlaced` to Service Bus. If the process crashes between the two, the order exists but nobody knows: no rider, no notification. If you publish first and crash before saving, you get a message for an order that does not exist.

```mermaid
flowchart TB
  API["Ordering API"] -->|"one local transaction"| DB["Orders table + Outbox table"]
  DB --> R["Outbox relay<br/>background worker or change feed"]
  R -->|"publish, then mark sent"| SB["Service Bus topic"]
  SB --> C["Consumer"]
  C -->|"one local transaction"| CDB["Side effects + Inbox table<br/>processed MessageIds"]
```

Here the order and its message are written together (atomically) with EF Core:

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

The relay takes unsent rows without blocking other copies of the relay:

```sql
-- shape only
SELECT TOP (50) Id, Type, Payload, AggregateId
FROM Outbox WITH (UPDLOCK, READPAST, ROWLOCK)
WHERE SentAt IS NULL
ORDER BY Id;
```

It publishes each one with `MessageId = OutboxMessage.Id` and `SessionId = AggregateId`. The first lets Service Bus duplicate detection catch some repeats. The second keeps the order of messages for one order. Then it sets `SentAt`.

| Relay option | How | Notes |
|---|---|---|
| **Polling worker** | A background service checks the outbox again and again | Simple; a small delay |
| **Change data capture** | The database's list of changes feeds the publisher | Less delay; more parts |
| **Cosmos DB change feed** | Write the order and the outbox item in one transactional batch in the same partition; the change feed processor publishes | Fits Cosmos DB naturally |
| **Libraries** | MassTransit or NServiceBus outbox; Dapr's outbox support | Less code, more framework |

**Follow-up:** *"The relay publishes, then crashes before marking the row as sent. What happens?"*

It publishes again after restart: **at-least-once**. So consumers need an **inbox** (or another way to be idempotent). If `MessageId` is the outbox ID, Service Bus duplicate detection can drop repeats within its time window. But the inbox is the real guarantee.

**Follow-up:** *"What if the message broker itself is down for 30 minutes?"*

Orders still succeed, because they are only written to the outbox. The relay retries with backoff, and when Service Bus comes back, the waiting messages are sent. Alert on **outbox age** (the oldest unsent row), so you know messages are waiting.

Make sure the catch-up does not flood consumers (limit the publish rate). Surviving a broker outage is exactly why the outbox exists.

**Follow-up:** *"Does the outbox preserve ordering?"*

With one relay reading in ID order, roughly yes. But with retries and several relays, guarantee order **for each aggregate**. Use Service Bus sessions keyed by order ID, or add a sequence number for each aggregate, so consumers can find and handle events in the wrong order.

**What great candidates add:**
- Clean old sent outbox rows and old inbox rows on a schedule, or the tables grow for ever.
- Saving to the inbox and the effect must be in **one** transaction. Otherwise the inbox is only a log.

**Red flags:**
- "We publish the message in a `finally` block."
- Believing that Service Bus guarantees delivery to your handler exactly once.

### Q29. Design idempotency keys for a payments API that must handle concurrent duplicates.

> **The idea:** Two copies of one request can arrive at the same moment. The server must let only one of them claim the key, then answer repeats from the saved result.

**Short answer:** The client sends a unique key for each logical action.

1. The server **claims** the key in one atomic step (a unique rule on customer plus key).
2. It stores a fingerprint of the request and a status.
3. It processes the request once and saves the response.
4. For any repeat, it **sends the saved response again**.

If a repeat arrives while the first is still running, it gets `409` with `Retry-After` (or waits). Pass the key on to the payment provider too.

**Full answer:**

This is how [Chapter 5](#services-resilience) fixes Geeta's double charge.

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
| Same key, **different** body | `422 Unprocessable Entity`: the key was used again for a different request |
| Same key, still in progress | `409 Conflict` with `Retry-After` (or wait briefly) |
| Same key, in progress, lease (time limit) expired | Recovery path (see follow-up) |

The claim step depends on the database, not on app code that checks first:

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

The record says `InProgress` with a lease (a time-limited claim). When the lease expires, the retry takes over and **asks PayFlow first**. We sent PayFlow the same idempotency key.

So repeating the charge call returns the first result instead of charging again, or we look up the payment by our reference. Then we save `Completed`. During recovery we never call "charge" with a new key.

**Follow-up:** *"Why not keep idempotency records in Redis? It's faster."*

Redis `SET key value NX EX` claims a key in one step, and for low-risk APIs that is fine. For payments it is not. A cache can remove data or lose it during failover.

A lost key then means a double charge. Keep payment idempotency records in the **same database and transaction** as the payment record.

**Follow-up:** *"How long do you keep the keys?"*

Longer than any client keeps retrying, plus some extra: often 24 hours to a few days for checkout. Write it down, and clean up with a scheduled job.

**What great candidates add:**
- Make keys separate for each customer (or API client), so two customers cannot use the same key or test each other's keys.
- Return a header that says the response was replayed. This helps debugging.

**Red flags:**
- "Check if the key exists, then insert": two requests at the same time can both pass the check.
- Idempotency only in your API, while the call to the payment provider is not idempotent.

### Q30. How do you tune a circuit breaker?

> **The idea:** A circuit breaker stops calling something that is failing, so it can recover. Tuning means deciding when to stop, for how long and what to do meanwhile.

**Short answer:** A circuit breaker stops calls to a failing system for a while. To tune it, decide:

- the **failure threshold** (share of failures over a time window);
- the **minimum throughput** (do not open after two calls);
- the **break duration** (the waiting time before testing again);
- **what counts as a failure** (5xx and timeouts, not 4xx);
- the **scope** (one for each dependency, ideally for each endpoint or host).

Set the values from real traffic, test with added faults, and always have a fallback (a backup plan). For example, the breaker for PayFlow is open, and Geeta can still read the menu.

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

The **order** of these strategies matters: total timeout on the outside, then retry, then circuit breaker, then the timeout for each attempt. Then the breaker sees every attempt, and retries stop as soon as it opens.

The standard resilience handler uses this order with sensible default values. Check the documentation for the current values before you depend on them.

| Setting | Too low | Too high |
|---|---|---|
| **Failure ratio** | Opens on normal noise | Keeps calling a dying service |
| **Minimum throughput** | Opens at 3 a.m. after two failed calls | Never opens on quiet paths |
| **Sampling duration** | Reacts too strongly to a short glitch | Reacts too slowly |
| **Break duration** | Opens and closes again and again | Stays open long after the system has recovered |

**Follow-up:** *"The breaker is flapping open and closed every few seconds. Why?"*

Possible causes: the threshold is too sensitive (minimum throughput too low or window too short). Or the break is too short for the system to recover. Or the half-open state lets too much traffic through at once.

Make the break longer, raise the minimum throughput, and add jitter so copies do not all test at the same moment.

**Follow-up:** *"You have 40 instances, each with its own breaker state. Is that a problem?"*

Usually not. Each copy learns how healthy the system is within one time window, and this independence makes it strong. A shared breaker state (in Redis) adds a new dependency and delay for little gain.

The exception is very low traffic per copy, when no copy sees enough calls to open. Then choose the scope carefully, or rely on protection at the gateway.

**Follow-up:** *"What do you do while the breaker is open?"*

Have a **fallback** (backup plan) that fits the business:

- menus: serve cached data;
- promotions: checkout continues without the discount suggestion;
- Payments: fail quickly with a clear message ("Payments are temporarily unavailable, try again in a minute").

Never drop the action silently. Send the breaker state as a metric, so the on-call person sees "PayFlow breaker OPEN" on the dashboard.

**What great candidates add:**
- One breaker for each **dependency endpoint**: one failing PayFlow region should not block another.
- Combine it with **bulkheads** (separate connection pools or limits for each dependency). Then one slow system cannot use up all threads.

**Red flags:**
- Counting 404s and validation errors as failures.
- A breaker with no fallback and no alert.

---

## Messaging

"I'd take Event Hubs for everything," says a candidate. "It can carry the most."

"Then comes one order that nobody can read," says Anita. "Who moves it out of the way?"

"With Event Hubs, I'd have to build that. Service Bus has a dead-letter queue. So orders go there, and the riders' GPS signals to Event Hubs."

### Q31. Service Bus vs Event Grid vs Event Hubs: how do you choose?

> **The idea:** The three carry different things. Ask whether you are sending business work, a notice that something changed or a large stream of data.

**Short answer:**

- **Service Bus** is business messaging for commands and business events that must not be lost: queues, topics, sessions, transactions, DLQ.
- **Event Grid** is a light service that pushes "something changed" messages, including events from Azure resources.
- **Event Hubs** is a high-volume stream log with partitions, retention and replay, for data such as rider GPS signals.

Many real systems use all three.

**Full answer:**

| | Service Bus | Event Grid | Event Hubs |
|---|---|---|---|
| **Model** | Broker: queues, topics, subscriptions | Event router: push (and pull with namespace topics) | Partitioned append-only log |
| **Message type** | Commands, business events | Single "something happened" messages | Streams of measurements or events |
| **Delivery** | Pull, peek-lock, at-least-once | Push with retries, at-least-once | Consumers read at their own offset |
| **Ordering** | FIFO per session | Not guaranteed | Per partition |
| **Replay** | No (once completed, it's gone) | No | Yes, within retention |
| **Dead-lettering** | Built in | To Blob Storage | None built in |
| **Throughput** | High | High fan-out | Very high (millions of events) |
| **Extras** | Transactions, duplicate detection, scheduling | CloudEvents, filtering, Azure system events, MQTT | Kafka endpoint, Capture to storage, schema registry |

SwiftBite uses each one for what it does best:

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

**How to choose:**

- Is it a **command or business event** that must be processed reliably, maybe in order? Use Service Bus.
- Is it a **notice** that something changed, especially from Azure itself? Use Event Grid.
- Is it a **very large flow** of data points that you may want to replay or study? Use Event Hubs.

**Follow-up:** *"Could you use Event Hubs for order events instead of Service Bus?"*

You could (Kafka-style systems work this way), and replay is a real benefit. But you lose control of each message (settling), built-in dead-lettering and scheduled delivery. One poison message also blocks its partition unless you build your own parking logic.

For business flows such as orders, Service Bus fits better. Event Hubs wins when you need replay, very high volume or Kafka compatibility.

**Follow-up:** *"Can Event Grid deliver the same event twice?"*

Yes. Delivery is at-least-once, and Event Grid tries again if your endpoint is slow or returns errors. Handlers must be idempotent and remove copies using the event's `id`.

**Follow-up:** *"How do you handle 50,000 rider GPS pings per second?"*

Use Event Hubs with enough partitions and capacity. Use the rider ID as partition key (this keeps order for each rider). Consumers process in batches and **downsample**.
The tracking service keeps only the newest location of each rider in Redis or Cosmos DB. Capture saves the raw stream for analysis. Do not write every signal to a transactional database.

**What great candidates add:**
- Service Bus Premium gives steady performance, separation and private networking for large systems.
- Event Grid is very good for **reacting to Azure resources** (a blob created, a Key Vault secret close to expiry).

**Red flags:**
- "They're all just queues."
- Event Hubs for a small command flow that needs dead-lettering.

### Q32. How do you version events without breaking consumers?

> **The idea:** Other teams read your events, often without telling you. So a change must not break a reader that still expects the old shape.

**Short answer:** Prefer changes that **only add** and still work with old code. Add optional fields. Never remove, rename or change the meaning of existing fields.

Make consumers **tolerant readers** that ignore what they do not know. For example, Ordering adds a field for the tip. Notifications doesn't know it, skips it and sends the SMS as before. Put a version in the event type or schema (data shape). For a change that really breaks things, publish **v2 next to v1** until every consumer has moved, then remove v1.

**Full answer:**

Events are a **public API**, with consumers you may not even know. A breaking change can silently stop Notifications, Promotions and Analytics at the same time.

| Change | Safe? | How to do it safely |
|---|---|---|
| Add an optional field | Yes | Consumers ignore it until they need it |
| Add a required field | No | Add as optional with a default first |
| Remove a field | No | Mark it as old, track consumers, remove it in v2 |
| Rename a field | No | Add the new name, fill both, remove the old one later |
| Change a field's type or meaning | No | New field name or new event version |
| Change units (cents to dollars) | No, and dangerous | New field (`totalMinorUnits`) |

Here the version is carried in CloudEvents attributes:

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

Tools that help: a **schema registry** (Event Hubs has one, with Avro and JSON Schema). Also use **contract tests** (tests written from the consumer's needs, for example with Pact) in CI, and **AsyncAPI** documents that describe what each service publishes.

**Follow-up:** *"Ordering wants to rename `total` to `totalAmount`. Walk me through it."*

1. Add `totalAmount` and keep filling `total` with the same value.
2. Announce that `total` will be removed.
3. Find every consumer (list of subscriptions plus contract tests) and help them switch.
4. Check that nobody reads `total` any more.
5. Remove it, ideally as part of a planned v2.

**Follow-up:** *"How do you even know who consumes an event?"*

Service Bus subscriptions show who subscribes to a topic. Add a catalogue (AsyncAPI documents in a shared repo). Add contract tests that fail the sender's build if a consumer would break. And add data that shows which services process which event types.

**Follow-up:** *"Thin events or fat events?"*

- **Thin** events are short notices: "Order ORD-7781 changed", and consumers call back for details. The events stay small and stable, but the services depend on each other while running, and the source gets more load.
- **Fat** events (event-carried state transfer: the event includes the data) let consumers work on their own, but the event is a bigger contract to version.

SwiftBite uses fat events for main facts that consumers need (order totals, restaurant ID) and thin ones for large or sensitive data.

**What great candidates add:**
- Never put **personal data** in events "just in case". Every consumer then has to protect it.
- Event stores need **upcasters** (code that changes old event versions to the new shape) when replaying.

**Red flags:**
- "We will release all consumers at the same time."
- No version anywhere in the event.

---

## Gateways and APIs

### Q33. How would you design a Backend for Frontend (BFF)?

> **The idea:** A mobile app and a website need different data. A small backend for each one shapes the answer to fit its screens.

**Short answer:** One backend for each **client experience** (mobile app, web, maybe partners), owned by the team that builds that client. It collects and shapes calls to the services behind it, so the screen needs one round trip instead of nine.

It also handles things that are special to that client, such as sessions. Business rules stay in the domain services.

**Full answer:**

Before [Chapter 7](#services-gateways), SwiftBite's mobile home screen made **nine calls** on a slow 3G connection. After the change, it makes one call to the **mobile BFF**.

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
- **Collect and shape, do not decide.** The BFF joins "nearby restaurants + active order + promos" into one answer. Price and discount rules stay in Ordering and Promotions.
- **Calls at the same time, with timeouts and partial answers**, as in [Q23](#services-interview-senior).
- **Security that fits the client:** the web BFF can keep tokens on the server and give the browser an HTTP-only cookie (the BFF pattern for single-page apps). This makes it harder for JavaScript to steal tokens.
- **Owned by the client team**, so screen changes do not wait for a backend team.
- **Cache for each client:** the home screen answer can be cached for a short time for each area.

The **partner API** for restaurants is *not* a BFF. It's a public product with versioning, keys and quotas in API Management.

**Follow-up:** *"Version 3.2 of the mobile app is still used by 20% of customers. How does the BFF cope?"*

The BFF supports several client versions at once. The app sends its version in a header, the BFF changes the answer for each version where needed, and feature flags hide features from old versions. Set a lowest supported version, and show a "you must update" screen when old versions cost too much.

The BFF is exactly the right place for this mess, so domain services stay clean.

**Follow-up:** *"Two BFFs both implement the same discount calculation. What's wrong?"*

Business logic has moved into the BFFs, where it does not belong. Now the web and mobile apps can show different prices. Move the rule into Promotions (or Ordering) and let both BFFs call it.

**Follow-up:** *"Why not do aggregation in API Management policies instead?"*

APIM can call several backends (`send-request`) and join the results, which is fine for something very small. But branches, error handling and partial answers in XML policies become very hard to maintain and test. Keep the gateway thin and put the joining in code.

**What great candidates add:**
- GraphQL (for example Hot Chocolate in .NET) can be one flexible BFF instead, with its own trade-offs (controlling query cost, caching).
- One BFF for each **experience**, not for each device type, if the experiences are the same.

**Red flags:**
- One BFF shared by every client that slowly becomes a second monolith.
- BFFs talking to databases directly.

### Q34. Design rate limiting for a public API.

> **The idea:** A limit protects your service and keeps use fair. Decide who is limited, how requests are counted and what they see when they hit it.

**Short answer:** Decide:

- **who** you limit (API key or subscription, user, tenant, IP);
- the **algorithm** (token bucket to allow bursts, sliding window for fairness);
- **where** (edge WAF against abuse, API Management for products and quotas, the service to protect itself);
- the **response** (`429` with `Retry-After`, and written limits).

Different customer levels get different limits.

**Full answer:**

In [Chapter 7](#services-gateways), a scraper (a data-copying program) downloaded every menu in Lakeview every few minutes. The menu API became slow for real customers.

| Algorithm | How it works | Good for | Watch out |
|---|---|---|---|
| **Fixed window** | N calls per minute, the count resets each minute | Simple quotas | Bursts at the window borders (2N in 2 seconds) |
| **Sliding window** | Counts over a moving time period | Fairness | A little more data to store |
| **Token bucket** | Tokens are added at a steady rate; each call uses one | Allowing short bursts | Choose the bucket size and refill rate |
| **Concurrency limit** | The most requests at the same time | Protecting costly endpoints | It is not a rate; it is an upper limit |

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

Here is the token bucket from that code, as a picture:

```mermaid
flowchart LR
  refill["Refill 50 tokens a second<br/>the bucket holds at most 100"] --> bucket[("Token bucket<br/>menu endpoint, per instance")]
  req["Menu request"] --> check{"Token left?"}
  bucket -.-> check
  check -->|"yes, spend one"| serve["Serve the menu"]
  check -->|"no, queue limit is 0"| reject["429 with Retry-After"]
```

**Follow-up:** *"The scraper rotates IP addresses. Now what?"*

Limits by IP alone will not work. Require an API key or sign-in for the full menu API. Turn on WAF bot protection and managed rule sets.

Limit by behaviour (requests for each key or device). Make scraping cheap for you by caching menus at the edge. You also have your terms of service and legal options.

**Follow-up:** *"How do you rate limit across regions?"*

Exact counts for the whole world need a shared store (Redis) and add delay to every request. Most teams accept **rough limits for each region** (for example, divide the limit between regions). Check how APIM counts work across many regions before you promise partners an exact number.

**Follow-up:** *"Rate limiting vs load shedding?"*

Rate limiting is **fairness for each client**: you have used your share. For example, one scraper uses up its calls, and Geeta's app works as before. Load shedding is **self-protection**: the service is overloaded, so it refuses the least important work first (analytics messages before checkout), whoever sent it. You need both.

**What great candidates add:**
- Return headers that show the limit, calls left and reset time, so good clients can behave well.
- Different limits for each product level in APIM: free partners, paid partners, internal apps.

**Red flags:**
- Limiting only inside each of 40 app copies and calling it a global limit.
- Returning `500` or `503` instead of `429`.

### Q35. Which API Management policies would you use, and where?

> **The idea:** A policy is a rule that runs as a request passes through the gateway. Put shared checks there and keep business logic in the services.

**Short answer:** Policies are rules that run in four parts (`inbound`, `backend`, `outbound`, `on-error`) at four levels (global, product, API, operation). They are joined with `<base />`. The common tools are:

- `validate-jwt`;
- `rate-limit-by-key` and `quota-by-key`;
- `set-header` and `rewrite-uri`;
- `set-backend-service`;
- `cache-lookup` and `cache-store`;
- `cors`, `retry`, `validate-content` and `mock-response`.

Keep policies thin and in Git.

**Full answer:**

Here is a realistic policy for SwiftBite's Orders API:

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
| `set-header` | inbound / outbound | Add correlation IDs on the way in; hide server details on the way out |
| `set-backend-service` | inbound | Route to a named backend (with load-balancing pools where supported) |
| `cache-lookup` / `cache-store` | inbound / outbound | Cache identical GETs (menus) |
| `forward-request timeout` | backend | Do not let a slow backend hold connections for ever |
| `on-error` | on-error | The same error format every time, with a trace ID for support |

Here is how a request moves through the four parts:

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
- **Policy fragments** for blocks you use again and again (for example, one standard token check used by every API).
- **Named values** for settings, backed by **Key Vault** for secrets.
- **Revisions** to test policy changes safely before you make them live, and **versions** for breaking API changes.
- **APIOps:** export policies to Git, review them in pull requests, and release through the pipeline.

**Follow-up:** *"The backend needs a secret API key from APIM. Where do you store it?"*

Best is no secret at all. Use APIM's **managed identity** with the `authentication-managed-identity` policy, and let the backend check APIM's token. If you must use a fixed key, store it as a **named value that points to Key Vault**, read with APIM's managed identity.

**Follow-up:** *"A policy change on Friday broke every API. How do you prevent that?"*

Treat policies as code: Git, pull request review and automatic release. Go first to a dev and test APIM instance, run smoke tests (quick basic checks), then production. Ideally use a **revision** that you can test with a special URL before you make it live. Nobody edits production policies in the portal.

**Follow-up:** *"Should APIM call two services and merge their responses?"*

It *can* with `send-request`, but keep it very small. Anything with logic, branches or partial failures belongs in a BFF ([Q33](#services-interview-senior)).

**What great candidates add:**
- Know that policy errors (such as a failed `validate-jwt`) go into `on-error`. A careless `on-error` can turn a clear `401` into a confusing `500`.
- APIM tiers have different features (zones, multi-region, VNet, self-hosted gateway). Check the tier table before you design.

**Red flags:**
- Business rules in policy expressions.
- Secrets pasted into policy XML.

---

## Compute

### Q36. Azure Container Apps vs AKS: how do you choose?

> **The idea:** Both run containers. The question is whether you need full Kubernetes control, or only want your containers hosted.

**Short answer:** **Container Apps** is serverless container hosting built on Kubernetes. It has revisions, traffic splitting, KEDA autoscaling (also to zero), Dapr and managed ingress, and there is no cluster to run. **AKS** gives the full Kubernetes API and control: custom operators, service mesh, settings for each node, special hardware.

Start with Container Apps. Choose AKS when you need Kubernetes itself, or when a platform team can run it.

**Full answer:**

In [Chapter 8](#services-compute), one SwiftBite engineer wanted "Kubernetes for everything". This question ended the discussion: **"Which Kubernetes feature do we need that Container Apps does not give us?"** For most services, there was none.

| | Azure Container Apps | Azure Kubernetes Service |
|---|---|---|
| **You manage** | Apps, revisions, scale rules | Cluster, node pools, upgrades, add-ons, policies |
| **Kubernetes API access** | No | Full |
| **Scaling** | KEDA-based HTTP and event rules, scale to zero | HPA, KEDA add-on, cluster autoscaler |
| **Traffic splitting** | Built in (revision weights) | Ingress, Gateway API, service mesh, Argo Rollouts |
| **Service-to-service** | Built-in discovery, optional Dapr | Kubernetes services, optional mesh (Istio-based add-on) |
| **Custom operators / CRDs** | No | Yes |
| **Hardware** | Consumption and dedicated workload profiles; GPU options exist (check availability) | Any VM size node pools, GPUs, spot nodes |
| **Operations effort** | Low | Medium to high |
| **Cost shape** | Per-second resources on consumption; dedicated profiles for steady load | Pay for nodes, whether busy or not |

**Choose AKS when** you need:

- custom operators or CRDs (your own Kubernetes resource types);
- a full service mesh with detailed traffic rules;
- special scheduling or hardware;
- very large steady work, where good use of each node saves money;
- an internal platform shared by many teams.

AKS Automatic makes operations easier (check its current status and limits).

**Follow-up:** *"Your security team wants encrypted service-to-service traffic. Container Apps or AKS?"*

Container Apps can encrypt traffic between apps inside one environment (check the environment's peer-traffic settings). This covers many needs. You may need mesh features: access rules for each service, mTLS with your own certificate authority, or detailed traffic rules. Then AKS with the Istio-based service mesh add-on is the better choice.

**Follow-up:** *"When would you migrate a service from Container Apps to AKS?"*

When you hit a hard limit. Examples: a Kubernetes tool you must run (an operator), network or scheduling control you cannot get, or steady load where dedicated nodes are clearly cheaper. Both run containers, so moving is mainly new deployment files, not new code. So starting on Container Apps is not a trap.

**Follow-up:** *"At six million users, which is cheaper?"*

It depends on the load pattern. Services with sudden peaks or long quiet times are cheaper on Container Apps consumption (scale to zero, billing per second). Steady, busy services can be cheaper on dedicated workload profiles or AKS nodes with reservations.

Measure the cost of each service per month ([Chapter 11](#services-scale)) instead of arguing in general.

**What great candidates add:**
- The real cost of AKS is **people**: upgrades, security patches, add-on care and on-call.
- Mixing is normal: Functions for small connecting jobs, Container Apps for most services, AKS for the few that need it.

**Red flags:**
- "Kubernetes is the industry standard, so we use AKS", with no real need.
- "Container Apps can't do production." (It can.)

---

## Deployments

"I send 5% to the new version and look at the errors," says the candidate. "No errors, so I go on."

"No errors," says Anita, "and Geeta still can't pay."

"Then I looked at the wrong number. I'd count the payments that succeed."

### Q37. How do you run a canary release with automatic rollback?

> **The idea:** A canary is a small share of users who try the new version first. Automatic checks decide whether to widen the release or go back.

**Short answer:**

1. Put the new version next to the old one.
2. Send it a small part of the traffic (1–5%).
3. Compare its health (error rate, delay and business numbers) with the old version over a set number of requests.
4. If it is healthy, increase traffic automatically. If a limit is broken, send it back to 0% at once.

The pipeline decides, not a person looking at graphs.

**Full answer:**

[Chapter 9](#services-deployments)'s crisis: a Friday release of the new checkout broke Android payments for 40 minutes, and rollback took 30 more. A canary would have found it while only a few users were affected, and rolled back in seconds.

| Azure option | How traffic is split | Rollback |
|---|---|---|
| **Container Apps** | Revision weights (`95/5`) | Set the old revision to 100% |
| **AKS + Argo Rollouts or Flagger** | Weighted steps with automatic checks | Stops automatically when a check fails |
| **App Service** | Slot traffic routing percentage | Route 0% to the slot, or swap back |
| **Front Door** | Weighted origins | Change weights |
| **API Management** | Backend pools with weights (check tier support) | Change weights |
| **Feature flags** | App Configuration percentage or targeting filters | Turn the flag off, no deploy needed |

```bash
# Container Apps: send 5% to the new revision (shape only)
az containerapp ingress traffic set -n ordering -g rg-swiftbite \
  --revision-weight ordering--v41=95 ordering--v42=5
```

The automatic check compares versions (add the app version to the data the app sends):

```kusto
AppRequests
| where TimeGenerated > ago(15m) and AppRoleName == "ordering"
| summarize total = count(), failed = countif(Success == false),
            p95 = percentile(DurationMs, 95) by AppVersion
| extend failureRate = todouble(failed) / total
```

The pipeline gate (pass/fail check): the new version may fail more often than the old one only by an agreed small amount. If it fails more, or p95 delay gets worse, set its share to 0 and fail the release. If not, go up: 5%, 25%, 50%, 100%.

Here is the same gate as a state diagram. Each step can only go up, or straight to zero:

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

Look at results for each client platform and app version separately, not only the total error rate. Use **business numbers** (payment success rate for each platform), not only HTTP errors. The Android bug returned `200` with a failed payment. Also think about **group canaries**: company staff first, then one platform or one city.

**Follow-up:** *"What about the database during a canary?"*

Both versions use the same database, so the schema must work for both: expand and contract ([Q38](#services-interview-senior)). Also watch for data written by the new version that the old version cannot read. Then a rollback breaks things.

**Follow-up:** *"How long should each canary step last?"*

Long enough to see a useful amount of traffic. Add a **bake time** (waiting time) for slow problems such as memory leaks or nightly jobs. Require a **minimum number of requests** (or orders) for each step, not a fixed number of minutes, especially at quiet times.

**What great candidates add:**
- Keep each user on one version (**sticky**) during a canary, so their session does not switch between versions.
- Separate **deploy** from **release** with feature flags. The canary tests the code; the flag rollout tests the feature.

**Red flags:**
- "We watch the dashboard for 10 minutes and then click promote."
- Canary analysis based only on HTTP 5xx.

### Q38. How do you change a database schema with zero downtime?

> **The idea:** Old and new code run at the same time during a release. So you add the new shape first and remove the old one much later.

**Short answer:** **Expand and contract** (also called parallel change):

1. Add the new structure in a way that still works with old code.
2. Release code that writes to both, and reads the new one with a fallback to the old.
3. Backfill (fill in old rows).
4. Switch reads to the new one.
5. Stop writing the old one.
6. Remove it only in a later release.

Every step must work with both the previous and the next app version. It's like a new phone number: you keep the old one until nobody calls it any more.

**Full answer:**

SwiftBite's Ordering team wanted to replace `Orders.Total` (a decimal number in dollars) with `TotalMinorUnits` (a whole number in cents) and a `Currency` column.

| Release | Database | Application |
|---|---|---|
| **1 · Expand** | Add nullable `TotalMinorUnits` and `Currency` | No change |
| **2 · Dual write** | No change | Write both old and new columns; read old |
| **3 · Backfill** | Batch job fills the new columns for old rows | No change |
| **4 · Switch reads** | No change | Read new (fall back to old if null); still write both |
| **5 · Stop old writes** | No change | Write only new |
| **6 · Contract** | Drop `Total` | Remove fallback code |

You can roll back each release to the one before it safely, because the database works with both.

**Practicalities on Azure SQL:**
- Adding a column that may be empty (nullable) is quick. Adding a column with a default value to a large table, or rebuilding indexes, needs care (online index operations, quiet hours).
- **Backfill in small batches** (a few thousand rows per transaction), with a speed limit and a saved position (watermark) so you can continue. This avoids long locks and a very large log.
- Create **migration scripts that are safe to run again** (EF Core can produce them) and run them as a **pipeline step** before the app deploy.
- For Cosmos DB, the schema is inside the documents. Add a `schemaVersion` field and convert documents when you read or write them, or with a background job.

**Follow-up:** *"Why not run EF Core migrations at application startup?"*

- Twenty copies of the app start together and all try to migrate at once.
- A long migration blocks start-up, health checks fail, and the platform restarts the copies again and again.
- Rollback is not clear.
- The app's identity would need rights to change the schema, which it should not have while running.

Migrations belong in the pipeline, with a separate identity that has more rights.

**Follow-up:** *"The backfill touches 200 million rows. How do you run it safely?"*

As a background job that can be stopped and continued:

- process key ranges in small batches and save each batch;
- record a watermark, so it can restart;
- limit the speed to protect production;
- run at quiet times;
- watch log space and DTU or vCore use.

Check with counts and checksums (totals that prove the data matches) before you switch reads.

**Follow-up:** *"Can you roll back after the contract step?"*

Not easily: the old column is gone. So contract only after the new way has run in production long enough to trust it. Keep point-in-time restore as the last choice.

**What great candidates add:**
- The same rule applies to **events and APIs**: add, move, then remove ([Q32](#services-interview-senior)).
- Schema changes are **behaviour changes**. Give them the same review and canary care as code.

**Red flags:**
- `ALTER TABLE ... RENAME COLUMN` in the same release as the code change.
- "We plan downtime on Sunday night." (With ten million users, someone is always ordering.)

---

## Security

### Q39. How should JWT validation work across many services?

> **The idea:** Each service should check who is calling, even for internal calls. A check at the front door alone is not enough.

**Short answer:** Check tokens at the **gateway** (signature, issuer, audience, expiry) and again in **every service**. This is zero trust: never believe the internal network is safe. Each service checks its own audience and the scopes or roles needed for each action.

For calls between services, use the calling service's own identity (managed identity tokens) or an on-behalf-of exchange. Do not just pass user tokens everywhere.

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
| **User to API** | User's access token, audience = the API | Geeta's app calls the Orders API |
| **Service to service, no user context** | App-only token from the caller's managed identity, checked by app role | Delivery's worker calls Catalog for pickup addresses |
| **Service to service, on behalf of a user** | On-behalf-of (OBO) token for the downstream audience | Ordering calls Payments, still acting as Geeta |
| **Customer sign-in** | Tokens from Microsoft Entra External ID | SwiftBite customer accounts |

**Validation essentials:**
- **Audience** per API (`api://swiftbite-orders`): a token for Catalog must not work on Payments.
- Signature keys come from the sign-in server's metadata. They are cached and **changed** automatically (libraries handle new keys).
- A small allowed **clock difference**, and short token lifetimes.
- **Check permission for each action** in the service, because only the service knows the business rule ("can this user cancel *this* order?").

**Follow-up:** *"APIM already validated the token. Why validate again in the service?"*

Traffic can reach the service **without** going through APIM: a wrong route, an internal caller, an attacker inside the network. Zero trust means every service checks every request. Also, the gateway can check "valid token with Orders scope". Only Ordering can check "this order belongs to this customer".

**Follow-up:** *"Delivery needs to call Payments in the context of a user. How?"*

Use the **on-behalf-of** flow. Delivery exchanges the user's token for a token made for Payments that still carries the user's identity. Another way: Delivery calls with its own app-only token and sends the user ID, and Payments trusts Delivery's app role for that one action.

OBO lets you prove who the user is; app-only is simpler. Choose for each action, with least privilege.

**Follow-up:** *"How do you revoke a token before it expires?"*

A JWT carries all its information itself, so keep access tokens **short-lived** and depend on refresh tokens, which can be cancelled. Microsoft Entra supports **continuous access evaluation** for resources that support it. For serious cases (a stolen admin token), a block list checked at the gateway is a last choice.

**What great candidates add:**
- Do not put every permission into the token: tokens become very large and out of date. Check detailed permissions in the service.
- Never send a user's SwiftBite token to an outside company such as PayFlow. Use your own credentials there.

**Red flags:**
- "The internal network is trusted, so services don't check tokens."
- One shared audience for every API.

---

## Scale and cost

### Q40. What are the basics of data consistency across multiple regions?

> **The idea:** Regions are far apart, so keeping copies identical takes time. You trade freshness against speed and the ability to keep working.

**Short answer:** Copying data between regions forces a trade-off between **consistency** (all see the same data), **latency** (delay) and **availability**. CAP describes the choice when the network breaks. PACELC adds the choice between delay and consistency the rest of the time. Most designs use one of these:

- **one write region with asynchronous copying** (fast, but a failover can lose recent writes);
- **writes in many regions with conflict resolution**.

Choose for each type of data: strict for payments, relaxed for menus and rider locations.

**Full answer:**

On cricket-final night ([Chapter 11](#services-scale)), a regional outage forced SwiftBite to fail over. What happened to each kind of data depended on decisions made months before.

| Azure option | How it replicates | Consistency | Watch out |
|---|---|---|---|
| **Azure SQL failover groups / active geo-replication** | Copied later (asynchronous) to other regions | Readable copies are a little behind | Failover can lose the last moments of writes (RPO above zero: check the published targets) |
| **Cosmos DB, single write region** | Writes in one region, replicated to others | Choose a consistency level | Write latency from far regions |
| **Cosmos DB, multi-region writes** | Every region accepts writes | Conflicts are solved (last writer wins by default, or your own rule) | Strong consistency is not available with multi-region writes |
| **Storage geo-redundancy** | Copied later to the paired region | Eventual | Failover is something you start on purpose |
| **Azure Managed Redis geo-replication** | Replicated caches across regions | Eventual | Check the feature's current status |

Cosmos DB consistency levels, from strongest to weakest:

| Level | Guarantee | SwiftBite use |
|---|---|---|
| **Strong** | Every read sees the newest saved write | The extra delay across regions is rarely worth it |
| **Bounded staleness** | Reads are behind by at most K versions or T time | Stock-like counts |
| **Session** | You read your own writes, and reads never go back in time, inside one session | Customer profile, order history (the common default) |
| **Consistent prefix** | You never see writes in the wrong order | Activity lists |
| **Eventual** | All copies match in the end; no order guaranteed | Rider location signals, ratings |

SwiftBite's choices:

- **Payments** writes to one region with a SQL failover group, because being correct matters more than write speed.
- The **Catalog read model** is in Cosmos DB in several regions with session consistency.
- **Rider locations** stay in their own region with eventual consistency, because losing a few seconds does no harm.

**Follow-up:** *"Two regions accept writes, and the same order is updated in both. What happens?"*

A conflict. Cosmos DB solves it by "last writer wins" (by default, using a time stamp) or your own procedure. One update may be silently thrown away.

It is better to **design conflicts away**. Give each order a **home region** (where it was placed) that owns its writes. Or use actions whose order does not matter (adding to a set instead of overwriting).

**Follow-up:** *"Azure SQL fails over to the secondary region with asynchronous replication. What's lost, and how do you recover?"*

You lose writes that the main region saved but had not copied yet: the RPO window. To recover:

- compare with outside systems that hold the true records (PayFlow's list of charges);
- use idempotency keys, so repeated requests are not applied twice;
- tell affected customers honestly.

Measure replication lag all the time, so you know how big the window is.

**Follow-up:** *"What exactly does session consistency guarantee?"*

Inside one session (the client sends a session token): you read your own writes, reads never go back in time, and writes are applied in order. Other sessions get eventual consistency. It is the best middle choice for data that users see.

Geeta always sees her own new address, while others may see it a moment later.

**What great candidates add:**
- Agree **RPO and RTO for each type of data** with the business, then choose the technology.
- **Data residency** may limit which regions you can replicate to.
- Practise failover (game days, Chaos Studio). A failover plan that was never tested is only a hope.

**Red flags:**
- "We'll use strong consistency everywhere across regions."
- Assuming failover loses nothing with asynchronous replication.

---

## Rapid-fire round

"What is RPO?" asks Anita. "Recovery point objective," says the candidate.

"And for the owner of Spice Route Kitchen?"

"How many of the last orders may be lost when something breaks."

Answer all ten in words that the owner would understand.

1. **What is a pivot transaction in a saga?** The point of no return: after it, you move forward with retries instead of undoing.
2. **What is an anti-corruption layer?** A translation layer that keeps ideas from an old system out of a new model.
3. **At-least-once delivery plus an idempotent consumer gives you…?** Effectively-once processing.
4. **What is a hot partition?** One partition key gets much more traffic than the others, so that partition is slowed down.
5. **What is the bulkhead pattern?** Keeping resources apart (pools, copies, limits), so one failure cannot sink everything.
6. **What is a tolerant reader?** A consumer that ignores unknown fields and depends only on what it needs.
7. **What is parent-based sampling?** Child spans follow the sampling decision of their parent, so traces stay whole.
8. **What is head-of-line blocking in sessions?** A stuck message blocks every later message in the same session.
9. **What is a dark launch?** Releasing a feature that runs, or receives copied traffic, while users do not see its results.
10. **RPO vs RTO?** RPO is how much data you can lose; RTO is how long you can be down.

**Next:** [Interview bank · Principal and architect (Q41–Q60)](#services-interview-principal), covering strategy, organisation design and full system-design scenarios.

## Summary

- Ask about the requirement before you name a pattern.
- Compare two or three options, then choose and say why.
- Plan for failure: timeouts, repeats and messages that arrive twice.
- Change contracts and databases in steps that old code can still use.
- Name the Azure service and the trade-off it brings.

## Next steps

- [Interview bank · Principal and architect](#services-interview-principal)
- [Interview bank · Junior and mid-level](#services-interview-junior)
- [Chapter 5 · Idempotency, retries and sagas](#services-resilience)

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
