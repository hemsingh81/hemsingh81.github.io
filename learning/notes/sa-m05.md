---
title: Module 5 answers · Microservices & Distributed System Patterns (Q201–Q250)
track: Solution Architect Interview Encyclopedia
date: 2026-12-09
summary: Full architectural answers to the Module 5 scenarios on sagas and compensation, outbox and idempotency, CQRS and event sourcing, service decomposition and migration, resilience patterns, and consensus, clocks and ordering, each with the root cause, the production fix, the trade-offs and a bar-raiser follow-up.
---

## In short

This page holds the full answers to Module 5 of the [Solution Architect Interview Encyclopedia](#sa-index-1). The questions cover sagas, compensation and distributed transactions; the transactional outbox, inbox and idempotency; CQRS and event sourcing; service decomposition, data ownership, BFF and strangler fig migration; resilience with circuit breakers, bulkheads and retries; and consensus, leader election, clocks and ordering.

**All 50 answers are here: Q201–Q250.** The titles are also listed in [Index Part 1](#sa-index-1/h-module-5-microservices-distributed-system-patterns-q201-q250), and the next module continues in [Module 6 answers](#sa-m06). Earlier modules: [Module 1 answers](#sa-m01) (compute and serverless), [Module 2 answers](#sa-m02) (AKS and containers), [Module 3 answers](#sa-m03) (cloud networking and hybrid) and [Module 4 answers](#sa-m04) (edge, load balancing and API gateways).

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

### Q206. Fourteen-service shipment saga with a cyclic loop

> **Scenario.** A logistics firm's choreographed shipment saga now spans 14 services; adding a customs-check step took three teams six weeks, and a cyclic event loop once produced 2 million messages in an hour. Do you move to orchestration, and how do you migrate while shipments are in flight?

#### Architectural answer

**1. Root cause / core challenge**

In choreography the workflow is never written down. It is the sum of 14 sets of subscriptions. Learn's Saga pattern names both symptoms: the workflow "can be confusing when you add new steps", and there is a "risk of cyclic dependency" between participants. [Q201](#sa-m05/h-q201-choreographed-travel-saga-with-no-state-owner) covers the basic choice between choreography and orchestration; this answer is about migrating a large saga that is already running.

- **Slow change.** Inserting customs between booking and dispatch meant a new upstream event, a re-subscribed dispatch service and a new customs service: three backlogs and a coordinated release for one business change.
- **The loop.** A service reacts to a generic event that its own downstream reaction re-emits. Routing handles `ShipmentUpdated` by re-planning and publishing `ShipmentUpdated`; customs re-screens and publishes it again. No message carries a causation ID or hop count, so no handler can tell it is hearing its own echo.
- **The broker can't stop it.** Service Bus dead-letters after `MaxDeliveryCount` (default 10), but that counts *failed* deliveries. Every loop message completes successfully. The built-in hop limit (`MaxTransferHopCountExceeded`, four hops) applies only to auto-forwarding chains, not to consume-and-republish.

2 million an hour is about 555 a second: a few shipments ping-ponging at full consumer speed. To prove it, count messages per `shipmentId` per minute in Log Analytics, then graph event-type pairs (handled, published) for the top shipments. The cycle is a closed path.

**2. Production architectural fix**

1. **Install loop guards now, before any migration.**
   - Every message carries `CorrelationId` (the shipment), `CausationId` (the message that caused it) and a `Hop` count in application properties.
   - Handlers propagate them and increment `Hop`. Above a ceiling (illustratively 25), they dead-letter with reason `LoopSuspected`.
   - Replace generic `ShipmentUpdated` with specific facts (`RouteReplanned`, `CustomsHeld`). Learn lists generic events as a microservices antipattern.
2. **Move to orchestration.** A shipment process manager whose instance ID is the `shipmentId` owns sequence, deadlines and compensation. On Azure that is Durable Functions with Durable Task Scheduler; fan-out and versioning are in [Q26](#sa-m01/h-q26-hierarchical-fan-out-for-200-000-policies) and [Q24](#sa-m01/h-q24-rescuing-a-non-deterministic-orchestration-deploy). Participants become command handlers that reply to the orchestrator, not to each other. Adding customs becomes one orchestrator change plus the customs handler.
3. **Migrate with a strangler, by version flag.**
   - Stamp `sagaVersion` on the correlation context when a shipment is created: `1` for choreography, `2` for orchestration.
   - New shipments start on the orchestrator by cohort (one lane first), behind a feature flag.
   - Each participant routes on the flag. A version 1 message keeps the old reactive handler. A version 2 shipment is touched only by commands from the orchestrator.
   - In-flight version 1 shipments finish under choreography. Never move one mid-saga: its state is spread over 14 stores.
   - Track non-terminal version 1 shipments. When the count reaches zero, plus the longest shipment duration, delete the version 1 subscriptions.
4. **Add guardrails.** Alert on message rate per correlation ID and on `LoopSuspected` dead-letters. Fail a contract test when a handler publishes an event type it also consumes.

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
| Orchestration | One place to add a step, queryable state, no cycles by construction | A new runtime to operate and version |
| Version-flag strangler | No big-bang cutover, live shipments untouched | Two code paths in 14 services until the drain ends |
| Hop count and causation IDs | Stops any future loop within seconds | Every producer must propagate headers |

Choreography is still fine for short, linear flows of two or three services, and for fan-out *after* the pivot (notifications, analytics) where nothing reacts back into the saga.

#### Follow-up question and quick answer

> **Follow-up:** A version 1 shipment gets stuck during the drain because a participant was already switched to command-only. What now?
>
> **Quick answer:** That is why participants keep the version 1 handler until the drain count reaches zero. For stragglers, rebuild the last completed step from participant state and start an orchestration there (`adopt-{shipmentId}`), which is safe only because every step is idempotent on the shipment ID.

> 🔗 **Go deeper:** [Choreography vs orchestration](#messaging-failures/h-choreography-vs-orchestration) · [Why "just retry" turns into an infinite loop](#messaging-failures/h-why-just-retry-turns-into-an-infinite-loop) · [Q22. Walk me through executing a Strangler Fig migration.](#services-interview-senior/h-q22-walk-me-through-executing-a-strangler-fig-migration)

### Q207. Isolation countermeasures for controlled-medicine stock

> **Scenario.** A pharmacy chain's prescription-fulfilment sagas run concurrently; two sagas both read one unit of a controlled medicine as in stock and both dispense, and nightly reconciliation finds 0.1% negative stock. Sagas give you no isolation, so which countermeasures do you apply, and at which step?

#### Architectural answer

**1. Root cause / core challenge**

Each saga step commits locally, so there is no isolation across the saga. Learn's Saga pattern lists the three anomalies this creates, and all three are present:

- **Lost update.** Sagas A and B both read `qty = 1`. Each later writes `qty = 0` (or subtracts blindly, giving −1).
- **Fuzzy (nonrepeatable) read.** The check runs at step 1 and the decrement at step 5. The value changed in between, but the saga acts on the first read.
- **Dirty read.** A saga reads stock that another saga has released as a compensation still in progress, or a returned unit whose return is later reversed. It sees state that may not survive.

Learn's Durable Task guidance names the core error: a `CheckStock` result of "available" is "a historical observation, not a reservation". Checking twice doesn't help unless the check and update are atomic.

To prove it, join each negative-stock line to its dispense records. The two sagas should overlap, with both stock reads before either decrement, clustered on low-stock lines.

**2. Production architectural fix**

Assign each countermeasure to a specific step:

| Step | Countermeasure |
|---|---|
| 1. Validate prescription | Read-only; no stock decision is made here |
| 2. **Reserve stock** | Conditional decrement plus semantic lock, in one local transaction |
| 3. Pharmacist clinical check | None needed: the unit is already reserved |
| 4. Payment or exemption | Compensable: release the reservation on failure |
| 5. **Dispense (pivot)** | Reread value: confirm the reservation is still valid and unexpired, atomically |
| 6. Register entry, notify | Retryable and idempotent; version file |

1. **Reserve first, atomically.** Make reservation the first write step, and make it a conditional decrement (`WHERE Available >= @qty`). That is a **semantic lock**: a `Reservation` row in state `Held` with an expiry. Use deltas, not "set to value", so updates are **commutative**. On Cosmos DB, the equivalent is optimistic concurrency: send the item's `_etag` in `if-match`, and on HTTP 412 reread and retry.
2. **Take a pessimistic view of availability.** Other sagas and the shelf display read `Available`, which already excludes held units. A compensation that releases stock can only make more available, never less, so no saga over-promises on a dirty read.
3. **Reread at the pivot.** Dispense consumes the reservation with a conditional update on `ReservationId` and `ExpiresUtc`. If the hold has expired, re-reserve or stop. Never dispense on an old read.
4. **Keep a version file.** An append-only stock-movement log per branch and product (reserve, release, dispense, receipt), each entry with a sequence number. It detects out-of-order or duplicate movements and is the evidence trail for the controlled-drugs register.
5. **Choose by value.** Learn's last countermeasure picks the concurrency mechanism by business risk. Controlled medicines always take the strict path. Low-risk retail lines can accept an occasional "out of stock at collection".
6. **Make negative stock impossible.** Add `CHECK (Available >= 0)` as a backstop. Reconciliation becomes a safety net that should find zero: alert on any discrepancy at once.
7. **Report to the regulator.** Each reserve, release and dispense records the pharmacist and the prescription. Run the existing 0.1% backlog through the discrepancy-reporting process your jurisdiction requires.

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

The seat-hold version of the same lock, with expiry inside the claim, is in [Q205](#sa-m05/h-q205-abandoned-seat-holds-during-an-on-sale-spike).

**3. Key trade-offs**

- **Reserve-first** turns the race into a clean "out of stock" at step 2. The cost is units held by abandoned prescriptions until expiry.
- **The conditional update** serialises writes on one stock row. For very high demand on one product, shard stock into buckets, as in [Q30](#sa-m01/h-q30-sharding-a-hot-seat-inventory-entity).
- **Expiry** needs an atomic release path, or held stock leaks.
- **Choosing by value** means two code paths. Keep the strict one for anything regulated.

#### Follow-up question and quick answer

> **Follow-up:** Why not take a Redis distributed lock on the product before the saga starts?
>
> **Quick answer:** The lock lives apart from the data. A lease that expires during a pause, or a failover, lets two holders proceed, so you would still need fencing at the database. The conditional update *is* the lock, held by the system of record, and it costs no extra dependency.

> 🔗 **Go deeper:** [Pattern: Transaction types and isolation countermeasures](#dp-saga/h-pattern-transaction-types-and-isolation-countermeasures) · [Saga vs two-phase commit vs outbox](#dp-cheatsheet/h-saga-vs-two-phase-commit-vs-outbox)

### Q208. Central orchestrator turned distributed monolith

> **Scenario.** A SaaS billing platform's central saga orchestrator has grown to 40 step types that every team edits; its releases block three teams, and its 25-minute outage last month halted all customer onboarding. How do you stop the orchestrator becoming a distributed monolith without sliding back into choreography chaos?

#### Architectural answer

**1. Root cause / core challenge**

Orchestration wasn't the mistake. *One* orchestrator for every process was. Three couplings followed:

- **Logic coupling.** Steps contain domain rules: tax branches, proration maths, provisioning retries. So every domain change is an orchestrator change, and three teams queue for one deployable. That is Conway's law in reverse: the code forces teams to coordinate.
- **Release coupling.** One app, one pipeline. A risky invoicing change and a trivial onboarding fix ship together or not at all.
- **Availability coupling.** One app and one task hub. When the runtime went down for 25 minutes, onboarding stopped even though nothing in onboarding had changed.

Learn's Saga page lists the drawback: the orchestrator "introduces a point of failure". The fix is to shrink each failure domain, not to remove orchestration.

To prove it:

- Count commits to the orchestrator per team per month, and measure pipeline wait time.
- Count steps whose code branches on domain fields rather than on step outcomes.
- Lay the incident timeline over onboarding starts. Starts should drop to zero while the onboarding services were healthy.

**2. Production architectural fix**

1. **Isolate onboarding first.** It is the revenue path. Give it its own function app and its own task hub. Put a Service Bus queue in front of orchestration starts, so the API accepts a sign-up and returns 202 even while the orchestration runtime is down. Starts then queue up rather than fail.
2. **Split by business process.** Use one orchestrator per process (onboarding, plan change, invoice run, dunning), each owned by one team, in its own app and pipeline. Learn says sub-orchestrations "must be defined in the same app as the parent". So use sub-orchestrations *inside* a process, and use commands and replies over Service Bus (or the HTTP 202 polling pattern) *between* processes.
3. **Turn steps into contracts.** An activity becomes a thin adapter that sends `ProvisionTenant` or `CreateSubscription` and maps the reply. The domain service owns the rules, the schema and its versioning. Add consumer-driven contract tests in the domain team's pipeline. The orchestrator keeps only sequence, deadlines, compensation order and the pivot.
4. **Version in-flight instances.** Use Durable Functions orchestration versioning: set `defaultVersion` in `host.json` and branch on `context.Version`. The defaults are `versionMatchStrategy: CurrentOrOlder` and `versionFailureStrategy: Reject`, so old workers never run newer instances. Remove a legacy branch only after querying shows no running instances on it ([Q24](#sa-m01/h-q24-rescuing-a-non-deterministic-orchestration-deploy)).
5. **Size the runtime's blast radius.** Durable Task Scheduler supports several task hubs per scheduler, but Learn notes they "share the same resources", so a busy hub affects its neighbours. Give onboarding its own scheduler. Check the current docs for zone-redundancy options before you promise an availability target.
6. **Stop the drift back to choreography.**
   - Domain services never subscribe to each other's events to drive a process. Only orchestrators issue commands.
   - Events still go out for fan-out after the pivot (analytics, email).
   - Record an architecture rule: "a process has exactly one owner and one orchestrator".
   - A platform team owns the template, the versioning lint and the dashboards, not the processes.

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
| Orchestrator per process | Independent releases and failure domains | More apps, task hubs and dashboards |
| Steps as contracts | Domain teams change rules without touching orchestration | Schema versioning and contract tests |
| Queue in front of starts | Onboarding accepts work during an outage | Asynchronous status UX for sign-up |
| Separate scheduler for onboarding | Isolation from noisy hubs | Extra cost; shared schedulers are cheaper |

Choose a shared orchestrator only while one team owns every process.

#### Follow-up question and quick answer

> **Follow-up:** Onboarding needs a billing account created mid-flow. Isn't calling the billing process from onboarding just coupling again?
>
> **Quick answer:** It is a dependency on a *contract*, not on billing's orchestrator code. Onboarding sends `CreateBillingAccount` and waits for a reply under a durable timer. Billing can redeploy or restructure freely as long as the command and reply schemas stay compatible.

> 🔗 **Go deeper:** [The distributed monolith: the worst of both worlds](#services-breaking-monolith/h-the-distributed-monolith-the-worst-of-both-worlds) · [Pattern: Orchestration](#dp-saga/h-pattern-orchestration) · [8. Other orchestration options on Azure](#messaging-failures/h-8-other-orchestration-options-on-azure)

### Q209. Tamper-evident saga log for card reversals

> **Scenario.** A payments company's saga compensations reverse card captures by updating the original records in place, and the PCI DSS assessor and the financial regulator both flag that no evidence of the failed attempt or its reversal survives. How do you redesign the saga log to be auditable and tamper-evident?

#### Architectural answer

**1. Root cause / core challenge**

The compensation was built as an *undo*: `UPDATE Capture SET Status = 'Reversed'`. That destroys the only record that a capture happened, and when, and why it was reversed. Learn's Compensating Transaction pattern frames compensation differently. It doesn't "necessarily return the system data to its state at the start". It is a new business action, and you must be able to "correlate and audit both the original operation and its compensation end-to-end". (For reversals that can't succeed at all, see [Q203](#sa-m05/h-q203-compensations-that-can-never-succeed).)

Two separate gaps:

- **No evidence.** Mutable state rows keep only the latest value. Failed attempts, retries and the reversal's PSP reference are lost.
- **No tamper evidence.** Even an audit table is only as trustworthy as the most privileged user who can edit it.

PCI DSS expects audit trails that link actions to individuals, are protected from modification and are retained. It also expects stored card data to be minimised and unreadable. Map the exact requirement numbers with your QSA, not from memory.

To prove it, pick 20 reversed captures and try to reconstruct, from data alone, who or what triggered each step, the failure reason and the PSP references. Most can't be reconstructed.

**2. Production architectural fix**

1. **Stop the bleeding.** Revoke `UPDATE` and `DELETE` on capture tables from the application identity. Turn on database auditing if it isn't on, and preserve the logs you already have.
2. **Model money as a ledger.** A `Capture` row is never changed. A refund or void is its **own record** (`Reversal`), referencing `CaptureId`, with its own PSP reference, reason and actor. Status is derived, or held in a projection.
3. **Add an append-only saga log.** Every step *attempt* is an entry: saga ID, sequence, step, attempt number, outcome, error code, correlation and causation IDs, actor, time. Failed attempts are evidence, so log them too.
4. **Make it tamper-evident with Azure SQL ledger.**
   - Create the log and `Reversal` as **append-only ledger tables**. Learn: they "block updates and deletions at the API level", and a ledger table "can't be reverted" to a normal table.
   - Use an **updatable ledger table** for the status projection, so every prior value lands in its history table.
   - Ledger hashes transactions with SHA-256 into chained blocks. Turn on **automatic digest storage**: digests are uploaded every 30 seconds when there are transactions, to Blob Storage or Azure Confidential Ledger. On Blob, set an immutability policy that allows protected append writes, and **lock** it. A locked time-based policy can't be deleted or shortened. Learn says Confidential Ledger gives a stronger guarantee against privileged administrators.
   - Schedule `sys.sp_verify_database_ledger_from_digest_storage` (Elastic Jobs or Azure Automation), and alert on failure. Check that the digest locations haven't been pointed at unprotected storage.
5. **Keep card data out.** The log holds the PSP token, a masked PAN or last four, and scheme references. It never holds a full PAN or CVV. That keeps the evidence store small in scope and safe to retain. Confirm scope with the QSA.
6. **Export evidence.** Write periodic evidence packs to a container with a locked time-based retention policy. Learn notes Cohasset's assessment of Blob WORM against SEC 17a-4(f) and similar rules. Add legal holds for disputes.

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

Shape only: check the current docs for column types that ledger tables don't support.

**3. Key trade-offs**

- **Append-only** means mistakes are corrected by new entries, never edits. Operations staff need tooling and training for that.
- **Ledger** adds storage (history tables) and verification cost. Learn calls verification resource-intensive, so run it off-peak or per table.
- **Confidential Ledger or Blob WORM:** the stronger guarantee against administrators versus a cheaper, simpler store.
- **Locked retention** is irreversible. Test the policy unlocked first, briefly.

#### Follow-up question and quick answer

> **Follow-up:** A customer exercises a right to erasure. How do you honour that when the log is immutable?
>
> **Quick answer:** Design for it up front. The log holds pseudonymous IDs and tokens, and personal details live in a separate mutable store keyed by customer ID, which you can erase. Where retention law requires keeping the financial record, that legal basis usually overrides erasure for those fields. Confirm with your DPO.

> 🔗 **Go deeper:** [Pattern: Compensating Transaction](#dp-saga/h-pattern-compensating-transaction) · [Q58. Design PulseStream's payment ledger](#sd-interview-tier3/h-q58-design-pulsestream-s-payment-ledger-purchases-creator-payouts-refunds-and-fees-with-double-entry-accounting-and-reconciliation)

### Q210. One booking database or a saga for car rental

> **Scenario.** A greenfield car-rental platform with eight engineers and 400 bookings a minute must choose between sagas across fleet, pricing and reservation services, or one transactional booking service on a single Azure SQL database. Which do you pick, and what evidence would make you change your mind?

#### Architectural answer

**1. Root cause / core challenge**

The deciding invariant is **no car is booked twice for overlapping periods**. That check-and-claim across fleet availability and the reservation must be atomic. In one database, it is one local transaction. Split across services, it becomes a saga, with every anomaly from [Q207](#sa-m05/h-q207-isolation-countermeasures-for-controlled-medicine-stock): holds, expiry, compensation, reconciliation. You would be building isolation by hand to solve a problem you created.

The numbers don't force a split either:

- **Throughput.** 400 bookings a minute is about 7 a second. Illustratively, each booking is a few row writes in one short transaction, which is ordinary work for a single relational database. Prove it with a load test at a multiple of peak rather than quoting limits.
- **People.** Eight engineers is one or two teams. Learn's microservices guidance lists complexity, testing across dependencies, data integrity, DevOps maturity and "skill set" as costs. Each service adds a pipeline, on-call and contract versioning.
- **Pricing.** Pricing doesn't need to join the write. Learn's Durable Task guidance separates them: "Define price and quote validity separately".

**2. Production architectural fix**

**Recommendation: a modular monolith with one Azure SQL database and local ACID transactions.**

1. **Use modules with owners.** Create `Fleet`, `Reservation` and `Pricing` modules, each with its own schema and its own database user that can write only its own tables. Modules call each other through in-process interfaces, not cross-schema joins. Architecture tests in CI fail on boundary violations.
2. **Make pricing a quote with an expiry.** `GetQuote` is a read that returns `quoteId`, price and `validUntil`. The booking transaction checks that the quote is unexpired and copies the price onto the booking. Pricing never takes part in the transaction.
3. **Book in one transaction.** Lock the car's row, check for overlaps, insert the booking, insert an outbox row, commit. Bookings for the same car serialise; different cars don't contend.
4. **Make it idempotent.** Each booking request carries an idempotency key, protected by a unique constraint ([Q202](#sa-m05/h-q202-crash-safe-payout-steps-and-idempotent-transfers)).
5. **Build in the seams for a cheap split later.**
   - Use no foreign keys across module schemas, only IDs.
   - Add an outbox table from day one. Notifications, invoicing and analytics consume events, never tables.
   - Put correlation IDs on every request.
   - Keep each module deployable behind its interface, so extracting one is a strangler step, not a rewrite.
6. **Scale before splitting.** Put search and availability browsing on a cache or a read replica. Scale up the database tier as load-test evidence demands.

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

**Evidence that would change the decision:**

| Signal | What you would do |
|---|---|
| Pricing needs very different scaling, such as heavy compute per quote | Extract pricing first. It is read-only, so no saga is needed |
| The team grows past two or three, and releases block each other | Extract the module with the most independent change |
| A module needs its own release cadence or compliance boundary | Split it along the existing schema seam |
| Fleet data moves to a separate system of record (telematics vendor, franchise partners) | Now a saga is forced. Reserve with holds against that system |
| Load tests show database contention that scale-up and read offload can't fix | Partition by region or depot, still one transaction per booking |

The cost of the monolith is one deployable and one database failure domain. Mitigate that with zone-redundant configuration and blue-green deployment rather than a split.

#### Follow-up question and quick answer

> **Follow-up:** Search traffic is 50 times booking traffic. Doesn't that force microservices?
>
> **Quick answer:** It forces a read path, not a saga. Serve search from a cache or read replica, or a separate search index fed from the outbox. Extract it as its own service if it needs its own scaling. Bookings stay one transaction.

> 🔗 **Go deeper:** [The middle path: the modular monolith](#services-breaking-monolith/h-the-middle-path-the-modular-monolith) · [Pattern: Modular monolith](#dp-modular-monolith-ddd/h-pattern-modular-monolith) · [2. Choosing a distributed transaction strategy](#dp-cheatsheet/h-2-choosing-a-distributed-transaction-strategy)

## Transactional outbox, inbox and idempotency (Q211–Q218)

### Q211. Dual writes that lose and invent orders

> **Scenario.** An e-commerce order service commits the order to Azure SQL Database and then publishes "OrderPlaced"; after a pod restart storm, 1,800 orders have no fulfilment and 300 events describe orders that rolled back. What is the root cause, and how does a transactional outbox fix both halves of the problem?

#### Architectural answer

**1. Root cause / core challenge**

This is the **dual-write problem**: one business action writes to two systems that share no transaction. There is no distributed transaction between Azure SQL Database and Service Bus:

- **Service Bus transactions** group operations against Service Bus entities only. Learn says database calls in your code don't enlist in that scope.
- **Elastic transactions** span Azure SQL databases only ([Q204](#sa-m05/h-q204-two-phase-commit-across-azure-sql-and-cosmos-db)).

So any crash between the two writes leaves one done and the other not. The two halves come from two code paths:

- **1,800 lost events.** "Commit, then publish." The pod was killed after the commit and before the send, or the send failed and its retry lived only in memory.
- **300 ghost events.** Some path published *inside* the open transaction, for example a domain-event dispatcher that fires on `SaveChanges` before `Commit`. The transaction then rolled back: a deadlock victim, a constraint failure or a pod killed mid-transaction.

Swapping the order only swaps which half you get.

To prove it:

- Anti-join committed orders in the window against the `OrderPlaced` IDs fulfilment received. Expect 1,800, clustered at pod termination times.
- Reverse it: event `orderId`s with no row in `Orders`. Expect 300, lined up with rollbacks (error 1205 for deadlock victims) and SIGTERM times.

**2. Production architectural fix**

1. **Reconcile.** Re-publish the 1,800 from SQL with a deterministic `MessageId`. For the 300, send `OrderVoided` and cancel any picks.
2. **Write an outbox row in the same transaction.** Insert the order and an `Outbox` row in one Azure SQL transaction. No commit means no row, so no ghost. A commit means the row survives any crash, so no lost event. The request path never calls Service Bus. This is [Q202](#sa-m05/h-q202-crash-safe-payout-steps-and-idempotent-transfers)'s rule: persist intent before the side effect.
3. **Run a relay.** A background worker reads unpublished rows in `Id` order, sends each with `MessageId` set to the outbox `Id`, then marks it published. A crash between send and mark causes a resend, so delivery is **at least once**, never at most once.
4. **Use duplicate detection as a helper.** Enable it on the topic (Standard and Premium only). Service Bus drops a repeated `MessageId` within the history window: 10 minutes by default, configurable from 20 seconds to 7 days. A larger window costs throughput. On partitioned entities, uniqueness is `MessageId` plus partition key. It catches relay resends inside the window, not consumer redelivery.
5. **Make consumers idempotent.** Fulfilment keeps an inbox table with a unique key on (consumer, `MessageId`), committed with the pick. Learn's Idempotent Consumer pattern warns that broker deduplication doesn't replace this.
6. **Add guardrails.**
   - An alert on the age of the oldest unpublished row.
   - A nightly reconciliation of orders against events.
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

- **Latency.** Events arrive one relay cycle later, which fulfilment can tolerate.
- **Operations.** The relay must be monitored, kept single-writer per stream ([Q214](#sa-m05/h-q214-three-relay-replicas-and-one-writer-per-subscriber)) and cleaned up after ([Q212](#sa-m05/h-q212-outbox-relay-polling-a-90-million-row-table)).
- **Duplicates.** You swap lost and ghost events for duplicates, and every consumer pays for an inbox. That's the right trade, because duplicates can be made harmless.
- **When to skip it:** when the event is a derived notification you can rebuild from the database by polling.

#### Follow-up question and quick answer

> **Follow-up:** Why not wrap the insert and the send in a `TransactionScope`?
>
> **Quick answer:** Because nothing coordinates them. Service Bus transactions cover Service Bus operations only, and Learn says database work doesn't enlist in that scope. At best it fails, and at worst you get two independent commits that look atomic in code. The outbox turns two writes into one.

> 🔗 **Go deeper:** [The four outcomes](#messaging-outbox/h-the-four-outcomes) · [4. Duplicate detection as a second net](#messaging-outbox/h-4-duplicate-detection-as-a-second-net) · [Saga vs two-phase commit vs outbox](#dp-cheatsheet/h-saga-vs-two-phase-commit-vs-outbox)

### Q212. Outbox relay polling a 90-million-row table

> **Scenario.** A media-streaming firm's outbox relay polls a 90-million-row outbox table every 200 ms; polling alone holds database CPU at 70%, and publish lag reaches 4 minutes at evening peak. How do you redesign the relay, the table's indexing and its clean-up lifecycle?

#### Architectural answer

**1. Root cause / core challenge**

A poll costs what it *touches*, not what it *returns*. Published rows were never removed, and the "unpublished" query (`WHERE PublishedUtc IS NULL ORDER BY Id`) has no narrow index to seek and scans a 90-million-row clustered index. At 5 polls a second per replica, that is 432,000 scans a day per replica even when the answer is empty.

The lag has a second cause. The relay sends and marks **one row at a time**, so its throughput is capped by round trips. At evening peak, inserts outpace it and the backlog grows to 4 minutes. Meanwhile, polling burns CPU that order writes need.

To prove it:

- Query Store ranks the poll query top by total CPU, with high logical reads per execution and a Clustered Index Scan in the plan.
- Plot the insert rate against the publish rate. They cross at peak, and the age of the oldest unpublished row climbs from that point.

**2. Production architectural fix**

1. **Add a filtered index now.** Index `Id` `WHERE PublishedUtc IS NULL`. Rows leave the index when they're marked published, so it stays tiny however big the table gets. Writers need the SET options that filtered indexes require (see `CREATE INDEX`). The cleaner long-term shape is a small `OutboxPending` table that the relay deletes from after publishing, with history kept elsewhere if you need it.
2. **Claim and send in batches.** Lease a batch of up to 500 rows in one statement, send them with `ServiceBusMessageBatch`, then mark them in one statement. Azure SQL Database runs read committed snapshot, and under it `READPAST` alone doesn't skip locked rows. Learn says it does skip them when combined with a locking hint such as `UPDLOCK`.
3. **Poll adaptively.** If a batch comes back full, loop at once. If it comes back empty, back off from 200 ms to about 2 seconds (illustrative).
4. **Push only if you need it.**
   - **Change tracking** is supported on Azure SQL Database. It records only the primary key and operation type, in the same transaction, so the relay still polls `CHANGETABLE`, cheaply.
   - **CDC** on Azure SQL Database uses a scheduler that captures every 20 seconds and cleans up hourly. Neither interval can be changed. It needs S3 or higher on DTU (any vCore tier) and turns off ADR's aggressive log truncation. Learn gives no latency SLA and says subsecond latency isn't supported. That's fine for a Debezium feed, too slow for this one.
5. **Clean up continuously.** Delete published rows in batches of a few thousand on a schedule. Better still, partition the table by day and truncate old partitions, which is metadata-only. Drain the existing backlog off-peak, watching log use.
6. **Measure lag as an SLO.** Track pending count, oldest-unpublished age and publish rate, and alert when the oldest age passes, say, 30 seconds (illustrative).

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

The lease column keeps no transaction open across the send; a crashed relay's rows become claimable after 30 seconds.

**3. Key trade-offs**

| Choice | Gain | Cost |
|---|---|---|
| Filtered index | An immediate drop in CPU | Writers need the right SET options; one more index to maintain |
| Separate pending table | Always small, and simple to reason about | A schema change, and history moves elsewhere |
| Competing `READPAST` claims | Throughput scales across replicas | Per-key ordering is lost unless each key range has one owner |
| Change tracking or CDC | No polling of the base table | CDC adds a 20-second floor, log pressure and limits on online index operations |
| Partition truncation | Metadata-only cleanup | A partition scheme to design and maintain |

#### Follow-up question and quick answer

> **Follow-up:** Would you replace the relay with CDC and Debezium into Event Hubs?
>
> **Quick answer:** Only if you need a full change stream for analytics or Kafka consumers anyway. On Azure SQL Database, CDC captures on a fixed 20-second scheduler with no latency SLA, and it disables aggressive log truncation. For a near-real-time feed, a small, well-indexed pending table is simpler and faster.

> 🔗 **Go deeper:** [Polling or log tailing?](#messaging-outbox/h-polling-or-log-tailing) · [10. Cleanup and retention](#messaging-outbox/h-10-cleanup-and-retention) · [11. Monitor the outbox like a queue](#messaging-outbox/h-11-monitor-the-outbox-like-a-queue)

### Q213. Cosmos DB outbox that never sees deletes

> **Scenario.** A retail team moves its outbox to Azure Cosmos DB and publishes from the change feed, but "OrderCancelled" never fires for deleted documents and warehouses keep picking cancelled orders. What is the hidden gap in the default change feed mode, and which designs close it?

#### Architectural answer

**1. Root cause / core challenge**

The team used a document **delete** as the cancellation signal. The default change feed mode, **latest version**, captures creates and updates only. Learn states that deletes aren't captured, and that a deleted item is no longer available in the feed. TTL expiries are invisible too. Nothing ever reached the relay, so nothing reached the warehouses.

A second gap sits behind it. Latest version mode gives only the **most recent** version of an item, so intermediate changes between reads can collapse. A relay that diffs states can miss transitions. The underlying mistake is treating storage mutations as the event contract.

To prove it:

- Count cancellation API calls (each one a document delete) against `OrderCancelled` messages on the topic. The second count is zero.
- The relay builds its processor with `GetChangeFeedProcessorBuilder`, which is latest version mode.

**2. Production architectural fix**

1. **Contain the damage.** Rebuild the cancellation list from API logs and publish `OrderCancelled` events with deterministic `MessageId`s. Warehouses re-check order status before picking until the backlog clears.
2. **Write explicit event documents.** A cancellation becomes "replace the order with `status: Cancelled`" plus "create an `OrderCancelled` event document". Both go in one **transactional batch** in the same logical partition. Learn caps a batch at 100 operations, a 2 MB payload and 5 seconds. The relay publishes only `type: domainEvent` documents, setting `MessageId` to the event `id` and `SessionId` to the partition key. That is the Azure Architecture Center's Cosmos DB outbox design.
3. **Soft-delete, then expire.** Never hard-delete an order as a business action. Set a deleted or cancelled flag plus a TTL, which Learn recommends for latest version mode: the change feed sees an update, and Cosmos DB purges the item later. Give event documents a TTL longer than your longest relay outage plus catch-up time. The Architecture Center suggests days, for example 10. Enable container TTL with a default of `-1`, so only items with their own `ttl` expire.
4. **Consider all versions and deletes mode as a safety net.** It captures creates, updates and deletes, including TTL deletes, which are flagged in metadata. Before you lean on it, know its limits:
   - **Status.** The Cosmos DB team announced it generally available on 2 June 2026, but the change feed processor page on Learn still calls it preview, so check the current docs and SDK versions (.NET processor 3.60.0 or later).
   - **Prerequisites.** API for NoSQL only, and continuous backup must be on.
   - **Retention.** You can read only within the continuous backup window: 7, 30 or 35 days by tier. A relay down for longer loses changes.
   - **Start point.** You can't start from the beginning or from a past time.
   - **Partition merge.** Accounts that have ever merged partitions aren't supported.
   - **Payload.** A delete record carries only `id` and partition key.
5. **Add guardrails.**
   - A design rule that deletes are never events.
   - A contract test for every state transition.
   - A change feed estimator alert when the backlog stops falling, set well below the event TTL.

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
| Explicit event documents | A precise, versionable contract that survives any feed mode | Extra RU per write; order and events must share a partition key |
| Soft delete plus TTL | Works in the default mode | Queries must filter out deleted items, and storage lingers until TTL |
| All versions and deletes | Catches every mutation, including stray deletes | Continuous backup cost, a bounded retention window, a thin delete payload, and Gateway-mode reads |

#### Follow-up question and quick answer

> **Follow-up:** Once all versions and deletes is on, can you drop the event documents?
>
> **Quick answer:** No. A delete record has no previous image, so the warehouse ID and the reason are gone. The feed is also bounded by the continuous backup tier, so a long relay outage loses events silently. Use it as an audit safety net; keep explicit events as the contract.

> 🔗 **Go deeper:** [6. Variant A: Cosmos DB, where the change feed is the relay](#messaging-outbox/h-6-variant-a-cosmos-db-where-the-change-feed-is-the-relay) · [Q36. How does the change feed work, and what are its two modes?](#db-interview-tier2/h-q36-how-does-the-change-feed-work-and-what-are-its-two-modes) · [The change feed: a container's own event log](#db-cosmos-modeling/h-the-change-feed-a-container-s-own-event-log)

### Q214. Three relay replicas and one writer per subscriber

> **Scenario.** A telecom's SIM-provisioning service runs three outbox relay replicas for availability; subscribers receive activation texts three times, and events for the same subscriber are published out of order. How do you make the relay highly available while keeping a single writer per subscriber stream?

#### Architectural answer

**1. Root cause / core challenge**

Availability was built as **three active readers with no ownership**. Each replica reads every pending row and publishes it, so every event goes out three times. If each send mints `MessageId = Guid.NewGuid()`, Service Bus duplicate detection can't help.

Even with row claiming, two replicas can publish *adjacent* events for the same subscriber at once. "Activate" from replica B can then reach the topic before "Provisioned" from replica A. Ordering is decided at the moment of **enqueue**, and nobody owns that moment for a given subscriber.

Naive leader election adds a third risk. A leader that stalls on a GC pause or a network partition can outlive its lease and keep publishing next to the new leader. That is split brain.

To prove it:

- Group sent texts by subscriber and activation. Each has three sends from three host names, with three different `MessageId`s.
- On the topic, per-subscriber sequence numbers don't match outbox `Id` order.

**2. Production architectural fix**

1. **Stop the harm.** Scale the relay to one replica for now. Make the SMS sender deduplicate on `subscriberId:activation:{orderRef}`, the same business-key rule as [Q25](#sa-m01/h-q25-replay-bugs-that-activate-sims-twice).
2. **Use stable message IDs.** Set `MessageId` to the outbox row `Id`, and size the duplicate-detection window to cover a relay failover. That's minutes, not the 7-day maximum, because a bigger window costs throughput.
3. **Partition the stream.** Assign each row `hash(subscriberId) mod 16` (16 is illustrative). Each partition has **one owner**, holding a blob lease of 15–60 seconds that it renews well before expiry. Replicas compete for partition leases and rebalance when one dies. This mirrors the Cosmos DB change feed processor, where a lease is owned by one instance at a time (defaults: acquire every 17 seconds, expire after 60, renew every 13). The owner publishes rows in `Id` order and sends the next only after the previous send is acknowledged.
4. **Fence stale leaders.** Each lease acquisition bumps an epoch in `RelayPartition (PartitionId, Epoch)`. "Mark published" runs only `WHERE Epoch = @myEpoch`, so a stale leader's write fails and it stops. A relay that fails to renew stops sending at once. Fencing protects the outbox state, but it can't recall a message already sent, so consumer deduplication stays.
5. **Keep the order downstream.** Put `SessionId = subscriberId` on every message. A session receiver holds an exclusive lock on its session and processes it first in, first out. Sessions are set when you create the queue or subscription, and need Standard or Premium. On a partitioned entity, the partition key must equal the session ID. A dead-lettered message that is resubmitted loses its place in the order.
6. **Defend the consumer.** The SMS sender keeps an inbox keyed on event `Id`, plus the last applied sequence per subscriber, and rejects stale events.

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

- **Single leader or partitioned leases.** A single leader is simplest and fine at moderate volume. Partitioned leases scale out but need rebalancing logic.
- **Failover gap.** A dead owner's partitions stall for roughly the lease expiry. That latency is the price of never having two writers.
- **Sessions.** They cap each subscriber's processing at one receiver at a time, and a slow session holds up only its own subscriber.
- **Partition count.** Too few causes hot partitions; changing it later needs a drain-and-switch.

#### Follow-up question and quick answer

> **Follow-up:** Why not keep three competing relays and rely on Service Bus sessions for order?
>
> **Quick answer:** Sessions preserve the order in which messages were *enqueued*. If two relays enqueue a subscriber's events in the wrong order, sessions faithfully deliver the wrong order. Order has to be established by a single writer per stream; sessions only keep it.

> 🔗 **Go deeper:** [Leader election with a Blob lease, plus an epoch for fencing](#sd-coordination/h-leader-election-with-a-blob-lease-plus-an-epoch-for-fencing) · [Ordering through the outbox](#messaging-outbox/h-ordering-through-the-outbox) · [Q29. How do Service Bus sessions work, and how do they affect concurrency?](#messaging-interview-production/h-q29-how-do-service-bus-sessions-work-and-how-do-they-affect-concurrency)

### Q215. Idempotency keys for a timed-out debit

> **Scenario.** A bank's mobile payments API times out after the debit has committed; the app retries and 600 customers are charged twice in one Friday evening. Design the idempotency-key contract: who generates the key, what it is stored with, how long it lives, and what the second call returns.

#### Architectural answer

**1. Root cause / core challenge**

A timeout is **ambiguous**. The client can't tell "never happened" from "happened, but the reply was lost". Here the debit committed, then the gateway or the mobile network dropped the response, and the app retried a non-idempotent `POST`. The server saw a new request and debited again.

Usual culprits:

- No key at all.
- A key minted per HTTP attempt inside the retry handler, not per payment.
- A key stored in a cache that commits separately from the ledger.
- A check-then-insert race when two retries arrive together.

To prove it:

- Pair debits with the same customer, payee and amount within seconds. Expect 600 pairs.
- Gateway logs show a 504 on the first request and a 201 on the second.
- Backend duration for the first request exceeds the gateway timeout.
- Check whether the `Idempotency-Key` header was absent or differed between attempts.

**2. Production architectural fix**

1. **Put customers right first.** Refund the 600 duplicates. Raise the gateway timeout above the backend's p99.9, and stop any gateway from retrying `POST`s.
2. **The client generates the key.** Create a UUID when the user confirms the payment, store it with the pending payment on the device, and reuse it across retries and app restarts. One key per **logical operation**, never per attempt. Send it in an `Idempotency-Key` header. The IETF httpapi draft is at -09 (November 2026), still an Internet-Draft, not an RFC, so treat its rules as convention.
3. **Store the key in the debit's transaction.** In the ledger's Azure SQL transaction:
   1. Insert `(ClientId, Key)` with a request fingerprint and `InProgress`.
   2. Post the debit.
   3. Update the record to `Completed` with the response.

   The primary key settles concurrent duplicates: one insert wins, and the other blocks, then fails with a key violation. If the transaction rolls back, no key remains, so a retry runs fresh. If the debit calls an external scheme, commit `InProgress` first and resolve in-doubt records ([Q202](#sa-m05/h-q202-crash-safe-payout-steps-and-idempotent-transfers)).
4. **Scope the key to the caller.** The key is unique per authenticated client or customer, never globally. The fingerprint is a SHA-256 hash of the method, the path and the canonical body (amount, currency, payee, source account).
5. **Define what the second call returns.**

| Case | Response |
|---|---|
| Key missing on `POST /payments` | 400 |
| Same key, different fingerprint | 422, as the draft recommends |
| Same key, first call still running | 409 with `Retry-After` |
| Same key, completed | The **original** status and body, the same `paymentId`, and no new debit |

6. **Set the key's lifetime.** Keep keys longer than the client's whole retry horizon, offline queueing included. If the app retries for up to 24 hours, keep keys for 7 days (illustrative), then purge in batches. The client must stop retrying before keys expire.
7. **Add guardrails.**
   - A chaos test that drops the response after the commit.
   - A replay-rate metric.
   - A daily duplicate-debit reconciliation.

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

- **Same-transaction storage** costs one extra write per payment, but it's the only design where the key and the money can't disagree.
- **Storing responses** adds storage, and sensitive response bodies need the same protection as the ledger.
- **A long retention window** is safer but means a bigger table. A short one reopens duplicates for slow, offline retries.
- **Returning 409 while in progress** pushes waiting onto the client. Holding the second request until the first finishes is friendlier, but it ties up server threads.

#### Follow-up question and quick answer

> **Follow-up:** What if the customer reinstalls the app, loses the key and pays again?
>
> **Quick answer:** Then it's a new logical operation, and the key can't help. Add a business-level guard: the same customer, payee and amount within a short window triggers an explicit "did you mean to pay twice?" confirmation instead of a silent second debit.

> 🔗 **Go deeper:** [Q29. Design idempotency keys for a payments API that must handle concurrent duplicates](#services-interview-senior/h-q29-design-idempotency-keys-for-a-payments-api-that-must-handle-concurrent-duplicates) · [Step 1: an idempotency table in Azure SQL](#services-resilience/h-step-1-an-idempotency-table-in-azure-sql) · [The rules for idempotency keys](#messaging-delivery/h-the-rules-for-idempotency-keys)

### Q216. Cross-tenant replay of cached idempotency keys

> **Scenario.** A multi-tenant SaaS platform keeps idempotency keys and cached responses in a shared Azure Managed Redis instance; a penetration tester replays a captured key with another tenant's token and receives the first tenant's invoice. What did the design miss, and how do you fix key scoping, request fingerprinting and durability?

#### Architectural answer

**1. Root cause / core challenge**

The store answered the wrong question. It asked "have I seen this key?" when the real question is "has *this caller* sent *this request* for *this operation* before?" Four things were missing:

- **Scope.** The Redis key was the client's `Idempotency-Key` header in one global namespace. Any valid token plus a captured key hit the same entry.
- **Fingerprint.** Nothing checked that the replayed body matched the original, so one key could stand for a different request.
- **Authorisation on the replay path.** The idempotency filter returned the stored response before the handler ran, and the tenant check lived in the handler. Authentication passed, so the cached body went out.
- **Durability.** Redis was the only record. Learn says the default eviction policy for Azure Managed Redis is `volatile-lru`: only keys with a TTL can be evicted, and every idempotency key has a TTL. Persistence (RDB snapshots, or AOF written about once a second) narrows the loss but doesn't close it, and Learn says data loss is possible when cache nodes fail. A lost key means a retry runs twice.

To prove it, repeat the replay in a test environment, check whether the idempotency filter is registered before `UseAuthorization`, and `SCAN` a sample of keys for a missing tenant prefix.

**2. Production architectural fix**

1. **Contain.** Turn off cached-response replay at once and flush the keyspace. Treat the finding as a personal data incident and size the exposure from logs.
2. **Scope the key from the token, never from the request.** Use `tenantId:principalId:method:routeTemplate:clientKey`, hashed with SHA-256 to bound its length. The tenant and principal come from validated claims (`tid`, `oid`), not from headers or the body.
3. **Fingerprint the request.** Store a hash of the canonicalised body and key parameters. The same key with a different fingerprint gets `422` and never a replay.
4. **Authorise before you replay.** Run authentication, then authorisation, then the idempotency check. On a hit, re-check that the caller may still read the resource, because permissions can be revoked. Better still, store a resource reference rather than the response body, and serve the replay through the normal authorised read path. If you must cache bodies, encrypt them with a per-tenant key so a mis-scoped read returns ciphertext. The same rule appears in API Management caching ([Q193](#sa-m04/h-q193-cached-quotes-leak-between-brokers)).
5. **Make the database the source of truth.** Keep an `Idempotency` row with a unique constraint on the scoped key hash, inserted in the same Azure SQL transaction as the invoice, with status `InProgress` or `Completed` ([Q202](#sa-m05/h-q202-crash-safe-payout-steps-and-idempotent-transfers)). Redis becomes a read-through fast path. An eviction or failover then costs one SQL lookup, not a duplicate invoice.
6. **Add guardrails:** a CI test that replays keys across tenants and principals, and alerts on fingerprint mismatches and on the cache's used-memory percentage.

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
| Per-principal scope | No cross-user collisions | A retry from a different service principal in the same tenant isn't deduplicated |
| Store a reference, not the body | Nothing sensitive in Redis | One extra read on replay |
| SQL as the source of truth | Survives eviction and failover | One more write in every command transaction |
| Fingerprint check | Stops key reuse for a different request | You must define canonical JSON and keep it stable |

Use tenant-level scope only when any user or job in the tenant may retry the same request.

#### Follow-up question and quick answer

> **Follow-up:** Why not just add the tenant ID to the Redis key and keep Redis as the only store?
>
> **Quick answer:** That fixes the leak but not the duplicates. Under `volatile-lru`, every TTL'd key can be evicted under memory pressure, and a failover can lose the latest writes. For invoices and payments the record that says "this was done" must commit with the thing that was done, and that means the database.

> 🔗 **Go deeper:** [How an idempotency key works](#services-resilience/h-how-an-idempotency-key-works) · [Azure Managed Redis: fast, and only as consistent as you design it](#sd-consistency/h-azure-managed-redis-fast-and-only-as-consistent-as-you-design-it) · [Q29. Idempotency keys for a payments API](#services-interview-senior/h-q29-design-idempotency-keys-for-a-payments-api-that-must-handle-concurrent-duplicates)

### Q217. Inbox table for a scaled-out points consumer

> **Scenario.** A supermarket loyalty programme's points consumer de-duplicates events with an in-memory set of processed IDs; after each scale-out from 4 to 20 instances, members are credited two or three times, costing about £40,000 a month. How do you design an inbox table that commits with the points change, and how long do you keep it?

#### Architectural answer

**1. Root cause / core challenge**

An in-memory set only remembers what *this process* has seen since *it* started. Every broker on Azure delivers at least once, and a scale-out is exactly when redelivery lands on a different process:

- **Event Hubs.** Partition ownership moves to the new instances. Learn says a new owner resumes "at the checkpoint" the last owner committed. Every event after that checkpoint is replayed to an instance whose set is empty.
- **Service Bus.** In peek-lock mode, a message whose lock expires or whose receiver closes before settling is redelivered (up to the max delivery count, 10 by default), often to another instance.

Going from 4 to 20 doesn't happen in one step. Instances arrive in waves and each wave triggers another rebalance, which is why members get credited two or three times rather than twice. Even one instance can double-credit after a crash, because the check and the credit aren't atomic with the checkpoint. The £40,000 is the scenario's figure.

To prove it, group `PointsLedger` by source event ID with `HAVING COUNT(*) > 1` and plot the duplicates against autoscale and partition-ownership events. They cluster in the minutes after each scale-out.

**2. Production architectural fix**

1. **Stop the bleeding.** Pin the instance count, and reverse duplicates with compensating ledger entries (never deletes), so the audit trail survives.
2. **Create the inbox table in the points database**, keyed on (`ConsumerName`, `MessageId`). Learn's Idempotent Consumer pattern puts the consumer identity in the key so one consumer can't suppress another.
3. **Commit the inbox row and the credit in one transaction, then acknowledge.** Insert the inbox row first. A duplicate fails the primary key (SQL error 2627), which the handler treats as "already done". A unique constraint, not a "check then insert", settles races between two instances. Key on the producer's stable event ID (for example CloudEvents `source` plus `id`), never on offsets, sequence numbers or lock tokens.
4. **Prefer natural idempotency where you can.** Put a unique constraint on `PointsLedger(MemberId, SourceEventId)`. The ledger row then *is* the dedupe marker, and it is kept as long as the ledger anyway.
5. **Set retention from the redelivery horizon, not from habit.** Learn says to keep records at least as long as the broker can still redeliver, *plus* dead-letter resubmissions:
   - Service Bus: message TTL, plus lock duration × max delivery count, plus your dead-letter queue (DLQ) replay policy. DLQs never clean themselves up.
   - Event Hubs: up to the hub's retention period, because a checkpoint reset can re-read anything still retained.

   With illustrative figures (7-day hub retention and a 14-day DLQ replay rule), keep 30 days. Purge with `DELETE TOP (5000)` loops on an index over `ProcessedUtc`, or partition by day and truncate whole partitions.
6. **Add guardrails.** A load test that scales from 4 to 20 mid-replay and asserts zero duplicate ledger rows, and a "duplicates skipped" metric (a spike at scale-out means the inbox is working).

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

- **One more indexed insert per event:** cheap next to a duplicate credit, but more transaction log.
- **The inbox must live in the points database.** A separate dedupe store reopens the dual-write gap.
- **Longer retention** means a bigger table. Too short reopens the duplicate window, especially for DLQ replays.
- **Natural idempotency** needs no purge, but couples the dedupe rule to the ledger schema.

#### Follow-up question and quick answer

> **Follow-up:** The points store is Azure Cosmos DB, not SQL. What changes?
>
> **Quick answer:** Partition the data by `memberId`, and write the inbox document (`id` = consumer plus event ID) and the ledger document in one transactional batch within that member's partition. A `409 Conflict` on create marks the duplicate. A TTL on inbox documents handles retention, sized to the same redelivery horizon.

> 🔗 **Go deeper:** [The inbox: the outbox's twin](#messaging-outbox/h-the-inbox-the-outbox-s-twin) · [2. The idempotent consumer with an EF Core inbox](#messaging-delivery/h-2-the-idempotent-consumer-with-an-ef-core-inbox) · [Step 9: the inbox on the consumer side](#services-resilience/h-step-9-the-inbox-on-the-consumer-side)

### Q218. Personal data leaking through the outbox

> **Scenario.** A public-sector benefits platform's payment events carry each citizen's national identifier and bank details through the outbox to four subscribers, and a data protection audit finds full personal data in the outbox table, the broker and three subscriber logs. How do you redesign the event contract without breaking consumers?

#### Architectural answer

**1. Root cause / core challenge**

The contract used event-carried state transfer by default. Every component that holds a copy of the event therefore became a store of national IDs and bank details:

- the outbox table, which kept rows after publishing;
- the broker, including dead-letter queues, which Learn says have no automatic cleanup and don't observe time-to-live;
- every subscriber that logs message bodies on error.

That cuts across three UK GDPR principles the ICO lists: **data minimisation** (hold only what you need), **storage limitation** (no longer than needed), and **integrity and confidentiality**. The design question is who needs which field. Usually only one subscriber, the payment-file generator, needs bank details. The others need a payment ID, an amount and a status.

To prove it, build a field-usage matrix:

- For each subscriber, list the fields its code actually reads.
- Search Log Analytics for known test identifiers.
- Count retained outbox rows and DLQ messages per subscription.

**2. Production architectural fix**

1. **Contain without touching the contract.**
   - Stop logging bodies: log the event ID and type only.
   - Turn on .NET log redaction (`Microsoft.Extensions.Compliance.Redaction`, with erasing or HMAC redactors).
   - Add Azure Monitor data collection transformations to drop fields at ingestion, which Learn rates the best option.
   - Delete outbox rows soon after publishing.
   - Lock down access to the table, the DLQs and the workspaces. Log the findings with the data protection officer.
2. **Design `payment-issued.v2` as a notification with a reference.** It carries `paymentId`, a pseudonymous `citizenRef`, the amount, the status and a link. `citizenRef` is a random token mapped in the producer's own store. It is never a hash of the national ID, because a low-entropy identifier can be recovered by enumerating every possible value.
3. **Fetch on demand, with authorisation.** The subscriber that needs bank details calls `GET /payments/{id}/payee` with its managed identity, gated by an app role, and every access is audited. This is Learn's Claim-Check guidance for sensitive payloads: keep the data in a secured store, and keep authorisation separate from the claim check (no tokens inside it).
4. **If a payload must carry data**, use field-level envelope encryption with keys in Key Vault that only the entitled consumer can unwrap. Per-subject keys also allow crypto-shredding later.
5. **Migrate without breaking anyone.**
   1. Publish v2 alongside v1 from the same outbox transaction (two rows), and route by type with subscription filters.
   2. Move consumers one at a time. Each gets a consumer-driven contract test proving that v2 plus the lookup API meets its needs.
   3. Watch v1 consumption fall to zero, then, by the agreed deadline, stop v1. If a stubborn consumer still needs v1, blank its personal data fields first.
   4. Purge the history: old outbox rows, DLQ messages (receive and complete them in a controlled job), and logs. In Log Analytics, use the Delete Data API, or the Purge API for GDPR requests. Purge is capped at 50 requests an hour, with a formal 30-day completion SLA, so batch the identities.
6. **Add a guardrail.** A schema check in CI fails the build if a field tagged as personal data appears in a published event type.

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
| Thin events plus lookup | Personal data stays in one store | Consumers depend on the payments API being available, so it needs its own SLO and retries |
| Pseudonymous `citizenRef` | Logs and the broker hold no identifiers | The mapping table becomes the crown jewel |
| Field-level encryption | Works for offline consumers | Key management and rotation |
| Dual publishing | Nobody breaks | Double message volume until v1 retires |

#### Follow-up question and quick answer

> **Follow-up:** The fraud team's analytics platform insists it needs the national identifier in every event.
>
> **Quick answer:** Then it gets a separate, purpose-specific feed with its own lawful basis, data protection impact assessment, encryption and retention, not the general event bus. Often a stable pseudonym is enough for fraud linking, and detokenisation can happen only inside the fraud service.

> 🔗 **Go deeper:** [Pattern: Claim Check](#dp-claim-check-async/h-pattern-claim-check) · [GDPR in an append-only world](#messaging-kafka/h-gdpr-in-an-append-only-world) · [Event-carried state transfer vs event notification](#dp-cqrs-event-sourcing/h-boundary-note-event-carried-state-transfer-vs-event-notification)

## CQRS and event sourcing (Q219–Q226)

### Q219. Read-your-own-writes for seller price edits

> **Scenario.** An online marketplace splits reads from writes with CQRS; sellers edit a price, refresh and see the old price for up to 8 seconds, and support tickets triple. Product insists on "instant". How do you give read-your-own-writes without collapsing the read model back into the write store?

#### Architectural answer

**1. Root cause / core challenge**

Learn's CQRS pattern is plain about it: with separate stores, "the read data might not show the most recent changes immediately". The 8 seconds is the sum of every hop: outbox relay interval, broker, projector batching, read-store write, and any cache in front. The UI makes it worse by re-reading the projection straight after the command, so the seller sees the old price.

"Instant for everyone" is the wrong requirement. There are really three needs:

- **The seller sees their own edit.** This is read-your-own-writes.
- **Buyers see a price that is fresh within a bound** and never goes backwards.
- **Checkout charges the authoritative price.** It validates against the write model and tells the buyer if the price changed.

A buyer can't tell whether a price changed 3 seconds ago. The seller who just typed it can. Azure Cosmos DB session consistency doesn't help here: it gives read-your-writes inside one container and session, not across a projection that is updated later.

To prove it:

- Stamp each hop (command committed, published, consumed, projected) and plot lag percentiles per hop.
- Count seller sessions where a GET after a PUT returned an older version.

**2. Production architectural fix**

1. **Return the new state from the command.** The `PUT` returns the updated DTO plus its version (ETag or `rowversion`). The UI renders that and doesn't re-fetch at once. Most of the tickets go away here.
2. **Use a version token.** The client keeps the last version it wrote, per product, and sends it on queries. The query handler serves the projection if it has reached that version. Otherwise it waits briefly, then falls back to a point read on the write store, *for the seller's own items only*.
3. **Pin the editing seller to the write model for a short window.** The seller's "my listings" page reads from the write model for, say, 30 seconds after a write (illustrative). This is the classic read-your-writes routing used for replicas. Buyer traffic never touches the write store.
4. **Cut the lag itself.**
   - Push instead of poll (change data capture, or the Cosmos DB change feed as the relay).
   - Check for `429`s on the monitored and lease containers: Learn says throttling delays change feed delivery.
   - Run as many processor instances as there are leases, but no more.
   - Remove caches in front of seller views.
   - Track the backlog with the change feed estimator. `WithPollInterval` only governs sleeping when there are no changes, so check the current docs before treating it as a latency knob.
5. **Add guardrails.**
   - A projection-lag SLO (for example p99 under 2 seconds, illustrative).
   - A stale-own-read rate.
   - A synthetic seller canary that edits a price and times when it appears.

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
| New state in the command response | No extra load on any store | Only fixes the screen that made the edit |
| Version token plus fallback | Correct on any page or device | Token plumbing, plus some extra write-store reads |
| Sticky write-model window | Simple | The write store takes seller read load, so cap it |
| Reduce lag | Helps buyers too | Infrastructure cost, and lag never reaches zero |

Use all of the first three. Use lag reduction for the buyer SLO, not as the read-your-writes fix.

#### Follow-up question and quick answer

> **Follow-up:** Why not update the read model synchronously in the command transaction?
>
> **Quick answer:** If the read store is a different technology, that's a dual write without atomicity, the very problem the outbox removes. If it's the same database, you can keep a small seller-scoped view updated in the command transaction, and that's a legitimate choice. The buyer-facing projections should stay asynchronous so they scale on their own.

> 🔗 **Go deeper:** [C#: read-your-writes routing](#sd-replication-sharding/h-c-read-your-writes-routing) · [Q20. Replication lag and read-your-writes](#sd-interview-tier2/h-q20-a-user-posts-something-refreshes-and-it-s-gone-explain-replication-lag-and-how-you-d-give-read-your-writes-consistency) · [Pattern: CQRS](#dp-cqrs-event-sourcing/h-pattern-cqrs)

### Q220. Projection rebuilds inside a 2-hour window

> **Scenario.** A hotel group's event-sourced booking system must rebuild its projections after a schema change; replaying 1.2 billion events takes 31 hours while guests see stale availability. How do you redesign rebuilds, with side-by-side read models, snapshots and parallel replay, to fit a 2-hour window?

#### Architectural answer

**1. Root cause / core challenge**

Three design choices compound:

- **The rebuild happens in place.** Rebuild time therefore equals user-visible staleness.
- **Replay is serial, one write per event.** 1.2 billion ÷ (31 × 3,600 s) ≈ 10,750 events a second. That's one ordered reader waiting on a round trip to the read store for every event.
- **Every schema change triggers a full replay,** even when the change is additive. With no projection checkpoints, a crash at hour 20 starts again from zero.

Learn's Event Sourcing pattern warns that replaying "becomes costly in both time and compute". It recommends snapshots, and it lists tolerant deserialisation and upcasting for schema changes, so a full replay should be the exception.

To prove it, profile the replay: events per second, time spent waiting on read-store writes, `429` throttles, and CPU per worker. If the workers mostly wait on writes, batching beats adding hardware.

**2. Production architectural fix**

1. **Build side by side.** v1 keeps serving and its projector keeps tailing live events. v2 builds into a new container with its own checkpoints. Reads switch through a config alias only when v2 has caught up, and v1 stays for rollback. Guests stop seeing stale availability on day one, before any tuning.
2. **Replay in parallel by projection key.** Ordering matters only within the projection's key. Availability is per hotel and night, so hash `hotelId` into N slices and give each worker one slice, read in order. Booking streams for one hotel always land on one worker.
   - If the event store is Azure Cosmos DB, the change feed processor started with `WithStartTime(DateTime.MinValue.ToUniversalTime())` under a new processor name replays from the beginning.
   - Its parallelism is capped by leases, and Learn says instances shouldn't exceed leases. For more slices, the change feed pull model reads feed ranges directly. Check the current docs.
3. **Fold in memory and bulk-write the final state.** Apply a slice's events to in-memory state and write documents in batches with `AllowBulkExecution = true`, which groups concurrent operations into fewer service calls.
4. **Add snapshots and checkpoints.**
   - Aggregate snapshots every N events speed up command-side rehydration.
   - Per-slice projection checkpoints let a crashed rebuild resume instead of restarting.
   - If v2 changes only forward-looking logic, seed it from v1's state at a known position and replay only the events after that position.
5. **Avoid full replays for additive changes.** Tolerant deserialisation with defaults, upcasters, or a targeted backfill of the affected documents is enough.
6. **Catch up the tail, then cut over.** Record the high-water mark when the rebuild starts. After the bulk phase, tail from that mark until the lag is a few seconds. Diff a sample of hotels between v1 and v2, then switch the alias.

**Worked calculation (illustrative; measure your own per-worker rate)**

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

- **Side-by-side builds** double read-store storage and RU/s during the rebuild. Pay it temporarily rather than as an outage.
- **Parallel slices** need a projection key that partitions cleanly. A projection that truly needs global order across hotels stays serial, so keep those projections small.
- **Snapshots** add storage and must be rebuilt when aggregate logic changes. They are an optimisation, never the source of truth.
- **Seeding from v1** saves hours but is valid only for forward-only changes. When in doubt, replay everything.

#### Follow-up question and quick answer

> **Follow-up:** During replay, how do you stop projectors re-sending booking confirmation emails?
>
> **Quick answer:** Projections must be pure: they update read state and nothing else. Side effects belong to process managers or subscribers that track their own position and an inbox, so a rebuild never reaches them. Add a replay-mode flag as a second net, and test the rule by running a rebuild against a sandbox mail sink.

> 🔗 **Go deeper:** [Pattern: Event Sourcing](#dp-cqrs-event-sourcing/h-pattern-event-sourcing) · [CQRS vs event sourcing](#dp-cheatsheet/h-cqrs-vs-event-sourcing) · [Event sourcing: storing the story, not just the ending](#services-data/h-event-sourcing-storing-the-story-not-just-the-ending)

### Q221. Authorisation lost in a denormalised search read model

> **Scenario.** A clinic-scheduling SaaS projects appointments into a denormalised search read model for fast slot search, but the projection drops per-clinic access rules, and a receptionist at one clinic can find appointment titles from another. Where must authorisation live in a CQRS design, and how do you fix this one?

#### Architectural answer

**1. Root cause / core challenge**

The write side checks clinic membership in every command handler. The read side is a copy of the same data, and copying data copies the obligation to protect it. Nobody copied the rules. Two faults usually combine:

- **The projection drops the security attributes.** The search documents hold the title, slot and clinician, but no `tenantId` or `clinicId`, so no filter could work even if someone wrote one.
- **The query path trusts the caller.** The clinic filter, where one exists, comes from a request parameter or the browser calls the index directly, so any signed-in user can widen it.

Appointment titles at a clinic often reveal health information, so treat this as a likely personal-data incident, not just a bug.

To prove it:

- Count index documents with no `clinicId`.
- Replay the receptionist's query from the search logs and compare each result's clinic with the caller's memberships.
- Check autocomplete, suggest and facet counts too. They leak existence even when titles are hidden.

**2. Production architectural fix**

1. **Contain it first.** Route all search through the query service and apply a server-side tenant filter today. Pull the logs to scope who saw what. Bring in the DPO at once. If the SaaS processes data for the clinics, it must tell those clinics (the controllers). Whether the incident is reportable to the ICO within the 72-hour window is the DPO's decision, not engineering's.
2. **Project security attributes into every document.** Add `tenantId` and `clinicIds` as `Collection(Edm.String)` fields, set filterable and not retrievable. Store *clinic* or *group* IDs, not user IDs, so a staff move doesn't force a reindex. The projection fails closed: an event with no clinic goes to a dead-letter queue, never into the index.
3. **Enforce the filter in the query service.** Build it from validated token claims plus your own membership store. Never accept it from the request. Microsoft Learn is explicit that the security-filter pattern provides no authentication of its own: the principal is just a string your application must apply to every query.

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

4. **Consider native document-level access in Azure AI Search.** Push ACL ingestion and query-time permission filtering are GA in the `2026-10-01` REST API. The service evaluates a delegated user's Entra token sent in `x-ms-query-source-authorization` against `userIds` or `groupIds` permission fields. This fits staff who sign in with Entra. A SaaS with its own identity model stays with security filters. Either way, Learn says permission refresh gives no immediate revocation, so plan for that lag.
5. **Re-project when permissions change.** A `ClinicAccessChanged` event triggers a `mergeOrUpload` of the affected documents' `clinicIds`. Membership changes resolve at query time.
6. **Isolate where the stakes demand it.** Give large or regulated tenants their own index or search service. Learn notes that filters trim results and counts but don't change BM25 scoring statistics, so a shared index still mixes tenants' term statistics.
7. **Minimise the data.** Slot search needs times and clinicians, not the reason for the visit. Drop titles from the search document, or mask them unless the caller's clinic owns the appointment.
8. **Add guardrails.**
   - Role-matrix tests in CI that query as each role and clinic and assert there are zero foreign results, including on suggest, autocomplete and facets.
   - A build check that fails if a document type lacks the security fields.

**3. Key trade-offs**

| Choice | Gain | Cost |
|---|---|---|
| Security filters | Works with any identity model | Your code owns every query path |
| Native ACL filtering | Uses the service's own Entra checks | Entra users only, and permission refresh lags |
| Index per tenant | Removes cross-tenant filter bugs entirely | More indexes to manage, and tier limits apply (check the current docs) |

#### Follow-up question and quick answer

> **Follow-up:** Can't we enforce this once in the API gateway instead of in every query?
>
> **Quick answer:** The gateway can validate the token and role, but it can't know which documents belong to which clinic. Trimming must happen where the query meets the data: the query service filter or the index's permission fields. The gateway is a first layer, not the only one.

> 🔗 **Go deeper:** [Pattern: CQRS](#dp-cqrs-event-sourcing/h-pattern-cqrs) · [Tenant-filtered retrieval in Azure AI Search](#sec-owasp-llm/h-tenant-filtered-retrieval-in-azure-ai-search) · [Tenant isolation end to end](#sec-interview-tier3/h-q42-vaultpay-is-a-multi-tenant-saas-design-tenant-isolation-end-to-end-from-sign-in-to-the-database-for-40-000-merchants-including-a-few-large-enterprises-with-their-own-entra-tenants)

### Q222. Unbounded account stream hits the partition ceiling

> **Scenario.** A fintech's event-sourced account aggregate replays 400,000 events for its busiest corporate accounts; command latency climbs from 15 ms to 9 s, Azure Cosmos DB costs spike, and writes to one stream start failing as its logical partition fills. What is wrong with the stream design, and how do you fix it?

#### Architectural answer

**1. Root cause / core challenge**

The aggregate boundary is too big. "Corporate account" covers every sub-account and every year, so its stream never stops growing. Every command rehydrates by reading the whole history. Three limits now bite at once:

- **Replay cost grows with stream length.** A worked example, with illustrative numbers: at about 1 KB per event, one command reads about 400 MB. Cosmos DB returns at most 4 MB per query page, so that's at least 100 round trips, and the request-unit (RU) charge scales with the data read. That is how 15 ms becomes 9 s and the bill spikes.
- **Storage is capped per logical partition.** Learn sets the maximum at 20 GB. When it's reached, writes to that partition fail with 403, substatus 1014. The partition key here is the corporate customer, so the stream, its snapshots and the per-transaction detail all share one logical partition.
- **Throughput is capped per partition.** One partition gets at most 10,000 RU/s, so the busiest customer is throttled however much you provision.

To prove it:

- Enable the PartitionKeyStatistics diagnostic category and query `CDBPartitionKeyStatistics` for `SizeKb` by partition key.
- Plot the request charge per command against stream length. The line should be roughly straight.

**2. Production architectural fix**

1. **Stop the bleeding.**
   - Add snapshots: every N events, or at the end of each business day, write the aggregate state with its stream version. Rehydration then reads the snapshot plus the tail.
   - If a partition is at the limit, file the support request for a *temporary* logical-partition increase. Learn warns that SLA guarantees aren't honoured while it is raised.
2. **Redraw the aggregate around its invariant.** Ask which rule truly needs one consistent decision. It's usually "this sub-account can't go below its overdraft". A corporate-wide credit limit can be its own small aggregate, with sub-accounts reserving against it. That is a saga with semantic locks, not one giant stream.
3. **Close the books.**
   - Give each stream a period, such as `acct-42:2026-11`.
   - At period end, append `PeriodClosed` with the closing balance. Open the next stream with `BalanceCarriedForward`.
   - Closed streams become read-only, so you can move them to cheaper storage while keeping them for the retention period.
   - Commands touch only the open period, so the stream length is bounded by design.
4. **Design the partition key so every stream stays bounded.** Use a new container with a hierarchical key: customer, then account, then period. Queries by customer still route to a targeted subset of partitions, but no full key can grow without limit. Learn says hierarchical keys must be set when the container is created. Migrate with the change feed while the system is live, then switch writers over.

```bicep
// New event-store container; the hierarchy is fixed at creation
partitionKey: {
  paths: [ '/customerId', '/accountId', '/period' ]
  kind: 'MultiHash'
  version: 2
}
```

5. **Keep appends atomic.** Write the events from one command, and any snapshot, as a transactional batch inside the stream's logical partition, with an expected-version check.
6. **Add guardrails.**
   - Alert when a partition passes 70% of 20 GB, which is the threshold in Learn's own example.
   - Alert on stream length above a set number of events, and on snapshot age.
   - Add a fitness test that fails any aggregate design with no period or other bound.

**3. Key trade-offs**

| Choice | Gain | Cost |
|---|---|---|
| Snapshots | Fast relief with no model change | Snapshot versioning, and they don't cap storage |
| Smaller aggregates | Bounded streams, less contention | Cross-aggregate rules move into a saga |
| Period streams | Bounded storage, easy archiving | Year-end logic and carry-forward must be exactly right |
| Hierarchical keys | Customer-level queries survive | New container, migration, and SDK support to check |

If the corporate-wide limit really must be checked atomically with each posting, keep one ledger boundary. Then bound it by period, not by splitting it (see [Q204](#sa-m05/h-q204-two-phase-commit-across-azure-sql-and-cosmos-db)).

#### Follow-up question and quick answer

> **Follow-up:** Why not just raise the partition limit and add more RU/s?
>
> **Quick answer:** The raised limit is a temporary support exception without SLA guarantees. The per-partition ceiling of 10,000 RU/s still throttles the hot customer, and replay time keeps growing with every event. Only bounding the stream fixes all three.

> 🔗 **Go deeper:** [Hierarchical partition keys](#db-cosmos-partitioning/h-hierarchical-partition-keys) · [Balance as a projection, and snapshots](#fin-ledger/h-balance-as-a-projection-and-snapshots) · [Snapshots and event versioning](#dp-interview-senior/h-q24-event-sourcing-when-do-you-need-snapshots-and-how-do-you-version-events)

### Q223. Crypto-shredding erasure across projections and a lake

> **Scenario.** An event-sourced insurance-policy platform must honour GDPR erasure requests within 30 days, but its events are immutable and copied into six projections and a data lake. How do you design crypto-shredding, personal-data separation and projection clean-up so the history stays valid after erasure?

#### Architectural answer

**1. Root cause / core challenge**

The personal data (name, address, date of birth, medical disclosures) sits *inside* immutable events, then fans out to eight more places. Deleting events would break stream versions, any hash chains and the replay. Leaving them means you can't erase. The real faults:

- **No separation.** Facts about the policy, such as the premium, cover and dates, are mixed with facts about the person.
- **No data map.** Nobody can list every store that holds subject X: projections, search indexes, caches, broker retention, lake tables and backups.

Two hedges belong in the answer. The 30 days matches UK GDPR's one-month response time. And erasure isn't absolute: an insurer may have to keep some claim records by law. So the DPO decides *which* fields go, and engineering guarantees they go everywhere. Microsoft Learn's Event Sourcing pattern names both remedies: keep personal data outside the store and reference it, or crypto-shred it with a per-subject key.

To prove the gap, run a discovery query for one test subject across every store.

**2. Production architectural fix**

1. **Separate personal data.**
   - Events carry an opaque `subjectId`.
   - Personal fields live in a personal-data store keyed by `subjectId`, which is the "forgettable payload".
   - Projections that must show a name join at read time, or copy it with a `subjectId` tag so it can be found later.
2. **Crypto-shred what must stay in events,** including every legacy event.
   - Encrypt personal fields with a per-subject data key.
   - Wrap that key with a key-encryption key held in Key Vault or Managed HSM.
   - Don't create one vault key per person. Learn limits key creation to 20 per 10 seconds per vault for software keys, and caps Managed HSM at 5,000 keys. Store the wrapped per-subject keys in a key table instead.
   - Erasure means deleting that subject's row. The ciphertext in events, the lake and backups becomes unreadable.
3. **Respect key deletion timing.** If you do hold per-subject keys in Key Vault, a deleted key is at once unusable for normal operations. But it stays recoverable for the vault's retention period: 7–90 days, default 90, and fixed when the vault is created. With purge protection on, you can't purge it until that period ends. On Managed HSM, nobody can override purge protection, not even Microsoft. So pick a short retention on that vault (7 days fits a 30-day window), or document the soft-deleted key as "beyond use" with the DPO. Do the same for point-in-time backups of the key table.
4. **Orchestrate the erasure** as a durable workflow:
   1. Verify the request and check legal holds.
   2. Append `SubjectErasureRequested`, which contains no personal data.
   3. Delete the personal-data rows and the subject's key.
   4. Publish `SubjectErased`. Each of the six projections deletes or anonymises its documents and reports back.
   5. Expire caches.
   6. Record completion.
5. **Clean the lake properly.** Run `DELETE` in bronze, then propagate it to silver and gold. Deletion vectors only mark rows as removed, so run `REORG TABLE … APPLY (PURGE)`. Then run `VACUUM`. By default it only removes files older than 7 days, and time travel can still see the data until then.
6. **Keep the history valid.** Replay treats an undecryptable field as `[erased]`. Premiums, dates and policy states replay unchanged.
7. **Prove it.**
   - Re-run the discovery query, which must return zero hits.
   - Write an erasure certificate: hashed subject ID, each store, the method and a timestamp, with no personal data.
   - Test the whole path monthly with a synthetic subject.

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
| Separate personal-data store | Simple deletes, smaller events | A read-time join, and one more store to secure |
| Crypto-shredding | Covers legacy events, backups and copies | Encryption on every read and write, plus key management |
| Short key retention | Fits the 30-day window | Less protection against accidental key deletion |

#### Follow-up question and quick answer

> **Follow-up:** Is crypto-shredded data really "erased" if the ciphertext still exists?
>
> **Quick answer:** It's widely used, but that is a legal judgement: agree it with the DPO and record it. Make it defensible with strong keys, no key copies and short key-store retention, and still delete ciphertext wherever that is cheap, as in projections and the lake.

> 🔗 **Go deeper:** [GDPR in an append-only world](#messaging-kafka/h-gdpr-in-an-append-only-world) · [Designing erasure across a lakehouse](#de-interview-tier3/h-q42-a-uk-loyalty-member-asks-omniretail-to-erase-their-personal-data-it-s-in-postgresql-the-cdc-stream-bronze-silver-dimcustomer-history-gold-power-bi-extracts-chatbot-transcripts-delta-time-travel-and-backups-design-erasure)

### Q224. Versioning ItemGranted across three event shapes

> **Scenario.** A gaming studio changed the shape of its "ItemGranted" event three times in a year; a replay to fix an inventory bug crashes on 2023 events and silently miscounts 2024 ones. How do you version events, choosing between upcasters, tolerant readers and copy-and-transform, and how do you test replays before production?

#### Architectural answer

**1. Root cause / core challenge**

Three shapes share one name with no version, so replay reads every event with today's class. An illustrative history:

| Shape | Fields | What went wrong on replay |
|---|---|---|
| v1 (2023) | `itemId`, `qty` | Required fields are missing, so it throws. This is the crash. |
| v2 (2024) | `itemId`, `quantity`, `stackSize`, where `quantity` counts stacks | It parses cleanly, but stacks are read as units. This is the miscount. |
| v3 (now) | `sku`, `units`, `source` | This is the only shape the code knows. |

The crash is the lucky failure. The miscount is a *semantic* change made under the same name. A tolerant reader filled the gaps with defaults and produced wrong numbers with no error. Learn's Event Sourcing pattern lists tolerant deserialisation, explicit versions and upcasting, and calls in-place rewriting of history a last resort.

To prove it:

- Sample events by month and group them by the set of JSON property names. You should see three clusters.
- Compare replayed inventory with an independent source, such as purchase receipts.

**2. Production architectural fix**

1. **Stop and shadow.** Halt the production replay. Replay into a shadow projection only.
2. **Give every event an envelope.** It holds `type`, `schemaVersion`, `occurredAt` and the payload. Legacy events have no version, so infer it once, from shape and date, inside a tested classifier. Don't rewrite the store.
3. **Pick the tool by the kind of change.**
   - *Additive* (new optional field): a tolerant reader. Ignore unknown fields and default missing optional ones.
   - *Structural* (rename or retype, same meaning): an upcaster.
   - *Semantic* (meaning changes): a new event name, such as `ItemStacksGranted`. Never change the meaning under the old name.
4. **Chain the upcasters at read time.** Domain code sees only v3. If an upcast needs history it can't compute, such as the stack size *at that time*, use copy-and-transform instead:
   - Write transformed events to a new stream or store, enriched from a reference table.
   - Verify the result, then switch readers over.
   - Keep the original stream untouched for audit.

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

5. **Register the integration contracts.** For events published on Event Hubs, use its schema registry, which is available on the Standard, Premium and Dedicated tiers. Set the schema group's compatibility mode to backward or forward, so producer CI rejects breaking changes. Learn says compatibility checks apply to Avro only. JSON domain events in the store need a schema catalogue in the repo, plus contract tests.
6. **Test replays in CI.**
   - Keep an anonymised golden sample of production events for every month and version.
   - Each build replays it and asserts no exceptions and no unknown versions.
   - Before production, replay the full history in staging into a new projection, then swap it in, blue/green style.
7. **Check invariants after every replay.**
   - No inventory below zero.
   - Granted minus consumed equals the read model, per player.
   - Totals reconcile against purchase receipts; a mismatch blocks the swap.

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
| Tolerant reader | Additive changes | Defaults can hide meaning changes |
| Upcaster chain | Same meaning, new shape | Every read pays the upcast, and the chain grows |
| Copy-and-transform | Needs outside data, or the chain is too long | Two stores during cutover, plus a verification run |
| New event name | Meaning changed | Handlers must handle both names |

#### Follow-up question and quick answer

> **Follow-up:** When do you retire old upcasters?
>
> **Quick answer:** Only after a copy-and-transform has produced a verified stream that starts at a new version. Then old versions never reach a reader again. Until then, upcasters are permanent code with tests, because any rebuild can meet a 2023 event.

> 🔗 **Go deeper:** [An upcaster chain](#messaging-schemas/h-4-an-upcaster-chain) · [The tolerant reader](#messaging-schemas/h-the-tolerant-reader) · [Versioning strategies](#messaging-schemas/h-versioning-strategies)

### Q225. Event sourcing or CRUD for a 7-year audit trail

> **Scenario.** A greenfield B2B procurement platform with 15 engineers needs a 7-year audit trail and "show me this order as it was on 3 March" queries. Do you choose event sourcing, CRUD with an audit table, or CRUD with change data capture, and what does each cost to build and run?

#### Architectural answer

**1. Root cause / core challenge**

The requirement sounds like event sourcing, but it is two narrower needs:

- **An audit trail:** who changed what, and when, kept for 7 years, ideally tamper-evident.
- **State as of a time:** the order and its lines as the system held them on 3 March.

Neither needs events as the source of truth. Event sourcing is worth paying for when the business needs *intent* ("why did this change?"), replay into new read models, or several consumers driven by domain events. Learn's pattern page warns that it is complex, costly to migrate to or from, and not suitable for teams without event-driven experience.

One subtlety decides a lot: does "as it was on 3 March" mean *what the system recorded* on that day (system time), or *what was effective* on that day, including later backdated amendments (business time)? Temporal tables answer the first. The second needs explicit effective dates, whichever option you pick.

To settle it, collect the ten real audit and as-of questions from procurement and compliance first.

**2. Production architectural fix**

Compare the options first:

| Option | How "as of 3 March" works | Build and run cost (qualitative) |
|---|---|---|
| Event sourcing | Replay the order's stream to that date | Highest. New skills, an event store, projections, versioning (see [Q224](#sa-m05/h-q224-versioning-itemgranted-across-three-event-shapes)), stream bounds ([Q222](#sa-m05/h-q222-unbounded-account-stream-hits-the-partition-ceiling)) and erasure design ([Q223](#sa-m05/h-q223-crypto-shredding-erasure-across-projections-and-a-lake)) |
| CRUD plus an audit table | Rebuild state from before and after rows | Low to start, then painful: hard joins, and admins can edit it |
| CRUD plus CDC | Rebuild from change rows shipped elsewhere | Medium. CDC change tables keep 3 days by default and are meant for downstream feeds, so you must build and keep the 7-year archive yourself |
| CRUD plus temporal tables | `FOR SYSTEM_TIME AS OF` across joins | Lowest. Built into Azure SQL Database |

My recommendation for 15 engineers:

1. **Use Azure SQL Database with system-versioned temporal tables** on `Order`, `OrderLine` and `Approval`.
   - Add a `ModifiedBy` column set from the session context, so *who* is versioned too.
   - Set `HISTORY_RETENTION_PERIOD = 7 YEARS` so the cleanup task ages history out automatically. This needs a compliant clustered index on the history table.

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

2. **Add ledger tables if auditors need tamper evidence.**
   - Updatable ledger tables keep a history table and hash every transaction into a chain.
   - Database digests go to immutable Blob Storage or Azure Confidential Ledger.
   - A ledger database can't be converted back, so decide deliberately.
   - Check the current docs on how ledger history and `FOR SYSTEM_TIME` queries combine.
3. **Add business time explicitly** (`EffectiveFrom` and `EffectiveTo` columns) if backdated amendments are real.
4. **Publish integration events through an outbox** for other services, not as the source of truth.

What would change my mind:

- Disputes need the *reason* for each change.
- Many new read models must be rebuilt from history.
- Write contention on hot orders is high.
- The domain already runs on events.

Even then, I'd event-source only the order aggregate.

**3. Key trade-offs**

- **Skills.** Temporal tables are plain SQL, while event sourcing needs every engineer fluent in streams and projections.
- **Migrations.** Temporal schema changes must keep history tables in step. Event sourcing needs upcasters for ever.
- **Storage growth.** History rows scale with update volume. Plan for it and let retention age them out.
- **Retention and erasure.** Deleting from temporal history means switching system versioning off. That's easier than crypto-shredding events, but it needs a controlled procedure.

#### Follow-up question and quick answer

> **Follow-up:** Can a DBA quietly rewrite temporal history?
>
> **Quick answer:** Yes. Turning `SYSTEM_VERSIONING` off allows edits to the history table, which is exactly how Learn's cleanup script works. So temporal tables alone aren't tamper-evident. Updatable ledger tables detect such changes at verification time against digests stored outside the database. They detect tampering, but they don't prevent it.

> 🔗 **Go deeper:** [Pattern: Event Sourcing](#dp-cqrs-event-sourcing/h-pattern-event-sourcing) · [An audit trail regulators will trust](#fin-interview-tier3/h-q53-design-an-audit-trail-that-regulators-will-trust-admins-could-edit-the-old-audit-table) · [Event-sourcing a regulated domain](#dp-interview-principal/h-q43-himani-needs-a-tamper-evident-history-of-every-credit-limit-change-would-you-event-source-the-credit-domain-in-a-regulated-setting)

### Q226. Monotonic reads across two lagging replicas

> **Scenario.** A ride-hailing firm's "my trips" screen shows trips vanishing and reappearing during surge, because successive requests land on two read replicas with different lag. The team blames CQRS. Is it a CQRS problem at all, and how do you guarantee monotonic reads for one rider?

#### Architectural answer

**1. Root cause / core challenge**

CQRS only separates read and write models. A projection with a steady 2-second lag makes a new trip appear late; it never makes one *disappear*. Disappearing is time running backwards: one request reads a replica at position 1042, the next reads one still at 1017. That is a **monotonic-reads violation caused by replica routing**, and plain CRUD behind the same replicas would do it too.

Learn describes exactly this:

- On Azure SQL read scale-out, "different replicas can return data at slightly different points in time relative to the primary and each other". A reconnect can also land on a replica at a different point in time.
- On Hyperscale, read-intent sessions are "distributed arbitrarily" across HA replicas, each with its own data latency. Surge widens the gap.

[Q219](#sa-m05/h-q219-read-your-own-writes-for-seller-price-edits) covered the sibling guarantee, read-your-own-writes. Here the rider must simply never see an older state than one already seen.

To prove it:

- Stamp every response with the replica that served it and its watermark (the projector's checkpoint position).
- Count rider sessions where the watermark went *down* between two consecutive reads.
- Watch `redo_queue_size` and `redo_rate` in `sys.dm_database_replica_states` on each replica during surge.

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

1. **Stop scattering one rider's reads.** Route each rider to the same replica by hashing `riderId`. Hyperscale named replicas have their own database names, so the app can target one deterministically. HA replicas behind `ApplicationIntent=ReadOnly` are picked by the service, so you can't pin to them. Stickiness removes most flicker but guarantees nothing: a failover or reconnect moves the rider.
2. **Make the guarantee explicit with a client-carried token.** Each response returns its watermark; the app (or a BFF cookie) sends back the highest it has seen. The API serves from a replica at least that fresh, else tries the next, else falls back to the primary under a budget. Learn says read-only replicas always use snapshot isolation, so read the checkpoint row and the trips in one transaction and both describe the same moment.
3. **If the read model is Azure Cosmos DB, use session consistency properly.**
   - Tokens are partition-bound, so partition "my trips" by `riderId` and one token covers the screen.
   - The SDK tracks tokens per client instance. Behind a round-robin balancer, Learn says to flow the token to the user, for example in a cookie, and pass it back.
   - If a replica lacks the token's data, the client retries another replica, then other regions.
   - A re-created client reads with eventual behaviour until it holds a token again.
4. **Treat Azure SQL read scale-out as unordered.** Learn tells apps that need consistency across sessions to use the primary, and every geo-replica adds its own lag.
5. **Add guardrails.**
   - A "watermark regression" metric that must stay at zero.
   - An alert on per-replica lag.
   - Eject a replica from the pool when its lag passes a bound (say 3 seconds, illustrative).
   - Keep watermarks in event-stream positions, so a [side-by-side rebuild](#sa-m05/h-q220-projection-rebuilds-inside-a-2-hour-window) can't reset them.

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
| Sticky replica per rider | Cheap, removes most flicker | Breaks on failover, and load can skew |
| Watermark token | A real guarantee on any node | Token plumbing, plus occasional retries |
| Cosmos DB session tokens | Built in, per partition | Must flow across nodes, and cross-region retries add latency |
| Primary fallback | Always correct | Surge load lands on the write node, so cap it |

#### Follow-up question and quick answer

> **Follow-up:** Why not just set a 30-second cache on "my trips" so it never changes between taps?
>
> **Quick answer:** A per-node cache doesn't help across nodes, and it hides the trip the rider just booked, breaking read-your-writes. Cache *on top of* the watermark check, keyed by rider and watermark, so it never serves anything older than the token.

> 🔗 **Go deeper:** [Replication lag: three anomalies and how to fix them](#sd-replication-sharding/h-replication-lag-three-anomalies-and-how-to-fix-them) · [Session tokens across stateless servers](#sd-consistency/h-session-tokens-across-stateless-servers) · [Q220. Projection rebuilds inside a 2-hour window](#sa-m05/h-q220-projection-rebuilds-inside-a-2-hour-window)

## Service decomposition, data ownership, BFF and strangler fig migration (Q227–Q235)

### Q227. Untangling 22 services from one shared database

> **Scenario.** A retail group split its monolith into 22 microservices that still share one Azure SQL database; a column rename in the customer table broke seven services in production, and releases are coordinated monthly again. How do you untangle data ownership step by step without a nine-month feature freeze?

#### Architectural answer

**1. Root cause / core challenge**

The group split the code but not the data. With 22 services on the same tables, the schema is the real integration contract, and nobody versions it. Learn is plain: if a shared schema changes, "the change must be coordinated across every service that relies on that database". Hence the monthly release train: a distributed monolith at the data tier.

Learn also says sharing a database *server* is fine; sharing schemas and tables is the problem. So fix ownership and access paths first, not by buying 22 databases.

To prove it, build the access map before you argue about it:

- Give every service its own login (managed identity) and a distinct `Application Name` in its connection string.
- Turn on Azure SQL auditing to Log Analytics for two weeks, then summarise statements by principal and table. Shape only — check the current docs for the audit field names.
- Add static evidence: grep each repo for table names, and query `sys.sql_expression_dependencies` for views and procedures.

The output is a table × service matrix of reads and writes. The hard cases are the few tables, like customer, with several *writers*.

**2. Production architectural fix**

1. **Stop the bleeding this week.** Ban destructive DDL (rename, drop, type change) in a single release. Every schema change becomes expand/contract (parallel change):
   - add the new column;
   - have the owner write both, or use a computed column;
   - backfill;
   - move readers;
   - drop the old column only when the access map shows no readers.

   A pipeline check rejects `sp_rename`, `DROP COLUMN` and `ALTER COLUMN` unless the change is tagged as a contract step.
2. **Assign one owner per table** by business capability. Other writers' changes move behind the owner's API.
3. **Fence with schemas and permissions.** The cheapest real boundary, with no new infrastructure:
   - Move each owner's tables into its own schema.
   - Publish read contracts as versioned views in an `_api` schema.
   - Grant other services `SELECT` on those views only.

   Because both schemas are owned by `dbo`, ownership chaining lets the view read the table without granting the table. Leave a temporary synonym for old `dbo` names until the readers have moved.
4. **Replace cross-service reads by consumer.** Start with the seven services that broke:
   - Low-volume lookups call the owner's API.
   - High-volume reads and joins use events published through an outbox (see [Q211](#sa-m05/h-q211-dual-writes-that-lose-and-invent-orders)) into a local read model. Learn recommends materialised views over avoiding duplication "at all costs".
5. **Move data out one bounded context at a time.** Follow Learn's database strangler sequence: new domain database, ETL initial load, change data capture to keep it in sync, validate, cut over, then delete the legacy objects as a deliberate last step. Each context takes a few sprints alongside features, at around 20% of team capacity (illustrative), not a freeze.
6. **Add guardrails.**
   - Consumer-driven contract tests on every view, API and event, run in the owner's pipeline.
   - A CI query on `sys.database_permissions` that fails if any principal gains rights outside its own schema and the published views.
   - A "remaining cross-owner dependencies" burn-down. Each service leaves the release train when its count reaches zero.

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
| Expand/contract rule | No more breaking renames | Every change ships in two or three releases |
| Schemas plus views | A real fence in weeks, same database | Views are contracts that need versioning, and the database is still one blast radius |
| APIs and events for reads | Teams deploy independently | Eventual consistency and duplicated data |
| Separate databases | Full isolation and independent scaling | Migration effort, plus more to back up and monitor |

Stop at the schema fence for low-change contexts. Separate databases pay off where a context changes often or scales differently.

#### Follow-up question and quick answer

> **Follow-up:** Finance runs reports that join customer, orders and payments. Where do those go?
>
> **Quick answer:** Reporting becomes a consumer, not a co-owner. Feed a separate reporting store from change data capture or events, and let it join whatever it likes. No operational service may read it back.

> 🔗 **Go deeper:** [Database per service vs schema per service vs shared database](#services-data/h-database-per-service-vs-schema-per-service-vs-shared-database) · [Migrating data out of the monolith safely](#services-data/h-migrating-data-out-of-the-monolith-safely) · [Q38. Zero-downtime schema changes](#services-interview-senior/h-q38-how-do-you-change-a-database-schema-with-zero-downtime)

### Q228. Chatty course and enrolment services

> **Scenario.** An edtech platform's course and enrolment services call each other synchronously 11 times to render one student dashboard; p99 is 2.4 s, and an outage of either takes down both. Were the boundaries wrong? How do you find the right seams, and what do you merge or split?

#### Architectural answer

**1. Root cause / core challenge**

Yes, the boundary is almost certainly wrong. Learn's checklist for microservice boundaries says that if a split makes two services "overly chatty", the functions "might belong in the same service". Its data guidance adds: "Merge the two services or refactor their functionality."

Eleven synchronous hops in both directions means each service needs the other's data to answer its own questions. The usual cause is splitting by noun ("course" and "enrolment") instead of by capability and actor. Course ends up holding schedules, deadlines and progress rules that only make sense for an enrolled student. Enrolment then has to call back for them.

The costs compound:

- **Latency.** Serial hops add up, and the slowest of 11 calls sets the tail, hence 2.4 s at p99.
- **Availability.** It multiplies. Two services at 99.9% each (illustrative) give a dashboard at about 99.8% before retries. A cycle also means neither can start or degrade without the other.

To prove it, find the seam from evidence, not opinions:

- **Traces.** Use the Application Insights dependency map, plus the query below, to count calls and caller→callee edges per dashboard render, and spot A→B→A cycles.
- **Change coupling from git.** How often a change in one repo needs a change in the other within the same sprint, and how often both deploy together.
- **Event storming with product and instructors.** Map the events ("Course published", "Student enrolled", "Assignment submitted", "Deadline extended") and note *who* triggers each.

```kusto
// Shape only — check the current docs.
dependencies
| where timestamp > ago(1d) and type == "HTTP" and operation_Name == "GET /dashboard"
| summarize calls = count() by operation_Id, edge = strcat(cloud_RoleName, " -> ", target)
| summarize avgCallsPerRender = avg(calls), renders = dcount(operation_Id) by edge
| order by avgCallsPerRender desc
```

**2. Production architectural fix**

You have three moves:

- **Merge.** Put both in one service and one database, so the joins become local.
- **Move the data.** Each side keeps an event-fed copy of what it needs.
- **Add a composition read model** for the dashboard.

I would use all three, in this order.

1. **Mitigate now with a dashboard read model.** A "student dashboard" projection subscribes to events from both services and stores one document per student. Rendering becomes one read: no hops, no cycle. It carries the usual CQRS lag concerns (see [Q219](#sa-m05/h-q219-read-your-own-writes-for-seller-price-edits)). A short-term alternative is parallel calls with timeouts in the BFF. That cuts latency but leaves the coupling.
2. **Re-cut by actor.** In edtech the event storm usually shows two real contexts:
   - **Catalogue.** Instructors author and publish courses. It changes slowly and is read-heavy.
   - **Learning.** A student's enrolment, schedule, progress, deadlines and grades. It changes per student and is write-heavy.

   Move schedule and progress out of "course" into a merged Learning service with the enrolment code. Most of the 11 calls were these two halves talking to each other.
3. **Decouple the remaining edge with owned copies.** Learning keeps the course data it needs (title, module list, deadline rules) from `CoursePublished` and `CourseChanged` events, sent through an outbox (see [Q211](#sa-m05/h-q211-dual-writes-that-lose-and-invent-orders)). Catalogue keeps enrolment counts from `StudentEnrolled` events. Commands no longer call across. A Catalogue outage now only freezes new publishing, and students keep working.
4. **Add guardrails.**
   - A fitness test that fails the build on any new synchronous call cycle between services.
   - An alert when calls per dashboard render exceed a budget (say 3, illustrative).
   - Change-coupling reviewed each quarter.

**3. Key trade-offs**

| Move | Gain | Cost |
|---|---|---|
| Merge Learning | Local joins and one consistent transaction | Bigger service, one team owns more |
| Event-fed copies | Runtime independence | Duplicated data, plus eventual consistency on course edits |
| Dashboard read model | One fast read | Another projection to rebuild and keep in sync |
| Parallel BFF calls only | Quick latency win | Coupling and shared outages stay |

If change coupling is low and the teams differ, keep the services separate and rely on copies plus the read model. Merge when they change together.

#### Follow-up question and quick answer

> **Follow-up:** An instructor changes a deadline. Is it acceptable that a student sees the old deadline for a few seconds?
>
> **Quick answer:** Usually yes, if the rule that *enforces* the deadline runs in Learning against its own copy, which has the latest event it has processed. For extensions granted to one student, Learning owns the extension outright, so there is no lag at all.

> 🔗 **Go deeper:** [Pattern: Bounded contexts and context mapping](#dp-modular-monolith-ddd/h-pattern-bounded-contexts-and-context-mapping) · [Event storming: how SwiftBite found its seams](#services-breaking-monolith/h-event-storming-how-swiftbite-found-its-seams) · [Q41. Diagnosing a distributed monolith](#services-interview-principal/h-q41-how-do-you-diagnose-a-distributed-monolith-and-when-would-you-merge-microservices-back-together)

### Q229. Modular monolith before 30 microservices

> **Scenario.** A 12-engineer insurance-broker start-up plans 30 microservices on AKS from day one for a product with 2,000 daily users. As the reviewing architect, what do you recommend instead, and which measurable signals would justify splitting a module into its own service later?

#### Architectural answer

**1. Root cause / core challenge**

Microservices mainly solve organisational and scaling problems: many teams blocking each other, and parts of a system with very different load. This start-up has neither problem yet.

Do the maths:

- **Team.** Twelve engineers is two teams. Thirty services is 2.5 services per engineer, each with its own pipeline, schema, alerts, dependency upgrades and on-call runbook.
- **Load.** 2,000 daily users, at an illustrative 200 requests each, is 400,000 requests a day, about 5 per second on average. One small app instance serves that.

Learn lists the costs plainly:

- the whole system is "more complex";
- testing across service dependencies is hard;
- chatty APIs add latency;
- it needs "a mature DevOps culture";
- teams should "carefully evaluate" whether they have the skills.

Its boundary guidance adds: "When in doubt, start with more coarse-grained microservices." Its antipattern list warns against splitting before you understand the business domain. Day one is exactly when you understand it least. So the 30 boundaries will be wrong, and wrong boundaries across a network are expensive to move (see [Q228](#sa-m05/h-q228-chatty-course-and-enrolment-services)). AKS adds a platform to run: upgrades, node pools, ingress and policy.

To prove it, ask for the context map and the user journeys. Count how many services one "quote to bind" journey touches, and price the platform's run-cost and toil against the team's capacity.

**2. Production architectural fix**

1. **Build a modular monolith.** One deployable with five to seven modules, aligned to bounded contexts. For a broker that might be:
   - Clients
   - Quotes
   - Policies
   - Carrier integration
   - Billing
   - Documents

   Each module has a public contracts project (commands, queries, events). Everything else is internal.
2. **Give each module its own data.** One Azure SQL database, one schema per module, and a module-scoped `DbContext`. There are no cross-schema joins. Modules call each other through contracts in process, and publish integration events through an outbox. That makes the [one-database decision](#sa-m05/h-q210-one-booking-database-or-a-saga-for-car-rental) real while keeping later extraction cheap.
3. **Enforce boundaries with architecture tests in CI**, so the monolith stays modular when deadlines bite.
4. **Deploy simply.** Use App Service with deployment slots, or Azure Container Apps with revisions, as one app plus a background worker. Around it: Service Bus for carrier integration, Key Vault, Application Insights and zone redundancy where the SLA needs it. If you outgrow that later, [Q100](#sa-m02/h-q100-outgrowing-container-apps-for-mtls-and-daemonsets) covers moving to AKS.
5. **Write the extraction signals into an ADR**, and review them each quarter. Extract a module only when two signals hold for a sustained period (thresholds illustrative):
   - **Independent scaling.** One module's resource profile diverges. For example, Documents uses more than half the app's CPU at month-end while everything else idles.
   - **Deploy-frequency conflict.** One module ships daily but waits on others' tests or freezes. Measure lead time per module and how often a release is blocked by another module.
   - **Team ownership.** A dedicated team of five or more owns the module, and most of its commits come from that team.
   - **Fault isolation.** The module's failures, such as carrier timeouts or memory leaks, caused incidents that took down unrelated journeys.
   - **Compliance scope.** It handles card data or special-category data. Isolating it shrinks the audit scope and network boundary.
   - **Technology need.** It needs a different runtime, for example a Python pricing model.

   When signals fire, extract with a [strangler facade](#dp-strangler-acl/h-pattern-strangler-fig).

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
| Modular monolith | One pipeline, local transactions, cheap refactoring | Shared deploy cadence and one runtime, so discipline is needed |
| App Service or Container Apps | Little platform work | Less control than AKS over networking and DaemonSets |
| Architecture tests | Boundaries survive deadlines | Test upkeep as modules evolve |
| 30 microservices on AKS | Independent everything | Platform and coordination tax the team can't yet afford |

Choose differently if several independent teams already exist, or one component's load or compliance needs are clearly different from day one.

#### Follow-up question and quick answer

> **Follow-up:** The founders say investors and hires expect "microservices". How do you answer?
>
> **Quick answer:** Show the extraction ADR. Modules with owned schemas and contracts are services in waiting, and each can leave in weeks once a signal fires. Meanwhile the team ships features instead of running a platform.

> 🔗 **Go deeper:** [Pattern: Modular monolith](#dp-modular-monolith-ddd/h-pattern-modular-monolith) · [Step 2: enforce the boundaries with architecture tests](#services-breaking-monolith/h-step-2-enforce-the-boundaries-with-architecture-tests) · [The tipping-point scorecard](#services-monolith/h-the-tipping-point-scorecard)

### Q230. Per-experience BFFs for web, TV and mobile

> **Scenario.** A streaming service runs one BFF for web, smart TV and mobile; a mobile-only release broke TV playback for 40 minutes, and the BFF team now gates six client teams. Do you split into per-client BFFs, adopt GraphQL federation, or something else, and how do you handle the duplicated logic?

#### Architectural answer

**1. Root cause / core challenge**

One BFF for three experiences is a general-purpose API in disguise. It has the two problems Learn's Backends for Frontends page describes:

- **Competing demands** on "a single deployable resource".
- **A separate backend team**, so that "changes requested by one frontend team must be validated with other frontend teams".

Sam Newman, who named the pattern, warns that this model leads to "highly bloated code".

The 40-minute outage shows the coupling at run time. A mobile change touched a shared playback path, for example the response shape or the selection of DRM licence and manifest. TV clients, which update slowly and tolerate little, broke. Nothing deployed per client, so nothing could roll back per client.

The bigger smell is *why* splitting looks scary. If "duplicated logic" means entitlement checks, DRM rules or playback decisions, then domain logic is living in the BFF. That is what has to move.

To prove it:

- Classify each BFF code path as presentation, aggregation, domain or cross-cutting.
- Count endpoints shared by more than one client.
- Measure how long client-team requests wait in the BFF backlog.
- Break down playback-start success by device class around the incident.

**2. Production architectural fix**

1. **Push domain logic down first.** A Playback service owns entitlement, licence and manifest selection, with device capabilities as input. The behaviour that broke TV then lives in one place, with its own tests, and no BFF can diverge on it.
2. **Split into per-experience BFFs owned by the client teams.** Newman's rule is "one experience, one BFF", so three BFFs: web, TV and mobile. iOS and Android share mobile if one experience and one team own them. Each BFF only shapes, aggregates, paginates and caches for its client. Learn says to keep cross-cutting concerns out of BFFs and handle them with gateway routing and offloading. Here that means API Management in front, routing by host or path.
3. **Strangle the shared BFF, TV first.** TV is the most fragile client with the slowest update cycle. Fork the current TV paths into a TV BFF, route TV traffic to it, then prune it. Mobile follows. Whatever remains becomes the web BFF. The old BFF team joins client teams, or becomes the platform team for the gateway and shared libraries.
4. **Handle duplication deliberately.**
   - **Presentation.** Duplicate freely.
   - **Domain.** Move it into a service. Newman suggests abstracting when you are about to implement something for the third time.
   - **Cross-cutting** (auth middleware, telemetry, resilience policies). Put it in small versioned libraries that hold no business rules.

   Learn lists shared libraries among the microservices antipatterns. A shared "aggregation library" would just rebuild the monolith in package form.
5. **Make deployment independent and canaried per BFF.**
   - Separate pipelines and apps.
   - Revision traffic splitting for each BFF (see [Q96](#sa-m02/h-q96-canary-revisions-for-exam-submissions)).
   - Automatic rollback on per-device SLOs, such as playback-start success and time to first frame.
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
| Per-experience BFFs | Team autonomy and a smaller blast radius | Three services to run, plus some duplicated presentation code |
| GraphQL federation | One graph, clients choose fields | Schema governance becomes the new gate, plus composition and query-cost controls |
| Shared library plus thin BFFs | Less duplication | Library releases re-couple every team |

Learn notes that GraphQL with frontend-specific resolvers can make BFFs unnecessary. Consider federation once many clients mostly *browse*, and a platform team can run the supergraph. Playback stays a focused API either way.

#### Follow-up question and quick answer

> **Follow-up:** Won't three BFFs make the TV and mobile apps behave inconsistently?
>
> **Quick answer:** Rules that must agree, like entitlement, licence and rating locks, live in the Playback service, so they can't diverge. Presentation is *meant* to differ per device. Contract tests against Playback plus shared per-device dashboards keep both teams honest.

> 🔗 **Go deeper:** [Pattern: Backends for Frontends](#dp-gateway-bff/h-pattern-backends-for-frontends) · [API gateway vs BFF vs service mesh](#dp-cheatsheet/h-api-gateway-vs-bff-vs-service-mesh) · [Q33. How would you design a BFF?](#services-interview-senior/h-q33-how-would-you-design-a-backend-for-frontend-bff)

### Q231. Token theft from local storage and the BFF fix

> **Scenario.** A bank's single-page app keeps OAuth access and refresh tokens in browser local storage; a compromised third-party marketing script exfiltrated tokens from 3,000 sessions. How does a BFF holding tokens server-side behind secure cookies change the threat model, and which new risks, such as CSRF, does it bring?

#### Architectural answer

**1. Root cause / core challenge**

Local storage is readable by every script that runs in the page's origin. A marketing tag loaded on authenticated pages runs with the same privileges as the bank's own code, so one compromised vendor script could read and send both tokens. The refresh token is the worse loss: it outlives the tab and keeps minting access tokens from the attacker's machine. If the identity provider is Microsoft Entra, Learn says refresh tokens issued to a `spa` redirect URI last 24 hours, so the attacker's window was up to a day per session.

RFC 10017 (BCP 212, August 2026) names this exact threat: persistent token theft. It ranks BFF, then token-mediating backend, then browser-only client, and "strongly recommends" a BFF for applications that handle personal data.

How to prove it:

- Inventory every script on authenticated pages and whether a Content Security Policy constrained it.
- In the IdP sign-in logs, look for refresh-token redemptions for the 3,000 users from IP addresses and user agents that never signed in interactively.

**2. Production architectural fix**

1. **Contain the incident.** Remove the script from authenticated pages. Revoke the affected users' sessions; in Entra, "Revoke sessions" revokes all their refresh tokens. Review payments made from the stolen sessions.
2. **Introduce the BFF as a confidential client.** The BFF runs the authorisation code flow with PKCE and authenticates to the IdP with a certificate or federated credential, never a shared secret in config. Tokens live server-side in a session store, such as Azure Managed Redis with encryption, keyed by an opaque session ID. The browser holds only a cookie. The BFF proxies API calls (YARP works) and attaches the access token. RFC 10017 also says the BFF must proxy only to an explicit allowlist of downstream APIs.
3. **Set the cookie the way the RFC says:** `Secure` and `HttpOnly` (MUST), plus `SameSite=Strict`, `Path=/`, no `Domain`, and a `__Host-Http-` name prefix (SHOULD).
4. **Defend against CSRF, because cookies are sent automatically.** `SameSite` is enough only if no other app shares your site, and a subdomain takeover breaks it. So also require a custom header, such as `X-CSRF: 1`, on every API call. That forces a CORS preflight, which a hostile origin can't pass, and the BFF rejects requests without it, including bodiless POSTs. ASP.NET Core antiforgery tokens are an acceptable alternative.
5. **Harden the session.** Issue a new session ID at sign-in to prevent fixation, use idle and absolute timeouts, and delete server-side tokens at logout.
6. **Close the gap the BFF leaves.** Malicious script can no longer *steal* tokens, but it can still ride the session through the user's open page, which RFC 10017 says only stopping the code prevents. So deploy a strict, nonce-based CSP, keep marketing tags off authenticated pages, and sign high-value payments.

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
| BFF holding tokens | Nothing in the browser to steal | A stateful, high-value tier: harden it, monitor it and patch it first |
| Server-side session store | Small cookie, instant revocation | Redis capacity, zone redundancy, and a session outage becomes a sign-in outage |
| `SameSite=Strict` | Strong CSRF baseline | Strict cookies aren't sent on cross-site navigations, so test deep links and the sign-in return |
| Custom-header CSRF check | Simple, works for every API call | Every client call must set it, and CORS must stay tight |

#### Follow-up question and quick answer

> **Follow-up:** Why not keep the SPA, hold tokens in memory only, and use short-lived access tokens?
>
> **Quick answer:** In-memory storage stops persistent theft, but malicious script can still request fresh tokens through a silent flow, so RFC 10017 ranks the browser-only client last. For a bank handling personal data, use the BFF.

> 🔗 **Go deeper:** [The BFF and token-handler pattern](#sec-oauth-flows/h-the-bff-and-token-handler-pattern-tokens-never-reach-the-browser) · [CSRF and SameSite](#sec-owasp-web-api/h-6-csrf-and-samesite-requests-the-user-never-meant) · [Browser apps: the RFC 10017 ranking](#sec-cheatsheet/h-browser-apps-the-rfc-10017-ranking)

### Q232. Mobile BFF fan-out with deadlines and partial responses

> **Scenario.** A travel app's mobile BFF fans out to nine services per home-screen load; when recommendations slows to 3 s, home-screen p95 hits 3.2 s and BFF instances run out of outbound connections. How do you redesign aggregation with deadlines, parallel calls and partial responses so one slow dependency degrades gracefully?

#### Architectural answer

**1. Root cause / core challenge**

The aggregator treats all nine calls as equally mandatory and waits for the slowest one. Home-screen latency becomes the maximum of nine latencies, or worse, their sum if some calls run in sequence. So 3.2 s is simply recommendations' 3 s plus everything else.

Connection exhaustion follows from Little's law: connections in use = request rate × time each is held. Take an illustrative instance serving 300 home loads a second. At 100 ms, recommendations needs about 30 concurrent connections. At 3 s it needs about 900. Every one of them sits in the same process as the eight healthy dependencies. Nothing caps the slow one, so it eats sockets, threads and memory that the others need, and on App Service it can also exhaust SNAT ports (see [Q135](#sa-m03/h-q135-snat-exhaustion-on-app-service-payment-calls)). There is also no whole-request deadline. `HttpClient.Timeout` defaults to 100 seconds, and the standard resilience handler's total timeout defaults to 30 s, so nothing stops waiting at a time the user would accept.

How to prove it:

- In Application Insights, recommendations' dependency p95 tracks the home screen's.
- The `System.Net.Http` metrics show open connections and connection queue time climbing for that host.

**2. Production architectural fix**

1. **Mitigate now.** Put a feature flag on the recommendations call that returns the home screen without that section. Give the call a tight attempt timeout.
2. **Set a whole-request deadline with per-call budgets.** Give the home screen an illustrative 800 ms budget. Classify the sections:
   - **Critical**, such as trips and profile: these fail the request if they fail.
   - **Optional**, such as recommendations and offers: these get their own budget, for example 300 ms, and a fallback.

   Start all nine calls in parallel. Create one `CancellationTokenSource` linked to `HttpContext.RequestAborted` and call `CancelAfter` with the budget.
3. **Propagate cancellation.** Pass the token into every call, so a timed-out or abandoned request frees its connection at once rather than when the dependency answers. Send the remaining budget downstream in a header (gRPC has deadlines built in) so services stop work nobody will read.
4. **Return partial responses with section-level fallbacks.** Each section carries a status of `ok`, `stale` or `omitted`. For recommendations, serve the user's last cached list from Azure Managed Redis, then a popular-destinations list, then omit the section.
5. **Isolate each dependency in a bulkhead.** Give each one its own typed client from `IHttpClientFactory` with its own `SocketsHttpHandler`, so each has its own connection pool. Set `MaxConnectionsPerServer` explicitly rather than trusting the default. Add a concurrency limit with no queue, so excess calls fail fast into the fallback instead of piling up. Learn's HttpClient guidance covers pooling and `PooledConnectionLifetime` for DNS changes.
6. **Cache what doesn't change per request,** and precompute recommendations offline so the BFF reads a result.
7. **Let the client render sections independently.** Show the critical sections first and fill in optional sections from a second, lazy call. A slow recommendations call then never blocks the first paint.
8. **Add guardrails.** Set a latency SLO per section, alert on fallback rate, and run load tests that inject 3 s of latency into each dependency in turn.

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
| Hard deadline | Bounded p95 whatever a dependency does | Some users see stale or missing sections |
| Partial responses | One slow service no longer fails the screen | Clients and contracts must handle section status |
| Per-dependency pools | Blast radius limited to one section | More clients to configure and tune |
| Cached fallbacks | Content the user still values | Staleness, and cache cost |

#### Follow-up question and quick answer

> **Follow-up:** Product says recommendations drive 20% of bookings. Can you really drop them?
>
> **Quick answer:** You don't drop them; you stop letting them block the rest. Cached recommendations served within budget convert far better than live ones behind a 3-second spinner. Measure conversion by section status to prove it, and fix recommendations' own latency as a separate goal.

> 🔗 **Go deeper:** [Partial responses and the fan-out failure problem](#dp-gateway-bff/h-partial-responses-and-the-fan-out-failure-problem) · [Timeouts and deadline propagation](#sd-resilience/h-timeouts-and-deadline-propagation) · [Pattern: Bulkhead](#dp-resilience/h-pattern-bulkhead)

### Q233. Two writers on legacy inventory tables

> **Scenario.** A manufacturer is strangling a 15-year-old .NET Framework ERP; after eight months 40% of traffic reaches new services, but old and new code both write the inventory tables, and nightly stock counts disagree by 2%. How should data ownership move during a strangler fig migration?

#### Architectural answer

**1. Root cause / core challenge**

The team moved *behaviour* without moving *ownership*. Two codebases now apply their own rules to the same rows. A typical case: the new service reserves stock when an order is placed, while legacy decrements stock when the order is picked. Add a unit-of-measure conversion that rounds differently, or a legacy trigger the new code doesn't know about, and you get double decrements, lost updates and drift. A 2% gap is what two sets of invariants on one table look like.

Learn's Strangler Fig pattern warns you to plan for data stores both systems use. Its database example has one rule at its core: at any moment, exactly one system is the system of record for a domain's data.

How to prove it:

- Tag every write with its origin. Use a dedicated SQL login per system, plus change data capture or SQL Server Audit.
- Break the nightly discrepancy down by warehouse, SKU, movement type and the last writer. The drift will cluster where both writers touch the same SKU on the same day.

**2. Production architectural fix**

1. **Stop the bleeding.** Choose one writer for inventory *today*. Usually you send the new service's stock changes through legacy, via an anti-corruption layer that calls legacy's stored procedures or API. Correct the counts from a physical stock count.
2. **Define the unit of ownership as an aggregate, not a table or column.** Here the aggregate is stock per warehouse and SKU, with stock movements as its ledger. Migrate ownership one warehouse at a time, not "the quantity column".
3. **Phase A: the new service reads legacy.** It reads through the anti-corruption layer, which translates legacy codes and units. All writes still go through legacy.
4. **Phase B: the new service owns writes.** For each migrated warehouse:
   - The new service owns writes in its own database and publishes every change through a transactional outbox (see [Q211](#sa-m05/h-q211-dual-writes-that-lose-and-invent-orders)).
   - A sync adapter applies those changes to the legacy tables for legacy *readers*, such as MRP and finance reports.
   - An ownership registry records which system owns each warehouse.
   - A write fence in the legacy database rejects any other writer for owned warehouses.
5. **Phase C: legacy reads through the API.** Point legacy readers at the new service's API, switch off the sync, and drop the legacy tables. Learn advises treating removal of legacy objects as a deliberate final step, because rollback is easy until then and costly after.
6. **Run reconciliation as a safety net,** not as the sync. Each night, and hourly during cutovers, compare per-warehouse and per-SKU totals between the two stores. Alert above an agreed tolerance and classify every break.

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
| One writer per aggregate | Drift has one cause, and one owner fixes it | Cutovers are sequential and need a registry |
| Per-warehouse cutover | Small blast radius, rollback per site | Cross-warehouse transfers span owners, so they need a saga or the ACL |
| Sync back to legacy | Legacy readers keep working | Readers see changes late, so reports must tolerate lag |
| Write fence | Turns silent drift into a loud error | Unknown legacy writers fail, which is the point, so find them in test first |
| Reconciliation job | Catches what the design missed | Compute cost, and someone must own the breaks |

#### Follow-up question and quick answer

> **Follow-up:** Couldn't you keep both writers and add optimistic concurrency with a `rowversion` column?
>
> **Quick answer:** That prevents lost updates on a single row, but not two different business rules for reserving and decrementing stock. You'd still have two owners, and you could never retire either one. Use `rowversion` as a stopgap during the freeze, not as the target design.

> 🔗 **Go deeper:** [Q29. Routing and keeping data in sync during a strangler migration](#dp-interview-senior/h-q29-in-a-strangler-migration-how-do-you-route-traffic-and-keep-data-in-sync-between-legacy-and-new) · [Pattern: Anti-Corruption Layer](#dp-strangler-acl/h-pattern-anti-corruption-layer) · [Strangler fig vs branch by abstraction vs anti-corruption layer](#dp-cheatsheet/h-strangler-fig-vs-branch-by-abstraction-vs-anti-corruption-layer)

### Q234. Legacy endpoint bypasses the strangler facade

> **Scenario.** A public-sector licensing agency's strangler facade on APIM Standard v2 routes renewals to the new service, but a penetration test finds the legacy renewals endpoint still answers directly on its old hostname, without the new authorisation checks. What went wrong, and how do you close it for every migrated route?

#### Architectural answer

**1. Root cause / core challenge**

A strangler facade controls only the traffic that passes through it. Migration changed *routing* but not *reachability*. The old hostname still resolves publicly, the legacy web tier still accepts internet traffic, and the new authorisation lives in the gateway's `validate-jwt` policy and the new service, so the legacy path never sees it. The team's definition of done was "the route points at the new service". It should have been "the old path is closed".

If the new renewals service is also public and trusts the gateway to authorise, it is the next bypass.

How to prove it, and how far it goes:

- Build a route inventory: every migrated path and every hostname that ever served it, including old, internal and staging names.
- Probe each one from outside the network.
- In legacy access logs since cutover, any renewals request not from the gateway is a bypass or an attack. Treat that window as a possible incident.

**2. Production architectural fix**

1. **Close the hole today.** Add a deny rule for the renewals paths at the legacy web server or its WAF. Alternatively, point the old hostname's DNS at the facade's custom domain, so old clients pass the new checks.
2. **Make the backends reachable only from the facade.** On Learn, Standard v2 supports **outbound VNet integration**, which reaches backends in one connected VNet or any peered VNet, and on-premises through them. It also supports an **inbound private endpoint**. Full VNet injection is Premium v2 (and classic Developer and Premium) only. Integration needs a dedicated subnet delegated to `Microsoft.Web/serverFarms`: /27 minimum, /24 recommended, with an NSG attached. Then:
   - **Legacy or new service on App Service:** add a private endpoint in the integrated or peered VNet and disable public network access.
   - **On VMs or on-premises:** allow 443 only from the integration subnet's prefix, using NSG or firewall rules reached over peering, ExpressRoute or VPN.
3. **Authenticate the gateway to the backend.** The network is one control; identity is another.
   - For legacy IIS, use `authentication-certificate` with a Key Vault certificate referenced by `certificate-id`, and have the site require that client certificate.
   - For new services, Learn prefers `authentication-managed-identity`, which gets an Entra token for the backend's app registration. The backend then checks the audience and the caller's identity.
4. **Authorise in the new backend too.** The gateway does coarse checks: a valid token, a scope, a rate limit. The renewals service must still validate the user's token itself and check resource-level rules, such as "this licence belongs to this caller".
5. **Retire old hostnames properly.** Either repoint them at the facade or delete them. When you delete a backend, delete its CNAME too: a dangling record invites subdomain takeover.
6. **Add the guardrail: a per-route check in the definition of done.** Each migrated route goes through three gates: routed through the facade, legacy path closed, check passing. Run the check in the pipeline and nightly from outside the network.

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
| Private backends through VNet integration | Removes the bypass class, not one instance | Subnet planning, private DNS, and peering or VPN for on-premises |
| Repoint the old hostname at the facade | Old clients keep working, securely | The facade now carries legacy names and certificates |
| Managed identity to new services | No secrets to rotate | The backend must validate tokens, and policy editors can misuse the identity (Learn warns of this) |
| External route scan | Catches regressions continuously | A route inventory someone must keep current |

#### Follow-up question and quick answer

> **Follow-up:** If the backend is fully private, why does it still need its own authorisation?
>
> **Quick answer:** Because "only the gateway can reach me" isn't the same as "this caller may renew this licence". A policy mistake, a new internal caller or a compromised peer VNet would all pass the network check. The gateway rejects obvious junk cheaply, and the service makes the decision that matters.

> 🔗 **Go deeper:** [Strangler fig production guardrails](#dp-strangler-acl/h-production-guardrails) · [The gateway: APIM as a policy enforcement point](#sec-zero-trust/h-the-gateway-apim-as-a-policy-enforcement-point) · [Q155. Locking an App Service origin to one Front Door profile](#sa-m04/h-q155-locking-an-app-service-origin-to-one-front-door-profile)

### Q235. Stalled strangler at 70 percent

> **Scenario.** An airline's strangler migration has stalled at 70% for a year: the last 30% of the legacy reservations system hides deep coupling, the facade carries 60 routing rules, and running both estates costs £180,000 a month. How do you decide whether to finish, freeze or re-plan, and what does finishing look like?

#### Architectural answer

**1. Root cause / core challenge**

The first 70% was the loosely coupled edge: read-heavy, well-bounded routes that strangled cleanly. The last 30% is the core, where booking records, inventory and fare rules share tables and call each other. Route-by-route strangling doesn't work there, because nothing in it can be cut at the facade without cutting the data. So "30% left" measures traffic, not effort, and the plan never said what happens at the core.

The cost is concrete: £180,000 × 12 = £2.16 million a year to keep both estates alive. Much of it, such as legacy hosting, licences and support, doesn't fall until legacy is *fully* off. The 60 facade rules are a second tax: each one is a place for a bypass (see [Q234](#sa-m05/h-q234-legacy-endpoint-bypasses-the-strangler-facade)) or a routing bug.

How to prove it:

- Map every remaining legacy capability with four measures: traffic share, business value, change rate (tickets and commits a month) and coupling (shared tables and call-graph degree).
- Split the £180,000 into costs that fall per capability migrated and costs that fall only at full retirement.

**2. Production architectural fix**

1. **Put the remaining 30% on a value-by-coupling grid.**
   - High change and high value: these justify finishing.
   - Low change and low value: freeze or delete. Some capabilities nobody uses any more can be retired rather than migrated.
   - High coupling: needs a different technique, not more routing rules.
2. **Use a different technique for the hard core.**
   - **Data first.** Move ownership of the core aggregates (bookings, then inventory) with CDC, an outbox and an anti-corruption layer, one aggregate at a time, as in [Q233](#sa-m05/h-q233-two-writers-on-legacy-inventory-tables). Routes follow the data.
   - **Buy.** If the core is undifferentiated, a commercial reservations product may beat a rewrite.
   - **Re-host while finishing.** Moving the legacy core to cheaper hosting cuts part of the monthly cost without changing behaviour.
3. **Make the decision explicit.**
   - **Finish:** worth it if the one-off cost and risk are less than the falling costs over the payback period. Payback in months = finishing cost ÷ monthly saving at full retirement.
   - **Freeze:** encapsulate legacy behind a stable API, stop all changes to it, and accept the run cost as a known line item. Learn notes you can keep a facade as an adapter, but it is transitional architecture whose cost you must weigh.
   - **Re-plan:** shrink scope by deleting, buying or freezing, with a new end date.
4. **Set an exit criterion and a retirement date.** Write them into the funding decision. Name one accountable owner. Report progress as legacy capabilities retired and the monthly cost removed, not as percentage of traffic.
5. **Shrink the facade.** Delete rules that carried no traffic over an agreed window. Collapse per-endpoint rules into prefix routes. Give every remaining rule an owner and an expiry date. Fewer rules means fewer bypasses and faster reviews.
6. **Define finished,** and audit against it:
   - Legacy is switched off, not just idle, after zero traffic for an agreed period.
   - Data is migrated or archived under retention rules, with a read path for auditors.
   - Facade rules are removed. Learn's last phase removes the facade itself, or keeps it as the permanent gateway by deliberate choice.
   - DNS records, certificates, firewall rules, service accounts and secrets are deleted, leaving no dangling names.
   - Licences and support contracts are ended, and the cost line reads zero.
   - The team is reassigned, and runbooks and the architecture records are updated.

**3. Key trade-offs**

| Option | When it wins | Cost |
|---|---|---|
| Finish (data first) | The core changes often or blocks the product roadmap | The highest one-off effort and risk, plus a long dual-write period |
| Buy | The core is a commodity | Migration, licence lock-in and less control |
| Freeze behind an API | The remaining 30% rarely changes | You keep paying a share of the £180,000 a month, and skills decay |
| Re-plan scope | Some capabilities can be deleted | Hard conversations with their owners |

#### Follow-up question and quick answer

> **Follow-up:** The board asks for one number to decide. What do you give them?
>
> **Quick answer:** The payback period: finishing cost divided by the monthly cost that disappears only at full retirement, alongside the risk of carrying on. If payback is shorter than the core's remaining life, finish. Otherwise freeze it behind an API and stop calling it a migration.

> 🔗 **Go deeper:** [Pattern: Strangler Fig](#dp-strangler-acl/h-pattern-strangler-fig) · [Q34. Running a strangler-style modernisation at enterprise scale](#ea-interview-tier2/h-q34-how-would-you-run-a-strangler-style-modernisation-at-enterprise-scale) · [Composition 2: strangler fig, anti-corruption layer and branch by abstraction](#dp-selection-matrix/h-composition-2-strangler-fig-anti-corruption-layer-branch-by-abstraction)

## Resilience: circuit breaker, bulkhead and retry with jitter (Q236–Q244)

### Q236. Circuit breaker for a slow odds validator

> **Scenario.** A sportsbook's bet-placement API calls a third-party odds validator; when it slows to 10 s responses for five minutes, bet p99 rises from 250 ms to 30 s and stays there 20 minutes after it heals. Where does the circuit breaker go, what are its thresholds, and what happens to bets while it is open?

#### Architectural answer

**1. Root cause / core challenge**

A slow dependency is worse than a dead one. A dead one fails in milliseconds. A slow one holds a thread, a socket and a request slot for every call. By Little's law, in-flight work equals arrival rate × latency. Illustratively, at 400 bets/s, normal in-flight work is 400 × 0.25 s = 100 requests. At 10 s it is 4,000, and pools, queues and the validator's own backlog all fill.

A p99 of exactly 30 s is a clue. It matches the defaults of .NET's standard resilience handler (10 s attempt timeout, three retries, 30 s total timeout), which suggests an untuned client. Every bet waited the full budget, and the retries multiplied load on a struggling validator.

Learn's Circuit Breaker pattern warns that long dependency time-outs block threads before a breaker trips.

The 20-minute tail after recovery is backlog, not the validator. Requests queued in Kestrel, the thread pool and the HTTP connection pool are still being served in arrival order. Most of those callers have already given up, so the API spends 20 minutes doing work nobody is waiting for.

To prove it, chart in-flight requests, the thread-pool queue length (`dotnet-counters`) and the validator's dependency duration on one timeline, and count requests whose server duration exceeded the client's timeout.

**2. Production architectural fix**

1. **Shed the stale queue first.** Pass `HttpContext.RequestAborted` down every call, so cancelled requests stop. Put a small queue limit on the inbound concurrency limiter, so excess bets get a fast 503 instead of waiting.
2. **Timeout before breaker.** Place the attempt timeout inside the breaker, so slow calls count as failures. Polly has no separate slow-call ratio. A timeout set just above the validator's normal p99.9 (for example, 800 ms) turns "slow" into a `TimeoutRejectedException`. The HTTP breaker treats that exception as a failure.
3. **The breaker lives on the bet API's outbound client to the validator.** It does not go at the edge, because only this client knows the validator's health. Size the thresholds to your traffic. Polly's defaults are a 0.1 failure ratio, a minimum throughput of 100, a 30 s sampling window and a 5 s break. Shorten the window so a five-minute brownout trips it within seconds.
4. **Don't retry bets here.** A placement isn't safe to repeat without an idempotency key, and odds move.
5. **Add a bulkhead.** Cap concurrent validator calls, so the validator can never hold every request thread.
6. **Decide what an open breaker means for a bet.** This is a trading and compliance decision, not a coding one:
   - **In-play bets:** reject with a clear "odds can't be confirmed, please try again" message. Accepting a bet at stale in-play odds is the classic way to be picked off.
   - **Pre-match bets under a stake limit:** optionally accept them as `PendingValidation`, queue them on Service Bus, and validate asynchronously when the breaker closes, then confirm or void with a notification. Confirm with compliance that your licence allows this.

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

7. **Add a guardrail.** Alert on breaker state changes, and run a load test that injects 10 s validator latency and asserts p99 recovers within one sampling window.

**3. Key trade-offs**

| Choice | Gain | Cost |
|---|---|---|
| Tight 800 ms timeout | Threads are freed fast | Some slow-but-valid calls fail, so tune it from real percentiles |
| Reject when open | No exposure at stale odds | Lost turnover during incidents |
| Accept as pending | Keeps pre-match revenue | Void-and-notify flow, regulatory review, customer annoyance |
| Small inbound queue | No 20-minute tail | More visible 503s during spikes |

#### Follow-up question and quick answer

> **Follow-up:** The validator vendor says their p99 is 2 s on match days. Doesn't an 800 ms timeout break you every Saturday?
>
> **Quick answer:** Then the timeout comes from match-day data, set per bet type or through dynamic reload. Better still, hedge to a second validator endpoint after the p95 delay. The non-negotiable part is a timeout inside the breaker, far shorter than 30 s.

> 🔗 **Go deeper:** [Circuit breakers: the fuse box](#services-resilience/h-circuit-breakers-the-fuse-box) · [Timeouts and deadline propagation](#sd-resilience/h-timeouts-and-deadline-propagation) · [Load shedding and admission control](#sd-resilience/h-load-shedding-and-admission-control)

### Q237. Synchronised half-open probes across a fleet

> **Scenario.** A logistics company's 200 instances each run their own circuit breaker against a carrier-rates API; when the API recovers, every breaker goes half-open at once and the synchronised probe burst knocks it over again, three times in an hour. How do you fix half-open behaviour across a fleet?

#### Architectural answer

**1. Root cause / core challenge**

The 200 breakers are independent but not uncorrelated. They all saw the same failure, so they opened within the same second. They all have the same fixed `BreakDuration`, so they all reached half-open together.

In Polly v8 the transition is lazy: the first call after the break elapses becomes the probe. Polly's diagrams show one probe per breaker, but 200 breakers still means 200 probes. When those succeed, 200 instances close and release full traffic together, plus any retries their callers queued.

Meanwhile the carrier API is at its weakest. Its caches are cold, and its autoscaler may have scaled in while traffic was zero. A step from 0% to 100% load knocks it over, every breaker reopens, and the cycle repeats.

Learn's pattern describes half-open as letting "a limited number of requests" through so a recovering service isn't flooded. Here the limit is enforced per instance, never per fleet.

To prove it, plot the `OnOpened`, `OnHalfOpened` and `OnClosed` events from Polly telemetry across all 200 instances, binned per second. The transitions line up in tight vertical stripes. The carrier's 5xx rate spikes within a second of each half-open stripe.

**2. Production architectural fix**

1. **Jitter the break duration.** Polly's `BreakDurationGenerator` computes the break at runtime, and it overrides `BreakDuration`. Return a base plus a random spread, so the fleet's half-open moments spread across tens of seconds instead of one instant:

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

2. **Ramp after closing.** Closing should not mean "100% now". Put a rate limiter in front of the breaker. Its permit rate starts at about 10% of normal when the circuit closes and rises over a minute or two, so the carrier warms up gradually. This is the slow-start idea from load balancers. Polly has no built-in slow start, so treat it as custom code: a token bucket whose refill rate you raise from the `OnClosed` callback.
3. **Make the decision once, not 200 times.** Use one of two options:
   - **A central egress point.** Route carrier calls through an API Management backend with a circuit-breaker rule plus `limit-concurrency`. Learn notes that gateway instances don't synchronise breaker state and that, after the trip duration, "traffic resumes" with no half-open ramp. So a handful of gateway units replaces 200 breakers, but you still need the concurrency cap.
   - **A shared health signal.** One prober, such as a single scheduled job, checks the carrier's health endpoint and publishes the state (for example, a key in Azure App Configuration). Each instance drives its breaker with Polly's `ManualControl` (isolate or close). Learn's pattern suggests pinging a health endpoint instead of probing with real traffic.
4. **Ask the carrier for back-pressure.** If you can influence the carrier, ask it to return `429` or `503` with `Retry-After` while it warms up, and honour it. API Management's breaker rule can accept `Retry-After` (`acceptRetryAfter`). If the carrier is third-party, write it into the integration contract.
5. **Degrade while open.** Serve cached rates with an "estimated" flag, so an open breaker costs accuracy rather than bookings.
6. **Add a guardrail.** Alert when more than a set share of instances change breaker state within the same 5 s bin. That stripe is the signature of fleet synchronisation.

**3. Key trade-offs**

- **Jitter** is one line of code but lengthens the average outage by half the spread. Keep the spread inside the business's tolerance for cached rates.
- **Slow-start ramp** protects the carrier, but some requests are refused or served from cache while the ramp runs.
- **A central gateway** gives fewer, coarser breakers and one place to cap concurrency. It adds a hop, a cost line and a shared failure domain.
- **A shared health signal** gives the best fleet behaviour, but the prober becomes a dependency. If it dies, instances fall back to their local breaker, never to "always closed".

#### Follow-up question and quick answer

> **Follow-up:** Why not just make every instance's half-open allow 1% of its traffic instead of one probe?
>
> **Quick answer:** Because 1% × 200 instances is still a synchronised 200 × 1% step, aligned by the identical break timer. Spreading the moment matters more than shrinking the size. Jitter the break, then ramp the rate. A percentage probe only helps once the probes are no longer all firing in the same second.

> 🔗 **Go deeper:** [Q30. How do you tune a circuit breaker?](#services-interview-senior/h-q30-how-do-you-tune-a-circuit-breaker) · [Load shedding and admission control](#sd-resilience/h-load-shedding-and-admission-control) · [Q194. Cold gateway cache floods a fragile fare engine](#sa-m04/h-q194-cold-gateway-cache-floods-a-fragile-fare-engine)

### Q238. Fail-open authorisation fallback exposes bookings

> **Scenario.** A hospital-style appointment portal falls back to "allow" when the circuit breaker on its authorisation service opens, so during a 12-minute outage any signed-in user could view any booking. How should fallbacks differ for security-critical dependencies, and what should the portal have done instead?

#### Architectural answer

**1. Root cause / core challenge**

The team applied an availability pattern without classifying the dependency. A fallback should answer "what is the safest useful thing to do without this?" For a recommendations service the answer is "show nothing". For an authorisation service it is "deny". "Allow" turned a 12-minute availability incident into a 12-minute confidentiality breach.

This is the OWASP API Top 10's broken object-level authorisation, delivered by configuration. It usually comes from a generic wrapper (`catch → return true`) or a shared fallback policy copied from a non-security client.

A second flaw sits underneath. A simple rule ("patients see their own bookings") needed a network call at all. The ownership check needs only the token's subject and the booking's owner column, which the booking service already holds.

To prove the scope of exposure, join access logs to ownership for the outage window:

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

1. **Fail closed now.** Change the fallback to deny. Return `503` with a plain page ("We can't show bookings right now. Your appointments are unchanged"), not `403`, so users aren't told they have lost access. Alert on every authorisation breaker opening.
2. **Run the breach process in parallel.** Appointment data in a health setting is likely special-category personal data.
   - Use the query above to list affected records and the users who viewed them.
   - Involve the DPO. Under UK GDPR, a breach likely to risk individuals must be reported to the ICO within 72 hours of becoming aware, where feasible, and individuals must be told without undue delay if the risk is high.
   - Record the breach either way, with the reasoning. Confirm duties for your jurisdiction with legal.
3. **Move coarse rules local.** Ownership ("subject = booking.patientId") and role checks from token claims run in-process, with no dependency. The remote service handles only the hard cases, such as delegated carers, clinicians by care relationship, and break-glass access.
4. **Embed the policy engine.** Run it as a library or sidecar that evaluates locally against a signed policy bundle synced from the central service. An outage of the central service then freezes policy updates. It doesn't stop decisions.
5. **Cache decisions narrowly.** Cache only *allow* decisions previously returned for an exact (user, resource, action, policy version) tuple, with a short TTL (for example, 5 minutes, illustrative). Serve them while the service is down. Never synthesise a new allow, and evict on revocation events where you have them.
6. **Make the authorisation service itself highly available.** Use zone-redundant replicas, a read-optimised policy store, and an SLO stricter than any caller's.
7. **Add guardrails.**
   - A chaos test (for example, Azure Chaos Studio, or a fault-injecting handler in staging) that kills the authorisation service and asserts other users' bookings return `503`, never `200`.
   - A code-review rule or analyser that flags any fallback returning "allow".

```csharp
// Shape only: the fallback can narrow access, never widen it
FallbackAction = args => Outcome.FromResultAsValueTask(
    decisionCache.TryGetAllow(user, bookingId, "read", policyVersion)
        ?? AuthzDecision.Deny("authz-unavailable"))
```

**3. Key trade-offs**

| Option | Availability | Risk |
|---|---|---|
| Fail closed (deny) | Lowest: booking views stop | None beyond annoyance |
| Local claim and ownership checks | High for common paths | Logic lives in two places, so test them together |
| Embedded engine with synced policy | High | Policy staleness equals the sync lag |
| Cached prior allows | Medium | A revoked grant lives until TTL expiry |
| Fail open | Highest | A reportable breach. Never acceptable |

#### Follow-up question and quick answer

> **Follow-up:** Clinicians in the emergency department say "deny" endangers patients. Do you make an exception?
>
> **Quick answer:** Yes, but as break-glass, not fail-open. It is an explicit, separately authenticated action, limited to the clinician role. It is logged with a reason, alerted to the privacy team and reviewed afterwards. It works locally without the authorisation service. That keeps access possible while keeping every access attributable.

> 🔗 **Go deeper:** [Mitigation T25: fail closed on the risk check](#sec-threat-modeling/h-mitigation-t25-fail-closed-on-the-risk-check) · [4. A resource-based authorisation handler (the PDP)](#sec-entra-authz/h-4-a-resource-based-authorisation-handler-the-pdp) · [Q198. Token introspection on every call inflates p99](#sa-m04/h-q198-token-introspection-on-every-call-inflates-p99)

### Q239. Retry amplification across five layers

> **Scenario.** A payments gateway's 40-second Azure SQL Database failover turned into a 14-minute outage because the mobile app, APIM, the BFF, the service and the data client each retried three times, multiplying 2,000 RPS into hundreds of thousands of attempts. Where should retries live, and how do retry budgets fix this?

#### Architectural answer

**1. Root cause / core challenge**

Retries multiply across layers. If each of 5 layers makes 1 attempt plus 3 retries, one tap can become 4^5 = 1,024 attempts at the database. If "three times" means three attempts in total, it is 3^5 = 243. Learn's transient-fault guidance gives the two-layer version: a retry count of three on both calls "adds up to nine".

Most of that work is orphaned. An upper layer's timeout is shorter than the retry sequence below it, so it sends a fresh request while lower layers still retry the old one. When the 40 s failover ends, the database meets a wall of new connections and replayed work, not 2,000 RPS. It slows, timeouts fire again, and the storm sustains itself for 14 minutes.

There is also a hidden sixth layer. `SqlConnection` has its own connection retry (`ConnectRetryCount`, default 1). Learn warns that combining it with application retries multiplies again, for example 4 × 3 = 12.

To prove it, count SQL calls per end-user operation (numbers illustrative):

```kusto
AppDependencies
| where TimeGenerated between (datetime(2026-11-12 14:02) .. 20m) and DependencyType == "SQL"
| summarize sqlCalls = count() by OperationId
| summarize p50 = percentile(sqlCalls, 50), p99 = percentile(sqlCalls, 99), maxCalls = max(sqlCalls)
```

A normal request makes 1–3 calls. During the storm, p99 runs into the dozens or hundreds.

**2. Production architectural fix**

1. **Retry at one layer per hop type.** For a database failover, that is the data client, which is closest to the fault and knows which errors are transient.
   - Learn's Azure SQL guidance is to wait 5 s before the first retry, grow exponentially to at most 60 s, and open a fresh connection before retrying a command.
   - Use SqlClient's configurable retry logic (off by default; the built-in providers add jitter) or the EF Core execution strategy. Pick one, not both.
2. **Everyone else fails fast.**
   - APIM: no `retry` policy on payment operations, which are POSTs.
   - BFF and service: no retries. They pass the error and the deadline up.
3. **Allow the mobile app one jittered retry at most.** It must reuse the same idempotency key and honour `Retry-After`. That one retry covers the user's network, which no server layer can see.
4. **Propagate a deadline.** The edge stamps a header such as `x-deadline` (for example, now + 20 s, illustrative). Each layer subtracts its elapsed time, and the data client stops retrying when the remainder can't fit another attempt. Work for abandoned requests stops instead of piling up.
5. **Add retry budgets.** Learn recommends a process-wide budget on top of per-request limits, giving the example of "no more than 60 retries per minute" against a dependency.
   - A ratio form scales with traffic: each success earns 0.1 retry token, and each retry spends 1. Retries can then never exceed about 10% of load (illustrative).
   - When the budget is empty, fail immediately.
   - Polly has no built-in budget, so implement it in the retry's `ShouldHandle` against a shared counter.
6. **Make retries safe.** Use idempotency keys on the payment command, so any surviving retry can't double-charge.
7. **Add guardrails.** Run a failover drill under load in staging, and alert on the ratio of retries to requests per dependency.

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
| Retry only at the data client | Bounded load, about 4 attempts per request at worst | Upper layers see more raw errors |
| Deadline propagation | No orphaned work | Every hop must read and forward the header |
| Retry budget | The storm is capped regardless of design mistakes | During big incidents, some retryable requests fail at once |
| Learn's 5 s first wait | The database gets breathing room | Adds latency, so the user-facing deadline must allow it |

#### Follow-up question and quick answer

> **Follow-up:** If the data client retries for up to 20 s, won't APIM's backend timeout cut it off anyway?
>
> **Quick answer:** It will, if the timeouts aren't ordered. Timeouts must shrink inwards, APIM's above the BFF's above the service's, with the data client's retry window inside them all. The deadline header makes that ordering explicit per request, instead of relying on five teams' config files agreeing.

> 🔗 **Go deeper:** [Retry budgets: the multiplication nobody does](#messaging-failures/h-retry-budgets-the-multiplication-nobody-does) · [Q49. Design the resilience pipeline for checkout's call to ShipWise, with a retry budget across every layer.](#dp-interview-principal/h-q49-design-the-resilience-pipeline-for-checkout-s-call-to-shipwise-with-a-retry-budget-across-every-layer) · [Q215. Idempotency keys for a timed-out debit](#sa-m05/h-q215-idempotency-keys-for-a-timed-out-debit)

### Q240. Jittered reconnects for 50,000 IoT gateways

> **Scenario.** After a 2-minute regional network blip, 50,000 manufacturing IoT gateways reconnect with a fixed 5-second retry, and ingestion sees a perfectly synchronised spike every 5 seconds for 25 minutes. Why does exponential backoff alone not cure this, and which jitter strategy do you choose and why?

#### Architectural answer

**1. Root cause / core challenge**

The blip ended for every gateway at the same instant, so every retry clock started together. A fixed 5 s interval keeps them in lockstep for ever: 50,000 connection attempts arrive in the same second, then nothing for 4 s.

IoT Hub limits the *rate* of new device connections, not just the total. For Free, B1 and S1 hubs the limit is the higher of 100/s or 12/s per unit. Learn's own example says 100,000 devices on one S1 unit need about 16 minutes at best. On a one-unit S1 hub, 50,000 devices need at least 50,000 ÷ 100 = 500 s even if they arrive perfectly smoothly.

Above the throttle, IoT Hub first queues ("traffic shaping"), then rejects with `429 ThrottlingException`. Rejected gateways retry on the next tick, still synchronised. Each tick wastes most of its attempts, and the herd drains slowly over 25 minutes.

Exponential backoff alone doesn't fix this. The schedule t₀+1, +2, +4, +8 s is deterministic, so identical clients that failed together retry together. The spikes get rarer, but each spike is still the whole fleet. Only randomness breaks the correlation.

Reconnection also releases each gateway's buffered telemetry at once, so ingestion takes a second surge.

To prove it, look at the IoT Hub **Connected devices** and **Successful connects** metrics, plus the throttling-errors metric. They show a sawtooth with a 5 s period.

**2. Production architectural fix**

1. **Pick full jitter with a cap for the fleet.** The classic analysis is the AWS Architecture Blog's "Exponential Backoff and Jitter" (2015). It compares three strategies:
   - **Full jitter:** sleep = random(0, min(cap, base × 2ⁿ)).
   - **Equal jitter:** keep half of the backoff and randomise the other half. The post calls it "the loser", because it does more work and takes longer.
   - **Decorrelated jitter:** sleep = min(cap, random(base, previous × 3)). It finishes slightly faster than full jitter but makes more calls.

   For a fleet against a hard connection-rate limit, full jitter spreads load most evenly and needs no state. Polly's exponential jitter uses a decorrelated-jitter variant, which is fine for server-side clients.
2. **Size the spread to the throttle.** Choose a cap that gives a spread window W of at least fleet ÷ admitted rate. Illustratively: 50,000 ÷ 100/s = 500 s, so a cap around 8–10 minutes. Alternatively, temporarily add units to raise the rate.
3. **Jitter the first attempt too.** On detecting the drop, wait random(0, a few seconds) before attempt one, because the blip synchronised every gateway's start.
4. **Use the SDK's policy, not a hand-rolled loop.** Learn says the IoT Hub device SDKs default to exponential backoff with jitter. The Python SDK is an exception: it retries dropped connections at a fixed 10 s interval by default. Audit the firmware for both cases. Reconnect to the hub rather than reprovision through DPS, which has its own quotas and a per-provisioning cost.
5. **Rate-limit the backlog flush on the device.** Use a token bucket for buffered telemetry, sending newest or alarm data first.
6. **Add server-side protection.** IoT Hub already throttles. For any ingestion tier you run yourself, add admission control, and return `Retry-After` that devices honour.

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

7. **Add a guardrail.** Run a staged-disconnect test on a few thousand simulated devices, and alert on reconnect sawtooth patterns.

**3. Key trade-offs**

- **Full jitter** is the smoothest and stateless, but some devices wait close to the cap, so the slowest reconnect takes longer than the average.
- **Decorrelated jitter** is faster on average with more total attempts. Pick it where completion time matters more than hub load.
- **A larger cap** is kinder to the hub but means longer data gaps. Agree the maximum acceptable gap with operations.
- **Temporary extra units** buy rate quickly but cost money for every hour you keep them.

#### Follow-up question and quick answer

> **Follow-up:** Plant managers want the alarm data from critical lines first. Does random jitter break that?
>
> **Quick answer:** Give priority, not luck. Critical gateways get a smaller jitter window or a separate hub, or a separate connection-rate share where a dedicated hub isn't justified. Every device sends alarm messages before backlog telemetry. Jitter spreads the herd, and prioritisation decides who goes first inside it.

> 🔗 **Go deeper:** [Retries done right: backoff, jitter and budgets](#sd-resilience/h-retries-done-right-backoff-jitter-and-budgets) · [Deep dive 6: the thundering herd at 18:00:00](#sd-case-flash-sale/h-deep-dive-6-the-thundering-herd-at-18-00-00) · [Q195. Top-of-minute bursts under a per-minute limit](#sa-m04/h-q195-top-of-minute-bursts-under-a-per-minute-limit)

### Q241. Bulkheads between PDF exports and dashboards

> **Scenario.** A SaaS reporting service shares one HTTP client pool and one worker pool between a slow PDF-export dependency and its fast dashboard API; at month-end, exports pile up and dashboards time out for every tenant. How do you apply bulkheads, using pools, queues or separate deployments, and how do you size them?

#### Architectural answer

**1. Root cause / core challenge**

Two workloads with latencies two orders of magnitude apart share **one set of slots**. Little's law says in-flight work equals arrival rate × time in system. A PDF call that takes 40 seconds holds its slot 400 times longer than a 100 ms dashboard query, so a modest month-end export burst fills every slot and the dashboards queue behind it.

The slots hide in three places:

- **The HTTP pipeline.** If both dependencies sit behind one named client with `AddStandardResilienceHandler()`, they share its first stage, a concurrency limiter that defaults to 1,000 permits with a queue of 0. Slow export calls hold permits, and dashboard calls are rejected. If both go through one internal host, they also share that host's connection pool.
- **The worker pool.** One `BackgroundService` with a fixed semaphore, or one queue, serves both exports and dashboard pre-computation.
- **The thread pool,** if any export path blocks on async code.

To prove it, plot in-flight requests per dependency, `RateLimiterRejectedException` counts, worker-slot occupancy by job type and `dotnet-counters` thread-pool queue length. All of them should climb with the export backlog while dashboard latency follows.

**2. Production architectural fix**

1. **Stop the bleeding.** Cap export concurrency at a small number now, and return 202 for new exports instead of rendering them inline.
2. **Split the HTTP bulkheads.** Use one named client per dependency, each with its own handler, connection limit and concurrency limiter. Shape only — check the current docs:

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

3. **Move exports out of the request path.** Use Asynchronous Request-Reply. The API accepts the export, writes it to a Service Bus queue and returns a status URL. An Azure Container Apps **event-driven job** with a KEDA queue scale rule processes the exports. Its `maxExecutions` is the export bulkhead, and the separate compute is a separate failure domain. A continuously running container app with a queue scale rule works too.
4. **Size each bulkhead with Little's law.** Illustrative numbers:
   - **Dashboards:** 600 RPS × 0.25 s p99 = 150 in flight. Add headroom and set 200.
   - **Exports:** the month-end peak is 1,800 an hour, or 0.5 per second, × 40 s = 20 in flight needed. A load test shows the renderer degrades above 16 concurrent, so cap at 16. Throughput is then 16 / 40 = 0.4 per second, and the backlog grows by 0.1 per second, or 360 an hour. That's acceptable for an asynchronous job if you publish an ETA.
5. **Keep tenants fair inside the export lane.** Before enqueueing, enforce a per-tenant cap of, say, 5 in flight (illustrative). A dispatcher round-robins across tenants, so one tenant's 3,000 statements can't delay everyone else's single report.
6. **Add guardrails.**
   - Alert on export queue age and dashboard p99.
   - Track limiter rejections per client.
   - Replay a month-end profile in Azure Load Testing before each close.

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

- **More moving parts.** You now run a queue, a job, a status endpoint and storage for the files. In exchange, a slow renderer can only hurt exports.
- **Hard caps reject work.** A full dashboard bulkhead fails fast instead of queuing. That is the point, but clients need a sensible 503 and `Retry-After`.
- **Static sizes drift.** Revisit the numbers whenever latency or traffic changes, and derive them from measured p99, not guesses.
- **Separate deployments** isolate CPU and memory as well as slots. In-process pools are cheaper but share the process's fate.

#### Follow-up question and quick answer

> **Follow-up:** Why not just autoscale the shared pool at month-end?
>
> **Quick answer:** Autoscale reacts in minutes, and it scales export concurrency along with everything else against a renderer that is already saturated. Bulkheads decide who can use the capacity; autoscale decides how much capacity there is. Use autoscale inside each bulkhead, not instead of them.

> 🔗 **Go deeper:** [Pattern: Bulkhead](#dp-resilience/h-pattern-bulkhead) · [Bulkheads: isolate the blast radius](#sd-resilience/h-bulkheads-isolate-the-blast-radius) · [Backpressure](#sd-resilience/h-backpressure)

### Q242. One tenant's import starves 2,000 small tenants

> **Scenario.** On a multi-tenant analytics platform, one tenant's 400-RPS import job starves 2,000 small tenants of shared worker capacity, and the largest customer threatens to leave over missed latency SLAs. Do you bulkhead per tenant, per pricing tier or move to cells, and what does each option cost?

#### Architectural answer

**1. Root cause / core challenge**

This is Learn's Noisy Neighbor antipattern. The shared worker pool is **first come, first served**, so throughput goes to whoever sends most. A 400-RPS import fills the queue faster than workers drain it, and every small tenant's request waits behind the backlog. Nothing in the platform separates *interactive* work from *bulk* work, and nothing caps a single tenant's share. Learn calls the fix resource governance: quotas, throttling and placement, not just more capacity.

The SLA risk is two-sided. The largest customer is also hurt, because its own interactive queries wait behind its own import.

To prove it, log the tenant ID on every unit of work and chart worker-seconds by tenant, plus queue wait time by tenant. Shape only:

```kusto
requests
| where timestamp > ago(1h)
| summarize workerSec = sum(duration) / 1000, p95Ms = percentile(duration, 95)
    by tenant = tostring(customDimensions.TenantId), lane = tostring(customDimensions.Lane)
| top 20 by workerSec
```

One tenant holding most of the worker-seconds while small tenants' p95 climbs confirms it.

**2. Production architectural fix**

Do this in stages, cheapest first.

1. **This week: per-tenant limits and two lanes.**
   - Route imports to a **bulk lane** with its own queue and worker cap, apart from the **interactive lane**.
   - Cap any single tenant's share of the bulk lane, for example 25% of bulk workers (illustrative). Excess work waits in that tenant's own queue, not in the shared one.
   - Admit requests per tenant at the edge, with API Management `rate-limit-by-key` on the tenant claim (key choice as in [Q197](#sa-m04/h-q197-rate-limit-keys-behind-cgnat-and-rotating-proxies)), or ASP.NET Core's partitioned rate limiter.
   - Dispatch with weighted fair queuing (round-robin across tenant sub-queues), so 2,000 small tenants each get a turn.
2. **Next: per-tier pools.** Give enterprise tenants a pool with reserved capacity, and pool standard tenants together. That is a handful of bulkheads instead of 2,000, and it matches how you price.
3. **For the largest customer: dedicated capacity.** Pin their bulk and interactive work to their own worker pool, or their own stamp, and charge for it. Learn suggests letting tenants buy pre-provisioned capacity. This is the [Q1](#sa-m01/h-q1-fourteen-apps-on-one-plan-with-a-noisy-neighbour) lesson at tenant level.
4. **Later, if scale or blast radius demand it: cells.** With the Deployment Stamps pattern, each stamp serves a subset of tenants and fails independently. A routing layer, such as API Management with a tenant-to-stamp map in Azure Cosmos DB, sends each request to its stamp. Learn advises at least two stamps from the start.
5. **Add guardrails.**
   - Publish per-tenant SLOs.
   - Alert on any tenant above X% of a lane (X is your call).
   - Put the per-tenant usage dashboard in front of account managers too.

**3. Key trade-offs**

| Option | Cost | Ops complexity | Blast radius |
|---|---|---|---|
| Per-tenant limits and fair queuing | Lowest: software only | Low to medium: limit tuning, a fair dispatcher | Still shared: an infrastructure fault hits everyone |
| Per-tier pools | Some idle reserved capacity | Medium: a few pools to size | Per tier |
| Dedicated capacity for one tenant | Highest per tenant, recoverable through pricing | Medium: a special case to deploy and monitor | That tenant is isolated both ways |
| Cells or stamps | Substantial: Learn says multiple copies "substantially" increase cost | High: routing, tenant moves, cross-stamp reporting, drift | Smallest: one stamp |

Choose cells when one region or database can't hold the platform, when regulation demands separation, or when one bad deployment must not reach every tenant. Don't choose them to fix a queueing policy.

#### Follow-up question and quick answer

> **Follow-up:** The largest customer wants a contractual latency guarantee. What do you sell them?
>
> **Quick answer:** Dedicated, priced capacity, either a pinned pool or their own stamp, with an SLO measured per tenant from their own telemetry. On a shared pool you can promise fair share, not latency, because your guarantee depends on everyone else's behaviour.

> 🔗 **Go deeper:** [Pattern: Deployment Stamps](#dp-geode-stamps/h-pattern-deployment-stamps) · [Q52. Tenant isolation and noisy-neighbour protection](#dp-interview-principal/h-q52-trisha-s-promotion-slows-down-every-other-buyer-design-tenant-isolation-and-noisy-neighbour-protection) · [What to limit by](#sd-resilience/h-what-to-limit-by)

### Q243. Per-attempt timeouts that duplicate transfer POSTs

> **Scenario.** A bank's .NET services use the standard HTTP resilience handler with default settings, and a non-idempotent core-banking "transfer" endpoint receives duplicate POSTs whenever the per-attempt timeout fires before the response arrives. What is the hidden interaction between timeouts and retries, and how do you configure resilience per operation?

#### Architectural answer

**1. Root cause / core challenge**

The defaults were built for reads. Learn lists the standard handler's pipeline, from outermost to innermost:

| Stage | Default |
|---|---|
| Rate limiter | 1,000 permits, queue 0 |
| Total timeout | 30 s |
| Retry | 3 retries, exponential backoff, jitter, 2 s base delay |
| Circuit breaker | 10% failure ratio, minimum throughput 100, 30 s sampling, 5 s break |
| Attempt timeout | 10 s |

Retry and the circuit breaker handle 5xx, 408, 429, `HttpRequestException` and Polly's `TimeoutRejectedException`. Learn is explicit that the handler retries **all HTTP methods** by default.

The hidden interaction goes like this:

1. A transfer takes 12 seconds on a busy core-banking host.
2. At 10 seconds the attempt timeout cancels the *client's* wait. The server never hears about it and commits the transfer.
3. The timeout surfaces as `TimeoutRejectedException`, which the retry stage treats as transient.
4. About 2 seconds later, a second `POST` arrives with no idempotency key.

Within the 30-second total budget, two or three attempts fit. A timeout is an **ambiguous outcome**, and retrying a non-idempotent request on an ambiguous outcome manufactures duplicates.

To prove it, pair duplicate transfers by payer, payee and amount; they should be about 12 seconds apart. Then match the client logs, which show a retry attempt after a timeout, with server durations above 10 seconds on the first call.

**2. Production architectural fix**

1. **Stop duplicates today.** On the transfer client, disable retries for unsafe methods. Learn's `DisableForUnsafeHttpMethods()` turns them off for `POST`, `PATCH`, `PUT`, `DELETE` and `CONNECT`. Reconcile and reverse the existing duplicates.
2. **Configure per operation, not per process.** If `ConfigureHttpClientDefaults` adds the standard handler everywhere, call `RemoveAllResilienceHandlers()` on the command client and add its own:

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

   The library rejects a total timeout shorter than the attempt timeout, and a breaker sampling window shorter than twice the attempt timeout.
3. **Make the transfer idempotent.** Generate one key per logical transfer, send it as `Idempotency-Key`, and store it in the same transaction as the ledger posting ([Q215](#sa-m05/h-q215-idempotency-keys-for-a-timed-out-debit)). Only then can you re-enable a narrow retry for this route, because a replay returns the stored result instead of moving money twice.
4. **Treat a timeout as "unknown", not "failed".** Show the customer "pending". Query `GET /transfers/{key}` to settle the outcome, and let reconciliation resolve anything still in doubt ([Q202](#sa-m05/h-q202-crash-safe-payout-steps-and-idempotent-transfers)).
5. **Size timeouts from the server's tail.** Set the attempt timeout above the core host's p99.9, and keep every caller further up above *this* client's total.
6. **Add guardrails.**
   - A `DelegatingHandler` on the command client rejects any unsafe request without an `Idempotency-Key`.
   - An architecture test fails the build if a client used for unsafe methods has retries enabled.
   - Dashboards show retry counts by HTTP method.

**3. Key trade-offs**

- **No retries on commands** means more user-visible "pending" states during blips. The idempotency key removes that cost later.
- **Longer attempt timeouts** hold connections and threads longer, so put commands in their own bulkhead.
- **Several named clients** mean more configuration. That's the price of not having one setting that is wrong for half your calls.
- If the core system can't store idempotency keys, put a façade in front of it that can.

#### Follow-up question and quick answer

> **Follow-up:** Why not just raise the attempt timeout to 60 seconds and keep the retries?
>
> **Quick answer:** That only narrows the window. A connection reset after commit, or a 502 from a proxy, still triggers a retry of a request that succeeded. Only an idempotency key makes the second attempt safe.

> 🔗 **Go deeper:** [Polly v8 resilience with Microsoft.Extensions.Http.Resilience](#services-resilience/h-step-5-polly-v8-resilience-with-microsoft-extensions-http-resilience) · [The order inside one pipeline: Polly's rule](#dp-resilience/h-the-order-inside-one-pipeline-polly-s-rule) · [How an idempotency key works](#services-resilience/h-how-an-idempotency-key-works)

### Q244. Auditing a resilience estate after an IdP blip

> **Scenario.** A telecom's customer-care platform has retries, timeouts, breakers and bulkheads in every service, yet a 2-minute identity-provider blip caused a 45-minute outage; review finds callers timing out before their callees and breakers keyed per host, not per operation. Walk me through auditing and fixing the resilience estate.

#### Architectural answer

**1. Root cause / core challenge**

Each service is locally resilient, but the **system** isn't, because nobody designed the policies together. Four interactions turned 2 minutes into 45:

- **Inverted timeouts.** A caller with a 5-second timeout calls a callee whose own budget is 3 × 4 s plus backoff. The caller gives up and retries while the callee is still working, so every layer multiplies the load it receives.
- **Coarse breakers.** A breaker keyed on a host opens for *every* operation on it. One auth-dependent route failing takes out 40 healthy routes.
- **The IdP on the hot path.** The blip should only have stopped new token *issuance*. It stopped request handling, which means some services introspect tokens or fetch signing metadata per request (the [Q198](#sa-m04/h-q198-token-introspection-on-every-call-inflates-p99) anti-pattern).
- **A synchronised recovery.** When the IdP returned, every instance refreshed tokens and retried at once, hit throttling and extended the outage.

To prove it:

- In Application Insights end-to-end traces, look for caller spans that end before their callee spans.
- Chart breaker state changes by key. You should see host-wide opens.
- Count calls to the IdP's token and metadata endpoints per minute across the incident.

**2. Production architectural fix**

1. **Map the call graph.** Build it from OpenTelemetry traces or Application Map. For every edge, record the timeout, retry count, breaker key and bulkhead. This table is the audit.
2. **Fix the timeout budget.** A callee's *total* time, including retries, must fit inside its caller's *attempt* timeout. Better still, propagate a deadline: pass the remaining budget in a header or as a gRPC deadline, and have each hop stop when it runs out.
3. **Retry at one layer.** Retry next to the failing dependency only. Every layer above fails fast, under a retry budget.
4. **Key breakers per dependency and operation.** Give each downstream operation class its own named client and pipeline, so `GET /balance` and `POST /sim-swap` don't share a fuse.
5. **Take the IdP off the hot path.**
   - **Validate JWTs locally.** `Microsoft.IdentityModel`'s `ConfigurationManager` refreshes signing metadata every 12 hours by default, throttles on-demand refreshes to every 5 minutes, and keeps a last-known-good configuration (`UseLastKnownGoodConfiguration` defaults to true). Use one shared instance per authority, never one per request.
   - **Reuse acquired tokens.** MSAL caches them, and client credentials use an app token cache. Use Microsoft.Identity.Web's distributed cache across instances. Managed identities refresh before expiry.
   - **Lean on the backup system where it applies.** If the IdP is Microsoft Entra ID, its backup authentication system covers managed identities but **not** ordinary service principals.
   - **Back off politely.** On 429 or 5xx, honour `Retry-After`. Learn's daemon guidance says to wait at least 5 seconds before the first retry when there's no header.
6. **Prove it with chaos.** In Azure Chaos Studio, run a DNS-outage or network Scenario against the IdP path in pre-production, then watch the recovery as well as the outage.
7. **Enforce a standard.** Ship one shared resilience package with `ConfigureHttpClientDefaults`, named profiles (query, command, bulk), and a CI check that compares each caller's timeout with its callee's published budget.

**3. Key trade-offs**

- **Deadline propagation** needs every hop to cooperate. Third-party hops get a fixed timeout below the remaining budget.
- **Fine-grained breakers** need more pipelines and more telemetry cardinality.
- **Local JWT validation** means revocation waits for token expiry, unless you add continuous access evaluation or short lifetimes for high-risk scopes.
- **Chaos game days** cost engineering time each quarter, and they are the only proof that a design that looks right on paper actually holds.

#### Follow-up question and quick answer

> **Follow-up:** Half the estate is asynchronous through Service Bus. How does a deadline work there?
>
> **Quick answer:** The deadline becomes data. Set the message time-to-live, or an explicit `expiresAt`, from the caller's remaining budget, and have consumers drop expired work instead of processing it late. Stale work done after the user has gone is pure load during recovery.

> 🔗 **Go deeper:** [Timeouts and deadline propagation](#sd-resilience/h-timeouts-and-deadline-propagation) · [JWKS: where the public keys live, and how they rotate](#sec-tokens/h-jwks-where-the-public-keys-live-and-how-they-rotate) · [Proving it: metrics, Azure Load Testing and Chaos Studio](#dp-resilience/h-proving-it-metrics-azure-load-testing-and-chaos-studio)

## Consensus, leader election, clocks and ordering (Q245–Q250)

### Q245. Fencing tokens for a paused settlement leader

> **Scenario.** An energy-trading firm's settlement scheduler elects its leader with a blob lease; after a 45-second garbage-collection pause, the old leader wakes and submits a batch of settlement instructions the new leader has already sent. What is missing from the design, and how do fencing tokens fix it?

#### Architectural answer

**1. Root cause / core challenge**

A lease gives **exclusion as seen by the lock service**, not as seen by the paused process. A blob lease lasts 15 to 60 seconds, or is infinite. A 45-second stop-the-world pause outlives a short lease. Storage expires the lease, a second instance acquires it, and the first wakes mid-loop, still believing it is leader. Even a "am I still leader?" check before sending is a check-then-act race, because the pause can land between the check and the send.

The lease ID doesn't help either. It only guards writes to *that blob*: a write with a stale lease ID fails. The settlement endpoint knows nothing about blob leases. Learn's Leader Election pattern says this plainly: lease expiration doesn't stop the old process, so use resource-side ownership checks to reject stale-leader writes, and make replayed operations idempotent.

What's missing is **fencing**: a monotonically increasing token issued with each leadership grant, checked by the resource that takes the side effect. That argument is set out in Martin Kleppmann's post on distributed locking.

To prove it:

- The submission log shows the same batch sent from two host names.
- The new leader's acquisition sits between the two sends.
- .NET runtime GC pause telemetry on the old host covers the gap.

**2. Production architectural fix**

1. **Contain the damage.** Reconcile with the counterparty and cancel the duplicates. Give each batch a deterministic ID, such as settlement date, cycle and sequence. If the downstream accepts a unique instruction reference, send the batch ID as that reference.
2. **Issue an epoch on every acquisition.** When an instance wins the lease, it increments `Epoch` in a durable record with a conditional update, for example an Azure SQL row or the lease blob's metadata written with the lease ID. The new epoch is the fencing token.
3. **Check the token at the resource.** Route every submission through a **submission gateway** that you own and that alone holds the settlement credentials. In one transaction it:
   1. Advances `HighestEpoch` only `WHERE HighestEpoch <= @epoch`, and rejects anything lower.
   2. Inserts the batch under a unique `BatchId`.
   3. Only then sends the batch.

   A stale leader's call fails with 409 and the leader stops. This is the same epoch idea that [Q214](#sa-m05/h-q214-three-relay-replicas-and-one-writer-per-subscriber) uses for an outbox relay. The unique batch ID adds idempotency, in the spirit of [Q215](#sa-m05/h-q215-idempotency-keys-for-a-timed-out-debit).
4. **Close the last gap honestly.** The gateway can itself pause between its check and its send. Fencing is complete only where the final system checks the token. Where an external system can't, the idempotent instruction reference and daily reconciliation are the backstop.
5. **Improve leader hygiene.**
   - Use a short lease and renew well before expiry.
   - Cancel leader work when a renewal fails.
   - Tune the GC (Server GC, fewer large-object allocations) to make pauses rarer. That helps availability, not correctness.
6. **Add guardrails.**
   - Alert on any epoch rejection.
   - Track leadership changes and leaderless time.
   - In pre-production, freeze the leader process for longer than the lease and assert that no duplicate leaves.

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

- **An extra hop.** The gateway is a new component on the critical path, so run it highly available with its own single-writer rule per batch.
- **A failover gap.** Learn notes a new leader may wait up to a minute after an unreleased lease expires. That is the price of never having two accepted writers.
- **Managed coordinators** such as etcd or ZooKeeper give stronger elections, and their revision numbers make good tokens. The resource must still check them.

#### Follow-up question and quick answer

> **Follow-up:** Couldn't the gateway use the blob's ETag or lease ID as the fencing token?
>
> **Quick answer:** No. Both are opaque and unordered. The gateway can tell that a value is different, but not that it is *older*, and fencing depends on "reject anything lower than the highest seen". Use a counter that only goes up.

> 🔗 **Go deeper:** [Leader election with a Blob lease, plus an epoch for fencing](#sd-coordination/h-leader-election-with-a-blob-lease-plus-an-epoch-for-fencing) · [Q34. Distributed locks and fencing tokens](#sd-interview-tier2/h-q34-how-do-distributed-locks-work-and-what-are-fencing-tokens) · [Part C: leader election and split brain](#sd-coordination/h-part-c-leader-election-and-split-brain)

### Q246. Quorum placement for a two-region lock cluster

> **Scenario.** A clearing house runs a three-member consensus cluster for its lock service with two members in the primary Azure region and one in the secondary; when the primary region fails, quorum is lost and every service needing a lock stops. How do you place members across zones and regions, and what latency do you accept?

#### Architectural answer

**1. Root cause / core challenge**

A consensus cluster of 2f + 1 members survives f failures, because every decision needs a majority. Three members need two. With a 2 + 1 split, the primary region holds the majority, so losing it leaves one member that can never form a quorum. The cluster chose safety over liveness, as it should: a lone survivor granting locks could clash with the old majority when it returned.

The deeper flaw is that **two regions can never host a quorum that survives the loss of either region**. One side always holds the majority (2 + 1), or neither does (2 + 2). You need a third failure domain. The etcd FAQ adds that 4 members tolerate no more failures than 3.

To prove it, replay the incident from the cluster's metrics (for etcd, `etcd_server_has_leader` falling to 0 on the survivor). Then list every member's region and zone. Any domain holding a majority is a single point of failure.

**2. Production architectural fix**

1. **Contain the outage safely.** Don't promote the lone survivor until the primary is provably fenced: its VMs stopped, or a deny NSG rule in place. etcd and ZooKeeper both document forced-recovery procedures; follow them only under that fence. Otherwise you create two clusters.
2. **Choose the failure domain you must survive.**
   - **Zone loss only:** 3 members in 3 availability zones of one region. Learn says Microsoft aims for an inter-zone round trip under about 2 ms, which suits synchronous commits. A region outage still stops the service.
   - **Region loss:** 5 members as 2 + 2 + 1. Put two in the primary (different zones), two in the secondary (different zones), and a **tie-breaker in a third region**. The majority is 3. Losing any one region removes at most 2 members, so 3 remain.
3. **Accept the latency honestly.** With a leader in the primary, a commit needs the leader, its local peer and one remote member. So **every lock grant, renewal and release waits for at least one cross-region round trip** to the nearest other region. That cost is region-pair dependent. Choose the third region partly on Learn's round-trip statistics, then measure your own path.
4. **Tune timeouts to the measured RTT.** etcd's tuning guide sets the heartbeat at about 0.5–1.5 × RTT and the election timeout at 10 × RTT or more. Its defaults are 100 ms and 1,000 ms.

   ```bash
   # Shape only: assumes a measured worst member RTT of 40 ms (illustrative)
   etcd --name lock-pri-z1 \
     --heartbeat-interval=50 \
     --election-timeout=500 \
     --initial-cluster-state=new
   ```

5. **Or buy the quorum.** Azure Cosmos DB with strong consistency across three or more regions keeps a global majority. Its dynamic quorum can drop one unresponsive region out of three; losing the write region itself needs a failover (check the current docs). Learn gives the write cost as 2 × RTT between the two farthest regions, plus 10 ms at p99. Regions more than 5,000 miles (8,000 km) apart are blocked by default. Store each lock as a lease document with an ETag and an epoch.
6. **Keep fencing.** Whichever store you pick, locks need tokens checked at the resource, as in [Q245](#sa-m05/h-q245-fencing-tokens-for-a-paused-settlement-leader).
7. **Add guardrails.** Run a quarterly Azure Chaos Studio drill that isolates the primary region and asserts that lock grants resume. Alert on leader changes and on any domain holding a majority.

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

| Placement | Survives | Commit latency | Cost |
|---|---|---|---|
| 3 zones, one region | Zone loss | Low, in-region | Lowest |
| 2 + 2 + 1 across regions | Any one region | At least one cross-region RTT | 5 members, a third region to run |
| Cosmos DB strong, 3+ regions | A slow or lost secondary; the write region via failover | 2 × farthest RTT + 10 ms (p99) | RUs in every region, less to operate |

If minutes of lock outage during a region loss are tolerable, stay in-region with a fenced, rehearsed recovery.

#### Follow-up question and quick answer

> **Follow-up:** Why not seven members for even more safety?
>
> **Quick answer:** Five across three regions already survives any one region. Seven only adds tolerance of one more member failure, while every commit waits for four acknowledgements. The etcd FAQ suggests no more than seven; five is the usual sweet spot.

> 🔗 **Go deeper:** [Part D: consensus in plain English](#sd-coordination/h-part-d-consensus-in-plain-english) · [Quorums: N, R and W](#sd-consistency/h-quorums-n-r-and-w) · [etcd: the cluster's memory, kept by Raft](#k8s-control-plane/h-etcd-the-cluster-s-memory-kept-by-raft)

### Q247. Replacing home-grown heartbeat leader election

> **Scenario.** A gaming company built its own matchmaking leader election from HTTP heartbeats; a network partition produced two leaders for nine minutes and double-assigned 14,000 players to game servers. Do you repair the home-grown protocol or adopt a Raft-based store or managed lock, and why?

#### Architectural answer

**1. Root cause / core challenge**

A heartbeat protocol lets each node decide leadership from **its own view**: "I haven't heard from the leader for N seconds, so I'll lead." In a partition, both sides see silence and both promote themselves. A missing heartbeat can't tell a dead peer from an unreachable one, so no timeout value fixes this.

Safe election needs two properties the home-grown design lacks:

- **Quorum intersection.** A leader must win votes from a majority. Two majorities always share a member, and that member votes once per term, so two leaders can't both win. A minority side simply has no leader.
- **Terms.** Each election carries a monotonic number, so a deposed leader's messages are recognisably stale.

Even a correct election isn't enough on its own. A leader paused or cut off mid-assignment still acts on stale beliefs, so the game-server assignment must reject it: that's fencing, covered in [Q245](#sa-m05/h-q245-fencing-tokens-for-a-paused-settlement-leader).

To prove it, find the overlap in the assignment log: two node IDs issuing assignments in the same nine-minute window, and a network event splitting them. Then check that the assignments carry no epoch, and that nothing at the data layer stops a player holding two live assignments.

**2. Production architectural fix**

1. **Contain.** Run a one-off job that finds players with two overlapping assignments, keeps the earlier one and cancels the other. Then pin matchmaking to a single instance until the new election ships.
2. **Adopt, don't repair.** Fixing the protocol properly means re-implementing Raft: votes, terms, persistent state, membership changes and partition testing. That is years of hard-won correctness that etcd, Consul and ZooKeeper already have. Pick the lightest option that fits:
   - **Kubernetes Lease objects**, if matchmaking runs on AKS. Azure operates the control plane, including etcd, and Kubernetes documents Leases for your own workloads' leader election.
   - **A blob lease**, lasting 15–60 s or infinite.
   - **A Cosmos DB lease document** won by conditional replace on its ETag.

   Each one delegates the quorum to a store that already has it.
3. **Mint an epoch on every win.** Increment it in the same conditional write that takes the lease (shape only — check the current SDK docs):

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

   Expiry here uses the writer's clock, so keep lease periods well above clock skew. That's another reason fencing, not the lease, must carry correctness.
4. **Fence at the assignment.** The game-server allocator records the highest epoch it has seen and rejects lower ones. Add a data invariant too: a unique constraint on (player, active assignment), so even a buggy leader can't double-book.
5. **Keep what works.** Keep the matchmaking algorithm, the assignment API and the heartbeats, now used only as health signals for dashboards and load-shedding, never to decide who leads.
6. **Add guardrails.** Run a partition drill in pre-production (Chaos Studio network faults, or NSG deny rules between nodes) and assert zero duplicate assignments. Alert on leader changes and on epoch rejections.

**3. Key trade-offs**

- **Managed lease vs running a cluster.** A blob or Cosmos DB lease adds no infrastructure but costs failover time: a new leader waits for the lease to expire. A self-run etcd or Consul cluster elects faster but is another quorum system to patch and place across zones (see [Q246](#sa-m05/h-q246-quorum-placement-for-a-two-region-lock-cluster)).
- **Availability.** With quorum, a minority partition stops matchmaking instead of double-booking. That's the correct trade for player assignments.
- **Fencing needs cooperation.** The allocator must check epochs. If it can't, the unique-assignment constraint is the backstop.

#### Follow-up question and quick answer

> **Follow-up:** Why not keep the heartbeats and just make the timeout much longer?
>
> **Quick answer:** A longer timeout only makes a partition take longer to cause split brain. It doesn't prevent it, and it slows real failover. Without votes from a majority, both sides can still crown themselves.

> 🔗 **Go deeper:** [Part C: leader election and split brain](#sd-coordination/h-part-c-leader-election-and-split-brain) · [Leader election](#sd-coordination/h-leader-election) · [Q214. Three relay replicas and one writer per subscriber](#sa-m05/h-q214-three-relay-replicas-and-one-writer-per-subscriber)

### Q248. Per-account sequencing instead of wall clocks

> **Scenario.** A digital-wallet ledger orders entries by server wall-clock time across six instances in three zones; auditors find 0.02% of statements where a withdrawal appears up to 180 ms before the deposit that funded it. Why can you not trust wall clocks here, and do you use sequence numbers, hybrid logical clocks or a single sequencer?

#### Architectural answer

**1. Root cause / core challenge**

The withdrawal really did happen after the deposit: the balance check could only pass once the deposit had committed. The ledger then **sorts by a timestamp read from six different clocks**, and that order isn't the order in which things happened.

Three effects combine:

- **Skew between hosts.** Each instance's clock drifts and is corrected separately. Learn's Linux time-sync guidance recommends chrony against the Azure host's PTP clock (`/dev/ptp_hyperv`), but it gives no accuracy figure you could design against.
- **Pauses and steps.** During memory-preserving maintenance a VM can be paused for up to 30 seconds, then have its clock corrected, and chrony's `makestep` can jump time. A clock can even appear to run backwards.
- **Where the time is read.** `DateTime.UtcNow` taken at request arrival on instance A can be later than a reading taken at a later commit on instance B.

Better NTP shrinks the window but never closes it. Causality needs a **logical** order.

To prove it:

- Group the anomalous pairs by (deposit instance, withdrawal instance). Skew concentrates on particular pairs.
- Compare each instance's `chronyc tracking` offset.
- Show that the database's commit order (a `rowversion` column, or ledger tables' transaction IDs, if you use them) has the deposit first in every case.

**2. Production architectural fix**

1. **Sequence per account, assigned by the account's single writer.** Inside the transaction that checks the balance, increment the account's `LastSeq` under the row lock. Order statements by (account, sequence). The deposit must commit before the withdrawal's balance check succeeds, so it always gets a lower number:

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

   Make (AccountId, Seq) the primary key, so a duplicate or out-of-order writer fails loudly. Keep the timestamp for display only.
2. **Handle transfers.** Lock both accounts in AccountId order to avoid deadlocks. Each leg gets its own account's sequence, and a shared `TransferId` links them.
3. **On Cosmos DB, use the same idea.** Partition by account, keep a sequence in the account document, and write the entry and the updated account in one transactional batch with an ETag check. The change feed is ordered per partition key, so downstream consumers see the same order.
4. **Repair history.** Recompute sequences for past entries from database commit order where it's available, regenerate the affected 0.02% of statements and log the correction for the auditors.
5. **Add guardrails.**
   - A nightly check that the running balance by sequence never goes negative.
   - Gap detection on `Seq`.
   - Alerts on chrony offset, kept for logs and Kerberos, not ordering.

Why not the other two?

- **A single global sequencer** (`IDENTITY` or `SEQUENCE`) gives one total order. But Learn notes sequence values are allocated outside the transaction, so allocation order isn't commit order under concurrency, and gaps appear on rollback. It's also a global hot spot for an order nobody needs across accounts.
- **Hybrid logical clocks** keep causality only when the causal message carries the timestamp. Here, the deposit's clock value would have to flow into the withdrawal's balance read. That's workable, but it's more machinery than a counter on the row you already lock.

**3. Key trade-offs**

| Option | Ordering guarantee | Cost |
|---|---|---|
| Per-account sequence | Exact causal order per account | Cross-account statements need a merge rule |
| Single sequencer | Total order, not commit order | Global hot spot, gaps |
| Hybrid logical clocks | Causal, if timestamps propagate | Every path must carry and merge HLCs |
| Better NTP alone | None guaranteed | Cheap, never sufficient |

Choose a global sequencer only if regulators demand one total order across all accounts. Even then, assign it at commit from a single writer, the same one-writer discipline as [Q214](#sa-m05/h-q214-three-relay-replicas-and-one-writer-per-subscriber).

#### Follow-up question and quick answer

> **Follow-up:** What if two instances process the same account at the same time?
>
> **Quick answer:** They serialise on the account row lock, or on the ETag in Cosmos DB, so one waits or retries and gets the next number. The data store is the single writer per account, whichever instance runs the code. If you later shard writers by account, give each shard an epoch, as in [Q245](#sa-m05/h-q245-fencing-tokens-for-a-paused-settlement-leader).

> 🔗 **Go deeper:** [Part E: clocks you can't trust](#sd-coordination/h-part-e-clocks-you-can-t-trust) · [Logical clocks in C#](#sd-coordination/h-logical-clocks-in-c) · [Q36. Lamport clocks and vector clocks](#sd-interview-tier2/h-q36-why-can-t-we-just-use-timestamps-to-order-events-explain-lamport-clocks-and-vector-clocks)

### Q249. Lost edits from last-writer-wins on client clocks

> **Scenario.** A collaborative document-editing SaaS resolves conflicts with last-writer-wins on client timestamps across regions; users with skewed laptop clocks silently overwrite colleagues, losing about 1,500 edits a week. Do you move to vector clocks, CRDTs or a single home region per document, and what are the trade-offs?

#### Architectural answer

**1. Root cause / core challenge**

There are two bugs here, and fixing the clocks fixes only one of them.

- **Untrusted timestamps.** A laptop whose clock runs ahead wins every conflict, even against edits made minutes later. Its owner never knows they are destroying work.
- **Last-writer-wins (LWW) itself.** Two people editing different paragraphs at the same moment are *concurrent*, not ordered. LWW at document or field level throws one edit away however perfect the clocks are. Concurrency is a merge problem, not an ordering problem.

Moving LWW onto a server timestamp, such as Cosmos DB's default `_ts` policy for multi-region writes, removes the first bug and keeps the second.

To prove it, log every write with its base version, the version the client last saw. A **blind overwrite** is a write whose winner didn't contain the loser's change. Count blind overwrites per week, split by clock skew (client timestamp minus server receipt time) and by concurrent edits with normal clocks. That split shows how much a clock fix alone would save.

**2. Production architectural fix**

1. **Stop silent loss this week.** Replace LWW with a conditional write on a server-assigned document version (an ETag). A stale write gets 412 and the client rebases. Users see a conflict instead of losing work.
2. **Pick the text model.**
   - **Vector clocks** detect concurrency exactly, but only *detect* it. You still need a merge, and the metadata grows with every client or replica that ever wrote.
   - **Operational transformation (OT)** sends operations to a server that orders them and transforms concurrent ones. It's proven in hosted editors, but it needs one ordering point per document.
   - **Sequence CRDTs** for text, as used by open-source libraries such as Yjs and Automerge, give every character a stable identity. Any replica can merge any set of operations in any order and converge, which suits offline work and multiple regions.
3. **Recommend CRDTs for document bodies, with a home region per document for persistence.** Clients exchange CRDT updates through a real-time relay. The home region appends each update as a new item with a unique ID. Inserts never conflict, so no LWW policy is ever invoked, and merging happens on read. A background job compacts updates into snapshots. Collaborators in other regions get local-latency typing, because correctness no longer depends on where the write lands.
4. **Keep structured fields server-authoritative.** Title, sharing and permissions stay as ordinary documents with ETag checks. A CRDT that merges two permission changes is a security bug.
5. **If you keep Cosmos DB multi-region writes for other data,** know the options. LWW uses `_ts` by default, or a custom numeric path on the API for NoSQL. A custom merge stored procedure can only be set when the container is created, and unresolved conflicts go to the conflicts feed.
6. **Add guardrails.**
   - Track blind overwrites (target zero).
   - Alert on update-log growth per document.
   - Fuzz-test the merge with random concurrent edit streams, asserting convergence.

**3. Key trade-offs**

| Option | Gains | Costs |
|---|---|---|
| CRDT plus home region | No lost edits, offline editing, local latency everywhere | Metadata and tombstones grow, so you need compaction; merges can interleave text in surprising ways; migrating existing documents |
| OT with a home region | Mature, compact operations | Remote collaborators pay a cross-region trip to the ordering server; weak offline support |
| Single home region, server order | Simplest; ETag-based | Same latency cost; conflicts surface rather than merge |
| Vector clocks | Exact conflict detection | Still needs a merge; metadata growth |

What would change the recommendation: if users rarely edit offline and most collaborators sit near one region, a home region per document with server-ordered OT is simpler and good enough.

#### Follow-up question and quick answer

> **Follow-up:** How do you migrate 1 million existing documents to a CRDT model?
>
> **Quick answer:** Convert lazily. On first open, load the current text as the CRDT's initial state from the home region, and mark the document migrated so old clients get a forced upgrade. Old clients must not write in the old format after that, so version-gate the write API.

> 🔗 **Go deeper:** [Conflicts: when two regions disagree](#sd-multi-region/h-conflicts-when-two-regions-disagree) · [Cosmos DB: multi-region writes and conflict resolution](#sd-multi-region/h-cosmos-db-multi-region-writes-and-conflict-resolution) · [Q41. Conflicting writes across three active regions](#sd-interview-tier3/h-q41-pulsestream-runs-active-active-in-three-regions-two-users-edit-the-same-data-in-different-regions-at-the-same-moment-how-do-you-handle-conflicting-writes)

### Q250. Strong global inventory versus 50 ms writes

> **Scenario.** A global e-commerce platform wants every inventory decrement strongly consistent across three regions for a 5,000-unit flash sale, and product also wants 50 ms writes worldwide. Explain why consensus makes that impossible as stated, then design the alternative: regional allocation, escrow or a single home region.

#### Architectural answer

**1. Root cause / core challenge**

A strongly consistent (linearisable) decrement across regions needs replicas in several regions to agree before acknowledging. A majority of three regions always includes another region, so **every write pays at least one inter-region round trip**, usually more: client to leader, then leader to a quorum.

Azure Cosmos DB states the cost plainly. With strong consistency across more than one region, write latency is 2 × RTT between the two farthest regions, plus 10 ms at p99. Accounts whose regions span more than 5,000 miles (8,000 km) are blocked from strong consistency by default. Strong consistency can't be combined with multiple write regions at all.

So if the farthest pair's RTT is more than about 20 ms, 50 ms is out of reach. For regions on different continents it is far beyond. Get the real figure from Learn's round-trip latency statistics for your region pairs; don't guess it.

This is PACELC: even with no partition, you trade latency against consistency. During a partition (CAP), a cut-off region must refuse sales or risk overselling.

The real requirement isn't a strong global counter. It's **never sell unit 5,001, with fast checkouts**. That reframing opens up the design.

**2. Production architectural fix**

1. **Escrow the stock by region.** Split the 5,000 units into regional quotas by forecast demand, for example 2,500, 1,500 and 1,000 (illustrative). Each region decrements only its own quota with a local, zone-redundant conditional decrement. That's strongly consistent within the region at in-region latency:

   ```sql
   UPDATE dbo.RegionStock
      SET Remaining = Remaining - @qty
    WHERE Sku = @sku AND SaleId = @sale AND Remaining >= @qty;
   -- 0 rows: this region's quota is exhausted
   ```

   The global invariant holds by construction: the quotas sum to 5,000, and no region can go below zero.
2. **Rebalance before a region runs dry.** When a region's remaining stock falls below a threshold (for example 10% of its quota, illustrative), it asks a donor region with surplus. The donor **debits first** in its own transaction, then sends a transfer with an idempotent `TransferId`, and the recipient credits it. Units in flight belong to nobody, so a crash can strand stock but never duplicate it. Reconcile so that sold + regional remaining + in transit = 5,000.
3. **Sweep the tail.** In the final minutes, or when total remaining stock is small, move the remainder to one home region. The last few hundred buyers pay cross-region latency instead of meeting "sold out" while stock sits elsewhere.
4. **Hold with reservation tokens.** A successful decrement returns a reservation with a short TTL. Payment confirms it, and expiry returns the unit to the regional pool. Abandoned carts then don't burn stock, as in [Q205](#sa-m05/h-q205-abandoned-seat-holds-during-an-on-sale-spike).
5. **Add guardrails.**
   - Alert on a broken invariant.
   - Track the rebalance rate and time to rebalance.
   - Watch for regions showing "sold out" while global stock remains.
   - Load-test with a skewed demand mix before the sale.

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

| Option | Latency | Risk | Complexity |
|---|---|---|---|
| Escrow with rebalancing | In-region for most buyers | Stranded units if the forecast is wrong; recovered by the sweep | Transfer protocol and reconciliation |
| Single home region | Remote buyers pay cross-region RTT | That region's outage stops the sale | Lowest |
| Cosmos DB strong, 3 regions | 2 × farthest RTT + 10 ms (p99) | Distance limits; single write region | Low code, high latency |

For a small sale with one dominant market, a single home region is the honest answer.

#### Follow-up question and quick answer

> **Follow-up:** A buyer in Region C sees "sold out" while Region A still has 300 units. Is that acceptable?
>
> **Quick answer:** No. When the local quota hits zero, the region should first trigger rebalancing, then route that buyer's decrement to a region with stock, accepting the higher latency. "Sold out" should mean global stock is zero, which the reconciliation view can answer.

> 🔗 **Go deeper:** [Deep dive 7: one global inventory, or one per region?](#sd-case-flash-sale/h-deep-dive-7-one-global-inventory-or-one-per-region) · [PACELC: the trade-off you pay every single day](#sd-consistency/h-pacelc-the-trade-off-you-pay-every-single-day) · [What does strong consistency cost in latency?](#sd-consistency/h-what-does-strong-consistency-cost-in-latency)

> **Module 5 is complete.** The answers continue in [Module 6 answers · Asynchronous Messaging & Event Streaming](#sa-m06).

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
