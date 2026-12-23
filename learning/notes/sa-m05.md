---
title: Module 5 answers · Microservices & Distributed System Patterns (Q201–Q250)
track: Solution Architect Interview Encyclopedia
date: 2026-12-09
summary: Full answers to the Module 5 questions on sagas and undo steps, outbox and idempotency, CQRS and event sourcing, splitting and moving services, resilience patterns, and consensus, clocks and ordering. Each answer gives the root cause, the production fix, the trade-offs and a harder follow-up question.
---

This page answers 50 interview cases about microservices and distributed systems. They matter because once work spans several services, failures and delays can leave your data half done.

## Learning objectives

After reading this page, you'll be able to:

- Design a saga with clear state, safe retries and undo steps that can fail
- Use the outbox, inbox and idempotency keys to avoid lost or repeated work
- Decide where CQRS, event sourcing and service splits are worth their cost
- Stop one slow dependency from taking down the whole system

## In short

This page has the full answers to Module 5 of the [Solution Architect Interview Encyclopedia](#sa-index-1). The questions cover:

- Sagas, compensation (undo steps) and distributed transactions.
- The transactional outbox, inbox and idempotency (doing something twice has the same effect as once).
- CQRS (separate write and read models) and event sourcing (storing every change as an event).
- Splitting services, data ownership, BFF and strangler fig migration (replacing an old system piece by piece).
- Resilience with circuit breakers, bulkheads and retries.
- Consensus (several servers agreeing), leader election, clocks and ordering.

**All 50 answers are here: Q201–Q250.** The titles are also listed in [Index Part 1](#sa-index-1/h-module-5-microservices-distributed-system-patterns-q201-q250). The next module continues in [Module 6 answers](#sa-m06). Earlier modules:

- [Module 1 answers](#sa-m01) (compute and serverless).
- [Module 2 answers](#sa-m02) (AKS and containers).
- [Module 3 answers](#sa-m03) (cloud networking and hybrid).
- [Module 4 answers](#sa-m04) (edge, load balancing and API gateways).

Product behaviour, settings and limits were checked against Microsoft Learn in December 2026. The pages used are listed under Sources. Anything that could not be confirmed is marked "check the current docs" or "shape only". All companies and numbers in the questions are made up.

## How each answer is built

| Part | What you get |
|---|---|
| **Scenario** | The production situation, word for word from the index. |
| **1. Root cause / core challenge** | What is really happening, and the hidden limit or link between parts. Also how to prove it with a metric, log or query. |
| **2. Production architectural fix** | First reduce the damage, then make the lasting fix, then add a guardrail (a safety check). It gives the exact Azure settings, and a short code sample where it helps. |
| **3. Key trade-offs** | What the fix costs, and when you would choose differently. |
| **Follow-up** | The next question from a strict senior interviewer, with a 2–3 sentence answer. |

> **Interview tip:** Answer out loud before you read. Spend 30 seconds on the root cause and how you would prove it. Spend two minutes on the fix, step by step. Spend 30 seconds on trade-offs. Interviewers notice when you jump to a bigger server size (SKU) before you name the real limit.

## Sagas, compensation and distributed transactions (Q201–Q210)

A **saga** is a business action done as a chain of local steps, each with an undo step. These cases cover what happens when the chain breaks.

### Q201. Choreographed travel saga with no state owner

> **Scenario.** A travel site books flight, hotel and car with a saga (a chain of steps with undo actions) where services react to events. After a 20-minute payment outage, about 0.4% of trips have a confirmed hotel but a refunded flight. No service can say who owns the trip's state. What went wrong? Would you move to orchestration (one controller)?

> **The idea:** In **choreography**, services react to events and nobody is in charge. So no one holds the state of a whole trip, or notices when it is stuck.

#### Architectural answer

**1. Root cause / core challenge**

In a choreographed saga, services react to events and no one is in charge. So the trip's state is not stored anywhere. It exists only as a set of events spread across three services.

Each service reacts to the events it sees and applies its own timeout. Nothing holds the fact "trip 123 is at step 4, waiting for payment, deadline 10:25". So when payment was down for 20 minutes, three services made different decisions:

- **Different clocks.** The flight service used up its payment retries and gave up. It compensated (refunded and released the seat). The hotel service waited longer, or had no limit at all. Its handler confirmed on the earlier `FlightHeld` event.
- **A pivot in the wrong place.** Microsoft's Saga pattern defines the **pivot transaction** as the point of no return. Before it, you can undo every step. After it, every step must be safe to retry. Here the hotel *confirmation* ran before the payment was taken. So a step that cannot be undone was on the wrong side of the pivot.
- **Lost or late undo.** `TripCancelled` never reached the hotel service, or it arrived after the confirmation. It may have gone to the dead-letter queue (a queue for failed messages). Or a dual write (two separate saves) failed while publishing it.

To prove it:

- Join all saga events by `tripId` in Log Analytics.
- Count trips that have `HotelConfirmed` and `FlightRefunded` but no `HotelCancelled`.
- Check that these trips group inside the outage time.
- Look for `TripCancelled` messages in the hotel subscription's dead-letter queue.

**2. Production architectural fix**

1. **Repair the 0.4% first.** Rebook the flight if the customer agrees. If not, cancel the hotel while cancellation is still free. Anything that cannot be refunded goes to a queue for a person.
2. **Give the trip one owner.** Use an orchestrator (a process manager, one controller) whose instance ID is the `tripId`. It owns the state, the deadlines and the order of undo steps. On Azure that means one of these:
   - Durable Functions on the isolated worker. Use Durable Task Scheduler as the backend, as Learn recommends.
   - Logic Apps Standard, if analysts must edit steps (the trade-off is in [Q29](#sa-m01/h-q29-durable-functions-or-logic-apps-for-approvals)).
   - A process manager you build yourself. Keep state in Azure Cosmos DB, use Service Bus sessions keyed by `tripId`, and use scheduled messages for timeouts.
3. **Change the order around the pivot.**
   - Place temporary holds on flight, hotel and car. These can be undone.
   - Then authorise the payment (reserve the money). This can be undone: you void the authorisation.
   - **Capture (taking the money) is the pivot.**
   - After it, ticketing and the hotel and car confirmations are steps you can retry. They use idempotency keys (a key that stops double work). They are never undone. They retry, and then go to a person.
4. **Give every wait a saved deadline.** Wrap each wait in a timer that survives restarts. During a payment outage, the orchestrator can keep holds alive until they expire, and retry. It does not need to undo at once.
5. **Move over gradually (strangler).** New trips start in the orchestrator. Trips already running finish on the old path. Each service keeps its handlers, but takes commands from one sender. It publishes replies through an outbox (messages saved with the data).
6. **Add guardrails.**
   - An API to query trip state, and an alert on any trip still open after its time limit (SLA).
   - A nightly check against the suppliers' booking reports.

```csharp
// shape only — check the current Durable Functions docs
var holds = await HoldAll(context, trip);                 // compensable
using var cts = new CancellationTokenSource();
var deadline = context.CreateTimer(context.CurrentUtcDateTime.AddMinutes(25), cts.Token);
var auth = context.CallActivityAsync<AuthResult>("AuthorisePayment",
    new PayCmd(trip.Id, Key: $"{trip.Id}:auth"));
if (await Task.WhenAny(auth, deadline) == deadline || !auth.Result.Ok)
{
    await context.CallActivityAsync("VoidAuthorisation", trip.Id); // safe if none exists
    await ReleaseAll(context, holds);                     // reverse order
    return TripOutcome.Cancelled;
}
cts.Cancel();
await context.CallActivityAsync("CapturePayment", trip.Id);       // pivot
await ConfirmAll(context, holds);   // retryable only: retry policy, then escalate
return TripOutcome.Confirmed;
```

The timeout path voids the authorisation and also releases the holds. This is because a slow authorisation may still succeed after the deadline passes.

**3. Key trade-offs**

| Choice | Gain | Cost |
|---|---|---|
| Orchestration | One owner, one deadline and a state you can query | The controller is a new part to run, scale and version |
| Keep choreography and add a tracker | Less migration work | You can see the state but still cannot control it |
| Holds before the pivot | Clean undo | Suppliers must support holds, and holds expire |
| Durable Functions vs a workflow engine | Written in code and easy to test | Running instances must stay replay-safe when you change versions ([Q24](#sa-m01/h-q24-rescuing-a-non-deterministic-orchestration-deploy)) |

#### Follow-up question and quick answer

> **Follow-up:** Does the orchestrator now become a single point of failure for every booking?
>
> **Quick answer:** Its state is saved, so an outage pauses trips but does not damage them. After a restart, each trip continues from its last saved point. Keep it small: it owns only the step order, deadlines and undo order. Pricing and stock rules stay in the services, so it does not grow into a distributed monolith.

> 🔗 **Go deeper:** [Choreography vs orchestration](#messaging-failures/h-choreography-vs-orchestration) · [Pattern: Orchestration](#dp-saga/h-pattern-orchestration) · [Step 7: the checkout saga with Durable Functions](#services-resilience/h-step-7-the-checkout-saga-with-durable-functions)

### Q202. Crash-safe payout steps and idempotent transfers

> **Scenario.** An insurer's claims payment controller crashes in the middle of a step during a deployment. After restart, it sends 1,300 bank transfers again, because it saved its state only after each step finished. How do you redesign saving steps and the transfer call so a restart is always safe?

> **The idea:** Saving only after a step leaves a gap: the action happened but wasn't recorded. A restart repeats it, so save your intent first and make the call safe to repeat.

#### Architectural answer

**1. Root cause / core challenge**

"Save after the step" leaves a gap between doing the action and recording it. The bank accepted each transfer. Then the deployment stopped the process before it wrote "step 3 done".

On restart, the orchestrator saw step 3 as not started and called the bank again. The bank treated the second call as a new instruction. This is because the request had no fixed idempotency key, or had a new one on each try. 1,300 is the number of payouts caught in that gap.

A durable workflow engine does not remove this gap. It only moves it:

- Learn says Durable Functions activities run **at least once**. If a failure happens after an activity finishes but before its result is saved, the runtime may run it again.
- Learn also warns that checking for an existing result before writing "isn't sufficient to prevent concurrent duplicates".

So two things matter. Where do you record **intent** (what you are about to do)? And does the **receiver** remove duplicates?

To prove it:

- Match bank statement lines to `claimId` and count the claims that were paid twice.
- Compare the time of the second payments with the deployment time.
- Confirm that each pair has different request references.

**2. Production architectural fix**

1. **Limit the damage.** Pause payouts during deployments. Drain gracefully (stop taking new work, then finish or safely drop the running steps). Ask the bank to recall the duplicates through its own process.
2. **Save the intent before the action.** In one local transaction, insert a `Transfer` row with status `Pending`. Give it an idempotency key built from business values (`claimId:payout:1`), protected by a unique constraint. Call the bank only after that commit. The bank's result changes the row to `Sent` or `Rejected`.
3. **After a crash, treat `Pending` as "unknown", not as "not done".** Send again with the **same** key if the bank removes duplicates by it. If not, first ask the bank for the transfer's status by its reference. Never create a new key on retry.
4. **Use an outbox when the transfer goes through a payments service.**
   - Write the transfer command to an outbox table in the same transaction as the claim state.
   - A relay (a worker that forwards messages) publishes it with `MessageId` set to the idempotency key.
   - Service Bus duplicate detection drops repeats within its time window. The default is 10 minutes, and you can set 20 seconds to 7 days.
   - Treat this only as a second safety net. The consumer still removes duplicates with an inbox table (a list of handled messages).
5. **Follow the same rule inside Durable Functions.** At each `await`, the engine saves history and queues the activity message. So the orchestrator itself will not decide again. But the `SendTransfer` activity can still run twice. So it must pass a key built from the instance ID and step, never `Guid.NewGuid()` ([Q25](#sa-m01/h-q25-replay-bugs-that-activate-sims-twice)).
6. **Add guardrails.**
   - A chaos test (break it on purpose) that kills the process between the bank call and the commit.
   - A daily check of `Transfer` rows against the bank statement.
   - An alert when `Pending` rows are older than the bank's normal reply time.

```mermaid
sequenceDiagram
  participant O as Payout orchestrator
  participant D as Azure SQL Database
  participant B as Bank API
  O->>D: Insert Transfer Pending with key claim42-payout-1, commit
  O->>B: Pay with Idempotency-Key claim42-payout-1
  B-->>O: Accepted
  Note over O,D: Crash here, before the status update
  O->>D: Restart finds Transfer Pending, in doubt
  O->>B: Same key again, or a status query
  B-->>O: Already accepted, no second payment
  O->>D: Mark Sent
```

```sql
CREATE TABLE dbo.Transfer (
  IdempotencyKey varchar(100) NOT NULL PRIMARY KEY,  -- claimId:payout:n
  ClaimId        bigint       NOT NULL,
  AmountPence    bigint       NOT NULL,
  Status         varchar(12)  NOT NULL,              -- Pending, Sent, Rejected
  BankReference  varchar(64)  NULL,
  CreatedUtc     datetime2    NOT NULL DEFAULT sysutcdatetime()
);
```

**3. Key trade-offs**

- **Saving intent first** adds one write per step and a checking job. That is cheap compared with 1,300 recalls.
- **The "unknown" state** means some payouts wait for a status check instead of retrying at once. Delay rises a little, and safety improves.
- **An outbox** adds a relay to run and watch. Skip it when the bank call is a direct call, one at a time, protected by the `Transfer` row.
- **Duplicate detection** lowers throughput as the time window grows. So keep the window short and rely on the receiver's key.

#### Follow-up question and quick answer

> **Follow-up:** What if the bank API supports neither idempotency keys nor status queries?
>
> **Quick answer:** Then you cannot get exactly-once, only at-most-once or at-least-once, and for money you choose at-most-once. Mark a crashed `Pending` row as unknown, stop automatic retries, and solve it from the next statement or the bank's own reference. Then put a small payments gateway that you own in front, so the next bank connection gets a key.

> 🔗 **Go deeper:** [The insight: make it one write](#messaging-outbox/h-the-insight-make-it-one-write) · [How an idempotency key works](#services-resilience/h-how-an-idempotency-key-works) · [Q29. Idempotency keys for a payments API](#services-interview-senior/h-q29-design-idempotency-keys-for-a-payments-api-that-must-handle-concurrent-duplicates)

### Q203. Compensations that can never succeed

> **Scenario.** A food delivery site's "refund the card" undo step (compensation) always fails for 2% of cancelled orders. The card is closed or the refund time limit has passed. Those sagas stay "compensating" forever. How should a saga handle an undo step that can never succeed?

> **The idea:** An undo step is a normal action, so it can fail too, sometimes for good. A saga needs a way out: another route, an alert and a person.

#### Architectural answer

**1. Root cause / core challenge**

The design assumed that every undo step succeeds in the end. So it retries with no way out. Learn's Compensating Transaction pattern says the opposite:

- Compensations "can fail".
- Sometimes "manual intervention is the only way to recover".
- The system should then raise an alert with detailed information.

Three gaps cause the stuck 2%:

- **No error types.** "Card closed" and "refund time limit passed" are permanent business answers. But the saga treats them like a timeout and retries for ever.
- **The wrong goal.** The real duty is "return the money to the customer". "Reverse the card charge" is only the cheapest way to do it. When that way is closed, the saga has no other route.
- **No final state.** A saga can enter "compensating", but there is no exit for "cannot undo". It is not done and not visibly broken. So nobody owns it, and finance cannot see the money owed.

To prove it:

- Group the stuck sagas by the last error code from the payment service provider (PSP). They should fall into a few permanent codes.
- Plot their age. It grows with no limit, while temporary failures clear within minutes.

**2. Production architectural fix**

1. **Sort every undo failure into a type.**
   - Temporary (timeouts, 5xx, throttling): retry with exponential backoff and jitter (longer, random waits), with a fixed maximum.
   - Permanent (card closed, window expired, account closed): never retry. Send it to another route.
   - Unknown: a few retries, then treat it as permanent.
2. **Build a ladder of undo options.** Each step on the ladder is its own idempotent step, keyed on `orderId:refund:n`:
   1. Refund to the original card.
   2. Offer another way: store credit in the wallet (instant), or a bank transfer to details the customer gives through a secure form.
   3. If that fails, leave the case for a person.

   Learn's own travel example also prefers a business alternative to a blind rollback. A person makes the high-impact decisions.
3. **Add a queue for people.**
   - In Durable Functions, wait for the customer's choice as an external event. Run a saved timer beside it, to escalate if it takes too long.
   - In a Service Bus design, failed undo messages go to an operations queue with the reason and correlation IDs (IDs that link related records). Learn's Azure example works this way.
   - Each case shows the order, the amount, what was tried and what options are left.
4. **Define final states.** The saga ends as `Compensated`, `CompensatedAlternative` or `ManualResolution`. A maximum-time timer moves any undo still running into `ManualResolution`. So nothing stays in "compensating" for ever.
5. **Record the debt on day one.** When the order is cancelled, record "refund owed to customer" in the ledger (the accounts record). Whichever option succeeds clears it. So finance always sees what is still owed.
6. **Add guardrails.**
   - A dashboard that counts sagas by state and age.
   - An alert when any `ManualResolution` case is older than its time limit (SLA).
   - A weekly check of refunds owed against refunds paid.

```mermaid
stateDiagram-v2
  [*] --> Cancelled
  Cancelled --> RefundToCard
  RefundToCard --> Compensated: success
  RefundToCard --> RefundToCard: transient, retry with backoff
  RefundToCard --> AwaitCustomerChoice: permanent failure
  AwaitCustomerChoice --> RefundAlternative: wallet credit or bank transfer
  AwaitCustomerChoice --> ManualResolution: no answer by deadline
  RefundAlternative --> CompensatedAlternative: success
  RefundAlternative --> ManualResolution: fails
  ManualResolution --> CompensatedAlternative: agent resolves
  Compensated --> [*]
  CompensatedAlternative --> [*]
```

**3. Key trade-offs**

| Choice | Gain | Cost |
|---|---|---|
| Sorting errors by type | Stops endless retries | Every PSP code must be mapped and kept up to date |
| Other ways to refund | Most cases close automatically | Each option needs its own idempotency, audit and fraud checks |
| Queue for people | Handles the really unusual cases | Needs staff, and a time limit to meet |
| Debt recorded at the start | Finance sees what is owed | One extra ledger entry for each cancellation |

Store credit is the cheapest option. It may not be allowed as the *default*. That is a question for the legal and product teams.

#### Follow-up question and quick answer

> **Follow-up:** Can the system just give store credit by default when the card refund fails?
>
> **Quick answer:** That is a legal and product decision, not a technical one. In many places you cannot force credit instead of a cash refund, so offer it and let the customer choose. The saga's job is to record the debt, show the options, and make every option idempotent and auditable.

> 🔗 **Go deeper:** [Pattern: Compensating Transaction](#dp-saga/h-pattern-compensating-transaction) · [Transient vs permanent: the classification table](#messaging-failures/h-transient-vs-permanent-the-classification-table) · [Dead-letter queues: the lost-property office](#messaging-failures/h-dead-letter-queues-the-lost-property-office)

### Q204. Two-phase commit across Azure SQL and Cosmos DB

> **Scenario.** A UK retail bank's architecture board wants two-phase commit (all save or none). It would cover a new ledger service on Azure SQL Database and a card approval service on Azure Cosmos DB. Their reason is "money must be atomic". Settle the debate: two-phase commit, a saga with a pivot step (point of no return), or one ledger boundary. Which do you choose, and why?

> **The idea:** **Two-phase commit** needs every store to take part in one transaction. Azure SQL Database and Cosmos DB can't, so keep money in one boundary or use a saga.

#### Architectural answer

**1. Root cause / core challenge**

The platform decides the first option for you. Two-phase commit (2PC) is not available across these two stores:

- **Elastic database transactions** use 2PC, but only across databases in Azure SQL Database. Learn says that other X/Open XA resource providers, and databases outside SQL Database, **can't participate**.
- **The DTC for Azure SQL Managed Instance** (a transaction coordinator) works across mixed systems, but it is for a different service. And Learn describes no way for Cosmos DB to join an outside coordinator.
- **Cosmos DB's ACID** (all-or-nothing, safe transaction) covers only one logical partition key in one container. A transactional batch is limited to 100 operations, a 2 MB payload and 5 seconds of run time.

Even where 2PC exists, it ties the availability of the systems together. Both sides hold locks while the coordinator decides. If the coordinator fails, they are left not knowing the result.

The real mistake is in the board's starting idea. "Money must be atomic" is about the **ledger rule**: balances, holds and entries always agree. That needs atomicity (all or nothing) in **one** place.

It does not need it across the card approval service's session data. Card networks already work like a saga: first a hold, then clearing, then settlement (final payment).

**2. Production architectural fix**

**Recommendation: one ledger boundary for money, with a saga and an outbox around it.**

1. **Make the ledger the only owner of balances and holds.** The card approval service calls the ledger directly and waits, to place a hold. In one local Azure SQL transaction, the ledger does three things:
   - checks available funds;
   - records the hold;
   - writes an outbox row.

   This makes the hold a semantic lock (a status flag that acts as a lock) that is atomic where it matters.
2. **Keep Cosmos DB for what it does well:** approval requests, device and shop data, and risk data. No balance there is the true one. The approval record and its outbox event share one logical partition (for example `/authId`). They are written in one transactional batch. The change feed (a list of data changes) passes the event to Service Bus.
3. **Run a saga for the whole life cycle, with the pivot in the right place.**
   - The hold can be undone: release it on decline, reversal or expiry.
   - **Posting the cleared amount** (writing the final charge) is the pivot. It happens in the ledger's own transaction.
   - Notifications and analytics come after it and can be retried.
4. **Make every call idempotent.** Hold requests carry the card network's approval reference as the idempotency key. A unique constraint in the ledger protects it.
5. **Scale without 2PC.** Split the ledger into shards (separate databases) by account. Then every hold and entry stays inside one shard. A transfer between two shards is rare. For that, elastic transactions within Azure SQL Database are fine. Or use a two-step transfer through a suspense account (a temporary holding account).
6. **Add guardrails.**
   - Constant checking of holds against approvals, with alerts on any difference.
   - The ledger, not the caller, enforces hold expiry.
   - A runbook (written steps) for approvals that time out with an unknown result.

```sql
-- One local transaction in the ledger: check, hold and outbox together
BEGIN TRAN;
UPDATE dbo.Account
   SET HeldPence = HeldPence + @amount
 WHERE AccountId = @acct
   AND BalancePence - HeldPence >= @amount;
IF @@ROWCOUNT = 0 BEGIN ROLLBACK; SELECT 'Declined'; RETURN; END;
INSERT dbo.Hold (AuthRef, AccountId, AmountPence, ExpiresUtc)       -- AuthRef is unique
VALUES (@authRef, @acct, @amount, DATEADD(day, 7, SYSUTCDATETIME())); -- illustrative expiry
INSERT dbo.Outbox (MessageId, Type, Payload)
VALUES (@authRef, 'HoldPlaced', @payload);
COMMIT;
```

**3. Key trade-offs**

| Option | Verdict | Why |
|---|---|---|
| Two-phase commit | Rejected | Not supported between these stores. It would also tie availability together and keep locks longer |
| Saga across both stores as equals | Possible, but weaker | Every money step can be undone, so others may read a wrong available balance |
| One ledger boundary plus saga | **Chosen** | Money rules are local ACID. Everything else becomes correct after a short delay (eventual consistency) |

The cost is a direct dependency: card approval time now includes a trip to the ledger. Choose differently only if the card network's reply deadline cannot accept that delay. Even then, move the holds into a ledger shard close to the approval service. Do not add 2PC.

#### Follow-up question and quick answer

> **Follow-up:** Sending every approval through one SQL ledger sounds like a bottleneck for speed and availability. Isn't it?
>
> **Quick answer:** Only if it is one database. Shard by account, so each hold is one conditional row update on one shard, and add shards for more volume. Agree a backup rule for when the ledger cannot be reached (for example, approve below a limit). The approval saga then checks and corrects afterwards. That is a reduced service the business has agreed to, not a distributed lock.

> 🔗 **Go deeper:** [Saga vs two-phase commit vs outbox](#dp-cheatsheet/h-saga-vs-two-phase-commit-vs-outbox) · [Why distributed transactions will not save you](#messaging-outbox/h-why-distributed-transactions-will-not-save-you) · [6. Variant A: Cosmos DB, where the change feed is the relay](#messaging-outbox/h-6-variant-a-cosmos-db-where-the-change-feed-is-the-relay)

### Q205. Abandoned seat holds during an on-sale spike

> **Scenario.** A ticket-selling site's saga holds seats for 10 minutes. During a sale with 50,000 users, 30% of seats are held by buyers who left checkout, and real buyers see "sold out". How do you redesign holds, timeouts and semantic locks (status flags that act as locks)?

> **The idea:** A seat hold is a **semantic lock**: a status that stops others taking the seat. How long it lasts decides how many seats stay blocked by people who left.

#### Architectural answer

**1. Root cause / core challenge**

A seat hold is a semantic lock, and this one has three faults.

- **It lasts too long for the work it protects.** The number of locked seats is the rate of new holds multiplied by how long each one lasts. A buyer who leaves still blocks a seat for the full 10 minutes. With 50,000 people arriving for far fewer seats, left holds quickly lock a large share of the seats. As an example only: if real buyers finish in about 3 minutes, each left hold uses more than three real checkouts' worth of seat time.
- **Its expiry is in the wrong place.** Release depends on the saga's timeout firing. During the rush, timer and queue backlogs push releases well past 10 minutes. Learn's Durable Task guidance is clear here. Use expiry in the stock system itself to take back left holds "even if the workflow never runs its cleanup". An expiry check in orchestrator code does not happen in one step together with confirmation.
- **The read view misleads.** Availability counts a held seat as a sold one. So the page says "sold out" while 30% of seats are only promised.

To prove it:

- Plot what happens to holds (bought, expired, released early) against their age.
- Measure **release lag** (actual release time minus `expiresAt`) at p50 and p99, against the orchestrator backlog. p99 means 99 of 100 are faster than this.
- Count how many holds each user and session has at once.

**2. Production architectural fix**

1. **Change these before the next big sale.**
   - Allow only one active basket per account.
   - Make the first hold shorter (for example, 4 minutes).
   - When held seats are more than zero, show "all seats are currently held, check back in a few minutes" instead of "sold out".
2. **Make expiry part of the lock.** Each seat row has `holdId` and `holdExpiresUtc`. A claim is one conditional update that treats an expired hold as free. Confirmation must check, in the same step, that the `holdId` still matches and the hold has not expired. So the next buyer releases an expired hold, and no cleanup job is needed on the main path.
3. **Use short holds that can be extended by real progress.** Each real step (seats chosen, details entered, payment started) extends the hold once, up to a maximum. Starting payment extends it long enough for strong customer authentication (the bank's extra check). So a paying buyer never expires in the middle of payment.
4. **Release early when the buyer leaves.** Some signals mean an early release, when you receive them. These are a `pagehide` signal (the page closing), an emptied basket, a session ending or leaving checkout. Back each hold with a Service Bus scheduled message or a saved timer. Learn notes that a scheduled message can activate and be cancelled at the same moment. So the release handler must check the hold's state. It must not trust that the message was cancelled.
5. **Let in only as many people as checkout can serve.** A waiting room gives out entry tokens. The rate matches the seats left and the checkout speed. So 50,000 people do not all compete for holds at once. [Q30](#sa-m01/h-q30-sharding-a-hot-seat-inventory-entity) covers splitting busy stock into parts.
6. **Size the reservation service for many changes, not only sales.** Short holds mean more hold, extend and release operations per sale. Load-test with a realistic number of people leaving. Partition seats by `showId` and block, so one section does not become a hot (overloaded) partition.
7. **Add guardrails.**
   - Alert when p99 release lag is above 30 seconds (an example limit).
   - Track the ratio of held to sold seats, and holds per identity (a sign of bots).

```sql
-- Claim seats: free, or held by an expired hold (one atomic statement)
UPDATE dbo.Seat
   SET HoldId = @holdId,
       HoldExpiresUtc = DATEADD(minute, 4, SYSUTCDATETIME())   -- illustrative
 WHERE ShowId = @show AND SeatId IN (SELECT SeatId FROM @requested)
   AND Status = 'Open'
   AND (HoldId IS NULL OR HoldExpiresUtc < SYSUTCDATETIME());
-- If @@ROWCOUNT < requested count: roll back and offer alternatives
```

**3. Key trade-offs**

- **Shorter holds** free seats sooner, but slow buyers lose seats. Extensions, including one at payment, reduce the pain.
- **Expiry checked at claim time** gives fully correct results with no cleanup job. But old holds stay visible in read views until something touches them. Show them as "may free up".
- **A waiting room** turns a rush into a queue. But it adds a part to run, and a fairness rule that you must defend in public.
- **More hold changes** raise write load and cost on the reservation store, so test its capacity.

#### Follow-up question and quick answer

> **Follow-up:** Shorter holds will not stop bots that grab seats and keep extending them. What then?
>
> **Quick answer:**
>
> - Give extensions only when the server sees real checkout progress, and limit the total hold time.
> - Tie holds to a verified account and an entry token, with one active basket per identity.
> - Add bot rules at the edge firewall (WAF), and flag accounts whose holds never become sales, so they get lower entry priority.

> 🔗 **Go deeper:** [Deep dive 4: payment, expiry and the reserve → pay → confirm saga](#sd-case-flash-sale/h-deep-dive-4-payment-expiry-and-the-reserve-pay-confirm-saga) · [Pattern: Transaction types and isolation countermeasures](#dp-saga/h-pattern-transaction-types-and-isolation-countermeasures)

### Q206. Fourteen-service shipment saga with a cyclic loop

> **Scenario.** A delivery company's event-driven shipment saga now covers 14 services. Adding a customs check step took three teams six weeks. An event loop once produced 2 million messages in an hour. Do you move to orchestration? How do you move while shipments are on the way?

> **The idea:** In choreography the workflow isn't written down anywhere; it is the sum of all subscriptions. New steps become hard to add, and loops can appear.

#### Architectural answer

**1. Root cause / core challenge**

In choreography, the workflow is never written down. It is just the total of 14 sets of subscriptions. Learn's Saga pattern names both problems. The workflow "can be confusing when you add new steps". And there is a "risk of cyclic dependency" (services that depend on each other in a circle).

[Q201](#sa-m05/h-q201-choreographed-travel-saga-with-no-state-owner) covers the basic choice between choreography and orchestration. This answer is about moving a large saga that is already running.

- **Slow change.** Adding customs between booking and dispatch needed a new event before it, a changed subscription in dispatch and a new customs service. That is three team backlogs and a joint release for one business change.
- **The loop.** A service reacts to a general event, and its own reaction causes the same event again. Routing handles `ShipmentUpdated` by planning again and publishing `ShipmentUpdated`. Customs checks again and publishes it again. No message carries a causation ID (which message caused it) or a hop count. So no handler can tell that it is hearing its own message coming back.
- **The broker cannot stop it.** Service Bus dead-letters a message after `MaxDeliveryCount` (default 10), but that counts *failed* deliveries. Every loop message succeeds. The built-in hop limit (`MaxTransferHopCountExceeded`, four hops) applies only to auto-forwarding chains. It does not apply when a service reads a message and publishes a new one.

2 million an hour is about 555 a second. A few shipments are bouncing between services at full speed.

To prove it:

- Count messages per `shipmentId` per minute in Log Analytics.
- For the top shipments, draw the pairs of event types (handled, published).
- The loop shows as a closed path.

**2. Production architectural fix**

1. **Add loop protection now, before you move anything.**
   - Every message carries `CorrelationId` (the shipment), `CausationId` (the message that caused it) and a `Hop` count in application properties.
   - Handlers pass these on and add 1 to `Hop`. Above a limit (for example, 25), they dead-letter the message with reason `LoopSuspected`.
   - Replace the general `ShipmentUpdated` with exact facts (`RouteReplanned`, `CustomsHeld`). Learn lists general events as a microservices antipattern (a known bad practice).
2. **Move to orchestration.**
   - Use a shipment process manager (one controller per shipment), with the `shipmentId` as its instance ID. It owns the step order, deadlines and undo steps.
   - On Azure that is Durable Functions with Durable Task Scheduler. Running many tasks at once and versioning are in [Q26](#sa-m01/h-q26-hierarchical-fan-out-for-200-000-policies) and [Q24](#sa-m01/h-q24-rescuing-a-non-deterministic-orchestration-deploy).
   - Services become command handlers that reply to the orchestrator, not to each other.
   - Adding customs then means one orchestrator change plus the customs handler.
3. **Move gradually (strangler), using a version flag.**
   - When a shipment is created, record `sagaVersion` with its context: `1` for choreography, `2` for orchestration.
   - New shipments start on the orchestrator in groups (one delivery route first), behind a feature flag.
   - Each service routes on the flag. A version 1 message keeps the old handler that reacts to events. A version 2 shipment is changed only by commands from the orchestrator.
   - Version 1 shipments already on the way finish with choreography. Never move one in the middle of its saga, because its state is spread over 14 stores.
   - Count the version 1 shipments that are not finished. When the count is zero, wait for the longest shipment time, then delete the version 1 subscriptions.
4. **Add guardrails.**
   - Alert on the message rate per correlation ID and on `LoopSuspected` dead-letters.
   - Fail a contract test when a handler publishes an event type that it also reads.

```csharp
// Loop guard in every handler (shape only — check the current Service Bus SDK docs)
var hop = msg.ApplicationProperties.TryGetValue("Hop", out var h) ? (int)h : 0;
if (hop >= MaxHops)
{
    await args.DeadLetterMessageAsync(msg, "LoopSuspected",
        $"hop={hop} causation={msg.ApplicationProperties["CausationId"]}");
    return;
}
var outMsg = new ServiceBusMessage(payload) { CorrelationId = msg.CorrelationId };
outMsg.ApplicationProperties["CausationId"] = msg.MessageId;
outMsg.ApplicationProperties["Hop"] = hop + 1;
outMsg.ApplicationProperties["SagaVersion"] = msg.ApplicationProperties["SagaVersion"];
```

```mermaid
flowchart LR
  shipNew["New shipment"] --> flag{"Cohort on<br/>version 2?"}
  flag -->|"yes"| orch["Shipment orchestrator<br/>instance = shipmentId"]
  flag -->|"no"| v1["Version 1 event<br/>choreography"]
  orch -->|"commands"| sb["Service Bus"]
  v1 --> sb
  sb --> svc["Participant handler<br/>routes on SagaVersion"]
  svc -->|"version 2 reply"| orch
  svc -->|"version 1 event"| sb
  svc -->|"hop over limit"| dlq["Dead-letter: LoopSuspected"]
```

**3. Key trade-offs**

| Choice | Gain | Cost |
|---|---|---|
| Orchestration | One place to add a step, state you can query, and loops are not possible by design | A new runtime to run and version |
| Gradual move with a version flag | No single big switch, and live shipments are not touched | Two code paths in 14 services until the old shipments finish |
| Hop count and causation IDs | Stops any future loop within seconds | Every sender must pass the headers on |

Choreography is still fine for short, straight flows of two or three services. It is also fine for sending one event to many readers *after* the pivot (notifications, analytics), where nothing reacts back into the saga.

#### Follow-up question and quick answer

> **Follow-up:** During the move, a version 1 shipment gets stuck because a service was already changed to accept only commands. What now?
>
> **Quick answer:** That is why services keep the version 1 handler until the count of old shipments reaches zero. For the last stuck ones, work out the last finished step from each service's state and start an orchestration from there (`adopt-{shipmentId}`). This is safe only because every step is idempotent on the shipment ID.

> 🔗 **Go deeper:** [Choreography vs orchestration](#messaging-failures/h-choreography-vs-orchestration) · [Why "just retry" turns into an infinite loop](#messaging-failures/h-why-just-retry-turns-into-an-infinite-loop) · [Q22. Walk me through executing a Strangler Fig migration.](#services-interview-senior/h-q22-walk-me-through-executing-a-strangler-fig-migration)

### Q207. Isolation countermeasures for controlled-medicine stock

> **Scenario.** A pharmacy chain's prescription sagas run at the same time. Two sagas both see one unit of a controlled medicine in stock, and both hand it out. The nightly check finds 0.1% negative stock. Sagas do not keep work separate (no isolation). Which protections do you add, and at which step?

> **The idea:** Each saga step saves on its own, so sagas can see each other's unfinished work. You add protections yourself, above all where two sagas take the same thing.

#### Architectural answer

**1. Root cause / core challenge**

Each saga step saves on its own. So there is no isolation across the whole saga, and sagas can see each other's unfinished work. Learn's Saga pattern lists three problems this causes, and all three are present here:

- **Lost update.** Sagas A and B both read `qty = 1`. Each later writes `qty = 0` (or subtracts without checking, giving −1).
- **Fuzzy (nonrepeatable) read.** The check runs at step 1 and the stock is reduced at step 5. The value changed in between, but the saga still uses its first read.
- **Dirty read.** A saga reads stock that another saga is still in the middle of releasing as an undo step. Or it reads a returned unit whose return is later cancelled. It sees data that may not last.

Learn's Durable Task guidance names the main mistake. A `CheckStock` result of "available" is "a historical observation, not a reservation". Checking twice does not help unless the check and the update happen as one step (atomic).

To prove it, link each negative-stock line to the records of medicine handed out. The two sagas should overlap, and both should read stock before either reduces it. These cases should group on lines with low stock.

**2. Production architectural fix**

Give each protection to a specific step:

| Step | Protection |
|---|---|
| 1. Validate prescription | Read-only. No stock decision is made here |
| 2. **Reserve stock** | Reduce stock only if enough is there, plus a semantic lock, in one local transaction |
| 3. Pharmacist clinical check | None needed: the unit is already reserved |
| 4. Payment or exemption | Can be undone: release the reservation on failure |
| 5. **Dispense (pivot)** | Reread value: confirm that the reservation is still valid and not expired, in one step |
| 6. Register entry, notify | Safe to retry and idempotent. Version file |

1. **Reserve first, as one step.** Make reservation the first step that writes. Make it a conditional update that reduces stock (`WHERE Available >= @qty`). That is a **semantic lock** (a status flag that acts as a lock): a `Reservation` row in state `Held` with an expiry. Write changes as "add or subtract", not "set to value", so the order of updates does not matter (**commutative**). On Cosmos DB, the same idea is optimistic concurrency (check that nobody changed it). Send the item's `_etag` in `if-match`, and on HTTP 412 read again and retry.
2. **Count stock carefully.** Other sagas and the shelf display read `Available`, which already leaves out held units. An undo that releases stock can only make more available, never less. So no saga promises too much because of a dirty read.
3. **Read again at the pivot.** Dispensing uses up the reservation with a conditional update on `ReservationId` and `ExpiresUtc`. If the hold has expired, reserve again or stop. Never hand out medicine based on an old read.
4. **Keep a version file.** This is a stock-movement log for each branch and product (reserve, release, dispense, receipt). Entries are only added, and each has a sequence number. It finds movements that are out of order or duplicated. It is also the proof for the controlled-drugs register.
5. **Choose by value.** Learn's last protection picks the method by business risk. Controlled medicines always take the strict path. Low-risk shop items can accept an occasional "out of stock at collection".
6. **Make negative stock impossible.** Add `CHECK (Available >= 0)` as a last defence. The nightly check becomes a safety net that should find nothing. Alert on any difference at once.
7. **Report to the regulator.** Each reserve, release and dispense records the pharmacist and the prescription. Report the existing 0.1% cases through the process for stock differences that your country requires.

```sql
-- Step 2: reserve, one local transaction (illustrative 15-minute hold)
BEGIN TRAN;
UPDATE inv.Stock
   SET Available = Available - @qty, Reserved = Reserved + @qty
 WHERE BranchId = @branch AND ProductId = @product AND Available >= @qty;
IF @@ROWCOUNT = 0 BEGIN ROLLBACK; SELECT 'OutOfStock'; RETURN; END;
INSERT inv.Reservation (ReservationId, BranchId, ProductId, Qty, Status, ExpiresUtc)
VALUES (@resId, @branch, @product, @qty, 'Held', DATEADD(minute, 15, SYSUTCDATETIME()));
INSERT inv.StockMovement (BranchId, ProductId, Kind, Qty, SagaId)
VALUES (@branch, @product, 'Reserve', @qty, @sagaId);
COMMIT;
```

The seat-hold version of the same lock, with expiry checked inside the claim, is in [Q205](#sa-m05/h-q205-abandoned-seat-holds-during-an-on-sale-spike).

**3. Key trade-offs**

- **Reserving first** turns the race into a clean "out of stock" at step 2. The cost is that units stay held by dropped prescriptions until they expire.
- **The conditional update** makes writes on one stock row wait in line. For very high demand on one product, split stock into buckets, as in [Q30](#sa-m01/h-q30-sharding-a-hot-seat-inventory-entity).
- **Expiry** needs a safe one-step release, or held stock is lost.
- **Choosing by value** means two code paths. Keep the strict one for anything controlled by law.

#### Follow-up question and quick answer

> **Follow-up:** Why not take a Redis distributed lock on the product before the saga starts?
>
> **Quick answer:** The lock is stored separately from the data. A lease (timed lock) that expires during a pause, or a failover, lets two holders continue. So you would still need a check at the database (fencing). The conditional update *is* the lock, held by the main database, and it adds no extra dependency.

> 🔗 **Go deeper:** [Pattern: Transaction types and isolation countermeasures](#dp-saga/h-pattern-transaction-types-and-isolation-countermeasures) · [Saga vs two-phase commit vs outbox](#dp-cheatsheet/h-saga-vs-two-phase-commit-vs-outbox)

### Q208. Central orchestrator turned distributed monolith

> **Scenario.** A software billing platform's central saga controller has grown to 40 step types that every team edits. Its releases block three teams. A 25-minute outage last month stopped all new customer sign-ups. How do you stop it becoming one big tightly linked system, without going back to messy event chains?

> **The idea:** An **orchestrator** is a central controller of the steps. One controller for every process, holding business rules, ties all the teams together.

#### Architectural answer

**1. Root cause / core challenge**

Orchestration was not the mistake. *One* orchestrator for every process was. Three links between teams followed:

- **Linked logic.** The steps contain business rules: tax cases, part-period price maths, setup retries. So every business change is an orchestrator change, and three teams wait in line for one deployable app. This is Conway's law in reverse: the code forces teams to coordinate.
- **Linked releases.** One app, one pipeline. A risky invoicing change and a tiny sign-up fix ship together or not at all.
- **Linked availability.** One app and one task hub (the store for running workflows). When the runtime was down for 25 minutes, onboarding (new customer setup) stopped, even though nothing in onboarding had changed.

Learn's Saga page lists this weakness: the orchestrator "introduces a point of failure". The fix is to make each failure area smaller, not to remove orchestration.

To prove it:

- Count commits to the orchestrator per team per month, and measure waiting time in the pipeline.
- Count steps whose code makes decisions from business data rather than from step results.
- Put the incident timeline next to the sign-up starts. Starts should fall to zero while the onboarding services were healthy.

**2. Production architectural fix**

1. **Separate onboarding first.** It is where the money comes in. Give it its own function app and its own task hub. Put a Service Bus queue in front of workflow starts. Then the API accepts a sign-up and returns 202 (accepted, will finish later) even while the workflow runtime is down. Starts wait in the queue instead of failing.
2. **Split by business process.**
   - Use one orchestrator per process (onboarding, plan change, invoice run, dunning, which means chasing late payments).
   - Each is owned by one team, in its own app and pipeline.
   - Learn says sub-orchestrations "must be defined in the same app as the parent". So use sub-orchestrations *inside* a process. *Between* processes, use commands and replies over Service Bus (or the HTTP 202 polling pattern).
3. **Turn steps into contracts.** An activity becomes a thin adapter that sends `ProvisionTenant` or `CreateSubscription` and reads the reply. The owning service holds the rules, the data format and its versions. Add consumer-driven contract tests (tests written by the caller) to that team's pipeline. The orchestrator keeps only step order, deadlines, undo order and the pivot.
4. **Version the running instances.**
   - Use Durable Functions orchestration versioning: set `defaultVersion` in `host.json` and branch on `context.Version`.
   - The defaults are `versionMatchStrategy: CurrentOrOlder` and `versionFailureStrategy: Reject`, so old workers never run newer instances.
   - Remove an old code branch only after a query shows no running instances use it ([Q24](#sa-m01/h-q24-rescuing-a-non-deterministic-orchestration-deploy)).
5. **Limit how far a runtime failure spreads.** Durable Task Scheduler supports several task hubs per scheduler. But Learn notes that they "share the same resources", so a busy hub affects the others. Give onboarding its own scheduler. Check the current docs for zone-redundancy options (copies across data centres) before you promise an availability target.
6. **Stop the team from going back to choreography.**
   - Services never subscribe to each other's events to drive a process. Only orchestrators send commands.
   - Events are still sent to many readers after the pivot (analytics, email).
   - Write down an architecture rule: "a process has exactly one owner and one orchestrator".
   - A platform team owns the template, the version checks and the dashboards, not the processes.

```mermaid
flowchart LR
  api["Sign-up API<br/>returns 202"] --> q["Service Bus<br/>start queue"]
  q --> onb["Onboarding orchestrator<br/>own app and scheduler"]
  subgraph billing["Billing team"]
    inv["Invoice-run orchestrator"]
  end
  onb -->|"ProvisionTenant"| cmd["Service Bus<br/>commands"]
  inv -->|"RaiseInvoice"| cmd
  cmd --> ten["Tenant service"]
  cmd --> subsvc["Subscription service"]
  ten -->|"reply"| onb
  subsvc -->|"reply"| inv
```

**3. Key trade-offs**

| Choice | Gain | Cost |
|---|---|---|
| Orchestrator per process | Separate releases and separate failures | More apps, task hubs and dashboards |
| Steps as contracts | Teams change their rules without touching orchestration | Data format versions and contract tests |
| Queue in front of starts | Onboarding accepts work during an outage | Sign-up screen must show a "pending" status |
| Separate scheduler for onboarding | Protected from busy hubs | Extra cost. Shared schedulers are cheaper |

Choose a shared orchestrator only while one team owns every process.

#### Follow-up question and quick answer

> **Follow-up:** Onboarding needs a billing account created in the middle of its flow. Is calling the billing process from onboarding not the same tight link again?
>
> **Quick answer:** It depends on a *contract* (an agreed message format), not on billing's orchestrator code. Onboarding sends `CreateBillingAccount` and waits for a reply, with a saved timer as the limit. Billing can redeploy or reorganise freely, as long as the command and reply formats stay compatible.

> 🔗 **Go deeper:** [The distributed monolith: the worst of both worlds](#services-breaking-monolith/h-the-distributed-monolith-the-worst-of-both-worlds) · [Pattern: Orchestration](#dp-saga/h-pattern-orchestration) · [8. Other orchestration options on Azure](#messaging-failures/h-8-other-orchestration-options-on-azure)

### Q209. Tamper-evident saga log for card reversals

> **Scenario.** A payment company's saga undo steps reverse card payments by changing the original records. The card security (PCI DSS) assessor and the financial regulator both say no proof of the failed try or its reversal is left. How do you redesign the saga log so it can be audited and changes are visible?

> **The idea:** An undo in a business system is a new action, not an erase. Keep the original record and add the reversal, so both can be checked.

#### Architectural answer

**1. Root cause / core challenge**

The undo step was built as an erase: `UPDATE Capture SET Status = 'Reversed'`. That destroys the only record that money was taken, when it was taken and why it was returned.

Learn's Compensating Transaction pattern sees this differently. Compensation does not "necessarily return the system data to its state at the start". It is a new business action. You must be able to "correlate and audit both the original operation and its compensation end-to-end". (For reversals that can never succeed, see [Q203](#sa-m05/h-q203-compensations-that-can-never-succeed).)

There are two separate gaps:

- **No proof.** Rows that get updated keep only the latest value. Failed tries, retries and the payment provider's (PSP) reference for the reversal are lost.
- **No proof against tampering.** Even an audit table is only as trustworthy as the most powerful user who can edit it.

PCI DSS (card security standard) expects audit trails that link actions to people, cannot be changed and are kept. It also expects you to store as little card data as possible, and to make it unreadable. Confirm the exact requirement numbers with your QSA (PCI assessor), not from memory.

To prove it, pick 20 reversed payments. Try to work out from the data alone who or what started each step, why it failed and the PSP references. Most cannot be worked out.

**2. Production architectural fix**

1. **Stop the damage.** Remove `UPDATE` and `DELETE` permission on the capture tables from the application's identity. Turn on database auditing if it is off, and keep the logs you already have.
2. **Treat money as a ledger.** A `Capture` row is never changed. A refund or void is its **own record** (`Reversal`). It points to the `CaptureId`, and has its own PSP reference, reason and actor. The status is worked out from these records, or kept in a projection (a read view).
3. **Add a saga log where entries are only added.** Every *try* of a step is one entry. It holds the saga ID, sequence, step, attempt number, result, error code, correlation and causation IDs, actor and time. Failed tries are proof too, so log them.
4. **Make changes visible with Azure SQL ledger.**
   - Create the log and `Reversal` as **append-only ledger tables**. Learn says they "block updates and deletions at the API level", and a ledger table "can't be reverted" to a normal table.
   - Use an **updatable ledger table** for the status view, so every old value goes into its history table.
   - Ledger hashes transactions (makes a fingerprint) with SHA-256 into linked blocks.
   - Turn on **automatic digest storage**. Digests (summary fingerprints) are uploaded every 30 seconds when there are transactions, to Blob Storage or Azure Confidential Ledger.
   - On Blob, set an immutability (no-change) policy that allows protected append writes, and **lock** it. A locked time-based policy cannot be deleted or shortened. Learn says Confidential Ledger gives a stronger guarantee against powerful administrators.
   - Run `sys.sp_verify_database_ledger_from_digest_storage` on a schedule (Elastic Jobs or Azure Automation), and alert on failure. Check that the digest locations have not been changed to unprotected storage.
5. **Keep card data out.** The log holds the PSP token, a masked card number (PAN) or last four digits, and card network references. It never holds a full PAN or CVV. That keeps the proof store small in PCI scope and safe to keep. Confirm the scope with the QSA.
6. **Export proof.** Write evidence packs regularly to a container with a locked time-based retention policy. Learn mentions Cohasset's review of Blob WORM (write once, read many) against SEC 17a-4(f) and similar rules. Add legal holds for disputes.

```sql
CREATE TABLE pay.SagaLog (
  SagaId        uniqueidentifier NOT NULL,
  Seq           int              NOT NULL,
  Step          varchar(40)      NOT NULL,   -- Capture, Reverse, ...
  Attempt       int              NOT NULL,
  Outcome       varchar(20)      NOT NULL,   -- Succeeded, Failed, Compensated
  ErrorCode     varchar(40)      NULL,
  PspReference  varchar(64)      NULL,
  CardToken     varchar(64)      NULL,       -- token only, never PAN
  Actor         varchar(100)     NOT NULL,
  CausationId   uniqueidentifier NOT NULL,
  OccurredUtc   datetime2        NOT NULL DEFAULT sysutcdatetime()
) WITH (LEDGER = ON (APPEND_ONLY = ON));
```

This is shape only. Check the current docs for column types that ledger tables do not support.

**3. Key trade-offs**

- **Append-only** means you fix mistakes with new entries, never with edits. Operations staff need tools and training for that.
- **Ledger** adds storage (history tables) and the cost of checking. Learn says the check uses a lot of resources, so run it at quiet times or one table at a time.
- **Confidential Ledger or Blob WORM:** a stronger guarantee against administrators, or a cheaper and simpler store.
- **Locked retention** cannot be reversed. First test the policy unlocked, for a short time.

#### Follow-up question and quick answer

> **Follow-up:** A customer asks for their data to be erased. How do you do that when the log cannot be changed?
>
> **Quick answer:** Plan for it from the start: the log holds only replacement IDs and tokens. Personal details live in a separate store, keyed by customer ID, that you can erase. Where the law requires you to keep the financial record, that legal reason usually comes before erasure for those fields. Confirm with your data protection officer (DPO).

> 🔗 **Go deeper:** [Pattern: Compensating Transaction](#dp-saga/h-pattern-compensating-transaction) · [Q58. Design PulseStream's payment ledger](#sd-interview-tier3/h-q58-design-pulsestream-s-payment-ledger-purchases-creator-payouts-refunds-and-fees-with-double-entry-accounting-and-reconciliation)

### Q210. One booking database or a saga for car rental

> **Scenario.** A brand-new car rental platform has eight engineers and 400 bookings a minute. It must choose between sagas across fleet, pricing and booking services, or one booking service with transactions on a single Azure SQL database. Which do you pick, and what proof would change your mind?

> **The idea:** The key rule is that one car can't be booked twice for the same time. One database can enforce it in one transaction. Splitting it makes you rebuild that safety.

#### Architectural answer

**1. Root cause / core challenge**

The rule that decides this is: **no car is booked twice for overlapping times**. Checking fleet availability and making the reservation must happen as one step (atomic). In one database, that is one local transaction.

If you split it across services, it becomes a saga. Then you get every problem from [Q207](#sa-m05/h-q207-isolation-countermeasures-for-controlled-medicine-stock): holds, expiry, undo steps and checking jobs. You would build isolation by hand to solve a problem that you made yourself.

The numbers do not force a split either:

- **Throughput.** 400 bookings a minute is about 7 a second. As an example, each booking is a few row writes in one short transaction. That is normal work for one relational database. Prove it with a load test at several times the peak, not by quoting limits.
- **People.** Eight engineers is one or two teams. Learn's microservices guidance lists these costs: complexity, testing across dependencies, data correctness, DevOps maturity and "skill set". Each service also adds a pipeline, on-call duty and contract versions.
- **Pricing.** Pricing does not need to be part of the write. Learn's Durable Task guidance separates them: "Define price and quote validity separately".

**2. Production architectural fix**

**Recommendation: a modular monolith (one app with clear internal parts), with one Azure SQL database and local ACID transactions.**

1. **Use modules with owners.** Create `Fleet`, `Reservation` and `Pricing` modules. Each has its own schema and its own database user that can write only its own tables. Modules call each other through interfaces inside the app, not through joins across schemas. Architecture tests in the build pipeline (CI) fail when a boundary is broken.
2. **Make pricing a quote with an expiry.** `GetQuote` is a read that returns `quoteId`, price and `validUntil`. The booking transaction checks that the quote has not expired, and copies the price onto the booking. Pricing never takes part in the transaction.
3. **Book in one transaction.** Lock the car's row, check for overlaps, insert the booking, insert an outbox row, commit. Bookings for the same car wait in line. Bookings for different cars do not block each other.
4. **Make it idempotent.** Each booking request carries an idempotency key, protected by a unique constraint ([Q202](#sa-m05/h-q202-crash-safe-payout-steps-and-idempotent-transfers)).
5. **Prepare for a cheap split later.**
   - Use no foreign keys across module schemas, only IDs.
   - Add an outbox table from day one. Notifications, invoicing and analytics read events, never tables.
   - Put correlation IDs on every request.
   - Keep each module behind its interface, so you can move one out gradually (strangler), without a rewrite.
6. **Grow the database before you split.** Serve search and availability browsing from a cache or a read replica (a read-only copy). Move to a bigger database tier when load tests show the need.

```sql
-- One local transaction per booking
BEGIN TRAN;
SELECT CarId FROM fleet.Car WITH (UPDLOCK, ROWLOCK) WHERE CarId = @car;  -- serialise per car
IF EXISTS (SELECT 1 FROM res.Booking
           WHERE CarId = @car AND Status <> 'Cancelled'
             AND StartUtc < @end AND EndUtc > @start)
  BEGIN ROLLBACK; SELECT 'Unavailable'; RETURN; END;
IF NOT EXISTS (SELECT 1 FROM pricing.Quote
               WHERE QuoteId = @quote AND ValidUntilUtc > SYSUTCDATETIME())
  BEGIN ROLLBACK; SELECT 'QuoteExpired'; RETURN; END;
INSERT res.Booking (BookingId, IdempotencyKey, CarId, StartUtc, EndUtc, PricePence, QuoteId, Status)
VALUES (@id, @key, @car, @start, @end, @price, @quote, 'Confirmed');
INSERT res.Outbox (MessageId, Type, Payload) VALUES (@id, 'BookingConfirmed', @payload);
COMMIT;
```

**3. Key trade-offs**

**Proof that would change the decision:**

| Signal | What you would do |
|---|---|
| Pricing needs very different scaling, such as heavy calculation per quote | Move pricing out first. It only reads, so no saga is needed |
| The team grows past two or three, and releases block each other | Move out the module that changes most on its own |
| A module needs its own release schedule or compliance boundary | Split it along the existing schema line |
| Fleet data moves to a separate main system (vehicle tracking vendor, franchise partners) | Now you must use a saga. Reserve with holds against that system |
| Load tests show database blocking that a bigger tier and read copies cannot fix | Split by region or depot, still one transaction per booking |

The cost of the monolith is one deployable app and one database that can fail. Reduce that risk with zone-redundant setup and blue-green deployment (two versions, then switch), not with a split.

#### Follow-up question and quick answer

> **Follow-up:** Search traffic is 50 times booking traffic. Does that not force microservices?
>
> **Quick answer:** It forces a separate read path, not a saga. Serve search from a cache, a read replica, or a separate search index fed from the outbox. Make it its own service if it needs its own scaling. Bookings stay one transaction.

> 🔗 **Go deeper:** [The middle path: the modular monolith](#services-breaking-monolith/h-the-middle-path-the-modular-monolith) · [Pattern: Modular monolith](#dp-modular-monolith-ddd/h-pattern-modular-monolith) · [2. Choosing a distributed transaction strategy](#dp-cheatsheet/h-2-choosing-a-distributed-transaction-strategy)

## Transactional outbox, inbox and idempotency (Q211–Q218)

An **outbox** saves a message with your data, so it can be sent later. **Idempotency** means doing the same request twice has the effect of doing it once.

### Q211. Dual writes that lose and invent orders

> **Scenario.** An online shop's order service saves the order to Azure SQL Database and then publishes "OrderPlaced". After many pod restarts, 1,800 orders are never sent out, and 300 events describe orders that were cancelled by rollback. What is the root cause? How does a transactional outbox (messages saved with the data) fix both problems?

> **The idea:** Writing to a database and a message broker are two separate actions. One can succeed while the other fails. This is the **dual-write problem**.

#### Architectural answer

**1. Root cause / core challenge**

This is the **dual-write problem**: one business action writes to two systems that do not share a transaction. No distributed transaction exists between Azure SQL Database and Service Bus:

- **Service Bus transactions** group work on Service Bus items only. Learn says database calls in your code do not join that transaction.
- **Elastic transactions** cover Azure SQL databases only ([Q204](#sa-m05/h-q204-two-phase-commit-across-azure-sql-and-cosmos-db)).

So a crash between the two writes leaves one done and the other not done. The two numbers come from two different code paths:

- **1,800 lost events.** The code was "commit, then publish". The pod was stopped after the commit and before the send. Or the send failed, and its retry existed only in memory.
- **300 ghost events** (events for orders that do not exist). Some code published *inside* the open transaction. An example is a handler that runs on `SaveChanges` before `Commit`. Then the transaction rolled back. The cause was a deadlock, a constraint failure or a pod stopped in the middle.

If you swap the order of the two writes, you only swap which problem you get.

To prove it:

- Find committed orders in that period with no `OrderPlaced` ID received by fulfilment. Expect 1,800, grouped at the times pods stopped.
- Do the reverse: find event `orderId`s with no row in `Orders`. Expect 300, matching rollbacks (error 1205 for deadlock victims) and SIGTERM (stop signal) times.

**2. Production architectural fix**

1. **Repair first.** Publish the 1,800 again from SQL, with a `MessageId` that is always the same for the same order. For the 300, send `OrderVoided` and cancel any picks (items collected in the warehouse).
2. **Write an outbox row in the same transaction.** Insert the order and an `Outbox` row in one Azure SQL transaction. No commit means no row, so no ghost. A commit means the row survives any crash, so no lost event. The request code never calls Service Bus. This is the rule from [Q202](#sa-m05/h-q202-crash-safe-payout-steps-and-idempotent-transfers): save the intent before the action.
3. **Run a relay** (a worker that forwards messages). It reads unpublished rows in `Id` order, sends each with `MessageId` set to the outbox `Id`, then marks it as published. A crash between send and mark causes a second send. So delivery is **at least once**: it may repeat, but it is not lost.
4. **Use duplicate detection as a helper.** Turn it on for the topic (Standard and Premium only). Service Bus drops a repeated `MessageId` within its history window. The default is 10 minutes, and you can set 20 seconds to 7 days. A longer window lowers throughput. On partitioned entities, uniqueness is `MessageId` plus partition key. It catches repeat sends from the relay inside the window, but not repeat delivery to a consumer.
5. **Make consumers idempotent.** Fulfilment keeps an inbox table with a unique key on (consumer, `MessageId`), saved in the same commit as the pick. Learn's Idempotent Consumer pattern warns that duplicate removal in the broker does not replace this.
6. **Add guardrails.**
   - An alert on the age of the oldest unpublished row.
   - A nightly check of orders against events.
   - An architecture test that fails if a request handler uses `ServiceBusSender`.

```csharp
// One SaveChangesAsync = one transaction for both rows
db.Orders.Add(order);
db.Outbox.Add(new OutboxMessage {
    Id = Guid.NewGuid(),                 // becomes the Service Bus MessageId
    AggregateId = order.Id,
    Type = "OrderPlaced",
    Payload = JsonSerializer.Serialize(new OrderPlaced(order.Id, order.Total)),
    OccurredUtc = DateTime.UtcNow });
await db.SaveChangesAsync(ct);           // no broker call on the request path
```

```mermaid
sequenceDiagram
  participant A as Order API
  participant D as Azure SQL Database
  participant R as Outbox relay
  participant S as Service Bus
  participant F as Fulfilment
  A->>D: Insert order and outbox row, one commit
  Note over A,D: Rollback leaves neither row, crash after commit keeps both
  R->>D: Read unpublished rows in Id order
  R->>S: Send with MessageId equal to outbox Id
  R->>D: Mark published
  Note over R,S: Crash before the mark means a resend
  S->>F: Deliver at least once
  F->>F: Inbox check, then create pick in one transaction
```

**3. Key trade-offs**

- **Delay.** Events arrive one relay cycle later. Fulfilment can accept that.
- **Operations.** You must watch the relay, keep one writer per stream ([Q214](#sa-m05/h-q214-three-relay-replicas-and-one-writer-per-subscriber)) and clean up after it ([Q212](#sa-m05/h-q212-outbox-relay-polling-a-90-million-row-table)).
- **Duplicates.** You exchange lost and ghost events for duplicates, and every consumer needs an inbox. That is the right exchange, because duplicates can be made harmless.
- **When to skip it:** when the event is only a notice that you can rebuild from the database by checking it regularly.

#### Follow-up question and quick answer

> **Follow-up:** Why not put the insert and the send inside a `TransactionScope`?
>
> **Quick answer:** Because nothing coordinates the two. Service Bus transactions cover Service Bus work only, and Learn says database work does not join that transaction. At best it fails, and at worst you get two separate commits that only look like one in code. The outbox turns two writes into one.

> 🔗 **Go deeper:** [The four outcomes](#messaging-outbox/h-the-four-outcomes) · [4. Duplicate detection as a second net](#messaging-outbox/h-4-duplicate-detection-as-a-second-net) · [Saga vs two-phase commit vs outbox](#dp-cheatsheet/h-saga-vs-two-phase-commit-vs-outbox)

### Q212. Outbox relay polling a 90-million-row table

> **Scenario.** A media streaming company's outbox relay checks a 90-million-row outbox table every 200 ms. This checking alone keeps database CPU at 70%. At the evening peak, publishing is 4 minutes late. How do you redesign the relay, the table's indexes and its clean-up?

> **The idea:** A query costs what it has to read, not what it returns. Without a suitable index and clean-up, finding a few unsent rows means reading millions.

#### Architectural answer

**1. Root cause / core challenge**

A check costs what it *reads*, not what it *returns*. Published rows were never removed. The query for unpublished rows (`WHERE PublishedUtc IS NULL ORDER BY Id`) has no small index to jump to.

So it scans a 90-million-row clustered index (the whole table). At 5 checks a second per relay copy, that is 432,000 scans a day per copy, even when nothing is found.

The delay has a second cause. The relay sends and marks **one row at a time**. So its speed is limited by the number of trips to the server.

At the evening peak, new rows arrive faster than it sends them, and the backlog grows to 4 minutes. Meanwhile, the checking uses CPU that order writes need.

To prove it:

- Query Store shows the check query as the top user of CPU. It has many logical reads per run and a Clustered Index Scan in the plan.
- Plot the insert rate against the publish rate. The lines cross at peak, and the age of the oldest unpublished row rises from that point.

**2. Production architectural fix**

1. **Add a filtered index now** (an index on only some rows). Index `Id` `WHERE PublishedUtc IS NULL`. Rows leave the index when they are marked as published, so it stays very small however big the table gets. Code that writes needs the SET options that filtered indexes require (see `CREATE INDEX`). The cleaner long-term design is a small `OutboxPending` table. The relay deletes rows from it after publishing, and history is kept elsewhere if you need it.
2. **Take and send in batches.** Lock a batch of up to 500 rows for a short time in one statement. Send them with `ServiceBusMessageBatch`, then mark them in one statement. Azure SQL Database uses read committed snapshot, and with it `READPAST` alone does not skip locked rows. Learn says it does skip them when you also add a locking hint such as `UPDLOCK`.
3. **Change the check speed to fit the load.** If a batch comes back full, check again at once. If it comes back empty, slow down from 200 ms to about 2 seconds (illustrative).
4. **Use push only if you need it.**
   - **Change tracking** is supported on Azure SQL Database. It records only the primary key and the type of change, in the same transaction. So the relay still checks `CHANGETABLE`, but cheaply.
   - **CDC** (change data capture) on Azure SQL Database has a scheduler that captures every 20 seconds and cleans up every hour. You cannot change either time. It needs S3 or higher on DTU (any vCore tier), and it turns off ADR's aggressive log truncation (fast log clean-up). Learn gives no delay guarantee, and says delays under one second are not supported. That is fine for a Debezium feed, but too slow for this one.
5. **Clean up all the time.** Delete published rows in batches of a few thousand on a schedule. Even better, split the table into partitions by day and truncate old partitions. That only changes table information, so it is very fast. Clear the current backlog at quiet times, and watch log use.
6. **Set a target for delay** (SLO). Track the number of waiting rows, the age of the oldest one and the publish rate. Alert when the oldest age passes, say, 30 seconds (illustrative).

```sql
-- Shape only — check the current docs
CREATE INDEX IX_Outbox_Pending ON dbo.Outbox (Id)
  INCLUDE (LeasedUntilUtc) WHERE PublishedUtc IS NULL;

WITH batch AS (
  SELECT TOP (500) *
  FROM dbo.Outbox WITH (UPDLOCK, READPAST, ROWLOCK)
  WHERE PublishedUtc IS NULL
    AND (LeasedUntilUtc IS NULL OR LeasedUntilUtc < sysutcdatetime())
  ORDER BY Id)
UPDATE batch
SET LeasedUntilUtc = dateadd(second, 30, sysutcdatetime()), LeaseOwner = @relayId
OUTPUT inserted.Id, inserted.Type, inserted.AggregateId, inserted.Payload;
-- send the batch, then one UPDATE ... SET PublishedUtc for the sent Ids
```

The lock column means no transaction stays open during the send. If a relay crashes, another one can take its rows after 30 seconds.

**3. Key trade-offs**

| Choice | Gain | Cost |
|---|---|---|
| Filtered index | CPU drops at once | Writing code needs the right SET options, and there is one more index to look after |
| Separate pending table | Always small and easy to understand | A table design change, and history moves elsewhere |
| Several relays taking rows with `READPAST` | More relay copies give more speed | Order per key is lost unless each key range has one owner |
| Change tracking or CDC | No checking of the main table | CDC adds a minimum delay of 20 seconds, log pressure and limits on online index work |
| Partition truncation | Very fast clean-up | A partition design to create and maintain |

#### Follow-up question and quick answer

> **Follow-up:** Would you replace the relay with CDC and Debezium into Event Hubs?
>
> **Quick answer:** Only if you need a full stream of changes for analytics or Kafka consumers anyway. On Azure SQL Database, CDC captures on a fixed 20-second scheduler with no delay guarantee, and it turns off aggressive log truncation. For a near-live feed, a small pending table with a good index is simpler and faster.

> 🔗 **Go deeper:** [Polling or log tailing?](#messaging-outbox/h-polling-or-log-tailing) · [10. Cleanup and retention](#messaging-outbox/h-10-cleanup-and-retention) · [11. Monitor the outbox like a queue](#messaging-outbox/h-11-monitor-the-outbox-like-a-queue)

### Q213. Cosmos DB outbox that never sees deletes

> **Scenario.** A shop team moves its outbox to Azure Cosmos DB and publishes from the change feed (a list of data changes). "OrderCancelled" never fires for deleted documents, so warehouses keep packing cancelled orders. What is the hidden gap in the default change feed mode? Which designs close it?

> **The idea:** The default **change feed** shows new and updated items, not deletes. If a delete is your signal, nothing hears it. Record the cancellation as a change.

#### Architectural answer

**1. Root cause / core challenge**

The team used a document **delete** as the signal for cancellation. The default change feed mode, **latest version**, records only new and updated items. Learn says that deletes are not captured, and that a deleted item is no longer available in the feed.

Items removed by TTL (time to live, automatic expiry) do not appear either. So nothing reached the relay, and nothing reached the warehouses.

There is a second gap behind this one. Latest version mode gives only the **newest** version of an item. So several changes between two reads can merge into one. A relay that compares states can miss a step. The real mistake is treating database changes as the event format.

To prove it:

- Count cancellation API calls (each one deletes a document) against `OrderCancelled` messages on the topic. The second count is zero.
- The relay builds its processor with `GetChangeFeedProcessorBuilder`, which is latest version mode.

**2. Production architectural fix**

1. **Limit the damage.** Rebuild the list of cancellations from API logs. Publish `OrderCancelled` events with `MessageId`s that are always the same for the same order. Warehouses check the order status again before packing until the backlog is cleared.
2. **Write clear event documents.** A cancellation becomes two writes:
   - replace the order with `status: Cancelled`;
   - create an `OrderCancelled` event document.

   Both go in one **transactional batch** in the same logical partition. Learn limits a batch to 100 operations, a 2 MB payload and 5 seconds. The relay publishes only `type: domainEvent` documents. It sets `MessageId` to the event `id` and `SessionId` to the partition key. This is the Azure Architecture Center's Cosmos DB outbox design.
3. **Mark as deleted, then let it expire (soft delete).** Never remove an order for good as a business action. Set a deleted or cancelled flag plus a TTL, which Learn recommends for latest version mode. The change feed sees an update, and Cosmos DB removes the item later. Give event documents a TTL longer than your longest relay outage plus the catch-up time. The Architecture Center suggests days, for example 10. Turn on container TTL with a default of `-1`, so only items with their own `ttl` expire.
4. **Think about "all versions and deletes" mode as a safety net.** It captures new items, updates and deletes, including TTL deletes, which are marked in the extra data. Before you rely on it, know its limits:
   - **Status.** The Cosmos DB team announced it as generally available on 2 June 2026. But the change feed processor page on Learn still calls it preview, so check the current docs and SDK versions (.NET processor 3.60.0 or later).
   - **Requirements.** API for NoSQL only, and continuous backup must be on.
   - **How long changes are kept.** You can read only within the continuous backup period: 7, 30 or 35 days by tier. A relay that is down for longer loses changes.
   - **Start point.** You cannot start from the beginning or from a past time.
   - **Partition merge.** Accounts that have ever merged partitions are not supported.
   - **Content.** A delete record carries only `id` and partition key.
5. **Add guardrails.**
   - A design rule that deletes are never events.
   - A contract test for every change of state.
   - An alert from the change feed estimator (it measures the backlog) when the backlog stops falling. Set it well before the event TTL.

```csharp
// Order and event share partition key = orderId
var evt = new { id = $"{o.OrderId}:OrderCancelled", type = "domainEvent",
                orderId = o.OrderId, warehouseId = o.WarehouseId,
                action = "OrderCancelled", ttl = 864000 };   // 10 days, illustrative
TransactionalBatchResponse r = await container
    .CreateTransactionalBatch(new PartitionKey(o.OrderId))
    .ReplaceItem(o.id, o with { Status = "Cancelled" }, new() { IfMatchEtag = etag })
    .CreateItem(evt)
    .ExecuteAsync(ct);
// 412: concurrent change, so re-read. 409 on the event: already cancelled
```

**3. Key trade-offs**

| Design | Gain | Cost |
|---|---|---|
| Clear event documents | An exact contract with versions that works in any feed mode | Extra RU (Cosmos cost units) per write. Order and events must share a partition key |
| Soft delete plus TTL | Works in the default mode | Queries must leave out deleted items, and they use storage until TTL |
| All versions and deletes | Catches every change, including deletes by mistake | Continuous backup cost, a limited history period, very little data on deletes, and Gateway-mode reads |

#### Follow-up question and quick answer

> **Follow-up:** Once "all versions and deletes" is on, can you remove the event documents?
>
> **Quick answer:** No. A delete record has no copy of the old item, so the warehouse ID and the reason are lost. The feed is also limited by the continuous backup tier, so a long relay outage loses events without warning. Use it as a safety net for audit, and keep clear events as the contract.

> 🔗 **Go deeper:** [6. Variant A: Cosmos DB, where the change feed is the relay](#messaging-outbox/h-6-variant-a-cosmos-db-where-the-change-feed-is-the-relay) · [Q36. How does the change feed work, and what are its two modes?](#db-interview-tier2/h-q36-how-does-the-change-feed-work-and-what-are-its-two-modes) · [The change feed: a container's own event log](#db-cosmos-modeling/h-the-change-feed-a-container-s-own-event-log)

### Q214. Three relay replicas and one writer per subscriber

> **Scenario.** A telecom's SIM setup service runs three outbox relay copies so it stays available. Customers get activation texts three times, and events for one customer are sent in the wrong order. How do you keep the relay highly available with only one writer for each customer's event stream?

> **The idea:** Several relay copies give availability, but without an owner they all send everything. Each customer's stream needs one sender at a time.

#### Architectural answer

**1. Root cause / core challenge**

The high-availability design was **three active readers with no owner**. Each copy reads every waiting row and publishes it. So every event goes out three times. If each send creates `MessageId = Guid.NewGuid()`, Service Bus duplicate detection cannot help.

Even if copies claim rows, two copies can publish events that follow each other, for the same subscriber, at the same time. "Activate" from copy B can then reach the topic before "Provisioned" from copy A.

The order is decided at the moment a message **joins the queue**, and nobody owns that moment for one subscriber.

Simple leader election adds a third risk. A leader can freeze on a GC pause (memory clean-up) or a network split. It can then run past its lease (timed lock) and keep publishing beside the new leader. That is split brain (two leaders at once).

To prove it:

- Group the sent texts by subscriber and activation. Each has three sends from three host names, with three different `MessageId`s.
- On the topic, the order per subscriber does not match the outbox `Id` order.

**2. Production architectural fix**

1. **Stop the harm.** Reduce the relay to one copy for now. Make the SMS sender remove duplicates using `subscriberId:activation:{orderRef}`. This is the same business-key rule as [Q25](#sa-m01/h-q25-replay-bugs-that-activate-sims-twice).
2. **Use fixed message IDs.** Set `MessageId` to the outbox row `Id`. Make the duplicate-detection window long enough to cover a relay failover. That means minutes, not the 7-day maximum, because a longer window lowers throughput.
3. **Split the stream.**
   - Give each row `hash(subscriberId) mod 16` (16 is illustrative).
   - Each part has **one owner**, which holds a blob lease of 15–60 seconds and renews it well before it ends.
   - Copies compete for these leases and share them again when one copy dies.
   - The Cosmos DB change feed processor works the same way. One instance owns a lease at a time (defaults: acquire every 17 seconds, expire after 60, renew every 13).
   - The owner publishes rows in `Id` order, and sends the next only after the previous send is confirmed.
4. **Block old leaders (fencing).** Each new lease adds 1 to an epoch (a leader number) in `RelayPartition (PartitionId, Epoch)`. "Mark published" runs only `WHERE Epoch = @myEpoch`. So an old leader's write fails and it stops. A relay that fails to renew stops sending at once. Fencing protects the outbox state, but it cannot take back a message already sent. So consumers still remove duplicates.
5. **Keep the order after publishing.** Put `SessionId = subscriberId` on every message. A session receiver holds its session alone and processes it first in, first out. You turn sessions on when you create the queue or subscription, and they need Standard or Premium. On a partitioned entity, the partition key must equal the session ID. A dead-lettered message that is sent again loses its place in the order.
6. **Protect the consumer.** The SMS sender keeps an inbox keyed on event `Id`, plus the last applied sequence number per subscriber. It rejects old events.

```csharp
var msg = new ServiceBusMessage(row.Payload) {
    MessageId = row.Id.ToString(),   // stable across relay retries and failover
    SessionId = row.SubscriberId,    // FIFO per subscriber
    Subject   = row.Type };
```

```mermaid
flowchart LR
  subgraph db["Outbox in Azure SQL Database"]
    P1["Partitions 0 to 7"]
    P2["Partitions 8 to 15"]
  end
  L["Storage Account<br/>one blob lease per partition"]
  R1["Relay replica A<br/>owns 0 to 7, epoch 12"]
  R2["Relay replica B<br/>owns 8 to 15, epoch 9"]
  R3["Relay replica C<br/>standby"]
  SB["Service Bus<br/>session per subscriber"]
  SMS["SMS sender<br/>inbox and sequence check"]
  P1 --> R1
  P2 --> R2
  L -.-> R1
  L -.-> R2
  L -.-> R3
  R1 --> SB
  R2 --> SB
  SB --> SMS
```

**3. Key trade-offs**

- **One leader or split leases.** One leader is the simplest and fine at medium volume. Split leases can grow, but need logic to share the parts again.
- **Failover gap.** A dead owner's parts stop for about the lease time. That delay is the price of never having two writers.
- **Sessions.** They limit each subscriber to one receiver at a time. A slow session delays only its own subscriber.
- **Number of parts.** Too few causes hot (overloaded) parts. Changing it later means you must empty the queue and then switch.

#### Follow-up question and quick answer

> **Follow-up:** Why not keep three competing relays and let Service Bus sessions keep the order?
>
> **Quick answer:** Sessions keep the order in which messages *joined the queue*. If two relays add a subscriber's events in the wrong order, sessions deliver that wrong order correctly. One writer per stream must create the order, and sessions only keep it.

> 🔗 **Go deeper:** [Leader election with a Blob lease, plus an epoch for fencing](#sd-coordination/h-leader-election-with-a-blob-lease-plus-an-epoch-for-fencing) · [Ordering through the outbox](#messaging-outbox/h-ordering-through-the-outbox) · [Q29. How do Service Bus sessions work, and how do they affect concurrency?](#messaging-interview-production/h-q29-how-do-service-bus-sessions-work-and-how-do-they-affect-concurrency)

### Q215. Idempotency keys for a timed-out debit

> **Scenario.** A bank's mobile payments API times out after the money is already taken. The app retries, and 600 customers are charged twice on one Friday evening. Design the idempotency key (same key means do it once) rules. Who creates the key, what is stored with it, how long does it live, and what does the second call return?

> **The idea:** A timeout doesn't tell you whether the action happened. An **idempotency key** lets the server see that a retry is the same request and answer without repeating it.

#### Architectural answer

**1. Root cause / core challenge**

A timeout tells you **nothing certain**. The app cannot tell "it never happened" from "it happened, but the reply was lost". Here the money was taken, then the gateway or the mobile network lost the reply.

The app then retried a `POST` that was not idempotent. The server saw a new request and took the money again.

Common causes:

- No key at all.
- A new key for each HTTP try, created inside the retry code, instead of one per payment.
- A key stored in a cache that saves separately from the ledger (the accounts record).
- Two retries that arrive together, both checking first and then inserting.

To prove it:

- Pair charges with the same customer, payee and amount within seconds. Expect 600 pairs.
- Gateway logs show a 504 (gateway timeout) on the first request and a 201 (created) on the second.
- The server's work time for the first request is longer than the gateway timeout.
- Check whether the `Idempotency-Key` header was missing, or was different between tries.

**2. Production architectural fix**

1. **Put customers right first.** Refund the 600 duplicates. Raise the gateway timeout above the server's p99.9 time (999 of 1,000 requests are faster). Stop any gateway from retrying `POST`s.
2. **The app creates the key.** Create a UUID (a random unique ID) when the user confirms the payment. Store it with the waiting payment on the phone. Use it again across retries and app restarts.
   - One key per **business action**, never per try.
   - Send it in an `Idempotency-Key` header.
   - The IETF httpapi draft is at -09 (November 2026). It is still an Internet-Draft, not an RFC (official standard), so treat its rules as common practice.
3. **Store the key in the same transaction as the charge.** In the ledger's Azure SQL transaction:
   1. Insert `(ClientId, Key)` with a request fingerprint and `InProgress`.
   2. Record the charge.
   3. Update the record to `Completed` with the reply.

   The primary key settles two requests at the same time: one insert wins. The other waits, then fails with a key error. If the transaction rolls back, no key remains, so a retry runs fresh. If the charge calls an outside payment system, commit `InProgress` first and settle unknown records later ([Q202](#sa-m05/h-q202-crash-safe-payout-steps-and-idempotent-transfers)).
4. **Limit each key to its caller.** The key is unique per signed-in client or customer, never for everyone. The fingerprint is a SHA-256 hash of the method, the path and the body in a standard form (amount, currency, payee, source account).
5. **Decide what the second call returns.**

| Case | Response |
|---|---|
| Key missing on `POST /payments` | 400 |
| Same key, different fingerprint | 422, as the draft recommends |
| Same key, first call still running | 409 with `Retry-After` |
| Same key, completed | The **original** status and body, the same `paymentId`, and no new charge |

6. **Set how long the key lives.** Keep keys longer than the longest time the app can retry, including time waiting offline. If the app retries for up to 24 hours, keep keys for 7 days (illustrative), then delete them in batches. The app must stop retrying before keys expire.
7. **Add guardrails.**
   - A chaos test (break it on purpose) that drops the reply after the commit.
   - A measure of how often requests are repeated.
   - A daily check for double charges.

```sql
CREATE TABLE dbo.IdempotencyRecord (
  ClientId     varchar(64)      NOT NULL,
  IdemKey      uniqueidentifier NOT NULL,
  RequestHash  binary(32)       NOT NULL,   -- SHA-256 of canonical request
  Status       varchar(12)      NOT NULL,   -- InProgress, Completed
  ResponseCode smallint         NULL,
  ResponseBody nvarchar(max)    NULL,
  PaymentId    bigint           NULL,
  ExpiresUtc   datetime2        NOT NULL,
  CONSTRAINT PK_IdempotencyRecord PRIMARY KEY (ClientId, IdemKey));
-- One transaction: INSERT (InProgress) -> post debit -> UPDATE (Completed + response)
-- Error 2627 on INSERT = duplicate: read the row, then 422, 409 or replay
```

**3. Key trade-offs**

- **Storing the key in the same transaction** costs one extra write per payment. But it is the only design where the key and the money cannot disagree.
- **Storing replies** adds storage, and private reply data needs the same protection as the ledger.
- **A long keeping period** is safer but makes a bigger table. A short one allows duplicates again for slow, offline retries.
- **Returning 409 while still running** makes the app do the waiting. Holding the second request until the first finishes is friendlier, but it keeps server threads busy.

#### Follow-up question and quick answer

> **Follow-up:** What if the customer reinstalls the app, loses the key and pays again?
>
> **Quick answer:** Then it is a new business action, and the key cannot help. Add a business check. It looks for the same customer, payee and amount within a short time. It then asks "did you mean to pay twice?" clearly, instead of making a silent second charge.

> 🔗 **Go deeper:** [Q29. Design idempotency keys for a payments API that must handle concurrent duplicates](#services-interview-senior/h-q29-design-idempotency-keys-for-a-payments-api-that-must-handle-concurrent-duplicates) · [Step 1: an idempotency table in Azure SQL](#services-resilience/h-step-1-an-idempotency-table-in-azure-sql) · [The rules for idempotency keys](#messaging-delivery/h-the-rules-for-idempotency-keys)

### Q216. Cross-tenant replay of cached idempotency keys

> **Scenario.** A software platform shared by many companies keeps idempotency keys and saved replies in a shared Azure Managed Redis. A security tester reuses a captured key with another company's token and gets the first company's invoice. What did the design miss? How do you fix key scope, request fingerprints and safe storage?

> **The idea:** A key alone doesn't identify a request. Tie it to the caller, the operation and the content, or one caller can receive another's saved reply.

#### Architectural answer

**1. Root cause / core challenge**

The store answered the wrong question. It asked "have I seen this key?" The real question is "has *this caller* sent *this request* for *this operation* before?" Four things were missing:

- **Scope.** The Redis key was just the client's `Idempotency-Key` header, shared by everyone. Any valid login token plus a captured key reached the same entry.
- **Fingerprint.** Nothing checked that the repeated body matched the first one. So one key could stand for a different request.
- **Permission check on the repeat path.** The idempotency filter returned the saved reply before the handler ran. The tenant (company) check was inside the handler. The login passed, so the saved body was sent.
- **Safe storage.** Redis held the only record.
  - Learn says the default eviction policy (what gets removed when memory is full) for Azure Managed Redis is `volatile-lru`. Only keys with a TTL can be removed, and every idempotency key has a TTL.
  - Saving to disk (RDB snapshots, or AOF written about once a second) reduces the loss but does not stop it. Learn says data can be lost when cache servers fail.
  - A lost key means a retry runs twice.

To prove it:

- Repeat the attack in a test environment.
- Check whether the idempotency filter is registered before `UseAuthorization`.
- `SCAN` a sample of keys for a missing tenant prefix.

**2. Production architectural fix**

1. **Contain it.** Turn off saved-reply repeats at once, and delete all the keys. Treat the finding as a personal data incident, and use logs to work out how much was exposed.
2. **Build the key scope from the login token, never from the request.** Use `tenantId:principalId:method:routeTemplate:clientKey`, hashed with SHA-256 to keep the length fixed. The tenant and user (principal) come from checked claims (`tid`, `oid`), not from headers or the body.
3. **Fingerprint the request.** Store a hash of the body and key values, written in a standard form. The same key with a different fingerprint gets `422`, and never a saved reply.
4. **Check permission before you repeat a reply.**
   - Run authentication, then authorisation, then the idempotency check.
   - On a match, check again that the caller may still read the item, because permissions can be removed.
   - Even better, store a reference to the item instead of the reply body. Then serve the repeat through the normal, permission-checked read path.
   - If you must store bodies, encrypt them with a key per company. Then a wrongly scoped read returns unreadable data.

   The same rule appears in API Management caching ([Q193](#sa-m04/h-q193-cached-quotes-leak-between-brokers)).
5. **Make the database the main record.** Keep an `Idempotency` row with a unique constraint on the scoped key hash. Insert it in the same Azure SQL transaction as the invoice, with status `InProgress` or `Completed` ([Q202](#sa-m05/h-q202-crash-safe-payout-steps-and-idempotent-transfers)). Redis becomes a fast copy in front. Then an eviction or failover costs one SQL lookup, not a second invoice.
6. **Add guardrails.**
   - A test in the build pipeline (CI) that replays keys across companies and users.
   - Alerts on fingerprint mismatches and on the percentage of cache memory used.

```csharp
// Registered after UseAuthentication and UseAuthorization. Shape only — check the current docs.
var tenant    = user.FindFirst("tid")!.Value;              // from the validated token
var principal = user.FindFirst("oid")!.Value;
var scope     = $"{tenant}:{principal}:{req.Method}:{route.RawText}";
var keyHash   = Sha256($"{scope}:{req.Headers["Idempotency-Key"]}");
var bodyHash  = Sha256(await CanonicalBodyAsync(req));

var rec = await redis.GetAsync(keyHash) ?? await db.FindIdempotencyAsync(keyHash);
if (rec is null) { await next(ctx); return; }               // handler inserts the row in its own transaction
if (rec.BodyHash != bodyHash) { ctx.Response.StatusCode = 422; return; }
if (rec.TenantId != tenant || !await authz.CanReadAsync(user, rec.ResourceId))
{ ctx.Response.StatusCode = 404; return; }                  // never reveal another caller's result
await WriteResourceAsync(ctx, rec.ResourceId);              // re-read through the authorised path
```

**3. Key trade-offs**

| Choice | Gain | Cost |
|---|---|---|
| Scope per user or app | No clashes between users | A retry from a different app identity in the same company is not treated as a repeat |
| Store a reference, not the body | Nothing sensitive in Redis | One extra read on a repeat |
| SQL as the main record | Survives eviction and failover | One more write in every command transaction |
| Fingerprint check | Stops a key being reused for a different request | You must define a standard JSON form and keep it unchanged |

Use company-wide scope only when any user or job in that company may retry the same request.

#### Follow-up question and quick answer

> **Follow-up:** Why not just add the tenant ID to the Redis key, and keep Redis as the only store?
>
> **Quick answer:** That fixes the leak but not the duplicates. With `volatile-lru`, every key with a TTL can be removed when memory is short. A failover can also lose the latest writes. For invoices and payments, the record that says "this was done" must be saved together with the thing that was done. That means the database.

> 🔗 **Go deeper:** [How an idempotency key works](#services-resilience/h-how-an-idempotency-key-works) · [Azure Managed Redis: fast, and only as consistent as you design it](#sd-consistency/h-azure-managed-redis-fast-and-only-as-consistent-as-you-design-it) · [Q29. Idempotency keys for a payments API](#services-interview-senior/h-q29-design-idempotency-keys-for-a-payments-api-that-must-handle-concurrent-duplicates)

### Q217. Inbox table for a scaled-out points consumer

> **Scenario.** A supermarket loyalty scheme removes duplicate events using a list of done IDs held in memory. After each scale-out from 4 to 20 instances, members get points two or three times, costing about £40,000 a month. How do you design an inbox table that saves together with the points change? How long do you keep it?

> **The idea:** Messages can arrive more than once. An **inbox** table records handled IDs in the same transaction as the change, so every instance sees the same list.

#### Architectural answer

**1. Root cause / core challenge**

A list held in memory remembers only what *this process* has seen since *it* started. Every message broker on Azure delivers at least once, so it may deliver again. And scaling out is exactly when the repeat goes to a different process:

- **Event Hubs.** Ownership of partitions moves to the new instances. Learn says a new owner continues "at the checkpoint" (saved position) that the last owner saved. Every event after that point is sent again to an instance whose list is empty.
- **Service Bus.** In peek-lock mode, a message is delivered again if its lock expires, or the receiver closes before finishing it. This repeats up to the max delivery count (10 by default), often to another instance.

Going from 4 to 20 does not happen in one step. Instances arrive in groups, and each group causes partitions to move again. That is why members get points two or three times, not only twice.

Even one instance can add points twice after a crash. This is because the check and the points update are not saved together with the checkpoint. The £40,000 is the number from the scenario.

To prove it:

- Group `PointsLedger` by source event ID with `HAVING COUNT(*) > 1`.
- Plot the duplicates against autoscale and partition-ownership events.
- They group in the minutes after each scale-out.

**2. Production architectural fix**

1. **Stop the damage.** Fix the instance count. Remove duplicate points with new correcting entries (never deletes), so the audit history survives.
2. **Create the inbox table in the points database** (a list of handled messages), keyed on (`ConsumerName`, `MessageId`). Learn's Idempotent Consumer pattern puts the consumer's name in the key, so one consumer cannot block another.
3. **Save the inbox row and the points in one transaction, then confirm the message.** Insert the inbox row first. A duplicate fails on the primary key (SQL error 2627), and the handler treats that as "already done". A unique constraint, not "check first, then insert", settles races between two instances. Use the sender's fixed event ID as the key (for example CloudEvents `source` plus `id`). Never use offsets, sequence numbers or lock tokens.
4. **Use natural idempotency where you can.** Put a unique constraint on `PointsLedger(MemberId, SourceEventId)`. Then the ledger row *is* the duplicate marker, and it is kept as long as the ledger anyway.
5. **Decide how long to keep rows from how late a repeat can arrive, not from habit.** Learn says to keep records at least as long as the broker can still deliver again. *Plus* allow for any resends from the dead-letter queue:
   - Service Bus: message TTL, plus lock duration × max delivery count, plus your rule for replaying the dead-letter queue (DLQ). DLQs never clean themselves.
   - Event Hubs: up to the hub's retention period (how long it keeps events), because resetting a checkpoint can read anything still kept.

   With example numbers (7-day hub retention and a 14-day DLQ replay rule), keep 30 days. Delete old rows with `DELETE TOP (5000)` loops on an index over `ProcessedUtc`. Or partition by day and truncate whole partitions.
6. **Add guardrails.**
   - A load test that scales from 4 to 20 during a replay, and checks for zero duplicate ledger rows.
   - A "duplicates skipped" measure. A jump at scale-out means the inbox is working.

```sql
CREATE TABLE dbo.Inbox (
  ConsumerName varchar(64)  NOT NULL,
  MessageId    varchar(128) NOT NULL,              -- producer's stable event ID
  ProcessedUtc datetime2    NOT NULL DEFAULT sysutcdatetime(),
  CONSTRAINT PK_Inbox PRIMARY KEY (ConsumerName, MessageId));
CREATE INDEX IX_Inbox_ProcessedUtc ON dbo.Inbox (ProcessedUtc);

BEGIN TRAN;
  INSERT dbo.Inbox (ConsumerName, MessageId) VALUES ('points-credit', @EventId); -- 2627 = duplicate
  INSERT dbo.PointsLedger (MemberId, SourceEventId, Points) VALUES (@MemberId, @EventId, @Points);
  UPDATE dbo.MemberBalance SET Points += @Points WHERE MemberId = @MemberId;
COMMIT;   -- only now complete the message or checkpoint
```

```mermaid
sequenceDiagram
  participant EH as Event Hubs
  participant A as Points instance A
  participant B as Points instance B
  participant DB as Azure SQL Database
  EH->>A: Event e42
  A->>DB: Insert inbox e42 plus credit, commit
  Note over A,EH: Scale-out moves the partition before A checkpoints
  EH->>B: Resume from last checkpoint, e42 again
  B->>DB: Insert inbox e42
  DB-->>B: Primary key violation, already processed
  B->>EH: Checkpoint, no second credit
```

**3. Key trade-offs**

- **One more indexed insert per event:** cheap compared with giving points twice, but it adds to the transaction log.
- **The inbox must live in the points database.** A separate duplicate store brings back the dual-write gap (two separate saves).
- **Longer keeping** means a bigger table. Too short allows duplicates again, especially for DLQ replays.
- **Natural idempotency** needs no cleanup, but it ties the duplicate rule to the ledger's table design.

#### Follow-up question and quick answer

> **Follow-up:** The points store is Azure Cosmos DB, not SQL. What changes?
>
> **Quick answer:** Partition the data by `memberId`. Write the inbox document (`id` = consumer plus event ID) and the ledger document in one transactional batch in that partition. A `409 Conflict` on create marks the duplicate. A TTL on inbox documents removes old ones, set to the same longest repeat time.

> 🔗 **Go deeper:** [The inbox: the outbox's twin](#messaging-outbox/h-the-inbox-the-outbox-s-twin) · [2. The idempotent consumer with an EF Core inbox](#messaging-delivery/h-2-the-idempotent-consumer-with-an-ef-core-inbox) · [Step 9: the inbox on the consumer side](#services-resilience/h-step-9-the-inbox-on-the-consumer-side)

### Q218. Personal data leaking through the outbox

> **Scenario.** A government benefits platform's payment events carry each person's national ID number and bank details through the outbox to four subscribers. A data protection audit finds full personal data in the outbox table, the message broker and three subscriber logs. How do you redesign the event format without breaking readers?

> **The idea:** Every store that holds a copy of an event holds its data. Send only what readers need, so personal data doesn't spread.

#### Architectural answer

**1. Root cause / core challenge**

By default, the events carried all the data (event-carried state transfer). So every part that holds a copy of an event became a store of national IDs and bank details:

- the outbox table, which kept rows after publishing;
- the broker (message service), including dead-letter queues. Learn says these have no automatic cleanup and ignore time-to-live;
- every subscriber that logs message bodies when there is an error.

That breaks three UK GDPR principles listed by the ICO (UK data regulator):

- **data minimisation** (keep only what you need);
- **storage limitation** (keep it no longer than needed);
- **integrity and confidentiality** (keep it safe and private).

The design question is: who needs which field? Usually only one subscriber, the payment-file creator, needs bank details. The others need a payment ID, an amount and a status.

To prove it, make a table of who uses which field:

- For each subscriber, list the fields its code really reads.
- Search Log Analytics for known test ID values.
- Count the outbox rows and DLQ messages still kept, per subscription.

**2. Production architectural fix**

1. **Limit the leak without changing the event format.**
   - Stop logging message bodies. Log only the event ID and type.
   - Turn on .NET log redaction (hiding sensitive values) with `Microsoft.Extensions.Compliance.Redaction`, using erasing or HMAC redactors.
   - Add Azure Monitor data collection transformations to remove fields as logs arrive. Learn says this is the best option.
   - Delete outbox rows soon after publishing.
   - Restrict access to the table, the DLQs and the log workspaces. Record the findings with the data protection officer.
2. **Design `payment-issued.v2` as a short notice with a reference.** It carries `paymentId`, a replacement ID called `citizenRef`, the amount, the status and a link. `citizenRef` is a random token, matched to the person only in the sender's own store. It is never a hash of the national ID. An ID with few possible values can be found again by trying every value.
3. **Get details only when needed, with permission checks.** The subscriber that needs bank details calls `GET /payments/{id}/payee` with its managed identity. An app role controls access, and every access is recorded. This is Learn's Claim-Check advice for sensitive data. Keep the data in a secure store, and keep authorisation separate from the reference (no tokens inside it).
4. **If a message must carry data**, encrypt the sensitive fields (envelope encryption). The keys are in Key Vault, and only the allowed consumer can open them. A key per person also allows crypto-shredding later (delete the key, so the data cannot be read).
5. **Move over without breaking anyone.**
   1. Publish v2 beside v1 from the same outbox transaction (two rows). Route by type with subscription filters.
   2. Move consumers one at a time. Each gets a contract test written by that consumer, to prove that v2 plus the lookup API is enough.
   3. Watch v1 use fall to zero. Then stop v1 by the agreed date. If a slow consumer still needs v1, empty its personal data fields first.
   4. Delete the history: old outbox rows, DLQ messages (receive and complete them in a controlled job) and logs. In Log Analytics, use the Delete Data API, or the Purge API for GDPR requests. Purge is limited to 50 requests an hour, with a formal 30-day completion time (SLA), so put many identities in one batch.
6. **Add a guardrail.** A format check in the build pipeline fails the build if a field marked as personal data appears in a published event type.

```json
{
  "type": "payments.payment-issued.v2",
  "id": "evt-01JF8Q4ZK2",
  "paymentId": "pay-20261209-000123",
  "citizenRef": "cz_9KQ2M8T4",
  "amountPence": 41250,
  "currency": "GBP",
  "status": "Issued",
  "occurredUtc": "2026-12-09T10:15:00Z",
  "payee": { "href": "/payments/pay-20261209-000123/payee" }
}
```

**3. Key trade-offs**

| Choice | Gain | Cost |
|---|---|---|
| Small events plus lookup | Personal data stays in one store | Consumers depend on the payments API being up, so it needs its own availability target and retries |
| Replacement ID `citizenRef` | Logs and the broker hold no real IDs | The table that matches them becomes the most valuable target |
| Field encryption | Works for consumers that are offline | You must manage and rotate keys |
| Publishing both versions | Nobody breaks | Double the message volume until v1 is removed |

#### Follow-up question and quick answer

> **Follow-up:** The fraud team's analytics system says it needs the national ID in every event.
>
> **Quick answer:** Then it gets a separate feed for that one purpose, not the general event bus. That feed has its own legal reason, data protection impact assessment, encryption and keeping period. Often a fixed replacement ID is enough to link fraud cases. Turning it back into the real ID can happen only inside the fraud service.

> 🔗 **Go deeper:** [Pattern: Claim Check](#dp-claim-check-async/h-pattern-claim-check) · [GDPR in an append-only world](#messaging-kafka/h-gdpr-in-an-append-only-world) · [Event-carried state transfer vs event notification](#dp-cqrs-event-sourcing/h-boundary-note-event-carried-state-transfer-vs-event-notification)

## CQRS and event sourcing (Q219–Q226)

**CQRS** uses separate models for writing and reading. **Event sourcing** stores every change as an event, and builds the current state from them.

### Q219. Read-your-own-writes for seller price edits

> **Scenario.** An online marketplace uses CQRS (separate write and read stores). Sellers edit a price, refresh, and see the old price for up to 8 seconds. Support tickets triple, and the product team insists on "instant". How do you let users see their own changes without merging the read store back into the write store?

> **The idea:** With separate read and write stores, reads lag behind writes. You can show users their own changes without making every read instant.

#### Architectural answer

**1. Root cause / core challenge**

Learn's CQRS pattern says it clearly: with separate stores, "the read data might not show the most recent changes immediately". The 8 seconds is the total of every step:

- the outbox relay interval and the broker;
- the projector's batching (the worker that updates the read view);
- the write to the read store, and any cache in front. The screen makes it worse by reading the read view right after the change. So the seller sees the old price.

"Instant for everyone" is the wrong requirement. There are really three needs:

- **The seller sees their own edit.** This is read-your-own-writes.
- **Buyers see a price that is recent within a known limit**, and it never goes back to an older value.
- **Checkout charges the true price.** It checks against the write model, and tells the buyer if the price has changed.

A buyer cannot tell whether a price changed 3 seconds ago. The seller who just typed it can. Azure Cosmos DB session consistency does not help here. It gives read-your-writes inside one container and session, not across a read view that is updated later.

To prove it:

- Record the time at each step (command saved, published, received, read view updated) and plot the delay for each step.
- Count seller sessions where a GET after a PUT returned an older version.

**2. Production architectural fix**

1. **Return the new state from the command.** The `PUT` returns the updated object plus its version (ETag or `rowversion`). The screen shows that, and does not read again at once. Most of the tickets stop here.
2. **Use a version token.** The client keeps the last version it wrote, per product, and sends it with queries. The query code uses the read view if it has reached that version. If not, it waits a short time, then reads that single item from the write store, *for the seller's own items only*.
3. **Send the editing seller to the write model for a short time.** After a change, the seller's "my listings" page reads from the write model for, say, 30 seconds (illustrative). This is the usual read-your-writes method used with database replicas. Buyer traffic never touches the write store.
4. **Reduce the delay itself.**
   - Push changes instead of checking for them (change data capture, or the Cosmos DB change feed as the relay).
   - Check for `429`s (too many requests) on the monitored and lease containers. Learn says throttling delays the change feed.
   - Run as many processor instances as there are leases, but no more.
   - Remove caches in front of seller views.
   - Track the backlog with the change feed estimator. `WithPollInterval` only controls the waiting time when there are no changes. So check the current docs before you use it to reduce delay.
5. **Add guardrails.**
   - A target for read view delay (for example p99 under 2 seconds, illustrative). p99 means 99 of 100 are faster.
   - A measure of how often people read their own data as old.
   - A test seller (canary) that edits a price and times how long it takes to appear.

```csharp
// Shape only — check the current docs.
public async Task<ProductView> GetForSellerAsync(string sellerId, string productId, long? minVersion)
{
    var view = await readStore.GetAsync(productId);                 // projection
    for (var i = 0; i < 3 && minVersion is not null && (view?.Version ?? 0) < minVersion; i++)
    {
        await Task.Delay(100);                                       // bounded wait
        view = await readStore.GetAsync(productId);
    }
    if (minVersion is null || (view?.Version ?? 0) >= minVersion) return view!;

    var product = await writeStore.GetAsync(sellerId, productId);    // own item, point read
    return ProductView.From(product, fresh: true);
}
```

**3. Key trade-offs**

| Option | Gain | Cost |
|---|---|---|
| New state in the command reply | No extra load on any store | Fixes only the screen that made the edit |
| Version token plus backup read | Correct on any page or device | Extra code to pass the token, plus some extra reads of the write store |
| Short time on the write model | Simple | The write store takes seller reads, so limit it |
| Reduce delay | Helps buyers too | Infrastructure cost, and delay never reaches zero |

Use all of the first three. Use delay reduction for the buyer target, not as the read-your-writes fix.

#### Follow-up question and quick answer

> **Follow-up:** Why not update the read model directly inside the command transaction?
>
> **Quick answer:** If the read store is a different technology, that is a dual write without atomicity (two saves that can half fail). The outbox exists to remove that problem. If it is the same database, you can update a small seller-only view inside the command transaction, and that is a valid choice. The buyer views should stay asynchronous (updated later), so they can scale on their own.

> 🔗 **Go deeper:** [C#: read-your-writes routing](#sd-replication-sharding/h-c-read-your-writes-routing) · [Q20. Replication lag and read-your-writes](#sd-interview-tier2/h-q20-a-user-posts-something-refreshes-and-it-s-gone-explain-replication-lag-and-how-you-d-give-read-your-writes-consistency) · [Pattern: CQRS](#dp-cqrs-event-sourcing/h-pattern-cqrs)

### Q220. Projection rebuilds inside a 2-hour window

> **Scenario.** A hotel group's booking system uses event sourcing (stores every change as an event). After a data format change, it must rebuild its read views. Replaying 1.2 billion events takes 31 hours, and guests see old availability. How do you redesign rebuilds to fit 2 hours, using a second read model, snapshots and parallel replay?

> **The idea:** A rebuild that changes the live view makes users wait for all of it. Build a new copy beside the old one, then switch.

#### Architectural answer

**1. Root cause / core challenge**

Three design choices add up:

- **The rebuild changes the live view.** So the time to rebuild is the time users see old data.
- **Events are replayed one at a time, with one write each.** 1.2 billion ÷ (31 × 3,600 s) ≈ 10,750 events a second. That is one reader, in order, waiting for a trip to the read store for every event.
- **Every change to the data format starts a full replay,** even when the change only adds something. With no saved positions (checkpoints), a crash at hour 20 starts again from zero.

Learn's Event Sourcing pattern warns that replaying "becomes costly in both time and compute". It recommends snapshots (saved states). For format changes it lists tolerant reading and upcasting (converting old events to the new shape). So a full replay should be rare.

To prove it, measure the replay: events per second, time waiting on read-store writes, `429` throttles and CPU per worker. If workers mostly wait on writes, writing in batches helps more than adding hardware.

**2. Production architectural fix**

1. **Build the new view beside the old one.** v1 keeps serving, and its projector (view updater) keeps reading new events. v2 is built into a new container with its own checkpoints. Reads switch to v2 through a config setting only when v2 has caught up. v1 stays in case you need to go back. Guests stop seeing old availability from the first day, before any speed work.
2. **Replay in parallel, split by the view's key.** Order matters only within one key of the view. Availability is per hotel and night. So hash `hotelId` into N parts, and give each worker one part, read in order. All bookings for one hotel always go to one worker.
   - If the event store is Azure Cosmos DB, start a change feed processor with `WithStartTime(DateTime.MinValue.ToUniversalTime())` under a new processor name. It replays from the beginning.
   - Its parallel work is limited by the number of leases, and Learn says instances should not be more than leases. For more parts, the change feed pull model reads feed ranges directly. Check the current docs.
3. **Calculate in memory and write the final state in bulk.** Apply one part's events to state held in memory. Then write documents in batches with `AllowBulkExecution = true`, which groups operations into fewer service calls.
4. **Add snapshots and checkpoints.**
   - A snapshot of each aggregate (business object) every N events makes loading it faster on the command side.
   - A checkpoint per part lets a crashed rebuild continue instead of starting again.
   - If v2 changes only how future events are handled, start it from v1's state at a known position. Then replay only the events after that position.
5. **Avoid full replays when a change only adds data.** Reading old data with default values, upcasters, or a targeted fill of the affected documents is enough.
6. **Catch up the newest events, then switch.** Note the latest event position when the rebuild starts. After the bulk phase, read from that position until the delay is a few seconds. Compare a sample of hotels between v1 and v2, then switch.

**Worked calculation (illustrative; measure your own speed per worker)**

```text
Budget:  7,200 s (2 h)
Reserve: 1,800 s for tail, diff, cut-over
Replay:  5,400 s
Needed:  1.2e9 / 5,400 = ~222,000 events/s
         (~21x today's ~10,750 events/s)
Worker:  ~12,000 events/s (batched)
Workers: 222,000 / 12,000 = ~19
Plan:    32 slices for hot hotels and skew
Writes:  ~30 M folded docs / 5,400 s
         = ~5,600 writes/s, not 222,000/s
         Size RU/s from measured RU per write
```

```mermaid
flowchart LR
  ES["Event store<br/>1.2 billion events"] --> P1["Projector v1<br/>live tail"]
  P1 --> RM1["Read model v1<br/>serving guests"]
  ES --> RB["32 rebuild workers<br/>sliced by hotelId"]
  RB --> RM2["Read model v2<br/>bulk writes"]
  RM2 --> TL["Tail from high-water mark"]
  TL --> CK{"Lag low and diff clean?"}
  CK -->|"yes"| SW["Switch read alias to v2"]
  CK -->|"no"| TL
  API["Booking API reads"] --> RM1
```

**3. Key trade-offs**

- **Building side by side** doubles read-store space and RU/s (Cosmos capacity units) during the rebuild. Paying that for a short time is better than an outage.
- **Parallel parts** need a view key that splits the data cleanly. A view that truly needs one order across all hotels stays one at a time, so keep such views small.
- **Snapshots** add storage, and you must rebuild them when the business logic changes. They only speed things up. They are never the main record.
- **Starting from v1** saves hours, but is correct only for changes that affect future events. If you are not sure, replay everything.

#### Follow-up question and quick answer

> **Follow-up:** During a replay, how do you stop projectors from sending booking confirmation emails again?
>
> **Quick answer:** A projector must only update read data and do nothing else. Outside actions belong to process managers or subscribers that track their own position and have an inbox, so a rebuild never reaches them. Add a "replay mode" flag as a second safety net, and test the rule by running a rebuild against a fake mail server.

> 🔗 **Go deeper:** [Pattern: Event Sourcing](#dp-cqrs-event-sourcing/h-pattern-event-sourcing) · [CQRS vs event sourcing](#dp-cheatsheet/h-cqrs-vs-event-sourcing) · [Event sourcing: storing the story, not just the ending](#services-data/h-event-sourcing-storing-the-story-not-just-the-ending)

### Q221. Authorisation lost in a denormalised search read model

> **Scenario.** A clinic scheduling software builds a flat search view for fast appointment slot search. The view drops the access rules of each clinic. A receptionist at one clinic can see appointment titles from another. Where must access checks live in a CQRS design, and how do you fix this one?

> **The idea:** A read model is a copy of your data. When you copy data, you must also copy the rules about who may see it.

#### Architectural answer

**1. Root cause / core challenge**

The write side checks clinic membership in every command handler. The read side is a copy of the same data. When you copy data, you also copy the duty to protect it. Nobody copied the rules. Two faults usually happen together:

- **The read view drops the security fields.** The search documents hold the title, slot and doctor, but no `tenantId` or `clinicId`. So no filter could work, even if someone wrote one.
- **The query path trusts the caller.** Where a clinic filter exists, it comes from a request value, or the browser calls the search index directly. So any signed-in user can widen it.

Appointment titles at a clinic often show health information. So treat this as a likely personal-data incident, not just a bug.

To prove it:

- Count index documents with no `clinicId`.
- Replay the receptionist's query from the search logs. Compare each result's clinic with the clinics the caller belongs to.
- Check autocomplete, suggest and facet counts (counts by category) too. They show that data exists even when titles are hidden.

**2. Production architectural fix**

1. **Contain it first.** Send all searches through the query service and add a tenant (clinic customer) filter on the server today. Get the logs to find who saw what. Involve the data protection officer (DPO) at once. If the software company processes data for the clinics, it must tell those clinics (the controllers, who own the data). The DPO, not engineering, decides whether to report it to the ICO (UK data regulator) within the 72-hour limit.
2. **Copy the security fields into every document.** Add `tenantId` and `clinicIds` as `Collection(Edm.String)` fields, filterable and not returned in results. Store *clinic* or *group* IDs, not user IDs. Then moving a staff member does not force a new index build. The view fails closed (safe by default): an event with no clinic goes to a dead-letter queue, never into the index.
3. **Apply the filter in the query service.** Build it from checked token claims plus your own membership store. Never take it from the request. Microsoft Learn says clearly that the security-filter pattern does not authenticate anyone. The user value is just a string, and your app must add it to every query.

```csharp
// Filter built from claims and the authz store, never from the request (shape only)
var tenant  = user.FindFirst("tenant_id")!.Value;
var clinics = await authz.GetClinicIdsAsync(user);
if (clinics.Count == 0) return Results.Forbid();

var opts = new SearchOptions
{
    Filter = SearchFilter.Create(
        $"tenantId eq {tenant} and clinicIds/any(c: search.in(c, {string.Join(",", clinics)}, ','))"),
    Size = 20
};
opts.Select.Add("slotStart"); opts.Select.Add("clinicianName");
var hits = await search.SearchAsync<SlotDoc>(query.Text, opts);
```

4. **Think about built-in document-level access in Azure AI Search.** You can send permission lists (ACLs) into the index and filter by permission at query time. This is generally available in the `2026-10-01` REST API. The service checks the signed-in user's Entra token, sent in `x-ms-query-source-authorization`. It checks it against `userIds` or `groupIds` permission fields.
   - This suits staff who sign in with Entra.
   - A product with its own user system should keep security filters.
   - In both cases, Learn says permission updates do not remove access at once, so plan for that delay.
5. **Update the view when permissions change.** A `ClinicAccessChanged` event updates (`mergeOrUpload`) the `clinicIds` of the affected documents. Changes to user membership apply at query time.
6. **Separate where the risk needs it.** Give large or regulated customers their own index or search service. Learn notes that filters cut results and counts, but do not change BM25 ranking statistics. So a shared index still mixes customers' word statistics.
7. **Store less data.** Slot search needs times and doctors, not the reason for the visit. Remove titles from the search document, or hide them unless the caller's clinic owns the appointment.
8. **Add guardrails.**
   - Tests in the build pipeline (CI) that search as each role and clinic, and check for zero results from other clinics. Include suggest, autocomplete and facets.
   - A build check that fails if a document type has no security fields.

**3. Key trade-offs**

| Choice | Gain | Cost |
|---|---|---|
| Security filters | Works with any user system | Your code is responsible for every query path |
| Built-in ACL filtering | Uses the service's own Entra checks | Entra users only, and permission updates are delayed |
| Index per customer | Removes filter bugs between customers completely | More indexes to manage, and tier limits apply (check the current docs) |

#### Follow-up question and quick answer

> **Follow-up:** Can we not apply this rule once in the API gateway, instead of in every query?
>
> **Quick answer:** The gateway can check the token and role, but it cannot know which documents belong to which clinic. Filtering must happen where the query meets the data: in the query service filter or in the index's permission fields. The gateway is a first layer, not the only one.

> 🔗 **Go deeper:** [Pattern: CQRS](#dp-cqrs-event-sourcing/h-pattern-cqrs) · [Tenant-filtered retrieval in Azure AI Search](#sec-owasp-llm/h-tenant-filtered-retrieval-in-azure-ai-search) · [Tenant isolation end to end](#sec-interview-tier3/h-q42-vaultpay-is-a-multi-tenant-saas-design-tenant-isolation-end-to-end-from-sign-in-to-the-database-for-40-000-merchants-including-a-few-large-enterprises-with-their-own-entra-tenants)

### Q222. Unbounded account stream hits the partition ceiling

> **Scenario.** A finance company rebuilds each account from its events, and its busiest business accounts have 400,000 events. Command latency rises from 15 ms to 9 s and Azure Cosmos DB costs jump. Writes to one stream start failing as its logical partition fills. What is wrong with the stream design, and how do you fix it?

> **The idea:** Every command reads the whole event stream of its unit of data. If that unit is too big, the stream grows without end. Choose a smaller one.

#### Architectural answer

**1. Root cause / core challenge**

The aggregate (the unit of data that changes together) is too big. "Corporate account" covers every sub-account and every year, so its stream of events never stops growing. Every command loads the account by reading the whole history. Three limits now hit at once:

- **Loading cost grows with stream length.** An example, with illustrative numbers: at about 1 KB per event, one command reads about 400 MB. Cosmos DB returns at most 4 MB per query page, so that is at least 100 round trips. The request-unit (RU, Cosmos cost unit) charge grows with the data read. That is how 15 ms becomes 9 s and the bill jumps.
- **Storage is limited per logical partition.** Learn sets the maximum at 20 GB. When it is reached, writes to that partition fail with 403, substatus 1014. The partition key here is the corporate customer. So the stream, its snapshots and the transaction details all share one logical partition.
- **Speed is limited per partition.** One partition gets at most 10,000 RU/s. So the busiest customer is slowed down (throttled), however much capacity you buy.

To prove it:

- Turn on the PartitionKeyStatistics diagnostic category and query `CDBPartitionKeyStatistics` for `SizeKb` by partition key.
- Plot the request charge per command against stream length. The line should be roughly straight.

**2. Production architectural fix**

1. **Stop the damage.**
   - Add snapshots (saved states). Every N events, or at the end of each business day, save the account state with its stream version. Loading then reads the snapshot plus the newer events.
   - If a partition is at the limit, ask Microsoft support for a *temporary* increase of the logical partition. Learn warns that SLA guarantees do not apply while it is raised.
2. **Draw the aggregate again around its real rule.** Ask which rule really needs one consistent decision. Usually it is "this sub-account cannot go below its overdraft". A company-wide credit limit can be its own small aggregate, and sub-accounts reserve from it. That is a saga with semantic locks (status flags that act as locks), not one giant stream.
3. **Close the books.**
   - Give each stream a time period, such as `acct-42:2026-11`.
   - At the end of the period, add `PeriodClosed` with the closing balance. Start the next stream with `BalanceCarriedForward`.
   - Closed streams become read-only. You can move them to cheaper storage and keep them for the required time.
   - Commands use only the open period, so the stream length has a limit by design.
4. **Design the partition key so every stream stays limited.**
   - Use a new container with a hierarchical (multi-level) key: customer, then account, then period.
   - Queries by customer still go to a small set of partitions, but no full key can grow without limit.
   - Learn says hierarchical keys must be set when the container is created.
   - Copy the data with the change feed while the system is live, then move the writers.

```bicep
// New event-store container; the hierarchy is fixed at creation
partitionKey: {
  paths: [ '/customerId', '/accountId', '/period' ]
  kind: 'MultiHash'
  version: 2
}
```

5. **Keep writes atomic** (all or nothing). Write the events from one command, and any snapshot, as one transactional batch inside the stream's logical partition. Check the expected version.
6. **Add guardrails.**
   - Alert when a partition passes 70% of 20 GB. This is the limit used in Learn's own example.
   - Alert on stream length above a set number of events, and on old snapshots.
   - Add an automated design test that fails any aggregate with no time period or other limit.

**3. Key trade-offs**

| Choice | Gain | Cost |
|---|---|---|
| Snapshots | Quick relief with no model change | You must version snapshots, and they do not limit storage |
| Smaller aggregates | Limited streams, less blocking | Rules across aggregates move into a saga |
| Period streams | Limited storage, easy archiving | Year-end and carry-forward logic must be exactly right |
| Hierarchical keys | Customer-level queries still work | New container, data move, and SDK support to check |

The company-wide limit may really need to be checked in the same step as each entry. If so, keep one ledger boundary. Then limit it by time period, not by splitting it (see [Q204](#sa-m05/h-q204-two-phase-commit-across-azure-sql-and-cosmos-db)).

#### Follow-up question and quick answer

> **Follow-up:** Why not just raise the partition limit and add more RU/s?
>
> **Quick answer:** The raised limit is a temporary support exception without SLA guarantees. The limit of 10,000 RU/s per partition still throttles the busy customer, and loading time keeps growing with every event. Only limiting the stream fixes all three.

> 🔗 **Go deeper:** [Hierarchical partition keys](#db-cosmos-partitioning/h-hierarchical-partition-keys) · [Balance as a projection, and snapshots](#fin-ledger/h-balance-as-a-projection-and-snapshots) · [Snapshots and event versioning](#dp-interview-senior/h-q24-event-sourcing-when-do-you-need-snapshots-and-how-do-you-version-events)

### Q223. Crypto-shredding erasure across projections and a lake

> **Scenario.** An insurance policy platform using event sourcing must delete personal data within 30 days of a GDPR request. But events cannot be changed and are copied into six read views and a data lake. How do you design key deletion (crypto-shredding), separate personal data and view clean-up so history stays valid?

> **The idea:** Events aren't meant to change, but personal data may need erasing. Encrypt it with a key per person, and delete the key: **crypto-shredding**.

#### Architectural answer

**1. Root cause / core challenge**

The personal data (name, address, date of birth, medical details) sits *inside* events that cannot change. It is then copied to eight more places. Deleting events would break stream versions, any hash chains and the replay. Keeping them means you cannot erase. The real faults:

- **No separation.** Facts about the policy, such as the price (premium), cover and dates, are mixed with facts about the person.
- **No data map.** Nobody can list every store that holds data about person X: read views, search indexes, caches, broker retention, lake tables and backups.

Put two cautions in your answer. The 30 days matches the UK GDPR reply time of one month. And erasure has limits: an insurer may have to keep some claim records by law.

So the data protection officer (DPO) decides *which* fields go, and engineering makes sure they go everywhere. Microsoft Learn's Event Sourcing pattern names both solutions. One is to keep personal data outside the event store and point to it.

The other is to crypto-shred it with a key per person (delete the key, so nobody can read the data).

To prove the gap, search every store for one test person.

**2. Production architectural fix**

1. **Separate personal data.**
   - Events carry only a `subjectId`, an ID with no meaning by itself.
   - Personal fields live in a personal-data store keyed by `subjectId`. This is the "forgettable payload".
   - Read views that must show a name join it at read time. Or they copy it with a `subjectId` tag, so it can be found later.
2. **Crypto-shred what must stay in events,** including all old events.
   - Encrypt personal fields with a data key for each person.
   - Protect (wrap) that key with a key-encryption key in Key Vault or Managed HSM (a hardware key store).
   - Do not create one vault key per person. Learn limits key creation to 20 per 10 seconds per vault for software keys, and limits Managed HSM to 5,000 keys. Store the wrapped keys for each person in a key table instead.
   - To erase, delete that person's row. The encrypted data in events, the lake and backups can then no longer be read.
3. **Plan for key deletion timing.**
   - If you do keep a key per person in Key Vault, a deleted key stops working at once for normal use.
   - But it can still be recovered during the vault's retention period: 7–90 days, default 90, fixed when the vault is created.
   - With purge protection on, you cannot permanently delete it until that period ends. On Managed HSM, nobody can override purge protection, not even Microsoft.
   - So choose a short retention on that vault (7 days fits a 30-day limit). Or agree with the DPO that the soft-deleted key counts as "beyond use", and write that down.
   - Do the same for point-in-time backups of the key table.
4. **Run the erasure as a durable workflow** (one that survives restarts):
   1. Check the request is real, and check legal holds.
   2. Add `SubjectErasureRequested`, which holds no personal data.
   3. Delete the personal-data rows and the person's key.
   4. Publish `SubjectErased`. Each of the six read views deletes or anonymises its documents and reports back.
   5. Clear caches.
   6. Record that it is complete.
5. **Clean the lake properly.** Run `DELETE` on the raw layer (bronze), then pass it on to the cleaned (silver) and final (gold) layers. Deletion vectors only mark rows as removed, so run `REORG TABLE … APPLY (PURGE)`. Then run `VACUUM`. By default it removes only files older than 7 days, and time travel (reading old versions) can still see the data until then.
6. **Keep the history valid.** During replay, a field that cannot be decrypted is shown as `[erased]`. Prices, dates and policy states replay as before.
7. **Prove it.**
   - Run the search again. It must find nothing.
   - Write an erasure certificate: hashed person ID, each store, the method and a time, with no personal data.
   - Test the whole path every month with a fake person.

```mermaid
flowchart LR
  REQ["Erasure request"] --> ORC["Erasure orchestrator"]
  ORC --> PII["Personal-data store<br/>rows deleted"]
  ORC --> KEY["Wrapped subject key<br/>deleted"]
  ORC --> EVT["SubjectErased event"]
  EVT --> PROJ["Six projections<br/>delete or anonymise"]
  EVT --> LAKE["Lake: delete, purge,<br/>vacuum after 7 days"]
  KEY --> SHRED["Old events stay,<br/>ciphertext unreadable"]
  PROJ --> CERT["Erasure certificate,<br/>no personal data"]
  LAKE --> CERT
```

**3. Key trade-offs**

| Choice | Gain | Cost |
|---|---|---|
| Separate personal-data store | Simple deletes, smaller events | A join at read time, and one more store to protect |
| Crypto-shredding | Covers old events, backups and copies | Encryption on every read and write, plus key management |
| Short key retention | Fits the 30-day limit | Less protection against deleting a key by mistake |

#### Follow-up question and quick answer

> **Follow-up:** Is crypto-shredded data really "erased" if the encrypted text still exists?
>
> **Quick answer:** The method is widely used, but this is a legal judgement, so agree it with the DPO and record it. Make it easy to defend with strong keys, no key copies and short key-store retention. Still delete the encrypted text where that is cheap, as in read views and the lake.

> 🔗 **Go deeper:** [GDPR in an append-only world](#messaging-kafka/h-gdpr-in-an-append-only-world) · [Designing erasure across a lakehouse](#de-interview-tier3/h-q42-a-uk-loyalty-member-asks-omniretail-to-erase-their-personal-data-it-s-in-postgresql-the-cdc-stream-bronze-silver-dimcustomer-history-gold-power-bi-extracts-chatbot-transcripts-delta-time-travel-and-backups-design-erasure)

### Q224. Versioning ItemGranted across three event shapes

> **Scenario.** A game company changed the format of its "ItemGranted" event three times in a year. A replay to fix an inventory bug crashes on 2023 events and silently counts 2024 ones wrongly. How do you version events: upcasters, tolerant readers or copy-and-transform? How do you test replays before production?

> **The idea:** Old events keep their old shape for ever. Give events a version, and convert or tolerate old shapes before your code reads them.

#### Architectural answer

**1. Root cause / core challenge**

Three data shapes share one name with no version number. So the replay reads every event with today's code class. An illustrative history:

| Shape | Fields | What went wrong on replay |
|---|---|---|
| v1 (2023) | `itemId`, `qty` | Required fields are missing, so it throws an error. This is the crash. |
| v2 (2024) | `itemId`, `quantity`, `stackSize`, where `quantity` counts stacks | It reads without errors, but stacks are counted as single items. This is the wrong count. |
| v3 (now) | `sku`, `units`, `source` | This is the only shape the code knows. |

The crash is the lucky failure. The wrong count is a change of *meaning* made under the same name. A tolerant reader (code that accepts missing fields) filled the gaps with default values and gave wrong numbers with no error.

Learn's Event Sourcing pattern lists tolerant reading, clear versions and upcasting (converting old events to the new shape). It calls rewriting stored history a last resort.

To prove it:

- Take sample events by month and group them by the set of JSON field names. You should see three groups.
- Compare the replayed stock of items with another source, such as purchase receipts.

**2. Production architectural fix**

1. **Stop, and replay to a copy.** Stop the production replay. Replay only into a shadow view (a copy nobody uses yet).
2. **Put every event in an envelope** (a standard wrapper). It holds `type`, `schemaVersion`, `occurredAt` and the data. Old events have no version. So work it out once, from shape and date, in tested code. Do not rewrite the store.
3. **Choose the tool by the type of change.**
   - *Adding* a new optional field: a tolerant reader. Ignore unknown fields and use defaults for missing optional ones.
   - *Structure* change (new name or type, same meaning): an upcaster.
   - *Meaning* change: a new event name, such as `ItemStacksGranted`. Never change the meaning under the old name.
4. **Chain the upcasters when reading.** Business code sees only v3. Sometimes an upcast needs history that it cannot calculate, such as the stack size *at that time*. Then use copy-and-transform instead:
   - Write converted events to a new stream or store, adding data from a reference table.
   - Check the result, then move readers to it.
   - Keep the original stream unchanged for audit.

```csharp
// Read-time upcaster chain: domain handlers only ever see v3 (shape only)
static JsonObject Upcast(JsonObject e) => (int)e["schemaVersion"]! switch
{
    1 => Upcast(new JsonObject { ["schemaVersion"] = 2, ["itemId"] = e["itemId"]!.GetValue<string>(),
                                 ["quantity"] = e["qty"]!.GetValue<int>(), ["stackSize"] = 1 }),
    2 => Upcast(new JsonObject { ["schemaVersion"] = 3, ["sku"] = Sku.FromItemId(e["itemId"]!.GetValue<string>()),
                                 ["units"] = e["quantity"]!.GetValue<int>() * e["stackSize"]!.GetValue<int>(),
                                 ["source"] = "legacy" }),
    3 => e,
    var v => throw new UnknownEventVersion("ItemGranted", v)   // fail loudly, never default
};
```

5. **Register the shared formats.**
   - For events published on Event Hubs, use its schema registry (a catalogue of data formats). It is available on the Standard, Premium and Dedicated tiers.
   - Set the schema group's compatibility mode to backward or forward, so the sender's build pipeline rejects breaking changes.
   - Learn says compatibility checks apply to Avro only.
   - JSON events in the store need a format catalogue in the code repository, plus contract tests.
6. **Test replays in the build pipeline (CI).**
   - Keep a fixed sample of real production events, with personal data removed, for every month and version.
   - Each build replays it and checks for no errors and no unknown versions.
   - Before production, replay the full history in staging into a new view, then switch to it (blue/green style).
7. **Check the business rules after every replay.**
   - No stock of items below zero.
   - For each player, items given minus items used equals the read view.
   - Totals match purchase receipts. A mismatch blocks the switch.

```mermaid
flowchart LR
  RAW["Stored event"] --> VER{"Version known?"}
  VER -->|"no"| FAIL["Fail loudly<br/>and quarantine"]
  VER -->|"v1"| U12["Upcast v1 to v2"]
  VER -->|"v2"| U23["Upcast v2 to v3"]
  VER -->|"v3"| HND["v3 handler"]
  U12 --> U23
  U23 --> HND
  HND --> INV{"Invariants hold?"}
  INV -->|"yes"| SWAP["Swap projection in"]
  INV -->|"no"| BLOCK["Block and reconcile"]
```

**3. Key trade-offs**

| Option | Use when | Cost |
|---|---|---|
| Tolerant reader | Changes that only add | Defaults can hide changes of meaning |
| Upcaster chain | Same meaning, new shape | Every read pays for the conversion, and the chain grows |
| Copy-and-transform | It needs outside data, or the chain is too long | Two stores during the switch, plus a checking run |
| New event name | The meaning changed | Handlers must handle both names |

#### Follow-up question and quick answer

> **Follow-up:** When do you remove old upcasters?
>
> **Quick answer:** Only after copy-and-transform has produced a checked stream that starts at a new version, so old versions never reach a reader again. Until then, upcasters are permanent code with tests, because any rebuild can meet a 2023 event.

> 🔗 **Go deeper:** [An upcaster chain](#messaging-schemas/h-4-an-upcaster-chain) · [The tolerant reader](#messaging-schemas/h-the-tolerant-reader) · [Versioning strategies](#messaging-schemas/h-versioning-strategies)

### Q225. Event sourcing or CRUD for a 7-year audit trail

> **Scenario.** A new B2B purchasing platform with 15 engineers needs a 7-year audit history. It must answer "show me this order as it was on 3 March". Do you choose event sourcing, simple create-read-update-delete (CRUD) with an audit table, or CRUD with change data capture? What does each cost to build and run?

> **The idea:** First name the real need: who changed what, and what something looked like on a past date. Neither always needs events as your main record.

#### Architectural answer

**1. Root cause / core challenge**

The requirement sounds like event sourcing, but it is really two smaller needs:

- **An audit trail:** who changed what, and when, kept for 7 years, if possible with proof against tampering.
- **State at a past time:** the order and its lines as the system held them on 3 March.

Neither needs events as the main record. Event sourcing is worth its cost when the business needs the *reason* ("why did this change?"). It also pays off for replay into new read views, or several consumers of business events.

Learn's pattern page warns that it is complex, expensive to move to or from, and not right for teams without event-driven experience.

One detail matters a lot. Does "as it was on 3 March" mean *what the system had recorded* on that day (system time)? Or what was *in effect* on that day, including later changes dated back to it (business time)?

Temporal tables (tables that keep old row versions) answer the first. The second needs clear effective dates, whichever option you choose.

To decide, first collect the ten real audit and past-date questions from the purchasing and compliance teams.

**2. Production architectural fix**

Compare the options first:

| Option | How "as of 3 March" works | Build and run cost (rough) |
|---|---|---|
| Event sourcing | Replay the order's events up to that date | Highest. New skills, an event store, read views, versioning (see [Q224](#sa-m05/h-q224-versioning-itemgranted-across-three-event-shapes)), stream limits ([Q222](#sa-m05/h-q222-unbounded-account-stream-hits-the-partition-ceiling)) and erasure design ([Q223](#sa-m05/h-q223-crypto-shredding-erasure-across-projections-and-a-lake)) |
| CRUD plus an audit table | Rebuild the state from before and after rows | Low at first, then painful: hard joins, and admins can edit it |
| CRUD plus CDC | Rebuild from change rows copied elsewhere | Medium. CDC change tables keep 3 days by default and are meant to feed other systems, so you must build and keep the 7-year archive yourself |
| CRUD plus temporal tables | `FOR SYSTEM_TIME AS OF` across joins | Lowest. Built into Azure SQL Database |

My recommendation for 15 engineers:

1. **Use Azure SQL Database with system-versioned temporal tables** on `Order`, `OrderLine` and `Approval`.
   - Add a `ModifiedBy` column filled from the session context, so *who* is also saved in each version.
   - Set `HISTORY_RETENTION_PERIOD = 7 YEARS` so the cleanup task removes old history automatically. This needs a suitable clustered index on the history table.

```sql
CREATE TABLE dbo.OrderLine (
  OrderLineId bigint PRIMARY KEY, OrderId bigint NOT NULL,
  Sku varchar(40) NOT NULL, Qty int NOT NULL, Price decimal(19,4) NOT NULL,
  ModifiedBy nvarchar(128) NOT NULL,
  ValidFrom datetime2 GENERATED ALWAYS AS ROW START,
  ValidTo   datetime2 GENERATED ALWAYS AS ROW END,
  PERIOD FOR SYSTEM_TIME (ValidFrom, ValidTo))
WITH (SYSTEM_VERSIONING = ON (HISTORY_TABLE = dbo.OrderLineHistory,
      HISTORY_RETENTION_PERIOD = 7 YEARS));

-- "As it was on 3 March": period columns are UTC, so convert local midnight first
SELECT o.*, l.* FROM dbo.[Order] FOR SYSTEM_TIME AS OF @asOfUtc AS o
JOIN dbo.OrderLine FOR SYSTEM_TIME AS OF @asOfUtc AS l ON l.OrderId = o.OrderId
WHERE o.OrderId = @orderId;
```

2. **Add ledger tables if auditors need proof against tampering.**
   - Updatable ledger tables keep a history table and hash (fingerprint) every transaction into a chain.
   - Database digests (summary fingerprints) go to Blob Storage that cannot be changed, or to Azure Confidential Ledger.
   - A ledger database cannot be turned back into a normal one, so decide carefully.
   - Check the current docs for how ledger history works with `FOR SYSTEM_TIME` queries.
3. **Add business time as real columns** (`EffectiveFrom` and `EffectiveTo`) if back-dated changes really happen.
4. **Publish events to other services through an outbox**, not as the main record.

What would change my mind:

- Disputes need the *reason* for each change.
- Many new read views must be rebuilt from history.
- Many users write to the same busy orders at once.
- The business area already works with events.

Even then, I would use event sourcing only for the order.

**3. Key trade-offs**

- **Skills.** Temporal tables are plain SQL. Event sourcing needs every engineer to know streams and read views well.
- **Changes to tables.** Temporal table changes must keep history tables matching. Event sourcing needs upcasters for ever.
- **Storage growth.** History rows grow with the number of updates. Plan for it, and let retention remove old rows.
- **Retention and erasure.** To delete temporal history, you must turn system versioning off. That is easier than crypto-shredding events, but it needs a controlled procedure.

#### Follow-up question and quick answer

> **Follow-up:** Can a database administrator (DBA) secretly rewrite temporal history?
>
> **Quick answer:** Yes. Turning `SYSTEM_VERSIONING` off allows edits to the history table, which is exactly how Learn's cleanup script works. So temporal tables alone give no proof against tampering. Updatable ledger tables find such changes when you verify them against digests stored outside the database. They detect tampering, but they do not stop it.

> 🔗 **Go deeper:** [Pattern: Event Sourcing](#dp-cqrs-event-sourcing/h-pattern-event-sourcing) · [An audit trail regulators will trust](#fin-interview-tier3/h-q53-design-an-audit-trail-that-regulators-will-trust-admins-could-edit-the-old-audit-table) · [Event-sourcing a regulated domain](#dp-interview-principal/h-q43-himani-needs-a-tamper-evident-history-of-every-credit-limit-change-would-you-event-source-the-credit-domain-in-a-regulated-setting)

### Q226. Monotonic reads across two lagging replicas

> **Scenario.** A taxi app's "my trips" screen shows trips disappearing and coming back at busy times. Requests go to two read copies of the database that lag by different amounts. The team blames CQRS. Is it a CQRS problem at all? How do you make sure one rider never sees data go back in time?

> **The idea:** A lag makes data late, but not go backwards. It goes backwards when one request reads a fresher copy and the next reads an older one.

#### Architectural answer

**1. Root cause / core challenge**

CQRS only separates the write model from the read model. A read view with a steady 2-second delay makes a new trip appear late. It never makes a trip *disappear*. Disappearing means time goes backwards. One request reads a replica (read copy) at position 1042, and the next reads one that is still at 1017.

That breaks **monotonic reads** (you never see older data than you saw before), and the cause is the way requests are sent to replicas. A plain CRUD app behind the same replicas would do it too.

Learn describes exactly this:

- On Azure SQL read scale-out, "different replicas can return data at slightly different points in time relative to the primary and each other". A reconnect can also reach a replica at a different point in time.
- On Hyperscale, read-only sessions are "distributed arbitrarily" across high-availability (HA) replicas, and each has its own delay. Busy periods widen the gap.

[Q219](#sa-m05/h-q219-read-your-own-writes-for-seller-price-edits) covered a related promise, read-your-own-writes. Here the rider must simply never see an older state than one already seen.

To prove it:

- Mark every response with the replica that served it and its watermark (the position the projector, or view updater, has reached).
- Count rider sessions where the watermark went *down* between two reads in a row.
- During busy periods, watch `redo_queue_size` and `redo_rate` in `sys.dm_database_replica_states` on each replica.

```mermaid
sequenceDiagram
  participant R as Rider app
  participant API as Trips API
  participant A as Replica A
  participant B as Replica B
  R->>API: GET my trips
  API->>A: read, lag 0.3 s
  A-->>API: 5 trips, watermark 1042
  API-->>R: 5 trips, token 1042
  R->>API: GET my trips, token 1042
  API->>B: read, lag 6 s
  B-->>API: 4 trips, watermark 1017
  Note over API: 1017 is older than token 1042, reject
  API->>A: retry on a fresher replica
  A-->>API: 5 trips, watermark 1045
  API-->>R: 5 trips, token 1045
```

**2. Production architectural fix**

1. **Stop spreading one rider's reads around.** Send each rider to the same replica by hashing `riderId`. Hyperscale named replicas have their own database names, so the app can choose one. HA replicas behind `ApplicationIntent=ReadOnly` are chosen by the service, so you cannot pick one. Staying on one replica removes most of the flicker, but it promises nothing. A failover or reconnect moves the rider.
2. **Make the promise real with a token that the client carries.**
   - Each response returns its watermark.
   - The app (or a BFF cookie) sends back the highest one it has seen.
   - The API uses a replica at least that new. If not, it tries the next one. If not, it uses the primary, within a limit.
   - Learn says read-only replicas always use snapshot isolation. So read the checkpoint row and the trips in one transaction, and both describe the same moment.
3. **If the read model is Azure Cosmos DB, use session consistency correctly.**
   - Tokens belong to a partition. So partition "my trips" by `riderId`, and one token covers the screen.
   - The SDK tracks tokens per client instance. Behind a load balancer that rotates requests, Learn says to pass the token to the user, for example in a cookie, and send it back.
   - If a replica does not have the token's data, the client tries another replica, then other regions.
   - A newly created client reads with eventual consistency (possibly old data) until it has a token again.
4. **Treat Azure SQL read scale-out as having no order.** Learn tells apps that need consistency across sessions to use the primary. Every geo-replica (copy in another region) adds its own delay.
5. **Add guardrails.**
   - A measure of "watermark went backwards" that must stay at zero.
   - An alert on delay per replica.
   - Remove a replica from the pool when its delay passes a limit (say 3 seconds, illustrative).
   - Keep watermarks as positions in the event stream, so a [side-by-side rebuild](#sa-m05/h-q220-projection-rebuilds-inside-a-2-hour-window) cannot reset them.

```csharp
// Shape only — check the current docs.
public async Task<TripsPage> GetMyTripsAsync(string riderId, long seenWatermark)
{
    foreach (var replica in pool.PreferredOrder(riderId))        // stable: same replica first
    {
        var page = await replica.ReadTripsWithCheckpointAsync(riderId); // one snapshot transaction
        if (page.Watermark >= seenWatermark) return page;               // monotonic: never older
        metrics.Increment("trips.stale_replica_skipped");
    }
    return await primary.ReadTripsWithCheckpointAsync(riderId);   // bounded fallback
}
```

**3. Key trade-offs**

| Option | Gain | Cost |
|---|---|---|
| Fixed replica per rider | Cheap, removes most flicker | Breaks on failover, and load can be uneven |
| Watermark token | A real promise on any node | Extra code to pass the token, plus a few retries |
| Cosmos DB session tokens | Built in, per partition | Must be passed between nodes, and retries in other regions add delay |
| Fall back to the primary | Always correct | Busy-period load reaches the write server, so limit it |

#### Follow-up question and quick answer

> **Follow-up:** Why not just cache "my trips" for 30 seconds, so it never changes between taps?
>
> **Quick answer:** A cache on each server does not help across servers. It also hides the trip the rider has just booked, which breaks read-your-writes. Put the cache *on top of* the watermark check, keyed by rider and watermark, so it never serves anything older than the token.

> 🔗 **Go deeper:** [Replication lag: three anomalies and how to fix them](#sd-replication-sharding/h-replication-lag-three-anomalies-and-how-to-fix-them) · [Session tokens across stateless servers](#sd-consistency/h-session-tokens-across-stateless-servers) · [Q220. Projection rebuilds inside a 2-hour window](#sa-m05/h-q220-projection-rebuilds-inside-a-2-hour-window)

## Service decomposition, data ownership, BFF and strangler fig migration (Q227–Q235)

These cases are about where to draw the lines between services, who owns which data, and how to move away from an old system.

### Q227. Untangling 22 services from one shared database

> **Scenario.** A shop group split one large app into 22 microservices that still share one Azure SQL database. Renaming a column in the customer table broke seven services in production. Releases are now planned together once a month again. How do you separate data ownership step by step without a nine-month stop on new features?

> **The idea:** When services share tables, the database is their real contract. Splitting code without splitting data keeps them tied together.

#### Architectural answer

**1. Root cause / core challenge**

The group split the code but not the data. With 22 services on the same tables, the database design is the real contract between them, and nobody versions it. Learn says clearly that if a shared schema changes, "the change must be coordinated across every service that relies on that database".

That is why releases happen together once a month. It is a distributed monolith at the data level.

Learn also says that sharing a database *server* is fine. Sharing schemas and tables is the problem. So first fix ownership and access paths. Do not start by buying 22 databases.

To prove it, build an access map before you argue about it:

- Give every service its own login (managed identity) and a different `Application Name` in its connection string.
- Turn on Azure SQL auditing to Log Analytics for two weeks. Then group the statements by login and table. Shape only — check the current docs for the audit field names.
- Add evidence from code: search each repository for table names, and query `sys.sql_expression_dependencies` for views and stored procedures.

The result is a grid of tables and services, showing reads and writes. The hard cases are the few tables, like customer, with several *writers*.

**2. Production architectural fix**

1. **Stop the damage this week.** Do not allow destructive schema changes (rename, drop, type change) in a single release. Every change uses expand/contract (add the new, move over, then remove the old):
   - add the new column;
   - have the owner write both, or use a computed column;
   - copy the old values across;
   - move the readers;
   - drop the old column only when the access map shows no readers.

   A pipeline check rejects `sp_rename`, `DROP COLUMN` and `ALTER COLUMN` unless the change is marked as a "contract" step.
2. **Give each table one owner**, by business area. Other writers must make their changes through the owner's API.
3. **Fence with schemas and permissions.** This is the cheapest real boundary, with no new infrastructure:
   - Move each owner's tables into its own schema.
   - Publish read contracts as versioned views in an `_api` schema.
   - Give other services `SELECT` on those views only.

   Both schemas are owned by `dbo`. So the view can read the table without giving permission on the table (ownership chaining). Keep a temporary synonym (alias) for old `dbo` names until readers have moved.
4. **Replace reads across services, one consumer at a time.** Start with the seven services that broke:
   - Rare lookups call the owner's API.
   - Frequent reads and joins use events, published through an outbox (see [Q211](#sa-m05/h-q211-dual-writes-that-lose-and-invent-orders)), into a local read copy. Learn recommends materialised views (ready-made copies) over avoiding duplication "at all costs".
5. **Move data out one business area (bounded context) at a time.** Follow Learn's database strangler steps:
   - create a new database for the area;
   - do a first bulk load (ETL);
   - use change data capture to keep it in step;
   - check it;
   - switch over;
   - then delete the old objects as a planned last step.

   Each area takes a few sprints beside normal features, using around 20% of team time (illustrative). There is no feature freeze.
6. **Add guardrails.**
   - Contract tests written by consumers for every view, API and event, run in the owner's pipeline.
   - A CI query on `sys.database_permissions` that fails if any login gets rights outside its own schema and the published views.
   - A chart of "remaining dependencies across owners". Each service leaves the joint release when its count reaches zero.

```sql
-- Shape only — check the current docs.
CREATE SCHEMA customer AUTHORIZATION dbo;          -- owner's private tables
GO
CREATE SCHEMA customer_api AUTHORIZATION dbo;      -- published read contract
GO
ALTER SCHEMA customer TRANSFER dbo.Customer;
CREATE SYNONYM dbo.Customer FOR customer.Customer; -- temporary, removed in contract phase
GO
CREATE VIEW customer_api.CustomerSummary_v1 AS
SELECT CustomerId, DisplayName, EmailAddress, LoyaltyTier
FROM customer.Customer;
GO
CREATE USER [svc-orders] FROM EXTERNAL PROVIDER;   -- managed identity
GRANT SELECT ON SCHEMA::customer_api TO [svc-orders];
GRANT SELECT, INSERT, UPDATE ON SCHEMA::customer TO [svc-customer];
```

**3. Key trade-offs**

| Step | Gain | Cost |
|---|---|---|
| Expand/contract rule | No more breaking renames | Every change needs two or three releases |
| Schemas plus views | A real fence within weeks, same database | Views are contracts that need versions, and the database is still one point of failure |
| APIs and events for reads | Teams deploy on their own | Data is correct only after a delay, and there are copies of it |
| Separate databases | Full separation and separate scaling | Migration work, plus more to back up and watch |

Stop at the schema fence for areas that change little. Separate databases are worth it where an area changes often or scales differently.

#### Follow-up question and quick answer

> **Follow-up:** Finance runs reports that join customers, orders and payments. Where do those go?
>
> **Quick answer:** Reporting becomes a consumer, not a shared owner. Feed a separate reporting store from change data capture or events, and let it join anything it likes. No live service may read it back.

> 🔗 **Go deeper:** [Database per service vs schema per service vs shared database](#services-data/h-database-per-service-vs-schema-per-service-vs-shared-database) · [Migrating data out of the monolith safely](#services-data/h-migrating-data-out-of-the-monolith-safely) · [Q38. Zero-downtime schema changes](#services-interview-senior/h-q38-how-do-you-change-a-database-schema-with-zero-downtime)

### Q228. Chatty course and enrolment services

> **Scenario.** An online learning platform's course and enrolment services call each other 11 times, waiting each time, to show one student dashboard. p99 is 2.4 s, and if either service fails, both go down. Were the service borders wrong? How do you find the right ones, and what do you merge or split?

> **The idea:** Services that call each other constantly are often one thing split in two. A good boundary keeps data and work that change together.

#### Architectural answer

**1. Root cause / core challenge**

Yes, the border between them is almost certainly wrong. Learn's checklist for microservice borders says that if a split makes two services "overly chatty", their functions "might belong in the same service". Its data guidance adds: "Merge the two services or refactor their functionality."

Eleven calls, waiting each time, in both directions, means each service needs the other's data to answer its own questions. The usual cause is splitting by noun ("course" and "enrolment") instead of by job and user.

Course ends up holding schedules, deadlines and progress rules that make sense only for an enrolled student. Enrolment then has to call back for them.

The costs add up:

- **Delay.** Calls one after another add up, and the slowest of 11 calls sets the worst times. That is why p99 is 2.4 s.
- **Availability.** It multiplies. Two services at 99.9% each (illustrative) give a dashboard of about 99.8% before retries. A loop of calls also means neither service can start, or work partly, without the other.

To prove it, find the right border from evidence, not opinions:

- **Traces.** Use the Application Insights dependency map, plus the query below. Count the calls, and who calls whom, per dashboard load. Look for A→B→A loops.
- **Changes in git.** How often does a change in one repository need a change in the other in the same sprint? How often do both deploy together?
- **Event storming** (a workshop to list business events) with product people and teachers. List events such as "Course published", "Student enrolled", "Assignment submitted" and "Deadline extended". Note *who* causes each one.

```kusto
// Shape only — check the current docs.
dependencies
| where timestamp > ago(1d) and type == "HTTP" and operation_Name == "GET /dashboard"
| summarize calls = count() by operation_Id, edge = strcat(cloud_RoleName, " -> ", target)
| summarize avgCallsPerRender = avg(calls), renders = dcount(operation_Id) by edge
| order by avgCallsPerRender desc
```

**2. Production architectural fix**

You have three options:

- **Merge.** Put both in one service and one database, so joins become local.
- **Move the data.** Each side keeps a copy of what it needs, updated by events.
- **Add a combined read view** for the dashboard.

I would use all three, in this order.

1. **Reduce the pain now with a dashboard read view.** A "student dashboard" view listens to events from both services and stores one document per student. Loading becomes one read, with no calls and no loop. It has the usual CQRS delay issues (see [Q219](#sa-m05/h-q219-read-your-own-writes-for-seller-price-edits)). A short-term option is parallel calls with timeouts in the BFF. That reduces delay but keeps the tight link.
2. **Split again by user.** In education software the workshop usually shows two real areas:
   - **Catalogue.** Teachers write and publish courses. It changes slowly and is mostly read.
   - **Learning.** A student's enrolment, schedule, progress, deadlines and grades. It changes per student and has many writes.

   Move schedule and progress out of "course" into one merged Learning service with the enrolment code. Most of the 11 calls were these two halves talking to each other.
3. **Cut the last link with local copies.** Learning keeps the course data it needs (title, module list, deadline rules). It gets it from `CoursePublished` and `CourseChanged` events, sent through an outbox (see [Q211](#sa-m05/h-q211-dual-writes-that-lose-and-invent-orders)). Catalogue keeps enrolment counts from `StudentEnrolled` events. Commands no longer call across. If Catalogue is down, only new publishing stops, and students keep working.
4. **Add guardrails.**
   - An automated design test that fails the build on any new loop of direct calls between services.
   - An alert when calls per dashboard load pass a limit (say 3, illustrative).
   - A review every quarter of what changes together.

**3. Key trade-offs**

| Option | Gain | Cost |
|---|---|---|
| Merge Learning | Local joins and one consistent transaction | Bigger service, and one team owns more |
| Copies fed by events | Each runs without the other | Duplicated data, and course edits arrive after a delay |
| Dashboard read view | One fast read | Another view to rebuild and keep in step |
| Only parallel BFF calls | Quick speed gain | The tight link and shared outages stay |

If the two rarely change together and different teams own them, keep the services separate. Then rely on copies plus the read view. Merge them when they change together.

#### Follow-up question and quick answer

> **Follow-up:** A teacher changes a deadline. Is it acceptable that a student sees the old deadline for a few seconds?
>
> **Quick answer:** Usually yes. The rule that *enforces* the deadline must run in Learning, against its own copy with the latest processed event. For an extension given to one student, Learning owns that extension itself, so there is no delay at all.

> 🔗 **Go deeper:** [Pattern: Bounded contexts and context mapping](#dp-modular-monolith-ddd/h-pattern-bounded-contexts-and-context-mapping) · [Event storming: how SwiftBite found its seams](#services-breaking-monolith/h-event-storming-how-swiftbite-found-its-seams) · [Q41. Diagnosing a distributed monolith](#services-interview-principal/h-q41-how-do-you-diagnose-a-distributed-monolith-and-when-would-you-merge-microservices-back-together)

### Q229. Modular monolith before 30 microservices

> **Scenario.** An insurance broker start-up with 12 engineers plans 30 microservices on AKS from day one, for a product with 2,000 daily users. As the reviewing architect, what do you advise instead? Which measurable signs would later justify moving a module into its own service?

> **The idea:** Microservices mainly solve team and scaling problems. Without those, you pay their running cost and get little back.

#### Architectural answer

**1. Root cause / core challenge**

Microservices mainly solve people problems and scaling problems: many teams blocking each other, and parts of a system with very different load. This start-up has neither problem yet.

Do the maths:

- **Team.** Twelve engineers is two teams. Thirty services is 2.5 services per engineer. Each has its own pipeline, schema, alerts, library upgrades and on-call runbook.
- **Load.** 2,000 daily users, at about 200 requests each (illustrative), is 400,000 requests a day. That is about 5 per second on average. One small app instance can serve that.

Learn lists the costs clearly:

- the whole system is "more complex";
- testing across services that depend on each other is hard;
- many small API calls add delay;
- it needs "a mature DevOps culture";
- teams should "carefully evaluate" whether they have the skills.

Its advice on borders adds: "When in doubt, start with more coarse-grained microservices" (bigger ones). Its list of bad practices warns against splitting before you understand the business area. Day one is exactly when you understand it least.

So the 30 borders will be wrong, and wrong borders across a network are expensive to move (see [Q228](#sa-m05/h-q228-chatty-course-and-enrolment-services)). AKS also adds a platform to run: upgrades, node pools, ingress (incoming traffic) and policy.

To prove it, ask for the map of business areas and the user journeys. Count how many services one "quote to bind" journey (from price quote to active policy) touches. Compare the platform's running cost and manual work with what the team can manage.

**2. Production architectural fix**

1. **Build a modular monolith** (one app with clear internal parts). Use one deployable app with five to seven modules, each matching a business area. For an insurance broker that might be:
   - Clients
   - Quotes
   - Policies
   - Carrier integration (links to insurers)
   - Billing
   - Documents

   Each module has a public contracts project (commands, queries, events). Everything else is private.
2. **Give each module its own data.** Use one Azure SQL database, one schema per module, and a separate `DbContext` per module. There are no joins across schemas. Modules call each other through contracts inside the app, and publish events for others through an outbox. That makes the [one-database decision](#sa-m05/h-q210-one-booking-database-or-a-saga-for-car-rental) work, while it stays cheap to move a module out later.
3. **Enforce the borders with architecture tests in the build pipeline (CI)**, so the app stays modular when deadlines are tight.
4. **Deploy simply.**
   - Use App Service with deployment slots, or Azure Container Apps with revisions, as one app plus a background worker.
   - Around it: Service Bus for insurer links, Key Vault, Application Insights, and zone redundancy where the SLA needs it.
   - If you outgrow that later, [Q100](#sa-m02/h-q100-outgrowing-container-apps-for-mtls-and-daemonsets) covers the move to AKS.
5. **Write the signals for moving a module out into an ADR** (decision record), and review them every quarter. Move a module out only when two signals are true for a long period (limits illustrative):
   - **Different scaling.** One module uses resources very differently. For example, Documents uses more than half the app's CPU at month end while everything else is idle.
   - **Release conflict.** One module ships daily but waits for others' tests or release freezes. Measure the time to ship per module, and how often another module blocks a release.
   - **Team ownership.** A team of five or more owns the module, and most of its commits come from that team.
   - **Failure isolation.** The module's failures, such as insurer timeouts or memory leaks, caused incidents that broke other journeys.
   - **Compliance scope.** It handles card data or special-category (very sensitive) data. Separating it makes the audit and network area smaller.
   - **Technology need.** It needs a different runtime, for example a pricing model in Python.

   When the signals appear, move it out with a [strangler facade](#dp-strangler-acl/h-pattern-strangler-fig) (a front door that moves traffic step by step).

```csharp
// Shape only — check the current docs (NetArchTest.Rules).
[Fact]
public void Policies_depends_on_other_modules_only_through_contracts()
{
    var result = Types.InAssembly(typeof(Policies.PoliciesModule).Assembly)
        .ShouldNot()
        .HaveDependencyOnAny("Broker.Quotes.Internal", "Broker.Billing.Internal",
                             "Broker.Clients.Internal", "Broker.Documents.Internal")
        .GetResult();

    Assert.True(result.IsSuccessful,
        "Illegal references: " + string.Join(", ", result.FailingTypeNames ?? []));
}
```

**3. Key trade-offs**

| Choice | Gain | Cost |
|---|---|---|
| Modular monolith | One pipeline, local transactions, cheap changes to structure | One release schedule and one runtime, so the team needs discipline |
| App Service or Container Apps | Little platform work | Less control than AKS over networking and DaemonSets |
| Architecture tests | Borders survive deadlines | The tests need care as modules change |
| 30 microservices on AKS | Everything is independent | A platform and coordination cost that the team cannot yet pay |

Choose differently if several independent teams already exist, or if one part's load or compliance needs are clearly different from day one.

#### Follow-up question and quick answer

> **Follow-up:** The founders say investors and new hires expect "microservices". How do you answer?
>
> **Quick answer:** Show them the decision record for moving modules out. Modules with their own schemas and contracts are services that are waiting, and each can leave within weeks once a signal appears. Until then, the team ships features instead of running a platform.

> 🔗 **Go deeper:** [Pattern: Modular monolith](#dp-modular-monolith-ddd/h-pattern-modular-monolith) · [Step 2: enforce the boundaries with architecture tests](#services-breaking-monolith/h-step-2-enforce-the-boundaries-with-architecture-tests) · [The tipping-point scorecard](#services-monolith/h-the-tipping-point-scorecard)

### Q230. Per-experience BFFs for web, TV and mobile

> **Scenario.** A streaming service has one BFF (backend for front end) for web, smart TV and mobile. A mobile-only release broke TV playback for 40 minutes, and six app teams now wait for the BFF team. Do you split into one BFF per app, use GraphQL federation, or something else? How do you handle the repeated code?

> **The idea:** A **BFF** is a backend made for one kind of app. One BFF for very different apps turns back into a shared API that everyone waits for.

#### Architectural answer

**1. Root cause / core challenge**

One BFF for three kinds of user experience is really a general-purpose API with another name. It has the two problems that Learn's Backends for Frontends page describes:

- **Competing needs** on "a single deployable resource".
- **A separate backend team**, so that "changes requested by one frontend team must be validated with other frontend teams".

Sam Newman, who named the pattern, warns that this model leads to "highly bloated code".

The 40-minute outage shows the link between them at run time. A mobile change touched a shared playback path. Examples are the reply format, or the choice of DRM (copy protection) licence and manifest (video file list).

TV apps update slowly and accept little change, so they broke. Nothing was deployed per client type, so nothing could be rolled back per client type.

The bigger warning sign is *why* splitting looks frightening. If the "repeated code" means access rights, DRM rules or playback decisions, then business logic is living in the BFF. That is what has to move.

To prove it:

- Mark each BFF code path as presentation (screen shaping), aggregation (combining calls), business logic or shared plumbing.
- Count the endpoints used by more than one client type.
- Measure how long app teams' requests wait in the BFF team's queue.
- Break down successful playback starts by device type around the incident.

**2. Production architectural fix**

1. **Move business logic down first.** A Playback service owns access rights, licence and manifest choice, and takes the device's abilities as input. Then the behaviour that broke TV lives in one place, with its own tests, and no BFF can do it differently.
2. **Split into one BFF per experience, owned by the app teams.**
   - Newman's rule is "one experience, one BFF", so there are three: web, TV and mobile.
   - iOS and Android share the mobile one if they are one experience with one team.
   - Each BFF only shapes, combines, pages and caches data for its client.
   - Learn says to keep shared concerns out of BFFs and handle them in the gateway. Here that means API Management in front, routing by host or path.
3. **Replace the shared BFF gradually (strangler), TV first.** TV is the most fragile client with the slowest update cycle. Copy the current TV paths into a TV BFF, send TV traffic to it, then remove the unused parts. Mobile follows. What remains becomes the web BFF. The old BFF team joins app teams, or becomes the platform team for the gateway and shared libraries.
4. **Handle repeated code on purpose.**
   - **Screen code.** Repeat it freely.
   - **Business logic.** Move it into a service. Newman suggests creating a shared form when you are about to write something for the third time.
   - **Shared plumbing** (sign-in code, monitoring, retry rules). Put it in small libraries with versions that hold no business rules.

   Learn lists shared libraries among the microservices bad practices. A shared "combining library" would just rebuild the monolith as a package.
5. **Deploy each BFF separately, with canaries** (try on a small share first).
   - Separate pipelines and apps.
   - Traffic splitting between revisions for each BFF (see [Q96](#sa-m02/h-q96-canary-revisions-for-exam-submissions)).
   - Automatic rollback on per-device targets (SLOs), such as successful playback starts and time to first picture.
   - TV BFFs must also serve older app versions, so keep [versions apart from revisions](#sa-m04/h-q200-revision-made-current-breaks-older-mobile-clients).

```mermaid
flowchart LR
  web["Web app"] --> apim["API Management"]
  tv["Smart TV app"] --> apim
  mob["Mobile apps"] --> apim
  apim --> bw["Web BFF<br/>owned by web team"]
  apim --> bt["TV BFF<br/>owned by TV team"]
  apim --> bm["Mobile BFF<br/>owned by mobile team"]
  bw --> play["Playback service<br/>entitlement, licence, manifest"]
  bt --> play
  bm --> play
  bw --> cat["Catalogue service"]
  bt --> cat
  bm --> cat
```

**3. Key trade-offs**

| Option | Gain | Cost |
|---|---|---|
| One BFF per experience | Teams work alone, and failures affect less | Three services to run, plus some repeated screen code |
| GraphQL federation (one combined query layer over many services) | One graph, and clients choose fields | Managing the shared schema becomes the new gate, plus composition and query cost controls |
| Shared library plus thin BFFs | Less repetition | Each library release ties all teams together again |

Learn notes that GraphQL with resolvers made for each frontend can make BFFs unnecessary. Think about federation when many clients mostly *browse*, and a platform team can run the combined layer. Playback stays a focused API in both cases.

#### Follow-up question and quick answer

> **Follow-up:** Will three BFFs not make the TV and mobile apps behave differently?
>
> **Quick answer:** Rules that must agree, such as access rights, licences and age-rating locks, live in the Playback service, so they cannot differ. The screens are *meant* to differ per device. Contract tests against Playback, plus shared dashboards per device, keep the teams honest.

> 🔗 **Go deeper:** [Pattern: Backends for Frontends](#dp-gateway-bff/h-pattern-backends-for-frontends) · [API gateway vs BFF vs service mesh](#dp-cheatsheet/h-api-gateway-vs-bff-vs-service-mesh) · [Q33. How would you design a BFF?](#services-interview-senior/h-q33-how-would-you-design-a-backend-for-frontend-bff)

### Q231. Token theft from local storage and the BFF fix

> **Scenario.** A bank's single-page web app keeps OAuth access and refresh tokens in browser local storage. A hacked marketing script from another company stole tokens from 3,000 sessions. How does a BFF that keeps tokens on the server, behind secure cookies, change the risks? Which new risks, such as CSRF, does it add?

> **The idea:** Any script on your page can read local storage. A **BFF** keeps tokens on the server and gives the browser a protected cookie, which brings its own risks.

#### Architectural answer

**1. Root cause / core challenge**

Every script that runs on the page's own site (origin) can read local storage. A marketing tag loaded on signed-in pages has the same rights as the bank's own code. So one hacked script from that company could read and send both tokens.

Losing the refresh token is worse. It lives longer than the tab, and it can keep creating new access tokens from the attacker's machine. If the sign-in provider is Microsoft Entra, Learn says refresh tokens issued to a `spa` redirect URI last 24 hours. So the attacker had up to a day for each session.

RFC 10017 (BCP 212, August 2026) names exactly this threat: persistent token theft. It ranks a BFF first, then a token-mediating backend (a server that passes tokens to the browser), then a browser-only client. It "strongly recommends" a BFF for apps that handle personal data.

To prove it:

- List every script on signed-in pages, and check whether a Content Security Policy (a browser rule on allowed scripts) limited it.
- In the sign-in provider's logs, look for refresh-token use for the 3,000 users from IP addresses and browsers that never signed in directly.

**2. Production architectural fix**

1. **Contain the incident.** Remove the script from signed-in pages. End the affected users' sessions. In Entra, "Revoke sessions" cancels all their refresh tokens. Review payments made from the stolen sessions.
2. **Add the BFF as a confidential client** (a server app that can keep secrets).
   - The BFF runs the authorisation code flow with PKCE (a safe sign-in method).
   - It proves its identity to the sign-in provider with a certificate or federated credential, never a shared secret in config.
   - Tokens stay on the server in a session store, such as Azure Managed Redis with encryption. The key is a random session ID with no meaning.
   - The browser holds only a cookie.
   - The BFF passes API calls through (YARP works) and adds the access token.
   - RFC 10017 also says the BFF must pass calls only to a fixed list of allowed APIs.
3. **Set the cookie as the RFC says:** `Secure` and `HttpOnly` (required), plus `SameSite=Strict`, `Path=/`, no `Domain`, and a `__Host-Http-` name prefix (recommended).
4. **Defend against CSRF** (another site makes the browser send a request), because cookies are sent automatically.
   - `SameSite` is enough only if no other app shares your site. A stolen subdomain breaks it.
   - So also require a custom header, such as `X-CSRF: 1`, on every API call.
   - That forces the browser to ask permission first (CORS preflight), which a hostile site cannot pass.
   - The BFF rejects requests without the header, including POSTs with no body. ASP.NET Core antiforgery tokens are also acceptable.
5. **Harden the session.** Give a new session ID at sign-in, so an attacker cannot set it in advance (session fixation). Use idle and absolute time limits. Delete the server-side tokens at sign-out.
6. **Close the gap that the BFF leaves.** A bad script can no longer *steal* tokens. But it can still use the session through the user's open page. RFC 10017 says only stopping the script prevents this. So use a strict CSP with a one-time value (nonce), keep marketing tags off signed-in pages, and require a signature for high-value payments.

```csharp
// Shape only — check the current ASP.NET Core docs
builder.Services.AddAuthentication(o => { o.DefaultScheme = "cookie"; o.DefaultChallengeScheme = "oidc"; })
  .AddCookie("cookie", o =>
  {
      o.Cookie.Name = "__Host-Http-session";
      o.Cookie.HttpOnly = true;
      o.Cookie.SecurePolicy = CookieSecurePolicy.Always;
      o.Cookie.SameSite = SameSiteMode.Strict;
      o.SessionStore = redisTicketStore;          // tokens stay server-side, cookie holds a key
      o.ExpireTimeSpan = TimeSpan.FromMinutes(15);
      o.SlidingExpiration = true;
  })
  .AddOpenIdConnect("oidc", o => { o.ResponseType = "code"; o.UsePkce = true; o.SaveTokens = true; });
```

```mermaid
sequenceDiagram
    participant B as Browser
    participant F as BFF
    participant S as Session store
    participant A as Accounts API
    B->>F: GET /api/balance with cookie and X-CSRF header
    F->>F: check custom header, session ID, allowlisted route
    F->>S: load tokens for session ID
    S-->>F: access token, refresh if expired
    F->>A: GET /balance with Bearer token
    A-->>F: 200 balance
    F-->>B: 200 balance, no token in the response
```

**3. Key trade-offs**

| Choice | Gain | Cost |
|---|---|---|
| BFF holds tokens | Nothing in the browser to steal | A server layer that holds state and valuable data: protect it, watch it and patch it first |
| Server-side session store | Small cookie, and sessions can be ended at once | Redis capacity and zone redundancy. If the session store is down, nobody can sign in |
| `SameSite=Strict` | Strong basic CSRF defence | Strict cookies are not sent when a user arrives from another site, so test deep links and the return from sign-in |
| Custom-header CSRF check | Simple, and works for every API call | Every client call must set it, and CORS must stay strict |

#### Follow-up question and quick answer

> **Follow-up:** Why not keep the single-page app, hold tokens in memory only, and use short-lived access tokens?
>
> **Quick answer:** Keeping tokens in memory stops long-term theft. But a bad script can still get new tokens through a silent sign-in, so RFC 10017 ranks the browser-only client last. For a bank that handles personal data, use the BFF.

> 🔗 **Go deeper:** [The BFF and token-handler pattern](#sec-oauth-flows/h-the-bff-and-token-handler-pattern-tokens-never-reach-the-browser) · [CSRF and SameSite](#sec-owasp-web-api/h-6-csrf-and-samesite-requests-the-user-never-meant) · [Browser apps: the RFC 10017 ranking](#sec-cheatsheet/h-browser-apps-the-rfc-10017-ranking)

### Q232. Mobile BFF fan-out with deadlines and partial responses

> **Scenario.** A travel app's mobile BFF calls nine services for each home screen load. When the suggestions service slows to 3 s, home screen p95 reaches 3.2 s and BFF instances run out of outgoing connections. How do you use time limits, parallel calls and partial replies so one slow service does less harm?

> **The idea:** If a screen waits for every call, it is as slow as the slowest one. Give each call a time limit and decide which parts can be missing.

#### Architectural answer

**1. Root cause / core challenge**

The BFF treats all nine calls as equally required and waits for the slowest one. So the home screen takes as long as the slowest of the nine calls. If some calls run one after another, it is even worse: their times add up.

So 3.2 s is simply the suggestions service's 3 s plus everything else.

Running out of connections follows from Little's law (a simple queue formula): connections in use = request rate × time each one is held. Take an example instance that serves 300 home screen loads a second:

- At 100 ms, the suggestions calls need about 30 connections at once.
- At 3 s, they need about 900.

All of them are in the same process as the eight healthy services. Nothing limits the slow one. So it uses up sockets, threads and memory that the others need. On App Service it can also use up SNAT ports (outgoing connection ports, see [Q135](#sa-m03/h-q135-snat-exhaustion-on-app-service-payment-calls)).

There is also no time limit for the whole request. `HttpClient.Timeout` is 100 seconds by default, and the standard resilience handler's total timeout is 30 s by default. So nothing stops waiting at a time the user would accept.

To prove it:

- In Application Insights, the p95 time of the suggestions calls moves together with the home screen's.
- The `System.Net.Http` metrics show open connections and connection waiting time rising for that host.

**2. Production architectural fix**

1. **Reduce the pain now.** Put a feature flag on the suggestions call that returns the home screen without that section. Give the call a short timeout per try.
2. **Set a time limit for the whole request, with a limit per call.** Give the home screen a limit of, for example, 800 ms. Sort the sections into two groups:
   - **Critical**, such as trips and profile: if they fail, the request fails.
   - **Optional**, such as suggestions and offers: each gets its own limit, for example 300 ms, and a fallback (backup answer).

   Start all nine calls at the same time. Create one `CancellationTokenSource` linked to `HttpContext.RequestAborted`, and call `CancelAfter` with the limit.
3. **Pass cancellation on.** Pass the token into every call. Then a timed-out or dropped request frees its connection at once, not when the service finally answers. Send the remaining time to the next service in a header (gRPC has deadlines built in), so services stop work that nobody will read.
4. **Return partial replies, with a fallback per section.** Each section has a status of `ok`, `stale` (old data) or `omitted`. For suggestions, use the user's last saved list from Azure Managed Redis. If there is none, use a popular-places list. If that fails, leave the section out.
5. **Separate each service in a bulkhead** (its own limited set of resources).
   - Give each one its own typed client from `IHttpClientFactory` with its own `SocketsHttpHandler`, so each has its own connection pool.
   - Set `MaxConnectionsPerServer` yourself instead of trusting the default.
   - Add a limit on calls at once, with no queue. Extra calls then fail fast and use the fallback, instead of piling up.
   - Learn's HttpClient guidance covers pooling and `PooledConnectionLifetime` for DNS changes.
6. **Cache what does not change per request.** Calculate suggestions in advance, so the BFF only reads a result.
7. **Let the app show sections separately.** Show the critical sections first, and fill optional sections from a second, later call. Then a slow suggestions call never blocks the first screen.
8. **Add guardrails.** Set a time target (SLO) per section and alert on the fallback rate. Run load tests that add 3 s of delay to each service in turn.

```csharp
// Shape only — check the current .NET resilience docs; numbers are illustrative
builder.Services.AddHttpClient<RecsClient>(c => c.BaseAddress = recsUri)
    .ConfigurePrimaryHttpMessageHandler(() => new SocketsHttpHandler
    {
        MaxConnectionsPerServer = 50,                    // bulkhead for this dependency only
        PooledConnectionLifetime = TimeSpan.FromMinutes(2)
    })
    .AddStandardResilienceHandler(o =>
    {
        o.RateLimiter.DefaultRateLimiterOptions.PermitLimit = 50;   // fail fast, no queue
        o.AttemptTimeout.Timeout = TimeSpan.FromMilliseconds(250);
        o.TotalRequestTimeout.Timeout = TimeSpan.FromMilliseconds(300);
        o.Retry.MaxRetryAttempts = 1;
    });

using var cts = CancellationTokenSource.CreateLinkedTokenSource(http.RequestAborted);
cts.CancelAfter(TimeSpan.FromMilliseconds(800));        // whole-screen deadline
var recs = WithFallback(recsClient.GetAsync(userId, cts.Token), () => cache.LastRecs(userId));
```

**3. Key trade-offs**

| Choice | Gain | Cost |
|---|---|---|
| Strict time limit | p95 stays within a limit whatever a service does | Some users see old or missing sections |
| Partial replies | One slow service no longer fails the whole screen | Apps and contracts must handle section status |
| Connection pool per service | A failure affects only one section | More clients to set up and tune |
| Saved fallbacks | Content the user still finds useful | Old data, and cache cost |

#### Follow-up question and quick answer

> **Follow-up:** The product team says suggestions drive 20% of bookings. Can you really drop them?
>
> **Quick answer:** You do not drop them; you stop them from blocking everything else. Saved suggestions shown on time lead to far more bookings than live ones behind a 3-second spinner. Measure bookings by section status to prove it, and fix the suggestions service's own speed as a separate goal.

> 🔗 **Go deeper:** [Partial responses and the fan-out failure problem](#dp-gateway-bff/h-partial-responses-and-the-fan-out-failure-problem) · [Timeouts and deadline propagation](#sd-resilience/h-timeouts-and-deadline-propagation) · [Pattern: Bulkhead](#dp-resilience/h-pattern-bulkhead)

### Q233. Two writers on legacy inventory tables

> **Scenario.** A manufacturer is slowly replacing a 15-year-old .NET Framework business system (strangler fig: piece by piece). After eight months, 40% of traffic reaches new services. But old and new code both write the stock tables, and nightly stock counts differ by 2%. How should data ownership move during the change?

> **The idea:** Moving behaviour without moving **data ownership** means two sets of rules change the same rows. Give each piece of data one writer at a time.

#### Architectural answer

**1. Root cause / core challenge**

The team moved the *behaviour* without moving the *ownership*. Two sets of code now apply their own rules to the same rows. A typical case: the new service reserves stock when an order is placed.

But the old system reduces stock when the order is picked from the shelf. Add a unit conversion that rounds differently, or an old database trigger that the new code does not know about. Then you get double reductions, lost updates and growing differences.

A 2% gap is what two sets of rules on one table look like.

Learn's Strangler Fig pattern warns you to plan for data stores that both systems use. Its database example has one rule at its centre. At any moment, exactly one system is the owner (system of record) of a given set of data.

To prove it:

- Mark every write with where it came from. Use a separate SQL login per system, plus change data capture or SQL Server Audit.
- Break down the nightly difference by warehouse, product code (SKU), movement type and last writer. The differences will group where both writers change the same product on the same day.

**2. Production architectural fix**

1. **Stop the damage.** Choose one writer for stock *today*. Usually the new service sends its stock changes through the old system. It does this through an anti-corruption layer (a translator between old and new) that calls the old system's stored procedures or API. Correct the numbers from a real count in the warehouse.
2. **Define ownership by business unit (aggregate), not by table or column.** Here the unit is stock per warehouse and product, with stock movements as its ledger. Move ownership one warehouse at a time, not "the quantity column".
3. **Phase A: the new service reads the old data.** It reads through the anti-corruption layer, which translates old codes and units. All writes still go through the old system.
4. **Phase B: the new service owns writes.** For each moved warehouse:
   - The new service writes to its own database and publishes every change through a transactional outbox (see [Q211](#sa-m05/h-q211-dual-writes-that-lose-and-invent-orders)).
   - A sync adapter copies those changes into the old tables, for old *readers* such as production planning (MRP) and finance reports.
   - An ownership register records which system owns each warehouse.
   - A write block (fence) in the old database rejects any other writer for moved warehouses.
5. **Phase C: the old system reads through the API.** Point old readers at the new service's API, turn off the sync, and drop the old tables. Learn advises that removing old objects should be a planned last step, because going back is easy before it and expensive after it.
6. **Run a comparison job as a safety net,** not as the sync. Every night, and every hour during a switch, compare totals per warehouse and per product in the two stores. Alert above an agreed limit, and sort every difference by cause.

```sql
-- Shape only: the write fence on the legacy table
CREATE TRIGGER trg_StockLevel_Fence ON dbo.StockLevel AFTER INSERT, UPDATE, DELETE AS
BEGIN
  IF SUSER_SNAME() <> 'svc_inventory_sync' AND EXISTS (
       SELECT 1 FROM (SELECT WarehouseId FROM inserted
                      UNION SELECT WarehouseId FROM deleted) c
       JOIN dbo.OwnershipRegistry o ON o.WarehouseId = c.WarehouseId
       WHERE o.Owner = 'inventory-service')
    THROW 51000, 'Warehouse owned by inventory service: write through its API', 1;
END
```

```mermaid
stateDiagram-v2
  [*] --> LegacyOwns
  LegacyOwns --> NewReadsLegacy: ACL in place
  NewReadsLegacy --> NewOwnsWrites: registry flipped for one warehouse
  NewOwnsWrites --> NewReadsLegacy: rollback while sync and legacy tables exist
  NewOwnsWrites --> LegacyReadsApi: reconciliation clean for agreed period
  LegacyReadsApi --> Retired: sync off, legacy tables dropped
  Retired --> [*]
```

**3. Key trade-offs**

| Choice | Gain | Cost |
|---|---|---|
| One writer per business unit | A difference has one cause, and one owner fixes it | Switches happen one after another and need a register |
| Switch per warehouse | Small effect of failure, and you can go back per site | Transfers between warehouses cross owners, so they need a saga or the translator |
| Copy back to the old system | Old readers keep working | Readers see changes late, so reports must accept a delay |
| Write block | Turns a hidden difference into a clear error | Unknown old writers fail, which is the aim, so find them in testing first |
| Comparison job | Finds what the design missed | Compute cost, and someone must own the differences |

#### Follow-up question and quick answer

> **Follow-up:** Could you not keep both writers and add optimistic concurrency with a `rowversion` column?
>
> **Quick answer:** That stops lost updates on one row, but it does not fix two different business rules for reserving and reducing stock. You would still have two owners, and you could never remove either one. Use `rowversion` as a temporary fix, not as the final design.

> 🔗 **Go deeper:** [Q29. Routing and keeping data in sync during a strangler migration](#dp-interview-senior/h-q29-in-a-strangler-migration-how-do-you-route-traffic-and-keep-data-in-sync-between-legacy-and-new) · [Pattern: Anti-Corruption Layer](#dp-strangler-acl/h-pattern-anti-corruption-layer) · [Strangler fig vs branch by abstraction vs anti-corruption layer](#dp-cheatsheet/h-strangler-fig-vs-branch-by-abstraction-vs-anti-corruption-layer)

### Q234. Legacy endpoint bypasses the strangler facade

> **Scenario.** A government licensing agency's front door on APIM Standard v2 sends renewals to the new service. A security test finds the old renewals address still answers directly, without the new access checks. What went wrong, and how do you close this for every moved route?

> **The idea:** A **strangler** front door controls only the traffic that goes through it. The old address must be closed as well.

#### Architectural answer

**1. Root cause / core challenge**

A strangler facade (a front door that moves traffic step by step) controls only the traffic that goes through it. The migration changed the *routing* but not who can *reach* the old system. The old host name still works on the public internet, and the old web servers still accept internet traffic.

The new permission check lives in the gateway's `validate-jwt` rule and in the new service, so the old path never sees it. The team said a route was done when "the route points at the new service". It should have been "the old path is closed".

If the new renewals service is also public and trusts the gateway to check permissions, it is the next way around.

To prove it, and to see how far it goes:

- Make a list of routes: every moved path and every host name that ever served it, including old, internal and test names.
- Test each one from outside the network.
- Check the old system's access logs since the switch. Any renewals request that did not come from the gateway is a bypass or an attack. Treat that period as a possible incident.

**2. Production architectural fix**

1. **Close the hole today.** Add a block rule for the renewals paths on the old web server or its firewall (WAF). Or point the old host name's DNS at the front door's custom domain, so old users pass the new checks.
2. **Make the back-end services reachable only from the front door.**
   - According to Learn, Standard v2 supports **outbound VNet integration**. It reaches services in one connected virtual network or any peered network, and company servers through them.
   - It also supports an **inbound private endpoint**.
   - Full VNet injection (placing APIM fully inside the network) is only in Premium v2 (and classic Developer and Premium).
   - Integration needs a dedicated subnet given to `Microsoft.Web/serverFarms`: /27 at least, /24 recommended, with an NSG (network firewall rules) attached.

   Then:
   - **Old or new service on App Service:** add a private endpoint in the integrated or peered network, and turn off public network access.
   - **On virtual machines or company servers:** allow 443 only from the integration subnet's address range. Use NSG or firewall rules, with traffic arriving over peering, ExpressRoute or VPN.
3. **Make the gateway prove its identity to the back end.** The network is one control, and identity is another.
   - For old IIS servers, use `authentication-certificate` with a Key Vault certificate referenced by `certificate-id`, and make the site require that client certificate.
   - For new services, Learn prefers `authentication-managed-identity`, which gets an Entra token for the back end's app registration. The back end then checks the audience and who the caller is.
4. **Check permissions in the new back end too.** The gateway does rough checks: a valid token, a scope (allowed action), a rate limit. The renewals service must still check the user's token itself, and check rules per record, such as "this licence belongs to this caller".
5. **Retire old host names properly.** Either point them at the front door or delete them. When you delete a back end, delete its CNAME (DNS alias) too. A record that points to nothing invites someone to take over the subdomain.
6. **Add the guardrail: a check per route in the definition of done.** Each moved route passes three gates: goes through the front door, old path closed, check passing. Run the check in the pipeline, and every night from outside the network.

```bash
# Shape only: routes.csv lines are "path,old_host", one per migrated route
fail=0
while IFS=, read -r path host; do
  direct=$(curl -s -o /dev/null -w '%{http_code}' --max-time 5 "https://$host$path")
  case "$direct" in 000|403|404) ;; *) echo "BYPASS $host$path answered $direct"; fail=1 ;; esac
  facade=$(curl -s -o /dev/null -w '%{http_code}' --max-time 5 "https://api.licensing.example$path")
  [ "$facade" = "401" ] || { echo "FACADE $path without token answered $facade"; fail=1; }
done < routes.csv
exit $fail
```

**3. Key trade-offs**

| Choice | Gain | Cost |
|---|---|---|
| Private back ends through VNet integration | Removes this whole type of bypass, not only one case | Subnet planning, private DNS, and peering or VPN for company servers |
| Point the old host name at the front door | Old users keep working, safely | The front door now carries old names and certificates |
| Managed identity to new services | No secrets to change regularly | The back end must check tokens, and people who edit policies can misuse the identity (Learn warns of this) |
| Outside scan of routes | Finds new mistakes all the time | Someone must keep the route list up to date |

#### Follow-up question and quick answer

> **Follow-up:** If the back end is fully private, why does it still need its own permission check?
>
> **Quick answer:** Because "only the gateway can reach me" is not the same as "this caller may renew this licence". A policy mistake, a new internal caller or a hacked connected network would all pass the network check. The gateway rejects clearly bad requests cheaply, and the service makes the decision that matters.

> 🔗 **Go deeper:** [Strangler fig production guardrails](#dp-strangler-acl/h-production-guardrails) · [The gateway: APIM as a policy enforcement point](#sec-zero-trust/h-the-gateway-apim-as-a-policy-enforcement-point) · [Q155. Locking an App Service origin to one Front Door profile](#sa-m04/h-q155-locking-an-app-service-origin-to-one-front-door-profile)

### Q235. Stalled strangler at 70 percent

> **Scenario.** An airline's replacement of its old booking system has been stuck at 70% for a year. The last 30% hides deep links between parts. The routing layer has 60 rules, and running both systems costs £180,000 a month. How do you decide whether to finish, stop or re-plan? What does finishing look like?

> **The idea:** The easy parts move first, and the tightly linked core is left. Decide by the value and cost of what remains, not by the percentage done.

#### Architectural answer

**1. Root cause / core challenge**

The first 70% was the loosely linked outer part: routes that mostly read data, had clear borders and were easy to move. The last 30% is the core. There, booking records, seat stock and fare rules share tables and call each other.

Moving one route at a time does not work there, because you cannot cut anything at the front door without also cutting the data. So "30% left" measures traffic, not work. And the plan never said what happens at the core.

The cost is real: £180,000 × 12 = £2.16 million a year to keep both systems running. Much of it, such as old hosting, licences and support, does not fall until the old system is *fully* off.

The 60 routing rules are a second cost. Each one is a place for a bypass (see [Q234](#sa-m05/h-q234-legacy-endpoint-bypasses-the-strangler-facade)) or a routing bug.

To prove it:

- List every old function that remains, with four measures:
  - share of traffic;
  - business value;
  - how often it changes (tickets and commits a month);
  - how linked it is (shared tables and number of call links).
- Split the £180,000 into costs that fall with each function moved, and costs that fall only when the old system is fully removed.

**2. Production architectural fix**

1. **Place the remaining 30% on a grid of value and linking.**
   - Changes often and high value: worth finishing.
   - Rarely changes and low value: freeze or delete. Some functions that nobody uses any more can be removed instead of moved.
   - Tightly linked: needs a different method, not more routing rules.
2. **Use a different method for the hard core.**
   - **Data first.** Move ownership of the core data groups (bookings, then stock) one at a time. Use CDC, an outbox and an anti-corruption layer, as in [Q233](#sa-m05/h-q233-two-writers-on-legacy-inventory-tables). Routes follow the data.
   - **Buy.** If the core is nothing special, a ready-made reservations product may be better than a rewrite.
   - **Move hosting while you finish.** Moving the old core to cheaper hosting cuts part of the monthly cost without changing behaviour.
3. **Make a clear decision.**
   - **Finish:** worth it if the one-time cost and risk are less than the savings over the payback period. Payback in months = cost to finish ÷ monthly saving when the old system is fully removed.
   - **Freeze:** hide the old system behind a stable API, stop all changes to it, and accept its running cost as a known budget line. Learn notes that you can keep a front door as an adapter, but it is meant to be temporary, so weigh its cost.
   - **Re-plan:** reduce the work by deleting, buying or freezing, and set a new end date.
4. **Set a finish rule and a switch-off date.** Write them into the funding decision. Name one responsible owner. Report progress as old functions removed and monthly cost saved, not as a percentage of traffic.
5. **Make the front door smaller.** Delete rules that had no traffic over an agreed period. Combine rules for single endpoints into path-prefix routes. Give every remaining rule an owner and an end date. Fewer rules means fewer bypasses and faster reviews.
6. **Define "finished",** and check against it:
   - The old system is switched off, not just unused, after zero traffic for an agreed period.
   - Data is moved or archived under retention rules, with a way for auditors to read it.
   - Routing rules are removed. Learn's last phase removes the front door itself, or keeps it as the permanent gateway by clear choice.
   - DNS records, certificates, firewall rules, service accounts and secrets are deleted, with no names left pointing to nothing.
   - Licences and support contracts are ended, and that cost line reads zero.
   - The team is given new work, and runbooks (written steps) and architecture records are updated.

**3. Key trade-offs**

| Option | When it wins | Cost |
|---|---|---|
| Finish (data first) | The core changes often or blocks new product work | The highest one-time work and risk, plus a long period of writing to both |
| Buy | The core is a standard product | Migration, being tied to a supplier and less control |
| Freeze behind an API | The remaining 30% rarely changes | You keep paying part of the £180,000 a month, and skills fade |
| Re-plan the scope | Some functions can be deleted | Hard talks with their owners |

#### Follow-up question and quick answer

> **Follow-up:** The board asks for one number to make the decision. What do you give them?
>
> **Quick answer:** The payback period, shown with the risk of carrying on. It is the cost to finish, divided by the monthly cost that only full removal saves. If payback is shorter than the remaining life of the core, finish. If not, freeze it behind an API and stop calling it a migration.

> 🔗 **Go deeper:** [Pattern: Strangler Fig](#dp-strangler-acl/h-pattern-strangler-fig) · [Q34. Running a strangler-style modernisation at enterprise scale](#ea-interview-tier2/h-q34-how-would-you-run-a-strangler-style-modernisation-at-enterprise-scale) · [Composition 2: strangler fig, anti-corruption layer and branch by abstraction](#dp-selection-matrix/h-composition-2-strangler-fig-anti-corruption-layer-branch-by-abstraction)

## Resilience: circuit breaker, bulkhead and retry with jitter (Q236–Q244)

**Resilience** means your system keeps working when a part fails or slows. These cases cover stopping calls, isolating load and retrying safely.

### Q236. Circuit breaker for a slow odds validator

> **Scenario.** A betting company's bet API calls an outside odds checker. The checker slows to 10 s replies for five minutes. Bet p99 rises from 250 ms to 30 s and stays there 20 minutes after it recovers. Where does the circuit breaker go (a switch that stops calls)? What are its limits? What happens to bets while it is open?

> **The idea:** A slow dependency holds resources for every waiting call. A **circuit breaker** stops calling it for a while, so your service can stay healthy.

#### Architectural answer

**1. Root cause / core challenge**

A slow service that you depend on is worse than a dead one. A dead one fails in milliseconds. A slow one holds a thread, a socket and a request place for every call.

By Little's law (a simple queue formula), work in progress equals arrival rate × time per request. As an example, at 400 bets/s:

- Normal work in progress is 400 × 0.25 s = 100 requests.
- At 10 s, it is 4,000.

Then connection pools, queues and the odds checker's own backlog all fill up.

A p99 of exactly 30 s is a clue. (p99 means 99 of 100 requests are faster.) It matches the defaults of .NET's standard resilience handler (10 s timeout per try, three retries, 30 s total timeout).

This suggests that nobody changed the client settings. Every bet waited the full time, and the retries added load on a struggling checker.

Learn's Circuit Breaker pattern warns that long timeouts block threads before a breaker (a switch that stops calls) opens.

The 20 minutes of slowness after recovery is backlog, not the checker. Requests waiting in Kestrel (the web server), the thread pool and the HTTP connection pool are still served in the order they arrived.

Most of those users have already given up. So the API spends 20 minutes doing work that nobody is waiting for.

To prove it:

- Chart requests in progress, the thread-pool queue length (`dotnet-counters`) and the checker's call time on one timeline.
- Count requests where the server took longer than the client's timeout.

**2. Production architectural fix**

1. **Drop the old queue first.** Pass `HttpContext.RequestAborted` down every call, so cancelled requests stop. Put a small queue limit on the incoming concurrency limiter (the limit on requests at once). Extra bets then get a fast 503 instead of waiting.
2. **Timeout before breaker.** Put the timeout per try inside the breaker, so slow calls count as failures. Polly (a .NET retry library) has no separate slow-call measure. A timeout set a little above the checker's normal p99.9 (for example, 800 ms) turns "slow" into a `TimeoutRejectedException`. The HTTP breaker counts that error as a failure.
3. **Put the breaker on the bet API's outgoing client to the checker.** Do not put it at the edge, because only this client knows the checker's health. Set the limits to match your traffic. Polly's defaults are a failure ratio of 0.1, at least 100 calls, a 30 s measuring window and a 5 s break. Make the window shorter, so a five-minute slowdown opens the breaker within seconds.
4. **Do not retry bets here.** Placing a bet is not safe to repeat without an idempotency key, and odds change.
5. **Add a bulkhead** (a limit that keeps one part from using everything). Limit the number of checker calls at once, so the checker can never hold every request thread.
6. **Decide what an open breaker means for a bet.** This is a trading and legal decision, not a coding one:
   - **In-play bets** (during a match): reject with a clear "odds can't be confirmed, please try again" message. Accepting a bet at old in-play odds is the classic way to lose money to clever bettors.
   - **Pre-match bets under a stake limit:** you may accept them as `PendingValidation` and queue them on Service Bus. Check them later, when the breaker closes. Then confirm or cancel, and tell the customer. Ask the compliance team whether your licence allows this.

```csharp
// Shape only — check the current Polly and Microsoft.Extensions.Http.Resilience docs
services.AddHttpClient<OddsValidatorClient>()
  .AddResilienceHandler("odds", static b =>
  {
      b.AddConcurrencyLimiter(permitLimit: 200, queueLimit: 0);     // bulkhead
      b.AddCircuitBreaker(new HttpCircuitBreakerStrategyOptions
      {
          FailureRatio = 0.3,                                      // illustrative
          MinimumThroughput = 40,
          SamplingDuration = TimeSpan.FromSeconds(10),
          BreakDuration = TimeSpan.FromSeconds(15)
      });
      b.AddTimeout(TimeSpan.FromMilliseconds(800));                // inner: slow = failure
  });
```

```mermaid
flowchart LR
  BET["Bet API"] --> BH["Bulkhead<br/>200 concurrent calls"]
  BH --> CB{"Breaker state"}
  CB -->|"closed"| TO["Attempt timeout<br/>800 ms"]
  TO --> VAL["Odds validator"]
  CB -->|"open"| KIND{"Bet type"}
  KIND -->|"in-play"| REJ["Reject fast<br/>clear message"]
  KIND -->|"pre-match, under limit"| PEND["PendingValidation<br/>queued for async check"]
```

7. **Add a guardrail.** Alert when the breaker changes state. Run a load test that adds 10 s of delay to the checker, and check that p99 recovers within one measuring window.

**3. Key trade-offs**

| Choice | Gain | Cost |
|---|---|---|
| Short 800 ms timeout | Threads are freed quickly | Some slow but valid calls fail, so set it from real measurements |
| Reject when open | No risk from old odds | Lost sales during incidents |
| Accept as pending | Keeps pre-match income | A cancel-and-notify process, legal review, annoyed customers |
| Small incoming queue | No 20 minutes of slowness | More visible 503s during traffic peaks |

#### Follow-up question and quick answer

> **Follow-up:** The odds checker company says their p99 is 2 s on match days. Does an 800 ms timeout not break you every Saturday?
>
> **Quick answer:** Then set the timeout from match-day data, per bet type or by changing config while running. Even better, send a second copy of the request (a hedge) to another checker address after the p95 delay. The part you must keep is a timeout inside the breaker, far shorter than 30 s.

> 🔗 **Go deeper:** [Circuit breakers: the fuse box](#services-resilience/h-circuit-breakers-the-fuse-box) · [Timeouts and deadline propagation](#sd-resilience/h-timeouts-and-deadline-propagation) · [Load shedding and admission control](#sd-resilience/h-load-shedding-and-admission-control)

### Q237. Synchronised half-open probes across a fleet

> **Scenario.** A delivery company runs 200 instances, each with its own circuit breaker for a carrier price API. When the API recovers, all breakers test it at once (half-open). This burst knocks it down again, three times in an hour. How do you fix half-open behaviour across many instances?

> **The idea:** Many breakers that saw the same failure open and test again together. Spread their timing, or their test calls arrive as one burst.

#### Architectural answer

**1. Root cause / core challenge**

The 200 breakers work separately, but they still act together. They all saw the same failure, so they opened within the same second. They all have the same fixed `BreakDuration`, so they all became half-open (ready to test) together.

In Polly v8 the change happens only when needed: the first call after the break ends becomes the test call. Polly's diagrams show one test call per breaker, but 200 breakers still means 200 test calls. When those succeed, 200 instances close and send full traffic together, plus any retries their callers had waiting.

At that moment the carrier API is at its weakest. Its caches are empty, and its autoscaler may have removed servers while it had no traffic. A jump from 0% to 100% load knocks it down. Every breaker opens again, and the cycle repeats.

Learn's pattern says half-open lets "a limited number of requests" through, so that a recovering service is not flooded. Here the limit applies per instance, never to the whole group.

To prove it:

- Plot the `OnOpened`, `OnHalfOpened` and `OnClosed` events from Polly's monitoring data for all 200 instances, per second.
- The changes line up in thin vertical lines.
- The carrier's 5xx error rate jumps within a second of each half-open line.

**2. Production architectural fix**

1. **Add jitter (a random amount) to the break time.** Polly's `BreakDurationGenerator` calculates the break while running, and it replaces `BreakDuration`. Return a base time plus a random amount. Then the instances become half-open over tens of seconds, not all at one moment:

```csharp
// Shape only — check the current Polly docs
new HttpCircuitBreakerStrategyOptions
{
    FailureRatio = 0.5, MinimumThroughput = 20,
    SamplingDuration = TimeSpan.FromSeconds(10),
    BreakDurationGenerator = static _ => ValueTask.FromResult(
        TimeSpan.FromSeconds(15 + Random.Shared.NextDouble() * 45)) // 15–60 s, illustrative
};
```

2. **Increase slowly after closing.** Closing should not mean "100% now". Put a rate limiter in front of the breaker. Its allowed rate starts at about 10% of normal when the circuit closes, and rises over one or two minutes. So the carrier warms up gradually. This is the "slow start" idea from load balancers. Polly has no built-in slow start, so write it yourself. Use a token bucket (a counter of allowed calls) and raise its refill rate from the `OnClosed` callback.
3. **Make the decision once, not 200 times.** Use one of two options:
   - **One central exit point.** Send carrier calls through an API Management backend with a circuit-breaker rule plus `limit-concurrency`. Learn notes that gateway instances do not share breaker state, and that after the break time "traffic resumes" with no half-open step. So a few gateway units replace 200 breakers, but you still need the limit on calls at once.
   - **A shared health signal.** One checker, such as a single scheduled job, tests the carrier's health endpoint. It publishes the state (for example, a key in Azure App Configuration). Each instance controls its breaker with Polly's `ManualControl` (isolate or close). Learn's pattern suggests calling a health endpoint instead of testing with real traffic.
4. **Ask the carrier to push back.** If you can influence the carrier, ask it to return `429` or `503` with `Retry-After` while it warms up, and obey it. API Management's breaker rule can use `Retry-After` (`acceptRetryAfter`). If the carrier is another company, write this into the integration contract.
5. **Give a simpler result while open.** Serve saved prices with an "estimated" mark, so an open breaker costs accuracy, not bookings.
6. **Add a guardrail.** Alert when more than a set share of instances change breaker state within the same 5 s. That line is the sign that the instances are acting together.

**3. Key trade-offs**

- **Jitter** is one line of code, but it makes the average outage longer by half of the random range. Keep the range within what the business accepts for saved prices.
- **Slow start** protects the carrier, but some requests are refused or served from cache while it runs.
- **A central gateway** gives fewer, less detailed breakers and one place to limit calls at once. It adds an extra step, a cost and a shared point of failure.
- **A shared health signal** gives the best group behaviour, but the checker becomes something you depend on. If it dies, instances go back to their own breaker, never to "always closed".

#### Follow-up question and quick answer

> **Follow-up:** Why not let each instance's half-open state allow 1% of its traffic, instead of one test call?
>
> **Quick answer:** Because 1% on 200 instances is still 200 steps of 1% at the same moment, lined up by the same break timer. Spreading the moment matters more than making the step smaller. Add jitter to the break, then increase the rate slowly. A percentage test helps only once the tests no longer all fire in the same second.

> 🔗 **Go deeper:** [Q30. How do you tune a circuit breaker?](#services-interview-senior/h-q30-how-do-you-tune-a-circuit-breaker) · [Load shedding and admission control](#sd-resilience/h-load-shedding-and-admission-control) · [Q194. Cold gateway cache floods a fragile fare engine](#sa-m04/h-q194-cold-gateway-cache-floods-a-fragile-fare-engine)

### Q238. Fail-open authorisation fallback exposes bookings

> **Scenario.** A hospital appointment portal answers "allow" when the circuit breaker on its access check service opens. So during a 12-minute outage, any signed-in user could see any booking. How should fallbacks differ for security services, and what should the portal have done instead?

> **The idea:** A **fallback** is what you do when a dependency fails. For a suggestion, show nothing. For a permission check, deny.

#### Architectural answer

**1. Root cause / core challenge**

The team used an availability pattern without first asking what kind of service it was. A fallback (backup action) should answer "what is the safest useful thing to do without this?" For a suggestions service, the answer is "show nothing".

For a permission check service, it is "deny". "Allow" turned a 12-minute outage into a 12-minute data leak.

This is "broken object-level authorisation" (people can see records that are not theirs) from the OWASP API Top 10, caused by configuration. It usually comes from a general wrapper (`catch → return true`). Or it comes from a shared fallback rule, copied from a client unrelated to security.

There is a second fault underneath. A simple rule ("patients see their own bookings") needed a network call at all. The ownership check needs only the user ID in the token and the booking's owner column, and the booking service already has both.

To prove how much was exposed, join access logs to ownership for the outage period:

```kusto
// Shape only — table and column names depend on your logging
AppRequests
| where TimeGenerated between (datetime(2026-11-30 09:14) .. datetime(2026-11-30 09:26))
| where Name has "GET /bookings/"
| extend bookingId = tostring(Properties.bookingId), caller = tostring(Properties.userId)
| join kind=inner (BookingOwners) on bookingId
| where caller != ownerId and not(isStaff)
| summarize records = dcount(bookingId), users = dcount(caller)
```

**2. Production architectural fix**

1. **Fail closed now** (deny when unsure). Change the fallback to deny. Return `503` with a simple page ("We can't show bookings right now. Your appointments are unchanged"), not `403`, so users do not think they have lost access. Alert every time a permission check breaker opens.
2. **Run the data breach process at the same time.** Health appointment data is probably special-category (very sensitive) personal data.
   - Use the query above to list the affected records and the users who saw them.
   - Involve the data protection officer (DPO). Under UK GDPR, report a breach that is likely to put people at risk to the ICO (UK data regulator). Do this within 72 hours of becoming aware, where possible. If the risk is high, the people must be told without undue delay.
   - Record the breach in all cases, with your reasons. Confirm the duties in your country with the legal team.
3. **Move simple rules inside the app.** Ownership ("subject = booking.patientId") and role checks from token claims run inside the app, with no other service needed. The remote service handles only the hard cases, such as family carers, clinicians linked through patient care, and emergency (break-glass) access.
4. **Run the rule engine locally.** Run it as a library or sidecar (helper container) that checks against a signed set of rules copied from the central service. Then a central outage stops rule updates. It does not stop decisions.
5. **Cache decisions carefully.**
   - Cache only *allow* decisions already given for one exact (user, record, action, rule version) set.
   - Keep them for a short time (for example, 5 minutes, illustrative).
   - Use them while the service is down.
   - Never invent a new allow. Remove entries when access is withdrawn, if you get those events.
6. **Make the permission service itself highly available.** Use copies across data centres (zone-redundant) and a rule store built for fast reads. Set an availability target stricter than any of its callers.
7. **Add guardrails.**
   - A chaos test (break it on purpose), for example with Azure Chaos Studio or a fake failure in staging. It stops the permission service and checks that other users' bookings return `503`, never `200`.
   - A code review rule or code checker that flags any fallback that returns "allow".

```csharp
// Shape only: the fallback can narrow access, never widen it
FallbackAction = args => Outcome.FromResultAsValueTask(
    decisionCache.TryGetAllow(user, bookingId, "read", policyVersion)
        ?? AuthzDecision.Deny("authz-unavailable"))
```

**3. Key trade-offs**

| Option | Availability | Risk |
|---|---|---|
| Fail closed (deny) | Lowest: booking pages stop | Nothing worse than annoyance |
| Local claim and ownership checks | High for common cases | Rules live in two places, so test them together |
| Local engine with copied rules | High | Rules can be as old as the copy delay |
| Cached earlier allows | Medium | A removed permission still works until the cache entry expires |
| Fail open | Highest | A breach you must report. Never acceptable |

#### Follow-up question and quick answer

> **Follow-up:** Doctors in the emergency department say "deny" puts patients in danger. Do you make an exception?
>
> **Quick answer:** Yes, but as break-glass (emergency access), not fail-open: a clear action with its own sign-in, only for the clinician role. It is recorded with a reason, reported to the privacy team and reviewed afterwards, and it works locally without the permission service. So access stays possible, and every access is linked to a person.

> 🔗 **Go deeper:** [Mitigation T25: fail closed on the risk check](#sec-threat-modeling/h-mitigation-t25-fail-closed-on-the-risk-check) · [4. A resource-based authorisation handler (the PDP)](#sec-entra-authz/h-4-a-resource-based-authorisation-handler-the-pdp) · [Q198. Token introspection on every call inflates p99](#sa-m04/h-q198-token-introspection-on-every-call-inflates-p99)

### Q239. Retry amplification across five layers

> **Scenario.** A payment gateway's 40-second Azure SQL Database failover became a 14-minute outage. The mobile app, APIM, BFF, service and data client each retried three times. So 2,000 RPS became hundreds of thousands of tries. Where should retries happen, and how do retry budgets (a retry limit) fix this?

> **The idea:** Retries at each layer multiply each other. Retry in one place, and limit how many extra calls are allowed.

#### Architectural answer

**1. Root cause / core challenge**

Retries multiply from layer to layer. Suppose each of 5 layers makes 1 try plus 3 retries. Then one tap can become 4^5 = 1,024 tries at the database.

If "three times" means three tries in total, it is 3^5 = 243. Learn's guidance on temporary faults gives the two-layer version: three retries on both calls "adds up to nine".

Most of that work is wasted. An upper layer's timeout is shorter than the retry series below it. So it sends a new request while lower layers are still retrying the old one.

When the 40 s failover ends, the database does not meet 2,000 RPS (requests per second). It meets a wall of new connections and repeated work. It slows down, timeouts fire again, and the storm keeps itself going for 14 minutes.

There is also a hidden sixth layer. `SqlConnection` has its own connection retry (`ConnectRetryCount`, default 1). Learn warns that adding application retries on top multiplies again, for example 4 × 3 = 12.

To prove it, count SQL calls per user action (numbers illustrative):

```kusto
AppDependencies
| where TimeGenerated between (datetime(2026-11-12 14:02) .. 20m) and DependencyType == "SQL"
| summarize sqlCalls = count() by OperationId
| summarize p50 = percentile(sqlCalls, 50), p99 = percentile(sqlCalls, 99), maxCalls = max(sqlCalls)
```

A normal request makes 1–3 calls. During the storm, p99 is in the dozens or hundreds.

**2. Production architectural fix**

1. **Retry at only one layer for each type of link.** For a database failover, that layer is the data client. It is closest to the fault and knows which errors are temporary.
   - Learn's Azure SQL guidance is to wait 5 s before the first retry. Make each wait longer (exponential), to at most 60 s. Open a new connection before retrying a command.
   - Use SqlClient's configurable retry logic (off by default, and the built-in options add jitter) or the EF Core execution strategy. Choose one, not both.
2. **Everyone else fails fast.**
   - APIM (API Management): no `retry` rule on payment operations, which are POSTs.
   - BFF and service: no retries. They pass the error and the deadline up.
3. **Allow the mobile app at most one retry with jitter.** It must use the same idempotency key and obey `Retry-After`. That one retry covers the user's network, which no server layer can see.
4. **Pass a deadline along.** The first layer adds a header such as `x-deadline` (for example, now + 20 s, illustrative). Each layer subtracts the time it used. The data client stops retrying when the time left is too short for another try. So work for abandoned requests stops instead of piling up.
5. **Add retry budgets** (a limit on total retries).
   - Learn recommends a limit for the whole process, on top of per-request limits. Its example is "no more than 60 retries per minute" to one service.
   - A ratio version grows with traffic: each success earns 0.1 retry token, and each retry spends 1. Then retries can never be more than about 10% of load (illustrative).
   - When the budget is empty, fail at once.
   - Polly has no built-in budget, so add it in the retry's `ShouldHandle`, using a shared counter.
6. **Make retries safe.** Use idempotency keys on the payment command, so a retry that still happens cannot charge twice.
7. **Add guardrails.** Practise a failover under load in staging, and alert on the ratio of retries to requests for each service.

```mermaid
flowchart TD
  APP["Mobile app<br/>1 jittered retry, same idempotency key"] --> APIM["API Management<br/>no retry on payments"]
  APIM --> BFF["BFF<br/>no retry, forwards deadline"]
  BFF --> SVC["Payments service<br/>no retry, fails fast"]
  SVC --> DC["Data client<br/>retries from 5 s, within deadline and budget"]
  DC --> SQL["Azure SQL Database"]
```

**3. Key trade-offs**

| Choice | Gain | Cost |
|---|---|---|
| Retry only at the data client | Limited load, at worst about 4 tries per request | Upper layers see more raw errors |
| Passing the deadline | No wasted work | Every step must read and pass on the header |
| Retry budget | The storm has a limit, even if the design has mistakes | During big incidents, some requests that could be retried fail at once |
| Learn's 5 s first wait | Gives the database time to recover | Adds delay, so the user's deadline must allow it |

#### Follow-up question and quick answer

> **Follow-up:** If the data client retries for up to 20 s, will APIM's backend timeout not cut it off anyway?
>
> **Quick answer:** It will, if the timeouts are not in the right order. Timeouts must get shorter as you go inwards. APIM's is longer than the BFF's, and the BFF's is longer than the service's. The data client's retry time fits inside them all. The deadline header makes that order clear for each request, instead of relying on five teams' config files to agree.

> 🔗 **Go deeper:** [Retry budgets: the multiplication nobody does](#messaging-failures/h-retry-budgets-the-multiplication-nobody-does) · [Q49. Design the resilience pipeline for checkout's call to ShipWise, with a retry budget across every layer.](#dp-interview-principal/h-q49-design-the-resilience-pipeline-for-checkout-s-call-to-shipwise-with-a-retry-budget-across-every-layer) · [Q215. Idempotency keys for a timed-out debit](#sa-m05/h-q215-idempotency-keys-for-a-timed-out-debit)

### Q240. Jittered reconnects for 50,000 IoT gateways

> **Scenario.** After a 2-minute network problem in a region, 50,000 factory IoT gateways reconnect with a fixed 5-second retry. The intake service gets a spike every 5 seconds for 25 minutes. Why does exponential backoff (waiting longer each time) alone not fix this? Which jitter (random delay) method do you choose, and why?

> **The idea:** Clients that fail together retry together. Waiting longer spaces the waves apart; random **jitter** spreads each wave out.

#### Architectural answer

**1. Root cause / core challenge**

The network problem ended for every gateway at the same moment. So every retry timer started together. A fixed 5 s wait keeps them in step for ever: 50,000 connection tries arrive in the same second, then nothing for 4 s.

IoT Hub limits the *rate* of new device connections, not only the total. For Free, B1 and S1 hubs, the limit is the higher of 100/s or 12/s per unit. Learn's own example says 100,000 devices on one S1 unit need at least about 16 minutes.

On a one-unit S1 hub, 50,000 devices need at least 50,000 ÷ 100 = 500 s, even if they arrive perfectly evenly.

Above the limit, IoT Hub first makes requests wait ("traffic shaping"), then rejects them with `429 ThrottlingException`. Rejected gateways try again on the next tick, still all together. Each tick wastes most of its tries, and the crowd drains slowly over 25 minutes.

Exponential backoff alone does not fix this. The plan t₀+1, +2, +4, +8 s is fixed. So identical devices that failed together retry together. The spikes come less often, but each spike is still every device. Only randomness separates them.

Reconnecting also sends each gateway's stored sensor data at once. So the intake service gets a second wave.

To prove it, look at the IoT Hub **Connected devices** and **Successful connects** metrics, plus the throttling-errors metric. They show a saw-tooth pattern that repeats every 5 s.

**2. Production architectural fix**

1. **Choose full jitter with a maximum wait for all devices.** The well-known study is the AWS Architecture Blog's "Exponential Backoff and Jitter" (2015). It compares three methods:
   - **Full jitter:** sleep = random(0, min(cap, base × 2ⁿ)).
   - **Equal jitter:** keep half of the backoff and make the other half random. The post calls it "the loser", because it does more work and takes longer.
   - **Decorrelated jitter:** sleep = min(cap, random(base, previous × 3)). It finishes a little faster than full jitter but makes more calls.

   For many devices against a strict connection-rate limit, full jitter spreads load most evenly and needs no stored state. Polly's exponential jitter uses a form of decorrelated jitter, which is fine for server-side clients.
2. **Match the spread to the limit.** Choose a maximum wait that gives a time window W of at least number of devices ÷ allowed rate. As an example: 50,000 ÷ 100/s = 500 s, so a maximum of about 8–10 minutes. Or add units for a while to raise the rate.
3. **Add jitter to the first try too.** When a device notices the drop, it waits random(0, a few seconds) before the first try. This is because the network problem made every gateway start at the same time.
4. **Use the SDK's retry policy, not your own loop.**
   - Learn says the IoT Hub device SDKs use exponential backoff with jitter by default.
   - The Python SDK is different: by default it retries dropped connections every 10 s, with no change.
   - Check the device software for both cases.
   - Reconnect to the hub. Do not register again through DPS (Device Provisioning Service), which has its own limits and a cost per registration.
5. **Limit the speed of sending stored data on the device.** Use a token bucket (a counter of allowed sends) for stored sensor data. Send the newest or alarm data first.
6. **Add protection on the server side.** IoT Hub already limits the rate. For any intake service that you run yourself, limit what it accepts, and return `Retry-After` that devices obey.

```csharp
// Full jitter with a cap (values illustrative)
static TimeSpan NextDelay(int attempt, TimeSpan baseDelay, TimeSpan cap)
{
    double ceilingMs = Math.Min(cap.TotalMilliseconds,
        baseDelay.TotalMilliseconds * Math.Pow(2, Math.Min(attempt, 20)));
    return TimeSpan.FromMilliseconds(Random.Shared.NextDouble() * ceilingMs);
}
// e.g. NextDelay(n, TimeSpan.FromSeconds(2), TimeSpan.FromMinutes(10))
```

7. **Add a guardrail.** Run a planned disconnect test with a few thousand fake devices, and alert on saw-tooth reconnect patterns.

**3. Key trade-offs**

- **Full jitter** is the smoothest and stores no state. But some devices wait almost the maximum, so the slowest one reconnects much later than the average.
- **Decorrelated jitter** is faster on average but makes more tries in total. Choose it when finishing time matters more than hub load.
- **A larger maximum wait** is kinder to the hub but means longer gaps in data. Agree the longest acceptable gap with the operations team.
- **Temporary extra units** buy more speed quickly, but cost money for every hour you keep them.

#### Follow-up question and quick answer

> **Follow-up:** Factory managers want alarm data from critical production lines first. Does random jitter break that?
>
> **Quick answer:** Set priority on purpose; do not leave it to chance. Critical gateways get a shorter jitter window or a separate hub. If a separate hub is not worth it, give them their own share of the connection rate. Every device sends alarm messages before old data: jitter spreads the crowd, and priority decides who goes first.

> 🔗 **Go deeper:** [Retries done right: backoff, jitter and budgets](#sd-resilience/h-retries-done-right-backoff-jitter-and-budgets) · [Deep dive 6: the thundering herd at 18:00:00](#sd-case-flash-sale/h-deep-dive-6-the-thundering-herd-at-18-00-00) · [Q195. Top-of-minute bursts under a per-minute limit](#sa-m04/h-q195-top-of-minute-bursts-under-a-per-minute-limit)

### Q241. Bulkheads between PDF exports and dashboards

> **Scenario.** A software reporting service shares one HTTP connection pool and one worker pool between slow PDF export and its fast dashboard API. At month end, exports pile up and dashboards time out for every customer. How do you use bulkheads (separate pools, queues or deployments), and how do you size them?

> **The idea:** A **bulkhead** gives each kind of work its own limited resources. Then slow exports can't take every slot from fast requests.

#### Architectural answer

**1. Root cause / core challenge**

Two kinds of work, with very different speeds, share **one set of slots** (places for running work). One is about a hundred times slower than the other or more. Little's law (a simple queue formula) says work in progress equals arrival rate × time in the system.

A PDF call that takes 40 seconds holds its slot 400 times longer than a 100 ms dashboard query. So a small month-end rush of exports fills every slot, and the dashboards wait behind it.

The slots hide in three places:

- **The HTTP pipeline.** Both services may sit behind one named client with `AddStandardResilienceHandler()`. Then they share its first stage, a concurrency limiter that allows 1,000 calls at once by default, with a queue of 0. Slow export calls hold these places, and dashboard calls are rejected. If both go through one internal host, they also share that host's connection pool.
- **The worker pool.** One `BackgroundService` with a fixed limit, or one queue, serves both exports and dashboard calculations in advance.
- **The thread pool,** if any export code blocks while waiting for async code.

To prove it, plot:

- requests in progress for each service;
- `RateLimiterRejectedException` counts;
- busy worker slots by job type;
- the thread-pool queue length from `dotnet-counters`.

All of them should rise with the export backlog, and dashboard time should follow.

**2. Production architectural fix**

1. **Stop the damage.** Limit exports running at once to a small number now. Return 202 (accepted, will finish later) for new exports instead of creating them during the request.
2. **Separate the HTTP bulkheads** (separate limits, so one part cannot use everything). Use one named client per service, each with its own handler, connection limit and concurrency limiter. Shape only — check the current docs:

```csharp
services.AddHttpClient("dashboard-data")
    .ConfigurePrimaryHttpMessageHandler(() => new SocketsHttpHandler { MaxConnectionsPerServer = 200 })
    .AddStandardResilienceHandler();

services.AddHttpClient("pdf-renderer")
    .ConfigurePrimaryHttpMessageHandler(() => new SocketsHttpHandler { MaxConnectionsPerServer = 16 })
    .AddResilienceHandler("pdf", b => b
        .AddConcurrencyLimiter(16, 0)          // reject, don't queue in memory
        .AddTimeout(TimeSpan.FromSeconds(90)));
```

3. **Move exports out of the request.** Use Asynchronous Request-Reply. The API accepts the export, puts it on a Service Bus queue and returns a status URL. An Azure Container Apps **event-driven job** with a KEDA queue scale rule (scale by queue length) processes the exports. Its `maxExecutions` is the export limit, and the separate compute fails separately. A container app that runs all the time with a queue scale rule also works.
4. **Set the size of each bulkhead with Little's law.** Illustrative numbers:
   - **Dashboards:**
     - 600 RPS × 0.25 s p99 = 150 in progress.
     - Add spare room and set 200.
   - **Exports:**
     - The month-end peak is 1,800 an hour, or 0.5 per second.
     - 0.5 × 40 s = 20 in progress needed.
     - A load test shows the PDF creator slows down above 16 at once, so limit it to 16.
     - Throughput is then 16 / 40 = 0.4 per second.
     - So the backlog grows by 0.1 per second, or 360 an hour.

     That is acceptable for a background job if you show users an expected finish time.
5. **Share exports fairly between customers (tenants).** Before adding to the queue, limit each tenant to, say, 5 running (illustrative). A dispatcher takes one from each tenant in turn. Then one tenant's 3,000 statements cannot delay everyone else's single report.
6. **Add guardrails.**
   - Alert on the age of the oldest export in the queue and on dashboard p99.
   - Track limiter rejections for each client.
   - Before each month end, replay a month-end load in Azure Load Testing.

```mermaid
flowchart LR
  U["Tenant users"] --> D["Dashboard API"]
  U --> E["Export API<br/>returns 202 and status URL"]
  D --> C1["dashboard-data client<br/>200 slots"]
  C1 --> SQL["Azure SQL Database"]
  E --> SB["Service Bus<br/>exports queue"]
  SB --> J["Azure Container Apps<br/>export job, max 16"]
  J --> P["PDF renderer"]
```

**3. Key trade-offs**

- **More parts.** You now run a queue, a job, a status endpoint and file storage. In return, a slow PDF creator can only hurt exports.
- **Strict limits reject work.** A full dashboard bulkhead fails fast instead of queuing. That is the aim, but clients need a clear 503 and `Retry-After`.
- **Fixed sizes become wrong over time.** Check the numbers again when delay or traffic changes. Take them from measured p99, not guesses.
- **Separate deployments** also separate CPU and memory, not only slots. Pools inside one process are cheaper, but share what happens to the process.

#### Follow-up question and quick answer

> **Follow-up:** Why not just autoscale the shared pool at month end?
>
> **Quick answer:** Autoscale takes minutes to react, and it adds export work along with everything else, against a PDF creator that is already full. Bulkheads decide who can use the capacity, and autoscale decides how much there is. Use autoscale inside each bulkhead, not instead of them.

> 🔗 **Go deeper:** [Pattern: Bulkhead](#dp-resilience/h-pattern-bulkhead) · [Bulkheads: isolate the blast radius](#sd-resilience/h-bulkheads-isolate-the-blast-radius) · [Backpressure](#sd-resilience/h-backpressure)

### Q242. One tenant's import starves 2,000 small tenants

> **Scenario.** On a shared analytics platform, one customer's import job at 400 RPS uses up the workers needed by 2,000 small customers. The largest customer threatens to leave over missed speed promises (SLAs). Do you separate per customer, per price tier, or move to cells (separate copies)? What does each cost?

> **The idea:** With one shared queue, whoever sends the most takes the capacity. This is the **noisy neighbour** problem, solved by limits or separation.

#### Architectural answer

**1. Root cause / core challenge**

This is Learn's Noisy Neighbor antipattern (one customer's load hurts others). The shared worker pool is **first come, first served**. So speed goes to whoever sends the most.

An import at 400 RPS fills the queue faster than workers empty it, and every small customer's request waits behind it. Nothing separates *interactive* work (a person waiting) from *bulk* work (large imports). And nothing limits one customer's share.

Learn says the fix is resource control: quotas, throttling and placement, not only more capacity.

The speed promise (SLA) risk goes both ways. The largest customer is also hurt, because its own screen queries wait behind its own import.

To prove it, record the customer (tenant) ID on every unit of work. Chart worker-seconds (time workers spend) per tenant, and queue waiting time per tenant. Shape only:

```kusto
requests
| where timestamp > ago(1h)
| summarize workerSec = sum(duration) / 1000, p95Ms = percentile(duration, 95)
    by tenant = tostring(customDimensions.TenantId), lane = tostring(customDimensions.Lane)
| top 20 by workerSec
```

The cause is confirmed if one tenant uses most of the worker-seconds while the small tenants' p95 time rises.

**2. Production architectural fix**

Do this in stages, cheapest first.

1. **This week: limits per customer and two lanes.**
   - Send imports to a **bulk lane** with its own queue and worker limit, separate from the **interactive lane**.
   - Limit any one customer's share of the bulk lane, for example 25% of bulk workers (illustrative). Extra work waits in that customer's own queue, not in the shared one.
   - Limit requests per customer at the edge. Use API Management `rate-limit-by-key` on the tenant claim (choosing the key is covered in [Q197](#sa-m04/h-q197-rate-limit-keys-behind-cgnat-and-rotating-proxies)), or ASP.NET Core's partitioned rate limiter.
   - Hand out work with weighted fair queuing (take from each customer's queue in turn). Then all 2,000 small customers get a turn.
2. **Next: a pool per price tier.** Give large business customers a pool with reserved capacity, and put standard customers together in one pool. That is a few bulkheads instead of 2,000, and it matches your pricing.
3. **For the largest customer: its own capacity.** Put its bulk and interactive work on its own worker pool, or its own stamp (a full separate copy of the system). Charge for it. Learn suggests letting customers buy reserved capacity. This is the [Q1](#sa-m01/h-q1-fourteen-apps-on-one-plan-with-a-noisy-neighbour) lesson at customer level.
4. **Later, if size or risk demands it: cells.** With the Deployment Stamps pattern, each stamp serves a group of customers and fails on its own. A routing layer, such as API Management with a customer-to-stamp list in Azure Cosmos DB, sends each request to its stamp. Learn advises at least two stamps from the start.
5. **Add guardrails.**
   - Publish speed targets (SLOs) per customer.
   - Alert when any customer uses more than X% of a lane (you choose X).
   - Show the usage dashboard per customer to account managers too.

**3. Key trade-offs**

| Option | Cost | Work to run it | How far a failure spreads |
|---|---|---|---|
| Limits per customer and fair queuing | Lowest: software only | Low to medium: tune limits, run a fair dispatcher | Still shared: an infrastructure fault hits everyone |
| Pool per price tier | Some unused reserved capacity | Medium: a few pools to size | One tier |
| Own capacity for one customer | Highest per customer, but the price can cover it | Medium: a special case to deploy and watch | That customer is separated both ways |
| Cells or stamps | Large: Learn says multiple copies "substantially" increase cost | High: routing, moving customers, reports across stamps, differences between copies | Smallest: one stamp |

Choose cells when one region or database cannot hold the platform. Also choose them when the law requires separation, or one bad release must not reach every customer. Do not choose them to fix a queuing rule.

#### Follow-up question and quick answer

> **Follow-up:** The largest customer wants a delay guarantee in the contract. What do you sell them?
>
> **Quick answer:** Their own paid capacity, either a reserved pool or their own stamp, with a speed target measured from their own data. On a shared pool you can promise a fair share, not a delay, because the result depends on how everyone else behaves.

> 🔗 **Go deeper:** [Pattern: Deployment Stamps](#dp-geode-stamps/h-pattern-deployment-stamps) · [Q52. Tenant isolation and noisy-neighbour protection](#dp-interview-principal/h-q52-trisha-s-promotion-slows-down-every-other-buyer-design-tenant-isolation-and-noisy-neighbour-protection) · [What to limit by](#sd-resilience/h-what-to-limit-by)

### Q243. Per-attempt timeouts that duplicate transfer POSTs

> **Scenario.** A bank's .NET services use the standard HTTP resilience handler with default settings. A core banking "transfer" endpoint that must not run twice gets repeated POSTs. This happens when the per-try timeout fires before the reply arrives. How do timeouts and retries affect each other here? How do you set them per operation?

> **The idea:** If a write times out, it may still have succeeded. Retrying it can do it twice, so retry settings must differ for each operation.

#### Architectural answer

**1. Root cause / core challenge**

The default settings were made for reading data. Learn lists the steps of the standard handler's pipeline, from outside to inside:

| Stage | Default |
|---|---|
| Rate limiter | 1,000 permits, queue 0 |
| Total timeout | 30 s |
| Retry | 3 retries, exponential backoff, jitter, 2 s base delay |
| Circuit breaker | 10% failure ratio, minimum throughput 100, 30 s sampling, 5 s break |
| Attempt timeout | 10 s |

The retry and the circuit breaker act on 5xx, 408, 429, `HttpRequestException` and Polly's `TimeoutRejectedException`. Learn says clearly that by default the handler retries **all HTTP methods**.

The hidden problem works like this:

1. A transfer takes 12 seconds on a busy core banking server.
2. At 10 seconds, the per-try timeout stops the *client's* waiting. The server never hears about this and saves the transfer.
3. The timeout appears as `TimeoutRejectedException`, and the retry step treats it as a temporary error.
4. About 2 seconds later, a second `POST` arrives with no idempotency key.

Within the 30-second total limit, two or three tries fit. A timeout means **the result is unknown**. Retrying a request that is not idempotent, when the result is unknown, creates duplicates.

To prove it:

- Pair duplicate transfers by payer, payee and amount. They should be about 12 seconds apart.
- Match this with client logs that show a retry after a timeout, and server times above 10 seconds on the first call.

**2. Production architectural fix**

1. **Stop duplicates today.** On the transfer client, turn off retries for unsafe methods (methods that change data). Learn's `DisableForUnsafeHttpMethods()` turns them off for `POST`, `PATCH`, `PUT`, `DELETE` and `CONNECT`. Find and reverse the duplicates that already exist.
2. **Set rules per operation, not per app.** If `ConfigureHttpClientDefaults` adds the standard handler everywhere, call `RemoveAllResilienceHandlers()` on the command client and add its own:

```csharp
services.AddHttpClient("core-banking-queries")
    .AddStandardResilienceHandler();                  // GETs: defaults are fine

services.AddHttpClient("core-banking-commands")
    .AddStandardResilienceHandler(o =>
    {
        o.Retry.DisableForUnsafeHttpMethods();         // never replay a POST blindly
        o.AttemptTimeout.Timeout = TimeSpan.FromSeconds(25);       // above server p99.9
        o.TotalRequestTimeout.Timeout = TimeSpan.FromSeconds(30);  // must be >= attempt
        o.CircuitBreaker.SamplingDuration = TimeSpan.FromSeconds(60); // must be >= 2x attempt
    });
```

   The library rejects a total timeout that is shorter than the per-try timeout. It also rejects a breaker measuring window shorter than twice the per-try timeout.

3. **Make the transfer idempotent.** Create one key per business transfer, send it as `Idempotency-Key`, and store it in the same transaction as the ledger entry ([Q215](#sa-m05/h-q215-idempotency-keys-for-a-timed-out-debit)). Only then can you turn on a small retry for this route again. A repeat then returns the saved result instead of moving money twice.
4. **Treat a timeout as "unknown", not "failed".** Show the customer "pending". Call `GET /transfers/{key}` to find the result, and let the checking job settle anything still unknown ([Q202](#sa-m05/h-q202-crash-safe-payout-steps-and-idempotent-transfers)).
5. **Set timeouts from the server's slowest times.** Set the per-try timeout above the core server's p99.9 (999 of 1,000 are faster). Every caller further up must wait longer than *this* client's total.
6. **Add guardrails.**
   - A `DelegatingHandler` (request filter) on the command client rejects any unsafe request without an `Idempotency-Key`.
   - An architecture test fails the build if a client used for unsafe methods has retries turned on.
   - Dashboards show retry counts by HTTP method.

**3. Key trade-offs**

- **No retries on commands** means users see "pending" more often during short faults. The idempotency key removes that cost later.
- **Longer per-try timeouts** hold connections and threads longer, so put commands in their own bulkhead.
- **Several named clients** mean more configuration. That is the price of not having one setting that is wrong for half your calls.
- If the core system cannot store idempotency keys, put a front layer before it that can.

#### Follow-up question and quick answer

> **Follow-up:** Why not just raise the per-try timeout to 60 seconds and keep the retries?
>
> **Quick answer:** That only makes the gap smaller. A connection reset after the save, or a 502 from a proxy, still causes a retry of a request that succeeded. Only an idempotency key makes the second try safe.

> 🔗 **Go deeper:** [Polly v8 resilience with Microsoft.Extensions.Http.Resilience](#services-resilience/h-step-5-polly-v8-resilience-with-microsoft-extensions-http-resilience) · [The order inside one pipeline: Polly's rule](#dp-resilience/h-the-order-inside-one-pipeline-polly-s-rule) · [How an idempotency key works](#services-resilience/h-how-an-idempotency-key-works)

### Q244. Auditing a resilience estate after an IdP blip

> **Scenario.** A telecom's customer care platform has retries, timeouts, breakers and bulkheads in every service. Yet a 2-minute sign-in service problem caused a 45-minute outage. A review finds callers time out before the services they call, and breakers are set per host, not per operation. Explain how you check and fix all these settings.

> **The idea:** Each service can be well protected while the system isn't. Timeouts, retries and breakers must be designed together along the call path.

#### Architectural answer

**1. Root cause / core challenge**

Each service protects itself well, but the **whole system** does not, because nobody designed the rules together. Four effects turned 2 minutes into 45:

- **Timeouts in the wrong order.** A caller with a 5-second timeout calls a service whose own limit is 3 × 4 s plus waits. The caller gives up and retries while the service is still working. So every layer multiplies the load it receives.
- **Breakers that are too wide.** A breaker set per host opens for *every* operation on that host. One failing route that needs sign-in shuts down 40 healthy routes.
- **The sign-in service on the main path.** The short problem should only have stopped the creation of new tokens. Instead it stopped request handling. This means some services check tokens with the sign-in service, or fetch its signing keys, on every request (the [Q198](#sa-m04/h-q198-token-introspection-on-every-call-inflates-p99) bad practice).
- **Everyone recovering at once.** When the sign-in service (IdP) came back, every instance refreshed tokens and retried together. They were throttled, and the outage lasted longer.

To prove it:

- In Application Insights end-to-end traces, look for a caller's call that ends before the called service's work ends.
- Chart breaker state changes by key. You should see breakers opening for a whole host.
- Count calls per minute to the sign-in service's token and key endpoints during the incident.

**2. Production architectural fix**

1. **Draw the map of calls.** Build it from OpenTelemetry traces or Application Map. For every link between services, record the timeout, retry count, breaker key and bulkhead. This table is the audit.
2. **Fix the time limits.** A called service's *total* time, including retries, must fit inside the caller's timeout for *one try*. Even better, pass a deadline: send the time left in a header or as a gRPC deadline, and each step stops when it runs out.
3. **Retry at one layer only.** Retry next to the failing service only. Every layer above fails fast, with a retry budget (a limit on total retries).
4. **Set breakers per service and operation.** Give each type of downstream operation its own named client and pipeline. Then `GET /balance` and `POST /sim-swap` do not share one breaker.
5. **Take the sign-in service off the main path.**
   - **Check JWTs (tokens) locally.** `Microsoft.IdentityModel`'s `ConfigurationManager` refreshes signing keys every 12 hours by default. It limits extra refreshes to one every 5 minutes. It also keeps the last good configuration (`UseLastKnownGoodConfiguration` is true by default). Use one shared instance per sign-in authority, never one per request.
   - **Reuse the tokens you get.** MSAL (the Microsoft sign-in library) caches them, and app-to-app sign-in uses an app token cache. Use the Microsoft.Identity.Web distributed cache across instances. Managed identities refresh before the token expires.
   - **Use the backup system where it applies.** The sign-in service may be Microsoft Entra ID. Its backup authentication system covers managed identities, but **not** ordinary service principals (app identities).
   - **Slow down politely.** On 429 or 5xx, obey `Retry-After`. Learn's guidance for background apps says to wait at least 5 seconds before the first retry if there is no header.
6. **Prove it with chaos tests** (break it on purpose). In Azure Chaos Studio, run a DNS-outage or network Scenario on the path to the sign-in service, before production. Watch the recovery as well as the outage.
7. **Set a standard.** Publish one shared resilience package with `ConfigureHttpClientDefaults` and named profiles (query, command, bulk). Add a check in the build pipeline that compares each caller's timeout with the called service's published time limit.

**3. Key trade-offs**

- **Passing deadlines** needs every step to take part. For outside companies' services, use a fixed timeout below the time left.
- **More detailed breakers** need more pipelines, and create many more separate measurement series.
- **Local token checks** mean that removing access waits until the token expires. To avoid that, add continuous access evaluation, or short token lifetimes for high-risk actions.
- **Planned failure days** cost engineering time every quarter. They are the only proof that a design which looks right on paper really works.

#### Follow-up question and quick answer

> **Follow-up:** Half the system works asynchronously through Service Bus. How does a deadline work there?
>
> **Quick answer:** The deadline becomes part of the message. Set the message time-to-live, or an `expiresAt` field, from the caller's time left. Consumers drop expired work instead of doing it late. Old work done after the user has left is only extra load during recovery.

> 🔗 **Go deeper:** [Timeouts and deadline propagation](#sd-resilience/h-timeouts-and-deadline-propagation) · [JWKS: where the public keys live, and how they rotate](#sec-tokens/h-jwks-where-the-public-keys-live-and-how-they-rotate) · [Proving it: metrics, Azure Load Testing and Chaos Studio](#dp-resilience/h-proving-it-metrics-azure-load-testing-and-chaos-studio)

## Consensus, leader election, clocks and ordering (Q245–Q250)

**Consensus** means several servers agree on one answer. These cases cover leaders, locks, clocks and the order of events.

### Q245. Fencing tokens for a paused settlement leader

> **Scenario.** An energy trading company's payment scheduler picks its leader by holding a lock on a storage file (blob lease). After a 45-second memory clean-up pause, the old leader wakes and sends payment instructions that the new leader already sent. What is missing, and how do fencing tokens (rising lock numbers) fix it?

> **The idea:** A paused leader doesn't know its lock expired. A **fencing token**, a number that always rises, lets the target reject the old leader.

#### Architectural answer

**1. Root cause / core challenge**

A lease (timed lock) excludes others only **as the lock service sees it**, not as the paused process sees it. A blob lease lasts 15 to 60 seconds, or has no end. A 45-second full pause (all threads stopped) is longer than a short lease. So:

- Storage ends the lease.
- A second instance takes it.
- The first one wakes up in the middle of its work, still believing that it is the leader.

Even a check "am I still the leader?" before sending does not help. The pause can happen between the check and the send (a race).

The lease ID does not help either. It only protects writes to *that blob*: a write with an old lease ID fails. The payment receiving endpoint knows nothing about blob leases.

Learn's Leader Election pattern says this clearly: a lease that expires does not stop the old process. So make the receiving system check ownership and reject writes from old leaders, and make repeated operations idempotent.

What is missing is **fencing**: a number that only goes up, given with each new leadership, and checked by the system that does the action. Martin Kleppmann's post on distributed locking explains this.

To prove it:

- The submission log shows the same batch sent from two host names.
- The new leader took the lease between the two sends.
- .NET data on memory clean-up (GC) pauses on the old server covers the gap.

**2. Production architectural fix**

1. **Contain the damage.** Check with the receiving party and cancel the duplicates. Give each batch an ID that is always the same for the same batch, such as settlement date, cycle and sequence. If the receiver accepts a unique instruction reference, send the batch ID as that reference.
2. **Give a new epoch (leader number) each time.** When an instance wins the lease, it adds 1 to `Epoch` in a saved record, with a conditional update. Examples are an Azure SQL row, or the lease blob's metadata written with the lease ID. The new epoch is the fencing token.
3. **Check the token where the action happens.** Send every submission through a **submission gateway** that you own, and that alone holds the payment credentials. In one transaction it:
   1. Raises `HighestEpoch` only `WHERE HighestEpoch <= @epoch`, and rejects anything lower.
   2. Inserts the batch with a unique `BatchId`.
   3. Only then sends the batch.

   An old leader's call fails with 409, and that leader stops. This is the same epoch idea that [Q214](#sa-m05/h-q214-three-relay-replicas-and-one-writer-per-subscriber) uses for an outbox relay. The unique batch ID adds idempotency, like [Q215](#sa-m05/h-q215-idempotency-keys-for-a-timed-out-debit).
4. **Be honest about the last gap.** The gateway can also pause between its check and its send. Fencing is complete only when the final system checks the token. If an outside system cannot, the unique instruction reference and a daily comparison are the last protection.
5. **Improve how the leader behaves.**
   - Use a short lease and renew it well before it ends.
   - Cancel the leader's work when a renewal fails.
   - Tune memory clean-up (Server GC, fewer large objects) to make pauses rarer. That helps availability, not correctness.
6. **Add guardrails.**
   - Alert on any epoch rejection.
   - Track leader changes and time with no leader.
   - In a test environment, freeze the leader process for longer than the lease, and check that no duplicate is sent.

```mermaid
sequenceDiagram
  participant A as Leader A
  participant L as Blob lease
  participant B as Leader B
  participant G as Submission gateway
  A->>L: acquire, epoch 7
  Note over A: GC pause 45 s
  L-->>L: lease expires
  B->>L: acquire, epoch 8
  B->>G: submit batch 2026-12-09-C2, epoch 8
  G-->>B: accepted, highest epoch now 8
  A->>G: submit batch 2026-12-09-C2, epoch 7
  G-->>A: 409 stale epoch, rejected
```

**3. Key trade-offs**

- **An extra step.** The gateway is a new part on the critical path. So make it highly available, with its own one-writer rule per batch.
- **A gap during failover.** Learn notes that a new leader may wait up to a minute after a lease that was not released expires. That is the price of never having two accepted writers.
- **Managed coordination tools** such as etcd or ZooKeeper give stronger elections, and their revision numbers make good tokens. The receiving system must still check them.

#### Follow-up question and quick answer

> **Follow-up:** Could the gateway use the blob's ETag or lease ID as the fencing token?
>
> **Quick answer:** No. Both are random-looking values with no order, so the gateway can see that a value is different, but not that it is *older*. Fencing depends on "reject anything lower than the highest seen", so use a counter that only goes up.

> 🔗 **Go deeper:** [Leader election with a Blob lease, plus an epoch for fencing](#sd-coordination/h-leader-election-with-a-blob-lease-plus-an-epoch-for-fencing) · [Q34. Distributed locks and fencing tokens](#sd-interview-tier2/h-q34-how-do-distributed-locks-work-and-what-are-fencing-tokens) · [Part C: leader election and split brain](#sd-coordination/h-part-c-leader-election-and-split-brain)

### Q246. Quorum placement for a two-region lock cluster

> **Scenario.** A trade settlement company runs a lock service with three members that must agree. Two are in the main Azure region and one in the second. When the main region fails, there is no majority and every service needing a lock stops. How do you place members across zones and regions? What delay do you accept?

> **The idea:** Agreement needs a **majority**. Put most members in one region and losing that region stops the whole group.

#### Architectural answer

**1. Root cause / core challenge**

A consensus cluster (servers that must agree) with 2f + 1 members survives f failures, because every decision needs a majority. Three members need two. With a 2 + 1 split, the main region holds the majority.

So if it is lost, one member remains, and it can never form a quorum (enough members to decide). The cluster chose safety over staying available, as it should. A single survivor that gave out locks could clash with the old majority when it came back.

The deeper fault is this: **two regions can never hold a quorum that survives the loss of either region**. One side always has the majority (2 + 1), or neither side does (2 + 2).

You need a third separate failure area. The etcd FAQ (etcd is a consensus data store) adds that 4 members survive no more failures than 3.

To prove it:

- Replay the incident from the cluster's metrics. For etcd, `etcd_server_has_leader` falls to 0 on the survivor.
- Then list every member's region and zone. Any area that holds a majority is a single point of failure.

**2. Production architectural fix**

1. **End the outage safely.** Do not promote the single survivor until you have proof that the main region is fenced (blocked). That means its VMs are stopped, or a deny NSG rule (network block) is in place. etcd and ZooKeeper both document forced-recovery steps. Follow them only when that block is in place. Otherwise you create two clusters.
2. **Choose which failure you must survive.**
   - **Loss of a zone only:** 3 members in 3 availability zones (separate data centres) of one region. Learn says Microsoft aims for a round trip between zones under about 2 ms, which suits synchronous commits (waiting for copies before confirming). A region outage still stops the service.
   - **Loss of a region:** 5 members as 2 + 2 + 1. Put two in the main region (different zones), two in the second region (different zones), and a **tie-breaker in a third region**. The majority is 3. Losing any one region removes at most 2 members, so 3 remain.
3. **Be honest about the delay.** With the leader in the main region, a commit needs the leader, its local partner and one far member. So **every lock grant, renewal and release waits for at least one round trip between regions**, to the nearest other region. That cost depends on the pair of regions. Choose the third region partly from Learn's round-trip statistics, then measure your own path.
4. **Set timeouts from the measured round-trip time (RTT).** etcd's tuning guide sets the heartbeat (regular "I am alive" signal) at about 0.5–1.5 × RTT. It sets the election timeout at 10 × RTT or more. Its defaults are 100 ms and 1,000 ms.

   ```bash
   # Shape only: assumes a measured worst member RTT of 40 ms (illustrative)
   etcd --name lock-pri-z1 \
     --heartbeat-interval=50 \
     --election-timeout=500 \
     --initial-cluster-state=new
   ```

5. **Or buy the quorum.**
   - Azure Cosmos DB with strong consistency (every reader sees the latest write) across three or more regions keeps a global majority.
   - Its dynamic quorum can drop one region out of three that does not respond. Losing the write region itself needs a failover (check the current docs).
   - Learn gives the write cost as 2 × RTT between the two farthest regions, plus 10 ms at p99.
   - Regions more than 5,000 miles (8,000 km) apart are blocked by default.
   - Store each lock as a lease document with an ETag and an epoch.
6. **Keep fencing.** Whichever store you choose, locks need tokens that are checked where the action happens, as in [Q245](#sa-m05/h-q245-fencing-tokens-for-a-paused-settlement-leader).
7. **Add guardrails.** Every quarter, run an Azure Chaos Studio test that cuts off the main region and checks that lock grants start again. Alert on leader changes and on any area that holds a majority.

```mermaid
flowchart LR
  subgraph PRI["Primary region"]
    P1["Member 1<br/>zone 1"]
    P2["Member 2<br/>zone 2"]
  end
  subgraph SEC["Secondary region"]
    S1["Member 3<br/>zone 1"]
    S2["Member 4<br/>zone 2"]
  end
  subgraph TIE["Third region"]
    T1["Member 5<br/>tie-breaker"]
  end
  P1 --- P2
  P1 -.- S1
  P1 -.- T1
```

**3. Key trade-offs**

| Placement | Survives | Commit delay | Cost |
|---|---|---|---|
| 3 zones, one region | Zone loss | Low, inside the region | Lowest |
| 2 + 2 + 1 across regions | Any one region | At least one round trip between regions | 5 members, and a third region to run |
| Cosmos DB strong, 3+ regions | A slow or lost second region. The write region through failover | 2 × farthest RTT + 10 ms (p99) | RUs (cost units) in every region, less to run yourself |

If a few minutes without locks during a region loss is acceptable, stay in one region with a fenced recovery that you have practised.

#### Follow-up question and quick answer

> **Follow-up:** Why not seven members for even more safety?
>
> **Quick answer:** Five members across three regions already survive the loss of any one region. Seven only survive one more member failure, while every commit waits for four replies. The etcd FAQ suggests no more than seven, and five is usually the best balance.

> 🔗 **Go deeper:** [Part D: consensus in plain English](#sd-coordination/h-part-d-consensus-in-plain-english) · [Quorums: N, R and W](#sd-consistency/h-quorums-n-r-and-w) · [etcd: the cluster's memory, kept by Raft](#k8s-control-plane/h-etcd-the-cluster-s-memory-kept-by-raft)

### Q247. Replacing home-grown heartbeat leader election

> **Scenario.** A game company built its own leader election for player matching using HTTP heartbeats. A network split created two leaders for nine minutes, and 14,000 players were put on two game servers. Do you repair your own method, or use a Raft-based store or managed lock? Why?

> **The idea:** A missed heartbeat can't tell a dead server from an unreachable one. Safe leader election needs a majority to agree.

#### Architectural answer

**1. Root cause / core challenge**

A heartbeat protocol (regular "I am alive" messages) lets each server decide who leads from **its own view**. It thinks: "I haven't heard from the leader for N seconds, so I'll lead." In a network split, both sides hear nothing, and both make themselves leader.

A missing heartbeat cannot show whether the other server is dead or only unreachable. So no timeout value fixes this.

A safe election needs two things that the home-made design does not have:

- **Overlapping majorities.** A leader must win votes from more than half. Two majorities always share a member, and that member votes once per term, so two leaders cannot both win. The smaller side simply has no leader.
- **Terms.** Each election has a number that only goes up. So messages from a removed leader are clearly old.

Even a correct election is not enough on its own. A leader that is paused or cut off in the middle of assigning players still acts on old information. So the step that assigns a game server must reject it. That is fencing (blocking old leaders), covered in [Q245](#sa-m05/h-q245-fencing-tokens-for-a-paused-settlement-leader).

To prove it:

- Find the overlap in the assignment log: two server IDs giving assignments in the same nine-minute period, and a network event that split them.
- Check that the assignments carry no epoch (leader number).
- Check that nothing at the data level stops a player from having two live assignments.

**2. Production architectural fix**

1. **Contain it.** Run a one-time job that finds players with two overlapping assignments, keeps the earlier one and cancels the other. Then run matchmaking as a single instance until the new election is released.
2. **Use an existing tool; do not repair your own.** A proper fix to the protocol means building Raft (a standard agreement method) again. That means votes, terms, saved state, changes of members and network-split testing. That is years of hard work that etcd, Consul and ZooKeeper already have. Choose the lightest option that fits:
   - **Kubernetes Lease objects**, if matchmaking runs on AKS. Azure runs the control plane, including etcd, and Kubernetes documents Leases for leader election in your own apps.
   - **A blob lease** (timed lock on a storage file), lasting 15–60 s or with no end.
   - **A Cosmos DB lease document**, won by a conditional replace on its ETag.

   Each one gives the quorum (majority) job to a store that already does it.
3. **Create a new epoch on every win.** Add 1 to it in the same conditional write that takes the lease (shape only — check the current SDK docs):

   ```csharp
   var r = await c.ReadItemAsync<Lease>("matchmaker", pk);
   var l = r.Resource;
   if (l.ExpiresUtc > DateTime.UtcNow && l.Holder != me) return null;
   l.Holder = me; l.Epoch += 1;
   l.ExpiresUtc = DateTime.UtcNow.AddSeconds(15);
   await c.ReplaceItemAsync(l, l.id, pk,
       new ItemRequestOptions { IfMatchEtag = r.ETag }); // 412 if someone else won
   return l.Epoch;
   ```

   The expiry here uses the writer's clock. So keep lease times well above the difference between clocks. That is another reason why fencing, not the lease, must guarantee correctness.
4. **Fence at the assignment.** The game server allocator records the highest epoch it has seen and rejects lower ones. Add a data rule too: a unique constraint on (player, active assignment), so even a faulty leader cannot book a player twice.
5. **Keep what works.** Keep the matching logic, the assignment API and the heartbeats. Use heartbeats only as health signals for dashboards and load reduction, never to decide who leads.
6. **Add guardrails.** Before production, run a network-split test (Chaos Studio network faults, or NSG deny rules between servers) and check for zero duplicate assignments. Alert on leader changes and on epoch rejections.

**3. Key trade-offs**

- **Managed lease or your own cluster.** A blob or Cosmos DB lease adds no new servers, but failover takes longer. A new leader waits for the lease to expire. A self-run etcd or Consul cluster elects faster. But it is one more quorum system to update and to place across zones (see [Q246](#sa-m05/h-q246-quorum-placement-for-a-two-region-lock-cluster)).
- **Availability.** With a quorum rule, the smaller side of a split stops matchmaking instead of booking twice. That is the right exchange for player assignments.
- **Fencing needs help from others.** The allocator must check epochs. If it cannot, the unique assignment constraint is the last protection.

#### Follow-up question and quick answer

> **Follow-up:** Why not keep the heartbeats and just make the timeout much longer?
>
> **Quick answer:** A longer timeout only means a network split takes longer to create two leaders. It does not prevent it, and it slows real failover. Without votes from a majority, both sides can still make themselves leader.

> 🔗 **Go deeper:** [Part C: leader election and split brain](#sd-coordination/h-part-c-leader-election-and-split-brain) · [Leader election](#sd-coordination/h-leader-election) · [Q214. Three relay replicas and one writer per subscriber](#sa-m05/h-q214-three-relay-replicas-and-one-writer-per-subscriber)

### Q248. Per-account sequencing instead of wall clocks

> **Scenario.** A digital wallet orders its account entries by server clock time across six instances in three zones. Auditors find 0.02% of statements show a withdrawal up to 180 ms before the deposit that paid for it. Why can you not trust server clocks here? Do you use sequence numbers, hybrid logical clocks or one sequencer?

> **The idea:** Server clocks differ, so their times don't show the true order of events. Give each account its own sequence number.

#### Architectural answer

**1. Root cause / core challenge**

The withdrawal really did happen after the deposit, because the balance check could pass only after the deposit was saved. But the ledger then **sorts by a time read from six different clocks**. That order is not the order in which things happened.

Three effects add up:

- **Differences between servers.** Each instance's clock drifts and is corrected separately. Learn's Linux time guidance recommends chrony (a time sync tool) against the Azure host's precise clock (PTP, `/dev/ptp_hyperv`). But it gives no accuracy number that you could design around.
- **Pauses and jumps.** During some maintenance, a virtual machine can be paused for up to 30 seconds, then have its clock corrected. Also, chrony's `makestep` can make time jump. A clock can even seem to run backwards.
- **Where the time is read.** Instance A reads `DateTime.UtcNow` when a request arrives. That time can be later than a time read at a later save on instance B.

Better clock sync (NTP) makes the gap smaller but never closes it. Cause and effect need a **logical** order.

To prove it:

- Group the wrong pairs by (deposit instance, withdrawal instance). Clock differences group on certain pairs.
- Compare each instance's `chronyc tracking` offset.
- Show that the database's commit order has the deposit first in every case. Use a `rowversion` column, or ledger tables' transaction IDs, if you have them.

**2. Production architectural fix**

1. **Number entries per account, using one writer per account.** Inside the transaction that checks the balance, add 1 to the account's `LastSeq` while the row is locked. Order statements by (account, sequence). The deposit must be saved before the withdrawal's balance check succeeds, so it always gets a lower number:

   ```sql
   -- Shape only
   UPDATE dbo.Account
      SET Balance = Balance + @amount, LastSeq = LastSeq + 1
   OUTPUT inserted.LastSeq INTO @seq
    WHERE AccountId = @acct AND Balance + @amount >= 0;
   IF @@ROWCOUNT = 0 THROW 50001, 'Insufficient funds', 1;
   INSERT dbo.Entry (AccountId, Seq, Amount, TransferId, RecordedUtc)
   SELECT @acct, Seq, @amount, @transferId, SYSUTCDATETIME() FROM @seq;
   ```

   Make (AccountId, Seq) the primary key, so a duplicate or out-of-order writer fails with a clear error. Keep the time only for display.
2. **Handle transfers.** Lock both accounts in AccountId order to avoid deadlocks. Each side gets its own account's sequence number, and a shared `TransferId` links them.
3. **On Cosmos DB, use the same idea.** Partition by account and keep a sequence number in the account document. Write the entry and the updated account in one transactional batch with an ETag check. The change feed keeps order per partition key, so systems that read it see the same order.
4. **Repair history.** Where the database commit order is available, calculate the sequence numbers for old entries from it. Create the affected 0.02% of statements again, and record the correction for the auditors.
5. **Add guardrails.**
   - A nightly check that the running balance in sequence order never goes below zero.
   - Detect missing numbers in `Seq`.
   - Alerts on the chrony offset. Good clocks are still needed for logs and Kerberos (sign-in protocol), but not for ordering.

Why not the other two options?

- **One global sequence** (`IDENTITY` or `SEQUENCE`) gives one total order. But Learn notes that sequence values are given out outside the transaction. So with many users at once, the order of numbers is not the order of commits, and rollbacks leave gaps. It is also a single busy point for an order that nobody needs across accounts.
- **Hybrid logical clocks** (HLCs, clock time plus a counter) keep cause and effect only when the causing message carries the time. Here, the deposit's clock value would have to be passed into the withdrawal's balance read. That can work, but it needs more parts than a counter on the row that you already lock.

**3. Key trade-offs**

| Option | Order guarantee | Cost |
|---|---|---|
| Sequence per account | Exact cause-and-effect order per account | Statements across accounts need a merge rule |
| One global sequence | One total order, but not commit order | Single busy point, gaps |
| Hybrid logical clocks | Keeps cause and effect, if the times are passed along | Every path must carry and merge HLCs |
| Better NTP alone | Nothing guaranteed | Cheap, never enough |

Choose a global sequence only if regulators demand one total order across all accounts. Even then, give the numbers at commit time from one writer. That is the same one-writer rule as [Q214](#sa-m05/h-q214-three-relay-replicas-and-one-writer-per-subscriber).

#### Follow-up question and quick answer

> **Follow-up:** What if two instances work on the same account at the same time?
>
> **Quick answer:** They wait in line on the account row lock, or on the ETag in Cosmos DB. So one waits or retries, and gets the next number. The data store is the single writer per account, whichever instance runs the code. If you later split writers by account into shards, give each shard an epoch, as in [Q245](#sa-m05/h-q245-fencing-tokens-for-a-paused-settlement-leader).

> 🔗 **Go deeper:** [Part E: clocks you can't trust](#sd-coordination/h-part-e-clocks-you-can-t-trust) · [Logical clocks in C#](#sd-coordination/h-logical-clocks-in-c) · [Q36. Lamport clocks and vector clocks](#sd-interview-tier2/h-q36-why-can-t-we-just-use-timestamps-to-order-events-explain-lamport-clocks-and-vector-clocks)

### Q249. Lost edits from last-writer-wins on client clocks

> **Scenario.** A shared document editing service settles conflicts by keeping the last write, using client clock times across regions. Users with wrong laptop clocks silently overwrite others, losing about 1,500 edits a week. Do you move to vector clocks, CRDTs (data that merges safely) or one home region per document? What are the trade-offs?

> **The idea:** Keeping only the last write throws away other people's work. A wrong clock also decides who "wins". Both problems need fixing.

#### Architectural answer

**1. Root cause / core challenge**

There are two bugs here, and fixing the clocks fixes only one.

- **Times you cannot trust.** A laptop with a clock that is ahead wins every conflict, even against edits made minutes later. Its owner never knows that they are destroying work.
- **Last-writer-wins (LWW, keep only the latest write) itself.** Two people who edit different paragraphs at the same moment work *at the same time*; neither is first. LWW on a whole document or field throws one edit away, however correct the clocks are. Edits at the same time need merging, not ordering.

Moving LWW to a server time removes the first bug and keeps the second. An example is Cosmos DB's default `_ts` rule for writes in many regions.

To prove it:

- Log every write with its base version (the version the user last saw).
- A **blind overwrite** is a write where the winner did not include the loser's change.
- Count blind overwrites per week. Split them by clock difference (client time minus server receive time), and by edits at the same time with correct clocks.
- That split shows how much a clock fix alone would save.

**2. Production architectural fix**

1. **Stop silent loss this week.** Replace LWW with a conditional write on a document version set by the server (an ETag). An old write gets 412, and the client applies its change again on the new version (rebases). Users see a conflict instead of losing work.
2. **Choose the text model.**
   - **Vector clocks** (a counter per writer) find edits made at the same time exactly, but they only *find* them. You still need a merge, and the extra data grows with every client or copy that ever wrote.
   - **Operational transformation (OT)** sends edit actions to a server, which orders them and adjusts those made at the same time. It is proven in online editors, but it needs one ordering point per document.
   - **Sequence CRDTs** (data that merges safely) for text give every character a fixed identity. Open-source libraries such as Yjs and Automerge use them. Any copy can merge any set of actions in any order and reach the same result. This suits offline work and many regions.
3. **Use CRDTs for document text, with a home region per document for saving.**
   - Clients exchange CRDT updates through a real-time relay server.
   - The home region adds each update as a new item with a unique ID.
   - New items never conflict, so no LWW rule is ever used, and merging happens on read.
   - A background job combines updates into snapshots.
   - People in other regions type with no visible delay, because correctness no longer depends on where the write arrives.
4. **Let the server control structured fields.** Title, sharing and permissions stay as normal documents with ETag checks. A CRDT that merges two permission changes is a security bug.
5. **If you keep Cosmos DB writes in many regions for other data,** know the options. LWW uses `_ts` by default, or your own number field on the API for NoSQL. A custom merge stored procedure can be set only when the container is created, and unresolved conflicts go to the conflicts feed.
6. **Add guardrails.**
   - Track blind overwrites (the target is zero).
   - Alert on growth of the update log per document.
   - Test the merge with many random edits at the same time, and check that all copies end up the same.

**3. Key trade-offs**

| Option | Gains | Costs |
|---|---|---|
| CRDT plus home region | No lost edits, offline editing, fast typing everywhere | Extra data and deleted-item markers (tombstones) grow, so you need clean-up. Merges can mix text in strange ways. Existing documents must be converted |
| OT with a home region | Well tested, small edit actions | Far users pay a trip to the ordering server in another region. Weak offline support |
| One home region, server order | Simplest, based on ETags | Same delay cost. Conflicts are shown to users instead of merged |
| Vector clocks | Finds conflicts exactly | Still needs a merge. The extra data grows |

What would change my advice: users rarely edit offline, and most people who work together are near one region. Then a home region per document with OT, ordered by the server, is simpler and good enough.

#### Follow-up question and quick answer

> **Follow-up:** How do you move 1 million existing documents to a CRDT model?
>
> **Quick answer:** Convert each one only when needed. On first open, load the current text from the home region as the CRDT's starting state. Mark the document as converted, so old apps must upgrade. Old apps must not write in the old format after that, so make the write API check the version.

> 🔗 **Go deeper:** [Conflicts: when two regions disagree](#sd-multi-region/h-conflicts-when-two-regions-disagree) · [Cosmos DB: multi-region writes and conflict resolution](#sd-multi-region/h-cosmos-db-multi-region-writes-and-conflict-resolution) · [Q41. Conflicting writes across three active regions](#sd-interview-tier3/h-q41-pulsestream-runs-active-active-in-three-regions-two-users-edit-the-same-data-in-different-regions-at-the-same-moment-how-do-you-handle-conflicting-writes)

### Q250. Strong global inventory versus 50 ms writes

> **Scenario.** A global online shop wants every stock decrease strongly consistent across three regions for a 5,000-unit flash sale. The product team also wants 50 ms writes worldwide. Explain why agreement between regions (consensus) makes that impossible as stated. Then design another way: split stock by region, escrow or one home region.

> **The idea:** Strong agreement across regions means waiting for another region before confirming. That wait can't be designed away, so change what must agree.

#### Architectural answer

**1. Root cause / core challenge**

A strongly consistent (linearisable, everyone sees one current value) stock decrease across regions needs copies in several regions to agree before it confirms. A majority of three regions always includes another region. So **every write pays at least one round trip between regions**, usually more: client to leader, then leader to a majority.

Azure Cosmos DB states the cost clearly:

- With strong consistency across more than one region, writes are slower. The delay is 2 × RTT (round-trip time) between the two farthest regions, plus 10 ms at p99.
- Accounts whose regions are more than 5,000 miles (8,000 km) apart are blocked from strong consistency by default.
- Strong consistency cannot be used with writes in many regions at all.

So if the round trip between the farthest pair is more than about 20 ms, 50 ms cannot be reached. For regions on different continents, it is far above. Get the real number from Learn's round-trip statistics for your pairs of regions. Do not guess it.

This is PACELC (a rule about trade-offs). Even with no network split, you exchange delay for consistency. During a network split (CAP), a cut-off region must refuse sales or risk selling too many.

The real requirement is not a strong global counter. It is **never sell unit 5,001, with fast checkouts**. Stating it this way opens up the design.

**2. Production architectural fix**

1. **Split the stock by region (escrow).** Divide the 5,000 units into quotas per region, based on expected demand, for example 2,500, 1,500 and 1,000 (illustrative). Each region reduces only its own quota with a local, zone-redundant conditional update. That is strongly consistent inside the region, with only local delay:

   ```sql
   UPDATE dbo.RegionStock
      SET Remaining = Remaining - @qty
    WHERE Sku = @sku AND SaleId = @sale AND Remaining >= @qty;
   -- 0 rows: this region's quota is exhausted
   ```

   The global rule is true by design: the quotas add up to 5,000, and no region can go below zero.
2. **Move stock before a region runs out.** A region's remaining stock may fall below a limit (for example 10% of its quota, illustrative). Then it asks a region with spare stock.
   - The giving region **subtracts first** in its own transaction.
   - Then it sends a transfer with an idempotent `TransferId`.
   - The receiving region adds it.

   Units on the way belong to nobody. So a crash can leave stock stuck, but never copy it. Check regularly that sold + remaining in regions + on the way = 5,000.
3. **Collect the last units.** In the final minutes, or when little total stock is left, move the rest to one home region. The last few hundred buyers then accept the delay between regions, instead of seeing "sold out" while stock sits elsewhere.
4. **Hold with reservation tokens.** A successful stock decrease returns a reservation with a short TTL (life time). Payment confirms it, and expiry returns the unit to the region's stock. Then abandoned baskets do not use up stock, as in [Q205](#sa-m05/h-q205-abandoned-seat-holds-during-an-on-sale-spike).
5. **Add guardrails.**
   - Alert if the total rule is broken.
   - Track how often stock moves between regions and how long it takes.
   - Watch for regions that show "sold out" while stock remains elsewhere.
   - Before the sale, load-test with uneven demand between regions.

```mermaid
flowchart LR
  subgraph RA["Region A, quota 2,500"]
    A["Azure SQL Database<br/>local decrement"]
  end
  subgraph RB["Region B, quota 1,500"]
    B["Azure SQL Database<br/>local decrement"]
  end
  subgraph RC["Region C, quota 1,000"]
    C["Azure SQL Database<br/>local decrement"]
  end
  R["Rebalancer<br/>debit donor, then credit"]
  A <--> R
  B <--> R
  C <--> R
  R --> L["Reconciliation<br/>sold + remaining + in transit = 5,000"]
```

**3. Key trade-offs**

| Option | Delay | Risk | Complexity |
|---|---|---|---|
| Stock split with rebalancing | Local for most buyers | Stuck units if the forecast is wrong, recovered by the final collection | A transfer process and checking |
| One home region | Far buyers pay the round trip between regions | If that region fails, the sale stops | Lowest |
| Cosmos DB strong, 3 regions | 2 × farthest RTT + 10 ms (p99) | Distance limits, one write region | Little code, high delay |

For a small sale with one main market, one home region is the honest answer.

#### Follow-up question and quick answer

> **Follow-up:** A buyer in Region C sees "sold out" while Region A still has 300 units. Is that acceptable?
>
> **Quick answer:** No. When the local quota reaches zero, the region should first ask for more stock. Then it sends that buyer's purchase to a region with stock, accepting the longer delay. "Sold out" should mean that global stock is zero, and the checking view can answer that.

> 🔗 **Go deeper:** [Deep dive 7: one global inventory, or one per region?](#sd-case-flash-sale/h-deep-dive-7-one-global-inventory-or-one-per-region) · [PACELC: the trade-off you pay every single day](#sd-consistency/h-pacelc-the-trade-off-you-pay-every-single-day) · [What does strong consistency cost in latency?](#sd-consistency/h-what-does-strong-consistency-cost-in-latency)

> **Module 5 is complete.** The answers continue in [Module 6 answers · Asynchronous Messaging & Event Streaming](#sa-m06).

## Summary

- A saga needs one clear owner of state, safe retries and a way out when undo fails.
- Save messages with your data, and treat every message as something that can repeat.
- Split services around data ownership, not only around code.
- Timeouts, retries and breakers must be designed as one system.
- Don't trust server clocks for order, and expect cross-region agreement to cost delay.

## Next steps

- [Module 6 answers, messaging and event streaming](#sa-m06)
- [Index Part 1, Modules 1 to 5](#sa-index-1)
- [Saga, outbox, cache-aside and claim check](#arch-data-workflow-patterns)

## Sources

- [Saga distributed transactions pattern](https://learn.microsoft.com/en-us/azure/architecture/patterns/saga)
- [Compensating Transaction pattern](https://learn.microsoft.com/en-us/azure/architecture/patterns/compensating-transaction)
- [Durable Task programming model: activities run at least once](https://learn.microsoft.com/en-us/azure/durable-task/common/programming-model-overview)
- [Durable orchestrations: reliability, checkpoints, coordinating external business data](https://learn.microsoft.com/en-us/azure/durable-task/common/durable-task-orchestrations)
- [Durable orchestrator code constraints](https://learn.microsoft.com/en-us/azure/durable-task/common/durable-task-code-constraints)
- [Elastic database transactions (Azure SQL)](https://learn.microsoft.com/en-us/azure/azure-sql/database/elastic-transactions-overview)
- [Azure Cosmos DB transactional batch](https://learn.microsoft.com/en-us/azure/cosmos-db/transactional-batch)
- [Transactional Outbox with Azure Cosmos DB](https://learn.microsoft.com/en-us/azure/architecture/databases/guide/transactional-out-box-cosmos)
- [Service Bus duplicate detection](https://learn.microsoft.com/en-us/azure/service-bus-messaging/duplicate-detection)
- [Service Bus scheduled messages and sequencing](https://learn.microsoft.com/en-us/azure/service-bus-messaging/message-sequencing)
- [Microservices architecture style: challenges and antipatterns](https://learn.microsoft.com/en-us/azure/architecture/guide/architecture-styles/microservices)
- [Orchestration versioning for durable orchestrations](https://learn.microsoft.com/en-us/azure/durable-task/common/durable-orchestration-versioning)
- [Sub-orchestrations in Durable Task](https://learn.microsoft.com/en-us/azure/durable-task/common/durable-task-sub-orchestrations)
- [Durable Task Scheduler overview: task hubs and shared resources](https://learn.microsoft.com/en-us/azure/durable-task/scheduler/durable-task-scheduler)
- [Service Bus dead-letter queues: MaxDeliveryCount and hop limits](https://learn.microsoft.com/en-us/azure/service-bus-messaging/service-bus-dead-letter-queues)
- [Azure Cosmos DB optimistic concurrency control](https://learn.microsoft.com/en-us/azure/cosmos-db/database-transactions-optimistic-concurrency)
- [Ledger overview (Azure SQL Database)](https://learn.microsoft.com/en-us/sql/relational-databases/security/ledger/ledger-overview)
- [Append-only ledger tables](https://learn.microsoft.com/en-us/sql/relational-databases/security/ledger/ledger-append-only-ledger-tables)
- [Ledger digest management](https://learn.microsoft.com/en-us/sql/relational-databases/security/ledger/ledger-digest-management)
- [Ledger database verification](https://learn.microsoft.com/en-us/sql/relational-databases/security/ledger/ledger-database-verification)
- [Immutable storage for Blob data (WORM)](https://learn.microsoft.com/en-us/azure/storage/blobs/immutable-storage-overview)
- [Service Bus transactions and send via](https://learn.microsoft.com/en-us/azure/service-bus-messaging/service-bus-transactions)
- [Service Bus message sessions](https://learn.microsoft.com/en-us/azure/service-bus-messaging/message-sessions)
- [Idempotent Consumer pattern](https://learn.microsoft.com/en-us/azure/architecture/patterns/idempotent-consumer)
- [Azure Cosmos DB change feed modes](https://learn.microsoft.com/en-us/azure/cosmos-db/change-feed-modes)
- [Azure Cosmos DB change feed processor](https://learn.microsoft.com/en-us/azure/cosmos-db/change-feed-processor)
- [All versions and deletes change feed mode GA (Cosmos DB blog, 2 June 2026)](https://devblogs.microsoft.com/cosmosdb/azure-cosmos-db-all-versions-and-deletes-change-feed-mode-is-now-generally-available/)
- [Azure Cosmos DB continuous backup and retention tiers](https://learn.microsoft.com/en-us/azure/cosmos-db/continuous-backup-restore-introduction)
- [CDC with Azure SQL Database](https://learn.microsoft.com/en-us/azure/azure-sql/database/change-data-capture-overview)
- [About change tracking (SQL Server and Azure SQL Database)](https://learn.microsoft.com/en-us/sql/relational-databases/track-changes/about-change-tracking-sql-server)
- [Table hints: READPAST and UPDLOCK](https://learn.microsoft.com/en-us/sql/t-sql/queries/hints-transact-sql-table)
- [Lease Blob REST API](https://learn.microsoft.com/en-us/rest/api/storageservices/lease-blob)
- [IETF draft: The Idempotency-Key HTTP header field](https://datatracker.ietf.org/doc/draft-ietf-httpapi-idempotency-key-header/)
- [Azure Managed Redis: configure data persistence](https://learn.microsoft.com/en-us/azure/redis/how-to-persistence)
- [Azure Managed Redis: memory management and eviction policy](https://learn.microsoft.com/en-us/azure/redis/best-practices-memory-management)
- [Event Hubs partition load balancing and checkpointing](https://learn.microsoft.com/en-us/azure/event-hubs/event-processor-balance-partition-load)
- [Claim-Check pattern](https://learn.microsoft.com/en-us/azure/architecture/patterns/claim-check)
- [ICO: the data protection principles](https://ico.org.uk/for-organisations/uk-gdpr-guidance-and-resources/data-protection-principles/a-guide-to-the-data-protection-principles/)
- [Manage personal data in Azure Monitor Logs](https://learn.microsoft.com/en-us/azure/azure-monitor/logs/personal-data-mgmt)
- [.NET data redaction](https://learn.microsoft.com/en-us/dotnet/core/extensions/data-redaction)
- [CQRS pattern](https://learn.microsoft.com/en-us/azure/architecture/patterns/cqrs)
- [Cosmos DB consistency levels](https://learn.microsoft.com/en-us/azure/cosmos-db/consistency-levels)
- [Event Sourcing pattern](https://learn.microsoft.com/en-us/azure/architecture/patterns/event-sourcing)
- [Cosmos DB bulk import with the .NET SDK](https://learn.microsoft.com/en-us/azure/cosmos-db/tutorial-dotnet-bulk-import)
- [Azure AI Search: security filter pattern](https://learn.microsoft.com/en-us/azure/search/search-security-trimming-for-azure-search)
- [Azure AI Search: document-level access control](https://learn.microsoft.com/en-us/azure/search/search-document-level-access-overview)
- [Azure Cosmos DB service quotas and limits](https://learn.microsoft.com/en-us/azure/cosmos-db/concepts-limits)
- [Azure Cosmos DB hierarchical partition keys](https://learn.microsoft.com/en-us/azure/cosmos-db/hierarchical-partition-keys)
- [Azure Cosmos DB: alert on logical partition key storage size](https://learn.microsoft.com/en-us/azure/cosmos-db/how-to-alert-on-logical-partition-key-storage-size)
- [Azure Cosmos DB: troubleshoot forbidden exceptions (403 substatus 1014)](https://learn.microsoft.com/azure/cosmos-db/nosql/troubleshoot-forbidden)
- [Azure Key Vault soft-delete and purge protection](https://learn.microsoft.com/en-us/azure/key-vault/general/soft-delete-overview)
- [Azure Key Vault service limits](https://learn.microsoft.com/en-us/azure/key-vault/general/service-limits)
- [Managed HSM soft-delete and purge protection](https://learn.microsoft.com/en-us/azure/key-vault/managed-hsm/recovery)
- [Azure Databricks: delete records from Delta Lake tables](https://learn.microsoft.com/en-us/azure/databricks/ldp/gdpr)
- [Event Hubs schema registry concepts](https://learn.microsoft.com/en-us/azure/event-hubs/schema-registry-concepts)
- [Temporal tables](https://learn.microsoft.com/en-us/sql/relational-databases/tables/temporal/overview)
- [Manage retention of historical data in temporal tables](https://learn.microsoft.com/en-us/sql/relational-databases/tables/temporal/manage-retention)
- [Change data capture (SQL Server)](https://learn.microsoft.com/en-us/sql/relational-databases/track-changes/about-change-data-capture-sql-server)
- [Azure SQL: read queries on replicas (read scale-out)](https://learn.microsoft.com/en-us/azure/azure-sql/database/read-scale-out)
- [Azure SQL: Hyperscale secondary replicas](https://learn.microsoft.com/en-us/azure/azure-sql/database/service-tier-hyperscale-replicas)
- [Azure Cosmos DB: manage consistency and session tokens](https://learn.microsoft.com/en-us/azure/cosmos-db/how-to-manage-consistency)
- [Architecture Center: data considerations for microservices](https://learn.microsoft.com/en-us/azure/architecture/microservices/design/data-considerations)
- [Architecture Center: Strangler Fig pattern](https://learn.microsoft.com/en-us/azure/architecture/patterns/strangler-fig)
- [Martin Fowler: Parallel Change](https://martinfowler.com/bliki/ParallelChange.html)
- [Architecture Center: identify microservice boundaries](https://learn.microsoft.com/en-us/azure/architecture/microservices/model/microservice-boundaries)
- [Architecture Center: Backends for Frontends pattern](https://learn.microsoft.com/en-us/azure/architecture/patterns/backends-for-frontends)
- [Sam Newman: Backends for Frontends](https://samnewman.io/patterns/architectural/bff/)
- [RFC 10017: OAuth 2.0 for Browser-Based Applications (BCP 212)](https://www.rfc-editor.org/rfc/rfc10017.html)
- [Use API Management to protect access tokens in SPAs](https://learn.microsoft.com/en-us/azure/architecture/guide/web/secure-single-page-application-authorization)
- [Refresh tokens in the Microsoft identity platform](https://learn.microsoft.com/en-us/entra/identity-platform/refresh-tokens)
- [Prevent CSRF attacks in ASP.NET Core](https://learn.microsoft.com/en-us/aspnet/core/security/anti-request-forgery)
- [HttpClient guidelines for .NET](https://learn.microsoft.com/en-us/dotnet/fundamentals/networking/http/httpclient-guidelines)
- [Build resilient HTTP apps (standard resilience handler)](https://learn.microsoft.com/en-us/dotnet/core/resilience/http-resilience)
- [SocketsHttpHandler.MaxConnectionsPerServer](https://learn.microsoft.com/en-us/dotnet/api/system.net.http.socketshttphandler.maxconnectionsperserver)
- [Anti-Corruption Layer pattern](https://learn.microsoft.com/en-us/azure/architecture/patterns/anti-corruption-layer)
- [API Management with a virtual network](https://learn.microsoft.com/en-us/azure/api-management/virtual-network-concepts)
- [Integrate API Management in a private network (Standard v2, Premium v2)](https://learn.microsoft.com/en-us/azure/api-management/integrate-vnet-outbound)
- [App Service access restrictions](https://learn.microsoft.com/en-us/azure/app-service/app-service-ip-restrictions)
- [APIM authentication-managed-identity policy](https://learn.microsoft.com/en-us/azure/api-management/authentication-managed-identity-policy)
- [APIM authentication-certificate policy](https://learn.microsoft.com/en-us/azure/api-management/authentication-certificate-policy)
- [Polly: circuit breaker strategy](https://www.pollydocs.org/strategies/circuit-breaker.html)
- [Polly: retry strategy](https://www.pollydocs.org/strategies/retry.html)
- [Circuit Breaker pattern](https://learn.microsoft.com/en-us/azure/architecture/patterns/circuit-breaker)
- [Retry Storm antipattern](https://learn.microsoft.com/en-us/azure/architecture/antipatterns/retry-storm/)
- [Transient fault handling](https://learn.microsoft.com/en-us/azure/architecture/best-practices/transient-faults)
- [Azure SQL Database: working with transient errors](https://learn.microsoft.com/en-us/azure/azure-sql/database/troubleshoot-common-connectivity-issues)
- [Azure SQL Database: failover groups overview](https://learn.microsoft.com/en-us/azure/azure-sql/database/failover-group-sql-db)
- [SqlClient configurable retry logic](https://learn.microsoft.com/en-us/sql/connect/ado-net/configurable-retry-logic)
- [API Management retry policy](https://learn.microsoft.com/en-us/azure/api-management/retry-policy)
- [API Management backends and circuit breaker](https://learn.microsoft.com/en-us/azure/api-management/backends)
- [IoT Hub: manage device reconnections](https://learn.microsoft.com/en-us/azure/iot-hub/iot-hub-reliability-features-in-sdks)
- [IoT Hub quotas and throttling](https://learn.microsoft.com/en-us/azure/iot-hub/iot-hub-devguide-quotas-throttling)
- [AWS Architecture Blog: Exponential Backoff and Jitter](https://aws.amazon.com/blogs/architecture/exponential-backoff-and-jitter/)
- [ICO: personal data breaches, a guide](https://ico.org.uk/for-organisations/report-a-breach/personal-data-breach/personal-data-breaches-a-guide/)
- [HttpStandardResilienceOptions custom validator (source)](https://source.dot.net/Microsoft.Extensions.Http.Resilience/Resilience/Internal/Validators/HttpStandardResilienceOptionsCustomValidator.cs.html)
- [Polly docs: rate limiter and concurrency limiter strategy](https://www.pollydocs.org/strategies/rate-limiter.html)
- [Bulkhead pattern](https://learn.microsoft.com/en-us/azure/architecture/patterns/bulkhead)
- [Asynchronous Request-Reply pattern](https://learn.microsoft.com/en-us/azure/architecture/patterns/async-request-reply)
- [Jobs in Azure Container Apps](https://learn.microsoft.com/en-us/azure/container-apps/jobs)
- [Noisy Neighbor antipattern](https://learn.microsoft.com/en-us/azure/architecture/antipatterns/noisy-neighbor/noisy-neighbor)
- [Deployment Stamps pattern](https://learn.microsoft.com/en-us/azure/architecture/patterns/deployment-stamp)
- [`ConfigurationManager<T>` class (refresh intervals, last known good)](https://learn.microsoft.com/en-us/dotnet/api/microsoft.identitymodel.protocols.configurationmanager-1)
- [Acquire and cache tokens with MSAL](https://learn.microsoft.com/en-us/entra/identity-platform/msal-acquire-cache-tokens)
- [Resilience of authentication in daemon applications](https://learn.microsoft.com/en-us/entra/architecture/resilience-daemon-app)
- [Microsoft Entra backup authentication system](https://learn.microsoft.com/en-us/entra/architecture/backup-authentication-system)
- [What is Azure Chaos Studio?](https://learn.microsoft.com/en-us/azure/chaos-studio/chaos-studio-overview)
- [Leader Election pattern](https://learn.microsoft.com/en-us/azure/architecture/patterns/leader-election)
- [How to do distributed locking (fencing tokens), Kleppmann 2016](https://martin.kleppmann.com/2016/02/08/how-to-do-distributed-locking.html)
- [Azure Cosmos DB conflict resolution policies](https://learn.microsoft.com/en-us/azure/cosmos-db/conflict-resolution-policies)
- [Azure Cosmos DB change feed: sort order per partition key](https://learn.microsoft.com/en-us/azure/cosmos-db/change-feed)
- [Time sync for Linux VMs in Azure](https://learn.microsoft.com/en-us/azure/virtual-machines/linux/time-sync)
- [What are Azure availability zones?](https://learn.microsoft.com/en-us/azure/reliability/availability-zones-overview)
- [Azure network round-trip latency statistics](https://learn.microsoft.com/en-us/azure/networking/azure-network-latency)
- [AKS core concepts: Azure-managed control plane and etcd](https://learn.microsoft.com/en-us/azure/aks/core-aks-concepts)
- [Kubernetes Leases](https://kubernetes.io/docs/concepts/architecture/leases/)
- [etcd FAQ: cluster size and fault tolerance](https://etcd.io/docs/v3.5/faq/)
- [etcd tuning: heartbeat interval and election timeout](https://etcd.io/docs/v3.5/tuning/)
- [Sequence numbers (SQL Server and Azure SQL Database)](https://learn.microsoft.com/en-us/sql/relational-databases/sequence-numbers/sequence-numbers)
- [The Raft consensus algorithm](https://raft.github.io/)
- [Kulkarni et al.: Logical Physical Clocks (hybrid logical clocks), 2014](https://cse.buffalo.edu/tech-reports/2014-04.pdf)
- [CRDT resources (crdt.tech)](https://crdt.tech/)
