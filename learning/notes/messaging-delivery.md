---
title: Chapter 2 · Delivery, ordering and idempotency
track: Messaging
date: 2026-12-01
summary: The three ideas every messaging system rests on, at-least-once delivery, per-key ordering and idempotent consumers, taught through the day QuickCart lost 1,100 orders, charged Ishita twice and shipped a cancelled order.
---

## In short

Every broker you will ever use makes the same deal with you: **"I will not lose your message, but I might give it to you twice, and I might give it to you out of order."** This chapter is about living with that deal. You will learn the one decision underneath all delivery guarantees (ack before or after the work), why "exactly-once" is a trap question, how a partition key or a session buys you ordering and what it costs, and how idempotency and correlation IDs turn a scary at-least-once world into one where repeats are harmless and every message can be traced.

> **Related tracks:** [Finance Domain: Ch 2 · Double-entry accounting and immutable ledger architecture](#fin-ledger); [Data Engineering: Ch 1 · ETL vs ELT, batch vs streaming and the medallion architecture](#de-elt-medallion).

These are the three pillars. Everything in chapters 3 to 11 stands on them.

## The production crisis

**Year 2. QuickCart now handles 200,000 orders a day.** After the lunchtime meltdown in [Chapter 1](#messaging-why), Tarun moved checkout to an asynchronous design: the API saves the order and drops an `OrderPlaced` message on an Azure Service Bus queue, and worker services pick it up. Checkout response times fell from 4 seconds to 180 milliseconds. Everyone celebrated. Naina bought cake.

Then came the Tuesday that taught QuickCart the three pillars, all in one afternoon.

**12:41.** A networking event in one availability zone causes about 90 seconds of packet loss between the worker pods and Service Bus. Nothing goes fully down. Connections stutter, a few health probes fail, Kubernetes restarts some pods. On the dashboards it looks like a blip. Nobody is paged.

**12:43.** Everything looks normal again. Tarun glances at the wall of green ticks, says "Azure hiccup", and goes back to his sandwich. Nobody writes it down.

**Thursday, 09:15.** The support inbox has 340 emails titled some version of "Where is my order?" The orders exist in the database with status `Confirmed`. They were never sent to the warehouse. Tarun digs into the fulfilment worker, written in a hurry in year 1, and finds this:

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

`ReceiveAndDelete` tells Service Bus to delete each message **the moment it is handed over**. When the pods were restarted mid-batch at 12:42, the messages they were holding were already gone from the broker. No error, no retry, no dead-letter queue. **1,100 orders evaporated** without leaving a single log line on the failure path.

**Thursday, 11:02.** Pallavi, the payments lead, forwards an email from a customer called Ishita:

> "I ordered one laptop (QC-20417, €1,249). My bank shows two charges of €1,249 from QuickCart on Tuesday at 12:42. Please explain."

The payments worker used the safer `PeekLock` mode. It received Ishita's `OrderPlaced`, called PayGate to capture €1,249, and PayGate said yes. Then it tried to tell Service Bus "done" (`CompleteMessageAsync`), and **that call died in the network blip**. The lock expired. Service Bus, reasonably, assumed the worker had failed and handed the message to another worker. That worker charged Ishita again.

**Thursday, 14:30.** A third ticket, from Manoj. He placed order QC-20488 at 12:41:58 and cancelled it at 12:42:01, three seconds later. He received the parcel anyway, and was charged. The cancellation and the original order went to two different worker instances. The instance holding `OrderPlaced` was briefly stalled by the blip; the instance holding `OrderCancelled` was idle. **The cancel was processed first** ("order QC-20488? never heard of it, ignore"), then the order was created and shipped.

**Thursday, 16:00. The war room.** Naina looks at three incident tickets on the screen.

"Three different bugs," says Tarun.

"No," you say. "Three faces of the same physics. We lost messages because we said 'done' before doing the work. We double-charged because we said 'done' after the work and the 'done' got lost. We shipped a cancelled order because we assumed messages arrive in the order they were sent. None of these is a Service Bus bug. Every broker on earth behaves this way. We have to design for it."

Naina: "Then teach us the rules. All of them."

> **Aha!** Notice that nothing crashed and no alert fired. Lost messages, duplicates and reordering are **silent** failures. They show up days later as customer emails and finance reconciliation gaps. That is why you design for them up front instead of debugging them afterwards.

## The core concept in plain English

### The one decision underneath everything

Every consumer does two things with a message:

1. **The work** (charge the card, send the pick list, write the row).
2. **The acknowledgement**, or *ack*: telling the broker "I am done, you can forget this message."

The broker keeps a message until it is acked. That is how it knows whether to give the message to someone else. So there is exactly **one** decision you make, and every delivery guarantee falls out of it:

> **Do you ack before the work, or after it?**

**The everyday analogy:** think of a restaurant kitchen. A ticket comes in. The chef can either spike the ticket *before* cooking (if the chef faints, nobody knows the dish was ever ordered) or spike it *after* the dish leaves the pass (if the chef faints after plating but before spiking, the next chef sees the ticket and cooks it again). There is no third option. You choose which failure you would rather have. Where the analogy breaks: a second plate of pasta is a nuisance; a second €1,249 capture is a refund, a complaint and a regulator's question. The kitchen picks by taste; you pick by what a repeat costs.

**The same order, both ways.** Here is Ishita's QC-20417 at 12:42 under each choice, with the pod killed at the worst possible moment:

| Choice | The pod dies after... | What the broker does next | What Ishita sees |
|---|---|---|---|
| Ack **before** the work | The ack, before the capture | Nothing: the message is already deleted | No charge, no laptop, no email. A "where is my order?" ticket on Thursday |
| Ack **after** the work | The capture, before the ack | Redelivers when the lock expires | Two charges, unless the consumer is idempotent |

You can engineer away the second row's problem with a key. The first row leaves no trace to engineer against. That is why business messages always take the second row.

> **Boundary check:** this one decision covers the hop between the broker and **one** consumer. It says nothing about the producer's hop (did the send really land?) or about the database write inside the work. Each hop makes its own ack-before-or-after choice, and the end-to-end guarantee is only as strong as the weakest hop.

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

That is exactly what `ReceiveAndDelete` did to 1,100 QuickCart orders. At-most-once is legitimate for **telemetry, metrics and cache-invalidation hints**: anything where losing 0.01% is genuinely fine *and you have measured that it is fine*. It is never acceptable for orders, payments or anything a customer will ask about.

**The everyday analogy:** a leaflet pushed through a letterbox. The moment it drops through the slot, the person delivering it has moved on. If the dog eats it, nobody will ever know, and for a pizza menu that is fine. You would never send a court summons that way.

**A legitimate at-most-once flow at QuickCart.** The product pages send a "price changed for SKU LAP-15" hint to every web pod so they drop the cached price. Suppose 10,000 hints an hour (illustrative) and the pods lose 1 in 10,000 during restarts. The cost of a lost hint is one stale price for at most 60 seconds, because the cache entry expires anyway. Measured, bounded, harmless: that is what earns a flow the right to ack first.

> **Boundary check:** at-most-once is only safe when **something else** repairs the loss: a TTL, the next periodic update, a reconciliation job. If nothing would ever notice or repair a lost message, you have not chosen at-most-once; you have chosen "silently wrong".

**Edge cases and exceptions:**

- **Prefetch plus `ReceiveAndDelete`.** Prefetched messages are already deleted from the broker while they sit in the client's memory. A pod restart loses the whole prefetch buffer, not just the one in flight. Never combine the two for anything you care about.
- **Kafka auto-commit with a slow handler.** Auto-commit commits the offsets returned by `poll`, on a timer, whether or not your handler has finished. A crash mid-batch skips records you never processed. Turn auto-commit off for business topics.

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
    Note over PG: Ishita is charged twice
```

You can no longer lose a message. But you have bought a new problem: the gap between "work done" and "ack received". Concretely: the card is charged at 12:42:00.000, the ack is sent at 12:42:00.050, the network drops the ack at 12:42:00.030. **The broker cannot tell the difference between "the consumer died before the work" and "the consumer died after the work but before the ack".** That ambiguity is not a bug anyone can fix. It is a property of sending messages over a network.

> **Aha!** At-least-once is not a fallback mode that kicks in when things go wrong. It is **the design** of Service Bus, Kafka and RabbitMQ. Duplicates are normal operation. If your consumer is not safe to run twice, it is already broken; it just has not been noticed yet.

Duplicates come from more places than crashes:

| Cause of a duplicate | Example |
|---|---|
| Ack lost on the network | Ishita's double charge |
| Lock or visibility timeout expired | Service Bus PeekLock lock ran out while the work was still going |
| Consumer crashed after work, before ack | Pod OOM-killed or evicted mid-message |
| Consumer group rebalance | Kafka moved a partition before the offset was committed |
| Producer retry | The send succeeded but the confirmation timed out, so the producer sent again |
| Broker failover | A replica took over and redelivered unacked messages |
| Offsets expired or reset | Kafka group idle over a holiday restarts from the beginning |
| Manual replay | Someone resubmitted the dead-letter queue |

**The everyday analogy:** a courier delivering a parcel that needs a signature. If the signature doesn't reach the depot's system, the depot assumes the parcel never arrived and sends another van tomorrow. You end up with two identical boxes on your doorstep. Annoying, but nothing was lost. Where the analogy breaks: the courier's second van comes **after** the first. A broker's redelivery can arrive **while the first worker is still working**, because an expired lock doesn't stop the first worker. Your duplicates can be simultaneous, not just sequential.

> **Boundary check:** at-least-once promises the message reaches **a** consumer at least once while it is retained. It does not promise that your handler **succeeds**, that it runs only once, or that it runs in order. After `MaxDeliveryCount` (Service Bus) or a delivery limit (RabbitMQ quorum queues) the broker stops trying and dead-letters, so "at least once" really means "at least once, at most N times, then a human".

**Edge cases and exceptions:**

- **Concurrent duplicates.** A lock expires mid-handler and two workers process one message at once. A unique key still saves you: the second insert waits, then fails. A "check then insert" without a unique constraint does not.
- **Duplicates that arrive late.** The redelivery of message 3 can land after message 4 was processed. Idempotency handles the repeat; only versions (below) handle the lateness.

> **Mini-challenge:** the payments worker's lock duration is 60 seconds and PayGate sometimes takes 70 seconds to answer during its own incidents. Lock renewal is switched off. What happens to an order during one of PayGate's bad minutes, and which two settings would you change?
>
> <details><summary>Answer</summary>
>
> At second 60 the lock expires and a second worker receives the same order while the first is still waiting on PayGate. Both call PayGate, so without an idempotency key the customer is charged twice. Turn on lock renewal (`MaxAutoLockRenewalDuration` above the slowest realistic call), and give the PayGate call a timeout shorter than that, so a stuck call fails cleanly instead of outliving its lock.
>
> </details>

### Exactly-once: the myth and the careful version

"Can we just turn on exactly-once?" Tarun asks. It is the right question and it has a precise answer.

**Where exactly-once is real.** Kafka's transactional producer gives exactly-once **inside Kafka**: reading from an input topic, writing to an output topic and committing the input offset all land atomically, or none of them do. That is a genuine, well-engineered guarantee, and it is perfect for Kafka-to-Kafka stream processing.

**Where it is not real.** Exactly-once across Kafka *and* your database, or Service Bus *and* PayGate, or RabbitMQ *and* an email provider. Two independent systems cannot commit atomically without a distributed transaction protocol, and nobody runs those across a broker and a payment API (Chapter 3 explains why).

So the honest formula, the one to say in interviews and design reviews, is:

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

The broker may hand you the same message five times. Your consumer checks a key, sees it has already done the work, and skips. **The side effect happens once.** It is boring, and it works.

> **Watch out!** "Does your system do exactly-once?" is a trap question in interviews. A flat "yes, Kafka has exactly-once" is the wrong answer. The right answer **names the boundary**: exactly-once inside the broker, effectively-once end to end, and here is the idempotency key that makes it true.

**In plain English:** nobody can stop a message arriving twice. What you can stop is the **effect** happening twice. Exactly-once is a property of the outcome, earned by the consumer, not a switch on the broker.

**The everyday analogy:** a bank cashier handed the same cheque twice. The cashier can't stop you walking up to the counter again. But the first time, they stamp the cheque number in the ledger as "PAID". The second time, they look it up, see the stamp, and hand it back. The stamp is the inbox row. The cheque number is the message ID.

> **Boundary check:** Kafka's transactional exactly-once covers records and offsets **inside Kafka**, and only for consumers reading with `isolation.level=read_committed`. Anything the processing step does outside Kafka, such as an email, a PayGate call or a database write, is not part of the transaction and can still happen twice when a transaction aborts and retries.

**Edge cases and exceptions:**

- **Readers that ignore transactions.** A consumer left on the default `read_uncommitted` sees records from aborted transactions. Your exactly-once pipeline then looks like at-least-once to that reader. Set `read_committed` on every downstream consumer of a transactional topic.
- **Zombie producers.** A paused instance wakes up after its replacement has taken over. Kafka fences it by `transactional.id` and epoch, so it can't commit. That fencing only works if the `transactional.id` is stable per input partition or per instance, not random per start.

### Ordering: what goes wrong without it

Manoj's order shows the problem perfectly. Two messages, sent in order:

```
1. OrderPlaced     { orderId: QC-20488 }   12:41:58
2. OrderCancelled  { orderId: QC-20488 }   12:42:01
```

You run ten consumer instances for throughput. Message 1 goes to instance A, message 2 goes to instance B. A is slow for a moment, B is idle, so **B finishes first**. Every message was delivered exactly as promised. Nothing crashed. You still shipped a cancelled order.

Ordering is not about delivery. It is about **sequence**.

**The everyday analogy:** you post two letters to your bank on the same morning: "Please pay this month's rent to my landlord", then, an hour later, "Cancel that, I paid in cash." Two different postmen, two different sorting offices. If the cancellation is opened first, the clerk shrugs ("cancel what?") and files it. Then the transfer is opened and processed. Both letters arrived. The bank still did the wrong thing.

> **Boundary check:** a broker can only preserve the order it was **given**. If two checkout API instances publish events for the same order, or the producer retries a failed send after sending the next one, the order in the queue is already wrong before any consumer touches it. Ordering starts at the producer.

**Edge cases and exceptions:**

- **Timestamps are not order.** Sorting by `CreatedAt` across machines trusts clocks that drift by milliseconds or more, and Manoj's two events were three seconds apart on different pods. Use a per-entity sequence number assigned by one writer.
- **Producer retries.** A Kafka producer with several requests in flight can reorder on retry unless idempotence is on, which keeps order per partition. A Service Bus sender that retries message 1 after message 2 succeeded has reordered them; send sequentially per entity if order matters.

### Why a key gives you ordering

The fix is to make sure both messages for QC-20488 are handled by **the same worker, one after the other**. Every broker does this differently, but the idea is identical: *group related messages, then let only one worker touch a group at a time.*

**The everyday analogy:** think of supermarket tills. Everyone in *your* queue is served in order. Four tills run at the same time, so the shop is fast. You are only ever waiting for the people in front of you, not for the other queues. A **key** (the order ID) decides which till you join, and you always join the same one.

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

Three facts combine into the guarantee:

1. **The key always picks the same lane.** QC-20488 hashes to lane 1 every time.
2. **A lane is read in order.** Messages are appended and read back in sequence.
3. **One lane belongs to exactly one worker at a time.** Nobody else can overtake.

And here is the beautiful part: QC-20455 is in lane 0, processed by worker A **at the same time**. You get ordering *within* each order and full parallelism *across* orders.

Where the till analogy breaks: in a shop you may hop to a shorter queue. Here you must never. The moment a message for QC-20488 "hops" to another lane, the guarantee is gone, which is exactly what partition expansion does (incident K10, below).

**Manoj's order, replayed with sessions.** Both messages carry `SessionId = QC-20488`:

| Time | Worker A (holds session QC-20488) | Worker B |
|---|---|---|
| 12:41:58 | Receives `OrderPlaced`, starts work | Busy with QC-20455 |
| 12:42:01 | Still working (the blip slows it) | `OrderCancelled` for QC-20488 **is not offered to B**: the session is locked by A |
| 12:42:04 | Completes `OrderPlaced`, receives `OrderCancelled` | |
| 12:42:05 | Cancels the order before it reaches the warehouse | |

The cancellation waited three seconds. Manoj got his refund instead of a parcel.

> **Boundary check:** the guarantee is "in order, one at a time, **per key**". It is not "in order across keys", and it holds only while the key-to-lane mapping stays fixed and only one worker owns a lane. Change the partition count, or let two consumers share a lane, and it silently stops being true.

**Edge cases and exceptions:**

- **Head-of-line blocking.** If `OrderPlaced` for QC-20488 keeps failing, `OrderCancelled` waits behind it forever. Ordering and retries fight; a poison message wedges the whole lane. [Chapter 8](#messaging-failures/h-the-wedged-partition-skip-park-or-stop-the-line) covers skip, park or stop.
- **Ownership moves.** A Kafka rebalance or an expired session lock hands the lane to a new worker, which restarts from the last committed position. Order survives, but the last few messages are processed again, so idempotency is still required.

### Choose the smallest unit that needs ordering

| Kind of ordering | Example | Realistic? |
|---|---|---|
| **Global** | Every message in the whole system in one sequence | Almost never. It means one lane, one worker, no parallelism. |
| **Per entity** | All events for order QC-20488 in sequence | Yes. This is what people mean 95% of the time. |
| **None** | Independent events (page views, emails) | Yes, and it is the cheapest. Take it whenever you can. |

> **Aha!** Ordering always costs parallelism. So the design question is never "do we need ordering?" It is **"what is the smallest unit that needs to be ordered?"** Usually it is one order, one account or one device. Make that your key and pay for ordering only there.

**What the choice is worth, in numbers.** Say each order event takes 50 ms to handle (illustrative). One global lane caps you at about 20 events a second, whatever you spend on pods. Per-order keys across 32 partitions or sessions lift that ceiling to about 640 a second, and you can raise it further by adding lanes. At QuickCart's year-2 peak, global ordering isn't a design choice; it's an outage.

> **Boundary check:** per-entity ordering assumes the entities are independent. When a rule spans entities ("a customer may have at most three unpaid orders"), per-order keys can't enforce it, because two orders for one customer run in parallel. Enforce cross-entity rules where the data lives (a database constraint or a single owning service), not through message order.

> **Mini-challenge:** QuickCart's loyalty service awards points on `OrderPaid` and removes them on `OrderRefunded`. The team proposes keying the loyalty stream by `customerId` "because points belong to the customer". Is per-customer ordering really needed, or would per-order do?
>
> <details><summary>Answer</summary>
>
> Per-order is enough if the points arithmetic is per order: award for order O, then reverse for order O. Those two events share an order ID. Two different orders for the same customer can be applied in any order, because adding 100 and subtracting 40 gives the same balance either way. Per-customer ordering would only be needed if a rule depends on the running balance, such as "never let the balance go negative", and then the cheaper fix is often to check that rule in the database update rather than through ordering.
>
> </details>

### The whale customer problem

Year 3 will bring QuickCart a B2B customer, an office-supplies reseller that places 40% of all orders through the API. If you key by `customerId`, all of that traffic lands in one lane. That lane's worker saturates while the others sit idle. Lag on one partition, low CPU everywhere. This is called **partition skew** or a **hot key**.

The fixes, in the order you should try them:

1. **Question the requirement.** Most "we need ordering per customer" requirements are really "we need ordering per order". Key by `orderId` and the problem disappears. This is the cheapest fix and it is usually available.
2. **Composite key with bounded sub-sharding.** If customer-level ordering is truly needed, split the whale across N lanes: key = `customerId:shard` where `shard = hash(orderId) % 16` for the whale only. Ordering now holds per (customer, shard). That is a real relaxation, so it must be an agreed, documented trade, never a silent one.
3. **Isolate the whale.** A dedicated topic and consumer fleet for the hot tenant. Limits the blast radius, adds routing complexity.

The three fixes, as the questions to ask in order:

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

**The everyday analogy:** a coach party of sixty arrives at a motorway service station and all of them join till 3, because their tour guide said so. Tills 1, 2 and 4 sit idle. The fix is not more tills; it's telling the coach party they may use any till, or opening a till just for them.

**The arithmetic of skew.** With 32 lanes and even keys, each lane carries about 3% of traffic. Key by customer with the reseller at 40%, and one lane carries at least 40%. Its worker needs nearly 13 times the capacity of an average lane, and autoscaling can't help: adding pods adds lanes nobody uses. Sub-sharding the whale across 16 lanes brings each of its lanes down to 2.5%, close to the rest.

> **Boundary check:** sub-sharding trades away exactly what you asked for. With `customerId:shard`, two orders from the reseller in different shards can be processed in either order. That's fine for anything that is really per order, and wrong for anything that is really per customer, such as a credit limit.

**Edge cases and exceptions:**

- **Promoting a customer to "hot".** The day a customer joins the hot list, its new events get composite keys while older events still sit in the old lane. For a short window the two can overtake each other. Make the switch at a quiet moment, or let in-flight events drain first.
- **Hot keys you didn't predict.** A flash sale can make one SKU or one order ID hot for an hour. Watch per-partition lag, not just total lag, so you see skew as it starts.

### A safety net: make consumers tolerant of disorder

Keys and sessions give you order *inside the broker*. But orders can still get scrambled by a producer bug, a replay, a partition expansion or a second producer. So the best teams add a **second line of defence in the consumer**:

- **State machines that ignore backward moves.** If an order is already `Cancelled`, a late `OrderPlaced` is ignored. If it is `Shipped`, a late `PaymentCaptured` changes nothing.
- **Version or sequence numbers per entity.** Each event carries `orderVersion: 7`. The consumer stores the last version it applied and ignores anything lower or equal.
- **Tombstones for deletes.** If `OrderCancelled` arrives for an order you have never seen, store a "cancelled" marker so that the late `OrderPlaced` finds it and stops.

Manoj's order would have been saved by the tombstone alone.

**The everyday analogy:** a hospital chart. A nurse handed a note saying "start the drip" checks the chart first. If the chart already says "drip stopped by the consultant at 14:00", a note written at 13:30 is old news, whatever time it reached the ward.

**Manoj's order with a tombstone and versions:**

| Arrives | Event | Version | Stored view before | Decision | Stored view after |
|---|---|---|---|---|---|
| 1st | `OrderCancelled` | 2 | none | Unknown order: store a tombstone | `Cancelled`, version 2 |
| 2nd | `OrderPlaced` | 1 | `Cancelled`, v2 | 1 is not above 2: ignore | `Cancelled`, version 2 |

No pick list is ever sent. The warehouse never hears of QC-20488.

> **Boundary check:** versions only work if **one writer** assigns them for each entity, usually the service that owns the order. If two services both increment `orderVersion`, you get two different "version 7"s, and the consumer will throw one of them away.

**Edge cases and exceptions:**

- **Gaps.** Version 5 arrives and the stored view is at 3. Either park the event briefly and wait for 4, or fetch the current state from the owner. Don't silently apply 5 if 4 changes the meaning.
- **Tombstones pile up.** A cancel for an order that never arrives leaves a tombstone forever. Give tombstones an expiry longer than your longest redelivery or replay window.

### Idempotency: making repeats harmless

**Idempotent** means doing something twice has the same effect as doing it once. A lift call button is idempotent: pressing it five times does not summon five lifts. A vending machine is not: pressing "buy" twice gives you two cans and charges you twice.

There are two ways to get it:

| Approach | How it works | Example | Strength |
|---|---|---|---|
| **Natural idempotency** | Design the operation so a repeat changes nothing | `SET status = 'Shipped'`, `INSERT ... WHERE NOT EXISTS`, upsert by key, state machine that ignores repeats | Strongest. No extra store. Use whenever you can. |
| **Artificial idempotency** | Remember which messages you have processed, skip repeats | Inbox table with a unique key on `MessageId` | Works for anything, including "subtract 50 from the balance" |

Natural idempotency examples:

- `UPDATE stock SET reserved = 3 WHERE sku = 'LAP-15'` is idempotent. `UPDATE stock SET reserved = reserved + 1` is not.
- `UPDATE orders SET status = 'Captured' WHERE id = @id AND status = 'AwaitingPayment'` is idempotent: the second run matches zero rows.
- Sending a pick list keyed by order ID to a warehouse API that upserts is idempotent. Appending a line to a CSV is not.

> **Boundary check:** idempotent is not the same as order-safe. `SET status = 'Shipped'` is harmless twice in a row, but a duplicate that arrives **after** `SET status = 'Delivered'` moves the order backwards. Natural idempotency handles repeats; only versions or a one-way state machine handle late repeats.

> **Mini-challenge:** which of these handlers is safe to run twice? (a) `UPDATE stock SET reserved = reserved - 1 WHERE sku = @sku`; (b) send a "your order has shipped" email; (c) upsert the row for order QC-20417 in the search index with the full order document.
>
> <details><summary>Answer</summary>
>
> Only (c). (a) releases two units on a repeat; it needs an inbox or a per-order reservation row instead of a counter. (b) sends two emails; record the send under a key such as `QC-20417:shipped-email` first, or pass that key to an email provider that dedupes. (c) writes the same document twice, which is harmless, as long as a late older version can't overwrite a newer one.
>
> </details>

### The rules for idempotency keys

1. **The key must be deterministic.** Derive it from the business event: `QC-20417:OrderPlaced`, `QC-20417:capture`. Never `Guid.NewGuid()` at send time: a retry generates a new GUID and defeats the whole mechanism.
2. **Record the key and do the work in the same transaction.** If they can drift apart, they will. Record first in a separate transaction and crash, and you have marked work "done" that never happened, which is strictly worse than a duplicate.
3. **When the work is an external call, pass the key downstream.** PayGate (like most serious payment providers) accepts an `Idempotency-Key` header. Send `QC-20417:capture` and PayGate itself refuses to capture twice.
4. **Keep keys longer than your longest redelivery window.** That includes DLQ replays and Kafka offset resets, so think days or weeks, not minutes.

**Edge cases and exceptions:**

- **One order, several of the same action.** A second, partial refund on QC-20417 must not collide with the first. Key the **action instance**, such as `QC-20417:refund:2`, where the number comes from your own refunds table, not a timer.
- **Same key, different body.** A retry that reuses the key with a changed amount is a bug. Many payment providers reject it (check yours); store a payload hash in your inbox to spot it too.

### Where to store "already processed"

| Store | How | Good for | Watch out |
|---|---|---|---|
| **SQL inbox table** (Azure SQL, PostgreSQL) | `INSERT` the message ID into a table with a unique index, **in the same transaction** as the business write | The default. Atomic with your work. | Needs cleanup of old rows |
| **Cosmos DB conditional create** | `CreateItemAsync` with `id = messageId`; a 409 Conflict means "seen it". Use a transactional batch with the business write in the same partition | Cosmos-based services, global multi-region dedupe | Atomic only within one logical partition |
| **Redis `SET key value NX EX ttl`** | First writer wins; the key expires after the TTL | Fast pre-check, side effects that are not in a database | **Not atomic with your database.** A crash between Redis and the DB breaks it. Use as an accelerator, not the only guard. |
| **Broker duplicate detection** | Service Bus drops a resend with the same `MessageId` inside the window | Producer retries | Only inside the window; does nothing for consumer-side redelivery |
| **In-memory cache** | A `HashSet` in the worker | Nothing serious | Lost on restart, not shared across instances |

### Correlation IDs and causation IDs across async boundaries

In a synchronous call chain, a stack trace tells you what led to what. In a messaging system there is no stack. A message is published, sits in a queue for 3 seconds or 3 hours, and is processed by a different process on a different machine. To follow Ishita's checkout you need **IDs that travel with the message**.

**The everyday analogy:** think of a letter with a reference number. Every reply quotes "your ref" and "our ref", so anyone can reconstruct the conversation from the filing cabinet. Where the analogy breaks: letters form a chain, but messages fan out. One `OrderPlaced` causes three messages in three services, so causation is a tree, and the trace is only complete if every branch copies the IDs.

| ID | Question it answers | Example | Lives in |
|---|---|---|---|
| **MessageId** | "Have I seen this exact message before?" | `QC-20417:OrderPlaced` | Service Bus `MessageId`, Kafka header, RabbitMQ `message_id` |
| **CorrelationId** | "Which business flow does this belong to?" | `checkout-QC-20417` (every message in Ishita's checkout shares it) | Service Bus `CorrelationId`, RabbitMQ `correlation_id`, Kafka header |
| **CausationId** | "Which message caused this one?" | `PaymentCaptured` has causation `QC-20417:OrderPlaced` | Application property / header |
| **traceparent** (W3C Trace Context) | "Which distributed trace and span?" | `00-4bf92f35...-00f067aa...-01` | `Diagnostic-Id` / `traceparent` application property, Kafka header, RabbitMQ header |

```mermaid
flowchart TB
    A["Checkout API<br/>starts trace T1<br/>CorrelationId checkout-QC-20417"] --> M1["OrderPlaced<br/>MessageId QC-20417:OrderPlaced<br/>traceparent T1"]
    M1 --> PAY["Payments worker<br/>continues trace T1"]
    PAY --> M2["PaymentCaptured<br/>CausationId QC-20417:OrderPlaced<br/>same CorrelationId"]
    M1 --> INV["Inventory worker<br/>continues trace T1"]
    M2 --> SHIP["Shipping worker<br/>continues trace T1"]
    SHIP --> M3["ShipmentCreated<br/>CausationId PaymentCaptured"]
```

With these four IDs, one query in Application Insights shows Ishita's whole checkout: API, both payment attempts, the duplicate that was dropped, the shipment. Chapter 4 of the Services track covers the tracing side in depth ([Observability and correlation IDs](#services-observability)); here we focus on getting the IDs **into and out of messages**.

> **Watch out!** The most common way to break a trace is a consumer that starts processing without reading the incoming `traceparent`. The trace stops at the queue, and the dashboard shows two unrelated halves. Always extract the context on receive and start your span as its child.

**Edge cases and exceptions:**

- **Batches.** A consumer that handles 50 messages in one go has 50 parents. A single parent would hide 49 of them; OpenTelemetry's answer is one span with **links** to each message's context.
- **Baggage leaks.** Trace baggage travels to every downstream service and often to third parties. Never put customer data in it; IDs only.

## How Service Bus, Kafka and RabbitMQ handle it

Same physics, three different toolkits.

### Delivery semantics

| | Azure Service Bus | Apache Kafka / Event Hubs | RabbitMQ |
|---|---|---|---|
| **How the ack works** | PeekLock: `Complete`, `Abandon`, `DeadLetter`, `Defer` per message | Commit the offset (a bookmark) per partition | `basic.ack` / `basic.nack` per delivery tag |
| **At-most-once mode** | `ReceiveAndDelete` | Commit offset before processing (or auto-commit with a slow handler) | `autoAck: true` |
| **At-least-once mode** | `PeekLock` and complete after the work (the default) | Disable auto-commit, commit after the work | Manual ack after the work |
| **What triggers redelivery** | Lock expiry, `Abandon`, receiver crash, lost `Complete` | Uncommitted offset after crash or rebalance | Channel or connection closed with unacked messages, `nack` with requeue |
| **Exactly-once claim** | None beyond duplicate detection on send | Yes, **inside Kafka**, with transactions | None |
| **Built-in redelivery limit** | `MaxDeliveryCount`, then automatic dead-lettering | None; you build it | Quorum queues: `x-delivery-limit` |

### Ordering

| | Azure Service Bus | Apache Kafka / Event Hubs | RabbitMQ |
|---|---|---|---|
| **Mechanism** | **Sessions**: set `SessionId = orderId`; one receiver locks a session and gets its messages in order | **Partition key**: same key, same partition, one consumer per partition in a group | **Single active consumer** on a queue, or the **consistent-hash exchange** to shard by key across queues, or **super streams** (partitioned streams) |
| **What it costs** | Concurrency is capped by the number of **active sessions**, not messages or pods | Nothing within the partition count; different keys run in parallel | Single active consumer: a hard throughput ceiling of one worker per queue |
| **Extra superpower** | **Session state**: a small blob stored per session, so a crashed worker resumes a saga where it left off | Ordering is free, and replay keeps the order | Flexible routing decides which keys share a queue |
| **Classic way to break it** | Load testing with 8 sessions and 60 pods (incident A3) | **Adding partitions** remaps keys (incident K10) | A second consumer added "for throughput" to an ordered queue |

### Deduplication

| | Azure Service Bus | Apache Kafka / Event Hubs | RabbitMQ |
|---|---|---|---|
| **Built-in dedupe** | **Duplicate detection**: drops a message whose `MessageId` was already seen within the history window (configurable from 20 seconds to 7 days; must be enabled when the queue or topic is created) | **Idempotent producer**: the broker drops repeat writes from the same producer session to the same partition (sequence numbers) | None in core RabbitMQ |
| **What it protects against** | Producer retries and outbox relays resending | Producer retries after network errors | Nothing; build it in the consumer |
| **What it does NOT protect against** | Consumer redelivery after a lost `Complete`; resends after the window | Consumer redelivery; a producer restart (new producer ID) unless transactional | Everything |
| **Conclusion** | Nice extra net. Still need an idempotent consumer. | Nice extra net. Still need an idempotent consumer. | Idempotent consumer is the only net. |

### Correlation

| | Azure Service Bus | Apache Kafka / Event Hubs | RabbitMQ |
|---|---|---|---|
| **Message ID** | `MessageId` property | Header you define, e.g. `message-id` | `BasicProperties.MessageId` |
| **Correlation** | First-class `CorrelationId` property (also filterable) | Header | `BasicProperties.CorrelationId` |
| **Trace context** | The Azure SDK writes the `Diagnostic-Id` application property (W3C format) and can emit OpenTelemetry spans | Inject `traceparent` into record headers yourself (or via instrumentation libraries) | Headers; RabbitMQ.Client 7 adds activity support, check the current OpenTelemetry package |

### The verdict

| Need | Best fit | Why | Trade-off |
|---|---|---|---|
| Per-order ordering at high throughput | **Kafka / Event Hubs** | Ordering costs no parallelism across keys | Partition count is a one-way decision; skew from hot keys |
| Per-order ordering with workflow state and retries | **Service Bus sessions** | Session state, `MaxDeliveryCount`, DLQ and scheduling built in | Concurrency capped by active sessions |
| Strict ordering on a small, simple flow | **RabbitMQ single active consumer** | Easiest to reason about | One worker per queue |
| Producer-side dedupe for free | **Service Bus** duplicate detection or **Kafka** idempotent producer | Both remove retry duplicates at the broker | Neither removes consumer-side duplicates |
| End-to-end effectively-once | **Any of them** + idempotent consumer | The consumer is where correctness lives | You write and test the inbox |

> **Mini-challenge:** Tarun says, "We turned on Service Bus duplicate detection with a seven-day window, so we can drop the inbox table." Ishita's double charge happened again the following month. Why?
>
> <details><summary>Answer</summary>
>
> Duplicate detection drops repeated **sends** with the same `MessageId`. Ishita's duplicate was a **redelivery** of one message after a lost `Complete`; there was only ever one send. Broker dedupe protects the producer's side; the inbox protects the consumer's side. You need both.
>
> </details>

## The Azure and C# implementation

QuickCart's fix had seven parts. For each one: the algorithm in plain English, then the code. All code is **shape only — check names against the package version you install** (`Azure.Messaging.ServiceBus`, `Azure.Identity`, `Confluent.Kafka`, EF Core 8+).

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

**The algorithm:**

1. Build the message ID from the business event: `{orderId}:{eventType}`.
2. Set `CorrelationId` to the business flow (`checkout-{orderId}`).
3. Set `SessionId` to the ordering unit (the order ID).
4. Put a schema version in an application property, so consumers can route before deserialising.
5. Let the SDK add the trace context; keep your own `causation-id` property for the message that caused this one.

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

> **Watch out!** If you ever retry a send by building a *new* message object, make sure the new object gets the *same* `MessageId`. A "retry" with a fresh ID is a brand-new message as far as duplicate detection is concerned.

### 2. The idempotent consumer with an EF Core inbox

**The algorithm:**

1. Receive the message in PeekLock mode.
2. Open one database transaction.
3. Insert the `MessageId` into the `InboxMessages` table, which has a unique primary key.
4. If the insert fails on the unique key, the message was already processed: roll back, complete the message, stop.
5. Otherwise, do the business work in the **same** transaction.
6. Commit.
7. Only then complete the message with the broker.
8. If the process dies between 6 and 7, the message is redelivered, step 4 catches it, and nothing happens twice.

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

> **Aha!** The unique index is the entire mechanism. There is no clever algorithm: the database refuses the second insert, and that refusal *is* your exactly-once side effect.

### 3. Pass the key to PayGate

When the side effect is an HTTP call, no local transaction can cover it. So you push the idempotency key **across the boundary**.

**The algorithm:**

1. Derive the key from the business action: `QC-20417:capture`.
2. Send it as an `Idempotency-Key` header on every attempt, including retries.
3. PayGate stores the key with the result. A repeat with the same key returns the stored result instead of charging again.
4. Record the capture result in your database with the same key (unique), so your own records stay single too.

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

> **Real-world scenario:** with this one header, Ishita's second delivery would have reached PayGate, PayGate would have answered "already captured, here is the original receipt", and the worker would have recorded nothing new. One header, one line of code, zero refunds.

Ishita's Tuesday, replayed with the header in place:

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
    Note over PG: One charge. Ishita pays once.
```

### 4. Per-order ordering with Service Bus sessions

**The algorithm:**

1. Create the queue with sessions required and duplicate detection on (both must be set at creation time).
2. Every message for one order carries `SessionId = orderId`.
3. A session processor locks one session at a time per slot, and receives that session's messages in order.
4. Store small saga progress in **session state** so a crashed worker resumes instead of restarting.
5. Size `MaxConcurrentSessions` and the number of pods to the realistic number of **concurrently active orders**, not to the message rate.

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

> **Watch out!** Sessions cap concurrency at the number of active sessions. QuickCart's first load test used 8 test orders and 60 pods: 52 pods sat idle while the backlog grew (incident A3). Load-test with realistic session cardinality, and cap the autoscaler near the real number of concurrent orders.

> **Mini-challenge:** in the session handler above, the pod dies after `SetSessionStateAsync` but before `CompleteMessageAsync`. What does the next worker see, and what must `handler.ApplyAsync` therefore do?
>
> <details><summary>Answer</summary>
>
> The session state already records the step as done, but the message comes back, because it was never completed. So `ApplyAsync` receives a message whose effect the progress object already contains. It must recognise that (for example, the progress holds the last applied message ID or version) and return the progress unchanged. Session state and settlement are two separate writes, so the handler still has to be idempotent.
>
> </details>

### 5. A keyed Kafka producer (for the analytics stream in Chapter 5)

**The algorithm:**

1. Create one producer per process and reuse it.
2. Turn on idempotence and `acks=all`; on the broker, set `min.insync.replicas=2`.
3. Key every record by the ordering unit (`orderId`), never by a random value.
4. Put the message ID, correlation ID and trace context in **headers**, so a consumer can dedupe before deserialising.
5. Await the delivery report. A record sitting in the client's memory buffer is not sent.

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

For the whale customer, the key becomes a composite only when you have agreed to relax ordering:

```csharp
string KeyFor(Order o) => _hotCustomers.Contains(o.CustomerId)
    ? $"{o.CustomerId}:{XxHash32.HashToUInt32(Encoding.UTF8.GetBytes(o.Id)) % 16}"  // 16 ordered lanes for the whale
    : o.Id;                                                 // everyone else: per-order ordering
```

> **Watch out!** `string.GetHashCode()` is randomised per process in .NET. Use a stable hash (for example `XxHash32` from `System.IO.Hashing`, as above) whenever the result must be the same across machines and restarts. With `GetHashCode()`, two producer pods would put the same order in different shards, and per-order ordering for the whale would quietly break.

### 6. A consumer that survives disorder anyway

**The algorithm:**

1. Every event carries the entity's version (`orderVersion`), incremented by the producer on each change.
2. The consumer stores the last applied version per entity.
3. If the incoming version is less than or equal to the stored one, skip it (a duplicate or a late arrival).
4. If it is more than one ahead, you have a gap: either wait (park it briefly) or fetch the current state from the owning service.
5. Treat state transitions as a one-way state machine: late "earlier" events never move state backwards.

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

The one-way state machine in that code, drawn out:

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

**The algorithm:**

1. On publish, the current `Activity` (span) is serialised into the message as `traceparent` (the Azure SDK does this for Service Bus via `Diagnostic-Id`; for Kafka and RabbitMQ you inject it yourself).
2. On receive, extract the context from the message and start a **consumer span** whose parent is the producer span.
3. Copy `CorrelationId` into a logging scope so every log line for this message carries it.
4. Export spans and logs to Application Insights with the Azure Monitor OpenTelemetry Distro.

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

One KQL query now reconstructs Ishita's checkout, duplicates included:

```kusto
union traces, requests, dependencies, exceptions
| where customDimensions.CorrelationId == "checkout-QC-20417"
   or operation_Id in ((requests | where name has "QC-20417" | project operation_Id))
| project timestamp, itemType, cloud_RoleName, name, message, customDimensions.MessageId
| order by timestamp asc
```

### 8. Kafka into a database: effectively-once, done properly

Chapter 5 goes deep on Kafka, but this pattern belongs with the pillars.

**The algorithm:**

1. Disable auto-commit.
2. For each record: open a DB transaction, insert the message ID into the inbox (unique), do the work, commit.
3. Commit the Kafka offset **after** the database commit.
4. Crash between 2 and 3: the record is redelivered and the inbox catches it.

**The cleaner variant:** store the **offset itself** in the same database transaction (a table of `topic, partition, offset`), and on startup `Seek` to the stored offsets. The database becomes the single source of truth for position, and the inbox table disappears. The cost: you use `Assign` and manage partition ownership yourself (or handle it carefully in rebalance callbacks).

And for **Kafka-to-Kafka** steps, use the transactional producer: begin a transaction, produce outputs, `SendOffsetsToTransaction`, commit. One detail many samples miss: **after an abort, seek the consumer back to the last committed offsets** before the next loop, otherwise the consumer's in-memory position has already moved past the records you just aborted.

### Production guardrails

- [ ] `ReceiveAndDelete` and `autoAck: true` are banned for business messages. Any exception needs a written justification in the pull request.
- [ ] Every message has a **deterministic** `MessageId` derived from the business event.
- [ ] Every consumer is idempotent: inbox table with a unique key, or a naturally idempotent operation. There is a test that **delivers the same message twice and asserts one side effect**.
- [ ] The inbox insert and the business write are in **one** transaction. The broker ack comes after the commit.
- [ ] External side effects carry an `Idempotency-Key` derived from the business action.
- [ ] Ordering is per entity, never global, unless someone has signed off the throughput cost.
- [ ] Consumers tolerate disorder: version checks, one-way state machines, tombstones.
- [ ] Service Bus: `requiresDuplicateDetection` and `requiresSession` are decided **at creation** (they cannot be turned on later); `MaxAutoLockRenewalDuration` exceeds the slowest handler.
- [ ] Kafka: `acks=all` **and** `min.insync.replicas=2`; idempotent producer on; partition count sized for peak up front; offsets retention longer than your longest idle period.
- [ ] Inbox rows are kept longer than the longest possible redelivery or replay, then cleaned up in batches.
- [ ] `CorrelationId`, `causation-id` and trace context are on every message; consumers extract the context before doing anything else.

## Hands-on lab

**Goal:** watch at-most-once lose a message, at-least-once duplicate one, and an inbox absorb the duplicate. RabbitMQ is the fastest way to *see* this.

```bash
docker run -d --name rabbit -p 5672:5672 -p 15672:15672 rabbitmq:4-management
# Management UI: http://localhost:15672  (guest / guest)
```

1. **At-least-once, live.** Write a consumer with manual ack that sleeps 10 seconds before acking. Publish one message from the UI. While the consumer is sleeping, **kill the consumer process**. Watch the message go from *Unacked* back to *Ready* in the UI. Start the consumer again: it gets the same message. That is a redelivery.
2. **At-most-once, live.** Change the consumer to `autoAck: true` and repeat. Kill it mid-sleep. The queue is empty and the work never happened. That is how QuickCart lost 1,100 orders.
3. **Make it idempotent.** Add a SQLite or SQL Server container with an inbox table. Repeat step 1. The second delivery hits the unique key and is skipped. Count side effects: exactly one.
4. **Break ordering.** Start two consumers on one queue. Publish `Placed` then `Cancelled` for the same order with a random 0–2 second sleep in the handler. Run it ten times and count how often `Cancelled` is processed first.
5. **Fix ordering.** Declare the queue with the `x-single-active-consumer` argument and repeat. Now only one consumer is active at a time; order holds. Note your throughput drop: that is the price of ordering.

> **Try this yourself:** do step 1 against a Service Bus dev namespace (or the Service Bus emulator; check its current status and feature support) with `MaxAutoLockRenewalDuration = TimeSpan.Zero` and a handler that sleeps longer than the lock duration. You will see the lock expire and the message delivered to your second receiver while the first is still "working".

> **Mini-challenge:** in step 3, move the inbox insert into a *separate* transaction committed **before** the work, then kill the process between the two. What happens to the message?
>
> <details><summary>Answer</summary>
>
> It is marked processed but the work never happened, so it is lost. The redelivery hits the unique key and is skipped as a "duplicate". That is why rule 2 says *same transaction*.
>
> </details>

## Production war stories

> **Production war story: the partition expansion (incident K10).** Year 4, the analytics team scaled the `orders.v1` topic from 60 to 120 partitions on a Wednesday afternoon. Two days later support reported orders shown as "shipped" before "paid". Adding partitions changes `hash(key) % partitions`, so keys moved partitions while their earlier events were still in flight on the old ones; two consumers processed the same order concurrently. **Lesson:** size partitions for peak parallelism up front; if you must expand, drain in-flight keys first; and add a per-key sequence number that the consumer asserts, which would have caught it in minutes instead of days.

> **Production war story: 60 pods, 8 sessions (incident A3).** Load test before the first Black Friday. KEDA scaled the payments workers to 60 pods; throughput did not move. The test data used 8 orders, so there were only 8 sessions, and sessions are the unit of concurrency. 52 pods had nothing to do. **Lesson:** realistic session cardinality in load tests, and an autoscaler ceiling near the real concurrent-order count.

> **Production war story: the holiday reset (incident K5).** A Kafka consumer group sat idle over a long weekend. Its committed offsets expired after the default retention, and `auto.offset.reset=earliest` sent it back to the beginning: 40 million duplicate messages on Tuesday morning. Idempotent consumers absorbed every one of them. **Lesson:** raise offsets retention to at least 14 days, alert when a group's committed offset disappears, and be grateful for your inbox table.

## Interview corner

**Q: What does at-least-once delivery mean, and why is it the default?**
The broker guarantees the message arrives but may deliver it more than once, because the consumer acks after the work and an ack can be lost. It is the default because the alternative, at-most-once, loses messages silently. Duplicates are normal operation; consumers must be idempotent. (More in [Interview bank · Foundational](#messaging-interview-foundational).)

**Q: Is exactly-once real?**
Inside Kafka, yes: transactional read-process-write. Across a broker and a database or an API, no. What you build is effectively-once: at-least-once plus an idempotent consumer with a deterministic key. (Follow-ups in [Interview bank · Intermediate and production](#messaging-interview-production).)

**Q: How do you guarantee ordering, and what does it cost?**
Pick the smallest unit that needs ordering (usually one entity) and use it as the key: Kafka partition key, Service Bus `SessionId`, RabbitMQ single active consumer or consistent-hash routing. Cost: Kafka loses nothing across keys but cannot shrink partitions and remaps keys on expansion; Service Bus caps concurrency at active sessions; RabbitMQ single active consumer caps a queue at one worker.

**Q: One customer sends 100 times more traffic than everyone else. Design the ordering.**
First ask whether ordering is per customer or really per order; per order usually solves it. If it is truly per customer, sub-shard the hot customer with a composite key and document the relaxation, or isolate them on a dedicated topic. (Full answer in [Interview bank · Principal and system design](#messaging-interview-principal).)

**Q: Why must the idempotency key be deterministic?**
Because a retry must produce the same key. `Guid.NewGuid()` at send time gives each retry a new identity, so neither duplicate detection nor your inbox can recognise it.

## Check your understanding

1. A consumer acks, then writes to the database, then crashes. Which guarantee did it pick?

<details><summary>Answer</summary>

At-most-once. The broker deleted the message at the ack, so the lost write is never retried.

</details>

2. What can't the broker tell apart after a lost ack?

<details><summary>Answer</summary>

"Died before the work" and "died after the work, before the ack". So it redelivers, and you get a duplicate.

</details>

3. What happens if the idempotency key is `Guid.NewGuid()` created at send time?

<details><summary>Answer</summary>

Every retry gets a new key, so neither broker duplicate detection, your inbox nor PayGate can recognise the repeat.

</details>

4. Analytics adds partitions to `orders.v1` on a busy afternoon. What breaks?

<details><summary>Answer</summary>

`hash(key) % partitions` changes, so an order's new events can land in a new partition while old ones are in flight: one order, two consumers, wrong order (incident K10).

</details>

5. Service Bus sessions or Kafka partition keys for per-order ordering with saga state, retries and a DLQ?

<details><summary>Answer</summary>

Service Bus sessions: session state, `MaxDeliveryCount` and dead-lettering are built in. The price is concurrency capped by active sessions.

</details>

6. Your inbox insert and the business write are in one transaction. Do you still need a version check?

<details><summary>Answer</summary>

Yes. The inbox stops the same message twice; it does nothing about an older, different message arriving late. Versions or a one-way state machine handle that.

</details>

## Key takeaways

- There is one decision underneath all delivery guarantees: **ack before the work (at-most-once) or after it (at-least-once)**. Business messages always use at-least-once.
- **Duplicates are normal.** Lost acks, expired locks, rebalances, retries, failovers and replays all produce them.
- **Exactly-once is real only inside a broker.** End to end you build **effectively-once = at-least-once + idempotent consumer**.
- **Ordering always costs parallelism.** Order by the smallest unit that needs it; make it the key. Kafka partitions, Service Bus sessions and RabbitMQ single active consumer are three prices for the same thing.
- **Defend in depth against disorder** with versions, one-way state machines and tombstones.
- **Idempotency keys are deterministic, recorded in the same transaction as the work, and passed downstream** to external APIs.
- **Correlation IDs, causation IDs and trace context travel inside every message,** or your traces end at the first queue.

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
