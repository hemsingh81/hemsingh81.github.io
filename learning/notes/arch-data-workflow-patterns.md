---
title: Chapter 8 · Saga, outbox, cache-aside and claim check
track: Architecture Patterns on Azure
date: 2026-12-06
summary: Four everyday cloud-native patterns that keep MelaPass honest under load. A saga with compensations for booking, a transactional outbox so no paid order goes silent, cache-aside on Azure Managed Redis for the catalogue, and a claim check for huge venue seat maps.
---

"You've taken my money. Where is my ticket?" This mail is waiting on Monday morning, and the fan who wrote it is right. After this page, you can make sure that orders, messages and files still match when they live in several services. And you can undo a booking that fails halfway.

## Learning objectives

After reading this page, you'll be able to:

- Explain how a saga undoes earlier steps when a later one fails.
- Describe how an outbox stops a saved order losing its message.
- Choose what to keep in a cache, and for how long.
- Explain how a claim check moves big files without filling the message broker.
- Choose the right pattern for a data problem.

## In short

By month 19, MelaPass is a set of small services on Azure Container Apps that talk through Service Bus (a message broker, which passes messages between services). This is good for speed, but it brings a new kind of problem.

One fan's booking now touches three services and two databases. There is no single "undo" button any more. This chapter teaches four patterns that fill the gaps.

- A **saga** turns a booking into a chain of small steps. Each step has an "undo" step.
- A **transactional outbox** makes sure a saved order and its message can never disagree.
- **Cache-aside** keeps busy catalogue pages fast without overloading the database.
- A **claim check** keeps huge files out of the message broker.

None of them is new or clever, and that is the point. These habits make the difference between a demo and a system that meets 40,000 fans in a minute.

## Words you need

| Word | Simple meaning |
|---|---|
| Transaction | A group of database steps that all succeed or all fail |
| Broker | A middle service that receives messages and passes them on |
| Saga | A chain of small steps, where each can be undone |
| Compensation | A new action that undoes an earlier step |
| Orchestration | One coordinator tells each service what to do |
| Choreography | No coordinator; each service reacts to events |
| Pivot | The step after which you must finish, not turn back |
| Idempotent | Safe to repeat. Doing it twice gives the same result as once. |
| Outbox | A database table of messages waiting to be sent |
| Relay | A background job that sends the messages in the outbox |
| Cache | A small, fast copy of data |
| TTL | Time to live: how long a cache entry lasts |
| Stampede | Many requests miss the cache and hit the database together |
| Claim check | Store a big file, and send only a note saying where it is |

## The MelaPass moment

It is month 19. The **Monsoon Beats** concert tour goes on sale at 10:00 on a Saturday. By 10:20 the first three cities are sold out.

It looks like a great success. Then, on Monday at 08:15, Suresh opens the support inbox on the big screen. He was on call all weekend and is living on vending-machine coffee.

The top email says: "You've taken my money. Where is my ticket? I've refreshed forty times." There are 36 more like it. Then he shows four problems on the screen.

| # | What Suresh found | Illustrative size |
|---|---|---|
| 1 | Fans who were **charged but got no ticket**. `booking-api` took the payment and saved the order. Then a replica was shut down during scale-in (reducing copies) before it published `OrderPlaced` to Service Bus. Nobody ever told `tickets-worker`. | 37 fans |
| 2 | Seats **stuck as "held"** for the whole rush. When the card payment partner declined a card, the code showed an error to the fan but did not release the seat. The seat went back on sale only when its 10-minute hold ended, after the busy time had passed. | 1,180 seats, about £53,000 of tickets unsold |
| 3 | The `catalogue-api` database at **98% CPU** for 40 minutes. Every artist page, venue page and price lookup went straight to the database, thousands of times a second, for data that changes once a week. | Page loads of 4–6 seconds |
| 4 | The venue sync job **failing all weekend**. The new arena seat map is a 14 MB JSON file. The job tried to send it inside a Service Bus message. The broker rejected it. | 3 venues with no seat map |

Sunita, the founder, reads the first line twice. "We charged 37 people and gave them nothing?"

Amit, who wrote most of `booking-api`, goes quiet. Arjun, the principal architect (most senior designer), speaks first. "Amit's code did what we asked of it in month 14. The system let this happen, not Amit. We split one database into many, and we never replaced the safety the single database gave us for free."

Neha, the junior developer, asks what everyone is thinking. "Why can't we just wrap the whole booking in one database transaction, like we did in the monolith?"

Arjun says: "Because the seat lives in Cosmos DB, the order in Azure SQL, the payment with the card payment partner, and a worker makes the ticket." Then he adds: "No transaction spans all four. Four problems, four patterns."

Amit finally speaks. "In the monolith (one big application), one `SaveChanges` did all of it: order, seat, ticket row. If anything failed, everything rolled back, and nobody ever saw half a booking."

"Exactly," says Arjun. "The single database quietly did two big jobs for us without being asked. It kept the steps of a booking together. It also kept the data and its side effects together. When we split it, we lost both. And we grew, so now we also need a cache and a cloakroom. Four jobs, four patterns, all done on purpose this time."

He writes on the whiteboard:

| Problem | Pattern | One-line promise |
|---|---|---|
| Seats stuck after a failed payment | **Saga** | Every step has an undo step, and someone makes sure it runs. |
| Paid orders that never became messages | **Transactional outbox** | The order and its message are saved together, or not at all. |
| Catalogue database overloaded | **Cache-aside** | Read from Redis first; go to the database only when Redis does not have it. |
| 14 MB seat maps in messages | **Claim check** | Put the big file in Blob Storage and send only a ticket for it. |

Find the four patterns on the booking path. Three of them sit in front of the fan's ticket, and one sits with the venue:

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

Read it from left to right. Fans come in through Front Door and API Management, as in [Chapter 6](#arch-gateway-bff). Catalogue reads go through Redis.

Bookings go through `booking-api`. It saves orders with an outbox and gives the multi-step work to a saga. Large seat-map files never enter Service Bus.

They go to Blob Storage, and only a small notice travels.

> **In plain English:** a distributed system (many services working together) is like a team of people in different rooms. You cannot make them all sign one form at the same moment. You can make each one sign their own form, note who signed, and have a plan to tear up forms if something goes wrong.

## Saga

A **saga** splits one big business action into small steps. Each step that can be undone has an "undo" step.

> [!IMPORTANT]
> Write the undo step before you write the do step, whenever an action crosses services.

### Saga: The Simple Concept

**In plain English:** sometimes one action needs several services to each do their part. You cannot make them all succeed or fail together in one step. A saga does the parts one after another. For each part that worked, it knows how to undo it if a later part fails. Someone (or something) is in charge of making sure the undo really happens.

Think about booking a family holiday with a travel agent.

- The agent books the flight, then the hotel, then the car.
- The car company has no cars left.
- The agent does not say "sorry, you now own a flight and a hotel you can't use".
- The agent cancels the hotel, cancels the flight, and tells you.

Each booking was a separate deal with a separate company. The agent's job is to know the order of steps, and how to **undo** each step if a later one fails.

That is a **saga**: a business action split into a chain of small steps. Each step is a normal, local transaction inside one service. Each step that can be undone has a matching **compensation**: a new action that reverses its effect.

If step 3 fails, the saga runs the compensations for steps 2 and 1, newest first.

Two words to learn:

- **Compensation**: an action that undoes a step's business effect. It is not a database rollback. The first step really happened, and other people may have seen it. A refund is a compensation for a payment. Releasing a seat is a compensation for holding it.
- **Eventual consistency**: for a short time, parts of the system disagree, and then they catch up. A bank transfer that shows "pending" for a minute is like this. With a saga, a seat may show as "held" for a few seconds before it is released.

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

- **Orchestration**: one coordinator, the "travel agent", tells each service what to do next and waits for the answer. On Azure, **Durable Functions** fits well. You write the steps as normal code, and it survives restarts.
- **Choreography**: there is no coordinator. Each service listens for events and reacts. `booking-api` publishes `SeatHeld`; `payments-api` hears it and charges the card; and so on. On Azure, the events travel on **Service Bus** topics (a topic is a channel that many services can listen to).

> **Aha!** A saga does not remove failures. It makes them **visible and reversible**. The 1,180 stuck seats were not caused by declined cards. They happened because nobody owned the step after the decline.

Other customers don't see your cancelled hotel. But in a saga, everybody sees the states in between. While a seat is held, other fans see it as taken. When it is released, it appears again. Some steps also cannot be truly undone. After an email says "your ticket is on its way", you can only send a second email saying "sorry, it isn't". Compensations fix the business result, not the past.

### Saga: How It Works (The Flow)

This is the MelaPass booking saga, run by orchestration. First, the path where everything works:

1. The fan taps **Pay**. The app calls `web-bff` or `mobile-bff`. That calls `booking-api` with `POST /bookings` and an idempotency key (a unique id for this try, so a double tap does not book twice; see [Chapter 7](#arch-resilience)).
2. `booking-api` saves the booking in `sqldb-booking` with the status **Pending**. Then it starts the saga in Durable Functions. It uses the booking id as the orchestration **instance id**, so starting it twice does nothing new. It replies `202 Accepted` with a link to check the status.
3. The orchestrator calls the **HoldSeat** step. `booking-api` checks the seat ledger (list of seat events) and adds `SeatHeld` to the `seat-events` container in Cosmos DB. The hold lasts 10 minutes (illustrative).
4. The orchestrator calls the **TakePayment** step. `payments-api` asks the card payment partner to charge the card. The answer is `PaymentCaptured` or `PaymentFailed`.
   - This step is the **pivot**. Once money has moved, the saga's job is to finish, not to give up easily.
   - `payments-api` sends an idempotency key such as `capture-ORD-58213`. It is stored in the `IdempotencyKeys` table in `sqldb-booking`, so a repeated capture can never charge twice.
5. On `PaymentCaptured`, the orchestrator calls **ConfirmOrder**. `booking-api` marks the booking **Confirmed** and writes `OrderPlaced` through the outbox (next section). The `orders` topic sends a copy to `tickets`, `email`, `loyalty` and `analytics`, as in [Chapter 3](#arch-event-driven).
6. `tickets-worker` makes the ticket and tells the orchestrator `TicketIssued`. The orchestrator asks `booking-api`, the only writer to the seat ledger, to add `SeatSold`, and marks the saga complete.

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

The numbers match the steps above. Only the orchestrator in the middle knows the whole story. Each service does one small job in its own database and reports back.

**When something goes wrong:**

- **The card is declined (step 4 fails).** The orchestrator runs the compensation for step 3. It calls **ReleaseSeat**, and `booking-api` adds `SeatReleased`. The booking becomes **Failed**. The fan sees "Your card was declined, the seat is back on sale". This is exactly what was missing in the Monsoon Beats drop.
- **The ticket cannot be made (step 6 never arrives).**
  - The orchestrator waits with a durable timer (a timer that survives restarts), say 15 minutes.
  - `tickets-worker` retries on its own in that time.
  - If the timer ends first, the orchestrator marks the booking **Cancelling**. It sends `RefundRequested` to `payments-api`, waits for `RefundCompleted`, then releases the seat.
  - `tickets-worker` checks the booking status before it issues, so a late retry sees **Cancelling** and stops.
- **The payment answer never comes (a timeout).** A capture that timed out is **unknown**, not failed. As in [Chapter 7](#arch-resilience), `payments-api` marks it pending and returns `202 Accepted`. It checks the status with the card payment partner, and reconciliation (matching records) fixes the rest. The orchestrator waits for the final answer while the seat stays held for its 10 minutes.
- **A compensation fails too.** A refund call can time out like any other call. Compensations must be **retried until they succeed**. They must also be **idempotent** (safe to run twice: refunding booking ORD-58213 twice must refund it once). If they still fail after many tries, the saga puts the booking in a **NeedsAttention** state and alerts Suresh. A person finishes it. Sagas reduce manual work; they never remove it.

- **The seat hold ends during a slow payment.** The hold lasts 10 minutes. Suppose the card payment partner takes 12 minutes to confirm a capture that timed out. The seat is released at minute 10 and may be sold to someone else at minute 11. Then the first fan's payment succeeds. So the timers must fit inside each other, like the timeouts in [Chapter 7](#arch-resilience/h-timeout). `ConfirmOrder` checks again that this booking still holds the seat. If it does not, the saga refunds instead of selling the seat twice.
- **The fan cancels while the saga is running.** A "cancel" tap can arrive between the hold and the payment. The orchestrator treats it as an outside event and decides by where the booking is. Before the pivot, it releases and stops. After it, it runs the refund path. For example, a cancel right after the hold, before the card is charged, only gives the seat back. Never let a cancel request change the booking row directly, without the orchestrator knowing.

**One booking, minute by minute.** This is the hardest path, where the money has moved and the ticket does not arrive, for booking ORD-58213 (times illustrative).

| Time | What happens | Booking status | Seat ledger |
|---|---|---|---|
| 10:00:03 | Orchestrator starts, `HoldSeat` | Pending | `SeatHeld` |
| 10:00:05 | `TakePayment` returns captured: the pivot is passed | Pending | Held |
| 10:00:05 | `ConfirmOrder`, `OrderPlaced` written to the outbox | Confirmed | Held |
| 10:00:06 | `tickets-worker` fails: the PDF service is down. It retries quietly | Confirmed | Held |
| 10:15:05 | The durable timer ends first. Booking marked Cancelling | Cancelling | Held |
| 10:15:06 | `RefundPayment` sends `RefundRequested`; the partner confirms | Cancelling | Held |
| 10:15:09 | `ReleaseSeat` | Refunded | `SeatReleased` |
| 10:15:40 | `tickets-worker`'s last retry checks the status, sees Refunded, and stops | Refunded | Released |

The fan gets one honest email ("we couldn't issue your ticket, your money is on its way back"). Without this, they would be charged with no ticket. Look at the order in the last three rows: **mark, then compensate**.

If the status changed after the refund, the worker's late retry could run in between and issue a ticket for a refunded order.

Here is the failure path as a sequence diagram, the picture Arjun drew for the team:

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

**Orchestration and choreography, side by side.** In choreography, the same booking would flow like this:

- `booking-api` publishes `SeatHeld`.
- `payments-api` listens for it and charges. Then it publishes `PaymentCaptured` or `PaymentFailed`.
- `booking-api` listens for both. It writes `OrderPlaced` on success and `SeatReleased` on failure.

No one sees the whole picture. Each service holds its own piece.

| Question | Orchestration (Durable Functions) | Choreography (Service Bus events) |
|---|---|---|
| Where is the flow written down? | In one orchestrator function you can read top to bottom | Spread across the handlers in every service |
| How do you see where a booking is stuck? | Ask the orchestrator for its status and history | Search the logs of every service and join them by correlation id (one id shared by all logs of a booking) |
| Coupling (how much services must know about each other) | Services know only their own commands; the orchestrator knows them all | Services know each other's events |
| Timers ("give up after 15 minutes") | Built in: durable timers | You build them yourself, for example with scheduled messages |
| Best for | Steps in order, with compensations and deadlines | Simple fan-out (one event to many listeners) where nobody waits, like `OrderPlaced` going to email, loyalty and analytics |

MelaPass uses **both**: orchestration for the booking itself, and choreography for the fan-out after `OrderPlaced`. This mix is very common.

#### Why the steps come in this order

The order of a saga's steps is a design choice, not an accident. The idea is to sort the steps by how hard they are to undo. Every step is one of three kinds.

| Kind of step | What it means | MelaPass example | Where it goes |
|---|---|---|---|
| **Compensatable** | Can be undone cheaply and quickly | `HoldSeat`, undone by `ReleaseSeat` | First |
| **Pivot** | The point of no return; once it succeeds, the saga must finish | `TakePayment` | In the middle, once |
| **Retriable** | Cannot be undone in a sensible way, but will succeed if you keep trying | `ConfirmOrder`, issuing the ticket | After the pivot |

- Put the cheap-to-undo steps first, so most failures happen while giving up is free.
- Put the pivot as late as you can.
- After it, use only steps that can be retried until they succeed. Undoing them would mean undoing the pivot too.

That is why MelaPass holds the seat **before** charging the card. A declined card costs a two-second seat hold, not a refund.

"Why don't we take the money first?" asks Neha. "Then we're safe."

"And if the seat is gone?" asks Amit. "Then every 'sold out' becomes a refund with fees, and an unhappy fan."

> 🔗 **Deep dive:** [Design Patterns: Saga](#dp-saga/h-pattern-orchestration) explains pivots and how to handle isolation problems in more depth.

### Saga: The Microsoft / Azure Stack

| Part in the flow | Azure service | Why this one | Other option |
|---|---|---|---|
| Saga coordinator | **Azure Functions** with **Durable Functions**, in `func-melapass-tickets-prod-uks` (Flex Consumption) | Write the saga as normal C# with automatic checkpoints (saved progress), durable timers and a status API; the team already runs the refund workflow there ([Chapter 4](#arch-serverless)) | Azure Logic Apps (visual designer); Dapr Workflow on Container Apps (check the current docs) |
| Booking and seat steps | `booking-api` on **Azure Container Apps** | Owns the booking table and the seat ledger | Any HTTP service |
| Booking state | **Azure SQL Database** `sqldb-booking` on `sql-melapass-prod-uks` | Strong consistency (everyone reads the latest data) for orders and the outbox | Azure Cosmos DB |
| Seat ledger | **Azure Cosmos DB** container `seat-events` | The event-sourced ledger from [Chapter 3](#arch-event-driven) | Azure SQL table |
| Payment step | `payments-api` on Container Apps | Talks to the card payment partner; its .NET standard resilience handler handles retries, timeout and circuit breaker ([Chapter 7](#arch-resilience)) | — |
| Choreographed events | **Service Bus** namespace `sb-melapass-prod-uks`, topic `orders` | Does not lose messages, has dead-letter queues (for failed messages) and duplicate detection | Event Grid (lighter, push-only) |
| Watching sagas | **Application Insights** `appi-melapass-prod-uks` and **Log Analytics** `log-melapass-prod-uks` | One trace per booking across all services | — |

> **Why Durable Functions, and not Logic Apps?** The booking saga has undo steps, timers and a payment check that must be tested. In code, each path gets a unit test and a review. Logic Apps counts every action in its Consumption plan, and a busy drop has many bookings with several steps each. **I'd change when** a venue manager must approve steps, and only some fifty times a day. [Duel in detail](#why-functions/h-functions-or-logic-apps)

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

**Build it: the orchestrator.** This is C# on .NET 10 with the Azure Functions isolated worker model. It shows the shape only. Check the current Durable Functions docs for exact type names.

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

Each `CallActivityAsync` is a checkpoint. If the function app restarts halfway, Durable Functions replays the history and continues from the last finished step. So orchestrator code must be **deterministic** (gives the same result every time it runs): no `DateTime.UtcNow`, random numbers or HTTP calls in it. Put those in activities.

> **Watch out!** Every activity can run more than once (after a crash, before its checkpoint). Make `HoldSeat`, `TakePayment`, `ReleaseSeat` and `RefundPayment` idempotent: pass the booking id and first check "have I already done this for ORD-58213?". Also keep **one retry owner per call**. `TakePayment` gets no Durable Functions retry policy of its own, because `payments-api` already retries the partner call. Two layers of retries multiply into a storm of calls.

### Saga: Real-World Use Case

**The problem.** After the Monsoon Beats drop, Arjun and Amit sit down with Suresh's list. The old code in `booking-api` was one long method: hold seat, call payment, save order, publish event. A decline or an error in the middle left the earlier steps in place.

Neha asks, "Can't we just add a `try/catch` that releases the seat?" Suresh asks, "What if the replica dies inside the `catch`?" The `try/catch` lives in memory. When the process dies, the plan dies with it.

**The choice.** Choreography would be quick to start, because the services already publish events. But Mohan needs to answer fans who phone in: "Where is my booking?" With choreography, that answer is spread across four services' logs.

With an orchestrator, it is one status call. The booking also needs a deadline ("give up after 15 minutes"), which Durable Functions gives for free. So booking becomes an **orchestrated** saga, and the fan-out after `OrderPlaced` stays **choreographed**.

Amit writes the orchestrator in two days, because the team already knows Durable Functions from the refund workflow. Neha writes the idempotency checks for each activity. Suresh adds an alert: "any booking in NeedsAttention for more than 10 minutes".

**The result.** In month 20, the **Holi Colour Run** goes on sale. About 6% of cards are declined (illustrative), which is normal.

| Measure | Monsoon Beats (before) | Holi Colour Run (after) |
|---|---|---|
| Seats stuck as held after a decline | 1,180 | 0 |
| Median (middle) time for a declined seat to go back on sale | 10 minutes | 2 seconds |
| Fans charged with no ticket | 37 | 0 (two refunds ran automatically) |
| Bookings needing a person | unknown | 3, all fixed within an hour |

Pooja, the mobile developer, gets a bonus. The status link lets the app show "Holding your seat… taking payment… issuing ticket" instead of a spinning icon.

**In other industries:** most online travel sites run a saga across flight, hotel and car companies, with cancellations as compensations. Food-delivery apps do the same for "charge the card, then ask the restaurant, then refund if the restaurant says no".

### Saga: Trade-offs (Pros & Cons)

| Pros | Cons |
|---|---|
| Works across services and databases that cannot share a transaction | More code: every step needs a compensation, and every step must be idempotent |
| Failures become visible states (Failed, Refunded, NeedsAttention) instead of a hidden mess | Eventual consistency: a seat can look held for a few seconds before it is released |
| Orchestration gives one place to read, test and watch the flow | Orchestration adds a part to run and learn (Durable Functions, its storage, its replay rules) |
| Choreography keeps services loosely coupled for simple fan-out | Choreography hides the flow; finding bugs needs good tracing |
| Durable timers handle deadlines without home-made schedulers | Compensations are business decisions (refund? voucher?), so product people must join in |

"Why am I in a meeting about undo code?" asks Mohan.

"Because the ticket can fail after the payment," says Arjun. "What does the fan get then, a refund or a voucher?"

"Their money," says Mohan. "They wanted a concert, not a voucher."

> **Boundary check:** a saga gives you "all or nothing" in business terms, after some time. It gives you no **isolation** (hiding half-done work). Other fans and services see every in-between state. So you design for it with statuses such as Pending and Held (a "semantic lock", a status that warns others), instead of pretending those states do not exist. After the pivot, "undo" means a new business action, a refund, with its own cost and delay, not a rollback.

> **Mini-challenge:** an earlier version of the orchestrator above went straight from the `catch` to `RefundPayment`, without `MarkCancelling`. The PDF service comes back at 10:15:04, and `tickets-worker`'s retry runs at 10:15:07. What does the fan end up with, and why does one line fix it?

<details><summary>Answer</summary>

A refund **and** a ticket. The booking was still Confirmed when the worker checked at 10:15:07. So it issued the ticket while the orchestrator was refunding the card. The fan gets a free seat and MelaPass loses the money.

Marking the booking **Cancelling first** closes the gap. From that moment, the worker's status check says no. The general rule for compensations that compete with late work: change the state that late workers check **before** you start undoing.

The worker's check and the status change must also be atomic (happen as one step) in `booking-api`, for example a conditional update on the status. If not, two replicas can still get in each other's way.

</details>

**Use it when:**

- One business action changes data in two or more services, and you need "all or nothing" in business terms.
- Steps can fail for normal reasons (a declined card, sold-out stock), not just because of bugs.
- You need to answer "where is this order right now?" quickly (choose orchestration).
- Your team can learn one workflow tool well. Cost is low at low volume on Flex Consumption.

**Avoid it when:**

- All the data is in one database. Use a normal transaction; it is simpler and stronger.
- The steps cannot be undone and cannot be retried. Then you need a different design, such as asking first and charging last.
- The flow is only fan-out, and nobody waits for an answer. Plain publish/subscribe is enough.
- Every reader must see every change at once. Sagas are eventually consistent.

**Rule of thumb:** if a business action crosses from one service to another, write its undo step before you write its do step.

> 🔗 **Deep dive:** [Design Patterns: Saga, choreography vs orchestration](#dp-saga/h-pattern-orchestration) explains pivots, isolation problems and when choreography becomes tangled. [Design Patterns: Compensating Transaction](#dp-saga/h-pattern-compensating-transaction) goes deeper on undo steps. [Messaging: the checkout saga with Durable Functions](#messaging-failures/h-7-the-checkout-saga-with-durable-functions) shows a full example in code.

### How long should a temporary hold last?

A saga often **holds** something for a while: a seat, stock, or money on a card. Others can't take it. The hold needs an **end time**, because some people just close the app.

Think of a table that a restaurant keeps for you. It waits a little while. If it waited all night, the room would be full of empty tables.

The end time is a trade-off.

| Hold too long | Hold too short |
|---|---|
| Seats look sold out while nobody buys them | Real buyers lose the seat while they pay |

So measure how long a real payment takes, including a bank check on the phone. Set the hold a bit longer than the slow cases. Then shorten or lengthen it from data.

Three rules make it safe:

1. **The server owns the clock.** Store `holdUntil` with the hold. The countdown on the screen is only a picture of it.
2. **Expiry must really happen.** Check `holdUntil` when someone asks for the seat, and also release old holds with a job or a delayed message. Releasing twice must do no harm.
3. **Decide about late payments.** A payment can succeed just after the hold ended. Confirm only if the seat is still free and, in one atomic step, take it. If not, cancel or refund the payment and tell the fan.

**An example (for illustration).** MelaPass holds a seat for 8 minutes. During a big sale, it gives no extension, shows the countdown, and watches how many holds expire. Many expiries with few sales mean the hold is too long, or robots are holding seats.

## Transactional outbox

The **outbox** solves one problem: you save an order, but the message about it gets lost. It saves both together, and sends the message later.

> [!IMPORTANT]
> A message can be sent twice. Whoever receives it must handle a repeat safely.

### Transactional outbox: The Simple Concept

Picture a small post office counter in a village shop. You hand over a parcel and pay.

- The shopkeeper writes the sale on the till roll (sales record).
- The shopkeeper puts the parcel in the outgoing tray.
- The van comes at 4 p.m. and takes everything in the tray.

Now imagine instead that the shopkeeper runs out to the van with each parcel, the moment you pay. If the van has already gone, or the shopkeeper falls on the way, you have paid and your parcel is still on the counter. Nobody notices until you complain.

The **outgoing tray** is the outbox. The trick is that the sale and the parcel are recorded in the same place, at the same moment, in one step. The van (the **relay**) empties the tray later, and can try as many times as it needs.

In software, the problem is called the **dual write**. One piece of code writes to two systems (a database and a message broker) and hopes both succeed. They cannot share a transaction, so sometimes one works and the other does not. That is exactly how 37 fans paid and got no ticket.

The **transactional outbox** fixes it in two steps:

1. In the **same database transaction** that saves the order, also add a row to an `Outbox` table. It says "please publish `OrderPlaced` for booking ORD-58213". Either both rows are saved, or neither is.
2. A separate **relay** reads unsent rows from the `Outbox` table, publishes them to Service Bus, and marks them as sent.

| In the post office | In MelaPass |
|---|---|
| The till roll | The `Bookings` table in `sqldb-booking` |
| The outgoing tray | The `Outbox` table in the same database |
| Writing the sale and placing the parcel together | One SQL transaction for the booking row and the outbox row |
| The 4 p.m. van | The relay, a background loop in `booking-api` |
| The sorting office | Service Bus topic `orders` |
| Two copies of the same parcel arriving | A duplicate message, which consumers (receivers) must ignore |

> **In plain English:** never "save, then send". Always "save the thing and the note to send it, together; send the note later".

A real van takes each parcel once. But the software relay can take the same parcel twice. If it crashes after handing it over but before ticking it off, it cannot tell, so it sends it again. A village post office would be embarrassed by that. An outbox is designed for it, so every receiver must be able to ignore a repeat.

### Transactional outbox: How It Works (The Flow)

This is the outbox inside step 5 of the booking saga, when a paid booking is confirmed:

1. The saga calls **ConfirmOrder** on `booking-api`.
2. `booking-api` opens one SQL transaction on `sqldb-booking`. It sets the booking to **Confirmed** and adds an `Outbox` row with type `OrderPlaced` and the message body as JSON. It commits (saves for good). Both rows exist, or neither does.
3. The **relay** wakes up every half a second (illustrative). It reads the oldest unsent rows from `Outbox`, up to 50 at a time.
4. For each row, the relay sends a Service Bus message to the `orders` topic. It sets the message's `MessageId` to the outbox row's id.
5. Only after Service Bus says "got it" does the relay mark the row as sent (`SentUtc`).
6. Service Bus copies the message to each subscription (listener): `tickets`, `email`, `loyalty` and `analytics`.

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

Read the diagram from top to bottom, then left to right. The API never talks to Service Bus, only to its own database.

"So the outbox sends the message," says Neha.

"A tray doesn't drive a van," says Arjun. "The outbox is only a table. The relay reads it and sends."

"And if the van has a flat tyre?" asks Suresh.

"Then the parcels wait in the tray, and the relay tries again. It can do that for as long as it needs."

The same booking, first without an outbox and then with one:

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

- **The relay crashes after sending but before marking the row as sent.** When it restarts, it sends the same message again. The outbox cannot avoid this one duplicate. Two safety nets catch it:
  - First, Service Bus **duplicate detection**, switched on for the topic. It drops a second message with the same `MessageId` within its time window.
  - Second, every consumer is **idempotent**. `tickets-worker` keeps a small "inbox" table of message ids it has already handled and skips repeats.
  - Use both. The first is cheap. The second is your real guarantee.
- **Service Bus is down for five minutes.** Nothing is lost. Bookings still save, and `Outbox` rows collect. The relay retries with backoff (waiting longer each time), and when the broker returns, the waiting rows are sent. Fans get their tickets a few minutes late. Suresh watches one number: the **age of the oldest unsent row**, with an alert at 60 seconds (illustrative).
- **Two relays run at once** (for example, two replicas of `booking-api`). Both might take the same rows. For example, both read the row for ORD-58213 in the same half second, and both send it. One fix is to run only one relay as the leader. One replica holds a lease, a temporary lock, for example a Blob Storage lease. The other fix is to make each relay lock the rows it takes, so the others skip them. In SQL Server that is `UPDLOCK, READPAST`. The safety nets above still catch duplicates, but you do not want to send everything twice.

**Edge cases and exceptions:**

- **One bad row stops the line.** Suppose one outbox row can never be sent (for example, the broker rejects its body). The loop above fails on it every time, and every row behind it waits. Count the tries per row. After a few failures, mark it **Parked**, send an alert and move on. Watching the age of the oldest unsent row is how you find out.
- **Out of order, but not lost.** Two transactions can commit in a different order from their `CreatedUtc` times. A relay group can be sent while an earlier transaction is still committing. Nothing is lost (the late row is taken next time), but `OrderCancelled` can reach a consumer before `OrderPlaced`. For example, the email service hears about the end of an order that it has never seen. Consumers that care must cope with the wrong order, or you use Service Bus sessions grouped by booking id.
- **A table that only grows.** Searching `WHERE SentUtc IS NULL` gets slower as sent rows collect. A filtered index on unsent rows, and a clean-up job that deletes sent rows after a few days, keep the relay's query cheap.

> **Watch out!** The outbox gives you **at-least-once** delivery: every message arrives one or more times. It does not give you exactly-once. To get the effect of exactly once, you need idempotent consumers, not the broker.

### Transactional outbox: The Microsoft / Azure Stack

| Part in the flow | Azure service | Why this one | Other option |
|---|---|---|---|
| Order and outbox tables | **Azure SQL Database** `sqldb-booking` on `sql-melapass-prod-uks` | One local ACID transaction (all or nothing, and safely stored) covers both rows; the team already uses EF Core 10 | Azure Cosmos DB: write the order and the outbox item in one transactional batch in the same logical partition |
| API that writes both | `booking-api` on **Azure Container Apps** in `cae-melapass-prod-uks` | Owns the data | — |
| Relay | A `BackgroundService` inside `booking-api`, as a single leader | Simple, no extra service, easy to test | Azure Functions with the Azure SQL trigger (based on change tracking); Cosmos DB change feed as the relay; Debezium with change data capture; the Dapr outbox (check the current docs for each) |
| Broker | **Service Bus** `sb-melapass-prod-uks`, topic `orders`, duplicate detection on | Does not lose messages, supports duplicate detection by `MessageId`, and has dead-letter queues | Event Grid (no built-in duplicate detection; consumers must remove duplicates) |
| Consumers' inbox | Each consumer's own database | Records handled message ids so repeats do no harm | Redis set with a TTL, if a rare repeat is acceptable |
| Secrets | **Managed identity** (Azure gives the app its own identity) with Service Bus data roles; no connection strings | Nothing to leak or change | Key Vault `kv-melapass-prod-uks` for anything that really needs a secret |
| Watching the relay | **Azure Monitor** alerts on a custom metric: age of the oldest unsent row | A growing outbox is the early warning | — |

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

That is the whole pattern. Live code adds retries with backoff around the send, a clean-up job that deletes sent rows older than a few days, and the oldest-row number.

> **Try this yourself:** run the relay on your own machine. Put a breakpoint just after `SendMessageAsync`, and stop the process there. Start it again and watch the same message go out twice. Then switch on duplicate detection for the topic and do it again. This five-minute test teaches the pattern better than any diagram.

#### The inbox: the other half of the promise

The outbox promises "at least once". The consumer turns that into "exactly once, in effect", with an **inbox**. Here is `tickets-worker` receiving `OrderPlaced` for ORD-58213, twice:

1. The message arrives with `MessageId` `7c1e…`. In **one** database transaction, the worker adds `7c1e…` to its `ProcessedMessages` table (the id is the primary key) and adds the ticket row. It commits, then completes the message.
2. The relay's duplicate arrives an hour later, after the detection window. The worker tries the same transaction. Adding to `ProcessedMessages` fails with a duplicate-key error. The whole transaction rolls back, and the worker completes the message without doing anything.

The trick is the same as the outbox, the other way round. The record "I handled this" and the result of handling it are saved **together**. If they were two separate writes, a crash between them would bring back exactly the problem the outbox solved.

### Transactional outbox: Real-World Use Case

**The problem.** Amit takes the 37 "paid, no ticket" fans personally. He finds the cause in an hour. Container Apps scaled `booking-api` down after the drop, and a replica was stopped between `SaveChangesAsync()` and `SendMessageAsync()`. In the monolith this never mattered, because the ticket was created in the same database transaction as the order.

Neha suggests the obvious fix. "Publish first, then save?" Arjun draws the four results on the board:

- both work;
- both fail;
- save works and publish fails (lost message);
- publish works and save fails (a ticket for an order that does not exist).

"Swapping the order just swaps which bug you get," he says. "We need the two writes to become one write."

**The choice.** The team looks at three kinds of relay. These are a background loop in `booking-api`, the Azure SQL trigger for Azure Functions, and change data capture (reading changes from the database) with Debezium. Amit likes the background loop because it is plain C# that the whole team can read.

Suresh asks for one condition: a dashboard tile and an alert for the oldest unsent row in the outbox. They agree to look at the choice again if the relay ever becomes too slow.

Pooja asks if the mobile app needs to change. It does not. The outbox is completely behind `booking-api`. The only visible difference is that a ticket can arrive a second later than before.

**The result.** In the Holi Colour Run drop (month 20):

| Measure | Monsoon Beats (before) | Holi Colour Run (after) |
|---|---|---|
| Confirmed bookings with no `OrderPlaced` message | 37 | 0 |
| Duplicate `OrderPlaced` messages caught by duplicate detection | not measured | 14 |
| Duplicates that reached a consumer and were skipped by its inbox | not measured | 2 |
| Normal delay from commit to message on the topic | instant (when it worked) | under 1 second at the 99th percentile (99 out of 100 cases) |

**A slowdown example: the 40 seconds nobody noticed.** Service Bus throttled (limited the speed) at 10:02. This is what the relay's dashboard showed. (The numbers are illustrative, apart from the 3,100 rows from the review.)

| Time | New bookings saved | Rows sent | Unsent rows | Oldest unsent row |
|---|---|---|---|---|
| 10:01:50 | about 80 a second | about 80 a second | under 50 | under 1 s |
| 10:02:00 | Service Bus starts returning "server busy" | almost 0 | going up | going up |
| 10:02:40 | Throttling ends | Relay sends in full groups | 3,100 at the peak | 40 s |
| 10:03:20 | about 80 a second | well above 80 a second, emptying | back under 50 | under 1 s |

Bookings never slowed down, because `booking-api` only talked to its own database. The 60-second alert did not go off, and that was correct. Fans got their tickets up to 40 seconds late, which nobody notices on a drop day.

If the waiting rows had kept growing for minutes, the alert would have woken Suresh before a single fan complained.

Suresh's favourite line in the review after the drop: "Service Bus was throttled for 40 seconds at 10:02. Nobody noticed. The outbox grew to 3,100 rows and drained in under a minute."

**In other industries:** most online shops use an outbox (or a database change feed doing the same job) so that "order saved" and "warehouse told" can never disagree. Banks use the same idea when a payment record and its notice must always match.

### Transactional outbox: Trade-offs (Pros & Cons)

| Pros | Cons |
|---|---|
| No lost messages: if the order is saved, the message will be sent | Messages can be sent twice, so every consumer must be idempotent |
| Uses the database transaction you already have; no distributed transaction | A small delay (milliseconds to seconds) between commit and publish |
| The API keeps working when the broker is down; the outbox holds the messages | One more table to clean up and one more loop to watch |
| Easy to understand and test with plain code | Running several relays safely needs a leader or row locking |
| Works with Azure SQL, Cosmos DB (transactional batch or change feed) and others | The relay adds load to the database if it checks too often |

> **Boundary check:** the outbox guarantees one thing: if the business change was saved, its message **will** be published, in the end. It does not guarantee when, in what order, or that anyone handles it correctly. It only covers writes to **your** database. A call to an outside API, such as the card payment partner, cannot join the transaction. You can only put a **command** for it in the outbox and let a worker make the call in an idempotent way.

> **Mini-challenge:** a contractor adds a "venue welcome pack" to the `OrderPlaced` body for one venue: a 1.2 MB brochure written as text. On the next drop, ticket emails for **every** venue stop. No error appears in `booking-api`'s request logs. What happened, and what do you change?

<details><summary>Answer</summary>

At 1.2 MB, that venue's messages are over the broker's default size limit on either tier, so Service Bus rejects them. The relay loop fails on that row every time. It handles rows in `CreatedUtc` order, so every later row waits behind it.

This is called head-of-line blocking. Requests still succeed, because the API only writes to its database. That is why the request logs look fine.

The alert on the oldest unsent row is what goes off.

What to change:

- Fix the loop: catch errors per row, count the tries, **park** a row after a few failures and alert on parked rows. Then one bad message cannot hold up the rest.
- Move the welcome pack out of the message. This is a job for a claim check.

</details>

**Use it when:**

- A service changes its own data **and** must tell others, and losing that message would cost money or trust.
- You use a broker that cannot join your database transaction (which is almost every broker).
- Your team wants a simple answer you can test, with no new infrastructure. Cost is close to zero: one table and one loop.

**Avoid it when:**

- The message is "nice to have", such as an analytics ping, and a rare loss is fine. Publish directly.
- The database already gives a reliable stream of changes you can read (for example, the Cosmos DB change feed). Then the change feed *is* your relay, and a separate outbox table adds nothing.
- The service writes nothing to a database. There is nothing to be transactional with.

**Rule of thumb:** if you save something and then tell someone about it, save the "tell" in the same transaction.

> 🔗 **Deep dive:** [Messaging: the insight, make it one write](#messaging-outbox/h-the-insight-make-it-one-write) explains why distributed transactions will not save you. [Messaging: the relay as a single-leader BackgroundService](#messaging-outbox/h-3-the-relay-a-single-leader-backgroundservice) builds the live relay. [Messaging: the inbox, the outbox's twin](#messaging-outbox/h-the-inbox-the-outbox-s-twin) explains the consumer side.

## Cache-aside

A **cache** is a fast copy of data that is used often. The app looks there first, and goes to the database only when it must.

### Cache-aside: The Simple Concept

**In plain English:** keep a fast copy of popular data that changes slowly. Look there first. Only if it is missing, get the real data, keep a copy, and set it to expire. When the real data changes, delete the copy.

Think of a busy restaurant kitchen.

- The chef keeps the most-used sauces in small pots next to the stove.
- When an order needs tomato sauce, the chef looks in the pot first. If it is there, it takes two seconds.
- If the pot is empty, the chef walks to the big fridge room, gets the large tub, and refills the pot.
- The next ten orders are fast again.
- Every evening the pots are emptied and washed, so nothing in them is more than a day old.

That is **cache-aside**, also called **lazy loading**. The application keeps a fast, temporary copy of data (the **cache**) nearby. On every read:

1. Look in the cache first.
2. If the data is there (a **hit**), use it.
3. If it is not (a **miss**), read the real database (the **source of truth**), put a copy in the cache with an expiry time, and use it.

"So Redis gets the page from the database when it doesn't have it," says Neha.

"Redis gets nothing," says Arjun. "It's a pot. Have you ever seen a pot walk to the fridge?"

The application is the chef, and it does all the walking. That is the "aside" part: the cache sits to one side, and the code decides when to fill it and when to empty it.

Three words you will need:

- **TTL (time to live)**: how long a cache entry lasts before it expires by itself. Like washing the pots.
- **Invalidation**: deleting a cache entry on purpose because the real data changed. Like throwing away a pot of sauce because the recipe changed.
- **Stampede**: many requests miss the cache at the same moment and all go to the database together. Every cook runs to the fridge room at once.

| In the kitchen | In MelaPass |
|---|---|
| Small pots by the stove | **Azure Managed Redis** `redis-melapass-prod-uks` |
| The big fridge room | `catalogue-api`'s own database |
| The chef checking the pot first | `catalogue-api` reading Redis before the database |
| Refilling the pot on a miss | Writing the value to Redis with a TTL after a database read |
| Washing pots every evening | TTL expiry |
| Throwing away a pot when the recipe changes | Deleting the key when a price band or venue changes |
| Every cook running to the fridge | A cache stampede on a hot (very busy) key |

> **Aha!** In [Chapter 5](#arch-cqrs), the event page got a **read model** (a copy built for reading) that events push into Cosmos DB and Redis, before anyone asks. Cache-aside is the opposite: data is **pulled** in only when needed, on the first miss. Use the read model for the one page that must survive 50,000 views a minute. Use cache-aside for everything else: thousands of artist pages, venue pages and price bands that are read often and changed rarely.

A chef can taste a pot and know it has gone bad. But a cache cannot know its copy is old; nothing in Redis knows the database changed. Only the TTL or your own delete code ends the life of an old entry, so you need both.

### Cache-aside: How It Works (The Flow)

A fan opens the venue and price page for event 877, the Holi Colour Run in a city park:

1. The app calls `GET /events/877` through API Management to `catalogue-api`.
2. `catalogue-api` asks Redis for the key `catalogue:event:877:v1`. On a **hit**, it returns the value at once, in about a millisecond.
3. On a **miss**, `catalogue-api` reads the event, venue and price bands from its database.
4. It writes the result to Redis with a TTL of 10 minutes plus a random 0–2 minutes (the **jitter**; more on that below). Then it returns the result to the fan.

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

Read it as two loops. The top loop (steps 1 and 2) is the fast path that serves almost every request. The bottom loop (steps 3 and 4) runs only on a miss. It refills Redis, so the next request takes the fast path.

**Writes.** When Mohan changes a price band in the admin screen, `catalogue-api` does two things in this order:

- (a) update the database;
- (b) then **delete** the Redis key.

It deletes instead of overwriting, because the next reader will load a fresh, complete copy. Deleting is also safe to repeat.

**The race that "database first, then delete" does not fix.** A race means the result depends on timing. Deleting on write is right, but there is a gap. Look at two requests that happen at the same time:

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

The reader got the old row just before the update, and wrote it into the cache just after the delete. Nothing is broken; it is only timing. The old value then stays until its TTL ends.

This is the main reason prices have a 60-second TTL. The TTL is the **only** thing that limits this race. There are stronger fixes. You can delete the key again a second or two after the write. Or you can store a version number with the value and never overwrite a newer one.

But for MelaPass's prices, a short TTL plus "never charge from the cache" was enough.

**Choosing TTLs.** A TTL is a promise about how old the data is allowed to be. Ask Mohan, not the code.

| Data | TTL (illustrative) | Also delete on change? | Why |
|---|---|---|---|
| Artist biography and photos | 24 hours | Yes | Changes a few times a year |
| Venue address, gates, accessibility notes | 1 hour | Yes | Rare changes, but must be right on the day |
| Event details and line-up | 10 minutes | Yes | Changes a few times a week |
| Price bands shown on the page | 60 seconds | Yes | Prices matter; keep old data very short |
| Live seat availability | Do not use cache-aside | — | Changes every second in a drop; use the read model from Chapter 5 |
| The price you really charge | **Never from a cache** | — | `booking-api` reads the source of truth at payment time |

**When something goes wrong:**

- **The stampede.** At 10:00:00, the hot key for the drop expires. In the same second, 2,400 requests miss and all ask the database together. The database slows, requests pile up, and the page goes down at the worst moment.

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

The fix has four parts, and MelaPass uses all of them.
- (a) **Single-flight**: only the first request that misses rebuilds the key. The others wait a few milliseconds and read the fresh value.
- (b) **Jitter**: add a random few minutes to every TTL, so keys do not all expire together. When many keys expire at once, it is called a cache **avalanche**.
- (c) **Pre-warming** (filling the cache early): a job loads the drop's keys into Redis at 09:45.
- (d) **Early refresh**: refresh a hot key in the background shortly before it expires.

- **Redis is down or slow.** Every request becomes a miss, and the database gets the full load at once. Give Redis calls a short timeout and a circuit breaker ([Chapter 7](#arch-resilience)). Also limit how many requests may go through to the database. A slower page is better than a dead database.
- **An old value stays.** The database update worked but deleting the key failed (a short network problem). The TTL is the safety net: for prices, the old value lasts at most 60 seconds. That is why short TTLs and deleting go together.

**Edge cases and exceptions:**

- **Misses that never become hits.** A bot asking for events 1 to 1,000,000 that do not exist misses every time, and every miss hits the database. Cache "not found" too, for a short time (say 30 seconds), and let the WAF rate limit handle the bot.
- **One key, too busy.** On drop morning, one event key can get tens of thousands of reads a second, all on one Redis shard (one slice of Redis). A small cache inside the app takes most of that load off Redis. This is HybridCache's local layer, lasting a few seconds.
- **A deploy changes the shape.** New code adds a field to `EventDetails`, but the cache still holds values written by the old code. Change the version in the key (`:v1` to `:v2`) whenever the cached shape changes. Then old and new code never read each other's values.
- **Memory fills up.** When Redis runs out of memory, it removes keys by its eviction (removal) rules. Then the hit ratio (share of reads found in the cache) drops, and it looks like a bug. Watch evictions as well as the hit ratio. Size Redis for the data used in the busiest hour.

#### TTLs in numbers: why short isn't expensive

"Only 60 seconds?" asks Suresh. "Then Redis is always empty, and my database is back at 98%."

"Let's calculate it first," says Amit.

For busy data, the maths says no. Take the 300 busy catalogue keys from the use case below, and 3,000 page reads a second across them on drop morning (illustrative).

| TTL | Database reads a second, at most | Hit ratio |
|---|---|---|
| No cache | 3,000 | 0% |
| 10 minutes | 300 keys ÷ 600 s = 0.5 | over 99.9% |
| 60 seconds | 300 keys ÷ 60 s = 5 | over 99.8% |
| 5 seconds | 300 keys ÷ 5 s = 60 | about 98% |

For a busy key, the database sees **one read per key per TTL**, however many fans are reading. So cutting the price-band TTL from 10 minutes to 60 seconds cost five reads a second. In return, old data can stay ten times less long.

The maths only goes against you for rarely read keys, where a key is read less than once per TTL. There a cache barely helps at any TTL. The 97% hit ratio in the results table is lower than these numbers because there are many rarely read keys.

### Cache-aside: The Microsoft / Azure Stack

| Part in the flow | Azure service | Why this one | Other option |
|---|---|---|---|
| The cache | **Azure Managed Redis** `redis-melapass-prod-uks`, Balanced tier (4:1 memory to vCPU) | The current Redis service on Azure; keeps data in memory, very fast, supports Entra ID sign-in | A memory cache inside each app, for tiny data per replica. Do not choose Azure Cache for Redis for new work: it is retiring (Basic, Standard and Premium after 2028-09-30; Enterprise tiers after 2027-03-31) |
| The app doing cache-aside | `catalogue-api` on **Azure Container Apps** | Owns the catalogue data, so it owns deleting old entries | — |
| Source of truth | `catalogue-api`'s own database (Azure SQL Database) | Strong and safely stored, but slower and more costly per read | Azure Cosmos DB |
| Static pages and images | **Azure Front Door** `afd-melapass` caching | Artist photos and static pages are cached at the edge (close to users), before they reach Azure at all | — |
| Network | **Private Endpoint** (private network address) for Redis in the Container Apps virtual network | Redis is never open to the internet | — |
| Identity | **Managed identity** with Entra ID sign-in to Redis | No access keys in config | Access keys stored in Key Vault `kv-melapass-prod-uks` |
| Watching it | **Azure Monitor** numbers: hit ratio, server load, memory used, evictions | A falling hit ratio is the early warning | — |

Azure Managed Redis has three families of in-memory tiers: Memory Optimized (8:1 memory to vCPU), Balanced (4:1) and Compute Optimized (2:1). Flash Optimized, which mixes RAM and NVMe (fast disk), is GA for the sizes A250 to A1500. For a catalogue cache with small values and many reads, Balanced is a sensible start. Measure, then change.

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

**Build it: read through the cache, delete on write.** C# on .NET 10 with `StackExchange.Redis`. The `IDatabase` is created once at start-up and signs in with `DefaultAzureCredential` through the Entra ID extension (shows the shape only; check the current Azure Managed Redis docs).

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

Stampede protection is missing in this code. In real .NET code, look at **HybridCache** (`Microsoft.Extensions.Caching.Hybrid`). It combines a fast cache inside the app with a shared cache like Redis. When many requests miss the same key at once, it makes them wait for one rebuild. Check the current docs for its options.

> **Interview tip:** when asked "how do you keep a cache consistent?", do not say "you can't". Say: "database first, then delete the key; a short TTL as the safety net; never read money from the cache; and single-flight on hot keys." That answer covers the four things interviewers listen for.

### Cache-aside: Real-World Use Case

**The problem.** During the Monsoon Beats drop, the `catalogue-api` database stayed at 98% CPU for 40 minutes. Suresh pulled the query numbers: 92% of all reads were the same 300 artist, venue and event pages. Neha asked what beginners always ask: "Why not just buy a bigger database?"

Arjun answered with a picture. "A bigger database is like getting a second fridge because your cooks keep walking to it. You'd pay for that fridge all week, for one busy hour on Saturday. The pots by the stove are cheaper, and they make every order faster, not just the busy ones."

**The choice.** Amit added cache-aside to the five busiest `catalogue-api` endpoints, with the TTL table above. Mohan agreed the limits on how old data can be. Suresh added a dashboard tile for the hit ratio and an alert if it falls below 85%.

Pooja asked for one thing for the mobile app: small responses. So the cached value became a small, phone-friendly shape instead of the full database row. This cut the data size by about 60%.

**A lesson on the way.** In the first week, Mohan changed an early-bird price band from £35 to £40. He did this at 09:50, ten minutes before the Holi Colour Run went on sale.

- The delete code had a bug and did not delete the key.
- For eight minutes, the page showed £35.
- The checkout charged £40, because `booking-api` always reads the real price.
- About 60 fans saw two different prices and some complained.
- Nobody paid too much by mistake, because money was never read from the cache.

The team fixed the bug and cut the price-band TTL from 10 minutes to 60 seconds. Mohan added a rule: no price changes in the 30 minutes before a drop.

**The result.** In the Holi Colour Run drop (month 20), with the pre-warm job running at 09:45:

| Measure | Monsoon Beats (before) | Holi Colour Run (after) |
|---|---|---|
| Catalogue database CPU at peak | 98% | 18% |
| Cache hit ratio | — | 97% |
| Venue page time at the 95th percentile (95 out of 100 are faster) | 4.8 seconds | 120 ms |
| Stampedes on the drop key | — | 0 (pre-warmed, single-flight) |

**In other industries:** most online shops cache product pages this way. There are very many reads, few changes, and a few seconds of old data is fine. The basket and checkout always read the real price and stock.

### Cache-aside: Trade-offs (Pros & Cons)

| Pros | Cons |
|---|---|
| Much faster reads for data that is read often and changed rarely | Data can be old; you must decide how old is acceptable |
| Protects the database, so you can run a smaller one | Delete bugs are easy to write and hard to see |
| Only data that is really read gets cached, so memory is well used | The first read after expiry is slow (a miss), and busy misses can stampede |
| If Redis fails, the app still works, just slower (if you planned for it) | One more service to pay for, secure, size and watch |
| Easy to add to one endpoint at a time | Caching the wrong thing (live seats, prices you charge) does real harm |

"Data can be old," Mohan reads. "Who decides how old?"

"You do," says Arjun. "The code only keeps your promise."

Suresh is still at the fourth line. "If Redis fails, 3,000 reads a second go straight to the database?"

"Only if we let them all in," says Amit. "This way out needs a limit too. Some pages get slow, but the database stays alive."

> **Boundary check:** cache-aside makes reads fast and cheap; it never makes them **correct**. Every read can be up to one TTL old, by design and because of the race above. For example, a price band on the page can be 60 seconds old. It does nothing for data that is written a lot or has a low hit ratio.

> **Mini-challenge:** Amit adds `AccessibilityNotes` to `EventDetails` and deploys `catalogue-api` at 14:00. Until about 14:12, venue pages show no accessibility notes, even when the new replicas serve them. Nobody touched the database. Why, and which character in the code above would have stopped it?

<details><summary>Answer</summary>

The new replicas read cached values that the **old** code wrote, in the old shape. When the JSON is read back, the missing field is silently filled with null. So the pages show no notes until those keys expire (10 minutes plus up to 2 of jitter: about 14:12).

The fix is the version in the key. Change `catalogue:event:{id}:v1` to `:v2` in the same release. Then new code reads only values written by new code. The old keys simply expire.

</details>

**Use it when:**

- The same data is read much more often than it is written (10 reads per write or more is a good sign).
- Slightly old data is acceptable, and the business has agreed how old.
- The database is the limit, or reads are costly (joins, calls across services).
- You want a cheap, step-by-step improvement without changing how data is written.

**Avoid it when:**

- The data changes every second and must be exact, like live seat counts in a drop. Use a pushed read model or read the source.
- The data is money or permissions at the moment of decision. Always read the source of truth.
- Every request asks for something different (low hit ratio). The cache is just one more step.
- The team cannot promise to watch hit ratio, memory and evictions.

**Rule of thumb:** cache what is read often, changed rarely and safe to be a little old, and never charge a fan from a cache.

> 🔗 **Deep dive:** [Services: caching, the cheapest speed-up and the easiest way to show wrong data](#services-data/h-caching-the-cheapest-speed-up-and-the-easiest-way-to-show-wrong-data) covers patterns beyond cache-aside. [System Design: the cache stampede](#sd-caching/h-6-failure-mode-1-the-cache-stampede-thundering-herd) and [Stampede fixes](#sd-caching/h-stampede-fixes) go deep on hot keys. [Services: code for caching with Azure Managed Redis](#services-data/h-code-caching-with-azure-managed-redis) has a fuller example.

## Claim check

A **claim check** keeps a big file in storage and sends only a small note that says where it is.

### Claim check: The Simple Concept

Think about a cloakroom at a theatre.

- You arrive with a heavy winter coat and a big bag. You do not carry them to your seat.
- You give them to the cloakroom, and you get a small numbered ticket.
- During the show, you carry only the ticket.
- Afterwards, you give back the ticket and get your coat.

The ticket is tiny, but it points to something big that is kept safely somewhere else.

That is the **claim check** pattern. When a message would carry a large file, you:

1. Put the large file in a store built for large files (on Azure, **Blob Storage**).
2. Send a small message that carries only a **reference** to it (a "claim check"): where it is, which version, how big.
3. Let each receiver use the reference to get the file itself, when and if it needs it.

Message brokers are built for many small messages that move fast. Blob Storage is built for big files, kept cheaply. The claim check lets each do the job it is good at.

| In the cloakroom | In MelaPass |
|---|---|
| The heavy coat | A venue seat-map file (14 MB of JSON for a big arena) |
| The cloakroom | Blob Storage in `stmelapassproduks`, container `seat-maps` |
| The numbered ticket | A small event or message with the blob's URL, version and size |
| Carrying only the ticket into the show | The message travels through the broker at about 1 KB |
| Giving back the ticket to get the coat | The receiver downloads the blob (stored file) by URL, with its managed identity |
| The cloakroom worker who checks your ticket | Azure role-based access: only services with read permission can get it |

**Why not just send the file?** Brokers have a hard limit on message size. For Azure Service Bus:

| Service Bus tier | Maximum message size |
|---|---|
| Standard | 256 KB |
| Premium | 1 MB by default; can be raised to up to 100 MB per entity when sending over AMQP (1 MB over HTTP) |

Even where large messages are allowed, they are a bad fit. Every retry, every resend after a failed handler and every subscriber moves the whole file again. Big messages slow the queue for small, urgent messages behind them. And they use broker capacity that you pay for, used or not.

> **In plain English:** messages should say "something happened, and here is where to look". When the thing is big, they should not carry the thing itself.

A cloakroom keeps your coat until you come back, however late. But Blob Storage keeps a file only as long as its lifecycle rules (auto-delete rules) say. So a claim check can point at a coat that is already gone. Also, a copied cloakroom ticket is useless to a thief without your face. A copied SAS link works for anyone, so the links last a short time and allow very little.

### Claim check: How It Works (The Flow)

A big arena joins MelaPass. Its seat map is a 14 MB JSON file: 25,000 seats with positions, price zones, accessibility tags and view notes. This is how it flows now:

1. Venue staff open the venue portal and ask `catalogue-api` for an upload link.
2. `catalogue-api` returns a **short-lived SAS link** (a shared access signature). It is a URL that allows one upload to one blob name for 15 minutes. It is signed with a user delegation key (a key tied to an Entra ID identity). This is the **valet key** pattern (a limited key, like the one you give a parking attendant). The big file never passes through `catalogue-api`.
3. The venue's browser uploads the file straight to Blob Storage as `seat-maps/42/v7.json`. Every new version gets a **new name**; old versions are never overwritten.
4. When the upload finishes, the storage account's **Event Grid system topic** raises a `BlobCreated` event. The event carries the blob's URL, size and ETag (a version fingerprint), but not the file. This is the claim check, and Azure writes it for you.
5. Event Grid pushes the event to two subscribers:
   - `booking-api`, which owns the seat ledger;
   - a function in `func-melapass-tickets-prod-uks` that makes small, phone-sized seat-map pieces (tiles) for the mobile app.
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

The only big arrow is step 3, straight from the venue into Blob Storage. Everything after that moves a few hundred bytes. The two receivers each get the file in their own time, and a slow one never holds up the other.

Here is the same idea in one picture, for when you build your own message:

```text
Message with the file inside:
  [ header | 14 MB seat map ..................... ]
  too big for the broker. Rejected.

Message with a claim check:
  [ header | url: seat-maps/42/v7  size: 14 MB ] = 1 KB
  the 14 MB file waits in Blob Storage
```

You can send your own Service Bus message instead of using Event Grid. Then the body is just that small reference. It holds the URL, the version and the size. If possible, it also holds a hash (a short fingerprint), so the receiver can check the downloaded file.

**When something goes wrong:**

- **The blob is gone when the receiver arrives.** A lifecycle rule deleted old seat maps after 7 days, but a receiver was down for longer. Or the version was replaced. Fixes:
  - never overwrite (new name per version);
  - keep blobs longer than your longest possible message delay (MelaPass keeps seat maps for 400 days, illustrative);
  - have receivers treat "blob not found" as a clear, logged error, not a crash loop.
- **The same event arrives twice.** Event Grid delivers at least once, like Service Bus. `booking-api` records "imported seat-maps/42/v7 with this ETag" and skips repeats. This is the same idempotency idea as in the outbox.
- **A receiver is not allowed to read the blob.** You see `403 Forbidden` on the download. Give each receiver's managed identity the **Storage Blob Data Reader** role on the `seat-maps` container only, not the whole account.

**Edge cases and exceptions:**

- **Events out of order.** A venue uploads v7, sees a mistake and uploads v8 a minute later. Event Grid does not promise order, so `booking-api` may receive v8 first. If it imports whatever arrives, v7 can overwrite v8. Keep the "latest imported version" per venue and ignore anything older.
- **A file that is wrong, not missing.** It could be invalid JSON, a seat map with 25,000 seats and no price zones, or a 2 GB file.
  - SAS links cannot limit upload size, so check the size in the event **before** downloading.
  - Check the content, and mark the version **Rejected** with a reason the venue can read.
  - For files from outside parties, think about malware scanning (check the current docs for Defender for Storage).
- **Slow work behind a push.** Event Grid waits only a short time for a handler to answer, then tries again (check the current docs for the timeout). Making tiles for a huge arena can take longer. So accept the event quickly, put a small job on a queue, and do the heavy work there.

> **Watch out!** A SAS link is a bearer token: anyone who has it can use it. Keep SAS links short-lived, limited to one blob and one action (write, or read), and signed with a user delegation key instead of the account key.

### Claim check: The Microsoft / Azure Stack

| Part in the flow | Azure service | Why this one | Other option |
|---|---|---|---|
| The cloakroom | **Azure Blob Storage** in `stmelapassproduks`, container `seat-maps` | Built for large files; cheap; has price tiers and lifecycle rules; zone-redundant options (copies in several datacentre zones) | Azure Files (for SMB file shares, not needed here) |
| Upload link | **User delegation SAS**, issued by `catalogue-api` with its managed identity | Big uploads go straight to storage, not through the API | Upload through the API (fine for small files only) |
| The claim check | **Azure Event Grid** system topic on the storage account, `BlobCreated` events | Azure raises the event by itself after a successful upload; Basic tier system topics push to handlers | A Service Bus message you send yourself, with the reference as its body |
| Receiver 1 | `booking-api` on **Azure Container Apps** (Event Grid webhook) | Owns the seat ledger, so it imports the seat map | — |
| Receiver 2 | **Azure Functions** `func-melapass-tickets-prod-uks`, Event Grid trigger | Work that comes in bursts, only when a venue uploads; cheap at low volume on Flex Consumption | A Container Apps job |
| Delivery to phones | **Azure Front Door** `afd-melapass` caching the small tiles | Pooja's app downloads a 180 KB tile instead of 14 MB | — |
| Access control | **Managed identity** with Storage Blob Data Reader / Contributor roles | No account keys anywhere | — |

> **Why Event Grid for the uploads, and not Service Bus?** "A seat map has arrived" is news that Azure Storage can tell by itself. Event Grid pushes it to both receivers, and no code has to send anything. A Service Bus message needs a sender, and the upload could work while the message fails. **I'd change when** an import takes long or must run in order. Then I'd put a queue behind the event. [Duel in detail](#why-events/h-event-grid-or-service-bus)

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

**Build it: upload once, pass a reference.** C# on .NET 10 with `Azure.Storage.Blobs` and the Functions isolated worker model. It shows the shape only. Check the current docs for the Event Grid trigger types.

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

Amit tried compressing the file (gzip) first. Then he had a second idea. "We cut the 14 MB into 60 messages of about 240 KB, and join them again on the other side. That fits the size limit."

"And when 59 parts arrive?" asked Suresh. "Who do they call at night?"

Splitting is a bad choice, for three reasons:

- **Joining the parts is a new system.** The receiver must collect all 60 parts, in any order, and keep them somewhere. It must also know when it has all of them.
- **Partial failure is normal.** Part 37 is dead-lettered. Now 59 parts are waiting, and someone must decide to wait, send again, or give up.
- **Nothing gets smaller.** Every resend and every subscriber still moves the parts, and the queue is still blocked for small, urgent messages.

The claim check gives you all of that for free. Blob Storage keeps the file in one piece. The upload either finishes or it does not.

The message stays at about 1 KB. Splitting large data into messages makes sense only for real streams, where each part is useful alone, and those belong on Event Hubs, not a queue.

### Claim check: Real-World Use Case

**The problem.** In month 19, a big arena joins MelaPass for next season's **Riverside T20** final. Its seat map is 14 MB. The venue sync job was written in a hurry in month 12, when seat maps were 40 KB.

It put the whole file inside a Service Bus message. The broker rejected it, and the job kept retrying all weekend. Three venues had no seat map, and Mohan could not open sales.

Amit tried gzip first. The file went down to 2.1 MB, still too big. Neha found the Premium tier setting that allows up to 100 MB per entity. "Can't we just turn that up?"

Arjun did not say no. "You could. Then think about what happens next. The `tickets` subscription doesn't care about seat maps, but now big messages sit in the same namespace as our drop-day traffic. A handler fails and the broker sends 14 MB again, ten times. And next year the stadium's map is 40 MB. The broker is the post van, not the warehouse."

**The choice.** The team moved seat maps to Blob Storage. They used the valet-key upload, a version in each file name, and Event Grid's `BlobCreated` event as the claim check. Pooja joined in, because she had her own problem.

The mobile app had been downloading the full seat map, which was painful on a phone at a crowded station. The tile function gave her small files, one per section, cached at Front Door.

**The result.**

| Measure | Before | After |
|---|---|---|
| Largest message on Service Bus from seat maps | 14 MB (rejected) | No seat-map messages at all; Event Grid events of about 1 KB |
| Time from venue upload to seat ledger ready | Never (failed) | About 40 seconds |
| Seat-map download on the phone app | 14 MB | 180 KB per section tile |
| Versions kept for audits and disputes | None | Every version, by name |

**One upload, byte by byte.** This is what really moved when the arena uploaded v7 (sizes from the table above, times illustrative).

| Step | What moves | Size | Through |
|---|---|---|---|
| Ask for an upload link | A request and a SAS URL | under 2 KB | `catalogue-api` |
| Upload | The seat map | 14 MB | Straight to Blob Storage |
| `BlobCreated` | URL, size, ETag | about 1 KB | Event Grid |
| Import to the seat ledger | The seat map, read once | 14 MB | Blob Storage to `booking-api` |
| Make phone tiles | The seat map, read once; tiles written | 14 MB in, about 180 KB per tile out | Blob Storage to the function |
| A fan opens the arena on the app | One section tile | 180 KB | Front Door's cache |

The 14 MB file crosses the network three times in total, each time by a service that needs it. Not one byte of it goes through Service Bus or `catalogue-api`.

Sunita's comment in the review: "So the fix was to stop posting the sofa and post the address instead."

**In other industries:** most insurance and claims systems send a "document uploaded" message with a link, while the scanned PDFs stay in storage. Video platforms do the same. The upload goes to storage, and only a "new video at this address" message starts the processing.

### Claim check: Trade-offs (Pros & Cons)

| Pros | Cons |
|---|---|
| Messages stay small and fast, so the broker stays healthy for urgent traffic | Two systems to manage instead of one (broker plus storage) |
| No hard limit on file size; Blob Storage handles very large files cheaply | The file and the message can stop matching (deleted blob, wrong version) |
| Each receiver gets the file only if and when it needs it | Extra delay: a second network call to get the file |
| Versioned blobs give a free history for audits | Security is now in two places: broker permissions and blob permissions |
| Cheaper than paying for a broker tier sized for big messages | Lifecycle rules need thought, or you keep files for ever (cost) or delete them too soon (errors) |

> **Boundary check:** a claim check separates **what happened** from **the data itself**, so the two can stop matching. The blob can be deleted, replaced or unreadable when the receiver arrives. It adds a second permission system and a second network call. For messages of a few KB it is only extra work. For example, an order number and a seat don't need a cloakroom. For files that must arrive together with the message as one unit, it is the wrong tool.

> **Mini-challenge:** a venue uploads seat map v7 at 11:00:00 and v8 at 11:00:40. Because of a retry, `booking-api` receives the v8 event at 11:00:42 and the v7 event at 11:00:45. It imports whatever arrives. What seat map does the arena have at 11:01, and what one-line rule stops this?

<details><summary>Answer</summary>

v7, the older and wrong one: it arrived last and overwrote v8. The import is not wrong, only the order is.

The rule: **only move forward**. `booking-api` stores the highest version it has imported for each venue and ignores any event with a lower version. Every version has its own blob name, so the version number is right there in the URL. The check costs nothing.

</details>

**Use it when:**

- A message would carry a file bigger than a few hundred KB, or bigger than the broker allows.
- Several receivers need the same big file, or some receivers do not need it at all.
- You want to keep versions of the file for audit or replay.
- An outside party (a venue, a partner) creates the file and can upload it straight to storage.

**Avoid it when:**

- The message content is small (a few KB). The extra step adds delay and more parts for nothing.
- The receiver must have the data together with the message, and you cannot accept "blob not found" at all.
- Your receivers cannot reach the storage account (for example, a partner outside your network with no way to give access).

**Rule of thumb:** if the content is bigger than the envelope, put the content in Blob Storage and send the address.

> 🔗 **Deep dive:** [Design Patterns: Claim Check](#dp-claim-check-async/h-pattern-claim-check) explains how it works and its limits, and [Valet Key](#dp-claim-check-async/h-pattern-valet-key) explains the upload link. [System Design: big files belong in blob storage, not in your API](#sd-data-pipelines/h-part-a-big-files-belong-in-blob-storage-not-in-your-api) shows the upload side at large scale.

## Common mistakes

Numbers 1 and 4 cost MelaPass 1,180 seats and 37 tickets on one Saturday. Look for your own system in the other eight.

| # | The mistake | Why it hurts | The fix |
|---|---|---|---|
| 1 | Writing a saga step without its compensation ("we'll add the undo later") | The first real failure leaves data half-done, like the 1,180 stuck seats | Design the undo step in the same pull request as the do step, and test the failure path first |
| 2 | Compensations that are not idempotent | A retried refund refunds twice; a retried release frees a seat someone else just bought | Key every step and compensation by booking id, and check "already done?" before acting |
| 3 | Doing I/O (outside calls) inside a Durable Functions orchestrator (HTTP calls, `DateTime.UtcNow`, random numbers) | Replay gives different results and the orchestration breaks in strange ways | Keep the orchestrator deterministic; put all I/O in activities; use the context's own clock |
| 4 | "Save, then publish" without an outbox | Messages are lost when a process dies between the two calls | Save the message in the same transaction; let a relay publish it |
| 5 | Thinking the outbox gives exactly-once delivery | Duplicates get through and are processed twice | Turn on Service Bus duplicate detection **and** make every consumer idempotent with an inbox |
| 6 | Caching data that must be exact (live seats, the price you charge) | Fans see wrong seats or wrong prices at the moment of decision | Cache only data that is safe to be a little old; read money and stock from the source of truth |
| 7 | Same TTL for every key, no stampede protection | Keys expire together and the database crashes at 10:00:00 | Add jitter, pre-warm before drops, and use single-flight (for example HybridCache) on hot keys |
| 8 | Overwriting the same blob name in a claim check | A receiver reads a newer file than the message described, or a half-replaced one | Give every version a new blob name, and put the version or ETag in the message |
| 9 | Changing a saga's status only after starting its compensations | Late workers get into the gap and act on a booking that is being undone | Change the status that late work checks **before** the first compensation runs |
| 10 | Saving the inbox record and the effect in separate writes | A crash between them either repeats the effect or loses it | Insert the handled message id and the effect in one transaction |

## Key takeaways

- When one business action covers several services, there is no single transaction. A **saga** replaces it with small local steps, each with a **compensation**.
- **Orchestrate** sagas that have an order, deadlines and compensations (Durable Functions). **Choreograph** simple fan-out where nobody waits (Service Bus topics). Most systems use both.
- The payment is the **pivot**: before it, give up freely; after it, keep going and refund only as a last choice.
- "Save, then publish" loses messages. The **transactional outbox** saves the message with the data in one transaction, and a relay publishes it later.
- The outbox gives **at-least-once** delivery. Use it with Service Bus duplicate detection and idempotent consumers.
- **Cache-aside** reads Redis first and the database only on a miss. Choose TTLs with the business, delete keys on writes, and never charge from a cache.
- Protect hot keys from **stampedes** with jitter, pre-warming and single-flight.
- Use **Azure Managed Redis** for new designs. Azure Cache for Redis is retiring.
- **Claim check**: big files go to Blob Storage; messages carry only a reference. Service Bus limits messages to 256 KB on Standard and 1 MB by default on Premium (up to 100 MB per entity over AMQP).
- All four patterns need the same habit: **make every receiver safe to run twice**.

## Check yourself

**1. Neha says, "A saga is just a distributed transaction with extra steps." What is the key difference?**

<details><summary>Answer</summary>

A distributed transaction locks everything until all parts save together, so nobody ever sees a half-done state. A saga saves each step for real, at once, in its own service. Other people can see the in-between state (a seat shown as held).

If a later step fails, the saga runs compensations that undo earlier steps in business terms, such as a refund. So a saga is eventually consistent, and a distributed transaction tries to be consistent at once.
</details>

**2. In the booking saga, the card is declined. Which compensations run, and in what order?**

<details><summary>Answer</summary>

Only one: **ReleaseSeat**, which adds `SeatReleased`. The payment step failed, so there is nothing to refund, and the ticket step never started. Compensations run only for steps that already succeeded, newest first. If the ticket step had failed after a successful payment, the order would be: refund (`RefundRequested`, then `RefundCompleted`), then release the seat.
</details>

**3. The relay sends `OrderPlaced`, then crashes before marking the row as sent. What happens next, and what stops a fan getting two tickets?**

<details><summary>Answer</summary>

When the relay restarts, it sends the same message again, because the row still looks unsent. Two safety nets stop a double ticket. Service Bus duplicate detection drops the second message if it has the same `MessageId` and arrives within the detection window.

And `tickets-worker` keeps an inbox of handled message ids and skips any it has already processed. The second one is the real guarantee.
</details>

**4. Mohan wants live seat availability cached for 30 seconds to reduce database load during a drop. What do you tell him?**

<details><summary>Answer</summary>

Not with cache-aside. Seat availability changes every second in a drop. A 30-second-old answer means fans choose seats that are already gone, which leads to failed bookings and angry fans.

Use the pushed read model from Chapter 5 for the event page, which events keep up to date. Have `booking-api` check the seat ledger for the real answer when a fan tries to hold a seat.

Cache-aside is for data that is safe to be a little old.
</details>

**5. A partner wants to send MelaPass 30 MB event-poster packs. They suggest the Premium tier of Service Bus, "because it allows 100 MB". What is your answer?**

<details><summary>Answer</summary>

It is technically possible on Premium over AMQP if you raise the entity limit, but it is the wrong tool. Every resend and every subscriber moves 30 MB again, and big messages slow down the small, urgent ones.

Use a claim check instead. The partner uploads the pack to Blob Storage with a short-lived SAS link. The message (or Event Grid's `BlobCreated` event) carries only the URL, version and size.
</details>

**6. A booking's payment capture times out at minute 9 of its 10-minute seat hold. The partner confirms the capture at minute 12. What must happen, and which step checks it?**

<details><summary>Answer</summary>

The hold ended at minute 10, so the seat may already belong to someone else. When the saga continues with "captured", `ConfirmOrder` must check that the seat is still held **by this booking** before confirming.

If it is, confirm as normal. If it is not, the saga runs the refund path and tells the fan honestly. Confirming without the check would sell one seat twice.

</details>

**7. `catalogue-api` serves 400 hot event keys, each read hundreds of times a second during a drop. Mohan wants the price-band TTL cut from 60 seconds to 10. Roughly how many extra database reads a second does that cost at most, and is it worth it?**

<details><summary>Answer</summary>

At most one read per key per TTL.

- Today: 400 ÷ 60 ≈ 7 a second.
- After: 400 ÷ 10 = 40 a second.

That is about 33 extra reads a second, which a catalogue database hardly notices. In return, the oldest possible price goes from a minute old to ten seconds old. This is usually worth it for prices. The real risk is not the hot keys; make sure single-flight still protects each key when it expires.

</details>

## Where to go deeper

If you open only one, take the second. It shows how to build the relay, and how to watch it.

- [Design Patterns: Saga, choreography vs orchestration](#dp-saga): pivots, isolation problems, and the story of an event nobody was listening for.
- [Messaging: the dual-write trap and the outbox](#messaging-outbox): relay designs, change data capture options on Azure, the inbox, clean-up and monitoring.
- [Messaging: the checkout saga with Durable Functions](#messaging-failures/h-7-the-checkout-saga-with-durable-functions): a complete orchestrator with retries and dead-letter handling.
- [Services: Idempotency, retries and sagas](#services-resilience/h-how-an-idempotency-key-works): how idempotency keys work; every pattern in this chapter needs them.
- [System Design: Distributed caching](#sd-caching): where to cache, ways it fails, sizing, and keeping a cache the same as the database.
- [Design Patterns: Claim check, async request-reply and valet key](#dp-claim-check-async): the three large-file patterns together.
- [Azure Services Field Guide: Azure Managed Redis](#azs-databases/h-azure-managed-redis) and [Azure Service Bus](#azs-integration/h-azure-service-bus): production settings for the two services this chapter uses most.
- In this track, see [Chapter 3](#arch-event-driven) for the `OrderPlaced` fan-out, [Chapter 4](#arch-serverless) for Durable Functions basics and [Chapter 5](#arch-cqrs) for the read model. See [Chapter 7](#arch-resilience) for retries and circuit breakers, and [Chapter 9](#arch-change-scale-patterns) for what happens in year two. Use [the decision matrix](#arch-decision-matrix) to compare every pattern.

## Next steps

- [Chapter 9 · Strangler fig, load levelling and stamps](#arch-change-scale-patterns)
- [Chapter 7 · Cloud resilience patterns](#arch-resilience)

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
