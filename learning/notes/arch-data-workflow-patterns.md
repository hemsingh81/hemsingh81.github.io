---
title: Chapter 8 · Saga, outbox, cache-aside and claim check
track: Architecture Patterns on Azure
date: 2026-12-06
summary: Four everyday cloud-native patterns that keep MelaPass honest under load. A saga with compensations for booking, a transactional outbox so no paid order goes silent, cache-aside on Azure Managed Redis for the catalogue, and a claim check for huge venue seat maps.
---

## In short

By month 19, MelaPass is a set of small services on Azure Container Apps that talk through Service Bus. That is good for speed, but it brings a new kind of trouble: one fan's booking now touches three services and two databases, and there is no single "undo" button any more. This chapter teaches four patterns that cover the gaps. A **saga** turns a booking into a chain of small steps, each with an "undo" step. A **transactional outbox** makes sure a saved order and its message can never disagree. **Cache-aside** keeps hot catalogue pages fast without hammering the database. A **claim check** keeps huge files out of the message broker. None of them is new or fancy, and that is the point: they are the habits that separate a demo from a system that sells 40,000 tickets in a minute.

**You will learn:**

- What a saga is, why distributed systems need "undo" steps instead of one big transaction, and when to orchestrate with Durable Functions or choreograph with Service Bus events.
- Why "save to the database, then publish a message" loses messages, and how the transactional outbox fixes it with one SQL transaction and a relay.
- How cache-aside works with Azure Managed Redis, how to choose TTLs, how to invalidate, and how to stop a cache stampede.
- How the claim check pattern moves large files through Blob Storage so the message carries only a reference, and why the Service Bus size limits matter.
- How to say "use it when" and "avoid it when" for each of the four, in plain words.

## The MelaPass moment

Month 19. The **Monsoon Beats** concert tour goes on sale at 10:00 on a Saturday, and by 10:20 the first three cities show as sold out. It looks like a triumph until Monday at 08:15, when Rajendra Vaidya, on call all weekend and running on vending-machine coffee, opens the support inbox on the big screen. The top email reads: "You've taken my money. Where is my ticket? I've refreshed forty times." There are 36 more like it. Then he puts four problems on the screen.

| # | What Rajendra found | Illustrative size |
|---|---|---|
| 1 | Fans who were **charged but got no ticket**. `booking-api` took the payment, saved the order, and then a replica was shut down during scale-in before it published `OrderPlaced` to Service Bus. Nobody ever told `tickets-worker`. | 37 fans |
| 2 | Seats **stuck as "held"** through the whole rush. When the card payment partner declined a card, the code returned an error to the fan but did not release the seat. It went back on sale only when its 10-minute hold ran out, after the peak had passed. | 1,180 seats, about £53,000 of tickets unsold |
| 3 | The `catalogue-api` database at **98% CPU** for 40 minutes. Every artist page, venue page and price-band lookup went straight to the database, thousands of times a second, for data that changes once a week. | Page loads of 4–6 seconds |
| 4 | The venue sync job **failing all weekend**. The new arena seat map is a 14 MB JSON file, and the job tried to send it inside a Service Bus message. The broker rejected it. | 3 venues with no seat map |

Ujwala Sabnis, the founder, reads the first line twice. "We charged 37 people and gave them nothing?"

Ganesh Mirajkar, who wrote most of `booking-api`, goes quiet. Sudhir Karnik, the principal architect, speaks first. "Ganesh's code did what we asked of it in month 14. The system let this happen, not Ganesh. We split one database into many, and we never replaced the safety the single database gave us for free."

Pournima Lele, the junior developer, asks the question everyone is thinking. "Why can't we just wrap the whole booking in one database transaction, like we did in the monolith?"

"Because the seat lives in Cosmos DB, the order in Azure SQL, the payment with the card payment partner, and the ticket is made by a worker," says Sudhir. "No transaction spans all four. Four problems, four patterns."

Ganesh finally speaks. "In the monolith, one `SaveChanges` did all of it: order, seat, ticket row. If anything failed, the whole lot rolled back, and nobody ever saw half a booking."

"Exactly," says Sudhir. "The single database quietly did two big jobs for us without being asked: it kept the steps of a booking together, and it kept the data and its side effects together. When we split it, we lost both. And we grew, so now we also need a cache and a cloakroom. Four jobs, four patterns, all done on purpose this time."

He writes on the whiteboard:

| Problem | Pattern | One-line promise |
|---|---|---|
| Seats stuck after a failed payment | **Saga** | Every step has an undo step, and someone makes sure it runs. |
| Paid orders that never became messages | **Transactional outbox** | The order and its message are saved together, or not at all. |
| Catalogue database melting | **Cache-aside** | Read from Redis first; go to the database only on a miss. |
| 14 MB seat maps in messages | **Claim check** | Put the big file in Blob Storage and send only a ticket for it. |

Here is where each pattern sits on the booking path:

```mermaid
flowchart LR
  fan["Fan on web or app"] --> afd["Azure Front Door"]
  afd --> apim["Azure API Management"]
  apim --> cat["catalogue-api<br/>cache-aside"]
  cat --> redis["Azure Managed Redis"]
  apim --> book["booking-api<br/>outbox"]
  book --> sql["Azure SQL Database"]
  book --> saga["Durable Functions<br/>booking saga"]
  saga --> pay["payments-api"]
  book --> sb["Service Bus<br/>topic orders"]
  sb --> tix["tickets-worker"]
  venue["Venue seat-map upload"] --> blob["Storage Account<br/>claim check"]
  blob --> eg["Event Grid system topic"]
  eg --> book
```

Read it left to right: fans come in through Front Door and API Management, as in [Chapter 6](#arch-gateway-bff). Catalogue reads go through Redis. Bookings go through `booking-api`, which saves orders with an outbox and hands the multi-step work to a saga. Large seat-map files never enter Service Bus; they go to Blob Storage, and only a small notice travels.

> **In plain English:** a distributed system is a team of people in different rooms. You cannot make them all sign one form at the same instant. You can make each one sign their own form, keep a note of who signed, and have a plan for tearing forms up if something goes wrong.

## Saga

### Saga: The Simple Concept

**In plain English:** when one action needs several services to each do their part, you can't make them all succeed or fail together in one go. A saga does the parts one after another, and for each part that worked, it knows how to undo it if a later part fails. Someone (or something) is in charge of making sure the undo actually happens.

Think about booking a family holiday through a travel agent. The agent books the flight, then the hotel, then the car. If the car company has nothing left, the agent does not say "sorry, you now own a flight and a hotel you can't use". The agent cancels the hotel, cancels the flight, and tells you. Each booking was a separate deal with a separate company. The agent's job is to know the order, and to know how to **undo** each step if a later one fails.

That is a **saga**. A saga is a business action split into a chain of small steps. Each step is a normal, local transaction inside one service. Each step that can be undone has a matching **compensation**: a new action that reverses its effect in business terms. If step 3 fails, the saga runs the compensations for steps 2 and 1, newest first.

Two words to learn:

- **Compensation**: an action that undoes a step's business effect. It is not a database rollback. The original step really happened, and other people may have seen it. A refund is a compensation for a payment. Releasing a seat is a compensation for holding it.
- **Eventual consistency**: for a short while, the parts of the system disagree, and then they catch up. A bank transfer that shows "pending" for a minute is eventually consistent. With a saga, a seat may show as "held" for a few seconds before it is released.

| In the travel agent story | In MelaPass |
|---|---|
| The holiday | One booking for one fan |
| Booking the flight | Hold the seat (`SeatHeld`) |
| Booking the hotel | Take the payment (`PaymentCaptured`) |
| Booking the car | Issue the ticket (`TicketIssued`) |
| Cancelling the flight | Release the seat (`SeatReleased`) |
| Getting a hotel refund | Refund the card (`RefundRequested`, then `RefundCompleted`) |
| The travel agent | The saga coordinator: a Durable Functions orchestrator, or nobody (choreography) |

There are two ways to run a saga:

- **Orchestration**: one coordinator, the "travel agent", tells each service what to do next and waits for the answer. On Azure, a natural fit is **Durable Functions**, which lets you write the steps as ordinary code that survives restarts.
- **Choreography**: there is no coordinator. Each service listens for events and reacts. `booking-api` publishes `SeatHeld`; `payments-api` hears it and charges the card; and so on. On Azure, the events travel over **Service Bus** topics.

> **Aha!** A saga does not make failures go away. It makes them **visible and reversible**. The 1,180 stuck seats were not caused by declined cards. They were caused by nobody owning the step after the decline.

**Where the analogy breaks:** a travel agent's cancellations are usually invisible to other customers. A saga's in-between states aren't. While a seat is held, other fans see it as taken; when it's released, it reappears. And some steps can't be truly undone at all: an email saying "your ticket is on its way" can only be followed by a second email saying "sorry, it isn't". Compensations fix the business outcome, not history.

### Saga: How It Works (The Flow)

This is the MelaPass booking saga, run by orchestration. The happy path first:

1. The fan taps **Pay**. The app calls `web-bff` or `mobile-bff`, which calls `booking-api` with `POST /bookings` and an idempotency key (a unique id for this attempt, so a double tap does not book twice; see [Chapter 7](#arch-resilience)).
2. `booking-api` saves the booking in `sqldb-booking` with the status **Pending**, then starts the saga in Durable Functions. It uses the booking id as the orchestration **instance id**, so starting it twice does nothing new. It replies `202 Accepted` with a status link.
3. The orchestrator calls the **HoldSeat** step. `booking-api` checks the seat ledger and appends `SeatHeld` to the `seat-events` container in Cosmos DB. The hold lasts 10 minutes (illustrative).
4. The orchestrator calls the **TakePayment** step. `payments-api` asks the card payment partner to charge the card. The answer is `PaymentCaptured` or `PaymentFailed`. This step is the **pivot**: once money has moved, the saga's job is to finish, not to give up lightly. `payments-api` sends an idempotency key such as `capture-ORD-58213`, stored in the `IdempotencyKeys` table in `sqldb-booking`, so a repeated capture can never charge twice.
5. On `PaymentCaptured`, the orchestrator calls **ConfirmOrder**. `booking-api` marks the booking **Confirmed** and writes `OrderPlaced` through the outbox (next section). The `orders` topic fans it out to `tickets`, `email`, `loyalty` and `analytics`, as in [Chapter 3](#arch-event-driven).
6. `tickets-worker` makes the ticket and tells the orchestrator `TicketIssued`. The orchestrator asks `booking-api`, the only writer to the seat ledger, to append `SeatSold`, and marks the saga complete.

```text
 Fan
  |
  | (1) POST /bookings
  v
+-------------+      +-----------------------+
| booking-api | ---> |   Saga orchestrator   |
+-------------+ (2)  |   Durable Functions   |
                     +-----------------------+
                       |    |              |
     (3) HoldSeat      |    | (4) Pay      | (5) Confirm
   +-------------------+    |              |
   v                        v              v
+-------------+   +--------------+  +-------------+
| booking-api |   | payments-api |  | booking-api |
| SeatHeld    |   | Captured or  |  | OrderPlaced |
+-------------+   | Failed       |  | via outbox  |
                  +--------------+  +-------------+
                                           |
                          (6) TicketIssued |
                                           v
                                   +----------------+
                                   | tickets-worker |
                                   +----------------+
```

Walk through it: the numbers match the steps above. The orchestrator in the middle is the only thing that knows the whole story. Each service does one small job in its own database and reports back.

**When something goes wrong:**

- **The card is declined (step 4 fails).** The orchestrator runs the compensation for step 3: it calls **ReleaseSeat**, and `booking-api` appends `SeatReleased`. The booking becomes **Failed**, and the fan sees "Your card was declined, the seat is back on sale". This is exactly what was missing in the Monsoon Beats drop.
- **The ticket cannot be made (step 6 never arrives).** The orchestrator waits with a durable timer, say 15 minutes. `tickets-worker` retries on its own in that time. If the timer fires first, the orchestrator marks the booking **Cancelling**, sends `RefundRequested` to `payments-api`, waits for `RefundCompleted`, then releases the seat. `tickets-worker` checks the booking status before it issues, so a late retry sees **Cancelling** and stops.
- **The payment answer never comes (a timeout).** A timed-out capture is **unknown**, not failed. As in [Chapter 7](#arch-resilience), `payments-api` marks it pending, returns `202 Accepted`, checks the status with the card payment partner, and reconciliation cleans up the rest. The orchestrator waits for the final answer while the seat stays held for its 10 minutes.
- **A compensation fails too.** A refund call can time out like any other call. Compensations must be **retried until they succeed**, and they must be **idempotent** (safe to run twice: refunding booking ORD-58213 twice must refund it once). If they still fail after many tries, the saga parks the booking in a **NeedsAttention** state and alerts Rajendra. A human finishes it. Sagas reduce manual work; they never remove it.

- **The seat hold expires during a slow payment.** The hold lasts 10 minutes. If the card payment partner takes 12 minutes to confirm a capture that timed out, the seat is released at minute 10 and may be sold to someone else at minute 11, and then the first fan's payment succeeds. The timers must nest, like the timeouts in [Chapter 7](#arch-resilience/h-timeout): `ConfirmOrder` re-checks that the seat is still held by this booking, and if it isn't, the saga refunds rather than oversells.
- **The fan cancels while the saga is running.** A "cancel" tap can arrive between the hold and the payment. The orchestrator treats it as an external event and decides by where the booking is: before the pivot, release and stop; after it, run the refund path. Never let a cancel request change the booking row directly behind the orchestrator's back.

**A worked booking, minute by minute.** Here is the hardest path, the one where the money has moved and the ticket doesn't arrive, for booking ORD-58213 (times illustrative).

| Time | What happens | Booking status | Seat ledger |
|---|---|---|---|
| 10:00:03 | Orchestrator starts, `HoldSeat` | Pending | `SeatHeld` |
| 10:00:05 | `TakePayment` returns captured: the pivot is passed | Pending | Held |
| 10:00:05 | `ConfirmOrder`, `OrderPlaced` written to the outbox | Confirmed | Held |
| 10:00:06 | `tickets-worker` fails: the PDF service is down. It retries quietly | Confirmed | Held |
| 10:15:05 | The durable timer fires first. Booking marked Cancelling | Cancelling | Held |
| 10:15:06 | `RefundPayment` sends `RefundRequested`; the partner confirms | Cancelling | Held |
| 10:15:09 | `ReleaseSeat` | Refunded | `SeatReleased` |
| 10:15:40 | `tickets-worker`'s last retry checks the status, sees Refunded, and stops | Refunded | Released |

The fan gets one honest email ("we couldn't issue your ticket, your money is on its way back") instead of a charge with no ticket. Notice the order in the last three rows: **mark, then compensate**. If the status changed after the refund, the worker's late retry could squeeze in between and issue a ticket for a refunded order.

Here is the failure path as a sequence diagram, the picture Sudhir drew for the team:

```mermaid
sequenceDiagram
  participant F as Fan
  participant B as booking-api
  participant O as Saga orchestrator
  participant P as payments-api
  F->>B: POST /bookings
  B->>O: Start saga with booking id
  B-->>F: 202 Accepted and status link
  O->>B: HoldSeat
  B-->>O: SeatHeld
  O->>P: TakePayment
  P-->>O: PaymentFailed, card declined
  O->>B: ReleaseSeat, the compensation
  B-->>O: SeatReleased
  O->>B: Mark booking Failed
  F->>B: GET booking status
  B-->>F: Failed, seat back on sale
```

**Orchestration vs choreography, side by side.** In choreography, the same booking would flow like this: `booking-api` publishes `SeatHeld`; `payments-api` subscribes and charges; it publishes `PaymentCaptured` or `PaymentFailed`; `booking-api` subscribes to both, writing `OrderPlaced` on success and `SeatReleased` on failure. No one holds the whole picture; each service holds its own piece.

| Question | Orchestration (Durable Functions) | Choreography (Service Bus events) |
|---|---|---|
| Where is the flow written down? | In one orchestrator function you can read top to bottom | Spread across the handlers in every service |
| How do you see where a booking is stuck? | Ask the orchestrator for its status and history | Search the logs of every service and join them by correlation id |
| Coupling | Services know only their own commands; the orchestrator knows them all | Services know each other's events |
| Timers ("give up after 15 minutes") | Built in: durable timers | You build them yourself, for example with scheduled messages |
| Best for | Ordered steps with compensations and deadlines | Simple fan-out where nobody needs to wait, like `OrderPlaced` going to email, loyalty and analytics |

MelaPass uses **both**: orchestration for the booking itself, choreography for the fan-out after `OrderPlaced`. That combination is very common.

#### Why the steps come in this order

The order of a saga's steps is a design decision, not an accident, and it rests on one idea: sort the steps by how hard they are to undo. Every step is one of three kinds.

| Kind of step | What it means | MelaPass example | Where it goes |
|---|---|---|---|
| **Compensatable** | Can be undone cheaply and quickly | `HoldSeat`, undone by `ReleaseSeat` | First |
| **Pivot** | The point of no return; once it succeeds, the saga must finish | `TakePayment` | In the middle, once |
| **Retriable** | Can't be undone sensibly, but will succeed if you keep trying | `ConfirmOrder`, issuing the ticket | After the pivot |

Put the cheap undo steps first, so most failures happen while giving up is free. Put the pivot as late as you can. After it, use only steps that can be retried until they succeed, because undoing them would mean undoing the pivot too. That's why MelaPass holds the seat **before** charging the card: a declined card costs a two-second seat hold, not a refund. Imagine the reverse order: charge first, then find the seat has gone, and every "sold out" becomes a refund with fees and an annoyed fan.

> 🔗 **Deep dive:** [Design Patterns: Saga](#dp-saga/h-pattern-orchestration) covers pivots and the isolation countermeasures in more depth.

### Saga: The Microsoft / Azure Stack

| Component in the flow | Azure service | Why this one | Alternative |
|---|---|---|---|
| Saga coordinator | **Azure Functions** with **Durable Functions**, in `func-melapass-tickets-prod-uks` (Flex Consumption) | Writes the saga as ordinary C# with automatic checkpoints, durable timers and a status API; the team already runs the refund workflow there ([Chapter 4](#arch-serverless)) | Azure Logic Apps (visual designer); Dapr Workflow on Container Apps (check the current docs) |
| Booking and seat steps | `booking-api` on **Azure Container Apps** | Owns the booking table and the seat ledger | Any HTTP service |
| Booking state | **Azure SQL Database** `sqldb-booking` on `sql-melapass-prod-uks` | Strong consistency for orders and the outbox | Azure Cosmos DB |
| Seat ledger | **Azure Cosmos DB** container `seat-events` | The event-sourced ledger from [Chapter 3](#arch-event-driven) | Azure SQL table |
| Payment step | `payments-api` on Container Apps | Talks to the card payment partner; its .NET standard resilience handler owns the retries, timeout and circuit breaker ([Chapter 7](#arch-resilience)) | — |
| Choreographed events | **Service Bus** namespace `sb-melapass-prod-uks`, topic `orders` | Durable delivery, dead-letter queues, duplicate detection | Event Grid (lighter, push-only) |
| Watching sagas | **Application Insights** `appi-melapass-prod-uks` and **Log Analytics** `log-melapass-prod-uks` | One trace per booking across all services | — |

```mermaid
flowchart LR
  bff["web-bff and mobile-bff"] --> book["booking-api<br/>Azure Container Apps"]
  book --> sql["Azure SQL Database<br/>sqldb-booking"]
  book --> func["Azure Functions<br/>Durable orchestrator"]
  func --> state["Storage Account<br/>orchestration state"]
  func --> book2["booking-api<br/>HoldSeat and ReleaseSeat"]
  book2 --> cosmos["Azure Cosmos DB<br/>seat-events"]
  func --> pay["payments-api<br/>Azure Container Apps"]
  pay --> partner["Card payment partner"]
  book --> sb["Service Bus<br/>topic orders"]
  sb --> tix["tickets-worker"]
  tix --> func
  func --> appi["Application Insights"]
```

**Build it: the orchestrator.** This is C# on .NET 10 with the Azure Functions isolated worker model. Shape only — check the current Durable Functions docs for exact type names.

```csharp
[Function(nameof(BookingSaga))]
public static async Task<string> BookingSaga(
    [OrchestrationTrigger] TaskOrchestrationContext ctx)
{
    var booking = ctx.GetInput<BookingRequest>()!;

    // Step 1: hold the seat. No compensation needed if this fails.
    await ctx.CallActivityAsync("HoldSeat", booking);

    // Step 2: the pivot. Take the money.
    var paid = await ctx.CallActivityAsync<bool>("TakePayment", booking);
    if (!paid)
    {
        await ctx.CallActivityAsync("ReleaseSeat", booking); // compensation
        return "Failed";
    }

    // Step 3: confirm. booking-api writes OrderPlaced via the outbox.
    await ctx.CallActivityAsync("ConfirmOrder", booking);

    // Step 4: wait up to 15 minutes for tickets-worker to say TicketIssued.
    try
    {
        await ctx.WaitForExternalEvent<string>("TicketIssued",
            TimeSpan.FromMinutes(15));
        return "Completed";
    }
    catch (TaskCanceledException) // the durable timer fired first
    {
        await ctx.CallActivityAsync("MarkCancelling", booking); // first, so a late tickets-worker stops
        await ctx.CallActivityAsync("RefundPayment", booking); // compensation
        await ctx.CallActivityAsync("ReleaseSeat", booking);   // compensation
        return "Refunded";
    }
}
```

Each `CallActivityAsync` is a checkpoint. If the function app restarts halfway, Durable Functions replays the history and carries on from the last finished step. So orchestrator code must be **deterministic**: no `DateTime.UtcNow`, random numbers or HTTP calls in it. Put those in activities.

> **Watch out!** Every activity can run more than once (after a crash, before its checkpoint). Make `HoldSeat`, `TakePayment`, `ReleaseSeat` and `RefundPayment` idempotent by passing the booking id and checking "have I already done this for ORD-58213?" first. And keep **one retry owner per call**: `TakePayment` gets no Durable Functions retry policy of its own, because `payments-api` already retries the partner call. Two layers of retries multiply into a storm.

### Saga: Real-World Use Case

**The problem.** After the Monsoon Beats drop, Sudhir and Ganesh sit down with Rajendra's list. The old code in `booking-api` was one long method: hold seat, call payment, save order, publish event. A decline or an exception in the middle left the earlier steps in place. Pournima asks, "Can't we just add a `try/catch` that releases the seat?" Rajendra asks, "What if the replica dies inside the `catch`?" The `try/catch` lives in memory. When the process dies, the plan dies with it.

**The choice.** Choreography would be quick to start, because the services already publish events. But Milind needs to answer fans who phone in: "Where is my booking?" With choreography, that answer lives in four services' logs. With an orchestrator, it is one status call. The booking also needs a deadline ("give up after 15 minutes"), which Durable Functions gives for free. So booking becomes an **orchestrated** saga, and the fan-out after `OrderPlaced` stays **choreographed**.

Ganesh writes the orchestrator in two days, because the team already knows Durable Functions from the refund workflow. Pournima writes the idempotency checks for each activity. Rajendra adds an alert: "any booking in NeedsAttention for more than 10 minutes".

**The outcome.** In month 20, the **Holi Colour Run** goes on sale, and about 6% of cards are declined (illustrative), which is normal.

| Measure | Monsoon Beats (before) | Holi Colour Run (after) |
|---|---|---|
| Seats stuck as held after a decline | 1,180 | 0 |
| Median time for a declined seat to go back on sale | 10 minutes | 2 seconds |
| Fans charged with no ticket | 37 | 0 (two refunds ran automatically) |
| Bookings needing a human | unknown | 3, all fixed inside an hour |

Rupali Gadre, the mobile developer, gets a bonus: the status link lets the app show "Holding your seat… taking payment… issuing ticket" instead of a spinner.

**In other industries:** most online travel sites run a saga across flight, hotel and car suppliers, with cancellations as compensations. Food-delivery apps do the same for "charge the card, then ask the restaurant, then refund if the restaurant says no".

### Saga: Trade-offs (Pros & Cons)

| Pros | Cons |
|---|---|
| Works across services and databases that cannot share a transaction | More code: every step needs a compensation, and every step must be idempotent |
| Failures become visible states (Failed, Refunded, NeedsAttention) instead of silent mess | Eventual consistency: a seat can look held for a few seconds before it is released |
| Orchestration gives one place to read, test and monitor the flow | Orchestration adds a component to run and learn (Durable Functions, its storage, its replay rules) |
| Choreography keeps services loosely coupled for simple fan-out | Choreography hides the flow; debugging needs good tracing |
| Durable timers handle deadlines without hand-made schedulers | Compensations are business decisions (refund? voucher?), so product people must be involved |

> **Boundary check:** a saga gives you **atomicity in business terms**, eventually. It gives you no **isolation**: other fans and services see every in-between state, so you design for it with statuses such as Pending and Held (a "semantic lock") rather than pretending it isn't there. And after the pivot, "undo" means a new business action, a refund, with its own cost and delay, not a rollback.

> **Mini-challenge:** an earlier version of the orchestrator above went straight from the `catch` to `RefundPayment`, without `MarkCancelling`. The PDF service comes back at 10:15:04 and `tickets-worker`'s retry runs at 10:15:07. Predict what the fan ends up with, and why one line fixes it.

<details><summary>Answer</summary>

A refund **and** a ticket. The booking was still Confirmed when the worker checked at 10:15:07, so it issued the ticket, while the orchestrator was refunding the card. The fan gets a free seat and MelaPass loses the money. Marking the booking **Cancelling first** closes the gap: from that moment, the worker's status check says no. That's the general rule for compensations that race with late work: change the state that late workers check **before** you start undoing. The worker's check and the status change must also be atomic in `booking-api` (for example, a conditional update on the status), or two replicas can still race.

</details>

**Use it when:**

- One business action changes data in two or more services, and you need "all or nothing" in business terms.
- Steps can fail for normal reasons (a declined card, sold-out stock), not just for bugs.
- You need to answer "where is this order right now?" quickly (pick orchestration).
- Your team can learn one workflow tool well. Cost is low at low volume on Flex Consumption.

**Avoid it when:**

- All the data lives in one database. Use a normal transaction; it is simpler and stronger.
- The steps cannot be undone and cannot be retried (then you need a different design, such as asking first and charging last).
- The flow is a pure fan-out where nobody waits for an answer. Plain publish/subscribe is enough.
- You need every reader to see every change instantly. Sagas are eventually consistent.

**Rule of thumb:** if a business action crosses a service boundary, write down its undo step before you write its do step.

> 🔗 **Deep dive:** [Design Patterns: Saga, choreography vs orchestration](#dp-saga/h-pattern-orchestration) covers pivots, isolation countermeasures and when choreography turns into spaghetti. [Design Patterns: Compensating Transaction](#dp-saga/h-pattern-compensating-transaction) goes deeper on undo steps. [Messaging: the checkout saga with Durable Functions](#messaging-failures/h-7-the-checkout-saga-with-durable-functions) shows a full implementation.

## Transactional outbox

### Transactional outbox: The Simple Concept

Picture a small post office counter in a village shop. You hand over a parcel and pay. The shopkeeper does two things: writes the sale in the till roll, and puts the parcel in the outgoing tray. The van comes at 4 p.m. and takes everything in the tray. Now imagine the shopkeeper instead runs out to the van with each parcel, the moment you pay. If the van has already gone, or the shopkeeper trips on the way, you have paid and your parcel is still on the counter. Nobody notices until you complain.

The **outgoing tray** is the outbox. The trick is that the sale and the parcel go into the same place, at the same moment, in one movement. The van (the **relay**) empties the tray later, as many times as it takes.

In software, the problem is called the **dual write**: one piece of code writes to two systems (a database and a message broker) and hopes both succeed. They can't share a transaction, so sometimes one works and the other doesn't. That is exactly how 37 fans paid and got no ticket.

The **transactional outbox** fixes it in two moves:

1. In the **same database transaction** that saves the order, also insert a row into an `Outbox` table that says "please publish `OrderPlaced` for booking ORD-58213". Either both rows are saved, or neither is.
2. A separate **relay** reads unsent rows from the `Outbox` table, publishes them to Service Bus, and marks them as sent.

| In the post office | In MelaPass |
|---|---|
| The till roll | The `Bookings` table in `sqldb-booking` |
| The outgoing tray | The `Outbox` table in the same database |
| Writing the sale and placing the parcel together | One SQL transaction for the booking row and the outbox row |
| The 4 p.m. van | The relay, a background loop in `booking-api` |
| The sorting office | Service Bus topic `orders` |
| Two copies of the same parcel arriving | A duplicate message, which consumers must ignore |

> **In plain English:** never "save, then send". Always "save the thing and the note to send it, together; send the note later".

**Where the analogy breaks:** a real van takes each parcel once. The software relay can take the same parcel twice: if it crashes after handing it over but before ticking it off, it can't tell, so it sends it again. A village post office would be embarrassed by that; an outbox is designed around it, which is why every receiver must be able to ignore a repeat.

### Transactional outbox: How It Works (The Flow)

Here is the outbox inside step 5 of the booking saga, when a paid booking is confirmed:

1. The saga calls **ConfirmOrder** on `booking-api`.
2. `booking-api` opens one SQL transaction on `sqldb-booking`. It sets the booking to **Confirmed** and inserts an `Outbox` row with type `OrderPlaced` and the message body as JSON. It commits. Both rows exist, or neither does.
3. The **relay** wakes up every half a second (illustrative). It reads the oldest unsent rows from `Outbox`, a batch of up to 50.
4. For each row, the relay sends a Service Bus message to the `orders` topic. It sets the message's `MessageId` to the outbox row's id.
5. Only after Service Bus says "got it" does the relay mark the row as sent (`SentUtc`).
6. Service Bus copies the message to each subscription: `tickets`, `email`, `loyalty` and `analytics`.

```text
        (1) ConfirmOrder
              |
              v
        +-------------+
        | booking-api |
        +-------------+
              | (2) ONE SQL transaction
              v
+-----------------------------+
| Azure SQL: sqldb-booking    |
|  Bookings      Outbox       |
|  Confirmed     OrderPlaced  |
+-----------------------------+
              ^
              | (3) read unsent rows
        +-------------+              +--------------+
        |    relay    | --(4) send-> | Service Bus  |
        +-------------+              | topic orders |
              |                      +--------------+
              | (5) mark sent               | (6)
              v                             v
        SentUtc is set           tickets  email  loyalty
                                 analytics
```

Read the diagram top to bottom, then left to right. The API never talks to Service Bus at all. It only talks to its own database. The relay is the only thing that talks to the broker, and it can retry for as long as it needs to.

Here is the same idea as a before-and-after, because this is the picture people remember:

```text
Without an outbox:
  save order  ---- OK ----> Azure SQL
  publish     ---- X  ----> Service Bus   (process died)
  result: paid order. no message. no ticket.

With an outbox:
  save order + message ---- one commit ----> Azure SQL
  relay later          ---- retry until OK -> Service Bus
  result: the message can be late but is never lost
```

The top half is the Monsoon Beats bug. The bottom half is the fix.

**When something goes wrong:**

- **The relay crashes after sending but before marking the row as sent.** When it restarts, it sends the same message again. This is the one duplicate the outbox cannot avoid. Two safety nets catch it. First, Service Bus **duplicate detection**, switched on for the topic, drops a second message with the same `MessageId` inside its detection window. Second, every consumer is **idempotent**: `tickets-worker` keeps a small "inbox" table of message ids it has already handled and skips repeats. Use both; the first is cheap, the second is your real guarantee.
- **Service Bus is down for five minutes.** Nothing is lost. Bookings still commit, and `Outbox` rows pile up. The relay retries with backoff, and when the broker comes back the backlog drains. Fans get their tickets a few minutes late. Rajendra watches one number: the **age of the oldest unsent row**, with an alert at 60 seconds (illustrative).
- **Two relays run at once** (for example, two replicas of `booking-api`). Both might grab the same rows. Either run the relay as a single leader (one replica holds a lease, for example a Blob Storage lease), or make each relay claim rows with a row lock that others skip. In SQL Server that is `UPDLOCK, READPAST`. Duplicates are still caught by the safety nets above, but you don't want to send everything twice.

**Edge cases and exceptions:**

- **One bad row stops the line.** If a single outbox row can never be sent (a body the broker rejects, say), the loop above throws on it every time, and every row behind it waits. Count attempts per row, and after a few failures mark it **Parked**, alert, and move on. Watching the oldest unsent row's age is what tells you this has happened.
- **Out of order, not lost.** Two transactions can commit in a different order from their `CreatedUtc` times, and a relay batch can be sent while an earlier transaction is still committing. Nothing is lost (the late row is picked up next time), but `OrderCancelled` can reach a consumer before `OrderPlaced`. Consumers that care must tolerate disorder, or you use Service Bus sessions keyed on the booking id.
- **A table that only grows.** Polling `WHERE SentUtc IS NULL` gets slower as sent rows pile up. A filtered index on unsent rows, and the clean-up job that deletes sent rows after a few days, keep the relay's query cheap.

> **Watch out!** The outbox gives you **at-least-once** delivery: every message arrives one or more times. It does not give you exactly-once. Exactly-once *effects* come from idempotent consumers, not from the broker.

### Transactional outbox: The Microsoft / Azure Stack

| Component in the flow | Azure service | Why this one | Alternative |
|---|---|---|---|
| Order and outbox tables | **Azure SQL Database** `sqldb-booking` on `sql-melapass-prod-uks` | One local ACID transaction covers both rows; the team already uses EF Core 10 | Azure Cosmos DB: write the order and the outbox item in one transactional batch in the same logical partition |
| API that writes both | `booking-api` on **Azure Container Apps** in `cae-melapass-prod-uks` | Owns the data | — |
| Relay | A `BackgroundService` inside `booking-api`, as a single leader | Simple, no extra service, easy to test | Azure Functions with the Azure SQL trigger (based on change tracking); Cosmos DB change feed as the relay; Debezium with change data capture; the Dapr outbox (check the current docs for each) |
| Broker | **Service Bus** `sb-melapass-prod-uks`, topic `orders`, duplicate detection on | Durable, supports `MessageId`-based duplicate detection and dead-letter queues | Event Grid (no built-in duplicate detection; consumers must dedupe) |
| Consumers' inbox | Each consumer's own database | Records handled message ids so repeats are harmless | Redis set with a TTL, if a rare repeat is acceptable |
| Secrets | **Managed identity** with Service Bus data roles; no connection strings | Nothing to leak or rotate | Key Vault `kv-melapass-prod-uks` for anything that truly needs a secret |
| Watching the relay | **Azure Monitor** alerts on a custom metric: oldest unsent row age | A growing outbox is the early warning | — |

```mermaid
flowchart LR
  saga["Durable Functions<br/>booking saga"] --> api["booking-api<br/>Azure Container Apps"]
  subgraph db["Azure SQL Database sqldb-booking"]
    orders["Bookings table"]
    outbox["Outbox table"]
  end
  api --> orders
  api --> outbox
  relay["Relay<br/>BackgroundService"] --> outbox
  relay --> sb["Service Bus<br/>topic orders"]
  sb --> tix["tickets-worker"]
  sb --> notify["notify-worker"]
  sb --> loyal["loyalty and analytics"]
  relay --> mon["Azure Monitor<br/>outbox age alert"]
```

**Build it: one transaction, one relay.** C# on .NET 10 with EF Core 10 and `Azure.Messaging.ServiceBus`. The `ServiceBusSender` is created once with `DefaultAzureCredential`.

```csharp
// Write side, inside ConfirmOrder: two rows, one SaveChanges, one transaction.
booking.Status = BookingStatus.Confirmed;
db.Outbox.Add(new OutboxMessage
{
    Id = Guid.NewGuid(),                 // becomes the Service Bus MessageId
    Type = "OrderPlaced",
    Body = JsonSerializer.Serialize(new OrderPlaced(booking.Id, booking.FanId)),
    CreatedUtc = DateTime.UtcNow
});
await db.SaveChangesAsync();             // both rows commit, or neither does

// Relay loop, in a BackgroundService that runs on one replica only.
while (!stop.IsCancellationRequested)
{
    var batch = await db.Outbox.Where(m => m.SentUtc == null)
        .OrderBy(m => m.CreatedUtc).Take(50).ToListAsync(stop);

    foreach (var m in batch)
    {
        await sender.SendMessageAsync(new ServiceBusMessage(m.Body)
        {
            MessageId = m.Id.ToString(), // duplicate detection uses this
            Subject = m.Type
        }, stop);
        m.SentUtc = DateTime.UtcNow;     // mark sent only after the broker said yes
    }
    await db.SaveChangesAsync(stop);
    if (batch.Count == 0) await Task.Delay(500, stop);
}
```

That is the whole pattern. Production code adds retries with backoff around the send, a clean-up job that deletes sent rows older than a few days, and the oldest-row metric.

> **Try this yourself:** run the relay locally, put a breakpoint just after `SendMessageAsync`, and stop the process there. Start it again and watch the same message go out twice. Then switch on duplicate detection for the topic and repeat. This five-minute test teaches the pattern better than any diagram.

#### The inbox: the other half of the promise

The outbox promises "at least once". The consumer turns that into "exactly once, in effect", with an **inbox**. Here's `tickets-worker` receiving `OrderPlaced` for ORD-58213, twice:

1. The message arrives with `MessageId` `7c1e…`. In **one** database transaction, the worker inserts `7c1e…` into its `ProcessedMessages` table (the id is the primary key) and inserts the ticket row. It commits, then completes the message.
2. The relay's duplicate arrives an hour later, after the detection window. The worker tries the same transaction. The insert into `ProcessedMessages` fails with a duplicate-key error, the whole transaction rolls back, and the worker completes the message without doing anything.

The trick is the same as the outbox, in reverse: the record of "I handled this" and the effect of handling it are saved **together**. If they were two separate writes, a crash between them would bring back exactly the problem the outbox solved.

### Transactional outbox: Real-World Use Case

**The problem.** Ganesh takes the 37 "paid, no ticket" fans personally. He finds the cause in an hour: Container Apps scaled `booking-api` in after the drop, and a replica was stopped between `SaveChangesAsync()` and `SendMessageAsync()`. In the monolith this never mattered, because ticket creation happened in the same database transaction as the order.

Pournima suggests the obvious fix. "Publish first, then save?" Sudhir draws the four outcomes on the board: both work; both fail; save works and publish fails (lost message); publish works and save fails (a ticket for an order that doesn't exist). "Swapping the order just swaps which bug you get," he says. "We need the two writes to become one write."

**The choice.** The team looks at three relays: a background loop in `booking-api`, the Azure SQL trigger for Azure Functions, and change data capture with Debezium. Ganesh likes the background loop because it is plain C# the whole team can read. Rajendra asks for one condition: a dashboard tile and an alert for the outbox's oldest unsent row. They agree to revisit the choice if the relay ever becomes a bottleneck.

Rupali asks whether the mobile app needs to change. It doesn't. The outbox lives entirely behind `booking-api`. The only visible difference is that a ticket can arrive a second later than before.

**The outcome.** In the Holi Colour Run drop (month 20):

| Measure | Monsoon Beats (before) | Holi Colour Run (after) |
|---|---|---|
| Confirmed bookings with no `OrderPlaced` message | 37 | 0 |
| Duplicate `OrderPlaced` messages caught by duplicate detection | not measured | 14 |
| Duplicates that reached a consumer and were skipped by its inbox | not measured | 2 |
| Typical delay from commit to message on the topic | instant (when it worked) | under 1 second at the 99th percentile |

**A worked throttle: the 40 seconds nobody noticed.** Here's what the relay's dashboard showed when Service Bus throttled at 10:02 (numbers illustrative, apart from the 3,100 rows from the review).

| Time | New bookings committed | Rows sent | Unsent rows | Oldest unsent row |
|---|---|---|---|---|
| 10:01:50 | about 80 a second | about 80 a second | under 50 | under 1 s |
| 10:02:00 | Service Bus starts returning "server busy" | almost 0 | climbing | climbing |
| 10:02:40 | Throttling ends | Relay sends in full batches | 3,100 at the peak | 40 s |
| 10:03:20 | about 80 a second | well above 80 a second, draining | back under 50 | under 1 s |

Bookings never slowed down, because `booking-api` only talked to its own database. The 60-second alert didn't fire, and that was correct: fans got their tickets up to 40 seconds late, which nobody notices on a drop day. Had the backlog kept growing for minutes, the alert would have woken Rajendra before a single fan complained.

Rajendra's favourite line in the post-drop review: "Service Bus was throttled for 40 seconds at 10:02. Nobody noticed. The outbox grew to 3,100 rows and drained in under a minute."

**In other industries:** most online shops use an outbox (or a database change feed doing the same job) so that "order saved" and "warehouse told" can never disagree. Banks use the same idea when a payment record and its notification must always match.

### Transactional outbox: Trade-offs (Pros & Cons)

| Pros | Cons |
|---|---|
| No lost messages: if the order is saved, the message will be sent | Messages can be sent twice, so every consumer must be idempotent |
| Uses the database transaction you already have; no distributed transaction | A small delay (milliseconds to seconds) between commit and publish |
| The API keeps working when the broker is down; the outbox absorbs the outage | One more table to clean up and one more loop to monitor |
| Easy to understand and test with plain code | Running several relays safely needs a leader or row locking |
| Works with Azure SQL, Cosmos DB (transactional batch or change feed) and others | The relay adds load to the database if it polls too often |

> **Boundary check:** the outbox guarantees one thing: if the business change committed, its message **will** be published, eventually. It doesn't guarantee when, in what order, or that anyone handles it correctly, and it only covers writes to **your** database. A call to an outside API, such as the card payment partner, can't join the transaction; you can only put a **command** for it in the outbox and let a worker make the call idempotently.

> **Mini-challenge:** a contractor adds a "venue welcome pack" to the `OrderPlaced` body for one venue: a 1.2 MB brochure encoded as text. On the next drop, ticket emails for **every** venue stop. No error appears in `booking-api`'s request logs. What happened, and what do you change?

<details><summary>Answer</summary>

At 1.2 MB, that venue's messages are over the broker's default size limit on either tier, so Service Bus rejects them. The relay loop throws on that row on every pass, and because it processes rows in `CreatedUtc` order, every later row waits behind it: head-of-line blocking. Requests still succeed, because the API only writes to its database, which is why the request logs look fine. The oldest-unsent-row alert is what fires. Fix the loop: catch per row, count attempts, **park** a row after a few failures and alert on parked rows, so one bad message can't hold up the rest. Then move the welcome pack out of the message: it's a job for a claim check.

</details>

**Use it when:**

- A service changes its own data **and** must tell others about it, and losing that message would cost money or trust.
- You use a broker that can't join your database transaction (which is almost every broker).
- Your team wants a simple, testable answer without new infrastructure. Cost is close to zero: one table and one loop.

**Avoid it when:**

- The message is a "nice to have", such as an analytics ping, and a rare loss is fine. Publish directly.
- The database itself already emits a reliable change stream you can consume (for example, the Cosmos DB change feed). Then the change feed *is* your relay, and a separate outbox table adds nothing.
- The service has no database write at all. There is nothing to be transactional with.

**Rule of thumb:** if you save something and then tell someone about it, save the "tell" in the same transaction.

> 🔗 **Deep dive:** [Messaging: the insight, make it one write](#messaging-outbox/h-the-insight-make-it-one-write) explains why distributed transactions won't save you. [Messaging: the relay as a single-leader BackgroundService](#messaging-outbox/h-3-the-relay-a-single-leader-backgroundservice) builds the production relay. [Messaging: the inbox, the outbox's twin](#messaging-outbox/h-the-inbox-the-outbox-s-twin) covers the consumer side.

## Cache-aside

### Cache-aside: The Simple Concept

**In plain English:** keep a quick copy of popular, slow-changing data close at hand. Look there first; only if it's missing, fetch the real thing, keep a copy, and set it to expire. When the real data changes, throw the copy away.

Think of a busy restaurant kitchen. The chef keeps the most-used sauces in small pots right by the stove. When an order needs tomato sauce, the chef looks in the pot first. If it's there, it takes two seconds. If the pot is empty, the chef walks to the walk-in fridge, fetches the big tub, and refills the pot on the way back. The next ten orders are fast again. Every evening the pots are emptied and washed, so nothing in them is ever more than a day old.

That is **cache-aside**, also called **lazy loading**. The application keeps a fast, temporary copy of data (the **cache**) next to it. On every read:

1. Look in the cache first.
2. If the data is there (a **hit**), use it.
3. If it isn't (a **miss**), read the real database (the **source of truth**), put a copy in the cache with an expiry time, and use it.

The application is in charge. The cache is a dumb, fast store that never talks to the database itself. That is the "aside" part: the cache sits to one side, and the code decides when to fill it and when to empty it.

Three words you'll need:

- **TTL (time to live)**: how long a cache entry lives before it expires on its own. The washed-pots rule.
- **Invalidation**: deleting a cache entry on purpose because the real data changed. Throwing out a pot of sauce because the recipe changed.
- **Stampede**: many requests miss the cache at the same moment and all rush to the database together. Every cook running to the walk-in fridge at once.

| In the kitchen | In MelaPass |
|---|---|
| Small pots by the stove | **Azure Managed Redis** `redis-melapass-prod-uks` |
| The walk-in fridge | `catalogue-api`'s own database |
| The chef checking the pot first | `catalogue-api` reading Redis before the database |
| Refilling the pot on a miss | Writing the value to Redis with a TTL after a database read |
| Washing pots every evening | TTL expiry |
| Throwing out a pot when the recipe changes | Deleting the key when a price band or venue changes |
| Every cook rushing to the fridge | A cache stampede on a hot key |

> **Aha!** In [Chapter 5](#arch-cqrs), the event page got a **read model** that is pushed into Cosmos DB and Redis by events, before anyone asks for it. Cache-aside is the opposite: it is **pulled** in lazily, on the first miss. Use the read model for the one page that must survive 50,000 views a minute. Use cache-aside for the long tail: thousands of artist pages, venue pages and price bands that are read often and changed rarely.

**Where the analogy breaks:** a chef can taste a pot and tell it's gone off. A cache can't tell that its copy is out of date; nothing in Redis knows the database changed. Only the TTL or your own invalidation code ends a stale entry's life, which is why both are needed.

### Cache-aside: How It Works (The Flow)

A fan opens the venue and price page for event 877, the Holi Colour Run in a city park:

1. The app calls `GET /events/877` through API Management to `catalogue-api`.
2. `catalogue-api` asks Redis for the key `catalogue:event:877:v1`. On a **hit**, it returns the value straight away. Done in about a millisecond.
3. On a **miss**, `catalogue-api` reads the event, venue and price bands from its database.
4. It writes the result to Redis with a TTL of 10 minutes plus a random 0–2 minutes (the **jitter**; more on that below), then returns it to the fan.

```text
 (1) GET /events/877
        |
        v
 +-------------+ (2) GET key       +---------------------+
 |             | ----------------> | Azure Managed Redis |
 | catalogue-  | <---------------- | redis-melapass-     |
 |    api      |   hit: done       |   prod-uks          |
 |             | ----------------> |                     |
 +-------------+ (4) SET with TTL  +---------------------+
     |     ^
 (3) |     | rows
miss v     |
 +-------------+
 |  catalogue  |
 |  database   |
 +-------------+
```

Read it as two loops. The top loop (steps 1 and 2) is the fast path that serves almost every request. The bottom loop (steps 3 and 4) runs only on a miss, and it refills Redis so the next request takes the fast path.

**Writes.** When Milind changes a price band in the admin screen, `catalogue-api` does two things in this order: (a) update the database, then (b) **delete** the Redis key. It deletes rather than overwrites, because the next reader will reload a fresh, complete copy. Deleting is also safe to repeat.

**The race that "database first, then delete" doesn't close.** Deleting on write is right, but there's a gap a careful reviewer will spot. Watch two requests overlap:

```mermaid
sequenceDiagram
  participant R as Fan request
  participant C as catalogue-api
  participant Redis as Azure Managed Redis
  participant DB as Catalogue database
  participant A as Admin change
  R->>C: GET event 877
  C->>Redis: GET key, a miss
  C->>DB: Read event 877, old price band
  A->>DB: Update price band
  A->>Redis: DELETE key
  C->>Redis: SET key with the OLD price band
  Note over Redis: Stale until the TTL ends
```

The reader fetched the old row just before the update, and wrote it into the cache just after the delete. Nothing is broken; it's timing. The stale value then lives until its TTL ends. That's the deepest reason prices have a 60-second TTL: the TTL is the **only** thing that bounds this race. Stronger fixes exist (delete the key again a second or two after the write, or store a version number with the value and refuse to overwrite a newer one), but for MelaPass's prices a short TTL plus "never charge from the cache" was enough.

**Choosing TTLs.** A TTL is a promise about how stale data is allowed to be. Ask Milind, not the code.

| Data | TTL (illustrative) | Also invalidate on change? | Why |
|---|---|---|---|
| Artist biography and photos | 24 hours | Yes | Changes a few times a year |
| Venue address, gates, accessibility notes | 1 hour | Yes | Rare changes, but must be right on the day |
| Event details and line-up | 10 minutes | Yes | Changes a few times a week |
| Price bands shown on the page | 60 seconds | Yes | Prices matter; keep staleness short |
| Live seat availability | Do not cache-aside | — | Changes every second in a drop; use the read model from Chapter 5 |
| The price you actually charge | **Never from a cache** | — | `booking-api` reads the source of truth at payment time |

**When something goes wrong:**

- **The stampede.** At 10:00:00, the hot key for the drop expires. In the same second, 2,400 requests miss and all query the database together. The database slows, requests pile up, and the page goes down at the worst possible moment.

```text
10:00:00  key event:877 expires

  req 1 --miss--+
  req 2 --miss--+
  req 3 --miss--+---> catalogue database   (melts)
  ...           |
  req 2400 -----+

With single-flight:
  req 1 --miss--> lock --> database --> SET key
  req 2..2400 --> wait 50 ms --> read key from Redis
```

The fix has four parts, and MelaPass uses all of them. (a) **Single-flight**: only the first request that misses rebuilds the key; the others wait a few milliseconds and read the fresh value. (b) **Jitter**: add a random few minutes to every TTL so keys don't all expire together (when many keys expire at once it is called a cache **avalanche**). (c) **Pre-warming**: a job loads the drop's keys into Redis at 09:45. (d) **Early refresh**: refresh a hot key in the background shortly before it expires.

- **Redis is down or slow.** Every request becomes a miss, and the database gets the full load at once. Wrap Redis calls in a short timeout and a circuit breaker ([Chapter 7](#arch-resilience)), and cap how many requests may fall through to the database. A slower page is better than a dead database.
- **A stale value survives.** The database update succeeded but the key deletion failed (a network blip). The TTL is the backstop: the stale value lives at most 60 seconds for prices. That is why short TTLs and invalidation go together.

**Edge cases and exceptions:**

- **Misses that never become hits.** A bot asking for events 1 to 1,000,000 that don't exist misses every time, and every miss hits the database. Cache "not found" too, briefly (say 30 seconds), and let the WAF rate limit handle the bot.
- **One key, too hot.** On drop morning, one event key can get tens of thousands of reads a second, all on one Redis shard. A small in-process cache in front (HybridCache's local layer, a few seconds long) takes most of that load off Redis.
- **A deploy changes the shape.** New code adds a field to `EventDetails`, but the cache still holds values written by the old code. Bump the version in the key (`:v1` to `:v2`) with any change to the cached shape, so old and new code never read each other's values.
- **Memory fills up.** When Redis runs out of memory, it evicts keys under its eviction policy, and the hit ratio drops for reasons that look like a bug. Watch evictions as well as the hit ratio, and size for the working set of the busiest hour.

#### TTLs in numbers: why short isn't expensive

People fear that a short TTL means a low hit ratio. For hot data, the sums say otherwise. Take the 300 hot catalogue keys from the use case below, and 3,000 page reads a second across them on drop morning (illustrative).

| TTL | Database reads a second, at most | Hit ratio |
|---|---|---|
| No cache | 3,000 | 0% |
| 10 minutes | 300 keys ÷ 600 s = 0.5 | over 99.9% |
| 60 seconds | 300 keys ÷ 60 s = 5 | over 99.8% |
| 5 seconds | 300 keys ÷ 5 s = 60 | about 98% |

For a hot key, the database sees **one read per key per TTL**, however many fans are reading. So cutting the price-band TTL from 10 minutes to 60 seconds cost five reads a second; it bought a ten-times-smaller stale window. The sums only turn against you for the long tail, where a key is read less often than once per TTL, and there a cache barely helps at any TTL. The 97% hit ratio in the outcome table is lower than these figures because the long tail is real.

### Cache-aside: The Microsoft / Azure Stack

| Component in the flow | Azure service | Why this one | Alternative |
|---|---|---|---|
| The cache | **Azure Managed Redis** `redis-melapass-prod-uks`, Balanced tier (4:1 memory to vCPU) | The current Redis service on Azure; in-memory, very fast, supports Entra ID sign-in | In-process memory cache for tiny, per-replica data. Do not pick Azure Cache for Redis for new work: it is retiring (Basic, Standard and Premium after 2028-09-30; Enterprise tiers after 2027-03-31) |
| The app doing cache-aside | `catalogue-api` on **Azure Container Apps** | Owns the catalogue data, so it owns invalidation | — |
| Source of truth | `catalogue-api`'s own database (Azure SQL Database) | Strong, durable, but slower and more expensive per read | Azure Cosmos DB |
| Static pages and images | **Azure Front Door** `afd-melapass` caching | Artist photos and static pages are cached at the edge, before they reach Azure at all | — |
| Network | **Private Endpoint** for Redis in the Container Apps virtual network | Redis is never exposed to the internet | — |
| Identity | **Managed identity** with Entra ID authentication to Redis | No access keys in config | Access keys stored in Key Vault `kv-melapass-prod-uks` |
| Watching it | **Azure Monitor** metrics: hit ratio, server load, memory used, evictions | A falling hit ratio is the early warning | — |

Azure Managed Redis has three in-memory tier families: Memory Optimized (8:1 memory to vCPU), Balanced (4:1) and Compute Optimized (2:1). Flash Optimized, which mixes RAM and NVMe, is in preview. For a catalogue cache with modest values and lots of reads, Balanced is a sensible start; measure, then change.

```mermaid
flowchart LR
  fan["Fan browser or app"] --> afd["Azure Front Door<br/>edge cache for static files"]
  afd --> apim["Azure API Management"]
  apim --> cat["catalogue-api<br/>Azure Container Apps"]
  cat --> redis["Azure Managed Redis<br/>redis-melapass-prod-uks"]
  cat --> sql["Azure SQL Database<br/>catalogue data"]
  admin["Admin screen<br/>price change"] --> cat
  cat --> pe["Private Endpoint"]
  pe --> redis
  redis --> mon["Azure Monitor<br/>hit ratio and evictions"]
```

**Build it: read through, delete on write.** C# on .NET 10 with `StackExchange.Redis`. The `IDatabase` is created once at start-up and signs in with `DefaultAzureCredential` through the Entra ID extension (shape only — check the current Azure Managed Redis docs).

```csharp
public async Task<EventDetails?> GetEventAsync(int id)
{
    var key = $"catalogue:event:{id}:v1";            // version in the key

    // 1. Try Redis first.
    var cached = await redis.StringGetAsync(key);
    if (cached.HasValue)
        return JsonSerializer.Deserialize<EventDetails>(cached.ToString());

    // 2. Miss: read the source of truth.
    var evt = await db.Events.AsNoTracking()
        .Include(e => e.PriceBands).SingleOrDefaultAsync(e => e.Id == id);
    if (evt is null) return null;

    // 3. Store a copy with TTL plus jitter, so keys don't expire together.
    var ttl = TimeSpan.FromMinutes(10)
            + TimeSpan.FromSeconds(Random.Shared.Next(0, 120));
    await redis.StringSetAsync(key, JsonSerializer.Serialize(evt), ttl);
    return evt;
}

public async Task ChangePriceBandAsync(int eventId, PriceBand band)
{
    db.PriceBands.Update(band);
    await db.SaveChangesAsync();                       // 1. database first
    await redis.KeyDeleteAsync($"catalogue:event:{eventId}:v1"); // 2. then delete
}
```

This snippet has no stampede protection. In real .NET code, look at **HybridCache** (`Microsoft.Extensions.Caching.Hybrid`). It wraps a fast in-process cache and a shared cache like Redis, and makes concurrent misses for the same key wait for one rebuild. Check the current docs for its options.

> **Interview tip:** when asked "how do you keep a cache consistent?", don't say "you can't". Say: "database first, then delete the key; a short TTL as the backstop; never read money from the cache; and single-flight on hot keys." That answer covers the four things interviewers listen for.

### Cache-aside: Real-World Use Case

**The problem.** During the Monsoon Beats drop, `catalogue-api`'s database sat at 98% CPU for 40 minutes. Rajendra pulled the query statistics: 92% of all reads were the same 300 artist, venue and event pages. Pournima asked what beginners always ask: "Why not just buy a bigger database?"

Sudhir answered with a picture. "A bigger database is like hiring a second fridge because your cooks keep walking to it. You'd pay for that fridge all week, for one busy hour on Saturday. The pots by the stove are cheaper, and they make every order faster, not just the busy ones."

**The choice.** Ganesh added cache-aside to the five busiest `catalogue-api` endpoints, with the TTL table above. Milind signed off on the staleness limits. Rajendra added a dashboard tile for the hit ratio and an alert if it falls below 85%. Rupali asked for one thing for the mobile app: small responses. The cached value became a slim, phone-friendly shape rather than the full database row, which cut payloads by about 60%.

**A lesson on the way.** In the first week, Milind changed an early-bird price band from £35 to £40 at 09:50, ten minutes before the Holi Colour Run went on sale. The invalidation code had a bug and didn't delete the key. For eight minutes, the page showed £35. The checkout charged £40, because `booking-api` always reads the real price. About 60 fans saw two different prices and some complained. Nobody was overcharged, because money was never read from the cache. The team fixed the bug, cut the price-band TTL from 10 minutes to 60 seconds, and Milind added a rule: no price changes in the 30 minutes before a drop.

**The outcome.** In the Holi Colour Run drop (month 20), with the pre-warm job running at 09:45:

| Measure | Monsoon Beats (before) | Holi Colour Run (after) |
|---|---|---|
| Catalogue database CPU at peak | 98% | 18% |
| Cache hit ratio | — | 97% |
| Venue page time at the 95th percentile | 4.8 seconds | 120 ms |
| Stampedes on the drop key | — | 0 (pre-warmed, single-flight) |

**In other industries:** most online shops cache product pages this way: reads are huge, changes are rare, and a few seconds of staleness is fine, while the basket and checkout always read the real price and stock.

### Cache-aside: Trade-offs (Pros & Cons)

| Pros | Cons |
|---|---|
| Huge read speed-up for data that is read often and changed rarely | Stale data is possible; you must decide how stale is acceptable |
| Protects the database, so you can run a smaller one | Invalidation bugs are easy to write and hard to spot |
| Only data that is actually read gets cached, so memory is used well | The first read after expiry is slow (a miss), and hot misses can stampede |
| If Redis fails, the app still works, just slower (if you planned for it) | One more service to pay for, secure, size and monitor |
| Simple to add to one endpoint at a time | Caching the wrong thing (live seats, prices you charge) causes real harm |

> **Boundary check:** cache-aside makes reads fast and cheap; it never makes them **correct**. Every read can be up to one TTL out of date, by design and by the race above. It does nothing for write-heavy data or data with a low hit ratio, and when Redis fails, its failure mode is the database you were protecting, so the fallback needs a limit too.

> **Mini-challenge:** Ganesh adds `AccessibilityNotes` to `EventDetails` and deploys `catalogue-api` at 14:00. Until about 14:12, venue pages show no accessibility notes, even when served by the new replicas. Nobody touched the database. Why, and which character in the code above would have prevented it?

<details><summary>Answer</summary>

The new replicas read cached values that the **old** code wrote, in the old shape. JSON deserialisation quietly fills the missing field with null, so the pages show no notes until those keys expire (10 minutes plus up to 2 of jitter: about 14:12). The fix is the version in the key: change `catalogue:event:{id}:v1` to `:v2` in the same release, and new code reads only values written by new code. The old keys just age out.

</details>

**Use it when:**

- The same data is read far more often than it is written (10 reads per write or more is a good sign).
- A little staleness is acceptable, and the business has agreed how much.
- The database is the bottleneck, or reads are expensive (joins, cross-service calls).
- You want a cheap, gradual improvement without changing how data is written.

**Avoid it when:**

- The data changes every second and must be exact, like live seat counts in a drop. Use a pushed read model or read the source.
- The data is money or permissions at the moment of decision. Always read the source of truth.
- Every request asks for something different (low hit ratio). The cache just adds a hop.
- The team can't commit to monitoring hit ratio, memory and evictions.

**Rule of thumb:** cache what is read often, changed rarely and safe to be a little old, and never charge a fan from a cache.

> 🔗 **Deep dive:** [Services: caching, the cheapest speed-up and the easiest way to show wrong data](#services-data/h-caching-the-cheapest-speed-up-and-the-easiest-way-to-show-wrong-data) covers patterns beyond cache-aside. [System Design: the cache stampede](#sd-caching/h-6-failure-mode-1-the-cache-stampede-thundering-herd) and [Stampede fixes](#sd-caching/h-stampede-fixes) go deep on hot keys. [Services: code for caching with Azure Managed Redis](#services-data/h-code-caching-with-azure-managed-redis) has a fuller example.

## Claim check

### Claim check: The Simple Concept

Think about a cloakroom at a theatre. You arrive with a heavy winter coat and a big bag. You don't carry them into your seat. You hand them over at the cloakroom, and you get a small numbered ticket. During the show, you carry only the ticket. Afterwards, you hand the ticket back and get your coat. The ticket is tiny, but it points to something big that is kept safely somewhere else.

That is the **claim check** pattern. When a message would carry a large file, you:

1. Put the large file in a store built for large files (on Azure, **Blob Storage**).
2. Send a small message that carries only a **reference** to it (a "claim check"): where it is, which version, how big.
3. Let each receiver use the reference to fetch the file itself, when and if it needs it.

Message brokers are built for many small messages, moving fast. Blob Storage is built for big files, kept cheaply. The claim check lets each do the job it is good at.

| In the cloakroom | In MelaPass |
|---|---|
| The heavy coat | A venue seat-map file (14 MB of JSON for a big arena) |
| The cloakroom | Blob Storage in `stmelapassproduks`, container `seat-maps` |
| The numbered ticket | A small event or message with the blob's URL, version and size |
| Carrying only the ticket into the show | The message travels through the broker at about 1 KB |
| Handing the ticket back for the coat | The receiver downloads the blob by URL, with its managed identity |
| The cloakroom attendant who checks your ticket | Azure role-based access: only services with read permission can fetch it |

**Why not just send the file?** Brokers have a hard cap on message size. For Azure Service Bus:

| Service Bus tier | Maximum message size |
|---|---|
| Standard | 256 KB |
| Premium | 1 MB by default; can be raised to up to 100 MB per entity when sending over AMQP (1 MB over HTTP) |

Even where large messages are allowed, they are a poor fit. Every retry, every redelivery after a failed handler and every subscriber moves the whole file again. Big messages slow the queue for the small, urgent ones behind them. And they cost broker capacity that you pay for whether you use it or not.

> **In plain English:** messages should say "something happened, and here is where to look". They shouldn't carry the thing itself when the thing is big.

**Where the analogy breaks:** a cloakroom keeps your coat until you come back, however late. Blob Storage keeps a file only as long as its lifecycle rules say, so a claim check can point at a coat that's already gone. And a copied cloakroom ticket is useless to a thief without your face; a copied SAS link works for anyone, which is why the links are short-lived and narrow.

### Claim check: How It Works (The Flow)

A big arena signs up with MelaPass. Its seat map is a 14 MB JSON file: 25,000 seats with positions, price zones, accessibility tags and sight-line notes. Here is how it flows now:

1. Venue staff open the venue portal and ask `catalogue-api` for an upload link.
2. `catalogue-api` returns a **short-lived SAS link** (a shared access signature: a URL that allows one upload to one blob name for 15 minutes, signed with a user delegation key). This is the **valet key** pattern: the big file never passes through `catalogue-api` at all.
3. The venue's browser uploads the file straight to Blob Storage as `seat-maps/42/v7.json`. Every new version gets a **new name**; old versions are never overwritten.
4. When the upload completes, the storage account's **Event Grid system topic** raises a `BlobCreated` event. The event carries the blob's URL, size and ETag (a version fingerprint), but not the file. It is the claim check, and Azure writes it for you.
5. Event Grid pushes the event to two subscribers: `booking-api`, which owns the seat ledger, and a function in `func-melapass-tickets-prod-uks` that makes small, phone-sized seat-map tiles for the mobile app.
6. Each subscriber reads the blob by its URL, using its own managed identity, and does its own job.

```text
 Venue staff
     | (1) ask for an upload link
     v
 +-------------+
 | catalogue-  | (2) short-lived SAS link
 |    api      | back to the venue
 +-------------+
 Venue staff -(3) upload->  +-------------------+
                            | Blob Storage      |
                            | stmelapassproduks |
                            | seat-maps/42/v7   |
                            +-------------------+
                                      |
                   (4) BlobCreated:   |
                   URL and size only  v
                            +-------------------+
                            | Event Grid        |
                            | system topic      |
                            +-------------------+
                               |             |
                           (5) |         (5) |
                               v             v
                        +-------------+ +-------------+
                        | booking-api | | Function    |
                        | seat ledger | | phone tiles |
                        +-------------+ +-------------+
              (6) each one reads the blob by its URL
```

Walk through it: the only big arrow is step 3, straight from the venue into Blob Storage. Everything after that moves a few hundred bytes. The two receivers each fetch the file in their own time, and a slow one never holds up the other.

The same idea in one picture, for when you build your own message:

```text
Message with the file inside:
  [ header | 14 MB seat map ..................... ]
  too big for the broker. Rejected.

Message with a claim check:
  [ header | url: seat-maps/42/v7  size: 14 MB ] = 1 KB
  the 14 MB file waits in Blob Storage
```

If you send your own Service Bus message instead of using Event Grid, the body is just that small reference: the URL, the version, the size and ideally a hash so the receiver can check the file it downloaded.

**When something goes wrong:**

- **The blob is gone when the receiver arrives.** A lifecycle rule deleted old seat maps after 7 days, but a receiver was down for longer, or the version was replaced. Fixes: never overwrite (new name per version), keep blobs longer than your longest possible message delay (MelaPass keeps seat maps for 400 days, illustrative), and have receivers treat "blob not found" as a clear, logged error, not a crash loop.
- **The same event arrives twice.** Event Grid delivers at least once, like Service Bus. `booking-api` records "imported seat-maps/42/v7 with this ETag" and skips repeats. Same idempotency idea as the outbox.
- **A receiver isn't allowed to read the blob.** This shows up as `403 Forbidden` on the download. Give each receiver's managed identity the **Storage Blob Data Reader** role on the `seat-maps` container only, not the whole account.

**Edge cases and exceptions:**

- **Events out of order.** A venue uploads v7, spots a mistake and uploads v8 a minute later. Event Grid doesn't promise order, so `booking-api` may receive v8 first. If it imports whatever arrives, v7 can overwrite v8. Keep "latest imported version" per venue and ignore anything older.
- **A file that's wrong, not missing.** Invalid JSON, a seat map with 25,000 seats and no price zones, or a 2 GB file. SAS links can't cap upload size, so check the size in the event **before** downloading, validate the content, and mark the version **Rejected** with a reason the venue can read. Consider malware scanning for files from outside parties (check the current docs for Defender for Storage).
- **Slow processing behind a push.** Event Grid waits only a short time for a handler to answer, then retries (check the current docs for the timeout). Making tiles for a huge arena can take longer. Accept the event quickly, put a small job on a queue, and do the heavy work there.

> **Watch out!** A SAS link is a bearer token: anyone who has it can use it. Keep SAS links short-lived, scoped to one blob and one action (write, or read), and signed with a user delegation key rather than the account key.

### Claim check: The Microsoft / Azure Stack

| Component in the flow | Azure service | Why this one | Alternative |
|---|---|---|---|
| The cloakroom | **Azure Blob Storage** in `stmelapassproduks`, container `seat-maps` | Built for large files; cheap; tiers and lifecycle rules; zone-redundant options | Azure Files (for SMB shares, not needed here) |
| Upload link | **User delegation SAS**, issued by `catalogue-api` with its managed identity | Big uploads go straight to storage, not through the API | Upload through the API (fine for small files only) |
| The claim check | **Azure Event Grid** system topic on the storage account, `BlobCreated` events | Azure raises the event automatically after a successful upload; Basic tier system topics push to handlers | A Service Bus message you send yourself, with the reference as its body |
| Receiver 1 | `booking-api` on **Azure Container Apps** (Event Grid webhook) | Owns the seat ledger, so it imports the seat map | — |
| Receiver 2 | **Azure Functions** `func-melapass-tickets-prod-uks`, Event Grid trigger | Spiky work that runs only when a venue uploads; cheap at low volume on Flex Consumption | A Container Apps job |
| Delivery to phones | **Azure Front Door** `afd-melapass` caching the small tiles | Rupali's app downloads a 180 KB tile instead of 14 MB | — |
| Access control | **Managed identity** with Storage Blob Data Reader / Contributor roles | No account keys anywhere | — |

```mermaid
flowchart LR
  venue["Venue portal"] --> cat["catalogue-api<br/>Azure Container Apps"]
  cat --> venue
  venue --> blob["Storage Account<br/>stmelapassproduks seat-maps"]
  blob --> eg["Azure Event Grid<br/>system topic"]
  eg --> book["booking-api<br/>seat ledger import"]
  eg --> func["Azure Functions<br/>phone tiles"]
  book --> blob
  func --> blob
  book --> cosmos["Azure Cosmos DB<br/>seat-events"]
  func --> afd["Azure Front Door<br/>tiles for the app"]
```

**Build it: upload once, pass a reference.** C# on .NET 10 with `Azure.Storage.Blobs` and the Functions isolated worker model. Shape only — check the current docs for the Event Grid trigger types.

```csharp
// catalogue-api side (or the venue's browser with a SAS link):
// store the big file under a NEW name for each version.
var blob = new BlobClient(
    new Uri($"https://stmelapassproduks.blob.core.windows.net/seat-maps/{venueId}/v{version}.json"),
    new DefaultAzureCredential());
await blob.UploadAsync(seatMapStream, overwrite: false); // never overwrite a version

// Receiver: a function triggered by the small BlobCreated event.
[Function("MakeSeatMapTiles")]
public async Task Run([EventGridTrigger] EventGridEvent evt)
{
    var data = evt.Data.ToObjectFromJson<StorageBlobCreatedEventData>();
    // The event holds the URL, size and ETag. Not the 14 MB file.
    if (await tiles.AlreadyBuiltAsync(data.Url, data.ETag)) return; // idempotent

    var source = new BlobClient(new Uri(data.Url), new DefaultAzureCredential());
    await using var stream = await source.OpenReadAsync();  // fetch the coat
    await tiles.BuildAndUploadAsync(stream, data.Url, data.ETag);
}
```

> **Try this yourself:** create a Service Bus queue on the Standard tier and try to send a 300 KB message. Read the error. Then upload the same file to a blob container and send a message with only its URL. Compare how long each takes and how big each message is in the portal.

#### Why not just split the file into small messages?

Ganesh's second idea, after gzip, was to chop the 14 MB file into 60 messages of about 240 KB each and glue them back together on the other side. It fits the size limit. It's still a bad trade:

- **Reassembly is a new system.** The receiver must collect all 60 parts, in any order, hold them somewhere, and know when it has them all.
- **Partial failure is the normal case.** Part 37 is dead-lettered. Now 59 parts sit waiting, and someone has to decide whether to wait, re-send, or give up.
- **Nothing gets smaller.** Every redelivery and every subscriber still moves the parts, and the queue is still clogged for the small, urgent messages.

The claim check gives you all of that for free: Blob Storage stores the file in one piece, the upload either completes or it doesn't, and the message stays at about 1 KB. Splitting large data into messages makes sense only for true streams, where each part is useful on its own, and those belong on Event Hubs rather than a queue.

### Claim check: Real-World Use Case

**The problem.** In month 20, a big arena joins MelaPass for the **Riverside T20** final next season. Its seat map is 14 MB. The venue sync job, written in a hurry in month 12 when seat maps were 40 KB, put the whole file inside a Service Bus message. The broker rejected it, and the job retried all weekend. Three venues had no seat map, and Milind couldn't open sales.

Ganesh tried gzip first. The file shrank to 2.1 MB, still too big. Pournima found the Premium tier setting that allows up to 100 MB per entity. "Can't we just turn that up?"

Sudhir didn't say no. "You could. Then think about what happens next. The `tickets` subscription doesn't care about seat maps, but now big messages sit in the same namespace as our drop-day traffic. A handler fails and the broker redelivers 14 MB, ten times. And next year the stadium's map is 40 MB. The broker is the post van, not the warehouse."

**The choice.** The team moved seat maps to Blob Storage with the valet-key upload, versioned names, and Event Grid's `BlobCreated` event as the claim check. Rupali joined in, because she had her own problem: the mobile app had been downloading the full seat map, which was painful on a phone at a crowded station. The tile function gave her small, per-section files cached at Front Door.

**The outcome.**

| Measure | Before | After |
|---|---|---|
| Largest message on Service Bus from seat maps | 14 MB (rejected) | No seat-map messages at all; Event Grid events of about 1 KB |
| Time from venue upload to seat ledger ready | Never (failed) | About 40 seconds |
| Seat-map download on the phone app | 14 MB | 180 KB per section tile |
| Versions kept for audits and disputes | None | Every version, by name |

**A worked upload, by the bytes.** Here is what actually moved when the arena uploaded v7 (sizes from the table above, times illustrative).

| Step | What moves | Size | Through |
|---|---|---|---|
| Ask for an upload link | A request and a SAS URL | under 2 KB | `catalogue-api` |
| Upload | The seat map | 14 MB | Straight to Blob Storage |
| `BlobCreated` | URL, size, ETag | about 1 KB | Event Grid |
| Import to the seat ledger | The seat map, read once | 14 MB | Blob Storage to `booking-api` |
| Make phone tiles | The seat map, read once; tiles written | 14 MB in, about 180 KB per tile out | Blob Storage to the function |
| A fan opens the arena on the app | One section tile | 180 KB | Front Door's cache |

The 14 MB file crosses the network three times in total, each time by a service that needs it. Not one byte of it goes through Service Bus or `catalogue-api`.

Ujwala's comment in the review: "So the fix was to stop posting the sofa and post the address instead."

**In other industries:** most insurance and claims systems send a "document uploaded" message with a link while the scanned PDFs stay in storage. Video platforms do the same: the upload goes to storage and only a "new video at this address" message starts the processing pipeline.

### Claim check: Trade-offs (Pros & Cons)

| Pros | Cons |
|---|---|
| Messages stay small and fast, so the broker stays healthy for urgent traffic | Two systems to manage instead of one (broker plus storage) |
| No hard limit on file size; Blob Storage handles very large files cheaply | The file and the message can drift apart (deleted blob, wrong version) |
| Each receiver fetches the file only if and when it needs it | Extra latency: a second network call to fetch the file |
| Versioned blobs give a free audit trail | Security now spans two places: broker permissions and blob permissions |
| Cheaper than paying for a broker tier sized for big messages | Lifecycle rules need thought, or you keep files for ever (cost) or delete them too soon (errors) |

> **Boundary check:** a claim check separates **what happened** from **the data itself**, so they can drift apart: the blob can be deleted, replaced or unreadable when the receiver arrives. It adds a second permission model and a second network call. For payloads of a few KB it's pure overhead; for files that must arrive atomically with the message, it's the wrong tool.

> **Mini-challenge:** a venue uploads seat map v7 at 11:00:00 and v8 at 11:00:40. Because of a retry, `booking-api` receives the v8 event at 11:00:42 and the v7 event at 11:00:45. It imports whatever arrives. What seat map does the arena have at 11:01, and what's the one-line rule that prevents it?

<details><summary>Answer</summary>

v7, the older and wrong one: it arrived last and overwrote v8. The import isn't wrong, only the order is. The rule: **only move forward**. `booking-api` stores the highest version it has imported for each venue and ignores any event with a lower version. Because every version has its own blob name, the version number is right there in the URL, so the check costs nothing.

</details>

**Use it when:**

- A message would carry a file bigger than a few hundred KB, or bigger than the broker allows.
- Several receivers need the same big file, or some receivers don't need it at all.
- You want to keep versions of the file for audit or replay.
- The file is created by an outside party (a venue, a partner) and can be uploaded straight to storage.

**Avoid it when:**

- The payload is small (a few KB). The extra hop adds latency and moving parts for nothing.
- The receiver must have the data atomically with the message and you can't tolerate "blob not found" at all.
- Your receivers can't reach the storage account (for example, a partner outside your network with no way to grant access).

**Rule of thumb:** if the payload is bigger than the envelope, put the payload in Blob Storage and post the address.

> 🔗 **Deep dive:** [Design Patterns: Claim Check](#dp-claim-check-async/h-pattern-claim-check) covers the mechanics and boundaries, and [Valet Key](#dp-claim-check-async/h-pattern-valet-key) covers the upload link. [System Design: big files belong in blob storage, not in your API](#sd-data-pipelines/h-part-a-big-files-belong-in-blob-storage-not-in-your-api) shows the upload side at scale.

## Common mistakes

| # | The mistake | Why it hurts | The fix |
|---|---|---|---|
| 1 | Writing a saga step without its compensation ("we'll add the undo later") | The first real failure leaves data half-done, like the 1,180 stuck seats | Design the undo step in the same pull request as the do step, and test the failure path first |
| 2 | Compensations that are not idempotent | A retried refund refunds twice; a retried release frees a seat someone else just bought | Key every step and compensation by booking id, and check "already done?" before acting |
| 3 | Doing I/O inside a Durable Functions orchestrator (HTTP calls, `DateTime.UtcNow`, random numbers) | Replay produces different results and the orchestration breaks in strange ways | Keep the orchestrator deterministic; put all I/O in activities; use the context's own clock |
| 4 | "Save, then publish" without an outbox | Lost messages whenever a process dies between the two calls | Save the message in the same transaction; let a relay publish it |
| 5 | Assuming the outbox gives exactly-once delivery | Duplicates slip through and are processed twice | Turn on Service Bus duplicate detection **and** make every consumer idempotent with an inbox |
| 6 | Caching data that must be exact (live seats, the price you charge) | Fans see wrong availability or wrong prices at the moment of decision | Cache only data that is safe to be a little old; read money and stock from the source of truth |
| 7 | Same TTL for every key, no stampede protection | Keys expire together and the database melts at 10:00:00 | Add jitter, pre-warm before drops, and use single-flight (for example HybridCache) on hot keys |
| 8 | Overwriting the same blob name in a claim check | A receiver reads a newer file than the message described, or a half-replaced one | Give every version a new blob name, and include the version or ETag in the message |
| 9 | Resetting a saga's status after starting its compensations | Late workers slip into the gap and act on a booking that is being undone | Change the status that late work checks **before** the first compensation runs |
| 10 | Saving the inbox record and the effect in separate writes | A crash between them either repeats the effect or loses it | Insert the handled message id and the effect in one transaction |

## Key takeaways

- When one business action spans several services, there is no single transaction. A **saga** replaces it with small local steps, each with a **compensation**.
- **Orchestrate** sagas that have an order, deadlines and compensations (Durable Functions). **Choreograph** simple fan-out where nobody waits (Service Bus topics). Most systems use both.
- The payment is the **pivot**: before it, give up freely; after it, push forward and refund only as a last resort.
- "Save, then publish" loses messages. The **transactional outbox** saves the message with the data in one transaction, and a relay publishes it later.
- The outbox gives **at-least-once** delivery. Pair it with Service Bus duplicate detection and idempotent consumers.
- **Cache-aside** reads Redis first and the database only on a miss. Choose TTLs with the business, delete keys on writes, and never charge from a cache.
- Protect hot keys from **stampedes** with jitter, pre-warming and single-flight.
- Use **Azure Managed Redis** for new designs. Azure Cache for Redis is retiring.
- **Claim check**: big files go to Blob Storage; messages carry only a reference. Service Bus caps messages at 256 KB on Standard and 1 MB by default on Premium (up to 100 MB per entity over AMQP).
- All four patterns depend on the same habit: **make every receiver safe to run twice**.

## Check yourself

**1. Pournima says, "A saga is just a distributed transaction with extra steps." What is the key difference?**

<details><summary>Answer</summary>

A distributed transaction locks everything until all parts commit together, so nobody ever sees a half-done state. A saga commits each step for real, straight away, in its own service. Other people can see the in-between state (a seat shown as held). If a later step fails, the saga runs compensations that undo earlier steps in business terms, such as a refund. So a saga is eventually consistent, and a distributed transaction aims to be instantly consistent.
</details>

**2. In the booking saga, the card is declined. Which compensations run, and in what order?**

<details><summary>Answer</summary>

Only one: **ReleaseSeat**, which appends `SeatReleased`. The payment step failed, so there is nothing to refund, and the ticket step never started. Compensations run only for the steps that already succeeded, newest first. If the ticket step had failed after a successful payment, the order would be: refund (`RefundRequested`, then `RefundCompleted`), then release the seat.
</details>

**3. The relay sends `OrderPlaced`, then crashes before marking the row as sent. What happens next, and what stops a fan getting two tickets?**

<details><summary>Answer</summary>

When the relay restarts, it sends the same message again, because the row still looks unsent. Two safety nets stop a double ticket. Service Bus duplicate detection drops the second message if it has the same `MessageId` and arrives inside the detection window. And `tickets-worker` keeps an inbox of handled message ids and skips any it has already processed. The second one is the real guarantee.
</details>

**4. Milind wants live seat availability cached for 30 seconds to save database load during a drop. What do you tell him?**

<details><summary>Answer</summary>

Not with cache-aside. Seat availability changes every second in a drop, and a 30-second-old answer means fans pick seats that are already gone, which leads to failed bookings and angry fans. Use the pushed read model from Chapter 5 for the event page, which events keep up to date, and have `booking-api` check the seat ledger for the real answer when a fan tries to hold a seat. Cache-aside is for data that is safe to be a little old.
</details>

**5. A partner wants to send MelaPass 30 MB event-poster packs. They suggest the Premium tier of Service Bus, "because it allows 100 MB". What is your answer?**

<details><summary>Answer</summary>

It is technically possible on Premium over AMQP if you raise the entity limit, but it is the wrong tool. Every redelivery and every subscriber moves 30 MB again, and big messages slow down the small, urgent ones. Use a claim check instead: the partner uploads the pack to Blob Storage with a short-lived SAS link, and the message (or Event Grid's `BlobCreated` event) carries only the URL, version and size.
</details>

**6. A booking's payment capture times out at minute 9 of its 10-minute seat hold. The partner confirms the capture at minute 12. What must happen, and which step checks it?**

<details><summary>Answer</summary>

The hold expired at minute 10, so the seat may already belong to someone else. When the saga resumes with "captured", `ConfirmOrder` must check that the seat is still held **by this booking** before confirming. If it is, confirm as normal. If it isn't, the saga runs the refund path and tells the fan honestly. Confirming without the check would sell one seat twice.

</details>

**7. `catalogue-api` serves 400 hot event keys, each read hundreds of times a second during a drop. Milind wants the price-band TTL cut from 60 seconds to 10. Roughly how many extra database reads a second does that cost at most, and is it worth it?**

<details><summary>Answer</summary>

At most one read per key per TTL: 400 ÷ 60 ≈ 7 a second today, 400 ÷ 10 = 40 a second after. About 33 extra reads a second, which a catalogue database barely notices. In return, the worst-case stale price shrinks from a minute to ten seconds. Usually worth it for prices. The real limit isn't the hot keys; it's making sure single-flight still protects each key when it expires.

</details>

## Where to go deeper

- [Design Patterns: Saga, choreography vs orchestration](#dp-saga): pivots, isolation countermeasures, and the war story of an event nobody was listening for.
- [Messaging: the dual-write trap and the outbox](#messaging-outbox): relay designs, change data capture options on Azure, the inbox, cleanup and monitoring.
- [Messaging: the checkout saga with Durable Functions](#messaging-failures/h-7-the-checkout-saga-with-durable-functions): a complete orchestrator with retries and dead-letter handling.
- [Services: Idempotency, retries and sagas](#services-resilience/h-how-an-idempotency-key-works): how idempotency keys work, which every pattern in this chapter relies on.
- [System Design: Distributed caching](#sd-caching): where to cache, failure modes, sizing, and keeping a cache consistent with the database.
- [Design Patterns: Claim check, async request-reply and valet key](#dp-claim-check-async): the three large-payload patterns together.
- [Azure Services Field Guide: Azure Managed Redis](#azs-databases/h-azure-managed-redis) and [Azure Service Bus](#azs-integration/h-azure-service-bus): production configuration for the two services this chapter leans on.
- In this track: [Chapter 3](#arch-event-driven) for the `OrderPlaced` fan-out, [Chapter 4](#arch-serverless) for Durable Functions basics, [Chapter 5](#arch-cqrs) for the read model, [Chapter 7](#arch-resilience) for retries and circuit breakers, [Chapter 9](#arch-change-scale-patterns) for what happens in year two, and [the decision matrix](#arch-decision-matrix) to compare every pattern.

## Sources

- Azure Architecture Center, Saga design pattern: https://learn.microsoft.com/azure/architecture/patterns/saga
- Azure Architecture Center, Compensating Transaction pattern: https://learn.microsoft.com/azure/architecture/patterns/compensating-transaction
- Azure Architecture Center, Transactional Outbox pattern with Azure Cosmos DB: https://learn.microsoft.com/azure/architecture/databases/guide/transactional-outbox-cosmos
- Azure Architecture Center, Cache-Aside pattern: https://learn.microsoft.com/azure/architecture/patterns/cache-aside
- Azure Architecture Center, Claim-Check pattern: https://learn.microsoft.com/azure/architecture/patterns/claim-check
- Azure Architecture Center, Valet Key pattern: https://learn.microsoft.com/azure/architecture/patterns/valet-key
- Durable Functions overview: https://learn.microsoft.com/azure/azure-functions/durable/durable-functions-overview
- Durable Functions, handling external events: https://learn.microsoft.com/azure/azure-functions/durable/durable-functions-external-events
- Durable Functions, timers: https://learn.microsoft.com/azure/azure-functions/durable/durable-functions-timers
- Azure Functions hosting options (Flex Consumption): https://learn.microsoft.com/azure/azure-functions/functions-scale
- Service Bus quotas and limits (message sizes): https://learn.microsoft.com/azure/service-bus-messaging/service-bus-quotas
- Service Bus duplicate detection: https://learn.microsoft.com/azure/service-bus-messaging/duplicate-detection
- Azure Managed Redis overview: https://learn.microsoft.com/azure/redis/overview
- Azure Cache for Redis retirement FAQ: https://learn.microsoft.com/azure/azure-cache-for-redis/retirement-faq
- HybridCache library in ASP.NET Core: https://learn.microsoft.com/aspnet/core/performance/caching/hybrid
- Reacting to Blob Storage events: https://learn.microsoft.com/azure/storage/blobs/storage-blob-event-overview
- Event Grid, choose the right tier: https://learn.microsoft.com/azure/event-grid/choose-right-tier
- Create a user delegation SAS: https://learn.microsoft.com/azure/storage/blobs/storage-blob-user-delegation-sas-create-dotnet
