---
title: Module 6 answers · Asynchronous Messaging & Event Streaming (Q251–Q300)
track: Solution Architect Interview Encyclopedia
date: 2026-12-10
summary: Full architectural answers to the Module 6 scenarios on Service Bus sessions, locks, dead-lettering, duplicate detection and partitioning, Event Grid, Event Hubs, Kafka on Azure and broker choice, each with the root cause, the production fix, the trade-offs and a bar-raiser follow-up.
---

## In short

This page holds the full answers to Module 6 of the [Solution Architect Interview Encyclopedia](#sa-index-2). The questions cover Service Bus sessions, locks and delivery semantics; dead-lettering, duplicate detection, partitioning and platform changes; Event Grid push, pull, filtering and the MQTT broker; Event Hubs partitions, consumer groups, checkpointing, Capture and geo-replication; Apache Kafka on Azure; and broker choice, ordering and broker-level guarantees.

**All 50 answers are here: Q251–Q300.** The titles are also listed in [Index Part 2](#sa-index-2/h-module-6-asynchronous-messaging-event-streaming-q251-q300), and the next module continues in [Module 7 answers](#sa-m07). Earlier modules: [Module 1 answers](#sa-m01) (compute and serverless), [Module 2 answers](#sa-m02) (AKS and containers), [Module 3 answers](#sa-m03) (cloud networking and hybrid), [Module 4 answers](#sa-m04) (edge, load balancing and API gateways) and [Module 5 answers](#sa-m05) (microservices and distributed patterns).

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

### Q266. Leaked root SAS key shared by 40 apps

> **Scenario.** A secret scanner finds a Service Bus RootManageSharedAccessKey connection string in a public repository, and the same key is used by 40 applications across an energy retailer. How do you contain the leak tonight without a mass outage, and how do you then move every app to Microsoft Entra ID and disable local auth?

#### Architectural answer

**1. Root cause / core challenge**

`RootManageSharedAccessKey` is created with every namespace and carries **Manage** rights over all of it. Learn says to treat it "like an administrative root account" and keep it out of applications. With forty apps sharing it, that means three problems:

- **Blast radius.** Manage includes Send and Listen, plus creating and deleting entities.
- **Persistence.** Learn's rights table shows that Manage can also configure authorisation rules on the namespace and its entities. An attacker who created their own rule keeps access after you rotate the root key. A topic subscription or auto-forward they added keeps copying traffic out.
- **No clean rotation.** Learn says regenerating a key makes tokens signed with it "instantly invalid", while ongoing connections keep working until their tokens expire. Regenerate blindly tonight and all 40 apps fail together.

SAS also leaves weak evidence: Learn notes it produces no identity-level audit records. To size the exposure:

- Find which key slot leaked, and take the window from the commit to now.
- **Premium:** runtime audit logs (Premium only) record `AuthType`, `AuthKey` (the SAS policy name) and `ClientIp` per minute for data operations. Look for the root policy used from addresses outside your estate.
- **Any tier:** operational logs capture management operations such as SharedAccess Policy changes and Create Subscription. They don't capture data operations.

**2. Production architectural fix**

1. **Set a revocation deadline.** With the business owner, fix a time a few hours away when the leaked key dies, moved or not.
2. **Create interim rules without Manage.** Add a few namespace rules with Send and Listen only, one per migration wave. Learn allows up to 12 rules per namespace or entity. Each policy name appears as `AuthKey` in the audit logs, showing who still signs with the root rule. Find the 40 consumers as in [Q264](#sa-m06/h-q264-sbmp-retirement-stops-legacy-net-framework-workers).
3. **Move apps in waves.** Put each wave's connection string in Key Vault and roll the apps, internet-facing and billing flows first. Watch errors per wave.
4. **Regenerate both root keys at the deadline.** For a compromised key, Learn says to regenerate the primary and the secondary. Stragglers fail loudly and get fixed one by one.
5. **Sweep for persistence.** Diff every authorisation rule, subscription, filter and `ForwardTo` setting against IaC. Delete anything unknown and regenerate every rule that existed during the window. Treat messages in that window as exposed and follow the breach process.
6. **Move to Entra ID over the following weeks.** Give each app a managed identity with Azure Service Bus Data Sender or Data Receiver at **entity** scope. Learn's order is: deploy with both methods enabled, confirm Entra token acquisition, and only then switch off local auth.
7. **Disable local auth** (`disableLocalAuth: true`) once SAS use reaches zero. Then delete the old policies, as Learn suggests, so an accidental re-enable exposes nothing.
8. **Add guardrails.** Assign the built-in policy *Service Bus namespaces should have local authentication methods disabled* in Audit, then Deny. Turn on secret scanning with push protection.

```kusto
// Premium only; column names are shape only, check your workspace schema
AZMSRuntimeAuditLogs
| where TimeGenerated > ago(7d) and AuthType == "SAS"
| summarize Ops = sum(Count), LastSeen = max(TimeGenerated)
    by AuthKey, ClientIp, _ResourceId
| order by LastSeen desc
```

```mermaid
flowchart LR
  A["Leak found<br/>deadline set"] --> B["Interim rules<br/>Send and Listen only"]
  B --> C["Apps move in waves<br/>via Key Vault"]
  C --> D["Regenerate both<br/>root keys"]
  D --> E["Sweep rules, subscriptions<br/>and forwarding"]
  E --> F["Managed identities<br/>entity-scoped roles"]
  F --> G["disableLocalAuth true<br/>Deny policy"]
```

**3. Key trade-offs**

- **Interim rules** are still shared secrets: a dated bridge, not the fix.
- **A hard deadline** costs some hours of outage for minor apps. Waiting costs an admin credential left open.
- **Entity-scoped roles** mean many assignments (40 apps across many entities), so keep them in IaC.
- **Disabling local auth** also breaks SAS-only tools and the access-key mode of Service Bus Explorer. Find them first.
- **Choose differently** if the logs show active misuse: revoke immediately and accept the outage.

#### Follow-up question and quick answer

> **Follow-up:** The namespace is Standard, so there are no runtime audit logs. How do you decide whether the key was misused?
>
> **Quick answer:** You can't prove a negative. Use operational logs for rule and entity changes, per-entity `IncomingMessages`, `OutgoingMessages` and `ActiveConnections` anomalies during the window, and an IaC diff. Assume the data was read for the whole window, and move sensitive namespaces to Premium so the next incident has evidence.

> 🔗 **Go deeper:** [12. Security: zero passwords, smallest scopes](#messaging-service-bus/h-12-security-zero-passwords-smallest-scopes) · [Template 5: leaked-secret runbook](#sec-managed-identity/h-template-5-leaked-secret-runbook) · [Secret scanning and push protection](#sec-devsecops/h-secret-scanning-and-push-protection)

### Q267. Support staff reading sensitive dead-letter bodies

> **Scenario.** A health insurer's first-line support staff browse dead-lettered Service Bus messages in the portal to triage failures, and see diagnoses and bank details while doing it. Their role was granted at namespace scope for convenience. How do you redesign data-plane access and the dead-letter triage workflow so failures get fixed without exposing the data?

#### Architectural answer

**1. Root cause / core challenge**

Two choices combined: a data-plane role over the whole namespace, and message bodies that carry clinical and bank data.

- **Namespace scope reaches everything.** Learn says a namespace assignment "spans the entire topology": every queue, subscription and dead-letter queue.
- **There is no peek-only permission.** Service Bus defines only two message DataActions, `Microsoft.ServiceBus/namespaces/messages/send/action` and `.../receive/action`. The others concern user delegation keys. Learn says Service Bus Explorer's peek and purge need Data Owner or Data Receiver. So no custom role can separate *look* from *take*. Anyone who can peek can also receive-and-delete, complete or purge.
- **Keys sidestep data roles.** Explorer can switch to Access Key authentication, so anyone allowed to list keys reads messages without a data role. Learn also warns that permission to configure auto-forwarding gives indirect access to messages.
- **The DLQ is a long-term store.** Learn says time-to-live isn't observed there and nothing cleans it up. Explorer can also export a page of messages to Excel.
- **Diagnostics leak too.** Learn recommends putting the stack trace in `DeadLetterErrorDescription`, and exception messages often echo field values.

To prove it, list role assignments at namespace scope, check the Activity log for `listKeys` calls by support users, and peek one DLQ message to see what a support user sees.

**2. Production architectural fix**

1. **Contain today.** Remove namespace-scope data roles and any key-listing roles from the support group. Disable local auth if every app already uses Entra ID ([Q266](#sa-m06/h-q266-leaked-root-sas-key-shared-by-40-apps)). Triage pauses for hours, not days.
2. **Build a triage view, not a data viewer.** A small internal API runs under its own managed identity, with Data Receiver only on the entities that dead-letter. Assign it at queue or topic scope (Learn notes the portal can't assign at subscription level). It **peeks**, which is non-destructive, and returns an allow-listed projection. Support staff sign in through Entra ID with an app role, and every view is logged. The service still downloads bodies over the wire, but no human sees them.
3. **Make metadata enough to triage.** Producers set allow-listed application properties: message type, schema version, source system and tenant. Handlers dead-letter with coded reasons such as `SchemaInvalid` or `PayeeAccountRejected`, not raw exception text.
4. **Act without content.** A redrive button calls the owned redrive service by `MessageId` ([Q258](#sa-m06/h-q258-owned-redrive-for-220-000-dead-lettered-refunds)). An escalate button opens an engineering ticket.
5. **Minimise the payload.** Diagnoses and bank details shouldn't travel in messages at all. Send a reference to a store with stricter RBAC, using a claim check ([Q265](#sa-m06/h-q265-premium-large-messages-or-claim-check-for-title-deeds)). Or encrypt the sensitive fields with Key Vault keys that only the processing identity can use. This is the same rule as for outbox payloads ([Q218](#sa-m05/h-q218-personal-data-leaking-through-the-outbox)).
6. **Set retention, since the DLQ ignores TTL.** A scheduled job archives DLQ messages older than the triage SLA (14 days, illustrative) to an encrypted store with a retention policy, then completes them.
7. **Add a break-glass path.** An engineer who needs a body activates a PIM-eligible Data Receiver assignment on that one entity. It is time-bound, and activation can require MFA, justification and approval. Review activations monthly.

```csharp
// Triage API: metadata only, never Body
var dlq = client.CreateReceiver(queueName,
    new ServiceBusReceiverOptions { SubQueue = SubQueue.DeadLetter });
var page = await dlq.PeekMessagesAsync(maxMessages: 50, fromSequenceNumber: from);
return page.Select(m => new DlqRow(
    m.MessageId, m.CorrelationId, m.Subject, m.EnqueuedTime, m.DeliveryCount,
    m.DeadLetterReason, Redactor.Clean(m.DeadLetterErrorDescription),
    m.ApplicationProperties.Where(p => Allowed.Contains(p.Key))
        .ToDictionary(p => p.Key, p => p.Value)));
```

**3. Key trade-offs**

- **The tool** costs a sprint and needs an owner. Explorer is free, but it can't be made safe for this data.
- **Metadata-only triage** sometimes isn't enough. The break-glass path adds friction, and that friction is the point.
- **Field encryption** adds key management and makes debugging harder. A claim check adds a blob read per message.
- **The tool's identity** holds receive rights, so treat it as privileged: no interactive sign-in, and network-restricted.
- **Choose differently** for non-sensitive internal events. Entity-scoped Data Receiver plus Explorer is fine there.

#### Follow-up question and quick answer

> **Follow-up:** Why not just tell staff to use Explorer's "Hide message body" option?
>
> **Quick answer:** It's a display setting, not a control. The same identity can switch it back, peek bodies, export to Excel or purge. Controls must live in the permission, and Service Bus has none narrower than receive, so humans get metadata through a service and bodies only through break-glass.

> 🔗 **Go deeper:** [12. Security: zero passwords, smallest scopes](#messaging-service-bus/h-12-security-zero-passwords-smallest-scopes) · [Dead-letter queues: the lost-property office](#messaging-failures/h-dead-letter-queues-the-lost-property-office) · [Just-in-time access and PIM](#sec-zero-trust/h-just-in-time-access-and-pim)

### Q268. Geo-DR failover strands 400,000 in-flight messages

> **Scenario.** A pensions administrator fails over its Service Bus Premium namespace with the Geo-Disaster Recovery alias during a regional outage. Senders reconnect within minutes, but 400,000 in-flight messages are missing in the secondary. Did DR fail or work as designed, and what would you build for a zero-message-loss requirement?

#### Architectural answer

**1. Root cause / core challenge**

DR worked as designed; the design didn't meet the requirement. Geo-Disaster Recovery replicates the namespace's **metadata** (entities, configuration and properties). Learn is explicit that it "doesn't replicate the messages held in queues or topic subscriptions, or dead-letter queues". The failover repoints the alias to the secondary and breaks the pairing. Senders reconnect to entities that exist but are empty.

The 400,000 messages are most likely **stranded, not destroyed**. Learn's step after failover is to "pull messages from the former primary namespace once it's available again". Failover is fail-forward only; you can't fail back.

Other things Geo-DR doesn't carry, which bite on the same night:

- Entra RBAC assignments on entities, network rules and private endpoint connections, `disableLocalAuth`, encryption settings and Event Grid subscriptions.
- Active sessions. Learn also warns that duplicate detection and scheduled messages "might not work" after failover, so expect duplicates.

To prove it, confirm the alias now resolves to the secondary. When the primary region recovers, read `ActiveMessages` and `DeadletteredMessages` per entity on the old namespace. They should account for the 400,000 once reconciled against the source of record.

**2. Production architectural fix**

1. **Recover the stranded work.**
   - For deadline-bound items such as the payment run, don't wait for the region. Replay from the source of record or the outbox ([Q211](#sa-m05/h-q211-dual-writes-that-lose-and-invent-orders)).
   - When the region returns, connect to the old namespace by its own name, not the alias. Drain every queue, subscription and DLQ, and re-send with the original `MessageId`.
   - Consumers must be idempotent ([Q217](#sa-m05/h-q217-inbox-table-for-a-scaled-out-points-consumer)), because producers also re-sent work during the outage.
2. **Replace Geo-DR with Geo-Replication.** It replicates metadata **and data**: messages, state changes and property changes, on Premium, to a single secondary region. Azure Updates announced it as generally available in December 2025. The two features can't be combined, so break the Geo-DR pairing first.
3. **Choose the mode from the RPO.**
   - **Synchronous** commits to both regions before acknowledging. Learn's table gives "RPO 0, no data loss on promotion". The cost is longer latency, and availability depends on both regions: if the secondary lags or is down, the primary throttles.
   - **Asynchronous** barely affects latency. Its RPO is the configured maximum lag, and a forced promotion can lose or duplicate data. When lag reaches the maximum, publishers are throttled.
   - Queues and topics are always replicated synchronously, but topic subscriptions follow the chosen mode. Design for the subscriptions.
4. **Rehearse promotion.** A planned promotion waits for the lag to catch up, with the namespace read-only meanwhile. A forced promotion goes immediately. After a forced one, Learn's current advice is to delete the old primary and add a fresh secondary rather than let it resynchronise. Clients keep the same hostname.
5. **Close the gaps the broker can't.** A send that failed during the outage is the producer's problem, so it needs an outbox. A Complete that didn't replicate redelivers after promotion, so consumers dedupe. A daily reconciliation compares source of record with processed work.
6. **Add guardrails.** Alert on `ReplicationLagDuration` per entity: Learn suggests a static threshold on **Minimum** over 10–15 minutes. Note that Geo-Replication doesn't yet support large messages.

```bash
# Promote the secondary; shape only, check the current docs for planned vs forced
az servicebus namespace failover --namespace-name sb-pensions \
  --resource-group rg-msg --primary-location <secondary-region>
```

**3. Key trade-offs**

| Option | In-flight RPO | Cost and latency | Main risk |
|---|---|---|---|
| Geo-DR (today) | Stranded until the region returns | Lowest | A backlog nobody sees |
| Geo-Replication, async | Up to the configured lag | MUs in both regions, plus a charge per GB replicated | Loss or duplicates on forced promotion |
| Geo-Replication, sync | 0 on promotion | Same, plus higher send latency | Secondary trouble throttles production |
| Application replay from an outbox | Set by your outbox | Engineering effort | Duplicates, and you own the code |

Learn prices each replica at the primary's MU count. For pension instructions I'd pay for synchronous mode and keep the outbox as well.

#### Follow-up question and quick answer

> **Follow-up:** In synchronous mode, a secondary outage throttles production. Isn't that worse than losing messages?
>
> **Quick answer:** It's a business choice, made in advance. For payment instructions, minutes of throttling while producers buffer in the outbox beat unknown loss. The runbook lets on-call switch to async or remove the secondary within minutes, and records that as an RPO exception. Notifications can run async.

> 🔗 **Go deeper:** [11. Geo-recovery: what to deploy and how to fail over](#messaging-service-bus/h-11-geo-recovery-what-to-deploy-and-how-to-fail-over) · [Disaster recovery: know what actually gets copied](#messaging-operations/h-disaster-recovery-know-what-actually-gets-copied) · [Geo options: copying the building vs copying the post](#messaging-service-bus/h-geo-options-copying-the-building-vs-copying-the-post)

## Event Grid: push, pull, filtering and the MQTT broker (Q269–Q276)

### Q269. Slow webhook handler times out Event Grid deliveries

> **Scenario.** A property portal's Event Grid subscription pushes listing-updated events to a webhook that does all the image processing before replying. At peak, replies take 40 seconds, deliveries retry and arrive out of order, and some events are silently dropped; no dead-letter destination is configured. Walk me through the failure and the fix.

#### Architectural answer

**1. Root cause / core challenge**

The webhook breaks Event Grid's contract, which is to reply quickly and process later. Learn says Event Grid "waits 30 seconds for a response". After that it queues the event for retry, on a schedule of 10 s, 30 s, 1 min, 5 min and onwards. At 40 seconds, every peak delivery times out:

- **Duplicates and a retry storm.** The first call still finishes and returns 200, late. If the endpoint responds within 3 minutes, Event Grid tries to cancel the retry, but only on a best-effort basis: "duplicates might still be received". Each retry runs the 40-second job again, which adds load, slows replies further and causes more timeouts.
- **Disorder.** Event Grid "doesn't guarantee order". A retry of version 1 lands after version 2, and old images overwrite new ones.
- **Delays.** After repeated failures, Event Grid delays subsequent retries **and new deliveries**, "in some cases, up to several hours". It also puts the subscription on probation (10 seconds for TimedOut).
- **Silent drops.** An event goes when it runs out of attempts (default 30) or time-to-live (default 1,440 minutes). For a webhook it also goes immediately on a 400, 413, 401 or 403. With no dead-letter destination, Event Grid simply drops it. A handler that returns 400 when its image library chokes turns a transient fault into permanent loss.

To prove it, check the subscription metrics:

- `DestinationProcessingDurationInMs` near 30,000.
- `DeliveryAttemptFailCount` split by `Error`.
- `DroppedEventCount` split by `DropReason`.

Then count handler executions per event `id` to measure the duplicates.

```mermaid
sequenceDiagram
  participant EG as Event Grid
  participant W as Webhook
  participant P as Image processing
  EG->>W: Deliver listing v2
  W->>P: Start 40 s job
  Note over EG: No reply in 30 s, retry queued
  EG->>W: Retry v2
  W->>P: Second 40 s job
  W-->>EG: 200 from the first call, too late
  EG->>W: Old retry of v1 arrives after v2
  Note over EG: Attempts or TTL used up, no dead-letter, dropped
```

**2. Production architectural fix**

1. **Stop the drops tonight.** Configure dead-lettering to a blob container, giving Event Grid's managed identity the right role on the storage account. Alert on `DeadLetteredCount` and `DroppedEventCount`. Return 5xx, not 400, for transient handler failures so that they are retried.
2. **Acknowledge fast.** The durable shape takes the webhook off the hot path. Event Grid supports Service Bus queues and Storage queues as handlers, so point the subscription at a Service Bus queue. Workers then process images under peek-lock, with their own retries and DLQ ([Q258](#sa-m06/h-q258-owned-redrive-for-220-000-dead-lettered-refunds)), and scale on queue length. If the webhook must stay, it should only validate, enqueue and return 202 within milliseconds.
3. **Tolerate disorder.** Stamp every listing-updated event with a version that only goes up. The worker applies the event only if its version is greater than the last one applied, using a compare-and-set in the listing store. Sessions on the queue can't help here, because the order was lost upstream. If the producer can't add versions, treat the event as a notification and fetch the listing's current state.
4. **Be idempotent.** Key work on listing ID plus version, and write derived images to deterministic blob names. A rerun then overwrites with identical output.
5. **Set the retry policy deliberately.** Keep the TTL longer than your worst endpoint outage. Use a queue handler so that slow work never meets the 30-second clock.

```bash
# Shape only, check current CLI docs
az eventgrid event-subscription create \
  --name listing-updated-to-queue \
  --source-resource-id "$topicId" \
  --endpoint-type servicebusqueue --endpoint "$queueId" \
  --deadletter-endpoint "$storageId/blobServices/default/containers/eg-deadletter" \
  --max-delivery-attempts 30 --event-ttl 1440
```

**3. Key trade-offs**

- **A queue in between** adds a hop, cost and a little latency. In return it absorbs peaks and gives lock-based retry and a DLQ you control.
- **Version checks** need the producer to stamp versions. Fetching current state instead costs one read per event.
- **Dead-letter blobs** need an owner and a replay tool. Without them, dead-lettering is just a quieter drop.
- **Choose differently** when processing takes a second or two and is idempotent. Then a direct webhook or Function is fine. Pull delivery is another option, covered later in this section.

#### Follow-up question and quick answer

> **Follow-up:** Why not set maximum delivery attempts to 1 so there are no duplicates?
>
> **Quick answer:** That turns duplicates into loss: one timeout and the event is dead-lettered or dropped. Duplicates are cheap when handlers are idempotent, and loss isn't. Make the handler fast and idempotent, and keep the retries.

> 🔗 **Go deeper:** [Event Grid: the doorbell](#services-messaging/h-event-grid-the-doorbell) · [A safety net: make consumers tolerant of disorder](#messaging-delivery/h-a-safety-net-make-consumers-tolerant-of-disorder) · [Idempotency: making repeats harmless](#messaging-delivery/h-idempotency-making-repeats-harmless)

### Q270. Data Lake BlobCreated events before files are committed

> **Scenario.** A media archive starts ingestion from Event Grid BlobCreated events on a Data Lake Storage account. After uploads move to a Data Lake SDK, each 4 GB file triggers ingestion up to nine times and half the runs read a partial file. What is the root cause, and how do you filter the subscription correctly?

#### Architectural answer

**1. Root cause / core challenge**

The subscription takes every `Microsoft.Storage.BlobCreated` event, but on an account with a hierarchical namespace that event means different things depending on the API behind it. Learn says that with the Data Lake Storage Gen2 APIs, BlobCreated is triggered by **`CreateFile`** and by **`FlushWithClose`**, and `data.api` tells you which. A `CreateFile` event fires as soon as the file exists. Learn's sample shows `contentLength: 0`, before any of the 4 GB has landed.

The old Blob SDK upload staged blocks and committed once with `PutBlockList`. Learn says that raises BlobCreated only when the block blob is completely committed: one event, one complete file. The Data Lake pattern is create, append, then flush. So each file now produces:

- **one `CreateFile` event** at the start, so ingestion reads an empty or growing file;
- **one `FlushWithClose` event per flush that closes.** Depending on how the upload code is written, a 4 GB transfer may close more than once, and each close carries a partial `contentLength`;
- **Event Grid's at-least-once duplicates** on top.

That adds up to "up to nine". The runs that started on `CreateFile` or an intermediate flush read partial data.

To prove it, log `data.api`, `contentLength`, `eTag` and `sequencer` for every event and group by `url`. Expect a `CreateFile` with 0, then rising `FlushWithClose` lengths, the last one matching the final size.

**2. Production architectural fix**

1. **Filter the subscription.** Learn's guidance for Data Lake Storage Gen2 is to filter on `FlushWithClose` to get BlobCreated only after the data is fully committed. Keep `PutBlockList`, `PutBlob` and `CopyBlob` in the list for producers that still use blob APIs; that is Learn's general list. Add an event-type filter and a subject filter on the landing container.
2. **Fix the producer contract.** One file should close exactly once. Use the SDK's single upload call instead of hand-rolled append and flush loops, and check how your code path sets `close`. Better still, have the producer write a small manifest last, with size and SHA-256, and trigger ingestion on the manifest. That gives an unambiguous "done" signal and a checksum.
3. **Ingest idempotently.**
   - Key each run on `url` plus `eTag`.
   - Before reading, get the blob's properties. If the current ETag differs from the event's, skip: a later event is coming.
   - Use `sequencer`, compared as strings as Learn describes, to ignore older events for the same path.
   - Read with `If-Match` on the ETag, so a file that changes mid-read fails rather than half-loads.
4. **Buffer the events.** Deliver them to a Storage or Service Bus queue rather than starting ingestion directly. Workers then apply back-pressure, retry and dedupe in one place, and dead-lettering catches failed deliveries.

```bash
# Shape only, check current CLI docs
az eventgrid event-subscription create \
  --name archive-ingest \
  --source-resource-id "$storageId" \
  --endpoint-type storagequeue --endpoint "$queueId" \
  --included-event-types Microsoft.Storage.BlobCreated \
  --subject-begins-with /blobServices/default/containers/landing/ \
  --advanced-filter data.api stringin FlushWithClose PutBlockList PutBlob CopyBlob \
  --deadletter-endpoint "$storageId/blobServices/default/containers/eg-deadletter"
```

**3. Key trade-offs**

- **The filter** is free and removes the `CreateFile` noise. On its own it can't tell a final close from an intermediate one; that needs the producer contract.
- **A manifest** means a producer change and a second object, but it gives you completeness and integrity in one signal.
- **ETag and property checks** add a metadata read per event. That's trivial next to reading 4 GB.
- **Choose differently** if you can't change producers. Debounce instead: process a path only after no new event has arrived for N minutes. You pay for it in latency.

#### Follow-up question and quick answer

> **Follow-up:** One partner uploads through the blob endpoint of the same hierarchical-namespace account. Does your filter still work?
>
> **Quick answer:** Yes, which is why the filter keeps the blob API values. Watch `CopyBlob`, though. On a hierarchical-namespace account, a copy that doesn't complete immediately raises `AsyncOperationInitiated` first, and BlobCreated only once the blob is committed. The ETag check covers any remaining races.

> 🔗 **Go deeper:** [Routing blob events to a queue](#sd-data-pipelines/h-routing-blob-events-to-a-queue) · [The ingestion pipeline: event-driven, idempotent, replayable](#rag-ingestion/h-the-ingestion-pipeline-event-driven-idempotent-replayable) · [Idempotency: making repeats harmless](#messaging-delivery/h-idempotency-making-repeats-harmless)

### Q271. CloudEvents OPTIONS handshake blocked at the gateway

> **Scenario.** A SaaS vendor moves its Event Grid webhook behind API Management and a WAF. New CloudEvents subscriptions now fail validation, while older subscriptions using the Event Grid schema keep working. Which handshake is being blocked, and how do you let it through without weakening the gateway for everyone else?

#### Architectural answer

**1. Root cause / core challenge**

The two schemas prove endpoint ownership in different ways, and the gateway only lets one through.

- **Event Grid schema:** Event Grid sends a `SubscriptionValidationEvent` as a normal **POST**, with the header `aeg-event-type: SubscriptionValidation`. The handler echoes `validationCode` in a 200 response within 30 seconds, or someone does a GET on the `validationUrl`. The gateway already allows POST, so this works.
- **CloudEvents v1.0:** Learn says Event Grid uses the CloudEvents abuse-protection handshake "in place of" the validation event. That handshake is an **HTTP OPTIONS** request carrying `WebHook-Request-Origin`. The target consents only by returning `WebHook-Allowed-Origin` (the origin or `*`) and `WebHook-Allowed-Rate`. The spec says a status code alone is not consent.

Behind the new edge, OPTIONS dies in one of three places:

- A WAF custom rule allows only GET and POST, which is common hardening.
- The APIM API defines only a POST operation, so OPTIONS matches nothing and returns 404, or an API-level `cors` policy answers it without the WebHook headers.
- An API-scope token policy rejects OPTIONS because it carries no bearer token. Don't assume it does.

The older subscriptions keep working because their validation already happened, and their deliveries are POSTs.

To prove it, find the OPTIONS requests in the WAF firewall log and in `ApiManagementGatewayLogs` (method, response code, last error reason: shape only). Then replay the handshake with curl through the public hostname: the two response headers are missing.

```mermaid
sequenceDiagram
  participant EG as Event Grid
  participant W as WAF
  participant A as API Management
  participant H as Webhook
  EG->>W: OPTIONS with WebHook-Request-Origin
  W->>A: Allowed only on the webhook path
  A-->>EG: 200 with WebHook-Allowed-Origin and Allowed-Rate
  EG->>W: POST CloudEvent with bearer token
  W->>A: Normal inspection
  A->>A: validate-azure-ad-token
  A->>H: Forward the event
```

**2. Production architectural fix**

1. **Scope the WAF change to one path.** Attach a **per-URI WAF policy** to the path rule for `/events/*` only. Application Gateway supports global, per-site and per-URI policies, and the most specific one wins. In it, add a custom Allow rule for `RequestMethod = OPTIONS` AND a `WebHook-Request-Origin` header is present. Every other path keeps the global policy unchanged. If a managed rule fires on the WebHook headers, use a per-rule exclusion inside that policy, not a global one.
2. **Add a dedicated OPTIONS operation in APIM** that answers the handshake itself and never reaches the backend:

```xml
<!-- Operation: OPTIONS /events. Shape only, check the current docs -->
<inbound>
  <choose>
    <when condition="@(context.Request.Headers.GetValueOrDefault("WebHook-Request-Origin","") == "eventgrid.azure.net")">
      <return-response>
        <set-status code="200" reason="OK" />
        <set-header name="WebHook-Allowed-Origin" exists-action="override"><value>eventgrid.azure.net</value></set-header>
        <set-header name="WebHook-Allowed-Rate" exists-action="override"><value>*</value></set-header>
        <set-header name="Allow" exists-action="override"><value>POST</value></set-header>
      </return-response>
    </when>
  </choose>
  <return-response><set-status code="405" reason="Method Not Allowed" /></return-response>
</inbound>
```

   - The origin value `eventgrid.azure.net` appears in Microsoft samples, but it isn't a documented contract. Log the value you actually receive before you pin it.
   - Omit `<base />` deliberately here, and write down why. That decision exempts only this unauthenticated, side-effect-free handshake.
3. **Keep authentication strict on POST.** Enable Microsoft Entra authentication on each subscription, and validate the token on the POST operation with `validate-azure-ad-token` (audience, tenant and Event Grid's application ID). Also check `aeg-subscription-name` against your list of known subscriptions ([Q273](#sa-m06/h-q273-forged-refund-event-on-an-anonymous-webhook)).
4. **Rate-limit OPTIONS** with `rate-limit-by-key`. The handshake is unauthenticated by design, so it shouldn't become a free probe.
5. **Add guardrails.** A synthetic test creates a throwaway CloudEvents subscription through the real edge after every WAF or APIM release. Also alert on OPTIONS responses that aren't 200 on `/events`. Edge changes need contract tests, as in [Q188](#sa-m04/h-q188-portal-and-management-endpoint-exposed-through-application-gateway).

**3. Key trade-offs**

- **APIM answers consent on the backend's behalf.** That's fast and safe, but the subscription validates even when the backend is down. Health is a separate signal.
- **A per-URI WAF policy** adds one more policy to govern. It's far better than relaxing method rules globally.
- **`WebHook-Allowed-Rate: *`** grants unlimited rate. Return a number if the backend can't absorb bursts.

#### Follow-up question and quick answer

> **Follow-up:** A customer's security team won't let you answer OPTIONS at all. Is there another way to validate a CloudEvents subscription?
>
> **Quick answer:** The CloudEvents spec defines an asynchronous grant. The sender can include a `WebHook-Request-Callback` URL, and the target consents by calling it with GET or POST, as Microsoft's Logic Apps sample does. Check that Event Grid still sends the callback for your API version. Otherwise, fall back to the Event Grid schema with its POST validation event.

> 🔗 **Go deeper:** [Event Grid: the doorbell](#services-messaging/h-event-grid-the-doorbell) · [Q28. How do you design WAF on Azure, and what goes wrong with it?](#az-interview-tier2/h-q28-how-do-you-design-waf-on-azure-and-what-goes-wrong-with-it) · [APIM: internal and admin APIs with validate-azure-ad-token](#sec-zero-trust/h-apim-internal-and-admin-apis-with-validate-azure-ad-token)

### Q272. Batched deliveries where only the first event counts

> **Scenario.** A car insurer's quoting platform enabled Event Grid output batching to cut webhook calls by 90%. Reconciliation a week later finds roughly nine in ten policy events were never processed, while delivery metrics show 100% success throughout. What is the bug, and how do you test event handlers so batching changes cannot hide it again?

#### Architectural answer

**1. Root cause / core challenge**

Event Grid always delivers a **JSON array**. Learn says the default is one event per request, but "the payload is an array with a single event". A handler written as `events[0]` passes every test while batching is off.

Turning on output batching changes how many elements the array holds, not its shape:

- **Max events per batch** ranges from 1 to 5,000.
- **Preferred batch size in kilobytes** ranges from 1 to 1,024.

Cutting calls by 90% means about 10 events per request on average. The handler processes element 0, returns 200, and silently acknowledges the other nine. That matches "nine in ten" exactly.

The metrics aren't lying. Learn treats any 200–204 as "delivery complete", and batching is **all or none**: Event Grid "doesn't support partial success of a batch delivery". Delivery metrics measure transport, not business processing. Nothing upstream can tell an ignored event from a processed one.

To prove it:

- Log `events.Length` and the event IDs on each request. You'll see arrays longer than 1 since the switch.
- Join published event IDs (from the producer's outbox or logs) to the processed-ID table. Missing IDs cluster at array positions 1 and above.
- Flip the subscription to a max batch size of 1 in a test environment, and the loss disappears.

**2. Production architectural fix**

1. **Mitigate.** Set the subscription's max events per batch back to 1, or turn batching off. Then replay the week. Rebuild the missing events from the source of truth: re-emit from the policy store or outbox for IDs that are absent from the processed table. Don't hope for redelivery, because Event Grid already counted them as delivered.
2. **Iterate everything, and acknowledge only what is durable.** Because a batch succeeds or fails as a unit, the safe pattern is to **persist the whole array first, then return 200**:

```csharp
// Azure.Messaging.EventGrid / Azure.Core: shape only, check the current docs
CloudEvent[] events = CloudEvent.ParseMany(await BinaryData.FromStreamAsync(req.Body));
await using var tx = await db.Database.BeginTransactionAsync();
foreach (var e in events)                       // every element, never [0]
    db.Inbox.Add(new InboxRow(e.Id, e.Source, e.Type, e.Data!.ToString()));
await db.SaveChangesAsync();                    // unique key on (Source, Id) dedupes
await tx.CommitAsync();
metrics.Received.Add(events.Length);
return Results.Ok();                            // whole batch durable, so ack
```

   - A background worker processes inbox rows one by one, with per-event retries and a poison table ([Q217](#sa-m05/h-q217-inbox-table-for-a-scaled-out-points-consumer)). One bad event never fails the other 999.
   - If the persist step fails, return 503 so the whole batch is retried. Never return 400: Learn lists 400 as not retried, so it would dead-letter or drop all of the batch's events.
   - Size batches so the persist step finishes well inside Event Grid's 30-second response window.
3. **Add contract tests that make batch size a parameter.** Run the same handler test with batches of 1, 2, N and the configured maximum. Include a duplicate ID inside one batch, mixed event types, and an oversized single event (Learn says one larger than the preferred size arrives in its own batch). Assert `processed == sent` every time. Put the subscription's batching settings in IaC, so that changing them is a reviewed change that runs these tests.
4. **Reconcile continuously.** Count events published, received and processed per hour by type, and alert when they differ by more than a set amount (illustrative: 0.1%). A daily job lists missing IDs for automatic re-emission.

**3. Key trade-offs**

- **Batching saves calls and per-request overhead,** but all-or-none means one slow or failing event delays or retries up to 5,000. Persist-then-process isolates that blast radius, at the cost of an inbox table and a worker.
- **Persist-then-ack adds latency** (a database write) before the response, but it is the only way to make "200" mean "safe".
- **Choose differently:** for a few events per second, turn batching off. The 90% call saving rarely matters at that rate.

#### Follow-up question and quick answer

> **Follow-up:** Why not just process each event inline and return 500 if any one fails?
>
> **Quick answer:** Because the retry carries the whole batch, every event that already succeeded runs again. Inline processing then needs perfect idempotency for every side effect, and one poison event can hold the batch until it is dead-lettered. Persisting first turns a batch into individual, independently retried work items.

> 🔗 **Go deeper:** [Testing asynchronous systems](#services-messaging/h-testing-asynchronous-systems) · [2. The idempotent consumer with an EF Core inbox](#messaging-delivery/h-2-the-idempotent-consumer-with-an-ef-core-inbox) · [Dead-letter queues: the lost-property office](#messaging-failures/h-dead-letter-queues-the-lost-property-office)

### Q273. Forged refund event on an anonymous webhook

> **Scenario.** A ticket-resale marketplace's refund service exposes an anonymous webhook for Event Grid. A security researcher posts a hand-crafted "PaymentReversed" event to it and triggers a £2,000 refund. How do you authenticate Event Grid deliveries to the webhook, and what must the handler verify before it acts on any event?

#### Architectural answer

**1. Root cause / core challenge**

Two mistakes compound.

- **The endpoint doesn't know who is calling.** The subscription validation handshake proves only that *you* agreed to receive events. Learn is explicit that a bad actor can still flood an already validated endpoint "by replicating a request that seems to be coming from Event Grid". Any HTTPS client can POST a well-formed array.
- **The handler treats the event as an instruction.** It reads the amount and payment from the payload and pays out. An event is a notification that something *may* have happened. It is never the authority on money.

Network allow-listing doesn't fix either mistake. Restricting the endpoint to the `AzureEventGrid` service tag admits every Event Grid customer in the world, and any of them can create a subscription that points at your URL.

To prove it, look at the refund log: no `Authorization` header, no `aeg-subscription-name` header, a client IP outside Azure, and an event ID that the payments topic never published.

**2. Production architectural fix**

1. **Contain the damage today.**
   - Disable automatic refunds and put refunds into manual review.
   - Reconcile every refund since the webhook went live against the payment processor's own reversal records, and claw back any that don't match.
   - Rotate the URL as a stopgap only.
2. **Authenticate every delivery with Microsoft Entra ID.**
   - Create an app registration for the webhook with the **AzureEventGridSecureWebhookSubscriber** app role.
   - Assign that role to the **Microsoft.EventGrid** service principal *and* to the app or user that writes the subscription. Learn added this writer check in March 2021 to close a security vulnerability. In effect, a subscription writer you haven't authorised can't aim deliveries at your app.
   - Set the subscription's Entra tenant ID and application ID or URI. Event Grid then passes a bearer token "in every message".
3. **Validate the token properly:**
   - signature and lifetime;
   - `iss` is your tenant;
   - `aud` is your app ID URI or client ID;
   - `roles` contains the role;
   - `appid`/`azp` equals the Microsoft.EventGrid application ID in your tenant. Look it up there; Learn notes it differs per cloud.

   The role check alone is not enough, because the subscription writer holds the role too and could call you directly.

   A **shared secret** in the query string or a static `Authorization` delivery property (marked "Is secret") is a weaker fallback. Learn documents both, with dual-secret rotation. It's still a bearer secret with no expiry.
4. **Verify the envelope before you look at the data.**
   - `aeg-subscription-name` is on an allowlist.
   - `topic` or `source` equals the payment platform's topic resource ID.
   - `eventType` is on an allowlist.
   - The body passes schema validation, with sizes capped. Anything else gets a 401 or 403.
5. **Never pay from the payload.** Use the event only as a trigger. Re-fetch the payment from the processor's API or ledger and confirm all of the following:
   - its status really is reversed;
   - the refund amount is at most the captured amount, in the same currency;
   - no refund exists yet for that reversal.

   Make the refund idempotent on `paymentId + reversalId` ([Q215](#sa-m05/h-q215-idempotency-keys-for-a-timed-out-debit)).
6. **Set business limits and keep an audit trail.**
   - Hold refunds above a value threshold your finance team sets, or above a per-account daily velocity, for a second approver.
   - Write an append-only audit record with the token's `appid`, the subscription name, the event ID and the re-fetched state ([Q209](#sa-m05/h-q209-tamper-evident-saga-log-for-card-reversals)).
7. **Shrink the event.** Publish thin `PaymentReversed` notifications that carry IDs only, so a forged payload has nothing to steer.

**3. Key trade-offs**

| Option | Strength | Cost |
|---|---|---|
| Entra token | Signed, short-lived, identifies Event Grid | App role setup and token validation code |
| Query or header secret | Simple, works anywhere | Static bearer secret, needs manual rotation |
| Service tag or IP filter | Cuts noise | Not authentication at all |
| Re-fetch before acting | Defeats forged and stale events | One extra API call per refund |

Re-fetching is non-negotiable for money, whatever transport authentication you choose.

#### Follow-up question and quick answer

> **Follow-up:** The payment processor's API is down during a refund spike. Do you trust the event payload just this once?
>
> **Quick answer:** No. Queue the refund intent as pending and process it when the API recovers. A delayed refund is a customer-service issue; a forged or duplicate refund is a loss and an audit finding. Tell customers about the delay rather than weaken the check.

> 🔗 **Go deeper:** [The validation order, step by step](#sec-tokens/h-the-validation-order-step-by-step) · [1. The app registration: v2 tokens, scopes and app roles](#sec-tokens/h-1-the-app-registration-v2-tokens-scopes-and-app-roles) · [Idempotency: making repeats harmless](#messaging-delivery/h-idempotency-making-repeats-harmless)

### Q274. Session takeover loop after a meter firmware release

> **Scenario.** A smart-meter maker moves 80,000 devices to the Event Grid MQTT broker. After a firmware release, 3,000 meters reconnect every few seconds and their readings arrive in bursts with gaps, while the broker is healthy and every other device is stable. What is the likely root cause, and how do you prove it?

#### Architectural answer

**1. Root cause / core challenge**

A healthy broker with one unstable cohort points at the client, most likely **session takeover**.

The broker keys a session on the `ClientId`, which must be unique across the namespace. Learn says the same authentication name reconnecting with the same session name "can take over its existing session". The lifecycle event's `SessionTakenOver` reason means the "previous connection" was terminated.

Suppose the new firmware starts a second MQTT connection, for example a new diagnostics or OTA agent that reuses the meter's certificate and `ClientId`. The two connections then evict each other. Each reconnects after a short back-off, so the device flaps. Readings buffer while it's disconnected and flush in bursts, and QoS 0 readings in flight during a takeover can be lost.

Two other firmware causes look similar:

- **Keep-alive drift.** A new power-saving sleep misses PINGREQs. The disconnect log's documented example shows `ClientError` with "Timed out per negotiated Keep Alive". The broker's maximum keep-alive is 1,160 seconds.
- **Burst throttling.** Replaying a backlog can exceed per-session limits (1,000 in-flight inbound messages, 1 MB/s), which shows up as `QuotaExceeded`.

Second-order risk: with at least 8 TUs for 80,000 sessions (10,000 sessions per TU), the namespace accepts 1,600 CONNECTs a second (200 per TU). If 3,000 meters reconnected every 3 seconds (illustrative), that's 1,000 a second, and doubled by a ping-pong pair it reaches 2,000. That is enough to trip `ConnectPacketsPerNamespace` throttling for healthy meters too.

```mermaid
sequenceDiagram
  participant M as Meter app
  participant O as New OTA agent
  participant B as MQTT broker
  M->>B: CONNECT ClientId meter-123
  O->>B: CONNECT ClientId meter-123
  B-->>M: Disconnect, reason SessionTakenOver
  M->>B: Reconnect after 2 s
  B-->>O: Disconnect, reason SessionTakenOver
  Note over M,B: Loop repeats, readings flush in bursts
```

**2. Production architectural fix**

1. **Prove it before you touch anything.** These measures separate the three hypotheses:
   - Subscribe to the namespace's `MQTTClientSessionDisconnected` lifecycle events and count `disconnectionReason` per `clientAuthenticationName`. `SessionTakenOver` confirms the loop; `ClientError` or `QuotaExceeded` point at the others.
   - Use the resource logs (the `EGNMqttDisconnections` table):

```kusto
// Shape only; join to your device inventory for firmware version
EGNMqttDisconnections
| where TimeGenerated > ago(6h)
| summarize Disconnects = count(), Reasons = make_set(ResultDescription, 5)
    by ClientIdentity, SessionName, ResultSignature
| join kind=inner (DeviceInventory_CL | project ClientIdentity = DeviceId_s, Firmware_s)
    on ClientIdentity
| summarize Meters = dcount(ClientIdentity), Disconnects = sum(Disconnects)
    by Firmware_s, ResultSignature
```

   - Expect all 3,000 meters on the new firmware with one dominant reason. A bench meter's packet capture should show two TLS sessions.
   - Check the `MQTT.ThrottlingEnforcements` metric by `ThrottleType`.
2. **Mitigate with a staged rollback.** Roll back one ring (illustrative: 300 meters) and watch its disconnects fall to the baseline. That is your causal proof. Then roll back the rest.
3. **Fix the firmware for good.** Use one MQTT connection per device, and multiplex the OTA agent through it. If two connections are really needed:
   - give each a stable, distinct session name (`meter-123-ota`);
   - raise **Maximum client sessions per authentication name** to 2;
   - keep the same authentication name, so topic templates still bind to the device.

   Learn advises reconnecting with the same static session names and never generating new ones, because offline sessions count against the limit.
4. **Make reconnects polite.**
   - On an MQTT v5 server DISCONNECT with "Session taken over" (reason code 0x8E in the MQTT 5 spec), back off for a long time and log it. Don't race.
   - Otherwise use capped exponential back-off with full jitter, as for the IoT gateways in [Q240](#sa-m05/h-q240-jittered-reconnects-for-50-000-iot-gateways).
   - Use QoS 1 for readings, so a takeover loses nothing.
5. **Add guardrails.**
   - Alert when the takeover rate per firmware version passes a threshold.
   - Make "disconnect reasons by firmware" a release gate for each ring.

**3. Key trade-offs**

- **One multiplexed connection** is simplest for the broker, but it couples the OTA agent's lifecycle to telemetry inside the firmware.
- **Two sessions per device** isolates the agents, but it doubles session count against the 10,000-per-TU budget. For 80,000 meters, that means up to 16 TUs.
- **Choose differently:** if the reason is keep-alive, fix the sleep scheduler and leave the session design alone.

#### Follow-up question and quick answer

> **Follow-up:** Lifecycle events show `SessionTakenOver` for a meter whose firmware you've already fixed. What now?
>
> **Quick answer:** Assume a cloned identity. Two physical devices are presenting the same certificate, perhaps a refurbished unit or a copied key. Disable that client resource, compare the source of each connection, and reissue a unique credential. It's the per-device identity problem in [Q275](#sa-m06/h-q275-one-leaked-certificate-for-25-000-thermostats).

> 🔗 **Go deeper:** [Retries done right: backoff, jitter and budgets](#sd-resilience/h-retries-done-right-backoff-jitter-and-budgets) · [The four Azure messaging services at a glance](#services-messaging/h-the-four-azure-messaging-services-at-a-glance)

### Q275. One leaked certificate for 25,000 thermostats

> **Scenario.** A building-automation firm's 25,000 thermostats all authenticate to the Event Grid MQTT broker with one shared certificate and may publish or subscribe to any topic. A teardown of one device leaks the key. How do you redesign device identity, topic spaces and permissions, and roll the change out over the air?

#### Architectural answer

**1. Root cause / core challenge**

One key equals 25,000 identities, and each identity has god-mode permissions.

The shared certificate only works under **ThumbprintMatch**, which Learn says allows "reuse of the same certificate across multiple clients". The broker then takes the authentication name from the CONNECT `Username`. So whoever holds the key can claim *any* thermostat's name.

The permissions make it worse. A permission binding on `$all` over a `#` topic space lets an attacker do three things:

- subscribe to every building's telemetry;
- publish set-point commands to every device;
- spoof readings.

Revoking it bricks the whole fleet, which is why it was never rotated.

To prove the exposure, list the client resources and check their `allowedThumbprints`; you'll find one value everywhere. Review the permission bindings for `$all` and `#`. Then hunt for abuse in the logs:

- `SuccessfulMqttConnections` entries for one authentication name arriving at the same time as `SessionTakenOver` events (an attacker evicting the real device);
- `FailedMqttSubscriptionOperations` entries showing someone probing topics.

**2. Production architectural fix**

1. **Contain, with no firmware change.** Shrink permissions first, because that is server-side and immediate. Learn notes that topic space changes can take a couple of minutes to propagate.
   - Topic space `devices-telemetry` with the template `buildings/${client.attributes.building}/devices/${client.authenticationName}/telemetry`, bound to group `thermostats` as **Publisher**.
   - Topic space `devices-commands` with `.../devices/${client.authenticationName}/commands`, bound to the same group as **Subscriber**.
   - Only the `controllers` group (backend services) may publish commands.
   - Delete the `$all` binding.

   A stolen key can still impersonate one thermostat at a time, but can't read the fleet or command other devices.

   Limits to plan around: 10 client groups, 10 topic spaces with 10 templates each, and 100 permission bindings. Groups are attribute queries such as `attributes.type = "thermostat"`.
2. **Issue a per-device identity.** Register your fleet's **intermediate CA** with the namespace. Learn says to upload the certificate that signed the leaf certificates, up to 10 CA certificates. Use **SubjectMatchesAuthenticationName**: the broker checks the chain and matches the name in the certificate's subject against the client's authentication name, so a key only ever unlocks its own device.
   - Generate each key **on the device**, in a secure element or TPM where the hardware has one. The device sends a certificate signing request (CSR) to your provisioning service, and the key never leaves the device.
   - Bootstrap that enrolment with something the leaked key doesn't give you: a per-unit factory secret, hardware attestation, or installer re-pairing. An enrolment authenticated only by the shared certificate would hand the attacker fresh, legitimate identities.
3. **Roll out over the air with a dual-credential phase.**
   - Ship firmware that keeps the shared certificate as a fallback, enrols, and then connects with its own certificate.
   - Move devices in rings (illustrative: 1%, 10%, 50%, 100%). Mark each device's client resource as migrated when its first per-device connection succeeds.
   - If your API version can't change a client's validation scheme in place, use the thumbprint slot as the bridge: `allowedThumbprints` holds up to two values, so list the shared and new thumbprints, then remove the shared one (shape only, check the current docs).
4. **Revoke.** As each device migrates, remove the shared thumbprint from that client resource, or disable it. Learn lists "client got disabled" and "client configuration changed" as `ClientAuthenticationError` disconnect reasons, so eviction is immediate.
   - Unmigrated stragglers stay on the shared certificate only inside a tightly scoped group, with a dated cut-off. After that, a field visit.
5. **Size the namespace and keep it honest.** 25,000 registered clients at 10,000 per TU needs at least 3 TUs. Add yearly per-device certificate rotation, alert on `SessionTakenOver` (possible clones), and run a periodic access review of the bindings.

**3. Key trade-offs**

- **CA chain vs thumbprint:** a CA chain scales without registry edits per rotation, but revocation means disabling client resources, not a CRL. Learn doesn't describe CRL or OCSP checking for the broker, so check the current docs.
- **On-device keys** need hardware support and a provisioning service, but a teardown then compromises one device, not the fleet.
- **Stragglers:** a long dual-credential window keeps the leaked key useful. Set and enforce the deadline.

#### Follow-up question and quick answer

> **Follow-up:** Some thermostats have no secure element and limited flash. Do they get an exception?
>
> **Quick answer:** They get a per-device software key generated on first boot and stored encrypted, plus tighter permissions and shorter-lived certificates. A teardown then exposes one device. Track them as a risk-register cohort, and require a secure element in the next hardware revision.

> 🔗 **Go deeper:** [Q47. Design key and secret rotation across VaultPay so that nothing goes down when a key changes.](#sec-interview-tier3/h-q47-design-key-and-secret-rotation-across-vaultpay-so-that-nothing-goes-down-when-a-key-changes) · [Authorisation models: RBAC, ABAC and ReBAC](#sec-entra-authz/h-authorisation-models-rbac-abac-and-rebac)

### Q276. Pull delivery or Service Bus for a no-inbound bank

> **Scenario.** A bank's mainframe-integration team must consume Event Grid events inside a network that allows no inbound connections, at about 2,000 events a second with month-end bursts. Do you use Basic-tier push into a Service Bus queue or a Standard-tier namespace with pull delivery, and why?

#### Architectural answer

**1. Root cause / core challenge**

Both designs solve "no inbound" the same way: the consumer opens an **outbound** connection and pulls. The real choice is hops, limits and semantics.

- **Basic push into Service Bus.** Learn says push can't use private endpoints in either tier, so Event Grid delivers over public IP space, using a managed identity with Azure Service Bus Data Sender on the queue. The adapter then receives from Service Bus over AMQP.
- **Namespace pull.** Learn calls pull "queue-like": *receive* returns a lock token per event, then the consumer *acknowledges*, *releases* (optionally delayed), *rejects* or *renews the lock*. Only pull works over a private endpoint.

Then check the limits against the load:

| | Basic custom topic | Namespace topic (Standard) |
|---|---|---|
| Ingress | 5,000 events/s or 5 MB/s per topic; events are counted in 64 KB chunks | 1,000 events/s or 1 MB/s **per TU**, up to 40 TUs |
| Egress | push to the handler | 2,000 events/s or 2 MB/s per TU for receive, and again for settlement calls |
| Retention | 1 day | up to 7 days |
| Sources | your own events, Azure system events and partner events | **your own applications' CloudEvents only** |

The last row matters: a namespace can't take Azure system events such as BlobCreated directly. On the network side, confirm which outbound ports are open. HTTPS 443 through a proxy is typical; if AMQP on 5671 is closed, a Service Bus client needs AMQP over WebSockets on 443.

```mermaid
flowchart LR
  subgraph basic["Option A: Basic push"]
    T1["Custom topic"] -->|"push, managed identity"| SB["Service Bus"]
  end
  subgraph ns["Option B: Standard pull"]
    T2["Namespace topic"] --> Q["Queue event subscription"]
  end
  PE["Private Endpoint"]
  M["Mainframe adapter<br/>outbound only"]
  M -->|"AMQP over WebSockets"| SB
  M -->|"HTTPS receive and acknowledge"| PE
  PE --> Q
```

**2. Production architectural fix**

My recommendation is **namespace pull**, unless one of the exceptions in step 5 applies.

1. **Size the namespace.** At 2,000 events/s the namespace needs at least 2 TUs on ingress. Assume month-end bursts reach three times that (illustrative): 6,000 events/s needs 6 TUs. Turn on namespace **autoscale** with a floor of 3 and a ceiling of about 10 TUs. On Basic, a burst above 5,000 events/s hits that topic's fixed ceiling.
2. **Configure the subscription.** Use `deliveryMode: Queue`. Set `receiveLockDurationInSeconds` (60–300 s, default 60) above your slowest mainframe call, and set `maxDeliveryCount`. Set `eventTimeToLive` to cover a month-end outage within the topic's retention. **Configure a Blob dead-letter destination.** Learn says rejected events are dropped if no dead-letter destination exists.
3. **Go private.** Add a private endpoint to the namespace. On-premises resolution of the `privatelink` zone must work over ExpressRoute ([Q120](#sa-m03/h-q120-migrating-70-vnets-to-dns-private-resolver)). Disable public access, and authenticate with Entra ID, not keys.
4. **Write a settle-aware consumer.** Run several receivers on one subscription (shape only; check the current docs):

```csharp
var rx = new EventGridReceiverClient(endpoint, "core-events", "mainframe", cred);
while (!ct.IsCancellationRequested) {
  ReceiveResult batch = await rx.ReceiveAsync(maxEvents: 100);
  var ack = new List<string>(); var rel = new List<string>(); var rej = new List<string>();
  foreach (var d in batch.Details) {
    var outcome = await mainframe.TryApplyAsync(d.Event);   // idempotent on d.Event.Id
    (outcome == Ok ? ack : outcome == Transient ? rel : rej).Add(d.BrokerProperties.LockToken);
  }
  if (ack.Count > 0) await rx.AcknowledgeAsync(ack);
  if (rel.Count > 0) await rx.ReleaseAsync(rel);  // a release delay is optional
  if (rej.Count > 0) await rx.RejectAsync(rej);   // goes to dead-letter if configured
}
```

5. **Choose Service Bus instead when:**
   - the events are Azure system or partner events;
   - the mainframe needs **ordered** processing per account (sessions, [Q251](#sa-m06/h-q251-whale-customer-serialised-on-one-session)), duplicate detection or transactions; or
   - the team already runs Service Bus dead-letter tooling and redrive ([Q258](#sa-m06/h-q258-owned-redrive-for-220-000-dead-lettered-refunds)).

   Then add a dead-letter container on the subscription, and size Service Bus for the month-end peak.

**3. Key trade-offs**

- **Pull means fewer moving parts.** One service, one hop, 7-day retention and a private path end to end. You give up sessions and transactions.
- **Push into Service Bus means two brokers.** A public-endpoint leg and 1-day topic retention, in exchange for Service Bus semantics and tooling.
- **Neither design is exactly-once.** Lock expiry and release cause redelivery, so the adapter must de-duplicate on the CloudEvent `id` ([Q217](#sa-m05/h-q217-inbox-table-for-a-scaled-out-points-consumer)).

#### Follow-up question and quick answer

> **Follow-up:** The mainframe batch window means the adapter is down for four hours every night. Does pull still work?
>
> **Quick answer:** Yes, that's a textbook pull case. Events wait for as long as the subscription's time-to-live allows, up to 7 days. Size TUs for the catch-up rate after the window, and alert on the oldest unacknowledged event's age.

> 🔗 **Go deeper:** [Event Grid: the doorbell](#services-messaging/h-event-grid-the-doorbell) · [The rest of the Azure family](#messaging-choosing/h-the-rest-of-the-azure-family) · [At-least-once: ack after](#messaging-delivery/h-at-least-once-ack-after)

## Event Hubs: partitions, consumer groups, checkpointing, Capture and geo-replication (Q277–Q287)

### Q277. Hot site key pins 60 percent to one partition

> **Scenario.** A wind-farm operator keys Event Hubs telemetry by site ID. One offshore site now sends 60% of all events, so a single partition is throttled and its consumer lags 25 minutes while the other 31 partitions idle. How do you spread the load, and which ordering guarantee do you give up to do it?

#### Architectural answer

**1. Root cause / core challenge**

This is the Event Hubs version of the whale customer in [Q251](#sa-m06/h-q251-whale-customer-serialised-on-one-session). Learn says the partition key goes through a **static hash** to choose the partition. So every event from the offshore site lands in the same partition, whatever the namespace's capacity.

A partition is one ordered log, and that sets two ceilings:

- **Ingress.** Learn's planning figure for Standard is about 1 MB/s ingress and 2 MB/s egress per partition. Adding TUs raises the namespace's limit, not one log's.
- **Consumption.** Only one processor in a consumer group owns a partition. Learn says the event handler is called **sequentially** for each partition. So 60% of the traffic runs through one handler loop on one instance, while 31 instances sit idle.

The design mistake is the ordering scope. Nothing needs turbine 7's reading to wait for turbine 41's. Ordering matters per turbine, so the site is the wrong key.

To prove it:

- Set `TrackLastEnqueuedEventProperties` on the processor. Per partition, log the last enqueued sequence number minus the sequence number you just processed. One partition will carry almost all of the lag.
- Send-side `ServerBusy` errors and the `ThrottledRequests` metric rise with the offshore site's traffic.
- Sample events per partition with `GetPartitionPropertiesAsync`. The sequence numbers on one partition climb far faster than on the rest.

**2. Production architectural fix**

1. **Mitigate.** Make the hot partition's handler cheaper. Process in batches and write in bulk. Within that partition you can process different turbines in parallel, provided each turbine keeps its own order and you checkpoint only up to the oldest event still in flight. Check that the namespace has TU headroom.
2. **Rekey to the smallest ordering unit.** Use a compound key, `siteId:turbineId`. All of a turbine's events stay in order on one partition, and the offshore site's turbines hash across all 32. Shape only; check the current docs:

```csharp
await using var producer = new EventHubBufferedProducerClient(fqdn, "telemetry", cred);
await producer.EnqueueEventAsync(
    new EventData(payload) {
        Properties = { ["turbineSeq"] = reading.Seq, ["eventTimeUtc"] = reading.TimeUtc } },
    new EnqueueEventOptions { PartitionKey = $"{reading.SiteId}:{reading.TurbineId}" });
```

   If no consumer needs per-turbine order, for example windowed averages, send with **no key**. Learn says keyless sends are assigned round-robin, which spreads load best.
3. **Be explicit about what you give up.** You lose **one total order across a site**. Two turbines at the same site can now be read in a different order from the one in which they were sent. Anything that needs a site-wide view must rebuild it downstream:
   - by event time with a lateness allowance, in Stream Analytics or Spark windows;
   - by the per-turbine `turbineSeq` stamped at the gateway ([Q248](#sa-m05/h-q248-per-account-sequencing-instead-of-wall-clocks)).

   Site-wide control events, such as curtailment, should carry their own version number rather than rely on log position.
4. **Cut over safely.** At the switch, a turbine's older events may still be waiting behind the 25-minute backlog on the old partition while newer ones arrive on a fresh partition. Consumers keep the last applied `turbineSeq` per turbine and drop anything older (a version guard). The alternative is to hold the new consumers until the old partition drains past a cut-over marker.
5. **Add a guardrail.** Alert when one partition's share of incoming events or lag passes a threshold. Load-test with real skew. Review keys whenever one tenant, site or customer can grow without bound.

**3. Key trade-offs**

| Choice | Gain | Cost |
|---|---|---|
| `siteId:turbineId` key | Load spreads, and per-turbine order holds | No site-wide order. Hash collisions can still put two big turbines together |
| No key | The best spread | No order at all, so consumers must tolerate disorder |
| Keep the site key, add TUs | No code change | Doesn't help. The single partition is the limit |

#### Follow-up question and quick answer

> **Follow-up:** One offshore turbine is itself 10% of all events. What now?
>
> **Quick answer:** Then the turbine is the whale, and the ordering unit has to shrink again, to turbine plus sensor channel, if the consumers only need order per channel. If they really need whole-turbine order, its throughput is capped by one partition and one handler. Make that handler fast, batch it, and state the ceiling.

> 🔗 **Go deeper:** [The whale customer problem](#messaging-delivery/h-the-whale-customer-problem) · [Why a key gives you ordering](#messaging-delivery/h-why-a-key-gives-you-ordering) · [A safety net: make consumers tolerant of disorder](#messaging-delivery/h-a-safety-net-make-consumers-tolerant-of-disorder)

### Q278. Eight partitions outgrown with per-match ordering

> **Scenario.** A sports-streaming analytics platform chose 8 Event Hubs partitions four years ago. Volume is up five times and consumers cannot parallelise beyond eight. Do you create a new event hub with more partitions, change tier or rethink the key design, and how do you migrate without breaking per-match ordering?

#### Architectural answer

**1. Root cause / core challenge**

Learn is blunt: **the number of partitions is the maximum number of parallel consumers per consumer group**. Each partition has one owning processor, and a ninth instance gets nothing.

The usual escape route is narrower than people think:

- **Standard.** You can't change the partition count after the event hub is created, and the tier maximum is 32 per hub.
- **Premium and Dedicated.** You can **increase** partitions but never decrease them. Premium allows up to 100 per hub, within 200 per PU across the namespace. Dedicated allows 1,024 per hub.
- **What adding partitions does.** Learn warns that the key-to-partition mapping changes. Events for a match already in flight start landing on a different partition and can overtake older ones. Learn's advice for keyed producers is to consume everything from the existing partitions before you increase the count.
- **Changing tier.** Learn's Premium FAQ says migration from Standard to Premium namespaces isn't supported, so "change tier" means a **new namespace**.

Before choosing, find where the 5× came from:

- **More concurrent matches** means more partitions help.
- **Heavier matches** (for example, new player-tracking feeds) means one match can saturate one partition and its handler. More partitions won't fix that.

Prove it from events per match per minute and per-partition lag.

**2. Production architectural fix**

1. **Mitigate now.** Inside each partition, process different matches concurrently while keeping each match in order (keyed sub-queues), and checkpoint only up to the oldest unfinished event. This raises throughput without touching the topology.
2. **Pick the target.** If the 5× comes from more matches, create a **new event hub** with headroom. Use 32 on Standard if the namespace's 40 TUs still cover ingress and the fan-out egress. Otherwise use a **Premium namespace** with, say, 64 partitions (illustrative). Learn says partition count doesn't change the price. Over-provision once rather than resize under load.
3. **If single matches are hot, rethink the key.** Keep `matchId` as the key for the ordered event feed. Move high-volume tracking data to a separate hub keyed `matchId:playerId`, which consumers join by match clock.
4. **Migrate per match, at match boundaries.** A match is a bounded stream, so you never need to move one mid-flight:
   - A routing table maps each `matchId` to a hub. Matches that **start** after the cut-over time T go to the new hub. Matches already live stay on the old hub until they end.
   - Consumers run against both hubs during the transition, in separate consumer groups with separate checkpoint containers.
   - When the last old match is processed, retire the old consumers; keep the hub until retention expires.
   - Every match lives in exactly one hub, so per-match order holds with no drain and no pause.

```mermaid
sequenceDiagram
  participant P as Producer router
  participant O as Old hub 8 partitions
  participant N as New hub 64 partitions
  participant C as Consumers on both hubs
  P->>O: Match A started before T, events continue here
  Note over P: Cut-over time T
  P->>N: Match B starts after T, all events here
  P->>O: Match A still live, stays on the old hub
  O->>C: Match A in order until full time
  N->>C: Match B in order
  Note over C: Old hub drained, retire its consumers
```

5. **On Premium, plan future growth.** Add partitions only in a window with **no live matches**, after the consumers have drained, because new matches then hash cleanly into the new layout. Restart all processor instances after adding partitions, as Learn recommends, so every instance sees the new count.

**3. Key trade-offs**

| Option | Gain | Cost |
|---|---|---|
| New hub, Standard, 32 partitions | Cheapest step | Only 4× parallelism against 5× volume, and stuck at 32 |
| Premium namespace | Isolation, and partitions can grow later | Higher fixed cost. New endpoint, identities and private endpoints |
| Keyed parallelism in a partition | No migration | Harder checkpointing, and doesn't help a single hot match |
| Dual-hub cut-over | No ordering break | Routing table and double-running consumers for a while |

#### Follow-up question and quick answer

> **Follow-up:** Why not just add partitions in place on Premium and accept a few seconds of disorder?
>
> **Quick answer:** Because the disorder isn't a few seconds. Every live match's later events move to a new partition and can overtake its backlog, and analytics like possession or scoring sequences silently go wrong. If the schedule has a quiet window with no live matches, add partitions in place then. It's a valid and cheaper option.

> 🔗 **Go deeper:** [Partition count — the number you can't take back](#messaging-kafka/h-partition-count-the-number-you-can-t-take-back) · [Choose the smallest unit that needs ordering](#messaging-delivery/h-choose-the-smallest-unit-that-needs-ordering) · [Event Hubs — Kafka-shaped, Azure-managed](#messaging-kafka/h-event-hubs-kafka-shaped-azure-managed)

### Q279. Backfill reader drains shared Standard egress

> **Scenario.** An airline's flight-operations namespace on Event Hubs Standard ingests comfortably at peak, but all five consumer groups fall behind with throttling errors as soon as a new data-science consumer starts reading from the beginning of the stream. Why does one new reader slow everyone else, and how do you size and isolate the namespace?

#### Architectural answer

**1. Root cause / core challenge**

On Standard, throughput units are **one shared bucket**. Learn says one TU gives:

- ingress of up to 1 MB/s or 1,000 events/s;
- egress of up to 2 MB/s or 4,096 events/s.

All event hubs in the namespace share those TUs, and so do all partitions and consumers.

Egress has no per-consumer-group fairness. Here is an illustrative example. With 10 TUs, ingress peaks at 3 MB/s, comfortably under the 10 MB/s ingress limit. Five live consumer groups each read the whole stream, so egress is 5 × 3 = 15 MB/s of the 20 MB/s cap. The new reader starts from the earliest retained event, up to 7 days of backlog. It isn't bound by the live rate, so it reads as fast as the broker allows and takes the remaining 5 MB/s and more. Every live group then competes for what's left.

Learn notes that egress over the cap doesn't raise the `ServerBusy` exception that ingress does. It simply can't go faster. So the signals are:

- the `ThrottledRequests` metric;
- `OutgoingBytes` flat at TUs × 2 MB/s;
- lag rising in every consumer group from the minute the backfill started.

A second limit can bite too. Learn caps concurrent receive requests per event hub at 5,000 across **all** consumer groups, so a backfill with many parallel receivers can crowd that as well.

To prove it, chart `OutgoingBytes` and `OutgoingMessages` against the TU cap, overlay the data-science job's start time, and check each group's lag. Ingress will stay flat while egress hits the ceiling.

**2. Production architectural fix**

1. **Mitigate.** Pause the backfill or rate-limit it client-side (smaller batches, a delay between receives). Raise TUs, or turn on **auto-inflate** with a sensible maximum. Learn says auto-inflate is Standard-only and **never scales down**, so put a scale-down runbook or automation next to it.
2. **Move history off the hub.** Turn on **Capture** to Data Lake Storage. Learn says Capture copies from internal storage and **bypasses the TU egress quota**. On Standard it's billed per TU; Premium and Dedicated include it. Data science reads Avro or Parquet files from the lake instead of replaying the hub. Capture only captures events that arrive after it's enabled, so turn it on before the next backfill is needed.
3. **Size properly.** Size TUs as the larger of:
   - ingress MB/s ÷ 1;
   - ingress events/s ÷ 1,000;
   - total egress across all groups, MB/s ÷ 2;
   - total egress across all groups, events/s ÷ 4,096.

   Then add burst headroom. With the illustrative numbers above, that is ≥ 8 TUs for live egress alone, so about 12 with headroom.
4. **Isolate where it matters.**
   - **Premium** gives each namespace isolated CPU and memory in processing units, with no per-unit throttle in Learn's table. **Application groups** (Premium and Dedicated only) can cap `OutgoingBytes` or `OutgoingMessages` per Entra application. Learn notes a throttled receiver just slows down, with no error.
   - Alternatively, keep Standard for the operational path and give analytics its own copy, through Capture or a forwarding job into a separate namespace.
5. **Govern consumer groups.** Each new group declares its expected egress and starting position at onboarding. Backfills go through Capture by default, and alerts fire when `OutgoingBytes` passes 80% of the TU cap.

**3. Key trade-offs**

- **More TUs.** Fastest fix, but you pay every hour for peak headroom, and you're still sharing one bucket.
- **Capture for history.** Cheap and removes the contention. It adds a lake and file-based consumers, data arrives in Capture windows rather than in real time, and it can't backfill the time before it was enabled.
- **Premium plus application groups.** Real isolation and per-app caps, at a higher fixed cost and with a new namespace.
- **Choose differently** if the backfill is rare and short. Then a scheduled off-peak run with a client-side rate limit is enough.

#### Follow-up question and quick answer

> **Follow-up:** Data science needs data from before Capture was switched on. What do you do?
>
> **Quick answer:** Run one supervised replay from the hub's retention, off-peak, with a client-side rate limit and temporarily raised TUs. Write it straight to the lake so nobody has to replay again. If the data is older than retention, it has to come from the source systems.

> 🔗 **Go deeper:** [Event Hubs: the conveyor belt](#services-messaging/h-event-hubs-the-conveyor-belt) · [Retention, compaction and tiered storage](#messaging-kafka/h-retention-compaction-and-tiered-storage) · [Replay — moving the bookmark](#messaging-kafka/h-replay-moving-the-bookmark)

### Q280. Two teams splitting partitions on the default consumer group

> **Scenario.** Two teams at a supermarket chain both point their Event Hubs processors at the $Default consumer group and the same checkpoint container. Each team sees roughly half of the till events, and the stock and loyalty totals slowly drift apart. What is going on, and what governance stops it happening again?

#### Architectural answer

**1. Root cause / core challenge**

The two applications have become **one consumer** without knowing it. Learn says the event processor spreads partition ownership evenly across all active processors associated with an event hub and consumer group. It coordinates through ownership records in the checkpoint store, which hold the namespace, hub, consumer group, owner ID and partition.

Same hub, same `$Default` and same container means the stock processors and the loyalty processors claim from one shared table. With 16 partitions and equal instance counts, each app owns about 8. Each app then processes only its own partitions, and **checkpoints them**.

The drift is worse than a clean 50/50 split. Whenever instances scale or restart, partitions change hands *between the apps*. The new owner resumes from the *other* app's checkpoint, so it skips events it never saw. Which events each total misses depends on deployment timing, so the gap is uneven and slowly grows.

Separate containers alone wouldn't fix it. The processor uses exclusive (epoch) receivers, and Learn says only one can own a partition in a consumer group. The two apps would keep disconnecting each other with `ConsumerDisconnected`.

To prove it:

- List the ownership blobs. Owner IDs come from both apps' instances.
- Log partition claims at `PartitionInitializingAsync` and `PartitionClosingAsync`. Claims flip between apps after each deployment.
- Sum the events processed by each app per hour and compare with `IncomingMessages`. Each app gets about 50%, and the two add up to about 100%.

**2. Production architectural fix**

1. **Separate now.** Create `cg-stock` and `cg-loyalty`. Learn allows 20 consumer groups per hub on Standard and 100 on Premium. Give each its own checkpoint container: Learn's guidance is one container per consumer group, and nothing else in the account. Redeploy each processor with its own group and container.
2. **Reconcile by replay.** Start each new group from an enqueued time before the incident, using `EventPosition.FromEnqueuedTime` when no checkpoint exists. The handlers must be idempotent on partition plus sequence number, or on the till transaction ID ([Q217](#sa-m05/h-q217-inbox-table-for-a-scaled-out-points-consumer)), so that events each app already handled aren't counted twice. This works only within **retention**. On Standard the maximum is 7 days and Learn's default is 1 hour, so check the hub's setting first. Anything older has to be rebuilt from the till system's own record, or from Capture if it was on.
3. **Make the mistake impossible.** Deploy consumer groups and checkpoint storage as code, per application. Give each app's identity a role on **its own container only**. Sharing a container then fails at start-up instead of silently splitting the stream. Shape only; check the current docs:

```bicep
resource cg 'Microsoft.EventHub/namespaces/eventhubs/consumergroups@2024-01-01' = {
  parent: tillHub
  name: 'cg-${appName}'
}
resource ckpt 'Microsoft.Storage/storageAccounts/blobServices/containers@2023-05-01' = {
  parent: blobSvc
  name: 'ckpt-${appName}'
}
resource rw 'Microsoft.Authorization/roleAssignments@2022-04-01' = {
  scope: ckpt
  name: guid(ckpt.id, appPrincipalId, blobDataContributor)
  properties: { roleDefinitionId: blobDataContributor, principalId: appPrincipalId }
}
```

4. **Add guardrails.**
   - A shared processor wrapper refuses to start on `$Default`.
   - Pull-request review of any new consumer.
   - A daily reconciliation job compares each group's processed count with the hub's incoming count.
   - An alert fires when the ownership store shows owner IDs from more than one application.

**3. Key trade-offs**

- **One group per app.** Each group re-reads the whole stream and uses egress: five apps means five times the ingress. Size TUs for it ([Q279](#sa-m06/h-q279-backfill-reader-drains-shared-standard-egress)).
- **Replay to reconcile.** Exact, but only within retention, and only if handlers are idempotent.
- **Per-container RBAC.** Strong enforcement, at the cost of more role assignments in IaC. Worth it.
- **Choose differently** only when the two apps really are one logical consumer, such as one service split into two deployables. Then they share a group on purpose and route internally.

#### Follow-up question and quick answer

> **Follow-up:** Could Azure Policy simply block anyone from using `$Default`?
>
> **Quick answer:** Not reliably. `$Default` always exists, and choosing a consumer group happens on the data plane, which Policy doesn't see. Enforce it where you can: per-app checkpoint containers with scoped RBAC, a wrapper library that rejects `$Default`, and reconciliation alerts.

> 🔗 **Go deeper:** [Consumers, consumer groups and offsets](#messaging-kafka/h-consumers-consumer-groups-and-offsets) · [4. The Event Hubs-native way: EventProcessorClient with Blob checkpoints](#messaging-kafka/h-4-the-event-hubs-native-way-eventprocessorclient-with-blob-checkpoints) · [9. Monitoring lag the way that actually helps](#messaging-kafka/h-9-monitoring-lag-the-way-that-actually-helps)

### Q281. Checkpoint cadence between throttling and replay

> **Scenario.** A payment processor's Event Hubs consumer checkpoints to Blob Storage after every event; at 15,000 events a second the storage account throttles and throughput collapses. The team switches to checkpointing every 10 minutes, and each rebalance now replays millions of events. How do you choose a checkpoint strategy?

#### Architectural answer

**1. Root cause / core challenge**

A checkpoint is a blob write. The team put one on the hot path of every event, and two limits collided.

- **Storage request rate.** At 15,000 events a second, per-event checkpointing means 15,000 blob writes a second. In the SDK's blob layout, every checkpoint for one consumer group sits under a shared name prefix. Learn's current Blob targets give **up to 3,500 write requests a second per partitioned prefix** on the hot, cool and cold tiers. Past that, Storage returns 503 (Server Busy) or 500 (Operation Timeout). The SDK retries, so the team sees slowness, not errors.
- **Per-partition serialisation.** Learn says the handler is called **sequentially for a given partition**. With 32 partitions (illustrative), each must handle about 470 events a second: roughly 2 ms per event. An awaited storage round trip on every event uses up that budget, so the partition backs up even before throttling starts.

The 10-minute setting overcorrects. The replay window after a crash or rebalance is **checkpoint interval × per-partition rate**:

- 600 s × 470 ≈ 280,000 events for each partition that changes owner;
- up to 600 × 15,000 = 9 million events when the whole fleet restarts.

Learn warns that per-event checkpointing "can have performance and cost implications", and expects idempotent downstream systems instead.

To prove it, split Storage `Transactions` by response type: server-busy responses rise with throughput, and handler traces show checkpoint time dominating. After the change, duplicates per deploy roughly equal partitions moved × 280,000.

**2. Production architectural fix**

1. **Set the replay budget first.** Decide how many seconds of repeated work the payment path can absorb after a crash: say 10 seconds (illustrative).
2. **Checkpoint per partition by count or time, whichever comes first.** Take 5,000 events or 10 seconds (illustrative):
   - each partition checkpoints about every 10 s;
   - 32 partitions make about 3 writes a second instead of 15,000;
   - replay is at most about 5,000 events per moved partition.
   Set `MaximumWaitTime` on the processor options so that quiet partitions still reach their time trigger.
3. **Only checkpoint finished work.** The checkpointed event, and everything before it, must be complete. With batches or parallel work, that rule needs care ([Q283](#sa-m06/h-q283-checkpoint-ahead-of-parallel-purchase-credits)).
4. **Make replay safe.** Record each payment ID in the same transaction as the ledger write, using an inbox table ([Q217](#sa-m05/h-q217-inbox-table-for-a-scaled-out-points-consumer)). Keep inbox rows longer than the event retention, so that a deliberate replay is also harmless.
5. **Reduce rebalances.** Keep the instance count stable during rolling deploys. Every partition that moves costs one replay window.
6. **Follow Learn's checkpoint-store rules.** Use a dedicated account in the application's region and one container per consumer group. Leave hierarchical namespace, blob soft delete and versioning off.
7. **Add guardrails.** Alert on checkpoint age above 3 × the time trigger and on Storage server-busy responses.

```csharp
// Shape only — check the current Azure.Messaging.EventHubs docs
const int EveryN = 5_000;                              // illustrative
var everyT = TimeSpan.FromSeconds(10);                 // illustrative
var state = new ConcurrentDictionary<string, (int N, DateTime At)>();

processor.ProcessEventAsync += async args =>
{
    var p = args.Partition.PartitionId;
    var (n, at) = state.GetOrAdd(p, _ => (0, DateTime.UtcNow));
    if (args.HasEvent)
    {
        await ledger.ApplyOnceAsync(args.Data, args.CancellationToken); // inbox + ledger, one tx
        n++;
    }
    if (n > 0 && (n >= EveryN || DateTime.UtcNow - at >= everyT))
    {
        await args.UpdateCheckpointAsync(args.CancellationToken); // last processed event
        (n, at) = (0, DateTime.UtcNow);
    }
    state[p] = (n, at);
};
```

**3. Key trade-offs**

| Cadence | Checkpoint writes | Replay per moved partition | Choose when |
| --- | --- | --- | --- |
| Every event | 15,000 a second | About zero | Never at this rate. If you need per-message settlement, use a Service Bus queue, as Learn suggests |
| 5,000 events or 10 s | About 3 a second | About 5,000 or fewer | Default for idempotent consumers |
| Every 10 minutes | Negligible | About 280,000 | Only for cheap, pure recomputation |

- The inbox costs one extra write per event, whatever the cadence. It is what makes any cadence safe.

#### Follow-up question and quick answer

> **Follow-up:** Could you store the checkpoint in the ledger database instead of Blob Storage?
>
> **Quick answer:** Yes. A custom processor built on `PluggableCheckpointStoreEventProcessor<TPartition>` can write the sequence number in the same SQL transaction as the ledger rows, which gives effectively-once results for that consumer. You then own a checkpoint store that must also handle partition ownership, so treat the API as shape only. Keep the inbox for producer duplicates.

> 🔗 **Go deeper:** [4. The Event Hubs-native way: EventProcessorClient with Blob checkpoints](#messaging-kafka/h-4-the-event-hubs-native-way-eventprocessorclient-with-blob-checkpoints) · [Rebalancing — when the team changes](#messaging-kafka/h-rebalancing-when-the-team-changes) · [Idempotency: making repeats harmless](#messaging-delivery/h-idempotency-making-repeats-harmless)

### Q282. Recreated checkpoint container silently skips six hours

> **Scenario.** A pipeline redeploy recreates a ride-hailing firm's checkpoint storage container. The Event Hubs consumers restart, report healthy and show zero lag, yet six hours of trip events never reach billing. Which default bit them, and how do you protect checkpoints and starting positions in future?

#### Architectural answer

**1. Root cause / core challenge**

The checkpoint container is the consumer group's only memory of where each partition got to. When the redeploy recreated it, every partition came up with **no checkpoint**. The processor then quietly used its **default starting position**, the value it uses "when no checkpoint can be found". It raised no error.

That default differs by client, and the right candidate says so:

- **Python** `EventHubConsumerClient`: `starting_position` defaults to `"@latest"`, meaning only new events.
- **Kafka clients** on the Event Hubs Kafka endpoint: `auto.offset.reset` defaults to `latest`.
- **.NET and Java** `EventProcessorClient`: default to **Earliest**.
- **Functions trigger:** `initialOffsetOptions/type` defaults to `fromStart`.

Earliest would have replayed the whole retention, causing duplicates rather than loss. A six-hour gap therefore means the billing consumer resolved to *latest*: through one of the first two clients, or because someone set `Latest` explicitly to avoid replay storms. Every event between the last real checkpoint and the restart was skipped. That window includes any backlog that built up while the consumers were stopped for the redeploy.

**Zero lag** is the trap. Lag is the last enqueued sequence number minus the checkpointed one. Starting at the head writes fresh checkpoints at the head, so the dashboard reports perfect health.

To prove it:

- Every checkpoint blob's creation time equals the deploy time.
- The first sequence number processed per partition equals the partition's last enqueued sequence number at restart.
- Hourly `IncomingMessages` on the event hub exceeds billed trips for exactly those six hours.
- The Activity log or Storage resource logs show the container delete and create.

**2. Production architectural fix**

1. **Recover while retention lasts.** Check the event hub's retention first. Learn gives a default of 1 hour, a maximum of 7 days on Standard and 90 days on Premium and Dedicated. If the six hours are still there, run a recovery processor in a **separate consumer group**. Start it at `EventPosition.FromEnqueuedTime(gapStart − margin)` and stop it at the restart point. Billing must be idempotent on trip ID ([Q217](#sa-m05/h-q217-inbox-table-for-a-scaled-out-points-consumer)), so the overlap is harmless. If retention has lapsed, recover from Capture or from the producers' outbox.
2. **Fail towards duplicates, never gaps.** Handle `PartitionInitializingAsync`. Take the starting position from an independent **watermark store**, and fall back to Earliest with a critical alert.
3. **Keep a watermark outside the checkpoint store.** Every minute, write each partition's last committed sequence number and enqueued time to a small table in a different store that no pipeline recreates.
4. **Take the checkpoint store out of the app pipeline.** Learn tells you to *disable* blob soft delete and versioning on a checkpoint store, so you can't lean on them. Instead:
   - Put the account in a long-lived infrastructure stack that application deploys never touch.
   - Give the pipeline identity no data-plane role on it.
   - Add a `CanNotDelete` lock. Learn is precise about its limits: locks block control-plane deletes, including an ARM container delete, but not data-plane deletes of containers or blobs.
5. **Detect it next time.** Log and page on "partition initialised without checkpoint". Alert when a checkpoint jumps forward by more than rate × interval. Reconcile hourly event counts against billed trips.

```csharp
// Shape only — check the current Azure.Messaging.EventHubs docs
processor.PartitionInitializingAsync += async args =>
{
    // DefaultStartingPosition applies only when no checkpoint exists
    var wm = await watermarks.GetAsync(args.PartitionId, args.CancellationToken);
    if (wm is null)
    {
        log.LogCritical("No checkpoint or watermark for partition {P}", args.PartitionId);
        args.DefaultStartingPosition = EventPosition.Earliest;   // duplicates, never gaps
        return;
    }
    args.DefaultStartingPosition =
        EventPosition.FromSequenceNumber(wm.SequenceNumber, isInclusive: false);
};
```

**3. Key trade-offs**

- **Earliest as the fallback** can replay up to the full retention: hours of load and a billing backlog. Choose it only if idempotency is proven, and cap the damage with the watermark.
- **Latest** suits telemetry where stale data is worthless, such as live driver positions. It is never right for money.
- **A watermark store** adds a write a minute and one more dependency, but it is the only record that survives a checkpoint-store wipe.
- **Longer retention** gives a bigger recovery window. On Standard it is capped at 7 days, and Premium costs more.

#### Follow-up question and quick answer

> **Follow-up:** Why not just turn on soft delete for the checkpoint container?
>
> **Quick answer:** Learn's checkpoint-store guidance says to keep blob soft delete and versioning disabled, because the processor rewrites those blobs constantly. Protect the store by ownership and access instead: a separate stack, no pipeline data-plane rights and a lock. Then make the consumer survive a wipe anyway with watermarks and a safe default.

> 🔗 **Go deeper:** [Replay — moving the bookmark](#messaging-kafka/h-replay-moving-the-bookmark) · [9. Monitoring lag the way that actually helps](#messaging-kafka/h-9-monitoring-lag-the-way-that-actually-helps) · [Resource locks and their traps](#az-governance-policy/h-resource-locks-and-their-traps)

### Q283. Checkpoint ahead of parallel purchase credits

> **Scenario.** To hit its throughput target, a mobile-game studio's Event Hubs processor hands each batch to parallel tasks and checkpoints the newest event as soon as the batch is dispatched. After a pod crash, about 0.5% of purchases are never credited. What is the bug, and how do you checkpoint safely with in-partition parallelism?

#### Architectural answer

**1. Root cause / core challenge**

A checkpoint is a promise: **everything up to and including this event is done**. On restart, the processor resumes after it. Learn describes a checkpoint as marking "the last successfully processed event".

The processor checkpointed at *dispatch* time, not *completion* time. Events still running in tasks were therefore behind the checkpoint but not yet credited. When the pod died, those tasks died with it. The new owner resumed after the checkpoint and never saw them again.

The 0.5% is simply the share of purchases in flight at the moment of the crash. It grows with batch size, concurrency and the latency of the crediting call.

There is a second, quieter bug. Unordered parallelism inside a partition breaks per-player ordering, so a refund can be applied before the purchase it reverses.

To prove it:

- Take the lost purchases' sequence numbers. They all fall between the last fully completed event and the checkpoint written just before the crash.
- Their traces show "dispatched" with no "credited".

```mermaid
sequenceDiagram
  participant P as Processor
  participant T as Parallel tasks
  participant C as Checkpoint store
  P->>T: Dispatch events 1001 to 1500
  P->>C: Checkpoint 1500 at dispatch
  T-->>P: 1001 to 1420 credited
  Note over T: Pod crashes, 1421 to 1500 in flight
  P->>P: New owner resumes after 1500
  Note over P: 1421 to 1500 never credited
```

**2. Production architectural fix**

1. **Repair the damage.** Run a recovery reader in a separate consumer group from an enqueued time before each crash. Credit idempotently on purchase ID, so already-credited purchases are skipped ([Q215](#sa-m05/h-q215-idempotency-keys-for-a-timed-out-debit), [Q217](#sa-m05/h-q217-inbox-table-for-a-scaled-out-points-consumer)). Reconcile against the store's purchase receipts.
2. **Checkpoint after completion: the batch barrier.** Process the batch, await *every* task, then checkpoint the last event of the batch. This is the simplest correct fix.
3. **Parallelise across keys, not within them.** Group the batch by player ID (the partition key) and run groups in parallel with a bounded degree. Process events in order within each group.
4. **If the barrier wastes too much throughput, use a completion watermark.** Track in-flight sequence numbers per partition and checkpoint the **highest contiguous completed** sequence number. One slow event then holds the checkpoint back but doesn't block the next batch from starting.
5. **Never let a failure count as done.** After bounded retries, park the event in a dead-letter stream, such as a separate event hub or a Service Bus queue. Mark it complete only once it is parked. A stuck watermark is the signal to alert on.
6. **Add guardrails.**
   - A chaos test that kills a pod mid-batch, followed by a count reconciliation.
   - An alert on checkpoint age.
   - A code-review rule: no checkpoint call before an await on the work it covers.

```csharp
// Shape only — check the current Azure.Messaging.EventHubs docs
protected override async Task OnProcessingEventBatchAsync(
    IEnumerable<EventData> events, EventProcessorPartition partition, CancellationToken ct)
{
    var batch = events.ToList();
    if (batch.Count == 0) return;

    await Parallel.ForEachAsync(
        batch.GroupBy(e => e.PartitionKey),                 // one group per player
        new ParallelOptions { MaxDegreeOfParallelism = 16, CancellationToken = ct },
        async (player, token) =>
        {
            foreach (var e in player)                       // in order per player
                await credits.ApplyOnceAsync(e, token);     // idempotent on purchase ID
        });

    // Only now is every event in the batch complete
    await UpdateCheckpointAsync(partition.PartitionId,
        CheckpointPosition.FromEvent(batch[^1]), ct);
}
```

**3. Key trade-offs**

| Approach | Throughput | Complexity | Risk |
| --- | --- | --- | --- |
| Batch barrier | The slowest event in a batch stalls the next batch | Low | Lowest |
| Contiguous watermark | Pipelines across batches | Medium: per-partition tracker | Bugs in the tracker lose data quietly, so test it hard |
| More partitions instead | Linear, with no in-partition parallelism | A new event hub or a Premium partition increase | Changes the key mapping |

- Per-key ordering caps parallelism when one whale player dominates a batch.
- Idempotent crediting is needed in every option. It turns crash replays into no-ops.

#### Follow-up question and quick answer

> **Follow-up:** The barrier version is 30% slower at the evening peak. What do you change first?
>
> **Quick answer:** Measure where the batch waits. Usually it is one slow credit call holding the barrier. Raise the batch size so the tail is amortised, cap per-call timeouts and park the slow ones. Move to a contiguous watermark only if that still misses the target, because it trades simplicity for throughput.

> 🔗 **Go deeper:** [Consumers, consumer groups and offsets](#messaging-kafka/h-consumers-consumer-groups-and-offsets) · [The wedged partition: skip, park or stop the line?](#messaging-failures/h-the-wedged-partition-skip-park-or-stop-the-line) · [2. The idempotent consumer with an EF Core inbox](#messaging-delivery/h-2-the-idempotent-consumer-with-an-ef-core-inbox)

### Q284. Small Capture files and Spark listing overhead

> **Scenario.** Event Hubs Capture writes a water utility's smart-meter stream to Data Lake Storage as hundreds of thousands of small Avro files a day, and the Spark jobs reading them spend most of their time listing files. Do you tune Capture's windows, compact downstream, or replace Capture with a streaming job, and why?

#### Architectural answer

**1. Root cause / core challenge**

Capture is per-partition and window-driven. Learn says each partition "captures data independently and writes a completed block blob" whenever the **time or size window** fires, whichever comes first. The portal settings are:

- a time window of 1–15 minutes (default 5);
- a size window of 10–500 MB (default 300).

Learn also says Event Hubs writes **empty files** when no data arrives, unless you turn that off.

Smart meters send small readings, so the time window always fires first. The file count is **partitions × windows a day × event hubs**. With 4 hubs × 32 partitions at a 1-minute window (illustrative), that is 4 × 32 × 1,440 = 184,320 files a day, many of them a few kilobytes and some empty.

Spark pays for every file:

- listing a deep `{Year}/{Month}/{Day}/{Hour}/{Minute}/{Second}` tree;
- opening each file and reading its Avro header;
- scheduling about one task per tiny file.

The cluster spends its time on metadata, not data.

To prove it:

- A Storage inventory report or a blob count per day shows the file count and the share of zero-event files.
- The Spark UI shows long gaps before the first stage, with file listing dominating.
- The task count is close to the file count.

**2. Production architectural fix**

1. **Tune Capture today (cheap, immediate).** Widen the time window to the latency the batch consumers really need, up to 15 minutes, and stop emitting empty files. 15-minute windows cut files 15×, to 12,288 a day in the example.

```bash
# Values from the az eventhubs eventhub update reference
az eventhubs eventhub update -g rg-meters --namespace-name ehns-meters -n meter-readings \
  --enable-capture true --capture-interval 900 \
  --capture-size-limit 524288000 --skip-empty-archives true
```

2. **Compact downstream into Delta (the durable fix).** Treat the Capture folders as a raw, immutable landing zone that analytics never reads directly.
   - Ingest them incrementally into a bronze Delta table with Auto Loader. It records which files it has ingested in its checkpoint, so it doesn't re-read old ones. Check the current docs for its file-discovery modes.
   - Enable optimized writes and auto compaction, or use predictive optimization on Unity Catalog managed tables. Learn says these together reduce small files, and that `OPTIMIZE` still pays off on large tables.
   - Spark jobs read Delta only.
3. **Replace Capture with a streaming job only when it earns its keep.** Options Learn documents:
   - Spark Structured Streaming reading the Event Hubs **Kafka endpoint** and writing Delta directly, with `availableNow` for incremental batches;
   - the Stream Analytics no-code editor writing **Parquet** to Data Lake Storage.
   Choose this when you need sub-window latency, per-event transforms or schema enforcement at ingest.
4. **Lifecycle the raw zone.** Move old Capture folders to cooler tiers once bronze is verified.
5. **Add guardrails.** Alert on files per day per hub and on average file size. Make a config test fail if the capture interval drops below the agreed value.

**My recommendation for this utility:** do steps 1 and 2. Capture is included at no extra charge on Premium and Dedicated, is charged per throughput unit on Standard, and doesn't consume egress quota. That makes it a cheap, independent archive. Compaction fixes the reader without touching ingestion.

**3. Key trade-offs**

| Option | Gains | Costs | Choose when |
| --- | --- | --- | --- |
| Wider windows | 15× fewer files, zero code | Up to 15 minutes' latency to the lake; still small files at low rates | Always, as step one |
| Compact to Delta | Few large files, ACID tables and data skipping | A continuous or scheduled job, and two copies of the data | Analytics reads the data repeatedly |
| Streaming job instead of Capture | Lowest latency, transforms at ingest | You own the offsets, upgrades and compute, and it uses egress quota | Real-time needs outweigh simplicity |

#### Follow-up question and quick answer

> **Follow-up:** Why not just point Spark at the Capture folders with a wildcard and a bigger cluster?
>
> **Quick answer:** More executors don't fix driver-side listing or per-file overhead, so you pay more for the same metadata work. And every job repeats it. Compact once into Delta and every reader benefits.

> 🔗 **Go deeper:** [4. Killer four: small files](#de-spark-internals/h-4-killer-four-small-files) · [OPTIMIZE: paying the small-file tax](#de-delta-streaming/h-optimize-paying-the-small-file-tax) · [Auto Loader: files in, exactly once](#de-delta-streaming/h-auto-loader-files-in-exactly-once)

### Q285. Capture hour folders mistaken for de-duplicated truth

> **Scenario.** A logistics data team treats Event Hubs Capture's hourly folders as the exact, de-duplicated record of each hour's parcel scans. Finance then finds 2% duplicates and scans from the previous evening inside the morning's folder. What did the team assume wrongly about Capture, and how should the downstream tables be built?

#### Architectural answer

**1. Root cause / core challenge**

Capture is a faithful copy of the **log**, not a curated record of **business facts**. The team made four wrong assumptions.

1. **"The folder is the scan time."** The default path is `{Namespace}/{EventHub}/{PartitionId}/{Year}/{Month}/{Day}/{Hour}/{Minute}/{Second}`. Learn says the blob name "reflects the time when the capture interval was encountered": a service-side window time, not when the parcel was scanned. Handheld scanners that buffer offline overnight publish at 07:00. Their events are enqueued, and so captured, in the morning folder.
2. **"Capture de-duplicates."** Event Hubs is at-least-once, and the Architecture Center lists the causes of duplicates:
   - producer retries after a lost acknowledgement;
   - consumer replays;
   - duplicate publishing upstream.
   Capture stores whatever is in the partition. Even the .NET buffered producer's `EnableIdempotentRetries` only makes duplicates "unlikely, but possible". The 2% is resent scans.
3. **"An hour folder is complete when the hour ends."** Each partition writes its own files on its own window. If storage is unavailable, Learn says Capture backfills later, so files can land in a folder after a job has already read it.
4. **"One folder, one file."** An hour holds one or more files per partition per window, including empty ones.

To prove it:

- Group captured records by `scanId`: about 2% of IDs have more than one row, with different `SequenceNumber`s, which means two separate publishes.
- Compare the device's scan timestamp in the body with `EnqueuedTimeUtc` in the Avro record. Overnight scans show a gap of many hours.

**2. Production architectural fix**

1. **Bronze: raw and append-only.** Ingest Capture files into a bronze Delta table. Keep the body plus `PartitionId`, `SequenceNumber`, `Offset`, `EnqueuedTimeUtc`, the source file and the ingestion time. Never edit it. It is the evidence when finance asks.
2. **Fix identity at the source.** The scanner app stamps a `scanId` (a UUID or device ID plus device sequence) and a `scannedAt` time when the scan happens, and keeps both across retries. A gateway-generated ID would make every retry look new.
3. **Silver: one row per business event.** `MERGE` on `scanId` (insert when not matched), or a streaming de-duplication bounded by a watermark. Keep the de-duplication horizon longer than the worst lateness: if scanners can be offline for 48 hours, keep at least that.
4. **Partition and report by event time.** Store silver by `scannedAt` date. Gold hourly tables aggregate by business hour, and late rows **restate** the affected hours rather than land in "today".
5. **Reconcile and publish completeness.**
   - Per partition, check that `SequenceNumber`s in bronze are contiguous, so missing files show up as gaps.
   - Compare hourly counts with the event hub's incoming message metric.
   - Give finance hourly figures with an "as of" time and a "closed" flag set once the lateness window has passed.

```mermaid
flowchart LR
  A["Scanners<br/>scanId and scannedAt"] --> B["Event Hubs"]
  B --> C["Capture to Data Lake<br/>folders by window time"]
  C --> D["Bronze Delta<br/>raw plus sequence and enqueued time"]
  D --> E["Silver Delta<br/>MERGE on scanId<br/>partitioned by scannedAt"]
  E --> F["Gold hourly by business hour<br/>restated for late scans"]
  D --> G["Reconciliation<br/>sequence gaps and counts"]
```

**3. Key trade-offs**

- **A longer de-duplication horizon** catches more duplicates, but costs state or `MERGE` scans. Size it from measured device offline times.
- **Restating gold hours** keeps figures right but changes yesterday's numbers. Finance needs the closed-hour flag and a change log.
- **Event-time partitioning** suits reporting. Enqueued-time partitioning suits operations, such as "what arrived in the last hour". Keep both columns, and partition the table by the one most queries filter on.
- **Choose differently** for pure operational telemetry, where approximate hourly counts are acceptable: skip silver `MERGE` and aggregate bronze directly.

#### Follow-up question and quick answer

> **Follow-up:** Could the team rename Capture folders to use scan time instead?
>
> **Quick answer:** No. The archive name format only rearranges the fixed tokens: Namespace, EventHub, PartitionId and the date parts, all of which are required. Those date parts are Capture's window time, not a field from the body. Event-time layout belongs in the silver table, where you control the key, the de-duplication and the lateness rules.

> 🔗 **Go deeper:** [4. POS events: Event Hubs to bronze, then a watermarked aggregate with restatement](#de-delta-streaming/h-4-pos-events-event-hubs-to-bronze-then-a-watermarked-aggregate-with-restatement) · [Silver: one clean version of each thing](#de-elt-medallion/h-silver-one-clean-version-of-each-thing) · [Deduplication](#messaging-delivery/h-deduplication)

### Q286. Replaying one consumer after a scoring bug

> **Scenario.** A bug in an insurer's fraud-scoring consumer mis-scored three days of claim events. Only that consumer must reprocess; four other consumers must not notice. Do you reset its checkpoints, start a new consumer group or replay from Capture, and what limits do retention and egress put on each option?

#### Architectural answer

**1. Root cause / core challenge**

Replay in Event Hubs is a **reader-side** act. Each consumer group keeps its own position: AMQP processors in their own checkpoint container, Kafka clients as offsets that Event Hubs stores per `group.id`. Moving one group's position can't touch the other four, as long as the fraud scorer really has its own group ([Q280](#sa-m06/h-q280-two-teams-splitting-partitions-on-the-default-consumer-group)).

The real constraints sit elsewhere:

- **Retention decides whether the three days still exist.** Learn gives a 1-hour default, and maximums of 1 day on Basic, 7 days on Standard and 90 days on Premium and Dedicated. Events become unavailable exactly when retention expires. A hub left at the default has already lost the data.
- **Egress is shared.** On Standard, a replay reads as fast as the broker allows and takes TU egress from the four live groups ([Q279](#sa-m06/h-q279-backfill-reader-drains-shared-standard-egress)). That is how "must not notice" usually fails.
- **Re-scoring has side effects.** Scores feed claim decisions. A replay that appends new score events, or re-triggers referrals, is visible downstream even if the hub isn't.

To prove which options are open, read the hub's `retentionTimeInHours`, check whether Capture was on before the bug shipped, and chart `OutgoingBytes` against the TU cap to see the egress headroom.

**2. Production architectural fix**

1. **Freeze the clock.** Learn says retention changes apply to existing events. If the hub is below its tier maximum, raise retention now so the oldest of the three days doesn't age out while you decide.
2. **Ship the fix first.** The live consumer must score correctly before any replay, or the gap grows.
3. **Prefer a separate replay group, bounded at both ends.** Create `cg-fraud-replay` and start each partition at `EventPosition.FromEnqueuedTime(bugStart − margin)`. Stop each partition at the sequence number the live group had reached when the fix deployed. The live group keeps scoring new claims on time. On Standard, check the limit of 20 consumer groups per hub. Kafka groups are separate and auto-created, with their own limit of 1,000 per namespace.
4. **Reset in place only if a stall is acceptable.** Stopping the live processor and rewinding its checkpoints (or, for Kafka, altering the group's offsets through the consumer-group APIs, which Learn says Event Hubs supports) delays every new claim's score until three days have been reprocessed. That is rarely acceptable for fraud.
5. **Use Capture when the hub can't serve it.** If retention is shorter than three days, or Standard egress has no headroom, replay from the Capture Avro files. Learn says Capture bypasses the TU egress quota, and reading the lake costs no Event Hubs egress. Capture only holds events from after it was enabled, and its files can contain duplicates, so de-duplicate on the claim event ID first ([Q285](#sa-m06/h-q285-capture-hour-folders-mistaken-for-de-duplicated-truth)).
6. **Throttle the replay, not the live groups.** On Standard, rate-limit the replay client and raise TUs temporarily. On Premium, put the replay identity in an application group with an `OutgoingBytes` cap.
7. **Make the write side idempotent and versioned.** Upsert one score per claim event ID with a `modelVersion`, and emit a correction only when the decision actually changes. An inbox keyed on event ID makes overlaps harmless ([Q217](#sa-m05/h-q217-inbox-table-for-a-scaled-out-points-consumer)).

```csharp
// Shape only — check the current Azure.Messaging.EventHubs docs
replay.PartitionInitializingAsync += args =>
{
    args.DefaultStartingPosition = EventPosition.FromEnqueuedTime(bugStart - TimeSpan.FromMinutes(10));
    return Task.CompletedTask;
};
replay.ProcessEventAsync += async args =>
{
    if (!args.HasEvent) return;
    var stopAt = stopSeq[args.Partition.PartitionId];          // live group's position at fix time
    if (args.Data.SequenceNumber > stopAt) return;             // live group owns the rest
    await scores.UpsertAsync(args.Data, modelVersion, args.CancellationToken); // keyed on claim event ID
};
```

**3. Key trade-offs**

| Option | Live impact | Limit |
| --- | --- | --- |
| Reset checkpoints | Fraud scoring stalls for the catch-up | Retention only |
| New replay group | None on scoring, egress shared on Standard | Retention, group quota |
| Capture replay | None on the hub | Only data since Capture was enabled; needs de-duplication |

- Choose differently when the scorer is stateless and the backlog small: an in-place reset at a quiet hour is the simplest path.

#### Follow-up question and quick answer

> **Follow-up:** Claims handlers already acted on some wrong scores. Does the replay fix that?
>
> **Quick answer:** No. Replay fixes the record, not decisions taken from it. Emit a correction event only where the decision band changed, and route those claims to a human review queue. Don't silently overwrite history the audit trail depends on.

> 🔗 **Go deeper:** [Replay — moving the bookmark](#messaging-kafka/h-replay-moving-the-bookmark) · [7. The replay: rebuilding the recommendations model in 20 minutes](#messaging-kafka/h-7-the-replay-rebuilding-the-recommendations-model-in-20-minutes) · [Idempotency: making repeats harmless](#messaging-delivery/h-idempotency-making-repeats-harmless)

### Q287. Synchronous or asynchronous geo-replication for authorisations

> **Scenario.** A card-acquiring firm moves its authorisation-event stream to Event Hubs Premium with geo-replication. Risk wants zero data loss; product wants publish p99 under 20 ms. Do you choose synchronous or asynchronous replication, and how do you explain the RPO, the latency cost and the failover runbook to both sides?

#### Architectural answer

**1. Root cause / core challenge**

The two requests pull in opposite directions. Learn describes the modes plainly:

- **Synchronous:** the secondary commits and confirms before the primary commits. RPO is 0, but latency is longer because of the distributed commit, and **availability depends on both regions**. If the secondary lags or is unavailable, the primary stops acknowledging and throttles publishers.
- **Asynchronous:** the primary commits and acknowledges, then replicates. Latency is minimally affected, but RPO is greater than 0, and data loss or duplication can occur on promotion. You set a maximum replication lag (in minutes in the portal). If the lag passes it, the primary throttles.

So synchronous adds at least one inter-region round trip to every publish. Whether p99 stays under 20 ms depends on the region pair, payload and load. No one should promise that number before measuring it.

The hidden second-order effect is **availability**. Under synchronous mode, a secondary-region problem stops the authorisation stream in the healthy primary. If the authorisation path publishes inline, Risk's "zero loss" setting becomes an outage of card authorisations.

Geo-replication is Premium and Dedicated only, needs the same tier in both regions, and doubles the PUs plus a per-GB replication charge.

**2. Production architectural fix**

1. **Measure before choosing.** Load-test publish latency in both modes on the candidate pair. Learn advises same-continent secondaries for availability use. Give product the measured p50, p99 and p99.9 for each mode.
2. **Take the stream off the authorisation critical path.** The authorisation service writes its decision to its own database and an outbox in one transaction ([Q211](#sa-m05/h-q211-dual-writes-that-lose-and-invent-orders)). A relay publishes to Event Hubs. Publish latency and throttling then affect the stream's freshness, not card approvals.
3. **Then choose by what "zero loss" must cover.**
   - If regulators require the *stream* itself to be RPO 0, use synchronous, accept the measured latency and accept that a secondary fault throttles publishing until you remove that secondary.
   - Otherwise use asynchronous with a small maximum lag. The outbox is the system of record. After a forced promotion, the relay re-publishes from the last replicated point minus a margin, and consumers de-duplicate on authorisation ID. The business loses nothing, though the stream may briefly have gaps then duplicates.
4. **Cover zones separately.** Premium supports availability zones within the region, so a zone failure needs no geo-promotion.
5. **Write the runbook from Learn's mechanics.**
   - Promotion is always customer-initiated. **Planned** promotion waits for both regions to catch up, and the new primary rejects events until it completes. **Forced** promotion doesn't wait and can lose up to the configured lag.
   - The namespace hostname moves, so clients don't change. Learn says promotion typically completes in under two minutes, with transient errors.
   - Kafka offsets are replicated. AMQP checkpoints live in your Blob store, which must be reachable from the secondary region.
   - After a forced promotion, consume from the last committed offset and expect duplicates.
   - Decide in advance who presses the button and after how long: Learn's example is connectivity lost for 15 to 20 minutes.
6. **Monitor the promise.** Alert on replication lag well below the configured maximum. This query is from Learn:

```kusto
AzureDiagnostics
| where TimeGenerated > ago(1h)
| where Category == "ApplicationMetricsLogs"
| where ActivityName_s == "ReplicationLag"   // count_d = lag in seconds
```

**3. Key trade-offs**

| | Synchronous | Asynchronous plus outbox |
| --- | --- | --- |
| Stream RPO | 0 | Up to max lag; business RPO 0 through the outbox |
| Publish latency | Adds an inter-region commit | Minimally affected |
| Secondary fault | Primary throttles | No immediate effect |
| Complexity | Low | Relay re-publish and consumer de-duplication |

- Tell Risk where the zero-loss guarantee lives. Tell product that the 20 ms target is a test result, not a setting.

#### Follow-up question and quick answer

> **Follow-up:** The secondary region degrades for an hour under synchronous mode. What happens, and what do you do?
>
> **Quick answer:** The primary stops acknowledging and throttles publishers, so the stream stalls even though the primary is healthy. Learn's remedy is to remove the afflicted secondary, which drops the namespace to no geo-replication until you add one back. With the outbox in place, authorisations keep flowing and the relay drains the backlog.

> 🔗 **Go deeper:** [Disaster recovery: know what actually gets copied](#messaging-operations/h-disaster-recovery-know-what-actually-gets-copied) · [8. The major-outage runbook: outbox-only mode](#messaging-operations/h-8-the-major-outage-runbook-outbox-only-mode) · [RPO and RTO: the two numbers that design everything](#sd-multi-region/h-rpo-and-rto-the-two-numbers-that-design-everything)

## Apache Kafka on Azure (Q288–Q294)

### Q288. Lz4 producers on the Standard Kafka endpoint

> **Scenario.** A retailer cuts 300 Kafka producers over from self-managed brokers to the Event Hubs Kafka endpoint on the Standard tier. Network egress costs triple, and producers configured for lz4 start logging errors. What did the migration assessment miss about compression, and what are your options now?

#### Architectural answer

**1. Root cause / core challenge**

The assessment checked protocol compatibility, not feature parity. Learn is explicit on two points:

- Kafka compression on Event Hubs is **supported only in the Premium and Dedicated tiers**.
- Even there, Event Hubs supports **only `gzip`**. Any other codec makes clients see a message-format version error, such as "The message format version on the broker does not support the request."

So the lz4 producers fail on two counts: wrong codec and wrong tier. The teams that "fixed" their errors by setting `compression.type=none` now send every batch uncompressed.

That explains the bill. On the old cluster, lz4 batches stayed compressed from producer to broker to consumer. Text payloads such as JSON often compress around 3:1 (illustrative). Now every byte travels raw:

- Consumers outside the hub's region, or on premises, pull roughly three times the bytes. Inter-region and internet egress are billed per GB.
- Standard TUs are counted on the bytes that arrive: 1 MB/s ingress and 2 MB/s egress per TU. TU usage rises in step.

To prove it:

- Inventory `compression.type` across the 300 producer configs.
- Compare `IncomingBytes` per event on the hub with the old cluster's bytes-in per message.
- Match the error logs to the lz4 producers.
- Split the bandwidth bill by destination.

**2. Production architectural fix**

1. **Stop the errors.** Set lz4 producers to `none` as a deliberate, temporary state, and size TUs for the uncompressed rate. Turn on auto-inflate with a ceiling.
2. **Cut egress where it's billed.** Move heavy consumers into the hub's region. Use Private Endpoints and in-region compute, so the raw bytes never cross a billed boundary.
3. **Pick a durable option.**
   - **Premium with gzip.** This is supported end to end for Kafka clients. Learn notes that AMQP consumers can read compressed Kafka traffic as decompressed messages. gzip costs more CPU than lz4, and Premium costs more than Standard, so compare it with the egress saved.
   - **Compress the payload in the application.** Learn calls this a valid workaround: the body is a byte array, so the service doesn't care. Mark it with a header such as `content-encoding: br`. Every consumer, Capture-file reader and Stream Analytics job must then decompress. Per-message compression also compresses less well than batch compression for small events.
   - **Leave Event Hubs** for a Kafka you run on AKS, if many producers depend on other Kafka-only features too.
4. **Add guardrails.** Producer configs go through a shared library that rejects codecs the target tier doesn't support. The migration checklist includes Learn's feature notes: compression, Kafka Streams and transactions are all tier-gated and partly preview.

```csharp
// Shape only: application-level compression on Standard
using var ms = new MemoryStream();
using (var gz = new BrotliStream(ms, CompressionLevel.Fastest, leaveOpen: true))
    await gz.WriteAsync(jsonBytes);
await producer.ProduceAsync(topic, new Message<string, byte[]>
{
    Key = orderId,
    Value = ms.ToArray(),
    Headers = new Headers { { "content-encoding", "br"u8.ToArray() } }
});
```

**3. Key trade-offs**

| Option | Cost | Risk |
| --- | --- | --- |
| No compression on Standard | More TUs, more egress | Lowest change |
| Premium plus gzip | Higher fixed price, more CPU | Supported path |
| Application compression | Code in every consumer | Breaks tools that read bodies |

- Choose differently if most consumers are already in-region. Then the egress cost was misattributed, and only TU sizing matters.

#### Follow-up question and quick answer

> **Follow-up:** Why not keep lz4 on the producers and let Event Hubs recompress, as `compression.type=producer` lets a Kafka broker do?
>
> **Quick answer:** Event Hubs isn't a Kafka broker and has no such setting. Learn documents only `none` and `gzip` for producer compression, and only on Premium and Dedicated. Anything else must happen inside the payload, under your control.

> 🔗 **Go deeper:** [Producers: keys, idempotence, batching and compression](#messaging-kafka/h-producers-keys-idempotence-batching-and-compression) · [Event Hubs — Kafka-shaped, Azure-managed](#messaging-kafka/h-event-hubs-kafka-shaped-azure-managed) · [The honest cost method](#messaging-choosing/h-the-honest-cost-method)

### Q289. Kafka Streams windows on append time

> **Scenario.** A fraud team ports a Kafka Streams application with 5-minute windowed joins to Event Hubs Premium. It runs without errors, but windows now pair events that happened minutes apart in real life and fraud alerts drop by 30%. Which configuration difference explains it, and what about the feature's support status should worry you?

#### Architectural answer

**1. Root cause / core challenge**

The windows are now built on the **wrong clock**.

Kafka Streams' default timestamp extractor reads the timestamp embedded in each record. The Kafka docs say that what this means depends on the topic's timestamp type:

- `CreateTime` gives **event-time** semantics.
- `LogAppendTime` gives **ingestion-time** semantics.

The old cluster's topics almost certainly used Apache Kafka's default, `CreateTime`. Learn's Kafka Streams page says Event Hubs sets `messageTimestampType` to **`AppendTime` by default**, and that it **should be set to `CreateTime`** for Kafka Streams. That is an ARM property on each event hub, so the port didn't change it.

The result follows directly. A card swipe and a login from another country, seconds apart in real life, reach the hub at different times when one source batches or retries. Stamped with arrival time, they fall into different 5-minute windows and the join misses them. Events minutes apart that arrive together get paired instead. Nothing errors, because every record has a valid timestamp. It's just the wrong one, so alerts fall silently.

To prove it:

- Compare each record's Kafka timestamp with the event time in its payload. Under `AppendTime` the difference equals the ingestion delay, and it is large for the batching sources.
- Read the event hub's `messageTimestampType` through ARM.
- Replay a known fraud pair through a test hub set to `CreateTime` and watch the join fire.

**2. Production architectural fix**

1. **Set `CreateTime` on every topic the topology reads.** Set it in Bicep or ARM on the source hubs. Also check the internal repartition and changelog topics that Streams creates: verify their timestamp type with `describeConfigs` rather than assume it.
2. **Make producers stamp event time.** `CreateTime` is the producer's record timestamp. Batching producers must set it explicitly to the event's occurrence time, not leave it as send time.
3. **Don't depend on broker metadata for business time.** Configure a custom `TimestampExtractor` (`default.timestamp.extractor`) that reads the payload's event time. This survives any future broker default.
4. **Size the grace period from measured lateness.** Records arriving after the window's grace period are discarded. Set grace from the p99.9 ingestion delay, and count dropped late records as a metric.
5. **Reprocess the gap.** Replay the affected period through a fixed application with a new `application.id`, inside retention.

```java
// Shape only — check the current Kafka Streams docs
public class PayloadTime implements TimestampExtractor {
  public long extract(ConsumerRecord<Object,Object> r, long partitionTime) {
    var ts = ((CardEvent) r.value()).occurredAtEpochMs();
    return ts > 0 ? ts : partitionTime;   // fall back, don't fail
  }
}
props.put(StreamsConfig.DEFAULT_TIMESTAMP_EXTRACTOR_CLASS_CONFIG, PayloadTime.class);
```

**3. Key trade-offs**

The bigger trade-off is the support status. Learn says Kafka Streams on Event Hubs is in **public preview, on Premium and Dedicated only**, and Kafka transactions, which `exactly_once_v2` relies on, are also preview. Learn also lists differences:

- Streams apps need manage, read and write rights on the **whole namespace** to create internal topics.
- Those topics count against namespace quotas.
- `min.compaction.lag.ms` is capped at two days.
- Infinite-retention topics are truncated at 250 GB per partition.
- The delete-records API isn't implemented.

A fraud control on a preview feature needs a risk decision.

| Option | When |
| --- | --- |
| Stay on Streams, preview risk accepted in writing | Short term, with event-time fixes and alert-rate monitoring |
| Azure Stream Analytics or Flink against Event Hubs | GA path with event-time windows |
| Self-managed Kafka for this workload | If Streams semantics must be exact |

#### Follow-up question and quick answer

> **Follow-up:** How would you have caught this before go-live?
>
> **Quick answer:** Run a shadow comparison: the same input through the old and new platforms, diffing joined pairs and alert counts per hour. Add a monitor on the gap between record timestamp and payload event time. A 30% alert drop is a release blocker, not a tuning item.

> 🔗 **Go deeper:** [Event Hubs — Kafka-shaped, Azure-managed](#messaging-kafka/h-event-hubs-kafka-shaped-azure-managed) · [Q30. What is a watermark in Structured Streaming, and how do you handle late-arriving events?](#de-interview-tier2/h-q30-what-is-a-watermark-in-structured-streaming-and-how-do-you-handle-late-arriving-events) · [Transactions — exactly-once, but only inside Kafka](#messaging-kafka/h-transactions-exactly-once-but-only-inside-kafka)

### Q290. Rack-unaware replicas in a zone outage

> **Scenario.** A media group self-hosts Kafka on AKS across three availability zones with replication factor 3 and three brokers per zone. During a zone outage, 40% of partitions go offline and producers to them stall. What is the root cause, and which broker and topic settings would have prevented it?

#### Architectural answer

**1. Root cause / core challenge**

Replication factor 3 protects against **broker** loss, not **zone** loss, unless Kafka knows where brokers are. That knowledge is `broker.rack`, which defaults to null. Without it, replica assignment spreads replicas across brokers and ignores zones. With nine brokers, many partitions get two or three replicas in one zone.

When that zone failed:

- **All three replicas in the zone:** no replica survived, so the partition went **offline**. `unclean.leader.election.enable` defaults to false, and there was no replica to elect anyway.
- **Two replicas in the zone:** a leader survived, but the ISR shrank to one. With `acks=all` and `min.insync.replicas=2`, the Kafka docs say the producer gets `NotEnoughReplicas`. It retries until `delivery.timeout.ms`, which is the stall.

Together those make the 40%.

A second trap: the Kafka docs say the rack constraint is honoured when a topic is created, modified or reassigned. Setting `broker.rack` later doesn't move existing replicas.

Also check the KRaft controller quorum. If two of three controllers ran in the failed zone, the quorum was lost too.

To prove it:

- Map broker IDs to zones from the nodes' `topology.kubernetes.io/zone` labels.
- Run `kafka-topics.sh --describe --unavailable-partitions` and `--under-min-isr-partitions`.
- Count replicas per zone for each partition.

```mermaid
flowchart LR
  subgraph za["Zone 1 - failed"]
    b0["Broker 0"]
    b1["Broker 1"]
    b2["Broker 2"]
  end
  subgraph zb["Zone 2"]
    b3["Broker 3"]
  end
  subgraph zc["Zone 3"]
    b6["Broker 6"]
  end
  pA["Partition A<br/>replicas 0, 1, 2"] --> b0
  pA --> b1
  pA --> b2
  pB["Partition B<br/>replicas 1, 2, 3"] --> b3
  pC["Rack-aware<br/>replicas 0, 3, 6"] --> b3
  pC --> b6
```

Partition A goes offline. Partition B keeps one in-sync replica and refuses `acks=all` writes. The rack-aware partition keeps two in-sync replicas and keeps writing.

**2. Production architectural fix**

1. **Mitigate.** Restore the zone or wait for it, and don't enable unclean election for business topics: it trades the stall for silent data loss. For a topic where losing data is acceptable, an operator can trigger an unclean election with `kafka-leader-election.sh` deliberately.
2. **Set rack awareness.** Derive `broker.rack` from the node's zone label. In Strimzi that is `spec.kafka.rack.topologyKey: topology.kubernetes.io/zone`, which also needs the broker ClusterRole to read node labels.
3. **Reassign every existing topic.** Generate a rack-aware plan and apply it with throttled reassignment, so each partition spans min(3 zones, RF 3) = 3 zones.
4. **Pin the defaults.** Use `default.replication.factor=3` and `min.insync.replicas=2` on the brokers (both default to 1), and `acks=all` with idempotence on producers. A two-of-three ISR then survives any single zone.
5. **Spread brokers and controllers.** Use topology spread constraints with `maxSkew: 1` on the zone key, and keep equal broker counts per zone: the Kafka docs warn that uneven racks get uneven replica load. Place one controller per zone, and watch node provisioning for zone drift ([Q74](#sa-m02/h-q74-nap-nodes-drifting-into-one-zone)).
6. **Mind the disks.** Learn notes AKS defaults PVCs to ZRS managed disks from Kubernetes 1.29. A zone-aligned LRS class pins a broker to its zone, which keeps `broker.rack` truthful.
7. **Add guardrails.** Alert on `UnderMinIsrPartitionCount` and offline partitions, add a CI check for replicas per zone, and run a quarterly zone-drain drill.

```yaml
# Shape only — check the current Strimzi docs
spec:
  kafka:
    rack:
      topologyKey: topology.kubernetes.io/zone
    config:
      default.replication.factor: 3
      min.insync.replicas: 2
      unclean.leader.election.enable: false
```

**3. Key trade-offs**

- **`min.insync.replicas=2`** stalls writes rather than losing them when two replicas are down. That's correct for durable data.
- **Cross-zone replication** adds latency to `acks=all` writes. Inter-zone transfer in Azure has been free since May 2024.
- **Reassignment** moves terabytes. Throttle it and run it off-peak.
- **Choose differently** for disposable telemetry: `acks=1` and unclean election favour availability over completeness.

#### Follow-up question and quick answer

> **Follow-up:** With rack awareness on, can consumers read from a replica in their own zone to save latency?
>
> **Quick answer:** Yes. Set `replica.selector.class` to the rack-aware selector on brokers and `client.rack` on consumers, so fetches go to the nearest in-sync follower. Inter-zone traffic is free on Azure, so the gain is latency and leader load, not cost.

> 🔗 **Go deeper:** [acks and min.insync.replicas — the durability contract](#messaging-kafka/h-acks-and-min-insync-replicas-the-durability-contract) · [Brokers, replicas, leaders, followers and the ISR](#messaging-kafka/h-brokers-replicas-leaders-followers-and-the-isr) · [8. Self-hosted on AKS with Strimzi: topics and brokers as code](#messaging-kafka/h-8-self-hosted-on-aks-with-strimzi-topics-and-brokers-as-code)

### Q291. Debezium re-snapshot after uncompacted Connect topics

> **Scenario.** A manufacturer streams ERP database changes with Debezium on Kafka Connect into the Event Hubs Kafka endpoint. Weeks later, a routine connector restart re-snapshots a 2 TB table and floods downstream consumers for 14 hours. Which internal topics were misconfigured, and how do you fix them without another snapshot?

#### Architectural answer

**1. Root cause / core challenge**

Kafka Connect in distributed mode keeps all its state in three internal topics: `config.storage.topic` (connector configs), `offset.storage.topic` (each source's position) and `status.storage.topic`. Learn's Kafka Connect guide says these topics "must use compaction". Connect creates them with compaction through AdminClient, but only if they don't exist yet. The usual failure, and the one to test for first, is that the topics were pre-created as ordinary event hubs (by IaC or in the portal), and an ordinary event hub uses the time-based *delete* cleanup policy. Retention is capped at 7 days on Standard and 90 days on Premium and Dedicated.

Compaction keeps the latest record per key for ever; delete drops everything past retention. Connect writes a new source offset only when the connector emits records, so a quiet stretch on the captured tables, with no heartbeat, let the last offset record age out. On restart, Connect found no offset for the connector. Debezium, on the default `snapshot.mode=initial`, treated it as a brand-new connector and re-read all 2 TB as `op: r` events.

A fourth topic is also exposed: Debezium's **schema history** topic. Debezium's install guide wants infinite retention and a single partition for it. Event Hubs can't give infinite retention on any tier.

To prove it:

- Run `az eventhubs eventhub show` on the three Connect topics. `retentionDescription.cleanupPolicy` reads `Delete`.
- Consume the offsets topic from the beginning. There's no record for the connector's key.
- The restart logs show Debezium finding no previous offset and then starting a snapshot.

```mermaid
flowchart LR
  A["Connector restart"] --> B{"Offset for this<br/>connector found?"}
  B -->|"yes"| C["Stream from<br/>stored LSN"]
  B -->|"no, aged out of<br/>delete-policy topic"| D["snapshot.mode initial:<br/>re-read 2 TB"]
  D --> E["14 hours of READ<br/>events downstream"]
```

**2. Production architectural fix**

1. **Stop the connector, don't delete it.** Use `PUT /connectors/{name}/stop` (Kafka 3.5 and later). Consumers that upsert on the primary key absorb the duplicates.
2. **Recreate the internal topics as compacted** in IaC, under new names, and point the workers at them. Learn's ARM sample sets `cleanupPolicy: compact` with a tombstone retention.
   - Prefer Premium. Standard allows only 10 event hubs per namespace, and Debezium creates a topic per table. Standard also caps a compacted hub at 1 GB per partition, against 250 GB on Premium.
3. **Find the resume position.** The last change event delivered downstream carries `source.commit_lsn` and `change_lsn`. Check that this LSN is still inside SQL Server's CDC retention, which defaults to 4,320 minutes (72 hours).
4. **Write the offset back, then resume.** Kafka 3.6 and later can alter a stopped connector's offsets through the REST API (KIP-875). Duplicates around the boundary are absorbed by the idempotent sink.

```bash
# Shape only: check the offset keys for your Debezium version
curl -X PATCH "$CONNECT/connectors/erp-cdc/offsets" \
  -H 'Content-Type: application/json' -d '{"offsets":[{
   "partition":{"server":"erp","database":"ERPDB"},
   "offset":{"commit_lsn":"0000a1b2:00003c4d:0005",
             "change_lsn":"0000a1b2:00003c4d:0003","event_serial_no":1}}]}'
curl -X PUT "$CONNECT/connectors/erp-cdc/resume"
```

5. **Move the schema history off Event Hubs.** Debezium ships `AzureBlobSchemaHistory`, which keeps the history in one blob. If the history is already lost, `snapshot.mode=recovery` rebuilds the schema without re-reading data. Debezium warns not to use it if DDL ran after the last offset.
6. **If the LSN has already left the CDC tables,** a re-read can't be avoided. Do it as an **incremental snapshot** with an `execute-snapshot` signal. It reads in chunks (1,024 rows by default) interleaved with streaming, so it doesn't block streaming the way the initial snapshot did.
7. **Add guardrails.**
   - A pre-start check that fails the deployment unless all three topics report `Compact`.
   - `heartbeat.interval.ms` so offsets advance even when tables are quiet.
   - A scheduled `GET /connectors/{name}/offsets` backed up to Blob.
   - An alert when Debezium reports a snapshot starting.

**3. Key trade-offs**

- **Restoring offsets by hand** avoids 14 hours of replay, but a wrong LSN silently skips changes. Reconcile row counts per table afterwards.
- **Premium for compaction headroom and topic count** costs more than Standard. For a CDC estate with dozens of tables, Standard's 10-hub limit decides the matter anyway.
- **Blob-based schema history** adds a storage dependency, but it is the only way to meet Debezium's infinite-retention rule on Event Hubs.
- **Choose differently** for a large, central CDC estate: real Kafka gives full topic control ([Q294](#sa-m06/h-q294-event-hubs-confluent-cloud-or-aks-for-400-mb-s)).

#### Follow-up question and quick answer

> **Follow-up:** Why not just set `snapshot.mode=no_data` so a lost offset can never trigger a snapshot again?
>
> **Quick answer:** With no offset, the connector would start streaming from the current LSN and silently skip every change made since the last real position. That trades a loud 14-hour flood for quiet data loss. Keep `initial`, protect the offsets, and make an unexpected snapshot page someone.

> 🔗 **Go deeper:** [Debezium into Event Hubs over the Kafka protocol](#de-oltp-ingestion/h-debezium-into-event-hubs-over-the-kafka-protocol) · [Retention, compaction and tiered storage](#messaging-kafka/h-retention-compaction-and-tiered-storage) · [Q282. Recreated checkpoint container silently skips six hours](#sa-m06/h-q282-recreated-checkpoint-container-silently-skips-six-hours)

### Q292. Shared Manage key lets one team delete a topic

> **Scenario.** Twelve teams at a travel group run Kafka clients against Event Hubs with one namespace-level SAS policy that includes Manage rights. One team's misconfigured AdminClient deletes a production topic during a deployment. How do you separate data-plane and topology rights, and what do you do about the deleted topic?

#### Architectural answer

**1. Root cause / core challenge**

Every client in the estate held an administrator's key. Learn defines **Manage** as the right to "manage the topology of the namespace, including creation and deletion of entities". It includes Send and Listen. A namespace-level policy also applies to every entity in the namespace, whatever the entity's own policies say. So any Kafka client that authenticated with that connection string over SASL PLAIN could delete any topic.

Learn's client-configuration page lists AdminClient topic management as unsupported, yet its Kafka Connect guide shows AdminClient creating topics, and this incident proves a Manage key can delete one. Read "unsupported" as "not designed for", not "blocked".

The second failure is identity: twelve teams share one key name, so no log can say which team did it.

To prove it:

- With diagnostic settings on, look for the entity deletion in the namespace's operational logs. Whether they carry the SAS policy name is not something to assume: check the schema in your workspace.
- Don't expect the Activity Log to show it. The deletion went to the namespace endpoint, not to Azure Resource Manager.

**2. Production architectural fix**

1. **Restore the topic from IaC.** Recreate it with the same name, **partition count**, retention and compaction settings. The partition count matters: key-to-partition mapping depends on it, so a different count breaks per-key ordering.
2. **Recover the data, because the hub won't come back.** Nothing on Learn documents restoring a deleted event hub, so treat its events, and the Kafka consumer offsets for it, as gone. Replay from, in order of preference:
   - **Capture files.** They live in your storage account, so they outlive the hub ([Q285](#sa-m06/h-q285-capture-hour-folders-mistaken-for-de-duplicated-truth) explains why they need de-duplication).
   - **The producers' source of truth**, through the outbox ([Q211](#sa-m05/h-q211-dual-writes-that-lose-and-invent-orders)).

   Then set each consumer's starting position deliberately: `auto.offset.reset=earliest` plus idempotent handlers, or latest plus a bounded backfill job. Don't count on geo-disaster recovery either. It replicates metadata, so expect the deletion to replicate too.
3. **Give each workload its own identity with data-plane roles only.** Switch Kafka clients to `SASL_SSL` with `OAUTHBEARER`, using workload identity on AKS or a managed identity elsewhere. Assign roles at **event hub** scope:
   - **Azure Event Hubs Data Sender** for producers.
   - **Azure Event Hubs Data Receiver** for consumers.

   Never give an app **Data Owner**. Its definition includes `Microsoft.EventHub/*` control-plane actions, which means it can delete hubs too.
4. **Make topology code-only.** Event hubs, partitions, retention and consumer groups live in Bicep or Terraform. They are deployed by the platform pipeline's identity alone, behind PR review and `what-if`.
5. **Retire SAS.** Teams that can't move to OAuth yet get per-hub Send-only or Listen-only rules (up to 12 per entity). Once everyone has moved:
   - Regenerate the shared key, then delete the rule. Learn notes that Kafka connections stay up when a SAS key is regenerated, so roll the clients too.
   - Set `disableLocalAuth: true`, and enforce it with the built-in Azure Policy "Azure Event Hub namespaces should have local authentication methods disabled" in Deny mode.

```bicep
// Shape only: one producer identity, one hub
resource ns 'Microsoft.EventHub/namespaces@2024-01-01' existing = { name: nsName }
resource hub 'Microsoft.EventHub/namespaces/eventhubs@2024-01-01' existing = {
  parent: ns
  name: 'bookings'
}
resource send 'Microsoft.Authorization/roleAssignments@2022-04-01' = {
  scope: hub
  name: guid(hub.id, producerPrincipalId, 'sender')
  properties: {
    roleDefinitionId: subscriptionResourceId('Microsoft.Authorization/roleDefinitions',
      '2b629674-e913-4c01-ae53-ef4638d8f975') // Azure Event Hubs Data Sender
    principalId: producerPrincipalId
    principalType: 'ServicePrincipal'
  }
}
```

6. **Add guardrails.**
   - A `CanNotDelete` lock on the namespace stops portal, CLI and `terraform destroy` deletes, and child event hubs inherit it. Learn says locks cover control-plane operations only, though, so don't count on one to stop a Kafka AdminClient call. Removing Manage from apps is the real control.
   - Alert on any entity-delete operation in the operational logs.

**3. Key trade-offs**

| Choice | Cost | When to choose differently |
|---|---|---|
| Entra ID per workload | 12 identity migrations, plus token refresh code in every client | A legacy client that can't do OAUTHBEARER keeps a per-hub Send or Listen SAS rule until it is rewritten |
| Topology only through IaC | Teams wait for a pipeline to add a topic | Self-service through a templated PR keeps it to minutes |
| Namespace per team | Stronger isolation, more namespaces to run | Regulated or noisy teams |

#### Follow-up question and quick answer

> **Follow-up:** A team says its consumer framework calls AdminClient at start-up to "verify topics" and fails without Manage. What now?
>
> **Quick answer:** Turn the check off, or make it read-only, as most frameworks allow. Topic existence becomes a pipeline precondition. Granting Manage to please a library is how this incident started.

> 🔗 **Go deeper:** [5. Kafka clients on the Event Hubs Kafka endpoint, with Entra ID](#messaging-kafka/h-5-kafka-clients-on-the-event-hubs-kafka-endpoint-with-entra-id) · [12. Security: zero passwords, smallest scopes](#messaging-service-bus/h-12-security-zero-passwords-smallest-scopes) · [Q266. Leaked root SAS key shared by 40 apps](#sa-m06/h-q266-leaked-root-sas-key-shared-by-40-apps)

### Q293. Plaintext Kafka listeners read from a sidecar

> **Scenario.** A fintech self-hosts Kafka on AKS with plaintext listeners because "it is inside the VNet". A compromised logging sidecar in an unrelated namespace reads the card-authorisation topic for a week. How do you secure listeners, client identity and topic ACLs, and what does it cost in latency and operations?

#### Architectural answer

**1. Root cause / core challenge**

"Inside the VNet" describes where a packet comes from, not who sent it. Three controls were missing at once:

- **Network.** AKS pods share a flat network. Without an enforced NetworkPolicy, any pod in any namespace can reach the brokers' bootstrap service.
- **Identity.** A `PLAINTEXT` listener neither encrypts nor authenticates. Every client is anonymous, so the sidecar looked like any other consumer.
- **Authorisation.** A cluster that ships plaintext listeners almost never has an authorizer configured, so the brokers checked nothing. Any client could fetch metadata, pick any `group.id` and read any topic.

The sidecar needed no exploit, only a bootstrap address. Because the topic carries card data, treat this as a card-data incident and involve compliance on day one.

To prove the scope:

- `kafka-consumer-groups.sh --describe` lists the unknown group and its client host.
- Network flow logs, from Cilium Hubble or Container Network Observability, show connections from the logging namespace.
- Check every other topic for unknown groups. The sidecar may have read more than one.

**2. Production architectural fix**

1. **Contain it today.**
   - Remove the sidecar image and rotate anything it could reach.
   - Apply default-deny ingress in the Kafka namespace, then allow only labelled client namespaces on the listener ports.
   - Confirm the policy engine really enforces it. A dataplane change can silently ignore policies ([Q78](#sa-m02/h-q78-calico-policies-silently-ignored-after-cilium-switch)).
2. **Add an encrypted, authenticated listener next to the old one.** Use TLS with **mTLS** client certificates or **SASL SCRAM-SHA-512** over TLS, on a new port. Move clients over and watch per-listener connection counts. Delete the plaintext listener when its count reaches zero. Clients migrate without an outage.
3. **Turn on authorisation, deny by default.**
   - On KRaft, set `authorizer.class.name=org.apache.kafka.metadata.authorizer.StandardAuthorizer`.
   - Keep `allow.everyone.if.no.acl.found=false`, the default that the Kafka docs recommend for production.
   - Limit `super.users` to the operator and broker principals.
   - Grant ACLs per principal per topic: Write and Describe for the authorisation producer, and Read on the topic plus the consumer's own group for each consumer.
4. **Declare it all with Strimzi**, so security is reviewed in Git:

```yaml
# Shape only: check the API version for your Strimzi release
# Kafka CR excerpt
listeners:
  - name: tls
    port: 9093
    type: internal
    tls: true
    authentication: { type: tls }
    networkPolicyPeers:
      - namespaceSelector: { matchLabels: { kafka-access: card-auth } }
authorization: { type: simple }
---
kind: KafkaUser            # one per workload
metadata: { name: fraud-scorer, labels: { strimzi.io/cluster: payments } }
spec:
  authentication: { type: tls }
  authorization:
    type: simple
    acls:
      - resource: { type: topic, name: card-authorisations }
        operations: [Read, Describe]
      - resource: { type: group, name: fraud-scorer, patternType: prefix }
        operations: [Read]
```

   Strimzi's `networkPolicyPeers` turns the listener allow-list into a NetworkPolicy. A `KafkaUser` with `tls` authentication gets its own client certificate secret.
5. **Shrink what a reader could steal.** Tokenise card numbers before they're published, so the topic never carries raw card numbers. A future leak then exposes tokens.
6. **Add guardrails.**
   - A CI policy on the Kafka custom resource that rejects any listener without `tls` and `authentication`.
   - An alert on any new principal or consumer group on sensitive topics.
   - Defender for Containers on the cluster.

**3. Key trade-offs**

- **Latency and CPU.** TLS adds a handshake per connection, which long-lived Kafka connections amortise, and encryption work on every byte. The Kafka design docs also note that **sendfile zero-copy isn't used when SSL is enabled**, so serving consumers costs the brokers more CPU and memory copies. Load-test at peak and size brokers for it. Don't trust a generic percentage.
- **mTLS or SCRAM.** mTLS means certificate issuance and renewal per client, and trust-store distribution. SCRAM means password storage and rotation. Both need an owner and an expiry alert.
- **Operations.** Every new consumer now needs an ACL change. Template it as a `KafkaUser` PR so security doesn't become a ticket queue.
- **A service-mesh alternative.** Strict mesh mTLS ([Q91](#sa-m02/h-q91-permissive-mtls-to-strict-across-120-services)) encrypts the traffic but gives Kafka no principal to write ACLs against. Use it in addition, not instead.

#### Follow-up question and quick answer

> **Follow-up:** Why not just put the brokers in their own node pool and subnet with an NSG?
>
> **Quick answer:** That narrows the network path but still trusts every pod that's allowed through. The next compromised workload in an allowed namespace reads everything again. Network controls reduce reachability. Only authenticated principals with per-topic ACLs limit what a reachable client can actually read.

> 🔗 **Go deeper:** [8. Self-hosted on AKS with Strimzi: topics and brokers as code](#messaging-kafka/h-8-self-hosted-on-aks-with-strimzi-topics-and-brokers-as-code) · [Network policy: from open-plan office to keycard doors](#k8s-security/h-network-policy-from-open-plan-office-to-keycard-doors) · [Workload identity: how a pod proves who it is](#k8s-security/h-workload-identity-how-a-pod-proves-who-it-is)

### Q294. Event Hubs, Confluent Cloud or AKS for 400 MB/s

> **Scenario.** A telco's event-platform team needs log compaction, a schema registry, stream processing and about 400 MB/s, with four engineers to run it all. Do you choose the Event Hubs Kafka endpoint, Confluent Cloud on Azure or self-hosted Kafka on AKS, and what evidence would change your answer?

#### Architectural answer

**1. Root cause / core challenge**

Each option fails a different requirement. The hidden constraint is **four engineers**: barely enough for a 24×7 on-call rota, let alone for running brokers.

**Throughput (400 MB/s of ingress, before fan-out egress):**

- **Event Hubs Standard** tops out at 40 TUs × 1 MB/s = 40 MB/s. It's out.
- **Premium** allows 16 PUs. Learn's example is roughly 5–10 MB/s of ingress for one PU and one hub. Extrapolated linearly (illustrative only), 16 PUs give about 80–160 MB/s. That's short.
- **Dedicated** gives roughly 100–200 MB/s per CU, so 2–4 CUs at face value, before headroom. Learn says to scale when CPU nears 70%. A zone-redundant cluster needs at least 3 CUs and a support request.

**Compaction.** Event Hubs supports it on Standard and above, with a cap of 250 GB per partition on Dedicated. You can't control when compaction runs, and duplicates per key can linger between runs.

**Schema registry.** Azure Schema Registry exists on Standard and above. Compatibility checks apply to **Avro only**, and Kafka clients use Microsoft's Kafka serializers. Check whether your existing serializers can talk to it at all.

**Stream processing.** This is the weak point. On Event Hubs, **Kafka Streams and Kafka transactions are both public preview**, on Premium and Dedicated only. Learn also notes that ksqlDB's licence rules out a managed Event Hubs offering. Learn points to Stream Analytics, Flink, Spark or Databricks instead.

**2. Production architectural fix**

Decide by elimination, then prove it with a bake-off:

1. **Rule out self-hosting on AKS for this team.**
   - It meets every functional need: full compaction control, any registry, Kafka Streams, transactions.
   - But four people would own KRaft controllers, rack-aware placement, storage, upgrades, TLS and ACLs ([Q293](#sa-m06/h-q293-plaintext-kafka-listeners-read-from-a-sidecar)), the registry and on-call.
   - Revisit it only with a larger team that has Kafka operating experience.
2. **Choose between the two managed options on the stream-processing question.**
   - **If processing must be Kafka-native** (Kafka Streams state stores, compacted changelogs, exactly-once), choose **Apache Kafka & Apache Flink on Confluent Cloud**. Learn calls it an Azure Native Integrations service: you provision it through the `Microsoft.Confluent` resource provider and it appears on your Azure bill, but Confluent runs the clusters. You get the full Kafka API, a schema registry, managed Flink and connectors. Check its own docs for cluster limits and private networking.
   - **If processing can move to Flink, Stream Analytics or Databricks** and Avro with Azure Schema Registry is acceptable, choose **Event Hubs Dedicated**. It is Azure-native for Entra RBAC, Private Link, customer-managed keys and Capture, and has no second vendor.
3. **Run a two-week bake-off on real traffic** before committing:
   - 400 MB/s with the real payload sizes and consumer fan-out.
   - One compacted changelog at full key cardinality.
   - One stateful job.
   - Measure p99 publish latency, consumer lag, CPU or cluster utilisation, and the monthly bill at committed rates.
4. **Keep the clients portable.** Plain Kafka clients make a later move a configuration change plus data migration.

**3. Key trade-offs**

| Option | Wins | Costs |
|---|---|---|
| Event Hubs Dedicated | Azure-native identity, networking and billing. No brokers to run. | Kafka Streams and transactions in preview. Avro-only evolution checks. Compaction timing out of your hands. |
| Confluent Cloud on Azure | The full Kafka ecosystem, managed | A second vendor and support path. Data sits in a service Confluent operates. Committed-spend contracts. |
| Self-hosted on AKS | Total control, any version or feature | The four engineers become a Kafka operations team |

**Evidence that would change the answer:**

- **Kafka Streams and transactions reach GA on Event Hubs.** That removes Dedicated's main gap.
- **Compacted state exceeds 250 GB per partition**, or the business needs predictable compaction. That rules out Event Hubs.
- **Data-residency or network rules forbid a third-party service.** That rules out Confluent Cloud.
- **The team doubles and already has Kafka operators.** Self-hosting becomes viable where cost at scale justifies it.
- **The bake-off shows 400 MB/s needs far more capacity units than expected.** The cost ranking flips.

#### Follow-up question and quick answer

> **Follow-up:** The CFO asks why you won't just pick the cheapest list price.
>
> **Quick answer:** List price ignores the four salaries and the on-call rota. Compare total cost: platform bill plus engineer hours for upgrades, incidents and capacity work, measured in the bake-off. A self-hosted cluster that eats two of the four engineers is the most expensive option on the table.

> 🔗 **Go deeper:** [Where to run "real" Kafka on Azure](#messaging-kafka/h-where-to-run-real-kafka-on-azure) · [What decides harder than features](#messaging-choosing/h-what-decides-harder-than-features) · [Schema registries: a bouncer at the door](#messaging-schemas/h-schema-registries-a-bouncer-at-the-door)

## Broker choice, ordering and broker-level guarantees (Q295–Q300)

### Q295. Retries and in-flight requests reorder price updates

> **Scenario.** A commodity-pricing service's Kafka producer runs with retries on, five in-flight requests per connection and idempotence off. After a broker throttling episode, 0.1% of price updates land out of order and stale prices overwrite fresh ones. What is the mechanism, and which producer settings fix it on the Event Hubs Kafka endpoint?

#### Architectural answer

**1. Root cause / core challenge**

The producer pipelines. With `max.in.flight.requests.per.connection=5`, it sends batch N+1 for a partition before batch N is acknowledged. Event Hubs throttles Kafka by **delaying** responses (`throttle_time_ms`). If a produce delay exceeds `request.timeout.ms`, Event Hubs returns a Policy Violation error.

The client retries a request that times out or fails with a retriable error. So batch N, holding BRENT at 08:00:01, fails and is queued for retry, while batch N+1, holding BRENT at 08:00:02, already on the wire, is written. The retry then appends the older price after the newer one. A consumer that applies "latest offset wins" overwrites the fresh price with the stale one.

The Kafka docs state this directly: with in-flight above 1 and idempotence false, there is "a risk of message reordering after a failed send due to retries". Only batches that failed while a later batch succeeded are affected, hence 0.1%, not all of them.

Two traps explain how idempotence came to be off:

- **The Java client's default is conditional.** It enables idempotence by default only "if no conflicting configurations are set". A team that set `acks=1` for speed silently turned it off.
- **librdkafka has a different default.** It is the engine behind the Confluent .NET, Python and Go clients, and it defaults to `enable.idempotence=false`.

To prove it:

- Per key, count adjacent records whose offset order disagrees with the source timestamp or sequence. The mismatches cluster in the throttling window.
- The producer's `record-retry-rate` and `produce-throttle-time-avg` spike in the same window.
- Learn notes that delayed Kafka requests usually don't appear in the namespace's ThrottledRequests metric, so trust the client metrics instead.

```mermaid
sequenceDiagram
  participant P as Producer
  participant EH as Event Hubs partition
  participant C as Price consumer
  P->>EH: Batch N, BRENT 08:00:01
  P->>EH: Batch N+1, BRENT 08:00:02
  EH-->>P: N delayed past request.timeout.ms, fails
  EH-->>P: N+1 acknowledged at offset 101
  P->>EH: Retry N, appended at offset 102
  EH->>C: Offset 101 then 102
  Note over C: Stale 08:00:01 price overwrites 08:00:02
```

**2. Production architectural fix**

1. **Mitigate now.** Recompute current prices from the source system, or from the highest source sequence per instrument, and correct the cache. Until the fix ships, set `max.in.flight.requests.per.connection=1` as a stop-gap. It's safe but slower.
2. **Enable the idempotent producer explicitly.** Learn states that Event Hubs for Kafka "supports both idempotent producers and idempotent consumers". The client-configuration page says to keep `enable.idempotence` on, with `acks=all`, high retries and `request.timeout.ms` of at least 60,000.
   - With idempotence on, the broker tracks a producer ID and a per-partition sequence number. It drops duplicate retries and refuses out-of-sequence writes, so order holds with up to 5 in flight.
   - Setting it **explicitly** makes the Java client throw `ConfigException` on a conflicting setting instead of quietly disabling it.

```properties
enable.idempotence=true
acks=all
max.in.flight.requests.per.connection=5   # must be <= 5 with idempotence
retries=2147483647
request.timeout.ms=60000                  # Event Hubs: must be > 20000
delivery.timeout.ms=180000
compression.type=gzip                     # or none, the only Event Hubs codecs
```

3. **Key every update by instrument**, so one instrument's prices share one partition and one sequence.
4. **Make the consumer reject stale writes anyway.** Idempotence covers retries within **one producer session** only. It doesn't help when:
   - The application re-sends after `delivery.timeout.ms` expires.
   - The producer restarts mid-stream.
   - Two producer instances publish the same instrument.

   Carry a monotonic source sequence per instrument and apply last-write-wins by that sequence, not by arrival order (`UPDATE … WHERE seq < @seq`). Better still, keep one writer per instrument ([Q214](#sa-m05/h-q214-three-relay-replicas-and-one-writer-per-subscriber)).
5. **Add guardrails.**
   - A start-up assertion that fails if the effective config has idempotence off.
   - A metric for "stale write rejected" on the consumer.
   - An alert on `produce-throttle-time-avg` with capacity headroom on the namespace.

**3. Key trade-offs**

- **Idempotence** costs very little: `acks=all` adds some latency over `acks=1`. Here it's the right default.
- **`max.in.flight=1`** is the simplest fallback when a client or tier can't do idempotence, but it caps throughput per connection.
- **Consumer version checks** add a read-compare per write and a sequence field in every message. They are the only defence that survives producer restarts and multiple writers.
- **Choose differently** for append-only analytics streams, where reordering within a key changes no state.

#### Follow-up question and quick answer

> **Follow-up:** With idempotence on, can the team now claim exactly-once delivery to the pricing cache?
>
> **Quick answer:** No. Idempotence removes duplicates and reordering caused by producer retries into the log. Learn still lists exactly-once semantics as unsupported on Event Hubs and transactions as preview. The consumer can still process a record twice after a rebalance, so the cache write must be idempotent and sequence-checked.

> 🔗 **Go deeper:** [Producers: keys, idempotence, batching and compression](#messaging-kafka/h-producers-keys-idempotence-batching-and-compression) · [A safety net: make consumers tolerant of disorder](#messaging-delivery/h-a-safety-net-make-consumers-tolerant-of-disorder) · [Ordering: what goes wrong without it](#messaging-delivery/h-ordering-what-goes-wrong-without-it)

### Q296. Buffered producer loses 70,000 events on OOM kill

> **Scenario.** A fleet-telematics service switched to the Event Hubs buffered producer, and its send latency fell from 40 ms to under 1 ms. After an out-of-memory kill, about 70,000 GPS events are missing and nothing was logged. Which guarantee changed, and how do you keep the latency gain without silent loss?

#### Architectural answer

**1. Root cause / core challenge**

The team traded a broker acknowledgement for a memory acknowledgement. `EventHubProducerClient.SendAsync` returns after Event Hubs accepts the batch: that was the 40 ms. Learn says that when the call returns, the event "has been accepted into the buffer, but it may not have been published yet". The class remarks add: "If the application crashes, events in the buffer will not have been published."

An OOM kill is a `SIGKILL`. No `StopAsync` runs, so no `CloseAsync(flush: true)` runs either, and the buffer simply vanishes. Nothing is logged because nothing *failed*. `SendEventBatchFailedAsync` fires only for a batch that failed "after all eligible retries are exhausted". A killed process never gets that far. If the gateway acknowledged each GPS fix to the device when `EnqueueEventAsync` returned, the devices dropped their copies too.

Also ask why memory blew up. The buffer is bounded: `MaximumEventBufferLengthPerPartition` defaults to 1,500, and a full buffer makes `EnqueueEventAsync` **wait**. At 32 partitions (illustrative) that caps it at 48,000 events, fewer than 70,000. So either someone raised the limit, or callers didn't await `EnqueueEventAsync` and the waiting calls piled up on the heap unbounded.

To prove it:

- Pod events show `OOMKilled`, with `TotalBufferedEventCount` and the working set climbing together beforehand.
- Accepted events at the gateway minus published events in the success handler, at the kill time, is the loss.
- Per-vehicle sequence numbers in Event Hubs have holes at the kill time.

```mermaid
sequenceDiagram
  participant D as Vehicle
  participant G as Gateway
  participant B as Buffer in memory
  participant EH as Event Hubs
  D->>G: GPS fix
  G->>B: EnqueueEventAsync returns under 1 ms
  G-->>D: Ack, so the device deletes its copy
  Note over B: Waits up to MaximumWaitTime to fill a batch
  Note over G,B: OOM kill, buffer gone, no handler runs
  B--xEH: Batch never sent
```

**2. Production architectural fix**

1. **Mitigate.** If the devices can resend by sequence number from their own store, request the gap. If not, tell the data owners which vehicles and window were lost.
2. **Move the acknowledgement point.** Choose one of two durable paths:
   - **Ack on success.** Acknowledge the device only from `SendEventBatchSucceededAsync`, correlated by `MessageId`. The device waits about as long as a batch takes to fill and send.
   - **Spool first.** Append each fix to a write-ahead file on a persistent volume, ack at once, truncate as success callbacks arrive, and replay on start-up. Latency stays in low milliseconds, for an `fsync` per write or group.
3. **Bound memory.** Always await `EnqueueEventAsync`, so the buffer's wait becomes back-pressure. Keep buffer length × partitions × average event size well under the container limit, and return retry-later when `TotalBufferedEventCount` passes a threshold.
4. **Shut down gracefully.** Call `CloseAsync(flush: true)` in `StopAsync`: Learn says close or dispose "is required so that the buffer can be flushed". Set a termination grace period longer than one wait time plus the retry budget. Never close from inside a handler, which Learn warns can deadlock.
5. **Make failure loud.** The failure handler is mandatory. Use it to log, count and spool the batch. Re-enqueueing is allowed, but Learn notes it goes to the end of the buffer and loses the original order. Set `EnableIdempotentRetries` to cut down retry duplicates.

```csharp
// Shape only: check the current docs
var producer = new EventHubBufferedProducerClient(fqdn, "gps", credential,
    new EventHubBufferedProducerClientOptions {
        MaximumEventBufferLengthPerPartition = 500,  // sized to the memory limit
        EnableIdempotentRetries = true });
producer.SendEventBatchSucceededAsync += async args => {
    await spool.TruncateAsync(args.EventBatch);       // or ack the devices
    metrics.Published.Add(args.EventBatch.Count); };
producer.SendEventBatchFailedAsync += async args => {
    logger.LogError(args.Exception, "Publish failed on {P}", args.PartitionId);
    await spool.MarkForReplayAsync(args.EventBatch); };
```

6. **Add a guardrail.** Alert when enqueued minus published minus failed keeps growing, and `kill -9` the gateway in load tests until per-vehicle gaps are zero.

**3. Key trade-offs**

- **Ack on success** is the simplest, but each device waits up to `MaximumWaitTime`, which defaults to 1 second. Learn recommends allowing at least that for consistent performance.
- **The local spool** keeps the latency gain, but needs a persistent volume, replay code and downstream de-duplication, since replay resends some published events.
- **Go back to `EventHubProducerClient`** with your own batching when each call needs a deterministic outcome, as Learn recommends.

#### Follow-up question and quick answer

> **Follow-up:** The spool replays after a restart, so some GPS fixes now arrive twice. Is that acceptable?
>
> **Quick answer:** Yes, if the consumer de-duplicates on vehicle ID plus device sequence number. Event Hubs is at-least-once anyway, so consumers need that guard regardless of the producer. Duplicates are cheap to remove, while silent gaps can never be recovered.

> 🔗 **Go deeper:** [At-least-once: ack after](#messaging-delivery/h-at-least-once-ack-after) · [Producers: keys, idempotence, batching and compression](#messaging-kafka/h-producers-keys-idempotence-batching-and-compression) · [Receive-and-delete jobs lost in a node-pool upgrade](#sa-m06/h-q257-receive-and-delete-jobs-lost-in-a-node-pool-upgrade)

### Q297. Exactly-once claims in a bank's broker procurement

> **Scenario.** A bank's procurement checklist demands "exactly-once delivery" from its new messaging platform. One proposal cites Kafka transactions on Event Hubs; another cites Service Bus duplicate detection. As the reviewing architect, what can each broker truly guarantee, and where must the rest of the guarantee live?

#### Architectural answer

**1. Root cause / core challenge**

"Exactly-once delivery" is not something a broker can sell, because the effect that matters, a posting to the ledger, happens outside the broker. A consumer can post and then crash before it acknowledges, and the broker must then redeliver. Every honest broker is at-least-once at that boundary. Learn's Kafka page for Event Hubs calls at-least-once delivery "one of the core tenets" of the service and tells consumers to be idempotent.

Each proposal quotes a real feature with a narrow scope:

- **Kafka transactions on Event Hubs.**
  - **What it is.** Learn marks it "public preview in Premium and Dedicated tier".
  - **What it covers.** Atomic writes across partitions and topics, plus `sendOffsetsToTransaction`. Together these give read-process-write exactly-once from Kafka topic to Kafka topic, for consumers set to `isolation.level=read_committed`.
  - **What it doesn't cover.** A database write, an HTTP call or an email inside the loop. The Apache Kafka design docs say that for outputs outside Kafka, the consumer should store its offset "in the same place as its output".
  - **Timeout.** Event Hubs aborts transactions after `max.transaction.timeout.ms`, 15 minutes by default.
- **Service Bus duplicate detection.**
  - **What it covers.** Sends only. The broker drops a resend whose `MessageId` it saw within the window: 10 minutes by default, configurable from 20 seconds to 7 days, Standard and Premium. On a partitioned entity, uniqueness is `MessageId` plus partition key.
  - **What it doesn't cover.** Redelivery after a lost lock. That is the same message coming back, which is the duplicate that actually hurts ([Q260](#sa-m06/h-q260-duplicate-shipments-despite-duplicate-detection)).
  - **The other half.** Service Bus transactions make complete-and-send atomic, but only inside the namespace. Learn says database calls "don't automatically enlist".

One trap: Learn's comparison table summarises Service Bus as "exactly once with sessions". Keep that shorthand out of a contract. No feature on the detailed pages covers your database.

To test the claim, inject faults. Kill the consumer between its database commit and `Complete`, and between processing and the offset commit. Then count duplicate postings.

**2. Production architectural fix**

1. **Rewrite the requirement.** Use wording like this instead:
   - "The broker **shall** provide durable at-least-once delivery, acknowledged only after persistence."
   - "The broker **shall** discard producer resends that carry the same application-assigned ID within a configurable window of at least N minutes."
   - "The broker **shall** support atomic settle-and-forward within the broker."
   - "The **solution** shall guarantee **effectively-once business effects**, shown by a fault-injection test that kills producers and consumers at every step with zero duplicate or missing postings."
2. **Producer side.** Write the business change and the message in one database transaction with a transactional outbox ([Q211](#sa-m05/h-q211-dual-writes-that-lose-and-invent-orders)). Derive `MessageId` from the business key, so duplicate detection can catch relay resends.
3. **Consumer side.** Use an inbox table keyed by message or business ID, committed in the **same** transaction as the ledger posting ([Q217](#sa-m05/h-q217-inbox-table-for-a-scaled-out-points-consumer)). Pass idempotency keys to any downstream payment API ([Q215](#sa-m05/h-q215-idempotency-keys-for-a-timed-out-debit)).
4. **Where Kafka transactions fit.** Use them only for Kafka-to-Kafka stream stages, such as enrichment or netting topics, and only after accepting preview terms for a regulated workload. The stage that writes to the ledger still needs the inbox.
5. **Close the loop.** Run a daily reconciliation between the outbox, the inbox and the ledger, and alert on any mismatch.

**3. Key trade-offs**

| Mechanism | Guarantees | Doesn't guarantee |
|---|---|---|
| Kafka transactions (preview) | Atomic multi-partition writes, and read-process-write inside Kafka | Side effects, readers using `read_uncommitted`, a GA SLA |
| Service Bus duplicate detection | Drops resends with the same `MessageId` within the window | Redelivery, resends after the window, resends with new IDs |
| Service Bus transactions | Atomic complete-and-send in the namespace, within 2 minutes | Your database |
| Outbox plus inbox | Effectively-once business effect | Free: it costs a table, a relay and cleanup |

Duplicate detection also costs throughput: Learn says a larger window means more IDs to match.

#### Follow-up question and quick answer

> **Follow-up:** The vendor insists their broker is exactly-once. What single question exposes it?
>
> **Quick answer:** "If my consumer commits to its database and crashes before acknowledging, what stops the redelivered message from being posted twice?" If the answer is your idempotency key or a transaction that spans the broker and your database, the guarantee lives in your code, and the contract should say so.

> 🔗 **Go deeper:** [Exactly-once: the myth and the careful version](#messaging-delivery/h-exactly-once-the-myth-and-the-careful-version) · [Transactions — exactly-once, but only inside Kafka](#messaging-kafka/h-transactions-exactly-once-but-only-inside-kafka) · [Duplicate detection: a bouncer with a short memory](#messaging-service-bus/h-duplicate-detection-a-bouncer-with-a-short-memory)

### Q298. Three brokers for an online-grocery platform

> **Scenario.** A greenfield online-grocery platform needs order commands at 3,000 a second with per-order workflows, storage-triggered integrations and a clickstream for analytics. The team wants one broker for everything to keep operations simple. Which of Service Bus, Event Grid and Event Hubs do you use for each flow, and why not just one?

#### Architectural answer

**1. Root cause / core challenge**

The three flows need three different delivery models, and a broker's delivery model can't be configured away:

- **Order commands** are jobs. Each one must be locked, completed or dead-lettered, retried with a delay, and processed in order per order. That means **competing consumers with per-message settlement**.
- **Storage-triggered integrations** are discrete notifications from Azure itself. Blob Storage emits `Microsoft.Storage.BlobCreated` **only through Event Grid**, which pushes deliveries with retries. Even a "one broker" design needs Event Grid at this edge.
- **Clickstream** is a high-volume series that analytics wants to read, re-read and archive. That means **a partitioned log with replay**.

Learn's comparison page draws the same lines, and even gives this split for an e-commerce site.

Force one broker and each mismatch turns into a failure:

| One broker for all | What breaks |
|---|---|
| Event Hubs | No per-message settlement, DLQ, deferral or delay. A poison command stalls its partition, or a checkpoint skips it ([Q283](#sa-m06/h-q283-checkpoint-ahead-of-parallel-purchase-credits)) |
| Service Bus | Clickstream readers remove what they consume, so there's no replay. Every extra analytics reader needs another subscription copy, and lock and settle overhead runs at click volume |
| Event Grid | Learn says it "doesn't guarantee order", so per-order workflows fall apart |

**2. Production architectural fix**

```mermaid
flowchart LR
  subgraph cmd["Order commands"]
    API["Checkout API"] --> SB["Service Bus"]
    SB --> WF["Order workflow workers"]
  end
  subgraph integ["Storage-triggered integrations"]
    SA["Storage Account"] --> EG["Event Grid"]
    EG --> IQ["Service Bus<br/>integration queue"]
    IQ --> INT["Integration functions"]
  end
  subgraph clk["Clickstream"]
    WEB["Web and app SDK"] --> EH["Event Hubs"]
    EH --> CAP["Capture to Data Lake"]
    EH --> ASA["Stream analytics"]
  end
```

1. **Order commands go on Service Bus Premium.**
   - Use a topic with session-enabled subscriptions per workflow step, with `SessionId = orderId`. That gives each order FIFO and a single owner, while thousands of orders run in parallel. Don't key by customer ([Q251](#sa-m06/h-q251-whale-customer-serialised-on-one-session)).
   - Turn on duplicate detection with business-derived IDs, and use send-via transactions for step handover.
   - **Sizing is illustrative.** Learn cites benchmark results of about 4 MB/s per messaging unit for ingress and egress, without advanced features. It also lists sessions, transactions and de-duplication among the features that reduce throughput. At 3,000 commands a second × 2 KB, ingress is 6 MB/s, and egress multiplies by the number of subscriptions.
   - So start at 4 MUs and load-test with sessions on. Messaging units come in 1, 2, 4, 8 or 16. Learn's guidance is to scale up when CPU stays above 75% or memory above 60%, and it recommends partitioned Premium namespaces for throughput.
   - Watch for short sessions starving the processor ([Q254](#sa-m06/h-q254-short-checkout-sessions-starving-the-session-processor)).
2. **Integrations go through Event Grid.** Use a system topic on the storage account, filtered by subject prefix, with dead-lettering to storage. Deliver into a Service Bus queue rather than straight to a webhook, so integrations get pull-based back-pressure and a DLQ. Event Grid retries for up to 24 hours or 30 attempts by default. For ADLS, filter on `FlushWithClose` ([Q270](#sa-m06/h-q270-data-lake-blobcreated-events-before-files-are-committed)).
3. **Clickstream goes to Event Hubs.** Key by visitor session, give each reader its own consumer group, and use Capture for the lake. Size partitions from Learn's per-partition planning figures ([Q277](#sa-m06/h-q277-hot-site-key-pins-60-percent-to-one-partition)).
4. **Keep operations simple in the right place.**
   - One Bicep module per broker.
   - Entra RBAC and managed identities everywhere, with local auth disabled.
   - Shared correlation IDs across all three, with one dashboard per flow covering backlog, DLQ and consumer lag.
   - Bridge rule: events can trigger commands, but commands never travel as events.

**3. Key trade-offs**

- **Three services** means three sets of quotas, metrics and failure modes to learn. You pay that once, in platform modules and runbooks. One broker would make you pay in every incident.
- **Premium Service Bus** is a fixed hourly cost per messaging unit, even off-peak. Use autoscaling or fixed sizing to suit the trading pattern.
- **Choose differently** if the clickstream volume is tiny. Then Event Grid plus a Service Bus queue may cover analytics, at the cost of no replay.

#### Follow-up question and quick answer

> **Follow-up:** Analytics also wants every order state change. Do you put orders on Event Hubs too?
>
> **Quick answer:** No: publish *events* about orders, not the commands. When a workflow step completes, publish an `OrderStatusChanged` event through the outbox to Event Hubs. The order workflow stays on Service Bus, and analytics gets a replayable log without owning the commands.

> 🔗 **Go deeper:** [The recommendation: two brokers, deliberately](#messaging-choosing/h-the-recommendation-two-brokers-deliberately) · [The bridge: events in, commands out](#messaging-choosing/h-the-bridge-events-in-commands-out) · [How to choose: the decision tree](#services-messaging/h-how-to-choose-the-decision-tree)

### Q299. Ordered inventory events and failover for two million players

> **Scenario.** A multiplayer game needs strictly ordered inventory events for two million players at 20,000 events a second, plus replay for anti-cheat investigations. Do you use Service Bus sessions, Event Hubs partition keys or Kafka keyed partitions, and how does each behave when a consumer fails over mid-stream?

#### Architectural answer

**1. Root cause / core challenge**

Two requirements pull against each other:

- **Strict order per player.** The smallest unit that needs ordering is the player, not the shard or the server.
- **Replay.** Anti-cheat needs to re-read history. A queue deletes what it delivers. A log keeps it.

The real question is what each option does at the moment a consumer dies:

| | Ordering unit | Failover mechanism | What you see after failover |
|---|---|---|---|
| **Service Bus sessions** | The session (`SessionId = playerId`), FIFO | The session lock expires, then another receiver accepts the session | In order. Unsettled messages come back to the new owner, and Learn says the delivery count rises when a session lock times out. Work done but not completed runs again |
| **Event Hubs partition key** | The partition. The key is hashed statically, so many players share one log | Peers notice the stale ownership record in the checkpoint store and claim the partition | The new owner restarts at the **last checkpoint**. Events since then are **reprocessed**, in order |
| **Kafka keyed partitions** | The partition | The consumer group rebalances | The new owner restarts at the last committed offset. A slow old owner can still be finishing a batch it no longer owns |

For Service Bus, the costs at this scale are throughput and replay:

- Two million mostly idle sessions means the processor spends its time accepting and closing sessions ([Q254](#sa-m06/h-q254-short-checkout-sessions-starving-the-session-processor)).
- Learn lists sessions among the features that consume compute and reduce throughput.
- Completed messages are gone, so anti-cheat would need a second copy elsewhere.

For the two logs, the cost is head-of-line blocking: a slow player delays every player hashed to the same partition.

**2. Production architectural fix**

1. **Choose a log.** Use Event Hubs Premium with `PartitionKey = playerId`. Use Kafka keyed partitions instead only if the team already runs Kafka and needs features beyond the Event Hubs endpoint.
2. **Size partitions up front.** At 20,000 events a second × 0.5 KB (illustrative), ingress is 10 MB/s. Learn's planning figure for Premium is about 1–2 MB/s ingress per partition, so you need at least 10. Choose 32 for consumer parallelism and whale headroom ([Q278](#sa-m06/h-q278-eight-partitions-outgrown-with-per-match-ordering)). Premium can add partitions later, but Learn warns this remaps keys. That breaks per-player order across the change.
3. **Make reprocessing harmless.** The game server stamps a per-player `invVersion`. The projector applies an event only when `invVersion = last + 1`. It skips anything older as a duplicate, and parks a gap for investigation instead of guessing ([Q248](#sa-m05/h-q248-per-account-sequencing-instead-of-wall-clocks)). This guard covers checkpoint replay, Kafka rebalance overlap and producer retries alike.
4. **Checkpoint at a deliberate cadence.** Checkpoint every N events or every few seconds per partition, and never ahead of in-flight work ([Q281](#sa-m06/h-q281-checkpoint-cadence-between-throttling-and-replay), [Q283](#sa-m06/h-q283-checkpoint-ahead-of-parallel-purchase-credits)). The replay window after a failover equals your checkpoint interval.
5. **Give anti-cheat its own consumer group.** Retention goes up to 90 days on Premium and Dedicated, and Learn notes that retention is time-based and events can't be deleted individually. Investigators read from a timestamp or offset without touching production checkpoints. Turn on Capture for history beyond 90 days.
6. **For Kafka:** use cooperative rebalancing, commit only after the projection commits, and rely on the same version guard to fence a slow old owner.
7. **Add a guardrail.** Run a chaos test that kills a projector mid-batch, then compare each player's inventory with a full replay from the log.

**3. Key trade-offs**

- **Sessions** give the cleanest per-player order and no broker-side replay duplicates. But they cost the most throughput at 2 million keys and offer no replay. Choose them when you have thousands of long-lived ordered workflows, not millions of idle ones.
- **Event Hubs** gives replay and scale, but it orders only per partition. You must accept duplicates after failover and write the version guard.
- **Kafka** gives the same model plus retention you configure yourself, and tiered storage on recent self-hosted versions (check your version). The price is either operating brokers or living with the limits of the Event Hubs endpoint.

#### Follow-up question and quick answer

> **Follow-up:** A whale streamer's account produces 5% of all inventory events. What breaks first?
>
> **Quick answer:** That account's partition. Every player who shares it lags behind the whale, because one handler processes the partition sequentially. Order is needed per player, not per partition, so process different players within a partition in parallel, each in its own order. Checkpoint only up to the oldest event still in flight.

> 🔗 **Go deeper:** [Choose the smallest unit that needs ordering](#messaging-delivery/h-choose-the-smallest-unit-that-needs-ordering) · [Rebalancing — when the team changes](#messaging-kafka/h-rebalancing-when-the-team-changes) · [Replay — moving the bookmark](#messaging-kafka/h-replay-moving-the-bookmark)

### Q300. Forged settlement instructions from an insider sender

> **Scenario.** A clearing bank's settlement service trusts any instruction on its Service Bus queue because "only our apps can send". An insider holding a broad Sender role injects 14 forged settlement instructions. How do you prove who produced each message, narrow send rights, and detect tampering at the broker boundary?

#### Architectural answer

**1. Root cause / core challenge**

Service Bus RBAC answers one question: **may this principal send to this entity?** It doesn't tell the consumer who produced a given message. Every property on the message, `Source = "payments-app"` included, is whatever the sender chose to write. Learn documents no broker-stamped sender identity on received messages, so treat any "only our apps" claim as an assertion, not evidence.

The role made it worse. **Azure Service Bus Data Sender** granted at namespace or resource-group scope lets a principal send to every entity below it. Learn supports narrower scopes, down to a single queue, topic or subscription, and says to grant "the narrowest possible scope".

The evidence is thin:

- **Runtime audit logs (Premium only)** record data-plane operations such as `SendMessage`. Each record holds `AuthType`, `AuthKey`, `ClientIp`, `NetworkType` and a `Count`. Learn defines `AuthKey` as the "Microsoft Entra application ID or SAS policy name". Check in a test what it records for a *user* principal.
- **They are aggregated per minute,** with no message ID. They can show that a principal sent 14 messages between 02:10 and 02:12. They can't show which 14.
- **The rest** comes from the Entra sign-in logs for the token request and the activity log for the role assignment's history.

**2. Production architectural fix**

1. **Contain.**
   - Remove the insider's role assignment and revoke their sessions.
   - Hold settlement of anything not matched to an upstream origination record, which the 14 won't have.
   - Preserve the logs under legal hold.
2. **Narrow send rights.**
   - Give each producer app its own managed identity, with Data Sender on **the settlement queue only**.
   - No human holds data-plane send rights in production. For break-glass, use PIM-eligible roles with approval.
   - Disable local (SAS) authentication so that no key can bypass identity. Learn supports Entra-only namespaces.
   - Add an Azure Policy or a pipeline check that rejects any Sender or Owner data role at namespace scope or wider.
3. **Sign every instruction at the producer.**
   - The producer builds a canonical form: the instruction fields, `MessageId`, the creation time and the producer ID.
   - It hashes that form, then signs the hash with an asymmetric key (PS256 or ES256) in **its own** Key Vault. That follows Learn's vault-per-application advice. Key Vault signs digests, and the private key can't be exported.
   - Only the producer's identity holds **Key Vault Crypto User** on that vault. The signature and key ID travel as application properties (a detached JWS).
   - Asymmetric matters: with HMAC the consumer would hold the same secret and could forge instructions too.
4. **Verify at the broker boundary.** The consumer checks four things:
   - the signature, verified locally with a pinned public key;
   - that the key ID is on an allow-list for this instruction type;
   - that the timestamp is fresh;
   - that the `MessageId` isn't already in the inbox, which stops replays.

   A failure dead-letters the message with a reason and raises a security alert. Check Key Vault throttling limits against your peak signing rate, and consider Managed HSM for dedicated capacity.
5. **Require four eyes for high-value instructions.** Above a threshold, the consumer demands a second signature from an approval service with a separate identity and key.
6. **Detect.** Stream the runtime audit logs to Sentinel. Alert on any `SendMessage` whose `AuthKey` isn't on the producer allow-list, and on Service Bus role-assignment changes in the activity log.

```kusto
// Premium only; columns are shape only, check your workspace schema
AZMSRuntimeAuditLogs
| where ActivityName == "SendMessage"
| where AuthKey !in (dynamic(["<settlement-producer-app-id>", "<netting-app-id>"]))
| summarize Sends = sum(Count) by AuthKey, AuthType, ClientIp, bin(TimeGenerated, 1m)
```

**3. Key trade-offs**

- **Signing** adds a Key Vault round trip per instruction, plus key rotation work.
- **Entity-scoped roles** multiply role assignments. Manage them in Bicep, not by hand.
- **Runtime audit logs** need Premium and cost log ingestion, and they still only give per-minute evidence. They complement signatures, they don't replace them.
- **Four eyes** slows high-value flow. Set the threshold with operations.

#### Follow-up question and quick answer

> **Follow-up:** If an attacker compromises the producer's managed identity, they can both send and sign. What did signing buy you?
>
> **Quick answer:** It shrinks the attack surface from "anyone with a broad Sender role" to "whoever controls one producer workload". It also leaves non-repudiable evidence of which key signed each forgery. Split the signing identity from the sending identity, and require the four-eyes signature above the threshold. Then one stolen identity can't move high-value money alone.

> 🔗 **Go deeper:** [12. Security: zero passwords, smallest scopes](#messaging-service-bus/h-12-security-zero-passwords-smallest-scopes) · [13. Monitoring: you can't look inside, so instrument around it](#messaging-service-bus/h-13-monitoring-you-can-t-look-inside-so-instrument-around-it) · [Leaked root SAS key shared by 40 apps](#sa-m06/h-q266-leaked-root-sas-key-shared-by-40-apps)

> **Module 6 is complete.** The answers continue in [Module 7 answers · Enterprise GenAI, LLMs & RAG Architectures](#sa-m07).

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
- [Service Bus SAS authorization and key regeneration](https://learn.microsoft.com/en-us/azure/service-bus-messaging/service-bus-sas)
- [Disable local authentication with Service Bus](https://learn.microsoft.com/en-us/azure/service-bus-messaging/disable-local-authentication)
- [Authenticate an application with Entra ID to access Service Bus](https://learn.microsoft.com/en-us/azure/service-bus-messaging/authenticate-application)
- [Azure permissions for Integration (Microsoft.ServiceBus DataActions)](https://learn.microsoft.com/en-us/azure/role-based-access-control/permissions/integration)
- [Assign Azure resource roles in Privileged Identity Management](https://learn.microsoft.com/en-us/entra/id-governance/privileged-identity-management/pim-resource-roles-assign-roles)
- [Service Bus Geo-Disaster Recovery](https://learn.microsoft.com/en-us/azure/service-bus-messaging/service-bus-geo-dr)
- [Service Bus Geo-Replication](https://learn.microsoft.com/en-us/azure/service-bus-messaging/service-bus-geo-replication)
- [Azure Updates AZ490149: Geo-Replication for Service Bus Premium GA (mirror)](https://mc.merill.net/message/AZ490149)
- [Event Grid delivery and retry](https://learn.microsoft.com/en-us/azure/event-grid/delivery-and-retry)
- [Event Grid event handlers](https://learn.microsoft.com/en-us/azure/event-grid/event-handlers)
- [Event Grid monitoring data reference (push delivery)](https://learn.microsoft.com/en-us/azure/event-grid/monitor-push-reference)
- [Event Grid: how to filter events](https://learn.microsoft.com/en-us/azure/event-grid/how-to-filter-events)
- [Azure Blob Storage as an Event Grid source (event schema)](https://learn.microsoft.com/en-us/azure/event-grid/event-schema-blob-storage)
- [Reacting to Blob storage events](https://learn.microsoft.com/en-us/azure/storage/blobs/storage-blob-event-overview)
- [Endpoint validation with CloudEvents v1.0 schema](https://learn.microsoft.com/en-us/azure/event-grid/end-point-validation-cloud-events-schema)
- [Endpoint validation with Event Grid schema](https://learn.microsoft.com/en-us/azure/event-grid/end-point-validation-event-grid-events-schema)
- [CloudEvents HTTP 1.1 Web Hooks spec v1.0 (abuse protection)](https://github.com/cloudevents/spec/blob/v1.0/http-webhook.md)
- [Logic Apps as an Event Grid webhook (WebHook-Request-Origin sample)](https://techcommunity.microsoft.com/t5/integrations-on-azure-blog/using-single-tenant-logic-app-workflow-endpoint-as-event-grid/ba-p/3055814)
- [Per-site and per-URI WAF policies on Application Gateway](https://learn.microsoft.com/en-us/azure/web-application-firewall/ag/per-site-policies)
- [Secure webhook delivery with Microsoft Entra ID](https://learn.microsoft.com/en-us/azure/event-grid/secure-webhook-delivery)
- [Secure webhook delivery script (AzureEventGridSecureWebhookSubscriber)](https://learn.microsoft.com/en-us/azure/event-grid/scripts/powershell-webhook-secure-delivery-microsoft-entra-app)
- [Authenticate event delivery to event handlers](https://learn.microsoft.com/en-us/azure/event-grid/security-authentication)
- [Event Grid custom delivery properties](https://learn.microsoft.com/en-us/azure/event-grid/delivery-properties)
- [MQTT features supported by the Event Grid MQTT broker](https://learn.microsoft.com/en-us/azure/event-grid/mqtt-support)
- [MQTT broker monitoring data reference](https://learn.microsoft.com/en-us/azure/event-grid/monitor-mqtt-delivery-reference)
- [MQTT client life cycle events](https://learn.microsoft.com/en-us/azure/event-grid/mqtt-client-life-cycle-events)
- [EGNMqttDisconnections table](https://learn.microsoft.com/en-us/azure/azure-monitor/reference/tables/egnmqttdisconnections)
- [Event Grid quotas and limits](https://learn.microsoft.com/en-us/azure/event-grid/quotas-limits)
- [MQTT client certificate authentication](https://learn.microsoft.com/en-us/azure/event-grid/mqtt-client-certificate-authentication)
- [MQTT clients (validation schemes, allowedThumbprints, attributes)](https://learn.microsoft.com/en-us/azure/event-grid/mqtt-clients)
- [MQTT client groups](https://learn.microsoft.com/en-us/azure/event-grid/mqtt-client-groups)
- [MQTT topic spaces](https://learn.microsoft.com/en-us/azure/event-grid/mqtt-topic-spaces)
- [Access control for MQTT clients](https://learn.microsoft.com/en-us/azure/event-grid/mqtt-access-control)
- [MQTT v5.0 specification (reason codes)](https://docs.oasis-open.org/mqtt/mqtt/v5.0/mqtt-v5.0.html)
- [Event Grid pull delivery overview](https://learn.microsoft.com/en-us/azure/event-grid/pull-delivery-overview)
- [Choose the right Event Grid tier](https://learn.microsoft.com/en-us/azure/event-grid/choose-right-tier)
- [Event Grid namespace concepts](https://learn.microsoft.com/en-us/azure/event-grid/concepts-event-grid-namespaces)
- [Event Grid namespace topic event subscriptions](https://learn.microsoft.com/en-us/azure/event-grid/create-view-manage-event-subscriptions)
- [Namespace topic event subscription REST API (queueInfo)](https://learn.microsoft.com/en-us/rest/api/eventgrid/controlplane/namespace-topic-event-subscriptions/create-or-update)
- [Event Grid delivery with private links](https://learn.microsoft.com/en-us/azure/event-grid/consume-private-endpoints)
- [Event Grid managed identity delivery](https://learn.microsoft.com/en-us/azure/event-grid/managed-service-identity)
- [Azure.Messaging.EventGrid.Namespaces .NET client](https://learn.microsoft.com/en-us/dotnet/api/overview/azure/messaging.eventgrid.namespaces-readme)
- [Event Grid Namespaces .NET sample](https://github.com/Azure/azure-sdk-for-net/blob/main/sdk/eventgrid/Azure.Messaging.EventGrid.Namespaces/samples/Sample1_Namespaces.md)
- [Event Hubs scalability: throughput units and partitions](https://learn.microsoft.com/en-us/azure/event-hubs/event-hubs-scalability)
- [Event Hubs quotas and limits](https://learn.microsoft.com/en-us/azure/event-hubs/event-hubs-quotas)
- [Event Hubs features and terminology](https://learn.microsoft.com/en-us/azure/event-hubs/event-hubs-features)
- [Dynamically add partitions to an event hub](https://learn.microsoft.com/en-us/azure/event-hubs/dynamically-add-partitions)
- [Event Hubs Premium overview](https://learn.microsoft.com/en-us/azure/event-hubs/event-hubs-premium-overview)
- [Event Hubs partition load balancing](https://learn.microsoft.com/en-us/azure/event-hubs/event-processor-balance-partition-load)
- [Event Hubs auto-inflate](https://learn.microsoft.com/en-us/azure/event-hubs/event-hubs-auto-inflate)
- [Event Hubs application groups](https://learn.microsoft.com/en-us/azure/event-hubs/resource-governance-overview)
- [Event Hubs Capture overview](https://learn.microsoft.com/en-us/azure/event-hubs/event-hubs-capture-overview)
- [Troubleshoot checkpoint store issues](https://learn.microsoft.com/en-us/azure/event-hubs/troubleshoot-checkpoint-store-issues)
- [Blob Storage scalability and performance targets](https://learn.microsoft.com/en-us/azure/storage/common/scalability-targets-standard-account)
- [EventProcessorOptions.DefaultStartingPosition (.NET, default Earliest)](https://learn.microsoft.com/en-us/dotnet/api/azure.messaging.eventhubs.primitives.eventprocessoroptions.defaultstartingposition?view=azure-dotnet)
- [PartitionInitializingEventArgs.DefaultStartingPosition (.NET)](https://learn.microsoft.com/en-us/dotnet/api/azure.messaging.eventhubs.processor.partitioninitializingeventargs.defaultstartingposition)
- [EventProcessorClientBuilder (Java)](https://learn.microsoft.com/en-us/java/api/com.azure.messaging.eventhubs.eventprocessorclientbuilder?view=azure-java-stable)
- [EventHubConsumerClient (Python, starting_position default @latest)](https://learn.microsoft.com/en-us/python/api/azure-eventhub/azure.eventhub.eventhubconsumerclient?view=azure-python)
- [Azure Functions Event Hubs bindings (initialOffsetOptions)](https://learn.microsoft.com/en-us/azure/azure-functions/functions-bindings-event-hubs)
- [Apache Kafka consumer configs (auto.offset.reset)](https://kafka.apache.org/36/configuration/consumer-configs/)
- [PluggableCheckpointStoreEventProcessor (.NET)](https://learn.microsoft.com/en-us/dotnet/api/azure.messaging.eventhubs.primitives.pluggablecheckpointstoreeventprocessor-1?view=azure-dotnet)
- [Lock resources to protect your infrastructure](https://learn.microsoft.com/en-us/azure/azure-resource-manager/management/lock-resources)
- [Apply a Resource Manager lock to a storage account](https://learn.microsoft.com/en-us/azure/storage/common/lock-account-resource)
- [Resilient Event Hubs and Functions design](https://learn.microsoft.com/en-us/azure/architecture/serverless/event-hubs-functions/resilient-design)
- [EventHubBufferedProducerClientOptions.EnableIdempotentRetries](https://learn.microsoft.com/en-us/dotnet/api/azure.messaging.eventhubs.producer.eventhubbufferedproducerclientoptions.enableidempotentretries?view=azure-dotnet)
- [Enable Event Hubs Capture in the portal](https://learn.microsoft.com/en-us/azure/event-hubs/event-hubs-capture-enable-through-portal)
- [Explore captured Avro files](https://learn.microsoft.com/en-us/azure/event-hubs/explore-captured-avro-files)
- [az eventhubs eventhub reference](https://learn.microsoft.com/en-us/cli/azure/eventhubs/eventhub?view=azure-cli-latest)
- [Azure Databricks: control data file size](https://learn.microsoft.com/en-us/azure/databricks/delta/tune-file-size)
- [Azure Databricks: connect to Apache Kafka](https://learn.microsoft.com/en-us/azure/databricks/connect/streaming/kafka)
- [Event Hubs for Apache Kafka FAQ: Kafka consumer groups and offsets](https://learn.microsoft.com/en-us/azure/event-hubs/apache-kafka-frequently-asked-questions)
- [Event Hubs geo-replication](https://learn.microsoft.com/en-us/azure/event-hubs/geo-replication)
- [How to use Event Hubs geo-replication: planned and forced promotion](https://learn.microsoft.com/en-us/azure/event-hubs/use-geo-replication)
- [Apache Kafka protocol support in Event Hubs](https://learn.microsoft.com/en-us/azure/event-hubs/azure-event-hubs-apache-kafka-overview)
- [Troubleshoot Event Hubs for Apache Kafka: compression](https://learn.microsoft.com/en-us/azure/event-hubs/apache-kafka-troubleshooting-guide)
- [Kafka Streams with Event Hubs](https://learn.microsoft.com/en-us/azure/event-hubs/apache-kafka-streams)
- [Configure availability zones in AKS](https://learn.microsoft.com/en-us/azure/aks/reliability-availability-zones-configure)
- [Apache Kafka: balancing replicas across racks](https://kafka.apache.org/44/operations/basic-kafka-operations/)
- [Apache Kafka broker configs](https://kafka.apache.org/44/configuration/broker-configs/)
- [Apache Kafka topic configs: min.insync.replicas, unclean leader election](https://kafka.apache.org/44/configuration/topic-configs/)
- [Kafka Streams configuration: timestamp extractor](https://kafka.apache.org/44/streams/developer-guide/config-streams/)
- [Strimzi deploying guide: broker ClusterRole for rack awareness](https://strimzi.io/docs/operators/latest/deploying)
- [Streams for Apache Kafka (Strimzi-based) rack schema reference](https://docs.redhat.com/en/documentation/red_hat_streams_for_apache_kafka/2.9/html/streams_for_apache_kafka_api_reference/type-rack-reference)
- [Inter-availability-zone data transfer pricing update](https://azure.microsoft.com/updates/update-on-interavailability-zone-data-transfer-pricing)
- [Event Hubs: integrate with Apache Kafka Connect](https://learn.microsoft.com/en-us/azure/event-hubs/event-hubs-kafka-connect-tutorial)
- [Event Hubs: Kafka Connect with Debezium for CDC](https://learn.microsoft.com/en-us/azure/event-hubs/event-hubs-kafka-connect-debezium)
- [Event Hubs: log compaction](https://learn.microsoft.com/en-us/azure/event-hubs/log-compaction)
- [Event Hubs: use log compaction](https://learn.microsoft.com/en-us/azure/event-hubs/use-log-compaction)
- [Event Hubs: Dedicated tier overview](https://learn.microsoft.com/en-us/azure/event-hubs/event-hubs-dedicated-overview)
- [Event Hubs: Kafka client configurations](https://learn.microsoft.com/en-us/azure/event-hubs/apache-kafka-configurations)
- [Event Hubs: authorise access with Microsoft Entra ID](https://learn.microsoft.com/en-us/azure/event-hubs/authorize-access-azure-active-directory)
- [Event Hubs: shared access signature authorisation](https://learn.microsoft.com/en-us/azure/event-hubs/authorize-access-shared-access-signature)
- [Event Hubs: SAS authentication and disabling local auth](https://learn.microsoft.com/en-us/azure/event-hubs/authenticate-shared-access-signature)
- [Event Hubs: built-in Azure Policy definitions](https://learn.microsoft.com/en-us/azure/event-hubs/policy-reference)
- [Event Hubs: Schema Registry overview](https://learn.microsoft.com/en-us/azure/event-hubs/schema-registry-overview)
- [Event Hubs: Schema Registry concepts](https://learn.microsoft.com/en-us/azure/event-hubs/schema-registry-concepts)
- [Azure built-in roles for Analytics (Event Hubs data roles)](https://learn.microsoft.com/en-us/azure/role-based-access-control/built-in-roles/analytics)
- [Apache Kafka & Apache Flink on Confluent Cloud (Azure Native Integrations)](https://learn.microsoft.com/en-us/azure/partner-solutions/apache-kafka-confluent-cloud/overview)
- [SQL Server: sys.sp_cdc_add_job retention default](https://learn.microsoft.com/en-us/sql/relational-databases/system-stored-procedures/sys-sp-cdc-add-job-transact-sql)
- [Debezium: SQL Server connector (snapshot.mode, signals)](https://debezium.io/documentation/reference/stable/connectors/sqlserver.html)
- [Debezium: storage (AzureBlobSchemaHistory)](https://debezium.io/documentation/reference/stable/configuration/storage.html)
- [Debezium: installing on Kafka Connect (schema history topic requirements)](https://debezium.io/documentation/reference/stable/install-kafka-connect.html)
- [Apache Kafka KIP-875: first-class offsets support in Kafka Connect](https://cwiki.apache.org/confluence/display/KAFKA/KIP-875:+First-class+offsets+support+in+Kafka+Connect)
- [Apache Kafka 4.4: producer configs](https://kafka.apache.org/44/configuration/producer-configs/)
- [Apache Kafka 4.4: authorisation and ACLs](https://kafka.apache.org/44/security/authorization-and-acls/)
- [Apache Kafka 4.4: design (sendfile not used with SSL)](https://kafka.apache.org/44/design/design/)
- [Apache Kafka 4.4: encryption and authentication using SSL](https://kafka.apache.org/44/security/encryption-and-authentication-using-ssl/)
- [librdkafka configuration reference](https://github.com/confluentinc/librdkafka/blob/master/CONFIGURATION.md)
- [EventHubBufferedProducerClient class (.NET)](https://learn.microsoft.com/en-us/dotnet/api/azure.messaging.eventhubs.producer.eventhubbufferedproducerclient?view=azure-dotnet)
- [EventHubBufferedProducerClient.CloseAsync](https://learn.microsoft.com/en-us/dotnet/api/azure.messaging.eventhubs.producer.eventhubbufferedproducerclient.closeasync?view=azure-dotnet)
- [EventHubBufferedProducerClientOptions](https://learn.microsoft.com/en-us/dotnet/api/azure.messaging.eventhubs.producer.eventhubbufferedproducerclientoptions?view=azure-dotnet)
- [MaximumEventBufferLengthPerPartition](https://learn.microsoft.com/en-us/dotnet/api/azure.messaging.eventhubs.producer.eventhubbufferedproducerclientoptions.maximumeventbufferlengthperpartition?view=azure-dotnet)
- [MaximumWaitTime](https://learn.microsoft.com/en-us/dotnet/api/azure.messaging.eventhubs.producer.eventhubbufferedproducerclientoptions.maximumwaittime?view=azure-dotnet)
- [Kafka transactions in Event Hubs](https://learn.microsoft.com/en-us/azure/event-hubs/apache-kafka-transactions)
- [Compare Azure messaging services](https://learn.microsoft.com/en-us/azure/service-bus-messaging/compare-messaging-services)
- [Key Vault key types, algorithms and operations](https://learn.microsoft.com/en-us/azure/key-vault/keys/about-keys-details)
- [Key Vault Azure RBAC guide](https://learn.microsoft.com/en-us/azure/key-vault/general/rbac-guide)
