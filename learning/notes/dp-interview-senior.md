---
title: Interview bank · Senior
track: Design Patterns
date: 2026-12-02
summary: Twenty-two senior design pattern questions on sagas, read models, partitioning, migration, the edge, sidecars, resilience pipelines, stamps and configuration. Each has follow-ups that test pattern limits and unusual cases.
---

Two candidates explain the same pattern, and both explanations are right. Only one of them also says where it breaks, and that person gets the job. Practise the second kind of answer here: choose, compare, and plan for the failure. Say each answer aloud before you read ours.

## Learning objectives

After reading this page, you'll be able to:

- Design sagas that stay safe when steps fail or overlap
- Explain read models, event versioning and partition keys
- Plan a migration with old and new systems side by side
- Decide what belongs at the edge and what stays in services
- Choose resilience and scaling patterns and state their limits

## In short

This is part 2 of the Design Patterns interview bank: **Q19–Q40, the senior level**. Junior questions ask "what is it?". Senior questions ask "where does it break, what does it cost, and what do you combine it with?" Every question uses a real NexusCommerce crisis from [the story](#dp-story).

Every follow-up pushes on a **pattern boundary** (limit): the exact point where a pattern stops helping and starts hurting.

> **Aha!** Senior interviewers do not reward the most patterns. They reward the person who says "that's the wrong pattern here, because…" and is right.

## How to use this tier

### What changes at senior level

| Junior answer | Senior answer |
|---|---|
| "A saga uses compensations." | "Put the steps in order around the pivot, and protect the gaps with semantic locks." |
| "CQRS has a read model." | "Here's how the screen behaves while the projection is behind, and how I rebuild it." |
| "Use a circuit breaker." | "Here's the pipeline order, why, and how I stop retries tripling the load." |
| "Put a gateway in front." | "Here's what the gateway may own, and what must stay in the service." |

### The senior answer framework

Use the five junior steps, then add the two that interviewers at this level listen for:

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
| [Junior and mid-level](#dp-interview-junior) | Q1–Q18 | Each pattern, its purpose and its first limit |
| **Senior (this page)** | Q19–Q40 | Unusual cases, limits and how patterns fail together |
| [Principal and architect](#dp-interview-principal) | From Q41 | Choosing, combining, organisation and cost for a whole platform |

For example, "What is a saga?" belongs to the junior page. "Your saga stopped after step 3, and the credit is still held. What now?" belongs here.

Keep the [Pattern boundaries cheat sheet](#dp-cheatsheet) open while you practise.

> **Try this yourself:** for every question, answer the follow-ups *before* you read them. If you can guess the follow-up, you are answering at senior level.

---

## Sagas in depth

### Q19. Choreography vs orchestration: how do you choose, and when does each one break?

> **The idea:** A flow across services needs someone to decide the next step. Either each service reacts to events by itself, or one coordinator tells them what to do. The longer the flow, the more a single owner helps.

**Short answer:** In **choreography**, each service reacts to events and sends its own, and nobody owns the flow. In **orchestration**, a coordinator sends commands and tracks the state.

- Choose choreography for short, stable flows between loosely linked business areas.
- Choose orchestration when the flow is long, has branches, needs timeouts, or someone must answer "where is order 1042?".
- Choreography breaks as the flow grows.
- Orchestration breaks when the orchestrator takes over business logic, or running instances cannot survive a code change.

**Full answer:**

Year 1: NexusCommerce's checkout was choreographed across **7 handlers**. Adding "hold credit" meant changing three services. When Mary's order got stuck, Amit needed four log queries and 40 minutes to find which handler had silently dropped it.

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
| The flow grows | Adding a step touches several services. Loops appear. | Fine: change one program |
| You need timeouts | Nobody owns "nothing happened for 30 minutes" | Durable timers handle it |
| Business logic spreads | Logic stays in the business areas | The orchestrator becomes a god service that decides credit rules |
| Code changes while running | Each handler changes version on its own | Running instances replay old history against new code |
| Teams grow | Good independence | The orchestrator's team becomes a bottleneck |

NexusCommerce ended with a **mix**. Checkout *inside* the Orders area is orchestrated. *Between* areas (Invoicing and Fulfilment reacting to `OrderConfirmed`) it is choreographed.

> **Boundary check:** an orchestrator may decide the *order* of steps. It must never decide *business rules*. "Is credit available?" is Credit's decision, and the orchestrator only asks.

> 🔗 **Deep dive:** The basics are already explained in [Messaging · Ch 8 · Poison messages, DLQs and sagas — Choreography vs orchestration](#messaging-failures/h-choreography-vs-orchestration). Full saga design is in [Chapter 3](#dp-saga).

**What great candidates add:**
- The real cost of choreography is *seeing what happens*: you need a correlation ID on every event and a saga state view built from events.
- Durable orchestrations are one program logically but hard to kill: the state lives in the backend, and if a worker crashes, another continues.

**Red flags:**
- "Orchestration is always better because it's easier to read."
- An orchestrator that makes a chain of waiting HTTP calls. That is a distributed monolith with more steps.

**Interviewer follow-up:** *In a choreographed saga, who owns the timeout when Inventory never answers?*

**Answer:** Nobody, unless you design it. There are two options. Each participant protects its own resources with a lease (Credit's hold expires after 30 minutes through a scheduled Service Bus message).

Or you add a "saga monitor" that looks for unfinished flows, and then you have half-built an orchestrator. Leases are good defensive design even with an orchestrator.

**Interviewer follow-up:** *You deploy a new checkout orchestration while 3,000 instances are in flight. What breaks?*

**Answer:** Durable Functions rebuilds the orchestrator's state by **replaying history** against the code. If you change the order or number of activity calls, running instances fail with non-determinism errors (the replay does not match). Options:

- start new instances under a new orchestration name (`CheckoutV2`) and keep V1 until it is empty;
- run both side by side;
- use the platform's orchestration versioning support (check the current docs).

Keeping orchestrations short makes emptying them quick.

**Interviewer follow-up:** *Isn't the orchestrator a single point of failure?*

**Answer:** Not technically. Its history is saved (Azure Storage, MSSQL, Netherite or the managed Durable Task Scheduler), so any worker can continue it. The real dependencies are the availability and throughput of that backend. There is also an organisation problem: one team owning every flow.

---

### Q20. Explain compensatable, pivot and retriable transactions. How do you order saga steps?

> **The idea:** Saga steps are not all equal. Some can be undone, one is the point of no return, and some must finish after it. Put risky steps early, while undoing is still possible.

**Short answer:** This is Chris Richardson's grouping.

- **Compensatable** transactions can be undone in business terms.
- The **pivot** is the go or no-go step: once it is saved, the saga *will* complete.
- **Retriable** transactions come after the pivot and must succeed in the end, so they are safe to repeat and are retried.

The order: every step that can fail for a business reason goes *before* the pivot. Only steps that cannot fail for business reasons go after it.

**Full answer:**

The year 1 incident happened because payment capture ran **before** stock reservation: Mary's card was charged, then Inventory said no. The new checkout:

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

The key move is splitting PayRail into **authorise** (can be undone by voiding it) and **capture** (the pivot). A refund after capture is technically possible. But it costs fees, appears on Mary's statement and needs reconciliation (matching the records). So the design treats capture as the point of no return.

> **Watch out!** If a step after the pivot can fail for a *business* reason (a wrong delivery address), it is not retriable. Move that check before the pivot.

**What great candidates add:**
- After the pivot, failures need **forward recovery** (retry, another carrier, a task for a person), not compensation.
- The pivot is often the step with an outside effect that cannot be undone, so put it as late as possible.

**Red flags:**
- Taking payment first "because payment is the most important step".
- Treating a refund as an easy compensation with no cost to the customer or finance.

**Interviewer follow-up:** *What if a "retriable" step fails permanently anyway?*

**Answer:** Then it was put in the wrong group, but this happens in production. Put the saga in a "needs attention" state and raise an alert. Let a person, or a separate business process, decide: another carrier, or a cancel-and-refund flow run as a *new* saga.

Do not let the orchestrator invent a refund it was never designed to make.

**Interviewer follow-up:** *Card authorisations expire. How does that affect step order?*

**Answer:** Anything slow between authorise and capture risks the authorisation expiring (the time window depends on the provider, so check PayRail's terms). So no long waits, such as backorders, go between T4 and T5. If stock might take days, either capture later with a new authorisation, or reserve stock first and authorise only when it is confirmed. Set the saga's timeout shorter than the authorisation window.

---

### Q21. Sagas have no isolation. What anomalies does that cause, and how do semantic locks and other countermeasures help?

> **The idea:** Each saga step is saved at once, so others can see unfinished work. That causes odd results, such as one change overwriting another. You add your own protections, such as marking a record as pending.

**Short answer:** Each local transaction is saved at once, so other requests can see and act on a saga's half-done state. That causes:

- **lost updates** (one saga overwrites another's change);
- **dirty reads** (reading data that a saga later undoes);
- **fuzzy reads** (two steps of one saga read different values).

Richardson's fixes are:

- **semantic lock** (a pending state that warns others);
- **commutative updates** (updates that work in any order);
- **pessimistic view** (change the step order);
- **reread value** (check the value again);
- **version file** (record operations to handle wrong order);
- **by value** (choose the method by business risk).

**Full answer:**

Three examples from NexusCommerce:

- **Lost update:** the checkout saga is about to set order 1042 to Confirmed while Mary's colleague cancels it. The last write wins, and a cancelled order is shipped.
- **Dirty read:** saga A holds 12,000 of credit. Saga B, for another order, sees too little credit and is rejected. Then saga A compensates and releases the hold. B was refused for credit that was never really used.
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

The fixes, matched to each problem:

| Anomaly | Countermeasure at NexusCommerce |
|---|---|
| Lost update on order status | **Semantic lock**: `Pending` states. Only the saga that owns the order moves it out of them. Others record what they want (`CancelRequested`). |
| Credit holds overwriting each other | **Commutative updates**: `Held += amount`, never `Held = x` |
| Dirty read of credit | **Pessimistic view**: hold credit as late as possible before the pivot, so holds that get undone live only a short time |
| Price changes in the middle of a saga | **By value / snapshot** (copy): copy the contract price onto the order line at T1 |
| Edits at the same time | **Reread value**: optimistic concurrency with a row version or Cosmos DB `_etag` |
| Release arrives before reserve | **Version file**: record "released", so a late "reserve" is ignored |

> 🔗 **Deep dive:** Saga basics are in [Services · Interview · Senior — Q27. Saga: choreography vs orchestration, and how does compensation work?](#services-interview-senior/h-q27-saga-choreography-vs-orchestration-and-how-does-compensation-work). Fixes for missing isolation, with code, are in [Chapter 3](#dp-saga).

**What great candidates add:**
- A semantic lock needs a **rule** for whoever meets it: fail, try later, or record what they want.
- Stuck locks need a cleanup job that moves abandoned sagas to a final state.

**Red flags:**
- "Sagas are eventually consistent, so isolation doesn't matter."
- Suggesting database row locks held during a saga that takes several minutes.

**Interviewer follow-up:** *Can semantic locks deadlock or leak?*

**Answer:** They do not block inside the database, but they can **leak**: a saga crashes and order 1042 stays Pending for ever. Every Pending state needs a timeout and a cleanup job. A logical deadlock is possible if two sagas wait for each other's pending records.

Take the locks in the same order, or fail fast and do not wait.

**Interviewer follow-up:** *When would you abandon the saga and use a real transaction?*

**Answer:** When the problems are not acceptable and the data could live together. If order status and credit hold must be strictly separated from other requests, maybe the boundary is wrong. They may belong in one service and one database. That is Richardson's "by value": choose the method by business risk, not by fashion.

---

### Q22. Where does the transactional outbox fit inside a saga, and what still goes wrong?

> **The idea:** A service often has to save data and send a message. These are two separate writes, and one can fail. The outbox saves the message together with the data, then sends it later.

**Short answer:** Every saga participant that updates its database **and** sends a message (an event, a reply or the next command) has two writes. The outbox turns this into one local transaction. An inbox makes the receiver safe to repeat.

An orchestrator like Durable Functions saves *its own* state, but an activity's effect is not saved together with the orchestrator's history. So activities must be safe to repeat too. Compensations and replies need the outbox just as much as forward steps.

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

When an orchestrator activity calls a service directly over HTTP, the activity can run more than once. (The worker may crash after the call but before the completion is saved.) So pass an idempotency key made from the saga:

```csharp
// Checkout.Functions/ReserveStockActivity.cs (.NET isolated worker)
[Function(nameof(ReserveStock))]
public Task<ReservationResult> ReserveStock([ActivityTrigger] ReserveStockInput input, CancellationToken ct) =>
    inventory.ReserveAsync(input.OrderId, input.Lines,
        idempotencyKey: $"{input.SagaId}:reserve-stock", ct);   // same key on every re-execution
```

These things can still go wrong, even with an outbox:

1. **Duplicates.** The relay can publish twice, so every receiver needs an inbox.
2. **Wrong order.** A compensation (`ReleaseStock`) can arrive before the original command. Use sessions with the order ID as key, or record a tombstone (a "cancelled" marker), so a late reserve is ignored.
3. **A queue that grows into a timeout.** If the relay stops, the orchestrator's timeout may fire and undo work that *was* saved. Alert on the outbox age well before saga timeouts.

> 🔗 **Deep dive:** To learn about the outbox itself in detail, see [Messaging · Ch 3 · The dual-write trap and the outbox — The insight: make it one write](#messaging-outbox/h-the-insight-make-it-one-write). For EF Core code, see [Services · Ch 5 · Idempotency, retries and sagas — Step 8: the transactional outbox with EF Core](#services-resilience/h-step-8-the-transactional-outbox-with-ef-core).

**What great candidates add:**
- Send the orchestrator's own commands from activities, so Durable's checkpoints cover them, and receivers remove duplicates.
- Watch the outbox like a queue: the age of the oldest row is the number that matters.

**Red flags:**
- "Durable Functions is durable, so we don't need idempotency."
- Publishing the reply *before* saving the local transaction.

**Interviewer follow-up:** *Durable Functions already persists state. Why isn't that an outbox?*

**Answer:** It saves the *orchestrator's* history, not Inventory's database. "Inventory saved the reservation" and "the orchestrator recorded the result" are two systems, so the activity runs at least once. Durable gives you a reliable coordinator, not participants that change all at once.

**Interviewer follow-up:** *Can Service Bus transactions replace the outbox?*

**Answer:** Only for steps that go from message to message. A Service Bus transaction can complete the incoming message and send the outgoing one together, but only inside the namespace. It cannot include your SQL database. See [Messaging · Ch 4 · Azure Service Bus — Transactions: atomic, but only inside the namespace](#messaging-service-bus/h-transactions-atomic-but-only-inside-the-namespace).


---

## Read models, event stores and views

### Q23. How do you design CQRS read models, and how do you handle eventual consistency in the UX?

> **The idea:** A read model is a copy shaped for one kind of question. It is updated after the write, so it can be behind for a moment. The screen should be honest about that.

**Short answer:** Design one read model for each query need, shaped and keyed exactly as it is read. Build it with projectors (the code that fills it) that are safe to repeat and track the source version.

Make it rebuildable from zero. Measure the delay of the projection as a main metric. On the screen, never pretend there is no delay:

- return the result of the command;
- let users see their own writes with a version token;
- show honest "updating" states;
- push changes when the projection catches up.

**Full answer:**

Rules that keep NexusCommerce's read models healthy:

1. **One per use case.** "Buyer's open orders" and "supplier's daily sales" are different models, not one "orders view".
2. **Safe to repeat and version-aware.** Each row stores the source version it shows. An event with that version or lower is ignored.
3. **Rebuildable.** A new projector version replays into a *new* container, catches up, and then the queries switch to it.
4. **Delay is a metric.** Time from event to projected row, with alerts for each projection.

The screen problem, solved with a version token:

```mermaid
sequenceDiagram
  participant T as Mary's browser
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

If the projection does not catch up while the request waits, the read API returns the list with a "still updating" mark. The screen then adds in the order it already has from the 201 response.

> **Boundary check:** read models are for *showing*, never for *deciding*. The "Cancel" button may come from the read model. But the cancel command is checked against the write model.

> 🔗 **Deep dive:** CQRS code from start to end is already in [Services · Ch 3 · Who owns the data? — Code: CQRS on Azure, end to end](#services-data/h-code-cqrs-on-azure-end-to-end). Consistency guarantees are in [System Design · Ch 7 · CAP, PACELC and consistency models — Session tokens across stateless servers](#sd-consistency/h-session-tokens-across-stateless-servers).

**What great candidates add:**
- Cosmos DB **session consistency** gives you your own writes for free, but only when reads and writes use the same container with the session token. It does not help across a projection.
- Dashboards should say "data as of 09:14". Then delay is a known fact, not a bug.

**Red flags:**
- Polling the read model in a fast loop from the browser until the order appears.
- One huge read model that serves every screen.

**Interviewer follow-up:** *During a promotion the projection falls 10 minutes behind. What breaks, and what do you do?*

**Answer:** Lists look wrong, support tickets arrive, and users act on old data (cancelling an order that already shipped). The write side must reject this cleanly. Short term: add more projectors (more partitions and consumers, KEDA on queue length), write in batches, and pause less important projections.

Long term: load-test projectors at promotion volume, because capacity plans usually forget them.

**Interviewer follow-up:** *How do you change a read model's schema without downtime?*

**Answer:** Use blue-green (old and new side by side) for the projection:

- deploy projector v2, writing to a new container;
- replay from the beginning (the change feed from the start, or the event store);
- wait until it has caught up;
- switch the query side;
- delete v1.

Never change a live read model in place under load.

---

### Q24. Event sourcing: when do you need snapshots, and how do you version events?

> **The idea:** In event sourcing, you rebuild state from stored events. A snapshot is a shortcut for long histories. Old events can't be edited, so new code must still be able to read them.

**Short answer:** Snapshots are a cache to speed up long streams: save the state at version N and replay only later events. Add them only when replay time really hurts, and first prefer **short streams by design**. Events cannot be changed, so versioning means:

- add optional fields (readers ignore what they do not know);
- **upcast** old events to the new shape when you read them;
- add a new event type when the *meaning* changes;
- only as a last resort, copy and change the whole store.

**Full answer:**

NexusCommerce's credit accounts are event-sourced for Seema's audit record. Mary's chain creates a hold and a release for each order, thousands of events a month. So loading one account got slower every week.

**Fix 1, short streams ("closing the books").** One stream per account per period. A new period starts with `PeriodOpened`, which carries the limit and open holds forward. Streams stay small for ever.

**Fix 2, snapshots**, where a stream must stay long:

```mermaid
flowchart LR
  L["Load latest snapshot<br/>state at version 900"] --> E["Read events<br/>901 to 950"]
  E --> U["Upcaster chain<br/>V1 events become V2"]
  U --> A["Apply to state"]
  A --> S["Current state<br/>version 950"]
  A -.->|"every 500 events"| N["Write new snapshot"]
```

**Versioning.** In year 4, growth into the EU meant credit limits needed a currency. `CreditLimitChanged` V1 had only `NewLimit`. The upcaster turns old events into the new shape when they are read, and leaves the stored events unchanged:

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

> **Watch out!** Copy-and-change rewrites history. For a store used for audit, like Seema's, auditors may rightly ask why the "unchangeable" log changed. Upcasting keeps the original bytes.

> 🔗 **Deep dive:** Upcaster chains for messages are already explained in [Messaging · Ch 10 · Schemas, testing and migration — 4. An upcaster chain](#messaging-schemas/h-4-an-upcaster-chain). Event sourcing trade-offs are in [Chapter 4](#dp-cqrs-event-sourcing).

**What great candidates add:**
- Never change the *meaning* of a field that exists. A new meaning is a new event type.
- When you add event types, deploy consumers before producers, so nobody receives an event it cannot read.

**Red flags:**
- Taking snapshots of every aggregate from the first day "for performance".
- Editing stored events to fix a bug.

**Interviewer follow-up:** *The snapshot's schema changed. Do you migrate snapshots?*

**Answer:** No. Snapshots can be thrown away. Store a schema version with each, ignore any with an old version, and rebuild from events when needed or with a background job. If you *cannot* rebuild a snapshot from events, the snapshot has silently become your source of truth, and that is the real bug.

**Interviewer follow-up:** *A bug wrote wrong events for a week. Can you fix them?*

**Answer:** Add correcting events (`CreditLimitCorrected`, with a reason) and do not edit the old ones. Projections calculate again, and the audit record shows both the mistake and the fix. That is exactly what Seema's auditors want to see. The rare exception is a legal duty to delete, handled by crypto-shredding, not by editing.

---

### Q25. What is the materialized view pattern, and how is it different from a CQRS read model, an index table and a cache?

> **The idea:** All four keep data close to hand in another form. Compare them by asking what each holds, what it is for and whether you can rebuild it.

**Short answer:** A **materialized view** is a copy of data from one or more sources, calculated in advance and shaped for a query. It is updated when the sources change, and can be fully rebuilt from them.

A CQRS read model is often built as a materialized view, but you can use materialized views without CQRS. An **index table** is a small materialized view for looking up by another key. A **cache** is a copy in the *same* shape, filled only when needed and removable. It is not a designed projection.

**Full answer:**

Geeta's supplier dashboard needs "units sold per product per day, with product names". That joins Ordering data and Catalogue data, and runs thousands of times each morning. Calculating it on every request was the 9 a.m. problem.

```mermaid
flowchart LR
  O["Cosmos DB orders container"] -->|"change feed"| F["Azure Functions projector"]
  C["Catalogue events on Service Bus"] --> F
  F --> V["Cosmos DB view container<br/>partitioned by supplierId"]
  V --> B["Supplier portal BFF"]
```

| | Materialized view | CQRS read model | Index table | Cache |
|---|---|---|---|---|
| **Shape** | Joined and added up in advance | Whatever the query needs | From another key to the primary key | Same as the source |
| **Filled** | At once, on change | At once, on change | At once, on change | Only when asked and missing |
| **Complete?** | Yes, for what it covers | Yes | Yes | No: misses are normal |
| **Rebuildable** | From the sources | From events or sources | From the primary data | It just expires |

Totals are where materialized views cause trouble: "add 12 to Tuesday's total" counts twice when an event is delivered again. Either store the IDs of handled events for each view row, or **calculate again** the affected group from the source data. The second way is safe to repeat by its nature.

> 🔗 **Deep dive:** Keeping reports away from the busy path is already explained in [Services · Ch 3 · Who owns the data? — Reporting and analytics without hurting checkout](#services-data/h-reporting-and-analytics-without-hurting-checkout). The pattern with sharding and index tables is in [Chapter 5](#dp-sharding-index-static).

**What great candidates add:**
- Rebuild time is your recovery time for a broken view, so measure it and practise it.
- Views should store the source version on each row, so late updates that arrive out of order can be ignored.

**Red flags:**
- Treating a view as the true record and writing business decisions back from it.
- Adding to counters with no protection against repeats.

**Interviewer follow-up:** *A product is renamed. The view stored the old name in 2 million rows. Now what?*

**Answer:** First, ask Divya a business question: should old rows show the name *at the time of sale* (invoices usually do) or the *current* name (dashboards usually do)? For current names, do not copy the name at all.

Store the product ID and find the name at query time from a small reference cache. Updating 2 million rows on every rename is the trap.

**Interviewer follow-up:** *When would you use Azure SQL indexed views instead of a projector?*

**Answer:** When the source and view are in the same SQL database and the view must be **transactionally consistent** (always matches). SQL Server updates indexed views on every write. The price is slower writes and strict rules about what the view may contain.

Across stores or business areas, a projector that runs in the background is the only choice.

---

## Partitioning and the edge of storage

### Q26. How do you choose a shard key, and what do you do about hot partitions?

> **The idea:** A shard key decides which partition holds each item. A good key spreads the load and keeps common queries in one place. A **hot partition** is one that gets much more traffic than the others.

**Short answer:** Choose a key with **many different values** (high cardinality) that spreads storage and load evenly, **and** keeps your most common queries and transactions inside one partition. No key serves every way of reading.

For the other ways, keep copies of the data partitioned differently (index tables, materialized views). For hot partitions (one partition with too much load): find them per partition. Then use hierarchical keys (keys in levels), spread writes with added suffixes, or give the very large tenant its own space.

**Full answer:**

Year 2: NexusCommerce's Cosmos DB `orders` container was partitioned by `buyerId`. "My orders" for a buyer was a cheap query on one partition. But "all orders for supplier Geeta" had to ask **every** partition, and the RU bill jumped.

Meanwhile Mary's chain, the biggest buyer, made one logical partition hot during promotions. It was getting close to the storage limit for one logical partition (check the current limit).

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

1. **Hierarchical partition key** `/buyerId/orderMonth`: buyer queries still go to that buyer's partitions, and Mary's chain can grow past the limit of one logical partition.
2. **A second container partitioned by `supplierId`**, fed by the change feed, holding order lines per supplier (one order can have lines from many suppliers). Supplier queries then used one partition.
3. **Mary's chain moved to its own stamp** later, as the strongest separation ([Q39](#dp-interview-senior/h-q39-what-are-deployment-stamps-and-how-are-they-different-from-geodes-and-plain-scale-out)).

> 🔗 **Deep dive:** For shard key theory, see [System Design · Ch 4 · Replication, partitioning and sharding — Choosing a shard key](#sd-replication-sharding/h-choosing-a-shard-key) and [Hot-key fixes](#sd-replication-sharding/h-hot-key-fixes). For the Cosmos DB decision, see [Services · Ch 3 · Who owns the data? — Designing the Cosmos DB partition key](#services-data/h-designing-the-cosmos-db-partition-key-the-decision-you-can-t-easily-undo).

**What great candidates add:**
- Transactional batch only covers one logical partition, so the key also decides how big your transaction can be.
- Partition for the *write* pattern and the most common read. Copy data for the rest.

**Red flags:**
- Partitioning by `orderId` "for even distribution" when every real query is by buyer.
- Keys with few different values, like region or status.

**Interviewer follow-up:** *How do you spot a hot partition before customers do?*

**Answer:** Watch **normalized RU consumption per partition key range**. One range near 100% while the total is low is the typical sign. 429s mostly on one key, and diagnostic logs of the top partition keys by RU, confirm it. Alert for each partition, not on the container's total.

**Interviewer follow-up:** *You added a synthetic suffix, `buyerId-0` to `buyerId-9`. What did you break?*

**Answer:** Point reads (reading one item by its ID) need to know the suffix. So calculate it the same way every time (a hash of the order ID), not at random. "All orders for a buyer" now asks 10 partitions.

And transactional batches shrink to one suffix. Keep N small, and add suffixes only to the keys that are really hot.

---

### Q27. How do you keep an index table consistent with the primary data?

> **The idea:** An index table is a second copy, updated after the main data. It can be late or wrong for a while. So you need updates that are safe to repeat, and a way to rebuild.

**Short answer:** An index table is a second store keyed by another field, which points to (or copies) the main records. It is almost always updated **in the background** (asynchronously), so it is eventually consistent. Design for delay, deletes, key changes, wrong order and drift (slowly becoming different):

- safe upserts (insert or update) with IDs that are always the same;
- a source version on each entry;
- soft deletes;
- check on read for anything important;
- a tested rebuild.

**Full answer:**

NexusCommerce support often has only a PayRail payment reference. Orders are partitioned by buyer, so the lookup had to ask every partition. The index container `ordersByPaymentRef`, partitioned by payment reference, holds `{ paymentRef, orderId, buyerId, version }`.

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
| New order not found | Indexer is behind | Try again after a short wait. Show "may take a few seconds". |
| Ghost entries | The default mode of the change feed does not send deletes | Soft delete with a flag and TTL (time to live), or the all-versions-and-deletes mode (check its current status) |
| Old entries | The indexed value changed | Check on read. Store the previous value, so you can remove the old entry. |
| Older data overwrites newer | Replays, or a rebuild running against the live indexer | Store the source version and skip older ones |
| Silent drift | Bugs | Nightly reconciliation (compare and fix). Rebuild from the start of the change feed. |

> 🔗 **Deep dive:** The change feed as a reliable relay is already explained in [Messaging · Ch 3 · The dual-write trap and the outbox — 6. Variant A: Cosmos DB, where the change feed is the relay](#messaging-outbox/h-6-variant-a-cosmos-db-where-the-change-feed-is-the-relay). The pattern in its setting is in [Chapter 5](#dp-sharding-index-static).

**What great candidates add:**
- The ID of an index entry should always be the same for the same data (the payment reference itself), so a replay overwrites and does not duplicate.
- Checking on read turns a broken index into a cache miss, not a wrong answer.

**Red flags:**
- Assuming the index and the main data always match.
- Deleting orders for good and expecting the change feed to clean the index.

**Interviewer follow-up:** *Why not write the index entry synchronously in the same request?*

**Answer:** Because it is in a different partition, so it is a second write that cannot share a transaction with the first. A crash between the two still leaves them different. Writing both at once gives less delay, but not all-or-nothing.

The change feed gives "main record first, and the index is guaranteed later". Both need reconciliation.

**Interviewer follow-up:** *Cosmos DB indexes every property by default. Why build an index table at all?*

**Answer:** Cosmos DB indexes properties *inside* each physical partition. A query on a property that is not the partition key still asks every physical partition. The value of the index table is a *different partition key*, which turns the lookup into one point read.

On a small container with few physical partitions, asking all of them may be cheap enough. Measure the RU cost before you build one.

---

### Q28. How do you design static content hosting, and how does cache busting work?

> **The idea:** Files that don't change can sit close to users. The hard part is making browsers fetch a new version. A new file name for new content solves that.

**Short answer:** Serve static files (scripts, styles, product images, public documents) from **Blob Storage behind Azure Front Door**, not from app servers.

- Bust caches (force new versions) with **file names that include a content hash**, cached for a year as immutable (never changing).
- Keep the main HTML page short-lived or checked again each time.
- Upload assets before the HTML that uses them, and keep old assets for a while.
- Purging (clearing the cache) is for emergencies.
- Private files for one buyer are not static content: use a valet key.

**Full answer:**

Year 2: Kiran's numbers showed that most requests to the app servers were for product images and price-list PDFs. Every image request competed with checkout for the same instances. For example, one buyer looks at photos of paint tins, and another buyer's order has to wait behind them.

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
| `index.html` | `index.html` | `no-cache` (check again with ETag) |
| Price lists for one buyer | private container | Not cached at the edge. Sent through SAS. |

The order of deployment matters:

```bash
# 1. New hashed assets first: old HTML keeps working, new HTML finds its files
az storage blob upload-batch --account-name nexusstatic --destination '$web' --source ./dist \
  --pattern "assets/*" --content-cache-control "public, max-age=31536000, immutable" --auth-mode login
# 2. Then the entry document
az storage blob upload --account-name nexusstatic --container-name '$web' --file ./dist/index.html \
  --name index.html --content-cache-control "no-cache" --overwrite --auth-mode login
```

> **Watch out!** Busting with `app.js?v=2` depends on how Front Door caches query strings. If the route ignores query strings, every version shares one cache entry. Hashes in the path do not depend on that setting.

> 🔗 **Deep dive:** To learn about caching at the edge, see [System Design · Ch 6 · Distributed caching — Front Door caching for media and public pages](#sd-caching/h-front-door-caching-for-media-and-public-pages). Also see [System Design · Ch 1 · Networking, DNS, CDNs and the edge — Code: telling caches what to do](#sd-networking/h-code-telling-caches-what-to-do).

**What great candidates add:**
- Front Door (classic) is retired on 31 March 2027, so new designs use Front Door Standard or Premium.
- A lifecycle rule deletes old hashed assets after a keep period, not at deployment time.

**Red flags:**
- Purging the whole CDN on every deployment.
- Long caching on `index.html`.

**Interviewer follow-up:** *Why not purge Front Door on every deploy instead?*

**Answer:** Purges take time to spread, do not touch browser caches, and a full purge makes every edge go back to the origin at once. That is a stampede you cause yourself. File names with hashes never need purging. Only the tiny HTML is checked again.

**Interviewer follow-up:** *Contract price lists are per buyer. Can they use static hosting?*

**Answer:** No, that is the limit of the pattern. They are confidential. So they live in a private container and are sent with a short-lived user delegation SAS (the valet key) or through a signed-in endpoint.

If that route is ever cached at the edge, the cache key must never let one buyer's document go to another. The safest choice is no edge caching at all.


---

## Migration and legacy integration

### Q29. In a strangler migration, how do you route traffic and keep data in sync between legacy and new?

> **The idea:** During a gradual migration, old and new systems run together. For each item, you must know which system handles it and which one owns its data.

**Short answer:** Route at a front (facade) with clear rules that you can undo (by path, then tenant, then percentage). Keep routing **sticky per business item** (the same item always goes the same way). For data:

- exactly **one system of record** (main owner) for each item at any time;
- sync flowing from the owner to the other (outbox or change data capture, through the anti-corruption layer);
- a stable mapping of IDs;
- a daily reconciliation.

Keep the reverse sync running until the old part is removed: it is your way back.

**Full answer:**

When NexusCommerce strangled LedgerPro's invoicing, it routed **by buyer**, not by a percentage of requests. One buyer's invoices, credit notes and statements must come from one system. Splitting requests at random would give a statement with half its invoices missing.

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

- **Numbering.** If both systems create invoice numbers, they clash. Give one system the numbering, or give each its own range.
- **Items in progress.** An invoice partly paid in LedgerPro at the switch: move it at a statement boundary.
- **Parallel run.** Before the switch, calculate invoices in both and compare totals. Only LedgerPro's are real.

> 🔗 **Deep dive:** Moving data out of a monolith is already explained in [Services · Ch 3 · Who owns the data? — Migrating data out of the monolith safely](#services-data/h-migrating-data-out-of-the-monolith-safely). NexusCommerce's routing and sync design is in [Chapter 6](#dp-strangler-acl).

**What great candidates add:**
- Sticky routing should follow the *consistency boundary* (a buyer's account book), not the user's session.
- Reconciliation is what lets Seema sign off: matching totals per buyer per day, not "it seems fine".

**Red flags:**
- Writing to both systems from the facade.
- No way back once a tenant is switched.

**Interviewer follow-up:** *Why not dual-write every invoice to both systems from the facade?*

**Answer:** No transaction covers both, so one day one write fails while the other works. Then they differ and nobody owns the truth. One owner, plus sync in the background through an outbox, gives you a clear source of truth and a path you can retry. Reconciliation catches what is missed.

**Interviewer follow-up:** *Two weeks after cutover you must move buyer group 3 back to LedgerPro. What must already be true?*

**Answer:** LedgerPro must already hold every invoice and payment that the new service made for them (the reverse sync kept up). ID mappings must exist in both directions, and numbering must not clash. Then going back is just a routing change. Without reverse sync, it is a data migration during an incident.

---

### Q30. Branch by abstraction vs feature flags: what's the difference, and how do they work together?

> **The idea:** Both let unfinished work live safely in the main code. One is about how you structure the code for a replacement. The other is a switch you turn while the system runs.

**Short answer:** **Branch by abstraction** is a way of writing code to replace a part while everyone works on the main branch:

- add an abstraction (an interface);
- move callers to it;
- build the new code behind it;
- switch;
- delete the old code.

**Feature flags** are switches at run time that choose a code path for a request, tenant or environment. Branch by abstraction creates the swap point, and a flag decides which side runs. The strangler fig is the same idea at the network edge, between systems.

**Full answer:**

NexusCommerce's tax calculation was in a stored procedure. It had to move to the TaxCalc API without a long-living code branch.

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
| **Where the swap point is** | Code (an interface) | Settings at run time | Network routing |
| **Switches** | At deployment | Per request or tenant | Per route or tenant |
| **Replaces** | A part inside one codebase | Nothing by itself | A system or service |
| **Should live** | Until the old path is deleted | Days to weeks for release flags | Until the old system is removed |

> 🔗 **Deep dive:** To learn about flags as a release tool, see [Services · Ch 9 · Zero-downtime deployments — Strategy 5: Feature flags, the remote control for your code](#services-deployments/h-strategy-5-feature-flags-the-remote-control-for-your-code). For branch by abstraction with the strangler fig, see [Chapter 6](#dp-strangler-acl).

**What great candidates add:**
- Kinds of flag (release, ops kill switch, experiment, permission) live for different times and have different owners.
- If the new path saves data in a new shape, the old path must still read it after you switch back. Flags do not roll back data.

**Red flags:**
- A feature branch that lives a long time "because the change is big".
- Release flags still in the code a year later.

**Interviewer follow-up:** *Can you run both implementations and compare them?*

**Answer:** Yes, for pure calculations like tax: call both, return the old result, and log the differences. Do this for only a percentage of requests, to control cost and delay. Never do it for actions with effects: you cannot "compare" two PayRail captures.

**Interviewer follow-up:** *When do you delete the abstraction?*

**Answer:** Delete the old code and the flag as soon as you are sure. Keep the abstraction only if it is a useful port: `ITaxCalculator` in front of an outside API is worth keeping. An interface that existed only as scaffolding for the move can be removed (inlined).

---

### Q31. How do you design an anti-corruption layer?

> **The idea:** An anti-corruption layer is a translator at the border with another system. It stops that system's names and codes from spreading into your own code.

**Short answer:** An **anti-corruption layer** (ACL) is a translation border. It lets a business area use an old or outside system without copying its model. It is made of:

- a **facade** (makes the old API simpler);
- **adapters** (protocol and transport);
- **translators** (map ideas, codes and identifiers both ways).

Keep business rules out of it. Make unknown values fail loudly. Test it with contract and characterisation tests. Decide if it is permanent or will be removed with the strangler.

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

**Where it lives:** inside the Invoicing service when that is the only consumer. It becomes its own service when several areas need LedgerPro, the protocol needs a special runtime, or it needs its own scaling and caching.

Microsoft's catalogue says honestly that a separate ACL adds delay and is one more thing to scale and run.

> 🔗 **Deep dive:** The full design is in [Chapter 6 · Strangler fig, branch by abstraction and anti-corruption layer](#dp-strangler-acl).

**What great candidates add:**
- The team that owns the integration (Vivek's) owns the ACL, with characterisation tests that record LedgerPro's real behaviour.
- Mappings that change often should be data (customer codes in a table). Stable ones can be code (status codes).

**Red flags:**
- Business rules ("if partially paid, send a reminder") inside the ACL.
- Mapping unknown codes to a default value.

**Interviewer follow-up:** *LedgerPro returns a status nobody has seen before. What happens?*

**Answer:** The translator throws an error. The message goes to a quarantine or dead-letter queue with the original data, and Vivek is alerted. Mapping it to "Issued" would silently damage invoices. Add the code after finance confirms what it means.

**Interviewer follow-up:** *Is the LedgerPro proxy an ACL, an ambassador or an adapter?*

**Answer:** Ask what it translates. Only protocol, transport, retries and TLS: that is an **ambassador** (or a simple adapter if it is inside the process). Ideas like "7Z" or customer codes: that is an **ACL**. A clean design often stacks them: the ACL in Invoicing talks through an ambassador that handles the connection to LedgerPro.

---

## The edge: gateways and offloading

### Q32. A gateway or BFF aggregates five calls. How do you handle partial failures?

> **The idea:** One screen may need data from several services, and any of them can fail. Decide first which parts the screen can't live without.

**Short answer:** Mark each downstream call as **required** or **optional**. Run them in parallel under one overall deadline, with a timeout for each call. If a required part fails, fail the response.

If an optional part fails, return a well-formed response that clearly marks what is missing (and maybe a cached fallback). Never combine *writes*. Never cache a partial response as if it were complete.

**Full answer:**

The order summary BFF of the buyer app calls: order (required), lines and prices (required), credit status (optional), ShipWise delivery estimate (optional) and reorder suggestions (optional).

*"ShipWise doesn't answer,"* says the interviewer. *"What does Mary see?"*

*"Her order, her prices, and a note that the delivery date is missing,"* says the candidate. *"She can decide without the date. She can't decide without the order."*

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

> 🔗 **Deep dive:** You can find the BFF built on YARP in [Services · Ch 7 · Gateways, APIs and discovery — The Mobile BFF in code: YARP plus aggregation](#services-gateways/h-the-mobile-bff-in-code-yarp-plus-aggregation). For aggregation and offloading, see [Chapter 7](#dp-gateway-bff).

**What great candidates add:**
- The timeout of each call comes from each client's resilience handler. The overall deadline protects the screen.
- Partial responses get a short or no-store cache rule.

**Red flags:**
- `Task.WhenAll` with no handling for each call, so one optional failure fails everything.
- Returning 206 Partial Content.

**Interviewer follow-up:** *Which status code for a partial response?*

**Answer:** 200, with a clear list of missing parts in the body. 206 is for HTTP Range requests and means something else. If a *required* part fails, return 502, 503 or 504 as fits.

**Interviewer follow-up:** *The app wants one call to "place order and hold credit". Aggregate it in the BFF?*

**Answer:** No. Combining writes makes the BFF a coordinator of a distributed transaction with no compensations. The BFF sends one command to Ordering, which runs the saga. BFFs combine reads and pass writes on.

**Interviewer follow-up:** *Five calls each have a p99 of 300 ms. What's the screen's p99?*

**Answer:** Worse than 300 ms. The chance that at least one of five calls lands in its slowest 1% is about 1 − 0.99⁵, about 5%. So the screen's p95 is about the p99 of each call.

Reduce it with tight timeouts on optional parts, and with caching. For safe-to-repeat reads, you can also use hedged requests (send a second copy if the first is slow). See [System Design · Ch 8 · Rate limiting and fault tolerance — Hedged requests: taming tail latency](#sd-resilience/h-hedged-requests-taming-tail-latency).

---

### Q33. What should you offload to API Management (auth, TLS, rate limiting), and what must stay in the services?

> **The idea:** The gateway can do work that is the same for every service. Anything that needs business knowledge, such as who may see this order, stays in the service.

**Short answer:** Offload work that is the same everywhere and fits a policy:

- ending TLS and managing certificates;
- **token checks** (signature, issuer, audience, expiry, required scopes);
- **rate limits and quotas**;
- IP filtering and request size limits;
- correlation headers and caching of public responses.

Keep in the services: **business permission** ("may this buyer see this order?"), business validation, and a cheap second token check. Offloading must not become the only line of defence, or a "smart pipe" full of logic.

**Full answer:**

Year 2: one service forgot to check the token's audience, two TLS certificates expired in different places, and each service had its own JWT code. The fix moved the shared parts into APIM:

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

Check the APIM policy reference for the exact expression syntax and for which tiers support each policy.

| Offload to the gateway | Keep in the service |
|---|---|
| TLS certificates and ending TLS | Permission checks on the data itself |
| Signature, issuer, audience, expiry, scopes | Business validation and invariants |
| Rate limits and quotas per buyer | Protecting its own limited resources (connection limits) |
| Correlation IDs, cleaning headers | Business logging and audit events |

> 🔗 **Deep dive:** Policy choices are already explained in [Services · Interview · Senior — Q35. Which API Management policies would you use, and where?](#services-interview-senior/h-q35-which-api-management-policies-would-you-use-and-where). Limiting layers are in [System Design · Ch 8 · Rate limiting and fault tolerance — Where to limit: three layers](#sd-resilience/h-where-to-limit-three-layers).

**What great candidates add:**
- Base rate limits on a **checked claim**, never on a header from the client that anyone can change.
- Backends must be reachable only through the gateway (internal ingress, private networking).

**Red flags:**
- "The gateway checks the token, so the services trust any request."
- Discount rules or credit checks in policy expressions.

**Interviewer follow-up:** *If APIM validates the JWT, why validate it again in the service?*

**Answer:** Defence in depth (several layers). A wrong route setting, an internal caller that goes around the gateway, or a later policy change should not open the data. The check is cheap with cached signing keys.

Whatever you decide about checking again, the service *must* check permission on the data itself, because the gateway cannot know who owns order 1042.

**Interviewer follow-up:** *Rate limiting in APIM or in the service?*

**Answer:** Both, for different jobs. APIM gives each client a fair share at the edge. Its counters are approximate, so check how they behave across regions and gateway units. The service protects its own resources (database connections) with concurrency limits, whoever is calling.

---

## Cross-cutting infrastructure

### Q34. Sidecar vs ambassador: what's the difference?

> **The idea:** Both are helpers that run beside your app. One word describes where the helper is deployed. The other describes what job it does: handling outgoing calls.

**Short answer:** A **sidecar** is a deployment pattern: a helper process placed next to the app. It lives and dies with the app on the same host, and adds abilities (monitoring, settings, mTLS, Dapr). An **ambassador** is a role: a separate proxy (go-between) that handles the app's **outgoing** calls to a remote service (retries, circuit breaking, TLS, routing, protocol translation).

An ambassador is often deployed as a sidecar, but most sidecars are not ambassadors.

**Full answer:**

In Year 2–3, there were nine services in C#, Node and Python. Each one built retries, mTLS and secret loading in its own way. LedgerPro also needed a proxy for its old protocol.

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
| **Covers** | One language | Any helper ability | Outgoing connections only |
| **Works with many languages** | No | Yes | Yes |
| **Extra cost** | None | A process per replica | A process per replica, or a shared group |
| **Best when** | One language, speed is critical | Many languages need the same ability | A remote service needs the same special client behaviour everywhere |

> 🔗 **Deep dive:** To learn about Dapr's sidecar and its start-up traps, see [Messaging · Ch 9 · Dapr, KEDA and cloud-native consumers — The sidecar that wasn't ready](#messaging-dapr-keda/h-the-sidecar-that-wasn-t-ready). For sidecar, ambassador and compute resource consolidation, see [Chapter 8](#dp-sidecar-ambassador).

**What great candidates add:**
- Every sidecar is multiplied by the replica count: 40 replicas means CPU and memory for 40 helper processes.
- A sidecar adds a localhost network step, and one more thing to version, upgrade and debug.

**Red flags:**
- "Ambassador and sidecar are synonyms."
- Putting model translation into an ambassador.

**Interviewer follow-up:** *The app's first call fails because the sidecar isn't ready yet. Fix?*

**Answer:** Control the start-up order: the app waits for the sidecar's health endpoint before it says it is ready, and start-up code retries for a short time. Add a startup probe, so the platform does not send traffic or kill the container while both warm up.

**Interviewer follow-up:** *When is a shared ambassador service better than one per replica?*

**Answer:** When the remote side has a global limit. LedgerPro allows only a few sessions at the same time. An ambassador per replica multiplies the sessions every time you scale out.

A small shared group of ambassadors enforces one total limit (a bulkhead) and reuses sessions. The cost is a network step and one more service to run.

---

### Q35. What are the trade-offs of Dapr on Azure Container Apps?

> **The idea:** Dapr gives your services ready-made building blocks through a local helper. On Container Apps, Azure runs it for you. That saves work but limits your control.

**Short answer:** Dapr gives services in many languages the same building blocks through local HTTP or gRPC: service calls with mTLS, pub/sub, state, bindings and secrets. Resiliency rules are settings, and you can swap components without changing code.

On Container Apps it is **managed**: Azure upgrades the Dapr version and you cannot fix (pin) it. Only **GA (fully released) Tier 1 and Tier 2 components** are supported. You also accept abstractions that offer only what all products share, an extra network step and one more runtime to learn.

**Full answer:**

Kiran looked at Dapr for the nine services in different languages:

| What NexusCommerce gets | What it gives up |
|---|---|
| One pub/sub API from C#, Node and Python | Special broker features that the abstraction does not show |
| mTLS between services with no certificate code | A sidecar per replica, and a localhost step |
| Resiliency rules in YAML | Control of the runtime version on Container Apps |
| Secrets through one API | Debugging across two processes |

This is a Container Apps Dapr component that uses managed identity, not a connection string (check the component spec for the current metadata names):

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

**When not to use it:** do not use it for a .NET team with one language that only uses Service Bus. There, the Azure SDK is simpler. Also avoid it on a path that needs a broker feature the component does not offer. Dapr Workflow exists too. Check its current support status on Container Apps before you depend on it.

> 🔗 **Deep dive:** This is already explained in detail. See [Messaging · Ch 9 · Dapr, KEDA and cloud-native consumers — The intersection problem: what you give up](#messaging-dapr-keda/h-the-intersection-problem-what-you-give-up) and [6. Dapr on Azure Container Apps](#messaging-dapr-keda/h-6-dapr-on-azure-container-apps).

**What great candidates add:**
- `scopes` on components is a security boundary: only the listed apps can load the component.
- Mixing is fine: Dapr for most paths, and the native SDK where you need sessions or transactions.

**Red flags:**
- "Dapr makes us portable, so we can ignore the broker's behaviour."
- Adopting Dapr for one .NET service that talks to one queue.

**Interviewer follow-up:** *You need Service Bus sessions for per-order ordering. Does Dapr pub/sub give you that?*

**Answer:** Check the component's documentation. Some broker features are offered through component or message metadata, and others are not. If sessions are not supported the way you need, use the Azure SDK for that one flow and keep Dapr for the rest.

**Interviewer follow-up:** *Azure upgraded Dapr overnight and a component behaves differently. How do you defend against that?*

**Answer:** You cannot fix the runtime version on Container Apps, so detect problems instead. Run contract tests all the time on every building block you use. Set alerts on Dapr error metrics, and read the release notes.

If fixing the version is a must, run Dapr yourself on AKS. See [Messaging · Ch 9 — The upgrade that touched everything](#messaging-dapr-keda/h-the-upgrade-that-touched-everything).


---

## Resilience under load

### Q36. How do you order a Polly v8 resilience pipeline, and what is a retry budget?

> **The idea:** Resilience steps wrap around each other, so their order changes the behaviour. A **retry budget** limits how much extra traffic retries can add.

**Short answer:** Polly v8 runs strategies in the order you add them, and the first one added is the **outermost**. A good order is: concurrency or rate limiter → **total timeout** → **retry** → **circuit breaker** → **attempt timeout**.

This is also the order of the standard resilience handler. A **retry budget** limits retries to a small share of normal traffic (say 10% extra). So during an outage, retries cannot multiply the load on a dependency that is already struggling.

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

- **Total timeout outside retry** limits the whole operation, including the waits between tries.
- **Attempt timeout inside retry** limits each try, so a hung try becomes a failure that can be retried.
- **Breaker inside retry** counts every try, so it opens quickly. When it is open, the retry must not keep trying.
- **Limiter outermost** refuses extra work before it uses tries or breaker samples.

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

`retryBudget` here is a small shared token bucket: each normal request adds 0.1 tokens, and each retry spends one. I would not depend on one built-in "retry budget" switch in Polly. Build it yourself and record a metric when it refuses a retry.

> 🔗 **Deep dive:** For the numbers behind retry storms, see [System Design · Ch 8 · Rate limiting and fault tolerance — How bad is a retry storm?](#sd-resilience/h-how-bad-is-a-retry-storm). For budgets, see [Messaging · Ch 8 · Poison messages, DLQs and sagas — Retry budgets: the multiplication nobody does](#messaging-failures/h-retry-budgets-the-multiplication-nobody-does). For tuning, see [Chapter 9](#dp-resilience).

**What great candidates add:**
- Hedging can replace retry for reads that are safe to repeat and must be fast. Do not stack both without thinking.
- Pass deadlines down to the next services, so inner services stop working once the caller has given up.

**Red flags:**
- A total timeout *inside* the retry.
- Retries at every level of a chain of calls.

**Interviewer follow-up:** *What happens if the total timeout sits inside the retry?*

**Answer:** It silently becomes a timeout for each try. The operation can then take tries × timeout plus waits, and go past the caller's time limit. The caller times out first, and *its* retry multiplies the load again.

**Interviewer follow-up:** *Three services in a chain each make up to three attempts. Worst case?*

**Answer:** 3 × 3 × 3 = 27 calls to the bottom service for one user action. Retry at only one level on each path (usually the one closest to the unreliable dependency). Limit retries with budgets, and pass deadlines down, so lower levels do not retry for a caller that has already gone.

---

### Q37. What is the bulkhead pattern, and how do you size and place bulkheads?

> **The idea:** A bulkhead splits resources into separate compartments. If one fills up, the others keep working. The name comes from the walls inside a ship.

**Short answer:** **Bulkheads** split resources so that overload or failure in one part cannot use up the rest, like sealed sections in a ship. Place them:

- per **dependency** (limits on calls at once and on connections);
- per **workload** (checkout and reporting on separate compute);
- per **tenant** (queues, consumers, stamps).

Size them with Little's Law (calls at once ≈ requests per second × time per request), plus spare room. Give every bulkhead a way to refuse work.

**Full answer:**

The ShipWise incident in year 3 took checkout down because every outgoing call shared one pool. This is how the ShipWise section was sized:

- Normal: 50 requests/s × 0.4 s ≈ **20** calls at once. Set the limit at **40** to have spare room.
- ShipWise at 30 s: 50 × 30 = **1,500** calls at once would be needed. The bulkhead refuses everything above 40 at once, the fallback answers, and PayRail and TaxCalc keep their own capacity.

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

The same idea works at larger sizes. Supplier reports run in their own Container App against a read model, so the 9 a.m. rush cannot starve checkout. Mary's bulk imports have their own queue and consumers. Deployment stamps are the largest bulkhead of all.

> 🔗 **Deep dive:** This is already explained in detail. See [System Design · Ch 8 · Rate limiting and fault tolerance — Bulkheads: isolate the blast radius](#sd-resilience/h-bulkheads-isolate-the-blast-radius). Also see [Services · Ch 5 · Idempotency, retries and sagas — Bulkheads, fallbacks and load shedding](#services-resilience/h-bulkheads-fallbacks-and-load-shedding).

**What great candidates add:**
- Every refusal needs a metric and a fallback. If not, the bulkhead only moves the outage somewhere else.
- Too many tiny sections waste capacity. Group dependencies with a similar risk.

**Red flags:**
- Bulkheads with no fallback behaviour.
- Large queues in front of a bulkhead "to avoid refusals".

**Interviewer follow-up:** *Bulkhead or circuit breaker?*

**Answer:** Both, because they catch different failures. A dependency that is slow but *successful* may never open a breaker based on the failure share. But it can still use up all your concurrency, and the bulkhead limits that. The breaker stops calls once failures are clear.

**Interviewer follow-up:** *Every compartment uses the same Azure SQL Database. Are you protected?*

**Answer:** Only partly. The sections protect your threads and connections, but the database is shared, and a reporting query can still fill it up. Extend the bulkhead into the data layer with a replica or a separate read model, or finally a separate database for each stamp.

---

### Q38. How do you implement asynchronous request-reply with Durable Functions, and what are the edge cases?

> **The idea:** A long job should not keep the caller waiting. The API accepts it, gives back a status address, and the caller checks that address later.

**Short answer:** The client sends a POST for a job. The API starts an orchestration and returns **202 Accepted**, with a `Location` header that points to a status endpoint, and a `Retry-After` hint. The client keeps asking (polls).

When the job is done, the status endpoint returns the result, or a **303 See Other** that points to it. Durable Functions has this HTTP API built in. The tricky cases are:

- submitting the same job twice;
- never showing the management URLs;
- load from polling;
- how long results are kept;
- cancelling;
- checking permission on every status read.

**Full answer:**

Year 3: making a buyer's contract price list took **4 minutes**, and waiting requests timed out at the edge. For example, a buyer sees an error, presses the button again, and now two long jobs make the same list.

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

The status endpoint is your own function. It checks that the caller owns the job and reads the status of the instance. It returns 200 while the job runs, or 303 to a short-lived SAS link when it is done.

> 🔗 **Deep dive:** For Durable Functions basics, see [Services · Ch 5 · Idempotency, retries and sagas — Step 7: the checkout saga with Durable Functions](#services-resilience/h-step-7-the-checkout-saga-with-durable-functions). For async request-reply with claim check and valet key, see [Chapter 10](#dp-claim-check-async).

**What great candidates add:**
- Use the .NET isolated worker. In-process support ended on 10 November 2026. The managed Durable Task Scheduler is one choice for the backend.
- Results need a rule for how long they are kept, and old instance history must be deleted.

**Red flags:**
- Raising the HTTP timeout to 5 minutes instead.
- Using a random instance ID, so a repeated POST starts a second job.

**Interviewer follow-up:** *Why not hand Durable's built-in status URL straight to the buyer's app?*

**Answer:** The built-in management URLs carry a key that also allows actions like terminate and raise-event (check the current docs), and they show internal routes. Wrap them. Your own status endpoint signs in the caller, checks who owns the job and returns only what the client needs.

**Interviewer follow-up:** *Two identical POSTs arrive at the same moment. What happens?*

**Answer:** Both may see "no instance" and try to create the same deterministic ID (an ID built from the request, so it is always the same). What happens next depends on how the backend treats an instance ID that exists (check the reuse and dedupe options in the docs).

Either way, the fixed ID means both callers get the same `Location`, and the orchestration's activities are safe to repeat.

---

## Scale-out and runtime configuration

### Q39. What are deployment stamps, and how are they different from geodes and plain scale-out?

> **The idea:** All three add capacity, but in different ways. Ask whether each copy has its own data, shares one set of data, or serves copied data.

**Short answer:** A **deployment stamp** is a full, separate copy of the application (compute, data, messaging) that serves some of the tenants. You scale by adding stamps, and a global routing layer sends each tenant to its stamp. Stamps:

- limit how far a failure spreads;
- keep noisy neighbours apart;
- support data residency (data stays in a region);
- give a known unit of size.

A **geode** lets any node serve any user, with data copied everywhere. **Plain scale-out** adds instances that still share one data layer.

**Full answer:**

Year 4: Mary's chain ran a promotion and slowed down every other buyer. A region outage took everyone down. EU and APAC buyers needed their data to stay in their region.

```mermaid
flowchart TB
  FD["Azure Front Door"] --> TR["Tenant router<br/>tenant to stamp lookup"]
  TR --> S1["Stamp EU-1<br/>shared buyers"]
  TR --> S2["Stamp EU-2<br/>Mary's chain, dedicated"]
  TR --> S3["Stamp APAC-1<br/>shared buyers"]
  G["Global services<br/>identity, tenant catalogue, supplier catalogue"] -.-> S1
  G -.-> S2
  G -.-> S3
```

| | Scale-out | Deployment stamps | Geode |
|---|---|---|---|
| **Data layer** | Shared | One per stamp | Copied around the world |
| **Who serves a user** | Any instance | The stamp of their tenant | Any node |
| **Blast radius** (who is hit) | Everyone | Tenants of one stamp | Depends on replication |
| **Hardest part** | The shared database | Moving tenants; views across stamps | Write conflicts |

*"One stamp fails,"* says the interviewer. *"Who calls you?"*

*"The buyers who live in that stamp, and nobody else,"* says the candidate. *"With plain scale-out, everybody calls."*

> 🔗 **Deep dive:** To learn about routing across regions, see [System Design · Ch 11 · Multi-region and disaster recovery — Global traffic routing: getting users to a healthy region](#sd-multi-region/h-global-traffic-routing-getting-users-to-a-healthy-region). For residency, see [Data residency and sovereignty](#sd-multi-region/h-data-residency-and-sovereignty). For stamps and geodes, see [Chapter 11](#dp-geode-stamps).

**What great candidates add:**
- Every stamp is deployed from the same IaC (infrastructure as code) module. Stamps slowly becoming different is a top risk.
- Deploy in rings (waves): a test stamp first (canary), and the stamps of the biggest tenants last.

**Red flags:**
- Stamps built by hand that differ in small ways.
- No plan for data that every stamp needs.

**Interviewer follow-up:** *How do you move a tenant to a dedicated stamp?*

**Answer:** Like a small strangler:

1. Copy the old data into the new stamp.
2. Keep it in sync through the change feed.
3. Stop the tenant's writes for a short time.
4. Run a final sync.
5. Change the entry in the tenant catalogue.
6. Let messages in progress finish.
7. Check the result, and clean up the old stamp later.

Practise it and automate it. It is the riskiest regular task in a stamp design.

**Interviewer follow-up:** *Suppliers sell to buyers in every stamp. How does Geeta see all her orders?*

**Answer:** Data across stamps needs a clear global path: each stamp publishes order events to a global read model for supplier views. That is the limit: when most data is shared between tenants, stamps become painful. A geode or a shared data layer may fit better.

---

### Q40. How do you design external configuration and feature flags, and what goes wrong?

> **The idea:** Settings can live outside the app and change without a new release. That is powerful, but a bad setting can break production, so treat changes with care.

**Short answer:** Move settings out of the app into **Azure App Configuration**:

- labels for each environment;
- **Key Vault references** for secrets;
- managed identity for access;
- refresh started by a **sentinel key** (one key that signals "reload").

Feature flags come from the same store through `Microsoft.FeatureManagement`, with targeting (on for chosen users). Treat settings changes like deployments: reviewed, audited, saved as snapshots and rolled out slowly. What goes wrong: the app cannot start without the store, settings refresh only partly, old flags pile up, and flags change in the middle of a workflow.

**Full answer:**

The security audit in year 3 found settings in nine `appsettings` files, in pipeline variables, and one connection string saved in a code repository.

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
| Store cannot be reached at start-up | Replicas of the store, retries, and safe default values for less important keys |
| Change applied only partly | Update the sentinel key last, so instances reload everything at once |
| A bad value takes production down | Snapshots, review, roll out per stamp or label, fast undo |
| Old flags pile up (flag debt) | An owner and end date on every release flag |
| Secrets pasted into values | Key Vault references only; scan the store |

*"The store is down, and a new instance starts,"* says the interviewer. *"What happens?"*

*"It asks a replica of the store,"* says the candidate. *"If that fails too, it starts with safe default values. I don't want a settings store that can close the shop."*

> 🔗 **Deep dive:** To learn about flags as a release tool, see [Services · Ch 9 · Zero-downtime deployments — Strategy 5: Feature flags, the remote control for your code](#services-deployments/h-strategy-5-feature-flags-the-remote-control-for-your-code). For Key Vault, see [Services · Ch 10 · Security, secrets and governance — Step 3: Key Vault for the secrets that still must exist](#services-security/h-step-3-key-vault-for-the-secrets-that-still-must-exist). For the pattern, see [Chapter 12](#dp-ops-security).

**What great candidates add:**
- Settings as code: changes go through Git and a pipeline that pushes them to App Configuration.
- Permission to change flags is a powerful right. Audit changes and alert on them.

**Red flags:**
- Every service asking for every key every second.
- Using flags as a long-term permission system.

**Interviewer follow-up:** *A flag flips while 500 checkout sagas are in flight. What happens?*

**Answer:** Steps that check the flag at different times disagree: step 2 uses the old payment flow and step 4 the new one. Check the flag once at the start and store the decision in the saga's state.

In Durable Functions you must do this anyway: reading a flag inside an orchestrator gives results that can change on replay. So read it in an activity or pass it in as input.

**Interviewer follow-up:** *Should a flag ever switch off a security control?*

**Answer:** Kill switches that *turn off features* (an export, a bulk import) are fine. Flags that *weaken security* (skip token checks) let anyone who can change settings turn security off. Keep those out of flags, or lock them behind separate permissions, approvals and alerts.

---

## Rapid-fire round

| Question | One-line answer |
|---|---|
| Choreography's biggest hidden cost? | Visibility: nobody can see the whole flow |
| Which saga step is the pivot at NexusCommerce? | PayRail capture |
| Semantic lock in one line? | A visible pending state that tells others "this is changing" |
| Does Durable Functions remove the need for activities that are safe to repeat? | No |
| Read-your-writes across a projection? | Return a version and wait for the read model to reach it |
| Index table vs Cosmos DB indexing? | A different partition key, not just an index |
| Cache busting that does not depend on CDN settings? | Content hashes in file names |
| What is the strangler routing unit for invoices? | The buyer, not the request |
| ACL vs ambassador? | Translates models, or passes on connections |
| HTTP status for a partial aggregated response? | 200 with a list of missing parts, not 206 |
| Outermost strategy in a pipeline? | The concurrency or rate limiter |
| Where to read a flag in an orchestration? | Once, in an activity or as input |

## Summary

- Start with when a pattern fits, then say where it breaks.
- Assume partial failure and repeated messages in every distributed design.
- Give each item of data one clear owner.
- Copies of data can lag, so plan how to show, measure and rebuild them.
- Keep business rules out of gateways, proxies and translation layers.

## Sources

- Hector Garcia-Molina and Kenneth Salem, "Sagas" (ACM SIGMOD, 1987); Chris Richardson, *Microservices Patterns* (Manning, 2018) and microservices.io, on compensatable, pivot and retriable transactions and saga countermeasures.
- Martin Fowler's bliki: CQRS, EventSourcing, StranglerFigApplication, BranchByAbstraction (martinfowler.com); Pete Hodgson, "Feature Toggles" (martinfowler.com).
- Eric Evans, *Domain-Driven Design* (2003), on the anti-corruption layer; Vaughn Vernon, *Implementing Domain-Driven Design* (2013).
- Michael Nygard, *Release It!* (2nd edition, 2018), on bulkheads, circuit breakers and timeouts.
- Microsoft Azure Architecture Center, Cloud Design Patterns catalogue. It includes: Saga, Choreography, Compensating Transaction, CQRS, Event Sourcing, Materialized View, Sharding, Index Table. It also includes: Static Content Hosting, Strangler Fig, Anti-Corruption Layer, Gateway Aggregation, Gateway Offloading, Sidecar, Ambassador, Bulkhead. And it includes: Retry, Circuit Breaker, Asynchronous Request-Reply, Deployment Stamps, Geode, External Configuration Store (learn.microsoft.com/azure/architecture/patterns).
- Microsoft Learn: Durable Functions (isolated worker) and the Durable Task Scheduler. Azure Cosmos DB partitioning, hierarchical partition keys and change feed. Azure Front Door caching; API Management policy reference. Dapr on Azure Container Apps; Azure App Configuration and feature management; Microsoft.Extensions.Http.Resilience.
- Polly documentation (pollydocs.org); Dapr documentation (docs.dapr.io).

**Next:** [Interview bank · Principal and architect](#dp-interview-principal) (from Q41).
