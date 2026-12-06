---
title: Chapter 3 · The saga pattern: choreography vs orchestration
track: Design Patterns
date: 2026-12-02
summary: When NexusCommerce's checkout half-failed across Orders, Credit, Payments and Inventory, the team learned to design sagas deliberately, with compensations, a late pivot, isolation countermeasures and a Durable Functions orchestrator where a chain of seven event handlers used to be.
---

## In short

A **saga** replaces one big database transaction with a chain of small local ones, each paired with a **compensation** that undoes it in business terms. You can run that chain by **choreography** (services react to each other's events) or by **orchestration** (one coordinator tells each service what to do). This chapter is about the decisions the basic tutorials skip: where the **pivot** goes, how to survive the missing **isolation**, when choreography turns into spaghetti, and when a saga is the wrong tool altogether.

> **Related tracks:** [Finance Domain: Ch 1 · How money actually moves: payment rails, clearing and settlement](#fin-payments); [Finance Domain: Ch 9 · Pre-trade risk, post-trade settlement and market protections](#fin-risk-settlement).

## The architectural crisis

### Monday 08:47, year 1: the spring restock

It's a Monday in month 11. **Trisha**, procurement manager for a national hardware-store chain with 140 stores, submits the order her team has been building for a week: **NX-40217**, 1,860 lines from 23 suppliers, £214,800. It's the spring painting season, and a big share of it is exterior primer and masonry paint from **Prerna**'s small paint company.

NexusCommerce's payment rule comes from **Lavanya Kamath**, head of product: an order goes on the buyer's **trade credit** up to the available limit, and anything above the limit is charged to the company card on file through **PayRail**. Trisha has £196,350 of available credit, so £18,450 goes on the card.

Since month 9, checkout hasn't been one transaction. **Darshan Rane**'s team carefully extracted Orders, Credit, Payments and Inventory from the modular monolith of [Chapter 2](#dp-modular-monolith-ddd). Each service owns its own database. To keep them "loosely coupled", the team agreed on a simple rule: **nobody calls anybody; everyone reacts to events.** Each team owns its handler. Nobody owns the flow.

Here is what happened in the next four seconds:

| Time | Handler | What it did |
|---|---|---|
| 08:47:12.104 | Orders API | Saved NX-40217 as `Processing`, published `OrderPlaced` |
| 08:47:12.380 | Credit · `OnOrderPlaced` | Placed a £196,350 hold, published `CreditReserved` |
| 08:47:12.512 | Pricing · `OnOrderPlaced` | Re-checked contract prices, found nothing to change |
| 08:47:13.020 | Payments · `OnCreditReserved` | **Captured** £18,450 on PayRail, published `PaymentCaptured` |
| 08:47:13.611 | Inventory · `OnPaymentCaptured` | Tried to reserve stock for 1,860 lines |
| 08:47:16.240 | Inventory | Three lines of Prerna's 20-litre exterior primer were short: another buyer had taken the last 60 tins at 08:46. Published `StockReservationFailed` |
| 08:47:16.241 | (nobody) | — |

### 08:47:16: the event nobody was listening for

`StockReservationFailed` went to the `order-events` topic. The topic had six subscriptions. None of them filtered for that event type.

- **Credit** released holds only on `OrderCancelled`.
- **Payments** refunded only on `OrderCancelled`.
- **Orders** set an order to `Failed` only on `PaymentFailed`.
- Nobody published `OrderCancelled`, because nobody had decided that a stock failure **was** a cancellation.

So NX-40217 sat in `Processing`. The card was **captured**, not just authorised. The £196,350 credit hold sat there too, until a safety-net job added in month 9 expired it after **72 hours**.

### Tuesday 10:30: the call

Trisha phoned **Lavanya** directly.

"Your system charged our card £18,450 yesterday morning. The order still says Processing. And this morning my store managers can't place a single restock order, because your platform says our credit line is full. What is going on?"

Lavanya muted the call and turned to the room. "A credit hold isn't a charge, but for a wholesale buyer it's worse than one. It's **oxygen**. Her 140 stores can't buy anything until it's released."

### Tuesday to Wednesday: the hunt through seven handlers

**Darshan** took the investigation. He had **Application Insights**, but two of the seven handlers didn't propagate the correlation ID, so the trace broke in the middle. He rebuilt the story from timestamps in four services' logs. It took him **11 hours**.

He found more than Trisha's order:

- **41 orders** stuck the same way that month, with **£2.3 million** of buyer credit held against orders that would never ship.
- **9 card captures** to refund. **Himani Ranade**, the CFO, pointed out that PayRail doesn't return its processing fee on a refund. "So every one of these costs us money twice: the fee, and the phone call."
- One order from month 10 that had produced **1,412 events** in six minutes. Pricing had started listening to `CreditReserved` (to apply an early-payment discount), which published `OrderRepriced`, which Credit listened to (to resize the hold), which published `CreditReserved` again. A loop. A dedupe guard in Payments had stopped it from charging the card 700 times. Luck, not design.

**Charu Bedi**, the SRE lead, summed it up at Wednesday's stand-up. "I can prove every message was delivered. I can't tell you what checkout **is**."

**Ritesh Dutta**, who'd joined during the modular-monolith work, asked the question everybody had been avoiding. "Sorry if this is basic. Which service decides that an order has **failed**?"

Nobody answered, because the answer was "none of them".

### Wednesday's whiteboard

You drew the event flow on the whiteboard. Here it is, cycle and all:

```mermaid
flowchart LR
  API["Orders API<br/>OrderPlaced"]
  CR1["Credit<br/>OnOrderPlaced"]
  PR1["Pricing<br/>OnOrderPlaced"]
  PR2["Pricing<br/>OnCreditReserved"]
  CR2["Credit<br/>OnOrderRepriced"]
  PAY["Payments<br/>OnCreditReserved<br/>captures the card"]
  INV["Inventory<br/>OnPaymentCaptured"]
  ORD["Orders<br/>OnStockReserved"]
  NOT["Notifications<br/>OnOrderConfirmed"]
  VOID["StockReservationFailed<br/>no subscriber"]
  API --> CR1
  API --> PR1
  CR1 -->|"CreditReserved"| PAY
  CR1 -->|"CreditReserved"| PR2
  PR2 -->|"OrderRepriced"| CR2
  CR2 -->|"CreditReserved again"| PR2
  PAY -->|"PaymentCaptured"| INV
  INV -->|"StockReserved"| ORD
  ORD -->|"OrderConfirmed"| NOT
  INV -.->|"failure path"| VOID
```

**Vaibhav Kulshreshtha**, the CTO, looked at it for a long time. "I'm not approving a rewrite of checkout. But by Friday I want one sentence on this board: **who owns checkout?**"

Three structural mistakes sat on that whiteboard, and they map onto the three big ideas of this chapter:

1. **The money moved first.** The hardest step to undo (capturing a card) ran **before** the easiest one to fail (reserving stock). That's a pivot-placement problem.
2. **Failure had no owner.** Compensations existed only for an event nobody sent. That's a coordination problem: choreography without a map.
3. **Other orders saw half-finished work.** Trisha's next orders were rejected because they read a credit hold that should never have survived. That's an isolation problem.

The rest of this chapter takes each one apart.

```mermaid
journey
  title Trisha's week with order NX-40217
  section Monday
    Submits the spring restock: 5: Trisha
    Card charged, order says Processing: 2: Trisha
  section Tuesday
    Store managers blocked by a full credit line: 1: Trisha
    Phones Lavanya: 1: Trisha, Lavanya
  section Wednesday
    Darshan finds the missing listener: 2: Darshan
    Refund issued, apology sent: 3: Lavanya
  section Thursday
    Credit hold finally expires: 2: Trisha
```

## Pattern: Saga

### The core mechanics

**The 1987 idea.** In 1987, Hector Garcia-Molina and Kenneth Salem published a short paper called *Sagas*. Their problem wasn't microservices, which didn't exist. It was **long-lived transactions** inside one database: a transaction that runs for hours holds its locks for hours and blocks everyone else.

Their proposal was simple and radical:

- Split the long transaction into a sequence of smaller transactions, **T1, T2, … Tn**, each of which commits on its own and releases its locks.
- For each one, write a **compensating transaction**, **C1, C2, …**, that semantically undoes it.
- Guarantee one of two outcomes: either **T1 … Tn** all run, or **T1 … Tj** run followed by **Cj … C1**. Nothing in between survives.

Thirty years later, microservices rediscovered the idea for a different reason. The problem isn't that locks last too long. It's that there's **no shared database to lock at all**.

> 🔗 **Deep dive:** The basics (why two-phase commit isn't used across services, and what a compensation is) are already covered in [Services · Ch 5 · Idempotency, retries and sagas — Transactions: from ACID to sagas](#services-resilience/h-transactions-from-acid-to-sagas) and [Services · Ch 5 · Idempotency, retries and sagas — The Saga pattern](#services-resilience/h-the-saga-pattern). This chapter assumes you've seen them and goes into design decisions and boundaries.

**An everyday analogy: organising a trade conference.** You book the venue (deposit refundable until a month before), book the caterer (cancellable until a week before), print 2,000 name badges (can't be unprinted) and email the attendees (can't be unsent). No sensible organiser prints the badges first. You do the cheap, reversible things first, and the irreversible things only once everything reversible has succeeded. If the venue falls through, you cancel the caterer. You don't travel back in time; you take a **new action** that cancels the effect of the old one.

That's a saga: **a business transaction made of reversible steps, then one point of no return, then steps that can't fail for good.**

**The algorithm in plain English:**

1. **List the steps.** Each step is a local transaction inside one service's own database.
2. **Write a compensation for each step** that can be undone: the business action that cancels its effect.
3. **Order the steps** so cheap, reversible ones come first and the point of no return (the **pivot**) comes as late as possible.
4. **Run one step at a time.** Each commits locally and records progress durably, so a crash doesn't lose the saga's place.
5. **If a step fails before the pivot**, run the compensations for the completed steps in **reverse order**. This is *backward recovery*.
6. **After the pivot, never go back.** Retry forward until the remaining steps succeed. This is *forward recovery*.
7. **Make every step and every compensation idempotent**, because messages and retries repeat.
8. **Show the in-between states honestly**, to users and to other operations, because other people can see them.

Here's NX-40217 as it should have gone: a failure at the third step undoes the first two, in reverse, and never touches the card.

```mermaid
sequenceDiagram
  participant S as Checkout saga
  participant O as Orders
  participant C as Credit
  participant I as Inventory
  participant P as Payments
  S->>O: T1 mark order PendingCheckout
  O-->>S: locked
  S->>C: T2 place credit hold 196,350
  C-->>S: hold H-88120 placed
  S->>I: T3 reserve stock for 1,860 lines
  I-->>S: rejected, 3 primer lines short
  Note over S: Backward recovery, newest first
  S->>C: C2 release hold H-88120
  C-->>S: released
  S->>O: C1 reject order, reason out of stock
  O-->>S: rejected
  Note over P: Never called, so nothing to refund
```

**What a saga gives you, and what it takes away.** Database people describe transactions with **ACID**: atomic, consistent, isolated, durable. A saga keeps three of the four, in a looser form:

| Property | Single database transaction | Saga |
|---|---|---|
| **Atomic** | The engine guarantees all or nothing | *Eventually* all or nothing, through compensations you write |
| **Consistent** | Constraints checked at commit | Each service keeps its own invariants; cross-service rules hold only at the end |
| **Isolated** | Others never see half-done work | **Lost.** Others can see and act on intermediate state |
| **Durable** | Committed means committed | Each step is durable; the saga's progress must be made durable too |

> **Aha!** A saga is "ACD without the I". Everything clever in the rest of this chapter (semantic locks, the pivot, commutative updates) exists to buy back some of the isolation you gave up.

### Pattern boundaries

**When to use it.** Reach for a saga when you see one of these exact triggers:

| Trigger | Why a saga fits |
|---|---|
| One business action must change data owned by **two or more services**, each with its own database | There's no shared transaction to commit |
| An **external provider** takes part (PayRail, ShipWise, TaxCalc) | It will never join your transaction, even inside a monolith |
| Some steps take **minutes to days** (credit approval, supplier confirmation) | You can't hold locks that long, which was the 1987 reason |
| The business already thinks in **holds, reservations and cancellations** | The domain is naturally compensable; you're just writing it down |

**When NOT to use it.** These are the traps:

- **All the data lives in one database.** If Orders, Credit and Inventory are modules of the same modular monolith ([Chapter 2](#dp-modular-monolith-ddd)) sharing one Azure SQL database, use a local transaction. A saga there is pure overhead.
- **The rule must hold at every instant.** A double-entry ledger posting must balance *always*, not *eventually*. Keep both sides in one aggregate and one database.
- **Two services always change together.** If every Orders change needs a matching Credit change, your service boundary is probably wrong. A saga treats the symptom; moving the boundary cures it.
- **Nobody would ever compensate.** If the "compensation" for a step is "page an engineer", it isn't a saga step. It's a manual process pretending to be one.

**Hard boundaries and trade-offs:**

| Cost | What it means in practice |
|---|---|
| **No isolation** | Other requests see `PendingCheckout` orders and live credit holds. You need countermeasures (later in this chapter) |
| **Compensations aren't undo** | A refund is not "never charged": fees stay, statements show both lines, the buyer notices |
| **Latency adds up** | Four sequential steps at 300 ms each is 1.2 s before anyone waits for a human |
| **Failure paths multiply** | Four steps give four failure points, plus failures *during* compensation. Each needs a test |
| **Operations get harder** | You need saga state you can query, alerts on stuck sagas, and a parking place for failed compensations |
| **Eventual consistency in the UI** | Buyers see "Confirming with suppliers…" instead of an instant yes |

- The **number of steps** is your complexity dial. Three steps is pleasant. Eight steps is a project.
- A saga makes the **business** visible in the architecture. That's good, but it means product and finance must agree on what each compensation means *before* you code it.
- Sagas **don't remove** the need for idempotency, outboxes and correlation IDs. They depend on all three.

> **Boundary check:** If every participant in your "saga" shares one database, you don't have a saga problem. You have a missing `BEGIN TRANSACTION`.

### Monolith vs distributed

In the modular monolith of [Chapter 2](#dp-modular-monolith-ddd), checkout was one `SaveChanges` across the Orders, Credit and Inventory modules. The database did the hard work. But look closely and there was a **hidden saga** even then: PayRail was never inside that transaction.

```mermaid
flowchart LR
  subgraph MONO["Modular monolith · month 6"]
    direction TB
    TX["One Azure SQL Database transaction<br/>order + credit hold + stock reservation"]
    PR1["PayRail capture<br/>outside the transaction"]
    TX --> PR1
  end
  subgraph DIST["Services · year 1"]
    direction TB
    S1["Orders DB<br/>local transaction"]
    S2["Credit DB<br/>local transaction"]
    S3["Inventory DB<br/>local transaction"]
    S4["PayRail<br/>external API"]
    S1 --> S2 --> S3 --> S4
  end
  MONO -.->|"extract services"| DIST
```

| Aspect | Inside one process and one database | Across services |
|---|---|---|
| **Atomicity** | `COMMIT` or `ROLLBACK` | Compensations, run by you |
| **Isolation** | Locks and isolation levels | Semantic locks and other countermeasures |
| **Failure handling** | An exception unwinds everything | A failure must be *noticed*, *owned* and *compensated* |
| **Progress tracking** | Not needed; it's one call | Durable saga state |
| **The external provider** | Still outside: a mini-saga you probably didn't design | An explicit, designed step |
| **Debugging** | One stack trace | Correlation IDs across services |

> **Watch out!** The most common monolith version of this bug is calling PayRail **inside** an open database transaction. You hold locks for the length of an HTTP call, and if the commit then fails, the card is charged for an order that doesn't exist. Even in a monolith, capture payment *after* the commit, as a separate, compensable or pivot step.

### Azure and C# implementation

Before choosing choreography or orchestration, every participant needs the same **contract**. This is the part of a saga that doesn't change whichever coordination style you pick.

**The plain-English algorithm for a participant:**

1. Receive a command (`ReserveCredit`) carrying the saga ID, the correlation ID and an **idempotency key**.
2. If the key has been seen before, return the stored reply. Don't do the work twice.
3. Run the business rule inside **one local transaction**.
4. Return a **business result** ("reserved" or "rejected because…"). Business answers are results, not exceptions; only technical failures throw, and only technical failures get retried.
5. Record the reply against the idempotency key in the **same** transaction.

> 🔗 **Deep dive:** Idempotency keys and the inbox table are already covered in detail in [Services · Ch 5 · Idempotency, retries and sagas — How an idempotency key works](#services-resilience/h-how-an-idempotency-key-works) and [Messaging · Ch 2 · Delivery, ordering and idempotency — The rules for idempotency keys](#messaging-delivery/h-the-rules-for-idempotency-keys). Here we only use them.

The messages are small records. Every saga message carries the same three IDs:

```csharp
// Contracts/SagaMessages.cs
namespace NexusCommerce.Contracts;

public interface ISagaMessage
{
    Guid SagaId { get; }          // one saga instance, e.g. the checkout for NX-40217
    string CorrelationId { get; } // ties logs and traces together end to end
    string IdempotencyKey { get; } // "{sagaId}:{step}", stable across retries
}

public sealed record ReserveCredit(
    Guid SagaId, string CorrelationId, string IdempotencyKey,
    Guid OrderId, Guid BuyerId, decimal Amount) : ISagaMessage;

public sealed record CreditOutcome(bool Reserved, Guid? HoldId, string? Reason)
{
    public static CreditOutcome Held(Guid holdId) => new(true, holdId, null);
    public static CreditOutcome Rejected(string reason) => new(false, null, reason);
}
```

The Credit service's handler is the same whether an orchestrator calls it over HTTP or a Service Bus subscription delivers it:

```csharp
// Credit/Application/ReserveCreditHandler.cs
namespace NexusCommerce.Credit.Application;

public sealed class ReserveCreditHandler(CreditDbContext db, TimeProvider clock)
{
    public async Task<CreditOutcome> HandleAsync(ReserveCredit cmd, CancellationToken ct)
    {
        // Step 2: a repeat of the same key returns the stored outcome.
        var seen = await db.ProcessedCommands.FindAsync([cmd.IdempotencyKey], ct);
        if (seen is not null) return seen.Deserialize<CreditOutcome>();

        // Step 3: the business rule, inside one local transaction.
        var account = await db.CreditAccounts.SingleAsync(a => a.BuyerId == cmd.BuyerId, ct);
        var outcome = account.TryPlaceHold(cmd.OrderId, cmd.Amount, clock.GetUtcNow()) switch
        {
            { IsSuccess: true, Value: var hold } => CreditOutcome.Held(hold.Id),
            { Error: var reason } => CreditOutcome.Rejected(reason)   // a result, not an exception
        };

        // Step 5: the reply is stored in the same SaveChanges as the hold.
        db.ProcessedCommands.Add(ProcessedCommand.For(cmd.IdempotencyKey, outcome));
        await db.SaveChangesAsync(ct);   // EF Core wraps this in one transaction
        return outcome;
    }
}
```

```csharp
// Credit/Api/CreditEndpoints.cs
app.MapPost("/credit/holds", async (ReserveCredit cmd, ReserveCreditHandler handler, CancellationToken ct)
        => Results.Ok(await handler.HandleAsync(cmd, ct)))
   .RequireAuthorization("checkout-orchestrator");   // only the saga may place holds
```

**Where the saga can run on Azure.** This is the decision the next two patterns help you make:

| Option | Coordination style | Choose it when | Watch out |
|---|---|---|---|
| **Service Bus topics** with the outbox | Choreography | 2–4 participants, linear, many independent listeners | No single place answers "where is NX-40217?" |
| **Azure Functions** with **Durable Functions** (isolated worker) | Orchestration | Money, timeouts, human approval, 4+ steps | Determinism rules; versioning in-flight instances |
| **Durable Task SDKs** on **Container Apps** or AKS | Orchestration | Same model, but you host containers rather than Functions | You run the workers |
| **Service Bus sessions** as a lightweight state machine | Orchestration, hand-rolled | 3–4 linear steps, no extra engine | You write timers and compensations yourself |
| **Logic Apps** | Orchestration, low-code | Integration-heavy flows with SaaS connectors | Harder to unit-test business logic |

> 🔗 **Deep dive:** The full comparison of orchestration engines (Dapr Workflow, MassTransit state machines, NServiceBus sagas and hand-rolled options) is already covered in [Messaging · Ch 8 · Poison messages, DLQs and sagas — 8. Other orchestration options on Azure](#messaging-failures/h-8-other-orchestration-options-on-azure). Check licence terms for the commercial libraries before you adopt one.

## Pattern: Choreography

### The core mechanics

**Choreography** coordinates a saga with no coordinator. Each service subscribes to the events it cares about, does its local transaction, and publishes an event of its own. The flow is never written down in one place. It *emerges* from who listens to what.

**An everyday analogy: a domino run.** Nobody pushes the fifth domino. The fourth one does. It's elegant, cheap and fast, and it has two famous failure modes. If one domino is missing, the run stops silently, and nobody at the start knows (that was `StockReservationFailed`). And if someone arranges the dominoes in a ring, it never stops (that was Pricing and Credit).

**The algorithm in plain English:**

1. Each service declares **which events it consumes** and **which events it publishes**.
2. When an event arrives, the service runs its local transaction and writes its own event to an **outbox** in the same transaction.
3. A **success** event triggers the next service. A **failure** event must trigger the compensations upstream.
4. Every upstream service that did something compensable **must subscribe to every failure event downstream of it**. This rule is the one that breaks.
5. Each event carries the **correlation ID** and a **causation ID** (the ID of the event that caused it), so the chain can be rebuilt afterwards.
6. Nobody holds the overall state. "Where is order NX-40217?" is answered by reading events from several services, or by a read model built for that purpose.

Choreography is excellent for the part of NexusCommerce's flow **after** checkout succeeds. `OrderConfirmed` is a fact many teams care about, and none of them needs to coordinate with the others:

```mermaid
sequenceDiagram
  participant O as Orders
  participant T as order-events topic
  participant INV as Invoicing
  participant F as Fulfilment
  participant N as Notifications
  participant A as Analytics
  O->>T: OrderConfirmed NX-40217
  par Independent reactions
    T->>INV: OrderConfirmed
    INV->>INV: Draft invoice for LedgerPro
  and
    T->>F: OrderConfirmed
    F->>F: Create pick lists for 23 suppliers
  and
    T->>N: OrderConfirmed
    N->>N: Email Trisha the confirmation
  and
    T->>A: OrderConfirmed
    A->>A: Update supplier sales figures
  end
  Note over T: No reply expected, no compensation needed
```

> **Aha!** That fan-out isn't really a saga at all. Every step after `OrderConfirmed` is **retriable**: it must eventually succeed, and nobody will ever undo the order because the confirmation email bounced. Choreography is at its best for exactly these steps.

> 🔗 **Deep dive:** The basic comparison table and the "missing listener" bug are already covered in [Messaging · Ch 8 · Poison messages, DLQs and sagas — Choreography vs orchestration](#messaging-failures/h-choreography-vs-orchestration). Correlation and causation IDs are covered in [Messaging · Ch 2 · Delivery, ordering and idempotency — Correlation IDs and causation IDs across async boundaries](#messaging-delivery/h-correlation-ids-and-causation-ids-across-async-boundaries).

### Pattern boundaries

**When to use it:**

| Trigger | Why choreography fits |
|---|---|
| **Two to about four participants** in a **linear** flow | Small enough that everyone can hold the whole chain in their head |
| Steps are **retriable**, or their compensation is trivial | No failure path needs an owner |
| **Many independent consumers** of the same fact | Adding a subscriber doesn't touch the publisher |
| Teams need **autonomy** and deploy on their own schedules | No central component to coordinate releases with |

**When NOT to use it:**

- **Money moves.** NexusCommerce's rule after Trisha's order: anything that holds credit or touches PayRail is orchestrated.
- **There's a deadline.** "Cancel if credit control hasn't approved within 48 hours" needs a timer. In choreography there's no natural owner for that timer, so it ends up bolted onto whichever service shouts loudest.
- **There's branching.** "If the order is above the approval threshold, wait for a human" is a decision. Spreading decisions across handlers is how the Pricing–Credit loop was born.
- **Support needs an answer in seconds.** If "where is this order?" is a daily question, someone will build a read model that listens to every event. That read model is an orchestrator in disguise, just without the power to fix anything.

**Hard boundaries and trade-offs:**

| Cost | What goes wrong |
|---|---|
| **Implicit flow** | The flow lives in subscriptions and filters. Nobody can read it in one file |
| **Cycles** | Service A reacts to B, B reacts to A. Nothing in the broker stops a loop |
| **Missing compensations** | A failure event published into the void is a compensation that doesn't exist, and no compiler warns you |
| **Contract coupling** | Every subscriber depends on the publisher's event schema. Renaming a field is a cross-team change |
| **End-to-end tests** | You can't test checkout without running every subscriber |

- The useful heuristic: **up to three or four participants with simple, mostly linear flows**. Beyond that, the number of possible event interleavings grows faster than anyone's ability to reason about them.
- Choreography looks loosely coupled, but the coupling has moved, not vanished: from **calls** to **event contracts and timing**.
- **Event spaghetti** has measurable symptoms: chains longer than three hops, any cycle, and handlers that publish *commands in disguise* (`PleaseAdjustCredit` published as an "event").

> **Boundary check:** Choreography stops being the right tool the moment someone asks "and who cancels it if…?" and the answer is a meeting.

### Monolith vs distributed

Choreography isn't only a distributed idea. In the modular monolith, it was **in-process domain events**: an `OrderPlaced` event raised by the aggregate and handled by other modules in the same process.

| Aspect | In-process domain events | Distributed choreography |
|---|---|---|
| **Transport** | A dispatcher calls handlers in memory | Service Bus topics and subscriptions |
| **Transaction** | Handlers can run in the same transaction as the publisher | Each handler has its own transaction; the outbox bridges them |
| **Failure** | An exception rolls everything back | A failure is just another event, which someone must handle |
| **Tracing the flow** | Step through it in a debugger | Correlation and causation IDs, plus an event map |
| **Cycles** | Show up as a stack overflow, loudly | Show up as a bill and a confused buyer, quietly |

> **Aha!** In a monolith, an event cycle crashes with a stack overflow in your test suite. Across a broker, the same cycle runs happily for six minutes and 1,412 events. Distribution doesn't create the design mistake; it **hides** it.

### Azure and C# implementation

NexusCommerce kept choreography for everything after `OrderConfirmed`, and made it safe with three things: an outbox, filtered subscriptions, and an **architecture test that fails the build on cycles**.

**The plain-English algorithm:**

1. Orders writes `OrderConfirmed` to its **outbox** in the same transaction that confirms the order. A relay publishes it to the `order-events` topic.
2. Each consumer gets its **own subscription** with a filter on the event type, so it receives only what it handles.
3. Each consumer handles the event idempotently, through an inbox.
4. A unit test reads every handler's `[Publishes]` declarations, builds the **event-flow graph**, and fails if it finds a cycle or a chain longer than three hops.

Here's the Azure shape of the choreographed tail:

```mermaid
flowchart LR
  ORD["Orders service<br/>Container Apps"]
  SQL["Azure SQL Database<br/>orders + outbox"]
  SB["Service Bus<br/>topic order-events"]
  INVF["Invoicing<br/>Azure Functions"]
  FULF["Fulfilment<br/>Container Apps"]
  NOTF["Notifications<br/>Azure Functions"]
  ANL["Analytics<br/>Azure Functions"]
  AI["Application Insights<br/>one trace per order"]
  ORD --> SQL
  SQL -->|"outbox relay"| SB
  SB -->|"sub invoicing"| INVF
  SB -->|"sub fulfilment"| FULF
  SB -->|"sub notifications"| NOTF
  SB -->|"sub analytics"| ANL
  INVF -.-> AI
  FULF -.-> AI
  NOTF -.-> AI
```

> 🔗 **Deep dive:** Writing the event and the state change in one `SaveChanges`, and the relay that publishes it, are already covered in detail in [Messaging · Ch 3 · The dual-write trap and the outbox — 2. Write the order and the message in one SaveChanges](#messaging-outbox/h-2-write-the-order-and-the-message-in-one-savechanges). Carrying trace context through Service Bus is in [Services · Ch 4 · Observability and correlation IDs — Step 4: propagate context through Service Bus](#services-observability/h-step-4-propagate-context-through-service-bus).

The subscriptions are declared in Bicep. Each one filters on the message `Subject`, which the outbox relay sets to the event type:

```bicep
// infra/order-events.bicep
param namespaceName string

resource ns 'Microsoft.ServiceBus/namespaces@2021-11-01' existing = {
  name: namespaceName
}

resource topic 'Microsoft.ServiceBus/namespaces/topics@2021-11-01' = {
  parent: ns
  name: 'order-events'
  properties: {
    requiresDuplicateDetection: true
    duplicateDetectionHistoryTimeWindow: 'PT10M'
  }
}

var consumers = [ 'invoicing', 'fulfilment', 'notifications', 'analytics' ]

resource subs 'Microsoft.ServiceBus/namespaces/topics/subscriptions@2021-11-01' = [for c in consumers: {
  parent: topic
  name: c
  properties: {
    maxDeliveryCount: 10
    deadLetteringOnMessageExpiration: true
  }
}]

resource confirmedOnly 'Microsoft.ServiceBus/namespaces/topics/subscriptions/rules@2021-11-01' = [for (c, i) in consumers: {
  parent: subs[i]
  name: '$Default'   // replaces the catch-all rule every new subscription starts with
  properties: {
    filterType: 'CorrelationFilter'
    correlationFilter: { label: 'OrderConfirmed' }   // "label" is the Subject property
  }
}]
```

> **Watch out!** Every new subscription starts with a catch-all `$Default` rule. If you add your filter as a *second* rule, the "filtered" consumer still receives every event on the topic. Replace `$Default` (as above) or remove it after deployment, and check the current API versions and property names against the Bicep reference before you ship this.

Now the part that would have caught the Pricing–Credit loop in a pull request. Each handler declares what it consumes (through the interface) and what it publishes (through an attribute):

```csharp
// BuildingBlocks/Messaging/EventFlow.cs
namespace NexusCommerce.BuildingBlocks.Messaging;

public interface IHandles<in TEvent>
{
    Task HandleAsync(TEvent evt, MessageContext context, CancellationToken ct);
}

[AttributeUsage(AttributeTargets.Class, AllowMultiple = true)]
public sealed class PublishesAttribute(Type eventType) : Attribute
{
    public Type EventType { get; } = eventType;
}
```

```csharp
// Pricing/Handlers/ApplyEarlyPaymentDiscount.cs  (the handler that created the loop)
[Publishes(typeof(OrderRepriced))]
public sealed class ApplyEarlyPaymentDiscount : IHandles<CreditReserved> { /* ... */ }

// Credit/Handlers/ResizeHold.cs
[Publishes(typeof(CreditReserved))]
public sealed class ResizeHold : IHandles<OrderRepriced> { /* ... */ }
```

The test builds a graph of "event A causes event B" edges and walks it:

```csharp
// tests/Architecture/EventFlowTests.cs
using System.Reflection;
using NexusCommerce.BuildingBlocks.Messaging;
using Xunit;

public sealed class EventFlowTests
{
    static readonly Assembly[] Services =
    [
        typeof(NexusCommerce.Orders.AssemblyMarker).Assembly,
        typeof(NexusCommerce.Credit.AssemblyMarker).Assembly,
        typeof(NexusCommerce.Pricing.AssemblyMarker).Assembly,
        typeof(NexusCommerce.Payments.AssemblyMarker).Assembly,
        typeof(NexusCommerce.Inventory.AssemblyMarker).Assembly,
    ];

    [Fact]
    public void Choreographed_events_never_form_a_cycle()
    {
        var graph = BuildGraph();
        var cycle = FindCycle(graph);
        Assert.True(cycle is null, $"Event cycle: {string.Join(" -> ", cycle ?? [])}");
    }

    [Fact]
    public void Choreographed_chains_stay_at_three_hops_or_fewer()
    {
        var graph = BuildGraph();
        var deepest = graph.Keys.Max(e => Depth(graph, e, []));
        Assert.True(deepest <= 3, $"Longest event chain is {deepest} hops. Orchestrate it.");
    }

    // Edge: consumed event -> each event the handler declares it publishes.
    static Dictionary<string, HashSet<string>> BuildGraph()
    {
        var graph = new Dictionary<string, HashSet<string>>();
        var handlers = Services.SelectMany(a => a.GetTypes()).Where(t => t is { IsClass: true, IsAbstract: false });

        foreach (var handler in handlers)
        {
            var consumed = handler.GetInterfaces()
                .Where(i => i.IsGenericType && i.GetGenericTypeDefinition() == typeof(IHandles<>))
                .Select(i => i.GetGenericArguments()[0].Name);
            var published = handler.GetCustomAttributes<PublishesAttribute>().Select(p => p.EventType.Name);

            foreach (var from in consumed)
            {
                if (!graph.TryGetValue(from, out var targets)) graph[from] = targets = [];
                targets.UnionWith(published);
            }
        }
        return graph;
    }

    static List<string>? FindCycle(Dictionary<string, HashSet<string>> graph)
    {
        var done = new HashSet<string>();
        var path = new List<string>();

        List<string>? Visit(string node)
        {
            if (path.Contains(node)) return [.. path.SkipWhile(n => n != node), node];
            if (!done.Add(node)) return null;
            path.Add(node);
            foreach (var next in graph.GetValueOrDefault(node) ?? [])
                if (Visit(next) is { } found) return found;
            path.RemoveAt(path.Count - 1);
            return null;
        }

        return graph.Keys.Select(Visit).FirstOrDefault(c => c is not null);
    }

    // Hops in the longest chain that starts at this event (0 if nothing reacts to it).
    static int Depth(Dictionary<string, HashSet<string>> graph, string node, HashSet<string> path)
    {
        if (!path.Add(node)) return 0;   // cycles are reported by the other test
        var next = graph.GetValueOrDefault(node) ?? [];
        return next.Count == 0 ? 0 : next.Max(n => 1 + Depth(graph, n, [.. path]));
    }
}
```

On the old code, the first test fails with `Event cycle: CreditReserved -> OrderRepriced -> CreditReserved`. That one line would have saved the 1,412-event incident.

> **Try this yourself:** Add a third test that, for every event whose name ends in `Failed` or `Rejected`, asserts that **at least one** handler consumes it. It's a crude check, but it would have caught `StockReservationFailed` on day one.

## Pattern: Orchestration

### The core mechanics

**Orchestration** puts one component, the **orchestrator**, in charge of the saga. It sends a command to each participant, waits for the reply, decides the next step, runs the compensations when something fails, and records progress after every step. Participants don't know about each other. They only know their own commands.

**An everyday analogy: the main contractor on a building site.** The plumber, the electrician and the plasterer never phone each other. The main contractor holds the schedule, books each trade in order, chases the one who's late, and decides what to rip out when the electrician finds a problem behind the wall. When the client asks "where are we?", one person answers.

**The algorithm in plain English:**

1. **Start one orchestration per business transaction**, with an instance ID derived from the business key (`checkout-NX-40217`), so a duplicate request can't start a second one.
2. **Send a command** to the first participant and wait for its reply.
3. **Checkpoint** after every step, so a crash or deploy resumes from the last completed step instead of the start.
4. On a **business rejection** ("credit limit exceeded"), go to the compensation path. On a **technical failure** (a timeout, a 503), retry with backoff first.
5. For **long waits**, use durable timers and external events, never a sleeping thread.
6. After the **pivot**, switch to forward-only retries.
7. **Expose the state** ("waiting for credit control") so support and the buyer's screen can read it.

Here is NexusCommerce's redesigned checkout as a state machine. Read it as the answer to Vaibhav's question: this is what checkout **is**.

```mermaid
stateDiagram-v2
  state "Lock the order" as Locking
  state "Reserve credit" as Credit
  state "Reserve stock" as Stock
  state "Authorise card" as Authorise
  state "Wait for credit control" as Approval
  state "Capture card, the pivot" as Capture
  state "Convert hold, commit stock, confirm" as Forward
  state "Compensate newest first" as Compensating
  state "Order rejected" as Rejected
  state "Order confirmed" as Confirmed
  [*] --> Locking: CheckoutRequested
  Locking --> Credit: order PendingCheckout
  Credit --> Stock: hold placed
  Stock --> Authorise: stock reserved
  Authorise --> Capture: below approval threshold
  Authorise --> Approval: above approval threshold
  Approval --> Capture: approved
  Approval --> Compensating: rejected or authorisation about to expire
  Credit --> Compensating: limit exceeded
  Stock --> Compensating: lines short
  Authorise --> Compensating: card declined
  Capture --> Forward: captured
  Capture --> Compensating: capture refused
  Forward --> Confirmed: retried until done
  Compensating --> Rejected: void, release, unlock
  Confirmed --> [*]
  Rejected --> [*]
```

And here is one run in time order, including the slow human step. Trisha's order is above her chain's approval threshold, so a credit controller must approve it:

```mermaid
sequenceDiagram
  participant B as Buyer app
  participant O as Checkout orchestrator
  participant CR as Credit
  participant IN as Inventory
  participant PR as PayRail
  participant CC as Credit controller
  B->>O: POST checkout NX-40217
  O-->>B: 202 Accepted, status URL
  O->>CR: ReserveCredit 196,350
  CR-->>O: hold H-88120
  O->>IN: ReserveStock 1,860 lines
  IN-->>O: reserved
  O->>PR: Authorise 18,450
  PR-->>O: auth A-5521, expires in 7 days
  Note over O: Durable timer set for 6.5 days
  O->>CC: Approval task created
  CC-->>O: CreditApproval event, approved
  Note over O: Timer cancelled
  O->>PR: Capture A-5521, the pivot
  PR-->>O: captured
  O->>CR: Convert hold to charge
  O->>IN: Commit reservation
  O-->>B: status Confirmed
```

> 🔗 **Deep dive:** A first Durable Functions checkout (a stack of compensations, a timer and an external event) is already built in [Services · Ch 5 · Idempotency, retries and sagas — Step 7: the checkout saga with Durable Functions](#services-resilience/h-step-7-the-checkout-saga-with-durable-functions) and [Messaging · Ch 8 · Poison messages, DLQs and sagas — 7. The checkout saga with Durable Functions](#messaging-failures/h-7-the-checkout-saga-with-durable-functions). The implementation below goes further: compensations as data, a separate compensation orchestration, an authorisation-expiry race, forward recovery after the pivot, and the Durable Task Scheduler backend.

### Pattern boundaries

**When to use it:**

| Trigger | Why orchestration fits |
|---|---|
| **Four or more participants**, or any branching | The flow needs one readable definition |
| **Money**, credit or anything a regulator might ask about | You need one place that knows whether compensation finished |
| **Deadlines and human steps** (approval, supplier confirmation) | Timers and external events need an owner |
| **Support asks "where is it?"** every day | The orchestrator's state *is* the answer |
| The flow **changes often** | Change one orchestrator, not five subscriptions |

**When NOT to use it:**

- **Pure fan-out of facts.** An orchestrator that sends `OrderConfirmed` to four services and waits for nothing is a slow, fragile topic.
- **One or two steps.** A single call with a retry doesn't need a workflow engine.
- **To hide a bad service boundary.** If the orchestrator calls Orders, then Credit, then Orders again, then Credit again, the two belong together.
- **As a home for business rules.** The orchestrator decides *sequence*. Whether a buyer deserves credit is Credit's decision. An orchestrator that computes credit limits has become a **god service**.

**Hard boundaries and trade-offs:**

| Cost | What it means |
|---|---|
| **Coupling to commands** | The orchestrator knows every participant's command contract |
| **A critical dependency** | If the orchestration engine or its backend is down, no checkout starts |
| **Determinism rules** | Orchestrator code is replayed; it can't read the clock, generate random IDs or do I/O directly |
| **Versioning in-flight instances** | An instance started on Monday may still be waiting for approval on Thursday's deploy |
| **Checkpoint latency** | Every step persists history; fine for checkout, wrong for a 2 ms hot path |
| **History growth** | Very long or looping orchestrations need `ContinueAsNew` or sub-orchestrations |

- Orchestration **concentrates** knowledge of the flow. That's the point, and also the risk: one team now owns a component every domain team depends on.
- It doesn't remove choreography. The healthiest designs **orchestrate the core and choreograph the edges**.

> **Boundary check:** The orchestrator owns *when* things happen; the participants own *whether* they're allowed. The day those two blur, you've built a distributed monolith with extra steps.

### Monolith vs distributed

Inside one process, an orchestrator is just a **process manager**: a class that calls application services in order, with a database table holding its state so it can survive a restart. Across services, the same idea needs a durable engine.

| Aspect | Process manager in the monolith | Durable orchestrator across services |
|---|---|---|
| **State** | A `CheckoutProcess` row you update yourself | Event-sourced history kept by the engine |
| **Calls** | In-memory method calls | Activities over HTTP, or commands over Service Bus |
| **Waiting days for approval** | A status column and a nightly job | A durable timer raced against an external event |
| **Crash mid-flow** | You write resume logic | Replay from history, automatically |
| **Visibility** | Query your table | Engine dashboard plus custom status |

### Azure and C# implementation

This is the centrepiece: NexusCommerce's checkout as a **Durable Functions** orchestration on the **.NET isolated worker**, with the **Durable Task Scheduler** as its managed backend.

**The plain-English algorithm:**

1. The buyer app calls `POST /checkout/{orderId}`. The starter schedules an orchestration with instance ID `checkout-{orderId}` and returns **202 Accepted** with a status URL.
2. **Lock the order** (`PendingCheckout`). Record the compensation "reject the order".
3. **Reserve credit.** Record "release the hold".
4. **Reserve stock.** Record "release the reservation".
5. **Authorise the card** with PayRail for the card portion. Record "void the authorisation".
6. If the order is above the buyer's approval threshold, **wait for a `CreditApproval` event**, racing a **durable timer** set 12 hours before PayRail's authorisation expires.
7. **Capture the card. This is the pivot.**
8. After the pivot, **convert the credit hold into a charge**, **commit the stock** and **confirm the order**, retrying patiently until each succeeds.
9. If anything before the pivot fails, hand the recorded compensations, newest first, to a **compensation orchestration** that retries each one and parks any it can't complete.

The compensations are stored as **data**, not lambdas. A `Stack<Func<Task>>` works, but it's invisible: you can't show it in a status, log it, or hand it to another orchestration. A list of records can be all three.

```csharp
// Checkout/CheckoutModels.cs
namespace NexusCommerce.Checkout;

public sealed record CheckoutRequest(
    Guid OrderId, Guid BuyerId, string CorrelationId,
    decimal OnAccountAmount, decimal CardAmount, bool NeedsCreditApproval);

public sealed record CompensationRecord(string Activity, string TargetId, string IdempotencyKey)
{
    public string Reason { get; init; } = "";
}

public sealed record CompensationPlan(Guid OrderId, string Reason, IReadOnlyList<CompensationRecord> Steps);

public sealed record CheckoutStatus(string Stage, DateTime? DeadlineUtc = null);

public sealed record ApprovalDecision(bool Approved, string DecidedBy, string? Reason);

public sealed record AuthOutcome(bool Approved, string? AuthorisationId, DateTime ExpiresAtUtc, string? Reason);

public sealed record StockOutcome(bool Reserved, string? ReservationId, string? Reason);

public sealed record ParkedCompensation(Guid OrderId, CompensationRecord Step, string Error);

public sealed record StuckAlert(Guid OrderId, string Activity, int Round, string Error);

public sealed record CheckoutResult(Guid OrderId, string Outcome, string? Reason = null)
{
    public static CheckoutResult Confirmed(Guid id) => new(id, "Confirmed");
    public static CheckoutResult Rejected(Guid id, string reason) => new(id, "Rejected", reason);
}
```

The orchestrator itself. Read it top to bottom: it **is** the checkout specification.

```csharp
// Checkout/CheckoutOrchestrator.cs
using Microsoft.Azure.Functions.Worker;
using Microsoft.DurableTask;
using Microsoft.Extensions.Logging;

namespace NexusCommerce.Checkout;

public static class CheckoutOrchestrator
{
    // Before the pivot: a few quick retries for technical failures only.
    // Business answers come back as results, so they're never retried.
    static readonly TaskOptions Quick = TaskOptions.FromRetryPolicy(new RetryPolicy(
        maxNumberOfAttempts: 5,
        firstRetryInterval: TimeSpan.FromSeconds(1),
        backoffCoefficient: 2.0,
        maxRetryInterval: TimeSpan.FromSeconds(30)));

    [Function(nameof(CheckoutOrchestrator))]
    public static async Task<CheckoutResult> Run([OrchestrationTrigger] TaskOrchestrationContext ctx)
    {
        var req = ctx.GetInput<CheckoutRequest>()!;
        var undo = new List<CompensationRecord>();

        // Steps 2 to 7: everything up to and including the pivot.
        var failure = await UpToThePivot(ctx, req, undo);
        if (failure is not null) return await Abandon(ctx, req, undo, failure);

        // Step 8: retriable steps. There is no compensation below this line.
        ctx.SetCustomStatus(new CheckoutStatus("Confirming"));
        await Forward(ctx, nameof(CheckoutActivities.ConvertCreditHold), req);
        await Forward(ctx, nameof(CheckoutActivities.CommitStock), req);
        await Forward(ctx, nameof(CheckoutActivities.ConfirmOrder), req);   // writes OrderConfirmed to the outbox

        ctx.SetCustomStatus(new CheckoutStatus("Confirmed"));
        return CheckoutResult.Confirmed(req.OrderId);
    }

    // Returns null when the pivot succeeded, or the reason the saga must go backwards.
    static async Task<string?> UpToThePivot(
        TaskOrchestrationContext ctx, CheckoutRequest req, List<CompensationRecord> undo)
    {
        string Key(string step) => $"{ctx.InstanceId}:{step}";   // stable across replays and retries

        try
        {
            // Step 2: the semantic lock.
            ctx.SetCustomStatus(new CheckoutStatus("Locking order"));
            await ctx.CallActivityAsync(nameof(CheckoutActivities.LockOrder), req, Quick);
            undo.Add(new(nameof(CheckoutActivities.RejectOrder), req.OrderId.ToString(), Key("reject")));

            // Step 3: compensable.
            ctx.SetCustomStatus(new CheckoutStatus("Reserving credit"));
            var credit = await ctx.CallActivityAsync<CreditOutcome>(
                nameof(CheckoutActivities.ReserveCredit), req, Quick);
            if (!credit.Reserved) return $"Credit: {credit.Reason}";
            undo.Add(new(nameof(CheckoutActivities.ReleaseCredit), credit.HoldId!.Value.ToString(), Key("credit-undo")));

            // Step 4: compensable.
            ctx.SetCustomStatus(new CheckoutStatus("Reserving stock"));
            var stock = await ctx.CallActivityAsync<StockOutcome>(
                nameof(CheckoutActivities.ReserveStock), req, Quick);
            if (!stock.Reserved) return $"Stock: {stock.Reason}";
            undo.Add(new(nameof(CheckoutActivities.ReleaseStock), stock.ReservationId!, Key("stock-undo")));

            // Step 5: compensable (void), and it starts a clock we don't control.
            ctx.SetCustomStatus(new CheckoutStatus("Authorising card"));
            var auth = await ctx.CallActivityAsync<AuthOutcome>(
                nameof(CheckoutActivities.AuthoriseCard), req, Quick);
            if (!auth.Approved) return $"Card: {auth.Reason}";
            undo.Add(new(nameof(CheckoutActivities.VoidOrRefundCard), auth.AuthorisationId!, Key("card-undo")));

            // Step 6: a human, raced against PayRail's authorisation expiry.
            if (req.NeedsCreditApproval)
            {
                var giveUpAt = auth.ExpiresAtUtc.AddHours(-12);   // leave time to void cleanly
                ctx.SetCustomStatus(new CheckoutStatus("Waiting for credit control", giveUpAt));
                var decision = await WaitForApproval(ctx, giveUpAt);
                if (decision is not { Approved: true })
                    return decision?.Reason ?? "Approval window expired";
            }

            // Step 7: THE PIVOT. Once this succeeds, the saga only moves forward.
            ctx.SetCustomStatus(new CheckoutStatus("Capturing card"));
            var captured = await ctx.CallActivityAsync<bool>(
                nameof(CheckoutActivities.CaptureCard), auth.AuthorisationId!, Quick);
            return captured ? null : "Card: capture refused";
        }
        catch (TaskFailedException ex)   // retries exhausted on a technical failure before or at the pivot
        {
            // If CaptureCard timed out, we don't know whether PayRail captured.
            // That's why the card's compensation is VoidOrRefundCard: it asks PayRail first.
            ctx.CreateReplaySafeLogger(nameof(CheckoutOrchestrator)).LogError(
                "Checkout {OrderId} failed in {Task}: {Error}",
                req.OrderId, ex.TaskName, ex.FailureDetails.ErrorMessage);
            return $"Technical failure in {ex.TaskName}";
        }
    }

    static async Task<ApprovalDecision?> WaitForApproval(TaskOrchestrationContext ctx, DateTime giveUpAtUtc)
    {
        using var cts = new CancellationTokenSource();
        var decision = ctx.WaitForExternalEvent<ApprovalDecision>("CreditApproval", cts.Token);
        var expiry = ctx.CreateTimer(giveUpAtUtc, cts.Token);

        var winner = await Task.WhenAny(decision, expiry);
        cts.Cancel();   // cancel the loser, or the orchestration can't complete
        return winner == decision ? decision.Result : null;
    }

    // Step 9: hand the plan, newest first, to its own orchestration.
    static async Task<CheckoutResult> Abandon(
        TaskOrchestrationContext ctx, CheckoutRequest req, List<CompensationRecord> undo, string reason)
    {
        ctx.SetCustomStatus(new CheckoutStatus($"Compensating: {reason}"));
        CompensationRecord[] plan = [.. Enumerable.Reverse(undo).Select(c => c with { Reason = reason })];

        await ctx.CallSubOrchestratorAsync(
            nameof(CompensationOrchestrator.Compensate),
            new CompensationPlan(req.OrderId, reason, plan),
            new SubOrchestrationOptions { InstanceId = $"{ctx.InstanceId}:compensate" });

        return CheckoutResult.Rejected(req.OrderId, reason);
    }

    // Forward recovery: a retriable step is retried until it succeeds,
    // with a durable pause and an alert between rounds instead of giving up.
    static async Task Forward(TaskOrchestrationContext ctx, string activity, CheckoutRequest req)
    {
        var patient = TaskOptions.FromRetryPolicy(new RetryPolicy(
            maxNumberOfAttempts: 8, firstRetryInterval: TimeSpan.FromSeconds(5),
            backoffCoefficient: 2.0, maxRetryInterval: TimeSpan.FromMinutes(5)));

        for (var round = 1; ; round++)
        {
            try
            {
                await ctx.CallActivityAsync(activity, req, patient);
                return;
            }
            catch (TaskFailedException ex)
            {
                ctx.SetCustomStatus(new CheckoutStatus($"Stuck after pivot in {activity}, round {round}"));
                await ctx.CallActivityAsync(nameof(CheckoutActivities.RaiseStuckAlert),
                    new StuckAlert(req.OrderId, activity, round, ex.FailureDetails.ErrorMessage));
                await ctx.CreateTimer(ctx.CurrentUtcDateTime.AddMinutes(30), CancellationToken.None);
            }
        }
    }
}
```

> **Aha!** Look at what `Forward` says about the word "retriable". A retriable step isn't one that *happens* to succeed. It's one you have **engineered** to succeed eventually: idempotent, owned by you, and backed by an alert when it doesn't. Converting a credit hold you already hold is retriable. Calling ShipWise to book a lorry is not.

The compensation orchestration is deliberately boring. Each compensation gets a stubborn retry policy, and a compensation that still fails is **parked** for a human with full context:

```csharp
// Checkout/CompensationOrchestrator.cs
using Microsoft.Azure.Functions.Worker;
using Microsoft.DurableTask;

namespace NexusCommerce.Checkout;

public static class CompensationOrchestrator
{
    static readonly TaskOptions Stubborn = TaskOptions.FromRetryPolicy(new RetryPolicy(
        maxNumberOfAttempts: 10,
        firstRetryInterval: TimeSpan.FromSeconds(10),
        backoffCoefficient: 2.0,
        maxRetryInterval: TimeSpan.FromMinutes(15)));

    [Function(nameof(Compensate))]
    public static async Task Compensate([OrchestrationTrigger] TaskOrchestrationContext ctx)
    {
        var plan = ctx.GetInput<CompensationPlan>()!;

        foreach (var step in plan.Steps)   // already newest first
        {
            try
            {
                await ctx.CallActivityAsync(step.Activity, step, Stubborn);
            }
            catch (TaskFailedException ex)
            {
                // A compensation that can't run is an incident, not a log line.
                await ctx.CallActivityAsync(nameof(CheckoutActivities.ParkCompensation),
                    new ParkedCompensation(plan.OrderId, step, ex.FailureDetails.ErrorMessage));
            }
        }
        // RejectOrder (the last step in the plan) writes OrderRejected to the outbox,
        // so the "sorry" email is choreographed, not orchestrated.
    }
}
```

Activities are where the real I/O happens. Each one passes the step's idempotency key to the participant, so a retried activity can't reserve twice:

```csharp
// Checkout/CheckoutActivities.cs (two of the activities)
using Microsoft.Azure.Functions.Worker;

namespace NexusCommerce.Checkout;

public sealed class CheckoutActivities(CreditClient credit, PayRailClient payRail)
{
    [Function(nameof(ReserveCredit))]
    public Task<CreditOutcome> ReserveCredit([ActivityTrigger] CheckoutRequest req, FunctionContext fc)
        => credit.ReserveAsync(new ReserveCredit(
               SagaId: req.OrderId,
               CorrelationId: req.CorrelationId,
               IdempotencyKey: $"checkout-{req.OrderId}:credit",
               OrderId: req.OrderId, BuyerId: req.BuyerId, Amount: req.OnAccountAmount),
           fc.CancellationToken);

    [Function(nameof(CaptureCard))]
    public async Task<bool> CaptureCard([ActivityTrigger] string authorisationId, FunctionContext fc)
    {
        // PayRail's own idempotency key: the same capture can be sent twice safely.
        var result = await payRail.CaptureAsync(authorisationId,
            idempotencyKey: $"capture:{authorisationId}", fc.CancellationToken);
        return result.Status is CaptureStatus.Captured or CaptureStatus.AlreadyCaptured;
    }

    // LockOrder, ReserveStock, AuthoriseCard, ConvertCreditHold, CommitStock, ConfirmOrder,
    // RejectOrder, ReleaseCredit, ReleaseStock, VoidOrRefundCard, ParkCompensation and
    // RaiseStuckAlert follow the same shape.
}
```

The starter and the approval endpoint are thin HTTP functions:

```csharp
// Checkout/CheckoutHttp.cs
using System.Net;
using Microsoft.Azure.Functions.Worker;
using Microsoft.Azure.Functions.Worker.Http;
using Microsoft.DurableTask.Client;

namespace NexusCommerce.Checkout;

public static class CheckoutHttp
{
    [Function("StartCheckout")]
    public static async Task<HttpResponseData> Start(
        [HttpTrigger(AuthorizationLevel.Anonymous, "post", Route = "checkout/{orderId:guid}")] HttpRequestData req,
        Guid orderId, [DurableClient] DurableTaskClient client)
    {
        var instanceId = $"checkout-{orderId}";
        if (await client.GetInstanceAsync(instanceId) is null)   // one order, one saga
        {
            var input = await req.ReadFromJsonAsync<CheckoutRequest>();
            await client.ScheduleNewOrchestrationInstanceAsync(
                nameof(CheckoutOrchestrator), input, new StartOrchestrationOptions { InstanceId = instanceId });
        }
        return await client.CreateCheckStatusResponseAsync(req, instanceId);   // 202 + status URLs
    }

    [Function("DecideCreditApproval")]
    public static async Task<HttpResponseData> Decide(
        [HttpTrigger(AuthorizationLevel.Anonymous, "post", Route = "checkout/{orderId:guid}/approval")] HttpRequestData req,
        Guid orderId, [DurableClient] DurableTaskClient client)
    {
        // Authenticate the credit controller with Entra ID before this point (Chapter 12).
        var decision = await req.ReadFromJsonAsync<ApprovalDecision>();
        await client.RaiseEventAsync($"checkout-{orderId}", "CreditApproval", decision);
        return req.CreateResponse(HttpStatusCode.Accepted);
    }
}
```

> 🔗 **Deep dive:** The 202-plus-status-URL shape is the **Asynchronous Request-Reply** pattern, covered as a pattern in [Chapter 10](#dp-claim-check-async). Federated sign-in for credit controllers is in [Chapter 12](#dp-ops-security).

> **Watch out!** The "check, then schedule" in `Start` has a race: two simultaneous requests can both see "no instance". The engine's handling of a duplicate instance ID is your second line of defence, and it differs by backend and version, so check the current docs for its exact behaviour. The real fix is upstream: the Orders API publishes `CheckoutRequested` once, through its outbox.

**The backend: the Durable Task Scheduler.** Durable Functions keeps orchestration history in a storage backend. NexusCommerce uses the **Durable Task Scheduler**, Azure's managed backend for Durable Functions and the Durable Task SDKs (the Dedicated SKU reached general availability in November 2025 and the Consumption SKU in spring 2026). It comes with a dashboard where support can look up `checkout-NX-40217` and see its history and custom status.

```json
// host.json
{
  "version": "2.0",
  "extensions": {
    "durableTask": {
      "hubName": "%TASKHUB_NAME%",
      "storageProvider": {
        "type": "azureManaged",
        "connectionStringName": "DURABLE_TASK_SCHEDULER_CONNECTION_STRING"
      }
    }
  }
}
```

```json
// local.settings.json (values only; production uses app settings and managed identity)
{
  "Values": {
    "FUNCTIONS_WORKER_RUNTIME": "dotnet-isolated",
    "TASKHUB_NAME": "checkout",
    "DURABLE_TASK_SCHEDULER_CONNECTION_STRING": "Endpoint=http://localhost:8080;Authentication=None"
  }
}
```

In Azure the connection string uses `Authentication=ManagedIdentity` with the function app's identity, and the backend extension comes from a separate NuGet package. Check the current Durable Task Scheduler docs for exact package names, setting names and the local emulator image.

```mermaid
flowchart LR
  APP["Buyer app"]
  FD["Azure Front Door"]
  FN["Azure Functions<br/>checkout orchestrator"]
  DTS["Durable Task Scheduler<br/>history and dashboard"]
  CRS["Credit service<br/>Container Apps"]
  INS["Inventory service<br/>Container Apps"]
  PAY["Payments adapter<br/>to PayRail"]
  SB["Service Bus<br/>order-events"]
  AI["Application Insights"]
  APP --> FD --> FN
  FN <--> DTS
  FN -->|"activities"| CRS
  FN -->|"activities"| INS
  FN -->|"activities"| PAY
  FN -.->|"OrderConfirmed via outbox"| SB
  FN -.-> AI
```

**Program.cs: resilience and telemetry for the activity clients.** The activity retry policy covers whole-activity failures. The HTTP client underneath gets its own standard resilience handler for timeouts and transient errors:

```csharp
// Checkout/Program.cs
using Microsoft.Azure.Functions.Worker.Builder;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Hosting;

var builder = FunctionsApplication.CreateBuilder(args);

builder.Services.AddHttpClient<CreditClient>(c => c.BaseAddress = new("https://credit.internal"))
    .AddStandardResilienceHandler();   // timeouts, retries with jitter, circuit breaker (Chapter 9)

builder.Services.AddHttpClient<PayRailClient>(c => c.BaseAddress = new("https://api.payrail.example"))
    .AddStandardResilienceHandler();

// One trace per order, via the correlation ID. Check the current docs for the
// Functions OpenTelemetry and Azure Monitor exporter package names.
builder.Services.AddOpenTelemetry()
    .UseFunctionsWorkerDefaults()
    .UseAzureMonitorExporter();

builder.Build().Run();
```

> **Watch out!** Two retry layers multiply. Five activity attempts times three HTTP attempts is fifteen calls to PayRail per step. Keep the inner layer short (it handles blips) and the outer layer patient (it handles outages). [Chapter 9](#dp-resilience) does the arithmetic.

**Versioning in-flight orchestrations.** An orchestration is replayed from its history. If Thursday's deploy reorders two `await`s, every instance started on Monday replays into the wrong step and fails with a non-determinism error. The rules NexusCommerce adopted:

1. **Never** change the order, type or number of awaited calls in a deployed orchestrator.
2. Breaking changes ship as a **new orchestrator name** (`CheckoutOrchestratorV2`). The starter routes new orders to V2; V1 drains naturally.
3. Activities may change freely, as long as their input and output contracts stay compatible.
4. Newer Durable Functions releases add built-in **orchestration versioning**; check the current docs before building your own scheme.

> **Mini-challenge:** Credit control wants a reminder sent to the controller 24 hours into the approval wait, without ending the wait. How do you change `WaitForApproval`?

<details><summary>Answer</summary>

Race **three** tasks instead of two: the `CreditApproval` event, the expiry timer, and a reminder timer 24 hours in. If the reminder wins, call a `RemindController` activity and then race the remaining two again (don't recreate the event task; keep waiting on the same one). Because this changes the orchestrator's sequence of awaits, ship it as `CheckoutOrchestratorV2` and let V1 instances drain.

</details>

## Pattern: Compensating Transaction

### The core mechanics

The **Compensating Transaction** pattern (it has its own page in Microsoft's Cloud Design Patterns catalogue) is the "undo" half of a saga, treated as a design problem in its own right. Its job: when an eventually consistent operation fails part-way, **reverse the effects of the steps that already completed**, in business terms, even though those steps have already committed and other people may have seen them.

The key word is *effects*. A compensation doesn't restore the old bytes. It issues a new, visible business action that cancels the old one's **meaning**.

**An everyday analogy: a hotel cancellation policy.** You can cancel a room free until 48 hours before. After that, you can still cancel, but you pay one night. The minibar you've already emptied can't be "un-drunk"; you pay for it. Same booking, three different "undos", depending on **what kind of step it was** and **how much time has passed**.

NexusCommerce's steps fall into the same four kinds of undo:

| Kind of undo | NexusCommerce example | What the buyer sees |
|---|---|---|
| **Clean release** | Release a credit hold; release a stock reservation | Nothing, if it's fast |
| **Void within a window** | Void a PayRail authorisation before capture | A pending card line that disappears |
| **Semantic reversal** | Refund a captured payment | Two lines on the statement; the fee isn't returned |
| **Apology or physical reversal** | Correct an email; collect shipped goods with a return | An apology, a courier, a cost |

**The algorithm in plain English:**

1. **As each step succeeds, record how to undo it**: which compensation, for which target, with which idempotency key. Keep this **compensation log** durably, next to the saga's state.
2. **On failure, read the log newest first** and run each compensation. Independent compensations may run in parallel; dependent ones must run in reverse order.
3. **Each compensation chooses its counter-action from the current state**, not from the state you remember. An authorisation that was captured in the meantime needs a refund, not a void.
4. **Retry each compensation stubbornly**, with its own idempotency key, because a compensation that fails half-way will be run again.
5. **Park what can't be compensated** on a queue for humans, with the order, the step, the error and the money involved.
6. **Record the outcome** and tell the people affected, but only about things they could actually see.

The question that decides where each step goes is "how badly can I undo it?":

```mermaid
flowchart TB
  Q1{"Can the step be<br/>fully reversed?"}
  Q2{"Reversible, but with a cost<br/>or a visible trace?"}
  Q3{"Can it be made<br/>retriable instead?"}
  A1["Compensable step<br/>put it early"]
  A2["Make it the pivot<br/>or put it just before"]
  A3["Retriable step<br/>after the pivot"]
  A4["Redesign it<br/>a hold, an authorisation, a draft"]
  Q1 -->|"yes, invisibly"| A1
  Q1 -->|"no"| Q2
  Q2 -->|"yes"| A2
  Q2 -->|"no"| Q3
  Q3 -->|"yes"| A3
  Q3 -->|"no"| A4
```

> **Aha!** The best compensation is one you never need to be clever about. That's why good sagas are full of **holds, reservations, authorisations and drafts**: steps designed so their compensation is a cheap, invisible release. "Reserve, don't commit" is a design principle, not an accident of PayRail's API.

### Pattern boundaries

**When to use it:**

| Trigger | Why compensation fits |
|---|---|
| A multi-step operation where each step **commits independently** | The only way back is forward, with a counter-action |
| Steps that can be **reversed in business terms** (release, void, refund, cancel) | The domain already has the vocabulary |
| Failures that are **rare but expensive** | You pay the design cost once and the failure cost rarely |

**When NOT to use it:**

- **When you can reorder instead.** The cheapest compensation for a confirmation email is to send it after the pivot, so it never needs compensating.
- **When you can hold instead of commit.** Authorise, don't capture; reserve, don't decrement.
- **When an expiry would do the job on its own, but don't trust that alone.** Trisha's 72-hour hold expiry was the *only* compensation that ran. Treat a time-to-live as a **safety net** that alerts when it fires, never as the mechanism.
- **When the step is truly irreversible and can't be moved.** Then it isn't a compensable step. Make it the pivot, or make it retriable.

**Hard boundaries and trade-offs:**

| Limit | What it means |
|---|---|
| **Compensations can fail** | PayRail's void endpoint can be down at the same moment its capture endpoint is |
| **Time windows change the action** | Void before settlement; refund after. The compensation must check which applies |
| **Compensations race with new work** | Trisha's next order can spend credit while the release of the old hold is still in flight |
| **Some effects leak** | An email was read; a supplier started picking; a webhook reached a partner |
| **Compensating a compensation** | Never design one. Compensations must be built to succeed eventually, so they're retriable by definition |

- A compensation is a **business process**. Finance must sign off on what "undo a captured card payment" means, including who absorbs the fee.
- Compensations are where **idempotency** matters most: a half-finished compensation will be rerun, often by a human clicking "retry" on a parked message.

> 🔗 **Deep dive:** The incident where a payment provider's void endpoint was down during compensation, and the parking queue that came out of it, is already told in [Messaging · Ch 8 · Poison messages, DLQs and sagas — The compensation that failed](#messaging-failures/h-the-compensation-that-failed). Reconciliation as the final safety net is in [Services · Ch 5 · Idempotency, retries and sagas — Step 10: reconciliation, the safety net](#services-resilience/h-step-10-reconciliation-the-safety-net).

> **Boundary check:** If you can't write the compensation in one sentence that finance agrees with, the step isn't compensable yet. Redesign the step before you write the code.

### Monolith vs distributed

| Aspect | `ROLLBACK` in one database | A compensating transaction |
|---|---|---|
| **Who does it** | The database engine, from its undo log | Your code, from your compensation log |
| **Visibility** | Invisible: nobody ever saw the change | Visible: the hold existed, the authorisation showed on the card |
| **Timing** | Milliseconds, inside the transaction | Seconds to days, after other transactions committed |
| **Can it fail?** | Practically never | Yes, and you must plan for it |
| **Exactness** | Restores the exact previous bytes | Restores the business meaning, not the bytes |
| **Side effects outside the database** | Not covered at all | Covered, if you designed a counter-action |

### Azure and C# implementation

**The plain-English algorithm for the card compensation:**

1. Ask PayRail for the current state of the authorisation. Never assume.
2. If it's **authorised**, void it.
3. If it's **captured but not settled**, many providers allow a void; PayRail's contract says it does, so void it.
4. If it's **settled**, issue a refund with the idempotency key from the compensation record.
5. If it's already **voided or refunded**, do nothing and succeed. That's idempotency.
6. Anything else throws, so the stubborn retry policy and, eventually, the parking queue take over.

```csharp
// Checkout/Compensations/VoidOrRefundCard.cs
using Microsoft.Azure.Functions.Worker;

namespace NexusCommerce.Checkout.Compensations;

public sealed class VoidOrRefundCard(PayRailClient payRail, ILogger<VoidOrRefundCard> log)
{
    [Function(nameof(CheckoutActivities.VoidOrRefundCard))]
    public async Task Run([ActivityTrigger] CompensationRecord step, FunctionContext fc)
    {
        var ct = fc.CancellationToken;
        var auth = await payRail.GetAuthorisationAsync(step.TargetId, ct);   // 1. current state, not memory

        switch (auth.State)
        {
            case AuthState.Authorised:
            case AuthState.CapturedUnsettled:
                await payRail.VoidAsync(step.TargetId, idempotencyKey: step.IdempotencyKey, ct);      // 2 and 3
                break;

            case AuthState.Settled:
                await payRail.RefundAsync(step.TargetId, auth.CapturedAmount,
                    idempotencyKey: step.IdempotencyKey, reason: step.Reason, ct);                    // 4
                log.LogWarning("Refunded {Amount} on {Auth}: compensation after settlement",
                    auth.CapturedAmount, step.TargetId);
                break;

            case AuthState.Voided or AuthState.Refunded:
                return;                                                                               // 5

            default:
                throw new InvalidOperationException($"Cannot compensate authorisation in state {auth.State}");
        }
    }
}
```

**Parking a failed compensation.** The `ParkCompensation` activity sends the full context to a Service Bus queue that people watch, and an Azure Monitor alert fires on any message in it:

```csharp
// Checkout/Compensations/ParkCompensation.cs
public sealed class ParkCompensation(ServiceBusSender parked)   // queue: compensation-parked
{
    [Function(nameof(CheckoutActivities.ParkCompensation))]
    public Task Run([ActivityTrigger] ParkedCompensation item, FunctionContext fc)
        => parked.SendMessageAsync(new ServiceBusMessage(BinaryData.FromObjectAsJson(item))
        {
            MessageId = item.Step.IdempotencyKey,          // duplicate detection: park once
            Subject = item.Step.Activity,
            ApplicationProperties = { ["orderId"] = item.OrderId.ToString() }
        }, fc.CancellationToken);
}
```

**If you're not on Durable Functions.** A team running its own orchestrator on Container Apps keeps the same information in tables. The shape is worth knowing even if the engine hides it from you:

```mermaid
erDiagram
  SAGA_INSTANCE ||--o{ SAGA_STEP : "records"
  SAGA_STEP ||--o| COMPENSATION : "undone by"
  SAGA_INSTANCE ||--|| ORDER_ROW : "locks"
  SAGA_INSTANCE {
    string SagaId PK
    string OrderId
    string Status
    string CorrelationId
    datetime StartedUtc
    datetime DeadlineUtc
  }
  SAGA_STEP {
    string SagaId FK
    int Sequence
    string Name
    string Kind
    string Outcome
    string IdempotencyKey
  }
  COMPENSATION {
    string SagaId FK
    int StepSequence
    string Activity
    string TargetId
    string Status
    int Attempts
  }
  ORDER_ROW {
    string OrderId PK
    string Status
    binary RowVersion
  }
```

**The safety net, wired to an alarm.** The Credit service keeps its 72-hour hold expiry, but now an expired hold whose saga isn't finished raises an alert, because it means a compensation path failed silently:

```csharp
// Credit/Jobs/ExpireStaleHolds.cs (a Container Apps job on a schedule)
var stale = await db.CreditHolds
    .Where(h => h.Status == HoldStatus.Active && h.PlacedUtc < clock.GetUtcNow().AddHours(-72))
    .ToListAsync(ct);

foreach (var hold in stale)
{
    hold.Expire(clock.GetUtcNow());
    // An expiry is a symptom. The saga should have released this hold long ago.
    log.LogError("Hold {HoldId} for order {OrderId} expired by the safety net", hold.Id, hold.OrderId);
}
await db.SaveChangesAsync(ct);
```

## Pattern: Transaction types and isolation countermeasures

### The core mechanics

This section is the toolkit that turns "a saga" into "a saga you can defend in a design review". It has two halves: **classifying each step**, and **buying back isolation**. Both come from Chris Richardson's *Microservices Patterns*, which in turn draws the countermeasures from earlier database research by Lars Frank and Torben Zahle.

**Half one: three kinds of step.**

| Type | Definition | The test |
|---|---|---|
| **Compensable** | Can be undone by a compensating transaction | "Is there a counter-action finance agrees with?" |
| **Pivot** | The go/no-go point. If it succeeds, the saga runs to completion | "After this, would undoing be worse than finishing?" |
| **Retriable** | Comes after the pivot and is guaranteed to succeed if retried | "Do we own it, is it idempotent, and can nothing outside us refuse it?" |

The shape of every well-formed saga is the same: **compensable steps, then exactly one pivot, then retriable steps.**

```mermaid
flowchart LR
  subgraph COMP["Compensable · can go back"]
    direction TB
    C1["Lock order"]
    C2["Reserve credit"]
    C3["Reserve stock"]
    C4["Authorise card"]
    C1 --> C2 --> C3 --> C4
  end
  PIV["Pivot<br/>capture card"]
  subgraph RETR["Retriable · only forward"]
    direction TB
    R1["Convert credit hold"]
    R2["Commit stock"]
    R3["Confirm order"]
    R1 --> R2 --> R3
  end
  COMP --> PIV --> RETR
```

> 🔗 **Deep dive:** The basic three-type table is already introduced in [Messaging · Ch 8 · Poison messages, DLQs and sagas — Sagas: when one business action spans many services](#messaging-failures/h-sagas-when-one-business-action-spans-many-services). What follows is how to *choose* the classification and what to do about isolation.

Three insights that the basic table doesn't spell out:

- **Step type is a design decision, not a property of the service.** Capturing a card *can* be compensated with a refund. NexusCommerce **chooses** to treat it as the pivot because a refund costs a fee and a phone call.
- **Retriable is a promise you engineer.** "Convert the credit hold" is retriable because the hold already exists and Credit can't refuse its own hold. "Book a ShipWise lorry" is not, because ShipWise can say no. It belongs after the saga, in its own process.
- **Put the pivot as late as possible.** Trisha's crisis was a pivot (capture) placed *second*, before the step most likely to fail (stock). Every step before the pivot is cheap to fail; every step after it is expensive to fail.

**Half two: the missing I.** Because each step commits on its own, other transactions can see a saga's intermediate state. Database people call the resulting problems **anomalies**. NexusCommerce has met all three:

| Anomaly | Meaning | NexusCommerce example |
|---|---|---|
| **Lost update** | One saga overwrites another's change without reading it | A cancellation compensation sets stock to "40" from a stale read, wiping out a concurrent reservation |
| **Dirty read** | A transaction reads a change a saga later compensates | Trisha's next order is rejected because it read the £196,350 hold that was about to be released |
| **Fuzzy (non-repeatable) read** | Two reads in one saga see different values because another saga wrote in between | The saga checks available credit, another saga places a hold, and the final conversion sees a different number |

Here's the dirty read that blocked Trisha's stores, in time order:

```mermaid
sequenceDiagram
  participant S1 as Saga for NX-40217
  participant CR as Credit
  participant S2 as Saga for NX-40233
  S1->>CR: Place hold 196,350
  CR-->>S1: held, available credit now 0
  S2->>CR: Place hold 8,900 for a store restock
  CR-->>S2: rejected, limit exceeded
  Note over S2: Read a hold that was about to vanish
  S1->>CR: Release hold 196,350
  CR-->>S1: released, available credit 196,350
  Note over S2: The rejection was based on a dirty read
```

**The countermeasures**, each with its NexusCommerce use:

| Countermeasure | Idea | NexusCommerce use |
|---|---|---|
| **Semantic lock** | A compensable step sets a flag (a `PENDING` state) that other operations respect | Orders in `PendingCheckout` can't be amended or cancelled; the API answers "try again shortly" |
| **Commutative updates** | Design updates so their order doesn't matter | Credit holds are `+amount` and `-amount`, never "set available to X" |
| **Pessimistic view** | Reorder the saga's steps to reduce the business risk of a dirty read | In the *cancel order* saga, credit is released **last**, so nothing spends credit the cancellation might still need |
| **Reread value** | Before updating, reread the record and abort if it changed (optimistic locking) | Order amendment rereads the order's row version before its final write |
| **Version file** | Record operations as they arrive so out-of-order ones can be reordered | A `ReleaseHold` that arrives before its `PlaceHold` leaves a tombstone, so the late `PlaceHold` is refused |
| **By value** | Choose the coordination mechanism per request by business risk | Orders above a buyer's threshold go through human approval; small ones run straight through |

> **Aha!** That last row explains a design choice from the orchestration section. The credit-control approval step isn't only a business rule. It's the **by value** countermeasure: high-risk orders get a slower, safer path, so the fast path can stay fast.

The semantic lock shows up as states in the order's lifecycle. Anything inside the locked region refuses amendments:

```mermaid
stateDiagram-v2
  state "Draft" as Draft
  state "PendingCheckout, locked" as Pending
  state "AwaitingApproval, locked" as Awaiting
  state "Compensating, locked" as Comp
  state "Confirmed" as Confirmed
  state "Rejected" as Rejected
  state "Amending" as Amending
  [*] --> Draft
  Draft --> Pending: checkout starts
  Pending --> Awaiting: above approval threshold
  Pending --> Confirmed: pivot succeeded
  Awaiting --> Confirmed: approved and captured
  Pending --> Comp: a step failed
  Awaiting --> Comp: rejected or expired
  Comp --> Rejected: compensations done
  Confirmed --> Amending: buyer edits lines
  Amending --> Confirmed: reread version matched
  Rejected --> [*]
  Confirmed --> [*]
```

Which countermeasure is worth its cost depends on how much protection you need and how much effort you can afford:

```mermaid
quadrantChart
  title Saga countermeasures, effort vs protection
  x-axis Low implementation effort --> High implementation effort
  y-axis Low protection --> High protection
  quadrant-1 Use for money paths
  quadrant-2 Use everywhere
  quadrant-3 Use when cheap
  quadrant-4 Rarely worth it
  Semantic lock: [0.3, 0.82]
  Commutative updates: [0.35, 0.7]
  Reread value: [0.25, 0.55]
  Pessimistic view: [0.2, 0.4]
  Version file: [0.7, 0.62]
  By value: [0.75, 0.88]
```

### Pattern boundaries

**When to use each:**

| Use | When |
|---|---|
| **Semantic lock** | Always, on the aggregate the saga is "about" (the order). It's the cheapest isolation you can buy |
| **Commutative updates** | Counters and balances touched by many sagas: credit, stock, quotas |
| **Pessimistic view** | When one step *frees* a resource others want; free it last |
| **Reread value** | Long user-driven edits (amendments) that run alongside sagas |
| **Version file** | Choreographed flows where messages can overtake each other |
| **By value** | When risk varies a lot between requests (a £900 order vs a £900,000 one) |

**When NOT to use them:**

- **Semantic locks everywhere.** Lock only the saga's main aggregate. Lock five things and buyers see "pending" on half their screens, and you've reinvented distributed deadlock with worse error messages.
- **Locks without timeouts.** A `PENDING` state with no deadline is a permanent lock waiting for a bug. Every lock needs an owner (the saga) and an expiry path.
- **Version files for orchestrated steps.** An orchestrator sends steps in order; a version file solves a problem you don't have.

**Hard boundaries and trade-offs:**

- These are **application-level** promises. The database won't enforce them. Every new endpoint that touches an order must respect the lock, which is why NexusCommerce puts the check *in the aggregate*, not in each controller.
- Countermeasures **reduce** anomalies; they don't remove them. If a rule must hold at every instant, keep it inside one transaction.
- **Testing** them means testing concurrency: two sagas, interleaved on purpose. Unit tests on one saga at a time won't find a dirty read.

> **Boundary check:** If you find yourself adding a third countermeasure to the same saga, ask whether those services should be one service.

### Monolith vs distributed

| Need | In one database | Across a saga |
|---|---|---|
| Don't let others see half-done work | Isolation level (read committed and up) | **Semantic lock** |
| Don't lose concurrent updates | Row locks, `UPDATE … SET x = x + 1` | **Commutative updates** |
| Detect that something changed underneath you | Optimistic concurrency token | **Reread value** |
| Survive out-of-order requests | Not needed: one ordered log | **Version file** |
| Serialise the risky cases | `SERIALIZABLE`, for a price | **By value**: route them through a slower, safer path |

> 🔗 **Deep dive:** Why database isolation levels are a different thing from distributed consistency models is covered in [System Design · Ch 7 · CAP, PACELC and consistency models — Isolation levels are not consistency models](#sd-consistency/h-isolation-levels-are-not-consistency-models).

### Azure and C# implementation

**1. The semantic lock lives in the aggregate.** The order refuses amendments while a saga holds it. C# 14's extension members give the status a readable property without cluttering the enum:

```csharp
// Orders/Domain/OrderStatus.cs
namespace NexusCommerce.Orders.Domain;

public enum OrderStatus { Draft, PendingCheckout, AwaitingApproval, Compensating, Confirmed, Amending, Rejected }

public static class OrderStatusRules
{
    extension(OrderStatus status)   // C# 14 extension members
    {
        public bool IsLockedBySaga =>
            status is OrderStatus.PendingCheckout or OrderStatus.AwaitingApproval or OrderStatus.Compensating;
    }
}
```

```csharp
// Orders/Domain/Order.cs (the relevant part)
public sealed class Order
{
    public Guid Id { get; private set; }
    public OrderStatus Status { get; private set; }
    public byte[] RowVersion { get; private set; } = [];   // EF Core concurrency token: "reread value"

    public Result BeginCheckout(Guid sagaId)
    {
        if (Status != OrderStatus.Draft) return Result.Fail($"Order is {Status}");
        Status = OrderStatus.PendingCheckout;
        Raise(new CheckoutStarted(Id, sagaId));
        return Result.Ok();
    }

    public Result AmendLines(IReadOnlyList<OrderLineChange> changes)
    {
        if (Status.IsLockedBySaga) return Result.Locked("Checkout in progress");   // semantic lock
        // ... apply changes, re-price, raise OrderAmended
        return Result.Ok();
    }
}
```

```csharp
// Orders/Api/AmendOrderEndpoint.cs
app.MapPatch("/orders/{id:guid}/lines", async (Guid id, AmendLinesRequest body, OrdersDbContext db, CancellationToken ct) =>
{
    var order = await db.Orders.FindAsync([id], ct);
    if (order is null) return Results.NotFound();

    db.Entry(order).Property(o => o.RowVersion).OriginalValue = body.ExpectedVersion;   // reread value
    var result = order.AmendLines(body.Changes);
    if (result.IsLocked)
        return Results.Problem(statusCode: 409, title: "Order is being checked out",
            extensions: new Dictionary<string, object?> { ["retryAfterSeconds"] = 5 });

    try { await db.SaveChangesAsync(ct); }
    catch (DbUpdateConcurrencyException) { return Results.Conflict("Order changed. Reload and try again."); }
    return Results.NoContent();
});
```

In EF Core, configure `RowVersion` with `.IsRowVersion()` so Azure SQL maintains it; check the current EF Core docs for the mapping details.

**2. Commutative credit updates and a version file, in one place.** Available credit is never *set*; holds are *added* and *removed* with a conditional update, so two sagas can't overwrite each other. The hold row's status doubles as the version file:

```sql
-- Credit/Sql/PlaceHold.sql
SET XACT_ABORT ON;   -- any error rolls the whole transaction back
BEGIN TRANSACTION;

-- Version file: look at what we already know about this hold, and lock that key.
DECLARE @Existing varchar(30) =
    (SELECT Status FROM CreditHolds WITH (UPDLOCK, HOLDLOCK) WHERE HoldKey = @HoldKey);

IF @Existing = 'ReleasedBeforePlaced'   -- the release overtook us: refuse the late hold
BEGIN ROLLBACK; SELECT 'Refused' AS Outcome; RETURN; END

IF @Existing IS NOT NULL                -- a repeat of a hold we already placed
BEGIN ROLLBACK; SELECT 'AlreadyHeld' AS Outcome; RETURN; END

-- Commutative: Reserved goes up by @Amount. The check and the change are one statement.
UPDATE CreditAccounts
   SET Reserved = Reserved + @Amount
 WHERE BuyerId = @BuyerId
   AND CreditLimit - Balance - Reserved >= @Amount;

IF @@ROWCOUNT = 0
BEGIN ROLLBACK; SELECT 'LimitExceeded' AS Outcome; RETURN; END

INSERT INTO CreditHolds (HoldKey, BuyerId, OrderId, Amount, Status, PlacedUtc)
VALUES (@HoldKey, @BuyerId, @OrderId, @Amount, 'Active', SYSUTCDATETIME());

COMMIT;
SELECT 'Held' AS Outcome;
```

```sql
-- Credit/Sql/ReleaseHold.sql
SET XACT_ABORT ON;
BEGIN TRANSACTION;

DECLARE @Existing varchar(30) =
    (SELECT Status FROM CreditHolds WITH (UPDLOCK, HOLDLOCK) WHERE HoldKey = @HoldKey);

IF @Existing = 'Active'
BEGIN
    UPDATE CreditHolds SET Status = 'Released', ReleasedUtc = SYSUTCDATETIME() WHERE HoldKey = @HoldKey;
    UPDATE CreditAccounts SET Reserved = Reserved - @Amount WHERE BuyerId = @BuyerId;   -- commutative
END
ELSE IF @Existing IS NULL
    -- Version file: we're early. Leave a tombstone so the late PlaceHold is refused.
    INSERT INTO CreditHolds (HoldKey, BuyerId, Amount, Status, PlacedUtc)
    VALUES (@HoldKey, @BuyerId, @Amount, 'ReleasedBeforePlaced', SYSUTCDATETIME());
-- Already released, or already a tombstone: nothing to do. That's idempotency.

COMMIT;
```

`HoldKey` also has a unique index as a backstop. In the participant handler earlier in this chapter, the aggregate method `TryPlaceHold` expressed the rule; once Credit was handling hundreds of concurrent sagas, the team moved the write itself into these two statements so that no saga ever does a read-modify-write on a shared balance.

> 🔗 **Deep dive:** The "check and change in one conditional statement" technique is already covered in [System Design · Ch 7 · CAP, PACELC and consistency models — Drop stock: a strongly consistent conditional decrement in Azure SQL](#sd-consistency/h-drop-stock-a-strongly-consistent-conditional-decrement-in-azure-sql), and optimistic concurrency in [System Design · Ch 7 · CAP, PACELC and consistency models — Optimistic concurrency with ETags: no lost updates](#sd-consistency/h-optimistic-concurrency-with-etags-no-lost-updates).

**3. By value, as configuration.** The approval threshold isn't hard-coded in the orchestrator. Credit decides it per buyer, and the checkout request carries the answer:

```csharp
// Orders/Application/BuildCheckoutRequest.cs
var policy = await creditPolicy.GetAsync(order.BuyerId, ct);   // owned by Credit, cached briefly
var request = new CheckoutRequest(
    order.Id, order.BuyerId, correlationId,
    OnAccountAmount: Math.Min(order.Total, policy.AvailableCredit),
    CardAmount: Math.Max(0, order.Total - policy.AvailableCredit),
    NeedsCreditApproval: order.Total > policy.AutoApproveLimit);   // "by value"
```

> **Try this yourself:** Write an integration test that starts two checkout sagas for the same buyer 50 ms apart, where the first will fail at stock. Assert that the second saga's credit check gives the right answer **after** the first compensates. Then remove the commutative update and watch the test fail.

## How these patterns combine

No single pattern from this chapter works alone. Here's how NexusCommerce's checkout fits together after the redesign, with patterns from earlier and later chapters plugged in:

```mermaid
flowchart TB
  subgraph CORE["Orchestrated core · money and stock"]
    direction LR
    ORCH["Azure Functions<br/>checkout orchestrator"]
    COMPO["Compensation<br/>orchestration"]
    ORCH -.->|"on failure"| COMPO
  end
  subgraph PART["Participants · local transactions"]
    direction LR
    ORD["Orders<br/>semantic lock"]
    CRD["Credit<br/>commutative holds"]
    INV["Inventory<br/>reservations"]
    PAY["Payments<br/>anti-corruption to PayRail"]
  end
  subgraph EDGE["Choreographed edge · retriable facts"]
    direction LR
    SB["Service Bus<br/>order-events"]
    NOTI["Notifications"]
    INVC["Invoicing<br/>to LedgerPro"]
    TRACK["Order tracking<br/>read model"]
  end
  CORE --> PART
  ORD -->|"outbox"| SB
  SB --> NOTI
  SB --> INVC
  SB --> TRACK
```

| Combination | How they compose |
|---|---|
| **Saga + modular monolith** ([Chapter 2](#dp-modular-monolith-ddd)) | Each saga step is one aggregate's local transaction. Aggregate boundaries decide where the saga's steps fall |
| **Orchestration + choreography** | Orchestrate the steps that need compensation; publish facts after the pivot for everyone else |
| **Saga + outbox and inbox** | Every step's "save and tell" is one local write; every receive is deduplicated |
| **Saga + CQRS** ([Chapter 4](#dp-cqrs-event-sourcing)) | The "where is my order?" screen reads a read model built from saga events, not the orchestrator's history |
| **Saga + anti-corruption layer** ([Chapter 6](#dp-strangler-acl)) | The Payments adapter translates PayRail's states (authorised, captured, settled) into the saga's language, so the compensation logic isn't polluted by PayRail's codes |
| **Saga + resilience** ([Chapter 9](#dp-resilience)) | Timeouts and circuit breakers on each participant call, so a slow PayRail fails a step instead of freezing the orchestrator's workers |
| **Saga + async request-reply** ([Chapter 10](#dp-claim-check-async)) | The buyer gets 202 and a status URL instead of a spinner tied to the whole saga |

Where does each coordination style sit? This is the chart NexusCommerce now uses in design reviews:

```mermaid
quadrantChart
  title Coordination choice by participants and failure complexity
  x-axis Few participants --> Many participants
  y-axis Simple failure paths --> Complex failure paths
  quadrant-1 Orchestrate
  quadrant-2 Orchestrate or merge the services
  quadrant-3 One local transaction or choreography
  quadrant-4 Choreograph the fan-out
  Checkout: [0.7, 0.9]
  Cancel order: [0.45, 0.65]
  Order confirmed fan-out: [0.8, 0.15]
  Supplier price update: [0.3, 0.2]
  Credit limit change: [0.15, 0.55]
  Modular monolith checkout: [0.2, 0.3]
```

> **Aha!** "Credit limit change" sits high on failure complexity but low on participants. That's the signature of something that should be **one transaction in one service**, not a saga. [Chapter 4](#dp-cqrs-event-sourcing) gives it an event-sourced ledger instead.

## Production guardrails

- [ ] Every saga has a written step table: step, owner, type (compensable, pivot, retriable), compensation, and what the buyer sees.
- [ ] Exactly one pivot, placed after every step likely to fail.
- [ ] Every step and compensation takes an idempotency key derived from the saga instance and the step name.
- [ ] Business rejections are results; only technical failures throw and get retried.
- [ ] The saga's main aggregate carries a semantic lock, enforced in the aggregate, with a deadline.
- [ ] Shared balances (credit, stock) use commutative, conditional updates, never "set to X".
- [ ] Compensations check current state before acting (void vs refund).
- [ ] Failed compensations land on a parked queue with an alert; nobody learns about them from a buyer.
- [ ] Time-to-live expiries exist as safety nets and **alert** when they fire.
- [ ] Instance IDs come from the business key, so a duplicate start can't fork a second saga.
- [ ] Orchestrator code is deterministic and versioned; breaking changes ship as a new orchestrator name.
- [ ] Retry layers are budgeted: short inner HTTP retries, patient outer activity retries.
- [ ] Choreographed flows have an architecture test for cycles and chain depth.
- [ ] Every message carries correlation and causation IDs; one query finds a whole saga in Application Insights.
- [ ] A stuck-saga alert fires when an instance sits in one state past its expected duration.
- [ ] A daily reconciliation compares PayRail captures, credit holds and confirmed orders.

## War stories

> **Production war story: the deploy that rewrote history.** In year 2, a pull request moved `ReserveStock` before `ReserveCredit` "because stock fails more often". Good idea, wrong delivery: it changed the order of awaits in the deployed orchestrator. 1,140 in-flight checkouts, most of them waiting for credit control, replayed into the new code, found history that didn't match, and failed with non-determinism errors. **Charu** spent the night working out which ones had captured cards. The fix was the rule now in the guardrails: breaking changes ship as `CheckoutOrchestratorV2`, and V1 drains on its own.

> **Production war story: the release that arrived before the hold.** The *cancel order* flow was still choreographed in year 1. Under load, Service Bus delivered `ReleaseHold` to one Credit replica a few milliseconds before `PlaceHold` reached another (they'd been published by different handlers). The release found nothing to release and did nothing; the hold then arrived and sat there for 72 hours. Two weeks of investigation ended with the tombstone row (the version file countermeasure) and with cancellation moving into the orchestrator.

> **Production war story: the apology nobody needed.** The first compensation orchestration sent a "We're sorry, your order couldn't be completed" email for **every** compensated checkout, including ones the buyer had abandoned at the card step seconds earlier. 9,000 buyers got apologies for orders they never thought they'd placed, and Lavanya's inbox filled with "what order?". The lesson: compensate only what the buyer could see. NexusCommerce now sends the email only if the saga had reached `AwaitingApproval` or beyond, which is the point where the buyer was told "we're processing your order".

## Interview corner

**What did the 1987 *Sagas* paper propose, and why does it matter for microservices?**
Split a long-lived transaction into a sequence of short ones, each with a compensating transaction, and guarantee either all of them run or a prefix runs followed by its compensations in reverse. It was for one database, to avoid long locks; microservices reuse it because there's no shared database at all. More foundations in the [junior and mid-level interview bank](#dp-interview-junior).

**Choreography or orchestration for a five-service checkout with a human approval step?**
Orchestration. Five participants, money, a deadline and a branch all need one owner and one readable definition. Choreograph only the retriable fan-out after the pivot. The follow-ups (versioning in-flight instances, god-orchestrator risk) are in the [senior interview bank](#dp-interview-senior), and the classic version is [Services · Senior Q27](#services-interview-senior/h-q27-saga-choreography-vs-orchestration-and-how-does-compensation-work).

**What is a pivot transaction, and where do you put it?**
The go/no-go step: once it succeeds, the saga must complete. Put it after every step that's likely to fail, so failures stay cheap. For card payments, authorise early and capture as the pivot.

**Sagas aren't isolated. Name two anomalies and how you'd counter them.**
A dirty read (reading a credit hold that's later released) and a lost update (a compensation overwriting a concurrent change). Counter them with a semantic lock on the order, commutative updates on balances, and rereading a version before final writes. See the [senior interview bank](#dp-interview-senior).

**When is a saga the wrong answer?**
When the data lives in one database (use a local transaction), when a rule must hold at every instant (keep it in one aggregate), or when two services always change together (move the boundary). The architecture-review version is in the [principal interview bank](#dp-interview-principal), and a full "exactly once across services" design is [System Design · Tier 3 Q50](#sd-interview-tier3/h-q50-design-workflows-across-services-that-behave-exactly-once-for-example-a-drop-purchase-reserve-stock-charge-create-order-notify-even-though-networks-retry-and-messages-duplicate).

## Key takeaways

- A saga is a chain of local transactions with compensations: **ACD without the I**. Everything else in this chapter buys back some isolation or some safety.
- **Classify every step**: compensable, then one pivot, then retriable. Put the pivot as late as possible. Trisha's crisis was a pivot placed second.
- **Choreography** is for short, linear flows and fan-out of facts. Past three or four participants, or the first time money or a deadline appears, **orchestrate**.
- The orchestrator owns **sequence**; participants own **rules**. An orchestrator that makes credit decisions is a god service.
- **Compensations are business actions** chosen from current state (void or refund), retried stubbornly, parked when stuck, and agreed with finance.
- **Reserve, don't commit.** Holds, authorisations and drafts make compensation cheap and invisible.
- Counter the missing isolation with **semantic locks, commutative updates, reread value, version files, pessimistic ordering and by-value routing**.
- Make choreography safe with an **architecture test for cycles**, and make orchestration safe with **versioned, deterministic orchestrators** on a durable backend like the Durable Task Scheduler.
- If the data is in one database, **a saga is overkill**. Use the transaction you already have.

## Sources

- Hector Garcia-Molina and Kenneth Salem, "Sagas", *Proceedings of the ACM SIGMOD International Conference on Management of Data*, 1987.
- Chris Richardson, *Microservices Patterns* (Manning, 2018), chapter 4 on sagas, transaction types and countermeasures; and the Saga pattern page: https://microservices.io/patterns/data/saga.html
- Lars Frank and Torben U. Zahle, "Semantic ACID properties in multidatabases using remote procedure calls and update propagations", *Software: Practice and Experience*, 1998 (the origin of several countermeasures).
- Microsoft Azure Architecture Center, Cloud Design Patterns: https://learn.microsoft.com/azure/architecture/patterns/
- Microsoft Azure Architecture Center, Saga pattern: https://learn.microsoft.com/azure/architecture/patterns/saga
- Microsoft Azure Architecture Center, Compensating Transaction pattern: https://learn.microsoft.com/azure/architecture/patterns/compensating-transaction
- Microsoft Azure Architecture Center, Choreography pattern: https://learn.microsoft.com/azure/architecture/patterns/choreography
- Microsoft Learn, Durable Functions overview (isolated worker): https://learn.microsoft.com/azure/azure-functions/durable/
- Microsoft Learn, Durable Task Scheduler: https://learn.microsoft.com/azure/azure-functions/durable/durable-task-scheduler/durable-task-scheduler
- Microsoft Learn, Azure Service Bus topics, subscriptions and filters: https://learn.microsoft.com/azure/service-bus-messaging/topic-filters
- Pat Helland, "Life beyond Distributed Transactions: an Apostate's Opinion", CIDR 2007.
- Bernd Rücker, *Practical Process Automation* (O'Reilly, 2021), on orchestration vs choreography.
- Martin Fowler, "What do you mean by 'Event-Driven'?" (2017): https://martinfowler.com/articles/201701-event-driven.html
