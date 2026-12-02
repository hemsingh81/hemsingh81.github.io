---
title: Interview bank · Foundational
track: Messaging
date: 2026-12-01
summary: Eighteen foundational messaging interview questions (Q1–Q18) with short answers, full answers, follow-ups and red flags, explained through QuickCart on Azure Service Bus, Kafka, Event Hubs and RabbitMQ.
---

## In short

These are the questions that open almost every messaging interview, from graduate roles to architect panels. There are 18 of them. Each one has a two-line answer you can say out loud, a full answer with QuickCart examples, the extras that make an interviewer sit up, the red flags that sink candidates, and realistic follow-up questions with answers. Once these feel easy, move on to [part 2: intermediate and production](#messaging-interview-production), then [part 3: principal and system design](#messaging-interview-principal).

## How to use this bank

On the day Naina Oberoi, QuickCart's CTO, started hiring for the platform team, she wrote one sentence on the whiteboard in the interview room:

> *"I don't need people who know the answers. I need people who know when the answer is wrong."*

That sentence explains how messaging interviews are scored. Almost everyone can define a queue. Far fewer can tell you what happens to that queue at 3 AM when a consumer dies halfway through a payment. The questions below are written to train the second skill.

**How to practise:**

1. Read the question only.
2. Answer it **out loud** in about 90 seconds. Saying it is different from thinking it; you will hear your own gaps.
3. Then read the short answer and the full answer. Note what you missed.
4. Try the follow-ups cold. Follow-ups are where interviews are won and lost.

### How answers are scored

| Dimension | A weak answer | A strong answer |
|---|---|---|
| **Definition** | Buzzwords, or a textbook quote | One plain sentence a new joiner would understand |
| **Mechanism** | "The broker handles it" | Names the actual steps: ack after the work, the lock, the offset |
| **Trade-offs** | "Kafka is better" | "Kafka gives you X, but it costs you Y, and here's when Y matters" |
| **Failure modes** | Not mentioned | What breaks, how you'd notice, and what you'd do |
| **Azure specifics** | Generic | Names the real setting: `PrefetchCount`, `MaxDeliveryCount`, `MessageId` |

### The answer framework

Use the same five-step shape for almost every question. It keeps you calm, and it signals seniority even on easy questions.

```mermaid
flowchart TB
  A["1 · Define it<br/>one plain sentence"] --> B["2 · Mechanism<br/>what actually happens, step by step"]
  B --> C["3 · Trade-offs<br/>what you gain, what you pay"]
  C --> D["4 · Failure modes<br/>what breaks and how you'd notice"]
  D --> E["5 · Azure specifics<br/>the real service, setting or metric"]
```

> **Aha!** The framework works even when you don't know much. "I haven't run Event Grid in production, but here's how I'd expect a push-based system to fail..." is a better answer than a confident guess. Interviewers reward honest reasoning far more than memorised facts.

### Where each part fits

| Part | Questions | Typical level |
|---|---|---|
| **1 · Foundational** (this page) | Q1–Q18 | Graduate, junior and mid-level engineers; the warm-up for everyone else |
| **2 · Intermediate and production** | Q19–Q40 | Mid-level to senior engineers, SREs |
| **3 · Principal and system design** | Q41–Q58 | Staff, principal and solution architects |

A senior candidate who fumbles the questions on this page is a red flag. A junior candidate who answers one of them with real depth has just made an impression.

---

## Brokers and the shape of messaging

### Q1. What is a message broker, and why use one instead of a direct API call?

**Short answer:** A broker is a server that sits between two programs and holds messages for them. The sender drops the message off and moves on; the receiver picks it up when it's ready. Use one for decoupling, buffering, fan-out and retry. Use a direct call when you need the answer right now to continue.

**Full answer:**

In QuickCart's first year, checkout called Payments, Inventory and the email provider one after another, synchronously. One lunchtime the email provider slowed to 30 seconds per call. Checkout threads piled up waiting for it, the thread pool filled, and the whole site went down. **A slow email server took down sales.**

A synchronous call is like a phone call: both people must be available at the same moment, and if the other person puts you on hold, you're stuck. A broker is like a post office: you hand over the letter and get on with your day.

| Reason | What it means | QuickCart example |
|---|---|---|
| **Decoupling in time** | The receiver doesn't need to be running when the sender sends | The confirmation email can go out when the email service recovers |
| **Buffering (load levelling)** | A spike lands in the queue instead of crushing the receiver | Black Friday orders queue up; the warehouse processes them at its own pace |
| **Fan-out** | One event, many independent consumers | `OrderPlaced` goes to Notifications, Analytics and Loyalty |
| **Retry and durability** | The broker holds the message until the work succeeds | A failed shipment label is retried, not lost |

```mermaid
flowchart TB
  subgraph SYNC["Synchronous: everyone must be up right now"]
    C1["Checkout"] --> P1["Payments"]
    C1 --> E1["Email provider<br/>slow = checkout slow"]
  end
  subgraph ASYNC["Asynchronous: the broker absorbs the delay"]
    C2["Checkout"] --> Q["Queue"]
    Q --> E2["Email worker<br/>catches up later"]
  end
```

**When the direct call is right:** when the user is waiting for the answer. A price quote, a stock check shown on the product page, an authentication decision, a card authorisation result. Putting those behind a queue just makes the user wait longer with extra moving parts.

**The honest cost:** a broker is another system to run, another way to fail, another hop to debug, and it makes your UI eventually consistent ("Order received, we're confirming it...").

**What great candidates add:**
- The availability maths of call chains: three synchronous services at 99.9% each give roughly 99.7% for the chain, because every hop must be up at once. A broker turns "must be up now" into "must be up eventually".
- That a broker usually adds latency rather than removing it. The win is resilience and decoupling, not speed.
- Which calls at QuickCart they'd keep synchronous, and why.

**Red flags:**
- "Microservices should always talk through a broker."
- Can't name a single case where a direct call is better.
- Believes a broker makes the system faster.

**Follow-up:** "Is payment authorisation synchronous or asynchronous?"
**Answer:** Usually the **authorisation** is synchronous, because the customer is staring at the screen waiting for "approved" or "declined". Everything after it goes asynchronous: capture, receipts, ledger entries, fraud review, loyalty points. Some retailers accept the order first and authorise asynchronously with a "confirming your payment" screen. That raises resilience but hurts conversion and adds a "payment failed after the fact" flow, so it's a business decision, not a technical default.

**Follow-up:** "Doesn't the broker become a single point of failure?"
**Answer:** It's a dependency, so you choose one that's more available than your own services: a managed broker such as Service Bus Premium with availability zones, or a replicated Kafka cluster. Then you make producers survive a broker outage. With the [transactional outbox](#messaging-outbox), checkout keeps accepting orders into its own database while the broker is down, and the relay publishes them when it's back. A broker outage then **delays** work rather than losing it.

---

### Q2. What is the difference between a queue, a topic and an event stream?

**Short answer:** A **queue** gives each message to exactly one worker (work distribution). A **topic** gives every subscriber its own copy (notification). A **stream** is an append-only log that consumers read at their own position and can re-read later (replay).

**Full answer:**

Picture three things at a supermarket:
- A **queue** is the deli counter's ticket machine. Each ticket is served by exactly one assistant, and once it's served it's gone.
- A **topic** is the store newsletter. Every subscriber gets their own copy.
- A **stream** is the store's CCTV recording. Anyone can rewind it and watch from any point, as long as the recording hasn't been deleted yet.

| | Queue | Topic (pub/sub) | Stream (log) |
|---|---|---|---|
| **Who gets each message** | One of the competing consumers | Every subscription gets a copy | Every consumer group reads all of it |
| **After processing** | Deleted | Deleted from that subscription | Kept until retention expires |
| **Replay** | No | No | **Yes**, by moving the offset |
| **Ordering** | Roughly FIFO; strict with sessions | Per subscription; strict with sessions | Strict within a partition |
| **Azure / other examples** | Service Bus queue, Storage Queue, RabbitMQ queue | Service Bus topic, RabbitMQ fanout/topic exchange, Event Grid topic | Event Hubs, Kafka, RabbitMQ streams |

At QuickCart:
- "Ship order QC-20417" is a **command** with one owner, so it goes on a **queue**.
- "Order QC-20417 was placed" is an **event** several services care about, so it goes on a **topic**.
- Every click on the website goes into a **stream**, because Analytics and Recommendations want to reprocess history whenever their models change.

The same three examples, drawn:

```mermaid
flowchart LR
  subgraph QUEUE["Queue: one owner"]
    q1["Ship order QC-20417"] --> w1["One worker takes it<br/>then it is gone"]
  end
  subgraph TOPIC["Topic: a copy each"]
    t1["Order QC-20417 was placed"] --> s1["Notifications"]
    t1 --> s2["Analytics"]
    t1 --> s3["Loyalty"]
  end
  subgraph STREAM["Stream: kept and re-read"]
    l1[("Website clicks<br/>kept until retention")] --> g1["Analytics<br/>at its own offset"]
    l1 --> g2["Recommendations<br/>rewinds after a model change"]
  end
```

> **Watch out!** The word "topic" means three different things. A **Service Bus topic** is a fan-out point with independent subscriptions. A **Kafka topic** is a partitioned log, and fan-out comes from consumer groups. A **RabbitMQ topic exchange** is a router that copies messages into queues. Say which one you mean.

**What great candidates add:**
- The deciding question: "Will anyone ever need to read this again?" If yes, it's a stream.
- Commands usually belong on queues; events belong on topics or streams.
- On a stream, adding a new consumer costs almost nothing. On a topic, every subscription is another stored copy.

**Red flags:**
- "A Kafka topic is just a queue."
- Doesn't know that completing a Service Bus message deletes it.

**Follow-up:** "Can I get replay on Service Bus?"
**Answer:** Not natively. Completed messages are deleted and no setting changes that. The DLQ and deferred messages are not replay. If you'll ever need history, also send the events to a stream: Event Hubs with Capture into storage, or an event table you own. That's exactly the trap QuickCart hit in [Chapter 5](#messaging-kafka), when the recommendations model needed seven days of events the queue had already thrown away.

**Follow-up:** "Can Kafka act as a work queue?"
**Answer:** Partly. Within one consumer group, partitions spread work across consumers, but parallelism is capped by the partition count, there's no per-message acknowledgement, delay or DLQ, and one slow or failing record blocks everything behind it in its partition. Kafka's newer share groups ("queues for Kafka", KIP-932) add queue-style per-record acknowledgement; check how mature they are in your Kafka version and client before betting production on them.

---

### Q3. When would you NOT use a message broker?

**Short answer:** When the caller needs the answer immediately, when volume is low and there's one consumer (a database table is simpler and transactional), when it's really a scheduled batch, when both sides live in the same process, or when nobody will own the broker.

**Full answer:**

A broker earns its keep when you need decoupling, fan-out or buffering at a scale a simpler tool can't handle. Below that, it's a second system to patch, monitor and debug.

| Situation | Better choice |
|---|---|
| The user is waiting for the result | A synchronous call with a timeout |
| A few hundred jobs a second, one consumer | A jobs table in your own database |
| "Run the sales report at 2 AM" | A scheduler: Functions timer trigger or a Container Apps job |
| Two components always deployed together in one process | An in-memory channel (`System.Threading.Channels`) |
| Nobody on the team will own it operationally | Don't add it yet |

**The database-table queue.** It's transactional with your business data, so there's no [dual-write problem](#messaging-outbox). On Azure SQL, workers can claim rows safely with locking hints so they never pick the same job:

```sql
-- Claim up to 10 jobs; READPAST skips rows another worker has locked
WITH next AS (
  SELECT TOP (10) *
  FROM dbo.Jobs WITH (UPDLOCK, READPAST, ROWLOCK)
  WHERE Status = 'Pending' AND RunAfter <= SYSUTCDATETIME()
  ORDER BY Id
)
UPDATE next
SET Status = 'Processing',
    LockedUntil = DATEADD(minute, 5, SYSUTCDATETIME())
OUTPUT inserted.*;
```

QuickCart ran its nightly sales summary this way in year 1, and it was the right call.

**What great candidates add:**
- "We might need to scale later" is not a reason to add a broker now.
- The outbox table *is* a database queue. When you outgrow it, a relay publishes from it to a broker, so the move is gradual.
- They can say when the table stops working (see the follow-up).

**Red flags:**
- Dogma in either direction: "never use a database as a queue" or "we poll a table for 50,000 messages a second".

**Follow-up:** "When does the database table stop working?"
**Answer:** When polling starts hurting your transactional workload; when you need fan-out to several teams; when throughput reaches thousands a second and the index pages for pending rows get hot; or when other teams' consumers would need access to your database, which breaks service ownership. At that point keep the table as an outbox and let a relay publish to a real broker.

**Follow-up:** "Why not just have a scheduled job call the other service's API every minute?"
**Answer:** At small scale that can be fine. You pay in latency (up to a minute of delay), wasted calls when there's nothing to do, and a retry story you have to write yourself. The moment the receiver needs to survive the sender being down, or more than one receiver cares, you're re-inventing a broker badly.

---

### Q4. What is the difference between push and pull delivery?

**Short answer:** With **push**, the broker sends messages to the consumer as they arrive (RabbitMQ, Event Grid webhooks; the Service Bus processor behaves this way from your code's point of view). With **pull**, the consumer asks when it's ready (Kafka, Event Hubs, Storage Queues). Push needs flow control; pull needs liveness rules.

**Full answer:**

Push is a waiter bringing plates to your table: fast, but if they bring plates faster than you can eat, the table overflows. Pull is a buffet: you only take what you can eat, but if you stop going up, nobody notices for a while.

| | Push | Pull |
|---|---|---|
| **Latency** | Lowest | Slightly higher (poll interval) |
| **Backpressure** | Broker must limit what it sends: **prefetch** | Natural: a busy consumer simply doesn't ask |
| **Detecting a dead consumer** | Connection drop or lock expiry | Must poll within a limit (`max.poll.interval.ms` in Kafka) |
| **Examples** | RabbitMQ consumers, Event Grid push to webhooks | Kafka, Event Hubs, Storage Queues |

The Service Bus SDK sits in between. Under the hood it uses AMQP links with credit (a long-poll), and the `ServiceBusProcessor` calls your handler as messages arrive, so it feels like push.

**What great candidates add:**
- The tuning knobs that follow from each model: prefetch for push, poll interval and batch size for pull.
- The billing consequence on Service Bus Standard, where every receive call is an operation.

**Red flags:**
- Believes Kafka pushes messages to consumers.

**Follow-up:** "Why did QuickCart's Service Bus Standard bill jump when the queues were nearly empty?"
**Answer:** Every receive is a billable operation on Standard, including the ones that come back empty. Dozens of idle receivers in tight short-poll loops can rack up millions of operations a month on an empty queue (one of the repo's incidents, A5). Use the processor's long-polling, fewer idle receivers, or Premium, where you pay for capacity rather than operations.

---

## Delivery and acknowledgement

### Q5. Why do we need message acknowledgement?

**Short answer:** The acknowledgement tells the broker the work really happened. Until then, the broker keeps the message and assumes you might fail. Acknowledge **after** the work, never before.

**Full answer:**

In year 2, a QuickCart consumer acknowledged each order the moment it arrived, then processed it. During a network blip the pods restarted mid-batch. The broker had already been told "done", so **1,100 orders vanished**: no error, no retry, no DLQ entry. One line of code in the wrong place.

Each broker has its own settlement verbs:

| Broker | Success | Give it back | Give up on it |
|---|---|---|---|
| **Service Bus** | `CompleteMessageAsync` | `AbandonMessageAsync` (redelivered, delivery count +1) | `DeadLetterMessageAsync` with a reason; `DeferMessageAsync` to park it |
| **RabbitMQ** | `BasicAckAsync` | `BasicNackAsync(requeue: true)` | `BasicNackAsync(requeue: false)` → dead-letter exchange |
| **Kafka** | Commit the offset | Don't commit; seek back | Write to a DLQ topic, then commit |

The safe Service Bus shape, with settlement under your control:

```csharp
// shape only — check names against the package version you install
var processor = client.CreateProcessor("orders", new ServiceBusProcessorOptions
{
    AutoCompleteMessages = false,   // we decide when it's done
    MaxConcurrentCalls = 8,
    PrefetchCount = 0               // see Q27 in part 2
});

processor.ProcessMessageAsync += async args =>
{
    var order = args.Message.Body.ToObjectFromJson<OrderPlaced>();
    await handler.HandleAsync(order, args.CancellationToken); // 1. do the work
    await args.CompleteMessageAsync(args.Message);            // 2. then settle
};
```

> **Aha!** A Kafka offset commit is **cumulative**. Committing offset 500 says "everything up to 500 in this partition is done". If you process a partition's messages in parallel and commit 500 while 498 is still running, a crash loses 498.

**What great candidates add:**
- Settle on **every** code path, including the error paths.
- RabbitMQ's `autoAck: true` is at-most-once in disguise.
- The cumulative nature of Kafka commits.

**Red flags:**
- "The SDK acknowledges for us, so it's fine" with no idea when.
- Using `autoAck: true` for orders.

**Follow-up:** "In the Service Bus processor, `AutoCompleteMessages = true` completes after the handler returns. So why not use it?"
**Answer:** It is ack-after-work, which is good. The traps are subtler: if your handler starts work it doesn't await (fire-and-forget), the handler returns, the message completes, and the background work fails silently. You also lose the explicit decision to dead-letter business rejections with a reason. Explicit settlement makes every outcome visible in code review.

**Follow-up:** "You process a Kafka partition's messages in parallel. How do you commit safely?"
**Answer:** Track completed offsets per partition and commit only the highest **contiguous** completed offset plus one. Simpler and often better: don't parallelise within a partition; parallelise by key, sending each key to the same worker so per-key order holds while different keys run concurrently.

---

### Q6. What does at-least-once delivery mean, and how is it different from at-most-once?

**Short answer:** **At-least-once** means a message is never lost but may arrive more than once, because you acknowledge after the work. **At-most-once** means it never arrives twice but may be lost, because you acknowledge before the work. All three brokers are at-least-once in practice, so duplicates are normal operation, not a bug.

**Full answer:**

Here's how Ishita was charged twice for order QC-20417:

```mermaid
sequenceDiagram
  participant B as Broker
  participant C as Payments consumer
  participant P as PayGate
  B->>C: Deliver PaymentRequested QC-20417
  C->>P: Charge Ishita 249 EUR
  P-->>C: Approved
  C--xB: Complete lost in network blip
  B->>C: Redeliver PaymentRequested QC-20417
  C->>P: Charge Ishita 249 EUR again
```

| Semantics | Acknowledge when | If the consumer crashes mid-way | Good for |
|---|---|---|---|
| **At-most-once** | Before the work | Message lost | Telemetry, GPS pings, "user is typing" |
| **At-least-once** | After the work | Message redelivered, work may run twice | Almost everything that matters |
| **"Exactly-once"** | (A combination, see [part 2, Q19](#messaging-interview-production)) | Duplicates absorbed by an idempotent consumer | Payments, orders, ledgers |

The practical formula you'll repeat all through this bank:

> **Effectively-once = at-least-once delivery + an idempotent consumer.**

**What great candidates add:**
- Duplicates come from many places, not just the broker (see the follow-up).
- They choose at-most-once deliberately for data where the next value supersedes the last.

**Red flags:**
- "Service Bus guarantees exactly-once delivery."
- "Duplicates mean the broker has a bug."

**Follow-up:** "Where would you deliberately choose at-most-once?"
**Answer:** High-volume data where loss is cheaper than deduplication and the next message replaces the last: rider GPS pings every few seconds, metrics, live "people viewing this product" counters. Kafka `acks=0` or Service Bus `ReceiveAndDelete` are fine there. Never for orders, payments or stock.

**Follow-up:** "Name ways a duplicate can happen even with a perfect broker."
**Answer:**
1. The acknowledgement is lost in the network.
2. The consumer crashes after the work but before acknowledging.
3. A Service Bus lock expires because the handler was slow, so another worker gets the message.
4. A Kafka rebalance happens before the offset is committed.
5. The **producer** retries after a timeout when the first send actually succeeded.
6. Someone replays the DLQ, or rewinds a stream.

---

### Q7. What is the difference between PeekLock and ReceiveAndDelete in Service Bus?

**Short answer:** **PeekLock** locks the message for you, you process it, then you settle it (Complete, Abandon, DeadLetter or Defer). That's at-least-once. **ReceiveAndDelete** deletes the message the moment you receive it. That's at-most-once. Use PeekLock for anything that matters.

**Full answer:**

PeekLock is borrowing a library book with a due date: nobody else can take it while it's on loan, and if you don't bring it back (complete) or renew it in time, it goes back on the shelf for someone else. ReceiveAndDelete is grabbing a free newspaper: once it's in your hand, it's yours, and if you drop it in a puddle, it's gone.

How PeekLock works:
1. The broker hands you the message and starts a **lock timer** (set per queue or subscription: one minute by default, five minutes at most).
2. While locked, no other consumer can receive it.
3. You settle it:

| Settlement | What happens |
|---|---|
| **Complete** | Deleted. Done. |
| **Abandon** | Lock released; redelivered immediately; delivery count +1 |
| **DeadLetter** | Moved to the DLQ with your reason and description |
| **Defer** | Set aside; only retrievable later by its sequence number |

4. If the lock expires first, the message becomes available again and the delivery count goes up. When it reaches `MaxDeliveryCount` (10 by default), the broker dead-letters it.

The life of one message under PeekLock:

```mermaid
stateDiagram-v2
  [*] --> Available
  Available --> Locked: received, lock timer starts
  Locked --> Completed: Complete
  Locked --> Available: Abandon, or the lock expires, delivery count plus 1
  Locked --> DeadLettered: DeadLetter with a reason
  Locked --> Deferred: Defer
  Deferred --> Locked: received later by sequence number
  Available --> DeadLettered: delivery count reaches MaxDeliveryCount
  Completed --> [*]: deleted
```

```csharp
// shape only
var receiver = client.CreateReceiver("invoices", new ServiceBusReceiverOptions
{
    ReceiveMode = ServiceBusReceiveMode.PeekLock  // the default, but say it out loud
});
```

> **Production war story:** NorthStar's old integration used `ReceiveAndDelete` with a large prefetch "for speed". Every pod restart threw away whatever was sitting in its local buffer, because those messages had already been deleted at the broker (the repo's incident A10). Nobody noticed for weeks, because nothing ever errored.

**What great candidates add:**
- Prefetched messages are locked from the moment they land in the client buffer, so the lock clock is ticking before your code even sees them.
- Each settlement verb's effect on the delivery count.

**Red flags:**
- "ReceiveAndDelete is faster, so we use it" for business messages.
- Doesn't know that lock expiry causes redelivery.

**Follow-up:** "QuickCart's invoice PDFs sometimes take 8 minutes to generate. What happens?"
**Answer:** The lock (five minutes at most) expires unless it's renewed. Another worker receives the same message and starts generating the same invoice, then a third, which is exactly the lock-expiry storm in [Chapter 4](#messaging-service-bus). Fixes, in order: set `MaxAutoLockRenewalDuration` on the processor to the realistic worst case (say 15 minutes); keep `PrefetchCount = 0`; and better still, move long work out of the handler (split it into steps, use a claim check, or hand it to an orchestrator such as Durable Functions).

**Follow-up:** "What does Abandon do to the delivery count, and why does it matter?"
**Answer:** It increments the count and makes the message available **immediately**, with no delay. A handler that abandons on every failure can burn through all 10 attempts in a couple of seconds and dead-letter a message that only needed the database to come back in 30 seconds. For a delayed retry, schedule a new copy with `ScheduleMessageAsync` and complete the original.

---

### Q8. What is idempotency, and why does it matter in messaging?

**Short answer:** An operation is idempotent if doing it twice has the same effect as doing it once. Every broker delivers at-least-once, so duplicates will happen; without idempotent consumers, customers get charged twice and stock gets reserved twice.

**Full answer:**

There are two ways to get it:

1. **Naturally idempotent operations.** `SET status = 'Shipped'` is safe to repeat. `balance = balance - 50` is not.
2. **A deduplication store.** Every message carries a **deterministic** ID. The consumer records processed IDs under a unique constraint, **in the same database transaction as the business change**, and skips repeats.

The deterministic part is the whole trick. `QC-20417:PaymentRequested` is the same on every retry. `Guid.NewGuid()` is different on every retry, which defeats the entire mechanism.

The algorithm in plain English:
1. Read the message ID.
2. Start a database transaction.
3. Insert the ID into `ProcessedMessages`. If it already exists, roll back, settle the message, and stop.
4. Do the business change in the same transaction.
5. Commit, then settle the message.

```csharp
// shape only
await using var tx = await db.Database.BeginTransactionAsync(ct);
db.ProcessedMessages.Add(new ProcessedMessage(messageId, DateTimeOffset.UtcNow));
try
{
    await db.SaveChangesAsync(ct);          // primary key on MessageId
}
catch (DbUpdateException ex) when (ex.IsUniqueViolation())
{
    return;                                 // already processed: settle and move on
}
order.MarkStockReserved();
await db.SaveChangesAsync(ct);
await tx.CommitAsync(ct);
```

Idempotency is layered, and each layer catches different duplicates:

| Layer | Catches | Doesn't catch |
|---|---|---|
| **Broker duplicate detection** (Service Bus `MessageId`; Kafka idempotent producer) | The **producer** sending the same message twice | Redelivery of one message to consumers |
| **Consumer dedupe store** | Redelivery, replay, DLQ resubmission | Side effects outside your database |
| **Downstream idempotency key** (e.g. PayGate's key header) | Duplicate external calls | Nothing, if the provider doesn't support it |

**What great candidates add:**
- The dedupe record and the business change must commit **atomically**.
- External calls need the provider's idempotency key, because your database transaction can't cover someone else's API.
- They'd write a test that delivers the same message twice and asserts one effect.

**Red flags:**
- `Guid.NewGuid()` as the message ID.
- "We turned on Service Bus duplicate detection, so we're covered."

**Follow-up:** "Service Bus has duplicate detection. Why do I still need an idempotent consumer?"
**Answer:** Duplicate detection drops repeat **sends** of the same `MessageId` within its time window. It does nothing about one message being **redelivered** to a consumer after a lock expiry, an abandon or a crash before completion. Those are the most common duplicates, so consumer idempotency is still required.

**Follow-up:** "How long do you keep processed IDs?"
**Answer:** Longer than any duplicate can arrive. That's the redelivery window, plus however long you'd wait before replaying the DLQ, plus your stream retention if anyone can rewind (seven days of Kafka retention means at least seven days of IDs). Purge old rows with a scheduled job, or partition the table by date and drop old partitions.

**Follow-up:** "PayGate has no idempotency key support. Now what?"
**Answer:** Record the intent before calling: write a `PaymentAttempt` row with your own reference and status `Pending`. On a retry, find the pending attempt and ask PayGate for the status of that reference before charging again. Run a daily reconciliation job against PayGate's settlement report. And raise the lack of idempotency keys as a vendor risk, because it is one.

---

### Q9. What does "durable" mean for a queue or a message?

**Short answer:** It survives a broker restart because it was written to disk, not just held in memory. RabbitMQ needs two separate settings (a durable queue and a persistent message). Kafka is disk-first with durability through replication. Service Bus persists everything for you.

**Full answer:**

| Broker | What makes it durable | The common mistake |
|---|---|---|
| **RabbitMQ** | `durable: true` on the queue **and** `Persistent = true` on the message; quorum queues replicate across nodes | Setting only one of the two |
| **Kafka** | Written to the log on disk; replicated to other brokers | Believing disk alone is enough without `acks=all` and `min.insync.replicas` (part 2, Q23) |
| **Service Bus** | Always persisted; Premium adds availability zones | Assuming durable also means replicated to another region (it doesn't) |

On RabbitMQ 4.x, use **quorum queues** for anything important. They're replicated with the Raft protocol across several nodes, and the old classic mirrored queues were removed in 4.0.

```csharp
// RabbitMQ.Client v7 — shape only
await channel.QueueDeclareAsync("warehouse.picks", durable: true, exclusive: false,
    autoDelete: false,
    arguments: new Dictionary<string, object?> { ["x-queue-type"] = "quorum" });

var props = new BasicProperties { Persistent = true, MessageId = "pick-QC-20417" };
await channel.BasicPublishAsync("warehouse", "pick.eu.standard",
    mandatory: true, basicProperties: props, body: body);
```

**What great candidates add:**
- Durable is not the same as **delivered**: you need publisher confirms to know the broker actually has the message.
- Durable on one disk is not the same as **highly available**.

**Red flags:**
- Thinks "durable" means a message can never be lost.

**Follow-up:** "The queue is durable and the message persistent. Can you still lose it on publish?"
**Answer:** Yes, in two common ways. Without **publisher confirms**, the connection can drop before the broker has written the message, and your code never finds out. And if no binding matches the routing key, RabbitMQ silently drops the message unless you set `mandatory` (it's returned to you) or configure an alternate exchange (the repo's incident R5).

**Follow-up:** "Durable on a single node. What if that node's disk dies?"
**Answer:** Then durability didn't help, because there was one copy. You need replication: quorum queues across three or more nodes, Kafka with a replication factor of 3, or a managed service with zone redundancy such as Service Bus Premium.

---

### Q10. What is TTL on a message?

**Short answer:** Time to live: how long a message stays valid before it's thrown away or moved to the dead-letter queue. Service Bus and RabbitMQ support TTL per message and per queue. Kafka and Event Hubs only have topic-level **retention**, which is a different thing.

**Full answer:**

TTL is for work that's worse than useless when it's late: "your parcel arrives in 10 minutes", a flash-sale price that ended an hour ago, a payment authorisation that has already expired at the bank.

| Broker | How TTL works | Expired messages |
|---|---|---|
| **Service Bus** | `TimeToLive` per message; `DefaultMessageTimeToLive` per entity; the smaller wins | Deleted, or dead-lettered if `DeadLetteringOnMessageExpiration` is on |
| **RabbitMQ** | `x-message-ttl` per queue; `expiration` per message | Dead-lettered with reason `expired` if a dead-letter exchange is set |
| **Kafka / Event Hubs** | No per-message TTL. `retention` deletes whole segments by age, read or not | Gone |
| **Storage Queues** | Per-message TTL (default seven days) | Deleted |

```csharp
var msg = new ServiceBusMessage(body) { TimeToLive = TimeSpan.FromMinutes(2) };
```

> **Aha!** RabbitMQ's per-queue TTL plus a dead-letter exchange gives you a **delayed retry** with no plugins: park the failed message in a "wait 30 seconds" queue with no consumers, and when its TTL expires, it's dead-lettered back to the work queue. [Chapter 6](#messaging-rabbitmq) builds this.

**What great candidates add:**
- The difference between TTL (per message, about staleness) and retention (per topic, about storage).
- Expired messages disappear silently unless you dead-letter them on expiry.

**Red flags:**
- "Set a TTL on each Kafka message."

**Follow-up:** "Kafka retention is seven days and a consumer is down for eight. What happens?"
**Answer:** The oldest day is deleted before it's read: silent data loss. When the consumer comes back, its committed offset points at data that no longer exists, so `auto.offset.reset` decides: `earliest` jumps to the oldest record still available, `latest` skips everything. Alert on lag measured in **time** against your retention, long before this happens.

---

## Failure basics

### Q11. What is a dead-letter queue?

**Short answer:** A place messages go after they've failed too many times, expired, or been rejected as unprocessable, so they stop blocking the messages behind them and wait for a human. Service Bus has one built in for every queue and subscription; RabbitMQ uses a dead-letter exchange you configure; Kafka has none, so you create a DLQ topic yourself.

**Full answer:**

Think of a hospital: patients who can't be treated at the front desk go to a specialist ward rather than blocking the queue. But a ward with no doctors is just a room where people wait forever.

| Broker | How messages get there | What you learn about why |
|---|---|---|
| **Service Bus** | Max delivery count exceeded, TTL expired (if enabled), explicit `DeadLetterMessageAsync`, filter evaluation errors | `DeadLetterReason` and `DeadLetterErrorDescription` properties |
| **RabbitMQ** | Rejected or nacked without requeue, expired, queue length limit, quorum queue delivery limit | The `x-death` header: original queue, reason, count, time |
| **Kafka** | Only when your code writes to a DLQ topic | Whatever headers you add: original topic, partition, offset, error, attempt count |

The Service Bus DLQ is a sub-queue at `<queue>/$deadletterqueue` (or `<topic>/subscriptions/<name>/$deadletterqueue`). Dead-letter **permanent** failures immediately, with a reason a human can act on:

```csharp
// shape only
catch (OrderValidationException ex)
{
    await args.DeadLetterMessageAsync(args.Message,
        deadLetterReason: "OrderValidationFailed",
        deadLetterErrorDescription: ex.Message);
}
```

> **Production war story:** A QuickCart subscription's DLQ filled silently for **three weeks**. Every message in it was a customer whose loyalty points never arrived. Nobody was alerted, because DLQ depth wasn't monitored and the main queue looked healthy (the repo's incident A7). The fix was one alert rule and one named owner.

**What great candidates add:**
- A DLQ is a **process**, not a place: alert on depth greater than zero, a named owner, a triage runbook, and a safe replay tool.
- Clear, machine-readable reason codes make triage possible.

**Red flags:**
- "We check it sometimes."
- A job that automatically replays the whole DLQ back into the main queue in a loop.

**Follow-up:** "After a bad deploy, the DLQ has 40,000 messages. What do you do?"
**Answer:** Don't bulk-replay blindly. Group the messages by reason. Fix and deploy the cause first. Replay a small sample and check the results. Then replay in batches at a controlled rate, relying on idempotent consumers. Messages that are permanently invalid get archived with an explicit business decision about what happens to those customers. [Part 2, Q33](#messaging-interview-production) goes deeper.

**Follow-up:** "Why should DLQ depth greater than zero page someone?"
**Answer:** Because every message there is a business outcome that didn't happen: an order that didn't ship, a refund that wasn't issued. And the DLQ hides those failures from every other metric, so nothing else will tell you.

---

### Q12. What happens when a consumer is slower than the producer?

**Short answer:** Messages pile up. On Kafka and Event Hubs, lag grows until retention deletes data you never read. On RabbitMQ, memory grows until the broker **blocks every publisher in the cluster**. On Service Bus, the queue grows to its size limit, then sends are rejected.

**Full answer:**

A backlog during a spike is often the system **working as designed**: the queue is a shock absorber. The questions are whether it's draining, and whether it will drain before the business notices.

| Broker | As the backlog grows | The danger point |
|---|---|---|
| **Kafka / Event Hubs** | Lag grows; the broker doesn't care | Retention expires before you catch up: silent loss |
| **RabbitMQ** | Queue grows in memory, then pages to disk | Memory or disk alarm blocks **all** publishers cluster-wide |
| **Service Bus** | Queue grows | Entity size limit reached; sends fail with quota errors |

Ways to fix it:
1. **Scale consumers out**, up to the limit (partition count on Kafka, active sessions on Service Bus).
2. **Make the handler faster**: batch database writes, cut round trips.
3. **Apply backpressure** at the producer: slow down or shed low-value work.
4. **Bound the damage** on RabbitMQ with `x-max-length` and `x-overflow: reject-publish`, so one queue rejects publishes instead of blocking the whole cluster.

On Black Friday, QuickCart's Notifications queue fell 20 minutes behind, and that was fine: a receipt email 20 minutes late is acceptable. A Payments queue 20 minutes behind would not be.

**What great candidates add:**
- Judge a backlog by **time to drain** against the business promise, not the raw count.
- Scale on queue depth or lag, not CPU.

**Red flags:**
- "Just add more consumers" without asking what limits them.

**Follow-up:** "You add 20 more consumers and throughput doesn't move. Why?"
**Answer:**
- On Kafka, there are more consumers than partitions, so the extras sit idle.
- On Service Bus with sessions, only as many consumers as there are active sessions can work.
- The real bottleneck is downstream: the database connection pool, or PayGate's rate limit.
- One hot partition or one hot session is doing all the work.

**Follow-up:** "How do you decide whether a backlog is acceptable?"
**Answer:** Work out the time to drain: backlog divided by (consume rate minus produce rate). Compare it with the business promise for that flow, for example "receipts within 15 minutes". If the produce rate is higher than the consume rate, it will never drain: that's the alert.

---

## Kafka and RabbitMQ basics

### Q13. What is a partition in Kafka and Event Hubs?

**Short answer:** One ordered slice of a topic. A topic with 12 partitions is 12 independent append-only logs. Partitions give you **parallelism** (each partition goes to one consumer per group) and **ordering** (strict within a partition, none across partitions). Messages with the same key always go to the same partition.

**Full answer:**

Think of supermarket checkout lanes. Each lane serves its customers strictly in order. More lanes means more throughput. And if your loyalty card (the key) always sends you to the same lane, your shopping trips are always served in order.

Here's the loyalty-card rule in action, with three of the lanes:

```mermaid
flowchart LR
  e1["OrderPlaced<br/>key QC-20417"] --> hp(["Partitioner<br/>hashes the key"])
  e2["PaymentCaptured<br/>key QC-20417"] --> hp
  e3["OrderPlaced<br/>another order's key"] --> hp
  hp -->|"same key, same lane"| p1["Partition 1<br/>QC-20417 events in order"]
  hp -->|"other keys"| p0["Partition 0"]
  hp -->|"other keys"| p2["Partition 2"]
```

```csharp
// Confluent.Kafka — shape only
await producer.ProduceAsync("orders.v1", new Message<string, string>
{
    Key = order.OrderId,                       // QC-20417 → always the same partition
    Value = JsonSerializer.Serialize(order)
});
```

Sizing a partition count: target throughput divided by what one consumer can handle, plus headroom for growth. Don't overshoot either; every partition costs memory, file handles and recovery time on the brokers.

| | Kafka | Event Hubs |
|---|---|---|
| **Increase partitions later** | Yes, but it remaps keys | Depends on the tier (not on Standard; possible on Premium and Dedicated, check current docs) |
| **Decrease partitions** | Never | Never |
| **Ordering** | Per partition | Per partition |

**What great candidates add:**
- Increasing the partition count changes which partition a key maps to, so ordering breaks for in-flight keys during the change (the repo's incident K10).
- A skewed key (one huge customer) creates a hot partition (incident K4).

**Red flags:**
- "Kafka keeps the whole topic in order."
- "More partitions is always better."

**Follow-up:** "You must go from 12 to 24 partitions and you need per-order ordering. How?"
**Answer:** Either accept a short ordering window by pausing producers, waiting for lag to reach zero, then increasing the count; or create a new 24-partition topic and migrate consumers to it at a quiet moment. On Event Hubs Standard you can't change the count at all, so it's always a new hub.

**Follow-up:** "What happens to ordering if the key is null?"
**Answer:** Records spread across partitions (the default partitioner fills a batch for one partition, then moves to another), so there's no per-entity order. That's fine for clickstream events; it's wrong for anything keyed to an order or an account.

---

### Q14. What is the difference between a consumer group and a single consumer?

**Short answer:** A consumer group is a named team that shares the partitions: each partition goes to exactly one member. Two consumers in the **same** group split the work. Two consumers in **different** groups each get **every** message, with their own position. That's how Kafka and Event Hubs do fan-out.

**Full answer:**

Two book clubs reading the same book: each club has its own bookmark, and within a club the members split the chapters between them.

```mermaid
flowchart TB
  subgraph T["Topic orders.v1 with 4 partitions"]
    P0["P0"]
    P1["P1"]
    P2["P2"]
    P3["P3"]
  end
  subgraph G1["Group shipping: work is split"]
    S1["Shipping pod 1<br/>P0 and P1"]
    S2["Shipping pod 2<br/>P2 and P3"]
  end
  subgraph G2["Group analytics: gets everything"]
    A1["Analytics pod<br/>P0 to P3"]
  end
  T --> G1
  T --> G2
```

- More members than partitions? The extras sit idle.
- Adding a new group is cheap: it's another reader of the same log, not another copy of the data.
- On Event Hubs, consumer groups exist too (`$Default` is created for you). The recommendation is one active reader per partition per group; check the current limits for your tier.

**What great candidates add:**
- Each logical service gets its **own** group ID.
- Offsets are stored per group, so groups never interfere with each other.

**Red flags:**
- Thinks adding a consumer to the same group means every message is processed twice.

**Follow-up:** "Two different services accidentally share a group ID. What's the symptom?"
**Answer:** Each service sees only some of the messages, because the partitions are split between them. Shipping silently misses about half the orders, and nothing errors. The fix is one group per logical consumer service, named after it.

**Follow-up:** "How does a group know where to resume after a restart?"
**Answer:** Kafka stores committed offsets per group in its internal `__consumer_offsets` topic. The Event Hubs SDK stores checkpoints in a Blob Storage container you provide. If no offset exists, `auto.offset.reset` decides. Watch out: committed offsets for an idle group can expire (`offsets.retention.minutes`), and a group that comes back after a long holiday may restart from the beginning or the end of the topic (the repo's incident K5).

---

### Q15. What is consumer lag?

**Short answer:** How far behind a consumer is: the gap between the newest message and the last one it processed. In Kafka it's the log-end offset minus the committed offset, per partition. Read it as a **trend** and as **time to drain**, not as a single number.

**Full answer:**

Every broker has an equivalent:

| Broker | Lag signal |
|---|---|
| **Kafka** | Log-end offset minus committed offset, per partition |
| **Event Hubs** | Last enqueued sequence number minus your checkpoint, per partition |
| **Service Bus** | `ActiveMessages` and the age of the oldest message |
| **RabbitMQ** | `messages_ready` (and `messages_unacknowledged`) |

The number that matters in an incident:

```text
time to drain = lag ÷ (consume rate − produce rate)
```

| What you see | What it means |
|---|---|
| Lag of 50,000, falling | Healthy: catching up after a spike |
| Lag of 5,000, climbing steadily | **Incident**: consumers can't keep up |
| Lag high on one partition only | Hot key or a stuck message on that partition |
| Lag zero, but customers complain | Lag isn't measuring the part that's slow (see the follow-up) |

**What great candidates add:**
- Lag measured in **seconds** (age of the oldest unprocessed message) means more to the business than a count.
- Per-partition lag reveals skew that a total hides.

**Red flags:**
- "Alert when lag is over 10,000", with no reference to time or trend.

**Follow-up:** "Lag is zero, but customers say receipt emails are late. How?"
**Answer:** Lag only measures the broker hop. Perhaps the consumer commits offsets before finishing the work and hands messages to an internal thread pool that's backed up. Perhaps the delay is in the email provider's own queue. Or the messages are sitting in a retry topic or DLQ. Measure **end-to-end** latency with the event's original timestamp.

**Follow-up:** "Lag is high on one partition only. What do you check?"
**Answer:** Whether the offset on that partition is moving at all. If it's stuck, it's probably a poison record wedging the partition. If it's moving but slowly, it's a hot key: one very busy customer or SKU landing on one partition.

---

### Q16. What is a routing key in RabbitMQ?

**Short answer:** A label the publisher puts on a message. The exchange compares it with the binding patterns to decide which queues get a copy. The publisher never names a queue, which is what makes RabbitMQ such a flexible router.

**Full answer:**

| Exchange type | How it routes | NorthStar example |
|---|---|---|
| **Direct** | Exact match on the routing key | `pick.eu` goes only to queues bound with `pick.eu` |
| **Topic** | Pattern match: `*` is exactly one word, `#` is zero or more | `pick.eu.*` matches `pick.eu.priority` and `pick.eu.standard` |
| **Fanout** | Ignores the key; copies to every bound queue | Every warehouse dashboard gets every update |
| **Headers** | Matches on message header values | Route by `carrier = dhl` and `hazmat = true` |

```csharp
// RabbitMQ.Client v7 — shape only
await channel.ExchangeDeclareAsync("warehouse", ExchangeType.Topic, durable: true);
await channel.QueueBindAsync("eu-priority-picks", "warehouse", routingKey: "pick.eu.priority");
await channel.QueueBindAsync("all-eu-picks",      "warehouse", routingKey: "pick.eu.*");
await channel.QueueBindAsync("audit",             "warehouse", routingKey: "#");
```

A message published with `pick.eu.priority` lands in all three queues. Adding a new consumer for a slice of traffic is just a new binding, with no producer change and no redeploy.

**How the others do it:** Service Bus does broker-side filtering with **SQL or correlation filters** on subscriptions, matching application properties. Kafka has no routing at all: you use separate topics or filter in the consumer.

**What great candidates add:**
- The **default exchange** routes by queue name, which is why people think the routing key *is* the queue name.
- Unroutable messages are silently dropped unless you use `mandatory` or an alternate exchange.
- Routing is RabbitMQ's superpower and the hardest thing to migrate away from.

**Red flags:**
- Confuses routing keys with queue names in general.

**Follow-up:** "A message published with `pick.apac.priority` just disappears. Why?"
**Answer:** No binding matches it, and RabbitMQ drops unroutable messages silently by default. Publish with `mandatory: true` so it's returned to you, or configure an **alternate exchange** on `warehouse` that catches everything unmatched into an `unrouted` queue, with an alert on its depth.

**Follow-up:** "How would you do the same filtering on Service Bus?"
**Answer:** A topic with one subscription per consumer, each with a SQL filter on application properties, such as `region = 'eu' AND priority = 'high'`. Delete the `$Default` rule (which matches everything) when you add your own, otherwise the filter does nothing because rules are ORed (the repo's incident A2).

---

## Azure and tracing basics

### Q17. What is a correlation ID in an asynchronous flow?

**Short answer:** An identifier carried on every message and log line that belongs to one business flow, so you can stitch the story back together across services and across time. In .NET on Azure, use W3C trace context (`traceparent`) for tracing, plus a business correlation ID such as the order number.

**Full answer:**

Ishita's order passes through Checkout, Payments, Inventory, Shipping and Notifications, with queues between each step and minutes or hours between hops. Without a shared ID, five services' logs are five islands.

Four IDs get confused all the time:

| ID | What it identifies | Used for |
|---|---|---|
| **MessageId** | One specific message | Deduplication |
| **CorrelationId** | The whole business conversation (e.g. order `QC-20417`) | Finding everything about one order |
| **CausationId** | The message that caused this one | Rebuilding the chain of cause and effect |
| **Trace ID** (W3C `traceparent`) | One distributed trace | Application Insights end-to-end views |

Here's how they travel through one order. Each message gets its own id, points back at its cause, and shares the conversation's correlation ID:

```mermaid
sequenceDiagram
  participant CH as Checkout
  participant PA as Payments
  participant SH as Shipping
  CH->>PA: PaymentRequested, id QC-20417:PaymentRequested
  PA->>SH: PaymentCaptured, id QC-20417:PaymentCaptured, caused by PaymentRequested
  SH->>SH: Publishes ShipmentRequested, id QC-20417:ShipmentRequested, caused by PaymentCaptured
  Note over CH,SH: Every message carries CorrelationId QC-20417 and a traceparent
```

```csharp
// shape only
var msg = new ServiceBusMessage(BinaryData.FromObjectAsJson(evt))
{
    MessageId     = $"{evt.OrderId}:ShipmentRequested",  // dedupe key
    CorrelationId = evt.OrderId,                         // the conversation
    Subject       = "ShipmentRequested"
};
msg.ApplicationProperties["causationId"] = incoming.MessageId;

using var scope = logger.BeginScope(new Dictionary<string, object>
{
    ["CorrelationId"] = evt.OrderId
});
```

Where it travels on each broker: Service Bus has a `CorrelationId` property, and the Azure SDK carries trace context in application properties when diagnostics are on. Kafka uses record **headers** (`traceparent`). RabbitMQ has `BasicProperties.CorrelationId` plus headers. Dapr puts `traceparent` in the CloudEvents envelope. [Services Chapter 4](#services-observability) shows the full tracing setup.

**What great candidates add:**
- The correlation ID must survive the outbox, retries and the DLQ.
- Never put personal data in IDs that end up in logs.

**Red flags:**
- Generates a new correlation ID at every hop.
- Uses the correlation ID for deduplication.

**Follow-up:** "Your outbox relay publishes the message an hour after the order was saved. Does the trace still connect?"
**Answer:** Only if you stored the `traceparent` and correlation ID in the outbox row at the moment the order was saved, and set them on the message when publishing. Otherwise the relay's own context starts a brand-new trace and the chain breaks exactly where you'd want to see the delay.

**Follow-up:** "Correlation ID or MessageId for deduplication?"
**Answer:** `MessageId`, one per message intent. The correlation ID is shared by every message in the flow, so deduplicating on it would throw away legitimate messages, such as the `ShipmentRequested` that follows `PaymentCaptured` for the same order.

---

### Q18. When do you choose a Service Bus queue, a Storage Queue, Event Hubs or Event Grid?

**Short answer:** **Service Bus** for business messaging: commands and workflows that need ordering, DLQs, transactions and scheduling. **Storage Queues** for cheap, simple, high-volume work items. **Event Hubs** for high-throughput streams you may want to replay. **Event Grid** for push-based reactions to events, such as "a blob was created".

**Full answer:**

| | Service Bus | Storage Queues | Event Hubs | Event Grid |
|---|---|---|---|---|
| **Model** | Queues and topics | Simple queue | Partitioned stream | Push-based event routing |
| **Delivery** | At-least-once, PeekLock | At-least-once, visibility timeout | Consumer reads and checkpoints | Push with retries |
| **Ordering** | FIFO with sessions | Not guaranteed | Per partition | Not guaranteed |
| **Replay** | No | No | Yes, within retention | No |
| **DLQ** | Built in | No (Functions moves failures to a `-poison` queue) | No | Dead-letter to a storage container, if configured |
| **Extras** | Sessions, transactions, duplicate detection, scheduling, filters | Huge backlogs at very low cost | Kafka endpoint, Capture to storage, schema registry | System topics for Azure resources, CloudEvents, filtering |
| **Protocol** | AMQP | HTTP | AMQP, Kafka | HTTP push (pull with namespace topics) |
| **Billed by** | Operations (Standard) or messaging units (Premium) | Storage and transactions | Throughput or processing units | Operations |

Message size limits differ a lot between these services and tiers; check the current numbers for your tier before designing around them.

At QuickCart:
- `PaymentRequested` → Service Bus **queue** (commands with retries, DLQ and duplicate detection).
- `OrderPlaced` → Service Bus **topic** (Notifications, Analytics and Loyalty subscribe).
- Clickstream → **Event Hubs** (millions of events, replayable for model retraining).
- "Product image uploaded" → **Event Grid** system topic → a Function that makes thumbnails.
- A side project generating marketing thumbnails in bulk → **Storage Queue**.

```mermaid
flowchart TB
  Q1{"Need replay, or tens of thousands<br/>of events per second?"}
  Q1 -->|"Yes"| EH["Event Hubs"]
  Q1 -->|"No"| Q2{"Reacting to Azure resource events,<br/>or pushing to webhooks?"}
  Q2 -->|"Yes"| EG["Event Grid"]
  Q2 -->|"No"| Q3{"Need ordering, transactions,<br/>DLQ, scheduling or topics?"}
  Q3 -->|"Yes"| SB["Service Bus"]
  Q3 -->|"No"| SQ["Storage Queues"]
```

**What great candidates add:**
- They combine: Event Grid can deliver into Service Bus; Event Hubs Capture archives a stream to storage.
- [Chapter 7](#messaging-choosing) walks through choosing for a whole platform.

**Red flags:**
- "Event Grid is a message queue."
- Putting payment commands on Event Hubs.

**Follow-up:** "Why not Event Hubs for payment commands?"
**Answer:** There's no per-message acknowledgement, delay or DLQ, so one failing payment blocks its whole partition. There are no sessions or transactions. And the strength of a stream, replay, becomes a danger: rewinding could re-trigger payments. Commands need queue semantics, which is Service Bus.

**Follow-up:** "When is a Storage Queue genuinely better than Service Bus?"
**Answer:** When the work is simple and independent, you don't need ordering, topics or transactions, and cost or backlog size matters most: thumbnail generation, bulk email jobs, simple Functions pipelines. It's also handy when clients can only speak HTTP.

**Follow-up:** "Event Grid can't reach your webhook for an hour. Are the events lost?"
**Answer:** Not immediately. Event Grid retries with exponential backoff, by default for up to a day (check the current retry policy). But when the policy runs out, events are dropped unless you've configured **dead-lettering** to a storage container. Configure it, and alert on it.

---

## Rapid-fire round

| # | Question | One-line answer |
|---|---|---|
| 1 | Default max delivery count on a Service Bus queue? | 10, and you can change it |
| 2 | Can you decrease a Kafka topic's partition count? | No, never |
| 3 | RabbitMQ's default prefetch? | Unlimited, so always set it |
| 4 | What deletes a Service Bus message in PeekLock mode? | Completing it (or TTL expiry) |
| 5 | What does `#` match in a topic exchange binding? | Zero or more words |
| 6 | Where does the Event Hubs SDK usually store checkpoints? | In an Azure Blob Storage container |
| 7 | The Service Bus DLQ path for a queue called `orders`? | `orders/$deadletterqueue` |
| 8 | Scope of ordering in Kafka? | Within one partition |
| 9 | Is acknowledging before the work at-least-once? | No, it's at-most-once |
| 10 | What makes a good idempotency key? | A deterministic ID from the business event, like `QC-20417:PaymentRequested` |

## Sources

- Microsoft Learn: Service Bus queues, topics and subscriptions; message transfers, locks and settlement; message sessions; duplicate detection; dead-letter queues; message expiration (time to live).
- Microsoft Learn: Storage queues and Service Bus queues compared; Event Hubs features and terminology; Event Grid delivery and retry; Event Grid dead-lettering.
- Apache Kafka documentation: producer and consumer configuration; consumer groups and offsets.
- RabbitMQ documentation: consumer acknowledgements and publisher confirms; exchanges and bindings; quorum queues; TTL; dead-letter exchanges.
- Martin Kleppmann, *Designing Data-Intensive Applications*, chapter 11 (stream processing).
- Gregor Hohpe and Bobby Woolf, *Enterprise Integration Patterns*.
- The original Messaging Systems interview questions this bank expands.

**Next:** [Part 2 · Intermediate and production (Q19–Q40)](#messaging-interview-production)
