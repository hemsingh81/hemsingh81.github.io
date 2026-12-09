---
title: Module 5 answers · Microservices & Distributed System Patterns (Q201–Q250)
track: Solution Architect Interview Encyclopedia
date: 2026-12-09
summary: Full architectural answers to the Module 5 scenarios on sagas and compensation, outbox and idempotency, CQRS and event sourcing, service decomposition and migration, resilience patterns, and consensus, clocks and ordering, each with the root cause, the production fix, the trade-offs and a bar-raiser follow-up.
---

## In short

This page holds the full answers to Module 5 of the [Solution Architect Interview Encyclopedia](#sa-index-1). The questions cover sagas, compensation and distributed transactions; the transactional outbox, inbox and idempotency; CQRS and event sourcing; service decomposition, data ownership, BFF and strangler fig migration; resilience with circuit breakers, bulkheads and retries; and consensus, leader election, clocks and ordering.

**Answers so far: Q201–Q205.** Q206–Q225 follow in the next batch. You can see all the remaining titles in [Index Part 1](#sa-index-1/h-module-5-microservices-distributed-system-patterns-q201-q250). Earlier modules: [Module 1 answers](#sa-m01) (compute and serverless), [Module 2 answers](#sa-m02) (AKS and containers), [Module 3 answers](#sa-m03) (cloud networking and hybrid) and [Module 4 answers](#sa-m04) (edge, load balancing and API gateways).

Product behaviour, settings and limits were checked against Microsoft Learn in December 2026, and the pages relied on are listed under Sources. Anything that could not be confirmed is marked "check the current docs" or "shape only". All companies and numbers in the scenarios are invented.

## How each answer is built

| Part | What you get |
|---|---|
| **Scenario** | The production situation, word for word from the index. |
| **1. Root cause / core challenge** | What is really happening, the hidden limit or coupling, and how to prove it with a metric, log or query. |
| **2. Production architectural fix** | Mitigate first, then the durable fix, then the guardrail, with the exact Azure settings and a short snippet where it helps. |
| **3. Key trade-offs** | What the fix costs and when you would choose differently. |
| **Follow-up** | The bar-raiser's next question, with a 2–3 sentence answer. |

> **Interview tip:** Answer out loud before you read. Spend 30 seconds on the root cause and how you would prove it, two minutes on the fix in order, and 30 seconds on trade-offs. Interviewers notice when you jump to a bigger SKU before naming the real limit.

## Sagas, compensation and distributed transactions (Q201–Q210)

### Q201. Choreographed travel saga with no state owner

> **Scenario.** A global travel-booking platform's choreographed saga across flight, hotel and car-hire services leaves about 0.4% of trips with a confirmed hotel but a refunded flight after a 20-minute payment outage, and no service can say who owns the trip's state. What went wrong, and would you move to orchestration?

#### Architectural answer

**1. Root cause / core challenge**

In a choreographed saga, the trip's state lives nowhere. It exists only as a set of events spread across three services. Each service reacts to the events it sees and applies its own timeout. Nothing holds the fact "trip 123 is at step 4, waiting for payment, deadline 10:25". So when payment went dark for 20 minutes, three local decisions diverged:

- **Different clocks.** The flight service gave up on payment after its own retry budget and compensated (refund, release seat). The hotel service had a longer wait, or none at all, and its handler confirmed on the earlier `FlightHeld` event.
- **A misplaced pivot.** Microsoft's Saga pattern defines the **pivot transaction** as the point of no return: before it every step is compensable, and after it every step must be retryable. Here the hotel *confirmation* ran before payment was captured, so an irreversible step sat on the wrong side of the pivot.
- **Lost or late compensation.** `TripCancelled` either never reached the hotel subscriber (dead-lettered, or published by a dual write that failed) or arrived after the confirmation.

To prove it, join all saga events by `tripId` in Log Analytics. Count trips that have `HotelConfirmed` and `FlightRefunded` but no `HotelCancelled`. Check that they cluster inside the outage window, and look in the hotel subscription's dead-letter queue for `TripCancelled` messages.

**2. Production architectural fix**

1. **Repair the 0.4% first.** Rebook the flight where the customer agrees, otherwise cancel the hotel inside its free-cancellation window. Anything non-refundable goes to a human queue.
2. **Give the trip one owner.** Use an orchestrator (a process manager) whose instance ID is the `tripId`. It owns the state, the deadlines and the compensation order. On Azure that means:
   - Durable Functions on the isolated worker, with Durable Task Scheduler as the backend Learn recommends; or
   - Logic Apps Standard if analysts must edit steps (the trade-off is in [Q29](#sa-m01/h-q29-durable-functions-or-logic-apps-for-approvals)); or
   - a hand-rolled process manager: state in Azure Cosmos DB, Service Bus sessions keyed by `tripId`, and scheduled messages for timeouts.
3. **Reorder around the pivot.** Place provisional holds (compensable) on flight, hotel and car, then authorise payment (compensable: void the authorisation). **Capture is the pivot.** After it, ticketing and the hotel and car confirmations are retryable steps that use idempotency keys. They are never compensated; they retry and escalate.
4. **Put every wait under a durable deadline.** Wrap each wait in a timer. During a payment outage, the orchestrator can keep holds alive until they expire and retry, rather than compensating straight away.
5. **Migrate with a strangler.** New trips start in the orchestrator, while in-flight choreographed trips drain on the old path. Participants keep their handlers but take commands from one sender, and publish replies through an outbox.
6. **Add guardrails.**
   - A trip-state query API and an alert on any trip non-terminal beyond its SLA.
   - A nightly reconciliation against supplier booking reports.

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

The timeout path voids the authorisation as well as releasing holds, because a slow authorisation may still succeed after the deadline fires.

**3. Key trade-offs**

| Choice | Gain | Cost |
|---|---|---|
| Orchestration | One owner, one deadline and a queryable state | The coordinator is a new component to run, scale and version |
| Keep choreography and add a tracker | Less migration work | You track state but still can't command it |
| Holds before the pivot | Clean compensation | Suppliers must support holds, and holds expire |
| Durable Functions vs a workflow engine | Code-first and testable | You must keep in-flight versions replay-safe ([Q24](#sa-m01/h-q24-rescuing-a-non-deterministic-orchestration-deploy)) |

#### Follow-up question and quick answer

> **Follow-up:** Doesn't the orchestrator become a single point of failure for every booking?
>
> **Quick answer:** Its state is durable, so an outage pauses trips rather than corrupting them. On restart, each trip resumes from its last checkpoint. Keep it thin, owning sequencing, deadlines and compensation order, and leave pricing and inventory rules in the participants so it doesn't grow into a distributed monolith.

> 🔗 **Go deeper:** [Choreography vs orchestration](#messaging-failures/h-choreography-vs-orchestration) · [Pattern: Orchestration](#dp-saga/h-pattern-orchestration) · [Step 7: the checkout saga with Durable Functions](#services-resilience/h-step-7-the-checkout-saga-with-durable-functions)

### Q202. Crash-safe payout steps and idempotent transfers

> **Scenario.** An insurer's claims-payout orchestrator crashes mid-step during a deployment and, on restart, re-issues 1,300 bank transfers it had already sent, because it saved its state only after each step completed. How do you redesign step persistence and the transfer call so a restart is always safe?

#### Architectural answer

**1. Root cause / core challenge**

"Save after the step" leaves a window between the side effect and the record of it. The bank accepted each transfer, then the deployment killed the process before it wrote "step 3 done". On restart, the orchestrator saw step 3 as not started and called the bank again. The bank treated the second call as a new instruction because the request carried no stable idempotency key, or carried a fresh one per attempt. 1,300 is the number of payouts caught in that window.

A durable workflow engine doesn't remove this window. It moves it. Learn states that Durable Functions activities run **at least once**: if a failure happens after an activity completes but before its result is recorded, the runtime may run it again. Learn also warns that a separate check for an existing result before writing "isn't sufficient to prevent concurrent duplicates". Two things matter, then: where you record **intent**, and whether the **receiver** deduplicates.

To prove it:

- Match bank statement lines to `claimId` and count the claims with two credits.
- Line the second credits up with the deployment timestamp.
- Confirm that every pair carries different request references.

**2. Production architectural fix**

1. **Contain the damage.** Pause payouts during deployments. Drain gracefully (stop taking work, then finish or abandon in-flight steps cleanly). Raise recalls for the duplicates through the bank's own process.
2. **Persist intent before the side effect.** In one local transaction, insert a `Transfer` row with status `Pending` and an idempotency key derived from the business identity (`claimId:payout:1`), protected by a unique constraint. The bank call happens only after that commit. Its result moves the row to `Sent` or `Rejected`.
3. **Treat `Pending` after a crash as in doubt, not as not done.** Re-send with the **same** key if the bank deduplicates on it. Otherwise, query the transfer's status by its reference before anything else. Never mint a new key on retry.
4. **Use an outbox when the transfer goes through a payments service.** Write the transfer command to an outbox table in the same transaction as the claim state. A relay publishes it with `MessageId` set to the idempotency key. Service Bus duplicate detection drops repeats within its window: 10 minutes by default, configurable from 20 seconds to 7 days. Treat it only as a second net; the consumer still deduplicates with an inbox table.
5. **Follow the same rule inside Durable Functions.** The checkpoint at each `await` saves history and enqueues the activity message, so the orchestrator itself won't re-decide. But the `SendTransfer` activity can still run twice, so it must pass a key built from the instance ID and step, never `Guid.NewGuid()` ([Q25](#sa-m01/h-q25-replay-bugs-that-activate-sims-twice)).
6. **Add guardrails.**
   - A chaos test that kills the process between the bank call and the commit.
   - A daily reconciliation of `Transfer` rows against the bank statement.
   - An alert when `Pending` rows are older than the bank's normal response time.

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

- **Intent-first rows** add one write per step and a reconciliation job. That is cheap next to 1,300 recalls.
- **The in-doubt state** means some payouts wait for a status check instead of retrying fast, so latency rises slightly in exchange for safety.
- **An outbox** adds a relay to run and monitor. Skip it when the bank call is a direct synchronous activity guarded by the `Transfer` row.
- **Duplicate detection** costs throughput as the window grows, so keep it short and rely on the receiver's key.

#### Follow-up question and quick answer

> **Follow-up:** What if the bank API supports neither idempotency keys nor status queries?
>
> **Quick answer:** Then you can't get exactly-once, only at-most-once or at-least-once, and for money you choose at-most-once. Mark a crashed `Pending` row as in doubt, stop automatic retries, and resolve it from the next statement or by the bank's own reference. Then put a thin payments gateway you own in front, so the next bank integration gets a key.

> 🔗 **Go deeper:** [The insight: make it one write](#messaging-outbox/h-the-insight-make-it-one-write) · [How an idempotency key works](#services-resilience/h-how-an-idempotency-key-works) · [Q29. Idempotency keys for a payments API](#services-interview-senior/h-q29-design-idempotency-keys-for-a-payments-api-that-must-handle-concurrent-duplicates)

### Q203. Compensations that can never succeed

> **Scenario.** A food-delivery marketplace's "refund the card" compensation fails permanently for 2% of cancelled orders because the card is closed or the refund window has passed, and those sagas sit in "compensating" forever. How should a saga handle a compensation that can never succeed?

#### Architectural answer

**1. Root cause / core challenge**

The design assumed every compensation eventually succeeds, so it retries with no exit. Learn's Compensating Transaction pattern says the opposite: compensations "can fail", sometimes "manual intervention is the only way to recover", and the system should then raise an alert with detailed information. Three gaps produce the stuck 2%:

- **No error classification.** "Card closed" and "refund window expired" are permanent business answers, but the saga treats them like a timeout and retries for ever.
- **The wrong goal.** The obligation is "return the money to the customer". "Reverse the card charge" is only the cheapest way to do it. When that way is closed, the saga has no alternative route.
- **No terminal state.** "Compensating" has an entry but no exit for "cannot compensate". The saga is neither done nor visibly broken, so nobody owns it, and the money owed is invisible to finance.

To prove it:

- Group the stuck sagas by the last error code from the payment service provider (PSP). They should collapse into a handful of permanent codes.
- Plot their age. It grows without limit, while transient failures clear within minutes.

**2. Production architectural fix**

1. **Classify every compensation failure.**
   - Transient (timeouts, 5xx, throttling): retry with exponential backoff and jitter, under a capped budget.
   - Permanent (card closed, window expired, account closed): never retry. Route to an alternative.
   - Unknown: a few retries, then treat as permanent.
2. **Build a compensation ladder.** Each rung is its own idempotent step, keyed on `orderId:refund:n`:
   1. Refund to the original card.
   2. Offer an alternative: store credit to the wallet (instant), or a bank transfer to details the customer supplies through a secure form.
   3. Otherwise, park the case for a person.

   Learn's own travel example prefers business alternatives over a blind rollback, with a human making high-impact decisions.
3. **Add a human-in-the-loop queue.** In Durable Functions, wait for the customer's choice as an external event, raced against a durable timer for escalation. In a Service Bus design, dead-lettered compensations move to an operations queue with the reason and correlation IDs, which is the shape of Learn's Azure example. Each case shows the order, the amount, what was tried and the options left.
4. **Define terminal states.** The saga ends as `Compensated`, `CompensatedAlternative` or `ManualResolution`. A maximum-duration timer forces any compensation still running into `ManualResolution`, so nothing stays in "compensating" for ever.
5. **Record the liability on day one.** When the order is cancelled, post "refund owed to customer" in the ledger. Whichever rung succeeds clears it, so finance always sees open obligations.
6. **Add guardrails.**
   - A dashboard of saga counts by state and age.
   - An alert when any `ManualResolution` case ages past its SLA.
   - A weekly reconciliation of refunds owed against refunds paid.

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
| Error classification | Stops infinite retries | Every PSP code needs mapping and upkeep |
| Alternative compensations | Most cases close automatically | Each rung needs its own idempotency, audit and fraud checks |
| Human queue | Handles the truly odd cases | Staffing, plus an SLA to meet |
| Liability posted up front | Finance sees what is owed | An extra ledger entry per cancellation |

Store credit is the cheapest rung. It may not be acceptable as a *default*, which is a question for legal and product.

#### Follow-up question and quick answer

> **Follow-up:** Can the system simply default to store credit when the card refund fails?
>
> **Quick answer:** That's a legal and product decision, not a technical one. In many places you can't impose credit in place of a cash refund, so offer it and let the customer choose. The saga's job is to record the obligation, present the options, and make every option idempotent and auditable.

> 🔗 **Go deeper:** [Pattern: Compensating Transaction](#dp-saga/h-pattern-compensating-transaction) · [Transient vs permanent: the classification table](#messaging-failures/h-transient-vs-permanent-the-classification-table) · [Dead-letter queues: the lost-property office](#messaging-failures/h-dead-letter-queues-the-lost-property-office)

### Q204. Two-phase commit across Azure SQL and Cosmos DB

> **Scenario.** A UK retail bank's architecture board wants two-phase commit across a new ledger service on Azure SQL Database and a card-authorisation service on Azure Cosmos DB, because "money must be atomic". Settle the debate: two-phase commit, a saga with a pivot step, or one ledger boundary. Which do you choose and why?

#### Architectural answer

**1. Root cause / core challenge**

The platform settles the first option. Two-phase commit (2PC) isn't available across these two stores:

- **Elastic database transactions** use 2PC, but only across databases in Azure SQL Database. Learn states that other X/Open XA resource providers and databases outside SQL Database **can't participate**.
- **The DTC for Azure SQL Managed Instance** coordinates mixed environments, but it targets a different service. And Learn documents no way for Cosmos DB to join an external coordinator.
- **Cosmos DB's ACID scope** is one logical partition key in one container. A transactional batch is limited to 100 operations, a 2 MB payload and 5 seconds of execution.

Even where 2PC exists, it couples availability. Locks are held across both participants while the coordinator decides, and a coordinator failure leaves them in doubt.

The real flaw is in the board's premise. "Money must be atomic" is about the **ledger invariant**: balances, holds and postings always agree. That needs atomicity in **one** place. It doesn't need atomicity across the authorisation service's session data. Card schemes already work as a saga: an authorisation hold, then clearing, then settlement.

**2. Production architectural fix**

**Recommendation: one ledger boundary for money, with a saga and an outbox around it.**

1. **Make the ledger the only owner of balances and holds.** The card-authorisation service calls the ledger synchronously to place a hold. The ledger checks available funds, records the hold and writes an outbox row, all in one local Azure SQL transaction. That makes the hold a semantic lock that is atomic where it matters.
2. **Keep Cosmos DB for what it suits:** authorisation requests, device and merchant context, and risk features. No balance is authoritative there. The authorisation record and its outbox event share one logical partition (for example `/authId`) and are written in one transactional batch. The change feed relays the event to Service Bus.
3. **Run a saga for the life cycle, with the pivot in the right place.**
   - The hold is compensable: release it on decline, reversal or expiry.
   - **Posting the cleared amount** is the pivot, done in the ledger's own transaction.
   - Notifications and analytics come after it and are retryable.
4. **Make every call idempotent.** Hold requests carry the scheme's authorisation reference as the idempotency key, under a unique constraint in the ledger.
5. **Scale without 2PC.** Shard the ledger by account, so every hold and posting stays a single-shard transaction. For the rare internal transfer between shards, elastic transactions within Azure SQL Database are legitimate, or a two-step transfer through a suspense account.
6. **Add guardrails.**
   - Continuous reconciliation of holds against authorisations, and alerts on any drift.
   - Hold expiry enforced by the ledger, not by the caller.
   - A runbook for authorisations that time out in doubt.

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
| Two-phase commit | Rejected | Not supported between these stores, and it would couple availability and lock time |
| Saga across both stores as peers | Possible, but weaker | Every money step is compensable, so dirty reads of available balance are possible |
| One ledger boundary plus saga | **Chosen** | Money invariants are local ACID, and everything else is eventually consistent |

The cost is a synchronous dependency: authorisation latency includes a ledger round trip. Choose differently only if the scheme's response deadline can't absorb that latency, and then by moving holds into a ledger shard placed near authorisation, not by adding 2PC.

#### Follow-up question and quick answer

> **Follow-up:** Routing every authorisation through one SQL ledger sounds like a latency and availability bottleneck. Isn't it?
>
> **Quick answer:** Only if it's one database. Shard by account so each hold is a single-row conditional update on one shard, and scale out shards for volume. Define a stand-in policy (for example, approve below a limit) for when the ledger is unreachable, with the authorisation saga reconciling afterwards. That is a business-approved degradation, not a distributed lock.

> 🔗 **Go deeper:** [Saga vs two-phase commit vs outbox](#dp-cheatsheet/h-saga-vs-two-phase-commit-vs-outbox) · [Why distributed transactions will not save you](#messaging-outbox/h-why-distributed-transactions-will-not-save-you) · [6. Variant A: Cosmos DB, where the change feed is the relay](#messaging-outbox/h-6-variant-a-cosmos-db-where-the-change-feed-is-the-relay)

### Q205. Abandoned seat holds during an on-sale spike

> **Scenario.** A ticketing marketplace's seat-reservation saga holds seats for 10 minutes, but during a 50,000-user on-sale spike 30% of seats are held by sagas whose buyers abandoned checkout, and real buyers see "sold out". How do you redesign reservations, timeouts and semantic locks?

#### Architectural answer

**1. Root cause / core challenge**

A seat hold is a semantic lock, and this one has three defects.

- **It lasts too long for the work it protects.** Seats locked equals the rate of new holds multiplied by how long each lasts. A buyer who abandons blocks a seat for the full 10 minutes. With 50,000 people arriving for far fewer seats, abandoned holds quickly pin a large share of inventory. Illustratively, if buyers who complete do so in about 3 minutes, each abandoned hold costs more than three real checkouts' worth of seat time.
- **Its expiry lives in the wrong place.** Release depends on the saga's timeout firing. During the spike, timer and queue backlogs push releases well past 10 minutes. Learn's Durable Task guidance is explicit here: use inventory-side expiry to reclaim abandoned holds "even if the workflow never runs its cleanup". An expiry check in orchestrator code isn't atomic with confirmation.
- **The read model lies.** Availability counts a held seat as a sold one, so the page says "sold out" while 30% of seats are only promised.

To prove it:

- Plot hold outcomes (purchased, expired, released early) against hold age.
- Measure **release lag**: actual release time minus `expiresAt`, at p50 and p99, against orchestrator backlog.
- Count concurrent holds per user and per session.

**2. Production architectural fix**

1. **Change these before the next on-sale.**
   - Cap active holds to one basket per account.
   - Shorten the initial hold (illustratively to 4 minutes).
   - Show "all seats are currently held, check back in a few minutes" instead of "sold out" when held seats are greater than zero.
2. **Make expiry part of the lock.** Each seat row carries `holdId` and `holdExpiresUtc`. A claim is one conditional update that treats an expired hold as free. Confirmation must atomically check that the `holdId` still matches and that the hold hasn't expired. Expired holds are therefore released by the next buyer, with no sweeper on the critical path.
3. **Use short holds with earned extensions.** Each real step (seats chosen, details entered, payment started) extends the hold once, up to a hard cap. Starting payment extends far enough to cover strong customer authentication, so a paying buyer is never expired mid-payment.
4. **Release early on abandon signals.** Treat a `pagehide` beacon, an emptied basket, a session ending or leaving checkout as best-effort early release. Back each hold with a Service Bus scheduled message or a durable timer. Learn notes that scheduled-message activation and cancellation aren't mutually locked, so the release handler must check the hold's state, not trust that it was cancelled.
5. **Admit only what checkout can serve.** A waiting room hands out admission tokens at a rate matched to the seats left and to checkout throughput, so 50,000 people don't race for holds at once. The hot-inventory sharding is in [Q30](#sa-m01/h-q30-sharding-a-hot-seat-inventory-entity).
6. **Size the reservation service for churn, not sales.** Short holds mean more hold, extend and release operations per sale. Load-test with realistic abandonment, and partition seats by `showId` and block, so one section doesn't become a hot partition.
7. **Add guardrails.**
   - Alert on p99 release lag above 30 seconds (illustrative threshold).
   - Track the held-to-sold ratio and holds per identity (a bot signal).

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

- **Shorter holds** free inventory sooner, but slow buyers lose seats. Extensions and a payment-stage extension limit the pain.
- **Lazy expiry inside the claim** gives exact correctness with no sweeper, but stale holds stay visible in read models until something touches them. Show them as "may free up".
- **A waiting room** turns a stampede into a queue, but adds a component and a fairness policy to defend publicly.
- **More hold churn** raises write load and cost on the reservation store, so capacity-test it.

#### Follow-up question and quick answer

> **Follow-up:** Shorter holds won't stop bots that grab seats and keep extending them. What then?
>
> **Quick answer:**
>
> - Make extensions *earned* by server-side checkout progress, and cap the total hold time.
> - Bind holds to a verified account and an admission token, with one active basket per identity.
> - Add bot rules at the edge WAF, and flag accounts whose holds never convert so their admission priority drops.

> 🔗 **Go deeper:** [Deep dive 4: payment, expiry and the reserve → pay → confirm saga](#sd-case-flash-sale/h-deep-dive-4-payment-expiry-and-the-reserve-pay-confirm-saga) · [Pattern: Transaction types and isolation countermeasures](#dp-saga/h-pattern-transaction-types-and-isolation-countermeasures)

> **Coming next:** Q206–Q210 finish this section, then the transactional outbox, inbox and idempotency (Q211–Q218).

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
