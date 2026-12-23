---
title: Module 6 answers · Asynchronous Messaging & Event Streaming (Q251–Q300)
track: Solution Architect Interview Encyclopedia
date: 2026-12-10
summary: Full answers to the Module 6 questions on asynchronous (send now, process later) messaging and event streaming. They cover Service Bus, Event Grid, Event Hubs, Kafka on Azure and how to choose a broker. Each answer has the root cause, the production fix, the trade-offs and a harder follow-up question.
---

This page answers 50 interview cases about messaging and event streaming. Brokers let services work apart, but ordering, repeats and lost messages need careful design.

## Learning objectives

After reading this page, you'll be able to:

- Explain how Service Bus locks, sessions and dead-letter queues behave
- Choose partition keys and checkpoints without losing order or data
- Tell Service Bus, Event Grid, Event Hubs and Kafka apart, and pick between them
- Secure brokers and prove who sent each message

## In short

This page has the full answers to Module 6 of the [Solution Architect Interview Encyclopedia](#sa-index-2). The questions cover these topics:

- Service Bus sessions (ordered groups of messages), locks and delivery rules.
- Dead-lettering (moving failed messages to a side queue), duplicate detection, partitioning (splitting data into parts) and platform changes.
- Event Grid push, pull, filtering and the MQTT broker (a message server for small devices).
- Event Hubs partitions, consumer groups, checkpointing (saving your read position), Capture (automatic copy to files) and geo-replication (a copy in another region).
- Apache Kafka on Azure.
- Choosing a broker (message server), message order and what the broker itself guarantees.

**All 50 answers are here: Q251–Q300.** [Index Part 2](#sa-index-2/h-module-6-asynchronous-messaging-event-streaming-q251-q300) also lists the titles. The next module is in [Module 7 answers](#sa-m07). Earlier modules are [Module 1 answers](#sa-m01) (compute and serverless), [Module 2 answers](#sa-m02) (AKS and containers) and [Module 3 answers](#sa-m03) (cloud networking and hybrid).

Also [Module 4 answers](#sa-m04) (edge, load balancing and API gateways) and [Module 5 answers](#sa-m05) (microservices and distributed patterns).

We checked product behaviour, settings and limits against Microsoft Learn in December 2026. The Sources section lists the pages we used. If we could not confirm something, we marked it "check the current docs" or "shape only". All companies and numbers in the questions are made up.

## How each answer is built

| Part | What you get |
|---|---|
| **Scenario** | The production problem, word for word from the index. |
| **1. Root cause / core challenge** | What is really happening, and the hidden limit or link between parts. How to prove it with a metric, log or query. |
| **2. Production architectural fix** | First reduce the harm, then make the lasting fix, then add a safety rule. It gives the exact Azure settings, and a short code sample where it helps. |
| **3. Key trade-offs** | What the fix costs, and when you would choose something else. |
| **Follow-up** | The interviewer's next, harder question, with a 2–3 sentence answer. |

> **Interview tip:** Say your answer aloud before you read ours. Spend 30 seconds on the root cause and how you would prove it. Then spend two minutes on the fix, step by step, and 30 seconds on trade-offs. Interviewers notice if you pick a bigger SKU (product size) before you name the real limit.

## Service Bus sessions, locks and delivery semantics (Q251–Q257)

**Service Bus** is a message broker with queues and topics. These cases cover **locks** (holding a message while you work) and **sessions** (keeping related messages in order).

### Q251. Whale customer serialised on one session

> **Scenario.** A parcel company uses the customer account as the Service Bus session key, to keep tracking updates in order. One marketplace customer now sends 40% of all messages. Its queue falls two hours behind while 30 other session receivers sit idle. What is the root cause? How do you choose new keys without losing order for each parcel?

> **The idea:** A **session** keeps order by letting one receiver handle it, one message at a time by default. So one very busy key becomes a queue of its own.

#### Architectural answer

**1. Root cause / core challenge**

A session is the unit of **concurrency** (work done at the same time), not only of ordering. Learn says only one receiver can hold the lock on a session. The session processor's `MaxConcurrentCallsPerSession` defaults to 1.

So all of the marketplace customer's traffic, 40% of the total, goes through one handler on one receiver. It processes one message at a time.

The most that session can do is 1 ÷ handler latency (the time for one message). At 25 ms per update that is 40 messages a second (illustrative). If the customer sends more than that, the backlog (waiting messages) grows without limit.

The 30 idle receivers cannot help. The broker only gives them sessions that nobody holds, and those are almost empty.

The real mistake is the **ordering scope** (how much must stay in order). The business needs updates in order for each parcel. Nobody needs parcel A's scan to wait for parcel B's scan. Using the account as the key puts far too much in one order.

To prove it:

- List the sessions and their backlog. `GetMessageSessionsAsync` arrived in .NET SDK 7.21.0. You can also peek (read without removing) and group by `SessionId`. One session will hold most of the active messages.
- From processor telemetry (the app's measurements), chart messages per second for each session. The big customer's rate stays flat at about 1 ÷ handler time. The other receivers log empty session accepts.

**2. Production architectural fix**

1. **Reduce the harm first.** Do not raise `MaxConcurrentCallsPerSession` for the big customer, because that breaks ordering. Make its one handler cheaper instead. Within the session, receive a batch of messages. The processor's `GetReceiveActions` lets a handler pull more messages (shape only, check the current docs). Write the updates in order, in one database round trip.
2. **Use the smallest key that needs order.** Put all of one parcel's updates in one session. But do not make one session per parcel. With millions of short sessions, each session costs time to accept and to wait while idle ([Q254](#sa-m06/h-q254-short-checkout-sessions-starving-the-session-processor)). Hash the parcel (turn its ID into a number) into a fixed set of buckets instead:

```csharp
// Shape only. Stable hash: .NET randomises string.GetHashCode per process
uint bucket = XxHash32.HashToUInt32(Encoding.UTF8.GetBytes(parcelId)) % 512;
var msg = new ServiceBusMessage(body) {
    SessionId = $"p{bucket:D3}",       // every update for a parcel lands in one bucket
    MessageId = scanEventId };
msg.ApplicationProperties["ParcelId"] = parcelId;
msg.ApplicationProperties["ScanTimeUtc"] = scanTimeUtc;
```

   Take 512 buckets (illustrative). Keep this number well above the total concurrent sessions across all receivers. Then the big customer's parcels spread across every receiver. On a partitioned entity (a queue or topic split into parts), the session ID is also the partition key. So this spreads that load too.

3. **Move account-level needs somewhere else.** Build the per-account counters and dashboards as a projection (a read-only view) fed from the parcel stream. This works if the order of updates does not change the result. It also works if they are ordered by event time for each parcel.
4. **Switch over safely.** At the switch, old account-keyed messages for a parcel may still be waiting while new bucket-keyed ones arrive. So a newer scan could overtake an older one. There are two safe options:
   - **Version guard (preferred).** Store the last applied `ScanTimeUtc` (or carrier event sequence) for each parcel. Drop anything older. Then the old and new streams can empty at the same time, with no pause.
   - **Drain first.** Send the new keys to a new subscription. Do not start its consumer until the old account session is empty. This is simpler, but the two-hour backlog becomes your switch-over time.

   The old handler may have kept state in session state. If so, move it to the database, keyed by parcel. Learn says session state stays until it is cleared, and it counts towards the entity's storage quota. So clear the old account sessions' state afterwards.
5. **Add a safety rule.** Alert when the largest session's share of active messages passes a limit that you set. Load-test with uneven keys, not evenly spread ones. It is the same noisy-neighbour problem (one user hurting the others) as [Q242](#sa-m05/h-q242-one-tenant-s-import-starves-2-000-small-tenants), at session level.

**3. Key trade-offs**

| Choice | Gain | Cost |
|---|---|---|
| Bucketed parcel sessions | Load spreads, and order per parcel holds | One slow message can block others in its bucket. The bucket count is hard to change later. |
| One session per parcel | No shared buckets | Opening and closing sessions takes most of the time |
| Version guard at switch-over | No waiting period to drain | Every consumer must carry and check a version |

#### Follow-up question and quick answer

> **Follow-up:** The marketplace insists on a webhook feed (calls sent to their URL) in order for each account. Now what?
>
> **Quick answer:** Then the account really is the ordering unit, so one consumer limits its speed. Feed it from the per-parcel results. Use one dedicated writer that works in batches and has its own queue, so the limit only slows that customer's feed, not everyone's tracking. Write the limit into the contract.

> 🔗 **Go deeper:** [The whale customer problem](#messaging-delivery/h-the-whale-customer-problem) · [Choose the smallest unit that needs ordering](#messaging-delivery/h-choose-the-smallest-unit-that-needs-ordering) · [Q214. Three relay replicas and one writer per subscriber](#sa-m05/h-q214-three-relay-replicas-and-one-writer-per-subscriber)

### Q252. Peek-lock held across 90-second core-banking calls

> **Scenario.** A building society's payment consumer holds a Service Bus peek-lock (a temporary lock on a message) while calling a core banking API. The call sometimes takes 90 seconds. Automatic lock renewal is on, yet on slow days payments run twice and some move to the dead-letter queue mid-processing. Why is renewal not enough? How do you redesign the handler?

> **The idea:** A **peek-lock** is a short hold on a message, not a safe lock around slow work. Renewal can fail, so the handler must be safe to run twice.

#### Architectural answer

**1. Root cause / core challenge**

The team uses the broker's temporary lock as a distributed lock around a slow action. That action is not idempotent (running it twice does it twice).

A peek-lock lasts 1 minute by default and at most 5 minutes (Learn). Auto-renewal means the client SDK calls `RenewMessageLock` in the background. It tries its best, but there is no guarantee. Learn calls the lock **volatile** (it can disappear). A lock can be lost because of:

- a service update or an OS update;
- a change to the entity's properties;
- a lost connection, because a broken AMQP link cannot settle (complete or abandon) on a new link;
- a slow or wrong clock (the troubleshooting guide says auto-renewal relies on system time);
- `MaxAutoLockRenewalDuration` running out (default 5 minutes), for example when a handler retries a 90 s call three times.

Thread-pool starvation (no free threads) from sync-over-async code can also delay the renewal timer.

When the lock goes, the message becomes visible again. A second receiver picks it up and calls core banking a second time, while the first call is still running. That is the duplicate.

The first handler's `Complete` then fails with `MessageLockLost`. Each lock expiry raises `DeliveryCount`. After `MaxDeliveryCount` (default 10) the broker dead-letters the message, even though a copy may still be running.

That is why messages are dead-lettered in the middle of processing.

To prove it:

- Count core banking requests per instruction ID. More than one means duplicates.
- In Application Insights, look for failed `ServiceBusReceiver.RenewMessageLock` spans (timed steps) and for `MessageLockLost` on `Complete`.
- Look for completed messages with `DeliveryCount` above 1.

**2. Production architectural fix**

1. **Reduce the harm first.**
   - Set the queue's `LockDuration` to 5 minutes. Then one missed renewal does not cause damage.
   - Remove the retries of the core banking call inside the handler ([Q243](#sa-m05/h-q243-per-attempt-timeouts-that-duplicate-transfer-posts)).
   - Check a local "submitted" table before you call.
2. **Separate accepting from doing.** The handler only checks the message, records the request and completes it. That takes milliseconds, so the lock no longer matters.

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

3. **Do the work durably** (so it survives a crash). Use a Durable Functions orchestration, or a worker that claims rows from the instruction table. It moves each row through these states:
   - Write `Accepted → Submitting` **before** the call.
   - Call core banking with the instruction ID as the idempotency key (a key that stops double work). Set a timeout longer than the p99 (99 of 100 calls are faster) on a slow day.
   - On a timeout, **ask by reference** whether it happened before you send it again ([Q215](#sa-m05/h-q215-idempotency-keys-for-a-timed-out-debit)).
   - A row found in `Submitting` after a crash is checked this way. Never just send it again.
   - Publish the result through an outbox (a table of messages still to send).
4. **Keep the inbox** (a table of messages already handled). It is still needed ([Q217](#sa-m05/h-q217-inbox-table-for-a-scaled-out-points-consumer)), because a message can still arrive again between the database commit and the complete.
5. **Add safety rules.**
   - Alert on `MessageLockLost`, on `DeliveryCount` above 1 for this queue, and on any dead-letter.
   - Alert on instructions that stay in `Submitting` longer than the agreed time for checking them.
   - A review rule: no message handler makes an external call that can take close to the lock duration.

**3. Key trade-offs**

- **More moving parts.** You add an instruction table, an executor (the part that does the work) and a status check. In return, the broker's lock no longer protects the money.
- **The answer comes later.** The sender learns "accepted", not "booked". The result arrives as an event.
- **You still need idempotency.** If core banking cannot take an idempotency key, "check before retry" is your only protection. So agree on the reference lookup first.
- **When you can keep holding the lock.** Only when the handler always finishes well inside the lock duration *and* the downstream system is idempotent.

#### Follow-up question and quick answer

> **Follow-up:** Why not set `MaxAutoLockRenewalDuration` to infinite and be done?
>
> **Quick answer:** That only makes the renewer keep trying. The lock is still lost when the connection drops, the service updates or the clock is wrong, so duplicates remain. And a stuck handler now holds the message for ever, which hides the failure. The fix is to not need the lock for 90 seconds.

> 🔗 **Go deeper:** [PeekLock: a library loan with a due date](#messaging-service-bus/h-peeklock-a-library-loan-with-a-due-date) · [5. Locks, renewal and prefetch: the sale-day fix](#messaging-service-bus/h-5-locks-renewal-and-prefetch-the-sale-day-fix) · [The inbox: the outbox's twin](#messaging-outbox/h-the-inbox-the-outbox-s-twin)

### Q253. Prefetch 500 and locks that expire unseen

> **Scenario.** An online grocer sets prefetch (messages fetched in advance) to 500 on 20 Service Bus receivers. At the Saturday peak, the picking system API slows down. The dead-letter queue fills with MaxDeliveryCountExceeded messages that no handler ever touched, while some receivers sit idle. Explain how this happens, and how you would choose the prefetch size.

> **The idea:** **Prefetch** takes messages before you need them, and their lock timers start at once. Fetch too many and locks expire while messages wait in memory.

#### Architectural answer

**1. Root cause / core challenge**

Prefetch (fetching messages before you need them) takes messages **in a locked state**. Learn says the lock timer starts when the message enters the client buffer (waiting list in memory), not when a handler picks it up. With 20 × 500, up to 10,000 messages are locked in client memory at once.

At the busy time, say a receiver runs 10 calls at once against a picking API that takes 4 s. It does 2.5 messages a second (illustrative). In a 60 s default lock it gets through about 150 of its 500. The rest expire **while still waiting in the buffer**.

Learn describes what happens next:

- An expired message counts as abandoned (given back). It is fetched again and placed at the end of the buffer.
- If the buffer cannot be finished within the lock time, messages are fetched again and again, but never delivered in a usable state.
- They go to the dead-letter queue when `MaxDeliveryCount` is exceeded.

Each round raises `DeliveryCount` without any handler running.

The idle receivers have the same cause. A prefetched message is locked to the receiver that fetched it. A receiver with an empty buffer finds nothing to take, while the others hold 500 each.

For many receivers, Learn advises a **small** prefetch and gives 10 as the example. This is exactly so that receivers do not sit idle while others hold large stores of messages.

Some messages reach a handler with a lock that has almost expired. They are processed, fail on `Complete` and run again somewhere else. That sends duplicate picking calls.

To prove it:

- Match the dead-lettered `MessageId`s with the handler logs. No `ProcessMessage` span means no handler ever ran.
- When a handler starts, log `LockedUntilUtc − now`. It shrinks towards zero at the busy time.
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

1. **Reduce the harm first.** Set prefetch to 0 or a small number and redeploy. Then replay (send again) the dead-lettered messages. They were never processed, and the consumer is idempotent anyway. Use Service Bus Explorer or a job that reads them and sends them again.
2. **Size prefetch from the lock time, using the slowest rate.** Learn's rule is this. The lock timeout must be longer than the total time to process a full prefetch buffer plus one message. So:
   - `P < r_peak × LockDuration − 1`, where `r_peak` = concurrency ÷ peak latency.
   - At 2.5 messages a second and 60 s, the hard maximum is 149.
   - Learn's simple rule at the default lock is **20 × the maximum processing rate**. The same page also writes it as n/3 × rate, where n is the lock duration in seconds. That gives 50 here. It leaves two thirds of the time spare.
   - Learn applies the 20× to *all receivers of the factory*. So receivers that share a client also share this amount.
3. **When prefetch is on, keep it at or above concurrency.** Learn notes that `PrefetchCount` limits how many messages can be in progress. So any `MaxConcurrentCalls` above it is wasted.
4. **Slow the intake instead of storing more.** When picking gets slow, a circuit breaker (an automatic stop switch) in the consumer pauses or slows the processor ([Q236](#sa-m05/h-q236-circuit-breaker-for-a-slow-odds-validator)). Storing more locked work only makes this failure worse.
5. **Add safety rules.**
   - Alert on `MaxDeliveryCountExceeded` messages that no handler ever tried.
   - A configuration test that fails if prefetch is more than rate × lock ÷ 3.
   - A Saturday-style load test with the picking API slowed down.

**3. Key trade-offs**

- **Prefetch only helps fast handlers.** It saves round trips. When the picking API is the slow part, it adds risk and gives no extra speed.
- **Longer lock (up to 5 minutes).** It allows a larger buffer. But if a receiver crashes, its messages stay hidden for longer.
- **Prefetch 0 with many receivers.** This spreads work most fairly and has the fewest expiries. The cost is one round trip per receive.
- **Choose differently** when handlers take milliseconds and there are few receivers. There Learn recommends a large prefetch.

#### Follow-up question and quick answer

> **Follow-up:** After you reduce prefetch, Saturday throughput (amount of work per second) drops. How do you win it back?
>
> **Quick answer:** Find the real slow point first. If it is the picking API, a bigger buffer cannot help. Raise concurrency only as far as the API can handle, or send picking calls in batches. If measurements show that round trips are the main cost after all, raise prefetch back towards the 20× figure. Work it out from the *peak* rate, not the average.

> 🔗 **Go deeper:** [Prefetch: the hidden lock timer](#messaging-service-bus/h-prefetch-the-hidden-lock-timer) · [Circuit breakers for consumers: pause, don't burn](#messaging-failures/h-circuit-breakers-for-consumers-pause-don-t-burn) · [4. The Service Bus DLQ drain and replay job](#messaging-failures/h-4-the-service-bus-dlq-drain-and-replay-job)

### Q254. Short checkout sessions starving the session processor

> **Scenario.** A cinema ticket platform opens one Service Bus session per checkout. That is about 50,000 short sessions an hour, each with two or three messages. Its session processor allows 8 sessions at once. It handles 30 messages a second, the target is 600, and CPU is at 5%. Where is the time going, and what do you change?

> **The idea:** Opening and closing a session costs time. With many tiny sessions, that cost dominates, so run many more sessions at once.

#### Architectural answer

**1. Root cause / core challenge**

The time goes on **the cost of opening and closing sessions, not on message work**. Each of the 8 processor slots repeats these steps:

1. Accept the next free session. This is one round trip to the service.
2. Receive the two or three messages.
3. Wait `SessionIdleTimeout` for another message.
4. Close the session.

Service Bus has no "end of session" signal. Learn says there is no set time or API for when a session expires. So the processor can only learn that a checkout is finished by waiting. If `SessionIdleTimeout` is not set, the SDK uses `TryTimeout`, which defaults to 60 seconds. `MaxConcurrentSessions` defaults to 8.

Work it backwards (illustrative):

- 30 messages a second ÷ 2.5 messages per session = 12 sessions a second, across 8 slots.
- So each slot spends about 0.67 s on each session. The handler work takes only milliseconds. That is why CPU is 5%.
- With the 60 s default idle timeout, it would manage about 0.3 messages a second. The team has already made the timeout shorter. But accept and idle time still take most of the time.
- Even the average load is above 30. 50,000 × 2.5 ÷ 3,600 ≈ 35 messages a second. So the backlog grows all day.

**Little's law** (work in progress = rate × time each takes) gives the concurrency you need:

- 600 messages a second is 240 sessions a second.
- At 0.67 s each, that is 240 × 0.67 ≈ 160 sessions at the same time, not 8.
- If you cut the hold time to 0.2 s, you need about 48.

To prove it, log when each session is accepted and closed, and how long the handler runs. For each session, compare the time it was held with the total handler time.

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

   - For many sessions with few messages each, Learn's troubleshooting guide recommends a short `SessionIdleTimeout`.
   - It also warns about a very high `MaxConcurrentSessions` compared with the number of cores. It can starve the thread pool. So add more instances rather than pushing one server to hundreds.
2. **End sessions on purpose.** The producer marks the last message of a checkout. The handler then calls `ReleaseSession()`. Learn describes this as stopping new receives, so the session closes without waiting for the idle timeout. A late message simply opens the session again.
3. **Ask if you need one session per checkout.** Ask what order is really needed. It may only be "reserve before pay" inside one checkout. Then there are two cheaper designs:
   - **Bucketed sessions.** Use `SessionId = hash(checkoutId) mod 256` (illustrative). Sessions then live a long time and stay busy. So you rarely pay the accept-and-idle cost, and order per checkout still holds.
   - **No sessions.** Use a plain queue with high `MaxConcurrentCalls`. Keep a state machine (current step and allowed next steps) per checkout in the database, with optimistic concurrency (save only if nobody changed it). A message that arrives out of order is scheduled to be tried again later.
4. **Watch the broker too.** Learn lists sessions among the features that use namespace compute. On Premium, add messaging units (blocks of capacity) when CPU stays above 75%.
5. **Add a safety rule.** A dashboard of session accepts per second, and of hold time compared with handler time. Also a load test with the real shape of the sessions.

**3. Key trade-offs**

| Option | Gain | Cost |
|---|---|---|
| Short idle timeout plus `ReleaseSession` | Same design, many times the throughput | A message that arrives after release opens the session again, at extra cost |
| Bucketed sessions | The session cost almost disappears | One slow message can block others in its bucket |
| No sessions, state machine | Everything runs in parallel | You own the ordering logic and its tests |
| Very high `MaxConcurrentSessions` | Quick win | Pressure on the thread pool, more AMQP links |

A very short idle timeout has a catch. Learn's page on locks gives this warning. A message may be held with no operation on it. If the session times out as idle, the message lock is lost. So handlers must be quick.

#### Follow-up question and quick answer

> **Follow-up:** Why not just set `MaxConcurrentCallsPerSession` to 3?
>
> **Quick answer:** It breaks the order inside a checkout, which is the only reason to use sessions. It also misses the cause. The time is not spent in handlers. It is spent accepting sessions and waiting for them to go idle.

> 🔗 **Go deeper:** [Sessions: a personal banker per customer](#messaging-service-bus/h-sessions-a-personal-banker-per-customer) · [6. Sessions: ordered sagas with built-in state](#messaging-service-bus/h-6-sessions-ordered-sagas-with-built-in-state) · [10. Throughput, throttling and the bill](#messaging-service-bus/h-10-throughput-throttling-and-the-bill)

### Q255. Poison amendments in an ordered portfolio session

> **Scenario.** A wealth manager's trade change stream uses one Service Bus session per portfolio. One badly formed change retries for 40 minutes and blocks the whole portfolio. Then it dead-letters, and later changes apply without it and corrupt positions. How should you handle poison messages (messages that always fail) when order matters?

> **The idea:** A **poison message** fails every time, so retrying only blocks the queue. Skipping it can be worse when later messages depend on it.

#### Architectural answer

**1. Root cause / core challenge**

There are two failures, and the second is worse.

**The consumer retries a permanent error.** A badly formed amendment fails the same way every time. Yet it got `MaxDeliveryCount` deliveries (default 10), and each one waited out a lock or a retry delay. 10 × about 4 minutes is roughly 40 minutes (illustrative). Because the session is ordered, nothing behind it moved.

**The team treats dead-lettering as solving the problem. In fact it leaves a gap.** Learn says it clearly. When the delivery count is exceeded, the message moves to the DLQ (dead-letter queue). Learn then says "and the receiver continues receiving subsequent messages from the session." The broker did its job.

The consumer did not know which amendment should come next. So it applied amendment n+1 to data that was missing n.

The broker's own numbers cannot catch this. `SequenceNumber` has no gaps for each queue or partition, not for each session. So other portfolios' messages fill the gaps. Sending the message again from the DLQ does not restore the order either. Learn says a resubmitted message gets a new sequence number and loses its place.

To prove it:

- The dead-lettered message shows `MaxDeliveryCountExceeded`. The logs show the same deserialisation (reading the data) or validation error 10 times. That points to a failure that happens every time.
- Compare the positions with the order-management system. They start to differ at that amendment.

**2. Production architectural fix**

1. **Stop the damage from spreading.** Stop applying amendments for that portfolio. Rebuild the positions from the last good snapshot. Replay the amendments in order, with the bad one corrected. Check other portfolios for the same pattern.
2. **Sort the error before you retry.**
   - Read and check the message before you change anything.
   - Permanent errors (schema, validation, unknown instrument) get **no retries**. Dead-letter them at once. Put the exception type in `DeadLetterReason` and the details in the description, as Learn recommends.
   - Temporary errors get a few short retries, then the stop described below.
3. **Stop the line. Do not skip.** When an ordered message is dead-lettered, write `{Status: Blocked, BlockedAt: n, LastApplied: n-1}` to session state with `SetSessionStateAsync`. Session state holds up to 256 KB on Standard and 100 MB on Premium.
   - Defer (set aside) each later message in that session with `DeferMessageAsync`. Add its sequence number to session state. Never keep it only in memory.
   - Deferred messages stay in the queue. Learn says they do not expire until someone tries to receive them.
   - Only this portfolio waits. All other sessions keep moving. This is the fail-closed choice (when unsure, stop), for the reasons in [Q238](#sa-m05/h-q238-fail-open-authorisation-fallback-exposes-bookings).
4. **Find gaps yourself.** The producer puts a number with no gaps, `AmendmentNo`, on each amendment in a portfolio. The consumer applies a message only if `AmendmentNo == LastApplied + 1`:
   - a lower or equal number is a duplicate, so complete it;
   - a higher number means a gap, so block as above.

   This also catches lost, wrongly routed or reordered messages, not only poison (always failing) ones.
5. **Repair, then continue in order.**
   - An alert calls the operations desk.
   - A repair tool sends the corrected amendment n into the same session. Then it sends a `Resume` control message.
   - The session owner applies n. It receives the deferred messages by sequence number, in `AmendmentNo` order, and applies them. Then it clears `Blocked`.
6. **Add safety rules.**
   - Contract tests on the message schema at the producer.
   - An alert on any session blocked for more than a few minutes.
   - A runbook (written steps) with the repair tool.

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

- **Blocking makes one portfolio wait.** That is the right price when positions depend on order. [Q203](#sa-m05/h-q203-compensations-that-can-never-succeed) shows what it costs when steps are applied wrongly and can then never succeed.
- **Session state and deferral add code paths.** Test a restart while the deferred messages are being processed.
- **Skipping and fixing later is only safe when the order of amendments does not matter.** An example is separate fee changes.
- **How much you keep in order decides how much gets blocked.** A smaller scope, such as per trade, would block less ([Q251](#sa-m06/h-q251-whale-customer-serialised-on-one-session)).

#### Follow-up question and quick answer

> **Follow-up:** The desk says that a portfolio blocked for an hour is not acceptable. Can you skip the bad amendment?
>
> **Quick answer:** Only when later amendments do not depend on it. Keep order per trade, not per portfolio, so a bad amendment blocks only one trade. Otherwise, repair faster with instant alerts and a repair tool. But never apply amendments across a gap.

> 🔗 **Go deeper:** [The wedged partition: skip, park or stop the line?](#messaging-failures/h-the-wedged-partition-skip-park-or-stop-the-line) · [Transient vs permanent: the classification table](#messaging-failures/h-transient-vs-permanent-the-classification-table) · [A safety net: make consumers tolerant of disorder](#messaging-delivery/h-a-safety-net-make-consumers-tolerant-of-disorder)

### Q256. Deferred sequence numbers lost in a rolling deploy

> **Scenario.** An insurer's claims consumer sets aside (defers) Service Bus messages that arrive out of order. It keeps their sequence numbers in memory until the missing step arrives. After a rolling deployment, 12,000 deferred messages are stuck and expire unread. What did the design miss? How do you make deferral survive restarts?

> **The idea:** A **deferred** message stays in the queue but isn't delivered normally. You must remember its sequence number somewhere that survives a restart.

#### Architectural answer

**1. Root cause / core challenge**

When you defer a message, you must keep track of it yourself. A deferred message stays in the main queue, but normal receives no longer return it. Learn says the owner "is responsible for remembering the sequence number". You only get the message back by receiving it with that number.

The consumer kept the number in the program's memory. Each pod (running copy of the app) that the rolling deployment replaced took its list with it. Nothing else in the system knew the 12,000 numbers.

The end of the scenario is also wrong, and this matters. Learn says deferred messages do not expire or move to the dead-letter queue until a client tries to receive them by sequence number. The TTL (time-to-live) check only runs at that moment. So they stay for ever and use up quota.

They are also easy to miss. `ActiveMessageCount` includes deferred messages. So dashboards show a 12,000-message backlog that no receiver can ever empty. An autoscaler that reads the active count would keep adding pods that find nothing to do.

To prove it, peek the queue from the lowest sequence number. Peek returns deferred messages too. In .NET, `ServiceBusReceivedMessage.State` shows `Deferred`. Group them by claim ID and chart their enqueue times (when they entered the queue). They stop at the times when the deployment replaced the pods.

**2. Production architectural fix**

1. **Recover in two passes.**
   - Pass 1: peek every `Deferred` message. Copy its body and properties into a recovery table. This does not change or remove anything.
   - Pass 2: call `ReceiveDeferredMessagesAsync` in batches. Send the messages through the resequencer (the part that puts them back in order).
   - Copy first, because this receive triggers the expiry check. A message past its TTL is then dead-lettered (if dead-lettering on expiry is on) or dropped. After that, your copy is all you have.
2. **Store the deferral list durably, next to the lock.**
   - On a queue with sessions, keyed by claim, store the list in **session state**. Learn designed session state for this. A new processor that takes the session can continue "partially completed work". The size limit is one message: 256 KB on Standard, 100 MB on Premium.
   - Without sessions, use a `DeferredSteps` table keyed on (`ClaimId`, `Step`) that holds the sequence number.
   - In both cases, write the record *before* you call defer. A crash between the two leaves a record for a message that was never deferred. `ReceiveDeferredMessagesAsync` then throws with reason `MessageNotFound`. Treat that as "it will be delivered normally". The opposite order would lose track of a message with no warning.
3. **Run a check at startup and every few minutes.** Peek for `Deferred` messages that have no matching record and are older than a few minutes (illustrative). Then add records for them.
4. **Limit the wait.** If the missing step has not arrived after N hours, receive the deferred messages and dead-letter them with a reason such as `SequenceGapTimeout`. Then open a case for a claims handler.
5. **Add your own measure.** Service Bus has no metric for deferred messages. Publish the number of records and the age of the oldest one, and alert on both.
6. **Ask if you need deferral at all.** For a resequencer, this design is often simpler: receive, write the step into a buffer table and complete the message. Process the step when the gap is filled. That table is an inbox ([Q217](#sa-m05/h-q217-inbox-table-for-a-scaled-out-points-consumer)). You can query it, back it up and alert on it.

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
| Session state | Changes together with session ownership, no extra store | Needs an entity with sessions on. State counts towards the entity's quota and needs clean-up. |
| Tracking table | Works without sessions, easy to query | A second store, plus the gap between write and defer that the check must cover |
| Buffer table, no deferral | You can see everything, simplest recovery | Messages leave the broker, so the table needs backup and its own keep-for period |

Use defer only when the message must stay in the broker. Otherwise choose the buffer table.

#### Follow-up question and quick answer

> **Follow-up:** Can you just abandon out-of-order messages, or schedule them to be sent again, instead of deferring?
>
> **Quick answer:** Abandoning raises the delivery count. So with a long gap the message is dead-lettered after 10 attempts by default, and until then it loops very fast. Learn's own version is to defer, and put the sequence number in a scheduled message that wakes you later. That survives a restart, because the reminder lives in the broker. But you still need a timeout for gaps that never fill.

> 🔗 **Go deeper:** [Settlement: every message needs an ending](#messaging-service-bus/h-settlement-every-message-needs-an-ending) · [Sessions: a personal banker per customer](#messaging-service-bus/h-sessions-a-personal-banker-per-customer) · [A safety net: make consumers tolerant of disorder](#messaging-delivery/h-a-safety-net-make-consumers-tolerant-of-disorder)

### Q257. Receive-and-delete jobs lost in a node-pool upgrade

> **Scenario.** A video platform switched its video converting workers from peek-lock to receive-and-delete, and Service Bus speed nearly doubled. After an AKS node pool upgrade, 18,000 jobs disappeared with no errors and no dead letters. Which delivery guarantee did the team give up? How do you get the speed back safely?

> **The idea:** **Receive-and-delete** removes a message as soon as it is sent to you. It is faster, but if the worker stops, the message is gone.

#### Architectural answer

**1. Root cause / core challenge**

The team changed **at-least-once** delivery (never lost, but maybe repeated) into **at-most-once** (never repeated, but maybe lost). In receive-and-delete mode, Learn says a message "is consumed as soon as the broker puts it onto the wire". From that moment, the only copy is in the pod's memory.

The upgrade cordoned (closed to new pods) and drained (emptied) the nodes. Each removed pod got SIGTERM (a polite stop signal). Then it got SIGKILL (a forced stop) after the grace period (30 s by default in Kubernetes). Two kinds of job were lost:

- **In-flight jobs** (being worked on). A transcode takes minutes, so almost every running job was cut off.
- **Prefetched jobs.** Learn says clearly that in receive-and-delete mode, messages in the prefetch buffer are no longer in the queue. If the application stops first, they are "irrecoverable" (gone for good).

Example numbers (illustrative): 90 pods with a prefetch of 200 hold 18,000 jobs that the broker already counts as delivered.

There were no errors and no dead-letters, because from the broker's side nothing failed. Dead-lettering needs a lock that expires or a TTL. Receive-and-delete has neither.

Ask where the doubled throughput came from. For jobs that take minutes, the time to settle a message is tiny. The "throughput" was mostly workers collecting work in advance. That moved the backlog out of a durable (safe) queue into memory that is easily lost.

To prove it, take the job IDs that were sent, from the producer's log or the upload table. Find the ones with no rendition (output video) written. Then chart the gaps against the drain times in the Kubernetes events.

**2. Production architectural fix**

1. **Reconcile** (compare and fill gaps). Send again every upload that has no rendition. Use a `MessageId` built from the data, such as `{videoId}.{profile}`. Then duplicates are easy to find ([Q211](#sa-m05/h-q211-dual-writes-that-lose-and-invent-orders)).
2. **Go back to peek-lock, and size the receiver to the work.**
   - Keep prefetch near zero for long jobs. A prefetched message's lock timer starts when it enters the buffer.
   - Set `MaxConcurrentCalls` to the number of encoder slots.
   - Set auto lock renewal longer than the longest job.
   - AMQP sends several settlements without waiting for each one. So completing a message costs very little compared with a transcode.
3. **Better for long jobs: claim, then complete.** Receive in peek-lock and insert a `Jobs` row with a unique key on (`videoId`, `profile`). Complete the message within milliseconds. Workers then lease (borrow for a time) rows from the table and send a heartbeat (a regular "still alive" signal). An expired lease is run again. The broker lock never has to last longer than the job, and a killed pod loses only its lease. This is [Q202](#sa-m05/h-q202-crash-safe-payout-steps-and-idempotent-transfers)'s rule: save what you plan to do before you do it.
4. **Shut down cleanly.**
   - On SIGTERM, call `StopProcessingAsync` so no new work is taken.
   - Let running jobs finish, or save progress for each segment so a restart can continue.
   - Set `terminationGracePeriodSeconds` and the host's `ShutdownTimeout` long enough for that.
5. **Make upgrades gentle.**
   - A PodDisruptionBudget (a rule on how many pods can be down) limits how many workers drain at once.
   - The AKS node drain timeout defaults to 30 minutes. Set it longer than the grace period.
   - Use a surge (extra temporary nodes) such as 33% for production, as AKS guidance suggests.
   - Learn warns about upgrades that the platform starts itself. They begin in June 2027 for clusters on unsupported versions, and they can override a blocking PDB. So the PDB cannot be your only protection.
6. **Add safety rules.**
   - An architecture test that fails on `ServiceBusReceiveMode.ReceiveAndDelete`, except for an approved list of feeds where loss is acceptable, such as telemetry and presence.
   - A nightly check that compares jobs sent with jobs completed.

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
| Peek-lock with long renewal | Simple, at-least-once | Locks are renewed for minutes. A lost lock means a duplicate transcode. |
| Claim-then-complete table | Short locks, can continue after a stop, easy to query | A jobs store, leases and clean-up to run |
| Receive-and-delete | Fewest round trips | At-most-once. Fine only when losing a message is acceptable. |

Duplicates are the price of at-least-once. Make writing the rendition idempotent (safe to repeat), for example with a blob path keyed by video and profile.

#### Follow-up question and quick answer

> **Follow-up:** Surely a large prefetch with peek-lock would have kept the throughput and stayed safe?
>
> **Quick answer:** It stays at-least-once, but it fails in a different way. Locks start counting down in the buffer. With jobs that take minutes, prefetched locks expire. Those messages are delivered again until they are dead-lettered with `MaxDeliveryCountExceeded`. For long jobs, keep prefetch near the concurrency level. Scale out with more pods, not bigger buffers.

> 🔗 **Go deeper:** [At-most-once: ack first](#messaging-delivery/h-at-most-once-ack-first) · [Prefetch: the hidden lock timer](#messaging-service-bus/h-prefetch-the-hidden-lock-timer) · [5. Locks, renewal and prefetch: the sale-day fix](#messaging-service-bus/h-5-locks-renewal-and-prefetch-the-sale-day-fix)

## Service Bus dead-lettering, duplicate detection, partitioning and platform changes (Q258–Q268)

A **dead-letter queue** holds messages that couldn't be delivered or processed. These cases cover it, along with repeats, partitions and security.

### Q258. Owned redrive for 220,000 dead-lettered refunds

> **Scenario.** After fixing a currency conversion bug, an airline engineer sends 220,000 dead-lettered Service Bus messages straight back into the live queue. Refunds are paid twice, still-broken messages return to the dead-letter queue, and the live backlog doubles. How do you design a safe resend process with a clear owner?

> **The idea:** A dead-letter queue holds different failures mixed together. Sort them first, decide which are safe to send again, then resend slowly.

#### Architectural answer

**1. Root cause / core challenge**

The replay treated the dead-letter queue (DLQ) as one pile. In fact it held several different groups of messages. It skipped the three checks that a redrive (sending failed messages again) needs:

- **Classification** (sorting by type). The DLQ held the currency-conversion failures. It also held poison messages, `TTLExpiredException` messages and `MaxDeliveryCountExceeded` messages from unrelated faults. Everything that was not fixed went round again. At the default max delivery count of 10, each one cost up to 10 more attempts on the live consumers before it was dead-lettered again.
- **Idempotency** (safe to repeat). Some refunds had already happened. The payment call may have run before the conversion step failed. An agent may have refunded customers by hand during the incident. An earlier partial resend may also have run. Learn notes that a resend from the portal sends a copy and leaves the original in the DLQ. So a second resend makes a duplicate. With no idempotency key on the refund, each replay paid again.
- **Rate.** 220,000 messages arrived at once, ahead of live traffic. The backlog doubled, and today's refunds waited behind last week's.

To prove it:

- Group the DLQ by `DeadLetterReason`, `DeadLetterErrorDescription` and exception type. The currency group should be only part of the 220,000.
- Match the double refunds with the refund ledger. The time of the first refund should be earlier than the time the message was dead-lettered.

**2. Production architectural fix**

1. **Contain.**
   - Stop the replay.
   - Add an idempotency check to the refund handler now. Use a unique key on (`bookingId`, `refundId`), saved together with the ledger row ([Q215](#sa-m05/h-q215-idempotency-keys-for-a-timed-out-debit), [Q217](#sa-m05/h-q217-inbox-table-for-a-scaled-out-points-consumer)).
   - Ask finance to reverse the double refunds.
2. **Copy out before you touch anything.** Peek the DLQ, which changes nothing, into a triage (sorting) table. Include reason, description, `MessageId`, enqueued time, subject and payload version. The DLQ ignores TTL and never cleans itself, so nothing is lost while you sort.
3. **Classify** into `FixedBug`, `Transient` (temporary), `Poison` and `Stale`. Only `FixedBug` may be replayed. `Poison` goes to the team that owns it. `Stale` goes to a manual review. For example, a refund older than the time the fare rules allow (illustrative) needs a person.
4. **Redrive with a tool, not by hand.**
   - The job receives the allowed messages from the DLQ in peek-lock.
   - It copies the body, **the original `MessageId`**, `CorrelationId` and application properties. It adds `redriveBatch`, `originalEnqueuedUtc` and `originalDlqReason`.
   - It sends to a separate **replay queue**, then completes the DLQ copy.
   - A crash between send and complete causes a second send. The kept `MessageId` and the idempotent handler deal with it.
5. **Limit the speed and be ready to stop.**
   - A token bucket (a rate limiter) sized from the consumer's spare capacity, for example 100 messages a second (illustrative).
   - Replay consumers run with low concurrency, so live traffic never waits behind them.
   - The job stops itself if the failure rate of a batch goes above a limit.
6. **Do a small test first.** Replay 100 messages, check the refunds against the ledger, then increase.
7. **Give it an owner.**
   - The service team owns the tool and the runbook (written steps).
   - Only the tool's managed identity (an Azure account for the app) has Data Receiver on the DLQ and Data Sender on the replay queue.
   - On-call starts a batch with a second person approving. Every batch is recorded: who ran it, which group, how many, and the result.
   - Avoid resending from the portal at large scale. A resend from a subscription's DLQ sends the copy to the **topic**, so every subscription gets it.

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

- **Speed or safety.** Sorting and test runs add hours. The other choice is a double-refund cost in money and trust.
- **Replay queue or live queue.** A separate queue protects live speed, but it needs its own consumers and alerts.
- **Keeping the same `MessageId`** helps idempotency. But it will not trigger the broker's duplicate detection for messages dead-lettered long ago, because the time window (10 minutes by default) has passed. The consumer's key does the real work.
- **Ordering.** A replayed message gets a new sequence number. On entities with sessions, Learn warns that its order relative to the rest of the session is lost.

#### Follow-up question and quick answer

> **Follow-up:** Why not set max delivery count very high so nothing reaches the DLQ at all?
>
> **Quick answer:** Then a poison message is retried thousands of times. It wastes consumer capacity and, with sessions, blocks its session. The DLQ is the right place for messages that cannot be processed. What was missing was a safe way to get them out.

> 🔗 **Go deeper:** [4. The Service Bus DLQ drain and replay job](#messaging-failures/h-4-the-service-bus-dlq-drain-and-replay-job) · [Dead-letter queues: the lost-property office](#messaging-failures/h-dead-letter-queues-the-lost-property-office) · [Transient vs permanent: the classification table](#messaging-failures/h-transient-vs-permanent-the-classification-table)

### Q259. Auto-forwarded results lost to a transfer dead-letter queue

> **Scenario.** A national exam board sends results from one central Service Bus queue into regional queues with auto-forwarding. A pipeline deleted and recreated one regional queue. Results then stopped arriving there for three days, but no dead-letter queue the team watched showed anything. Where did the messages go? What monitoring was missing?

> **The idea:** Auto-forwarding can fail at the sending side. Those messages go to a separate transfer dead-letter queue on the source, which needs its own monitoring.

#### Architectural answer

**1. Root cause / core challenge**

The messages are on the **source** (sending) side, in a subqueue that nobody watched. A queue has only one `ForwardTo` setting. So a fan-out (one copy to many places) like this really goes through a forwarding entity for each region. In practice that is one subscription per region on the central topic.

Learn's dead-letter page says this. When a message cannot be forwarded, it goes to the **transfer dead-letter queue of the source entity**, not to the destination. That path is `<source>/$Transfer/$DeadLetterQueue`, or `SubQueue.TransferDeadLetter` in .NET. The auto-forwarding page only says "its dead-letter queue", so check both subqueues. Learn lists these causes:

- the destination is deleted or disabled;
- the destination is over its maximum size;
- the chain of forwards is longer than four hops.

There are also two smaller traps:

- If the new queue has sessions turned on, forwarded messages without a session ID are dead-lettered on the source.
- Learn does not say whether forwarding connects again by itself to a new entity with the same name. Treat that as unknown, and set `ForwardTo` again yourself.

The team watched the DLQs of the regional queues, which saw nothing. Metrics did not help either:

- The destination's **Incoming Messages** records nothing when the destination is deleted or disabled.
- `TransferDeadLetterMessageCount` is a live count on the entity. It is not an Azure Monitor platform metric.

So the region simply went quiet. Messages that were inside the regional queue when it was deleted were lost with it. The transfer DLQ cannot return those.

To prove it:

- `az servicebus topic subscription show ... --query "{fwd:forwardTo, counts:countDetails}"` shows the transfer DLQ count going up.
- Peek the transfer DLQ. Read `DeadLetterReason` and `DeadLetterErrorDescription` to see which cause applied.
- `AZMSOperationalLogs` shows the **Delete Queue** and **Create Queue** events that start the gap.

**2. Production architectural fix**

1. **Recover.**
   - Fix the cause. The queue must exist, be on, have the right session setting and size, and `ForwardTo` must be set.
   - Move the messages from the transfer DLQ into the regional queue at a limited rate, keeping `MessageId`. The DLQ ignores TTL, so all three days of messages are still there.
   - Compare with the results database, and send again what was deleted inside the old queue.
2. **Stop pipelines from deleting entities that hold data.**
   - Deploy entities declaratively (describe the end state in files). Bicep's default incremental mode does not delete resources that are missing from the template.
   - Ban delete-and-recreate steps.
   - Run what-if (a preview of changes) in the pipeline. Block any change that would replace an entity until someone approves it.
   - Deploy the destination before the forwarding source. Learn requires the destination to exist when the source is created.
3. **Monitor the right things.**
   - **Transfer DLQ count for each forwarding entity.** A small poller reads the live properties and publishes a custom metric. Learn warns that these counts are expensive to fetch. So check at a modest pace, for example once a minute (illustrative). Alert on any value above zero.
   - **Arrival rate for each region.** Alert when a regional queue's **Incoming Messages** falls to zero while the source keeps receiving.
   - **An end-to-end heartbeat.** A test message for each region every few minutes, which the regional consumer checks. It catches every kind of failure, including ones you have not thought of.
   - **Management alerts** on Delete Queue and Create Queue for production namespaces.
4. **Add a drift check** (finding differences from the plan). A nightly job compares each source's `forwardTo` and each destination's properties with the IaC (infrastructure written as code).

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

- **Auto-forwarding or your own relay.** Forwarding needs no code and runs inside the broker. Learn says each forwarded message is billed as one operation. A relay that you run yourself reports its own errors and metrics, but it is code you must own.
- **A heartbeat for each region** costs a few messages an hour (illustrative). It gives the only signal that does not depend on how the failure happens.
- **Locking down pipelines** slows real entity changes. Use expand-and-contract instead of delete-and-recreate: make a new queue, switch forwarding, then remove the old one.

#### Follow-up question and quick answer

> **Follow-up:** Would Service Bus geo-replication or Geo-Disaster Recovery have protected against this?
>
> **Quick answer:** No. Deleting an entity is a valid management change, and both features copy the entity settings to the other region. So expect the delete to happen on the secondary too (check the current docs). This is a failure of safe operations. The protection is deployment safety rules, monitoring per entity and a trusted data source you can replay from.

> 🔗 **Go deeper:** [Auto-forwarding and chaining](#messaging-service-bus/h-auto-forwarding-and-chaining) · [13. Monitoring: you can't look inside, so instrument around it](#messaging-service-bus/h-13-monitoring-you-can-t-look-inside-so-instrument-around-it) · [Dead-lettering](#messaging-failures/h-dead-lettering)

### Q260. Duplicate shipments despite duplicate detection

> **Scenario.** A clothing shop turns on Service Bus duplicate detection on its order queue. Yet a 3-minute network problem still causes 900 duplicate shipments, and the broker reports no rejected duplicates. What is the root cause? How must senders set message IDs for this feature to work?

> **The idea:** Duplicate detection compares only the `MessageId` you set. A new ID for each retry makes every attempt look new.

#### Architectural answer

**1. Root cause / core challenge**

Duplicate detection compares only one thing: the **`MessageId` that your application sets**. Learn says "no other parts of the message" are checked. The likely fault is that the producer gave each *attempt* a new ID. For example, it set `MessageId = Guid.NewGuid()`, or built a new `ServiceBusMessage` inside its own retry loop.

During the blip, sends were saved, but the replies that confirmed them were lost. The producer did not know, so it retried with new IDs. The broker correctly saw new messages.

Learn advises you to tie the ID to the business data, so that it can be "predictably reconstructed" after a failure. Its example is a purchase-order number plus the message subject. The .NET client will not do that for you. `MessageId` is whatever the application sets.

"No rejected duplicates" proves nothing. Even when duplicate detection works, Learn says the send is reported as **accepted**, and the copy is dropped silently. There is no rejection to see. The only sign in the broker is that Incoming Messages is higher than Outgoing Messages. Learn lists duplicate detection among the reasons for that gap.

Check the other two sources too, because a blip causes them as well:

- **The consumer receives again.** A broken connection loses message locks. Shipments that were created but not yet completed are delivered again with the *same* `MessageId` and a higher `DeliveryCount`. Duplicate detection only works on sends, so it never sees these.
- **Duplicates from earlier in the chain.** Checkout created two orders because the client retried without an idempotency key ([Q215](#sa-m05/h-q215-idempotency-keys-for-a-timed-out-debit)). As far as the broker knows, these are two real orders.

To prove which one it is, take each duplicated order. From the consumer logs, list the source messages' `MessageId`, `EnqueuedTime` and `DeliveryCount`.

- Different IDs for the same order point to the producer.
- The same ID with a delivery count above 1 points to the consumer.
- The same ID enqueued with a gap longer than the window points to the window size.

**2. Production architectural fix**

1. **Build the ID from the data** so it is always the same. Use the business key and the event type, for example `{orderId}.ship-requested`. Set it once, when you record that you plan to send (the outbox row in [Q211](#sa-m05/h-q211-dual-writes-that-lose-and-invent-orders)). Use it again on every attempt.
2. **Size the window to the longest retry period, not the blip.**
   - The default is 10 minutes, the minimum 20 seconds and the maximum 7 days. You can change the window later, but you can only turn the feature on when you create the entity.
   - The window must cover the longest gap between the first send and the last resend. That includes an outbox relay (the job that sends outbox rows) that restarts after an outage.
   - A bigger window costs throughput. So choose hours (illustrative) only if your relay can fall that far behind.
   - On partitioned entities, a message is unique by `MessageId` plus partition key. So that key must also be built the same way every time.
3. **Make the consumer idempotent** (safe to repeat). This is the real guarantee. Put a unique key on `Shipments(OrderId)`, or save an inbox row together with the shipment ([Q217](#sa-m05/h-q217-inbox-table-for-a-scaled-out-points-consumer)). This handles messages delivered again and anything outside the window.
4. **Measure duplicates yourself.**
   - At the producer, count the resends after an unknown result.
   - At the consumer, count the inbox unique-key errors.
   - Alert on the gap between Incoming and Outgoing Messages for each entity.
   - Every night, check the shipments per order.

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
| `MessageId` built from data | The broker drops producer retries | You must design IDs for each event type. If two different messages get the same ID, a real one is dropped. |
| Longer window | Covers slow relays and replays | Lower throughput on the entity. It still does not protect the consumer. |
| Consumer idempotency | Covers every source of duplicates | A unique index or inbox on the write path |

If the consumer is idempotent, duplicate detection only saves wasted work. It is no longer your main protection.

#### Follow-up question and quick answer

> **Follow-up:** Two different events for the same order have the same order ID. How do you stop detection from dropping the second one?
>
> **Quick answer:** Put the event type into the ID. Add a version too, if the same event can really happen again, for example `{orderId}.address-changed.{revision}`. The ID must name *this one action*, not the whole order. Otherwise you replace duplicates with silent loss.

> 🔗 **Go deeper:** [Duplicate detection: a bouncer with a short memory](#messaging-service-bus/h-duplicate-detection-a-bouncer-with-a-short-memory) · [1. Give every message a deterministic identity](#messaging-delivery/h-1-give-every-message-a-deterministic-identity) · [The rules for idempotency keys](#messaging-delivery/h-the-rules-for-idempotency-keys)

### Q261. Random partition keys that defeat duplicate detection

> **Scenario.** A telecom's partitioned Service Bus queue had working duplicate detection. Then a developer set PartitionKey to a random value to spread load. Duplicate phone credit top-ups came back at 0.2% of volume. Why did this change break duplicate removal? How do you choose partition keys?

> **The idea:** On a partitioned queue or topic, each partition remembers its own message IDs. A random partition key sends repeats to different partitions.

#### Architectural answer

**1. Root cause / core challenge**

On a partitioned entity (split into parts), duplicate detection does not cover the whole entity. Each partition keeps its own history. Learn says that with partitioning on, `MessageId+PartitionKey` decides if a message is unique, not `MessageId` alone.

Before the change, the producer set no key. With duplicate detection on and no `SessionId` or `PartitionKey`, Learn says the `MessageId` itself becomes the partition key. A resend of top-up `T-981` went to the same partition, was found in its history and was dropped.

After the change, each send attempt got a new random key. A resend after a timeout, or a relay resend after a crash, went to a different partition. That partition had never seen `T-981`.

A Standard partitioned entity always has 16 partitions. So a resend escapes detection about 15 times in 16. The 0.2% is simply your resend rate becoming visible.

The change also gained nothing. Hashing a `MessageId` (turning it into a number) already spreads messages evenly. So the random key added no balance and removed the protection.

To prove it:

- Match the duplicate credits on `MessageId`. Each pair should have two different `PartitionKey` values. The consumer can read them from `ServiceBusReceivedMessage.PartitionKey`.
- Match the time of the first copy with a producer timeout or a relay restart.
- Confirm that no pair has the same key.

**2. Production architectural fix**

1. **Stop the harm.** Remove the random key with a hotfix (urgent small release). Reverse the duplicate credits from the ledger using the top-up ID.
2. **Make the consumer the real guard.** Insert `MessageId` into an inbox table, under a unique key, in the same transaction as the credit ([Q217](#sa-m05/h-q217-inbox-table-for-a-scaled-out-points-consumer)). The broker's de-duplication only covers resends inside its window (10 minutes by default, 20 seconds to 7 days). [Q202](#sa-m05/h-q202-crash-safe-payout-steps-and-idempotent-transfers) and [Q211](#sa-m05/h-q211-dual-writes-that-lose-and-invent-orders) explain this.
3. **Use one rule for keys.** A partition key must come only from the message's business identity, so every retry gets the same value. Never use random values, timestamps or attempt counters. Then choose in this order:
   - **No key.** Duplicate detection then uses a `MessageId` built from the data (the top-up ID). This gives the best spread and working de-duplication. Use it unless a case below applies.
   - **A business key, such as the subscriber ID,** when related messages must be in the same partition: for transactions, or sessions for ordering. Accept the risk that one very active subscriber overloads one partition.
   - **A fixed hash bucket,** such as `hash(subscriberId) % 64`, if one business key is too busy. Retries still get the same bucket.
4. **Follow the session rule.** On an entity with sessions, `SessionId` works as the partition key. If you set both, they must be the same. Otherwise Service Bus returns an invalid-operation error.
5. **Be careful with batching** (sending many at once). Learn advises against using de-duplication, batching and partitioning together. A batch to a partitioned entity must share one `PartitionKey`.
6. **Add a safety rule.** A unit test on the sender sends the same top-up twice. It checks that both the `MessageId` and the `PartitionKey` match.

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
| None (MessageId) | Even | Yes | No | None for messages that do not depend on each other |
| Subscriber ID | Uneven | Yes | Yes | One big account overloads a partition |
| Hash bucket | Even | Yes | Per bucket only | More complex. Changing the buckets is a migration. |
| Random | Even | No | No | Never use it |

Any key, including the automatic `MessageId` key, ties a message to one partition. That reduces availability when a partition is down ([Q262](#sa-m06/h-q262-pinned-partition-keys-during-a-partition-outage)).

#### Follow-up question and quick answer

> **Follow-up:** Why not just make the duplicate-detection window 7 days and keep the random key?
>
> **Quick answer:** Because the window is not the problem. The history is kept per partition. So a resend that goes to another partition is never compared, however long the window is. A longer window also costs throughput, because every send is compared with more IDs. Fix the key, and keep the inbox as the guarantee.

> 🔗 **Go deeper:** [Duplicate detection: a bouncer with a short memory](#messaging-service-bus/h-duplicate-detection-a-bouncer-with-a-short-memory) · [3. Sending: one client, deterministic IDs, properties for routing](#messaging-service-bus/h-3-sending-one-client-deterministic-ids-properties-for-routing) · [4. Duplicate detection as a second net](#messaging-outbox/h-4-duplicate-detection-as-a-second-net)

### Q262. Pinned partition keys during a partition outage

> **Scenario.** A partition had a short outage on a partitioned Service Bus topic. A ticket company's sends for some event IDs failed for 6 minutes while others worked. The sender's fallback simply dropped the failures. Why did the broker not avoid the bad partition? How should the sender and key design handle it?

> **The idea:** A partition key pins a message to one partition, even when that partition is unavailable. The sender must keep failed sends and retry them.

#### Architectural answer

**1. Root cause / core challenge**

A partition key tells the broker to put a message in one place. The broker keeps to that even when the place is down. Learn says it clearly:

- With a key, Service Bus puts all messages with that key in the same partition. And "if the partition is temporarily unavailable, Service Bus returns an error".
- Without a key, it hands out messages round-robin (to each partition in turn). If the chosen partition is unavailable, it gives the message to another one, so the send works.

The producer used the event ID as the key. So the event IDs that hashed to the broken partition failed, and the others worked. In a Standard entity with 16 partitions, about 1 in 16 event IDs would be affected (illustrative). Two hidden keys often surprise teams:

- **Duplicate detection.** With it on and no key set, `MessageId` becomes the key. Removing `PartitionKey` alone does not free you.
- **Sessions.** `SessionId` always works as the key.

The real fault is the fallback. The SDK's default policy retries up to three times, waiting longer each time, with a 60-second timeout for each attempt. A 6-minute outage lasts longer than that. The code then threw the message away. The service was unavailable only briefly. But the design lost data for good.

To prove it:

- Group the producer's send failures by event ID. During the outage, the same IDs should fail on every attempt. All other IDs should show zero failures.
- Check the topic's `ServerErrors` metric and Resource Health for that time. Learn notes that Resource Health can show an unhealthy period a few minutes longer than the real one.

**2. Production architectural fix**

1. **Recover the dropped messages.** Rebuild the failed sends from logs or source tables. Publish them again with their original `MessageId`s.
2. **Never drop: save before you send.** Write the event to an outbox (a table of messages to send) in the same transaction as the business change ([Q211](#sa-m05/h-q211-dual-writes-that-lose-and-invent-orders)). A failed send leaves the row unsent. The relay then retries for as long as it takes, with growing, limited and slightly random waits ([Q239](#sa-m05/h-q239-retry-amplification-across-five-layers)). Without a database, a durable buffer on local disk is weaker but acceptable. A list in memory is not a fallback at all.
3. **Set a key only where the design needs one.**
   - Seat-map changes may have to apply in order per event, or travel in a transaction. These need the event ID as the key. Accept that they are tied to one partition, and let the outbox wait out the outage.
   - Notifications that do not depend on each other should have no key and no session. Turn off broker de-duplication on that topic too, and remove duplicates in the consumer's inbox. Then the broker can send around a broken partition.
   - Keep the client's try timeout above 15 seconds. Learn says that gives Service Bus time to move a message with no key to another partition. The default of 60 seconds is recommended.
4. **Know your tier.** In Basic and Standard, you choose partitioning per entity, and you always get 16 partitions. In Premium, you set partitioning when you create the namespace, with 1, 2 or 4 partitions. You cannot change it later. Every entity in the namespace is partitioned. The number of messaging units must be a multiple of the number of partitions.
5. **Add safety rules.**
   - Alert on the age of the outbox and on the producer's send-failure rate.
   - Add a fault test that makes sends fail for one range of keys, and checks that nothing is lost.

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

- **Sends with a key** give you ordering, transactions and broker de-duplication. But when a partition has a fault, some keys are unavailable. Learn describes this as the choice between availability and consistency, as discussed for Event Hubs.
- **Sends without a key** stay available but give up ordering. Without broker de-duplication, the consumer's inbox is the only guard against duplicates.
- **An outbox** adds delay, a relay to run and monitoring. It is the only option that hides the 6-minute fault from customers.
- **The Premium partition count** cannot be undone, so choose it before you go live.

#### Follow-up question and quick answer

> **Follow-up:** Could the producer switch to a second namespace instead of waiting?
>
> **Quick answer:** For messages with no key that do not depend on each other, yes, if consumers read both namespaces and remove duplicates. For keyed, ordered streams, no. Splitting one event's messages across two namespaces breaks the order you keyed for. Wait in the outbox, or move the whole stream on purpose with geo-replication.

> 🔗 **Go deeper:** [The four outcomes](#messaging-outbox/h-the-four-outcomes) · [Sessions: a personal banker per customer](#messaging-service-bus/h-sessions-a-personal-banker-per-customer) · [11. Monitor the outbox like a queue](#messaging-outbox/h-11-monitor-the-outbox-like-a-queue)

### Q263. Mixed partition keys inside a broker transaction

> **Scenario.** A clinic booking platform completes an incoming Service Bus message and sends two commands in one transaction. After moving to partitioned entities for more speed, 30% of these transactions fail with invalid operation errors. Which rule for transactions on partitioned entities did it break? Do you redesign the keys or the transaction?

> **The idea:** On a partitioned entity, one transaction can use only one partition. Every message in it must point to the same one.

#### Architectural answer

**1. Root cause / core challenge**

On a partitioned entity, a transaction lives on one partition. So every message in it must point to that partition. Learn gives these rules:

- Messages sent in a transaction must have a partition key: `SessionId`, `PartitionKey` or `MessageId`. A message with no key gets an invalid-operation exception.
- All messages in the same transaction must have the **same** key. Different keys get an invalid-operation exception.
- On partitioned entities, one transaction cannot send to different sessions.

The handler uses send-via (sending through one queue first). In a transaction across entities, the first entity touched becomes the transfer entity. It routes every later send (the SDK's transactions sample). `TransactionPartitionKey` picks the partition of that transfer queue.

Before the move, none of this applied. A non-partitioned entity has one broker, so any mix of keys worked. Now the two commands have their natural keys.

For example, `ReserveSlot` uses the clinic as the key, and `NotifyPatient` uses the patient. These can differ from each other and from the incoming booking's key. The 30% are the flows where the keys differ or one is missing.

The 70% work only because their keys happen to be the same. One example is a single-clinic booking where every message uses the booking ID as the key (illustrative).

To prove it:

- On every failure, log the incoming key and both outgoing `PartitionKey`/`SessionId` values.
- Group the failures by whether the three are equal. Every failure should have at least two different values or an empty one.
- Learn's diagnostic error logs (`AZMSDiagnosticErrorLogs`) record client errors for each entity. This confirms the error rate for each queue.

**2. Production architectural fix**

1. **Tonight: make the keys match.** Give the incoming message and both commands the booking ID as the key. Set `TransactionPartitionKey` to the same value. Complete first, so the incoming queue becomes the transfer entity. If either destination uses sessions keyed by clinic, it clashes with this fix. For that flow, go to step 2.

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

2. **Long term: make the transaction smaller.** Ask what the broker transaction protects. If the handler also writes to the booking database, it was never atomic (all or nothing). Learn says database calls do not join Service Bus transactions. So, in one database transaction, do three things. Record the incoming `MessageId` in an inbox table, apply the booking and write two outbox rows ([Q211](#sa-m05/h-q211-dual-writes-that-lose-and-invent-orders)). Then complete the message outside any broker transaction. The relay sends each command separately. Each one has a `MessageId` built from the data and the key its consumer needs: clinic, patient or none. If the message is delivered again, the inbox finds it and it is skipped.
3. **Add a safety rule.** Add a contract test that runs every handler against a partitioned test namespace. A development namespace without partitions will never show this bug.

**3. Key trade-offs**

| Option | Gains | Costs | Choose when |
|---|---|---|---|
| Use booking ID for all keys | Smallest change, keeps the broker's all-or-nothing behaviour | Later steps lose grouping by clinic. Busy bookings make hot keys. It clashes with clinic sessions. | The handler only routes and writes nothing to a database |
| Inbox + outbox | Each command has the key its consumer needs. The database and messages truly agree. | A relay to run, one extra step of delay, at-least-once delivery | The handler writes data, which is the usual case |
| Back to non-partitioned | No code change | Loses the throughput that the move was for | Throughput was never the real limit |

I would ship the key change tonight and move the flow to inbox and outbox this sprint.

#### Follow-up question and quick answer

> **Follow-up:** Why do the failing transactions not succeed when they are retried on the next delivery?
>
> **Quick answer:** Because the failure happens every time. The same keys give the same invalid-operation error on every delivery. Learn also says the SDK does not retry operations inside a transaction. Each message uses up its delivery count and is dead-lettered. So stop processing and fix the code. Do not raise `MaxDeliveryCount`.

> 🔗 **Go deeper:** [Transactions: atomic, but only inside the namespace](#messaging-service-bus/h-transactions-atomic-but-only-inside-the-namespace) · [8. Transactions: complete-and-send as one step](#messaging-service-bus/h-8-transactions-complete-and-send-as-one-step) · [The inbox: the outbox's twin](#messaging-outbox/h-the-inbox-the-outbox-s-twin)

### Q264. SBMP retirement stops legacy .NET Framework workers

> **Scenario.** On 1 October 2026, a government payroll system's old .NET Framework workers stop receiving from Service Bus, and the overnight pay run is at risk. Nobody changed anything. What happened? How do you restore service tonight? How do you find every other client with the same problem?

> **The idea:** Platforms retire old protocols and libraries. Code that hasn't changed can stop working on the retirement date, so keep a list of client versions.

#### Architectural answer

**1. Root cause / core challenge**

The platform changed, not the code. Learn says that the Service Bus Messaging Protocol (**SBMP**, an old protocol) "was also retired on September 30, 2026". On the same date Microsoft retired three client libraries: `WindowsAzure.ServiceBus`, `Microsoft.Azure.ServiceBus` and the Java `com.microsoft.azure.servicebus`. The retirements behave differently:

- **`WindowsAzure.ServiceBus`** "defaults to the retired" SBMP. A worker that never set a transport (protocol) has used SBMP for years. A Microsoft employee replied on the BizTalk retirement post that SBMP gateways in Azure stop working. That matches workers that suddenly cannot connect or receive.
- **The same library over AMQP** (the newer standard protocol) keeps working. Version 2.1 and later support AMQP 1.0, and Learn says applications "can continue to use these libraries with AMQP". But they get no fixes or security updates.
- **`Microsoft.Azure.ServiceBus`** already uses AMQP. It still works, but it is not supported.
- **The SB-Messaging adapter in BizTalk Server 2020** depends on SBMP. It needs Microsoft's hotfix to switch to AMQP.

The retirement was announced in 2023. So this was a failure of control: nobody owned the list of dependencies.

To prove it, check two things. The worker's connection string has no `TransportType`. Its errors start at the switch-off date. Senders that use the same library will be failing too. So check whether tonight's pay messages were ever put on the queue.

**2. Production architectural fix**

1. **Restore tonight with a configuration change.** Add `;TransportType=Amqp` to the connection string, or set `TransportType` in code. Learn says the rest of the application code stays the same. Do it for senders and receivers.
   - Open outbound ports 5671 and 5672, or use `AmqpWebSockets` on 443.
   - First try one worker (a canary) on a queue that does not handle pay.
2. **Before the pay run, test the differences that Learn lists.**
   - `OperationTimeout` is ignored.
   - `Receive(TimeSpan.Zero)` waits 10 seconds.
   - Only the receiver that received a message can complete it by lock token. Code that passes lock tokens between receivers will fail. The message is then delivered again and dead-lettered.
   - Message bodies now use the AMQP data types. Custom types still go through `DataContractSerializer`. Receive one message that was queued before the switch-off.
3. **Write the runbook** (the written steps).
   - Compare the pay-run input with what was queued. Send any missing messages again with `MessageId`s built from the data.
   - Watch the DLQ and lock-lost errors.
   - Agree on a go or no-go time with payroll operations. Keep the manual payment fallback ready.
4. **Within weeks, move to `Azure.Messaging.ServiceBus`** (7.21.0 at the time of writing), using Microsoft's migration guide. It targets .NET Standard 2.0, so it can run inside the existing .NET Framework worker. Check the lowest supported framework version in the package documentation. Start using managed identity (an Azure account for the app) at the same time, because the new client ignores extra connection-string settings.
5. **Find every other client.**
   - **Premium namespaces:** runtime audit logs (Premium only) have a `Protocol` field. Learn notes that old entries show `SBMP`, with `ClientIp` and `AuthKey`.

```kusto
// Premium only; columns are shape only, check your workspace schema
AZMSRuntimeAuditLogs
| where TimeGenerated between (datetime(2026-08-01) .. datetime(2026-10-01))
| where Protocol == "SBMP"
| summarize Ops = sum(Count), LastSeen = max(TimeGenerated)
    by _ResourceId, AuthKey, ClientIp
```

   - **Standard namespaces:** the connection metrics do not show the protocol. Instead, search code repositories and build output for the three retired packages. Search deployed servers for `Microsoft.ServiceBus.dll`. Search configuration for connection strings without `TransportType=Amqp`. Find an owner for each SAS policy name (a shared key).
   - **Then compare.** Check `IncomingMessages`/`OutgoingMessages` for each entity before and after 30 September. An entity that went quiet has a broken client.
   - **Last,** review the retirement notices in Azure Service Health and the BizTalk systems.

**3. Key trade-offs**

- **The AMQP setting** restores service in minutes. But it leaves an unsupported library with no security fixes. Treat it as a temporary step, with a migration ticket that has a date.
- **Rushing the SDK migration tonight** removes the old library. But it changes settlement, serialisation (how data is written) and processor behaviour under time pressure. Do not do it on pay night.
- **Runtime audit logs** are the best proof of who used SBMP. But they exist only on Premium, and storing logs costs money. Scanning code is cheaper, but it misses programs supplied by vendors.

#### Follow-up question and quick answer

> **Follow-up:** How do you stop the next retirement from becoming a 2 a.m. incident?
>
> **Quick answer:** Treat retirements like dependencies, and give each one an owner. Keep a list of SDKs and protocols for each service, backed by an SBOM (software parts list). Put Service Health retirement notices into the owning team's work list with a date. Add a CI (automatic build) check that fails builds that use retired packages. Compare it with the Azure retirement list every quarter.

> 🔗 **Go deeper:** [1. Pick the tier and size the namespace](#messaging-service-bus/h-1-pick-the-tier-and-size-the-namespace) · [13. Monitoring: you can't look inside, so instrument around it](#messaging-service-bus/h-13-monitoring-you-can-t-look-inside-so-instrument-around-it) · [12. Security: zero passwords, smallest scopes](#messaging-service-bus/h-12-security-zero-passwords-smallest-scopes)

### Q265. Premium large messages or claim check for title deeds

> **Scenario.** A property law software company uses Service Bus Standard. Sends start failing once scanned property documents push messages past 256 KB. One architect suggests Premium with large messages. Another suggests the claim-check pattern: put the file in Blob Storage and send a link. Which do you choose? What are the cost, delay and security trade-offs?

> **The idea:** A broker is for messages, not for storing documents. The **claim-check** pattern stores the file elsewhere and sends a link to it.

#### Architectural answer

**1. Root cause / core challenge**

Standard limits a message to 256 KB, including system and user properties. Scanned title deeds grow with more pages and higher resolution. So any limit you raise will not be enough for long.

The bigger problem is that a broker is the wrong place to store a legal document. If the deed is inside the message, it is copied into every subscription and dead-letter queue. Anyone with Listen rights or a queue-browsing tool can see it. It also stays in DLQs after it is needed.

Learn's Claim Check pattern (store the file, send a reference) lists exactly these reasons. They are: payloads over the size limit, pressure on broker resources, and **sensitive content that should not be visible to the messaging system** or monitoring tools.

To measure the problem:

- Log the message size at the sender against the page count.
- Count the `MessageSizeExceeded` failures and the share of messages over 1 MB. That share drives the Premium costs below.

**2. Production architectural fix**

Choose the claim check.

1. **Reduce the harm now.** Send deed uploads through a claim-check sender that is behind a feature flag (an on/off switch). Keep small messages as they are. Mark in each message whether the content is inside or stored outside.
2. **Store first, then send.**
   - Upload the PDF to a private container in a storage account. Reach it through a private endpoint (a private network address). Use the producer's managed identity (Storage Blob Data Contributor).
   - Then send a small message with the blob (file) name, a SHA-256 hash (fingerprint) and the matter ID.
   - Learn says to publish the reference only after the file was written successfully.
3. **Keep access rights out of the message.** Learn says not to put security tokens in the claim check. Consumers read with their own managed identity (Storage Blob Data Reader). An outside party may need temporary access. Then use the Valet Key pattern (a short-lived access link) with a user delegation SAS. It lasts at most 7 days, but keep it to minutes.
4. **Decide when files are deleted.**
   - The consumer tags the blob `processed`, or moves the deed to the official record store for the matter.
   - A lifecycle rule deletes temporary blobs after N days. Learn notes that rules can take up to 24 hours to start working, and they do not delete from immutable (cannot be changed) containers.
   - Keep blobs longer than the message TTL plus the time a message may wait in the DLQ. Then a valid claim check never points to a missing file.
5. **Clean up orphan files.** If an upload works but the send fails, a blob is left that nothing points to. Tag uploads as `pending`. A clean-up job deletes `pending` blobs older than the outbox's longest retry period ([Q211](#sa-m05/h-q211-dual-writes-that-lose-and-invent-orders)).
6. **Make consumers idempotent** (safe to repeat). They check the hash and remove duplicates by `MessageId`, because a claim check can arrive twice.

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
| Size | Up to 100 MB over AMQP. HTTP is limited to 1 MB, batches to 1 MB. The entity default is 1 MB and must be raised | No real limit |
| Cost | A separate model with messaging units (MU) at a fixed price per MU, at least 1 MU. A message over 1 MB counts twice against queue size | Standard operations plus blob storage and transactions |
| Latency and throughput | Learn: large messages lower throughput and add delay, and batching is not supported | One extra blob read per message, while the broker stays fast |
| Security | The deed sits in the broker, the subscriptions and the DLQ | The deed stays in a private store with its own RBAC (access by role), encryption and keep-for period |

Learn does say this: if a tier supports the size, that is a reason *not* to use a claim check. But the deed is sensitive. Choose Premium only for the other things it adds (private endpoints, geo-replication, CMK (your own encryption keys), steady throughput). Even then, keep deeds out of messages.

#### Follow-up question and quick answer

> **Follow-up:** Why not use Event Grid's BlobCreated event as the claim check instead of sending your own message?
>
> **Quick answer:** It removes the orphan problem, because no blob means no event, and Learn's samples do exactly that. But you lose your own `MessageId`, matter ID and hash in the message. You also have to filter for fully committed block blobs, and handle late, duplicate and out-of-order events. I would use it for simple intake where you send and forget. I would use my own message when it carries a business instruction.

> 🔗 **Go deeper:** [Pattern: Claim Check](#dp-claim-check-async/h-pattern-claim-check) · [9. Big payloads: the claim check](#messaging-service-bus/h-9-big-payloads-the-claim-check) · [Claim check vs valet key](#dp-cheatsheet/h-claim-check-vs-valet-key)

### Q266. Leaked root SAS key shared by 40 apps

> **Scenario.** A secret scanner finds a Service Bus RootManageSharedAccessKey connection string in a public code store. 40 applications at an energy company use the same key. How do you stop the leak tonight without a big outage? How do you then move every app to Microsoft Entra ID and turn off key sign-in?

> **The idea:** The root key can do everything in a namespace. When apps share it, one leak exposes all of them. Give each app its own identity and only its rights.

#### Architectural answer

**1. Root cause / core challenge**

`RootManageSharedAccessKey` is created with every namespace and has **Manage** rights over all of it. Learn says to treat it "like an administrative root account" and to keep it out of applications. Forty apps share it, so there are three problems:

- **Blast radius** (how much can be damaged). Manage includes Send and Listen, and also creating and deleting entities.
- **Staying in.** Learn's rights table shows that Manage can also change authorisation rules on the namespace and its entities. An attacker who created their own rule keeps access after you change the root key. A topic subscription or auto-forward that they added keeps copying data out.
- **No clean rotation** (change of key). Learn says that a new key makes tokens signed with the old one "instantly invalid". Open connections keep working until their tokens expire. If you create a new key tonight without a plan, all 40 apps fail together.

SAS (shared access signature, a shared key) also leaves weak evidence. Learn notes that it produces no audit records that name the user or app. To measure the exposure:

- Find which key slot (primary or secondary) leaked. The risk period runs from the commit to now.
- **Premium:** runtime audit logs (Premium only) record `AuthType`, `AuthKey` (the SAS policy name) and `ClientIp` each minute for data operations. Look for the root policy used from addresses outside your company.
- **Any tier:** operational logs record management operations, such as SharedAccess Policy changes and Create Subscription. They do not record data operations.

**2. Production architectural fix**

1. **Set a deadline to cancel the key.** With the business owner, agree a time a few hours away. At that time the leaked key stops working, whether every app has moved or not.
2. **Create temporary rules without Manage.** Add a few namespace rules with only Send and Listen, one for each group of apps you move. Learn allows up to 12 rules per namespace or entity. Each policy name appears as `AuthKey` in the audit logs. So you see who still signs with the root rule. Find the 40 consumers as in [Q264](#sa-m06/h-q264-sbmp-retirement-stops-legacy-net-framework-workers).
3. **Move apps in waves** (groups). Put each wave's connection string in Key Vault and restart the apps in a rolling way. Do internet-facing and billing flows first. Watch for errors after each wave.
4. **Create new root keys, both of them, at the deadline.** For a stolen key, Learn says to create a new primary and a new secondary. Apps that have not moved fail clearly and get fixed one by one.
5. **Look for anything the attacker left behind.** Compare every authorisation rule, subscription, filter and `ForwardTo` setting with the IaC (infrastructure written as code). Delete anything you do not know. Create new keys for every rule that existed during the risk period. Assume messages in that period were seen, and follow the data breach process.
6. **Move to Entra ID over the next weeks.** Give each app a managed identity with Azure Service Bus Data Sender or Data Receiver. Set it at **entity** scope (one queue or topic). Learn's order is this. Deploy with both methods on, confirm that the app gets an Entra token, and only then turn off local auth (key-based sign-in).
7. **Turn off local auth** (`disableLocalAuth: true`) when nothing uses SAS any more. Then delete the old policies, as Learn suggests. Then turning it on again by mistake exposes nothing.
8. **Add safety rules.** Assign the built-in policy *Service Bus namespaces should have local authentication methods disabled*, first in Audit mode, then in Deny mode. Turn on secret scanning with push protection (it blocks commits that contain secrets).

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

- **Temporary rules** are still shared secrets. They are a step with an end date, not the fix.
- **A hard deadline** may cost some hours of outage for minor apps. Waiting means an admin password stays open.
- **Roles per entity** mean many assignments (40 apps across many entities). So keep them in IaC.
- **Turning off local auth** also breaks tools that only use SAS, and the access-key mode of Service Bus Explorer. Find those first.
- **Choose differently** if the logs show active misuse. Then cancel the key at once and accept the outage.

#### Follow-up question and quick answer

> **Follow-up:** The namespace is Standard, so there are no runtime audit logs. How do you decide if the key was misused?
>
> **Quick answer:** You cannot prove that nothing happened. Check operational logs for rule and entity changes. Look for unusual `IncomingMessages`, `OutgoingMessages` and `ActiveConnections` for each entity in that period. Compare with the IaC. Assume the data was read for the whole period. Move sensitive namespaces to Premium, so the next incident leaves evidence.

> 🔗 **Go deeper:** [12. Security: zero passwords, smallest scopes](#messaging-service-bus/h-12-security-zero-passwords-smallest-scopes) · [Template 5: leaked-secret runbook](#sec-managed-identity/h-template-5-leaked-secret-runbook) · [Secret scanning and push protection](#sec-devsecops/h-secret-scanning-and-push-protection)

### Q267. Support staff reading sensitive dead-letter bodies

> **Scenario.** A health insurer's first-line support staff read dead-lettered Service Bus messages in the portal to sort failures. They see diagnoses and bank details while doing it. For convenience, their role covers the whole namespace. How do you redesign message access and the sorting process so failures get fixed without showing the data?

> **The idea:** Someone who can read a message sees its whole body. Narrow the access, and give support staff a safe view without the sensitive data.

#### Architectural answer

**1. Root cause / core challenge**

Two choices came together. The support staff have a data-plane (message data) role over the whole namespace. And the message bodies hold medical and bank data.

- **Namespace scope reaches everything.** Learn says a namespace assignment "spans the entire topology": every queue, subscription and dead-letter queue.
- **There is no peek-only permission.** Service Bus has only two message DataActions (permissions on data): `Microsoft.ServiceBus/namespaces/messages/send/action` and `.../receive/action`. The others are about user delegation keys. Learn says peek and purge in Service Bus Explorer need Data Owner or Data Receiver. So no custom role can separate *look* from *take*. Anyone who can peek can also receive-and-delete, complete or purge (delete all).
- **Keys avoid the data roles.** Explorer can switch to Access Key authentication. So anyone who is allowed to list keys can read messages without a data role. Learn also warns that permission to set up auto-forwarding gives indirect access to messages.
- **The DLQ stores data for a long time.** Learn says time-to-live does not apply there, and nothing cleans it up. Explorer can also export a page of messages to Excel.
- **Error details leak data too.** Learn recommends putting the stack trace in `DeadLetterErrorDescription`. Error messages often repeat field values.

To prove it, do three things. List the role assignments at namespace scope. Check the Activity log for `listKeys` calls by support users. Peek one DLQ message to see what a support user sees.

**2. Production architectural fix**

1. **Contain today.** Remove namespace-wide data roles, and any roles that can list keys, from the support group. Turn off local auth if every app already uses Entra ID ([Q266](#sa-m06/h-q266-leaked-root-sas-key-shared-by-40-apps)). Sorting of failures stops for hours, not days.
2. **Build a sorting view, not a data viewer.** A small internal API runs with its own managed identity. It has Data Receiver only on the entities that dead-letter. Assign the role at queue or topic scope (Learn notes the portal cannot assign it at subscription level). The API **peeks**, which changes nothing, and returns only approved fields. Support staff sign in through Entra ID with an app role, and every view is logged. The service still downloads the message bodies, but no person sees them.
3. **Make the labels enough to sort failures.** Producers set approved application properties: message type, schema version, source system and tenant (customer). Handlers dead-letter with coded reasons such as `SchemaInvalid` or `PayeeAccountRejected`, not raw error text.
4. **Act without seeing content.** A redrive button calls the owned redrive service with the `MessageId` ([Q258](#sa-m06/h-q258-owned-redrive-for-220-000-dead-lettered-refunds)). An escalate button opens an engineering ticket.
5. **Put less data in messages.** Diagnoses and bank details should not be in messages at all. Send a reference to a store with stricter RBAC (access by role), using a claim check ([Q265](#sa-m06/h-q265-premium-large-messages-or-claim-check-for-title-deeds)). Or encrypt the sensitive fields with Key Vault keys that only the processing identity can use. This is the same rule as for outbox data ([Q218](#sa-m05/h-q218-personal-data-leaking-through-the-outbox)).
6. **Set a keep-for period, because the DLQ ignores TTL.** A scheduled job takes DLQ messages older than the sorting time limit (14 days, illustrative). It saves them to an encrypted store with a retention rule, then completes them.
7. **Add an emergency access path (break-glass).** An engineer who needs a message body turns on a Data Receiver role on that one entity, using PIM (just-in-time access). It lasts for a limited time. Turning it on can require MFA (a second sign-in check), a reason and approval. Review these uses every month.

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

- **The tool** costs a sprint (a few weeks of work) and needs an owner. Explorer is free, but it cannot be made safe for this data.
- **Sorting with labels only** is sometimes not enough. The emergency path adds extra steps, and that is on purpose.
- **Encrypting fields** adds key management and makes debugging harder. A claim check adds one blob read per message.
- **The tool's identity** has receive rights. So treat it as powerful: no interactive sign-in, and limited network access.
- **Choose differently** for internal events that are not sensitive. There, Data Receiver per entity plus Explorer is fine.

#### Follow-up question and quick answer

> **Follow-up:** Why not just tell staff to use the "Hide message body" option in Explorer?
>
> **Quick answer:** It only changes what is shown. It is not a security control. The same identity can turn it off, peek at bodies, export to Excel or purge. Controls must be in the permission, and Service Bus has no permission smaller than receive. So people get labels through a service, and bodies only through the emergency path.

> 🔗 **Go deeper:** [12. Security: zero passwords, smallest scopes](#messaging-service-bus/h-12-security-zero-passwords-smallest-scopes) · [Dead-letter queues: the lost-property office](#messaging-failures/h-dead-letter-queues-the-lost-property-office) · [Just-in-time access and PIM](#sec-zero-trust/h-just-in-time-access-and-pim)

### Q268. Geo-DR failover strands 400,000 in-flight messages

> **Scenario.** A pensions company fails over its Service Bus Premium namespace with the Geo-Disaster Recovery alias during a regional outage. Senders reconnect within minutes, but 400,000 waiting messages are missing in the second region. Did disaster recovery fail or work as designed? What would you build if no message may be lost?

> **The idea:** Geo-Disaster Recovery copies the setup of a namespace, not its messages. Check what a recovery feature copies before you depend on it.

#### Architectural answer

**1. Root cause / core challenge**

DR (disaster recovery) worked as designed. The design did not meet the requirement. Geo-Disaster Recovery copies the namespace's **metadata** (entities, settings and properties).

Learn says clearly that it "doesn't replicate the messages held in queues or topic subscriptions, or dead-letter queues". The failover points the alias (the shared name) at the secondary and breaks the pairing. Senders reconnect to entities that exist but are empty.

The 400,000 messages are most likely **stuck in the old region, not destroyed**. Learn's step after failover is to "pull messages from the former primary namespace once it's available again". Failover only goes forward. You cannot switch back.

Geo-DR also does not copy other things, and these cause problems on the same night:

- Entra RBAC role assignments on entities, network rules and private endpoint connections, `disableLocalAuth`, encryption settings and Event Grid subscriptions.
- Active sessions. Learn also warns that duplicate detection and scheduled messages "might not work" after failover, so expect duplicates.

To prove it, confirm that the alias now points to the secondary. When the primary region comes back, read `ActiveMessages` and `DeadletteredMessages` for each entity on the old namespace. After you compare them with the main data source, they should explain the 400,000.

**2. Production architectural fix**

1. **Recover the stuck work.**
   - For items with a deadline, such as the payment run, do not wait for the region. Send them again from the main data source or the outbox ([Q211](#sa-m05/h-q211-dual-writes-that-lose-and-invent-orders)).
   - When the region returns, connect to the old namespace by its own name, not the alias. Empty every queue, subscription and DLQ. Send the messages again with the original `MessageId`.
   - Consumers must be idempotent ([Q217](#sa-m05/h-q217-inbox-table-for-a-scaled-out-points-consumer)), because producers also sent work again during the outage.
2. **Replace Geo-DR with Geo-Replication.** It copies metadata **and data**: messages, state changes and property changes. It works on Premium, to one secondary region. Azure Updates announced it as generally available in December 2025. You cannot use both features together, so break the Geo-DR pairing first.
3. **Choose the mode from the RPO** (how much recent data you can lose).
   - **Synchronous** saves in both regions before it confirms. Learn's table says "RPO 0, no data loss on promotion". The cost is longer delay. Availability also depends on both regions. If the secondary is slow or down, the primary is slowed down on purpose (throttled).
   - **Asynchronous** adds almost no delay. Its RPO is the maximum lag (how far behind) that you set. A forced promotion can lose or duplicate data. When lag reaches the maximum, publishers are throttled.
   - Queues and topics are always copied synchronously, but topic subscriptions follow the mode you choose. Design for the subscriptions.
4. **Practise promotion** (making the secondary the primary). A planned promotion waits for the copy to catch up, and the namespace is read-only during that time. A forced promotion happens at once. After a forced one, Learn's current advice is to delete the old primary and add a new secondary. Do not let the old one catch up again. Clients keep the same hostname.
5. **Close the gaps that the broker cannot.** A send that failed during the outage is the producer's problem, so it needs an outbox. A Complete that was not copied means the message is delivered again after promotion, so consumers remove duplicates. A daily check compares the main data source with the work that was processed.
6. **Add safety rules.** Alert on `ReplicationLagDuration` for each entity. Learn suggests a fixed limit on the **Minimum** value over 10–15 minutes. Note that Geo-Replication does not support large messages yet.

```bash
# Promote the secondary; shape only, check the current docs for planned vs forced
az servicebus namespace failover --namespace-name sb-pensions \
  --resource-group rg-msg --primary-location <secondary-region>
```

**3. Key trade-offs**

| Option | In-flight RPO | Cost and latency | Main risk |
|---|---|---|---|
| Geo-DR (today) | Stuck until the region returns | Lowest | A backlog nobody sees |
| Geo-Replication, async | Up to the lag you set | MUs in both regions, plus a charge per GB copied | Loss or duplicates on forced promotion |
| Geo-Replication, sync | 0 on promotion | Same, plus slower sends | Problems in the secondary slow down production |
| The application replays from an outbox | Set by your outbox | Engineering work | Duplicates, and you own the code |

Learn charges for each copy at the primary's MU count. For pension instructions I would pay for synchronous mode and keep the outbox too.

#### Follow-up question and quick answer

> **Follow-up:** In synchronous mode, an outage in the secondary slows production. Is that not worse than losing messages?
>
> **Quick answer:** It is a business choice, made in advance. For payment instructions, a few minutes of slow sending, while producers hold messages in the outbox, is better than an unknown loss. The runbook lets on-call switch to async, or remove the secondary, within minutes. It records this as an RPO exception. Notifications can run async.

> 🔗 **Go deeper:** [11. Geo-recovery: what to deploy and how to fail over](#messaging-service-bus/h-11-geo-recovery-what-to-deploy-and-how-to-fail-over) · [Disaster recovery: know what actually gets copied](#messaging-operations/h-disaster-recovery-know-what-actually-gets-copied) · [Geo options: copying the building vs copying the post](#messaging-service-bus/h-geo-options-copying-the-building-vs-copying-the-post)

## Event Grid: push, pull, filtering and the MQTT broker (Q269–Q276)

**Event Grid** tells other systems that something happened, mostly by calling them. It also includes an MQTT broker for devices.

### Q269. Slow webhook handler times out Event Grid deliveries

> **Scenario.** A property website's Event Grid subscription pushes listing update events to a webhook. The webhook does all the image work before replying. At peak, replies take 40 seconds, events are retried and arrive out of order, and some are silently dropped. No dead-letter destination is set. Explain the failure and the fix.

> **The idea:** Event Grid expects a quick reply. Accept the event, reply at once, and do the slow work later.

#### Architectural answer

**1. Root cause / core challenge**

The webhook breaks Event Grid's expected behaviour, which is to reply quickly and do the work later. Learn says Event Grid "waits 30 seconds for a response". After that it puts the event aside to try again, after 10 s, 30 s, 1 min, 5 min and longer.

A reply takes 40 seconds, so every delivery at the busy time times out:

- **Duplicates and a retry storm.** The first call still finishes and returns 200, too late. If the endpoint replies within 3 minutes, Event Grid tries to cancel the retry. But there is no guarantee: "duplicates might still be received". Each retry runs the 40-second job again. That adds load, makes replies even slower and causes more timeouts.
- **Wrong order.** Event Grid "doesn't guarantee order". A retry of version 1 arrives after version 2, and old images replace new ones.
- **Delays.** After repeated failures, Event Grid delays later retries **and new deliveries**, "in some cases, up to several hours". It also puts the subscription on probation (a waiting period, 10 seconds for TimedOut).
- **Events dropped silently.** An event is given up when it uses all its attempts (default 30) or its time-to-live (default 1,440 minutes). For a webhook it is also given up at once on a 400, 413, 401 or 403. With no dead-letter destination (a place for failed events), Event Grid simply drops it. Say the handler returns 400 when its image library crashes. A temporary fault then becomes permanent loss.

To prove it, check the subscription metrics:

- `DestinationProcessingDurationInMs` near 30,000.
- `DeliveryAttemptFailCount` split by `Error`.
- `DroppedEventCount` split by `DropReason`.

Then count how many times the handler ran for each event `id`, to measure the duplicates.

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

1. **Stop the drops tonight.** Set up dead-lettering to a blob container. Give Event Grid's managed identity (its Azure account) the right role on the storage account. Alert on `DeadLetteredCount` and `DroppedEventCount`. For temporary handler failures, return 5xx, not 400, so the event is retried.
2. **Reply fast.** The long-term design takes the webhook out of the main path. Event Grid can send to Service Bus queues and Storage queues. So point the subscription at a Service Bus queue. Workers then process images under peek-lock, with their own retries and DLQ ([Q258](#sa-m06/h-q258-owned-redrive-for-220-000-dead-lettered-refunds)). They scale with the queue length. If you must keep the webhook, it should only check the event, put it on a queue and return 202 within milliseconds.
3. **Accept wrong order safely.** Give every listing-updated event a version number that only goes up. The worker applies the event only if its version is higher than the last one applied. It does this with compare-and-set (change only if still the old value) in the listing store. Sessions on the queue cannot help here, because the order was already lost before the queue. If the producer cannot add versions, treat the event as a signal and read the listing's current state.
4. **Be idempotent** (safe to repeat). Identify each piece of work by listing ID plus version. Give each output image a blob name built from that data. A second run then writes the same output over the first.
5. **Choose the retry settings on purpose.** Keep the TTL longer than the longest outage of your endpoint. Use a queue handler, so slow work never faces the 30-second limit.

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

- **A queue in the middle** adds a step, some cost and a little delay. In return it handles peaks, and gives lock-based retry and a DLQ that you control.
- **Version checks** need the producer to add versions. Reading the current state instead costs one read for each event.
- **Dead-letter blobs** need an owner and a replay tool. Without them, dead-lettering is just a silent drop in another form.
- **Choose differently** when processing takes a second or two and is idempotent. Then a direct webhook or Function is fine. Pull delivery is another option, covered later in this section.

#### Follow-up question and quick answer

> **Follow-up:** Why not set the maximum delivery attempts to 1, so there are no duplicates?
>
> **Quick answer:** That turns duplicates into lost events: one timeout and the event is dead-lettered or dropped. Duplicates cost little when handlers are idempotent, but loss costs a lot. Make the handler fast and idempotent, and keep the retries.

> 🔗 **Go deeper:** [Event Grid: the doorbell](#services-messaging/h-event-grid-the-doorbell) · [A safety net: make consumers tolerant of disorder](#messaging-delivery/h-a-safety-net-make-consumers-tolerant-of-disorder) · [Idempotency: making repeats harmless](#messaging-delivery/h-idempotency-making-repeats-harmless)

### Q270. Data Lake BlobCreated events before files are committed

> **Scenario.** A media archive starts processing from Event Grid BlobCreated events on a Data Lake Storage account. After uploads move to a Data Lake SDK, each 4 GB file starts processing up to nine times. Half the runs read a partial file. What is the root cause? How do you filter the subscription correctly?

> **The idea:** With Data Lake APIs, a **BlobCreated** event can fire when an empty file is created, not only when it's complete. Filter on the operation that finished it.

#### Architectural answer

**1. Root cause / core challenge**

The subscription takes every `Microsoft.Storage.BlobCreated` event. But on an account with a hierarchical namespace (real folders), that event means different things, depending on which API was used. Learn says that with the Data Lake Storage Gen2 APIs, BlobCreated is raised by **`CreateFile`** and by **`FlushWithClose`** (save the data and close the file).

The field `data.api` tells you which one. A `CreateFile` event fires as soon as the file exists. Learn's example shows `contentLength: 0`, before any of the 4 GB has arrived.

The old Blob SDK upload sent the file in blocks and committed once with `PutBlockList`. Learn says that raises BlobCreated only when the block blob is fully committed: one event, one complete file. The Data Lake way is create, append, then flush. So each file now produces:

- **one `CreateFile` event** at the start, so ingestion (loading the file into the system) reads an empty or growing file;
- **one `FlushWithClose` event for each flush that closes.** It depends on how the upload code is written. A 4 GB transfer may close more than once, and each close reports a partial `contentLength`;
- **duplicates from Event Grid** on top, because it delivers at least once.

Together that gives "up to nine". The runs that started on `CreateFile` or on a middle flush read incomplete data.

To prove it, log `data.api`, `contentLength`, `eTag` (version tag) and `sequencer` (order value) for every event, and group by `url`. Expect a `CreateFile` with 0. Then expect growing `FlushWithClose` lengths, with the last one equal to the final size.

**2. Production architectural fix**

1. **Filter the subscription.** For Data Lake Storage Gen2, Learn advises a filter on `FlushWithClose`, so you get BlobCreated only after all the data is committed. Keep `PutBlockList`, `PutBlob` and `CopyBlob` in the list for producers that still use blob APIs. That is Learn's general list. Add an event-type filter and a subject filter on the landing container (where uploads arrive).
2. **Fix the agreement with the producer.** One file should close exactly once. Use the SDK's single upload call instead of your own append and flush loops, and check how your code sets `close`. Even better, have the producer write a small manifest (a list file) last, with size and SHA-256. Start ingestion from the manifest. That gives a clear "done" signal and a checksum (to verify the content).
3. **Load safely more than once** (idempotent).
   - Identify each run by `url` plus `eTag`.
   - Before you read, get the blob's properties. If the current ETag differs from the one in the event, skip it: a later event is coming.
   - Use `sequencer`, compared as strings as Learn describes, to ignore older events for the same path.
   - Read with `If-Match` on the ETag. Then a file that changes during the read makes the read fail, not half-load.
4. **Hold the events in a queue.** Send them to a Storage or Service Bus queue, not straight into ingestion. Workers can then control the pace, retry and remove duplicates in one place. Dead-lettering catches failed deliveries.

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

- **The filter** is free and removes the unwanted `CreateFile` events. But alone it cannot tell the last close from a middle one. That needs the agreement with the producer.
- **A manifest** means a change in the producer and a second file. But it proves in one signal that the file is complete and correct.
- **ETag and property checks** add one metadata read for each event. That is tiny compared with reading 4 GB.
- **Choose differently** if you cannot change the producers. Then wait for quiet (debounce): process a path only after no new event has arrived for N minutes. You pay with extra delay.

#### Follow-up question and quick answer

> **Follow-up:** One partner uploads through the blob endpoint of the same account with a hierarchical namespace. Does your filter still work?
>
> **Quick answer:** Yes, and that is why the filter keeps the blob API values. But watch `CopyBlob`. On such an account, a copy that does not finish at once raises `AsyncOperationInitiated` first. BlobCreated comes only when the blob is committed. The ETag check covers any timing problems that remain.

> 🔗 **Go deeper:** [Routing blob events to a queue](#sd-data-pipelines/h-routing-blob-events-to-a-queue) · [The ingestion pipeline: event-driven, idempotent, replayable](#rag-ingestion/h-the-ingestion-pipeline-event-driven-idempotent-replayable) · [Idempotency: making repeats harmless](#messaging-delivery/h-idempotency-making-repeats-harmless)

### Q271. CloudEvents OPTIONS handshake blocked at the gateway

> **Scenario.** A software company moves its Event Grid webhook behind API Management and a WAF. New CloudEvents subscriptions now fail validation, but older ones using the Event Grid schema still work. Which check is being blocked? How do you let it through without weakening the gateway for everyone else?

> **The idea:** A webhook must first prove it wants the events. The two event formats do this with different requests, and a gateway may block one.

#### Architectural answer

**1. Root cause / core challenge**

The two schemas (event formats) check in different ways that you own the endpoint. The gateway only lets one of them through.

- **Event Grid schema:** Event Grid sends a `SubscriptionValidationEvent` as a normal **POST**, with the header `aeg-event-type: SubscriptionValidation`. The handler sends back `validationCode` in a 200 response within 30 seconds. Or someone does a GET on the `validationUrl`. The gateway already allows POST, so this works.
- **CloudEvents v1.0:** Learn says Event Grid uses the CloudEvents abuse-protection handshake (a permission check) "in place of" the validation event. That handshake is an **HTTP OPTIONS** request with the header `WebHook-Request-Origin`. The target agrees only by returning `WebHook-Allowed-Origin` (the origin or `*`) and `WebHook-Allowed-Rate`. The specification says that a status code alone is not agreement.

Behind the new front layer, OPTIONS is blocked in one of three places:

- A custom rule in the WAF (web firewall) allows only GET and POST, which is common security tightening.
- The API in APIM (API Management) defines only a POST operation. So OPTIONS matches nothing and returns 404. Or an API-level `cors` policy answers it without the WebHook headers.
- A token policy for the whole API rejects OPTIONS because it has no bearer token. Do not assume this is so.

The older subscriptions keep working because they were already validated, and their deliveries are POSTs.

To prove it, find the OPTIONS requests in the WAF firewall log and in `ApiManagementGatewayLogs` (method, response code, last error reason: shape only). Then repeat the handshake with curl through the public hostname. The two response headers are missing.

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

1. **Limit the WAF change to one path.** Attach a **per-URI WAF policy** to the path rule for `/events/*` only. Application Gateway supports global, per-site and per-URI policies, and the most specific one wins. In it, add a custom Allow rule. It matches when `RequestMethod = OPTIONS` AND a `WebHook-Request-Origin` header is present. Every other path keeps the global policy, unchanged. If a managed rule triggers on the WebHook headers, add an exclusion for that one rule inside this policy, not a global one.
2. **Add a separate OPTIONS operation in APIM.** It answers the handshake itself and never reaches the backend:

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

   - The origin value `eventgrid.azure.net` appears in Microsoft samples, but it is not a documented promise. Log the value you really receive before you fix it in your configuration.
   - Leave out `<base />` on purpose here, and write down why. This choice exempts only this handshake, which needs no sign-in and changes nothing.
3. **Keep authentication strict on POST.** Turn on Microsoft Entra authentication on each subscription. Check the token on the POST operation with `validate-azure-ad-token` (audience, tenant and Event Grid's application ID). Also check `aeg-subscription-name` against your list of known subscriptions ([Q273](#sa-m06/h-q273-forged-refund-event-on-an-anonymous-webhook)).
4. **Limit the rate of OPTIONS** with `rate-limit-by-key`. The handshake has no sign-in by design. So it should not become a free way to probe your system.
5. **Add safety rules.** After every WAF or APIM release, an automatic test creates a temporary CloudEvents subscription through the real front layer. Also alert on OPTIONS responses on `/events` that are not 200. Changes at the front layer need contract tests, as in [Q188](#sa-m04/h-q188-portal-and-management-endpoint-exposed-through-application-gateway).

**3. Key trade-offs**

- **APIM agrees on behalf of the backend.** That is fast and safe, but the subscription passes validation even when the backend is down. Check health separately.
- **A per-URI WAF policy** is one more policy to manage. It is far better than relaxing the method rules everywhere.
- **`WebHook-Allowed-Rate: *`** allows any rate. Return a number if the backend cannot handle bursts.

#### Follow-up question and quick answer

> **Follow-up:** A customer's security team will not let you answer OPTIONS at all. Is there another way to validate a CloudEvents subscription?
>
> **Quick answer:** The CloudEvents specification defines a way to agree later. The sender can include a `WebHook-Request-Callback` URL, and the target agrees by calling it with GET or POST, as Microsoft's Logic Apps sample does. Check that Event Grid still sends the callback for your API version. If not, use the Event Grid schema with its POST validation event.

> 🔗 **Go deeper:** [Event Grid: the doorbell](#services-messaging/h-event-grid-the-doorbell) · [Q28. How do you design WAF on Azure, and what goes wrong with it?](#az-interview-tier2/h-q28-how-do-you-design-waf-on-azure-and-what-goes-wrong-with-it) · [APIM: internal and admin APIs with validate-azure-ad-token](#sec-zero-trust/h-apim-internal-and-admin-apis-with-validate-azure-ad-token)

### Q272. Batched deliveries where only the first event counts

> **Scenario.** A car insurer's price quote platform turned on Event Grid output batching (many events per call) to cut webhook calls by 90%. A week later, a check finds about nine in ten policy events were never processed, but delivery figures show 100% success. What is the bug? How do you test handlers so batching cannot hide it again?

> **The idea:** Event Grid always sends a list of events. A handler that reads only the first item works until batching is turned on.

#### Architectural answer

**1. Root cause / core challenge**

Event Grid always delivers a **JSON array** (a list). Learn says the default is one event per request, but "the payload is an array with a single event". A handler written as `events[0]` passes every test while batching (several events in one request) is off.

Turning on output batching changes how many items the array holds, not its shape:

- **Max events per batch** is from 1 to 5,000.
- **Preferred batch size in kilobytes** is from 1 to 1,024.

Cutting calls by 90% means about 10 events per request on average. The handler processes item 0 and returns 200. That silently confirms the other nine too. That matches "nine in ten" exactly.

The metrics are not wrong. Learn treats any 200–204 as "delivery complete". Batching is **all or none**: Event Grid "doesn't support partial success of a batch delivery". Delivery metrics measure transport, not business processing. Nothing before the handler can tell an ignored event from a processed one.

To prove it:

- Log `events.Length` and the event IDs on each request. You will see arrays longer than 1 since the change.
- Match the published event IDs (from the producer's outbox or logs) with the table of processed IDs. Most missing IDs sit at array position 1 and above.
- In a test environment, set the subscription's max batch size to 1. The loss goes away.

**2. Production architectural fix**

1. **Reduce the harm first.** Set the subscription's max events per batch back to 1, or turn batching off. Then replay the week. Rebuild the missing events from the trusted data source. Send again, from the policy store or outbox, every ID that is not in the processed table. Do not hope that Event Grid sends them again. It already counted them as delivered.
2. **Handle every item, and confirm only what is saved.** A batch succeeds or fails as one unit. So the safe pattern is to **save the whole array first, then return 200**:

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

   - A background worker processes the inbox rows one by one, with retries for each event and a poison table for events that keep failing ([Q217](#sa-m05/h-q217-inbox-table-for-a-scaled-out-points-consumer)). One bad event never fails the other 999.
   - If the save fails, return 503, so the whole batch is retried. Never return 400. Learn lists 400 as not retried, so all events in the batch would be dead-lettered or dropped.
   - Choose the batch size so that saving finishes well inside Event Grid's 30-second reply window.
3. **Add contract tests where batch size is a setting.** Run the same handler test with batches of 1, 2, N and the configured maximum. Include a duplicate ID inside one batch, mixed event types, and one very large event. Learn says an event larger than the preferred size arrives in its own batch. Check `processed == sent` every time. Put the subscription's batching settings in IaC (infrastructure written as code). Then a change is reviewed and runs these tests.
4. **Reconcile all the time.** Count events published, received and processed each hour, by type. Alert when they differ by more than a set amount (illustrative: 0.1%). A daily job lists missing IDs so they are sent again automatically.

**3. Key trade-offs**

- **Batching saves calls and the cost of each request.** But because it is all-or-none, one slow or failing event delays or retries up to 5,000. Saving first and processing later limits that damage. The cost is an inbox table and a worker.
- **Saving before you reply adds delay** (one database write). But it is the only way to make "200" mean "safe".
- **Choose differently:** for a few events a second, turn batching off. A 90% saving in calls rarely matters at that rate.

#### Follow-up question and quick answer

> **Follow-up:** Why not just process each event straight away and return 500 if any one fails?
>
> **Quick answer:** Because the retry carries the whole batch, every event that already worked runs again. Then every action must be perfectly safe to repeat. And one poison event can hold the batch until it is dead-lettered. Saving first turns a batch into separate work items, each retried on its own.

> 🔗 **Go deeper:** [Testing asynchronous systems](#services-messaging/h-testing-asynchronous-systems) · [2. The idempotent consumer with an EF Core inbox](#messaging-delivery/h-2-the-idempotent-consumer-with-an-ef-core-inbox) · [Dead-letter queues: the lost-property office](#messaging-failures/h-dead-letter-queues-the-lost-property-office)

### Q273. Forged refund event on an anonymous webhook

> **Scenario.** A ticket resale site's refund service has a webhook for Event Grid that needs no sign-in. A security researcher sends it a hand-made "PaymentReversed" event and causes a £2,000 refund. How do you check that calls really come from Event Grid? What must the handler check before acting on any event?

> **The idea:** A startup check proves you agreed to receive events. It doesn't prove who sends each later call, so authenticate every call.

#### Architectural answer

**1. Root cause / core challenge**

Two mistakes make each other worse.

- **The endpoint does not know who is calling.** The subscription validation handshake only proves that *you* agreed to receive events. Learn says clearly that a bad person can still flood an endpoint that is already validated "by replicating a request that seems to be coming from Event Grid". Any HTTPS client can POST a correctly formed array.
- **The handler treats the event as an order.** It reads the amount and payment from the event data and pays. An event only says that something *may* have happened. It is never the final proof about money.

Limiting network addresses fixes neither mistake. Allowing only the `AzureEventGrid` service tag (Azure's group of addresses) lets in every Event Grid customer in the world. Any of them can create a subscription that points at your URL.

To prove it, look at the refund log. There is no `Authorization` header and no `aeg-subscription-name` header. The client IP is outside Azure. The payments topic never published that event ID.

**2. Production architectural fix**

1. **Limit the damage today.**
   - Turn off automatic refunds and send refunds to manual review.
   - Compare every refund since the webhook went live with the payment processor's own reversal records. Take back any that do not match.
   - Change the URL only as a short-term measure.
2. **Check the identity of every delivery with Microsoft Entra ID.**
   - Create an app registration (the app's identity record) for the webhook, with the **AzureEventGridSecureWebhookSubscriber** app role.
   - Assign that role to the **Microsoft.EventGrid** service principal (its identity in your tenant). Also assign it to the app or user that creates the subscription. Learn added this check on the creator in March 2021 to close a security hole. So someone who creates subscriptions without your permission cannot send deliveries to your app.
   - Set the Entra tenant ID and application ID or URI on the subscription. Event Grid then sends a bearer token (a signed proof of identity) "in every message".
3. **Check the token properly:**
   - signature and lifetime;
   - `iss` (issuer) is your tenant;
   - `aud` (audience) is your app ID URI or client ID;
   - `roles` contains the role;
   - `appid`/`azp` (calling app) equals the Microsoft.EventGrid application ID in your tenant. Look it up there. Learn notes that it is different in each cloud.

   The role check alone is not enough. The person who creates the subscription also has the role, and could call you directly.

   A weaker option is a **shared secret** in the query string, or a fixed `Authorization` delivery property (marked "Is secret"). Learn documents both, with changing between two secrets. It is still a secret that anyone holding it can use, and it never expires.
4. **Check the outer details before you look at the data.**
   - `aeg-subscription-name` is on an approved list.
   - `topic` or `source` equals the resource ID of the payment platform's topic.
   - `eventType` is on an approved list.
   - The body passes schema validation (format check), with a size limit. Anything else gets a 401 or 403.
5. **Never pay based on the event data.** Use the event only as a signal. Read the payment again from the processor's API or ledger, and confirm all of these:
   - its status really is reversed;
   - the refund amount is not more than the amount that was taken, in the same currency;
   - no refund exists yet for that reversal.

   Make the refund idempotent (safe to repeat) on `paymentId + reversalId` ([Q215](#sa-m05/h-q215-idempotency-keys-for-a-timed-out-debit)).
6. **Set business limits and keep an audit trail.**
   - Hold refunds for a second approver if they are above a value set by your finance team. Do the same when one account gets too many refunds in a day.
   - Write an audit record that can only be added to. It holds the token's `appid`, the subscription name, the event ID and the state you read again ([Q209](#sa-m05/h-q209-tamper-evident-saga-log-for-card-reversals)).
7. **Make the event smaller.** Publish thin `PaymentReversed` notifications that carry only IDs. Then a forged event has no values that can control anything.

**3. Key trade-offs**

| Option | Strength | Cost |
|---|---|---|
| Entra token | Signed, short-lived, identifies Event Grid | App role setup and token checking code |
| Query or header secret | Simple, works anywhere | A fixed secret, must be changed by hand |
| Service tag or IP filter | Cuts unwanted traffic | Not authentication at all |
| Read again before acting | Beats forged and old events | One extra API call per refund |

For money, reading again is not optional, whatever transport authentication you choose.

#### Follow-up question and quick answer

> **Follow-up:** The payment processor's API is down during a sudden rise in refunds. Do you trust the event data just this once?
>
> **Quick answer:** No. Put the refund request in a queue as pending, and process it when the API is back. A late refund is a customer service problem. A forged or duplicate refund is a loss and an audit finding. Tell customers about the delay rather than weaken the check.

> 🔗 **Go deeper:** [The validation order, step by step](#sec-tokens/h-the-validation-order-step-by-step) · [1. The app registration: v2 tokens, scopes and app roles](#sec-tokens/h-1-the-app-registration-v2-tokens-scopes-and-app-roles) · [Idempotency: making repeats harmless](#messaging-delivery/h-idempotency-making-repeats-harmless)

### Q274. Session takeover loop after a meter firmware release

> **Scenario.** A smart meter maker moves 80,000 devices to the Event Grid MQTT broker. After a device software release, 3,000 meters reconnect every few seconds, and their readings arrive in bursts with gaps. The broker is healthy and all other devices are stable. What is the likely root cause, and how do you prove it?

> **The idea:** An MQTT broker allows one live connection per client ID. Two devices using the same ID keep pushing each other off.

#### Architectural answer

**1. Root cause / core challenge**

The broker is healthy and one group of devices is unstable. That points at the client. The most likely cause is **session takeover** (a new connection pushes out the old one).

The broker identifies a session by the `ClientId`, which must be unique in the namespace. Learn says that the same authentication name, reconnecting with the same session name, "can take over its existing session". The lifecycle event (a connect or disconnect notice) with reason `SessionTakenOver` means the "previous connection" was closed.

Suppose the new firmware opens a second MQTT connection. For example, a new diagnostics or OTA (over-the-air update) program reuses the meter's certificate and `ClientId`. Then the two connections keep pushing each other out.

Each one reconnects after a short wait, so the device goes on and off. Readings are held while it is disconnected and sent in bursts. QoS 0 (send once, no confirmation) readings that are on the way during a takeover can be lost.

Two other firmware causes look similar:

- **Keep-alive changes.** A new power-saving sleep misses PINGREQs (the "still here" signals). The documented example in the disconnect log shows `ClientError` with "Timed out per negotiated Keep Alive". The broker's maximum keep-alive is 1,160 seconds.
- **Throttling after a burst.** Sending a backlog can break the limits per session (1,000 inbound messages in flight, 1 MB/s). This shows as `QuotaExceeded`.

There is also a knock-on risk. The broker's capacity is measured in TUs (throughput units). 80,000 sessions need at least 8 TUs (10,000 sessions per TU). The namespace then accepts 1,600 CONNECTs a second (200 per TU).

Say 3,000 meters reconnect every 3 seconds (illustrative). That is 1,000 a second. With two connections pushing each other out, it doubles to 2,000.

That is enough to cause `ConnectPacketsPerNamespace` throttling for healthy meters too.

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

1. **Prove it before you change anything.** These steps tell the three possible causes apart:
   - Subscribe to the namespace's `MQTTClientSessionDisconnected` lifecycle events. Count `disconnectionReason` for each `clientAuthenticationName`. `SessionTakenOver` confirms the loop. `ClientError` or `QuotaExceeded` point at the other causes.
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

   - Expect all 3,000 meters to be on the new firmware, with one main reason. A packet capture (recording of network traffic) from a test meter should show two TLS sessions.
   - Check the `MQTT.ThrottlingEnforcements` metric by `ThrottleType`.
2. **Reduce the harm with a rollback in stages.** Roll back one ring (group of devices; illustrative: 300 meters). Watch their disconnects fall to the normal level. That proves the cause. Then roll back the rest.
3. **Fix the firmware for good.** Use one MQTT connection per device, and send the OTA program's traffic through it too. If you really need two connections:
   - give each a fixed, different session name (`meter-123-ota`);
   - raise **Maximum client sessions per authentication name** to 2;
   - keep the same authentication name, so topic templates still match the device.

   Learn advises reconnecting with the same fixed session names, never new ones. Offline sessions count against the limit.
4. **Make reconnects gentle.**
   - On an MQTT v5 server DISCONNECT with "Session taken over" (reason code 0x8E in the MQTT 5 specification), wait a long time and log it. Do not compete to reconnect.
   - Otherwise, wait longer after each try, up to a limit, with a random delay. Do the same as for the IoT gateways in [Q240](#sa-m05/h-q240-jittered-reconnects-for-50-000-iot-gateways).
   - Use QoS 1 (delivery confirmed) for readings, so a takeover loses nothing.
5. **Add safety rules.**
   - Alert when the takeover rate for a firmware version passes a limit.
   - Before each ring of a release, check "disconnect reasons by firmware" and stop if it is bad.

**3. Key trade-offs**

- **One shared connection** is simplest for the broker. But inside the firmware, the OTA program and the readings now depend on each other.
- **Two sessions per device** keep the programs apart. But they double the session count against the 10,000-per-TU budget. For 80,000 meters, that can mean up to 16 TUs.
- **Choose differently:** if the reason is keep-alive, fix the sleep timer and do not change the session design.

#### Follow-up question and quick answer

> **Follow-up:** Lifecycle events show `SessionTakenOver` for a meter whose firmware you have already fixed. What now?
>
> **Quick answer:** Assume a copied identity. Two physical devices are showing the same certificate, perhaps a repaired unit or a copied key. Turn off that client in the broker, compare where each connection comes from, and give out a new unique certificate. It is the per-device identity problem in [Q275](#sa-m06/h-q275-one-leaked-certificate-for-25-000-thermostats).

> 🔗 **Go deeper:** [Retries done right: backoff, jitter and budgets](#sd-resilience/h-retries-done-right-backoff-jitter-and-budgets) · [The four Azure messaging services at a glance](#services-messaging/h-the-four-azure-messaging-services-at-a-glance)

### Q275. One leaked certificate for 25,000 thermostats

> **Scenario.** A building control company's 25,000 thermostats all sign in to the Event Grid MQTT broker with one shared certificate. Each may publish or subscribe to any topic. Opening up one device leaks the key. How do you redesign device identity, topic spaces and permissions, and send the change to devices over the network?

> **The idea:** One shared certificate means one identity with shared rights. Give each device its own, and let it use only its own topics.

#### Architectural answer

**1. Root cause / core challenge**

One key means 25,000 identities, and each identity is allowed to do everything.

The shared certificate only works with **ThumbprintMatch** (check by certificate fingerprint). Learn says it allows "reuse of the same certificate across multiple clients". The broker then takes the authentication name from the `Username` in CONNECT. So whoever holds the key can claim the name of *any* thermostat.

The permissions make it worse. A permission binding on `$all` over a `#` topic space (every topic) lets an attacker do three things:

- read the telemetry (sensor data) of every building;
- send temperature setting commands to every device;
- send false readings.

Cancelling the certificate would stop the whole fleet working. That is why it was never changed.

To prove the risk, list the client resources and check their `allowedThumbprints`. You will find the same value everywhere. Review the permission bindings for `$all` and `#`. Then search the logs for abuse:

- `SuccessfulMqttConnections` entries for one authentication name at the same time as `SessionTakenOver` events (an attacker pushing out the real device);
- `FailedMqttSubscriptionOperations` entries that show someone testing topics.

**2. Production architectural fix**

1. **Contain, with no firmware change.** Reduce permissions first, because that is done on the server and works at once. Learn notes that changes to topic spaces can take a couple of minutes to reach everywhere.
   - Topic space `devices-telemetry` with the template `buildings/${client.attributes.building}/devices/${client.authenticationName}/telemetry`, given to the group `thermostats` as **Publisher**.
   - Topic space `devices-commands` with `.../devices/${client.authenticationName}/commands`, given to the same group as **Subscriber**.
   - Only the `controllers` group (backend services) may publish commands.
   - Delete the `$all` binding.

   A stolen key can still pretend to be one thermostat at a time. But it cannot read the whole fleet or command other devices.

   Plan around these limits: 10 client groups, 10 topic spaces with 10 templates each, and 100 permission bindings. Groups are queries on attributes, such as `attributes.type = "thermostat"`.
2. **Give each device its own identity.** Register your fleet's **intermediate CA** (a certificate that signs other certificates) with the namespace. Learn says to upload the certificate that signed the device certificates, up to 10 CA certificates. Use **SubjectMatchesAuthenticationName**. The broker checks the certificate chain. It also checks that the name in the certificate matches the client's authentication name. So a key only opens its own device.
   - Create each key **on the device**, inside a secure chip (secure element or TPM) where the hardware has one. The device sends a certificate signing request (CSR) to your setup service, and the key never leaves the device.
   - Start this enrolment (registration) with something that the leaked key does not give an attacker. Examples are a secret set for each unit in the factory, a hardware proof, or pairing again by an installer. If enrolment only needs the shared certificate, the attacker could get new, valid identities.
3. **Roll out over the air with a period that uses both credentials.**
   - Ship firmware that keeps the shared certificate as a fallback, registers, and then connects with its own certificate.
   - Move devices in rings (groups; illustrative: 1%, 10%, 50%, 100%). Mark each device's client resource as moved when its first connection with its own certificate works.
   - Your API version may not let you change a client's checking method in place. Then use the thumbprint field as the bridge. `allowedThumbprints` holds up to two values. So list the shared and new thumbprints, then remove the shared one (shape only, check the current docs).
4. **Cancel the old certificate.** As each device moves, remove the shared thumbprint from that client resource, or disable it. Learn lists "client got disabled" and "client configuration changed" as reasons for a `ClientAuthenticationError` disconnect. So the old connection is removed at once.
   - Devices that have not moved stay on the shared certificate only in a very limited group, with a fixed end date. After that, someone visits them.
5. **Size the namespace and keep checking it.** 25,000 registered clients at 10,000 per TU needs at least 3 TUs. Add a yearly change of each device's certificate. Alert on `SessionTakenOver` (possible copies). Review the permission bindings regularly.

**3. Key trade-offs**

- **CA chain or thumbprint:** a CA chain grows without editing the registry at each change of certificate. But to cancel one, you disable the client resource. There is no CRL (list of cancelled certificates). Learn does not describe CRL or OCSP (live certificate status) checks for the broker, so check the current docs.
- **Keys on the device** need hardware support and a setup service. But taking apart one device then exposes one device, not the fleet.
- **Slow devices:** a long period with both credentials keeps the leaked key useful. Set the deadline and enforce it.

#### Follow-up question and quick answer

> **Follow-up:** Some thermostats have no secure chip and little storage. Do they get an exception?
>
> **Quick answer:** They get a software key for each device, made at first start-up and stored encrypted, plus tighter permissions and certificates that expire sooner. Then taking one apart exposes one device. List this group in the risk register (record of known risks). Require a secure chip in the next hardware version.

> 🔗 **Go deeper:** [Q47. Design key and secret rotation across VaultPay so that nothing goes down when a key changes.](#sec-interview-tier3/h-q47-design-key-and-secret-rotation-across-vaultpay-so-that-nothing-goes-down-when-a-key-changes) · [Authorisation models: RBAC, ABAC and ReBAC](#sec-entra-authz/h-authorisation-models-rbac-abac-and-rebac)

### Q276. Pull delivery or Service Bus for a no-inbound bank

> **Scenario.** A bank's mainframe team must receive Event Grid events inside a network that allows no incoming connections. The rate is about 2,000 events a second, with peaks at month end. Do you use Basic tier push into a Service Bus queue, or a Standard tier namespace with pull delivery? Why?

> **The idea:** A network with no incoming connections must **pull** events. Both designs can do that, so compare the number of steps and the limits.

#### Architectural answer

**1. Root cause / core challenge**

Both designs solve "no inbound connections" the same way. The consumer opens an **outbound** connection and pulls. The real choice is about the number of steps, the limits and the behaviour.

- **Basic push into Service Bus.** Learn says push cannot use private endpoints (private network addresses) in either tier. So Event Grid delivers over public IP addresses. It uses a managed identity with Azure Service Bus Data Sender on the queue. The adapter (your connecting program) then receives from Service Bus over AMQP.
- **Namespace pull.** Learn calls pull "queue-like". *receive* returns a lock token for each event. Then the consumer can *acknowledge* (done), *release* (give back, maybe after a delay), *reject* (refuse) or *renew the lock*. Only pull works over a private endpoint.

Then check the limits against the load:

| | Basic custom topic | Namespace topic (Standard) |
|---|---|---|
| Ingress (incoming) | 5,000 events/s or 5 MB/s per topic. Events are counted in 64 KB pieces | 1,000 events/s or 1 MB/s **per TU**, up to 40 TUs |
| Egress (outgoing) | push to the handler | 2,000 events/s or 2 MB/s per TU for receive, and the same again for settlement calls |
| Retention (keeping) | 1 day | up to 7 days |
| Sources | your own events, Azure system events and partner events | **only CloudEvents from your own applications** |

The last row matters. A namespace cannot take Azure system events, such as BlobCreated, directly. On the network side, confirm which outbound ports are open. HTTPS 443 through a proxy is usual. If AMQP on 5671 is closed, a Service Bus client needs AMQP over WebSockets on 443.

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

My advice is **namespace pull**, unless one of the exceptions in step 5 applies.

1. **Size the namespace.** At 2,000 events/s the namespace needs at least 2 TUs for incoming events. Assume month-end bursts reach three times that (illustrative). Then 6,000 events/s needs 6 TUs. Turn on namespace **autoscale** with a minimum of 3 and a maximum of about 10 TUs. On Basic, a burst above 5,000 events/s hits that topic's fixed limit.
2. **Set up the subscription.** Use `deliveryMode: Queue`. Set `receiveLockDurationInSeconds` (60–300 s, default 60) above your slowest mainframe call, and set `maxDeliveryCount`. Set `eventTimeToLive` to cover a month-end outage, within the topic's retention. **Set up a Blob dead-letter destination** (a place for failed events). Learn says rejected events are dropped if there is no dead-letter destination.
3. **Go private.** Add a private endpoint to the namespace. Your own data centre must be able to resolve the `privatelink` DNS zone over ExpressRoute ([Q120](#sa-m03/h-q120-migrating-70-vnets-to-dns-private-resolver)). Turn off public access, and sign in with Entra ID, not keys.
4. **Write a consumer that settles each event.** Run several receivers on one subscription (shape only; check the current docs):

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
   - the mainframe needs processing **in order** for each account (sessions, [Q251](#sa-m06/h-q251-whale-customer-serialised-on-one-session)), duplicate detection or transactions; or
   - the team already runs Service Bus dead-letter tools and redrive ([Q258](#sa-m06/h-q258-owned-redrive-for-220-000-dead-lettered-refunds)).

   Then add a dead-letter container on the subscription, and size Service Bus for the month-end peak.

**3. Key trade-offs**

- **Pull means fewer moving parts.** One service, one step, 7-day retention and a private path from end to end. You give up sessions and transactions.
- **Push into Service Bus means two brokers.** One part goes through a public address and the topic keeps events for only 1 day. In return you get Service Bus behaviour and tools.
- **Neither design is exactly-once.** An expired lock or a release causes delivery again. So the adapter must remove duplicates using the CloudEvent `id` ([Q217](#sa-m05/h-q217-inbox-table-for-a-scaled-out-points-consumer)).

#### Follow-up question and quick answer

> **Follow-up:** The mainframe's batch window means the adapter is down for four hours every night. Does pull still work?
>
> **Quick answer:** Yes, this is a classic case for pull. Events wait as long as the subscription's time-to-live allows, up to 7 days. Choose the number of TUs for the catch-up speed after the window. Alert on the age of the oldest unconfirmed event.

> 🔗 **Go deeper:** [Event Grid: the doorbell](#services-messaging/h-event-grid-the-doorbell) · [The rest of the Azure family](#messaging-choosing/h-the-rest-of-the-azure-family) · [At-least-once: ack after](#messaging-delivery/h-at-least-once-ack-after)

## Event Hubs: partitions, consumer groups, checkpointing, Capture and geo-replication (Q277–Q287)

**Event Hubs** stores a stream of events in **partitions**. Readers move through it at their own pace and save their position.

### Q277. Hot site key pins 60 percent to one partition

> **Scenario.** A wind farm company uses the site ID as the Event Hubs key. One offshore site now sends 60% of all events. So one partition is limited and its consumer is 25 minutes behind, while the other 31 partitions sit idle. How do you spread the load? Which ordering guarantee do you give up?

> **The idea:** A partition key always maps to the same partition. One busy key therefore overloads one partition. Splitting the key gives up order at the wider level.

#### Architectural answer

**1. Root cause / core challenge**

This is the Event Hubs version of the big customer in [Q251](#sa-m06/h-q251-whale-customer-serialised-on-one-session). Learn says the partition key goes through a **static hash** (a fixed calculation) to choose the partition. So every event from the offshore site lands in the same partition, however big the namespace is.

A partition is one ordered log, and that gives two limits:

- **Incoming data.** Learn's planning figure for Standard is about 1 MB/s in and 2 MB/s out per partition. Adding TUs (throughput units) raises the namespace's limit, not the limit of one log.
- **Processing.** Only one processor in a consumer group (one set of readers) owns a partition. Learn says the event handler is called **one after another** for each partition. So 60% of the traffic goes through one handler loop on one instance, while 31 instances do nothing.

The design mistake is the ordering scope (how much must stay in order). Turbine 7's reading does not need to wait for turbine 41's. Order matters for each turbine, so the site is the wrong key.

To prove it:

- Set `TrackLastEnqueuedEventProperties` on the processor. For each partition, log the last sequence number that arrived minus the one you just processed. One partition will have almost all of the lag.
- `ServerBusy` errors on sending and the `ThrottledRequests` metric rise with the offshore site's traffic.
- Check each partition with `GetPartitionPropertiesAsync`. The sequence numbers on one partition grow much faster than on the others.

**2. Production architectural fix**

1. **Reduce the harm first.** Make the handler for the busy partition cheaper. Process in batches and write in bulk. Inside that partition you can process different turbines in parallel. Each turbine must keep its own order. Save your checkpoint (read position) only up to the oldest event that is still being processed. Check that the namespace has spare TUs.
2. **Change the key to the smallest unit that needs order.** Use a combined key, `siteId:turbineId`. All events of one turbine stay in order on one partition. The offshore site's turbines spread across all 32. Shape only; check the current docs:

```csharp
await using var producer = new EventHubBufferedProducerClient(fqdn, "telemetry", cred);
await producer.EnqueueEventAsync(
    new EventData(payload) {
        Properties = { ["turbineSeq"] = reading.Seq, ["eventTimeUtc"] = reading.TimeUtc } },
    new EnqueueEventOptions { PartitionKey = $"{reading.SiteId}:{reading.TurbineId}" });
```

   If no consumer needs order per turbine, for example for averages over time windows, send with **no key**. Learn says sends with no key go round-robin (to each partition in turn), which spreads load best.

3. **Say clearly what you give up.** You lose **one total order across a site**. Two turbines at the same site can now be read in a different order from the order they were sent. Anything that needs a site-wide view must rebuild it later:
   - by event time with an allowance for late events, in Stream Analytics or Spark windows;
   - by the number per turbine, `turbineSeq`, added at the gateway ([Q248](#sa-m05/h-q248-per-account-sequencing-instead-of-wall-clocks)).

   Site-wide control events, such as curtailment (reducing output), should carry their own version number. Do not rely on the position in the log.
4. **Switch over safely.** At the switch, a turbine's older events may still be waiting behind the 25-minute backlog on the old partition. Newer ones arrive on a new partition. Consumers keep the last applied `turbineSeq` for each turbine and drop anything older (a version guard). The other choice is to hold the new consumers until the old partition has passed a switch-over marker.
5. **Add a safety rule.** Alert when one partition's share of incoming events or of lag passes a limit. Load-test with uneven data like the real data. Review keys whenever one customer or site can grow without limit.

**3. Key trade-offs**

| Choice | Gain | Cost |
|---|---|---|
| `siteId:turbineId` key | Load spreads, and order per turbine holds | No site-wide order. Two big turbines can still hash to the same partition |
| No key | The best spread | No order at all, so consumers must accept wrong order |
| Keep the site key, add TUs | No code change | Does not help. The single partition is the limit |

#### Follow-up question and quick answer

> **Follow-up:** One offshore turbine alone is 10% of all events. What now?
>
> **Quick answer:** Then that turbine is the big customer, and the ordering unit must get smaller again, to turbine plus sensor channel. That only works if consumers need order per channel. If they really need order for the whole turbine, one partition and one handler limit its speed. Make that handler fast, batch its work, and state the limit.

> 🔗 **Go deeper:** [The whale customer problem](#messaging-delivery/h-the-whale-customer-problem) · [Why a key gives you ordering](#messaging-delivery/h-why-a-key-gives-you-ordering) · [A safety net: make consumers tolerant of disorder](#messaging-delivery/h-a-safety-net-make-consumers-tolerant-of-disorder)

### Q278. Eight partitions outgrown with per-match ordering

> **Scenario.** A sports data platform chose 8 Event Hubs partitions four years ago. Volume is now five times higher, and no more than eight consumers can work at once. Do you create a new event hub with more partitions, change tier or change the keys? How do you move without breaking order within each match?

> **The idea:** The number of partitions limits how many readers in one consumer group can work at once. Changing it may mean a new event hub.

#### Architectural answer

**1. Root cause / core challenge**

Learn says it directly: **the number of partitions is the largest number of parallel consumers per consumer group**. Each partition has one processor that owns it, and a ninth instance gets nothing.

The usual way out is narrower than people think:

- **Standard.** You cannot change the number of partitions after you create the event hub, and the tier maximum is 32 per hub.
- **Premium and Dedicated.** You can **increase** partitions but never reduce them. Premium allows up to 100 per hub, within 200 per PU (processing unit) across the namespace. Dedicated allows 1,024 per hub.
- **What adding partitions does.** Learn warns that the link from key to partition changes. Events for a match already in progress start to land on a different partition and can overtake older ones. Learn advises producers that use keys to finish reading all existing partitions before you raise the count.
- **Changing tier.** Learn's Premium FAQ says that you cannot migrate a Standard namespace to Premium. So "change tier" means a **new namespace**.

Before you choose, find where the 5× growth came from:

- **More matches at the same time** means more partitions help.
- **Heavier matches** (for example, new player-tracking data) means one match can fill one partition and its handler. More partitions will not fix that.

Prove which it is from events per match per minute and lag per partition.

**2. Production architectural fix**

1. **Reduce the harm first.** Inside each partition, process different matches at the same time, but keep each match in order (a small queue per key). Save the checkpoint (read position) only up to the oldest unfinished event. This raises throughput without changing the layout.
2. **Choose the target.** If the 5× comes from more matches, create a **new event hub** with spare room. Use 32 on Standard if the namespace's 40 TUs still cover incoming data and the outgoing data to all readers. Otherwise use a **Premium namespace** with, say, 64 partitions (illustrative). Learn says the number of partitions does not change the price. Provide extra once, rather than resize under load.
3. **If single matches are too busy, change the key.** Keep `matchId` as the key for the ordered event feed. Move the large volume of tracking data to a separate hub with the key `matchId:playerId`. Consumers join the two using the match clock.
4. **Move match by match, between matches.** A match has a clear start and end, so you never need to move one while it is running:
   - A routing table maps each `matchId` to a hub. Matches that **start** after the switch time T go to the new hub. Matches already live stay on the old hub until they end.
   - Consumers read from both hubs during the change, in separate consumer groups with separate checkpoint containers.
   - When the last old match is processed, remove the old consumers. Keep the old hub until its data expires.
   - Every match lives in exactly one hub. So order per match holds, with no draining and no pause.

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

5. **On Premium, plan for later growth.** Add partitions only when **no matches are live**, after the consumers have finished reading. New matches then hash cleanly into the new layout. Restart all processor instances after you add partitions, as Learn recommends, so every instance sees the new count.

**3. Key trade-offs**

| Option | Gain | Cost |
|---|---|---|
| New hub, Standard, 32 partitions | Cheapest step | Only 4× more parallel work against 5× more volume, and you cannot go past 32 |
| Premium namespace | Separate resources, and partitions can grow later | Higher fixed cost. New address, identities and private endpoints |
| Parallel work by key inside a partition | No migration | Checkpointing is harder, and it does not help one very busy match |
| Switch using two hubs | No break in order | A routing table, and two sets of consumers running for a while |

#### Follow-up question and quick answer

> **Follow-up:** Why not just add partitions to the existing hub on Premium and accept a few seconds of wrong order?
>
> **Quick answer:** Because it is not just a few seconds. The later events of every live match move to a new partition and can overtake its backlog. Analytics such as possession or scoring order then become wrong, with no warning. If the schedule has a quiet time with no live matches, add the partitions then. That is a valid and cheaper option.

> 🔗 **Go deeper:** [Partition count — the number you can't take back](#messaging-kafka/h-partition-count-the-number-you-can-t-take-back) · [Choose the smallest unit that needs ordering](#messaging-delivery/h-choose-the-smallest-unit-that-needs-ordering) · [Event Hubs — Kafka-shaped, Azure-managed](#messaging-kafka/h-event-hubs-kafka-shaped-azure-managed)

### Q279. Backfill reader drains shared Standard egress

> **Scenario.** An airline's flight operations namespace on Event Hubs Standard takes in data comfortably at peak. But a new data science reader starts from the beginning of the stream, and all five consumer groups fall behind with limit errors. Why does one new reader slow everyone? How do you size and separate the namespace?

> **The idea:** On Standard tier, all event hubs and readers share one pool of capacity. One reader catching up can starve the others.

#### Architectural answer

**1. Root cause / core challenge**

On Standard, throughput units (TUs, blocks of capacity) are **one shared pool**. Learn says one TU gives:

- ingress (incoming data) of up to 1 MB/s or 1,000 events/s;
- egress (outgoing data) of up to 2 MB/s or 4,096 events/s.

All event hubs in the namespace share those TUs. So do all partitions and consumers.

Outgoing capacity is not shared fairly between consumer groups. Here is an illustrative example. With 10 TUs, incoming data peaks at 3 MB/s, well under the 10 MB/s incoming limit.

Five live consumer groups each read the whole stream. So outgoing data is 5 × 3 = 15 MB/s of the 20 MB/s limit. The new reader starts from the oldest event still kept, up to 7 days of backlog.

It is not limited by the live rate. So it reads as fast as the broker allows, and takes the other 5 MB/s and more. Every live group then competes for what is left.

Learn notes that going over the outgoing limit does not raise the `ServerBusy` error, as going over the incoming limit does. Reading just cannot go faster. So the signs are:

- the `ThrottledRequests` metric;
- `OutgoingBytes` flat at TUs × 2 MB/s;
- lag growing in every consumer group from the minute the backfill (reading old data) started.

A second limit can also cause trouble. Learn limits receive requests at the same time to 5,000 per event hub, across **all** consumer groups. So a backfill with many parallel receivers can fill that too.

To prove it, chart `OutgoingBytes` and `OutgoingMessages` against the TU limit. Add the start time of the data-science job, and check each group's lag. Incoming data stays flat while outgoing data hits the limit.

**2. Production architectural fix**

1. **Reduce the harm first.** Pause the backfill, or slow it in the client (smaller batches, a delay between receives). Raise TUs, or turn on **auto-inflate** (automatic adding of TUs) with a sensible maximum. Learn says auto-inflate exists only on Standard and **never scales down**. So add a runbook or automation that scales down.
2. **Move old data off the hub.** Turn on **Capture** (automatic copy to files) to Data Lake Storage. Learn says Capture copies from internal storage and **does not use the TU outgoing quota**. On Standard it is billed per TU. Premium and Dedicated include it. Data science reads Avro or Parquet files from the lake instead of replaying the hub. Capture only copies events that arrive after you turn it on. So turn it on before the next backfill is needed.
3. **Size correctly.** The number of TUs is the largest of these:
   - incoming MB/s ÷ 1;
   - incoming events/s ÷ 1,000;
   - total outgoing MB/s for all groups ÷ 2;
   - total outgoing events/s for all groups ÷ 4,096.

   Then add spare room for bursts. With the illustrative numbers above, live outgoing data alone needs ≥ 8 TUs. So plan about 12 with spare room.
4. **Separate the workloads where it matters.**
   - **Premium** gives each namespace its own CPU and memory in processing units. Learn's table shows no limit per unit there. **Application groups** (Premium and Dedicated only) can limit `OutgoingBytes` or `OutgoingMessages` for each Entra application. Learn notes that a limited receiver just slows down, with no error.
   - Or keep Standard for the business operations path, and give analytics its own copy. Use Capture, or a job that forwards to a separate namespace.
5. **Control consumer groups.** Each new group states its expected outgoing data and its start position when it joins. Backfills use Capture by default. Alerts fire when `OutgoingBytes` passes 80% of the TU limit.

**3. Key trade-offs**

- **More TUs.** The fastest fix. But you pay every hour for peak room, and you still share one pool.
- **Capture for old data.** Cheap, and it removes the competition. It adds a lake and consumers that read files. Data arrives in Capture time windows, not live. It cannot fill in the time before you turned it on.
- **Premium plus application groups.** Real separation and limits per app, at a higher fixed cost and with a new namespace.
- **Choose differently** if the backfill is rare and short. Then a planned run at a quiet time, with a rate limit in the client, is enough.

#### Follow-up question and quick answer

> **Follow-up:** Data science needs data from before you turned Capture on. What do you do?
>
> **Quick answer:** Run one watched replay from the data the hub still keeps, at a quiet time. Use a rate limit in the client and more TUs for a while. Write it straight to the lake, so nobody has to replay again. If the data is older than the keep-for period, it must come from the source systems.

> 🔗 **Go deeper:** [Event Hubs: the conveyor belt](#services-messaging/h-event-hubs-the-conveyor-belt) · [Retention, compaction and tiered storage](#messaging-kafka/h-retention-compaction-and-tiered-storage) · [Replay — moving the bookmark](#messaging-kafka/h-replay-moving-the-bookmark)

### Q280. Two teams splitting partitions on the default consumer group

> **Scenario.** Two teams at a supermarket chain both use the $Default consumer group and the same checkpoint (saved reading position) storage. Each team sees about half of the till events, and stock and loyalty totals slowly drift apart. What is happening? What rules stop it happening again?

> **The idea:** Readers in the same **consumer group** share the partitions between them. Each application that needs all events needs its own group.

#### Architectural answer

**1. Root cause / core challenge**

The two applications have become **one consumer** without knowing it. Learn says the event processor shares partition ownership evenly between all active processors for the same event hub and consumer group. It organises this through ownership records in the checkpoint store. These hold the namespace, hub, consumer group, owner ID and partition.

Same hub, same `$Default` group and same container. So the stock processors and the loyalty processors claim from one shared table. With 16 partitions and equal numbers of instances, each app owns about 8. Each app then processes only its own partitions, and **saves checkpoints for them**.

The drift is worse than a clean 50/50 split. Whenever instances are added or restart, partitions move *between the apps*. The new owner continues from the *other* app's checkpoint. So it skips events it never saw. Which events each total misses depends on the timing of deployments. So the gap is uneven and slowly grows.

Separate containers alone would not fix it. The processor uses exclusive (epoch) receivers. Learn says only one of these can own a partition in a consumer group. So the two apps would keep disconnecting each other with `ConsumerDisconnected`.

To prove it:

- List the ownership blobs. The owner IDs come from instances of both apps.
- Log partition claims at `PartitionInitializingAsync` and `PartitionClosingAsync`. Claims move between the apps after each deployment.
- Add up the events each app processed per hour and compare with `IncomingMessages`. Each app gets about 50%, and the two add up to about 100%.

**2. Production architectural fix**

1. **Separate them now.** Create `cg-stock` and `cg-loyalty`. Learn allows 20 consumer groups per hub on Standard and 100 on Premium. Give each its own checkpoint container. Learn advises one container per consumer group, with nothing else in the account. Redeploy each processor with its own group and container.
2. **Reconcile by replay** (read the events again). Start each new group from an arrival time before the incident, using `EventPosition.FromEnqueuedTime` when no checkpoint exists. The handlers must be idempotent (safe to repeat) on partition plus sequence number, or on the till transaction ID ([Q217](#sa-m05/h-q217-inbox-table-for-a-scaled-out-points-consumer)). Then events that each app already handled are not counted twice. This only works within **retention** (how long events are kept). On Standard the maximum is 7 days, and Learn's default is 1 hour. So check the hub's setting first. Anything older must be rebuilt from the till system's own records, or from Capture if it was on.
3. **Make the mistake impossible.** Create consumer groups and checkpoint storage with code, for each application. Give each app's identity a role on **its own container only**. Then sharing a container fails at start-up, instead of silently splitting the stream. Shape only; check the current docs:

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

4. **Add safety rules.**
   - A shared processor wrapper (your own helper library) refuses to start on `$Default`.
   - Pull-request review of any new consumer.
   - A daily check compares each group's processed count with the hub's incoming count.
   - An alert fires when the ownership store shows owner IDs from more than one application.

**3. Key trade-offs**

- **One group per app.** Each group reads the whole stream again and uses outgoing capacity. Five apps means five times the incoming data. Size TUs for it ([Q279](#sa-m06/h-q279-backfill-reader-drains-shared-standard-egress)).
- **Replay to reconcile.** Exact, but only within retention, and only if handlers are idempotent.
- **RBAC per container.** Strong enforcement, but more role assignments in IaC. It is worth it.
- **Choose differently** only when the two apps really are one consumer, such as one service split into two deployed parts. Then they share a group on purpose and route work between themselves.

#### Follow-up question and quick answer

> **Follow-up:** Could Azure Policy simply stop anyone from using `$Default`?
>
> **Quick answer:** Not reliably. `$Default` always exists. The choice of consumer group happens on the data plane (while reading data), which Policy does not see. Enforce it where you can: a checkpoint container per app with limited RBAC, a helper library that rejects `$Default`, and alerts from reconciliation.

> 🔗 **Go deeper:** [Consumers, consumer groups and offsets](#messaging-kafka/h-consumers-consumer-groups-and-offsets) · [4. The Event Hubs-native way: EventProcessorClient with Blob checkpoints](#messaging-kafka/h-4-the-event-hubs-native-way-eventprocessorclient-with-blob-checkpoints) · [9. Monitoring lag the way that actually helps](#messaging-kafka/h-9-monitoring-lag-the-way-that-actually-helps)

### Q281. Checkpoint cadence between throttling and replay

> **Scenario.** A payments company's Event Hubs consumer saves a checkpoint to Blob Storage after every event. At 15,000 events a second, the storage account limits it and speed collapses. The team switches to every 10 minutes, and each rebalance now replays millions of events. How do you choose how often to checkpoint?

> **The idea:** A **checkpoint** is a saved reading position. Saving it too often overloads storage; too rarely means replaying a lot after a restart.

#### Architectural answer

**1. Root cause / core challenge**

A checkpoint (saved read position) is a blob write. The team put one on the main path of every event, and two limits were hit.

- **Storage request rate.** At 15,000 events a second, a checkpoint per event means 15,000 blob writes a second. In the SDK's blob layout, all checkpoints for one consumer group sit under a shared name prefix. Learn's current Blob targets allow **up to 3,500 write requests a second per partitioned prefix** on the hot, cool and cold tiers. Above that, Storage returns 503 (Server Busy) or 500 (Operation Timeout). The SDK retries, so the team sees slowness, not errors.
- **One after another per partition.** Learn says the handler is called **sequentially for a given partition**. With 32 partitions (illustrative), each must handle about 470 events a second. That is about 2 ms per event. Waiting for a storage round trip on every event uses up that time. So the partition falls behind even before throttling starts.

The 10-minute setting goes too far the other way. The amount replayed after a crash or a rebalance (partitions move to other instances) is **checkpoint interval × rate per partition**:

- 600 s × 470 ≈ 280,000 events for each partition that moves;
- up to 600 × 15,000 = 9 million events when the whole fleet restarts.

Learn warns that a checkpoint per event "can have performance and cost implications". It expects the downstream systems to be idempotent (safe to repeat) instead.

To prove it, split Storage `Transactions` by response type. Server-busy responses rise with throughput, and handler traces show that most time goes on checkpoints. After the change, the duplicates per deployment are about the partitions moved × 280,000.

**2. Production architectural fix**

1. **Decide the replay budget first.** Decide how many seconds of repeated work the payment path can handle after a crash, say 10 seconds (illustrative).
2. **Checkpoint each partition by count or time, whichever comes first.** Use 5,000 events or 10 seconds (illustrative):
   - each partition saves a checkpoint about every 10 s;
   - 32 partitions make about 3 writes a second instead of 15,000;
   - replay is at most about 5,000 events for each moved partition.

   Set `MaximumWaitTime` on the processor options, so that quiet partitions still reach their time limit.
3. **Only checkpoint finished work.** The event in the checkpoint, and everything before it, must be complete. With batches or parallel work, this rule needs care ([Q283](#sa-m06/h-q283-checkpoint-ahead-of-parallel-purchase-credits)).
4. **Make replay safe.** Record each payment ID in the same transaction as the ledger write, using an inbox table ([Q217](#sa-m05/h-q217-inbox-table-for-a-scaled-out-points-consumer)). Keep inbox rows longer than the events are kept, so that a replay on purpose is also harmless.
5. **Reduce rebalances.** Keep the number of instances stable during rolling deployments. Every partition that moves costs one replay window.
6. **Follow Learn's rules for the checkpoint store.** Use a separate storage account in the application's region, and one container per consumer group. Leave hierarchical namespace, blob soft delete and versioning off.
7. **Add safety rules.** Alert when a checkpoint is older than 3 × the time limit, and on Storage server-busy responses.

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
| Every event | 15,000 a second | About zero | Never at this rate. If you need to complete each message on its own, use a Service Bus queue, as Learn suggests |
| 5,000 events or 10 s | About 3 a second | About 5,000 or fewer | Default for idempotent consumers |
| Every 10 minutes | Almost none | About 280,000 | Only for cheap work with no side effects that can be calculated again |

- The inbox costs one extra write per event, however often you checkpoint. It is what makes any choice safe.

#### Follow-up question and quick answer

> **Follow-up:** Could you store the checkpoint in the ledger database instead of Blob Storage?
>
> **Quick answer:** Yes. A custom processor built on `PluggableCheckpointStoreEventProcessor<TPartition>` can write the sequence number in the same SQL transaction as the ledger rows. That gives effectively-once results (each counted once) for that consumer. You then own a checkpoint store that must also handle partition ownership, so treat the API as shape only. Keep the inbox for duplicates from producers.

> 🔗 **Go deeper:** [4. The Event Hubs-native way: EventProcessorClient with Blob checkpoints](#messaging-kafka/h-4-the-event-hubs-native-way-eventprocessorclient-with-blob-checkpoints) · [Rebalancing — when the team changes](#messaging-kafka/h-rebalancing-when-the-team-changes) · [Idempotency: making repeats harmless](#messaging-delivery/h-idempotency-making-repeats-harmless)

### Q282. Recreated checkpoint container silently skips six hours

> **Scenario.** A release pipeline recreates a taxi company's checkpoint storage container. The Event Hubs consumers restart, report healthy and show no lag. Yet six hours of trip events never reach billing. Which default setting caused this? How do you protect checkpoints and starting positions from now on?

> **The idea:** With no checkpoint, a reader starts at a default position without any error. That default can skip events, so set it yourself.

#### Architectural answer

**1. Root cause / core challenge**

The checkpoint container is the only record of how far the consumer group got in each partition. When the redeploy recreated it, every partition started with **no checkpoint**. The processor then silently used its **default starting position**, which it uses "when no checkpoint can be found". It raised no error.

That default is different for each client, and a good candidate says so:

- **Python** `EventHubConsumerClient`: `starting_position` defaults to `"@latest"`, which means only new events.
- **Kafka clients** on the Event Hubs Kafka endpoint: `auto.offset.reset` defaults to `latest`.
- **.NET and Java** `EventProcessorClient`: default to **Earliest**.
- **Functions trigger:** `initialOffsetOptions/type` defaults to `fromStart`.

Earliest would have replayed everything still kept, which causes duplicates, not loss. So a six-hour gap means that the billing consumer started from *latest*. Either it uses one of the first two clients, or someone set `Latest` on purpose to avoid replay storms.

Every event between the last real checkpoint and the restart was skipped. That includes any backlog that built up while the consumers were stopped for the redeploy.

**Zero lag** is the trap. Lag is the last sequence number that arrived minus the checkpointed one. Starting at the newest event writes new checkpoints at the newest event. So the dashboard shows perfect health.

To prove it:

- The creation time of every checkpoint blob equals the deployment time.
- The first sequence number processed in each partition equals that partition's last sequence number at restart.
- The hourly `IncomingMessages` on the event hub is higher than the billed trips for exactly those six hours.
- The Activity log or Storage resource logs show the container being deleted and created.

**2. Production architectural fix**

1. **Recover while the events are still kept.** Check the event hub's retention (how long events are kept) first. Learn gives a default of 1 hour, a maximum of 7 days on Standard and 90 days on Premium and Dedicated. If the six hours are still there, run a recovery processor in a **separate consumer group**. Start it at `EventPosition.FromEnqueuedTime(gapStart − margin)` and stop it at the restart point. Billing must be idempotent on trip ID ([Q217](#sa-m05/h-q217-inbox-table-for-a-scaled-out-points-consumer)), so the overlap does no harm. If the events have expired, recover from Capture or from the producers' outbox.
2. **If something is wrong, choose duplicates, never gaps.** Handle `PartitionInitializingAsync`. Take the starting position from a separate **watermark store** (a second record of progress). If there is none, start from Earliest and raise a critical alert.
3. **Keep a watermark outside the checkpoint store.** Every minute, write each partition's last committed sequence number and arrival time to a small table. Put it in a different store that no pipeline recreates.
4. **Remove the checkpoint store from the app pipeline.** Learn tells you to *disable* blob soft delete and versioning on a checkpoint store, so you cannot depend on them. Instead:
   - Put the account in a long-lived infrastructure setup that application deployments never touch.
   - Give the pipeline identity no data role on it.
   - Add a `CanNotDelete` lock. Learn states its limits clearly. Locks block management deletes, including deleting a container through ARM. They do not block data deletes of containers or blobs.
5. **Detect it next time.** Log and page someone when a partition starts without a checkpoint. Alert when a checkpoint jumps forward by more than rate × interval. Compare hourly event counts with billed trips.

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

- **Earliest as the fallback** can replay everything still kept: hours of load and a billing backlog. Choose it only if idempotency is proven, and use the watermark to limit the harm.
- **Latest** suits sensor data where old values are worthless, such as live driver positions. It is never right for money.
- **A watermark store** adds one write a minute and one more dependency. But it is the only record that survives if the checkpoint store is wiped.
- **Longer retention** gives more time to recover. On Standard the limit is 7 days, and Premium costs more.

#### Follow-up question and quick answer

> **Follow-up:** Why not just turn on soft delete for the checkpoint container?
>
> **Quick answer:** Learn's advice for the checkpoint store is to keep blob soft delete and versioning off, because the processor rewrites those blobs all the time. Protect the store by ownership and access instead: a separate setup, no data rights for the pipeline, and a lock. Then make the consumer survive a wipe anyway, with watermarks and a safe default.

> 🔗 **Go deeper:** [Replay — moving the bookmark](#messaging-kafka/h-replay-moving-the-bookmark) · [9. Monitoring lag the way that actually helps](#messaging-kafka/h-9-monitoring-lag-the-way-that-actually-helps) · [Resource locks and their traps](#az-governance-policy/h-resource-locks-and-their-traps)

### Q283. Checkpoint ahead of parallel purchase credits

> **Scenario.** To reach its speed target, a mobile game company's Event Hubs processor gives each batch to parallel tasks. It saves the checkpoint at the newest event as soon as the batch is handed out. After a pod crash, about 0.5% of purchases are never credited. What is the bug? How do you checkpoint safely with parallel work inside one partition?

> **The idea:** A checkpoint means everything up to here is **done**. Save it only when all earlier work has finished, even with parallel tasks.

#### Architectural answer

**1. Root cause / core challenge**

A checkpoint is a promise: **everything up to and including this event is done**. After a restart, the processor continues after it. Learn says a checkpoint marks "the last successfully processed event".

The processor saved the checkpoint when it *started* the work, not when the work *finished*. So events still running in tasks were behind the checkpoint but not yet credited. When the pod crashed, those tasks were lost with it. The new owner continued after the checkpoint and never saw those events again.

The 0.5% is simply the share of purchases that were in progress at the moment of the crash. It grows with bigger batches, more parallel tasks and a slower crediting call.

There is a second, less visible bug. Running events inside a partition in parallel, in any order, breaks the order per player. So a refund can be applied before the purchase it cancels.

To prove it:

- Take the sequence numbers of the lost purchases. They all fall between the last fully completed event and the checkpoint written just before the crash.
- Their traces show "dispatched" (started) with no "credited".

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

1. **Repair the harm.** Run a recovery reader in a separate consumer group, starting from an arrival time before each crash. Credit purchases in an idempotent way, by purchase ID, so purchases already credited are skipped ([Q215](#sa-m05/h-q215-idempotency-keys-for-a-timed-out-debit), [Q217](#sa-m05/h-q217-inbox-table-for-a-scaled-out-points-consumer)). Compare with the store's purchase receipts.
2. **Checkpoint after the work is done: wait for the whole batch.** Process the batch, wait for *every* task, then checkpoint the last event of the batch. This is the simplest correct fix.
3. **Run different keys in parallel, not events of the same key.** Group the batch by player ID (the partition key). Run the groups in parallel, with a limit on how many. Process events in order inside each group.
4. **If waiting for the batch loses too much speed, use a completion watermark.** Track the sequence numbers in progress for each partition. Checkpoint the **highest completed number with no gaps before it**. One slow event then holds back the checkpoint, but the next batch can still start.
5. **Never count a failure as done.** After a limited number of retries, move the event to a dead-letter stream. This can be a separate event hub or a Service Bus queue. Mark it complete only after it is stored there. A watermark that stops moving is the signal for an alert.
6. **Add safety rules.**
   - A chaos test (a test that breaks things on purpose) that kills a pod in the middle of a batch, then compares the counts.
   - An alert on the age of the checkpoint.
   - A code-review rule: no checkpoint call before you have waited for the work it covers.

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
| Wait for the whole batch | The slowest event in a batch holds back the next batch | Low | Lowest |
| Watermark with no gaps | Work from several batches overlaps | Medium: a tracker per partition | Bugs in the tracker lose data silently, so test it hard |
| More partitions instead | Grows in a straight line, with no parallel work inside a partition | A new event hub or a partition increase on Premium | Changes which key goes to which partition |

- Order per key limits parallel work when one very active player fills most of a batch.
- Crediting that is safe to repeat is needed in every option. Then replays after a crash change nothing.

#### Follow-up question and quick answer

> **Follow-up:** The version that waits for the batch is 30% slower at the evening peak. What do you change first?
>
> **Quick answer:** Measure what the batch waits for. Usually one slow credit call holds up the whole batch. Make batches bigger, so the slow calls are spread over more events. Set a time limit per call and set the slow ones aside. Move to the watermark only if that is still not enough, because it trades simplicity for speed.

> 🔗 **Go deeper:** [Consumers, consumer groups and offsets](#messaging-kafka/h-consumers-consumer-groups-and-offsets) · [The wedged partition: skip, park or stop the line?](#messaging-failures/h-the-wedged-partition-skip-park-or-stop-the-line) · [2. The idempotent consumer with an EF Core inbox](#messaging-delivery/h-2-the-idempotent-consumer-with-an-ef-core-inbox)

### Q284. Small Capture files and Spark listing overhead

> **Scenario.** Event Hubs Capture writes a water company's smart meter stream to Data Lake Storage as hundreds of thousands of small Avro files a day. The Spark jobs spend most of their time just listing files. Do you change Capture's time windows, merge files later, or replace Capture with a streaming job? Why?

> **The idea:** **Capture** writes files per partition, whenever a time or size limit is reached. Many partitions and short windows mean many small files.

#### Architectural answer

**1. Root cause / core challenge**

Capture works per partition and by time windows. Learn says each partition "captures data independently and writes a completed block blob" when the **time or size window** is reached, whichever comes first. The portal settings are:

- a time window of 1–15 minutes (default 5);
- a size window of 10–500 MB (default 300).

Learn also says Event Hubs writes **empty files** when no data arrives, unless you turn that off.

Smart meters send small readings, so the time window is always reached first. The number of files is **partitions × windows per day × event hubs**. Take 4 hubs × 32 partitions with a 1-minute window (illustrative).

That is 4 × 32 × 1,440 = 184,320 files a day. Many are only a few kilobytes, and some are empty.

Spark pays a cost for every file:

- listing a deep folder tree, `{Year}/{Month}/{Day}/{Hour}/{Minute}/{Second}`;
- opening each file and reading its Avro header;
- planning about one task for each tiny file.

The cluster spends its time on file information, not on data.

To prove it:

- A Storage inventory report, or a count of blobs per day, shows the number of files and the share of files with no events.
- The Spark UI shows long gaps before the first stage, with most time spent listing files.
- The number of tasks is close to the number of files.

**2. Production architectural fix**

1. **Change Capture settings today (cheap, immediate).** Make the time window as long as the batch consumers can really accept, up to 15 minutes, and stop writing empty files. 15-minute windows cut the file count 15×, to 12,288 a day in the example.

```bash
# Values from the az eventhubs eventhub update reference
az eventhubs eventhub update -g rg-meters --namespace-name ehns-meters -n meter-readings \
  --enable-capture true --capture-interval 900 \
  --capture-size-limit 524288000 --skip-empty-archives true
```

2. **Compact later into Delta (the lasting fix).** (Compact means join small files into large ones. Delta is a table format on the lake.) Treat the Capture folders as a raw landing zone that is never changed, and that analytics never reads directly.
   - Load them bit by bit into a bronze (raw) Delta table with Auto Loader. It records in its checkpoint which files it has loaded, so it does not read old ones again. Check the current docs for its ways of finding files.
   - Turn on optimized writes and auto compaction, or use predictive optimization on Unity Catalog managed tables. Learn says these together reduce small files, and that `OPTIMIZE` still helps on large tables.
   - Spark jobs read Delta only.
3. **Replace Capture with a streaming job only when it is worth it.** Learn documents these options:
   - Spark Structured Streaming that reads the Event Hubs **Kafka endpoint** and writes Delta directly, with `availableNow` for processing in batches;
   - the Stream Analytics no-code editor, which writes **Parquet** files to Data Lake Storage.

   Choose this when you need delay shorter than a window, changes to each event, or format checks as data arrives.
4. **Set a lifecycle for the raw zone.** Move old Capture folders to cheaper storage tiers after the bronze table is checked.
5. **Add safety rules.** Alert on the number of files per day per hub and on the average file size. A configuration test fails if the capture interval goes below the agreed value.

**My advice for this water company:** do steps 1 and 2. Capture costs nothing extra on Premium and Dedicated, is charged per throughput unit on Standard, and does not use the outgoing quota. That makes it a cheap, separate archive. Compaction fixes the reading side without changing the ingestion.

**3. Key trade-offs**

| Option | Gains | Costs | Choose when |
| --- | --- | --- | --- |
| Wider windows | 15× fewer files, no code | Up to 15 minutes' delay to the lake. Files are still small at low rates | Always, as the first step |
| Compact to Delta | A few large files, ACID (safe transaction) tables and skipping of unneeded data | A job that runs all the time or on a schedule, and two copies of the data | Analytics reads the data many times |
| Streaming job instead of Capture | Lowest delay, changes applied as data arrives | You own the read positions, upgrades and computing, and it uses the outgoing quota | Real-time needs matter more than simplicity |

#### Follow-up question and quick answer

> **Follow-up:** Why not just point Spark at the Capture folders with a wildcard and use a bigger cluster?
>
> **Quick answer:** More executors (workers) do not fix the file listing in the driver (the controlling program) or the cost of each file. So you pay more for the same overhead. And every job repeats it. Compact once into Delta, and every reader benefits.

> 🔗 **Go deeper:** [4. Killer four: small files](#de-spark-internals/h-4-killer-four-small-files) · [OPTIMIZE: paying the small-file tax](#de-delta-streaming/h-optimize-paying-the-small-file-tax) · [Auto Loader: files in, exactly once](#de-delta-streaming/h-auto-loader-files-in-exactly-once)

### Q285. Capture hour folders mistaken for de-duplicated truth

> **Scenario.** A delivery data team treats Event Hubs Capture's hourly folders as the exact record of each hour's parcel scans, with no duplicates. Finance then finds 2% duplicates, and last evening's scans in the morning folder. What did the team wrongly assume about Capture? How should the later tables be built?

> **The idea:** Capture copies the log as it arrived. It doesn't remove duplicates or sort by when things happened, so build clean tables from it.

#### Architectural answer

**1. Root cause / core challenge**

Capture is an exact copy of the **log**. It is not a cleaned record of **business facts**. The team made four wrong assumptions.

1. **"The folder shows the scan time."** The default path is `{Namespace}/{EventHub}/{PartitionId}/{Year}/{Month}/{Day}/{Hour}/{Minute}/{Second}`. Learn says the blob name "reflects the time when the capture interval was encountered". That is the service's time window, not the time the parcel was scanned. Handheld scanners that are offline overnight save the scans and send them at 07:00. Those events arrive, and so are captured, in the morning folder.
2. **"Capture removes duplicates."** Event Hubs delivers at least once, and the Architecture Center lists these causes of duplicates:
   - the producer retries after a reply was lost;
   - consumers replay;
   - a system earlier in the chain publishes twice.

   Capture stores whatever is in the partition. Even `EnableIdempotentRetries` in the .NET buffered producer only makes duplicates "unlikely, but possible". The 2% are scans that were sent again.
3. **"An hour folder is complete when the hour ends."** Each partition writes its own files on its own time window. If storage is unavailable, Learn says Capture fills in later. So files can arrive in a folder after a job has already read it.
4. **"One folder, one file."** An hour holds one or more files per partition per window, including empty ones.

To prove it:

- Group captured records by `scanId`. About 2% of IDs have more than one row, with different `SequenceNumber`s. That means two separate sends.
- Compare the device's scan time in the message body with `EnqueuedTimeUtc` (arrival time) in the Avro record. Overnight scans show a gap of many hours.

**2. Production architectural fix**

1. **Bronze: raw data that is only added to.** Load Capture files into a bronze Delta table. Keep the body, plus `PartitionId`, `SequenceNumber`, `Offset`, `EnqueuedTimeUtc`, the source file and the load time. Never edit it. It is your evidence when finance asks.
2. **Fix the identity at the source.** The scanner app adds a `scanId` (a unique ID, or device ID plus a device counter) and a `scannedAt` time. It does this at the moment of the scan. It keeps both on every retry. If a gateway created the ID instead, every retry would look new.
3. **Silver: one row per business event.** Use `MERGE` (add or update) on `scanId`, inserting only when there is no match. Or remove duplicates in the stream, within a time limit (watermark). Keep that limit longer than the worst lateness. If scanners can be offline for 48 hours, keep at least that long.
4. **Organise and report by event time.** Store silver by the `scannedAt` date. Gold (summary) hourly tables add up by business hour. Late rows **correct** the hours they belong to, and are not counted as "today".
5. **Check the figures and say how complete they are.**
   - For each partition, check that the `SequenceNumber`s in bronze have no gaps. Then missing files show up.
   - Compare hourly counts with the event hub's incoming message metric.
   - Give finance hourly figures with an "as of" time, and a "closed" flag set after the late-data period has passed.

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

- **A longer duplicate check period** catches more duplicates, but needs more stored state or larger `MERGE` searches. Size it from how long devices are really offline.
- **Correcting gold hours** keeps the figures right, but it changes yesterday's numbers. Finance needs the closed-hour flag and a change log.
- **Splitting by event time** suits reporting. Splitting by arrival time suits operations, such as "what arrived in the last hour". Keep both columns, and split the table by the one that most queries filter on.
- **Choose differently** for simple operational sensor data, where approximate hourly counts are fine. Then skip the silver `MERGE` and add up bronze directly.

#### Follow-up question and quick answer

> **Follow-up:** Could the team rename the Capture folders to use scan time instead?
>
> **Quick answer:** No. The archive name format only changes the order of fixed parts: Namespace, EventHub, PartitionId and the date parts. All of them are required. The date parts are Capture's window time, not a field from the message body. Layout by event time belongs in the silver table, where you control the key, the duplicate removal and the rules for late data.

> 🔗 **Go deeper:** [4. POS events: Event Hubs to bronze, then a watermarked aggregate with restatement](#de-delta-streaming/h-4-pos-events-event-hubs-to-bronze-then-a-watermarked-aggregate-with-restatement) · [Silver: one clean version of each thing](#de-elt-medallion/h-silver-one-clean-version-of-each-thing) · [Deduplication](#messaging-delivery/h-deduplication)

### Q286. Replaying one consumer after a scoring bug

> **Scenario.** A bug in an insurer's fraud scoring consumer scored three days of claim events wrongly. Only this consumer must process them again, and four other consumers must not notice. Do you reset its checkpoints, start a new consumer group or replay from Capture? What limits do retention and data transfer put on each?

> **The idea:** Each consumer group keeps its own position. One reader can go back and replay without disturbing the others, while the events are still kept.

#### Architectural answer

**1. Root cause / core challenge**

In Event Hubs, replay (reading again) is something the **reader** does. Each consumer group keeps its own position. AMQP processors keep it in their own checkpoint container.

Kafka clients keep it as offsets (positions) that Event Hubs stores per `group.id`. Moving one group's position cannot affect the other four, as long as the fraud scorer really has its own group ([Q280](#sa-m06/h-q280-two-teams-splitting-partitions-on-the-default-consumer-group)).

The real limits are elsewhere:

- **Retention (how long events are kept) decides if the three days still exist.** Learn gives a 1-hour default. The maximums are 1 day on Basic, 7 days on Standard and 90 days on Premium and Dedicated. Events become unavailable exactly when retention ends. A hub left at the default has already lost the data.
- **Outgoing capacity is shared.** On Standard, a replay reads as fast as the broker allows and takes TU outgoing capacity from the four live groups ([Q279](#sa-m06/h-q279-backfill-reader-drains-shared-standard-egress)). That is the usual way the rule "the others must not notice" gets broken.
- **Scoring again has side effects.** Scores affect claim decisions. A replay that adds new score events, or sends claims for review again, is visible to later systems even if the hub shows nothing.

To see which options are open, read the hub's `retentionTimeInHours`. Check if Capture was on before the bug was released. Chart `OutgoingBytes` against the TU limit to see the spare outgoing capacity.

**2. Production architectural fix**

1. **Keep the data now.** Learn says retention changes apply to events already stored. If the hub is below its tier maximum, raise retention now. Then the oldest of the three days does not expire while you decide.
2. **Release the fix first.** The live consumer must score correctly before any replay, or the gap grows.
3. **Prefer a separate replay group, with a start and an end.** Create `cg-fraud-replay` and start each partition at `EventPosition.FromEnqueuedTime(bugStart − margin)`. Stop each partition at the sequence number that the live group had reached when the fix was released. The live group keeps scoring new claims on time. On Standard, check the limit of 20 consumer groups per hub. Kafka groups are separate and created automatically, with their own limit of 1,000 per namespace.
4. **Reset the live group only if a pause is acceptable.** You would stop the live processor and move its checkpoints back. For Kafka, you would change the group's offsets through the consumer-group APIs, which Learn says Event Hubs supports. Then every new claim's score is delayed until three days of events are processed again. That is rarely acceptable for fraud.
5. **Use Capture when the hub cannot do it.** Retention may be shorter than three days, or Standard may have no spare outgoing capacity. Then replay from the Capture Avro files. Learn says Capture does not use the TU outgoing quota, and reading the lake costs no Event Hubs capacity. Capture only holds events from after it was turned on. Its files can contain duplicates, so remove them by claim event ID first ([Q285](#sa-m06/h-q285-capture-hour-folders-mistaken-for-de-duplicated-truth)).
6. **Limit the speed of the replay, not of the live groups.** On Standard, limit the rate of the replay client and raise TUs for a while. On Premium, put the replay identity in an application group with a limit on `OutgoingBytes`.
7. **Make writing safe to repeat, and keep versions.** Keep one score per claim event ID, with a `modelVersion`. Add it or update it (upsert). Send a correction only when the decision really changes. An inbox keyed on event ID makes overlaps harmless ([Q217](#sa-m05/h-q217-inbox-table-for-a-scaled-out-points-consumer)).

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

| Option | Effect on live work | Limit |
| --- | --- | --- |
| Reset checkpoints | Fraud scoring pauses until it catches up | Retention only |
| New replay group | No effect on scoring. Outgoing capacity is shared on Standard | Retention, limit on number of groups |
| Capture replay | No effect on the hub | Only data since Capture was turned on. Needs duplicate removal |

- Choose differently when the scorer keeps no state and the backlog is small. Then resetting in place at a quiet hour is the simplest way.

#### Follow-up question and quick answer

> **Follow-up:** Claims handlers already acted on some wrong scores. Does the replay fix that?
>
> **Quick answer:** No. Replay fixes the record, not the decisions already made from it. Send a correction event only where the decision level changed, and send those claims to a queue for a person to review. Do not silently overwrite history that the audit trail needs.

> 🔗 **Go deeper:** [Replay — moving the bookmark](#messaging-kafka/h-replay-moving-the-bookmark) · [7. The replay: rebuilding the recommendations model in 20 minutes](#messaging-kafka/h-7-the-replay-rebuilding-the-recommendations-model-in-20-minutes) · [Idempotency: making repeats harmless](#messaging-delivery/h-idempotency-making-repeats-harmless)

### Q287. Synchronous or asynchronous geo-replication for authorisations

> **Scenario.** A card payment company moves its payment approval event stream to Event Hubs Premium with geo-replication (copy to another region). The risk team wants no data loss. The product team wants publish p99 under 20 ms. Do you choose synchronous or asynchronous copying? How do you explain possible data loss (RPO), delay and failover steps to both?

> **The idea:** **Synchronous** copying loses no data but adds delay and depends on both regions. **Asynchronous** is fast but can lose the latest events.

#### Architectural answer

**1. Root cause / core challenge**

The two requests pull in opposite directions. Learn describes the modes clearly:

- **Synchronous:** the secondary saves and confirms before the primary saves. RPO (how much data can be lost) is 0. But delay is longer, because both regions must agree, and **availability depends on both regions**. If the secondary is slow or unavailable, the primary stops confirming and slows publishers on purpose (throttles).
- **Asynchronous:** the primary saves and confirms, then copies. Delay is barely affected, but RPO is greater than 0. Data can be lost or duplicated on promotion (making the secondary the primary). You set a maximum replication lag (how far behind), in minutes in the portal. If the lag goes past it, the primary throttles.

So synchronous mode adds at least one round trip between regions to every publish. Whether p99 (99 of 100 sends are faster) stays under 20 ms depends on the pair of regions, the message size and the load. Nobody should promise that number before measuring it.

There is also a hidden effect on **availability**. In synchronous mode, a problem in the secondary region stops the authorisation stream in the healthy primary. If the authorisation path publishes directly, Risk's "zero loss" setting becomes an outage of card authorisations.

Geo-replication exists only on Premium and Dedicated. It needs the same tier in both regions. It doubles the PUs (processing units) and adds a replication charge per GB.

**2. Production architectural fix**

1. **Measure before you choose.** Load-test the publish delay in both modes on the chosen pair of regions. For availability, Learn advises a secondary on the same continent. Give product the measured p50, p99 and p99.9 for each mode.
2. **Take the stream out of the main authorisation path.** The authorisation service writes its decision to its own database and an outbox (a table of messages to send). It does both in one transaction ([Q211](#sa-m05/h-q211-dual-writes-that-lose-and-invent-orders)). A relay (sending job) publishes to Event Hubs. Then publish delay and throttling affect how fresh the stream is, not card approvals.
3. **Then choose by what "zero loss" must cover.**
   - Regulators may require the *stream* itself to have RPO 0. Then use synchronous. Accept the measured delay. Also accept that a fault in the secondary slows publishing until you remove that secondary.
   - Otherwise use asynchronous with a small maximum lag. The outbox is the main record. After a forced promotion, the relay publishes again from the last copied point, minus a safety margin. Consumers remove duplicates using the authorisation ID. The business loses nothing, though the stream may briefly show gaps and then duplicates.
4. **Handle zones separately.** Premium supports availability zones (separate data centres) inside the region. So the failure of one zone needs no promotion to another region.
5. **Write the runbook (written steps) from how Learn says it works.**
   - Promotion is always started by the customer. A **planned** promotion waits for both regions to catch up, and the new primary rejects events until it is finished. A **forced** promotion does not wait and can lose up to the lag you set.
   - The namespace's hostname moves, so clients do not change. Learn says promotion usually finishes in under two minutes, with some temporary errors.
   - Kafka offsets are copied. AMQP checkpoints are in your Blob store, which must be reachable from the secondary region.
   - After a forced promotion, read from the last saved offset and expect duplicates.
   - Decide in advance who starts it, and after how long. Learn's example is loss of connection for 15 to 20 minutes.
6. **Monitor the promise.** Alert on replication lag well below the maximum you set. This query is from Learn:

```kusto
AzureDiagnostics
| where TimeGenerated > ago(1h)
| where Category == "ApplicationMetricsLogs"
| where ActivityName_s == "ReplicationLag"   // count_d = lag in seconds
```

**3. Key trade-offs**

| | Synchronous | Asynchronous plus outbox |
| --- | --- | --- |
| Stream RPO | 0 | Up to the max lag. The business RPO is 0 because of the outbox |
| Publish latency | Adds a save across regions | Barely affected |
| Secondary fault | Primary throttles | No effect at once |
| Complexity | Low | The relay publishes again and consumers remove duplicates |

- Tell Risk where the zero-loss guarantee really is. Tell product that the 20 ms target is something you test, not a setting.

#### Follow-up question and quick answer

> **Follow-up:** The secondary region is unhealthy for an hour in synchronous mode. What happens, and what do you do?
>
> **Quick answer:** The primary stops confirming and throttles publishers. So the stream stops even though the primary is healthy. Learn's fix is to remove the broken secondary. The namespace then has no geo-replication until you add one again. With the outbox in place, authorisations keep working and the relay sends the backlog later.

> 🔗 **Go deeper:** [Disaster recovery: know what actually gets copied](#messaging-operations/h-disaster-recovery-know-what-actually-gets-copied) · [8. The major-outage runbook: outbox-only mode](#messaging-operations/h-8-the-major-outage-runbook-outbox-only-mode) · [RPO and RTO: the two numbers that design everything](#sd-multi-region/h-rpo-and-rto-the-two-numbers-that-design-everything)

## Apache Kafka on Azure (Q288–Q294)

**Kafka** is a popular event streaming system. You can run it yourself, buy it as a service or use the Kafka endpoint of Event Hubs.

### Q288. Lz4 producers on the Standard Kafka endpoint

> **Scenario.** A shop moves 300 Kafka senders from its own brokers to the Event Hubs Kafka endpoint on Standard tier. Outgoing data cost triples, and senders set to lz4 compression start logging errors. What did the move planning miss about compression? What are your options now?

> **The idea:** Compatible protocol doesn't mean identical features. Check which tiers and compression types Event Hubs supports before moving Kafka clients.

#### Architectural answer

**1. Root cause / core challenge**

The check before migration looked at protocol compatibility, not at matching features. Learn is clear on two points:

- Kafka compression on Event Hubs is **supported only in the Premium and Dedicated tiers**.
- Even there, Event Hubs supports **only `gzip`**. With any other compression method, clients see a message-format version error, such as "The message format version on the broker does not support the request."

So the lz4 producers fail for two reasons: the wrong method and the wrong tier. The teams that "fixed" their errors by setting `compression.type=none` now send every batch uncompressed.

That explains the bill. On the old cluster, lz4 batches stayed compressed from producer to broker to consumer. Text data such as JSON often compresses about 3:1 (illustrative). Now every byte travels at full size:

- Consumers outside the hub's region, or in your own data centre, pull about three times the bytes. Traffic between regions and to the internet is billed per GB.
- Standard TUs (throughput units) are counted on the bytes that arrive: 1 MB/s in and 2 MB/s out per TU. TU use goes up in the same way.

To prove it:

- List `compression.type` in the 300 producer configurations.
- Compare `IncomingBytes` per event on the hub with the old cluster's incoming bytes per message.
- Match the error logs to the lz4 producers.
- Split the network bill by destination.

**2. Production architectural fix**

1. **Stop the errors.** Set the lz4 producers to `none`, on purpose, as a temporary state. Size the TUs for the uncompressed rate. Turn on auto-inflate (automatic adding of TUs) with a maximum.
2. **Reduce outgoing traffic where it is billed.** Move heavy consumers into the hub's region. Use Private Endpoints and computing in the same region, so the raw bytes never cross a boundary that costs money.
3. **Choose a long-term option.**
   - **Premium with gzip.** This is supported all the way for Kafka clients. Learn notes that AMQP consumers can read compressed Kafka traffic as uncompressed messages. gzip uses more CPU than lz4, and Premium costs more than Standard. So compare that cost with the traffic you save.
   - **Compress the data inside the application.** Learn calls this a valid solution. The message body is just bytes, so the service does not care. Mark it with a header such as `content-encoding: br`. Then every consumer, every reader of Capture files and every Stream Analytics job must decompress. Compressing one message at a time also works less well than compressing a batch, for small events.
   - **Leave Event Hubs** for a Kafka that you run on AKS, if many producers also depend on other features that only Kafka has.
4. **Add safety rules.** Producer configurations go through a shared library that rejects compression methods the target tier does not support. The migration checklist includes Learn's notes on features. Compression, Kafka Streams and transactions all depend on the tier, and some are preview (not fully released).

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
| No compression on Standard | More TUs, more outgoing traffic | Smallest change |
| Premium plus gzip | Higher fixed price, more CPU | The supported way |
| Compression in the application | Code in every consumer | Breaks tools that read message bodies |

- Choose differently if most consumers are already in the region. Then the traffic cost had another cause, and only TU sizing matters.

#### Follow-up question and quick answer

> **Follow-up:** Why not keep lz4 on the producers and let Event Hubs compress again, as `compression.type=producer` lets a Kafka broker do?
>
> **Quick answer:** Event Hubs is not a Kafka broker and has no such setting. Learn documents only `none` and `gzip` for producer compression, and only on Premium and Dedicated. Anything else must happen inside the message data, under your control.

> 🔗 **Go deeper:** [Producers: keys, idempotence, batching and compression](#messaging-kafka/h-producers-keys-idempotence-batching-and-compression) · [Event Hubs — Kafka-shaped, Azure-managed](#messaging-kafka/h-event-hubs-kafka-shaped-azure-managed) · [The honest cost method](#messaging-choosing/h-the-honest-cost-method)

### Q289. Kafka Streams windows on append time

> **Scenario.** A fraud team moves a Kafka Streams app with 5-minute window joins to Event Hubs Premium. It runs with no errors, but windows now pair events that really happened minutes apart, and fraud alerts drop by 30%. Which setting difference explains it? What about the feature's support status should worry you?

> **The idea:** A record can carry the time it **happened** or the time it **arrived**. Windows built on arrival time group the wrong events.

#### Architectural answer

**1. Root cause / core challenge**

The time windows are now built using the **wrong clock**.

Kafka Streams reads the timestamp stored in each record by default. The Kafka documentation says its meaning depends on the topic's timestamp type:

- `CreateTime` means **event time** (when it happened).
- `LogAppendTime` means **arrival time** (when the broker received it).

The old cluster's topics almost certainly used Apache Kafka's default, `CreateTime`. Learn's Kafka Streams page says Event Hubs sets `messageTimestampType` to **`AppendTime` by default**. It says this **should be set to `CreateTime`** for Kafka Streams. That is an Azure (ARM) setting on each event hub, so moving the application did not change it.

The result follows directly. Take a card payment and a login from another country, seconds apart in real life. They reach the hub at different times when one source sends in batches or retries.

With arrival time on them, they fall into different 5-minute windows and the join misses them. Events minutes apart that arrive together are matched instead. There is no error, because every record has a valid timestamp.

It is just the wrong one, so the number of alerts falls silently.

To prove it:

- Compare each record's Kafka timestamp with the event time inside its data. With `AppendTime`, the difference equals the delay before arrival. It is large for the sources that send in batches.
- Read the event hub's `messageTimestampType` through ARM.
- Replay a known fraud pair through a test hub set to `CreateTime`, and see the join work.

**2. Production architectural fix**

1. **Set `CreateTime` on every topic that the application reads.** Set it in Bicep or ARM on the source hubs. Also check the internal repartition and changelog (change history) topics that Streams creates. Check their timestamp type with `describeConfigs`. Do not assume it.
2. **Make producers set the event time.** `CreateTime` is the timestamp the producer puts on the record. Producers that batch must set it to the time the event happened, not leave it as the time of sending.
3. **Do not depend on broker data for business time.** Configure your own `TimestampExtractor` (`default.timestamp.extractor`) that reads the event time from the data. This works even if a broker default changes later.
4. **Set the grace period from measured lateness.** Records that arrive after the window's grace period (extra waiting time) are thrown away. Set the grace period from the p99.9 arrival delay, and count dropped late records as a metric.
5. **Process the missed period again.** Replay the affected period through a fixed application with a new `application.id`, while the data is still kept.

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

The bigger trade-off is the support status. Learn says Kafka Streams on Event Hubs is in **public preview** (not fully released), **on Premium and Dedicated only**. Kafka transactions, which `exactly_once_v2` needs, are also preview. Learn also lists differences:

- Streams apps need manage, read and write rights on the **whole namespace** to create internal topics.
- Those topics count against the namespace's limits.
- `min.compaction.lag.ms` is limited to two days.
- Topics kept for ever are cut off at 250 GB per partition.
- The delete-records API does not exist.

A fraud control built on a preview feature needs a decision about the risk.

| Option | When |
| --- | --- |
| Stay on Streams, with the preview risk accepted in writing | Short term, with the event-time fixes and monitoring of the alert rate |
| Azure Stream Analytics or Flink reading from Event Hubs | A fully released (GA) route with event-time windows |
| Run your own Kafka for this workload | If Streams must behave exactly as before |

#### Follow-up question and quick answer

> **Follow-up:** How would you have found this before go-live?
>
> **Quick answer:** Run a shadow comparison (both systems side by side). Send the same input through the old and new platforms, and compare the joined pairs and alert counts per hour. Add a monitor on the difference between the record timestamp and the event time in the data. A 30% drop in alerts should stop the release. It is not something to tune later.

> 🔗 **Go deeper:** [Event Hubs — Kafka-shaped, Azure-managed](#messaging-kafka/h-event-hubs-kafka-shaped-azure-managed) · [Q30. What is a watermark in Structured Streaming, and how do you handle late-arriving events?](#de-interview-tier2/h-q30-what-is-a-watermark-in-structured-streaming-and-how-do-you-handle-late-arriving-events) · [Transactions — exactly-once, but only inside Kafka](#messaging-kafka/h-transactions-exactly-once-but-only-inside-kafka)

### Q290. Rack-unaware replicas in a zone outage

> **Scenario.** A media group runs its own Kafka on AKS across three availability zones, with replication factor 3 and three brokers per zone. During a zone outage, 40% of partitions go offline and senders to them stop. What is the root cause? Which broker and topic settings would have prevented it?

> **The idea:** Three copies protect against losing a server. To survive a zone, Kafka must also know which zone each server is in.

#### Architectural answer

**1. Root cause / core challenge**

A replication factor of 3 (three copies) protects against losing a **broker** (Kafka server). It does not protect against losing a **zone** (a data centre area), unless Kafka knows where the brokers are. That information is `broker.rack`, which is empty by default.

Without it, Kafka spreads replicas (copies) across brokers and ignores zones. With nine brokers, many partitions have two or three copies in one zone.

When that zone failed:

- **All three copies in the zone:** no copy survived, so the partition went **offline**. `unclean.leader.election.enable` (let an out-of-date copy take over) is false by default, and there was no copy to choose anyway.
- **Two copies in the zone:** a leader (the main copy) survived, but the ISR (in-sync replicas, the up-to-date copies) fell to one. With `acks=all` and `min.insync.replicas=2`, the Kafka documentation says the producer gets `NotEnoughReplicas`. It retries until `delivery.timeout.ms`. That is the stall.

Together these make the 40%.

There is a second trap. The Kafka documentation says the rack rule is applied when a topic is created, changed or reassigned. Setting `broker.rack` later does not move copies that already exist.

Also check the KRaft controller quorum (the majority of the servers that manage the cluster). If two of three controllers ran in the failed zone, the quorum was lost too.

To prove it:

- Link broker IDs to zones using the `topology.kubernetes.io/zone` labels on the nodes.
- Run `kafka-topics.sh --describe --unavailable-partitions` and `--under-min-isr-partitions`.
- Count the copies per zone for each partition.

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

Partition A goes offline. Partition B keeps one in-sync copy and refuses `acks=all` writes. The rack-aware partition keeps two in-sync copies and keeps accepting writes.

**2. Production architectural fix**

1. **Reduce the harm first.** Restore the zone or wait for it. Do not turn on unclean election for business topics, because it swaps the stall for silent data loss. For a topic where losing data is acceptable, an operator can start an unclean election on purpose with `kafka-leader-election.sh`.
2. **Turn on rack awareness.** Set `broker.rack` from the node's zone label. In Strimzi (a tool that runs Kafka on Kubernetes) that is `spec.kafka.rack.topologyKey: topology.kubernetes.io/zone`. It also needs the broker ClusterRole to be able to read node labels.
3. **Move the copies of every existing topic.** Create a rack-aware plan and apply it with a speed limit, so each partition is spread widely. It should cover min(3 zones, RF 3) = 3 zones.
4. **Fix the defaults.** Use `default.replication.factor=3` and `min.insync.replicas=2` on the brokers (both default to 1). On producers use `acks=all` with idempotence (safe retries). Then two in-sync copies out of three survive the loss of any one zone.
5. **Spread brokers and controllers.** Use topology spread constraints with `maxSkew: 1` on the zone key, and keep the same number of brokers in each zone. The Kafka documentation warns that uneven racks give uneven load on copies. Put one controller in each zone. Watch that new nodes do not drift into one zone ([Q74](#sa-m02/h-q74-nap-nodes-drifting-into-one-zone)).
6. **Watch the disks.** Learn notes that from Kubernetes 1.29, AKS uses ZRS (zone-redundant) managed disks for PVCs (storage requests) by default. An LRS (single-zone) storage class in the right zone ties a broker to its zone, which keeps `broker.rack` accurate.
7. **Add safety rules.** Alert on `UnderMinIsrPartitionCount` and offline partitions. Add a CI (automatic build) check on the copies per zone. Every quarter, practise taking a zone out.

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

- **`min.insync.replicas=2`** stops writes instead of losing them when two copies are down. That is correct for data that must not be lost.
- **Copying across zones** adds delay to `acks=all` writes. Data transfer between zones in Azure has been free since May 2024.
- **Moving copies** moves terabytes. Limit the speed and run it at quiet times.
- **Choose differently** for sensor data you can afford to lose. There `acks=1` and unclean election choose availability over completeness.

#### Follow-up question and quick answer

> **Follow-up:** With rack awareness on, can consumers read from a copy in their own zone to reduce delay?
>
> **Quick answer:** Yes. Set `replica.selector.class` to the rack-aware selector on brokers, and `client.rack` on consumers. Then reads go to the nearest in-sync follower (backup copy). Traffic between zones is free on Azure. So you gain lower delay and less load on the leader, not lower cost.

> 🔗 **Go deeper:** [acks and min.insync.replicas — the durability contract](#messaging-kafka/h-acks-and-min-insync-replicas-the-durability-contract) · [Brokers, replicas, leaders, followers and the ISR](#messaging-kafka/h-brokers-replicas-leaders-followers-and-the-isr) · [8. Self-hosted on AKS with Strimzi: topics and brokers as code](#messaging-kafka/h-8-self-hosted-on-aks-with-strimzi-topics-and-brokers-as-code)

### Q291. Debezium re-snapshot after uncompacted Connect topics

> **Scenario.** A manufacturer streams business system database changes with Debezium on Kafka Connect into the Event Hubs Kafka endpoint. Weeks later, a normal connector restart copies a whole 2 TB table again and floods readers for 14 hours. Which internal topics were set up wrongly? How do you fix them without another full copy?

> **The idea:** Kafka Connect keeps its own progress in internal topics. They must keep the latest value per key, or the position can be lost.

#### Architectural answer

**1. Root cause / core challenge**

Kafka Connect in distributed mode keeps all its state in three internal topics: `config.storage.topic` (connector settings), `offset.storage.topic` (each source's position) and `status.storage.topic`. Learn's Kafka Connect guide says these topics "must use compaction" (keep only the latest value for each key).

Connect creates them with compaction through AdminClient, but only if they do not exist yet. The usual failure, and the one to check first, is this. The topics were created in advance as ordinary event hubs (by IaC or in the portal).

An ordinary event hub uses the time-based *delete* clean-up policy. It keeps data at most 7 days on Standard and 90 days on Premium and Dedicated.

Compaction keeps the latest record for each key for ever. Delete removes everything older than the retention time. Connect writes a new source offset (position) only when the connector sends records.

So during a quiet period on the captured tables, with no heartbeat (regular signal), the last offset record expired. On restart, Connect found no offset for the connector. Debezium (a tool that captures database changes), with the default `snapshot.mode=initial`, treated it as a new connector.

It read all 2 TB again as `op: r` (read) events.

A fourth topic is also at risk: Debezium's **schema history** topic (the history of table structure changes). Debezium's install guide wants it kept for ever and with a single partition. Event Hubs cannot keep data for ever on any tier.

To prove it:

- Run `az eventhubs eventhub show` on the three Connect topics. `retentionDescription.cleanupPolicy` shows `Delete`.
- Read the offsets topic from the beginning. There is no record for the connector's key.
- The restart logs show that Debezium found no previous offset and then started a snapshot (full copy of the data).

```mermaid
flowchart LR
  A["Connector restart"] --> B{"Offset for this<br/>connector found?"}
  B -->|"yes"| C["Stream from<br/>stored LSN"]
  B -->|"no, aged out of<br/>delete-policy topic"| D["snapshot.mode initial:<br/>re-read 2 TB"]
  D --> E["14 hours of READ<br/>events downstream"]
```

**2. Production architectural fix**

1. **Stop the connector. Do not delete it.** Use `PUT /connectors/{name}/stop` (Kafka 3.5 and later). Consumers that add or update by primary key handle the duplicates safely.
2. **Create the internal topics again as compacted** in IaC, with new names, and point the workers at them. Learn's ARM sample sets `cleanupPolicy: compact` with a retention time for tombstones (delete markers).
   - Prefer Premium. Standard allows only 10 event hubs per namespace, and Debezium creates a topic per table. Standard also limits a compacted hub to 1 GB per partition, against 250 GB on Premium.
3. **Find where to continue.** The last change event delivered to consumers has `source.commit_lsn` and `change_lsn` (positions in the database log). Check that this LSN is still inside SQL Server's CDC (change data capture) retention. That defaults to 4,320 minutes (72 hours).
4. **Write the offset back, then start again.** Kafka 3.6 and later can change a stopped connector's offsets through the REST API (KIP-875). The idempotent sink (receiver that is safe to repeat) handles the duplicates around that point.

```bash
# Shape only: check the offset keys for your Debezium version
curl -X PATCH "$CONNECT/connectors/erp-cdc/offsets" \
  -H 'Content-Type: application/json' -d '{"offsets":[{
   "partition":{"server":"erp","database":"ERPDB"},
   "offset":{"commit_lsn":"0000a1b2:00003c4d:0005",
             "change_lsn":"0000a1b2:00003c4d:0003","event_serial_no":1}}]}'
curl -X PUT "$CONNECT/connectors/erp-cdc/resume"
```

5. **Move the schema history off Event Hubs.** Debezium includes `AzureBlobSchemaHistory`, which keeps the history in one blob. If the history is already lost, `snapshot.mode=recovery` rebuilds the structure without reading the data again. Debezium warns not to use it if DDL (structure changes) ran after the last offset.
6. **If the LSN has already left the CDC tables,** you cannot avoid reading again. Do it as an **incremental snapshot** with an `execute-snapshot` signal. It reads in chunks (1,024 rows by default), mixed with the live stream. So it does not block the stream as the first snapshot did.
7. **Add safety rules.**
   - A check before start that fails the deployment unless all three topics report `Compact`.
   - `heartbeat.interval.ms`, so offsets move forward even when tables are quiet.
   - A scheduled `GET /connectors/{name}/offsets`, saved to Blob storage as a backup.
   - An alert when Debezium reports that a snapshot is starting.

**3. Key trade-offs**

- **Restoring offsets by hand** avoids 14 hours of replay. But a wrong LSN skips changes silently. Compare row counts per table afterwards.
- **Premium for more compacted space and more topics** costs more than Standard. For a CDC setup with dozens of tables, Standard's limit of 10 hubs decides it anyway.
- **Schema history in Blob storage** adds one more dependency. But it is the only way to meet Debezium's keep-for-ever rule on Event Hubs.
- **Choose differently** for a large, central CDC setup: real Kafka gives full control of topics ([Q294](#sa-m06/h-q294-event-hubs-confluent-cloud-or-aks-for-400-mb-s)).

#### Follow-up question and quick answer

> **Follow-up:** Why not just set `snapshot.mode=no_data`, so a lost offset can never start a snapshot again?
>
> **Quick answer:** With no offset, the connector would start reading from the current LSN. It would silently skip every change since the last real position. That swaps a visible 14-hour flood for silent data loss. Keep `initial`, protect the offsets, and have an unexpected snapshot alert a person.

> 🔗 **Go deeper:** [Debezium into Event Hubs over the Kafka protocol](#de-oltp-ingestion/h-debezium-into-event-hubs-over-the-kafka-protocol) · [Retention, compaction and tiered storage](#messaging-kafka/h-retention-compaction-and-tiered-storage) · [Q282. Recreated checkpoint container silently skips six hours](#sa-m06/h-q282-recreated-checkpoint-container-silently-skips-six-hours)

### Q292. Shared Manage key lets one team delete a topic

> **Scenario.** Twelve teams at a travel group use Kafka clients with Event Hubs. All share one SAS access policy for the whole namespace, with Manage rights. One team's badly set AdminClient deletes a production topic during a release. How do you separate data rights from setup rights? What do you do about the deleted topic?

> **The idea:** Sending and reading data is different from creating and deleting topics. Ordinary apps should never hold rights to change the setup.

#### Architectural answer

**1. Root cause / core challenge**

Every client had an administrator's key. Learn defines **Manage** as the right to "manage the topology of the namespace, including creation and deletion of entities". (Topology means which hubs and groups exist.) It includes Send and Listen.

A policy at namespace level also applies to every entity in the namespace, whatever the entity's own policies say. So any Kafka client that signed in with that connection string over SASL PLAIN (a username and password method) could delete any topic.

Learn's client-configuration page lists topic management through AdminClient as unsupported. Yet its Kafka Connect guide shows AdminClient creating topics. And this incident proves that a Manage key can delete one. Read "unsupported" as "not designed for", not as "blocked".

The second failure is identity. Twelve teams share one key name, so no log can say which team did it.

To prove it:

- With diagnostic settings on, look for the deletion in the namespace's operational logs. Do not assume that they record the SAS policy name (the shared key's name). Check the fields in your own workspace.
- Do not expect the Activity Log to show it. The deletion went to the namespace address, not to Azure Resource Manager.

**2. Production architectural fix**

1. **Restore the topic from IaC.** Create it again with the same name, **partition count**, retention and compaction settings. The partition count matters. It decides which key goes to which partition, so a different count breaks the order per key.
2. **Recover the data, because the hub will not come back.** Nothing on Learn describes restoring a deleted event hub. So treat its events, and the Kafka consumer offsets (positions) for it, as gone. Replay from these, best first:
   - **Capture files.** They are in your storage account, so they survive the hub. [Q285](#sa-m06/h-q285-capture-hour-folders-mistaken-for-de-duplicated-truth) explains why duplicates must be removed.
   - **The producers' trusted data source**, through the outbox ([Q211](#sa-m05/h-q211-dual-writes-that-lose-and-invent-orders)).

   Then choose each consumer's start position on purpose. Use `auto.offset.reset=earliest` with idempotent handlers, or latest plus a limited backfill job. Do not count on geo-disaster recovery either. It copies the settings, so expect the deletion to be copied too.
3. **Give each application its own identity with data roles only.** Switch Kafka clients to `SASL_SSL` with `OAUTHBEARER` (token sign-in). Use workload identity on AKS, or a managed identity (an Azure account for the app) elsewhere. Assign roles at **event hub** level:
   - **Azure Event Hubs Data Sender** for producers.
   - **Azure Event Hubs Data Receiver** for consumers.

   Never give an app **Data Owner**. Its definition includes `Microsoft.EventHub/*` management actions, so it can delete hubs too.
4. **Change the layout only through code.** Event hubs, partitions, retention and consumer groups are defined in Bicep or Terraform. Only the platform pipeline's identity deploys them, after a pull-request review and a `what-if` preview.
5. **Retire SAS (shared keys).** Teams that cannot move to OAuth yet get Send-only or Listen-only rules for one hub (up to 12 per entity). When everyone has moved:
   - Create a new shared key, then delete the rule. Learn notes that Kafka connections stay open when a SAS key is changed, so restart the clients too.
   - Set `disableLocalAuth: true`. Enforce it with the built-in Azure Policy "Azure Event Hub namespaces should have local authentication methods disabled" in Deny mode.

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

6. **Add safety rules.**
   - A `CanNotDelete` lock on the namespace stops deletes from the portal, the CLI and `terraform destroy`, and the event hubs inside inherit it. But Learn says locks only cover management operations. So do not count on a lock to stop a Kafka AdminClient call. Removing Manage from apps is the real control.
   - Alert on any delete of an entity in the operational logs.

**3. Key trade-offs**

| Choice | Cost | When to choose differently |
|---|---|---|
| Entra ID per application | 12 identity migrations, plus token renewal code in every client | An old client that cannot use OAUTHBEARER keeps a Send or Listen SAS rule for its hub until it is rewritten |
| Change layout only through IaC | Teams wait for a pipeline to add a topic | Self-service through a template pull request keeps the wait to minutes |
| A namespace per team | Stronger separation, more namespaces to run | Teams with legal rules, or teams that create heavy load |

#### Follow-up question and quick answer

> **Follow-up:** A team says its consumer framework calls AdminClient at start-up to "verify topics", and it fails without Manage. What now?
>
> **Quick answer:** Turn the check off, or make it read-only, as most frameworks allow. The pipeline must create the topic before the app starts. Giving Manage to satisfy a library is how this incident started.

> 🔗 **Go deeper:** [5. Kafka clients on the Event Hubs Kafka endpoint, with Entra ID](#messaging-kafka/h-5-kafka-clients-on-the-event-hubs-kafka-endpoint-with-entra-id) · [12. Security: zero passwords, smallest scopes](#messaging-service-bus/h-12-security-zero-passwords-smallest-scopes) · [Q266. Leaked root SAS key shared by 40 apps](#sa-m06/h-q266-leaked-root-sas-key-shared-by-40-apps)

### Q293. Plaintext Kafka listeners read from a sidecar

> **Scenario.** A finance company runs Kafka on AKS with unencrypted listeners because "it is inside the VNet". A hacked logging helper container from an unrelated namespace reads the card approval topic for a week. How do you secure listeners, client identity and topic access lists? What does it cost in delay and daily work?

> **The idea:** Being inside a private network doesn't say who is calling. You need encryption, client identity, access rules and network limits.

#### Architectural answer

**1. Root cause / core challenge**

"Inside the VNet (private network)" says where a data packet comes from, not who sent it. Three controls were missing at the same time:

- **Network.** AKS pods share one flat network. Without an enforced NetworkPolicy (a rule on which pods can talk), any pod in any namespace can reach the brokers' bootstrap (first connection) service.
- **Identity.** A `PLAINTEXT` listener (connection point) does not encrypt and does not check identity. Every client is anonymous, so the sidecar (helper container) looked like any other consumer.
- **Authorisation** (what you may do). A cluster with plaintext listeners almost never has a permission checker set up, so the brokers checked nothing. Any client could ask for cluster details, choose any `group.id` and read any topic.

The sidecar needed no attack tool, only the bootstrap address. The topic carries card data. So treat this as a card data incident and involve the compliance team on day one.

To find out how far it went:

- `kafka-consumer-groups.sh --describe` lists the unknown group and its client host.
- Network flow logs, from Cilium Hubble or Container Network Observability, show connections from the logging namespace.
- Check every other topic for unknown groups. The sidecar may have read more than one.

**2. Production architectural fix**

1. **Contain it today.**
   - Remove the sidecar image, and change the secrets of anything it could reach.
   - Block all incoming traffic by default in the Kafka namespace. Then allow only approved client namespaces on the listener ports.
   - Confirm that the policy engine really enforces this. A change to the network layer can silently ignore policies ([Q78](#sa-m02/h-q78-calico-policies-silently-ignored-after-cilium-switch)).
2. **Add an encrypted listener with identity checks next to the old one.** Use TLS with **mTLS** client certificates (both sides prove identity). Or use **SASL SCRAM-SHA-512** (password sign-in) over TLS. Put it on a new port. Move clients over and watch the connection count for each listener. Delete the plaintext listener when its count is zero. Clients move without an outage.
3. **Turn on authorisation, and deny by default.**
   - On KRaft, set `authorizer.class.name=org.apache.kafka.metadata.authorizer.StandardAuthorizer`.
   - Keep `allow.everyone.if.no.acl.found=false`, the default that the Kafka documentation recommends for production.
   - Limit `super.users` (full admins) to the operator and broker identities.
   - Give ACLs (permission rules) for each identity on each topic. The authorisation producer gets Write and Describe. Each consumer gets Read on the topic, and on its own consumer group.
4. **Define it all with Strimzi**, so security changes are reviewed in Git:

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

   `networkPolicyPeers` in Strimzi turns the listener's allowed list into a NetworkPolicy. A `KafkaUser` with `tls` authentication gets its own secret with a client certificate.

5. **Reduce what a reader could steal.** Replace card numbers with tokens (stand-in values) before they are published. Then the topic never carries real card numbers. A future leak exposes only tokens.
6. **Add safety rules.**
   - A CI (automatic build) policy on the Kafka custom resource that rejects any listener without `tls` and `authentication`.
   - An alert on any new identity or consumer group on sensitive topics.
   - Defender for Containers on the cluster.

**3. Key trade-offs**

- **Delay and CPU.** TLS adds a handshake for each connection. Kafka connections last a long time, so this cost is spread out. TLS also adds encryption work on every byte. The Kafka design documents also note that **sendfile zero-copy is not used when SSL is on**. So sending data to consumers costs the brokers more CPU and memory copies. Load-test at peak and size the brokers for it. Do not trust a general percentage.
- **mTLS or SCRAM.** mTLS means issuing and renewing a certificate per client, and sharing the trust list. SCRAM means storing and changing passwords. Both need an owner and an expiry alert.
- **Operations.** Every new consumer now needs a permission change. Make it a `KafkaUser` pull request from a template, so the security team does not become a waiting queue.
- **A service mesh (a network layer between services) instead.** Strict mesh mTLS ([Q91](#sa-m02/h-q91-permissive-mtls-to-strict-across-120-services)) encrypts the traffic. But it gives Kafka no identity to write ACLs for. Use it as well, not instead.

#### Follow-up question and quick answer

> **Follow-up:** Why not just put the brokers in their own node pool and subnet with an NSG (network filter rules)?
>
> **Quick answer:** That narrows the network path, but it still trusts every pod that is allowed through. The next hacked program in an allowed namespace reads everything again. Network controls limit who can reach Kafka. Only checked identities with ACLs per topic limit what a client that can reach it is able to read.

> 🔗 **Go deeper:** [8. Self-hosted on AKS with Strimzi: topics and brokers as code](#messaging-kafka/h-8-self-hosted-on-aks-with-strimzi-topics-and-brokers-as-code) · [Network policy: from open-plan office to keycard doors](#k8s-security/h-network-policy-from-open-plan-office-to-keycard-doors) · [Workload identity: how a pod proves who it is](#k8s-security/h-workload-identity-how-a-pod-proves-who-it-is)

### Q294. Event Hubs, Confluent Cloud or AKS for 400 MB/s

> **Scenario.** A telecom event platform team needs log compaction, a schema registry, stream processing and about 400 MB/s. Four engineers must run it all. Do you choose the Event Hubs Kafka endpoint, Confluent Cloud on Azure or your own Kafka on AKS? What evidence would change your answer?

> **The idea:** Each option misses something here. The hidden limit is people: how much can four engineers run day and night?

#### Architectural answer

**1. Root cause / core challenge**

Each option misses a different requirement. The hidden limit is **four engineers**. That is barely enough for a 24×7 on-call rota (turns for night and weekend cover), and much less for running brokers.

**Throughput (400 MB/s of incoming data, before copies go out to consumers):**

- **Event Hubs Standard** stops at 40 TUs × 1 MB/s = 40 MB/s. It is out.
- **Premium** allows 16 PUs (processing units). Learn's example is about 5–10 MB/s of incoming data for one PU and one hub. Multiply in a straight line (illustrative only), and 16 PUs give about 80–160 MB/s. That is not enough.
- **Dedicated** gives about 100–200 MB/s per CU (capacity unit). So 2–4 CUs on those figures, before any spare room. Learn says to scale when CPU is near 70%. A zone-redundant cluster needs at least 3 CUs and a support request.

**Compaction** (keeping the latest value per key). Event Hubs supports it on Standard and above, with a limit of 250 GB per partition on Dedicated. You cannot control when compaction runs, and duplicates per key can remain between runs.

**Schema registry** (a store of message formats). Azure Schema Registry exists on Standard and above. Compatibility checks apply to **Avro only**, and Kafka clients use Microsoft's Kafka serializers (code that turns data into bytes). Check whether your existing serializers can talk to it at all.

**Stream processing.** This is the weak point. On Event Hubs, **Kafka Streams and Kafka transactions are both public preview**, only on Premium and Dedicated. Learn also notes that the licence of ksqlDB means Event Hubs cannot offer it as a managed service. Learn points to Stream Analytics, Flink, Spark or Databricks instead.

**2. Production architectural fix**

Decide by removing options, then prove the choice with a side-by-side test:

1. **Remove self-hosting on AKS for this team.**
   - It meets every functional need: full control of compaction, any registry, Kafka Streams, transactions.
   - But four people would own KRaft controllers, placement across racks, storage, upgrades, TLS and ACLs ([Q293](#sa-m06/h-q293-plaintext-kafka-listeners-read-from-a-sidecar)), the registry and on-call.
   - Look at it again only with a larger team that has experience of running Kafka.
2. **Choose between the two managed options on the stream-processing question.**
   - **If processing must be Kafka-native** (Kafka Streams state stores, compacted change logs, exactly-once), choose **Apache Kafka & Apache Flink on Confluent Cloud**. Learn calls it an Azure Native Integrations service. You create it through the `Microsoft.Confluent` resource provider and it appears on your Azure bill, but Confluent runs the clusters. You get the full Kafka API, a schema registry, managed Flink and connectors. Check Confluent's own documentation for cluster limits and private networking.
   - **If processing can move to Flink, Stream Analytics or Databricks**, and Avro with Azure Schema Registry is acceptable, choose **Event Hubs Dedicated**. It is built into Azure for Entra RBAC, Private Link, your own encryption keys and Capture, and there is no second supplier.
3. **Run a two-week side-by-side test on real traffic** before you commit:
   - 400 MB/s with the real message sizes and number of consumers.
   - One compacted change log with the full number of keys.
   - One job that keeps state.
   - Measure p99 publish delay, consumer lag, CPU or cluster use, and the monthly bill at contract prices.
4. **Keep clients portable** (easy to move). With plain Kafka clients, a later move is a configuration change plus moving the data.

**3. Key trade-offs**

| Option | Wins | Costs |
|---|---|---|
| Event Hubs Dedicated | Azure identity, networking and billing. No brokers to run. | Kafka Streams and transactions are preview. Format change checks for Avro only. You do not control when compaction runs. |
| Confluent Cloud on Azure | The full set of Kafka tools, managed | A second supplier and support route. Data sits in a service that Confluent runs. Contracts with committed spend. |
| Self-hosted on AKS | Total control, any version or feature | The four engineers become a Kafka operations team |

**Facts that would change the answer:**

- **Kafka Streams and transactions become fully released (GA) on Event Hubs.** That removes Dedicated's main gap.
- **Compacted data is more than 250 GB per partition**, or the business needs compaction at predictable times. That rules out Event Hubs.
- **Rules on where data is kept, or network rules, forbid an outside service.** That rules out Confluent Cloud.
- **The team doubles and already has people who run Kafka.** Self-hosting becomes realistic where the cost at large scale makes it worth it.
- **The test shows 400 MB/s needs far more capacity units than expected.** Then the order of costs changes.

#### Follow-up question and quick answer

> **Follow-up:** The CFO (finance director) asks why you will not just pick the cheapest list price.
>
> **Quick answer:** List price leaves out four salaries and the on-call rota. Compare the total cost: the platform bill plus engineer hours for upgrades, incidents and capacity work, measured in the test. A self-hosted cluster that uses up two of the four engineers is the most expensive option of all.

> 🔗 **Go deeper:** [Where to run "real" Kafka on Azure](#messaging-kafka/h-where-to-run-real-kafka-on-azure) · [What decides harder than features](#messaging-choosing/h-what-decides-harder-than-features) · [Schema registries: a bouncer at the door](#messaging-schemas/h-schema-registries-a-bouncer-at-the-door)

## Broker choice, ordering and broker-level guarantees (Q295–Q300)

These cases compare brokers, and show what a broker can and can't guarantee.

### Q295. Retries and in-flight requests reorder price updates

> **Scenario.** A commodity price service's Kafka sender has retries on, five requests in flight per connection and idempotence off. After the broker slowed it for a while, 0.1% of price updates arrive out of order and old prices overwrite new ones. How does this happen? Which sender settings fix it on the Event Hubs Kafka endpoint?

> **The idea:** A sender with several requests in flight can have an earlier one fail and be retried after a later one. **Idempotence** keeps the order.

#### Architectural answer

**1. Root cause / core challenge**

The producer sends several batches without waiting. With `max.in.flight.requests.per.connection=5`, it sends batch N+1 for a partition before batch N is confirmed. Event Hubs slows Kafka clients down (throttles) by **delaying** replies (`throttle_time_ms`). If the delay on a send is longer than `request.timeout.ms`, Event Hubs returns a Policy Violation error.

The client retries a request that times out, or that fails with an error that can be retried. So batch N, with BRENT at 08:00:01, fails and waits to be retried. Meanwhile batch N+1, with BRENT at 08:00:02, is already on its way and gets written.

The retry then adds the older price after the newer one. A consumer that uses "latest position wins" replaces the new price with the old one.

The Kafka documentation says this directly. With more than one request in flight and idempotence (safe retries) false, there is "a risk of message reordering after a failed send due to retries". Only batches that failed while a later batch worked are affected. That is why it is 0.1%, not all of them.

Two traps explain how idempotence was off:

- **The Java client's default has a condition.** It turns idempotence on by default only "if no conflicting configurations are set". A team that set `acks=1` for speed silently turned it off.
- **librdkafka has a different default.** It is the engine inside the Confluent .NET, Python and Go clients, and it defaults to `enable.idempotence=false`.

To prove it:

- For each key, count neighbouring records whose order in the log disagrees with the source timestamp or sequence number. The mismatches are bunched in the throttling period.
- The producer's `record-retry-rate` and `produce-throttle-time-avg` jump in the same period.
- Learn notes that delayed Kafka requests usually do not appear in the namespace's ThrottledRequests metric. So trust the client's metrics instead.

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

1. **Reduce the harm now.** Work out current prices again from the source system, or from the highest source sequence number for each instrument, and correct the cache. Until the fix is released, set `max.in.flight.requests.per.connection=1` as a temporary measure. It is safe but slower.
2. **Turn on the idempotent producer explicitly.** Learn says that Event Hubs for Kafka "supports both idempotent producers and idempotent consumers". The client-configuration page says to keep `enable.idempotence` on, with `acks=all`, many retries and `request.timeout.ms` of at least 60,000.
   - With idempotence on, the broker tracks a producer ID and a sequence number per partition. It drops repeated retries and refuses writes that are out of order. So order holds with up to 5 requests in flight.
   - If you set it **explicitly**, the Java client throws `ConfigException` on a conflicting setting, instead of silently turning it off.

```properties
enable.idempotence=true
acks=all
max.in.flight.requests.per.connection=5   # must be <= 5 with idempotence
retries=2147483647
request.timeout.ms=60000                  # Event Hubs: must be > 20000
delivery.timeout.ms=180000
compression.type=gzip                     # or none, the only Event Hubs codecs
```

3. **Use the instrument as the key for every update.** Then one instrument's prices share one partition and one order.
4. **Make the consumer reject old writes anyway.** Idempotence covers retries in **one producer session** only. It does not help when:
   - The application sends again after `delivery.timeout.ms` ends.
   - The producer restarts in the middle of the stream.
   - Two producer instances publish the same instrument.

   Send a source sequence number that only goes up for each instrument. The latest write wins by that number, not by arrival order (`UPDATE … WHERE seq < @seq`). Even better, have only one writer per instrument ([Q214](#sa-m05/h-q214-three-relay-replicas-and-one-writer-per-subscriber)).
5. **Add safety rules.**
   - A check at start-up that fails if the final configuration has idempotence off.
   - A consumer metric for "old write rejected".
   - An alert on `produce-throttle-time-avg`, with spare capacity on the namespace.

**3. Key trade-offs**

- **Idempotence** costs very little. `acks=all` adds a little delay compared with `acks=1`. Here it is the right default.
- **`max.in.flight=1`** is the simplest fallback when a client or tier cannot do idempotence. But it limits throughput per connection.
- **Version checks in the consumer** add a read and compare for each write, and a sequence field in every message. They are the only defence that works after producer restarts and with several writers.
- **Choose differently** for streams of analytics data that are only added to. There, a different order within a key changes nothing.

#### Follow-up question and quick answer

> **Follow-up:** With idempotence on, can the team now claim exactly-once delivery to the pricing cache?
>
> **Quick answer:** No. Idempotence removes duplicates and wrong order caused by the producer's retries into the log. Learn still lists exactly-once as not supported on Event Hubs, and transactions as preview. The consumer can still process a record twice after a rebalance. So the cache write must be safe to repeat and must check the sequence number.

> 🔗 **Go deeper:** [Producers: keys, idempotence, batching and compression](#messaging-kafka/h-producers-keys-idempotence-batching-and-compression) · [A safety net: make consumers tolerant of disorder](#messaging-delivery/h-a-safety-net-make-consumers-tolerant-of-disorder) · [Ordering: what goes wrong without it](#messaging-delivery/h-ordering-what-goes-wrong-without-it)

### Q296. Buffered producer loses 70,000 events on OOM kill

> **Scenario.** A vehicle tracking service switched to the Event Hubs buffered producer (sends in the background). Send delay fell from 40 ms to under 1 ms. After an out of memory crash, about 70,000 GPS events are missing and nothing was logged. Which guarantee changed? How do you keep the speed without silent loss?

> **The idea:** A buffered send returns when the event is in your app's memory, not in the broker. A crash loses what is still waiting.

#### Architectural answer

**1. Root cause / core challenge**

The team swapped a confirmation from the broker for a confirmation from its own memory. `EventHubProducerClient.SendAsync` returns after Event Hubs accepts the batch. That was the 40 ms.

Learn says that when the buffered call returns, the event "has been accepted into the buffer, but it may not have been published yet". The class notes add: "If the application crashes, events in the buffer will not have been published."

An OOM (out of memory) kill is a `SIGKILL` (forced stop). No `StopAsync` runs, so no `CloseAsync(flush: true)` runs either, and the buffer simply disappears. Nothing is logged because nothing *failed*.

`SendEventBatchFailedAsync` only runs for a batch that failed "after all eligible retries are exhausted". A killed process never gets that far. The gateway may have confirmed each GPS position to the device when `EnqueueEventAsync` returned. Then the devices deleted their copies too.

Also ask why memory ran out. The buffer has a limit. `MaximumEventBufferLengthPerPartition` defaults to 1,500, and a full buffer makes `EnqueueEventAsync` **wait**.

With 32 partitions (illustrative), that limits it to 48,000 events, fewer than 70,000. So either someone raised the limit, or callers did not await `EnqueueEventAsync` and the waiting calls piled up in memory with no limit.

To prove it:

- Pod events show `OOMKilled`, with `TotalBufferedEventCount` and memory use rising together before it.
- The loss is the events accepted at the gateway, minus the events published in the success handler, at the time of the kill.
- The sequence numbers per vehicle in Event Hubs have gaps at the time of the kill.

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

1. **Reduce the harm first.** If the devices can send again by sequence number from their own storage, ask for the missing range. If not, tell the data owners which vehicles and which time window were lost.
2. **Move the point where you confirm.** Choose one of two safe routes:
   - **Confirm on success.** Confirm to the device only from `SendEventBatchSucceededAsync`, matched by `MessageId`. The device waits about as long as a batch takes to fill and send.
   - **Save to disk first (spool).** Add each position to a write-ahead file (written before sending) on a persistent volume (disk that survives restarts). Confirm at once, remove entries as success callbacks arrive, and replay on start-up. Delay stays at a few milliseconds, for an `fsync` (forced write to disk) per write or group of writes.
3. **Limit memory.** Always await `EnqueueEventAsync`, so that the buffer's waiting slows the callers down. Keep buffer length × partitions × average event size well below the container's memory limit. Return "retry later" when `TotalBufferedEventCount` passes a limit.
4. **Shut down cleanly.** Call `CloseAsync(flush: true)` in `StopAsync`. Learn says close or dispose "is required so that the buffer can be flushed". Set a termination grace period longer than one wait time plus the time for retries. Never close from inside a handler. Learn warns this can deadlock (stop for ever).
5. **Make failures visible.** The failure handler is required. Use it to log, count and save the batch to disk. You may add the events to the buffer again, but Learn notes they go to the end and lose their original order. Set `EnableIdempotentRetries` to reduce duplicates from retries.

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

6. **Add a safety rule.** Alert when accepted minus published minus failed keeps growing. In load tests, `kill -9` the gateway and repeat until there are no gaps per vehicle.

**3. Key trade-offs**

- **Confirm on success** is the simplest. But each device waits up to `MaximumWaitTime`, which defaults to 1 second. Learn recommends allowing at least that much for steady performance.
- **The disk spool** keeps the speed gain. But it needs a persistent volume, replay code and duplicate removal later, because replay sends some published events again.
- **Go back to `EventHubProducerClient`** with your own batching when each call needs a definite result, as Learn recommends.

#### Follow-up question and quick answer

> **Follow-up:** The spool replays after a restart, so some GPS positions now arrive twice. Is that acceptable?
>
> **Quick answer:** Yes, if the consumer removes duplicates by vehicle ID plus device sequence number. Event Hubs delivers at least once anyway, so consumers need that guard whatever the producer does. Duplicates are cheap to remove, but silent gaps can never be recovered.

> 🔗 **Go deeper:** [At-least-once: ack after](#messaging-delivery/h-at-least-once-ack-after) · [Producers: keys, idempotence, batching and compression](#messaging-kafka/h-producers-keys-idempotence-batching-and-compression) · [Receive-and-delete jobs lost in a node-pool upgrade](#sa-m06/h-q257-receive-and-delete-jobs-lost-in-a-node-pool-upgrade)

### Q297. Exactly-once claims in a bank's broker procurement

> **Scenario.** A bank's buying checklist demands "exactly-once delivery" from its new messaging platform. One proposal points to Kafka transactions on Event Hubs, another to Service Bus duplicate detection. As the reviewing architect, what can each broker really guarantee? Where must the rest of the guarantee live?

> **The idea:** No broker can promise the business result happens exactly once. The consumer must make repeats harmless where the data is saved.

#### Architectural answer

**1. Root cause / core challenge**

A broker cannot sell "exactly-once delivery". The result that matters, an entry in the ledger (account records), happens outside the broker. A consumer can write the entry and then crash before it confirms.

Then the broker must deliver the message again. Every honest broker delivers at least once at that point. Learn's Kafka page for Event Hubs calls at-least-once delivery "one of the core tenets" (basic principles) of the service and tells consumers to be idempotent (safe to repeat).

Each proposal quotes a real feature that covers only a small area:

- **Kafka transactions on Event Hubs.**
  - **What it is.** Learn marks it "public preview in Premium and Dedicated tier".
  - **What it covers.** All-or-nothing writes across partitions and topics, plus `sendOffsetsToTransaction`. Together these give exactly-once for read, process and write from one Kafka topic to another, for consumers set to `isolation.level=read_committed`.
  - **What it does not cover.** A database write, an HTTP call or an email inside the loop. The Apache Kafka design documents say this about output outside Kafka. The consumer should store its offset "in the same place as its output".
  - **Timeout.** Event Hubs cancels transactions after `max.transaction.timeout.ms`, 15 minutes by default.
- **Service Bus duplicate detection.**
  - **What it covers.** Sends only. The broker drops a resend whose `MessageId` it saw within the time window. The window is 10 minutes by default, can be set from 20 seconds to 7 days, and exists on Standard and Premium. On a partitioned entity, a message is unique by `MessageId` plus partition key.
  - **What it does not cover.** Delivery again after a lost lock. That is the same message coming back, and it is the duplicate that really causes harm ([Q260](#sa-m06/h-q260-duplicate-shipments-despite-duplicate-detection)).
  - **The other half.** Service Bus transactions make complete-and-send all-or-nothing, but only inside the namespace. Learn says database calls "don't automatically enlist" (do not join).

One trap: Learn's comparison table sums up Service Bus as "exactly once with sessions". Keep that short phrase out of a contract. No feature on the detailed pages covers your database.

To test the claim, cause faults on purpose. Kill the consumer between its database save and `Complete`, and between processing and saving the offset. Then count the duplicate ledger entries.

**2. Production architectural fix**

1. **Rewrite the requirement.** Use wording like this instead:
   - "The broker **shall** provide durable at-least-once delivery, acknowledged only after persistence."
   - "The broker **shall** discard producer resends that carry the same application-assigned ID within a configurable window of at least N minutes."
   - "The broker **shall** support atomic settle-and-forward within the broker."
   - "The **solution** shall guarantee **effectively-once business effects**, shown by a fault-injection test that kills producers and consumers at every step with zero duplicate or missing postings."
2. **Sending side.** Save the business change and the message in one database transaction, using a transactional outbox (a table of messages to send) ([Q211](#sa-m05/h-q211-dual-writes-that-lose-and-invent-orders)). Build `MessageId` from the business key, so duplicate detection can catch resends from the relay (sending job).
3. **Receiving side.** Use an inbox table (handled messages) keyed by message or business ID. Save it in the **same** transaction as the ledger entry ([Q217](#sa-m05/h-q217-inbox-table-for-a-scaled-out-points-consumer)). Pass idempotency keys to any payment API further down the chain ([Q215](#sa-m05/h-q215-idempotency-keys-for-a-timed-out-debit)).
4. **Where Kafka transactions fit.** Use them only for stream steps from Kafka to Kafka, such as adding data or netting (offsetting amounts) between topics. Only do that after you accept the preview terms for a regulated workload. The step that writes to the ledger still needs the inbox.
5. **Close the loop.** Every day, compare the outbox, the inbox and the ledger, and alert on any difference.

**3. Key trade-offs**

| Mechanism | Guarantees | Does not guarantee |
|---|---|---|
| Kafka transactions (preview) | All-or-nothing writes to several partitions, and read-process-write inside Kafka | Side effects, readers that use `read_uncommitted`, a GA service level agreement |
| Service Bus duplicate detection | Drops resends with the same `MessageId` within the window | Delivery again, resends after the window, resends with new IDs |
| Service Bus transactions | All-or-nothing complete-and-send in the namespace, within 2 minutes | Your database |
| Outbox plus inbox | Effectively-once business effect | Being free: it costs a table, a relay and clean-up |

Duplicate detection also costs throughput. Learn says a longer window means more IDs to compare.

#### Follow-up question and quick answer

> **Follow-up:** The vendor insists their broker is exactly-once. What single question shows the truth?
>
> **Quick answer:** "My consumer saves to its database and crashes before it confirms. What stops the message that is delivered again from being posted twice?" The answer may be your idempotency key. Or it may be a transaction that covers both the broker and your database. Then the guarantee is in your code, and the contract should say so.

> 🔗 **Go deeper:** [Exactly-once: the myth and the careful version](#messaging-delivery/h-exactly-once-the-myth-and-the-careful-version) · [Transactions — exactly-once, but only inside Kafka](#messaging-kafka/h-transactions-exactly-once-but-only-inside-kafka) · [Duplicate detection: a bouncer with a short memory](#messaging-service-bus/h-duplicate-detection-a-bouncer-with-a-short-memory)

### Q298. Three brokers for an online-grocery platform

> **Scenario.** A new online grocery platform needs order commands at 3,000 a second, with a workflow per order. It also needs integrations started by storage changes, and a click stream for analytics. The team wants one broker for everything to keep it simple. Which of Service Bus, Event Grid and Event Hubs do you use for each flow? Why not just one?

> **The idea:** Jobs, notifications and streams need different kinds of delivery. Choose a broker for each flow by how it must be consumed.

#### Architectural answer

**1. Root cause / core challenge**

The three flows need three different kinds of delivery. A broker's kind of delivery cannot be changed with settings:

- **Order commands** are jobs. Each one must be locked, then completed or dead-lettered, retried after a delay, and processed in order for each order. That means **several consumers sharing the work, and each message confirmed on its own**.
- **Integrations started by storage** are single notices from Azure itself. Blob Storage sends `Microsoft.Storage.BlobCreated` **only through Event Grid**, which pushes deliveries with retries. So even a "one broker" design needs Event Grid here.
- **Clickstream** (the record of user clicks) is a large stream that analytics wants to read, read again and archive. That means **a partitioned log with replay** (read again).

Learn's comparison page makes the same split, and even gives this split for an online shop.

If you force one broker, each mismatch becomes a failure:

| One broker for all | What breaks |
|---|---|
| Event Hubs | No confirming per message, DLQ, deferral or delay. One command that always fails stalls its partition, or a checkpoint skips it ([Q283](#sa-m06/h-q283-checkpoint-ahead-of-parallel-purchase-credits)) |
| Service Bus | Clickstream readers remove what they read, so there is no replay. Every extra analytics reader needs another subscription copy, and the cost of locking and confirming applies to every click |
| Event Grid | Learn says it "doesn't guarantee order", so workflows per order break |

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
   - Use a topic with session-enabled subscriptions for each workflow step, with `SessionId = orderId`. That gives each order first-in, first-out (FIFO) order and one owner, while thousands of orders run in parallel. Do not use the customer as the key ([Q251](#sa-m06/h-q251-whale-customer-serialised-on-one-session)).
   - Turn on duplicate detection with IDs built from business data, and use send-via transactions to pass work from step to step.
   - **The sizing is illustrative.** Learn quotes test results of about 4 MB/s per messaging unit, in and out, without advanced features. It also lists sessions, transactions and de-duplication among the features that lower throughput. At 3,000 commands a second × 2 KB, incoming data is 6 MB/s, and outgoing data multiplies by the number of subscriptions.
   - So start at 4 MUs (messaging units) and load-test with sessions on. Messaging units come in 1, 2, 4, 8 or 16. Learn advises you to scale up when CPU stays above 75% or memory above 60%. It recommends partitioned Premium namespaces for throughput.
   - Watch for short sessions that slow the processor ([Q254](#sa-m06/h-q254-short-checkout-sessions-starving-the-session-processor)).
2. **Integrations go through Event Grid.** Use a system topic on the storage account, filtered by the start of the subject, with dead-lettering to storage. Deliver into a Service Bus queue, not straight to a webhook. Then integrations pull work at their own pace and have a DLQ. By default Event Grid retries for up to 24 hours or 30 attempts. For ADLS (Data Lake Storage), filter on `FlushWithClose` ([Q270](#sa-m06/h-q270-data-lake-blobcreated-events-before-files-are-committed)).
3. **Clickstream goes to Event Hubs.** Use the visitor session as the key, give each reader its own consumer group, and use Capture to fill the lake. Choose the number of partitions from Learn's planning figures per partition ([Q277](#sa-m06/h-q277-hot-site-key-pins-60-percent-to-one-partition)).
4. **Keep operations simple in the right places.**
   - One Bicep module per broker.
   - Entra RBAC and managed identities everywhere, with local auth turned off.
   - Shared correlation IDs (to follow one request) across all three, with one dashboard per flow showing backlog, DLQ and consumer lag.
   - Rule for joining them: events can start commands, but commands never travel as events.

**3. Key trade-offs**

- **Three services** means learning three sets of limits, metrics and failure types. You pay that once, in platform modules and runbooks. With one broker you would pay in every incident.
- **Premium Service Bus** has a fixed cost per hour per messaging unit, even at quiet times. Use autoscaling or a fixed size to match the trading pattern.
- **Choose differently** if the clickstream is very small. Then Event Grid plus a Service Bus queue may be enough for analytics, but you lose replay.

#### Follow-up question and quick answer

> **Follow-up:** Analytics also wants every order state change. Do you put orders on Event Hubs too?
>
> **Quick answer:** No. Publish *events* about orders, not the commands. When a workflow step is done, publish an `OrderStatusChanged` event through the outbox to Event Hubs. The order workflow stays on Service Bus. Analytics gets a log that it can replay, without owning the commands.

> 🔗 **Go deeper:** [The recommendation: two brokers, deliberately](#messaging-choosing/h-the-recommendation-two-brokers-deliberately) · [The bridge: events in, commands out](#messaging-choosing/h-the-bridge-events-in-commands-out) · [How to choose: the decision tree](#services-messaging/h-how-to-choose-the-decision-tree)

### Q299. Ordered inventory events and failover for two million players

> **Scenario.** A multiplayer game needs strictly ordered item events for two million players at 20,000 events a second, plus replay for cheat investigations. Do you use Service Bus sessions, Event Hubs partition keys or Kafka keyed partitions? How does each behave when a consumer fails over mid-stream?

> **The idea:** Order is usually needed per player, not for everything. A queue removes what it delivers, while a log keeps history for replay.

#### Architectural answer

**1. Root cause / core challenge**

Two requirements pull against each other:

- **Strict order per player.** The smallest unit that needs order is the player, not the shard (data partition) or the server.
- **Replay** (reading again). Anti-cheat needs to read history again. A queue deletes what it delivers. A log keeps it.

The real question is what each option does at the moment a consumer dies:

| | Ordering unit | Failover mechanism | What you see after failover |
|---|---|---|---|
| **Service Bus sessions** | The session (`SessionId = playerId`), first-in, first-out (FIFO) | The session lock expires, then another receiver takes the session | In order. Messages that were not settled come back to the new owner, and Learn says the delivery count rises when a session lock times out. Work that was done but not completed runs again |
| **Event Hubs partition key** | The partition. The key is hashed in a fixed way, so many players share one log | Other processors notice the old ownership record in the checkpoint store and claim the partition | The new owner restarts at the **last checkpoint** (saved position). Events since then are **processed again**, in order |
| **Kafka keyed partitions** | The partition | The consumer group rebalances (shares out partitions again) | The new owner restarts at the last committed offset. A slow old owner may still be finishing a batch it no longer owns |

For Service Bus, the costs at this scale are throughput and replay:

- With two million sessions that are mostly idle, the processor spends its time opening and closing sessions ([Q254](#sa-m06/h-q254-short-checkout-sessions-starving-the-session-processor)).
- Learn lists sessions among the features that use computing power and lower throughput.
- Completed messages are gone, so anti-cheat would need a second copy somewhere else.

For the two logs, the cost is that one slow player delays every player hashed to the same partition.

**2. Production architectural fix**

1. **Choose a log.** Use Event Hubs Premium with `PartitionKey = playerId`. Use Kafka keyed partitions instead only if the team already runs Kafka and needs features that the Event Hubs endpoint does not have.
2. **Size the partitions at the start.** At 20,000 events a second × 0.5 KB (illustrative), incoming data is 10 MB/s. Learn's planning figure for Premium is about 1–2 MB/s incoming per partition, so you need at least 10. Choose 32, for parallel consumers and spare room for very active players ([Q278](#sa-m06/h-q278-eight-partitions-outgrown-with-per-match-ordering)). Premium can add partitions later, but Learn warns that this moves keys to other partitions. That breaks order per player at the change.
3. **Make processing again harmless.** The game server adds an `invVersion` number for each player. The projector (the program that builds the current inventory) applies an event only when `invVersion = last + 1`. It skips anything older as a duplicate. If there is a gap, it sets the event aside to be checked and does not guess ([Q248](#sa-m05/h-q248-per-account-sequencing-instead-of-wall-clocks)). This guard covers checkpoint replay, overlap during a Kafka rebalance and producer retries.
4. **Choose how often to checkpoint on purpose.** Checkpoint every N events or every few seconds for each partition. Never checkpoint past work that is still running ([Q281](#sa-m06/h-q281-checkpoint-cadence-between-throttling-and-replay), [Q283](#sa-m06/h-q283-checkpoint-ahead-of-parallel-purchase-credits)). The amount replayed after a failover equals your checkpoint interval.
5. **Give anti-cheat its own consumer group.** Retention (how long events are kept) goes up to 90 days on Premium and Dedicated. Learn notes that retention is based on time, and events cannot be deleted one by one. Investigators read from a time or offset without touching the production checkpoints. Turn on Capture for history older than 90 days.
6. **For Kafka:** use cooperative rebalancing (only some partitions move at a time). Commit only after the inventory update is saved. Rely on the same version guard to block a slow old owner.
7. **Add a safety rule.** Run a chaos test that kills a projector in the middle of a batch. Then compare each player's inventory with a full replay from the log.

**3. Key trade-offs**

- **Sessions** give the cleanest order per player, with no replay duplicates from the broker. But they cost the most throughput with 2 million keys, and they offer no replay. Choose them when you have thousands of long-running ordered workflows, not millions of idle ones.
- **Event Hubs** gives replay and scale, but it orders only inside a partition. You must accept duplicates after failover and write the version guard.
- **Kafka** gives the same model, plus retention that you set yourself, and tiered storage on recent self-hosted versions (check your version). The price is that you either run brokers or live with the limits of the Event Hubs endpoint.

#### Follow-up question and quick answer

> **Follow-up:** A very popular streamer's account produces 5% of all inventory events. What breaks first?
>
> **Quick answer:** That account's partition. Every player who shares it falls behind, because one handler processes the partition one event after another. Order is needed per player, not per partition. So process different players inside a partition in parallel, each in their own order. Checkpoint only up to the oldest event that is still being processed.

> 🔗 **Go deeper:** [Choose the smallest unit that needs ordering](#messaging-delivery/h-choose-the-smallest-unit-that-needs-ordering) · [Rebalancing — when the team changes](#messaging-kafka/h-rebalancing-when-the-team-changes) · [Replay — moving the bookmark](#messaging-kafka/h-replay-moving-the-bookmark)

### Q300. Forged settlement instructions from an insider sender

> **Scenario.** A clearing bank's settlement service trusts any instruction on its Service Bus queue because "only our apps can send". An insider with a broad Sender role adds 14 fake settlement instructions. How do you prove who created each message, limit who can send, and detect changes at the broker?

> **The idea:** Permission to send doesn't show who created a message. Its properties are whatever the sender wrote, so add proof inside the message.

#### Architectural answer

**1. Root cause / core challenge**

Service Bus RBAC (access by role) answers one question: **may this identity send to this entity?** It does not tell the consumer who produced a given message. Every property on the message, `Source = "payments-app"` included, is whatever the sender chose to write.

Learn documents no sender identity added by the broker on received messages. So treat any "only our apps" claim as a statement, not proof.

The role made it worse. **Azure Service Bus Data Sender** given at namespace or resource-group level lets an identity send to every entity below it. Learn supports smaller scopes, down to one queue, topic or subscription, and says to grant "the narrowest possible scope".

There is little evidence:

- **Runtime audit logs (Premium only)** record message operations such as `SendMessage`. Each record holds `AuthType`, `AuthKey`, `ClientIp`, `NetworkType` and a `Count`. Learn defines `AuthKey` as the "Microsoft Entra application ID or SAS policy name". Test what it records for a *user* identity.
- **They are added up per minute,** with no message ID. They can show that an identity sent 14 messages between 02:10 and 02:12. They cannot show which 14.
- **The rest** comes from the Entra sign-in logs for the token request, and from the activity log for the history of the role assignment.

**2. Production architectural fix**

1. **Contain.**
   - Remove the insider's role and cancel their signed-in sessions.
   - Hold the settlement of anything that does not match a record from the system where it started. The 14 will not have one.
   - Keep the logs under legal hold (they must not be deleted).
2. **Narrow the right to send.**
   - Give each producer app its own managed identity (an Azure account for the app), with Data Sender on **the settlement queue only**.
   - No person has the right to send messages in production. For emergencies (break-glass), use PIM (just-in-time) roles with approval.
   - Turn off local (SAS key) authentication, so no key can go around identity. Learn supports namespaces that use only Entra.
   - Add an Azure Policy or a pipeline check that rejects any Sender or Owner data role at namespace level or wider.
3. **Sign every instruction at the producer.**
   - The producer builds a standard form of the data: the instruction fields, `MessageId`, the creation time and the producer ID.
   - It hashes (fingerprints) that form, then signs the hash with a private key from a key pair (PS256 or ES256) in **its own** Key Vault. That follows Learn's advice of one vault per application. Key Vault signs hashes, and the private key cannot be exported.
   - Only the producer's identity has **Key Vault Crypto User** on that vault. The signature and key ID travel as application properties (a detached JWS, a signature kept separate from the data).
   - A key pair matters. With HMAC (one shared secret), the consumer would hold the same secret and could forge instructions too.
4. **Check when the message is received.** The consumer checks four things:
   - the signature, checked locally with a fixed, trusted public key;
   - that the key ID is on an approved list for this type of instruction;
   - that the timestamp is recent;
   - that the `MessageId` is not already in the inbox, which stops replays.

   If a check fails, the message is dead-lettered with a reason and a security alert is raised. Compare Key Vault's rate limits with your peak signing rate, and consider Managed HSM (dedicated key hardware) for your own capacity.
5. **Require two people for high-value instructions.** Above a limit, the consumer demands a second signature from an approval service with a separate identity and key.
6. **Detect.** Send the runtime audit logs to Sentinel (Microsoft's security monitoring tool). Alert on any `SendMessage` whose `AuthKey` is not on the list of approved producers. Also alert on Service Bus role changes in the activity log.

```kusto
// Premium only; columns are shape only, check your workspace schema
AZMSRuntimeAuditLogs
| where ActivityName == "SendMessage"
| where AuthKey !in (dynamic(["<settlement-producer-app-id>", "<netting-app-id>"]))
| summarize Sends = sum(Count) by AuthKey, AuthType, ClientIp, bin(TimeGenerated, 1m)
```

**3. Key trade-offs**

- **Signing** adds one Key Vault round trip per instruction, plus the work of changing keys.
- **Roles per entity** mean many more role assignments. Manage them in Bicep, not by hand.
- **Runtime audit logs** need Premium, and storing them costs money. They still only give evidence per minute. They add to signatures, they do not replace them.
- **Two-person approval** slows high-value payments. Set the limit together with operations.

#### Follow-up question and quick answer

> **Follow-up:** If an attacker takes over the producer's managed identity, they can both send and sign. What did signing give you?
>
> **Quick answer:** It reduces who can attack, from "anyone with a broad Sender role" to "whoever controls one producer application". It also leaves proof that cannot be denied of which key signed each forged message. Use one identity to sign and another to send, and require the second signature above the limit. Then one stolen identity cannot move high-value money alone.

> 🔗 **Go deeper:** [12. Security: zero passwords, smallest scopes](#messaging-service-bus/h-12-security-zero-passwords-smallest-scopes) · [13. Monitoring: you can't look inside, so instrument around it](#messaging-service-bus/h-13-monitoring-you-can-t-look-inside-so-instrument-around-it) · [Leaked root SAS key shared by 40 apps](#sa-m06/h-q266-leaked-root-sas-key-shared-by-40-apps)

> **Module 6 is complete.** The answers continue in [Module 7 answers · Enterprise GenAI, LLMs & RAG Architectures](#sa-m07).

## Summary

- A lock is short, so make handlers safe to run more than once.
- Partition keys decide both ordering and how evenly load spreads.
- Save checkpoints only for finished work, and set starting positions on purpose.
- Pick the broker by how each flow must be delivered and consumed.
- Give each app its own identity with only the rights it needs.

## Next steps

- [Module 7 answers, GenAI and RAG](#sa-m07)
- [Index Part 2, Modules 6 to 10](#sa-index-2)
- [Messaging, events, APIs and workflows](#azs-integration)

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
