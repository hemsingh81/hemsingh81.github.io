---
title: Module 6 answers · Asynchronous Messaging & Event Streaming (Q251–Q300)
track: Solution Architect Interview Encyclopedia
date: 2026-12-10
summary: Full architectural answers to the Module 6 scenarios on Service Bus sessions, locks, dead-lettering, duplicate detection and partitioning, Event Grid, Event Hubs, Kafka on Azure and broker choice, each with the root cause, the production fix, the trade-offs and a bar-raiser follow-up.
---

## In short

This page holds the full answers to Module 6 of the [Solution Architect Interview Encyclopedia](#sa-index-2). The questions cover Service Bus sessions, locks and delivery semantics; dead-lettering, duplicate detection, partitioning and platform changes; Event Grid push, pull, filtering and the MQTT broker; Event Hubs partitions, consumer groups, checkpointing, Capture and geo-replication; Apache Kafka on Azure; and broker choice, ordering and broker-level guarantees.

**Answers so far: Q251–Q265.** Q266–Q285 follow in the next batch. You can see all the remaining titles in [Index Part 2](#sa-index-2/h-module-6-asynchronous-messaging-event-streaming-q251-q300). Earlier modules: [Module 1 answers](#sa-m01) (compute and serverless), [Module 2 answers](#sa-m02) (AKS and containers), [Module 3 answers](#sa-m03) (cloud networking and hybrid), [Module 4 answers](#sa-m04) (edge, load balancing and API gateways) and [Module 5 answers](#sa-m05) (microservices and distributed patterns).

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

## Service Bus sessions, locks and delivery semantics (Q251–Q257)

### Q251. Whale customer serialised on one session

> **Scenario.** A parcel carrier keys Service Bus sessions by customer account to keep tracking updates in order. One marketplace customer now sends 40% of all messages, and its backlog reaches two hours while 30 other session receivers sit idle. What is the root cause, and how do you rekey without losing per-parcel ordering?

#### Architectural answer

**1. Root cause / core challenge**

A session is the unit of **concurrency**, not just of ordering. Learn says only one receiver can hold the lock on a session, and the session processor's `MaxConcurrentCallsPerSession` defaults to 1. So all of the marketplace customer's traffic, 40% of the total, runs through one handler on one receiver, one message at a time.

That session's ceiling is 1 ÷ handler latency. At 25 ms per update that is 40 messages a second (illustrative). If the customer sends more than that, the backlog grows without limit. The 30 idle receivers can't help, because the broker gives them only the sessions nobody holds, and those are nearly empty.

The real mistake is the **ordering scope**. The business needs updates in order per parcel. Nobody needs parcel A's scan to wait for parcel B's. Keying by account orders far more than it must.

To prove it:

- List sessions and their backlog. `GetMessageSessionsAsync` arrived in .NET SDK 7.21.0. You can also peek and group by `SessionId`. One session will hold most of the active messages.
- From processor telemetry, chart messages per second per session. The whale's rate sits flat at about 1 ÷ handler time, while the other receivers log empty session accepts.

**2. Production architectural fix**

1. **Mitigate.** Don't raise `MaxConcurrentCallsPerSession` for the whale, because that breaks ordering. Make its one handler cheaper instead. Within the session, receive a batch (the processor's `GetReceiveActions` lets a handler pull more messages; shape only, check the current docs) and write the updates in one database round trip, in order.
2. **Rekey to the smallest ordering unit.** Put all of one parcel's updates in one session. Don't make that one session per parcel, though. Millions of short sessions each pay an accept-and-idle cost per session ([Q254](#sa-m06/h-q254-short-checkout-sessions-starving-the-session-processor)). Hash the parcel into a fixed set of buckets instead:

```csharp
// Shape only. Stable hash: .NET randomises string.GetHashCode per process
uint bucket = XxHash32.HashToUInt32(Encoding.UTF8.GetBytes(parcelId)) % 512;
var msg = new ServiceBusMessage(body) {
    SessionId = $"p{bucket:D3}",       // every update for a parcel lands in one bucket
    MessageId = scanEventId };
msg.ApplicationProperties["ParcelId"] = parcelId;
msg.ApplicationProperties["ScanTimeUtc"] = scanTimeUtc;
```

   With 512 buckets (illustrative; keep it well above the total concurrent sessions across all receivers), the whale's parcels spread across every receiver. On a partitioned entity, the session ID is also the partition key, so this spreads that load too.
3. **Move account-level needs elsewhere.** Per-account counters and dashboards become a projection fed from the parcel stream. They work if the updates commute, or if they order by event time per parcel.
4. **Cut over safely.** At the switch, old account-keyed messages for a parcel may still be queued while new bucket-keyed ones arrive, so a newer scan could overtake an older one. Two safe options:
   - **Version guard (preferred).** Store the last applied `ScanTimeUtc` (or carrier event sequence) per parcel, and drop anything older. Then old and new streams can drain in parallel, with no pause.
   - **Drain first.** Send new keys to a new subscription, and hold its consumer until the old account session drains. Simpler, but the two-hour backlog becomes cut-over time.
   
   If the old handler kept state in session state, move it to the database keyed by parcel. Learn says session state stays until it is cleared and counts towards the entity's storage quota, so clear the old account sessions' state afterwards.
5. **Add a guardrail.** Alert when the largest session's share of active messages passes a threshold. Load-test with a skewed key distribution, not a uniform one. It's the same noisy-neighbour problem as [Q242](#sa-m05/h-q242-one-tenant-s-import-starves-2-000-small-tenants), at the session level.

**3. Key trade-offs**

| Choice | Gain | Cost |
|---|---|---|
| Bucketed parcel sessions | Load spreads, and order per parcel holds | Head-of-line blocking within a bucket, and the bucket count is hard to change later |
| One session per parcel | No shared buckets | Session churn dominates throughput |
| Version guard at cut-over | No drain window | Every consumer must carry and check a version |

#### Follow-up question and quick answer

> **Follow-up:** The marketplace insists on a webhook feed ordered per account. Now what?
>
> **Quick answer:** Then the account really is the ordering unit, and its throughput is capped by one consumer. Feed it from the per-parcel results through a dedicated, batched single writer with its own queue, so the cap only affects that customer's feed and not everyone's tracking. Put the ceiling in the contract.

> 🔗 **Go deeper:** [The whale customer problem](#messaging-delivery/h-the-whale-customer-problem) · [Choose the smallest unit that needs ordering](#messaging-delivery/h-choose-the-smallest-unit-that-needs-ordering) · [Q214. Three relay replicas and one writer per subscriber](#sa-m05/h-q214-three-relay-replicas-and-one-writer-per-subscriber)

### Q252. Peek-lock held across 90-second core-banking calls

> **Scenario.** A building society's payment-instruction consumer holds a Service Bus peek-lock while calling a core-banking API that sometimes takes 90 seconds. Auto lock renewal is switched on, yet on slow days instructions are processed twice and some reach the dead-letter queue mid-processing. Why is renewal not enough, and how do you redesign the handler?

#### Architectural answer

**1. Root cause / core challenge**

The team is using a broker lease as a distributed lock around a slow, non-idempotent side effect.

A peek-lock lasts 1 minute by default and at most 5 minutes (Learn). Auto-renewal is the client SDK calling `RenewMessageLock` in the background. It is best effort, and Learn calls the lock **volatile**. A lock can be lost to:

- a service update or an OS update;
- a change to the entity's properties;
- a lost connection, because a detached AMQP link can't settle on a new link;
- a slow or skewed clock (the troubleshooting guide says auto-renewal relies on system time);
- `MaxAutoLockRenewalDuration` running out (default 5 minutes), for example when a handler retries a 90 s call three times.

Thread-pool starvation from sync-over-async can also delay the renewal timer.

When the lock goes, the message becomes visible again. A second receiver picks it up and calls core banking a second time, while the first call is still running. That's the duplicate. The first handler's `Complete` then fails with `MessageLockLost`. Each lock expiry raises `DeliveryCount`. After `MaxDeliveryCount` (default 10) the broker dead-letters the message, even though a copy may still be running. That's the "dead-lettered mid-processing" symptom.

To prove it:

- Count core-banking requests per instruction ID. More than one means duplicates.
- In Application Insights, look for failed `ServiceBusReceiver.RenewMessageLock` spans and `MessageLockLost` on `Complete`.
- Check for completed messages with `DeliveryCount` above 1.

**2. Production architectural fix**

1. **Mitigate.**
   - Set the queue's `LockDuration` to 5 minutes, so one missed renewal isn't fatal.
   - Remove in-handler retries of the core-banking call ([Q243](#sa-m05/h-q243-per-attempt-timeouts-that-duplicate-transfer-posts)).
   - Check a local "submitted" table before calling.
2. **Split accept from execute.** The handler only validates, records the intent and completes. That takes milliseconds, so the lock no longer matters.

```csharp
async Task Handle(ProcessMessageEventArgs args) {
    var cmd = Parse(args.Message);                         // permanent errors -> dead-letter now
    await using var tx = await db.Database.BeginTransactionAsync();
    if (!await db.Inbox.AnyAsync(i => i.MessageId == args.Message.MessageId)) {
        db.Inbox.Add(new(args.Message.MessageId));
        db.Instructions.Add(new(cmd.InstructionId, Status.Accepted, cmd)); // unique on InstructionId
        await db.SaveChangesAsync();
    }
    await tx.CommitAsync();
    await args.CompleteMessageAsync(args.Message);         // lock held for milliseconds
}
```

3. **Execute durably.** A durable executor, either a Durable Functions orchestration or a worker that claims rows from the instruction table, drives this state machine:
   - Write `Accepted → Submitting` **before** the call.
   - Call core banking with the instruction ID as the idempotency key and a timeout longer than its slow-day p99.
   - On a timeout, **enquire by reference** before any resubmission ([Q215](#sa-m05/h-q215-idempotency-keys-for-a-timed-out-debit)).
   - A row found in `Submitting` after a crash goes to enquiry, never to a blind resend.
   - Publish the outcome through an outbox.
4. **Keep the inbox.** The inbox stays ([Q217](#sa-m05/h-q217-inbox-table-for-a-scaled-out-points-consumer)), because redelivery is still possible between commit and complete.
5. **Add guardrails.**
   - Alert on `MessageLockLost`, on `DeliveryCount` above 1 for this queue, and on any dead-letter.
   - Alert on instructions in `Submitting` for longer than the enquiry SLA.
   - A review rule: no message handler makes an external call that can approach the lock duration.

**3. Key trade-offs**

- **More moving parts.** You add an instruction table, an executor and an enquiry path. In return, the broker's lock stops guarding money.
- **Asynchronous acknowledgement.** The sender learns "accepted", not "booked". The outcome arrives as an event.
- **Idempotency is still needed.** If core banking can't take an idempotency key, the enquiry-before-retry rule is your only protection, so get the reference lookup agreed first.
- **When to keep a held lock.** Only when the handler is bounded well inside the lock duration *and* the downstream is idempotent.

#### Follow-up question and quick answer

> **Follow-up:** Why not set `MaxAutoLockRenewalDuration` to infinite and be done?
>
> **Quick answer:** That only keeps the renewer trying. The lock is still lost on a connection drop, a service update or clock skew, so duplicates remain. And a hung handler now holds the message forever, hiding the failure. The fix is not to need the lock for 90 seconds.

> 🔗 **Go deeper:** [PeekLock: a library loan with a due date](#messaging-service-bus/h-peeklock-a-library-loan-with-a-due-date) · [5. Locks, renewal and prefetch: the sale-day fix](#messaging-service-bus/h-5-locks-renewal-and-prefetch-the-sale-day-fix) · [The inbox: the outbox's twin](#messaging-outbox/h-the-inbox-the-outbox-s-twin)

### Q253. Prefetch 500 and locks that expire unseen

> **Scenario.** To raise throughput, an online grocer sets prefetch to 500 on 20 Service Bus receivers. When the picking-system API slows at the Saturday peak, the dead-letter queue fills with MaxDeliveryCountExceeded messages that no handler ever touched, while some receivers sit idle. Explain the mechanism and how you would size prefetch.

#### Architectural answer

**1. Root cause / core challenge**

Prefetch takes messages **in a locked state**. Learn says the lock timer starts when the message enters the client buffer, not when a handler picks it up. With 20 × 500, up to 10,000 messages are locked in client memory at once.

At the peak, a receiver running 10 concurrent calls against a 4 s picking API does 2.5 messages a second (illustrative). In a 60 s default lock it gets through about 150 of its 500. The rest expire **in the buffer**.

Learn describes what happens next:

- An expired message is treated as abandoned, refetched and placed at the end of the buffer.
- If the buffer can't be worked through within the lock time, messages are repeatedly prefetched but never delivered in a usable state.
- They reach the dead-letter queue once `MaxDeliveryCount` is exceeded.

Each lap raises `DeliveryCount` without a handler ever running.

The idle receivers share the cause: a prefetched message is locked to the receiver that fetched it. A receiver that has drained its buffer finds nothing available, while its peers sit on 500 each. Learn's guidance for many receivers is a **small** prefetch, giving 10 as the example, exactly so receivers don't sit idle while others hold large caches.

Messages that reach a handler with a nearly expired lock get processed, fail on `Complete` and run again elsewhere, duplicating picking calls.

To prove it:

- Join the dead-lettered `MessageId`s with handler logs. No `ProcessMessage` span means no handler ever ran.
- At handler start, log `LockedUntilUtc − now`. It shrinks towards zero at the peak.
- The queue's active count stays high while some receivers report empty receives.

```mermaid
sequenceDiagram
  participant SB as Service Bus
  participant B as Receiver buffer
  participant H as Handler
  SB->>B: Prefetch 500, all locks start now
  B->>H: Message 1 to 150 processed in 60 s
  Note over B: Message 151 to 500 still waiting
  SB-->>SB: Locks expire, delivery count plus 1
  SB->>B: Same messages refetched to the end of the buffer
  Note over SB: After 10 laps, dead-lettered as MaxDeliveryCountExceeded
```

**2. Production architectural fix**

1. **Mitigate.** Drop prefetch to 0 or a small number and redeploy. Then replay the dead-lettered messages: they were never processed, and the consumer is idempotent anyway. Use Service Bus Explorer or a drain-and-replay job.
2. **Size prefetch from the lock, at the slowest rate.** Learn's rule is that the lock timeout must exceed the cumulative processing time for a full prefetch buffer plus one message. So:
   - `P < r_peak × LockDuration − 1`, where `r_peak` = concurrency ÷ peak latency.
   - At 2.5 messages a second and 60 s, that gives a hard maximum of 149.
   - Learn's rule of thumb at the default lock is **20 × the maximum processing rate** (the same page puts it as n/3 × rate, where n is the lock duration in seconds). That is 50 here. It keeps a two-thirds safety margin.
   - Learn applies the 20× to *all receivers of the factory*, so receivers sharing a client share it.
3. **Keep prefetch at or above concurrency when it's on.** Learn notes that `PrefetchCount` caps how many messages can be in progress, so `MaxConcurrentCalls` above it is wasted.
4. **Apply back-pressure, not buffering.** When picking latency climbs, a consumer circuit breaker pauses or slows the processor ([Q236](#sa-m05/h-q236-circuit-breaker-for-a-slow-odds-validator)). Buffering more locked work only makes this failure worse.
5. **Add guardrails.**
   - Alert on `MaxDeliveryCountExceeded` messages with zero handler attempts.
   - A config test that fails if prefetch exceeds rate × lock ÷ 3.
   - A Saturday-shaped load test with the picking API slowed.

**3. Key trade-offs**

- **Prefetch helps cheap handlers only.** It saves round trips. When the picking API is the bottleneck, it adds risk and no throughput.
- **Longer lock (up to 5 minutes).** It allows a larger buffer, but a crashed receiver's messages stay invisible for longer.
- **Prefetch 0 with many receivers.** This gives the fairest spread and fewest expiries, at the cost of one round trip per receive.
- **Choose differently** for millisecond handlers with few receivers, where Learn recommends a large prefetch.

#### Follow-up question and quick answer

> **Follow-up:** After cutting prefetch, Saturday throughput drops. How do you win it back?
>
> **Quick answer:** Find the real bottleneck first. If it's the picking API, more buffering can't help: raise concurrency only as far as the API can absorb, or batch picking calls. If profiling shows round trips dominate after all, raise prefetch back towards the 20× figure computed from the *peak* rate, not the average.

> 🔗 **Go deeper:** [Prefetch: the hidden lock timer](#messaging-service-bus/h-prefetch-the-hidden-lock-timer) · [Circuit breakers for consumers: pause, don't burn](#messaging-failures/h-circuit-breakers-for-consumers-pause-don-t-burn) · [4. The Service Bus DLQ drain and replay job](#messaging-failures/h-4-the-service-bus-dlq-drain-and-replay-job)

### Q254. Short checkout sessions starving the session processor

> **Scenario.** A cinema-ticketing platform opens one Service Bus session per checkout: about 50,000 short sessions an hour, each with two or three messages. Its session processor, limited to 8 concurrent sessions, manages 30 messages a second against a 600 target while CPU sits at 5%. Where is the time going, and what do you change?

#### Architectural answer

**1. Root cause / core challenge**

The time goes on **session overhead, not message work**. Each of the 8 processor slots runs a cycle:

1. Accept the next available session, a service round trip.
2. Receive the two or three messages.
3. Wait `SessionIdleTimeout` for another message.
4. Close the session.

Service Bus has no "end of session". Learn says there's no defined time or API for when a session expires. So the processor can only learn that a checkout is finished by waiting. If `SessionIdleTimeout` isn't set, the SDK uses `TryTimeout`, which defaults to 60 seconds. `MaxConcurrentSessions` defaults to 8.

Work it backwards (illustrative):

- 30 messages a second ÷ 2.5 messages per session = 12 sessions a second, across 8 slots.
- So each slot spends about 0.67 s per session. The handler work is milliseconds, hence 5% CPU.
- With the 60 s default idle timeout, it would manage about 0.3 messages a second. The team has already shortened it, but accept and idle time still dominate.
- Even the average load, 50,000 × 2.5 ÷ 3,600 ≈ 35 messages a second, is above 30, so the backlog grows all day.

**Little's law** gives the concurrency needed:

- 600 messages a second is 240 sessions a second.
- At 0.67 s each, that's 240 × 0.67 ≈ 160 concurrent sessions, not 8.
- Cut the hold time to 0.2 s, and you need about 48.

To prove it, log the session accept and close times and the handler duration. Compare the session hold time with the summed handler time per session.

**2. Production architectural fix**

1. **Raise concurrency, then cut the hold time.**

```csharp
var processor = client.CreateSessionProcessor("checkout", new ServiceBusSessionProcessorOptions {
    MaxConcurrentSessions = 64,                       // per instance, illustrative; scale out too
    MaxConcurrentCallsPerSession = 1,                 // keep per-checkout order
    SessionIdleTimeout = TimeSpan.FromSeconds(1),     // illustrative
    AutoCompleteMessages = false });

processor.ProcessMessageAsync += async args => {
    await Apply(args.Message);
    await args.CompleteMessageAsync(args.Message);
    if (args.Message.Subject == "CheckoutClosed") args.ReleaseSession(); // don't wait for idle
};
```

   - Learn's troubleshooting guide recommends a short `SessionIdleTimeout` for many sparsely populated sessions.
   - It also warns that a very high `MaxConcurrentSessions` relative to cores can starve the thread pool. Scale out across instances rather than pushing one host to hundreds.
2. **End sessions explicitly.** The producer marks the last message of a checkout. The handler calls `ReleaseSession()`, which Learn describes as stopping new receives so the session closes without waiting for the idle timeout. A late message simply reopens the session.
3. **Question per-checkout sessions.** Ask what ordering is actually needed. If it's only "reserve before pay" within one checkout, there are two cheaper shapes:
   - **Bucketed sessions.** Use `SessionId = hash(checkoutId) mod 256` (illustrative). Sessions become long-lived and busy, so the accept-and-idle cost is paid rarely, and per-checkout order still holds.
   - **No sessions.** Use a plain queue with high `MaxConcurrentCalls` and a per-checkout state machine in the database with optimistic concurrency. An out-of-order message is retried later as a scheduled message.
4. **Watch the broker too.** Learn lists sessions among the features that use namespace compute. On Premium, add messaging units when CPU stays above 75%.
5. **Add a guardrail.** A dashboard of session accepts per second and hold time against handler time, plus a load test with the real session shape.

**3. Key trade-offs**

| Option | Gain | Cost |
|---|---|---|
| Short idle timeout plus `ReleaseSession` | Same design, many times the throughput | A message arriving after release reopens the session at extra cost |
| Bucketed sessions | Session overhead almost disappears | Head-of-line blocking within a bucket |
| No sessions, state machine | Full parallelism | You own the ordering logic and its tests |
| Very high `MaxConcurrentSessions` | Quick win | Thread-pool pressure, more AMQP links |

A very short idle timeout has a catch. Learn's lock page warns that if the session idles out while a message is held without any operation, the message lock is lost. So handlers must be quick.

#### Follow-up question and quick answer

> **Follow-up:** Why not just set `MaxConcurrentCallsPerSession` to 3?
>
> **Quick answer:** It breaks the order within a checkout, which is the only reason for sessions. It also misses the cause: the time isn't spent in handlers, it's spent accepting sessions and waiting for them to go idle.

> 🔗 **Go deeper:** [Sessions: a personal banker per customer](#messaging-service-bus/h-sessions-a-personal-banker-per-customer) · [6. Sessions: ordered sagas with built-in state](#messaging-service-bus/h-6-sessions-ordered-sagas-with-built-in-state) · [10. Throughput, throttling and the bill](#messaging-service-bus/h-10-throughput-throttling-and-the-bill)

### Q255. Poison amendments in an ordered portfolio session

> **Scenario.** A wealth manager's trade-amendment stream uses one Service Bus session per portfolio. One malformed amendment retries for 40 minutes, blocking the whole portfolio, then dead-letters, and the next amendments apply on top of the missing one and corrupt positions. How should poison messages be handled when ordering matters?

#### Architectural answer

**1. Root cause / core challenge**

There are two failures, and the second is worse.

**The consumer retries a permanent error.** A malformed amendment fails the same way every time. Yet it got `MaxDeliveryCount` deliveries (default 10), each waiting out a lock or backoff: 10 × about 4 minutes is roughly 40 minutes (illustrative). Because the session is ordered, nothing behind it moved.

**Dead-lettering is treated as resolution, not as a gap.** Learn is explicit: once the delivery count is exceeded, the message moves to the DLQ "and the receiver continues receiving subsequent messages from the session." The broker did its job. The consumer had no idea which amendment should come next, so amendment n+1 was applied to a state missing n.

The broker's own numbers can't catch this. `SequenceNumber` is gap-free per queue or partition, not per session, so other portfolios' messages fill the gaps. Resubmitting from the DLQ doesn't restore order either. Learn says the resubmitted message gets a new sequence number and loses its place.

To prove it:

- The dead-lettered message shows `MaxDeliveryCountExceeded` with 10 identical deserialisation or validation exceptions in the logs. That points to a deterministic failure.
- Reconcile positions against the order-management system. The divergence starts at that amendment.

**2. Production architectural fix**

1. **Contain the damage.** Freeze applying for the portfolio. Rebuild positions from the last good snapshot, replaying amendments in order with the bad one corrected. Scan other portfolios for the same pattern.
2. **Classify before retrying.**
   - Parse and validate before any side effect.
   - Permanent errors (schema, validation, unknown instrument) get **no retries**. Dead-letter at once, putting the exception type in `DeadLetterReason` and details in the description, as Learn recommends.
   - Transient errors get a short, bounded retry, then the stop below.
3. **Stop the line, don't skip.** When an ordered message is dead-lettered, write `{Status: Blocked, BlockedAt: n, LastApplied: n-1}` to session state with `SetSessionStateAsync`. Session state holds up to 256 KB on Standard and 100 MB on Premium.
   - Each later message in that session is deferred with `DeferMessageAsync`, and its sequence number is appended to session state, never kept only in memory.
   - Deferred messages stay in the queue and don't expire until someone tries to receive them (Learn).
   - Only this portfolio waits; all other sessions keep flowing. This is the fail-closed choice, for the reasons in [Q238](#sa-m05/h-q238-fail-open-authorisation-fallback-exposes-bookings).
4. **Detect gaps yourself.** The producer stamps a contiguous `AmendmentNo` per portfolio. The consumer applies a message only if `AmendmentNo == LastApplied + 1`:
   - lower or equal is a duplicate, so complete it;
   - higher is a gap, so block as above.
   
   This also catches lost, misrouted or reordered messages, not just poison ones.
5. **Repair, then resume in order.**
   - An alert pages the operations desk.
   - A repair tool sends the corrected amendment n into the same session, followed by a `Resume` control message.
   - The session owner applies n, receives the deferred messages by sequence number in `AmendmentNo` order, applies them, and clears `Blocked`.
6. **Add guardrails.**
   - Schema contract tests at the producer.
   - An alert on any session blocked for more than a few minutes.
   - A runbook with the repair tool.

```mermaid
stateDiagram-v2
  [*] --> Active
  Active --> Blocked: Permanent error or AmendmentNo gap
  Blocked --> Blocked: Later messages deferred, sequence numbers saved
  Blocked --> Repairing: Corrected amendment arrives
  Repairing --> Draining: Resume control message
  Draining --> Active: Deferred messages applied in order
```

**3. Key trade-offs**

- **Blocking costs latency for one portfolio.** That's the right price when positions depend on order, and [Q203](#sa-m05/h-q203-compensations-that-can-never-succeed) shows the cost of steps that can never succeed once applied wrongly.
- **Session state and deferral add code paths.** Test restart in the middle of draining.
- **Skip-and-compensate is only safe when amendments commute,** for example independent fee adjustments.
- **The ordering scope sets the blast radius.** A narrower scope, such as per trade, would block less ([Q251](#sa-m06/h-q251-whale-customer-serialised-on-one-session)).

#### Follow-up question and quick answer

> **Follow-up:** The desk says a portfolio blocked for an hour is unacceptable. Can you skip the bad amendment?
>
> **Quick answer:** Only where later amendments don't depend on it. Scope ordering per trade rather than per portfolio, so a bad amendment blocks one trade. Otherwise, cut time-to-repair with instant alerts and a repair tool, but never apply across a gap.

> 🔗 **Go deeper:** [The wedged partition: skip, park or stop the line?](#messaging-failures/h-the-wedged-partition-skip-park-or-stop-the-line) · [Transient vs permanent: the classification table](#messaging-failures/h-transient-vs-permanent-the-classification-table) · [A safety net: make consumers tolerant of disorder](#messaging-delivery/h-a-safety-net-make-consumers-tolerant-of-disorder)

### Q256. Deferred sequence numbers lost in a rolling deploy

> **Scenario.** An insurer's claims consumer defers out-of-sequence Service Bus messages and keeps their sequence numbers in memory until the missing step arrives. After a rolling deployment, 12,000 deferred messages are stranded: nothing ever receives them and they sit until they expire. What did the design miss, and how do you make deferral restart-safe?

#### Architectural answer

**1. Root cause / core challenge**

Deferral hands the broker's bookkeeping to you. A deferred message stays in the main queue, but regular receives no longer return it. Learn says the owner "is responsible for remembering the sequence number"; only a receive by that number gets it back.

The consumer kept that number in process memory. Each pod the rolling deployment replaced took its list with it, and nothing else in the system knew the 12,000 numbers.

The scenario's ending is also wrong, and it matters. Learn says deferred messages don't expire or move to the dead-letter queue until a client tries to receive them by sequence number, because the TTL check runs only then. So they sit indefinitely, using quota.

They also hide in plain sight. `ActiveMessageCount` includes deferred messages, so dashboards show a 12,000-message backlog that no receiver can ever drain. An autoscaler that reads active count would keep adding pods that find nothing to do.

To prove it, peek the queue from the lowest sequence number. Peek returns deferred messages, and in .NET `ServiceBusReceivedMessage.State` reads `Deferred`. Group them by claim ID and plot their enqueue times. They stop at the deployment's pod-replacement times.

**2. Production architectural fix**

1. **Recover in two passes.**
   - Pass 1: peek every `Deferred` message and copy its body and properties into a recovery table. This is non-destructive.
   - Pass 2: call `ReceiveDeferredMessagesAsync` in batches and feed the messages through the resequencer.
   - Copy first because the expiry check fires on that receive. Anything past its TTL is dead-lettered (if dead-lettering on expiry is enabled) or dropped at that moment, and the copy is all you have.
2. **Make the deferral list durable, next to the lock.**
   - On a session-enabled queue keyed by claim, store the list in **session state**. Learn designed session state for this: it lets a new processor resume "partially completed work" when it acquires the session. Its size limit is one message: 256 KB on Standard, 100 MB on Premium.
   - Without sessions, use a `DeferredSteps` table keyed on (`ClaimId`, `Step`) that holds the sequence number.
   - Either way, write the record *before* you call defer. A crash between the two leaves a record pointing at a message that was never deferred. `ReceiveDeferredMessagesAsync` then throws with reason `MessageNotFound`, which you treat as "redeliver normally". The reverse order would strand a message silently.
3. **Run a reconciliation sweep at startup and every few minutes.** Peek for `Deferred` messages that have no matching record and are older than a few minutes (illustrative), then adopt them.
4. **Bound the wait.** If the missing step hasn't arrived after N hours, receive the deferred messages and dead-letter them with a reason such as `SequenceGapTimeout`, then raise a case for a claims handler.
5. **Add your own gauge.** Service Bus has no deferred-message metric. Publish the record count and the age of the oldest record, and alert on both.
6. **Question deferral itself.** For a resequencer, the simpler design is often to receive, write the step into a buffer table, complete the message, and process once the gap fills. That table is an inbox ([Q217](#sa-m05/h-q217-inbox-table-for-a-scaled-out-points-consumer)) you can query, back up and alert on.

```csharp
// Shape only: the deferred list travels with the session, not the pod
var state = (await args.GetSessionStateAsync())?.ToObjectFromJson<ClaimState>() ?? new();
if (!state.IsNext(step)) {
    state.Deferred[step] = args.Message.SequenceNumber;
    await args.SetSessionStateAsync(BinaryData.FromObjectAsJson(state)); // persist first
    await args.DeferMessageAsync(args.Message);
    return;
}
await HandleAsync(args.Message);
var ready = state.TakeContiguousAfter(step);          // sequence numbers now processable
foreach (var m in await args.GetReceiveActions().ReceiveDeferredMessagesAsync(ready))
    await HandleAsync(m);                              // then save state and complete
```

**3. Key trade-offs**

| Option | Gain | Cost |
|---|---|---|
| Session state | Atomic with ownership, no extra store | Session-enabled entity required; state counts towards the entity's quota and needs clean-up |
| Tracking table | Works without sessions, easy to query | A second store, plus the write-then-defer gap the sweep must cover |
| Buffer table, no deferral | Fully observable, simplest recovery | Messages leave the broker, so the table needs backup and its own retention |

Defer only when the message must stay in the broker; otherwise prefer the buffer table.

#### Follow-up question and quick answer

> **Follow-up:** Can you just abandon out-of-order messages, or schedule a re-send, instead of deferring?
>
> **Quick answer:** Abandoning raises the delivery count, so a long gap dead-letters the message after 10 attempts by default, and it hot-loops meanwhile. Learn's own variant is to defer and put the sequence number in a scheduled message that wakes you later. That is restart-safe, because the reminder lives in the broker, but it still needs a timeout for gaps that never fill.

> 🔗 **Go deeper:** [Settlement: every message needs an ending](#messaging-service-bus/h-settlement-every-message-needs-an-ending) · [Sessions: a personal banker per customer](#messaging-service-bus/h-sessions-a-personal-banker-per-customer) · [A safety net: make consumers tolerant of disorder](#messaging-delivery/h-a-safety-net-make-consumers-tolerant-of-disorder)

### Q257. Receive-and-delete jobs lost in a node-pool upgrade

> **Scenario.** A video platform switched its transcoding workers from peek-lock to receive-and-delete and nearly doubled Service Bus throughput. After an AKS node-pool upgrade, 18,000 transcoding jobs vanished with no errors and no dead-letters. Which delivery guarantee did the team trade away, and how do you win the throughput back safely?

#### Architectural answer

**1. Root cause / core challenge**

The team traded **at-least-once for at-most-once**. In receive-and-delete mode, Learn says a message "is consumed as soon as the broker puts it onto the wire". From that moment, the only copy is in the pod's memory.

The upgrade cordoned and drained nodes. Each evicted pod got SIGTERM, then SIGKILL once the grace period ran out (30 s by default in Kubernetes). Two kinds of job died with it:

- **In-flight jobs.** A transcode takes minutes, so almost every running job was cut off.
- **Prefetched jobs.** Learn is explicit that in receive-and-delete mode, messages in the prefetch buffer are no longer in the queue. If the application ends first, they are "irrecoverable".

Illustrative arithmetic: 90 pods with a prefetch of 200 hold 18,000 jobs that the broker already counts as delivered.

There were no errors and no dead-letters because nothing failed from the broker's point of view. Dead-lettering needs a lock that expires or a TTL, and receive-and-delete has neither.

Ask where the doubling came from. For minutes-long jobs, the settlement round trip is noise. The "throughput" was mostly workers hoarding prefetched work, which moved the backlog out of a durable queue into volatile memory.

To prove it, anti-join the job IDs enqueued, using the producer's log or the upload table, against the renditions written. Then plot the gaps against the drain timestamps in the Kubernetes events.

**2. Production architectural fix**

1. **Reconcile.** Re-enqueue every upload that has no rendition. Use a deterministic `MessageId` such as `{videoId}.{profile}` so duplicates are cheap to spot ([Q211](#sa-m05/h-q211-dual-writes-that-lose-and-invent-orders)).
2. **Go back to peek-lock and size the receiver to the work.**
   - Prefetch near zero for long jobs. A prefetched message's lock timer starts when it lands in the buffer.
   - `MaxConcurrentCalls` set to the number of encoder slots.
   - Auto lock renewal set longer than the longest job.
   - Settlements are pipelined over AMQP, so completing costs little next to a transcode.
3. **Better for long jobs: claim, then complete.** Receive in peek-lock and insert a `Jobs` row with a unique key on (`videoId`, `profile`). Complete the message within milliseconds. Workers then lease rows from the table with a heartbeat, and an expired lease is re-run. The broker lock never has to outlive the job, and a killed pod loses only its lease. This is [Q202](#sa-m05/h-q202-crash-safe-payout-steps-and-idempotent-transfers)'s rule: persist intent before the side effect.
4. **Shut down gracefully.**
   - On SIGTERM, call `StopProcessingAsync` so no new work is taken.
   - Let in-flight jobs finish, or checkpoint them per segment so a restart resumes.
   - Set `terminationGracePeriodSeconds` and the host's `ShutdownTimeout` to cover that.
5. **Make upgrades polite.**
   - A PodDisruptionBudget limits how many workers drain at once.
   - The AKS node drain timeout defaults to 30 minutes. Set it longer than the grace period.
   - Use a surge such as 33% for production, as AKS guidance suggests.
   - Learn warns that platform-initiated upgrades, which start in June 2027 for clusters on unsupported versions, can override a blocking PDB. So the PDB can't be the only line of defence.
6. **Add guardrails.**
   - An architecture test that fails on `ServiceBusReceiveMode.ReceiveAndDelete` outside an allow-list of loss-tolerant feeds, such as telemetry and presence.
   - A nightly enqueued-versus-completed reconciliation.

```csharp
// Shape only: peek-lock sized for minutes-long jobs
var processor = client.CreateProcessor("transcode", new ServiceBusProcessorOptions {
    ReceiveMode = ServiceBusReceiveMode.PeekLock,
    PrefetchCount = 0,                                    // hold nothing you aren't working on
    MaxConcurrentCalls = 4,                               // illustrative: encoder slots per pod
    AutoCompleteMessages = false,
    MaxAutoLockRenewalDuration = TimeSpan.FromMinutes(45) });
// IHostedService.StopAsync: stop taking work, then let handlers finish or checkpoint
public async Task StopAsync(CancellationToken ct) => await processor.StopProcessingAsync(ct);
```

**3. Key trade-offs**

| Choice | Gain | Cost |
|---|---|---|
| Peek-lock with long renewal | Simple, at-least-once | Locks renewed for minutes; a lost lock means a duplicate transcode |
| Claim-then-complete table | Short locks, resumable, queryable | A jobs store, leases and clean-up to run |
| Receive-and-delete | Fewest round trips | At-most-once; fine only when losing a message is acceptable |

Duplicates are the price of at-least-once. Make the rendition write idempotent, for example a blob path keyed by video and profile.

#### Follow-up question and quick answer

> **Follow-up:** Wouldn't a large prefetch with peek-lock have kept the throughput and stayed safe?
>
> **Quick answer:** It stays at-least-once, but it fails differently. Locks start ticking in the buffer, so minutes-long jobs let prefetched locks expire, and those messages are redelivered until they dead-letter with `MaxDeliveryCountExceeded`. For long jobs, keep prefetch near the concurrency level and scale out with more pods, not deeper buffers.

> 🔗 **Go deeper:** [At-most-once: ack first](#messaging-delivery/h-at-most-once-ack-first) · [Prefetch: the hidden lock timer](#messaging-service-bus/h-prefetch-the-hidden-lock-timer) · [5. Locks, renewal and prefetch: the sale-day fix](#messaging-service-bus/h-5-locks-renewal-and-prefetch-the-sale-day-fix)

## Service Bus dead-lettering, duplicate detection, partitioning and platform changes (Q258–Q268)

### Q258. Owned redrive for 220,000 dead-lettered refunds

> **Scenario.** After fixing a currency-conversion bug, an airline's on-call engineer replays 220,000 dead-lettered Service Bus messages straight into the live queue. Refunds are issued twice, still-broken messages loop back to the dead-letter queue, and the live backlog doubles. How do you design a safe, owned redrive process?

#### Architectural answer

**1. Root cause / core challenge**

The replay treated the dead-letter queue (DLQ) as one pile when it held several populations. It skipped the three checks a redrive needs:

- **Classification.** The DLQ held the currency-conversion failures, but also poison payloads, `TTLExpiredException` messages and `MaxDeliveryCountExceeded` messages from unrelated faults. Everything not fixed went round again. At the default max delivery count of 10, each one cost up to 10 more attempts on the live consumers before it dead-lettered again.
- **Idempotency.** Some refunds had already happened. The payment call may have run before the conversion step threw, an agent may have refunded customers by hand during the incident, or an earlier partial resend may have run. Learn notes that a portal resend sends a copy and leaves the original in the DLQ, so a second resend duplicates it. With no idempotency key on the refund, each replay paid again.
- **Rate.** 220,000 messages landed at once, ahead of live traffic. The backlog doubled and today's refunds waited behind last week's.

To prove it:

- Group the DLQ by `DeadLetterReason`, `DeadLetterErrorDescription` and exception type. The currency class should be only part of the 220,000.
- Join the double refunds to the refund ledger. The first refund's timestamp should come before the message's dead-letter time.

**2. Production architectural fix**

1. **Contain.**
   - Stop the replay.
   - Put an idempotency check on the refund handler now: a unique key on (`bookingId`, `refundId`) committed with the ledger row ([Q215](#sa-m05/h-q215-idempotency-keys-for-a-timed-out-debit), [Q217](#sa-m05/h-q217-inbox-table-for-a-scaled-out-points-consumer)).
   - Ask finance to reverse the double refunds.
2. **Export before you touch anything.** Peek the DLQ, which is non-destructive, into a triage table: reason, description, `MessageId`, enqueued time, subject and payload version. The DLQ ignores TTL and never cleans itself, so nothing is lost while you triage.
3. **Classify:** `FixedBug`, `Transient`, `Poison` and `Stale`. Only `FixedBug` is eligible. `Poison` goes to its owning team, and `Stale` goes to manual review. For example, a refund older than the fare-rule window (illustrative) needs a person.
4. **Redrive through a tool, not by hand.**
   - The job receives eligible messages from the DLQ in peek-lock.
   - It copies the body, **the original `MessageId`**, `CorrelationId` and application properties, and adds `redriveBatch`, `originalEnqueuedUtc` and `originalDlqReason`.
   - It sends to a dedicated **replay queue**, then completes the DLQ copy.
   - A crash between send and complete causes a resend, which the preserved `MessageId` and the idempotent handler absorb.
5. **Throttle and break.**
   - A token bucket sized from the consumer's spare capacity, for example 100 messages a second (illustrative).
   - Replay consumers run with low concurrency, so live traffic never queues behind them.
   - The job stops itself if the failure rate of a batch passes a threshold.
6. **Dry-run first.** Replay 100 messages, verify the refunds against the ledger, then ramp up.
7. **Give it an owner.**
   - The service team owns the tool and the runbook.
   - Only the tool's managed identity has Data Receiver on the DLQ and Data Sender on the replay queue.
   - On-call triggers a batch with a second approver, and every batch is audited: who ran it, which class, how many, and the outcome.
   - Avoid portal resends at scale. Resending from a subscription's DLQ sends the copy to the **topic**, so every subscription gets it.

```mermaid
flowchart LR
  DLQ["Service Bus<br/>dead-letter queue"] --> EXP["Peek export<br/>to triage table"]
  EXP --> CLS{"Class"}
  CLS -->|"FixedBug"| RJ["Redrive job<br/>keeps MessageId, rate-limited"]
  CLS -->|"Poison"| OWN["Owning team"]
  CLS -->|"Stale"| MAN["Manual review"]
  RJ --> RQ["Replay queue"]
  RQ --> IC["Refund consumer<br/>idempotency key check"]
  LIVE["Live queue"] --> IC
  RJ --> AUD["Audit log per batch"]
```

**3. Key trade-offs**

- **Speed versus safety.** Triage and dry runs add hours, against a double-refund bill measured in money and trust.
- **Replay queue versus live queue.** A separate queue protects live latency but needs its own consumers and alerts.
- **A preserved `MessageId`** helps idempotency, but it won't trigger broker duplicate detection for messages dead-lettered long ago, because the window (10 minutes by default) has passed. The consumer's key does the real work.
- **Ordering.** A replayed message gets a new sequence number. On session entities, Learn warns that ordering relative to the rest of the session is lost.

#### Follow-up question and quick answer

> **Follow-up:** Why not set max delivery count very high so nothing reaches the DLQ in the first place?
>
> **Quick answer:** A poison message then retries thousands of times, burning consumer capacity and, on session entities, blocking its session. The DLQ is the right outcome for unprocessable messages. What was missing was a process for getting them out safely.

> 🔗 **Go deeper:** [4. The Service Bus DLQ drain and replay job](#messaging-failures/h-4-the-service-bus-dlq-drain-and-replay-job) · [Dead-letter queues: the lost-property office](#messaging-failures/h-dead-letter-queues-the-lost-property-office) · [Transient vs permanent: the classification table](#messaging-failures/h-transient-vs-permanent-the-classification-table)

### Q259. Auto-forwarded results lost to a transfer dead-letter queue

> **Scenario.** A national exam board fans results out of a central Service Bus queue into regional queues with auto-forwarding. After a pipeline deleted and recreated one regional queue, results stopped arriving there for three days, yet no dead-letter queue the team watched showed anything. Where did the messages go, and what monitoring was missing?

#### Architectural answer

**1. Root cause / core challenge**

The messages are on the **source** side, in a subqueue nobody watched. A queue has only one `ForwardTo`, so a fan-out like this really runs through a per-region forwarding entity: in practice, one subscription per region on the central topic.

Learn's dead-letter page says that when a message can't be forwarded, it goes to the **transfer dead-letter queue of the source entity**, not to the destination. That path is `<source>/$Transfer/$DeadLetterQueue`, or `SubQueue.TransferDeadLetter` in .NET. (The auto-forwarding page just says "its dead-letter queue", so check both subqueues.) The causes Learn lists are:

- the destination is deleted or disabled;
- the destination exceeds its maximum size;
- the chain passes four hops.

Two smaller traps also exist:

- If the recreated queue has sessions enabled, forwarded messages without a session ID are dead-lettered on the source.
- Learn doesn't document whether forwarding re-binds by itself to a new entity with the same name. Treat that as unknown and re-apply `ForwardTo` explicitly.

The team watched the regional queues' DLQs, which saw nothing. Metrics didn't help either:

- The destination's **Incoming Messages** records nothing when the destination is deleted or disabled.
- `TransferDeadLetterMessageCount` is a runtime count on the entity, not an Azure Monitor platform metric.

So the region simply went quiet. Messages that were inside the regional queue at the moment of deletion went with it. The transfer DLQ can't return those.

To prove it:

- `az servicebus topic subscription show ... --query "{fwd:forwardTo, counts:countDetails}"` shows the transfer DLQ count climbing.
- Peek the transfer DLQ and read `DeadLetterReason` and `DeadLetterErrorDescription` to see which cause applied.
- `AZMSOperationalLogs` shows the **Delete Queue** and **Create Queue** events that start the gap.

**2. Production architectural fix**

1. **Recover.**
   - Fix the cause: queue present, enabled, with the right session setting and size, and `ForwardTo` set.
   - Drain the transfer DLQ into the regional queue at a capped rate, keeping `MessageId`. The DLQ ignores TTL, so all three days are still there.
   - Reconcile against the results database to re-send what was deleted inside the old queue.
2. **Stop pipelines deleting stateful entities.**
   - Deploy entities declaratively. Bicep's default incremental mode doesn't delete resources missing from the template.
   - Ban delete-and-recreate steps.
   - Run what-if in the pipeline and gate any change that would replace an entity.
   - Deploy the destination before the forwarding source. Learn requires the destination to exist when the source is created.
3. **Monitor the right things.**
   - **Transfer DLQ count per forwarding entity.** A small poller reads runtime properties and publishes a custom metric. Learn warns that counters are expensive to fetch, so poll at a measured pace, for example once a minute (illustrative). Alert on any value above zero.
   - **Per-region arrival rate.** Alert when a regional queue's **Incoming Messages** falls to zero while the source's keeps flowing.
   - **An end-to-end heartbeat.** A synthetic message per region every few minutes, checked by the regional consumer. It catches every failure mode, including ones you haven't thought of.
   - **Control-plane alerts** on Delete Queue and Create Queue for production namespaces.
4. **Add a drift check.** A nightly job compares each source's `forwardTo` and each destination's properties against the IaC.

```mermaid
flowchart LR
  P["Results publisher"] --> T["Central topic"]
  T --> SN["North subscription<br/>forwards"]
  T --> SS["South subscription<br/>forwards"]
  SN --> QN["North queue"]
  SS -.->|"destination deleted"| QS["South queue<br/>recreated"]
  SS --> TD["South subscription<br/>transfer dead-letter queue"]
  TD --> MON["Poller alerts on count"]
```

**3. Key trade-offs**

- **Auto-forwarding versus an explicit relay.** Forwarding is free of code and runs inside the broker. Learn says each forwarded message is billed as one operation. A relay you run yourself emits its own errors and metrics, but it's code to own.
- **A heartbeat per region** costs a few messages an hour (illustrative) and gives the only signal that is independent of the failure mode.
- **Locking down pipelines** slows legitimate entity changes. Use expand-and-contract (new queue, switch forwarding, retire the old one) instead of delete-and-recreate.

#### Follow-up question and quick answer

> **Follow-up:** Would Service Bus geo-replication or Geo-Disaster Recovery have protected against this?
>
> **Quick answer:** No. Deleting an entity is a valid control-plane change, and both features replicate entity metadata, so expect the delete to follow to the secondary (check the current docs). This is an operational-safety failure, so the protection is deployment guardrails, per-entity monitoring and a source of truth you can replay from.

> 🔗 **Go deeper:** [Auto-forwarding and chaining](#messaging-service-bus/h-auto-forwarding-and-chaining) · [13. Monitoring: you can't look inside, so instrument around it](#messaging-service-bus/h-13-monitoring-you-can-t-look-inside-so-instrument-around-it) · [Dead-lettering](#messaging-failures/h-dead-lettering)

### Q260. Duplicate shipments despite duplicate detection

> **Scenario.** A fashion retailer enables Service Bus duplicate detection on its order queue, yet a 3-minute network blip still produces 900 duplicate shipments and the broker reports no rejected duplicates. What is the root cause, and how must producers assign message IDs for the feature to work at all?

#### Architectural answer

**1. Root cause / core challenge**

Duplicate detection compares one thing: the **application-controlled `MessageId`**. Learn says "no other parts of the message" are considered. The likely failure is that the producer gave each *attempt* a fresh ID, for example `MessageId = Guid.NewGuid()`, or a new `ServiceBusMessage` built inside an app-level retry loop.

During the blip, sends committed but their acknowledgements were lost. The in-doubt producer retried with new IDs, and the broker correctly saw new messages. Learn's guidance is to tie the ID to the business context, so it can be "predictably reconstructed" after a failure. A purchase-order number plus the message subject is the example it gives. The .NET client won't do that for you: `MessageId` is whatever the application sets.

"No rejected duplicates" proves nothing. Even when duplicate detection works, Learn says the send is reported as **accepted** and the copy is silently dropped. There is no rejection to see. The only broker-side trace is that Incoming Messages exceeds Outgoing Messages. Learn lists duplicate detection among the reasons for that gap.

Rule out the other two sources, because a blip creates them too:

- **Consumer redelivery.** A broken connection drops message locks. Shipments that were created but not yet completed are redelivered with the *same* `MessageId` and a higher `DeliveryCount`. Duplicate detection only acts on sends, so it never sees these.
- **Upstream duplicates.** Checkout created two orders because the client retried without an idempotency key ([Q215](#sa-m05/h-q215-idempotency-keys-for-a-timed-out-debit)). These are two real orders as far as the broker knows.

To prove which: for each duplicated order, list the source messages' `MessageId`, `EnqueuedTime` and `DeliveryCount` from consumer logs.

- Different IDs for the same order point to the producer.
- The same ID with a delivery count above 1 points to the consumer.
- The same ID enqueued further apart than the window points to the window size.

**2. Production architectural fix**

1. **Derive a deterministic ID** from the business key and the event type, for example `{orderId}.ship-requested`. Set it once, when the intent is recorded (the outbox row in [Q211](#sa-m05/h-q211-dual-writes-that-lose-and-invent-orders)), and reuse it on every attempt.
2. **Size the window to the retry horizon, not the blip.**
   - The default is 10 minutes, the minimum 20 seconds and the maximum 7 days. You can change the window later, but you can only enable the feature when you create the entity.
   - The horizon must cover the longest gap between first send and last resend, including an outbox relay that restarts after an outage.
   - A bigger window costs throughput, so pick hours (illustrative) only if your relay can lag that long.
   - On partitioned entities, uniqueness is `MessageId` plus partition key, so that key must be deterministic too.
3. **Make the consumer idempotent.** This is the actual guarantee. A unique key on `Shipments(OrderId)`, or an inbox row committed with the shipment ([Q217](#sa-m05/h-q217-inbox-table-for-a-scaled-out-points-consumer)), absorbs redelivery and anything outside the window.
4. **Measure duplicates yourself.**
   - Count in-doubt resends at the producer.
   - Count inbox key violations at the consumer.
   - Alert on the gap between Incoming and Outgoing Messages per entity.
   - Reconcile shipments per order nightly.

```csharp
// The ID is built from the order, once, and survives every retry
var msg = new ServiceBusMessage(BinaryData.FromObjectAsJson(evt)) {
    MessageId = $"{order.Id}.ship-requested",   // not Guid.NewGuid()
    Subject = "ShipRequested",
    CorrelationId = order.Id.ToString() };
await pipeline.ExecuteAsync(async ct => await sender.SendMessageAsync(msg, ct), ct);
```

**3. Key trade-offs**

| Choice | Gain | Cost |
|---|---|---|
| Deterministic `MessageId` | Producer retries collapse at the broker | You must design IDs per event type; a key collision drops a real message |
| Longer window | Covers slow relays and replays | Lower entity throughput; still not a consumer guarantee |
| Consumer idempotency | Covers every duplicate source | A unique index or inbox on the write path |

If the consumer is idempotent, duplicate detection becomes an optimisation that saves wasted work, not the safety net.

#### Follow-up question and quick answer

> **Follow-up:** Two different events for the same order share an order ID. How do you stop detection from dropping the second?
>
> **Quick answer:** Make the event type, and a version if the event can legitimately repeat, part of the ID, for example `{orderId}.address-changed.{revision}`. The ID must identify *this intent*, not the aggregate. Otherwise you swap duplicates for silent loss.

> 🔗 **Go deeper:** [Duplicate detection: a bouncer with a short memory](#messaging-service-bus/h-duplicate-detection-a-bouncer-with-a-short-memory) · [1. Give every message a deterministic identity](#messaging-delivery/h-1-give-every-message-a-deterministic-identity) · [The rules for idempotency keys](#messaging-delivery/h-the-rules-for-idempotency-keys)

### Q261. Random partition keys that defeat duplicate detection

> **Scenario.** A telecom's partitioned Service Bus queue had working duplicate detection until a developer set PartitionKey to a random value to spread load. Duplicate top-up credits then reappeared at 0.2% of volume. Why did a load-balancing tweak break de-duplication, and how do you choose partition keys on partitioned entities?

#### Architectural answer

**1. Root cause / core challenge**

Duplicate detection on a partitioned entity isn't global. Each partition keeps its own history. Learn says that when partitioning is enabled, `MessageId+PartitionKey` decides uniqueness, not `MessageId` alone.

Before the change, the producer set no key. With duplicate detection on and no `SessionId` or `PartitionKey`, Learn says the `MessageId` itself becomes the partition key. A resend of top-up `T-981` hashed to the same partition, met its own history and was dropped.

After the change, each send attempt drew a new random key. A resend after a timeout, or a relay resend after a crash, landed on a different partition, which had never seen `T-981`. A Standard partitioned entity always has 16 partitions, so a resend escapes detection about 15 times in 16. The 0.2% is simply your resend rate showing through.

The tweak bought nothing, either. Hashing a `MessageId` already spreads messages evenly, so the random key added no balance and removed the protection.

To prove it:

- Join the duplicate credits on `MessageId`. Every pair should carry two different `PartitionKey` values, which the consumer can read from `ServiceBusReceivedMessage.PartitionKey`.
- Line the first copy up with a producer timeout or relay restart.
- Confirm that no pair shares a key.

**2. Production architectural fix**

1. **Stop the bleeding.** Revert the random key in a hotfix. Reverse the duplicate credits from the ledger by top-up ID.
2. **Make the consumer the real guard.** Insert `MessageId` into an inbox table, under a unique key, in the same transaction as the credit ([Q217](#sa-m05/h-q217-inbox-table-for-a-scaled-out-points-consumer)). Broker deduplication only covers resends inside its window (10 minutes by default, 20 seconds to 7 days), as [Q202](#sa-m05/h-q202-crash-safe-payout-steps-and-idempotent-transfers) and [Q211](#sa-m05/h-q211-dual-writes-that-lose-and-invent-orders) explain.
3. **Apply one rule to keys.** A partition key must be a pure function of the message's business identity, so every retry computes the same value. Never use random values, timestamps or attempt counters. Then choose in this order:
   - **No key.** Duplicate detection then keys on a deterministic `MessageId` (the top-up ID). This gives the best spread and working deduplication. Use it unless something below applies.
   - **A business key, such as the subscriber ID,** when related messages must share a partition: transactions, or sessions for ordering. Accept the hot-partition risk from a heavy subscriber.
   - **A deterministic hash bucket,** such as `hash(subscriberId) % 64`, if one business key is too hot. Retries still compute the same bucket.
4. **Respect the session rule.** On a session-enabled entity, `SessionId` acts as the partition key. If you set both, they must be identical, or Service Bus returns an invalid-operation error.
5. **Watch batching.** Learn advises against combining deduplication, batching and partitioning. A batch to a partitioned entity must share one `PartitionKey`.
6. **Add a guardrail.** A unit test on the sender sends the same top-up twice and asserts that both the `MessageId` and the `PartitionKey` match.

```csharp
var msg = new ServiceBusMessage(body)
{
    MessageId = $"topup:{topUp.Id}",   // deterministic: same on every retry
    // PartitionKey left unset: with duplicate detection on, MessageId is the key
};
// Only when grouping is needed: msg.PartitionKey = topUp.SubscriberId;
await sender.SendMessageAsync(msg, ct);
```

**3. Key trade-offs**

| Key choice | Spread | Dedup works | Ordering or transactions | Risk |
|---|---|---|---|---|
| None (MessageId) | Even | Yes | No | None for independent messages |
| Subscriber ID | Skewed | Yes | Yes | Hot partition from one big account |
| Hash bucket | Even | Yes | Per bucket only | More complex, re-bucketing is a migration |
| Random | Even | No | No | Never use it |

Any key, including the implicit `MessageId`, pins a message to one partition. That costs availability during a partition outage ([Q262](#sa-m06/h-q262-pinned-partition-keys-during-a-partition-outage)).

#### Follow-up question and quick answer

> **Follow-up:** Why not just widen the duplicate-detection window to 7 days and keep the random key?
>
> **Quick answer:** Because the window isn't the problem: the history is per partition, so a resend that lands elsewhere is never compared, however long the window. A wider window also costs throughput, since every send is matched against more IDs. Fix the key, and keep the inbox as the guarantee.

> 🔗 **Go deeper:** [Duplicate detection: a bouncer with a short memory](#messaging-service-bus/h-duplicate-detection-a-bouncer-with-a-short-memory) · [3. Sending: one client, deterministic IDs, properties for routing](#messaging-service-bus/h-3-sending-one-client-deterministic-ids-properties-for-routing) · [4. Duplicate detection as a second net](#messaging-outbox/h-4-duplicate-detection-as-a-second-net)

### Q262. Pinned partition keys during a partition outage

> **Scenario.** During a brief partition outage on a partitioned Service Bus topic, a ticketing firm's sends for some event IDs failed for 6 minutes while others succeeded, and the producer's fallback simply dropped the failures. Why did the broker not route around the unhealthy partition, and how should the producer and key design handle it?

#### Architectural answer

**1. Root cause / core challenge**

A partition key is a promise to put a message in one place. The broker keeps that promise even when the place is down. Learn is explicit:

- With a key, Service Bus assigns all messages with that key to the same partition, and "if the partition is temporarily unavailable, Service Bus returns an error".
- Without a key, it distributes messages round-robin. If the chosen partition is unavailable, it assigns the message to another, so the send succeeds.

The producer keyed by event ID, so the event IDs that hashed to the sick partition failed and the rest succeeded. In a Standard entity with 16 partitions, roughly 1 in 16 event IDs would be hit (illustrative). Two hidden pins catch teams out:

- **Duplicate detection.** With it enabled and no key set, `MessageId` becomes the key. Removing `PartitionKey` alone doesn't unpin you.
- **Sessions.** `SessionId` always acts as the key.

The real defect is the fallback. The SDK's default policy makes up to three retries with exponential back-off and a 60-second per-attempt timeout, so a 6-minute outage outlasts it, and the code then threw the message away. Availability failed briefly; durability failed by design.

To prove it:

- Group the producer's send failures by event ID. The same IDs should fail on every attempt during the window, while all other IDs show zero failures.
- Check the topic's `ServerErrors` metric and Resource Health for the window. Learn notes that Resource Health can show an unhealthy period a few minutes longer than the real one.

**2. Production architectural fix**

1. **Recover the drops.** Rebuild the failed sends from logs or source tables and re-publish them with their original `MessageId`s.
2. **Never drop: make the send durable.** Write the event to an outbox in the same transaction as the business change ([Q211](#sa-m05/h-q211-dual-writes-that-lose-and-invent-orders)). A failed send leaves the row unpublished, and the relay retries with capped, jittered back-off for as long as it takes ([Q239](#sa-m05/h-q239-retry-amplification-across-five-layers)). Without a database, a local durable buffer is weaker but acceptable. An in-memory list isn't a fallback at all.
3. **Set a key only where the design needs one.**
   - Seat-map changes that must apply in order per event, or that travel in a transaction, need the event ID as the key. Accept the pinning and let the outbox ride out the outage.
   - Independent notifications should carry no key and no session. If you also turn off broker deduplication on that topic and dedupe in the consumer's inbox, the broker can route around a bad partition.
   - Keep the client's try timeout above 15 seconds. Learn says that gives Service Bus time to re-enqueue an unkeyed message on another partition. The default of 60 seconds is recommended.
4. **Know your tier.** In Basic and Standard, partitioning is chosen per entity and always gives 16 partitions. In Premium, partitioning is set at namespace creation with 1, 2 or 4 partitions. It can't be changed later, every entity in the namespace is partitioned, and the messaging-unit count must be a multiple of the partition count.
5. **Add guardrails.**
   - Alert on outbox age and on the producer's send-failure rate.
   - Add a fault-injection test that fails sends for one key range and asserts that nothing is lost.

```mermaid
flowchart LR
  P["Ticketing producer"] --> K{"Key, session or<br/>dedup MessageId set?"}
  K -->|"Yes"| H["Hash pins one partition"]
  H --> D["That partition is down"]
  D --> E["Send fails after SDK retries"]
  E --> O["Outbox row stays unpublished,<br/>relay retries later"]
  K -->|"No"| R["Round-robin choice"]
  R --> A["Broker picks a healthy partition"]
  A --> S["Send succeeds,<br/>no ordering promise"]
```

**3. Key trade-offs**

- **Keyed sends** buy ordering, transactions and broker deduplication, but cost availability for a slice of keys during a partition fault. Learn frames this as the availability-versus-consistency trade-off described for Event Hubs.
- **Unkeyed sends** stay available but give up ordering. Without broker dedup, the consumer's inbox is the only duplicate guard.
- **An outbox** adds latency, a relay to run and monitoring. It is the only option that makes the 6-minute fault invisible to customers.
- **Premium partition count** is a one-way door, so size it before go-live.

#### Follow-up question and quick answer

> **Follow-up:** Could the producer fail over to a second namespace instead of waiting?
>
> **Quick answer:** For unkeyed, independent messages, yes, provided consumers read both namespaces and dedupe. For keyed, ordered streams, splitting one event's messages across two namespaces breaks the ordering you keyed for. Wait in the outbox, or fail over the whole stream deliberately with geo-replication.

> 🔗 **Go deeper:** [The four outcomes](#messaging-outbox/h-the-four-outcomes) · [Sessions: a personal banker per customer](#messaging-service-bus/h-sessions-a-personal-banker-per-customer) · [11. Monitor the outbox like a queue](#messaging-outbox/h-11-monitor-the-outbox-like-a-queue)

### Q263. Mixed partition keys inside a broker transaction

> **Scenario.** A clinic-booking platform completes an inbound Service Bus message and sends two outbound commands in one transaction. After moving to partitioned entities for throughput, 30% of those transactions fail with invalid-operation errors. Which rule about transactions on partitioned entities did it break, and do you redesign the keys or the transaction scope?

#### Architectural answer

**1. Root cause / core challenge**

On a partitioned entity, a transaction lives on one partition, so every message in it must point at that partition. Learn states the rules:

- Messages sent in a transaction must carry a partition key: `SessionId`, `PartitionKey` or `MessageId`. A message with no key gets an invalid-operation exception.
- All messages in the same transaction must carry the **same** key. Different keys get an invalid-operation exception.
- On partitioned entities, one transaction can't send to different sessions.

The handler uses send-via. The first entity touched in a cross-entity transaction becomes the transfer entity that routes every later send (the SDK's transactions sample). `TransactionPartitionKey` selects the partition of that transfer queue.

Before the move, none of this applied: a non-partitioned entity has one broker, so any mix of keys worked. Now the two commands carry their natural keys, for example `ReserveSlot` keyed by clinic and `NotifyPatient` keyed by patient. They can differ from each other and from the inbound booking's key. The 30% are the flows where the keys differ or one is missing. The 70% succeed only because their keys happen to coincide, such as single-clinic bookings where every message is keyed by booking ID (illustrative).

To prove it:

- Log the inbound key and both outbound `PartitionKey`/`SessionId` values on every failure.
- Group the failures by whether the three are equal. Every failure should have at least two distinct values or a null.
- Learn's diagnostic error logs (`AZMSDiagnosticErrorLogs`) record client errors per entity, which confirms the error rate per queue.

**2. Production architectural fix**

1. **Tonight: align the keys.** Key the inbound and both commands by booking ID, and set `TransactionPartitionKey` to the same value. Complete first, so the inbound queue becomes the transfer entity. If either destination uses sessions keyed by clinic, that collides with this fix. Go to step 2 for that flow.

```csharp
var client = new ServiceBusClient(fqns, credential,
    new ServiceBusClientOptions { EnableCrossEntityTransactions = true });
var inbound = await receiver.ReceiveMessageAsync(cancellationToken: ct);
string key = inbound.PartitionKey;                 // booking ID, set by the producer

ServiceBusMessage Cmd(BinaryData body, string type) => new(body) {
    MessageId = $"{key}:{type}", PartitionKey = key, TransactionPartitionKey = key };

using (var ts = new TransactionScope(TransactionScopeAsyncFlowOption.Enabled))
{
    await receiver.CompleteMessageAsync(inbound, ct);  // first entity = transfer entity
    await slotSender.SendMessageAsync(Cmd(slotBody, "reserve"), ct);
    await notifySender.SendMessageAsync(Cmd(noteBody, "notify"), ct);
    ts.Complete();
}
```

2. **Durably: narrow the transaction scope.** Ask what the broker transaction protects. If the handler also writes the booking database, it never was atomic: Learn says database calls don't enlist in Service Bus transactions. So, in one database transaction, record the inbound `MessageId` in an inbox table, apply the booking and write two outbox rows ([Q211](#sa-m05/h-q211-dual-writes-that-lose-and-invent-orders)). Then complete the message outside any broker transaction. The relay sends each command on its own, with a deterministic `MessageId` and whatever key its consumer needs: clinic, patient or none. A redelivery hits the inbox and is skipped.
3. **Add a guardrail.** Add a contract test that runs every handler against a partitioned test namespace. A non-partitioned dev namespace will never show this bug.

**3. Key trade-offs**

| Option | Gains | Costs | Choose when |
|---|---|---|---|
| Align keys on booking ID | Smallest change, keeps broker atomicity | Downstream loses per-clinic grouping, hot keys follow busy bookings, clashes with clinic sessions | The handler is pure routing with no database writes |
| Inbox + outbox | Each command keyed for its consumer, the database and messages truly consistent | A relay to run, one cycle more latency, at-least-once delivery | The handler writes state, which is the usual case |
| Back to non-partitioned | No code change | Gives up the throughput the move was for | Throughput was never the real constraint |

I'd ship the key alignment tonight and move the flow to inbox and outbox this sprint.

#### Follow-up question and quick answer

> **Follow-up:** Why do the failing transactions not retry and succeed on the next delivery?
>
> **Quick answer:** Because the failure is deterministic: the same keys produce the same invalid-operation error on every delivery. Learn also says the SDK doesn't retry operations inside a transaction. Each message burns its delivery count and dead-letters, so stop the line and fix the code; don't raise `MaxDeliveryCount`.

> 🔗 **Go deeper:** [Transactions: atomic, but only inside the namespace](#messaging-service-bus/h-transactions-atomic-but-only-inside-the-namespace) · [8. Transactions: complete-and-send as one step](#messaging-service-bus/h-8-transactions-complete-and-send-as-one-step) · [The inbox: the outbox's twin](#messaging-outbox/h-the-inbox-the-outbox-s-twin)

### Q264. SBMP retirement stops legacy .NET Framework workers

> **Scenario.** On 1 October 2026 a government payroll platform's legacy .NET Framework workers stop receiving from Service Bus, and the overnight pay run is at risk. Nobody on the team changed anything. What happened, how do you restore service tonight, and how do you find every other client in the estate that is still affected?

#### Architectural answer

**1. Root cause / core challenge**

The platform changed, not the code. Learn states that the Service Bus Messaging Protocol (**SBMP**) "was also retired on September 30, 2026". On the same date Microsoft retired three client libraries: `WindowsAzure.ServiceBus`, `Microsoft.Azure.ServiceBus` and the Java `com.microsoft.azure.servicebus`. The retirements behave differently:

- **`WindowsAzure.ServiceBus`** "defaults to the retired" SBMP. A worker that never set a transport has spoken SBMP for years. A Microsoft responder on the BizTalk retirement post said SBMP gateways in Azure stop working, which matches workers that suddenly can't connect or receive.
- **The same library over AMQP** keeps working. Version 2.1 and later support AMQP 1.0, and Learn says applications "can continue to use these libraries with AMQP". They get no fixes or security updates, though.
- **`Microsoft.Azure.ServiceBus`** already speaks AMQP. It still works, but it is unsupported.
- **BizTalk Server 2020's SB-Messaging adapter** depends on SBMP and needs Microsoft's hotfix to switch to AMQP.

The retirement was announced in 2023, so the miss is a governance gap: nobody owned the dependency inventory.

To prove it, the worker's connection string has no `TransportType`, and its exceptions start at the cut-over. Senders on the same library will be failing too, so check whether tonight's pay messages were ever enqueued.

**2. Production architectural fix**

1. **Restore tonight with a configuration change.** Append `;TransportType=Amqp` to the connection string, or set `TransportType` in code. Learn says application code otherwise stays unchanged. Do it on senders and receivers alike.
   - Open outbound ports 5671 and 5672, or use `AmqpWebSockets` on 443.
   - Canary one worker on a non-pay queue first.
2. **Test Learn's behavioural differences before the pay run.**
   - `OperationTimeout` is ignored.
   - `Receive(TimeSpan.Zero)` waits 10 seconds.
   - Only the receiver that received a message can complete it by lock token. Code that hands lock tokens between receivers will fail, then redeliver and dead-letter.
   - Message bodies now use the AMQP type system, while custom types still go through `DataContractSerializer`. Receive one message enqueued before the cut-over.
3. **Write the runbook.**
   - Reconcile the pay-run input against what was enqueued, and re-send any gaps with deterministic `MessageId`s.
   - Watch the DLQ and lock-lost errors.
   - Agree a go/no-go time with payroll operations, and keep the manual payment fallback ready.
4. **Within weeks, migrate to `Azure.Messaging.ServiceBus`** (7.21.0 at the time of writing), using Microsoft's migration guide. It targets .NET Standard 2.0, so it can run inside the existing .NET Framework worker. Check the supported framework floor in the package documentation. Use managed identity at the same time, since the new client ignores extra connection-string settings.
5. **Find every other client.**
   - **Premium namespaces:** runtime audit logs (Premium only) carry a `Protocol` field. Learn notes that historical entries show `SBMP`, with `ClientIp` and `AuthKey`.

```kusto
// Premium only; columns are shape only, check your workspace schema
AZMSRuntimeAuditLogs
| where TimeGenerated between (datetime(2026-08-01) .. datetime(2026-10-01))
| where Protocol == "SBMP"
| summarize Ops = sum(Count), LastSeen = max(TimeGenerated)
    by _ResourceId, AuthKey, ClientIp
```

   - **Standard namespaces:** the connection metrics have no protocol dimension. Instead, search repos and build artefacts for the three retired packages, deployed servers for `Microsoft.ServiceBus.dll`, and configuration for connection strings without `TransportType=Amqp`. Map each SAS policy name to an owner.
   - **Then compare.** Check per-entity `IncomingMessages`/`OutgoingMessages` before and after 30 September. An entity that went quiet has a broken client.
   - **Last,** review Azure Service Health retirement advisories and the BizTalk estate.

**3. Key trade-offs**

- **The AMQP flag** restores service in minutes, but leaves an unsupported library with no security fixes. It is a bridge, with a dated migration ticket.
- **Rushing the SDK migration tonight** removes the debt but changes settlement, serialisation and processor semantics under deadline pressure. Don't do it on pay night.
- **Runtime audit logs** are the best evidence of who spoke SBMP, but they exist only on Premium and cost log ingestion. Code scanning is cheaper but misses vendor binaries.

#### Follow-up question and quick answer

> **Follow-up:** How do you stop the next retirement from becoming a 2 a.m. incident?
>
> **Quick answer:** Treat retirements as dependencies with owners. Keep an SBOM-backed inventory of SDKs and protocols per service, route Service Health retirement advisories to the owning team's backlog with a date, and add a CI check that fails builds referencing retired packages. Review it quarterly against the Azure retirement list.

> 🔗 **Go deeper:** [1. Pick the tier and size the namespace](#messaging-service-bus/h-1-pick-the-tier-and-size-the-namespace) · [13. Monitoring: you can't look inside, so instrument around it](#messaging-service-bus/h-13-monitoring-you-can-t-look-inside-so-instrument-around-it) · [12. Security: zero passwords, smallest scopes](#messaging-service-bus/h-12-security-zero-passwords-smallest-scopes)

### Q265. Premium large messages or claim check for title deeds

> **Scenario.** A conveyancing SaaS on Service Bus Standard starts failing sends once scanned title deeds push message bodies past 256 KB. One architect proposes Premium with large-message support; another proposes the claim-check pattern with Blob Storage. Which do you choose, and what are the cost, latency and security trade-offs?

#### Architectural answer

**1. Root cause / core challenge**

Standard caps a message at 256 KB, including system and user properties. Scanned deeds grow with page count and resolution, so any limit you raise is temporary.

The deeper issue is that a broker is the wrong place to store a legal document. Inline, the deed is copied into every subscription and dead-letter queue, visible to anyone with Listen rights or a queue-explorer tool, and outlives its purpose in DLQs.

Learn's Claim Check pattern lists exactly these triggers: payloads that exceed the size limit, pressure on broker resources, and **sensitive content that shouldn't be visible to the messaging system** or monitoring tools.

To prove the shape of the problem:

- Log message size at the sender against page count.
- Count the `MessageSizeExceeded` failures and the share of messages over 1 MB, which drives Premium's costs below.

**2. Production architectural fix**

Choose the claim check.

1. **Mitigate now.** Route deed uploads to a claim-check sender behind a feature flag. Keep small messages inline, and mark each message's schema as inline or external.
2. **Store first, then send.**
   - Upload the PDF to a private container in a storage account reached through a private endpoint, using the producer's managed identity (Storage Blob Data Contributor).
   - Then send a small message carrying the blob name, a SHA-256 hash and the matter ID.
   - Learn says to publish the token only after the payload write succeeds.
3. **Keep authorisation out of the message.** Learn says not to embed security tokens in the claim check. Consumers read with their own managed identity (Storage Blob Data Reader). If an external party needs temporary access, use the Valet Key pattern with a user delegation SAS (at most 7 days; keep it to minutes).
4. **Own the lifecycle.**
   - The consumer tags the blob `processed`, or moves the deed to the matter's system-of-record store.
   - A lifecycle rule deletes transit blobs after N days. Learn notes that rules can take up to 24 hours to take effect, and don't delete from immutable containers.
   - Set the blob retention longer than message TTL plus DLQ dwell time, so a valid claim check never points to nothing.
5. **Sweep orphans.** An upload followed by a failed send leaves a blob nobody references. Tag uploads `pending`, and have a sweeper delete `pending` blobs older than the outbox's retry horizon ([Q211](#sa-m05/h-q211-dual-writes-that-lose-and-invent-orders)).
6. **Make consumers idempotent.** They verify the hash and dedupe on `MessageId`, because claim checks can arrive twice.

```mermaid
sequenceDiagram
  participant P as Deed upload API
  participant B as Blob Storage
  participant S as Service Bus
  participant W as Conveyancing worker
  P->>B: Put deed PDF with managed identity, tag pending
  P->>S: Send claim check with blob name and SHA-256
  S->>W: Deliver small message
  W->>B: Read blob with its own managed identity
  W->>W: Verify hash, process, record in inbox
  W->>B: Tag processed or move to matter store
  Note over B: Lifecycle rule deletes stale transit blobs
```

**3. Key trade-offs**

| Concern | Premium large messages | Claim check on Standard |
|---|---|---|
| Size | Up to 100 MB over AMQP. HTTP is limited to 1 MB, batches to 1 MB. The entity default is 1 MB and must be raised | No practical limit |
| Cost | A dedicated messaging-unit model with a fixed price per MU, at least 1 MU. A message over 1 MB counts twice against queue size | Standard operations plus blob storage and transactions |
| Latency and throughput | Learn: large messages decrease throughput and increase latency, and batching isn't supported | One extra blob read per message, while the broker stays fast |
| Security | The deed sits in the broker, the subscriptions and the DLQ | The deed stays in a private store with its own RBAC, encryption and retention |

Learn does list a tier that supports the size as a reason *not* to use a claim check, but the deed is sensitive. Choose Premium only for what else it adds (private endpoints, geo-replication, CMK, predictable throughput), and even then keep deeds out of messages.

#### Follow-up question and quick answer

> **Follow-up:** Why not let Event Grid's BlobCreated event be the claim check instead of sending your own message?
>
> **Quick answer:** It removes the orphan problem, since no blob means no event, and Learn's samples do exactly that. But you lose your own `MessageId`, matter ID and hash in the envelope. You also have to filter for fully committed block blobs and handle delayed, duplicate and out-of-order events. I'd use it for fire-and-forget ingestion, and my own envelope when the message carries business intent.

> 🔗 **Go deeper:** [Pattern: Claim Check](#dp-claim-check-async/h-pattern-claim-check) · [9. Big payloads: the claim check](#messaging-service-bus/h-9-big-payloads-the-claim-check) · [Claim check vs valet key](#dp-cheatsheet/h-claim-check-vs-valet-key)

> **Coming next:** Q266–Q268 finish this section, then Event Grid: push, pull, filtering and the MQTT broker (Q269–Q276).

## Sources

- [Service Bus message sessions](https://learn.microsoft.com/en-us/azure/service-bus-messaging/message-sessions)
- [Message transfers, locks and settlement](https://learn.microsoft.com/en-us/azure/service-bus-messaging/message-transfers-locks-settlement)
- [Prefetch messages from Service Bus](https://learn.microsoft.com/en-us/azure/service-bus-messaging/service-bus-prefetch)
- [Service Bus performance best practices](https://learn.microsoft.com/en-us/azure/service-bus-messaging/service-bus-performance-improvements)
- [Service Bus dead-letter queues](https://learn.microsoft.com/en-us/azure/service-bus-messaging/service-bus-dead-letter-queues)
- [Service Bus message deferral](https://learn.microsoft.com/en-us/azure/service-bus-messaging/message-deferral)
- [Service Bus message sequencing and timestamps](https://learn.microsoft.com/en-us/azure/service-bus-messaging/message-sequencing)
- [Service Bus troubleshooting guide](https://learn.microsoft.com/en-us/azure/service-bus-messaging/service-bus-troubleshooting-guide)
- [ServiceBusSessionProcessorOptions](https://learn.microsoft.com/en-us/dotnet/api/azure.messaging.servicebus.servicebussessionprocessoroptions)
- [ServiceBusSessionProcessorOptions.MaxConcurrentSessions](https://learn.microsoft.com/en-us/dotnet/api/azure.messaging.servicebus.servicebussessionprocessoroptions.maxconcurrentsessions)
- [ServiceBusSessionProcessorOptions.MaxAutoLockRenewalDuration](https://learn.microsoft.com/en-us/dotnet/api/azure.messaging.servicebus.servicebussessionprocessoroptions.maxautolockrenewalduration)
- [ServiceBusProcessorOptions.MaxAutoLockRenewalDuration](https://learn.microsoft.com/en-us/dotnet/api/azure.messaging.servicebus.servicebusprocessoroptions.maxautolockrenewalduration)
- [ServiceBusRetryOptions.TryTimeout](https://learn.microsoft.com/en-us/dotnet/api/azure.messaging.servicebus.servicebusretryoptions.trytimeout)
- [ProcessSessionMessageEventArgs (ReleaseSession, session state, defer)](https://learn.microsoft.com/en-us/dotnet/api/azure.messaging.servicebus.processsessionmessageeventargs)
- [Service Bus message browsing (peek)](https://learn.microsoft.com/en-us/azure/service-bus-messaging/message-browsing)
- [Service Bus message counters](https://learn.microsoft.com/en-us/azure/service-bus-messaging/message-counters)
- [ServiceBusReceivedMessage.State (.NET)](https://learn.microsoft.com/en-us/dotnet/api/azure.messaging.servicebus.servicebusreceivedmessage.state)
- [ServiceBusReceiver.ReceiveDeferredMessagesAsync (.NET)](https://learn.microsoft.com/en-us/dotnet/api/azure.messaging.servicebus.servicebusreceiver.receivedeferredmessagesasync)
- [ProcessorReceiveActions (.NET)](https://learn.microsoft.com/en-us/dotnet/api/azure.messaging.servicebus.processorreceiveactions)
- [AKS upgrade options (drain timeout, PDBs, surge)](https://learn.microsoft.com/en-us/azure/aks/upgrade-options)
- [Kubernetes pod lifecycle (termination grace period)](https://kubernetes.io/docs/concepts/workloads/pods/pod-lifecycle/)
- [Service Bus Explorer in the Azure portal](https://learn.microsoft.com/en-us/azure/service-bus-messaging/explorer)
- [Service Bus auto-forwarding](https://learn.microsoft.com/en-us/azure/service-bus-messaging/service-bus-auto-forwarding)
- [Service Bus monitoring data reference](https://learn.microsoft.com/en-us/azure/service-bus-messaging/monitor-service-bus-reference)
- [Service Bus duplicate detection](https://learn.microsoft.com/en-us/azure/service-bus-messaging/duplicate-detection)
- [Enable duplicate detection](https://learn.microsoft.com/en-us/azure/service-bus-messaging/enable-duplicate-detection)
- [ServiceBusMessage.MessageId (.NET)](https://learn.microsoft.com/en-us/dotnet/api/azure.messaging.servicebus.servicebusmessage.messageid)
- [Service Bus partitioning](https://learn.microsoft.com/en-us/azure/service-bus-messaging/service-bus-partitioning)
- [Service Bus transactions and send via](https://learn.microsoft.com/en-us/azure/service-bus-messaging/service-bus-transactions)
- [Azure SDK for .NET: Service Bus transactions sample](https://github.com/Azure/azure-sdk-for-net/blob/main/sdk/servicebus/Azure.Messaging.ServiceBus/samples/Sample06_Transactions.md)
- [ServiceBusMessage.PartitionKey](https://learn.microsoft.com/en-us/dotnet/api/azure.messaging.servicebus.servicebusmessage.partitionkey?view=azure-dotnet)
- [ServiceBusMessage.TransactionPartitionKey](https://learn.microsoft.com/en-us/dotnet/api/azure.messaging.servicebus.servicebusmessage.transactionpartitionkey?view=azure-dotnet)
- [Service Bus quotas and limits](https://learn.microsoft.com/en-us/azure/service-bus-messaging/service-bus-quotas)
- [Service Bus Premium messaging and large messages](https://learn.microsoft.com/en-us/azure/service-bus-messaging/service-bus-premium-messaging)
- [Event Hubs availability and consistency](https://learn.microsoft.com/en-us/azure/event-hubs/event-hubs-availability-and-consistency)
- [AMQP compatibility for the retired WindowsAzure.ServiceBus library](https://learn.microsoft.com/en-us/azure/service-bus-messaging/service-bus-amqp-dotnet)
- [Migration guide from WindowsAzure.ServiceBus](https://github.com/Azure/azure-sdk-for-net/blob/main/sdk/servicebus/Azure.Messaging.ServiceBus/MigrationGuide_WindowsAzureServiceBus.md)
- [Service Bus SDK libraries retirement announcement](https://techcommunity.microsoft.com/blog/messagingonazureblog/some-azure-service-bus-sdk-libraries-will-be-retired-on-30-september-2026%E2%80%94migrat/3917853)
- [SBMP retirement for BizTalk Server 2020 customers](https://techcommunity.microsoft.com/blog/integrationsonazureblog/service-bus-sbmp-retirement-what-biztalk-server-2020-customers-need-to-know/4513155)
- [Azure.Messaging.ServiceBus on NuGet](https://www.nuget.org/packages/Azure.Messaging.ServiceBus)
- [Claim Check pattern](https://learn.microsoft.com/en-us/azure/architecture/patterns/claim-check)
- [Blob Storage lifecycle management](https://learn.microsoft.com/en-us/azure/storage/blobs/lifecycle-management-overview)
- [Create a user delegation SAS](https://learn.microsoft.com/en-us/rest/api/storageservices/create-user-delegation-sas)
