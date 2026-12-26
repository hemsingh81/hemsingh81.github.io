---
title: Chapter 3 · The saga pattern: choreography vs orchestration
track: Design Patterns
date: 2026-12-02
summary: NexusCommerce's checkout failed half-way across Orders, Credit, Payments and Inventory. The team then learned to design sagas on purpose, with undo steps, a late point of no return, isolation protections, and a Durable Functions orchestrator instead of a chain of seven event handlers.
---

It's Monday, 08:47 and 16 seconds. The money is taken, the paint isn't reserved, and the order says "Processing". Nobody in the company knows it yet. This chapter is about that moment. Afterwards, you can design an action that runs through several services, and it always comes to an end: finished, or cleanly cancelled.

## Learning objectives

After reading this page, you'll be able to:

- Explain a saga and its compensations
- Order saga steps around the pivot transaction
- Choose between choreography and orchestration
- Design compensations as real business actions
- Protect against problems caused by missing isolation

## In short

A **saga** replaces one big database transaction with a chain of small local ones. Each step has a **compensation**, a business action that cancels it. You can run the chain in two ways:

- **Choreography**: services react to each other's events.
- **Orchestration**: one coordinator (controller) tells each service what to do.

This chapter is about the choices that basic tutorials leave out:

- where to put the **pivot** (the point of no return);
- how to live without **isolation** (others can see half-finished work);
- when choreography turns into a tangle;
- when a saga is the wrong tool.

## Words you need

| Word | Simple meaning |
|---|---|
| Saga | One business action done as several small transactions in a row |
| Local transaction | A transaction inside one service's own database |
| Compensation | A new action that cancels the effect of an earlier step |
| Pivot | The go or no-go step; after it, the saga must finish |
| Orchestrator | One controller that tells each service what to do next |
| Choreography | Services react to each other's events, with no controller |
| Isolation | Others cannot see work that is not finished |
| Idempotent | Safe to repeat: doing it twice gives the same result as once |
| Authorise | The bank holds money on a card but does not take it yet |
| Capture | Actually taking the held money |
| Void | Cancelling a hold before the money is taken |
| Credit hold | Part of a buyer's credit limit that is set aside for an order |
| Event | A message that says something happened |
| Correlation ID | One ID that follows a request across services |

> **Related tracks:** [Finance Domain: Ch 1 · How money actually moves: payment rails, clearing and settlement](#fin-payments). Also see [Finance Domain: Ch 9 · Pre-trade risk, post-trade settlement and market protections](#fin-risk-settlement).

## The architectural crisis

One order, four services, four seconds. Watch the card payment and the credit hold, and ask yourself who looks after the whole order.

### Monday 08:47, year 1: the spring restock

It is a Monday in month 11. **Mary**, buying manager for a national hardware-store chain with 140 stores, sends the order that her team built over a week. It is **NX-40217**: 186 lines from 23 suppliers, £214,800.

It is the spring painting season. A large part of the order is outdoor primer and wall paint from **Geeta**'s small paint company.

**Divya**, head of product, set NexusCommerce's payment rule:

- An order first uses the buyer's **trade credit** (pay later), up to the available limit.
- Anything above the limit is charged to the company card on file, through **PayRail**.

Mary has £196,350 of available credit, so £18,450 goes on the card.

Since month 9, checkout has not been one transaction. **Amit**'s team carefully moved Orders, Credit, Payments and Inventory out of the modular monolith from [Chapter 2](#dp-modular-monolith-ddd). Each service owns its own database.

To keep them "loosely coupled" (not tightly tied), the team agreed on one simple rule: **nobody calls anybody; everyone reacts to events.** Each team owns its own handler. Nobody owns the whole flow.

This is what happened in the next four seconds:

| Time | Handler | What it did |
|---|---|---|
| 08:47:12.104 | Orders API | Saved NX-40217 as `Processing`, published `OrderPlaced` |
| 08:47:12.380 | Credit · `OnOrderPlaced` | Placed a £196,350 hold, published `CreditReserved` |
| 08:47:12.512 | Pricing · `OnOrderPlaced` | Re-checked contract prices, found nothing to change |
| 08:47:13.020 | Payments · `OnCreditReserved` | **Captured** £18,450 on PayRail, published `PaymentCaptured` |
| 08:47:13.611 | Inventory · `OnPaymentCaptured` | Tried to reserve stock for 186 lines |
| 08:47:16.240 | Inventory | Three lines of Geeta's 20-litre exterior primer were short: another buyer had taken the last 60 tins at 08:46. Published `StockReservationFailed` |
| 08:47:16.241 | (nobody) | — |

### 08:47:16: the event nobody was listening for

`StockReservationFailed` went to the `order-events` topic. The topic had six subscriptions. None of them asked for that type of event.

- **Credit** released holds only on `OrderCancelled`.
- **Payments** refunded only on `OrderCancelled`.
- **Orders** set an order to `Failed` only on `PaymentFailed`.
- Nobody published `OrderCancelled`, because nobody had decided that a stock failure **was** a cancellation.

And no alarm rang. Every message had arrived, so for the monitoring it was a good morning.

So NX-40217 stayed in `Processing`. The card was **captured** (money taken), not only authorised. The £196,350 credit hold also stayed. A safety-net job added in month 9 removed it only after **72 hours**.

### Tuesday 10:30: the call

Mary phoned **Divya** directly.

"Your system charged our card £18,450 yesterday morning. The order still says Processing. And this morning my store managers cannot place a single restock order, because your platform says our credit line is full. What is happening?"

Divya muted the call and turned to the room. "A credit hold is not a charge. But for a wholesale buyer it is worse than a charge. It is like **oxygen**. Her 140 stores cannot buy anything until it is released."

### Tuesday to Wednesday: the hunt through seven handlers

**Amit** investigated. He had **Application Insights**. But two of the seven handlers did not pass on the correlation ID, so the trace broke in the middle. He rebuilt the story from the times in the logs of four services. It took him **11 hours**.

He found more than Mary's order:

- **41 orders** were stuck in the same way that month. **£2.3 million** of buyer credit was held for orders that would never be sent.
- **9 card captures** had to be refunded. **Seema**, the CFO, pointed out that PayRail does not give back its processing fee on a refund. "So every one of these costs us twice: the fee, and the phone call."
- One order from month 10 had created **1,412 events** in six minutes. It was a loop:
  - Pricing had started to listen to `CreditReserved` (to give an early-payment discount).
  - That published `OrderRepriced`.
  - Credit listened to it (to change the size of the hold) and published `CreditReserved` again.

  A guard against repeats in Payments stopped it from charging the card 700 times. That was luck, not design.

**Kiran**, the SRE lead, summed it up at Wednesday's stand-up (short daily meeting). "I can prove that every message was delivered. I cannot tell you what checkout **is**."

**Rohan** had joined during the modular-monolith work. He asked the question that everyone had avoided. "Sorry if this is basic. Which service decides that an order has **failed**?"

Nobody answered, because the answer was "none of them".

### Wednesday's whiteboard

You drew the flow of events on the whiteboard. Here it is, with the loop:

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

**Vikram**, the CTO, looked at it for a long time. "I am not approving a rewrite of checkout. But by Friday I want one sentence on this board: **who owns checkout?**"

The whiteboard showed three design mistakes. They match the three big ideas of this chapter:

1. **The money moved first.** The hardest step to undo (capturing a card) ran **before** the step most likely to fail (reserving stock). This is a problem of where the pivot is.
2. **Nobody owned failure.** Undo steps existed only for an event that nobody sent. This is a coordination problem: choreography without a map.
3. **Other orders saw half-finished work.** Mary's next orders were rejected because they saw a credit hold that should not still exist. This is an isolation problem.

The rest of this chapter looks at each one.

```mermaid
journey
  title Mary's week with order NX-40217
  section Monday
    Submits the spring restock: 5: Mary
    Card charged, order says Processing: 2: Mary
  section Tuesday
    Store managers blocked by a full credit line: 1: Mary
    Phones Divya: 1: Mary, Divya
  section Wednesday
    Amit finds the missing listener: 2: Amit
    Refund issued, apology sent: 3: Divya
  section Thursday
    Credit hold finally expires: 2: Mary
```

## Pattern: Saga

A **saga** is a chain of local transactions, one in each service. If a step fails early, you run actions that cancel the finished steps. You need it because no single database can lock them all.

> [!IMPORTANT]
> A saga is not isolated. Other actions can see and use half-done states, so you must plan for that.

### The core mechanics

**The 1987 idea.** In 1987, Hector Garcia-Molina and Kenneth Salem wrote a short paper called *Sagas*. Their problem was not microservices, which did not exist yet. It was **long transactions** inside one database. A transaction that runs for hours keeps its locks for hours and blocks everyone else.

Their idea was simple and bold:

- Split the long transaction into a list of smaller transactions, **T1, T2, … Tn**. Each one commits on its own and releases its locks.
- For each one, write a **compensating transaction**, **C1, C2, …**, that cancels its effect in business terms.
- Promise one of two results. Either **T1 … Tn** all run. Or **T1 … Tj** run, followed by **Cj … C1**. Nothing in between remains.

Thirty years later, microservices found the idea again, for a different reason. The problem is not that locks last too long. The problem is that **there is no shared database to lock at all**.

> 🔗 **Deep dive:** For the basics, see [Services · Ch 5 · Idempotency, retries and sagas — Transactions: from ACID to sagas](#services-resilience/h-transactions-from-acid-to-sagas) and [Services · Ch 5 · Idempotency, retries and sagas — The Saga pattern](#services-resilience/h-the-saga-pattern). They explain why two-phase commit is not used across services, and what a compensation is. This chapter expects you to know them. It goes into design choices and limits.

**An everyday comparison: planning a trade conference.** You do these things:

- book the venue (the deposit is returned if you cancel a month before);
- book the food company (you can cancel until a week before);
- print 2,000 name badges (you cannot unprint them);
- email the people coming (you cannot unsend the email).

No sensible organiser prints the badges first. You do the cheap things that can be undone first. You do the things that cannot be undone only after all the others have worked.

If the venue is lost, you cancel the food. You do not travel back in time. You take a **new action** that cancels the effect of the old one.

That is a saga: **a business transaction made of steps that can be undone, then one point of no return, then steps that cannot fail for good.**

**The steps in plain English:**

1. **List the steps.** Each step is a local transaction inside one service's own database.
2. **Write a compensation for each step** that can be undone: the business action that cancels its effect.
3. **Order the steps** so that cheap steps that can be undone come first. The point of no return (the **pivot**) comes as late as possible.
4. **Run one step at a time.** Each one commits locally and saves the progress safely. Then a crash does not lose the saga's place.
5. **If a step fails before the pivot**, run the compensations for the finished steps in **reverse order**. This is called *backward recovery*.
6. **After the pivot, never go back.** Retry until the other steps succeed. This is called *forward recovery*.
7. **Make every step and every compensation idempotent**, because messages and retries repeat.
8. **Show the in-between states honestly**, to users and to other actions, because other people can see them. For example, Mary's screen says "Confirming with suppliers…", and not "Done".

This is how NX-40217 should have gone. A failure at the third step undoes the first two, in reverse order, and never touches the card.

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
  S->>I: T3 reserve stock for 186 lines
  I-->>S: rejected, 3 primer lines short
  Note over S: Backward recovery, newest first
  S->>C: C2 release hold H-88120
  C-->>S: released
  S->>O: C1 reject order, reason out of stock
  O-->>S: rejected
  Note over P: Never called, so nothing to refund
```

**What a saga gives you, and what it takes away.** Database people describe transactions with **ACID**. This means atomic (all or nothing), consistent (rules stay true), isolated (hidden until finished) and durable (saved for good). A saga keeps three of the four, in a weaker form:

| Property | Single database transaction | Saga |
|---|---|---|
| **Atomic** | The database guarantees all or nothing | *In the end* all or nothing, through compensations that you write |
| **Consistent** | Rules are checked at commit | Each service keeps its own rules. Rules across services are true only at the end. |
| **Isolated** | Others never see half-done work | **Lost.** Others can see and act on half-done states. |
| **Durable** | Committed means committed | Each step is durable. You must also save the saga's progress safely. |

> **Aha!** A saga is "ACD without the I". Every clever idea later in this chapter (semantic locks, the pivot, commutative updates) tries to win back some of the isolation you gave up.

### Pattern boundaries

**When to use it.** Use a saga when you see one of these signs:

| Trigger | Why a saga fits |
|---|---|
| One business action must change data owned by **two or more services**, each with its own database | There is no shared transaction to commit |
| An **outside provider** takes part (PayRail, ShipWise, TaxCalc) | It will never join your transaction, even inside a monolith |
| Some steps take **minutes to days** (credit approval, supplier confirmation) | You cannot keep locks that long. This was the 1987 reason. |
| The business already talks about **holds, reservations and cancellations** | The business already knows how to undo. You only write it down. |

**When NOT to use it.** These are the traps:

- **All the data is in one database.** Orders, Credit and Inventory may be modules of the same modular monolith ([Chapter 2](#dp-modular-monolith-ddd)) with one Azure SQL database. Then use a local transaction. A saga there is only extra work.
- **The rule must be true at every moment.** A double-entry ledger posting (money records on two sides) must balance *always*, not *later*. Keep both sides in one aggregate and one database.
- **Two services always change together.** If every Orders change needs a matching Credit change, your service boundary is probably wrong. A saga treats the sign. Moving the boundary fixes the cause.
- **Nobody would ever compensate.** If the "compensation" for a step is "call an engineer", it is not a saga step. It is a manual process that pretends to be one.

**Hard boundaries and trade-offs:**

| Cost | What it means in practice |
|---|---|
| **No isolation** | Other requests see `PendingCheckout` orders and live credit holds. You need protections (later in this chapter). |
| **Compensations are not undo** | A refund is not the same as "never charged". Fees stay, statements show both lines, and the buyer notices. |
| **Delays add up** | Four steps one after another at 300 ms each take 1.2 s, before anyone waits for a person |
| **Failure paths multiply** | Four steps give four places to fail, plus failures *during* compensation. Each one needs a test. |
| **Running it gets harder** | You need saga state you can query, alerts for stuck sagas, and a place to park failed compensations |
| **The screen is not instantly final** | Buyers see "Confirming with suppliers…" instead of an instant yes |

- The **number of steps** sets how complex it is. Three steps is comfortable. Eight steps is a big project.
- A saga makes the **business** visible in the design. This is good. But product and finance must agree what each compensation means *before* you code it.
- Sagas **don't remove** the need for idempotency, outboxes and correlation IDs. They depend on all three.

> **Boundary check:** If every part of your "saga" shares one database, you do not have a saga problem. You are missing a `BEGIN TRANSACTION`.

### Monolith vs distributed

In the modular monolith of [Chapter 2](#dp-modular-monolith-ddd), checkout was one `SaveChanges` across the Orders, Credit and Inventory modules. The database did the hard work. But even then there was a **hidden saga**: PayRail was never inside that transaction.

"So in the monolith, we never had this problem," says Rohan.

"PayRail takes the money, and then our save fails," you say. "What does the database do about the card?"

Rohan sees it. "Nothing. It doesn't know that there is a card."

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
| **Atomicity** | `COMMIT` or `ROLLBACK` | Compensations, which you run |
| **Isolation** | Locks and isolation levels | Semantic locks and other protections |
| **Failure handling** | An exception undoes everything | Someone must *notice*, *own* and *compensate* a failure |
| **Progress tracking** | Not needed, because it is one call | Saga state saved safely |
| **The outside provider** | Still outside: a small saga you probably did not design | A clear, designed step |
| **Debugging** | One stack trace | Correlation IDs across services |

> **Watch out!** The most common monolith form of this bug is calling PayRail **inside** an open database transaction. You keep locks for as long as the HTTP call takes. If the commit then fails, the card is charged for an order that does not exist. Even in a monolith, capture payment *after* the commit, as a separate step that can be compensated, or as the pivot.

### Azure and C# implementation

Before you choose choreography or orchestration, every participant needs the same **contract** (agreed way of behaving). This part of a saga is the same with either style.

**The steps for a participant:**

1. Receive a command (`ReserveCredit`) with the saga ID, the correlation ID and an **idempotency key**.
2. If you have seen the key before, return the saved reply. Do not do the work twice.
3. Run the business rule inside **one local transaction**.
4. Return a **business result** ("reserved" or "rejected because…"). Business answers are results, not exceptions. Only technical failures throw an exception, and only technical failures are retried.
5. Save the reply under the idempotency key in the **same** transaction.

> 🔗 **Deep dive:** To learn about idempotency keys and the inbox table, see [Services · Ch 5 · Idempotency, retries and sagas — How an idempotency key works](#services-resilience/h-how-an-idempotency-key-works). Also see [Messaging · Ch 2 · Delivery, ordering and idempotency — The rules for idempotency keys](#messaging-delivery/h-the-rules-for-idempotency-keys). Here we only use them.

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

The Credit service's handler is the same in both cases: an orchestrator calls it over HTTP, or a Service Bus subscription delivers the message to it.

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

**Where the saga can run on Azure.** The next two patterns help you make this choice:

| Option | Coordination style | Choose it when | Watch out |
|---|---|---|---|
| **Service Bus topics** with the outbox | Choreography | 2–4 participants, a straight line of steps, many independent listeners | No single place answers "where is NX-40217?" |
| **Azure Functions** with **Durable Functions** (isolated worker) | Orchestration | Money, timeouts, human approval, 4+ steps | Determinism rules (replay must give the same result). Changing versions while sagas are running. |
| **Durable Task SDKs** on **Container Apps** or AKS | Orchestration | The same model, but you host containers instead of Functions | You run the workers |
| **Service Bus sessions** as a small state machine | Orchestration, built by hand | 3–4 steps in a line, no extra engine | You write the timers and compensations yourself |
| **Logic Apps** | Orchestration, low-code | Flows with many connections to online services | Business logic is harder to unit-test |

> **Why Durable Functions, and not Logic Apps?** Checkout has money, timeouts and undo steps, and these rules need unit tests. Logic Apps shows every run as a picture and has over 1,400 connectors. But its Consumption plan counts each action: 10,000 orders with 10 actions are 100,000 paid actions. **I'd change when** the flow runs rarely, joins foreign systems, and business people want to read it. [Duel in detail](#why-functions/h-functions-or-logic-apps)

> 🔗 **Deep dive:** [Messaging · Ch 8 · Poison messages, DLQs and sagas — 8. Other orchestration options on Azure](#messaging-failures/h-8-other-orchestration-options-on-azure) compares the orchestration engines (Dapr Workflow, MassTransit state machines, NServiceBus sagas and hand-built options). Check the licence terms of commercial libraries before you use one.

## Pattern: Choreography

This is one way to run a saga. No central controller exists: each service reacts to events from others. It suits short, simple flows.

### The core mechanics

**Choreography** runs a saga with no coordinator. Each service listens for the events it cares about, does its local transaction, and publishes its own event. The flow is never written down in one place. It *appears* from who listens to what.

**An everyday comparison: a line of dominoes.** Nobody pushes the fifth domino. The fourth one does. It is neat, cheap and fast. It has two well-known ways to fail:

- If one domino is missing, the line stops silently, and nobody at the start knows. That was `StockReservationFailed`.
- If someone places the dominoes in a ring, it never stops. That was Pricing and Credit.

**The steps in plain English:**

1. Each service states **which events it reads** and **which events it publishes**.
2. When an event arrives, the service runs its local transaction. In the same transaction it writes its own event to an **outbox**.
3. A **success** event starts the next service. A **failure** event must start the compensations of earlier services.
4. Every earlier service that did something that can be undone **must listen to every failure event that comes after it**. This is the rule that gets broken.
5. Each event carries the **correlation ID** and a **causation ID** (the ID of the event that caused it). Then you can rebuild the chain later.
6. Nobody keeps the whole state. To answer "where is order NX-40217?", you read events from several services, or a read model built for this.

Choreography is excellent for the part of NexusCommerce's flow **after** checkout succeeds. `OrderConfirmed` is a fact that many teams care about. None of them needs to work with the others:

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
    N->>N: Email Mary the confirmation
  and
    T->>A: OrderConfirmed
    A->>A: Update supplier sales figures
  end
  Note over T: No reply expected, no compensation needed
```

> **Aha!** That spread of one event to many listeners is not really a saga. Every step after `OrderConfirmed` is **retriable**: it must succeed in the end. Nobody will ever undo the order because the confirmation email bounced. These are exactly the steps where choreography works best.

> 🔗 **Deep dive:** [Messaging · Ch 8 · Poison messages, DLQs and sagas — Choreography vs orchestration](#messaging-failures/h-choreography-vs-orchestration) has the basic comparison table and the "missing listener" bug. [Messaging · Ch 2 · Delivery, ordering and idempotency — Correlation IDs and causation IDs across async boundaries](#messaging-delivery/h-correlation-ids-and-causation-ids-across-async-boundaries) covers correlation and causation IDs.

### Pattern boundaries

**When to use it:**

| Trigger | Why choreography fits |
|---|---|
| **Two to about four participants** in a **straight line** | Small enough for everyone to keep the whole chain in their head |
| Steps can be **retried**, or their compensation is very simple | No failure path needs an owner |
| **Many independent readers** of the same fact | A new listener does not change the publisher |
| Teams want **freedom** and release on their own timetables | No central part that releases must wait for |

**When NOT to use it:**

- **Money moves.** NexusCommerce's rule after Mary's order: anything that holds credit or uses PayRail is orchestrated.
- **There is a time limit.** "Cancel if credit control has not approved within 48 hours" needs a timer. In choreography nobody naturally owns that timer. So it gets added to whichever service complains most.
- **There are choices in the flow.** "If the order is above the approval limit, wait for a person" is a decision. Spreading decisions over handlers is how the Pricing–Credit loop started.
- **Support needs an answer in seconds.** If "where is this order?" is asked every day, someone will build a read model that listens to every event. That read model is a hidden orchestrator, but without the power to fix anything.

**Hard boundaries and trade-offs:**

| Cost | What goes wrong |
|---|---|
| **Hidden flow** | The flow is spread over subscriptions and filters. Nobody can read it in one file. |
| **Loops** | Service A reacts to B, and B reacts to A. Nothing in the broker stops the loop. |
| **Missing compensations** | A failure event that nobody hears means the undo does not exist, and no compiler warns you |
| **Ties through message shapes** | Every listener depends on the publisher's event shape. Renaming a field is a change for several teams. |
| **End-to-end tests** | You cannot test checkout without running every listener |

- A useful rule of thumb: **up to three or four participants with simple flows that are mostly a straight line**. Above that, the possible orders of events grow faster than anyone can think about them.
- Choreography looks loosely tied, but the tie has only moved. It is no longer in **calls**. It is in **event shapes and timing**.
- You can measure **event spaghetti**: chains longer than three steps, any loop, and handlers that publish *commands in disguise* (`PleaseAdjustCredit` published as an "event").

> **Boundary check:** Choreography is no longer the right tool when someone asks "and who cancels it if…?" and the only way to answer is a meeting.

### Monolith vs distributed

Choreography is not only for distributed systems. In the modular monolith it was **in-process domain events**. The aggregate raised an `OrderPlaced` event, and other modules in the same process handled it.

| Aspect | In-process domain events | Distributed choreography |
|---|---|---|
| **Transport** | A dispatcher calls handlers in memory | Service Bus topics and subscriptions |
| **Transaction** | Handlers can run in the same transaction as the publisher | Each handler has its own transaction. The outbox connects them. |
| **Failure** | An exception rolls everything back | A failure is just another event, which someone must handle |
| **Following the flow** | Step through it in a debugger | Correlation and causation IDs, plus a map of events |
| **Loops** | Show up loudly as a stack overflow (crash) | Show up quietly, as a bill and a confused buyer |

Look at the last row. "We had events in the monolith too," says Rohan, "and they never ran in circles."

"They did," says Amit. "The test crashed in the first second, and I repaired it before lunch. So nobody heard about it."

> **Aha!** In a monolith, a loop of events crashes your tests with a stack overflow. Through a broker, the same loop runs happily for six minutes and 1,412 events. Splitting into services does not create the design mistake. It **hides** it.

### Azure and C# implementation

NexusCommerce kept choreography for everything after `OrderConfirmed`. Three things made it safe: an outbox, filtered subscriptions, and an **architecture test that stops the build if there is a loop**.

**The steps in plain English:**

1. Orders writes `OrderConfirmed` to its **outbox** in the same transaction that confirms the order. A relay publishes it to the `order-events` topic.
2. Each consumer gets its **own subscription** with a filter on the event type. So it receives only what it handles.
3. Each consumer handles the event safely even if it repeats, using an inbox.
4. A unit test reads the `[Publishes]` labels on every handler and builds the **event-flow graph** (a map of which event causes which). It fails if it finds a loop or a chain longer than three steps.

This is how the choreographed end of the flow looks on Azure:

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

> 🔗 **Deep dive:** [Messaging · Ch 3 · The dual-write trap and the outbox — 2. Write the order and the message in one SaveChanges](#messaging-outbox/h-2-write-the-order-and-the-message-in-one-savechanges) shows how to write the event and the data change in one `SaveChanges`, and the relay that publishes it. [Services · Ch 4 · Observability and correlation IDs — Step 4: propagate context through Service Bus](#services-observability/h-step-4-propagate-context-through-service-bus) shows how to pass trace context through Service Bus.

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

> **Watch out!** Every new subscription starts with a `$Default` rule that accepts everything. If you add your filter as a *second* rule, the "filtered" consumer still gets every event on the topic. Replace `$Default` (as above) or remove it after deployment. Check the current API versions and property names in the Bicep reference before you release this.

This is the part that would have caught the Pricing–Credit loop in a pull request. Each handler states what it reads (through the interface) and what it publishes (through an attribute, a label in the code):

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

The test builds a graph of "event A causes event B" links and follows them:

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

On the old code, the first test fails with `Event cycle: CreditReserved -> OrderRepriced -> CreditReserved`. That one line would have prevented the 1,412-event incident.

> **Try this yourself:** Add a third test. For every event whose name ends in `Failed` or `Rejected`, check that **at least one** handler reads it. It is a rough check, but it would have caught `StockReservationFailed` on the first day.

## Pattern: Orchestration

This is the other way. One **orchestrator** (a coordinator) decides which step runs next. It suits longer flows with money or deadlines.

### The core mechanics

**Orchestration** puts one part, the **orchestrator**, in charge of the saga. It does these things:

- sends a command to each participant and waits for the reply;
- decides the next step;
- runs the compensations when something fails;
- saves the progress after every step.

Participants do not know about each other. They only know their own commands.

**An everyday comparison: the main builder on a building site.** The plumber, the electrician and the wall plasterer never phone each other. The main builder keeps the timetable and books each worker in order. The builder chases the one who is late.

The builder decides what to remove when the electrician finds a problem behind the wall. When the customer asks "where are we?", one person answers.

**The steps in plain English:**

1. **Start one orchestration for each business transaction.** Build its instance ID from the business key (`checkout-NX-40217`), so a repeated request cannot start a second one.
2. **Send a command** to the first participant and wait for its reply.
3. **Checkpoint** (save progress) after every step. After a crash or deployment, it continues from the last finished step, not from the start.
4. On a **business refusal** ("credit limit exceeded"), go to the compensation path. On a **technical failure** (a timeout, a 503), retry first, with a growing wait.
5. For **long waits**, use durable (saved) timers and outside events. Never a sleeping thread.
6. After the **pivot**, only retry forwards.
7. **Show the state** ("waiting for credit control") so that support and the buyer's screen can read it.

This is NexusCommerce's new checkout as a state machine (a map of states and moves). Read it as the answer to Vikram's question: this is what checkout **is**.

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

This is one run in time order, including the slow human step. Mary's order is above her chain's approval limit, so a credit controller (staff who approves credit) must approve it:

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
  O->>IN: ReserveStock 186 lines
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

> 🔗 **Deep dive:** [Services · Ch 5 · Idempotency, retries and sagas — Step 7: the checkout saga with Durable Functions](#services-resilience/h-step-7-the-checkout-saga-with-durable-functions) already builds a first Durable Functions checkout. So does [Messaging · Ch 8 · Poison messages, DLQs and sagas — 7. The checkout saga with Durable Functions](#messaging-failures/h-7-the-checkout-saga-with-durable-functions). That checkout has a stack of compensations, a timer and an outside event. The code below goes further:
>
> - compensations stored as data;
> - a separate compensation orchestration;
> - a race with the end of the card authorisation;
> - forward recovery after the pivot;
> - the Durable Task Scheduler backend.

### Pattern boundaries

**When to use it:**

| Architectural trigger | Why orchestration fits |
|---|---|
| **Four or more participants**, or any choices in the flow | The flow needs one definition that people can read |
| **Money**, credit or anything a regulator (official rule checker) might ask about | You need one place that knows if the compensation finished |
| **Time limits and human steps** (approval, supplier confirmation) | Timers and outside events need an owner |
| **Support asks "where is it?"** every day | The orchestrator's state *is* the answer |
| The flow **changes often** | You change one orchestrator, not five subscriptions |

**When NOT to use it:**

- **Only spreading facts.** An orchestrator that sends `OrderConfirmed` to four services and waits for nothing is a slow, weak topic.
- **One or two steps.** A single call with a retry does not need a workflow engine. For example, a buyer corrects the delivery note of an order. That's one call to Orders.
- **To hide a bad service boundary.** The orchestrator may call Orders, then Credit, then Orders again, then Credit again. Then the two services belong together.
- **As a home for business rules.** The orchestrator decides the *order of steps*. Credit decides if a buyer deserves credit. An orchestrator that calculates credit limits has become a **god service** (one that does too much).

**Hard boundaries and trade-offs:**

| Cost | What it means |
|---|---|
| **Tied to commands** | The orchestrator knows the command contract of every participant |
| **A critical dependency** | If the orchestration engine or its storage is down, no checkout can start |
| **Determinism rules** | Orchestrator code is replayed (run again from history). It cannot read the clock, create random IDs or do input and output directly. |
| **Versions while sagas run** | A saga started on Monday may still be waiting for approval when you deploy on Thursday |
| **Delay from saving** | Every step saves history. Fine for checkout, wrong for a path that must take 2 ms. |
| **History grows** | Very long or repeating orchestrations need `ContinueAsNew` or sub-orchestrations |

- Orchestration puts the knowledge of the flow **in one place**. That is the point, and also the risk. One team now owns a part that every domain team depends on.
- It does not remove choreography. The healthiest designs **orchestrate the core and choreograph the edges**.

> **Boundary check:** The orchestrator decides *when* things happen. The participants decide *whether* they are allowed. When those two mix, you have built a distributed monolith with extra steps.

### Monolith vs distributed

Inside one process, an orchestrator is only a **process manager**. It is a class that calls application services in order, with a database table that keeps its state so it survives a restart. For example, the app stops after step three. When it starts again, the table says: go on with step four. Across services, the same idea needs a durable engine (one that saves its progress).

| Aspect | Process manager in the monolith | Durable orchestrator across services |
|---|---|---|
| **State** | A `CheckoutProcess` row that you update yourself | A history of events that the engine keeps |
| **Calls** | Method calls in memory | Activities over HTTP, or commands over Service Bus |
| **Waiting days for approval** | A status column and a nightly job | A durable timer that races an outside event |
| **Crash in the middle** | You write the code to continue | It replays from history automatically |
| **Seeing what happens** | Query your table | Engine dashboard plus your own status |

### Azure and C# implementation

This is the main example: NexusCommerce's checkout as a **Durable Functions** orchestration on the **.NET isolated worker**, with the **Durable Task Scheduler** as its managed storage service.

**The steps in plain English:**

1. The buyer app calls `POST /checkout/{orderId}`. The starter schedules an orchestration with instance ID `checkout-{orderId}` and returns **202 Accepted** with a status URL.
2. **Lock the order** (`PendingCheckout`). Save the compensation "reject the order".
3. **Reserve credit.** Save "release the hold".
4. **Reserve stock.** Save "release the reservation".
5. **Authorise the card** with PayRail for the card part. Save "void the authorisation".
6. If the order is above the buyer's approval limit, **wait for a `CreditApproval` event**. At the same time, run a **durable timer** that ends 12 hours before PayRail's authorisation ends.
7. **Capture the card. This is the pivot.**
8. After the pivot, **turn the credit hold into a charge**, **commit the stock** and **confirm the order**. Keep retrying patiently until each one succeeds.
9. If anything before the pivot fails, give the saved compensations, newest first, to a **compensation orchestration**. It retries each one and parks any that it cannot finish.

The compensations are saved as **data**, not as lambdas (small unnamed functions). A `Stack<Func<Task>>` works, but you cannot see inside it. You cannot show it in a status, log it, or hand it to another orchestration. A list of records can do all three.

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

Here is the orchestrator. Read it from top to bottom: it **is** the specification of checkout.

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

> **Aha!** Look at what `Forward` says about the word "retriable". A retriable step is not one that *happens* to succeed. It is one that you have **built** so that it succeeds in the end. It is safe to repeat, you own it, and an alert fires when it fails. Turning a credit hold you already have into a charge is retriable. Calling ShipWise to book a lorry (truck) is not.

The compensation orchestration is boring on purpose. Each compensation gets a very persistent retry rule. A compensation that still fails is **parked** for a person, with all the details:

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

Activities do the real input and output. Each one passes the step's idempotency key to the participant, so a retried activity cannot reserve twice:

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

The starter and the approval endpoint are small HTTP functions:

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

> 🔗 **Deep dive:** The "202 plus status URL" shape is the **Asynchronous Request-Reply** pattern, which [Chapter 10](#dp-claim-check-async) covers. Sign-in with company accounts for credit controllers is in [Chapter 12](#dp-ops-security).

> **Watch out!** "Check, then schedule" in `Start` has a race: two requests at the same moment can both see "no instance". The second protection is how the engine handles a repeated instance ID. This differs between backends and versions, so check the current docs for the exact behaviour. The real fix is earlier: the Orders API publishes `CheckoutRequested` once, through its outbox.

**The backend: the Durable Task Scheduler.** Durable Functions keeps orchestration history in a storage service (backend). NexusCommerce uses the **Durable Task Scheduler**. It is Azure's managed backend for Durable Functions and the Durable Task SDKs.

The Dedicated SKU (price level) became generally available in November 2025, and the Consumption SKU in spring 2026. It has a dashboard where support staff can look up `checkout-NX-40217` and see its history and custom status.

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

In Azure, the connection string uses `Authentication=ManagedIdentity` with the function app's identity. The backend extension comes from a separate NuGet package. Check the current Durable Task Scheduler docs for exact package names, setting names and the local emulator image (a test copy on your machine).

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

**Program.cs: resilience and telemetry for the activity clients.** The activity retry rule covers failures of the whole activity. The HTTP client below it has its own standard resilience handler for timeouts and short errors:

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

> **Watch out!** Two layers of retries multiply. Five activity attempts times three HTTP attempts is fifteen calls to PayRail for one step. Keep the inner layer short (it handles short faults). Keep the outer layer patient (it handles outages). [Chapter 9](#dp-resilience) does the maths.

**Versions while orchestrations are running.** An orchestration is replayed from its history. Suppose Thursday's deployment changes the order of two `await`s. Then every saga started on Monday replays into the wrong step and fails with a non-determinism error. NexusCommerce's rules:

1. **Never** change the order, type or number of awaited calls in a deployed orchestrator.
2. A breaking change is released with a **new orchestrator name** (`CheckoutOrchestratorV2`). The starter sends new orders to V2. V1 finishes its running sagas by itself.
3. Activities may change freely, if their input and output contracts stay compatible.
4. Newer Durable Functions releases have built-in **orchestration versioning**. Check the current docs before you build your own.

> **Mini-challenge:** Credit control wants a reminder sent to the controller after 24 hours of waiting for approval, without ending the wait. How do you change `WaitForApproval`?

<details><summary>Answer</summary>

Race **three** tasks, not two:

- the `CreditApproval` event;
- the expiry timer;
- a reminder timer set at 24 hours.

If the reminder wins, call a `RemindController` activity, then race the other two again. Do not create the event task again. Keep waiting on the same one. This changes the order of awaits, so release it as `CheckoutOrchestratorV2` and let V1 sagas finish.

</details>

## Pattern: Compensating Transaction

A **compensation** is a new business action that cancels the effect of an earlier one. This section shows how to design it, because a simple database rollback isn't possible.

### The core mechanics

The **Compensating Transaction** pattern has its own page in Microsoft's Cloud Design Patterns catalogue. It is the "undo" half of a saga, treated as its own design problem. Its job applies when a flow that becomes consistent over time fails half-way.

It must **reverse the effects of the steps already finished**, in business terms. Those steps have already committed, and other people may have seen them.

The key word is *effects*. A compensation does not put back the old data. It makes a new, visible business action that cancels the **meaning** of the old one.

**An everyday comparison: a hotel cancellation rule.** You can cancel a room for free until 48 hours before. After that, you can still cancel, but you pay for one night. Drinks you already took from the room fridge cannot be "not drunk".

You pay for them. It is one booking with three kinds of "undo". It depends on **what kind of step it was** and **how much time has passed**.

NexusCommerce's steps fall into four kinds of undo:

| Kind of undo | NexusCommerce example | What the buyer sees |
|---|---|---|
| **Clean release** | Release a credit hold. Release a stock reservation. | Nothing, if it is fast |
| **Void within a time limit** | Void (cancel) a PayRail authorisation before capture | A waiting card line that disappears |
| **Business reversal** | Refund a captured payment | Two lines on the statement. The fee is not given back. |
| **Apology or physical return** | Correct an email. Collect sent goods as a return. | An apology, a delivery driver, a cost |

**The steps in plain English:**

1. **As each step succeeds, record how to undo it**: which compensation, for which target, with which idempotency key. Save this **compensation log** safely, next to the saga's state.
2. **On failure, read the log newest first** and run each compensation. Compensations that do not depend on each other may run at the same time. Those that do must run in reverse order.
3. **Each compensation chooses its action from the current state**, not the state you remember. An authorisation that was captured in the meantime needs a refund, not a void.
4. **Retry each compensation persistently**, with its own idempotency key, because a compensation that fails half-way will run again.
5. **Park what cannot be compensated** on a queue for people, with the order, the step, the error and the money involved.
6. **Record the result** and tell the people affected, but only about things that they could really see.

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

> **Aha!** The best compensation is one that never needs to be clever. So good sagas are full of **holds, reservations, authorisations and drafts**. These steps are designed so that undoing them is a cheap release that nobody sees. "Reserve, don't commit" is a design rule. It is not just luck in how PayRail's API works.

### Pattern boundaries

**When to use it:**

| Trigger | Why compensation fits |
|---|---|
| A multi-step action where each step **commits on its own** | The only way back is to go forward with a counter-action |
| Steps that can be **reversed in business terms** (release, void, refund, cancel) | The business already has the words for it |
| Failures that are **rare but expensive** | You pay the design cost once, and the failure cost rarely |

**When NOT to use it:**

- **When you can change the order instead.** The cheapest compensation for a confirmation email is to send it after the pivot. Then it never needs compensating.
- **When you can hold instead of commit.** Authorise, do not capture. Reserve, do not reduce the stock.
- **When an end time would do the job alone, but do not trust only that.** Mary's 72-hour hold expiry was the *only* compensation that ran. Treat a time-to-live as a **safety net** that alerts when it fires, never as the main method.
- **When the step really cannot be undone and cannot be moved.** Then it is not a compensable step. Make it the pivot, or make it retriable.

**Hard boundaries and trade-offs:**

| Limit | What it means |
|---|---|
| **Compensations can fail** | PayRail's void endpoint can be down at the same moment as its capture endpoint |
| **Time windows change the action** | Void before settlement (final money transfer). Refund after. The compensation must check which one applies. |
| **Compensations race with new work** | Mary's next order can use credit while the release of the old hold is still on the way |
| **Some effects escape** | An email was read. A supplier started picking goods. A webhook reached a partner. |
| **Compensating a compensation** | Never design one. Compensations must be built to succeed in the end, so they are retriable by definition. |

- A compensation is a **business process**. Finance must approve what "undo a captured card payment" means, including who pays the fee.
- Compensations are where **idempotency** matters most. A half-finished compensation will run again, often because a person clicks "retry" on a parked message.

> 🔗 **Deep dive:** In one story, a payment provider's void endpoint was down during compensation. That led to the parking queue. To read it, see [Messaging · Ch 8 · Poison messages, DLQs and sagas — The compensation that failed](#messaging-failures/h-the-compensation-that-failed). For reconciliation as the last safety net, see [Services · Ch 5 · Idempotency, retries and sagas — Step 10: reconciliation, the safety net](#services-resilience/h-step-10-reconciliation-the-safety-net).

> **Boundary check:** If you cannot write the compensation in one sentence that finance agrees with, the step cannot be compensated yet. Change the design of the step before you write code.

### Monolith vs distributed

"We cancel the payment," says Seema. "So it's as if nothing had happened?"

"In a database, yes. But Mary has seen the money leave her account," says Divya. "And then she sees it come back."

"And we've paid the fee," says Seema.

That's the difference between the two columns:

| Aspect | `ROLLBACK` in one database | A compensating transaction |
|---|---|---|
| **Who does it** | The database engine, from its undo log | Your code, from your compensation log |
| **Seen by others** | No: nobody ever saw the change | Yes: the hold existed, and the authorisation showed on the card |
| **Timing** | Milliseconds, inside the transaction | Seconds to days, after other transactions committed |
| **Can it fail?** | Almost never | Yes, and you must plan for it |
| **How exact** | Puts back the exact old data | Puts back the business meaning, not the exact data |
| **Effects outside the database** | Not covered at all | Covered, if you designed a counter-action |

### Azure and C# implementation

**The steps for the card compensation:**

1. Ask PayRail for the current state of the authorisation. Never guess.
2. If it is **authorised**, void it.
3. If it is **captured but not settled**, many providers allow a void. PayRail's contract says it does, so void it.
4. If it is **settled**, make a refund with the idempotency key from the compensation record.
5. If it is already **voided or refunded**, do nothing and succeed. This is idempotency.
6. Anything else throws an error, so the persistent retry rule and, in the end, the parking queue take over.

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

**Parking a failed compensation.** The `ParkCompensation` activity sends all the details to a Service Bus queue that people watch. An Azure Monitor alert fires for any message in it:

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

**If you do not use Durable Functions.** A team with its own orchestrator on Container Apps keeps the same information in tables. It is worth knowing this shape, even if an engine hides it from you:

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

**The safety net, with an alarm.** The Credit service keeps its 72-hour hold expiry. But now, if a hold expires while its saga is not finished, an alert fires. This means a compensation path failed silently:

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

Each saga step has a type, and the type tells you what happens on failure. This section also shows ways to reduce problems from half-done states.

> [!TIP]
> Reserve, don't commit. Holds, authorisations and drafts are cheap to release, and nobody notices.

### The core mechanics

This section is the tool set that turns "a saga" into "a saga you can defend in a design review". It has two halves: **putting each step in a type**, and **winning back isolation**. Both come from Chris Richardson's *Microservices Patterns*.

That book takes the protections from earlier database research by Lars Frank and Torben Zahle.

**Half one: three kinds of step.**

| Type | Definition | The test |
|---|---|---|
| **Compensable** | Can be undone by a compensating transaction | "Is there a counter-action that finance agrees with?" |
| **Pivot** | The go or no-go point. If it succeeds, the saga runs to the end. | "After this, would undoing be worse than finishing?" |
| **Retriable** | Comes after the pivot and will succeed if retried | "Do we own it, is it idempotent, and can nothing outside us refuse it?" |

Every well-designed saga has the same shape: **steps that can be undone, then exactly one pivot, then steps that can be retried.**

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

> 🔗 **Deep dive:** For the basic table of three types, see [Messaging · Ch 8 · Poison messages, DLQs and sagas — Sagas: when one business action spans many services](#messaging-failures/h-sagas-when-one-business-action-spans-many-services). Below is how to *choose* the type, and what to do about isolation.

Three ideas that the basic table does not say:

- **The step type is your design choice, not a fixed fact about the service.** Capturing a card *can* be compensated with a refund. NexusCommerce **chooses** to treat it as the pivot, because a refund costs a fee and a phone call.
- **Retriable is a promise that you build.** "Convert the credit hold" is retriable because the hold already exists and Credit cannot refuse its own hold. "Book a ShipWise lorry" is not, because ShipWise can say no. It belongs after the saga, in its own process.
- **Put the pivot as late as possible.** In Mary's crisis, the pivot (capture) was the *second* step, before the step most likely to fail (stock). A failure in any step before the pivot is cheap. A failure in any step after it is expensive.

**Half two: the missing I.** Each step commits on its own, so other transactions can see a saga's half-done state. Database people call these problems **anomalies** (strange results). NexusCommerce has met all three:

| Anomaly | Meaning | NexusCommerce example |
|---|---|---|
| **Lost update** | One saga overwrites another's change without reading it | A cancellation compensation sets stock to "40" from an old read, and wipes out a reservation made at the same time |
| **Dirty read** | A transaction reads a change that a saga later compensates | Mary's next order is rejected because it saw the £196,350 hold that was about to be released |
| **Fuzzy (non-repeatable) read** | Two reads in one saga give different values because another saga wrote in between | The saga checks available credit, another saga places a hold, and the final step sees a different number |

This is the dirty read that blocked Mary's stores, in time order:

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

**The countermeasures** (protections), each with its use at NexusCommerce:

| Countermeasure | Idea | NexusCommerce use |
|---|---|---|
| **Semantic lock** | A compensable step sets a flag (a `PENDING` state) that other actions respect | Orders in `PendingCheckout` cannot be changed or cancelled. The API answers "try again shortly". |
| **Commutative updates** (any order gives the same result) | Design updates so their order does not matter | Credit holds are `+amount` and `-amount`, never "set available to X" |
| **Pessimistic view** | Change the order of the saga's steps to lower the business risk of a dirty read | In the *cancel order* saga, credit is released **last**, so nothing uses credit that the cancellation may still need |
| **Reread value** | Before an update, read the record again and stop if it changed (optimistic locking) | An order change reads the order's row version again before its final write |
| **Version file** | Record actions as they arrive, so ones out of order can be sorted | A `ReleaseHold` that arrives before its `PlaceHold` leaves a marker (tombstone), so the late `PlaceHold` is refused |
| **By value** | Choose the way of coordinating each request by its business risk | Orders above a buyer's limit need human approval. Small ones go straight through. |

> **Aha!** The last row explains a design choice in the orchestration section. The credit-control approval step is not only a business rule. It is the **by value** protection. Risky orders take a slower, safer path, so the fast path can stay fast.

The semantic lock appears as states in the order's life cycle. Everything inside the locked area refuses changes:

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

Which protection is worth its cost depends on how much protection you need and how much work you can afford:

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

**When to use each one:**

| Use | When |
|---|---|
| **Semantic lock** | Always, on the aggregate that the saga is "about" (the order). It is the cheapest isolation you can buy. |
| **Commutative updates** | Counters and balances that many sagas change: credit, stock, limits |
| **Pessimistic view** | When one step *frees* something that others want. Free it last. |
| **Reread value** | Long edits by users (order changes) that run at the same time as sagas |
| **Version file** | Choreographed flows where messages can pass each other |
| **By value** | When risk differs a lot between requests (a £900 order and a £900,000 order) |

Amit wants to be on the safe side now. "Then let's lock everything: the order, the credit, the stock and the prices."

"And what does Mary see on her screen?" Divya asks.

"Pending," says Amit. He scrolls down. "Pending. Pending. Pending."

**When NOT to use them:**

- **Semantic locks everywhere.** Lock only the saga's main aggregate. If you lock five things, buyers see "pending" on half their screens. You have built a distributed deadlock (everyone waits forever) with worse error messages.
- **Locks with no time limit.** A `PENDING` state with no deadline is a permanent lock that waits for a bug. Every lock needs an owner (the saga) and a way to end.
- **Version files for orchestrated steps.** An orchestrator sends steps in order. A version file solves a problem that you do not have.

**Hard boundaries and trade-offs:**

- These are promises made by the **application**. The database will not enforce them. Every new endpoint that touches an order must respect the lock. So NexusCommerce puts the check *in the aggregate*, not in each controller.
- Protections **reduce** anomalies. They do not remove them. If a rule must be true at every moment, keep it inside one transaction.
- To **test** them you must test concurrency: two sagas mixed together on purpose. Unit tests of one saga at a time will not find a dirty read.

> **Boundary check:** If you are adding a third protection to the same saga, ask whether those services should be one service.

### Monolith vs distributed

On the left, the database does the work, and you hardly notice it. On the right, you build the same thing yourself. For example, "set the credit to 5,000" is dangerous when two sagas do it at once. "Take 200 away" is safe.

| Need | In one database | Across a saga |
|---|---|---|
| Do not let others see half-done work | Isolation level (read committed and higher) | **Semantic lock** |
| Do not lose updates made at the same time | Row locks, `UPDATE … SET x = x + 1` | **Commutative updates** |
| Notice that something changed while you worked | Optimistic concurrency token | **Reread value** |
| Cope with requests out of order | Not needed: one ordered log | **Version file** |
| Run the risky cases one at a time | `SERIALIZABLE`, at a cost | **By value**: send them through a slower, safer path |

> 🔗 **Deep dive:** Database isolation levels are different from distributed consistency models. To learn why, see [System Design · Ch 7 · CAP, PACELC and consistency models — Isolation levels are not consistency models](#sd-consistency/h-isolation-levels-are-not-consistency-models).

### Azure and C# implementation

**1. The semantic lock is inside the aggregate.** The order refuses changes while a saga holds it. C# 14's extension members give the status a readable property without filling up the enum:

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

In EF Core, set up `RowVersion` with `.IsRowVersion()` so Azure SQL updates it for you. Check the current EF Core docs for the mapping details.

**2. Commutative credit updates and a version file, in one place.** Available credit is never *set*. Holds are *added* and *removed* with a conditional update, so two sagas cannot overwrite each other. The status of the hold row also works as the version file:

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

`HoldKey` also has a unique index as a second guard. In the participant handler earlier in this chapter, the aggregate method `TryPlaceHold` contained the rule. Later, Credit was handling hundreds of sagas at once.

The team then moved the write into these two statements. So no saga ever reads, changes and writes back a shared balance.

> 🔗 **Deep dive:** For the "check and change in one conditional statement" method, see [System Design · Ch 7 · CAP, PACELC and consistency models — Drop stock: a strongly consistent conditional decrement in Azure SQL](#sd-consistency/h-drop-stock-a-strongly-consistent-conditional-decrement-in-azure-sql). For optimistic concurrency, see [System Design · Ch 7 · CAP, PACELC and consistency models — Optimistic concurrency with ETags: no lost updates](#sd-consistency/h-optimistic-concurrency-with-etags-no-lost-updates).

**3. By value, as a setting.** The approval limit is not written into the orchestrator code. Credit decides it for each buyer, and the checkout request carries the answer:

```csharp
// Orders/Application/BuildCheckoutRequest.cs
var policy = await creditPolicy.GetAsync(order.BuyerId, ct);   // owned by Credit, cached briefly
var request = new CheckoutRequest(
    order.Id, order.BuyerId, correlationId,
    OnAccountAmount: Math.Min(order.Total, policy.AvailableCredit),
    CardAmount: Math.Max(0, order.Total - policy.AvailableCredit),
    NeedsCreditApproval: order.Total > policy.AutoApproveLimit);   // "by value"
```

> **Try this yourself:** Write an integration test that starts two checkout sagas for the same buyer, 50 ms apart. The first one will fail at stock. Check that the second saga's credit check gives the right answer **after** the first one compensates. Then remove the commutative update and watch the test fail.

## How these patterns combine

No pattern in this chapter works alone. For example, the orchestrator repeats a payment step after a timeout. Without an idempotency key, Mary pays twice. This is how NexusCommerce's checkout fits together after the new design, with patterns from earlier and later chapters added:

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
| **Saga + modular monolith** ([Chapter 2](#dp-modular-monolith-ddd)) | Each saga step is the local transaction of one aggregate. Aggregate boundaries decide where the saga's steps are. |
| **Orchestration + choreography** | Orchestrate the steps that need compensation. After the pivot, publish facts for everyone else. |
| **Saga + outbox and inbox** | Each step's "save and tell" is one local write. Every received message is checked for repeats. |
| **Saga + CQRS** ([Chapter 4](#dp-cqrs-event-sourcing)) | The "where is my order?" screen reads a read model built from saga events, not the orchestrator's history |
| **Saga + anti-corruption layer** ([Chapter 6](#dp-strangler-acl)) | The Payments adapter turns PayRail's states (authorised, captured, settled) into the saga's words. So PayRail's codes do not mix into the compensation logic. |
| **Saga + resilience** ([Chapter 9](#dp-resilience)) | Timeouts and circuit breakers on each participant call. A slow PayRail then fails a step instead of freezing the orchestrator's workers. |
| **Saga + async request-reply** ([Chapter 10](#dp-claim-check-async)) | The buyer gets 202 and a status URL, not a spinning wheel for the whole saga |

Where does each coordination style fit? NexusCommerce now uses this chart in design reviews:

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

> **Aha!** "Credit limit change" is high on failure complexity but low on participants. That is the sign of something that should be **one transaction in one service**, not a saga. [Chapter 4](#dp-cqrs-event-sourcing) gives it an event-sourced ledger instead.

## Production guardrails

"I don't want to learn from Mary that an order is stuck," says Kiran. "An alert must tell me first." Look for the points below that make this possible, and check them all before a saga goes live.

- [ ] Every saga has a written step table: step, owner, type (compensable, pivot, retriable), compensation, and what the buyer sees.
- [ ] There is exactly one pivot, placed after every step that is likely to fail.
- [ ] Every step and compensation takes an idempotency key built from the saga instance and the step name.
- [ ] Business refusals are results. Only technical failures throw exceptions and are retried.
- [ ] The saga's main aggregate has a semantic lock, enforced in the aggregate, with a deadline.
- [ ] Shared balances (credit, stock) use commutative, conditional updates, never "set to X".
- [ ] Compensations check the current state before they act (void or refund).
- [ ] Failed compensations go to a parked queue with an alert. Nobody learns about them from a buyer.
- [ ] Time-to-live limits exist as safety nets, and they **alert** when they fire.
- [ ] Instance IDs come from the business key, so a repeated start cannot create a second saga.
- [ ] Orchestrator code is deterministic and versioned. Breaking changes are released under a new orchestrator name.
- [ ] Retry layers have budgets: short inner HTTP retries, patient outer activity retries.
- [ ] Choreographed flows have an architecture test for loops and chain length.
- [ ] Every message has correlation and causation IDs. One query finds a whole saga in Application Insights.
- [ ] A stuck-saga alert fires when a saga stays in one state longer than expected.
- [ ] A daily reconciliation compares PayRail captures, credit holds and confirmed orders.

## War stories

In the first and the last of these stories, somebody meant well. The systems didn't care.

> **Production war story: the deployment that rewrote history.** In year 2, a pull request moved `ReserveStock` before `ReserveCredit` "because stock fails more often". It was a good idea, released the wrong way. It changed the order of awaits in the running orchestrator.
>
> - 1,140 checkouts were in progress, most waiting for credit control.
> - They replayed with the new code, found history that did not match, and failed with non-determinism errors.
> - **Kiran** spent the night finding which ones had captured cards.
>
> The fix is the rule now in the checklist: breaking changes are released as `CheckoutOrchestratorV2`, and V1 finishes its sagas by itself.

> **Production war story: the release that arrived before the hold.** In year 1, the *cancel order* flow was still choreographed. Under heavy load, Service Bus delivered `ReleaseHold` to one Credit replica a few milliseconds before `PlaceHold` reached another. Different handlers had published them.
>
> - The release found nothing to release and did nothing.
> - Then the hold arrived and stayed for 72 hours.
>
> After two weeks of investigation, the team added the tombstone row (the version file protection) and moved cancellation into the orchestrator.

> **Production war story: the apology that nobody needed.** The first compensation orchestration sent a "We're sorry, your order couldn't be completed" email for **every** compensated checkout. This included buyers who had left at the card step seconds earlier. 9,000 buyers got apologies for orders that they never thought they had placed. Divya's inbox filled with "what order?". The lesson: compensate only what the buyer could see. NexusCommerce now sends the email only if the saga reached `AwaitingApproval` or later. At that point the buyer was told "we're processing your order".

## Interview corner

Practise these interview questions. Give your own answer before you read the model one.

**What did the 1987 *Sagas* paper propose, and why does it matter for microservices?**
Split a long transaction into a list of short ones, each with a compensating transaction. Promise one of two results. Either all of them run, or the first part runs and then its compensations run in reverse. It was made for one database, to avoid long locks. Microservices use it again because there is no shared database at all. For more basics, see the [junior and mid-level interview bank](#dp-interview-junior).

**Choreography or orchestration for a five-service checkout with a human approval step?**
Orchestration. Five participants, money, a deadline and a choice in the flow all need one owner and one definition that people can read. Choreograph only the retriable spread of events after the pivot. The follow-up questions (versions of running sagas, the risk of a god orchestrator) are in the [senior interview bank](#dp-interview-senior). The classic version is [Services · Senior Q27](#services-interview-senior/h-q27-saga-choreography-vs-orchestration-and-how-does-compensation-work).

**What is a pivot transaction, and where do you put it?**
It is the go or no-go step: after it succeeds, the saga must finish. Put it after every step that is likely to fail, so failures stay cheap. For card payments, authorise early and capture as the pivot.

**Sagas aren't isolated. Name two anomalies and how you'd counter them.**
One is a dirty read (reading a credit hold that is released later). The other is a lost update (a compensation that overwrites a change made at the same time). To protect against them, use a semantic lock on the order and commutative updates on balances. Also read the version again before final writes. See the [senior interview bank](#dp-interview-senior).

**When is a saga the wrong answer?**
It is wrong when the data is in one database (use a local transaction). It is wrong when a rule must be true at every moment (keep it in one aggregate). It is wrong when two services always change together (move the boundary). The architecture-review version is in the [principal interview bank](#dp-interview-principal). A full design for "exactly once across services" is in [System Design · Tier 3 Q50](#sd-interview-tier3/h-q50-design-workflows-across-services-that-behave-exactly-once-for-example-a-drop-purchase-reserve-stock-charge-create-order-notify-even-though-networks-retry-and-messages-duplicate).

## Key takeaways

- A saga is a chain of local transactions with compensations: **ACD without the I**. Everything else in this chapter wins back some isolation or some safety.
- **Give every step a type**: compensable, then one pivot, then retriable. Put the pivot as late as possible. Mary's crisis was a pivot placed second.
- **Choreography** is for short flows in a straight line and for spreading facts. With more than three or four participants, or as soon as money or a deadline appears, **orchestrate**.
- The orchestrator owns the **order of steps**. Participants own the **rules**. An orchestrator that makes credit decisions is a god service.
- **Compensations are business actions**. They are chosen from the current state (void or refund), retried persistently, parked when stuck, and agreed with finance.
- **Reserve, don't commit.** Holds, authorisations and drafts make compensation cheap and unseen.
- Make up for the missing isolation with **semantic locks, commutative updates, reread value, version files, pessimistic ordering and by-value routing**.
- Make choreography safe with an **architecture test for loops**. Make orchestration safe with **versioned, deterministic orchestrators** on a durable backend like the Durable Task Scheduler.
- If the data is in one database, **a saga is too much**. Use the transaction you already have.

## Check your knowledge

**1. What happens when a step fails before the pivot?**

<details><summary>Show answer</summary>

The saga runs compensations for the finished steps, newest first. This is backward recovery.

</details>

**2. What happens when a step fails after the pivot?**

<details><summary>Show answer</summary>

The saga doesn't go back. It retries until the remaining steps succeed. This is forward recovery.

</details>

**3. Who owns the step order and who owns the business rules in an orchestrated saga?**

<details><summary>Show answer</summary>

The orchestrator owns the order of steps. Each participant owns its own rules.

</details>

## Next steps

- [CQRS and event sourcing](#dp-cqrs-event-sourcing)
- [Modular monolith and DDD building blocks](#dp-modular-monolith-ddd)
- [Circuit breaker, bulkhead, timeout and retry with jitter](#dp-resilience)

## Sources

- Hector Garcia-Molina and Kenneth Salem, "Sagas", *Proceedings of the ACM SIGMOD International Conference on Management of Data*, 1987.
- Chris Richardson, *Microservices Patterns* (Manning, 2018), chapter 4 on sagas, transaction types and countermeasures; and the Saga pattern page: https://microservices.io/patterns/data/saga.html
- Lars Frank and Torben U. Zahle, "Semantic ACID properties in multidatabases using remote procedure calls and update propagations", *Software: Practice and Experience*, 1998 (the origin of several countermeasures).
- Microsoft Azure Architecture Center, Cloud Design Patterns: https://learn.microsoft.com/azure/architecture/patterns/
- Microsoft Azure Architecture Center, Saga pattern: https://learn.microsoft.com/azure/architecture/patterns/saga
- Microsoft Azure Architecture Center, Compensating Transaction pattern: https://learn.microsoft.com/azure/architecture/patterns/compensating-transaction
- Microsoft Azure Architecture Center, Choreography pattern: https://learn.microsoft.com/azure/architecture/patterns/choreography
- Microsoft Learn, Durable Functions overview (isolated worker): https://learn.microsoft.com/azure/durable-task/durable-functions/durable-functions-overview
- Microsoft Learn, Durable Task Scheduler: https://learn.microsoft.com/azure/azure-functions/durable/durable-task-scheduler/durable-task-scheduler
- Microsoft Learn, Azure Service Bus topics, subscriptions and filters: https://learn.microsoft.com/azure/service-bus-messaging/topic-filters
- Pat Helland, "Life beyond Distributed Transactions: an Apostate's Opinion", CIDR 2007.
- Bernd Rücker, *Practical Process Automation* (O'Reilly, 2021), on orchestration vs choreography.
- Martin Fowler, "What do you mean by 'Event-Driven'?" (2017): https://martinfowler.com/articles/201701-event-driven.html
