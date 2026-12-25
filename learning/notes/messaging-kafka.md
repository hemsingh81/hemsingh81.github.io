---
title: Chapter 5 · Kafka and Event Hubs, the replayable firehose
track: Messaging
date: 2026-12-01
summary: Why an append-only log changes everything — partitions, consumer groups, offsets, rebalancing, retention and replay — and how to run it on Azure with Event Hubs, Confluent Cloud or Strimzi on AKS, in C#.
---

A customer looks at a 4K monitor, and the shop has a tip. People who bought this also bought a garden hose, a baby monitor and forty-seven HDMI cables. The bug behind it is one line long, so the repair sounds easy. After this page, you can work with a log: choose keys and partitions, keep data safe, and decide between Kafka, Event Hubs and Service Bus.

## Learning objectives

After reading this page, you'll be able to:

- Explain topics, partitions, offsets and consumer groups
- Choose a key and a partition count
- Set producers and consumers so data is not lost
- Compare Kafka, Event Hubs and Service Bus for a workload

## In short

A queue is a to-do list: you take a job, you finish it, and it is gone. **Kafka is a logbook**. Every event is written down once, in order, and kept. Every reader keeps its own bookmark.

That one change gives you:

- **replay** (read old events again);
- **almost free fan-out** (many readers of the same events);
- **very high speed**.

It costs you features for single messages: TTL, priority, scheduling and a built-in dead-letter queue.

On Azure you can get the log in three ways. **Event Hubs** gives the Kafka protocol as a managed service. **Confluent Cloud** is full Kafka, managed. **Strimzi on AKS** is full Kafka that you run. This chapter teaches the log well. Then it shows you how to choose, and how not to get night-time alerts from it.

> **Related tracks:** [Data Engineering: Ch 5 · Delta Lake, Unity Catalog and streaming pipelines](#de-delta-streaming). Also [Data Engineering: Ch 2 · Connecting operational databases safely: watermarks, CDC and integration runtimes](#de-oltp-ingestion).

## Words you need

| Word | Simple meaning |
|---|---|
| Log | A list where new records are only added at the end |
| Topic | A named log |
| Partition | One ordered part of a topic |
| Offset | The position number of a record in a partition |
| Broker | A server that holds partition data |
| Producer | A program that writes events |
| Consumer | A program that reads events |
| Consumer group | A team of consumers that share the partitions |
| Replica | A copy of a partition on another broker |
| Retention | How long Kafka keeps records |
| Rebalance | The group shares the partitions out again |
| Lag | How far a reader is behind the newest record |
| Idempotent | Safe to repeat. Doing it twice gives the same result as once |

## The production crisis

**Year 3. A Thursday in June. 10:42.**

Nisha had worked at QuickCart for exactly eleven working days when the recommendations became strange.

Meera read the support ticket aloud in the war room (the incident meeting room). "Customers who bought this 4K monitor also bought… a garden hose, a baby monitor and forty-seven HDMI cables?" Then she turned her laptop, so everyone could see the product page. "That is on the homepage. In the EU. Right now."

The **Recommendations** service looked simple. It listened to `OrderPlaced`, `ProductViewed` and `InventoryChanged` events on Service Bus topics. A small projector (code that builds a view from events) turned them into a read model.

This was a Cosmos DB container of "people who bought X also bought Y" scores. Four days earlier, a code cleanup had swapped two inputs of the score function. So quantity and price were multiplied in the wrong place. Every order since Monday had damaged the scores.

Amit found the bug in nine minutes. The fix was one line.

"Great," said Meera. "Release it, then build the scores again from Monday."

It was very quiet for a long time. Somebody's phone made a Slack sound, and nobody looked at it.

"Build them again from *what*?" Amit said quietly. "Those events came through Service Bus subscriptions. The projector completed each message. **Complete means delete.** That is the whole point of a queue. The events from Monday are gone."

"We have the orders in SQL," someone offered.

"We have the *orders*," Nisha said. "We do not have the 31 million `ProductViewed` events. Those existed only as messages. We sent only 10% of the clickstream (records of user clicks) to the queue, because sending all of it cost too much. And now even that 10% is gone."

Two engineers needed two days to build a rough model again from SQL order history. The view data was lost for ever. The board really watched only one number: the recommendations conversion rate (how many views become sales). It stayed 18% below normal for a week.

At the retro (the review meeting), Nisha drew two pictures on the whiteboard. On the left was a queue: messages go in one side and disappear out the other. On the right was a long row of numbered boxes, with three small arrows pointing at different positions.

"This," she said, pointing at the row, "is a **log**. Nothing disappears when you read it. Each reader just keeps a bookmark. When the projector had a bug, we could fix the code, move its bookmark back to Monday morning, and replay four days of events into a new container. Twenty minutes, not two days."

"And clickstream?" asked Meera.

"Clickstream is about 8,000 events a second on a normal Tuesday and about 100,000 on Black Friday. A queue charges you for each operation and tracks every message one by one. A log is a file that you add to. It is built for exactly this."

Meera looked at the two pictures for a long moment. "Fine. We add a log. But I want to understand what we are buying. I also want to know what will wake Suresh at 3 AM because of it."

Three weeks later, the new projector caused the first 3 AM alert. Under load, its batches of recommendation updates took longer than five minutes. The log then decided the worker was dead and took its partitions away in the middle of work.

Then it gave them back, and took them away again. All night, the speed graph looked like the teeth of a saw. This problem has a name, **the rebalance loop**, and it is explained below.

Look at how long each step took. Finding the bug was the short part:

```mermaid
timeline
  title The recommendations incident
  Monday : A refactor swaps two arguments in the scoring function : Every order from now on poisons the scores
  Thursday morning : A 4K monitor is paired with a garden hose on the EU homepage : Amit finds the bug in nine minutes, a one-line fix
  Thursday, the war room : Rebuild from what? Complete means delete : 31 million ProductViewed events are gone
  The next two days : Two engineers rebuild an approximate model from SQL order history
  That week : Recommendations conversion sits 18 percent below normal
  The retro : Nisha draws a queue and a log : Meera agrees to add a log
  Three weeks later : The new projector pages at 3 AM in a rebalance loop
```

This chapter is about what Meera asked for: what you are really buying.

## The core concept in plain English

An **offset** is a reader's position in the log, like a bookmark. You learn how data is stored, kept safe, read and replayed.

> [!WARNING]
> You can't reduce the number of partitions later. Choose it with care.

### The ship's logbook

Think of an old sailing ship. Every hour, the officer on duty writes one line in the logbook: time, position, wind and anything important. New lines are only **added at the end**. Nobody removes a page, and nobody changes line 4,211 after it is written.

Now think of several people who need that logbook:

- The **captain** reads it live, line by line, to steer.
- The **navigator** is three days behind, calculating the route again.
- An **insurance inspector** comes on board and reads from page one.

Nobody removes anything. Each person keeps **their own bookmark**: "I have read up to line 4,211". The logbook does not care how many readers there are or how far behind they are.

That is Kafka: a **distributed, replicated, append-only log** (shared over many machines, copied, and only added to). Producers add records. Consumers read from a position that they choose. **Nothing is removed when it is read.**

Compare a queue and a log when three teams want the same message:

```text
QUEUE: deletes on read
  [msg3][msg2][msg1] --> Payments takes msg1
                         msg1 is DELETED
  Inventory wanted it too. Too late.

LOG: keeps everything, hands out bookmarks
  [msg1][msg2][msg3][msg4][msg5]  <- nothing removed
        ^                 ^
        |                 Payments: offset 5, real-time
        Analytics: offset 2, catching up
```

> **Aha!** A Kafka broker keeps only **one number per partition** for each reading team: "this group has read up to here". A fourth team just means a fourth number. The data is not copied, and the other readers are not affected. That is why the eleventh consumer group costs almost nothing.

But a ship's logbook is kept for ever. A Kafka log is cut by **retention**, by age or size, even if nobody has read it.

> **Boundary check:** "Nothing is removed when it is read" does not mean "nothing is ever removed". A reader may fall further behind than the retention time. Then the records that it has not read are deleted, and the broker never warns the reader that it missed something.

**Special cases:**

- **A bookmark that points at deleted pages.** A consumer that is behind retention gets "offset out of range". The setting `auto.offset.reset` decides what happens. `earliest` jumps to the oldest record that is still there (a silent gap). `latest` jumps to now (a bigger silent gap). Set an alert when the lag of any group gets close to retention.
- **A new reader.** A new group has no bookmark, so it also follows `auto.offset.reset`. Choose on purpose. A new analytics job probably wants `earliest`. A new alerting job probably does not want seven days of old alarms.

### Three superpowers — and the bill that comes with them

Reading does not use up the log. So three things follow:

| Because… | You get |
|---|---|
| The messages are still there after reading | **Replay**: move a bookmark back and process last Monday again |
| A reader costs only a bookmark | **Almost free fan-out**: many separate teams on one stream |
| Reading goes through the file in order, often from the operating system's memory cache | **High speed**: millions of messages per second per cluster |

Three limits also follow, because **a log is a file**, and files do not work on single items:

| Because… | You don't get |
|---|---|
| You cannot edit the middle of a file | **TTL, priority or scheduling for one message** |
| You cannot cheaply delete one line | **Deleting one chosen record** (a real problem for GDPR privacy law, see below) |
| The broker does not track single messages | **A built-in dead-letter queue**: you build it yourself |

"So I can't tell Kafka to deliver this one first?" asked Amit.

"No. It's a file that you add to," said Nisha. "Line 5 comes after line 4, even for our best customer."

Nobody forgot these features. They just don't fit in a file.

**An everyday example:** a library has a reading-room copy and a lending copy of a book. The reading-room copy stays on the shelf, and anyone can read it as often as they like (a log).

The lending copy goes home with one person, and the next person waits or gets nothing (a queue). Nobody expects the reading-room copy to remind them to return it.

> **Boundary check:** Fan-out is almost free for **storage**, but not for **network**. If ten consumer groups read the full clickstream, the data leaves the brokers ten times. On Event Hubs this counts as outgoing data against your throughput or processing units. On Kafka that you host, it is network load on the brokers.

**Special cases:**

- **A slow reader hurts the fast ones.** A group that replays last week reads old files from disk. This pushes recent data out of the memory cache. Then live readers on the same brokers also read from disk. Run big replays at quiet times, or limit them with client quotas.
- **Replay goes back only as far as retention.** With seven days of retention, a bug found on day eight cannot be replayed from the log. Capture or tiered storage (cheap storage for old data) makes the reach longer.

### Topics, partitions and offsets — the logbook has many volumes

One logbook can be written only so fast and read by only so many people at once. So Kafka splits each **topic** (a named log, like `orders.v1`) into **partitions**. Think of them as separate volumes of the logbook, each with its own line numbers.

| Term | What it is | Plain English |
|---|---|---|
| **Topic** | A named log | The stream you publish to |
| **Partition** | One ordered part of a topic | One volume of the logbook. It sets the limits of **order** *and* **parallel work** |
| **Offset** | A position inside a partition | A line number — record 1,044,235 in volume 7 |
| **Broker** | A server holding partition data | One machine in the cluster |
| **Consumer group** | A named team of readers sharing partitions | How you scale reading |

Two rules hold everything up:

1. **Inside one partition, order is strict.** Line 5 is always after line 4.
2. **Between partitions, there is no order at all.** Line 10 of volume 3 and line 10 of volume 7 have no connection.

So how do you keep all events for **order QC-20417** in order? You give each message a **key**, `QC-20417`. Kafka uses a hash (a number made from the key) to choose a partition.

The same key always goes to the same partition. The same partition keeps strict order. So you get **order for each order ID for free**, and different orders still spread over all partitions, so they are processed in parallel.

> **Aha!** Order and parallel work do not fight in Kafka, if you choose the *smallest* thing that needs order. Use `orderId` as the key. Then a million orders spread over 120 partitions, and each order's events stay in sequence. If you use `"all"` as the key, everything goes through one single lane.

**Example: three orders on `orders.v1`** (partition numbers illustrative):

| Event, in the order produced | Key | Partition | Offset in that partition |
|---|---|---|---|
| `OrderPlaced` | QC-20417 | 7 | 1,044,235 |
| `OrderPlaced` | QC-30001 | 93 | 881,102 |
| `PaymentCaptured` | QC-20417 | 7 | 1,044,236 |
| `OrderShipped` | QC-20417 | 7 | 1,044,240 |

The three events of QC-20417 are in order in partition 7. It means nothing to ask if the event of QC-30001 is "before" or "after" them. It is a different volume with different line numbers.

> **Boundary check:** The broker keeps the order in which the producer **delivered**. If a producer sends a failed batch again after a later one succeeded, the order on disk is already wrong. Idempotent producers keep the order in each partition, even with several requests on the way. Without idempotence, set `max.in.flight.requests.per.connection=1`, or accept that order may change.

**Special cases:**

- **A `null` key.** Records without a key are spread over partitions in batches. This is fine for independent events and useless for anything that needs order.
- **Offsets are not counts.** Transaction marks and compaction (removing old values) leave gaps. So "end offset minus start offset" gives too many records. Use it for lag, not for checking totals.

> **Mini-challenge:** Nisha must choose a key for `clickstream.v1`. The choices are `sessionId`, `productId` or no key. Recommendations need the views of each session in order. Which one, and what is the risk?
>
> <details><summary>Answer</summary>
>
> `sessionId`. It is the smallest unit that needs order, and there are millions of sessions, so the load spreads well. `productId` would make hot (overloaded) partitions for the best-selling products on Black Friday. No key loses the session order. The risk with `sessionId` is a bot (automatic program) session that sends huge amounts to one partition. Filter bots or split them further.
>
> </details>

### Brokers, replicas, leaders, followers and the ISR

A logbook kept on one ship sinks with that ship. So each partition is **replicated** (copied) to several brokers, usually three.

**In plain English:** every partition is kept on three machines, and one of them is in charge. Only copies that are fully up to date may take over.

- One replica is the **leader**: it accepts all writes and answers reads.
- The others are **followers**: they keep copying new records from the leader.
- The followers that are fully up to date, with the leader, form the **ISR** (**in-sync replica set**). These copies are the ones that count for safety of data.

If the leader's broker dies, a follower **from the ISR** becomes the new leader, and work continues. If a follower falls behind (slow disk, network trouble), it is removed from the ISR until it catches up.

```mermaid
flowchart TB
  subgraph P["Producers"]
    CO["Checkout service<br/>key = orderId"]
    WEB["Web clickstream<br/>key = sessionId"]
  end
  subgraph K["Kafka cluster · topic orders.v1 · RF 3"]
    P0["Partition 0<br/>leader on broker 1<br/>followers on 2 and 3"]
    P1["Partition 1<br/>leader on broker 2<br/>followers on 1 and 3"]
    P2["Partition 2<br/>leader on broker 3<br/>followers on 1 and 2"]
  end
  subgraph G1["Consumer group payments"]
    PA["payments-0<br/>reads P0 and P1"]
    PB["payments-1<br/>reads P2"]
  end
  subgraph G2["Consumer group recommendations"]
    RA["recs-0<br/>reads P0, P1 and P2<br/>own bookmarks"]
  end
  CO --> P0
  CO --> P1
  WEB --> P2
  P0 --> PA
  P1 --> PA
  P2 --> PB
  P0 --> RA
  P1 --> RA
  P2 --> RA
```

"Three copies, so three teams can each read their own copy?" asked Amit.

"No. The copies are for the day when a broker dies," said Nisha. "All teams read the same log, each with its own bookmarks. Payments can read live while Recommendations replays last week."

**An everyday example:** A wedding planner keeps the main guest list, and two helpers copy every change into their own notebooks. If the planner loses her phone, a helper whose notebook is **up to date** takes over.

A helper who stopped copying an hour ago may not take over, or some guests would disappear. The up-to-date helpers are the ISR.

> **Boundary check:** Copies protect you from losing a **broker**, not from bad **data**. A producer bug that writes nonsense, or a poison record (one that always fails), is copied to all three replicas within milliseconds. For example, an order with a price of zero is then wrong three times. Replication is not a backup. Use retention, Capture and the outbox to recover.

**Special cases:**

- **Three replicas in one zone.** If all copies of a partition are in the same availability zone (data centre), a zone failure takes all of them. Strimzi's rack awareness (and Event Hubs zone redundancy) spread them out.
- **A follower that is slow, not dead.** A follower that stays behind for longer than a broker setting (`replica.lag.time.max.ms`) is removed from the ISR. So a slow disk can make ISRs smaller, even when no broker is down.

### `acks` and `min.insync.replicas` — the durability contract

When a producer sends a record, **when is it "written"?** The `acks` setting decides:

**In plain English:** you decide how many copies must exist before Kafka tells the producer "saved". Your answer decides what you can lose when a broker fails.

| `acks` | Producer waits for | Risk |
|---|---|---|
| `0` | Nothing: send and forget | Loses messages easily. Only fine for telemetry that you can lose |
| `1` | The leader only | If the leader dies before followers copy it, confirmed data is lost |
| `all` | All **in-sync** replicas | Safe, **only if** you also set `min.insync.replicas` |

This is the trap that catches more teams than any other Kafka setting. `acks=all` means "all **in-sync** replicas", and the in-sync set can **become smaller**. If two followers fall behind, the ISR is only the leader. Now "all" means "one". You are back to `acks=1`, and nobody noticed.

The fix is a second setting **on the broker or topic**:

```text
# producer
acks=all                 # wait for every in-sync replica

# broker / topic
min.insync.replicas=2    # and "every" must mean at least 2
```

With replication factor (number of copies) 3 and `min.insync.replicas=2`, you can lose one broker safely. If you lose a second one, the broker **rejects writes** with `NOT_ENOUGH_REPLICAS`. It does not silently accept data that it cannot protect. **A loud failure is better than a silent loss.**

Here is the same smaller ISR with both settings:

```mermaid
sequenceDiagram
  participant P as Producer with acks all
  participant L as Leader replica
  participant F as Two followers
  Note over L,F: Both followers fall behind and drop out of the ISR
  alt min.insync.replicas = 1
    P->>L: send OrderPlaced
    L-->>P: ack, because the ISR is now just the leader
    Note over L: the leader's broker dies before any follower copies the record
    Note over P,F: An acknowledged record is lost, and nobody notices
  else min.insync.replicas = 2
    P->>L: send OrderPlaced
    L-->>P: NOT_ENOUGH_REPLICAS, write rejected
    Note over P: Loud failure. The outbox relay retries later.
  end
```

> **Production war story:** At a company much like QuickCart (call it incident **K3**), a broker failed. About **4,000 confirmed orders** disappeared in the later systems. Producers had logged success for every one. `acks=all` was set, but `min.insync.replicas` was still **1**. The ISR had silently become one replica, and that replica died. No monitoring caught it. A check by the finance team, **three days later**, did. They could recover only because an outbox table ([Chapter 3](#messaging-outbox)) still held every event. Their fix: `min.insync.replicas=2` everywhere. They also added a CI check (automatic build check) that **fails the build** if any topic has `acks=all` with `min.insync.replicas=1`.

One more broker setting belongs here: `unclean.leader.election.enable=false`. If it is `true`, an **out-of-sync** replica may become leader when no in-sync replica is left. It then silently deletes every record that it had not copied. Keep it off. Turn it on only during an incident, as a signed and written decision that accepts data loss.

**An everyday example:** a company bank account needs two signatures on every payment. If only one signer is in the office, the bank refuses the cheque and does not accept one signature. It is annoying on that day, and it is exactly why the account was set up this way.

**Example: a careless rolling restart** (restarting brokers one by one). Replication factor 3, `min.insync.replicas=2`:

| Moment | In-sync replicas | Writes with `acks=all` |
|---|---|---|
| Normal | 3 | Accepted |
| Broker 1 restarting | 2 | Accepted |
| Broker 2 restarted **before broker 1 has caught up** | 1 | **Rejected**: `NOT_ENOUGH_REPLICAS` |
| Broker 1 back in sync | 2 | Accepted again |

"Rejected? That looks like an outage," said Meera.

"It's a loud no, and the outbox tries again later," said Nisha. "A quiet yes with only one copy is what loses orders."

The lesson for operations: a rolling restart must wait until the previous broker is **in sync** again, not only **running** again. Strimzi does this check for you.

> **Boundary check:** `min.insync.replicas` applies only to producers that ask for `acks=all`. A producer with `acks=1` ignores it completely. So one team's "faster" setting can silently remove the cluster's safety promise for their topic.

**Special cases:**

- **`min.insync.replicas` equal to the replication factor.** With RF 3 and a minimum of 3, any single broker restart blocks writes. Keep the minimum one lower than RF.
- **RF 2.** With a minimum of 2, you cannot lose any broker and still write. With a minimum of 1, you can lose confirmed data. RF 3 exists because neither is acceptable for orders.

### KRaft — the cluster's memory

Someone must remember *which broker leads which partition*, which topics exist and who is in the ISR. For years, a separate system called ZooKeeper did this. Modern Kafka uses **KRaft**: a small set of **controller** nodes inside Kafka that agree using the Raft protocol (a way for machines to vote). ZooKeeper was removed completely in **Kafka 4.0**.

For you it means fewer parts, faster failover and many more partitions per cluster.

"Can we save a machine and run two controllers?" asked Amit.

"If one of the two dies, the other has nobody to vote with," said Nisha. "Two can't form a majority after losing one. Run **three**, then you can lose one."

**An everyday example:** a club committee that decides by voting. Three members can still decide when one is away. Two members cannot decide anything if one is ill. Four are no safer than three, because losing two still gives a tie.

> **Boundary check:** Controllers manage **metadata** (data about the cluster): who leads what and which topics exist. If the controller majority (quorum) is lost, current leaders may continue to read and write for a while. But nothing can change: no new leader when a broker dies, no topic changes. Treat a lost quorum as an emergency, even if traffic looks normal.

**Special cases:**

- **Upgrading an old ZooKeeper cluster.** You cannot go straight to Kafka 4.0. The cluster must first move to KRaft on a 3.x release that supports the move. Plan it as a separate project.
- **Combined mode.** Running controller and broker in one process is fine on a laptop. In production, use separate controllers, so a busy broker cannot block the quorum.

### Producers: keys, idempotence, batching and compression

A good producer does five things. People often skip the first:

1. **One producer per process.** Create it at startup and keep it while the process runs. A new one for every message opens new network connections and a new background thread each time. This is the most common Kafka performance bug.
2. **Give every message a key**: the thing whose order matters.
3. **Turn on idempotence** (`enable.idempotence=true`). The broker remembers a sequence number for each producer. It silently drops a repeat caused by a network retry. It costs almost nothing.
4. **Batch** (group messages). `linger.ms` means "wait up to N ms to fill a batch before sending". `linger.ms=5` often gives much more speed for a very small delay. It is the most forgotten setting in Kafka.
5. **Compress.** `zstd` or `lz4` on batches makes JSON much smaller on the network and on disk.

Then **wait for the delivery report**. A message that is still in the producer's memory buffer has not been sent. If the process dies, it is gone. For example, a pod is stopped for a new version, and its last few events never leave the memory.

> **Watch out!** Idempotence removes duplicates **caused by producer retries**. It does *not* stop your application from calling `Produce` twice for the same business event (for example, after a crash and restart). For that you need an idempotency key in a header and an idempotent consumer. See [Chapter 2](#messaging-delivery).

**An everyday example:** one postman runs to the post box with each letter. Another waits five minutes to fill his bag. The second delivers many more letters in a day, and each letter is a few minutes later. `linger.ms` is those few minutes, but in milliseconds.

**Example: clickstream at 8,000 events a second** (illustrative). With `linger.ms=0`, the producer sends as soon as it can. So each request has only a few records, and the brokers handle thousands of small requests a second.

With `linger.ms=5`, each request has batches of many records per partition. Compression also works much better on a full batch of similar JSON. The events are the same, the requests are far fewer, and the delay is about 5 ms more on a stream that nobody reads live.

> **Boundary check:** Idempotence works for one producer **session**. A restarted process gets a new producer ID, so the broker cannot know that it already accepted a record from the old one. Duplicates across restarts are your application's problem. That is why the outbox relay sends a `message-id` header.

**Special cases:**

- **The buffer fills up.** If brokers are slow, `Produce` at last fails with a local "queue full" error. It does not wait for ever. Wait and retry, or let the outbox hold the backlog.
- **Messages that expire in the buffer.** After `message.timeout.ms`, an unsent record fails in its delivery report. If nobody waits for the report, the record is lost silently.

### Transactions — exactly-once, but only inside Kafka

Kafka has real transactions. A producer can write to several partitions **and** save the offsets of what it read, **atomically** (all or nothing). Readers with `isolation.level=read_committed` never see half-finished output.

That gives **exactly-once processing from Kafka to Kafka**. You read from `orders.v1`, calculate, write to `payments.v1` and save the offset as one unit.

The limit is clear: **a Kafka transaction does not include your database, an HTTP call or an email.** When anything outside Kafka takes part, you are back to at-least-once plus idempotency.

"Exactly-once!" said Amit. "So Anjali can delete her idempotency keys?"

"Is PayGate inside the transaction?" asked Anjali.

"No," said Nisha.

"Then my keys stay."

**An everyday example:** a shop till prints your receipt and updates the stock record in one action: both happen or neither. But the till cannot make the delivery van leave. Anything outside the till still needs its own protection.

**Special cases:**

- **A stuck transaction blocks readers.** `read_committed` consumers cannot read past the oldest open transaction in a partition. A producer that stops in the middle of a transaction holds them back until `transaction.timeout.ms` cancels it. Keep this timeout small, and alert on consumer lag in pipelines with transactions.
- **Old "zombie" instances need a stable ID.** Fencing (blocking the old instance) works only if the restarted instance uses the **same** `transactional.id`. If you make it from a new random GUID, both instances can commit.

> **Mini-challenge:** A pipeline reads `orders.v1`, writes `payments.v1` in a Kafka transaction, and also adds a row to Azure SQL. It crashes after the SQL insert but before `CommitTransaction`. What does the restarted pipeline do, and what is in SQL at the end?
>
> <details><summary>Answer</summary>
>
> The transaction is cancelled, so the `payments.v1` records and the offsets were not saved. The restarted pipeline processes the batch again and writes `payments.v1` again. For Kafka readers, it is there exactly once. SQL gets the row **twice**, unless the insert is idempotent (a unique key on the message ID). Kafka's exactly-once stopped where Kafka stops.
>
> </details>

### Consumers, consumer groups and offsets

A **consumer group** is a named team that shares the partitions of a topic between its members. The rules are simple and strict:

- Each partition is read by **exactly one** member of a group at a time.
- Two consumers in the **same** group **split** the work.
- Two consumers in **different** groups each get **all** the messages, with their own bookmarks.
- **More members than partitions?** The extra ones do nothing. The number of partitions is the limit of parallel work.

The bookmark itself is the **committed offset** (the saved position). *When* you commit decides your delivery guarantee:

| You commit… | If you crash mid-work | Semantics |
|---|---|---|
| **Before** processing (or auto-commit on a timer) | The message is skipped for ever | At-most-once: **silent loss** |
| **After** processing | The message is delivered again | At-least-once: duplicates, handled by idempotency |

So set **`enable.auto.commit=false`**, always, for anything that matters. Auto-commit saves your position on a timer, whether the work succeeded or not.

Remember this detail: the offset that you commit means **"the next record I want"**. It is the processed offset **plus one**. If you commit `result.Offset` and not `result.Offset + 1`, every restart processes exactly one message again. This bug is very hard to find.

> **Aha!** The group name *is* the identity of the bookmark. If you rename the group, or build the name from a hostname or a random GUID, you start again from the beginning. Then you either get all the history (`earliest`) or silently skip everything (`latest`). Treat group IDs as production settings.

**An everyday example:** a warehouse with twelve aisles (rows) and a team of pickers. Each aisle belongs to one picker, who works along it in order and marks a list at the end of the aisle. If you hire a fifteenth picker, three stand by the door, because there are only twelve aisles.

**Example: adding more pods than partitions.** The recommendations projector reads a topic with 12 partitions. Lag grows on Black Friday, and the autoscaler goes from 6 pods to 20:

| Pods | Partitions per pod | Pods that work |
|---|---|---|
| 6 | 2 | 6 |
| 12 | 1 | 12 |
| 20 | 1 or 0 | 12; 8 do nothing and you still pay for them |

Above 12, more pods add cost and rebalances, not speed. Set the autoscaler's maximum to the number of partitions.

> **Boundary check:** One consumer per partition means that one **slow** record stops its whole partition. The group cannot give the next record of that partition to a free worker. For example, one order that fails again and again holds back every order behind it in partition 7. That is the price of order. It is why poison records need a limited number of retries and a DLQ topic (see section 3).

**Special cases:**

- **`auto.offset.reset` runs rarely.** It applies only when a group has **no** committed offset (a new group, or expired offsets), not at every restart. Teams test it once and forget it. Then they meet it again after a long weekend (incident K5).
- **Committing from the wrong thread.** The consumer that owns a partition must commit its offsets. If you give records to a pool of workers and commit in the wrong order, a crash can skip records that were not finished.

### Rebalancing — when the team changes

When a member joins, leaves or is declared dead, the group **rebalances**: it shares the partitions out again. How it does this matters very much:

**In plain English:** when the team of readers changes, Kafka decides again who reads which partition, and reading stops while it does this.

| Strategy | What happens | Effect on a rolling deployment |
|---|---|---|
| **Eager** (old default) | Every member stops and gives back *all* partitions. Then everything is shared again | 20 pods restarting = 20 full stops for everyone |
| **Cooperative sticky** | Only the partitions that must move are moved; all others keep working | Small handovers, step by step |
| **Static membership** (`group.instance.id`) | A member that returns within `session.timeout.ms` gets its **exact** partitions back: no rebalance at all | Almost no gap, if pod names stay the same (for example a StatefulSet) |

Then there are **two timeouts** that everyone mixes up:

| Setting | Measures | Runs on |
|---|---|---|
| `session.timeout.ms` | "Have I received a heartbeat (alive signal) from you?" | A **background thread**, which is almost always healthy |
| `max.poll.interval.ms` (default 5 minutes) | "Have you come back for more records?", so how long **your processing** may take between polls (requests for records) | **Your** processing loop |

**The rebalance loop**, QuickCart's 3 AM alert, happens when processing a batch takes longer than `max.poll.interval.ms`:

```mermaid
sequenceDiagram
  participant C as Consumer recs-0
  participant G as Group coordinator
  C->>G: poll and get 500 records
  Note over C: processing takes 6 minutes
  G->>G: max.poll.interval exceeded
  G->>C: you are out, partitions revoked
  G->>G: rebalance the group
  C->>G: rejoin and poll again
  Note over C: same slow batch starts over
  G->>C: revoked again
```

The fix is **`max.poll.interval.ms`** (set it above the realistic worst case) and **`max.poll.records`** (make each batch smaller). It is **not** `session.timeout.ms`, which almost everyone tries first. Heartbeats are fine; your processing is slow.

If the work really is long (minutes per item), it is probably a **job-queue** load. It belongs on Service Bus or RabbitMQ, not on the log.

> **Boundary check:** Cooperative rebalancing makes the pause smaller but does not remove it: the partitions that move still stop for a short time. Static membership has the opposite problem. A pod that **crashes** keeps its partitions reserved until `session.timeout.ms` ends. So nobody reads those partitions for up to that long.

**Special cases:**

- **Changing from eager to cooperative.** You cannot change the assignor (the sharing method) in one deployment; old and new members must agree. The usual way is two rolling deployments, where the first one lists both methods. Check your client's documentation.
- **The newer rebalance protocol.** Recent Kafka versions move the sharing decision to the broker (KIP-848). This reduces the full stops on the client side. Check support in your Kafka version, client and managed service before you depend on it.

> **Mini-challenge:** The projector gets up to 500 records per poll. On a bad night, each record takes 1 second to apply. `max.poll.interval.ms` is the default 5 minutes. What happens? Then choose the cheapest fix.
>
> <details><summary>Answer</summary>
>
> A batch takes 500 seconds, which is more than 300 seconds. So the member is removed in the middle of the batch, the group rebalances, and the batch starts again: the saw-tooth graph. The cheapest fix is `max.poll.records=100` (about 100 seconds per batch, with spare room). Raising `max.poll.interval.ms` also works, but then real failures are noticed more slowly.
>
> </details>

### The new consumer group protocol

Kafka 4.0 made a new way to rebalance generally available. It's often called **KIP-848**, after the change proposal that described it. Brokers support it by default, but a consumer uses it only when you ask.

In the old protocol, one consumer works out who reads what, and the whole group has to agree in rounds. In the new one, the **broker** (the Kafka server) works it out. Each consumer then changes only its own partitions.

**The everyday example:** before, the whole warehouse team stopped to agree on a new rota. Now the supervisor tells each worker only which aisles to drop and which to pick up.

How it works:

1. A consumer sends regular heartbeats (alive signals) to the group coordinator, a broker.
2. The coordinator calculates the new target share.
3. A consumer is told to give up some partitions. It commits its offsets and releases them.
4. The new owner receives them. Partitions that don't move keep flowing.

The table shows what changes for your settings.

| Topic | Classic protocol | New protocol |
|---|---|---|
| Who assigns partitions | A consumer in the group | The broker |
| Turn it on | The default in the client | `group.protocol=consumer` |
| Choose the sharing method | `partition.assignment.strategy` | `group.remote.assignor` (`uniform` or `range`) |
| Heartbeat and session timeout | Set in the client | Set on the broker |
| `max.poll.interval.ms` | In the client | Still in the client |

This C# shape shows the switch in the Confluent client. Shape only: check that your client version supports it.

```csharp
var config = new ConsumerConfig
{
    BootstrapServers = brokers,
    GroupId = "recommendations",
    GroupProtocol = GroupProtocol.Consumer,
    // Don't set SessionTimeoutMs, HeartbeatIntervalMs
    // or PartitionAssignmentStrategy with this protocol.
    EnableAutoOffsetStore = false
};
```

You can move a running group with a rolling deployment. The group converts when the first new consumer joins, and you can go back the same way. Test this first: it has conditions, and custom client-side assignors aren't supported.

**When to use it:** large groups, or groups that restart or scale often. **When to wait:** your brokers or client library are too old, or your managed service doesn't say that it supports it. For Event Hubs, don't assume support. Check the current documentation and test.

> **Watch out!** The common mistake is to expect it to fix slow processing. A consumer that doesn't poll within `max.poll.interval.ms` is still removed. Make your batches smaller first.

### Retention, compaction and tiered storage

Reading deletes nothing, so **something else** must delete. That is the topic's cleanup policy:

| Policy | Keeps | Use for | Example |
|---|---|---|---|
| `delete` | Everything newer than `retention.ms`, or within `retention.bytes` | **Events**: facts that become old | `OrderPlaced`, `ProductViewed` |
| `compact` | The **newest value for each key**, for ever; older values of the same key are removed | **State**: a table that you can rebuild | Current price of SKU-42, current stock level |
| `delete,compact` | Newest value per key, but nothing older than the retention time | State with a strict maximum age | Rare: be sure that you want it |

A **compacted** topic is very useful for starting a new service. A new service reads it from offset 0 and gets the **current state** without asking any database. Writing a key with a **null value** (a *tombstone*, a delete marker) deletes that key.

Here is what compaction does to a small state topic with keys (the keys and values are examples):

```mermaid
flowchart TB
  subgraph BEFORE["Before compaction"]
    B0["offset 0<br/>SKU-42 = v1"]
    B1["offset 1<br/>SKU-43 = v1"]
    B2["offset 2<br/>SKU-42 = v2"]
    B3["offset 3<br/>SKU-44 = v1"]
    B4["offset 4<br/>SKU-44 = null, a tombstone"]
    B0 --> B1 --> B2 --> B3 --> B4
  end
  subgraph AFTER["After compaction, offsets unchanged"]
    A1["offset 1<br/>SKU-43 = v1"]
    A2["offset 2<br/>SKU-42 = v2"]
    A1 --> A2
  end
  B4 -->|"the cleaner keeps the newest value per key<br/>and drops deleted keys"| A1
  A2 --> NEW["A new service reads from offset 0<br/>and arrives at current state"]
```

> **Watch out!** Never compact an **event stream**. You would keep only the latest event of each order and lose the history, and the history is why an event stream exists.

**Tiered storage** moves old log files from broker disks to cheap cloud storage (S3, Azure Blob), and you can still read them. "We can pay for 7 days" becomes "we can pay for a year". It is also the long-term fix for full disks.

**An everyday example:** `delete` is like a security camera recorder that writes over video older than 30 days. `compact` is like the contacts list on your phone: it keeps only each person's newest number, and deleting a contact removes them.

> **Boundary check:** Compaction is slow to happen. The current file (segment) is never compacted, and the cleaner runs on its own schedule. So readers can see several old values of a key before the newest one. A compacted topic promises "at least the latest value per key", not "only" the latest.

**Special cases:**

- **Retention works on whole files, not single records.** A segment (log file) is deleted only when its newest record is older than `retention.ms`. On a quiet topic with large segments, data can live much longer than you set. Change `segment.ms` if this matters.
- **Tombstones do not stay for ever.** A tombstone is kept for `delete.retention.ms` (one day by default) and then removed. For example, a consumer that was off for a three-day weekend never sees the delete and keeps the deleted key in its own copy.

### GDPR in an append-only world

"Delete everything about this customer" conflicts directly with "you cannot edit the middle of a file". For example, Geeta asks QuickCart to delete her data, and her order events sit in the middle of partition 7. There are three honest answers:

1. **Crypto-shredding** (destroying the key). Encrypt each customer's personal fields with a key for that customer. To erase, destroy the key. The data stays but can never be read. This is the standard answer.
2. **Compacted topic + tombstone.** It works only for *state* topics with keys.
3. **Short retention on topics with personal data.** Keep PII (personal data) for 30 days; keep anonymous totals for ever. Plan the split at the start.

Do not promise deletion on an event topic without one of these. Adding it later is a whole project, not a small fix.

**An everyday example:** crypto-shredding is like destroying the only key of a safe box in a bank. The box stays there, but nobody can ever open it again.

> **Boundary check:** Crypto-shredding covers only the fields that you encrypted. If the customer's email is the **record key**, or is in a header, it can still be read. Never use personal data as a key; use a customer ID that means nothing by itself.

**Special cases:**

- **Copies in later systems.** Capture files, data-lake tables, DLQ topics and read models all keep copies. Deletion must reach them, or the data survives there.
- **The key store is now critical.** If you lose the key store, you have erased **everyone**. Back it up, and test that you can restore it.

### Replay — moving the bookmark

Replay just means **changing a group's committed offsets**: to the earliest, to a chosen offset, or (most useful) **to a time**, such as "everything since Monday 06:00". You must **stop** the group first (changing offsets needs no active members). Then you restart it, and it processes from there.

Two production rules make replay safe:

- **Your consumer must be idempotent.** You *will* process again things that it already handled.
- **Replay into a new place, then switch.** Build a new read model next to the old one, check it, then move the traffic. Do not write over the live one while customers read it.

> **Production war story:** Incident **K5**. On a Tuesday after a long holiday weekend, a consumer group suddenly started to process **seven days** of history again: 40 million duplicate messages. Why? `offsets.retention.minutes` is **7 days** by default. The group did nothing during the break, so its committed offsets expired. Then `auto.offset.reset=earliest` did exactly what it was told. **Idempotency protected the data**; without it, this would have damaged the data. Fix: keep offsets for **14 days or more**, and alert when any group's committed offset disappears.

**An everyday example:** watching a recorded football match again. Going back in the recording does no harm. Calling the betting shop again about every goal does. Replay reads events again, and whatever your consumer **does** with them happens again.

> **Boundary check:** Replay is safe for consumers that **rebuild state** (a read model, a cache, a search index). It is dangerous for consumers with **side effects** (emails, payments, partner APIs). Never reset the offsets of a group with side effects unless it has a replay mode that turns the side effects off.

**Special cases:**

- **Times that you did not set.** "Reset to Monday 06:00" uses the record times, which normally come from the producer's clock. If a producer's clock is wrong, the start point is not exact. Start a little earlier and trust idempotency. For example, the bug came at 06:00, so start at 05:55.
- **History older than retention.** Those offsets no longer exist. Replay from Capture or tiered storage. That is different code, so test it before you need it.

> **Mini-challenge:** After fixing the projector bug, Amit suggests resetting **every** group on `orders.v1` to Monday 06:00 "to be safe". Which groups would you not touch?
>
> <details><summary>Answer</summary>
>
> Every group with side effects. The email sender would send four days of order confirmations again. Payments would see four days of orders again (safe only if it is perfectly idempotent, and still an unnecessary risk). Reset only the broken projector. It is best to start a new group that writes into a new container.
>
> </details>

### Partition count — the number you can't take back

You can **increase** the number of partitions of a topic. You can **never reduce** it. Increasing it has a bad side effect.

The partition is chosen by `hash(key) % partitions`, so **changing the number of partitions moves keys**. Events of one order that were in partition 7 may now go to partition 93. Then two consumers can process them at the same time, in the wrong order.

Here is what changing the number does to one order:

```mermaid
flowchart TB
  K["Events for order QC-20417<br/>key QC-20417"]
  subgraph OLD["Before: 60 partitions"]
    P7["Partition 7<br/>Placed and Paid still in flight"]
  end
  subgraph NEW["After expanding to 120 partitions"]
    P93["Partition 93<br/>Shipped lands here"]
  end
  K -->|"hash of key mod 60"| P7
  K -->|"hash of key mod 120"| P93
  P7 --> CA["Consumer A"]
  P93 --> CB["Consumer B"]
  CA --> X["Processed at the same time<br/>shipped before paid"]
  CB --> X
```

> **Production war story:** Incident **K10**. A team increased a topic from 60 to 120 partitions. Two days later, support saw orders marked "shipped" before "paid". No alert existed for processing in the wrong order; **customers** found it. The lesson: choose the number of partitions for peak parallel work **at the start**. Before you add partitions, let the waiting messages finish. Also add a **sequence number for each key**, and let the consumer check that it goes up. That check would have found the problem in minutes.

The sizing rule that works:

```text
partitions = ceil(peak_msgs_per_sec
                  / msgs_per_sec_one_consumer_handles)
             x 2
```

The ×2 gives spare room. QuickCart's clickstream is about 100,000 events/sec at the Black Friday peak, and one consumer handles \~2,000/sec. That is 50 consumers, so 100+ partitions. Choose a number that divides easily (**120**), so consumers get equal shares.

Also watch for **skew** (uneven load). One key may be much bigger than the others. It can be a huge business customer, or a `null` key that always goes to the same place. It can also be a fixed value like `"EU"`.

Then one partition does all the work and the others do nothing. More consumers change nothing. To fix it, use the *real* unit of order as the key (usually the order, not the customer), or split the hot key into smaller parts.

> **Boundary check:** More partitions are not free. Each one means open files and copy work on the brokers, and more leader elections when a broker fails. On Event Hubs, your tier limits the number. "Size for peak × 2" is a limit for one stream, not a habit for every topic.

**Special cases:**

- **Changing the number on Event Hubs.** Your tier decides if you can add partitions at all; check the quotas page. Assume that the number you choose at creation is the number you keep.
- **Adding partitions safely.** If you must add them to a topic with keys, pause producers for those keys, let consumers finish, then add. Or create a new topic with the right number and move consumers in a planned way.

> **Mini-challenge:** A new `inventory.v1` stream has a peak of 30,000 events a second, and one consumer handles 1,500 a second. How many partitions?
>
> <details><summary>Answer</summary>
>
> 30,000 / 1,500 = 20 consumers, × 2 for spare room = 40. Round up to a number that divides easily, such as 48 or 60. Then 6, 8, 12 or 24 consumers get equal shares.
>
> </details>

### Why new events take time to be searchable

**In plain English:** an event can reach the stream in milliseconds and still show up in a query minutes later. The delay is often in the step that loads it into the query store.

**The everyday example:** a post van could leave with one letter. It waits to fill up, because that is cheaper. Your letter waits too.

Many loading routes work in **batches**: they collect records, save them as a file, queue the file and then load it. Azure Data Explorer's queued ingestion works like this. Its batching policy closes a batch when a time, size or item limit is reached. The default time limit is minutes, so check the current value.

To find your delay:

1. Put a time stamp on the event when it is created.
2. Compare it with the time it arrived in the broker, then the time it was loaded.
3. Improve the longest stretch.

Then pick a route for the need:

| Need | Choice |
|---|---|
| Minutes are fine | Queued, batched loading: simple and cheap |
| Under a minute | A shorter batching time on the important table |
| A few seconds | **Streaming ingestion**: rows are sent directly, without collecting files |

Streaming ingestion must be switched on, and it suits many small flows better than huge volumes. The batching policy doesn't control it.

**When not to chase seconds:** if people read the data once an hour, faster loading only costs more.

**The mistake people make:** they make the batching time tiny for every table. That creates many small pieces and more work, so the whole load can get slower.

### Share groups — "Queues for Kafka"

In the past, only **one** consumer in a group owned a Kafka partition. This makes Kafka awkward for job queues. You cannot have 200 workers on a topic with 12 partitions, and one slow message blocks everything behind it in that partition.

**Share groups** (KIP-932, called "Queues for Kafka") let many consumers read the **same** partition together. Each record is confirmed or delivered again on its own. This is much more like a queue.

It is new. It arrived as early access in Kafka 4.0 and has improved since then. Before you use it in production, **check how mature it is in your Kafka version.** **Also check if your managed provider (Event Hubs, Confluent) supports it.** For now, the honest default is still: queue work goes to a queue.

**An everyday example:** a post office with one long line for all counters, not a line for each counter. The next free counter serves the next customer, and a slow customer at counter 3 delays nobody else.

> **Boundary check:** Share groups give up **order for each key**: two different consumers can process two records of QC-20417 at the same time. They also add no TTL per message, scheduling or sessions. If you need order, use a normal consumer group. If you need those features, use Service Bus.

## How Service Bus, Kafka and RabbitMQ handle it

All three products can carry the same `OrderPlaced`. The big difference is what is left after somebody has read it.

### Concept by concept

| Concept | Kafka / Event Hubs | Azure Service Bus | RabbitMQ |
|---|---|---|---|
| **Storage model** | A log that only adds to the end; reading does not delete | The broker tracks each message; Complete deletes it | The broker tracks each message; ack (confirm) deletes it (streams are different) |
| **Replay** | **Built in**: reset offsets to a time | No: once completed, it is gone (use auditing or Capture somewhere else) | Only with RabbitMQ **streams**; not with classic or quorum queues |
| **Fan-out** | Many consumer groups on **one copy** | Topic + subscriptions; each subscription holds its own copy | Exchange + one queue per consumer; each queue is a full copy |
| **Ordering** | Per partition, via key — free | Per **session** (FIFO via `SessionId`) | Per queue, single active consumer; breaks with competing consumers |
| **Limit on parallel work** | The number of partitions | No limit, unless sessions are on (then: the active sessions) | No limit: the systems you call become the limit |
| **Per-message TTL / scheduling / priority** | None | **Yes** — TTL, scheduled enqueue, deferral | TTL yes, priority queues yes, delay via plugin/TTL+DLX |
| **Dead-letter queue** | **You build it** (a topic + reason headers) | **Native**, with reason + description | Dead-letter exchange + `x-death` header |
| **Filtering / routing** | None in the broker: the consumer filters | SQL and correlation filters on subscriptions | Exchanges and bindings (routing rules): the richest routing |
| **Best speed range** | Hundreds of thousands to millions/sec | Thousands to tens of thousands/sec per namespace | Tens of thousands/sec per node |
| **What the broker stores per reader** | One offset per partition per group | Lock + delivery count per message | List of unconfirmed messages per channel |

In one sentence: **Kafka is excellent for "many readers of one saved stream".** **It is weak for "a list of jobs with retry rules".** Service Bus and RabbitMQ are the opposite.

**Example: one `OrderPlaced` that three teams need** (Payments, Inventory, Recommendations):

| | Kafka or Event Hubs | Service Bus | RabbitMQ |
|---|---|---|---|
| Copies stored | 1 (times replication) | 3 subscriptions, one copy each | 3 queues, one copy each |
| Broker state per team | 1 offset per partition | Lock and delivery count per message | Unconfirmed list per channel |
| Recommendations replays Monday | Reset its offsets | Not possible: completed means deleted | Not possible on classic and quorum queues |
| A fourth team joins | Add a group; it can read the history | Add a subscription; it sees only new messages | Add a queue and binding; it sees only new messages |

> **Boundary check:** The speed row in the table above is only a rough guide, not a test result. Message size, partitions, tier and client settings can change each number ten times up or down. Load-test your own messages before you choose by speed only.

> **Production war story:** A team used Kafka as a job queue to create PDFs. Some PDFs took 4 minutes, and `max.poll.interval.ms` was the default 5 minutes. Under load, a batch of slow jobs took longer. The consumer was removed in the middle of a job, the group rebalanced, and the jobs started again, for ever. The team reported "Kafka is dropping our jobs". Kafka dropped nothing. The work was long jobs that can each be retried, with no fan-out. That is **queue** work. They moved it to a queue and kept Kafka for the event stream. This mixed answer is right much more often than people expect (see [Chapter 7](#messaging-choosing)).

### Event Hubs — Kafka-shaped, Azure-managed

**Azure Event Hubs** is Azure's own event log with partitions, where new events are only added at the end. It speaks two protocols: its own (AMQP, with the `Azure.Messaging.EventHubs` SDK) and the **Kafka protocol**. You point an existing Kafka client at it, and it mostly just works.

"Mostly?" asked Meera.

"Read the last three rows first," said Nisha. "There you see what is still in preview, what we must run ourselves, and what we can't touch."

| Kafka concept | Event Hubs equivalent | Notes |
|---|---|---|
| Cluster | **Namespace** | The endpoint `<ns>.servicebus.windows.net` |
| Topic | **Event hub** | One per stream |
| Partition | Partition | You choose the number at creation; limits and changes depend on the tier (check the quotas page) |
| Consumer group | Consumer group | Advice: one active reader per partition per group |
| Committed offset | **Checkpoint** | The native SDK saves checkpoints in **Blob Storage**; the service saves the offsets of Kafka clients |
| Broker capacity | **Throughput units** (Standard), **processing units** (Premium), **capacity units** (Dedicated) | Standard TUs can auto-inflate |
| Retention | Retention period per event hub | Much longer on Premium/Dedicated than on Standard (check current limits) |
| Long-term archive | **Capture** | Automatically writes events to Blob/ADLS as Avro or Parquet files, so you can replay beyond retention |
| Confluent Schema Registry | **Azure Schema Registry** (in the namespace) | Avro and JSON Schema; see [Chapter 10](#messaging-schemas) |
| Compaction | **Log compaction** (GA on Premium/Dedicated) | Keyed state topics |
| Kafka transactions, Kafka Streams | Supported in **public preview** on Premium/Dedicated (as of the last check) | Verify current status before you depend on them |
| Kafka Connect | Runs against Event Hubs, but **you host the Connect workers** | Not a managed Connect service |
| Broker admin / KRaft internals | Not available | It is a managed service: you cannot change broker settings |

> **Watch out!** Event Hubs is **compatible with Kafka**, but it is not Kafka. Your producer code usually works without changes. But features arrived tier by tier, and some are still in preview. Some teams chose Event Hubs as a simple Kafka replacement. *Later* they found that a feature they needed was not in their tier. **Before you choose, compare the current compatibility list with the features you really need.**

**An everyday example:** a serviced flat compared with your own house. The flat has the same rooms and you can bring your furniture, but you cannot remove a wall or change the heater settings. You also never repair the heater.

**Special cases:**

- **Client settings made for your own Kafka.** Timeouts and refresh times that suit your own brokers can cause problems with a managed endpoint. Microsoft publishes advised Kafka client settings for Event Hubs; check them.
- **Throttling looks like slowness.** When you go over your throughput or processing units, Event Hubs slows you down and does not fail clearly. Kafka clients see slower requests and retries. Alert on throttled requests, as section 9 shows.

The Event Hubs tiers, in outline (never give limits from memory; check the quotas page that day):

| Tier | What you get | Good for |
|---|---|---|
| **Basic** | Very little: one consumer group, short retention, **no Kafka endpoint** | Practice and very small loads |
| **Standard** | Throughput units (with auto-inflate, automatic growth), Kafka endpoint, Capture (charged separately), several consumer groups | Most production streams |
| **Premium** | Better isolation with processing units, longer retention, compaction, preview Kafka transactions/Streams, more partitions | Serious streaming with steady speed |
| **Dedicated** | Clusters for one customer with capacity units, the highest limits | Very large or very sensitive loads |

### Where to run "real" Kafka on Azure

| Option | Operations work | Cost shape | Choose when |
|---|---|---|---|
| **Event Hubs (Kafka endpoint)** | Almost none | Pay for the capacity units of the tier | You want the Kafka protocol as a managed service and it has the features you need |
| **Confluent Cloud on Azure** (Azure Native ISV service) | Almost none | Highest; watch outgoing data, partitions and connectors | You need **full** Kafka (Connect, ksqlDB/Flink, Schema Registry, Cluster Linking) without your own Kafka team |
| **Strimzi on AKS** | High, but the operator automates it | Cheapest at large scale, **plus the engineers** | You already run AKS well and have (or will hire) a platform team |
| **Self-managed on VMs** | Highest | Cheap machines, expensive people | Rarely the right choice on Azure today |

Do not choose HDInsight for new Kafka work. Investment goes into the managed options above.

> **Aha!** The cost that nobody writes in the spreadsheet is **engineers' time**. A serious cluster that you host needs about half to one full-time engineer: upgrades, rebalancing, certificate changes, 3 AM alerts. Self-hosting usually becomes cheaper than managed only above about that one engineer's cost. Calculate honestly, and include on-call work.

**Example: QuickCart's choice.** Nisha's short list and the key question for each:

| Option | The key question | QuickCart's answer |
|---|---|---|
| Event Hubs | Does it have the features we need? | Yes: producers, consumers, Capture, compaction. No Connect or Streams needed yet |
| Confluent Cloud | Do we need its extra tools? | Not yet |
| Strimzi on AKS | Do we have a Kafka team? | No: Suresh has one SRE for everything |

Event Hubs Premium won, with a written condition to decide again: "the day we need managed Connect or Flink".

> **Boundary check:** This decision goes out of date. Prices, tiers and the Kafka feature list of Event Hubs change several times a year. Write the condition for looking again into the decision record, as QuickCart did.

Here are the four options on two axes. The positions are judgements from the table above, not measurements:

```mermaid
quadrantChart
  title Running Kafka on Azure
  x-axis Low ops burden --> High ops burden
  y-axis Kafka protocol only --> Full Kafka ecosystem
  quadrant-1 Full Kafka you run
  quadrant-2 Full Kafka managed for you
  quadrant-3 Kafka protocol on PaaS
  quadrant-4 Little reason to choose
  Event Hubs: [0.1, 0.25]
  Confluent Cloud: [0.18, 0.9]
  Strimzi on AKS: [0.62, 0.85]
  Self managed VMs: [0.84, 0.78]
```

### Securing Kafka listeners: TLS, identity and ACLs

A **listener** is a door through which clients connect to a broker (a Kafka server). A `PLAINTEXT` listener sends data unencrypted and asks nobody who they are. A private network doesn't fix that. It limits where a call can come from, not who makes it. Any pod that can reach QuickCart's brokers could read the orders topic with a new group name.

You need four layers, and each covers a gap in the others:

| Layer | Question it answers | Typical tool |
|---|---|---|
| Network | Who can reach the brokers? | Kubernetes NetworkPolicy, private network |
| Encryption | Can anyone listen on the wire? | TLS |
| Authentication | Who are you? | Mutual TLS or SASL |
| Authorisation | What may you do? | ACLs (access lists) |

Give each application its own identity. Then grant only what it needs: a producer writes to its topic, a consumer reads its topic and uses its group. With Kafka's tool it looks like this:

```bash
kafka-acls.sh --bootstrap-server kafka:9093 --command-config admin.properties \
  --add --allow-principal User:billing \
  --operation Read --topic orders --group billing
```

ACLs work only when an authoriser is switched on in the cluster. With Strimzi, you set listeners, users and ACLs as Kubernetes resources. With Event Hubs, TLS is required and Entra ID with Azure roles replaces ACLs.

**Move without an outage.** Add a secure listener beside the old one. Move clients one by one. Watch the old listener's connections fall to zero, then remove it.

**How to see that it works.** From a pod that should have no access, try to connect and read; both must fail. List consumer groups and look for names that nobody owns.

### Kafka vs Event Hubs vs Service Bus — when to choose which

| You need… | Pick | Because |
|---|---|---|
| Several separate teams reading the same stream | **Kafka / Event Hubs** | One copy, many bookmarks |
| Replay after a bug, or filling a new service from history | **Kafka / Event Hubs** (+ Capture for long history) | Offsets can move back |
| Constant speed of tens or hundreds of thousands per second | **Kafka / Event Hubs** | Adds and reads in order |
| Change data capture from a database | **Kafka** (Debezium + Connect) or Event Hubs with Connect that you host | A log is the natural form for CDC |
| Commands with retries, a built-in DLQ, scheduling, TTL, sessions | **Service Bus** | Features for single messages are built in |
| Sending by content to many subscribers | **Service Bus** (filters) or RabbitMQ | The log cannot filter |
| Long jobs (minutes each) | **Service Bus** or RabbitMQ | Lock renewal, settlement per message, no rebalance loop |
| All of the Kafka tools (Connect, Streams, Flink, ksqlDB) on Azure | **Confluent Cloud** or Strimzi on AKS | More than Event Hubs offers |
| Azure-native, very little operations work, Kafka clients already written | **Event Hubs** | Change a connection string, not your code |

**The decision rule:** *If the question is "who else needs to know that this happened, now and later?", use a log. If the question is "who will do this job, exactly once, with retries?", use a queue.*

"So can we switch Service Bus off now?" asked Meera.

"Then who makes the invoices?" asked Nisha. "We need both."

**Event Hubs** holds clickstream, inventory and order **events**. **Service Bus** carries commands like `CapturePayment` and `GenerateInvoice`.

> **Mini-challenge:** Place each job: (a) `GenerateInvoice`, a PDF job of 40 seconds for each order. (b) `PriceChanged`, which 12 services keep in cache and new services must load from the start. (c) Change data capture from the orders database.
>
> <details><summary>Answer</summary>
>
> (a) Service Bus: a long job, retried one by one, with no fan-out. (b) A compacted log topic: many readers, and a new service reads from offset 0 to get every current price. (c) A log: CDC is naturally an ordered stream of changes. It usually uses Debezium and Kafka Connect (your own Connect workers if you are on Event Hubs).
>
> </details>

```mermaid
flowchart TB
  Q1{"Do several independent<br/>consumers need the same data?"}
  Q2{"Do you need replay or<br/>history beyond minutes?"}
  Q3{"Do you need per-message TTL,<br/>scheduling, sessions or a native DLQ?"}
  Q4{"Do you need Connect, Streams<br/>or Flink as managed services?"}
  SB["Azure Service Bus<br/>commands and jobs"]
  SQ["Storage Queues or<br/>Service Bus Standard<br/>a simple work queue"]
  EH["Azure Event Hubs<br/>Kafka protocol on PaaS"]
  CC["Confluent Cloud on Azure<br/>or Strimzi on AKS"]
  Q1 -- "yes" --> Q4
  Q1 -- "no" --> Q2
  Q2 -- "yes" --> Q4
  Q2 -- "no" --> Q3
  Q3 -- "yes" --> SB
  Q3 -- "no" --> SQ
  Q4 -- "yes" --> CC
  Q4 -- "no" --> EH
```

## The Azure and C# implementation

You create Event Hubs, write safe producers and consumers, and replay old events.

> [!IMPORTANT]
> Turn auto-commit off. Commit only after your work is done.

Everything below shows **shape only, so check the names against the package version that you install** (`Confluent.Kafka`, `Azure.Messaging.EventHubs`, `Azure.Messaging.EventHubs.Processor`, `Azure.Identity`, `Azure.Storage.Blobs`).

### 1. Create the Event Hubs namespace and hubs

**The method, in plain English:**

1. Create one **namespace** per environment. Use Premium for production streams that need longer retention and steady speed, and Standard for the rest.
2. **Turn off local (SAS key) sign-in**, so only Microsoft Entra identities can connect.
3. Create one **event hub per stream**. Choose the number of partitions for peak parallel work (you may not be able to change it later).
4. Create one **consumer group for each reading team**. Never share `$Default` between teams.
5. Give each app's **managed identity** the smallest role: *Azure Event Hubs Data Sender* or *Data Receiver*, on the hub.
6. Turn on **Capture** for any stream that you may want to replay after retention ends.

```bicep
// Shape only — check API versions and property names on Microsoft Learn.
param location string = resourceGroup().location
param recsIdentityPrincipalId string

resource ns 'Microsoft.EventHub/namespaces@2024-01-01' = {
  name: 'qc-events-prod'
  location: location
  sku: { name: 'Premium', tier: 'Premium', capacity: 2 }   // processing units
  properties: {
    disableLocalAuth: true          // Entra ID only — no SAS keys to leak
    minimumTlsVersion: '1.2'
    zoneRedundant: true
  }
}

resource clickstream 'Microsoft.EventHub/namespaces/eventhubs@2024-01-01' = {
  parent: ns
  name: 'clickstream'
  properties: {
    partitionCount: 120             // sized for Black Friday peak × 2
    retentionDescription: {
      cleanupPolicy: 'Delete'
      retentionTimeInHours: 168     // 7 days hot; Capture keeps the rest
    }
  }
}

resource recsGroup 'Microsoft.EventHub/namespaces/eventhubs/consumergroups@2024-01-01' = {
  parent: clickstream
  name: 'recommendations-v2'
}

// Event Hubs Data Receiver, scoped to this one hub
resource recsReader 'Microsoft.Authorization/roleAssignments@2022-04-01' = {
  scope: clickstream
  name: guid(clickstream.id, recsIdentityPrincipalId, 'receiver')
  properties: {
    roleDefinitionId: subscriptionResourceId('Microsoft.Authorization/roleDefinitions',
      'a638d3c7-ab3a-418d-83e6-5f17a39d4fde')   // Azure Event Hubs Data Receiver
    principalId: recsIdentityPrincipalId
    principalType: 'ServicePrincipal'
  }
}
```

### 2. The idempotent, keyed producer

**The method, in plain English:**

1. Build **one** producer at startup, and use it for the whole life of the process.
2. Turn on **idempotence**, so network retries cannot create duplicate records.
3. Ask for `acks=all`. Also make sure the topic has `min.insync.replicas=2`. On Event Hubs, the service manages data safety for you.
4. Set a **key** on every message: the thing whose order matters. Use `orderId`, not `customerId` and not a random value.
5. Put the **message identity** (an idempotency key) and the **correlation ID** (an ID that links related messages) in **headers**. Then consumers can remove duplicates and trace without reading the body first.
6. Send and **wait** for the delivery report. Log the partition and offset.
7. On failure, check if it can be **retried**. If yes, wait and retry. If not, log and stop; do not loop.
8. **Flush** (send what is left) on shutdown.

```csharp
using System.Text;
using System.Text.Json;
using Confluent.Kafka;

public sealed class OrderEventPublisher : IAsyncDisposable
{
    private readonly IProducer<string, byte[]> _producer;   // step 1: one per process
    private readonly ILogger<OrderEventPublisher> _log;

    public OrderEventPublisher(ProducerConfig baseConfig, ILogger<OrderEventPublisher> log)
    {
        _log = log;
        var config = new ProducerConfig(baseConfig)
        {
            EnableIdempotence = true,                 // step 2
            Acks = Acks.All,                          // step 3 (+ min.insync.replicas=2)
            LingerMs = 5,                             // small wait, big batches
            CompressionType = CompressionType.Zstd,
            MessageTimeoutMs = 30_000,
        };
        _producer = new ProducerBuilder<string, byte[]>(config).Build();
    }

    public async Task PublishAsync(OrderPlaced evt, string correlationId, CancellationToken ct)
    {
        var message = new Message<string, byte[]>
        {
            Key = evt.OrderId,                                          // step 4
            Value = JsonSerializer.SerializeToUtf8Bytes(evt),
            Headers = new Headers
            {
                { "message-id",     Encoding.UTF8.GetBytes($"{evt.OrderId}:OrderPlaced:{evt.Version}") }, // step 5
                { "correlation-id", Encoding.UTF8.GetBytes(correlationId) },
                { "message-type",   Encoding.UTF8.GetBytes(nameof(OrderPlaced)) },
                { "schema-version", Encoding.UTF8.GetBytes("1") },
                { "sequence",       BitConverter.GetBytes(evt.Version) }  // per-key sequence (incident K10)
            }
        };

        try
        {
            var result = await _producer.ProduceAsync("orders.v1", message, ct);    // step 6
            _log.LogInformation("Published {OrderId} to {Partition}@{Offset}",
                evt.OrderId, result.Partition.Value, result.Offset.Value);
        }
        catch (ProduceException<string, byte[]> ex) when (!ex.Error.IsFatal &&
                                                          ex.Error.Code is ErrorCode.Local_MsgTimedOut
                                                                       or ErrorCode.NotEnoughReplicas)
        {
            // step 7: retriable — let the caller's resilience policy (or the outbox relay) try again
            _log.LogWarning(ex, "Retriable publish failure for {OrderId}", evt.OrderId);
            throw;
        }
    }

    public ValueTask DisposeAsync()
    {
        _producer.Flush(TimeSpan.FromSeconds(10));                          // step 8
        _producer.Dispose();
        return ValueTask.CompletedTask;
    }
}
```

> **Aha!** In QuickCart's real system, the **outbox relay** ([Chapter 3](#messaging-outbox)) calls `PublishAsync`, not the checkout request. The request writes the order and the outbox row in one SQL transaction, and the relay publishes. So losses like K3 can be recovered and are not permanent.

### 3. The safe consumer: manual commits, cooperative rebalancing, bounded retry and a DLQ topic

**The method, in plain English:**

1. Join a **named** consumer group. The name is your bookmark.
2. Turn auto-commit **off**.
3. Use **cooperative-sticky** sharing, and set `max.poll.interval.ms` higher than your worst-case batch time.
4. Poll (ask for records) in a loop. Never block the loop for long, because that is what gets you removed.
5. For each record, check the **idempotency key** first. If you have seen it, go straight to committing.
6. Do the work and **record the key**, if possible in the same database transaction.
7. On failure, retry **a few times** with waits between (keep the total much lower than the poll interval). Does it still fail? Publish it to a **dead-letter topic** with the reason in headers, then **commit past it**. Never let one bad record block a partition.
8. **Commit in batches** (every \~100 records). Always commit when a partition is taken away and at shutdown.
9. At shutdown, call **`Close()`**. It leaves the group cleanly, so the rebalance takes milliseconds and not a 45-second timeout.

```csharp
using System.Text;
using System.Text.Json;
using Confluent.Kafka;

public sealed class RecommendationsProjector : BackgroundService
{
    private const string Topic = "orders.v1";
    private const string DeadLetterTopic = "orders.v1.dlq";
    private const int CommitEvery = 100;
    private const int MaxAttempts = 3;

    private readonly IConsumer<string, byte[]> _consumer;
    private readonly IProducer<string, byte[]> _dlq;
    private readonly IIdempotencyStore _seen;
    private readonly IRecommendationsModel _model;
    private readonly ILogger<RecommendationsProjector> _log;
    private int _uncommitted;

    public RecommendationsProjector(ConsumerConfig baseConfig, ProducerConfig dlqConfig,
        IIdempotencyStore seen, IRecommendationsModel model, ILogger<RecommendationsProjector> log)
    {
        (_seen, _model, _log) = (seen, model, log);

        var config = new ConsumerConfig(baseConfig)
        {
            GroupId = "recommendations-v2",                                       // step 1
            EnableAutoCommit = false,                                             // step 2
            EnableAutoOffsetStore = false,                                        // StoreOffset only after the work is done
            AutoOffsetReset = AutoOffsetReset.Earliest,
            PartitionAssignmentStrategy = PartitionAssignmentStrategy.CooperativeSticky, // step 3
            MaxPollIntervalMs = 600_000,      // > worst-case batch, with margin
            SessionTimeoutMs = 45_000,        // heartbeats: background thread, leave alone
            IsolationLevel = IsolationLevel.ReadCommitted,
            GroupInstanceId = Environment.GetEnvironmentVariable("POD_NAME")      // static membership (StatefulSet)
        };

        _consumer = new ConsumerBuilder<string, byte[]>(config)
            .SetPartitionsAssignedHandler((_, parts) =>
                _log.LogInformation("Assigned {Partitions}", string.Join(",", parts)))
            .SetPartitionsRevokedHandler((c, parts) =>
            {
                _log.LogInformation("Revoked {Partitions}", string.Join(",", parts));
                SafeCommit(c);                                                    // step 8
            })
            .Build();

        _dlq = new ProducerBuilder<string, byte[]>(
            new ProducerConfig(dlqConfig) { Acks = Acks.All, EnableIdempotence = true }).Build();
    }

    protected override async Task ExecuteAsync(CancellationToken stoppingToken)
    {
        await Task.Yield();
        _consumer.Subscribe(Topic);
        try
        {
            while (!stoppingToken.IsCancellationRequested)                         // step 4
            {
                var result = _consumer.Consume(TimeSpan.FromMilliseconds(500));
                if (result is null) continue;
                await HandleAsync(result, stoppingToken);
            }
        }
        catch (OperationCanceledException) { /* shutting down */ }
        finally
        {
            SafeCommit(_consumer);
            _consumer.Close();                                                     // step 9
            _dlq.Flush(TimeSpan.FromSeconds(10));
        }
    }

    private async Task HandleAsync(ConsumeResult<string, byte[]> r, CancellationToken ct)
    {
        var messageId = Header(r, "message-id") ?? r.TopicPartitionOffset.ToString();

        if (await _seen.AlreadyProcessedAsync(messageId, ct))                      // step 5
        {
            MaybeCommit(r);
            return;
        }

        for (var attempt = 1; ; attempt++)
        {
            try
            {
                var evt = JsonSerializer.Deserialize<OrderPlaced>(r.Message.Value)
                          ?? throw new JsonException("null body");
                await _model.ApplyAsync(evt, messageId, ct);   // step 6: work + mark seen in one transaction
                MaybeCommit(r);
                return;
            }
            catch (JsonException ex)
            {
                // will never parse — retrying is pure waste
                await DeadLetterAsync(r, "deserialization-failed", ex, ct);
                MaybeCommit(r);
                return;
            }
            catch (Exception ex) when (attempt < MaxAttempts)
            {
                var delay = TimeSpan.FromMilliseconds(200 * Math.Pow(2, attempt - 1)); // 200, 400 ms
                _log.LogWarning(ex, "Attempt {Attempt} failed for {Id}; retrying in {Delay}", attempt, messageId, delay);
                await Task.Delay(delay, ct);
            }
            catch (Exception ex)
            {
                await DeadLetterAsync(r, "max-attempts-exceeded", ex, ct);         // step 7
                MaybeCommit(r);
                return;
            }
        }
    }

    private async Task DeadLetterAsync(ConsumeResult<string, byte[]> r, string reason, Exception ex, CancellationToken ct)
    {
        var headers = new Headers();
        foreach (var h in r.Message.Headers) headers.Add(h);                      // keep correlation-id etc.
        headers.Add("dlq-reason", Encoding.UTF8.GetBytes(reason));
        headers.Add("dlq-error", Encoding.UTF8.GetBytes(ex.GetType().Name + ": " + ex.Message));
        headers.Add("dlq-source", Encoding.UTF8.GetBytes(r.TopicPartitionOffset.ToString()));
        headers.Add("dlq-time", Encoding.UTF8.GetBytes(DateTimeOffset.UtcNow.ToString("O")));

        await _dlq.ProduceAsync(DeadLetterTopic,
            new Message<string, byte[]> { Key = r.Message.Key, Value = r.Message.Value, Headers = headers }, ct);
        _log.LogError(ex, "Dead-lettered {Source} ({Reason})", r.TopicPartitionOffset, reason);
    }

    private void MaybeCommit(ConsumeResult<string, byte[]> r)
    {
        _consumer.StoreOffset(r);                     // remembers "processed + 1" for this partition
        if (++_uncommitted >= CommitEvery) SafeCommit(_consumer);
    }

    private void SafeCommit(IConsumer<string, byte[]> c)
    {
        if (_uncommitted == 0) return;
        try { c.Commit(); _uncommitted = 0; }         // commits the stored offsets
        catch (KafkaException ex) { _log.LogWarning(ex, "Commit failed; records will be redelivered"); }
    }

    private static string? Header(ConsumeResult<string, byte[]> r, string key) =>
        r.Message.Headers.TryGetLastBytes(key, out var b) ? Encoding.UTF8.GetString(b) : null;
}
```

> **Watch out!** `StoreOffset` + `Commit()` works only with `EnableAutoOffsetStore = false` (set in the config above). Without it, the client stores offsets when records are *delivered*, not when you finish them. Do that, or commit explicit `TopicPartitionOffset(result.TopicPartition, result.Offset + 1)` values as the repo samples do. Choose one way and test it by killing the process in the middle of a batch.

> **Mini-challenge:** The DLQ topic is not available for a short time, so `DeadLetterAsync` throws an error. Follow what happens to the record and to the service.
>
> <details><summary>Answer</summary>
>
> The error leaves `HandleAsync` and the loop. The `finally` block commits only offsets already **stored**, which does not include this record, and then closes the consumer. In recent .NET versions, an unhandled error in a `BackgroundService` stops the host by default. So the pod restarts and the record is delivered again. Nothing is lost, which is the right way to fail. Make it visible: alert on restarts, and consider retrying the DLQ send a few times first.
>
> </details>

### 4. The Event Hubs-native way: `EventProcessorClient` with Blob checkpoints

If you are on Event Hubs and do not need the Kafka protocol, use the native SDK. It handles partition ownership, sharing the load between instances and saving checkpoints for you.

**The method, in plain English:**

1. Point the processor at a **Blob container**. Ownership and checkpoints are kept there.
2. Use **its own consumer group** for each reading application.
3. Decide where a partition starts when there is **no checkpoint** yet (for a replay: "7 days ago").
4. For each event: remove duplicates, process, and **save a checkpoint every N events** (not every event, because each checkpoint is a write to Blob).
5. Handle errors in the error handler. Never let an error escape from the event handler.

```csharp
using System.Collections.Concurrent;
using Azure.Identity;
using Azure.Messaging.EventHubs;
using Azure.Messaging.EventHubs.Consumer;
using Azure.Storage.Blobs;

var credential = new DefaultAzureCredential();   // managed identity in Azure

var checkpoints = new BlobContainerClient(                                    // step 1
    new Uri("https://qccheckpoints.blob.core.windows.net/recommendations-v2"), credential);

var processor = new EventProcessorClient(
    checkpoints,
    consumerGroup: "recommendations-v2",                                       // step 2
    fullyQualifiedNamespace: "qc-events-prod.servicebus.windows.net",
    eventHubName: "clickstream",
    credential);

processor.PartitionInitializingAsync += args =>                               // step 3
{
    args.DefaultStartingPosition = EventPosition.FromEnqueuedTime(DateTimeOffset.UtcNow.AddDays(-7));
    return Task.CompletedTask;
};

// Partitions are processed concurrently, so the counter map must be thread-safe.
var sinceCheckpoint = new ConcurrentDictionary<string, int>();

processor.ProcessEventAsync += async args =>                                  // step 4
{
    if (!args.HasEvent) return;
    try
    {
        var id = args.Data.MessageId ?? $"{args.Partition.PartitionId}:{args.Data.SequenceNumber}";
        if (!await seen.AlreadyProcessedAsync(id, args.CancellationToken))
            await model.ApplyAsync(args.Data.EventBody.ToObjectFromJson<ProductViewed>()!, id, args.CancellationToken);

        var n = sinceCheckpoint.GetValueOrDefault(args.Partition.PartitionId) + 1;
        if (n >= 100) { await args.UpdateCheckpointAsync(args.CancellationToken); n = 0; }
        sinceCheckpoint[args.Partition.PartitionId] = n;
    }
    catch (Exception ex)
    {
        // step 5: never throw out of the handler; send to a DLQ hub or log for triage
        logger.LogError(ex, "Failed event on partition {P}", args.Partition.PartitionId);
    }
};

processor.ProcessErrorAsync += args =>
{
    logger.LogError(args.Exception, "Processor error in {Operation} on {P}", args.Operation, args.PartitionId);
    return Task.CompletedTask;
};

await processor.StartProcessingAsync();
```

> **Boundary check:** The event handler above logs a failure and continues. So the next checkpoint moves past the failed event. This is on purpose, because one bad event must not block a partition. But it means that the failed event is skipped for ever, unless you also send it to a DLQ hub. A log entry alone is not a dead-letter queue.

### 5. Kafka clients on the Event Hubs Kafka endpoint, with Entra ID

Your existing `Confluent.Kafka` code can talk to Event Hubs if you change the connection settings. Use **OAuth with Microsoft Entra**, not a connection string copied into config.

```csharp
using Azure.Core;
using Azure.Identity;
using Confluent.Kafka;

const string ns = "qc-events-prod.servicebus.windows.net";
var credential = new DefaultAzureCredential();
var scope = $"https://{ns}/.default";

var config = new ProducerConfig
{
    BootstrapServers = $"{ns}:9093",
    SecurityProtocol = SecurityProtocol.SaslSsl,
    SaslMechanism = SaslMechanism.OAuthBearer,
    EnableIdempotence = true,
    Acks = Acks.All,
};

var producer = new ProducerBuilder<string, byte[]>(config)
    .SetOAuthBearerTokenRefreshHandler((client, _) =>
    {
        try
        {
            var token = credential.GetToken(new TokenRequestContext(new[] { scope }), default);
            client.OAuthBearerSetToken(token.Token,
                token.ExpiresOn.ToUnixTimeMilliseconds(), principalName: "quickcart-producer");
        }
        catch (Exception ex)
        {
            client.OAuthBearerSetTokenFailure(ex.Message);
        }
    })
    .Build();
// In Kafka terms, the "topic" is the event hub name: producer.ProduceAsync("orders", ...)
```

Shape only. Check the current Microsoft Learn sample for the exact scope and client settings.

### 6. Transactions: exactly-once from Kafka to Kafka

**The method, in plain English:**

1. Give the producer a **stable `transactional.id`**. Build it from what this instance owns, never from a random GUID. This lets Kafka **block zombies** (an old instance that still runs with the same ID).
2. Call `InitTransactions` **once** at startup.
3. For each batch: **begin**, produce the outputs, send the **input offsets into the transaction**, then **commit**.
4. On an error that can be retried: abort (cancel) and process the batch again. On a fatal error: exit and let the orchestrator (for example Kubernetes) restart you.
5. Readers after you use `isolation.level=read_committed`.

```csharp
_producer.InitTransactions(TimeSpan.FromSeconds(30));          // step 2, once

while (!ct.IsCancellationRequested)
{
    var batch = ConsumeBatch(maxRecords: 500, maxWait: TimeSpan.FromMilliseconds(200));
    if (batch.Count == 0) continue;

    _producer.BeginTransaction();                              // step 3
    try
    {
        foreach (var record in batch)
            foreach (var output in Transform(record))
                _producer.Produce("payments.v1", output);

        // the whole trick: offsets commit INSIDE the transaction
        _producer.SendOffsetsToTransaction(
            _consumer.Assignment.Select(tp => new TopicPartitionOffset(tp, _consumer.Position(tp))),
            _consumer.ConsumerGroupMetadata,
            TimeSpan.FromSeconds(30));

        _producer.CommitTransaction();
    }
    catch (KafkaTxnRequiresAbortException)
    {
        _producer.AbortTransaction();                          // step 4: reprocess
        RewindToLastCommitted();
    }
}
```

> **Watch out!** This is exactly-once **between Kafka topics only**. If `Transform` writes to SQL or calls PayGate, you are back to at-least-once. Then use the outbox and idempotent consumers. Also check that transactions are supported (and GA, generally available) on your platform before you depend on them. On Event Hubs, they have been in preview on Premium and Dedicated.

### 7. The replay: rebuilding the recommendations model in 20 minutes

Here is what QuickCart's next bad-deployment day looks like with a log.

**The method, in plain English:**

1. **Fix the bug** and deploy the corrected projector, but keep it **stopped**.
2. Create a **new** target (a new Cosmos DB container, `recs-v3`). Never replay over the live model.
3. Point the corrected projector at a **new consumer group**. Or move the offsets of the old group **to a time** just before the bug.
4. Start it. It reads from that time at full speed, and it is **idempotent**.
5. Watch the **lag and the seconds needed to catch up** fall to zero.
6. **Check** the new model (check some top products, compare counts).
7. **Switch** reads to `recs-v3`. Keep `recs-v2` for one day, then delete it.

```mermaid
flowchart TB
  BUG["Bad deploy found<br/>scores wrong since Monday 06:00"]
  FIX["Deploy fixed projector<br/>replicas = 0"]
  NEW["Create fresh read model<br/>Cosmos DB container recs-v3"]
  RESET["Reset group offsets<br/>to Monday 05:55"]
  RUN["Start projector<br/>replays 4 days at full speed"]
  LAG["Watch seconds-to-drain<br/>fall to zero"]
  CHECK["Verify recs-v3<br/>spot checks and counts"]
  SWAP["Switch reads to recs-v3<br/>keep recs-v2 one day"]
  BUG --> FIX --> NEW --> RESET --> RUN --> LAG --> CHECK --> SWAP
```

On Kafka that you host, or Confluent, step 3 uses the command line (with the group **stopped**):

```bash
kafka-consumer-groups.sh --bootstrap-server $BS \
  --group recommendations-v3 --topic orders.v1 \
  --reset-offsets --to-datetime 2026-11-02T05:55:00.000 --execute
```

On Event Hubs with the native SDK, the cleanest replay is a **new consumer group** (`recommendations-v3`) with `DefaultStartingPosition = EventPosition.FromEnqueuedTime(...)`, as in section 4. No checkpoints exist yet, so every partition starts at your time. For history **older than retention**, replay from the **Capture** files in Blob/ADLS.

### 8. Self-hosted on AKS with Strimzi: topics and brokers as code

If QuickCart had chosen full Kafka on AKS, every topic would be a custom resource file in Git, and never made by hand:

```yaml
apiVersion: kafka.strimzi.io/v1beta2
kind: KafkaTopic
metadata:
  name: orders.v1
  labels:
    strimzi.io/cluster: quickcart-kafka
spec:
  partitions: 120                 # sized for peak; can't go down later
  replicas: 3
  config:
    cleanup.policy: delete
    retention.ms: "604800000"     # 7 days
    min.insync.replicas: "2"      # pairs with producer acks=all
---
apiVersion: kafka.strimzi.io/v1beta2
kind: KafkaTopic
metadata:
  name: orders.v1.dlq
  labels:
    strimzi.io/cluster: quickcart-kafka
spec:
  partitions: 12                  # DLQ traffic is a trickle
  replicas: 3
  config:
    retention.ms: "2592000000"    # 30 days — you need time to triage
    min.insync.replicas: "2"
```

And these broker settings stop the classic failures:

```yaml
# in the Kafka custom resource, spec.kafka.config
min.insync.replicas: 2                  # K3
unclean.leader.election.enable: false   # no silent data loss on failover
auto.create.topics.enable: false        # a typo should fail, not create a topic
offsets.retention.minutes: 20160        # 14 days — K5
group.initial.rebalance.delay.ms: 3000  # let a rolling deploy settle
```

Also use three KRaft controllers, and spread brokers over availability zones (rack awareness). Add a **PodDisruptionBudget** (a limit on pods stopped at once). Give the JVM heap (Java memory) only \~20–25% of the container memory. Kafka wants the **page cache** (file cache of the operating system), not a huge heap.

A 6 GB heap in a 32 GB container is right; 24 GB will make it very slow.

The layout that you host looks like this:

```mermaid
flowchart TB
  GIT["Git<br/>Kafka and KafkaTopic custom resources<br/>orders.v1 and orders.v1.dlq"]
  OP["Strimzi operator<br/>running on AKS"]
  subgraph CL["Kafka cluster quickcart-kafka"]
    CTRL["Three KRaft controllers<br/>a majority survives losing one"]
    B1["Broker, zone 1<br/>small heap, big page cache"]
    B2["Broker, zone 2<br/>small heap, big page cache"]
    B3["Broker, zone 3<br/>small heap, big page cache"]
  end
  PDB["PodDisruptionBudget<br/>limits brokers taken down at once"]
  GIT -->|"never created by hand"| OP
  OP -->|"creates and reconciles"| CL
  PDB -.-> CL
```

### 9. Monitoring lag the way that actually helps

Lag is the one number that shows if you keep up. But **look at the direction, not only the size**.

"A lag of 50,000! Do we call everybody?" asked Amit.

"It's falling, so it's fine," said Nisha. "Call me when it's 5,000 and rising."

Put these two numbers on the dashboard:

```promql
# Seconds to drain — THE number during an incident
sum by (consumergroup) (kafka_consumergroup_lag)
  / clamp_min(sum by (consumergroup) (rate(kafka_consumergroup_current_offset[5m])), 1)

# Skew ratio — is one partition doing all the suffering? (> ~5 means yes, and more consumers won't help)
max by (consumergroup) (kafka_consumergroup_lag)
  / clamp_min(avg by (consumergroup) (kafka_consumergroup_lag), 1)
```

For Event Hubs, compare **incoming messages** with **outgoing messages** for each consumer group in Azure Monitor. Calculate lag from the checkpoints and the last sequence number added to each partition (the processor can give this with `ReadLastEnqueuedEventProperties`). Also alert on **throttled requests**: they mean that you have used all your throughput or processing units.

The short list of alerts (more in [Chapter 11](#messaging-operations)):

| Signal | Alert when | Catches |
|---|---|---|
| Seconds to catch up | > 5 minutes of traffic for 10 minutes | Falling behind |
| Uneven lag between partitions | Skew ratio > 5 | Hot keys (K4), poison records (K6) |
| Rebalance rate | More than 1 per minute, for a long time | Rebalance loops (K1, K9) |
| Under-replicated partitions (too few copies) | > 0 for 5 minutes | Broker or follower trouble |
| Offline partitions | > 0 for 1 minute: page someone | Data not available |
| Days until disk full | < 7 days | Disk-full outages (K2) |
| Replication lag to DR (disaster recovery region) | Rising for 15 minutes | A copy process that failed silently (K8) |
| DLQ topic rate | > 0 for a long time | Something before you is broken |
| Event Hubs throttled requests | > 0 for a long time | Not enough capacity |

### Production guardrails

Read the first two points together. A team that has only the first one can still lose orders, as in incident K3.

- [ ] Producer: `acks=all`, `enable.idempotence=true`, `linger.ms` ≈ 5, compression on, **wait for** delivery reports, one producer per process.
- [ ] Topic/broker: replication factor 3, `min.insync.replicas=2`, `unclean.leader.election.enable=false`, `auto.create.topics.enable=false`.
- [ ] Every message has a **key** (the ordering unit), a **message-id** header and a **correlation-id** header.
- [ ] Consumer: auto-commit **off**, cooperative-sticky, `max.poll.interval.ms` > worst-case batch, commit **after** work, commit **processed + 1**.
- [ ] Consumers are **idempotent**: replays and redeliveries are normal.
- [ ] A limited number of retries → **DLQ topic with reason headers** → commit past. Never retry for ever on the main path.
- [ ] Partitions sized for **peak × 2** at the start; consumers check the **sequence number** of each key.
- [ ] `offsets.retention.minutes` ≥ 14 days; alert if a group's offsets vanish.
- [ ] Consumer group IDs are **configuration**, not built from hostnames.
- [ ] Liveness probes (Kubernetes "are you alive" checks) test the broker connection on a **separate** thread pool, never the processing health.
- [ ] Event Hubs: local sign-in **disabled**, managed identities with Data Sender/Receiver roles, Capture on for streams you may replay, one consumer group per team.
- [ ] The GDPR plan is decided **before** the first personal-data event: crypto-shredding, tombstones or short retention.
- [ ] Monitor the **result** (lag, replication lag), not only the part (process is running).
- [ ] Topics and ACLs (access rules) are **code** in Git; no quick command-line changes in production.

## Hands-on lab

Here you can break things, and nobody gets an alert. Run Kafka on one node (KRaft mode, no ZooKeeper) and watch how the log behaves.

```bash
docker run -d --name kafka -p 9092:9092 apache/kafka:latest
alias k='docker exec -it kafka /opt/kafka/bin'

# 1. A topic with 3 partitions
docker exec -it kafka /opt/kafka/bin/kafka-topics.sh --bootstrap-server localhost:9092 \
  --create --topic orders.v1 --partitions 3 --replication-factor 1

# 2. Produce keyed messages: key:value
docker exec -it kafka /opt/kafka/bin/kafka-console-producer.sh --bootstrap-server localhost:9092 \
  --topic orders.v1 --property parse.key=true --property key.separator=:
# type:  QC-20417:placed   QC-20417:paid   QC-30001:placed   QC-20417:shipped   (Ctrl+C)

# 3. Read with partition and key printed
docker exec -it kafka /opt/kafka/bin/kafka-console-consumer.sh --bootstrap-server localhost:9092 \
  --topic orders.v1 --from-beginning --group recs \
  --property print.partition=true --property print.key=true
```

**What to look for:**

1. Every `QC-20417` event goes to the **same partition**, in order. `QC-30001` may go to another one.
2. Open a **second terminal** with the same consumer command (same `--group recs`). Watch the log line about partition assignment. The two consumers now **share** the three partitions. Produce more messages and see which terminal gets them.
3. **Stop one consumer** (Ctrl+C). In a few seconds the other one takes its partitions: that is a **rebalance**.
4. Start a consumer with a **different** group (`--group audit`) and `--from-beginning`. It gets **everything**, on its own. That is fan-out.
5. Stop all consumers in `recs`, then **replay**:

```bash
docker exec -it kafka /opt/kafka/bin/kafka-consumer-groups.sh --bootstrap-server localhost:9092 \
  --group recs --topic orders.v1 --reset-offsets --to-earliest --execute
```

Start the `recs` consumer again (without `--from-beginning`) and watch every message come back. Try `--to-datetime` with a time a few minutes ago.

> **Mini-challenge:** Increase the topic to 6 partitions (`kafka-topics.sh --alter --partitions 6`), then produce more `QC-20417` events. Do they still go to the old partition? Now you have *seen* incident K10.

## Production war stories

Nobody was careless in these four stories. A quiet graph, a shared thread pool, a new certificate and an old default setting were enough.

> **Production war story — K2, disk full, broker down.** Retention was set to 30 days when the cluster was quiet. Traffic became three times bigger over eight months, and nobody watched the disk graph. One broker filled its disk and crashed again and again, and the number of under-replicated partitions grew. The team noticed only **after** the failure, from the pod crash alert. To recover, they reduced retention on the biggest topic for a while, let the cleaner run, and then made the disk bigger. **Never delete `.log` files by hand.** The broker keeps these files open and keeps data about them, so you will damage the partition. To prevent it, alert on "days until the disk is full", not on "disk at 90%".

> **Production war story — K7, liveness probes killing healthy consumers.** Consumer pods restarted every few minutes. The liveness check ran on the same thread pool as the message processing. Under load, the check timed out, so Kubernetes stopped a healthy pod. The group rebalanced, the other pods got more work and became slower, and then their checks timed out too. A chain of failures made completely from good intentions. Fix: run the check on its own thread, and let liveness test the **broker connection**, not the processing health. Never let readiness (ready for work) and liveness measure the same thing.

Here is the loop as a picture:

```mermaid
flowchart TB
  L["Heavy load"] --> P["Liveness probe shares the processing<br/>thread pool and times out"]
  P --> K["Kubernetes kills<br/>a healthy pod"]
  K --> R["The group rebalances"]
  R --> S["Survivors get more partitions<br/>and slow down"]
  S -->|"their probes time out too"| P
  FIX["Probe on a dedicated thread<br/>liveness checks broker connectivity"] -.->|"breaks the loop"| P
```

> **Production war story — K8, cross-region replication silently stopped.** A planned disaster-recovery practice showed that the standby region was **11 days** behind. The MirrorMaker 2 connector (a copy tool) had failed after a certificate change and stayed in `FAILED` state. Nobody monitored the connector, only the clusters. The lesson is useful far beyond Kafka: **monitor the result** ("is data arriving in the other region?"). A part can be `RUNNING` and do nothing. (With Confluent, Cluster Linking is the managed replacement for MirrorMaker 2. With Event Hubs, look at its geo-replication options. Test failover in both cases.)

> **Production war story — K9, rebalance storm on every deploy.** Every deployment of a consumer with 20 instances caused a 4-minute gap in processing. Eager rebalancing meant twenty full stops to share everything again. The team changed to **cooperative-sticky** plus **static membership** on a StatefulSet. The gap at deployment fell from about 4 minutes to **under 10 seconds**.

## Interview corner

Cover the answer, say your own one aloud, then compare.

**Q: What is a partition, and why does the count matter so much?**
A partition is one ordered part of a topic. It sets the limit of both order (strict inside one, none between them) and parallel work (one consumer per partition per group). You can increase the number but never reduce it. Increasing it moves keys, which breaks order for keys with waiting messages. Size it for the peak at the start. → [Foundational bank](#messaging-interview-foundational)

**Q: `acks=all` is set. Are you durable?**
Not by itself. "All" means all *in-sync* replicas, and the ISR can shrink to one. You need `min.insync.replicas=2` on the topic (with RF 3), so the broker rejects writes and does not accept unprotected ones. You also need `unclean.leader.election.enable=false`. → [Production bank](#messaging-interview-production)

**Q: A consumer group's throughput is a sawtooth and logs are full of "revoked/assigned". What's wrong?**
It is a rebalance loop. Processing takes longer than `max.poll.interval.ms`, the member is removed in the middle of a batch, and it happens again. Increase the poll interval and/or reduce `max.poll.records`. Use cooperative-sticky. Move really long work to a job queue. Increasing `session.timeout.ms` does not help. → [Production bank](#messaging-interview-production)

**Q: Is Event Hubs a drop-in replacement for Kafka?**
It is a managed service that speaks the Kafka protocol, so clients mostly work without changes. But it does not have all of the Kafka tools. Compaction is available on Premium/Dedicated, transactions and Streams have been in preview there, you host Connect workers yourself, and you cannot change broker settings. Check the feature list for each tier against your needs. → [Principal bank](#messaging-interview-principal)

**Q: How do you rebuild a corrupted read model from Kafka?**
Fix the consumer and deploy it stopped. Create a new target. Move a group's offsets to a time before the bug (or use a new group that starts there). Replay safely (idempotent), check, then switch reads. Use Capture or tiered storage for history older than retention. → [Principal bank](#messaging-interview-principal)

## Check your understanding

1. Three teams consume `orders.v1` in three consumer groups. How many copies of each record does Kafka store, and what per-team state does it keep?

<details><summary>Answer</summary>

One copy (times the replication factor), and one committed offset per partition for each group. That is why another group costs almost nothing.

</details>

2. `acks=all` is set, and the ISR has become only the leader. With `min.insync.replicas=1`, what happens to the next write? And with 2?

<details><summary>Answer</summary>

With 1, it is confirmed after one copy, and it is lost if that broker dies (incident K3). With 2, it is rejected with `NOT_ENOUGH_REPLICAS`. This is a visible error, and the outbox tries again later.

</details>

3. A consumer group's speed graph looks like saw teeth all night. Which setting do you change first, and which one is the trap?

<details><summary>Answer</summary>

Reduce `max.poll.records` or increase `max.poll.interval.ms`: processing is too slow between polls. Increasing `session.timeout.ms` is the trap, because heartbeats were fine all the time.

</details>

4. A topic goes from 60 to 120 partitions. What breaks?

<details><summary>Answer</summary>

Keys move. New events of an order that is in progress can go to a different partition. A different consumer may read them, and they may be processed in the wrong order (incident K10).

</details>

5. You must delete a customer's data, and the email address is the record key on `customers.v1`. Does crypto-shredding the value fields solve it?

<details><summary>Answer</summary>

No. The key can still be read. Use IDs that mean nothing by themselves as keys. On a compacted topic, also write a tombstone for the key.

</details>

6. Long invoice PDF jobs (minutes each, no fan-out, retried one by one): Kafka or Service Bus?

<details><summary>Answer</summary>

Service Bus. It is job-queue work: lock renewal, settlement for each message and a built-in DLQ, with no rebalance loop.

</details>

## Key takeaways

- Kafka is a **logbook, not a to-do list**: reading does not delete, and every reader has its own bookmark. That gives **replay, cheap fan-out and speed**. You lose TTL per message, priority, scheduling and a built-in DLQ.
- **Partitions** set both the unit of order and the limit of parallel work. Use the smallest thing that needs order as the key. Size for peak × 2: you cannot reduce the number, and increasing it moves keys.
- Safe data needs **two settings**: `acks=all` **and** `min.insync.replicas=2` (plus no unclean leader election).
- Consumers: **auto-commit off**, commit **after** the work, commit **processed + 1**, **idempotent** handlers, limited retries → DLQ topic → commit past.
- Fix the **rebalance loop** with `max.poll.interval.ms` or smaller batches, and cooperative-sticky + static membership. Do not use the session timeout.
- Increase **offset retention** to 14+ days, or a long weekend will replay your whole topic.
- On Azure: use **Event Hubs** for a managed Kafka protocol (check the features of each tier). Use **Confluent Cloud** for all the tools. Use **Strimzi on AKS** if you have a platform team. Use **Capture** to replay beyond retention.
- Use logs for **events that many teams need**, and queues for **jobs that one worker must finish**. Most serious platforms, QuickCart too, run both.

## Next steps

- [Chapter 6 · RabbitMQ, the smart router](#messaging-rabbitmq)
- [Chapter 7 · Choosing a broker](#messaging-choosing)
- [Chapter 2 · Delivery, ordering and idempotency](#messaging-delivery)

## Sources

- Apache Kafka documentation — design, replication, consumer groups, KRaft, configuration reference: https://kafka.apache.org/documentation/
- KIP-932: Queues for Kafka (share groups): https://cwiki.apache.org/confluence/display/KAFKA/KIP-932%3A+Queues+for+Kafka
- Confluent documentation — idempotent producer, transactions and exactly-once semantics, cooperative rebalancing, static membership: https://docs.confluent.io/
- Confluent .NET client (`Confluent.Kafka`): https://github.com/confluentinc/confluent-kafka-dotnet
- Microsoft Learn — What is Azure Event Hubs for Apache Kafka: https://learn.microsoft.com/azure/event-hubs/azure-event-hubs-apache-kafka-overview
- Microsoft Learn — Event Hubs features, tiers and quotas: https://learn.microsoft.com/azure/event-hubs/event-hubs-features and https://learn.microsoft.com/azure/event-hubs/event-hubs-quotas
- Microsoft Learn — Log compaction in Event Hubs; Kafka Streams and transactions on Event Hubs (preview status): https://learn.microsoft.com/azure/event-hubs/log-compaction and https://learn.microsoft.com/azure/event-hubs/apache-kafka-streams
- Microsoft Learn — Event Hubs Capture: https://learn.microsoft.com/azure/event-hubs/event-hubs-capture-overview
- Microsoft Learn — `EventProcessorClient` and checkpointing with Blob Storage: https://learn.microsoft.com/azure/event-hubs/event-processor-balance-partition-load
- Microsoft Learn — Authenticate Kafka clients to Event Hubs with Microsoft Entra ID (OAuth): https://learn.microsoft.com/azure/event-hubs/authenticate-application
- Azure Marketplace / Microsoft Learn — Apache Kafka on Confluent Cloud, an Azure Native ISV service: https://learn.microsoft.com/azure/partner-solutions/apache-kafka-confluent-cloud/overview
- Strimzi documentation — running Kafka on Kubernetes: https://strimzi.io/documentation/
- Martin Kleppmann, *Designing Data-Intensive Applications*, chapter 11 (stream processing and logs).
- Jay Kreps, "The Log: What every software engineer should know about real-time data's unifying abstraction".
- Gregor Hohpe and Bobby Woolf, *Enterprise Integration Patterns*.
- QuickCart's incident patterns K1–K10 are adapted from the "Production Incidents" and "Kafka Runbook" notes in the author's Messaging Systems study repository.
- Apache Kafka documentation: [Consumer rebalance protocol](https://kafka.apache.org/40/operations/consumer-rebalance-protocol/).
- [Ingestion batching policy](https://learn.microsoft.com/en-us/kusto/management/batching-policy)
