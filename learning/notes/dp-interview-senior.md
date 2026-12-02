---
title: Interview bank · Senior
track: Design Patterns
date: 2026-12-02
summary: Twenty-two senior design pattern questions on sagas, read models, partitioning, migration, the edge, sidecars, resilience pipelines, stamps and configuration, each with follow-ups that probe pattern boundaries and edge cases.
---

## In short

This is part 2 of the Design Patterns interview bank: **Q19–Q40, the senior tier**. Junior questions ask "what is it?". Senior questions ask "where does it break, what does it cost, and what do you combine it with?" Every question here is anchored in a real NexusCommerce crisis from [the story](#dp-story), and every follow-up pushes on a **pattern boundary**: the exact point where a pattern stops helping and starts hurting.

> **Aha!** Senior interviewers don't reward the most patterns. They reward the candidate who says "that's the wrong pattern here, because…" and is right.

## How to use this tier

### What changes at senior level

| Junior answer | Senior answer |
|---|---|
| "A saga uses compensations." | "Order the steps around the pivot, and protect the gaps with semantic locks." |
| "CQRS has a read model." | "Here's how the UI behaves while the projection lags, and how I rebuild it." |
| "Use a circuit breaker." | "Here's the pipeline order, why, and how I stop retries tripling the load." |
| "Put a gateway in front." | "Here's what the gateway may own, and what must stay in the service." |

### The senior answer framework

Use the junior five beats, then add the two that interviewers at this level are listening for:

```mermaid
flowchart LR
  P["Problem and context"] --> N["Pattern and mechanism"]
  N --> B["Boundary<br/>where it stops applying"]
  B --> F["Failure mode<br/>what breaks under load or partial failure"]
  F --> C["Composition<br/>what it needs alongside it"]
  C --> A["Azure and .NET<br/>service, setting, code shape"]
```

### The three parts of the bank

| Part | Questions | Level |
|---|---|---|
| [Junior and mid-level](#dp-interview-junior) | Q1–Q18 | Each pattern, its purpose and its first boundary |
| **Senior (this page)** | Q19–Q40 | Edge cases, boundaries and how patterns fail together |
| [Principal and architect](#dp-interview-principal) | From Q41 | Selection, composition, organisation and cost at platform scale |

Keep the [Pattern boundaries cheat sheet](#dp-cheatsheet) open while you practise.

> **Try this yourself:** for every question, answer the follow-ups *before* reading them. If you can predict the follow-up, you're answering at senior level.

---

## Sagas in depth

### Q19. Choreography vs orchestration: how do you choose, and when does each one break?

**Short answer:** In **choreography**, each service reacts to events and emits its own; nobody owns the flow. In **orchestration**, a coordinator sends commands and tracks state. Choose choreography for short, stable flows between loosely related contexts; choose orchestration when the flow is long, branches, needs timeouts, or someone must answer "where is order 1042?". Choreography breaks as the flow grows; orchestration breaks when the orchestrator absorbs domain logic or its in-flight instances can't survive a code change.

**Full answer:**

Year 1: NexusCommerce's checkout was choreographed across **7 handlers**. Adding "hold credit" meant changing three services. When Trisha's order stalled, Darshan needed four log queries and 40 minutes to find which handler had silently dropped it.

```mermaid
flowchart TB
  subgraph chor["Choreography: the flow is implicit"]
    O1["Orders"] -.->|"OrderPlaced"| C1["Credit"]
    C1 -.->|"CreditHeld"| I1["Inventory"]
    I1 -.->|"StockReserved"| P1["Payments"]
    P1 -.->|"PaymentCaptured"| O1
  end
  subgraph orch["Orchestration: the flow is a program"]
    S["Checkout orchestrator<br/>Azure Functions durable"] -->|"HoldCredit"| C2["Credit"]
    S -->|"ReserveStock"| I2["Inventory"]
    S -->|"CapturePayment"| P2["Payments"]
  end
```

| Breaks when… | Choreography | Orchestration |
|---|---|---|
| The flow grows | Adding a step touches several services; cycles appear | Fine: change one program |
| You need timeouts | Nobody owns "nothing happened for 30 minutes" | Durable timers handle it |
| Domain logic creeps | Logic stays in the domains | The orchestrator becomes a god service deciding credit rules |
| Code changes mid-flight | Each handler versions independently | In-flight instances replay old history against new code |
| Teams scale | Good autonomy | The orchestrator's team becomes a bottleneck |

NexusCommerce ended with a **hybrid**: checkout *inside* the Orders context is orchestrated; *between* contexts (Invoicing and Fulfilment reacting to `OrderConfirmed`) it's choreographed.

> **Boundary check:** an orchestrator may decide *sequence*; it must never decide *business rules*. "Is credit available?" is Credit's call; the orchestrator only asks.

> 🔗 **Deep dive:** The basics are already covered in [Messaging · Ch 8 · Poison messages, DLQs and sagas — Choreography vs orchestration](#messaging-failures/h-choreography-vs-orchestration). Full saga design is in [Chapter 3](#dp-saga).

**What great candidates add:**
- Choreography's real cost is *observability*: you need a correlation ID on every event and a saga-state view built from events.
- Durable orchestrations are logically central but physically resilient: state lives in the backend, and a crashed worker resumes elsewhere.

**Red flags:**
- "Orchestration is always better because it's easier to read."
- An orchestrator making synchronous HTTP calls in a chain, which is a distributed monolith with extra steps.

**Interviewer follow-up:** *In a choreographed saga, who owns the timeout when Inventory never answers?*

**Answer:** Nobody, unless you design it. Options: each participant protects its own resources with a lease (Credit's hold expires after 30 minutes via a scheduled Service Bus message), or you add a "saga monitor" that watches for incomplete flows, at which point you've half-built an orchestrator. Leases are good defensive design even with an orchestrator.

**Interviewer follow-up:** *You deploy a new checkout orchestration while 3,000 instances are in flight. What breaks?*

**Answer:** Durable Functions rebuilds orchestrator state by **replaying history** against the code. Change the order or number of activity calls and in-flight instances fail with non-determinism errors. Options: start new instances under a new orchestration name (`CheckoutV2`) and keep V1 until it drains; deploy side by side; or use the platform's orchestration versioning support (check the current docs). Keeping orchestrations short-lived makes draining quick.

**Interviewer follow-up:** *Isn't the orchestrator a single point of failure?*

**Answer:** Not technically: its history is persisted (Azure Storage, MSSQL, Netherite or the managed Durable Task Scheduler), so any worker can resume it. The real dependencies are the backend's availability and throughput, and the organisational bottleneck of one team owning every flow.

---

### Q20. Explain compensatable, pivot and retriable transactions. How do you order saga steps?

**Short answer:** Chris Richardson's classification. **Compensatable** transactions can be semantically undone. The **pivot** is the go/no-go step: once it commits, the saga *will* complete. **Retriable** transactions come after the pivot and must eventually succeed, so they're idempotent and retried. Order: every step that can fail for business reasons goes *before* the pivot; only steps that can't fail for business reasons go after it.

**Full answer:**

The year 1 incident happened because capture ran **before** stock reservation: Trisha's card was charged, then Inventory said no. The redesigned checkout:

| Step | Type | Compensation |
|---|---|---|
| T1 Create order as Pending | Compensatable | Mark Rejected |
| T2 Hold credit | Compensatable | Release hold |
| T3 Reserve stock | Compensatable | Release reservation |
| T4 Authorise with PayRail | Compensatable | Void authorisation |
| **T5 Capture with PayRail** | **Pivot** | (none: forward only) |
| T6 Confirm order | Retriable | n/a |
| T7 Book ShipWise collection | Retriable | n/a |
| T8 Notify Invoicing | Retriable | n/a |

```mermaid
stateDiagram-v2
  [*] --> Pending
  Pending --> CreditHeld: credit ok
  CreditHeld --> StockReserved: stock ok
  StockReserved --> Authorised: PayRail authorises
  Authorised --> Captured: pivot commits
  Captured --> Confirmed: retry until done
  Confirmed --> [*]
  CreditHeld --> Compensating: stock refused
  StockReserved --> Compensating: authorisation declined
  Compensating --> Rejected: holds released
  Rejected --> [*]
```

Splitting PayRail into **authorise** (compensatable by voiding) and **capture** (pivot) is the key move. A refund after capture is technically possible, but it costs fees, shows up on Trisha's statement and needs reconciliation, so the design treats capture as the point of no return.

> **Watch out!** If a post-pivot step can fail for a *business* reason (an invalid delivery address), it isn't retriable. Move that validation before the pivot.

**What great candidates add:**
- After the pivot, failures need **forward recovery** (retry, alternate carrier, human task), not compensation.
- The pivot is often the step with an external, irreversible side effect, so put it as late as possible.

**Red flags:**
- Capturing payment first "because payment is the most important step".
- Treating a refund as a casual compensation with no cost to the customer or finance.

**Interviewer follow-up:** *What if a "retriable" step fails permanently anyway?*

**Answer:** Then it was misclassified, but production happens. Park the saga in a "needs attention" state, alert, and let a human or a separate business process decide (alternate carrier, or a cancellation-and-refund flow run as a *new* saga). Don't let the orchestrator improvise a refund it was never designed to issue.

**Interviewer follow-up:** *Card authorisations expire. How does that affect step order?*

**Answer:** Anything slow between authorise and capture risks the authorisation lapsing (the window is provider-specific; check PayRail's terms). So no long waits, such as backorders, go between T4 and T5. If stock might take days, either capture later with a fresh authorisation or reserve stock first and authorise only when it's confirmed. Set the saga's timeout shorter than the authorisation window.

---

### Q21. Sagas have no isolation. What anomalies does that cause, and how do semantic locks and other countermeasures help?

**Short answer:** Each local transaction commits immediately, so other requests can see and act on a saga's in-between state. That causes **lost updates** (one saga overwrites another's change), **dirty reads** (reading data a saga later compensates) and **fuzzy reads** (two steps of one saga read different values). Richardson's countermeasures: **semantic lock** (a pending state that warns others), **commutative updates**, **pessimistic view** (reorder steps), **reread value** (optimistic check), **version file** (record operations to handle reordering) and **by value** (pick the mechanism by business risk).

**Full answer:**

Three NexusCommerce examples:

- **Lost update:** the checkout saga is about to set order 1042 to Confirmed while Trisha's colleague cancels it. Last writer wins, and a cancelled order ships.
- **Dirty read:** saga A holds 12,000 of credit; saga B, for another order, sees too little credit and is rejected; then saga A compensates and releases the hold. B was refused for credit that was never really used.
- **Fuzzy read:** a promotion ends between T1 (pricing) and invoicing, and the invoice shows a different price from the order.

```mermaid
sequenceDiagram
  participant S as Checkout saga
  participant O as Order 1042
  participant U as Cancel request
  S->>O: T1 status Pending, a semantic lock
  U->>O: Cancel
  O-->>U: Accepted as CancelRequested, lock respected
  S->>O: T6 confirm
  O-->>S: Refused, cancel requested
  S->>S: Run compensations
```

The countermeasures, mapped:

| Anomaly | Countermeasure at NexusCommerce |
|---|---|
| Lost update on order status | **Semantic lock**: `Pending` states; only the owning saga moves the order out of them, and others record intent (`CancelRequested`) |
| Credit holds overwriting each other | **Commutative updates**: `Held += amount`, never `Held = x` |
| Dirty read of credit | **Pessimistic view**: hold credit as late as possible before the pivot, so holds that get compensated are short-lived |
| Price changes mid-saga | **By value / snapshot**: copy the contract price onto the order line at T1 |
| Concurrent edits | **Reread value**: optimistic concurrency with a row version or Cosmos DB `_etag` |
| Release arrives before reserve | **Version file**: record "released" so a late "reserve" is ignored |

> 🔗 **Deep dive:** Saga basics are in [Services · Interview · Senior — Q27. Saga: choreography vs orchestration, and how does compensation work?](#services-interview-senior/h-q27-saga-choreography-vs-orchestration-and-how-does-compensation-work). Isolation countermeasures in code are in [Chapter 3](#dp-saga).

**What great candidates add:**
- A semantic lock needs a **policy** for whoever meets it: fail, retry later, or record intent.
- Stuck locks need a sweeper that drives abandoned sagas to a terminal state.

**Red flags:**
- "Sagas are eventually consistent, so isolation doesn't matter."
- Proposing database row locks held across a multi-minute saga.

**Interviewer follow-up:** *Can semantic locks deadlock or leak?*

**Answer:** They don't block at the database level, but they can **leak**: a saga crashes and order 1042 stays Pending forever. Every Pending state needs a timeout and a sweeper. Logical deadlock is possible if two sagas wait on each other's pending records; acquire them in a consistent order, or fail fast instead of waiting.

**Interviewer follow-up:** *When would you abandon the saga and use a real transaction?*

**Answer:** When the anomalies are unacceptable and the data could live together. If order status and credit hold must be strictly isolated, maybe the boundary is wrong and they belong in one service and one database. That's Richardson's "by value": choose the mechanism by business risk, not by architectural fashion.

---

### Q22. Where does the transactional outbox fit inside a saga, and what still goes wrong?

**Short answer:** Every saga participant that updates its database **and** sends a message (an event, a reply or the next command) has a dual write; the outbox turns that into one local transaction, and an inbox makes the receiver idempotent. An orchestrator like Durable Functions persists *its own* state, but an activity's side effect isn't atomic with the orchestrator's history, so activities must be idempotent too. Compensations and replies need the outbox just as much as forward steps.

**Full answer:**

```mermaid
sequenceDiagram
  participant Ch as Checkout orchestrator
  participant SB as Service Bus
  participant Inv as Inventory service
  participant DB as Inventory database
  Ch->>SB: ReserveStock for order 1042
  SB->>Inv: Deliver command
  Inv->>DB: One transaction with inbox check, reservation and outbox row
  Inv-->>SB: Relay publishes StockReserved
  SB-->>Ch: Reply event resumes the orchestration
```

When an orchestrator activity calls a service directly over HTTP, the activity itself can run more than once (the worker crashes after the call but before completion is checkpointed). So pass an idempotency key derived from the saga:

```csharp
// Checkout.Functions/ReserveStockActivity.cs (.NET isolated worker)
[Function(nameof(ReserveStock))]
public Task<ReservationResult> ReserveStock([ActivityTrigger] ReserveStockInput input, CancellationToken ct) =>
    inventory.ReserveAsync(input.OrderId, input.Lines,
        idempotencyKey: $"{input.SagaId}:reserve-stock", ct);   // same key on every re-execution
```

What still goes wrong, even with an outbox:

1. **Duplicates.** The relay can publish twice; every receiver needs an inbox.
2. **Reordering.** A compensation (`ReleaseStock`) can overtake the original command. Use sessions keyed by order ID, or record a tombstone so a late reserve is ignored.
3. **Backlog meets timeout.** If the relay stalls, the orchestrator's timeout may fire and compensate work that *did* commit. Alert on outbox age well before saga timeouts.

> 🔗 **Deep dive:** The outbox itself is already covered in detail in [Messaging · Ch 3 · The dual-write trap and the outbox — The insight: make it one write](#messaging-outbox/h-the-insight-make-it-one-write), with EF Core code in [Services · Ch 5 · Idempotency, retries and sagas — Step 8: the transactional outbox with EF Core](#services-resilience/h-step-8-the-transactional-outbox-with-ef-core).

**What great candidates add:**
- The orchestrator's own commands should be sent from activities, so Durable's checkpointing covers them, and receivers dedupe them.
- Monitor the outbox like a queue: age of the oldest row is the metric that matters.

**Red flags:**
- "Durable Functions is durable, so we don't need idempotency."
- Publishing the reply *before* committing the local transaction.

**Interviewer follow-up:** *Durable Functions already persists state. Why isn't that an outbox?*

**Answer:** It persists the *orchestrator's* history, not Inventory's database. "Inventory committed the reservation" and "the orchestrator recorded the result" are two systems, so the activity is at-least-once. Durable gives you a reliable coordinator, not atomic participants.

**Interviewer follow-up:** *Can Service Bus transactions replace the outbox?*

**Answer:** Only for messaging-to-messaging steps. A Service Bus transaction can complete the incoming message and send the outgoing one atomically, but only within the namespace; it can't include your SQL database. See [Messaging · Ch 4 · Azure Service Bus — Transactions: atomic, but only inside the namespace](#messaging-service-bus/h-transactions-atomic-but-only-inside-the-namespace).


---

## Read models, event stores and views

### Q23. How do you design CQRS read models, and how do you handle eventual consistency in the UX?

**Short answer:** Design one read model per query need, shaped and keyed exactly how it's read, built by idempotent projectors that track the source version, and rebuildable from scratch. Measure projection lag as a first-class metric. In the UX, never pretend lag doesn't exist: return the command's result, offer read-your-writes with a version token, show honest "updating" states, and push changes when the projection catches up.

**Full answer:**

Rules that keep NexusCommerce's read models healthy:

1. **One per use case.** "Buyer's open orders" and "supplier's daily sales" are different models, not one "orders view".
2. **Idempotent and version-aware.** Each row stores the source version it reflects; an event with a version at or below it is ignored.
3. **Rebuildable.** A new projector version replays into a *new* container, catches up, then the queries switch over.
4. **Lag is a metric.** Time from event to projected row, alerted on per projection.

The UX problem, solved with a version token:

```mermaid
sequenceDiagram
  participant T as Trisha's browser
  participant W as Orders write API
  participant R as Orders read API
  participant P as Projector
  T->>W: Place order
  W-->>T: 201 Created, order 1042, version 7
  T->>R: List my orders, minimum version 7
  R->>R: Projection at version 6, wait up to 2 seconds
  P->>R: Project OrderPlaced version 7
  R-->>T: List including order 1042
```

If the projection doesn't catch up within the wait, the read API returns the list with a "still updating" marker, and the UI merges in the order it already has from the 201 response.

> **Boundary check:** read models are for *showing*, never for *deciding*. The "Cancel" button may come from the read model, but the cancel command is validated against the write model.

> 🔗 **Deep dive:** End-to-end CQRS code is already in [Services · Ch 3 · Who owns the data? — Code: CQRS on Azure, end to end](#services-data/h-code-cqrs-on-azure-end-to-end), and consistency guarantees in [System Design · Ch 7 · CAP, PACELC and consistency models — Session tokens across stateless servers](#sd-consistency/h-session-tokens-across-stateless-servers).

**What great candidates add:**
- Cosmos DB **session consistency** gives read-your-writes for free, but only when reads and writes hit the same container with the session token; it doesn't help across a projection.
- Dashboards should say "data as of 09:14", which turns lag from a bug into a fact.

**Red flags:**
- Polling the read model in a tight loop from the browser until the order appears.
- One giant read model serving every screen.

**Interviewer follow-up:** *During a promotion the projection falls 10 minutes behind. What breaks, and what do you do?*

**Answer:** Lists look wrong, support tickets arrive, and users act on stale data (cancelling an order that already shipped), which the write side must reject cleanly. Short term: scale the projector out (more partitions and consumers, KEDA on queue length), batch its writes, pause non-critical projections. Long term: load-test projectors at promotion volume, because they're usually forgotten in capacity plans.

**Interviewer follow-up:** *How do you change a read model's schema without downtime?*

**Answer:** Blue-green the projection: deploy projector v2 writing to a new container, replay from the beginning (the change feed from the start, or the event store), wait until it's caught up, switch the query side, then delete v1. Never migrate a live read model in place under load.

---

### Q24. Event sourcing: when do you need snapshots, and how do you version events?

**Short answer:** Snapshots are a performance cache for long streams: store the state at version N and replay only later events. Add them only when replay time measurably hurts, and prefer **short streams by design** first. Events are immutable, so versioning means: add optional fields (tolerant reader), **upcast** old events to the new shape on read, introduce a new event type when the *meaning* changes, and only as a last resort copy-and-transform the store.

**Full answer:**

NexusCommerce's credit accounts are event-sourced for Himani's audit trail. Trisha's chain generates a hold and a release per order, thousands of events a month, so loading one account got slower every week.

**Fix 1, short streams ("closing the books").** One stream per account per period. A new period opens with `PeriodOpened` carrying the limit and outstanding holds forward. Streams stay small forever.

**Fix 2, snapshots** where a stream must stay long:

```mermaid
flowchart LR
  L["Load latest snapshot<br/>state at version 900"] --> E["Read events<br/>901 to 950"]
  E --> U["Upcaster chain<br/>V1 events become V2"]
  U --> A["Apply to state"]
  A --> S["Current state<br/>version 950"]
  A -.->|"every 500 events"| N["Write new snapshot"]
```

**Versioning.** In year 4, EU expansion meant credit limits needed a currency. `CreditLimitChanged` V1 had only `NewLimit`. The upcaster turns old events into the new shape on read, leaving the stored events untouched:

```csharp
// Credit.Infrastructure/CreditEventUpcaster.cs
public object Upcast(StoredEvent stored) => (stored.Type, stored.SchemaVersion) switch
{
    ("CreditLimitChanged", 1) => ToV2(stored.Deserialize<CreditLimitChangedV1>()),
    ("CreditLimitChanged", 2) => stored.Deserialize<CreditLimitChanged>(),
    _ => throw new UnknownEventVersionException(stored.Type, stored.SchemaVersion)
};

private static CreditLimitChanged ToV2(CreditLimitChangedV1 v1) =>
    new(v1.AccountId, new Money(v1.NewLimit, "GBP"), v1.ChangedBy, v1.Reason); // every V1 limit was GBP
```

> **Watch out!** Copy-and-transform rewrites history. For an audit-driven store like Himani's, auditors may reasonably ask why the "immutable" log changed. Upcasting keeps the original bytes.

> 🔗 **Deep dive:** Upcaster chains for messages are already covered in [Messaging · Ch 10 · Schemas, testing and migration — 4. An upcaster chain](#messaging-schemas/h-4-an-upcaster-chain). Event sourcing trade-offs are in [Chapter 4](#dp-cqrs-event-sourcing).

**What great candidates add:**
- Never change the *meaning* of an existing field; a new meaning is a new event type.
- Deploy consumers before producers when adding event types, so nobody meets an event it can't read.

**Red flags:**
- Snapshotting every aggregate from day one "for performance".
- Editing stored events to fix a bug.

**Interviewer follow-up:** *The snapshot's schema changed. Do you migrate snapshots?*

**Answer:** No. Snapshots are disposable: store a schema version with each, ignore any with an old version, and rebuild from events lazily or with a background job. If you *can't* rebuild a snapshot from events, the snapshot has quietly become your source of truth, and that's the real bug.

**Interviewer follow-up:** *A bug wrote wrong events for a week. Can you fix them?*

**Answer:** Append correcting events (`CreditLimitCorrected`, with a reason) rather than editing. Projections recompute, and the audit trail shows both the mistake and the fix, which is exactly what Himani's auditors want to see. The rare exception is a legal deletion duty, handled by crypto-shredding, not by editing.

---

### Q25. What is the materialized view pattern, and how is it different from a CQRS read model, an index table and a cache?

**Short answer:** A **materialized view** is a precomputed, query-shaped copy of data from one or more sources, kept up to date as the sources change and fully rebuildable from them. A CQRS read model is often implemented as a materialized view, but you can use materialized views without CQRS. An **index table** is a narrow materialized view for lookups by another key. A **cache** is a lazily filled, evictable copy in the *same* shape, not a deliberately designed projection.

**Full answer:**

Prerna's supplier dashboard needs "units sold per product per day, with product names". That joins Ordering data and Catalogue data, and runs thousands of times a morning. Computing it per request was the 9 a.m. problem.

```mermaid
flowchart LR
  O["Cosmos DB orders container"] -->|"change feed"| F["Azure Functions projector"]
  C["Catalogue events on Service Bus"] --> F
  F --> V["Cosmos DB view container<br/>partitioned by supplierId"]
  V --> B["Supplier portal BFF"]
```

| | Materialized view | CQRS read model | Index table | Cache |
|---|---|---|---|---|
| **Shape** | Pre-joined, pre-aggregated | Whatever the query needs | Alternate key to primary key | Same as the source |
| **Filled** | Eagerly, on change | Eagerly, on change | Eagerly, on change | Lazily, on miss |
| **Complete?** | Yes, for its scope | Yes | Yes | No: misses are normal |
| **Rebuildable** | From sources | From events or sources | From the primary | Just expires |

Aggregations are where materialized views bite: "add 12 to Tuesday's total" double-counts when an event is redelivered. Either store processed event IDs per view row, or **recompute** the affected bucket from source data, which is idempotent by construction.

> 🔗 **Deep dive:** Reporting off the hot path is already covered in [Services · Ch 3 · Who owns the data? — Reporting and analytics without hurting checkout](#services-data/h-reporting-and-analytics-without-hurting-checkout). The pattern with sharding and index tables is in [Chapter 5](#dp-sharding-index-static).

**What great candidates add:**
- Rebuild time is your recovery time for a corrupted view, so measure it and practise it.
- Views should store the source version per row so out-of-order updates can be ignored.

**Red flags:**
- Treating a view as authoritative and writing business decisions back from it.
- Incrementing counters with no idempotency.

**Interviewer follow-up:** *A product is renamed. The view stored the old name in 2 million rows. Now what?*

**Answer:** First, a business decision with Lavanya: should historical rows show the name *at the time of sale* (invoices usually do) or the *current* name (dashboards usually do)? For current names, don't denormalise the name at all: store the product ID and resolve names at query time from a small reference cache. Fan-out updating 2 million rows on every rename is the trap.

**Interviewer follow-up:** *When would you use Azure SQL indexed views instead of a projector?*

**Answer:** When the source and view live in the same SQL database and you need the view to be **transactionally consistent**: SQL Server maintains indexed views synchronously on every write. The price is write overhead and strict restrictions on what the view can contain. Across stores or bounded contexts, an asynchronous projector is the only option.

---

## Partitioning and the edge of storage

### Q26. How do you choose a shard key, and what do you do about hot partitions?

**Short answer:** Pick a key with **high cardinality** that spreads storage and throughput evenly **and** keeps your most frequent queries and transactions inside one partition. No key serves every access pattern; serve secondary patterns with duplicated, differently partitioned data (index tables, materialized views). For hot partitions: detect them per partition, then use hierarchical keys, write sharding with synthetic suffixes, or isolate the whale tenant.

**Full answer:**

Year 2: NexusCommerce's Cosmos DB `orders` container was partitioned by `buyerId`. "My orders" for a buyer was a cheap single-partition query. But "all orders for supplier Prerna" fanned out across **every** partition, and the RU bill spiked. Meanwhile Trisha's chain, the biggest buyer, made one logical partition hot during promotions and was heading for the per-logical-partition storage limit (check the current limit).

```mermaid
quadrantChart
  title Partition key candidates for orders
  x-axis Low cardinality --> High cardinality
  y-axis Poor query locality --> Good query locality
  quadrant-1 Sweet spot
  quadrant-2 Hot partition risk
  quadrant-3 Avoid
  quadrant-4 Even but fans out
  buyerId: [0.55, 0.8]
  buyerId then month: [0.8, 0.75]
  supplierId: [0.4, 0.45]
  orderId: [0.95, 0.15]
  region: [0.1, 0.55]
```

What NexusCommerce did:

1. **Hierarchical partition key** `/buyerId/orderMonth`: buyer queries still route to that buyer's partitions, and Trisha's chain can grow past a single logical partition's limit.
2. **A second container partitioned by `supplierId`**, fed by the change feed, holding order lines per supplier (an order can contain lines from many suppliers). Supplier queries became single-partition.
3. **Trisha's chain moved to its own stamp** later, as the ultimate isolation ([Q39](#dp-interview-senior/h-q39-what-are-deployment-stamps-and-how-are-they-different-from-geodes-and-plain-scale-out)).

> 🔗 **Deep dive:** Shard key theory is already covered in [System Design · Ch 4 · Replication, partitioning and sharding — Choosing a shard key](#sd-replication-sharding/h-choosing-a-shard-key) and [Hot-key fixes](#sd-replication-sharding/h-hot-key-fixes); the Cosmos DB decision in [Services · Ch 3 · Who owns the data? — Designing the Cosmos DB partition key](#services-data/h-designing-the-cosmos-db-partition-key-the-decision-you-can-t-easily-undo).

**What great candidates add:**
- Transactional batch only spans one logical partition, so the key also decides your transaction scope.
- Partition for the *write* pattern and the most frequent read; duplicate data for the rest.

**Red flags:**
- Partitioning by `orderId` "for even distribution" when every real query is by buyer.
- Low-cardinality keys like region or status.

**Interviewer follow-up:** *How do you spot a hot partition before customers do?*

**Answer:** Watch **normalized RU consumption per partition key range**: one range near 100% while the total is low is the signature. 429s concentrated on one key and diagnostic logs of top partition keys by RU confirm it. Alert per partition, not on the container's total.

**Interviewer follow-up:** *You added a synthetic suffix, `buyerId-0` to `buyerId-9`. What did you break?*

**Answer:** Point reads need to know the suffix, so derive it deterministically (a hash of the order ID) rather than randomly. "All orders for a buyer" now fans out across 10 partitions. And transactional batches shrink to one suffix. Keep N small and only suffix the keys that are actually hot.

---

### Q27. How do you keep an index table consistent with the primary data?

**Short answer:** An index table is a secondary store keyed by an alternate attribute that points to (or copies) primary records. It's almost always maintained **asynchronously**, so it's eventually consistent. Design for lag, deletes, key changes, reordering and drift: idempotent upserts with deterministic IDs, a source version per entry, soft deletes, verify-on-read for anything that matters, and a tested rebuild.

**Full answer:**

NexusCommerce support often has only a PayRail payment reference. Orders are partitioned by buyer, so the lookup was a fan-out. The index container `ordersByPaymentRef`, partitioned by payment reference, holds `{ paymentRef, orderId, buyerId, version }`.

```mermaid
sequenceDiagram
  participant W as Orders write API
  participant P as orders container
  participant F as Change feed indexer
  participant X as ordersByPaymentRef
  participant S as Support tool
  W->>P: Save order with payment reference
  P-->>F: Change feed delivers the new version
  F->>X: Upsert entry if version is newer
  S->>X: Point read by payment reference
  X-->>S: orderId and buyerId
  S->>P: Point read the order
  S->>S: Verify the reference still matches
```

| Failure | Cause | Defence |
|---|---|---|
| New order not found | Indexer lag | Retry briefly; show "may take a few seconds" |
| Ghost entries | Change feed's default mode doesn't emit deletes | Soft delete with a flag and TTL, or the all-versions-and-deletes mode (check its current status) |
| Stale entries | The indexed value changed | Verify on read; store the previous value to remove the old entry |
| Older overwrites newer | Replays or a rebuild racing the live indexer | Store the source version; skip older |
| Silent drift | Bugs | Nightly reconciliation; rebuild from the start of the change feed |

> 🔗 **Deep dive:** The change feed as a reliable relay is already covered in [Messaging · Ch 3 · The dual-write trap and the outbox — 6. Variant A: Cosmos DB, where the change feed is the relay](#messaging-outbox/h-6-variant-a-cosmos-db-where-the-change-feed-is-the-relay). The pattern in context is in [Chapter 5](#dp-sharding-index-static).

**What great candidates add:**
- The index entry's ID should be deterministic (the payment reference itself), so a replay overwrites rather than duplicates.
- Verify-on-read turns index corruption into a cache miss instead of a wrong answer.

**Red flags:**
- Assuming the index and the primary are always in sync.
- Hard-deleting orders and expecting the change feed to clean the index.

**Interviewer follow-up:** *Why not write the index entry synchronously in the same request?*

**Answer:** Because it's in a different partition, so it's a second write that can't share a transaction with the first. A crash between them leaves drift either way. Synchronous dual writes buy lower lag but no atomicity; the change feed buys "primary first, index guaranteed eventually". Both need reconciliation.

**Interviewer follow-up:** *Cosmos DB indexes every property by default. Why build an index table at all?*

**Answer:** Cosmos indexes properties *within* each physical partition. A query on a non-partition-key property still fans out to every physical partition. The index table's value is a *different partition key*, which turns the lookup into one point read. On a small container with few physical partitions, the fan-out may be cheap enough: measure the RU charge before building one.

---

### Q28. How do you design static content hosting, and how does cache busting work?

**Short answer:** Serve static assets (scripts, styles, product images, public documents) from **Blob Storage behind Azure Front Door**, not from app servers. Bust caches with **content-hashed file names** cached for a year as immutable; keep the entry HTML short-lived or revalidated; upload assets before the HTML that references them, and keep old assets for a while. Purging is for emergencies. Private, per-buyer files are not static content: use a valet key.

**Full answer:**

Year 2: Charu's metrics showed most requests hitting the app servers were for product images and price-list PDFs. Every image request competed with checkout for the same instances.

```mermaid
flowchart LR
  U["Buyers and suppliers"] --> FD["Azure Front Door<br/>edge cache and WAF"]
  FD -->|"/assets and /img"| BS["Blob Storage<br/>static website"]
  FD -->|"/api"| API["Container Apps APIs"]
  API -->|"short-lived SAS"| PB["Blob Storage<br/>private price lists"]
```

| Asset | Name | Cache-Control |
|---|---|---|
| Script and style bundles | `app.3f9a2c.js` | `public, max-age=31536000, immutable` |
| Product images | `/img/{productId}/{contentHash}.webp` | `public, max-age=31536000, immutable` |
| `index.html` | `index.html` | `no-cache` (revalidate with ETag) |
| Buyer-specific price lists | private container | Not edge-cached; delivered by SAS |

The deploy order matters:

```bash
# 1. New hashed assets first: old HTML keeps working, new HTML finds its files
az storage blob upload-batch --account-name nexusstatic --destination '$web' --source ./dist \
  --pattern "assets/*" --content-cache-control "public, max-age=31536000, immutable" --auth-mode login
# 2. Then the entry document
az storage blob upload --account-name nexusstatic --container-name '$web' --file ./dist/index.html \
  --name index.html --content-cache-control "no-cache" --overwrite --auth-mode login
```

> **Watch out!** Busting with `app.js?v=2` depends on Front Door's query string caching behaviour. If the route ignores query strings, every version shares one cache entry. Hashes in the path don't depend on that setting.

> 🔗 **Deep dive:** Edge caching is already covered in [System Design · Ch 6 · Distributed caching — Front Door caching for media and public pages](#sd-caching/h-front-door-caching-for-media-and-public-pages) and [System Design · Ch 1 · Networking, DNS, CDNs and the edge — Code: telling caches what to do](#sd-networking/h-code-telling-caches-what-to-do).

**What great candidates add:**
- Front Door (classic) retires on 31 March 2027, so new designs use Front Door Standard or Premium.
- A lifecycle rule deletes old hashed assets after a retention window, not at deploy time.

**Red flags:**
- Purging the whole CDN on every deploy.
- Long caching on `index.html`.

**Interviewer follow-up:** *Why not purge Front Door on every deploy instead?*

**Answer:** Purges take time to propagate, don't touch browser caches, and a full purge sends every edge back to the origin at once, a self-inflicted stampede. Immutable hashed names never need purging; only the tiny HTML revalidates.

**Interviewer follow-up:** *Contract price lists are per buyer. Can they use static hosting?*

**Answer:** No, that's the pattern boundary. They're confidential, so they live in a private container and are delivered with a short-lived user delegation SAS (the valet key) or through an authenticated endpoint. If that route is ever edge-cached, the cache key must not let one buyer's document be served to another; safest is no edge caching for it at all.


---

## Migration and legacy integration

### Q29. In a strangler migration, how do you route traffic and keep data in sync between legacy and new?

**Short answer:** Route at a facade with explicit, reversible rules (by path, then tenant, then percentage) and keep routing **sticky per business entity**. For data: exactly **one system of record per entity at any moment**, sync flowing from owner to non-owner (outbox or change data capture, through the anti-corruption layer), stable ID mapping, and a daily reconciliation. Keep reverse sync running until the legacy part is retired: it's your rollback.

**Full answer:**

Strangling LedgerPro's invoicing, NexusCommerce routed **by buyer**, not by percentage of requests. A buyer's invoices, credit notes and statements must come from one system; splitting requests randomly would produce a statement with half its invoices missing.

```mermaid
flowchart LR
  F["Azure API Management<br/>routing facade"] -->|"migrated buyers"| N["New invoicing service"]
  F -->|"everyone else"| L["LedgerPro"]
  N -->|"outbox"| SW["Sync worker<br/>behind the ACL"]
  SW -->|"reverse sync"| L
  L -->|"change capture by polling"| ACL["Anti-corruption layer"]
  ACL -->|"forward sync"| N
  R["Nightly reconciliation<br/>totals per buyer"] -.-> N
  R -.-> L
```

| Phase | Owner of a buyer's invoices | Sync direction |
|---|---|---|
| Before migration | LedgerPro | LedgerPro to new (read-only copy) |
| After cutover | New service | New to LedgerPro (for legacy reports and the general ledger) |
| After decommission | New service | None |

Edge cases worth naming:

- **Numbering.** Both systems issuing invoice numbers collide; give one system the numbering, or allocate disjoint ranges.
- **In-flight items.** An invoice partly paid in LedgerPro at cutover; migrate at a statement boundary.
- **Parallel run.** Before cutover, compute invoices in both and compare totals; only LedgerPro's are real.

> 🔗 **Deep dive:** Data migration out of a monolith is already covered in [Services · Ch 3 · Who owns the data? — Migrating data out of the monolith safely](#services-data/h-migrating-data-out-of-the-monolith-safely). The NexusCommerce routing and sync design is in [Chapter 6](#dp-strangler-acl).

**What great candidates add:**
- Routing stickiness should follow the *consistency boundary* (a buyer's ledger), not the user's session.
- Reconciliation is what lets Himani sign off: matching totals per buyer per day, not "it seems fine".

**Red flags:**
- Dual-writing from the facade to both systems.
- No rollback path once a tenant is cut over.

**Interviewer follow-up:** *Why not dual-write every invoice to both systems from the facade?*

**Answer:** No transaction spans them, so one write eventually fails while the other succeeds, and they diverge with nobody owning the truth. One owner plus asynchronous sync through an outbox gives you a clear source of truth and a retryable path; reconciliation catches what slips through.

**Interviewer follow-up:** *Two weeks after cutover you must move buyer group 3 back to LedgerPro. What must already be true?*

**Answer:** LedgerPro must already hold every invoice and payment the new service created for them (reverse sync kept up), ID mappings must exist both ways, and numbering mustn't collide. Then rollback is a routing change. Without reverse sync, it's a data migration during an incident.

---

### Q30. Branch by abstraction vs feature flags: what's the difference, and how do they work together?

**Short answer:** **Branch by abstraction** is a code-structure technique for replacing a component on trunk: introduce an abstraction, move callers onto it, build the new implementation behind it, switch, then delete the old one. **Feature flags** are runtime switches that choose a code path per request, tenant or environment. Branch by abstraction creates the seam; a flag decides which side of it runs. The strangler fig is the same idea at the network edge, between systems.

**Full answer:**

NexusCommerce's tax calculation lived in a stored procedure; it had to move to the TaxCalc API without a long-lived branch.

```mermaid
flowchart LR
  S1["1 · Callers use<br/>the stored procedure"] --> S2["2 · Add ITaxCalculator,<br/>move callers onto it"]
  S2 --> S3["3 · Build the TaxCalc<br/>implementation behind it"]
  S3 --> S4["4 · Flag switches buyers<br/>to TaxCalc gradually"]
  S4 --> S5["5 · Delete the old path<br/>and the flag"]
```

```csharp
// Pricing.Infrastructure/Tax/FlaggedTaxCalculator.cs
internal sealed class FlaggedTaxCalculator(
    StoredProcTaxCalculator legacy, TaxCalcApiCalculator modern, IFeatureManager flags) : ITaxCalculator
{
    public async Task<TaxBreakdown> CalculateAsync(TaxRequest request, CancellationToken ct) =>
        await flags.IsEnabledAsync("Pricing.TaxCalcApi")   // a targeting filter scopes it to chosen buyers
            ? await modern.CalculateAsync(request, ct)
            : await legacy.CalculateAsync(request, ct);
}
```

| | Branch by abstraction | Feature flag | Strangler fig |
|---|---|---|---|
| **Seam lives in** | Code (an interface) | Configuration at runtime | Network routing |
| **Switches** | At deploy | Per request or tenant | Per route or tenant |
| **Replaces** | A component inside one codebase | Nothing by itself | A system or service |
| **Should live** | Until the old path is deleted | Days to weeks for release flags | Until legacy is retired |

> 🔗 **Deep dive:** Flags as a release tool are already covered in [Services · Ch 9 · Zero-downtime deployments — Strategy 5: Feature flags, the remote control for your code](#services-deployments/h-strategy-5-feature-flags-the-remote-control-for-your-code). Branch by abstraction with the strangler fig is in [Chapter 6](#dp-strangler-acl).

**What great candidates add:**
- Flag categories (release, ops kill switch, experiment, permission) have different lifetimes and owners.
- If the new path writes data in a new shape, switching the flag back must still read it; flags don't roll back data.

**Red flags:**
- A long-lived feature branch "because the change is big".
- Release flags still in the code a year later.

**Interviewer follow-up:** *Can you run both implementations and compare them?*

**Answer:** Yes, for pure computations like tax: call both, return the legacy result, log differences, sampled to a percentage to control cost and latency. Never for side effects: you can't "compare" two PayRail captures.

**Interviewer follow-up:** *When do you delete the abstraction?*

**Answer:** Delete the old implementation and the flag as soon as you're confident. Keep the abstraction only if it's a meaningful port: `ITaxCalculator` in front of an external API earns its place. An interface that existed only as migration scaffolding can be inlined.

---

### Q31. How do you design an anti-corruption layer?

**Short answer:** An **anti-corruption layer** (ACL) is a translation boundary that lets a bounded context use a legacy or external system without adopting its model. It's built from a **facade** (simplify the legacy API), **adapters** (protocol and transport) and **translators** (map concepts, codes and identifiers both ways). Keep business rules out of it, make unknown values fail loudly, test it with contract and characterisation tests, and decide whether it's permanent or retires with the strangler.

**Full answer:**

Year 2: LedgerPro's model was leaking. New invoicing code contained `if (status == "7Z")` and passed 3-letter customer codes (`TRH`) around as if they were buyer IDs.

```mermaid
classDiagram
  direction LR
  class InvoicingService {
    +IssueInvoice(order)
  }
  class ILedgerGateway {
    +PostInvoice(invoice) LedgerReference
    +GetStatus(invoiceId) InvoiceStatus
  }
  class LedgerProFacade {
    +PostInvoice(invoice) LedgerReference
    +GetStatus(invoiceId) InvoiceStatus
  }
  class LedgerSoapAdapter {
    +Send(envelope) response
  }
  class StatusTranslator {
    +ToDomain(code) InvoiceStatus
  }
  class CustomerCodeMap {
    +ToLedgerCode(buyerId) string
  }
  InvoicingService --> ILedgerGateway
  LedgerProFacade ..|> ILedgerGateway
  LedgerProFacade --> LedgerSoapAdapter
  LedgerProFacade --> StatusTranslator
  LedgerProFacade --> CustomerCodeMap
```

```csharp
// Invoicing.Infrastructure/LedgerPro/StatusTranslator.cs
internal static class StatusTranslator
{
    public static InvoiceStatus ToDomain(string ledgerCode) => ledgerCode switch
    {
        "1A" => InvoiceStatus.Issued,
        "7Z" => InvoiceStatus.PartiallyPaid,
        "9P" => InvoiceStatus.Paid,
        "0X" => InvoiceStatus.Voided,
        _ => throw new UnknownLedgerCodeException(ledgerCode)   // fail loudly; never guess
    };
}
```

**Where it lives:** inside the Invoicing service when it's the only consumer; as its own service when several contexts need LedgerPro, the protocol needs a special runtime, or it needs its own scaling and caching. Microsoft's catalogue is frank that a separate ACL adds latency and is one more thing to scale and operate.

> 🔗 **Deep dive:** The full design is in [Chapter 6 · Strangler fig, branch by abstraction and anti-corruption layer](#dp-strangler-acl).

**What great candidates add:**
- The ACL is owned by the team that owns the integration (Kailash's), with characterisation tests pinning LedgerPro's real behaviour.
- Mappings should be data where they change often (customer codes in a table), code where they're stable (status codes).

**Red flags:**
- Business rules ("if partially paid, send a reminder") inside the ACL.
- Mapping unknown codes to a default.

**Interviewer follow-up:** *LedgerPro returns a status nobody has seen before. What happens?*

**Answer:** The translator throws; the message goes to a quarantine or dead-letter queue with the raw payload; Kailash is alerted. Mapping it to "Issued" would silently corrupt invoices. Add the code once finance confirms what it means.

**Interviewer follow-up:** *Is the LedgerPro proxy an ACL, an ambassador or an adapter?*

**Answer:** Ask what it translates. Protocol, transport, retries and TLS only: that's an **ambassador** (or a plain adapter if it's in-process). Concepts like "7Z" or customer codes: that's an **ACL**. A clean design often stacks them: the ACL in Invoicing talks through an ambassador that handles LedgerPro's connectivity.

---

## The edge: gateways and offloading

### Q32. A gateway or BFF aggregates five calls. How do you handle partial failures?

**Short answer:** Classify each downstream call as **required** or **optional**. Fan out in parallel under an overall deadline, with per-call timeouts. If a required part fails, fail the response; if an optional part fails, return a well-formed response with explicit degraded markers (and maybe a cached fallback). Never aggregate *writes*, and never cache a degraded response as if it were complete.

**Full answer:**

The buyer app's order summary BFF calls: order (required), lines and prices (required), credit status (optional), ShipWise delivery estimate (optional) and reorder suggestions (optional).

```mermaid
sequenceDiagram
  participant App as Buyer app
  participant B as Mobile BFF
  participant O as Orders
  participant C as Credit
  participant S as ShipWise adapter
  App->>B: GET order summary
  par Fan out
    B->>O: Order and lines
    B->>C: Credit status
    B->>S: Delivery estimate
  end
  O-->>B: 200 in 40 ms
  C-->>B: 200 in 60 ms
  S--xB: Timed out at 800 ms
  B-->>App: 200 with deliveryEstimate null and degraded list
```

```csharp
// Mobile.Bff/OrderSummaryEndpoint.cs
app.MapGet("/bff/orders/{orderId:guid}/summary", async (
    Guid orderId, OrdersApi orders, CreditApi credit, ShippingApi shipping, CancellationToken ct) =>
{
    using var budget = CancellationTokenSource.CreateLinkedTokenSource(ct);
    budget.CancelAfter(TimeSpan.FromSeconds(2));                 // the whole screen's budget

    var orderTask = orders.GetAsync(orderId, budget.Token);      // required: failure fails the response
    var creditTask = Optional(() => credit.GetStatusAsync(orderId, budget.Token));
    var etaTask = Optional(() => shipping.GetEstimateAsync(orderId, budget.Token));

    var order = await orderTask;
    var (creditStatus, eta) = (await creditTask, await etaTask);

    List<string> degraded = [];
    if (creditStatus is null) degraded.Add("credit");
    if (eta is null) degraded.Add("deliveryEstimate");
    return Results.Ok(new OrderSummary(order, creditStatus, eta, degraded));
});

static async Task<T?> Optional<T>(Func<Task<T>> call) where T : class
{
    try { return await call(); }
    catch (Exception ex) when (ex is HttpRequestException or OperationCanceledException or TimeoutRejectedException)
    { return null; }
}
```

> 🔗 **Deep dive:** The YARP-based BFF is already built in [Services · Ch 7 · Gateways, APIs and discovery — The Mobile BFF in code: YARP plus aggregation](#services-gateways/h-the-mobile-bff-in-code-yarp-plus-aggregation). Aggregation and offloading are in [Chapter 7](#dp-gateway-bff).

**What great candidates add:**
- Per-call timeouts come from each client's resilience handler; the overall deadline protects the screen.
- Degraded responses get a short or no-store cache policy.

**Red flags:**
- `Task.WhenAll` with no per-call handling, so one optional failure fails everything.
- Returning 206 Partial Content.

**Interviewer follow-up:** *Which status code for a partial response?*

**Answer:** 200 with an explicit degraded list in the body. 206 is for HTTP Range requests and means something else entirely. If a *required* part fails, return 502, 503 or 504 as appropriate.

**Interviewer follow-up:** *The app wants one call to "place order and hold credit". Aggregate it in the BFF?*

**Answer:** No. Aggregating writes makes the BFF a distributed-transaction coordinator with no compensations. The BFF forwards one command to Ordering, which runs the saga. BFFs aggregate reads and forward writes.

**Interviewer follow-up:** *Five calls each have a p99 of 300 ms. What's the screen's p99?*

**Answer:** Worse than 300 ms. The chance at least one of five calls lands in its slowest 1% is about 1 − 0.99⁵, roughly 5%, so the screen's p95 is around each call's p99. Mitigate with tight timeouts on optional parts, caching, and hedged requests for idempotent reads ([System Design · Ch 8 · Rate limiting and fault tolerance — Hedged requests: taming tail latency](#sd-resilience/h-hedged-requests-taming-tail-latency)).

---

### Q33. What should you offload to API Management (auth, TLS, rate limiting), and what must stay in the services?

**Short answer:** Offload uniform, policy-shaped, cross-cutting work: TLS termination and certificates, **token validation** (signature, issuer, audience, expiry, required scopes), **rate limits and quotas**, IP filtering, request size limits, correlation headers and caching of public responses. Keep in the services: **business authorisation** ("may this buyer see this order?"), domain validation, and a cheap defence-in-depth token check. Offloading must not become the only line of defence or a smart pipe.

**Full answer:**

Year 2: one service forgot to check the token's audience, two TLS certificates expired in different places, and each service had its own JWT code. The fix moved the uniform parts into APIM:

```xml
<!-- APIM inbound policy for the Orders API -->
<inbound>
    <base />
    <validate-jwt header-name="Authorization" failed-validation-httpcode="401"
                  require-scheme="Bearer" output-token-variable-name="jwt">
        <openid-config url="https://login.microsoftonline.com/{tenant-id}/v2.0/.well-known/openid-configuration" />
        <audiences>
            <audience>api://nexus-orders</audience>
        </audiences>
        <required-claims>
            <claim name="scp" match="any" separator=" ">
                <value>orders.read</value>
            </claim>
        </required-claims>
    </validate-jwt>
    <rate-limit-by-key calls="300" renewal-period="60"
        counter-key="@(((Jwt)context.Variables["jwt"]).Claims.GetValueOrDefault("buyer_id", "anonymous"))" />
</inbound>
```

Check the APIM policy reference for exact expression syntax and for which tiers support each policy.

| Offload to the gateway | Keep in the service |
|---|---|
| TLS certificates and termination | Data-level authorisation |
| Signature, issuer, audience, expiry, scopes | Domain validation and invariants |
| Per-buyer rate limits and quotas | Protecting its own scarce resources (connection limits) |
| Correlation IDs, header normalisation | Business logging and audit events |

> 🔗 **Deep dive:** Policy choices are already covered in [Services · Interview · Senior — Q35. Which API Management policies would you use, and where?](#services-interview-senior/h-q35-which-api-management-policies-would-you-use-and-where) and limiting layers in [System Design · Ch 8 · Rate limiting and fault tolerance — Where to limit: three layers](#sd-resilience/h-where-to-limit-three-layers).

**What great candidates add:**
- Key rate limits on a **validated claim**, never on a client-supplied header anyone can change.
- Backends must be reachable only through the gateway (internal ingress, private networking).

**Red flags:**
- "The gateway checks the token, so the services trust any request."
- Discount rules or credit checks in policy expressions.

**Interviewer follow-up:** *If APIM validates the JWT, why validate it again in the service?*

**Answer:** Defence in depth. A misconfigured route, an internal caller that bypasses the gateway, or a future policy change shouldn't open the data. Validation is cheap with cached signing keys. Whatever you decide about re-validation, the service *must* enforce data-level authorisation itself, because the gateway can't know who owns order 1042.

**Interviewer follow-up:** *Rate limiting in APIM or in the service?*

**Answer:** Both, for different jobs. APIM gives per-client fairness at the edge; its counters are approximate, so check how they behave across regions and gateway units. The service protects its own resources (database connections) with concurrency limits, regardless of who's calling.

---

## Cross-cutting infrastructure

### Q34. Sidecar vs ambassador: what's the difference?

**Short answer:** A **sidecar** is a deployment pattern: a helper process co-located with the app, sharing its lifecycle and host, that adds capabilities (telemetry, configuration, mTLS, Dapr). An **ambassador** is a role: an out-of-process proxy that handles the app's **outbound** calls to a remote service (retries, circuit breaking, TLS, routing, protocol bridging). An ambassador is often deployed as a sidecar, but most sidecars aren't ambassadors.

**Full answer:**

Year 2–3: nine services in C#, Node and Python each implemented retries, mTLS and secret loading differently, and LedgerPro needed a legacy protocol proxy.

```mermaid
flowchart LR
  subgraph r1["Orders replica"]
    A1["Orders app"] --> D1["Dapr sidecar<br/>mTLS, pub/sub, secrets"]
  end
  subgraph r2["Invoicing replica"]
    A2["Invoicing app"] --> AM["Ambassador<br/>SOAP, retries, TLS"]
  end
  D1 --> SB["Service Bus"]
  AM --> L["LedgerPro"]
```

| | In-process library | Sidecar | Ambassador |
|---|---|---|---|
| **Scope** | One language | Any helper capability | Outbound connectivity only |
| **Polyglot** | No | Yes | Yes |
| **Overhead** | None | A process per replica | A process per replica, or a shared pool |
| **Best when** | One language, latency-critical | Many languages need the same capability | A remote service needs consistent, specialised client behaviour |

> 🔗 **Deep dive:** Dapr's sidecar and its startup pitfalls are already covered in [Messaging · Ch 9 · Dapr, KEDA and cloud-native consumers — The sidecar that wasn't ready](#messaging-dapr-keda/h-the-sidecar-that-wasn-t-ready). Sidecar, ambassador and compute resource consolidation are in [Chapter 8](#dp-sidecar-ambassador).

**What great candidates add:**
- Every sidecar multiplies by replica count: 40 replicas means 40 helper processes' CPU and memory.
- A sidecar adds a localhost hop and another thing to version, upgrade and debug.

**Red flags:**
- "Ambassador and sidecar are synonyms."
- Putting model translation into an ambassador.

**Interviewer follow-up:** *The app's first call fails because the sidecar isn't ready yet. Fix?*

**Answer:** Startup ordering: the app waits for the sidecar's health endpoint before it reports ready, and startup code retries briefly. Pair it with a startup probe so the platform doesn't send traffic or kill the container while both warm up.

**Interviewer follow-up:** *When is a shared ambassador service better than one per replica?*

**Answer:** When the remote side has a global limit. LedgerPro allows only a handful of concurrent sessions; a per-replica ambassador multiplies sessions with every scale-out. A small shared ambassador pool enforces one global cap (a bulkhead) and reuses sessions, at the cost of a network hop and a service to run.

---

### Q35. What are the trade-offs of Dapr on Azure Container Apps?

**Short answer:** Dapr gives polyglot services the same building blocks (service invocation with mTLS, pub/sub, state, bindings, secrets) through local HTTP or gRPC, with resiliency policies as configuration and components you can swap without code changes. On Container Apps it's **managed**: Azure upgrades the Dapr version and you can't pin it, and only **GA Tier 1 and Tier 2 components** are supported. You also accept lowest-common-denominator abstractions, an extra hop and another runtime to understand.

**Full answer:**

Charu evaluated Dapr for the nine polyglot services:

| What NexusCommerce gets | What it gives up |
|---|---|
| One pub/sub API from C#, Node and Python | Broker-specific features the abstraction doesn't expose |
| mTLS between services without certificate code | A sidecar per replica, and a localhost hop |
| Resiliency policies in YAML | Control over the runtime version on Container Apps |
| Secrets through one API | Debugging across two processes |

A Container Apps Dapr component, using managed identity rather than a connection string (check the component spec for current metadata names):

```yaml
# dapr/pubsub-orders.yaml, applied to the Container Apps environment
componentType: pubsub.azure.servicebus.topics
version: v1
metadata:
  - name: namespaceName
    value: nexus-prod.servicebus.windows.net
  - name: azureClientId
    value: 00000000-0000-0000-0000-000000000000   # the user-assigned identity's client ID
scopes:
  - ordering
  - invoicing
```

**When not to use it:** a single-language .NET team on Service Bus only (the Azure SDK is simpler), or a path that needs a broker feature the component doesn't expose. Dapr Workflow exists too; check its current support status on Container Apps before betting on it.

> 🔗 **Deep dive:** Already covered in detail in [Messaging · Ch 9 · Dapr, KEDA and cloud-native consumers — The intersection problem: what you give up](#messaging-dapr-keda/h-the-intersection-problem-what-you-give-up) and [6. Dapr on Azure Container Apps](#messaging-dapr-keda/h-6-dapr-on-azure-container-apps).

**What great candidates add:**
- `scopes` on components is a security boundary: only listed apps can load it.
- Mixing is legitimate: Dapr for most paths, the native SDK where you need sessions or transactions.

**Red flags:**
- "Dapr makes us portable, so we can ignore the broker's semantics."
- Adopting Dapr for one .NET service talking to one queue.

**Interviewer follow-up:** *You need Service Bus sessions for per-order ordering. Does Dapr pub/sub give you that?*

**Answer:** Check the component's documentation: some broker features are surfaced through component or message metadata, others aren't. If sessions aren't supported the way you need, use the Azure SDK for that one flow and keep Dapr for the rest.

**Interviewer follow-up:** *Azure upgraded Dapr overnight and a component behaves differently. How do you defend against that?*

**Answer:** You can't pin the runtime on Container Apps, so detect instead: continuous contract tests exercising every building block you use, alerts on Dapr error metrics, and reading release notes. Where pinning is a hard requirement, run self-managed Dapr on AKS. See [Messaging · Ch 9 — The upgrade that touched everything](#messaging-dapr-keda/h-the-upgrade-that-touched-everything).


---

## Resilience under load

### Q36. How do you order a Polly v8 resilience pipeline, and what is a retry budget?

**Short answer:** Polly v8 runs strategies in the order you add them; the first added is the **outermost**. A sound order is: concurrency or rate limiter → **total timeout** → **retry** → **circuit breaker** → **attempt timeout**, which is also the order of the standard resilience handler. A **retry budget** caps retries to a fraction of normal traffic (say 10% extra), so during an outage retries can't multiply the load on a dependency that's already struggling.

**Full answer:**

```mermaid
flowchart TB
  subgraph rl["Concurrency limiter: reject excess work first"]
    subgraph tt["Total timeout: the caller's whole budget"]
      subgraph rt["Retry: backoff, jitter, budget"]
        subgraph cb["Circuit breaker: sees every attempt"]
          subgraph at["Attempt timeout: one try"]
            H["HTTP call to ShipWise"]
          end
        end
      end
    end
  end
```

Why each position matters:

- **Total timeout outside retry** bounds the whole operation, including backoff delays.
- **Attempt timeout inside retry** bounds each try, so a hung attempt becomes a retryable failure.
- **Breaker inside retry** counts every attempt, so it trips quickly; when it's open, the retry must not keep retrying into it.
- **Limiter outermost** rejects excess work before it consumes attempts or breaker samples.

```csharp
// Shipping.Infrastructure/ShippingModule.cs (option names: check the Polly and
// Microsoft.Extensions.Http.Resilience docs for your version)
services.AddHttpClient<ShipWiseClient>()
    .AddResilienceHandler("shipwise", pipeline => pipeline
        .AddConcurrencyLimiter(permitLimit: 40, queueLimit: 0)
        .AddTimeout(TimeSpan.FromSeconds(4))
        .AddRetry(new HttpRetryStrategyOptions
        {
            MaxRetryAttempts = 2,
            BackoffType = DelayBackoffType.Exponential,
            UseJitter = true,
            ShouldHandle = args => ValueTask.FromResult(
                HttpClientResiliencePredicates.IsTransient(args.Outcome) && retryBudget.TryAcquire())
        })
        .AddCircuitBreaker(new HttpCircuitBreakerStrategyOptions { FailureRatio = 0.5, MinimumThroughput = 20 })
        .AddTimeout(TimeSpan.FromSeconds(1.2)));
```

`retryBudget` here is a small shared token bucket: each normal request adds 0.1 tokens, each retry spends one. I wouldn't rely on a single built-in "retry budget" switch in Polly; implement it explicitly and emit a metric when it denies a retry.

> 🔗 **Deep dive:** Retry storms are already quantified in [System Design · Ch 8 · Rate limiting and fault tolerance — How bad is a retry storm?](#sd-resilience/h-how-bad-is-a-retry-storm) and budgets in [Messaging · Ch 8 · Poison messages, DLQs and sagas — Retry budgets: the multiplication nobody does](#messaging-failures/h-retry-budgets-the-multiplication-nobody-does). Tuning is in [Chapter 9](#dp-resilience).

**What great candidates add:**
- Hedging is an alternative to retry for idempotent, latency-sensitive reads; don't stack both blindly.
- Propagate deadlines downstream so inner services stop working once the caller has given up.

**Red flags:**
- A total timeout *inside* the retry.
- Retries at every layer of a call chain.

**Interviewer follow-up:** *What happens if the total timeout sits inside the retry?*

**Answer:** It silently becomes a per-attempt timeout. The operation can then take attempts × timeout plus delays, overrunning the caller's budget; the caller times out first and *its* retry multiplies the load again.

**Interviewer follow-up:** *Three services in a chain each make up to three attempts. Worst case?*

**Answer:** 3 × 3 × 3 = 27 calls to the bottom service for one user action. Retry at one layer per path (usually closest to the flaky dependency), cap retries with budgets, and pass deadlines down so lower layers don't retry for a caller that's already gone.

---

### Q37. What is the bulkhead pattern, and how do you size and place bulkheads?

**Short answer:** **Bulkheads** partition resources so overload or failure in one part can't drain the rest, like watertight compartments in a ship's hull. Place them per **dependency** (concurrency and connection limits), per **workload** (checkout vs reporting on separate compute) and per **tenant** (queues, consumers, stamps). Size with Little's Law (concurrency ≈ throughput × latency) plus headroom, and give every bulkhead a rejection path.

**Full answer:**

The year 3 ShipWise incident took down checkout because every outbound call shared one pool. Sizing the ShipWise compartment:

- Normal: 50 requests/s × 0.4 s ≈ **20** concurrent calls. Limit at **40** for headroom.
- ShipWise at 30 s: 50 × 30 = **1,500** concurrent calls would be needed. The bulkhead rejects everything above 40 immediately, the fallback answers, and PayRail and TaxCalc keep their own capacity.

```mermaid
flowchart LR
  CO["Checkout API"] --> B1["PayRail compartment<br/>60 concurrent"]
  CO --> B2["ShipWise compartment<br/>40 concurrent"]
  CO --> B3["TaxCalc compartment<br/>30 concurrent"]
  B1 --> PR["PayRail"]
  B2 --> SW["ShipWise slow"]
  B3 --> TC["TaxCalc"]
  RP["Supplier reports<br/>separate Container App"] --> RM["Read model<br/>not the checkout database"]
```

The same idea at bigger scales: supplier reports run in their own Container App against a read model, so the 9 a.m. rush can't starve checkout; Trisha's bulk imports have their own queue and consumers; and deployment stamps are the largest bulkhead of all.

> 🔗 **Deep dive:** Already covered in detail in [System Design · Ch 8 · Rate limiting and fault tolerance — Bulkheads: isolate the blast radius](#sd-resilience/h-bulkheads-isolate-the-blast-radius) and [Services · Ch 5 · Idempotency, retries and sagas — Bulkheads, fallbacks and load shedding](#services-resilience/h-bulkheads-fallbacks-and-load-shedding).

**What great candidates add:**
- Every rejection is a metric and a fallback, or the bulkhead just moves the outage.
- Too many tiny compartments strand capacity; group dependencies with similar risk.

**Red flags:**
- Bulkheads without any fallback behaviour.
- Large queues in front of a bulkhead "to avoid rejections".

**Interviewer follow-up:** *Bulkhead or circuit breaker?*

**Answer:** Both, because they catch different failures. A dependency that is slow but *successful* may never trip a failure-ratio breaker, yet it can still eat all your concurrency; the bulkhead caps that. The breaker stops calls once failures are clear.

**Interviewer follow-up:** *Every compartment uses the same Azure SQL Database. Are you protected?*

**Answer:** Only partly: compartments protect your threads and connections, but the database is shared, and a reporting query can still saturate it. Extend the bulkhead into the data tier with a replica or a separate read model, or ultimately separate databases per stamp.

---

### Q38. How do you implement asynchronous request-reply with Durable Functions, and what are the edge cases?

**Short answer:** The client POSTs a job; the API starts an orchestration and returns **202 Accepted** with a `Location` header pointing to a status endpoint and a `Retry-After` hint. The client polls; when the job finishes, the status endpoint returns the result or a **303 See Other** to it. Durable Functions has this HTTP API built in. The edge cases are idempotent submission, never exposing management URLs, polling load, result retention, cancellation, and authorising every status read.

**Full answer:**

Year 3: generating a buyer's contract price list took **4 minutes**, and synchronous requests timed out at the edge.

```mermaid
sequenceDiagram
  participant C as Buyer app
  participant A as Price list API
  participant D as Durable orchestration
  participant B as Blob Storage
  C->>A: POST price list request with Idempotency-Key
  A->>D: Start instance with a deterministic ID
  A-->>C: 202 Accepted, Location job URL, Retry-After 10
  C->>A: GET job status
  A-->>C: 200 Running, 60 percent
  D->>B: Write PDF to private container
  C->>A: GET job status
  A-->>C: 303 See Other to the document link
```

```csharp
// PriceLists.Functions/StartPriceList.cs (.NET isolated worker; behind API Management)
[Function("StartPriceList")]
public static async Task<HttpResponseData> Start(
    [HttpTrigger(AuthorizationLevel.Function, "post", Route = "price-lists")] HttpRequestData req,
    [DurableClient] DurableTaskClient client)
{
    var request = (await req.ReadFromJsonAsync<PriceListRequest>())!;
    var instanceId = $"pricelist-{request.BuyerId}-{request.IdempotencyKey}";   // same request, same job

    if (await client.GetInstanceAsync(instanceId) is null)                      // check the SDK for exact names
        await client.ScheduleNewOrchestrationInstanceAsync(
            nameof(GeneratePriceList), request, new StartOrchestrationOptions(instanceId));

    var response = req.CreateResponse(HttpStatusCode.Accepted);
    response.Headers.Add("Location", $"/api/price-lists/jobs/{instanceId}");
    response.Headers.Add("Retry-After", "10");
    return response;
}
```

The status endpoint is your own function: it checks the caller owns the job, reads the instance's status and returns 200 while running, or 303 to a short-lived SAS link when complete.

> 🔗 **Deep dive:** Durable Functions basics are already covered in [Services · Ch 5 · Idempotency, retries and sagas — Step 7: the checkout saga with Durable Functions](#services-resilience/h-step-7-the-checkout-saga-with-durable-functions). Async request-reply with claim check and valet key is in [Chapter 10](#dp-claim-check-async).

**What great candidates add:**
- Use the .NET isolated worker; in-process support ended on 10 November 2026. The managed Durable Task Scheduler is an option for the backend.
- Results need a retention policy, and old instance history needs purging.

**Red flags:**
- Raising the HTTP timeout to 5 minutes instead.
- Returning a random instance ID, so a retried POST starts a second job.

**Interviewer follow-up:** *Why not hand Durable's built-in status URL straight to the buyer's app?*

**Answer:** The built-in management URLs carry a key that also authorises operations like terminate and raise-event (check the current docs), and they expose internal routes. Wrap them: your own status endpoint authenticates the caller, checks job ownership and returns only what the client needs.

**Interviewer follow-up:** *Two identical POSTs arrive at the same moment. What happens?*

**Answer:** Both may see "no instance" and try to schedule the same deterministic ID. What happens next depends on the backend's handling of an existing instance ID (check the reuse and dedupe options in the docs). Either way, the deterministic ID means both callers get the same `Location`, and the orchestration's activities are idempotent.

---

## Scale-out and runtime configuration

### Q39. What are deployment stamps, and how are they different from geodes and plain scale-out?

**Short answer:** A **deployment stamp** is a complete, independent copy of the application stack (compute, data, messaging) serving a subset of tenants. You scale by adding stamps, and a global routing layer maps each tenant to its stamp. Stamps bound blast radius, isolate noisy neighbours, support data residency and give a known scale unit. A **geode** lets any node serve any user, with data replicated everywhere. **Plain scale-out** adds instances that still share one data tier.

**Full answer:**

Year 4: Trisha's chain ran a promotion and slowed every other buyer; a regional outage took everyone down; EU and APAC buyers needed data residency.

```mermaid
flowchart TB
  FD["Azure Front Door"] --> TR["Tenant router<br/>tenant to stamp lookup"]
  TR --> S1["Stamp EU-1<br/>shared buyers"]
  TR --> S2["Stamp EU-2<br/>Trisha's chain, dedicated"]
  TR --> S3["Stamp APAC-1<br/>shared buyers"]
  G["Global services<br/>identity, tenant catalogue, supplier catalogue"] -.-> S1
  G -.-> S2
  G -.-> S3
```

| | Scale-out | Deployment stamps | Geode |
|---|---|---|---|
| **Data tier** | Shared | One per stamp | Replicated globally |
| **A user is served by** | Any instance | Their tenant's stamp | Any node |
| **Blast radius** | Everyone | One stamp's tenants | Depends on replication |
| **Hardest part** | The shared database | Moving tenants; cross-stamp views | Write conflicts |

> 🔗 **Deep dive:** Multi-region routing is already covered in [System Design · Ch 11 · Multi-region and disaster recovery — Global traffic routing: getting users to a healthy region](#sd-multi-region/h-global-traffic-routing-getting-users-to-a-healthy-region) and residency in [Data residency and sovereignty](#sd-multi-region/h-data-residency-and-sovereignty). Stamps and geodes are in [Chapter 11](#dp-geode-stamps).

**What great candidates add:**
- Every stamp is deployed from the same IaC module; drift between stamps is a top risk.
- Deploy in rings: a canary stamp first, the biggest tenants' stamps last.

**Red flags:**
- Hand-built stamps that differ subtly.
- No plan for data that every stamp needs.

**Interviewer follow-up:** *How do you move a tenant to a dedicated stamp?*

**Answer:** As a mini strangler: backfill data into the new stamp, keep it in sync via the change feed, freeze the tenant's writes briefly, run a final sync, flip the tenant catalogue entry, drain in-flight messages, verify, and clean up the old stamp later. Rehearse and automate it; it's the riskiest routine operation in a stamps architecture.

**Interviewer follow-up:** *Suppliers sell to buyers in every stamp. How does Prerna see all her orders?*

**Answer:** Cross-stamp data needs an explicit global path: each stamp publishes order events to a global read model for supplier views. That's the boundary: when most data is shared across tenants, stamps get painful and a geode or a shared data tier may fit better.

---

### Q40. How do you design external configuration and feature flags, and what goes wrong?

**Short answer:** Externalise configuration to **Azure App Configuration**: labels per environment, **Key Vault references** for secrets, managed identity for access, and refresh triggered by a **sentinel key**. Feature flags come from the same store through `Microsoft.FeatureManagement`, with targeting. Treat configuration changes like deployments: reviewed, audited, snapshotted and rolled out gradually. What goes wrong: the store becomes a startup dependency, partial refreshes, flag debt, and flags that change mid-workflow.

**Full answer:**

The year 3 security audit found settings in nine `appsettings` files, pipeline variables and one connection string committed to a repository.

```csharp
// Nexus.Api/Program.cs (method names: check the App Configuration provider docs for your version)
var credential = new DefaultAzureCredential();
builder.Configuration.AddAzureAppConfiguration(options => options
    .Connect(new Uri(builder.Configuration["AppConfig:Endpoint"]!), credential)
    .Select("Nexus:*", LabelFilter.Null)
    .Select("Nexus:*", builder.Environment.EnvironmentName)       // environment overrides
    .ConfigureKeyVault(kv => kv.SetCredential(credential))        // secrets stay in Key Vault
    .ConfigureRefresh(r => r.Register("Nexus:Sentinel", refreshAll: true)
                            .SetRefreshInterval(TimeSpan.FromSeconds(30)))
    .UseFeatureFlags());

builder.Services.AddAzureAppConfiguration();
builder.Services.AddFeatureManagement();
var app = builder.Build();
app.UseAzureAppConfiguration();
```

| What goes wrong | Defence |
|---|---|
| Store unreachable at startup | Replicas of the store, retries, and safe defaults for non-critical keys |
| Half-applied change | Update the sentinel key last, so instances reload everything at once |
| A bad value takes down production | Snapshots, review, roll out per stamp or label, fast revert |
| Flag debt | Owner and expiry date on every release flag |
| Secrets pasted into values | Key Vault references only; scan the store |

> 🔗 **Deep dive:** Flags as a release mechanism are already covered in [Services · Ch 9 · Zero-downtime deployments — Strategy 5: Feature flags, the remote control for your code](#services-deployments/h-strategy-5-feature-flags-the-remote-control-for-your-code), and Key Vault in [Services · Ch 10 · Security, secrets and governance — Step 3: Key Vault for the secrets that still must exist](#services-security/h-step-3-key-vault-for-the-secrets-that-still-must-exist). The pattern is in [Chapter 12](#dp-ops-security).

**What great candidates add:**
- Configuration as code: changes go through Git and a pipeline that pushes to App Configuration.
- Write access to flags is a privileged permission; audit and alert on changes.

**Red flags:**
- Every service polling every key every second.
- Using flags as a long-term permission system.

**Interviewer follow-up:** *A flag flips while 500 checkout sagas are in flight. What happens?*

**Answer:** Steps evaluated at different times disagree: step 2 uses the old payment flow, step 4 the new one. Evaluate the flag once at the start and store the decision in the saga's state. In Durable Functions this is mandatory anyway: reading a flag inside an orchestrator is non-deterministic, so read it in an activity or pass it as input.

**Interviewer follow-up:** *Should a flag ever switch off a security control?*

**Answer:** Kill switches that *disable features* (an export, a bulk import) are fine. Flags that *weaken security* (skip token validation) turn anyone with configuration write access into someone who can disable security. Keep those out of flags, or lock them behind separate permissions, approvals and alerts.

---

## Rapid-fire round

| Question | One-line answer |
|---|---|
| Choreography's biggest hidden cost? | Observability: nobody can see the whole flow |
| Which saga step is the pivot at NexusCommerce? | PayRail capture |
| Semantic lock in one line? | A visible pending state that tells others "in flux" |
| Does Durable Functions remove the need for idempotent activities? | No |
| Read-your-writes across a projection? | Return a version and wait for the read model to reach it |
| Index table vs Cosmos DB indexing? | A different partition key, not just an index |
| Cache busting that doesn't depend on CDN settings? | Content hashes in file names |
| Strangler routing unit for invoices? | The buyer, not the request |
| ACL vs ambassador? | Translates models vs proxies connectivity |
| HTTP status for a degraded aggregate? | 200 with a degraded list, not 206 |
| Outermost strategy in a pipeline? | The concurrency or rate limiter |
| Where to read a flag in an orchestration? | Once, in an activity or as input |

## Sources

- Hector Garcia-Molina and Kenneth Salem, "Sagas" (ACM SIGMOD, 1987); Chris Richardson, *Microservices Patterns* (Manning, 2018) and microservices.io, on compensatable, pivot and retriable transactions and saga countermeasures.
- Martin Fowler's bliki: CQRS, EventSourcing, StranglerFigApplication, BranchByAbstraction (martinfowler.com); Pete Hodgson, "Feature Toggles" (martinfowler.com).
- Eric Evans, *Domain-Driven Design* (2003), on the anti-corruption layer; Vaughn Vernon, *Implementing Domain-Driven Design* (2013).
- Michael Nygard, *Release It!* (2nd edition, 2018), on bulkheads, circuit breakers and timeouts.
- Microsoft Azure Architecture Center, Cloud Design Patterns catalogue: Saga, Choreography, Compensating Transaction, CQRS, Event Sourcing, Materialized View, Sharding, Index Table, Static Content Hosting, Strangler Fig, Anti-Corruption Layer, Gateway Aggregation, Gateway Offloading, Sidecar, Ambassador, Bulkhead, Retry, Circuit Breaker, Asynchronous Request-Reply, Deployment Stamps, Geode, External Configuration Store (learn.microsoft.com/azure/architecture/patterns).
- Microsoft Learn: Durable Functions (isolated worker) and the Durable Task Scheduler; Azure Cosmos DB partitioning, hierarchical partition keys and change feed; Azure Front Door caching; API Management policy reference; Dapr on Azure Container Apps; Azure App Configuration and feature management; Microsoft.Extensions.Http.Resilience.
- Polly documentation (pollydocs.org); Dapr documentation (docs.dapr.io).

**Next:** [Interview bank · Principal and architect](#dp-interview-principal) (from Q41).
