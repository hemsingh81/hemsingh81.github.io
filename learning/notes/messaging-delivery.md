---
title: Chapter 2 · Delivery, ordering and idempotency
track: Messaging
date: 2026-12-01
summary: The three ideas every messaging system rests on, at-least-once delivery, per-key ordering and idempotent consumers, taught through the day QuickCart lost 1,100 orders, charged Geeta twice and shipped a cancelled order.
---

"Where is my order?" On one Thursday morning, 340 customers write this email. Every order is in the database, and not one alarm has rung. After this page, you can build services that stay correct when a message gets lost, comes twice or arrives in the wrong order.

## Learning objectives

After reading this page, you'll be able to:

- Explain at-most-once, at-least-once and effectively-once delivery
- Choose a key that keeps the right messages in order
- Make a consumer safe against repeated messages
- Follow one request across services with correlation IDs

## In short

Every broker makes the same deal with you: **"I will not lose your message, but I might give it to you twice. I might also give it to you out of order."**

This chapter shows how to live with that. You will learn:

- the one decision behind all delivery guarantees (confirm before or after the work);
- why "exactly-once" is a trick question;
- how a partition key or a session gives you order, and what it costs;
- how idempotency and correlation IDs make repeats harmless and every message easy to follow.

> **Related tracks:** [Finance Domain: Ch 2 · Double-entry accounting and immutable ledger architecture](#fin-ledger). Also [Data Engineering: Ch 1 · ETL vs ELT, batch vs streaming and the medallion architecture](#de-elt-medallion).

These are the three main ideas. Everything in chapters 3 to 11 is built on them.

## Words you need

| Word | Simple meaning |
|---|---|
| Ack | The consumer tells the broker "I am done with this message" |
| At-most-once | A message arrives zero or one time. It can be lost |
| At-least-once | A message is never lost but can arrive more than once |
| Redelivery | The broker gives the same message again |
| Lock | The broker hides a message from others while one consumer works |
| Idempotent | Safe to repeat. Doing it twice gives the same result as once |
| Inbox | A table that records which messages you have already handled |
| Ordering | Handling messages in the sequence they were sent |
| Partition key | A value that sends related messages to the same lane |
| Session | A Service Bus group of messages handled in order by one consumer |
| Dead-letter queue (DLQ) | A separate queue for messages that keep failing |
| Correlation ID | An ID shared by all messages of one business action |
| Trace | A record of one request's path across services |

## The production crisis

**Year 2. QuickCart now handles 200,000 orders a day.** After the lunchtime failure in [Chapter 1](#messaging-why), Amit changed checkout to work asynchronously (without waiting). The API saves the order and puts an `OrderPlaced` message on an Azure Service Bus queue.

Worker services (background programs) pick it up, and since this year they also take the payment. So checkout answers in 180 milliseconds, not in half a second. Everyone celebrated. Meera bought cake.

Then came one Tuesday that taught QuickCart all three main ideas in one afternoon.

**12:41.** A network problem in one availability zone (a separate data centre) loses data packets for about 90 seconds. This happens between the worker pods (app copies) and Service Bus. Nothing goes fully down.

Connections are unsteady, a few health checks fail, and Kubernetes restarts some pods. On the dashboards it looks like a small glitch. Nobody gets an alert.

**12:43.** Everything looks normal again. Amit looks at the screen full of green ticks, says "Azure hiccup", and goes back to his sandwich. Nobody writes it down.

**Thursday, 09:15.** The support inbox has 340 emails, all asking "Where is my order?" The orders exist in the database with status `Confirmed`. They were never sent to the warehouse. Amit checks the fulfilment (order shipping) worker, written in a hurry in year 1, and finds this:

```csharp
// Year-1 fulfilment worker. "ReceiveAndDelete is faster," said the commit message.
var receiver = client.CreateReceiver("orders", new ServiceBusReceiverOptions
{
    ReceiveMode = ServiceBusReceiveMode.ReceiveAndDelete
});
var batch = await receiver.ReceiveMessagesAsync(maxMessages: 50);
foreach (var msg in batch)
    await _warehouse.SendPickListAsync(Deserialize(msg));   // pod killed here...
```

`ReceiveAndDelete` tells Service Bus to delete each message **the moment it hands it over**. The pods were restarted in the middle of a batch at 12:42. The messages they held were already gone from the broker.

There was no error, no retry and no dead-letter queue. **1,100 orders disappeared** without one log line about a failure.

**Thursday, 11:02.** Anjali, the payments lead, forwards an email from a customer called Geeta:

> "I ordered one laptop (QC-20417, €1,249). My bank shows two charges of €1,249 from QuickCart on Tuesday at 12:42. Please explain."

The payments worker used the safer `PeekLock` mode. It received Geeta's `OrderPlaced` and called PayGate to take €1,249. PayGate said yes.

Then it tried to tell Service Bus "done" (`CompleteMessageAsync`), and **that call was lost in the network glitch**. The lock expired (ran out). Service Bus reasonably assumed the worker had failed and gave the message to another worker. That worker charged Geeta again.

**Thursday, 14:30.** A third support ticket, from Raju. He placed order QC-20488 at 12:41:58 and cancelled it three seconds later, at 12:42:01. He still got the parcel, and was charged.

The cancellation and the order went to two different workers. The worker with `OrderPlaced` was briefly stuck because of the glitch. The worker with `OrderCancelled` was free.

**The cancel was handled first** ("order QC-20488? never heard of it, ignore"). Then the order was created and shipped.

**Thursday, 16:00. The emergency meeting.** Meera looks at three incident tickets on the screen.

"Three different bugs," says Amit.

"No," you say. "It is one rule of nature seen three ways. We lost messages because we said 'done' before doing the work. We charged twice because we said 'done' after the work, and the 'done' got lost. We shipped a cancelled order because we assumed messages arrive in the order they were sent. None of this is a Service Bus bug. Every broker behaves this way. We have to design for it."

Meera: "Then teach us the rules. All of them."

> **Aha!** Notice that nothing crashed and no alert fired. Lost messages, duplicates and wrong order are **silent** failures. They appear days later as customer emails and money records that do not match. That is why you design for them at the start, not debug them later.

## The core concept in plain English

One choice sits under every delivery promise: confirm before the work, or after it. **Idempotent** means doing something twice has the same effect as once.

> [!IMPORTANT]
> Expect duplicates. Business messages use at-least-once, so your consumer must be idempotent.

### The one decision underneath everything

Every consumer does two things with a message:

1. **The work** (charge the card, send the pick list, write the row).
2. **The acknowledgement**, or *ack*: it tells the broker "I am done, you can forget this message."

The broker keeps a message until it is acked. That is how it knows whether to give the message to someone else. So you make exactly **one** decision, and every delivery guarantee comes from it:

> **Do you ack before the work, or after it?**

**The everyday example:** a restaurant kitchen. An order ticket comes in. The chef can put the ticket on the "done" spike *before* cooking.

Then if the chef faints, nobody knows the dish was ordered. Or the chef can do it *after* the dish is served. Then if the chef faints after cooking but before spiking, the next chef sees the ticket and cooks it again.

There is no third choice. You pick which failure you prefer. A second plate of pasta is a small problem. A second €1,249 charge means a refund, a complaint and questions from a regulator. So choose by what a repeat would cost you.

**The same order, both ways.** Here is Geeta's QC-20417 at 12:42 with each choice, when the pod is stopped at the worst moment:

| Choice | The pod dies after... | What the broker does next | What Geeta sees |
|---|---|---|---|
| Ack **before** the work | The ack, before the payment | Nothing: the message is already deleted | No charge, no laptop, no email. A "where is my order?" ticket on Thursday |
| Ack **after** the work | The payment, before the ack | Delivers again when the lock expires | Two charges, unless the consumer is idempotent |

You can fix the second row's problem with a key. The first row leaves no sign that you could fix. That is why business messages always use the second row.

> **Boundary check** (where this rule stops being true): this decision covers only the step between the broker and **one** consumer. It says nothing about the producer's step (did the send really arrive?) or about the database write inside the work. Each step makes its own before-or-after choice. The guarantee from start to end is only as strong as the weakest step. For example, a perfect payments worker doesn't help if checkout never managed to send the message.

### At-most-once: ack first

```
1. Receive the message
2. Ack it immediately       <- the broker deletes it. Gone forever.
3. Do the work              <- if the process dies HERE, nobody knows
```

```mermaid
sequenceDiagram
    participant P as Producer
    participant B as Broker
    participant C as Consumer
    participant D as Database
    P->>B: send OrderPlaced
    B->>C: deliver
    C->>B: ack straight away
    Note over B: Message deleted
    C-xD: write never happens, pod killed
    Note over C,D: Message lost. No error, no retry, no DLQ.
```

`ReceiveAndDelete` did exactly this to 1,100 QuickCart orders. At-most-once is acceptable for **telemetry (usage data), metrics and cache-clearing hints**. These are things where losing 0.01% is really fine, *and you have measured that it is fine*. It is never acceptable for orders, payments or anything a customer will ask about. For example, one lost click on a product page changes nothing. One lost order means that Geeta has no laptop.

**The everyday example:** a leaflet pushed through a letter box. Once it drops in, the delivery person moves on. If the dog eats it, nobody will ever know. For a pizza menu that is fine. You would never send a court order that way.

**A proper at-most-once flow at QuickCart.** The product pages send a "price changed for SKU LAP-15" (SKU: product code) hint to every web pod. Then each pod drops the saved old price. Say there are 10,000 hints an hour (illustrative), and pods lose 1 in 10,000 during restarts.

A lost hint costs one old price for at most 60 seconds, because the saved value expires anyway. The loss is measured, limited and harmless. That is what allows a flow to ack first.

> **Boundary check:** at-most-once is only safe when **something else** repairs the loss. Examples are a TTL (expiry time), the next regular update, or a job that compares records. If nothing would ever notice or repair a lost message, you have not chosen at-most-once. You have chosen "wrong without knowing it".

**Edge cases and exceptions:**

- **Prefetch plus `ReceiveAndDelete`.** Prefetched (fetched early) messages are already deleted from the broker while they wait in the client's memory. A pod restart loses all of them, not only the one being handled. Never use both for anything you care about.
- **Kafka auto-commit with a slow handler.** Auto-commit saves the read position (offset) returned by `poll` on a timer, even if your handler has not finished. A crash in the middle of a batch skips records you never handled. Turn auto-commit off for business topics.

### At-least-once: ack after

```
1. Receive the message
2. Do the work              <- charge the card
3. Ack                      <- if the process dies HERE, the broker never
                               heard the ack, so it redelivers... and you
                               charge twice
```

```mermaid
sequenceDiagram
    participant B as Broker
    participant W1 as Worker 1
    participant W2 as Worker 2
    participant PG as PayGate
    B->>W1: deliver QC-20417 under a lock
    W1->>PG: capture 1249 EUR
    PG-->>W1: OK
    W1-xB: Complete lost in the network blip
    Note over B: Lock expires. Broker assumes failure.
    B->>W2: redeliver QC-20417
    W2->>PG: capture 1249 EUR again
    PG-->>W2: OK
    Note over PG: Geeta is charged twice
```

Now you cannot lose a message. But you have a new problem: the gap between "work done" and "ack received". For example:

- the card is charged at 12:42:00.000;
- the ack is sent at 12:42:00.050;
- the network drops the ack at 12:42:00.030.

**The broker cannot tell "the consumer died before the work" from "the consumer died after the work but before the ack".** Nobody can fix this. It comes from sending messages over a network.

> **Aha!** At-least-once is not a backup mode for when things go wrong. It is **the design** of Service Bus, Kafka and RabbitMQ. Duplicates are normal. If your consumer is not safe to run twice, it is already broken. Nobody has noticed yet.

Duplicates come from more than crashes:

| Cause of a duplicate | Example |
|---|---|
| Ack lost on the network | Geeta's double charge |
| Lock or visibility timeout expired | The Service Bus PeekLock lock ran out while the work was still going on |
| Consumer crashed after work, before ack | Pod stopped for using too much memory (OOM-killed) or removed in the middle of a message |
| Consumer group rebalance (partitions shared out again) | Kafka moved a partition before the offset was saved |
| Producer retry | The send worked but the confirmation timed out, so the producer sent again |
| Broker failover (switch to a copy) | A copy took over and delivered unacked messages again |
| Offsets expired or reset | A Kafka group that did nothing over a holiday starts again from the beginning |
| Manual replay | Someone sent the dead-letter queue messages again |

**The everyday example:** a courier delivers a parcel that needs a signature. The signature does not reach the depot's system. So the depot thinks the parcel never arrived and sends another van tomorrow.

You get two identical boxes. It is annoying, but nothing was lost. And a courier's second van always comes **after** the first.

A broker can deliver again **while the first worker is still working**, because an expired lock does not stop the first worker. So your duplicates can run at the same time.

> **Boundary check:** at-least-once promises that the message reaches **a** consumer at least once, while the broker keeps it. It does not promise that your handler **succeeds**, runs only once, or runs in order. The broker stops after `MaxDeliveryCount` (Service Bus) or a delivery limit (RabbitMQ quorum queues) and dead-letters the message. So "at least once" really means "at least once, at most N times, then a person".

**Edge cases and exceptions:**

- **Duplicates at the same time.** A lock expires while the handler runs, and two workers handle one message together. A unique key still saves you: the second insert waits, then fails. A "check, then insert" without a unique rule in the database does not.
- **Duplicates that arrive late.** The second delivery of message 3 can arrive after message 4 was handled. Idempotency handles the repeat. Only versions (below) handle the lateness.

> **Mini-challenge:** the payments worker's lock lasts 60 seconds. During PayGate's own problems, PayGate sometimes takes 70 seconds to answer. Lock renewal (extending the lock) is off. What happens to an order in one of these bad minutes, and which two settings would you change?
>
> <details><summary>Answer</summary>
>
> At second 60 the lock expires, and a second worker receives the same order while the first is still waiting for PayGate. Both call PayGate. Without an idempotency key, the customer is charged twice. Turn on lock renewal (`MaxAutoLockRenewalDuration` longer than the slowest realistic call). Also give the PayGate call a timeout shorter than that. Then a stuck call fails cleanly instead of lasting longer than its lock.
>
> </details>

### Exactly-once: the myth and the careful version

"Can we just turn on exactly-once?" Amit asks. It is a good question, and it has a clear answer.

**Where exactly-once is real.** Kafka's transactional producer gives exactly-once **inside Kafka**. It reads from an input topic, writes to an output topic and saves the input offset together. Either all of them happen or none. This is a real, well-built guarantee. It is ideal for processing that goes from Kafka to Kafka.

**Where it is not real.** It is not real across Kafka *and* your database, Service Bus *and* PayGate, or RabbitMQ *and* an email provider. Two separate systems cannot commit together without a distributed transaction protocol (a method for one transaction across systems).

Nobody runs that across a broker and a payment API (Chapter 3 explains why).

So this is the honest formula. Say it in interviews and design reviews:

> **Effectively-once = at-least-once delivery + an idempotent consumer.**

```mermaid
sequenceDiagram
    participant B as Broker
    participant C as Consumer
    participant D as Database
    B->>C: deliver id QC-20417:OrderPlaced
    C->>D: insert id into inbox, unique key, plus the work, one transaction
    D-->>C: OK, first time
    C->>B: ack
    B->>C: redeliver after a blip
    C->>D: insert id into inbox
    D-->>C: duplicate key, already done
    C->>B: ack and drop
    Note over C,D: The side effect happened exactly once
```

The broker may give you the same message five times. Your consumer checks a key, sees that the work is already done, and skips it. **The side effect (the real change, such as a charge) happens once.** It is boring, and it works.

> **Watch out!** "Does your system do exactly-once?" is a trick question in interviews. A simple "yes, Kafka has exactly-once" is the wrong answer. The right answer **names the limit**: exactly-once inside the broker, effectively-once from start to end, and here is the idempotency key that makes it true.

**In plain English:** nobody can stop a message arriving twice. You can stop the **effect** happening twice. Exactly-once describes the result. The consumer has to earn it. It is not a switch on the broker.

**The everyday example:** someone gives a bank clerk the same cheque twice. The clerk cannot stop you coming to the counter again. But the first time, the clerk marks the cheque number in the record book as "PAID".

The second time, the clerk looks it up, sees the mark and hands it back. The mark is the inbox row. The cheque number is the message ID.

> **Boundary check:** Kafka's transactional exactly-once covers records and offsets **inside Kafka**, and only for consumers that read with `isolation.level=read_committed`. Anything your processing step does outside Kafka, such as an email, a PayGate call or a database write, is not part of the transaction. It can still happen twice when a transaction is cancelled (aborted) and retried.

**Edge cases and exceptions:**

- **Readers that ignore transactions.** A consumer left on the default `read_uncommitted` sees records from cancelled transactions. To that reader, your exactly-once pipeline looks like at-least-once. Set `read_committed` on every consumer that reads a transactional topic.
- **Zombie producers** (old copies that come back). A paused copy wakes up after its replacement has taken over. Kafka blocks it using `transactional.id` and epoch (a generation number), so it cannot commit. This only works if the `transactional.id` stays the same for each input partition or each copy, not random at every start.

### Ordering: what goes wrong without it

Raju's order shows the problem clearly. Two messages are sent in order:

```
1. OrderPlaced     { orderId: QC-20488 }   12:41:58
2. OrderCancelled  { orderId: QC-20488 }   12:42:01
```

You run ten consumer copies to handle more work. Message 1 goes to copy A, message 2 goes to copy B. A is slow for a moment and B is free, so **B finishes first**. Every message was delivered exactly as promised. Nothing crashed. You still shipped a cancelled order.

Ordering is not about delivery. It is about **sequence** (which comes first).

**The everyday example:** you post two letters to your bank on the same morning. The first says "Please pay this month's rent to my landlord". An hour later the second says "Cancel that, I paid in cash." The letters travel by different routes.

If the clerk opens the cancellation first, they think "cancel what?" and file it. Then they open the payment letter and pay. Both letters arrived. The bank still did the wrong thing.

> **Boundary check:** a broker can only keep the order it was **given**. Two copies of the checkout API may publish events for the same order. Or the producer may retry a failed send after sending the next one. Then the order in the queue is already wrong before any consumer sees it. Ordering starts at the producer.

**Edge cases and exceptions:**

- **Timestamps do not give order.** Sorting by `CreatedAt` across machines trusts clocks that differ by milliseconds or more. Raju's two events were three seconds apart, on different pods. Use a sequence number for each order, given by one writer.
- **Producer retries.** A Kafka producer with several requests in progress can change the order when it retries, unless idempotence is on. Idempotence keeps the order in each partition. A Service Bus sender that retries message 1 after message 2 worked has swapped them. If order matters, send the messages of one order one at a time.

### Why a key gives you ordering

The fix is to make sure **the same worker handles both messages for QC-20488, one after the other**. Each broker does this differently, but the idea is the same. *Group related messages, then let only one worker work on a group at a time.*

**The everyday example:** supermarket checkouts. Everyone in *your* queue is served in order. Four checkouts run at the same time, so the shop is fast.

You only wait for the people in front of you, not for the other queues. A **key** (the order ID) decides which checkout you join, and you always join the same one.

```mermaid
flowchart TB
    P["Producer<br/>key = orderId"] --> H["hash of key<br/>mod 4"]
    H --> P0["Lane 0<br/>QC-20455, QC-20455"]
    H --> P1["Lane 1<br/>QC-20488 Placed, QC-20488 Cancelled"]
    H --> P2["Lane 2<br/>QC-20417"]
    H --> P3["Lane 3<br/>QC-20501"]
    P0 --> C0["Worker A"]
    P1 --> C1["Worker B<br/>sees Placed, then Cancelled"]
    P2 --> C2["Worker C"]
    P3 --> C3["Worker D"]
```

Three facts together give the guarantee:

1. **The key always picks the same lane** (partition). QC-20488 always goes to lane 1, using a hash (a fixed calculation on the key).
2. **A lane is read in order.** Messages are added at the end and read back in the same order.
3. **One lane belongs to exactly one worker at a time.** Nobody else can jump ahead.

And the good part: QC-20455 is in lane 0, handled by worker A **at the same time**. You get order *inside* each order and parallel work *across* orders.

But in a shop, you may move to a shorter queue. Here you must never do that. If a message for QC-20488 moves to another lane, the guarantee is gone. Adding partitions does exactly this (incident K10, below).

**Raju's order again, this time with sessions.** Both messages carry `SessionId = QC-20488`:

| Time | Worker A (holds session QC-20488) | Worker B |
|---|---|---|
| 12:41:58 | Receives `OrderPlaced`, starts work | Busy with QC-20455 |
| 12:42:01 | Still working (the glitch slows it) | `OrderCancelled` for QC-20488 **is not offered to B**: A has locked the session |
| 12:42:04 | Completes `OrderPlaced`, receives `OrderCancelled` | |
| 12:42:05 | Cancels the order before it reaches the warehouse | |

The cancellation waited three seconds. Raju got his refund, not a parcel.

> **Boundary check:** the guarantee is "in order, one at a time, **for each key**". It is not "in order across keys". It is true only while each key stays on the same lane and only one worker owns a lane. If you change the number of partitions, or let two consumers share a lane, it stops being true without any warning.

**Edge cases and exceptions:**

- **The first message blocks the rest** (head-of-line blocking). If `OrderPlaced` for QC-20488 keeps failing, `OrderCancelled` waits behind it for ever. Ordering and retries work against each other. One poison message blocks the whole lane. [Chapter 8](#messaging-failures/h-the-wedged-partition-skip-park-or-stop-the-line) covers the choices: skip, park (set aside) or stop.
- **The owner changes.** A Kafka rebalance or an expired session lock gives the lane to a new worker, which starts again from the last saved position. The order stays correct, but the last few messages are handled again. So you still need idempotency.

### Choose the smallest unit that needs ordering

| Kind of ordering | Example | Realistic? |
|---|---|---|
| **Global** | Every message in the whole system in one sequence | Almost never. It means one lane, one worker and no parallel work. |
| **Per entity** (one business item) | All events for order QC-20488 in sequence | Yes. This is what people mean 95% of the time. |
| **None** | Independent events (page views, emails) | Yes, and it is the cheapest. Choose it whenever you can. |

> **Aha!** Ordering always reduces parallel work. So the design question is never "do we need ordering?" It is **"what is the smallest unit that needs to be in order?"** Usually it is one order, one account or one device. Make that your key. Pay for ordering only there.

For example, Raju's cancellation must come after Raju's order. But it makes no difference if Geeta's order is handled before his or after it.

**What the choice is worth, in numbers.** Say each order event takes 50 ms to handle (illustrative). One global lane limits you to about 20 events a second, however much you spend on pods. Keys per order across 32 partitions or sessions raise the limit to about 640 a second.

You can raise it more by adding lanes. At QuickCart's year-2 peak, global ordering would not be a design choice. It would be an outage.

> **Boundary check:** ordering per entity assumes the entities are independent. Some rules cover several entities ("a customer may have at most three unpaid orders"). Keys per order cannot enforce such a rule, because two orders of one customer run in parallel. Enforce these rules where the data is (a database constraint, or one service that owns it), not through message order.

> **Mini-challenge:** QuickCart's loyalty service gives points on `OrderPaid` and removes them on `OrderRefunded`. The team suggests using `customerId` as the key for the loyalty stream, "because points belong to the customer". Is ordering per customer really needed, or is per order enough?
>
> <details><summary>Answer</summary>
>
> Per order is enough if the points sums are per order: give points for order O, then take them back for order O. These two events share an order ID. Two different orders of one customer can be applied in any order, because adding 100 and taking away 40 gives the same balance either way. You only need ordering per customer if a rule depends on the current balance, such as "never let the balance go below zero". Then it is often cheaper to check that rule in the database update than to use ordering.
>
> </details>

### The whale customer problem

In year 3, QuickCart gets a very large business customer (a "whale"): an office-supplies reseller that places 40% of all orders through the API. If you use `customerId` as the key, all of that traffic goes into one lane.

That lane's worker is overloaded while the others do nothing. You see lag on one partition and low CPU everywhere. This is called **partition skew** (uneven load) or a **hot key**.

Try these fixes in this order:

1. **Question the requirement.** Most "we need ordering per customer" requests really mean "we need ordering per order". Use `orderId` as the key and the problem goes away. This is the cheapest fix and it is usually possible.
2. **Combined key with a limited number of parts.** You may truly need ordering per customer. Then split the large customer across N lanes, for this customer only. Use key = `customerId:shard`, where `shard = hash(orderId) % 16`. A shard is one part. Order now holds per (customer, shard). This is a weaker promise, so people must agree to it and write it down. Never do it silently.
3. **Separate the large customer.** Give them their own topic and set of consumers. This limits the damage they can cause, but makes routing more complex.

Here are the three fixes as questions to ask in order:

```mermaid
flowchart TB
  W["One reseller places 40 percent of all orders<br/>keyed by customerId, one lane saturates"]
  Q1{"Is ordering really needed per customer,<br/>or only per order?"}
  F1["Key by orderId<br/>the hot lane disappears"]
  Q2{"Can the team agree, in writing,<br/>to ordering per customer and shard?"}
  F2["Composite key customerId:shard<br/>16 lanes for the whale only"]
  F3["Isolate the whale<br/>dedicated topic and consumer fleet"]
  W --> Q1
  Q1 -->|"per order is enough"| F1
  Q1 -->|"truly per customer"| Q2
  Q2 -->|"yes, documented"| F2
  Q2 -->|"no"| F3
```

**The everyday example:** sixty people from one tour bus arrive at a motorway service station. Their guide tells them all to use checkout 3. Checkouts 1, 2 and 4 stay empty. The fix is not more checkouts. Tell them they can use any checkout, or open one only for them.

**The maths of uneven load.** With 32 lanes and evenly spread keys, each lane carries about 3% of the traffic. With the key per customer and a reseller at 40%, one lane carries at least 40%.

Its worker needs nearly 13 times the capacity of an average lane. Autoscaling cannot help, because new pods only add workers that nobody uses. Splitting the large customer across 16 lanes brings each of its lanes down to 2.5%, close to the rest.

> **Boundary check:** splitting into shards gives up exactly what you asked for. With `customerId:shard`, two orders from the reseller in different shards can be handled in either order. That is fine for anything that is really per order. It is wrong for anything that is really per customer, such as a credit limit.

**Edge cases and exceptions:**

- **Marking a customer as "hot".** A customer joins the hot list. From that day, their new events get combined keys, but older events are still in the old lane. For a short time the two can pass each other. Make the change at a quiet time, or let the events in progress finish first.
- **Hot keys you did not expect.** A flash sale can make one SKU or one order ID hot for an hour. Watch the lag of each partition, not only the total lag, so you see uneven load as it starts.

### A safety net: make consumers tolerant of disorder

Keys and sessions give you order *inside the broker*. But the order can still be wrong because of a producer bug, a replay, added partitions or a second producer. So the best teams add a **second line of defence in the consumer**:

- **State machines that ignore backward moves.** A state machine allows only certain status changes. If an order is already `Cancelled`, a late `OrderPlaced` is ignored. If it is `Shipped`, a late `PaymentCaptured` changes nothing.
- **Version or sequence numbers for each entity.** Each event carries `orderVersion: 7`. The consumer saves the last version it applied and ignores anything lower or equal.
- **Tombstones for deletes.** A tombstone is a saved "this is cancelled" mark. If `OrderCancelled` arrives for an order you have never seen, save the mark. Then the late `OrderPlaced` finds it and stops.

The tombstone alone would have saved Raju's order.

**The everyday example:** a patient's chart in a hospital. A nurse gets a note saying "start the drip" and checks the chart first. If the chart says "drip stopped by the doctor at 14:00", a note written at 13:30 is old news, whenever it arrived.

**Raju's order with a tombstone and versions:**

| Arrives | Event | Version | Stored view before | Decision | Stored view after |
|---|---|---|---|---|---|
| 1st | `OrderCancelled` | 2 | none | Unknown order: store a tombstone | `Cancelled`, version 2 |
| 2nd | `OrderPlaced` | 1 | `Cancelled`, v2 | 1 is not above 2: ignore | `Cancelled`, version 2 |

No pick list (list of items to collect) is ever sent. The warehouse never hears of QC-20488.

> **Boundary check:** versions only work if **one writer** gives the numbers for each entity, usually the service that owns the order. If two services both increase `orderVersion`, you get two different "version 7"s, and the consumer will throw one away.

**Edge cases and exceptions:**

- **Gaps.** Version 5 arrives and your saved view is at 3. Either hold the event for a short time and wait for 4, or ask the owner for the current state. Do not silently apply 5 if 4 changes its meaning.
- **Tombstones pile up.** A cancel for an order that never arrives leaves a tombstone for ever. Give tombstones an expiry longer than your longest redelivery or replay period.

### Idempotency: making repeats harmless

**Idempotent** means doing something twice has the same effect as doing it once. A lift call button is idempotent: pressing it five times does not bring five lifts. A vending machine is not: pressing "buy" twice gives you two cans and charges you twice.

There are two ways to get it:

| Approach | How it works | Example | Strength |
|---|---|---|---|
| **Natural idempotency** | Design the action so that a repeat changes nothing | `SET status = 'Shipped'`, `INSERT ... WHERE NOT EXISTS`, upsert (insert or update) by key, state machine that ignores repeats | Strongest. No extra storage. Use it whenever you can. |
| **Artificial idempotency** | Remember which messages you have handled, and skip repeats | Inbox table with a unique key on `MessageId` | Works for anything, including "subtract 50 from the balance" |

Examples of natural idempotency:

- `UPDATE stock SET reserved = 3 WHERE sku = 'LAP-15'` is idempotent. `UPDATE stock SET reserved = reserved + 1` is not.
- `UPDATE orders SET status = 'Captured' WHERE id = @id AND status = 'AwaitingPayment'` is idempotent: the second run matches no rows.
- Sending a pick list, keyed by order ID, to a warehouse API that upserts is idempotent. Adding a line to a CSV file is not.

> **Boundary check:** idempotent does not mean safe for order. `SET status = 'Shipped'` is harmless twice in a row. But a duplicate that arrives **after** `SET status = 'Delivered'` moves the order backwards. Natural idempotency handles repeats. Only versions or a one-way state machine handle late repeats.

> **Mini-challenge:** which of these handlers is safe to run twice? (a) `UPDATE stock SET reserved = reserved - 1 WHERE sku = @sku`. (b) Send a "your order has shipped" email. (c) Upsert the row for order QC-20417 in the search index with the full order document.
>
> <details><summary>Answer</summary>
>
> Only (c). (a) releases two units on a repeat. It needs an inbox, or one reservation row per order instead of a counter. (b) sends two emails. First record the send under a key such as `QC-20417:shipped-email`, or pass that key to an email provider that removes duplicates. (c) writes the same document twice, which is harmless, as long as a late older version cannot replace a newer one.
>
> </details>

### The rules for idempotency keys

"We need a unique number for each message," says Amit. "So let's take a random one."

"Then it's too unique," says Anjali. "You send the same payment again, and it gets a new number. PayGate thinks it's a new payment, and I'm on the phone with Geeta again."

"So the same payment must always get the same number."

"Always. These are my four rules:"

1. **The key must be deterministic** (the same input always gives the same key). Build it from the business event: `QC-20417:OrderPlaced`, `QC-20417:capture`. Never use `Guid.NewGuid()` at send time.
2. **Record the key and do the work in the same transaction.** If they can get out of step, they will. If you record first in a separate transaction and then crash, work is marked "done" that never happened. That is much worse than a duplicate.
3. **When the work is a call to another system, pass the key to it.** PayGate (like most serious payment providers) accepts an `Idempotency-Key` header. Send `QC-20417:capture`, and PayGate itself refuses to take the money twice.
4. **Keep keys longer than your longest redelivery period.** This includes DLQ replays and Kafka offset resets. So think days or weeks, not minutes.

Rule 4 is easy to forget. For example, you delete your keys after seven days, and somebody replays the DLQ on day nine. Every old payment in it looks new.

**Edge cases and exceptions:**

- **One order, the same action several times.** A second, partial refund on QC-20417 must not clash with the first. Give a key to **each separate action**, such as `QC-20417:refund:2`. The number comes from your own refunds table, not from a clock.
- **Same key, different content.** A retry that uses the same key with a different amount is a bug. Many payment providers reject it (check yours). Also save a hash (fingerprint) of the content in your inbox to catch it.

### Where to store "already processed"

| Store | How | Good for | Watch out |
|---|---|---|---|
| **SQL inbox table** (Azure SQL, PostgreSQL) | `INSERT` the message ID into a table with a unique index, **in the same transaction** as the business write | The default. Saved together with your work. | Old rows need cleaning up |
| **Cosmos DB conditional create** | `CreateItemAsync` with `id = messageId`. A 409 Conflict means "already seen". Use a transactional batch with the business write in the same partition | Services built on Cosmos, removing duplicates across world regions | All-or-nothing only inside one logical partition |
| **Redis `SET key value NX EX ttl`** | The first writer wins. The key expires after the TTL | A fast first check, and actions that do not touch a database | **Not saved together with your database.** A crash between Redis and the database breaks it. Use it to go faster, not as the only guard. |
| **Broker duplicate detection** | Service Bus drops a second send with the same `MessageId` inside the time window | Producer retries | Only inside the window. Does nothing when the consumer gets the message again |
| **In-memory cache** | A `HashSet` in the worker | Nothing serious | Lost on restart, not shared between copies |

### Correlation IDs and causation IDs across async boundaries

When services call each other and wait, an error report (stack trace) shows what led to what. With messages there is no such report. A message is published, waits in a queue for 3 seconds or 3 hours, and is handled by another program on another machine.

To follow Geeta's checkout, you need **IDs that travel with the message**.

**The everyday example:** a letter with a reference number. Every reply quotes "your ref" and "our ref", so anyone can rebuild the conversation from the files. But letters form a chain, and messages branch out.

One `OrderPlaced` causes three messages in three services. So the causes form a tree, and the trace is only complete if every branch copies the IDs.

| ID | Question it answers | Example | Where it is kept |
|---|---|---|---|
| **MessageId** | "Have I seen this exact message before?" | `QC-20417:OrderPlaced` | Service Bus `MessageId`, Kafka header, RabbitMQ `message_id` |
| **CorrelationId** | "Which business flow does this belong to?" | `checkout-QC-20417` (every message in Geeta's checkout shares it) | Service Bus `CorrelationId`, RabbitMQ `correlation_id`, Kafka header |
| **CausationId** | "Which message caused this one?" | `PaymentCaptured` has causation `QC-20417:OrderPlaced` | Application property / header |
| **traceparent** (W3C Trace Context) | "Which trace across services, and which step (span)?" | `00-4bf92f35...-00f067aa...-01` | `Diagnostic-Id` / `traceparent` application property, Kafka header, RabbitMQ header |

```mermaid
flowchart TB
    A["Checkout API<br/>starts trace T1<br/>CorrelationId checkout-QC-20417"] --> M1["OrderPlaced<br/>MessageId QC-20417:OrderPlaced<br/>traceparent T1"]
    M1 --> PAY["Payments worker<br/>continues trace T1"]
    PAY --> M2["PaymentCaptured<br/>CausationId QC-20417:OrderPlaced<br/>same CorrelationId"]
    M1 --> INV["Inventory worker<br/>continues trace T1"]
    M2 --> SHIP["Shipping worker<br/>continues trace T1"]
    SHIP --> M3["ShipmentCreated<br/>CausationId PaymentCaptured"]
```

With these four IDs, one query in Application Insights shows Geeta's whole checkout. You see the API, both payment attempts, the dropped duplicate and the shipment. Chapter 4 of the Services track covers tracing in depth ([Observability and correlation IDs](#services-observability)). Here we focus on putting the IDs **into messages and reading them out**.

> **Watch out!** The most common way to break a trace is a consumer that starts work without reading the incoming `traceparent`. The trace stops at the queue, and the dashboard shows two halves that look unrelated. Always read the context when you receive, and start your span as its child.

**Edge cases and exceptions:**

- **Batches.** A consumer that handles 50 messages at once has 50 parents. Choosing one parent would hide the other 49. OpenTelemetry's answer is one span with **links** to each message's context.
- **Baggage leaks.** Trace baggage (extra data carried with a trace) goes to every service after yours, and often to other companies. Never put customer data in it. Use IDs only.

### Who asked? Identity and trust in messages

In a direct API call, the request carries the user's token, and the service checks it. A message may be handled hours later, by a worker that never saw the user. So who is allowed to do what?

**The everyday example:** a kitchen gets an order slip with a table number. The cook trusts it because only waiters can put slips on the rail, not because the slip says "I'm a waiter".

Don't put the user's access token in the message:

- it expires, often before a delayed or replayed message is handled;
- anyone who can read the queue or the dead-letter queue can copy it;
- logs and support tools can copy it too.

Use this chain of checks instead.

1. **The API checks the user.** Geeta may cancel only her own order.
2. **The API writes facts into the message**, such as the customer ID and order ID. Take them from the checked token and your database, not from the request body.
3. **The broker limits who can send and receive.** Give each app a managed identity with a role on only its own queue or topic.
4. **The consumer checks again.** Does this order belong to this customer? Is it still allowed to change?
5. **The consumer acts as itself.** It uses its own identity to call the database and other services.

The drawing shows where each check happens.

```mermaid
sequenceDiagram
    participant U as Geeta's browser
    participant A as Checkout API
    participant Q as Service Bus queue
    participant W as Cancel worker
    participant D as Orders database
    U->>A: Cancel order, with her token
    A->>A: Check token and ownership
    A->>Q: CancelOrder with customer ID, as the API identity
    Q->>W: Deliver to the worker identity
    W->>D: Check owner and status, then cancel
```

This message body shows the facts to send. It holds no token and no password.

```json
{
  "orderId": "QC-20417",
  "requestedBy": "customer-8812",
  "requestedAt": "2026-11-27T18:42:00Z"
}
```

`requestedBy` is a record for the audit trail. It proves nothing by itself. It's only as trustworthy as the list of apps that may send to that queue.

**When this isn't enough:** a message may cross into another company, or pass through systems you don't control. Then the sender can **sign** it, and the receiver checks the signature. Inside your own broker, with tight roles, that's usually not needed.

> **Watch out!** The common mistake is one shared connection string with full rights for every service. Then any compromised app can publish `RefundApproved`, and consumers believe it. Give send and receive rights separately, per queue.

## How Service Bus, Kafka and RabbitMQ handle it

The same problem, three different sets of tools. In the first three tables, look for the row that says what can still go wrong.

### Delivery semantics

| | Azure Service Bus | Apache Kafka / Event Hubs | RabbitMQ |
|---|---|---|---|
| **How the ack works** | PeekLock: `Complete`, `Abandon`, `DeadLetter`, `Defer` for each message | Save (commit) the offset, a bookmark, for each partition | `basic.ack` / `basic.nack` for each delivery tag |
| **At-most-once mode** | `ReceiveAndDelete` | Save the offset before processing (or auto-commit with a slow handler) | `autoAck: true` |
| **At-least-once mode** | `PeekLock` and complete after the work (the default) | Turn off auto-commit, save after the work | Manual ack after the work |
| **What causes redelivery** | Lock expiry, `Abandon`, receiver crash, lost `Complete` | Offset not saved after a crash or rebalance | Channel or connection closed with unacked messages, `nack` with requeue |
| **Exactly-once claim** | None, apart from duplicate detection on send | Yes, **inside Kafka**, with transactions | None |
| **Built-in limit on redelivery** | `MaxDeliveryCount`, then automatic dead-lettering | None. You build it | Quorum queues: `x-delivery-limit` |

"So it was one word," says Amit. He's looking at the second row. "`ReceiveAndDelete`. It doesn't even sound dangerous."

"And nothing told us," says Meera. "We found it two days later, in the support inbox."

"That's what at-most-once feels like," you say. "The loss is allowed, so nobody reports it."

### Ordering

| | Azure Service Bus | Apache Kafka / Event Hubs | RabbitMQ |
|---|---|---|---|
| **How it works** | **Sessions**: set `SessionId = orderId`. One receiver locks a session and gets its messages in order | **Partition key**: same key, same partition, one consumer per partition in a group | **Single active consumer** on a queue, or the **consistent-hash exchange** to split by key across queues, or **super streams** (streams with partitions) |
| **What it costs** | Parallel work is limited by the number of **active sessions**, not messages or pods | Nothing, within the number of partitions. Different keys run in parallel | Single active consumer: at most one worker per queue |
| **Extra strength** | **Session state**: a small piece of data saved per session, so a new worker continues a saga (multi-step process) where it stopped | Ordering is free, and replay keeps the order | Flexible routing decides which keys share a queue |
| **Common way to break it** | Load testing with 8 sessions and 60 pods (incident A3) | **Adding partitions** moves keys to other partitions (incident K10) | A second consumer added to an ordered queue "for more speed" |

### Deduplication

| | Azure Service Bus | Apache Kafka / Event Hubs | RabbitMQ |
|---|---|---|---|
| **Built-in removal of duplicates** | **Duplicate detection**: drops a message whose `MessageId` was already seen within the time window (from 20 seconds to 7 days). You must turn it on when you create the queue or topic | **Idempotent producer**: the broker drops repeat writes from the same producer session to the same partition (using sequence numbers) | None in core RabbitMQ |
| **What it protects against** | Producer retries and outbox relays sending again | Producer retries after network errors | Nothing. Build it in the consumer |
| **What it does NOT protect against** | A consumer getting the message again after a lost `Complete`; second sends after the window | A consumer getting the message again; a producer restart (new producer ID) unless transactional | Everything |
| **Conclusion** | A useful extra safety net. You still need an idempotent consumer. | A useful extra safety net. You still need an idempotent consumer. | An idempotent consumer is the only safety net. |

For example, checkout sends `QC-20417:OrderPlaced`, gets no answer, and sends it again. The broker keeps one of them. But it can't see what happens later, between the broker and your worker.

### Correlation

The names differ, the rule doesn't: every worker copies the correlation ID into the next message. For example, if the payments worker forgets it, Geeta's shipment seems to come from nowhere.

| | Azure Service Bus | Apache Kafka / Event Hubs | RabbitMQ |
|---|---|---|---|
| **Message ID** | `MessageId` property | A header you choose, e.g. `message-id` | `BasicProperties.MessageId` |
| **Correlation** | Built-in `CorrelationId` property (you can also filter on it) | Header | `BasicProperties.CorrelationId` |
| **Trace context** | The Azure SDK writes the `Diagnostic-Id` application property (W3C format) and can produce OpenTelemetry spans | Add `traceparent` to record headers yourself (or with instrumentation libraries) | Headers. RabbitMQ.Client 7 adds activity support; check the current OpenTelemetry package |

### The verdict

| Need | Best fit | Why | Trade-off |
|---|---|---|---|
| Order per order at high volume | **Kafka / Event Hubs** | Ordering does not reduce parallel work across keys | You cannot easily undo the partition count. Hot keys cause uneven load |
| Order per order, with process state and retries | **Service Bus sessions** | Session state, `MaxDeliveryCount`, DLQ and scheduling are built in | Parallel work limited by active sessions |
| Strict order on a small, simple flow | **RabbitMQ single active consumer** | Easiest to understand | One worker per queue |
| Removing producer duplicates for free | **Service Bus** duplicate detection or **Kafka** idempotent producer | Both remove retry duplicates at the broker | Neither removes duplicates on the consumer side |
| Effectively-once from start to end | **Any of them** + idempotent consumer | Correct results depend on the consumer | You write and test the inbox |

> **Mini-challenge:** Amit says, "We turned on Service Bus duplicate detection with a seven-day window. So we can delete the inbox table." The next month, Geeta is charged twice again. Why?
>
> <details><summary>Answer</summary>
>
> Duplicate detection drops repeated **sends** with the same `MessageId`. Geeta's duplicate was one message **delivered again** after a lost `Complete`. There was only ever one send. The broker's duplicate check protects the producer's side. The inbox protects the consumer's side. You need both.
>
> </details>

## The Azure and C# implementation

Here the ideas become C#: stable IDs, an inbox, ordered processing and tracing.

> [!TIP]
> Build the idempotency key from the business data, and save it in the same transaction as the work.

QuickCart's fix had several parts. For each one you get the steps in plain English, then the code. All code is **shape only — check names against the package version you install** (`Azure.Messaging.ServiceBus`, `Azure.Identity`, `Confluent.Kafka`, EF Core 8+).

```mermaid
flowchart TB
    API["Checkout API"] -->|"OrderPlaced<br/>MessageId, SessionId,<br/>CorrelationId, traceparent"| Q["Service Bus queue<br/>orders<br/>sessions on, duplicate detection on"]
    Q --> PW["Payments worker<br/>session processor"]
    PW --> IN[("Azure SQL<br/>inbox + payments<br/>one transaction")]
    PW -->|"Idempotency-Key<br/>QC-20417:capture"| PG["PayGate"]
    Q --> FW["Fulfilment worker<br/>PeekLock, never ReceiveAndDelete"]
    FW --> IN2[("Azure SQL<br/>inbox + shipments")]
    PW --> AI["Application Insights<br/>one trace per checkout"]
    FW --> AI
```

### 1. Give every message a deterministic identity

**The steps:**

1. Build the message ID from the business event: `{orderId}:{eventType}`.
2. Set `CorrelationId` to the business flow (`checkout-{orderId}`).
3. Set `SessionId` to the unit that must stay in order (the order ID).
4. Put a schema version (version of the message shape) in an application property, so consumers can choose a handler before they read the body.
5. Let the SDK add the trace information. Add your own `causation-id` property for the message that caused this one.

```csharp
public sealed class OrderEventPublisher(ServiceBusSender sender)
{
    public Task PublishOrderPlacedAsync(Order order, string? causationId, CancellationToken ct)
    {
        var message = new ServiceBusMessage(BinaryData.FromObjectAsJson(new OrderPlaced(
            order.Id, order.CustomerId, order.Total, order.Version)))
        {
            MessageId     = $"{order.Id}:OrderPlaced",     // deterministic: same event, same id
            CorrelationId = $"checkout-{order.Id}",         // the whole business flow
            SessionId     = order.Id,                       // ordering unit = one order
            Subject       = "OrderPlaced",                  // filterable label
            ContentType   = "application/json",
        };
        message.ApplicationProperties["schema-version"] = 1;
        if (causationId is not null)
            message.ApplicationProperties["causation-id"] = causationId;

        return sender.SendMessageAsync(message, ct);
    }
}
```

> **Watch out!** If you retry a send by building a *new* message object, give the new object the *same* `MessageId`. To duplicate detection, a "retry" with a new ID is a completely new message.

### 2. The idempotent consumer with an EF Core inbox

**The steps:**

1. Receive the message in PeekLock mode.
2. Open one database transaction.
3. Insert the `MessageId` into the `InboxMessages` table, which has a unique primary key.
4. If the insert fails on the unique key, the message was already handled: roll back (undo), complete the message, stop.
5. If not, do the business work in the **same** transaction.
6. Commit.
7. Only then complete the message with the broker.
8. If the process dies between 6 and 7, the message is delivered again, step 4 catches it, and nothing happens twice.

```csharp
public sealed class InboxMessage
{
    public required string MessageId { get; init; }      // primary key = the dedupe
    public required string Consumer { get; init; }       // one inbox can serve several handlers
    public DateTimeOffset ProcessedAt { get; init; } = DateTimeOffset.UtcNow;
}

// In OnModelCreating:
// modelBuilder.Entity<InboxMessage>().HasKey(x => new { x.MessageId, x.Consumer });
// modelBuilder.Entity<InboxMessage>().HasIndex(x => x.ProcessedAt);   // for cleanup
```

```csharp
public sealed class FulfilmentHandler(FulfilmentDbContext db, ILogger<FulfilmentHandler> log)
{
    private const string ConsumerName = "fulfilment";

    public async Task HandleAsync(ProcessMessageEventArgs args)
    {
        var msg = args.Message;
        var evt = msg.Body.ToObjectFromJson<OrderPlaced>()!;

        await using var tx = await db.Database.BeginTransactionAsync(args.CancellationToken);

        db.Inbox.Add(new InboxMessage { MessageId = msg.MessageId, Consumer = ConsumerName });
        try
        {
            await db.SaveChangesAsync(args.CancellationToken);           // step 3
        }
        catch (DbUpdateException ex) when (IsUniqueViolation(ex))
        {
            await tx.RollbackAsync(args.CancellationToken);
            log.LogInformation("Duplicate {MessageId} skipped", msg.MessageId);
            await args.CompleteMessageAsync(msg, args.CancellationToken);  // step 4
            return;
        }

        db.Shipments.Add(Shipment.CreateFor(evt));                        // step 5: same transaction
        await db.SaveChangesAsync(args.CancellationToken);
        await tx.CommitAsync(args.CancellationToken);                     // step 6

        await args.CompleteMessageAsync(msg, args.CancellationToken);     // step 7
    }

    private static bool IsUniqueViolation(DbUpdateException ex) =>
        ex.InnerException is SqlException { Number: 2627 or 2601 };      // SQL Server / Azure SQL
}
```

```csharp
// Wiring: PeekLock (the default), manual completion, bounded lock renewal.
var processor = client.CreateProcessor("orders", new ServiceBusProcessorOptions
{
    ReceiveMode = ServiceBusReceiveMode.PeekLock,
    AutoCompleteMessages = false,                          // we complete after commit
    MaxConcurrentCalls = 16,
    MaxAutoLockRenewalDuration = TimeSpan.FromMinutes(5),  // longer than the slowest handler
});
processor.ProcessMessageAsync += e => handler.HandleAsync(e);
processor.ProcessErrorAsync   += e => { log.LogError(e.Exception, "Receive error"); return Task.CompletedTask; };
await processor.StartProcessingAsync();
```

> **Aha!** The unique index is the whole method. There is no clever trick. The database refuses the second insert, and that refusal *is* your exactly-once side effect.

### 3. Pass the key to PayGate

Sometimes the side effect is an HTTP call, and no local transaction can cover it. So you send the idempotency key **to the other system**.

**The steps:**

1. Build the key from the business action: `QC-20417:capture`.
2. Send it as an `Idempotency-Key` header on every attempt, including retries.
3. PayGate saves the key with the result. A repeat with the same key returns the saved result and does not charge again.
4. Record the payment result in your database with the same key (unique), so your own records also have only one entry.

```csharp
public sealed class PayGateClient(HttpClient http)
{
    public async Task<CaptureResult> CaptureAsync(string orderId, decimal amount, CancellationToken ct)
    {
        using var request = new HttpRequestMessage(HttpMethod.Post, "/v1/captures")
        {
            Content = JsonContent.Create(new { orderId, amount, currency = "EUR" })
        };
        request.Headers.Add("Idempotency-Key", $"{orderId}:capture");   // same on every retry
        using var response = await http.SendAsync(request, ct);
        response.EnsureSuccessStatusCode();
        return (await response.Content.ReadFromJsonAsync<CaptureResult>(ct))!;
    }
}
```

> **Real-world scenario:** with this one header, Geeta's second delivery would have reached PayGate. PayGate would have answered "already captured, here is the original receipt", and the worker would have recorded nothing new. One header, one line of code, no refunds.

Geeta's Tuesday again, this time with the header:

```mermaid
sequenceDiagram
    participant B as Service Bus
    participant W1 as Worker 1
    participant W2 as Worker 2
    participant PG as PayGate
    B->>W1: deliver QC-20417 under a lock
    W1->>PG: capture 1249 EUR, Idempotency-Key QC-20417:capture
    PG-->>W1: OK, captured
    W1-xB: Complete lost in the network blip
    Note over B: Lock expires. Broker assumes failure.
    B->>W2: redeliver QC-20417
    W2->>PG: capture 1249 EUR, same Idempotency-Key
    PG-->>W2: already captured, here is the original receipt
    W2->>B: complete, nothing new recorded
    Note over PG: One charge. Geeta pays once.
```

### 4. Per-order ordering with Service Bus sessions

**The steps:**

1. Create the queue with sessions required and duplicate detection on (you must set both when you create it).
2. Every message for one order carries `SessionId = orderId`.
3. A session processor locks one session at a time in each slot, and receives that session's messages in order.
4. Save small progress notes for the multi-step process in **session state**, so a new worker continues instead of starting again.
5. Set `MaxConcurrentSessions` and the number of pods from the realistic number of **orders active at the same time**, not from the message rate.

```bicep
resource ordersQueue 'Microsoft.ServiceBus/namespaces/queues@2022-10-01-preview' = {
  parent: serviceBusNamespace
  name: 'orders'
  properties: {
    requiresSession: true                         // ordering per SessionId
    requiresDuplicateDetection: true              // cannot be switched on later
    duplicateDetectionHistoryTimeWindow: 'PT1H'   // ISO 8601; pick > your longest producer retry
    maxDeliveryCount: 5                           // then dead-letter (Chapter 8)
    lockDuration: 'PT1M'
    deadLetteringOnMessageExpiration: true
  }
}
```

```csharp
var sessionProcessor = client.CreateSessionProcessor("orders", new ServiceBusSessionProcessorOptions
{
    AutoCompleteMessages = false,
    MaxConcurrentSessions = 32,                 // 32 orders in flight per pod
    MaxConcurrentCallsPerSession = 1,           // strictly one message at a time per order
    SessionIdleTimeout = TimeSpan.FromSeconds(5),
});

sessionProcessor.ProcessMessageAsync += async args =>
{
    var state = await args.GetSessionStateAsync();             // saga progress, if any
    var progress = state is null ? new OrderProgress() : state.ToObjectFromJson<OrderProgress>()!;

    progress = await handler.ApplyAsync(args.Message, progress, args.CancellationToken);

    await args.SetSessionStateAsync(BinaryData.FromObjectAsJson(progress));
    await args.CompleteMessageAsync(args.Message);
};
sessionProcessor.ProcessErrorAsync += e => { log.LogError(e.Exception, "Session error"); return Task.CompletedTask; };
await sessionProcessor.StartProcessingAsync();
```

> **Watch out!** With sessions, parallel work is limited to the number of active sessions. QuickCart's first load test used 8 test orders and 60 pods. 52 pods did nothing while the waiting work grew (incident A3). Load-test with a realistic number of sessions, and limit the autoscaler to about the real number of orders active at once.

> **Mini-challenge:** in the session handler above, the pod dies after `SetSessionStateAsync` but before `CompleteMessageAsync`. What does the next worker see, and so what must `handler.ApplyAsync` do?
>
> <details><summary>Answer</summary>
>
> The session state already says the step is done, but the message comes back, because it was never completed. So `ApplyAsync` gets a message whose effect is already in the progress object. It must notice this (for example, the progress holds the last applied message ID or version) and return the progress unchanged. Session state and completing the message are two separate writes. So the handler still has to be idempotent.
>
> </details>

### 5. A keyed Kafka producer (for the analytics stream in Chapter 5)

**The steps:**

1. Create one producer per process and reuse it.
2. Turn on idempotence and `acks=all` (all copies must confirm). On the broker, set `min.insync.replicas=2` (at least 2 up-to-date copies).
3. Give every record a key from the unit that must stay in order (`orderId`), never a random value.
4. Put the message ID, correlation ID and trace information in **headers**, so a consumer can check for duplicates before it reads the body.
5. Wait for the delivery report. A record still in the client's memory has not been sent.

```csharp
var config = new ProducerConfig
{
    BootstrapServers = bootstrap,
    Acks = Acks.All,                 // only meaningful with min.insync.replicas >= 2 on the topic
    EnableIdempotence = true,        // drops producer retry duplicates per partition
    LingerMs = 5,
    CompressionType = CompressionType.Zstd,
};
using var producer = new ProducerBuilder<string, byte[]>(config).Build();

var headers = new Headers
{
    { "message-id",     Encoding.UTF8.GetBytes($"{order.Id}:OrderPlaced") },
    { "correlation-id", Encoding.UTF8.GetBytes($"checkout-{order.Id}") },
    { "schema-version", Encoding.UTF8.GetBytes("1") },
};
InjectTraceContext(headers);   // see step 7

var result = await producer.ProduceAsync("orders.v1", new Message<string, byte[]>
{
    Key = order.Id,              // same order, same partition, same order of events
    Value = JsonSerializer.SerializeToUtf8Bytes(evt),
    Headers = headers,
});
// result.Partition and result.Offset tell you exactly where it landed.
```

For the large customer, the key becomes a combined key only when you have agreed to weaker ordering:

```csharp
string KeyFor(Order o) => _hotCustomers.Contains(o.CustomerId)
    ? $"{o.CustomerId}:{XxHash32.HashToUInt32(Encoding.UTF8.GetBytes(o.Id)) % 16}"  // 16 ordered lanes for the whale
    : o.Id;                                                 // everyone else: per-order ordering
```

> **Watch out!** In .NET, `string.GetHashCode()` gives different results in each process. When the result must be the same on every machine and after restarts, use a stable hash (for example `XxHash32` from `System.IO.Hashing`, as above). With `GetHashCode()`, two producer pods would put the same order in different shards. Then ordering per order for the large customer would break without any warning.

### 6. A consumer that survives disorder anyway

**The steps:**

1. Every event carries the order's version (`orderVersion`). The producer increases it on each change.
2. The consumer saves the last applied version for each order.
3. If the new version is less than or equal to the saved one, skip it (a duplicate or a late arrival).
4. If it is more than one ahead, something is missing: hold it for a short time, or ask the owning service for the current state.
5. Treat status changes as a one-way state machine: late "earlier" events never move the status backwards.

```csharp
public async Task ApplyAsync(OrderEvent evt, CancellationToken ct)
{
    var view = await db.OrderViews.FindAsync([evt.OrderId], ct)
               ?? OrderView.Tombstone(evt.OrderId);      // "unknown" is a real state

    if (evt.OrderVersion <= view.LastVersion)
        return;                                          // duplicate or late, ignore

    view = evt switch
    {
        OrderPlaced p    when view.Status is OrderStatus.Unknown         => view.Placed(p),
        OrderCancelled c when view.Status is not OrderStatus.Shipped     => view.Cancelled(c),
        OrderShipped s   when view.Status is OrderStatus.PaymentCaptured => view.Shipped(s),
        _ => view                                         // illegal move, ignore and log
    };
    view.LastVersion = evt.OrderVersion;
    await db.SaveChangesAsync(ct);
}
```

Here is the one-way state machine from that code, as a diagram:

```mermaid
stateDiagram-v2
  [*] --> Unknown: first event for this order, a tombstone view
  Unknown --> Placed: OrderPlaced
  Unknown --> Cancelled: OrderCancelled arrives first
  Placed --> PaymentCaptured: PaymentCaptured
  Placed --> Cancelled: OrderCancelled
  PaymentCaptured --> Cancelled: OrderCancelled
  PaymentCaptured --> Shipped: OrderShipped
  Cancelled --> Cancelled: a late OrderPlaced is ignored
  Shipped --> Shipped: late events change nothing
  note right of Unknown
    Before any of these rules, an event whose
    orderVersion is not above LastVersion is skipped
  end note
```

### 7. Carry the correlation and trace context

**The steps:**

1. When you publish, the current `Activity` (span) is written into the message as `traceparent`. The Azure SDK does this for Service Bus with `Diagnostic-Id`. For Kafka and RabbitMQ you add it yourself.
2. When you receive, read this information from the message and start a **consumer span** whose parent is the producer span.
3. Copy `CorrelationId` into a logging scope, so every log line for this message includes it.
4. Send spans and logs to Application Insights with the Azure Monitor OpenTelemetry Distro.

```csharp
// Program.cs: export traces and logs to Application Insights.
// Azure SDK spans may need the Azure SDK activity source switch on older SDKs; check the docs.
builder.Services.AddOpenTelemetry()
    .UseAzureMonitor()
    .WithTracing(t => t
        .AddSource("QuickCart.Messaging")
        .AddSource("Azure.Messaging.ServiceBus.*"));

static readonly ActivitySource Source = new("QuickCart.Messaging");
static readonly TextMapPropagator Propagator = Propagators.DefaultTextMapPropagator;

// Kafka publish: inject the current context into headers.
static void InjectTraceContext(Headers headers) =>
    Propagator.Inject(new PropagationContext(Activity.Current?.Context ?? default, Baggage.Current),
        headers, (h, key, value) => h.Add(key, Encoding.UTF8.GetBytes(value)));

// Kafka consume: extract and start a child span.
static Activity? StartConsumeActivity(ConsumeResult<string, byte[]> record)
{
    var parent = Propagator.Extract(default, record.Message.Headers, (h, key) =>
        h.TryGetLastBytes(key, out var b)
            ? new[] { Encoding.UTF8.GetString(b) }
            : Array.Empty<string>());
    Baggage.Current = parent.Baggage;
    return Source.StartActivity("orders.v1 process", ActivityKind.Consumer, parent.ActivityContext);
}

// Every handler: put the business IDs in the log scope.
using var scope = logger.BeginScope(new Dictionary<string, object>
{
    ["CorrelationId"] = message.CorrelationId,
    ["MessageId"]     = message.MessageId,
});
```

Now one KQL query (Azure's log query language) rebuilds Geeta's checkout, including duplicates:

```kusto
union traces, requests, dependencies, exceptions
| where customDimensions.CorrelationId == "checkout-QC-20417"
   or operation_Id in ((requests | where name has "QC-20417" | project operation_Id))
| project timestamp, itemType, cloud_RoleName, name, message, customDimensions.MessageId
| order by timestamp asc
```

### 8. Kafka into a database: effectively-once, done properly

Chapter 5 explains Kafka in depth, but this pattern belongs with the main ideas.

**The steps:**

1. Turn off auto-commit.
2. For each record: open a database transaction, insert the message ID into the inbox (unique), do the work, commit.
3. Save the Kafka offset **after** the database commit.
4. If it crashes between 2 and 3, the record is delivered again and the inbox catches it.

**A cleaner version:** save the **offset itself** in the same database transaction (a table of `topic, partition, offset`). At startup, `Seek` (jump) to the saved offsets. The database then is the only record of your position, and you do not need the inbox table.

The cost: you use `Assign` and manage which copy owns which partition yourself (or handle it carefully in rebalance callbacks).

For **Kafka-to-Kafka** steps, use the transactional producer: begin a transaction, produce the outputs, `SendOffsetsToTransaction`, commit. Many code samples miss one detail: **after an abort (cancel), move the consumer back to the last saved offsets** before the next loop.

If you do not, the consumer's position in memory has already moved past the records you just cancelled.

### Production guardrails

"And if we only manage one of these this week?" asks Meera.

"The test in the third box," says Anjali. "Send the same message twice, and count the charges. If the answer is two, it doesn't go live."

- [ ] `ReceiveAndDelete` and `autoAck: true` are not allowed for business messages. Any exception needs a written reason in the pull request.
- [ ] Every message has a **deterministic** `MessageId` built from the business event.
- [ ] Every consumer is idempotent: an inbox table with a unique key, or an action that is naturally idempotent. There is a test that **delivers the same message twice and checks for one side effect**.
- [ ] The inbox insert and the business write are in **one** transaction. The broker ack comes after the commit.
- [ ] Calls to outside systems carry an `Idempotency-Key` built from the business action.
- [ ] Ordering is per entity, never global, unless someone has approved the loss of speed.
- [ ] Consumers cope with wrong order: version checks, one-way state machines, tombstones.
- [ ] Service Bus: decide `requiresDuplicateDetection` and `requiresSession` **when you create** the queue (you cannot turn them on later). `MaxAutoLockRenewalDuration` is longer than the slowest handler.
- [ ] Kafka: `acks=all` **and** `min.insync.replicas=2`. Idempotent producer on. Partition count chosen for peak load at the start. Offsets kept longer than your longest quiet period.
- [ ] Inbox rows are kept longer than the longest possible redelivery or replay, then cleaned up in batches.
- [ ] `CorrelationId`, `causation-id` and trace information are on every message. Consumers read the trace information before doing anything else.

## Hands-on lab

Here you may lose as many messages as you like. No customer will write to you.

**Goal:** see at-most-once lose a message, at-least-once repeat one, and an inbox catch the repeat. RabbitMQ is the fastest way to *see* this.

```bash
docker run -d --name rabbit -p 5672:5672 -p 15672:15672 rabbitmq:4-management
# Management UI: http://localhost:15672  (guest / guest)
```

1. **At-least-once, live.** Write a consumer with manual ack that sleeps 10 seconds before the ack. Publish one message from the management screen. While the consumer sleeps, **stop the consumer process**. Watch the message go from *Unacked* back to *Ready* on the screen. Start the consumer again: it gets the same message. That is a redelivery.
2. **At-most-once, live.** Change the consumer to `autoAck: true` and do it again. Stop it while it sleeps. The queue is empty and the work never happened. This is how QuickCart lost 1,100 orders.
3. **Make it idempotent.** Add a SQLite or SQL Server container with an inbox table. Do step 1 again. The second delivery hits the unique key and is skipped. Count the side effects: exactly one.
4. **Break ordering.** Start two consumers on one queue. Publish `Placed` then `Cancelled` for the same order, with a random 0–2 second sleep in the handler. Run it ten times and count how often `Cancelled` is handled first.
5. **Fix ordering.** Create the queue with the `x-single-active-consumer` argument and repeat. Now only one consumer works at a time, and the order is correct. Notice that it is slower: that is the price of ordering.

> **Try this yourself:** do step 1 with a Service Bus dev namespace (or the Service Bus emulator; check its current status and feature support). Use `MaxAutoLockRenewalDuration = TimeSpan.Zero` and a handler that sleeps longer than the lock lasts. You will see the lock expire, and the message delivered to your second receiver while the first is still "working".

> **Mini-challenge:** in step 3, move the inbox insert into a *separate* transaction that commits **before** the work. Then stop the process between the two. What happens to the message?
>
> <details><summary>Answer</summary>
>
> It is marked as handled, but the work never happened, so it is lost. When it is delivered again, it hits the unique key and is skipped as a "duplicate". That is why rule 2 says *same transaction*.
>
> </details>

## Production war stories

Nobody did anything strange here. Somebody added partitions, somebody added pods, and somebody had a long weekend.

> **Production war story: adding partitions (incident K10).** In year 4, the analytics team increased the `orders.v1` topic from 60 to 120 partitions on a Wednesday afternoon. Two days later, support reported orders shown as "shipped" before "paid". Adding partitions changes `hash(key) % partitions`. So keys moved to new partitions while their earlier events were still waiting in the old ones. Two consumers handled the same order at the same time. **Lesson:** choose enough partitions for peak load at the start. If you must add more, finish the waiting events first. Also add a sequence number per key that the consumer checks. It would have found the problem in minutes, not days.

> **Production war story: 60 pods, 8 sessions (incident A3).** This was a load test before the first Black Friday. KEDA scaled the payments workers to 60 pods, but the speed did not change. The test data used 8 orders, so there were only 8 sessions, and sessions limit the parallel work. 52 pods had nothing to do. **Lesson:** use a realistic number of sessions in load tests, and set the autoscaler's maximum near the real number of orders active at once.

> **Production war story: the holiday reset (incident K5).** A Kafka consumer group did nothing over a long weekend. Its saved offsets expired after the default retention time. Then `auto.offset.reset=earliest` sent it back to the beginning: 40 million duplicate messages on Tuesday morning. Idempotent consumers absorbed every one of them. **Lesson:** keep offsets for at least 14 days, raise an alert when a group's saved offset disappears, and be glad you have an inbox table.

## Interview corner

Say your own answer aloud before you read ours. The second question is a small trap.

**Q: What does at-least-once delivery mean, and why is it the default?**
The broker promises that the message arrives, but it may deliver it more than once. This is because the consumer acks after the work, and an ack can be lost. It is the default because the other choice, at-most-once, loses messages silently. Duplicates are normal, so consumers must be idempotent. (More in [Interview bank · Foundational](#messaging-interview-foundational).)

**Q: Is exactly-once real?**
Inside Kafka, yes: read, process and write in one transaction. Across a broker and a database or an API, no. What you build is effectively-once: at-least-once plus an idempotent consumer with a deterministic key. (Follow-ups in [Interview bank · Intermediate and production](#messaging-interview-production).)

**Q: How do you guarantee ordering, and what does it cost?**
Choose the smallest unit that needs ordering (usually one entity) and use it as the key. That means a Kafka partition key, a Service Bus `SessionId`, or RabbitMQ single active consumer or consistent-hash routing. The cost:

- Kafka loses nothing across keys, but you cannot reduce partitions, and adding them moves keys.
- Service Bus limits parallel work to the active sessions.
- RabbitMQ single active consumer limits a queue to one worker.

**Q: One customer sends 100 times more traffic than everyone else. Design the ordering.**
First ask whether you need ordering per customer, or really per order. Per order usually solves it. If it truly is per customer, split the busy customer with a combined key and write down the weaker promise. Or give them their own topic. (Full answer in [Interview bank · Principal and system design](#messaging-interview-principal).)

**Q: Why must the idempotency key be deterministic?**
Because a retry must produce the same key. `Guid.NewGuid()` at send time gives each retry a new identity. Then neither duplicate detection nor your inbox can recognise it.

## Check your understanding

1. A consumer acks, then writes to the database, then crashes. Which guarantee did it pick?

<details><summary>Answer</summary>

At-most-once. The broker deleted the message at the ack, so the lost write is never tried again.

</details>

2. What can't the broker tell apart after a lost ack?

<details><summary>Answer</summary>

"Died before the work" from "died after the work, before the ack". So it delivers again, and you get a duplicate.

</details>

3. What happens if the idempotency key is `Guid.NewGuid()` created at send time?

<details><summary>Answer</summary>

Every retry gets a new key. So broker duplicate detection, your inbox and PayGate cannot recognise the repeat.

</details>

4. Analytics adds partitions to `orders.v1` on a busy afternoon. What breaks?

<details><summary>Answer</summary>

`hash(key) % partitions` changes. So an order's new events can go to a new partition while old ones are still waiting: one order, two consumers, wrong order (incident K10).

</details>

5. Service Bus sessions or Kafka partition keys for per-order ordering with saga state, retries and a DLQ?

<details><summary>Answer</summary>

Service Bus sessions: session state, `MaxDeliveryCount` and dead-lettering are built in. The price is that parallel work is limited by active sessions.

</details>

6. Your inbox insert and the business write are in one transaction. Do you still need a version check?

<details><summary>Answer</summary>

Yes. The inbox stops the same message being handled twice. It does nothing about an older, different message that arrives late. Versions or a one-way state machine handle that.

</details>

## Key takeaways

- One decision sits behind all delivery guarantees: **ack before the work (at-most-once) or after it (at-least-once)**. Business messages always use at-least-once.
- **Duplicates are normal.** Lost acks, expired locks, rebalances, retries, failovers and replays all cause them.
- **Exactly-once is real only inside a broker.** From start to end you build **effectively-once = at-least-once + idempotent consumer**.
- **Ordering always reduces parallel work.** Keep order for the smallest unit that needs it, and make that the key. Kafka partitions, Service Bus sessions and RabbitMQ single active consumer are three prices for the same thing.
- **Defend yourself against wrong order in several layers:** versions, one-way state machines and tombstones.
- **Idempotency keys are deterministic, saved in the same transaction as the work, and passed on** to outside APIs.
- **Correlation IDs, causation IDs and trace information travel inside every message.** If not, your traces end at the first queue.

## Next steps

- [Chapter 3 · The dual-write trap and the outbox](#messaging-outbox)
- [Chapter 8 · Poison messages, DLQs and sagas](#messaging-failures)
- [Chapter 4 · Azure Service Bus, the enterprise workhorse](#messaging-service-bus)

## Sources

- Microsoft Learn: [Service Bus message transfers, locks and settlement](https://learn.microsoft.com/azure/service-bus-messaging/message-transfers-locks-settlement) (PeekLock vs ReceiveAndDelete).
- Microsoft Learn: [Duplicate detection in Azure Service Bus](https://learn.microsoft.com/azure/service-bus-messaging/duplicate-detection).
- Microsoft Learn: [Message sessions in Azure Service Bus](https://learn.microsoft.com/azure/service-bus-messaging/message-sessions).
- Microsoft Learn: [Distributed tracing and correlation through Service Bus messaging](https://learn.microsoft.com/azure/service-bus-messaging/service-bus-end-to-end-tracing).
- Microsoft Learn: [Azure Monitor OpenTelemetry Distro for .NET](https://learn.microsoft.com/azure/azure-monitor/app/opentelemetry-enable).
- Apache Kafka documentation: [Message delivery semantics](https://kafka.apache.org/documentation/#semantics), idempotent producer and transactions.
- Confluent: [Exactly-once semantics in Apache Kafka](https://www.confluent.io/blog/exactly-once-semantics-are-possible-heres-how-apache-kafka-does-it/).
- RabbitMQ documentation: [Consumer acknowledgements and publisher confirms](https://www.rabbitmq.com/docs/confirms), [Single active consumer](https://www.rabbitmq.com/docs/consumers#single-active-consumer), [Streams and super streams](https://www.rabbitmq.com/docs/streams).
- W3C: [Trace Context](https://www.w3.org/TR/trace-context/).
- Martin Kleppmann, *Designing Data-Intensive Applications*, chapters 9 and 11 (ordering, exactly-once and idempotence in stream processing).
- Gregor Hohpe and Bobby Woolf, *Enterprise Integration Patterns*: Correlation Identifier, Idempotent Receiver, Message Sequence.
- Chris Richardson, microservices.io: [Idempotent consumer](https://microservices.io/patterns/communication-style/idempotent-consumer.html).
- Microsoft Learn: [Authenticate and authorise an application to access Service Bus entities](https://learn.microsoft.com/azure/service-bus-messaging/authenticate-application).
