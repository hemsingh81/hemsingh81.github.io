---
title: Interview bank · Foundational
track: Messaging
date: 2026-12-01
summary: Eighteen basic messaging interview questions (Q1–Q18) with short answers, full answers, follow-ups and red flags, explained through QuickCart on Azure Service Bus, Kafka, Event Hubs and RabbitMQ.
---

The parcel is still on the van, and you've already signed for it. Almost everybody does this once a week, without a thought. Messaging interviews ask exactly that: who has confirmed what, and when?

After these 18 questions, you can explain each basic idea in two lines, and you still have an answer when the follow-up comes.

## Learning objectives

After reading this page, you'll be able to:

- Explain what a broker does and when you don't need one
- Compare queues, topics and streams
- Explain acknowledgement, delivery guarantees and idempotency
- Explain partitions, consumer groups, lag and dead-letter queues

## In short

Almost every messaging interview starts with these questions, for graduate roles and for architect panels.

Each question has:

- a short answer of about two lines that you can say out loud;
- a full answer with QuickCart examples;
- extra points that impress an interviewer;
- red flags (answers that make you fail);
- likely follow-up questions, with answers.

When these feel easy, move to [part 2: intermediate and production](#messaging-interview-production). Then go to [part 3: principal and system design](#messaging-interview-principal).

## How to use this bank

Meera is QuickCart's CTO (head of technology). When she started hiring for the platform team, she wrote one sentence on the whiteboard in the interview room:

> *"I don't need people who know the answers. I need people who know when the answer is wrong."*

Interviews are scored in the same way. Almost everyone can explain what a queue is. Far fewer can say what happens to that queue when a consumer (the program that reads messages) stops halfway through a payment at 3 AM. These questions train the second skill.

**How to practise:**

1. Read only the question.
2. Answer it **out loud** in about 90 seconds. Speaking is different from thinking. You will hear what you do not know.
3. Then read the short answer and the full answer. Note what you missed.
4. Try the follow-ups without reading first. Follow-ups decide most interviews.

### How answers are scored

| Dimension | A weak answer | A strong answer |
|---|---|---|
| **Definition** | Fashionable words, or a sentence copied from a book | One plain sentence that a new team member would understand |
| **Mechanism** | "The broker handles it" | Names the real steps: ack (confirm) after the work, the lock, the offset |
| **Trade-offs** | "Kafka is better" | "Kafka gives you X, but it costs you Y. Here is when Y matters." |
| **Failure modes** | Not mentioned | What breaks, how you would notice, and what you would do |
| **Azure specifics** | General words only | Names the real setting: `PrefetchCount`, `MaxDeliveryCount`, `MessageId` |

### The answer framework

Use the same five steps for almost every question. They keep you calm.

```mermaid
flowchart TB
  A["1 · Define it<br/>one plain sentence"] --> B["2 · Mechanism<br/>what actually happens, step by step"]
  B --> C["3 · Trade-offs<br/>what you gain, what you pay"]
  C --> D["4 · Failure modes<br/>what breaks and how you'd notice"]
  D --> E["5 · Azure specifics<br/>the real service, setting or metric"]
```

> **Aha!** The five steps work even when you do not know much. For example: "I haven't run Event Grid in production, but this is how I expect a push-based system to fail..." This is better than a confident guess. Interviewers value honest reasoning much more than memorised facts.

### Where each part fits

| Part | Questions | Typical level |
|---|---|---|
| **1 · Foundational** (this page) | Q1–Q18 | Graduate, junior and mid-level engineers. A warm-up for everyone else. |
| **2 · Intermediate and production** | Q19–Q40 | Mid-level to senior engineers, and SREs (people who keep systems running) |
| **3 · Principal and system design** | Q41–Q58 | Staff engineers, principal engineers and solution architects |

If a junior candidate answers one of them in real depth, the interviewer will notice.

---

## Brokers and the shape of messaging

"A broker makes the shop faster," says the candidate.

"Geeta presses Buy, and the email provider needs 30 seconds," says Meera. "What's faster now?"

"Only Geeta's page. The email still needs its 30 seconds, and a little more."

"That's the better answer," says Meera. "You told me who stops waiting, and what stays slow."

### Q1. What is a message broker, and why use one instead of a direct API call?

> **The idea:** A broker sits between two programs and holds messages. So the sender doesn't have to wait for the receiver.

**Short answer:** A broker is a server between two programs that holds messages for them. The sender leaves the message and continues its work. The receiver takes it when it is ready.

Use a broker for decoupling (the two sides do not depend on each other), buffering, fan-out (one message to many receivers) and retry. Use a direct call when you need the answer now before you can continue.

**Full answer:**

In QuickCart's first year, checkout called Payments, Inventory and the email provider one after another. It waited for each one (this is called synchronous). One day at lunch time, the email provider became slow: 30 seconds for each call.

- Checkout threads (workers) waited for it.
- All the threads became busy.
- The whole site stopped working.

**A slow email server stopped sales.**

A synchronous call is like a phone call. Both people must be free at the same time. If the other person puts you on hold, you are stuck. A broker is like a post office. You give them the letter and continue your day.

| Reason | What it means | QuickCart example |
|---|---|---|
| **Decoupling in time** | The receiver does not need to be running when the sender sends | The confirmation email can go when the email service works again |
| **Buffering (load levelling)** | A sudden rush waits in the queue. It does not overload the receiver. | Black Friday orders wait in the queue. The warehouse handles them at its own speed. |
| **Fan-out** | One event, many separate consumers | `OrderPlaced` goes to Notifications, Analytics and Loyalty |
| **Retry and durability** | The broker keeps the message until the work succeeds | A failed shipment label is tried again. It is not lost. |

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

**When a direct call is right:** when the user is waiting for the answer. Examples are a price quote, a stock check on the product page, a sign-in decision, or a card approval result. A queue there only makes the user wait longer, and adds more parts.

**The honest cost:** a broker is one more system to run. It is one more thing that can fail, and one more step to debug. It also makes your screens "eventually consistent" (correct after a short delay), such as "Order received, we're confirming it...".

**What great candidates add:**
- The availability maths of a chain of calls. Take three synchronous services, each available 99.9% of the time. The chain is available only about 99.7% of the time, because all three must be up at once. A broker changes "must be up now" into "must be up later".
- A broker usually adds delay. It does not remove it. You gain safety and independence, not speed.
- Which QuickCart calls they would keep synchronous, and why.

**Red flags:**
- "Microservices should always talk through a broker."
- Cannot give even one case where a direct call is better.
- Believes a broker makes the system faster.

**Follow-up:** "Is payment authorisation synchronous or asynchronous?"
**Answer:** Usually the **authorisation** (the bank says yes or no) is synchronous. The customer is looking at the screen, waiting for "approved" or "declined". Everything after it is asynchronous (done later): capture (taking the money), receipts, ledger (accounts) entries, fraud review and loyalty points. Some shops accept the order first and authorise later, and show "confirming your payment". That survives failures better. But fewer customers complete the purchase, and you need a "payment failed later" process. So the business must decide this. It is not a technical default.

**Follow-up:** "Doesn't the broker become a single point of failure?"
**Answer:** Your system does depend on it. So choose a broker that is more available than your own services. Examples are Service Bus Premium with availability zones (separate data centres), or a Kafka cluster with copies. Then make producers (senders) survive when the broker is down. With the [transactional outbox](#messaging-outbox), checkout saves orders in its own database while the broker is down. A relay (a small forwarder) sends them when the broker is back. So a broker failure **delays** work. It does not lose it.

---

### Q2. What is the difference between a queue, a topic and an event stream?

> **The idea:** The difference is who gets each message and whether it can be read again. One worker, every subscriber, or a kept log.

**Short answer:** A **queue** gives each message to exactly one worker (it shares out the work). A **topic** gives every subscriber its own copy (it informs them). A **stream** is a log where new records are only added at the end. Consumers read it from their own position and can read it again later (replay).

**Full answer:**

Think of three things in a supermarket:
- A **queue** is the ticket machine at the food counter. Exactly one assistant serves each ticket. After that, the ticket is gone.
- A **topic** is the shop's newsletter. Every subscriber gets their own copy.
- A **stream** is the shop's security camera recording. Anyone can go back and watch from any point, until the recording is deleted.

| | Queue | Topic (pub/sub) | Stream (log) |
|---|---|---|---|
| **Who gets each message** | One of the consumers that compete for it | Every subscription gets a copy | Every consumer group reads all of it |
| **After processing** | Deleted | Deleted from that subscription | Kept until retention (the storage time) ends |
| **Replay** | No | No | **Yes**, by moving the offset (reading position) |
| **Ordering** | Mostly first in, first out. Strict with sessions. | Per subscription. Strict with sessions. | Strict inside one partition (slice of the topic) |
| **Azure / other examples** | Service Bus queue, Storage Queue, RabbitMQ queue | Service Bus topic, RabbitMQ fanout/topic exchange, Event Grid topic | Event Hubs, Kafka, RabbitMQ streams |

At QuickCart:
- "Ship order QC-20417" is a **command** (an instruction) with one owner. So it goes on a **queue**.
- "Order QC-20417 was placed" is an **event** (a fact) that several services care about. So it goes on a **topic**.
- Every click on the website goes into a **stream**. Analytics and Recommendations want to process old data again when their models change.

Follow one arrow in each box, and ask: is the message still there afterwards?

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

> **Watch out!** The word "topic" means three different things. A **Service Bus topic** sends a copy to each separate subscription. A **Kafka topic** is a log split into partitions, and fan-out comes from consumer groups. A **RabbitMQ topic exchange** is a router that copies messages into queues. Say which one you mean.

**What great candidates add:**
- The question that decides it: "Will anyone ever need to read this again?" If yes, use a stream.
- Commands usually go on queues. Events go on topics or streams.
- On a stream, adding a new consumer costs almost nothing. On a topic, every subscription stores another copy.

**Red flags:**
- "A Kafka topic is just a queue."
- Does not know that completing a Service Bus message deletes it.

**Follow-up:** "Can I get replay on Service Bus?"
**Answer:** Not as a built-in feature. Completed messages are deleted, and no setting changes that. The DLQ (dead-letter queue, where failed messages go) and deferred (set aside) messages are not replay. If you may ever need history, also send the events to a stream: Event Hubs with Capture into storage, or your own event table. QuickCart fell into this trap in [Chapter 5](#messaging-kafka). The recommendations model needed seven days of events, but the queue had already deleted them.

**Follow-up:** "Can Kafka act as a work queue?"
**Answer:** Partly. Inside one consumer group, the partitions share the work between consumers. But there are limits:
- You cannot have more working consumers than partitions.
- There is no confirmation for each single message, no delay and no DLQ.
- One slow or failing record blocks everything behind it in its partition.

Kafka's newer share groups ("queues for Kafka", KIP-932) add confirmation for each record, like a queue. Check how mature they are in your Kafka version and client before you use them in production.

---

### Q3. When would you NOT use a message broker?

> **The idea:** A broker is one more thing to run and own. It's only worth it when something simpler can't do the job.

**Short answer:** Do not use one:
- when the caller needs the answer at once;
- when there is little traffic and only one consumer (a database table is simpler and supports transactions);
- when the job is really a scheduled batch;
- when both sides run in the same process;
- when nobody will own the broker.

**Full answer:**

A broker is worth it when you need decoupling, fan-out or buffering that a simpler tool cannot handle. Below that level, it is just a second system to update, monitor and debug.

| Situation | Better choice |
|---|---|
| The user is waiting for the result | A synchronous call with a timeout (a maximum wait) |
| A few hundred jobs a second, one consumer | A jobs table in your own database |
| "Run the sales report at 2 AM" | A scheduler: a Functions timer trigger or a Container Apps job |
| Two parts that are always deployed together in one process | An in-memory channel (`System.Threading.Channels`) |
| Nobody on the team will run it day to day | Do not add it yet |

**The database-table queue.** It shares a transaction with your business data. So there is no [dual-write problem](#messaging-outbox) (two separate writes where one can fail). On Azure SQL, workers can take rows safely with locking hints, so two workers never take the same job:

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

QuickCart ran its nightly sales summary like this in year 1. It was the right choice.

**What great candidates add:**
- "We might need to scale later" is not a reason to add a broker now.
- The outbox table *is* a database queue. When it is no longer enough, a relay sends its rows to a broker. So you can move step by step.
- They can say when the table stops working (see the follow-up).

**Red flags:**
- A fixed belief in either direction: "never use a database as a queue" or "we read a table again and again for 50,000 messages a second".

**Follow-up:** "When does the database table stop working?"
**Answer:** It stops working when:
- checking the table again and again (polling) slows your normal database work;
- several teams need their own copy (fan-out);
- there are thousands of messages a second, and the index pages for waiting rows become very busy;
- other teams' consumers would need access to your database, which breaks service ownership.

Then keep the table as an outbox, and let a relay send to a real broker.

**Follow-up:** "Why not just have a scheduled job call the other service's API every minute?"
**Answer:** At small scale, that can be fine. The costs are delay (up to one minute), useless calls when there is nothing to do, and retry logic that you must write yourself. If the receiver must still get the data when the sender is down, or more than one receiver needs it, you are building a bad broker yourself.

---

### Q4. What is the difference between push and pull delivery?

> **The idea:** The question is who starts the transfer. Either the broker sends messages, or the consumer asks for them.

**Short answer:** With **push**, the broker sends messages to the consumer as they arrive. Examples are RabbitMQ and Event Grid webhooks. The Service Bus processor also looks like this to your code. With **pull**, the consumer asks when it is ready (Kafka, Event Hubs, Storage Queues).

Push needs flow control (a limit on how much is sent). Pull needs rules to check that the consumer is still alive.

**Full answer:**

Push is like a waiter bringing plates to your table. It is fast. But if plates come faster than you can eat, the table overflows. Pull is like a buffet. You take only what you can eat. But if you stop going, nobody notices for some time.

| | Push | Pull |
|---|---|---|
| **Latency** (delay) | Lowest | A little higher (you wait until the next check) |
| **Backpressure** (slowing the flow) | The broker must limit what it sends: **prefetch** (messages sent in advance) | Automatic: a busy consumer just does not ask |
| **Detecting a dead consumer** | The connection drops or the lock expires | The consumer must ask again within a time limit (`max.poll.interval.ms` in Kafka) |
| **Examples** | RabbitMQ consumers, Event Grid push to webhooks | Kafka, Event Hubs, Storage Queues |

The Service Bus SDK is between the two. Inside, it uses AMQP links with credit (it asks and waits, called a long poll). The `ServiceBusProcessor` calls your handler (your processing code) as messages arrive. So it feels like push.

**What great candidates add:**
- The settings that follow from each model: prefetch for push; poll interval and batch size for pull.
- The effect on the bill for Service Bus Standard, where every receive call counts as an operation.

**Red flags:**
- Believes Kafka pushes messages to consumers.

**Follow-up:** "Why did QuickCart's Service Bus Standard bill jump when the queues were nearly empty?"
**Answer:** On Standard, you pay for every receive call, even when it returns nothing. Dozens of idle receivers may ask again and again in short loops. On an empty queue, this can create millions of operations a month (one of the repo's incidents, A5). Use the processor's long polling and fewer idle receivers. Or use Premium, where you pay for capacity and not for operations.

---

## Delivery and acknowledgement

"Acknowledge means: I've got the message," says the candidate.

"And if your program crashes one second later?" asks Meera. "Who sends Geeta's receipt?"

"Nobody. The broker has already deleted the message." The candidate thinks. "Then it has to mean: my work is done."

### Q5. Why do we need message acknowledgement?

> **The idea:** The broker can't know your work succeeded unless you tell it. An acknowledgement is that signal.

**Short answer:** The acknowledgement (ack) tells the broker that the work really happened. Until then, the broker keeps the message and assumes you may fail. Acknowledge **after** the work, never before.

**Full answer:**

In year 2, a QuickCart consumer acknowledged each order as soon as it arrived, and processed it after that. During a short network problem, the pods (running copies of the service) restarted in the middle of a batch.

The broker had already been told "done". So **1,100 orders disappeared**: no error, no retry, no DLQ entry. One line of code was in the wrong place.

Each broker has its own words for settlement (telling the broker the result):

| Broker | Success | Give it back | Give up on it |
|---|---|---|---|
| **Service Bus** | `CompleteMessageAsync` | `AbandonMessageAsync` (delivered again, delivery count +1) | `DeadLetterMessageAsync` with a reason; `DeferMessageAsync` to set it aside |
| **RabbitMQ** | `BasicAckAsync` | `BasicNackAsync(requeue: true)` | `BasicNackAsync(requeue: false)` → dead-letter exchange |
| **Kafka** | Commit (save) the offset | Do not commit; go back to the offset | Write to a DLQ topic, then commit |

This is the safe Service Bus pattern, where your code controls the settlement:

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

> **Aha!** A Kafka offset commit is **cumulative** (it covers everything before it). Committing offset 500 means "everything up to 500 in this partition is done". Say you process messages of one partition in parallel, and commit 500 while 498 is still running. If the program crashes, 498 is lost.

**What great candidates add:**
- Settle on **every** code path, including the error paths.
- RabbitMQ's `autoAck: true` is really at-most-once (a message may be lost).
- Kafka commits are cumulative.

**Red flags:**
- "The SDK acknowledges for us, so it's fine", without knowing when it does it.
- Using `autoAck: true` for orders.

**Follow-up:** "In the Service Bus processor, `AutoCompleteMessages = true` completes after the handler returns. So why not use it?"
**Answer:** It does acknowledge after the work, which is good. The problems are less obvious. Your handler may start work and not wait for it (fire-and-forget). Then the handler returns, the message is completed, and the background work fails with no error. You also lose the clear decision to dead-letter a business rejection with a reason. When you settle in your own code, every result is visible in code review.

**Follow-up:** "You process a Kafka partition's messages in parallel. How do you commit safely?"
**Answer:** For each partition, keep a list of finished offsets. Commit only the highest offset with **no gap** before it, plus one. A simpler and often better way is not to process one partition in parallel. Instead, split the work by key, and send each key to the same worker. Then each key stays in order, and different keys run at the same time.

---

### Q6. What does at-least-once delivery mean, and how is it different from at-most-once?

> **The idea:** The difference is when you confirm. Confirm before the work and you may lose a message; confirm after and you may repeat it.

**Short answer:** **At-least-once** means a message is never lost, but it may arrive more than once, because you acknowledge after the work. **At-most-once** means it never arrives twice, but it may be lost, because you acknowledge before the work. In practice all three brokers are at-least-once. So duplicates are normal. They are not a bug.

**Full answer:**

Geeta was charged twice for order QC-20417. Look for the one arrow that never arrives:

```mermaid
sequenceDiagram
  participant B as Broker
  participant C as Payments consumer
  participant P as PayGate
  B->>C: Deliver PaymentRequested QC-20417
  C->>P: Charge Geeta 249 EUR
  P-->>C: Approved
  C--xB: Complete lost in network blip
  B->>C: Redeliver PaymentRequested QC-20417
  C->>P: Charge Geeta 249 EUR again
```

| Semantics | Acknowledge when | If the consumer crashes in the middle | Good for |
|---|---|---|---|
| **At-most-once** | Before the work | Message is lost | Telemetry (measurement data), GPS signals, "user is typing" |
| **At-least-once** | After the work | Message is delivered again. The work may run twice. | Almost everything that matters |
| **"Exactly-once"** | (A combination, see [part 2, Q19](#messaging-interview-production)) | An idempotent consumer (safe to repeat) ignores duplicates | Payments, orders, account records |

You will repeat this formula all through this question bank:

> **Effectively-once = at-least-once delivery + an idempotent consumer.**

**What great candidates add:**
- Duplicates come from many places, not only from the broker (see the follow-up).
- They choose at-most-once on purpose for data where the next value replaces the last one.

**Red flags:**
- "Service Bus guarantees exactly-once delivery."
- "Duplicates mean the broker has a bug."

**Follow-up:** "Where would you deliberately choose at-most-once?"
**Answer:** Choose it for large amounts of data, where losing a message costs less than removing duplicates. Also, the next message must replace the last one. Examples are rider GPS signals every few seconds, metrics, and live "people viewing this product" counters. Kafka `acks=0` or Service Bus `ReceiveAndDelete` are fine there. Never use them for orders, payments or stock.

**Follow-up:** "Name ways a duplicate can happen even with a perfect broker."
**Answer:**
1. The acknowledgement is lost in the network.
2. The consumer crashes after the work but before it acknowledges.
3. A Service Bus lock expires because the handler was slow, so another worker gets the message.
4. A Kafka rebalance (partitions move between consumers) happens before the offset is committed.
5. The **producer** sends again after a timeout, although the first send succeeded.
6. Someone replays the DLQ, or moves a stream back.

---

### Q7. What is the difference between PeekLock and ReceiveAndDelete in Service Bus?

> **The idea:** One mode lends you the message until you say you're done. The other removes it as soon as you receive it.

**Short answer:** **PeekLock** locks the message for you. You process it, then you settle it (Complete, Abandon, DeadLetter or Defer). That is at-least-once. **ReceiveAndDelete** deletes the message as soon as you receive it. That is at-most-once. Use PeekLock for anything that matters.

**Full answer:**

PeekLock is like borrowing a library book with a return date. Nobody else can take it while you have it. If you do not return it (complete) or extend the loan in time, it goes back on the shelf for someone else.

ReceiveAndDelete is like taking a free newspaper. Once you hold it, it is yours. If you drop it in water, it is gone.

How PeekLock works:
1. The broker gives you the message and starts a **lock timer**. You set it per queue or subscription: one minute by default, five minutes at most.
2. While it is locked, no other consumer can receive it.
3. You settle it:

| Settlement | What happens |
|---|---|
| **Complete** | Deleted. Done. |
| **Abandon** | The lock is released. Delivered again at once. Delivery count +1. |
| **DeadLetter** | Moved to the DLQ with your reason and description |
| **Defer** | Set aside. You can get it later only by its sequence number. |

4. If the lock expires first, the message becomes available again, and the delivery count goes up. When it reaches `MaxDeliveryCount` (10 by default), the broker dead-letters it.

There are four ways out of "Locked" that you choose. If you choose none, the lock timer chooses for you:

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

> **Production war story:** NorthStar's old integration used `ReceiveAndDelete` with a large prefetch "for speed". Each time a pod restarted, it lost all the messages in its local memory, because the broker had already deleted them (the repo's incident A10). Nobody noticed for weeks, because no error ever appeared.

**What great candidates add:**
- Prefetched messages are locked as soon as they arrive in the client's memory. So the lock time is running before your code even sees them.
- What each settlement command does to the delivery count.

**Red flags:**
- "ReceiveAndDelete is faster, so we use it" for business messages.
- Does not know that an expired lock causes a new delivery.

**Follow-up:** "QuickCart's invoice PDFs sometimes take 8 minutes to generate. What happens?"
**Answer:** The lock (five minutes at most) expires unless you renew it. Another worker receives the same message and starts making the same invoice. Then a third worker does the same. This is the lock-expiry storm in [Chapter 4](#messaging-service-bus). Fix it in this order:
1. Set `MaxAutoLockRenewalDuration` on the processor to a realistic worst case (say 15 minutes).
2. Keep `PrefetchCount = 0`.
3. Better still, move long work out of the handler. You can split it into steps, or use a claim check (store the large data and send only its address). Or you can give it to an orchestrator (a workflow manager) such as Durable Functions.

**Follow-up:** "What does Abandon do to the delivery count, and why does it matter?"
**Answer:** It adds 1 to the count and makes the message available **at once**, with no delay. A handler that abandons on every failure can use all 10 attempts in a few seconds. Then it dead-letters a message that only needed the database to come back in 30 seconds. For a later retry, schedule a new copy with `ScheduleMessageAsync` and complete the original.

---

### Q8. What is idempotency, and why does it matter in messaging?

> **The idea:** Messages can arrive twice. So doing the work twice must give the same result as doing it once.

**Short answer:** An operation is idempotent if doing it twice has the same effect as doing it once. Every broker delivers at-least-once, so duplicates will happen. Without idempotent consumers, customers are charged twice and stock is reserved twice.

**Full answer:**

There are two ways to get it:

1. **Operations that are naturally idempotent.** `SET status = 'Shipped'` is safe to repeat. `balance = balance - 50` is not.
2. **A deduplication store** (a list of handled IDs). Every message has a **deterministic** ID (the same input always gives the same ID). The consumer saves handled IDs with a unique constraint (the database refuses a second copy), **in the same database transaction as the business change**, and skips repeats.

The deterministic ID is the most important part. `QC-20417:PaymentRequested` is the same on every retry. `Guid.NewGuid()` is different on every retry, so the whole method fails.

The steps in plain English:
1. Read the message ID.
2. Start a database transaction.
3. Insert the ID into `ProcessedMessages`. If it is already there, roll back, settle the message, and stop.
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

Idempotency has layers. Each layer stops different duplicates:

| Layer | Stops | Does not stop |
|---|---|---|
| **Broker duplicate detection** (Service Bus `MessageId`; Kafka idempotent producer) | The **producer** sending the same message twice | One message delivered again to consumers |
| **Consumer dedupe store** (list of handled IDs) | Redelivery, replay, sending DLQ messages again | Effects outside your database |
| **Downstream idempotency key** (for example PayGate's key header) | Duplicate calls to an outside service | Nothing, if the provider does not support it |

**What great candidates add:**
- The dedupe record and the business change must be committed **together** (both or neither).
- Outside calls need the provider's idempotency key, because your database transaction cannot cover another company's API.
- They would write a test that delivers the same message twice and checks there is only one effect.

**Red flags:**
- `Guid.NewGuid()` as the message ID.
- "We turned on Service Bus duplicate detection, so we're covered."

**Follow-up:** "Service Bus has duplicate detection. Why do I still need an idempotent consumer?"
**Answer:** Duplicate detection drops repeat **sends** of the same `MessageId` inside its time window. It does nothing when one message is **delivered again** to a consumer after a lock expiry, an abandon, or a crash before completion. Those are the most common duplicates. So the consumer must still be idempotent.

**Follow-up:** "How long do you keep processed IDs?"
**Answer:** Longer than any duplicate can take to arrive. Add:
- the redelivery window;
- the time you might wait before you replay the DLQ;
- your stream retention, if anyone can move back (seven days of Kafka retention means at least seven days of IDs).

Delete old rows with a scheduled job, or split the table by date and drop old parts.

**Follow-up:** "PayGate has no idempotency key support. Now what?"
**Answer:**
1. Before calling, record what you plan to do: write a `PaymentAttempt` row with your own reference and status `Pending`.
2. On a retry, find the pending attempt. Ask PayGate for the status of that reference before you charge again.
3. Every day, run a job that compares your records with PayGate's settlement report.
4. Report the missing idempotency keys as a supplier risk, because it is one.

---

### Q9. What does "durable" mean for a queue or a message?

> **The idea:** A broker can restart at any time. Durable means the message was saved, not only held in memory.

**Short answer:** It survives a broker restart, because it was written to disk and not only kept in memory. RabbitMQ needs two separate settings (a durable queue and a persistent message). Kafka writes to disk first and gets durability from copies (replication). Service Bus saves everything for you.

**Full answer:**

| Broker | What makes it durable | The common mistake |
|---|---|---|
| **RabbitMQ** | `durable: true` on the queue **and** `Persistent = true` on the message; quorum queues keep copies on several servers | Setting only one of the two |
| **Kafka** | Written to the log on disk; copied to other brokers | Believing the disk is enough without `acks=all` and `min.insync.replicas` (part 2, Q23) |
| **Service Bus** | Always saved; Premium adds availability zones | Thinking durable also means copied to another region (it is not) |

On RabbitMQ 4.x, use **quorum queues** for anything important. They keep copies on several servers using the Raft protocol (a way for servers to agree). The old classic mirrored queues were removed in 4.0.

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
- Durable does not mean **delivered**. You need publisher confirms (the broker replies "I have it") to know the broker really has the message.
- Durable on one disk does not mean **highly available**. For example, when that one server is down for an hour, every message is safe, and nobody can read any of them.

**Red flags:**
- Thinks "durable" means a message can never be lost.

**Follow-up:** "The queue is durable and the message persistent. Can you still lose it on publish?"
**Answer:** Yes, in two common ways. First, without **publisher confirms**, the connection can drop before the broker writes the message. Your code never knows. Second, no binding (routing rule) may match the routing key. Then RabbitMQ drops the message with no error. To stop that, set `mandatory` (the message comes back to you) or set up an alternate exchange (the repo's incident R5).

**Follow-up:** "Durable on a single node. What if that node's disk dies?"
**Answer:** Then durability did not help, because there was only one copy. You need replication. Use quorum queues on three or more servers, or Kafka with a replication factor of 3. Or use a managed service with zone redundancy, such as Service Bus Premium.

---

### Q10. What is TTL on a message?

> **The idea:** Some messages are useless if they arrive late. TTL says how long a message stays valid.

**Short answer:** Time to live: how long a message stays valid before it is thrown away or moved to the dead-letter queue. Service Bus and RabbitMQ support TTL per message and per queue. Kafka and Event Hubs only have **retention** (storage time) for a whole topic, which is a different thing.

**Full answer:**

TTL is for work that is worse than useless when it is late. Examples: "your parcel arrives in 10 minutes", a flash-sale price that ended an hour ago, or a payment authorisation that the bank has already expired.

| Broker | How TTL works | Expired messages |
|---|---|---|
| **Service Bus** | `TimeToLive` per message; `DefaultMessageTimeToLive` per queue or topic; the smaller one wins | Deleted, or dead-lettered if `DeadLetteringOnMessageExpiration` is on |
| **RabbitMQ** | `x-message-ttl` per queue; `expiration` per message | Dead-lettered with reason `expired` if a dead-letter exchange is set |
| **Kafka / Event Hubs** | No TTL per message. `retention` deletes whole segments (file parts) by age, read or not | Gone |
| **Storage Queues** | TTL per message (default seven days) | Deleted |

```csharp
var msg = new ServiceBusMessage(body) { TimeToLive = TimeSpan.FromMinutes(2) };
```

> **Aha!** A TTL on a RabbitMQ queue plus a dead-letter exchange gives you a **delayed retry** with no plugins. Put the failed message in a "wait 30 seconds" queue with no consumers. When its TTL ends, it is dead-lettered back to the work queue. [Chapter 6](#messaging-rabbitmq) builds this.

**What great candidates add:**
- TTL is per message and is about old data. Retention is per topic and is about storage. For example, a flash-sale price may be worthless after one hour, while the click events stay for seven days.
- Expired messages disappear with no warning, unless you dead-letter them when they expire.

**Red flags:**
- "Set a TTL on each Kafka message."

**Follow-up:** "Kafka retention is seven days and a consumer is down for eight. What happens?"
**Answer:** The oldest day is deleted before anyone reads it. This is data loss with no error. When the consumer comes back, its committed offset points to data that no longer exists. So `auto.offset.reset` decides what happens. `earliest` moves to the oldest record that is still there. `latest` skips everything. Measure lag (how far behind the consumer is) in **time**, compare it with your retention, and alert long before this happens.

---

## Failure basics

Two candidates get the same question on the same afternoon: where do failed messages go?

"To the dead-letter queue," says the first one. That's correct, and it's thin.

"To the dead-letter queue," says the second one, "and then somebody's phone has to ring. Who's the owner here?"

Meera has to look it up.

### Q11. What is a dead-letter queue?

> **The idea:** Some messages can't be processed. They need a separate place, so they stop blocking the others.

**Short answer:** A place for messages that failed too many times, expired, or were rejected because they cannot be processed. Then they stop blocking the messages behind them and wait for a person. Service Bus has one built in for every queue and subscription.

RabbitMQ uses a dead-letter exchange that you set up. Kafka has none, so you create a DLQ topic yourself.

**Full answer:**

Think of a hospital. Patients who cannot be treated at the front desk go to a special room, so they do not block the line. But a special room with no doctors is just a room where people wait for ever.

| Broker | How messages get there | What you learn about the reason |
|---|---|---|
| **Service Bus** | Too many delivery attempts, TTL expired (if enabled), a direct `DeadLetterMessageAsync`, errors in filter rules | `DeadLetterReason` and `DeadLetterErrorDescription` properties |
| **RabbitMQ** | Rejected or nacked without requeue, expired, queue length limit, quorum queue delivery limit | The `x-death` header: original queue, reason, count, time |
| **Kafka** | Only when your code writes to a DLQ topic | The headers that you add: original topic, partition, offset, error, number of attempts |

The Service Bus DLQ is a sub-queue at `<queue>/$deadletterqueue` (or `<topic>/subscriptions/<name>/$deadletterqueue`). Dead-letter **permanent** failures at once, with a reason that a person can act on:

```csharp
// shape only
catch (OrderValidationException ex)
{
    await args.DeadLetterMessageAsync(args.Message,
        deadLetterReason: "OrderValidationFailed",
        deadLetterErrorDescription: ex.Message);
}
```

> **Production war story:** The DLQ of one QuickCart subscription filled for **three weeks** and nobody knew. Every message in it was a customer whose loyalty points never arrived. There was no alert, because nobody watched the number of DLQ messages, and the main queue looked healthy (the repo's incident A7). The fix was one alert rule and one named owner.

**What great candidates add:**
- A DLQ needs a **process**, not only a place. You need an alert when the count is above zero, and a named owner. You need a triage runbook (written steps for sorting the messages) and a safe replay tool.
- Clear reason codes that software can read make sorting possible. For example, all messages with `OrderValidationFailed` go to one person, and the timeouts go to another.

**Red flags:**
- "We check it sometimes."
- A job that automatically sends the whole DLQ back to the main queue, again and again.

**Follow-up:** "After a bad deploy, the DLQ has 40,000 messages. What do you do?"
**Answer:** Do not replay everything without looking.
1. Group the messages by reason.
2. Fix the cause and deploy the fix first.
3. Replay a small sample and check the results.
4. Replay the rest in batches at a controlled speed. Your idempotent consumers protect you from duplicates.
5. Archive messages that can never be valid. The business must decide what happens to those customers.

[Part 2, Q33](#messaging-interview-production) explains more.

**Follow-up:** "Why should DLQ depth greater than zero page someone?"
**Answer:** Each message there is a business result that did not happen. An order did not ship, or a refund was not paid. The DLQ also hides these failures from all your other measurements. So nothing else will tell you.

---

### Q12. What happens when a consumer is slower than the producer?

> **The idea:** The extra messages have to wait somewhere. Each broker fails in its own way when that space fills up.

**Short answer:** Messages pile up. On Kafka and Event Hubs, lag grows until retention deletes data you never read. On RabbitMQ, memory use grows until the broker **blocks every publisher in the cluster**. On Service Bus, the queue grows to its size limit, and then sends are rejected.

**Full answer:**

A backlog (waiting messages) during a rush often means the system is **working as designed**. The queue absorbs the rush. The questions are: is it getting smaller, and will it be empty before the business notices?

| Broker | As the backlog grows | The danger point |
|---|---|---|
| **Kafka / Event Hubs** | Lag grows; the broker does not care | Retention ends before you catch up: loss with no error |
| **RabbitMQ** | The queue grows in memory, then moves to disk | A memory or disk alarm blocks **all** publishers in the cluster |
| **Service Bus** | The queue grows | The size limit of the queue or topic is reached; sends fail with quota errors |

Ways to fix it:
1. **Add more consumers**, up to the limit (partition count on Kafka, active sessions on Service Bus).
2. **Make the handler faster**: write to the database in batches, and make fewer network calls.
3. **Apply backpressure** at the producer: send more slowly, or drop low-value work.
4. **Limit the damage** on RabbitMQ with `x-max-length` and `x-overflow: reject-publish`. Then one full queue rejects new messages, and the whole cluster is not blocked.

On Black Friday, QuickCart's Notifications queue was 20 minutes behind. That was fine, because a receipt email that is 20 minutes late is acceptable. A Payments queue 20 minutes behind would not be.

**What great candidates add:**
- They judge a backlog by the **time to empty it** compared with the business promise, not by the number of messages. For example, 9,000 receipts wait, 40 leave each second and 10 new ones arrive: empty in five minutes.
- They add consumers based on queue depth or lag, not CPU.

**Red flags:**
- "Just add more consumers", without asking what limits them.

**Follow-up:** "You add 20 more consumers and throughput doesn't move. Why?"
**Answer:**
- On Kafka, there are more consumers than partitions, so the extra ones do nothing.
- On Service Bus with sessions, only as many consumers as there are active sessions can work.
- The real limit is further along: the database connection pool, or PayGate's rate limit (maximum calls per second).
- One very busy partition or session is doing all the work.

**Follow-up:** "How do you decide whether a backlog is acceptable?"
**Answer:** Work out the time to empty it:
- time to drain = backlog ÷ (consume rate − produce rate).

Compare it with the business promise for that flow, for example "receipts within 15 minutes". If messages arrive faster than you process them, the backlog never empties. That is the alert.

---

## Kafka and RabbitMQ basics

"50,000 messages are waiting," says Meera. "Good or bad?"

"Bad," says the candidate. "That's a lot."

"Ten minutes ago, it was 80,000."

"Oh. Then it's good!" The candidate laughs. "I should've asked you that before I answered."

### Q13. What is a partition in Kafka and Event Hubs?

> **The idea:** A partition is one ordered part of a topic. More parts allow more parallel work, but order holds only inside each one.

**Short answer:** One ordered slice of a topic. A topic with 12 partitions is 12 separate logs that only grow at the end. Partitions give you **parallelism** (in each group, one consumer reads each partition) and **ordering** (strict inside a partition, none across partitions). Messages with the same key always go to the same partition.

**Full answer:**

Think of checkout lanes in a supermarket. Each lane serves its customers strictly in order. More lanes means more customers served. And if your loyalty card (the key) always sends you to the same lane, your visits are always served in order.

Here is the loyalty-card rule, with three lanes:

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

To choose a partition count, divide the throughput you want by what one consumer can handle. Then add some room for growth. Do not choose far too many. Every partition costs memory, open files and recovery time on the brokers.

| | Kafka | Event Hubs |
|---|---|---|
| **Increase partitions later** | Yes, but keys move to other partitions | Depends on the tier (not on Standard; possible on Premium and Dedicated, check current docs) |
| **Decrease partitions** | Never | Never |
| **Ordering** | Per partition | Per partition |

**What great candidates add:**
- When you increase the partition count, a key can move to a different partition. So ordering breaks for keys with messages still waiting during the change (the repo's incident K10).
- An uneven key (one very large customer) creates a hot (overloaded) partition (incident K4).

**Red flags:**
- "Kafka keeps the whole topic in order."
- "More partitions is always better."

**Follow-up:** "You must go from 12 to 24 partitions and you need per-order ordering. How?"
**Answer:** There are two ways. Accept a short pause: stop the producers, wait until lag is zero, then increase the count. Or create a new topic with 24 partitions and move consumers to it at a quiet time. On Event Hubs Standard you cannot change the count at all, so you always create a new hub.

**Follow-up:** "What happens to ordering if the key is null?"
**Answer:** Records spread across partitions (the default partitioner fills a batch for one partition, then moves to another). So there is no order for one order or account. That is fine for click events. It is wrong for anything that belongs to an order or an account.

---

### Q14. What is the difference between a consumer group and a single consumer?

> **The idea:** A group shares the work among its members. A different group gets its own full copy of the messages.

**Short answer:** A consumer group is a named team that shares the partitions: each partition goes to exactly one member. Two consumers in the **same** group split the work. Two consumers in **different** groups each get **every** message, and each keeps its own position. This is how Kafka and Event Hubs do fan-out.

**Full answer:**

Imagine two book clubs reading the same book. Each club has its own bookmark. Inside a club, the members share the chapters.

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

- More members than partitions? The extra members do nothing.
- Adding a new group is cheap. It is another reader of the same log, not another copy of the data.
- Event Hubs has consumer groups too (`$Default` is created for you). The advice is one active reader per partition in each group. Check the current limits for your tier.

**What great candidates add:**
- Each logical service gets its **own** group ID.
- Offsets are saved per group, so groups never affect each other.

**Red flags:**
- Thinks that adding a consumer to the same group means every message is processed twice.

**Follow-up:** "Two different services accidentally share a group ID. What's the symptom?"
**Answer:** Each service sees only some of the messages, because the partitions are split between them. Shipping misses about half the orders, and no error appears. The fix is one group for each consumer service, named after that service.

**Follow-up:** "How does a group know where to resume after a restart?"
**Answer:** Kafka saves the committed offsets of each group in its own topic, `__consumer_offsets`. The Event Hubs SDK saves checkpoints (the reading position) in a Blob Storage container that you provide. If no offset exists, `auto.offset.reset` decides. Be careful: saved offsets of an idle group can expire (`offsets.retention.minutes`). A group that comes back after a long break may start from the beginning or the end of the topic (the repo's incident K5).

---

### Q15. What is consumer lag?

> **The idea:** Lag is how far behind a consumer is. Whether it grows or shrinks matters more than one number.

**Short answer:** How far behind a consumer is: the gap between the newest message and the last one it processed. In Kafka it is the log-end offset minus the committed offset, for each partition. Look at the **trend** and the **time to drain** (to catch up), not at one number.

**Full answer:**

Every broker has another name for it:

| Broker | Lag signal |
|---|---|
| **Kafka** | Log-end offset minus committed offset, per partition |
| **Event Hubs** | Last sequence number written minus your checkpoint, per partition |
| **Service Bus** | `ActiveMessages` and the age of the oldest message |
| **RabbitMQ** | `messages_ready` (and `messages_unacknowledged`) |

This is the number that matters during an incident:

```text
time to drain = lag ÷ (consume rate − produce rate)
```

| What you see | What it means |
|---|---|
| Lag of 50,000, falling | Healthy: catching up after a rush |
| Lag of 5,000, rising steadily | **Incident**: consumers cannot keep up |
| Lag high on one partition only | Hot key or a stuck message on that partition |
| Lag zero, but customers complain | Lag does not measure the slow part (see the follow-up) |

**What great candidates add:**
- Lag measured in **seconds** (age of the oldest waiting message) means more to the business than a count.
- Lag per partition shows uneven load that a total hides.

**Red flags:**
- "Alert when lag is over 10,000", with nothing about time or trend.

**Follow-up:** "Lag is zero, but customers say receipt emails are late. How?"
**Answer:** Lag only measures the step through the broker. There are other possible causes:
- The consumer commits offsets before the work is finished, and passes messages to an internal thread pool that is behind.
- The delay is in the email provider's own queue.
- The messages are waiting in a retry topic or DLQ.

Measure **end-to-end** delay (from start to finish) using the event's original time.

**Follow-up:** "Lag is high on one partition only. What do you check?"
**Answer:** Check if the offset on that partition is moving at all. If it is stuck, there is probably a poison record (one that always fails) blocking the partition. If it is moving slowly, it is a hot key: one very busy customer or SKU (product code) on one partition.

---

### Q16. What is a routing key in RabbitMQ?

> **The idea:** The publisher only labels the message. The broker's rules decide which queues get it.

**Short answer:** A label that the publisher puts on a message. The exchange (the router) compares it with the binding patterns (routing rules) to decide which queues get a copy. The publisher never names a queue. This is why RabbitMQ is such a flexible router.

**Full answer:**

| Exchange type | How it routes | NorthStar example |
|---|---|---|
| **Direct** | Exact match on the routing key | `pick.eu` goes only to queues bound with `pick.eu` |
| **Topic** | Pattern match: `*` is exactly one word, `#` is zero or more | `pick.eu.*` matches `pick.eu.priority` and `pick.eu.standard` |
| **Fanout** | Ignores the key; copies to every bound queue | Every warehouse dashboard gets every update |
| **Headers** | Matches on the values of message headers | Route by `carrier = dhl` and `hazmat = true` |

```csharp
// RabbitMQ.Client v7 — shape only
await channel.ExchangeDeclareAsync("warehouse", ExchangeType.Topic, durable: true);
await channel.QueueBindAsync("eu-priority-picks", "warehouse", routingKey: "pick.eu.priority");
await channel.QueueBindAsync("all-eu-picks",      "warehouse", routingKey: "pick.eu.*");
await channel.QueueBindAsync("audit",             "warehouse", routingKey: "#");
```

A message published with `pick.eu.priority` arrives in all three queues. To add a new consumer for part of the traffic, you only add a new binding. The producer does not change and nothing is redeployed.

**How the others do it:** Service Bus filters inside the broker with **SQL or correlation filters** on subscriptions, which check application properties. Kafka has no routing at all: you use separate topics or filter in the consumer.

**What great candidates add:**
- The **default exchange** routes by queue name. This is why people think the routing key *is* the queue name.
- Messages that cannot be routed are dropped with no error, unless you use `mandatory` or an alternate exchange.
- Routing is RabbitMQ's greatest strength, and the hardest thing to move away from.

**Red flags:**
- Thinks routing keys and queue names are generally the same thing.

**Follow-up:** "A message published with `pick.apac.priority` just disappears. Why?"
**Answer:** No binding matches it, and by default RabbitMQ drops such messages with no error. Publish with `mandatory: true`, so it comes back to you. Or set up an **alternate exchange** on `warehouse` that sends all unmatched messages to an `unrouted` queue, with an alert on its size.

**Follow-up:** "How would you do the same filtering on Service Bus?"
**Answer:** Use a topic with one subscription for each consumer. Each has a SQL filter on application properties, such as `region = 'eu' AND priority = 'high'`. When you add your own rule, delete the `$Default` rule, which matches everything. If you keep it, your filter does nothing, because rules are joined with OR (the repo's incident A2).

---

## Azure and tracing basics

"I'd take Service Bus for everything," says the candidate. "It can do the most."

"I have a pile of product photos that need small versions," says Meera. "No order, no hurry, and it should be cheap."

"Then most of what I'd pay for stays unused. A Storage Queue is enough."

"Now you've chosen," says Meera. "Before, you had a favourite."

### Q17. What is a correlation ID in an asynchronous flow?

> **The idea:** One business action crosses many services. A shared ID lets you find all its parts again.

**Short answer:** An ID that is carried on every message and log line of one business process. With it you can join the story again across services and across time. In .NET on Azure, use W3C trace context (`traceparent`, a standard tracing ID) for tracing, plus a business correlation ID such as the order number.

**Full answer:**

Geeta's order passes through Checkout, Payments, Inventory, Shipping and Notifications. There are queues between the steps, and minutes or hours between them. Without a shared ID, the logs of the five services are not connected at all.

People often mix up four IDs:

| ID | What it identifies | Used for |
|---|---|---|
| **MessageId** | One specific message | Removing duplicates |
| **CorrelationId** | The whole business conversation (for example order `QC-20417`) | Finding everything about one order |
| **CausationId** | The message that caused this one | Rebuilding the chain of cause and effect |
| **Trace ID** (W3C `traceparent`) | One distributed trace (one path through many services) | Application Insights end-to-end views |

This is how they travel through one order. Each message gets its own ID, points back to its cause, and shares the conversation's correlation ID:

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

Where the ID travels on each broker:
- Service Bus has a `CorrelationId` property. The Azure SDK carries trace context in application properties when diagnostics are on.
- Kafka uses record **headers** (`traceparent`).
- RabbitMQ has `BasicProperties.CorrelationId` plus headers.
- Dapr puts `traceparent` in the CloudEvents envelope (the standard wrapper around an event).

[Services Chapter 4](#services-observability) shows the full tracing setup.

**What great candidates add:**
- The correlation ID must survive the outbox, retries and the DLQ. For example, a message that lay in the DLQ all weekend must still say `QC-20417` on Monday.
- Never put personal data in IDs that are written to logs.

**Red flags:**
- Creates a new correlation ID at every step.
- Uses the correlation ID to remove duplicates.

**Follow-up:** "Your outbox relay publishes the message an hour after the order was saved. Does the trace still connect?"
**Answer:** Only if you do two things. Save the `traceparent` and correlation ID in the outbox row when the order is saved. Then set them on the message when you publish. If not, the relay starts a new trace of its own. Then the chain breaks exactly where you want to see the delay.

**Follow-up:** "Correlation ID or MessageId for deduplication?"
**Answer:** `MessageId`, one for each thing you want to send. All messages in the process share the correlation ID. If you remove duplicates by it, you throw away real messages, such as the `ShipmentRequested` that follows `PaymentCaptured` for the same order.

---

### Q18. When do you choose a Service Bus queue, a Storage Queue, Event Hubs or Event Grid?

> **The idea:** Start from the kind of message and how it is read. Each Azure service fits a different shape.

**Short answer:**
- **Service Bus** for business messaging: commands and workflows that need ordering, DLQs, transactions and scheduling.
- **Storage Queues** for cheap, simple, large amounts of work items.
- **Event Hubs** for very busy streams that you may want to replay.
- **Event Grid** for push-based reactions to events, such as "a blob (file) was created".

**Full answer:**

| | Service Bus | Storage Queues | Event Hubs | Event Grid |
|---|---|---|---|---|
| **Model** | Queues and topics | Simple queue | Stream split into partitions | Push-based event routing |
| **Delivery** | At-least-once, PeekLock | At-least-once, visibility timeout (hidden for a time) | Consumer reads and saves checkpoints | Push with retries |
| **Ordering** | First in, first out with sessions | Not guaranteed | Per partition | Not guaranteed |
| **Replay** | No | No | Yes, within retention | No |
| **DLQ** | Built in | No (Functions moves failures to a `-poison` queue) | No | Dead-letter to a storage container, if set up |
| **Extras** | Sessions, transactions, duplicate detection, scheduling, filters | Very large backlogs at very low cost | Kafka endpoint, Capture to storage, schema registry | System topics for Azure resources, CloudEvents, filtering |
| **Protocol** | AMQP | HTTP | AMQP, Kafka | HTTP push (pull with namespace topics) |
| **Billed by** | Operations (Standard) or messaging units (Premium) | Storage and transactions | Throughput or processing units | Operations |

The maximum message size differs a lot between these services and tiers. Check the current numbers for your tier before you design around them.

At QuickCart:
- `PaymentRequested` → Service Bus **queue** (commands with retries, DLQ and duplicate detection).
- `OrderPlaced` → Service Bus **topic** (Notifications, Analytics and Loyalty subscribe).
- Click events → **Event Hubs** (millions of events, which can be replayed to train the model again).
- "Product image uploaded" → **Event Grid** system topic → a Function that makes thumbnails (small images).
- A side project that makes many marketing thumbnails → **Storage Queue**.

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
- They combine services: Event Grid can deliver into Service Bus; Event Hubs Capture saves a stream to storage.
- [Chapter 7](#messaging-choosing) shows how to choose for a whole platform.

**Red flags:**
- "Event Grid is a message queue."
- Putting payment commands on Event Hubs.

**Follow-up:** "Why not Event Hubs for payment commands?"
**Answer:** It has no confirmation for each message, no delay and no DLQ. So one failing payment blocks its whole partition. It has no sessions or transactions. And replay, the strength of a stream, becomes a danger: moving back could start payments again. Commands need a queue, which means Service Bus.

**Follow-up:** "When is a Storage Queue genuinely better than Service Bus?"
**Answer:** When the work is simple and each item is separate. You do not need ordering, topics or transactions, and cost or backlog size matters most. Examples are making thumbnails, bulk email jobs and simple Functions pipelines. It is also useful when clients can only use HTTP.

**Follow-up:** "Event Grid can't reach your webhook for an hour. Are the events lost?"
**Answer:** Not at once. Event Grid retries with growing waits (exponential backoff), by default for up to a day (check the current retry policy). But when the retries end, events are dropped unless you set up **dead-lettering** to a storage container. Set it up, and alert on it.

---

## Rapid-fire round

Cover the last column. "Can you make a Kafka topic smaller, with fewer partitions?" asks Meera. "No, never," says the candidate.

| # | Question | One-line answer |
|---|---|---|
| 1 | Default max delivery count on a Service Bus queue? | 10, and you can change it |
| 2 | Can you decrease a Kafka topic's partition count? | No, never |
| 3 | RabbitMQ's default prefetch? | No limit, so always set it |
| 4 | What deletes a Service Bus message in PeekLock mode? | Completing it (or TTL expiry) |
| 5 | What does `#` match in a topic exchange binding? | Zero or more words |
| 6 | Where does the Event Hubs SDK usually store checkpoints? | In an Azure Blob Storage container |
| 7 | The Service Bus DLQ path for a queue called `orders`? | `orders/$deadletterqueue` |
| 8 | Scope of ordering in Kafka? | Within one partition |
| 9 | Is acknowledging before the work at-least-once? | No, it is at-most-once |
| 10 | What makes a good idempotency key? | A deterministic ID from the business event, like `QC-20417:PaymentRequested` |

## Summary

- A broker lets the sender carry on without waiting.
- Queues share work, topics copy it, and streams keep it.
- Expect duplicates and make consumers idempotent.
- Give failed messages a dead-letter queue and watch lag.

## Next steps

- [Interview bank · Intermediate and production](#messaging-interview-production)
- [Chapter 1 · Why messaging](#messaging-why)
- [Chapter 2 · Delivery, ordering and idempotency](#messaging-delivery)

## Sources

- Microsoft Learn: Service Bus queues, topics and subscriptions; message transfers, locks and settlement; message sessions; duplicate detection; dead-letter queues; message expiration (time to live).
- Microsoft Learn: Storage queues and Service Bus queues compared; Event Hubs features and terminology; Event Grid delivery and retry; Event Grid dead-lettering.
- Apache Kafka documentation: producer and consumer configuration; consumer groups and offsets.
- RabbitMQ documentation: consumer acknowledgements and publisher confirms; exchanges and bindings; quorum queues; TTL; dead-letter exchanges.
- Martin Kleppmann, *Designing Data-Intensive Applications*, chapter 11 (stream processing).
- Gregor Hohpe and Bobby Woolf, *Enterprise Integration Patterns*.
- The original Messaging Systems interview questions that this bank expands.

**Next:** [Part 2 · Intermediate and production (Q19–Q40)](#messaging-interview-production)
