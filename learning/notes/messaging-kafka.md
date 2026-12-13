---
title: Chapter 5 · Kafka and Event Hubs, the replayable firehose
track: Messaging
date: 2026-12-01
summary: Why an append-only log changes everything — partitions, consumer groups, offsets, rebalancing, retention and replay — and how to run it on Azure with Event Hubs, Confluent Cloud or Strimzi on AKS, in C#.
---

## In short

A queue is a to-do list: you take a job, you finish it, it is gone. **Kafka is a logbook**: every event is written down once, in order, and kept — and every reader keeps its own bookmark. That one change buys you **replay**, **near-free fan-out** and **enormous throughput**, and costs you per-message features like TTL, priority, scheduling and a built-in dead-letter queue. On Azure you get the log three ways: **Event Hubs** (Kafka protocol on PaaS), **Confluent Cloud** (full Kafka, managed), or **Strimzi on AKS** (full Kafka, yours to run). This chapter teaches the log properly, then shows you how to choose — and how not to get paged by it.

> **Related tracks:** [Data Engineering: Ch 5 · Delta Lake, Unity Catalog and streaming pipelines](#de-delta-streaming); [Data Engineering: Ch 2 · Connecting operational databases safely: watermarks, CDC and integration runtimes](#de-oltp-ingestion).

## The production crisis

**Year 3. A Thursday in October. 10:42.**

Meghna Joshi had been at QuickCart for exactly eleven working days when the recommendations went weird.

"Customers who bought this 4K monitor also bought… a garden hose, a baby monitor and forty-seven HDMI cables?" Naina Oberoi read the support ticket aloud in the war room, then turned her laptop around so everyone could see the product page. "That's on the homepage. In the EU. Right now."

The **Recommendations** service was simple on paper. It listened to `OrderPlaced`, `ProductViewed` and `InventoryChanged` events on Service Bus topics, and a little projector folded them into a read model — a Cosmos DB container of "people who bought X also bought Y" scores. Four days earlier, a refactor had swapped two arguments in the scoring function. Quantity and price had been multiplied in the wrong place. Every order since Monday had been poisoning the scores.

Tarun Bhatia found the bug in nine minutes. The fix was one line.

"Great," said Naina. "Ship it, then rebuild the scores from Monday."

There was a pause long enough to hear the air-conditioning. Somebody's phone buzzed with a Slack notification and nobody looked at it.

"Rebuild them from *what*?" Tarun said quietly. "Those events came through Service Bus subscriptions. The projector completed each message. **Complete means delete.** That's the whole point of a queue. The events from Monday are gone."

"We have the orders in SQL," someone offered.

"We have the *orders*," Meghna said. "We don't have the 31 million `ProductViewed` events. Those only ever existed as messages. We sampled clickstream into the queue at 10% because it was too expensive to send all of it — and even that 10% is gone now."

It took two engineers two days to rebuild an approximate model from SQL order history. Views were lost forever. The recommendations conversion rate — the one number the board actually watched — sat 18% below normal for a week.

At the retro, Meghna drew two pictures on the whiteboard. On the left, a queue: messages going in one side and disappearing out the other. On the right, a long strip of numbered boxes, with three little arrows pointing at different positions.

"This," she said, tapping the strip, "is a **log**. Nothing disappears when you read it. Each reader just keeps a bookmark. When the projector had a bug, we'd have fixed the code, moved its bookmark back to Monday morning, and replayed four days of events into a fresh container. Twenty minutes. Not two days."

"And clickstream?" asked Naina.

"Clickstream is about 8,000 events a second on a normal Tuesday and about 100,000 on Black Friday. A queue charges you per operation and tracks every message individually. A log is a file you append to. It's built for exactly this."

Naina looked at the two pictures for a long moment. "Fine. We add a log. But I want to understand what we're buying — and what's going to page Chetan at 3 AM because of it."

Three weeks later, the first thing that paged at 3 AM was the new projector. Its batches of recommendation updates took longer than five minutes under load. The log kept saying *you're dead* and taking its partitions away mid-work, then giving them back, then taking them away again. Throughput drew a perfect sawtooth all night. That one has a name — **the rebalance loop** — and you will meet it properly below.

Here's the whole incident, and what followed, at a glance:

```mermaid
timeline
  title The recommendations incident
  Monday : A refactor swaps two arguments in the scoring function : Every order from now on poisons the scores
  Thursday morning : A 4K monitor is paired with a garden hose on the EU homepage : Tarun finds the bug in nine minutes, a one-line fix
  Thursday, the war room : Rebuild from what? Complete means delete : 31 million ProductViewed events are gone
  The next two days : Two engineers rebuild an approximate model from SQL order history
  That week : Recommendations conversion sits 18 percent below normal
  The retro : Meghna draws a queue and a log : Naina agrees to add a log
  Three weeks later : The new projector pages at 3 AM in a rebalance loop
```

This chapter is about what Naina asked for: what you are actually buying.

## The core concept in plain English

### The ship's logbook

Picture an old sailing ship. Every hour the officer of the watch writes one line in the logbook: time, position, wind, anything notable. Lines are only ever **added at the end**. Nobody tears out a page, and nobody edits line 4,211 after it is written.

Now imagine several people need that logbook:

- The **captain** reads it live, line by line, to steer.
- The **navigator** is three days behind, recomputing the route.
- An **insurance investigator** comes aboard and reads from page one.

None of them removes anything. Each just keeps **their own bookmark** — "I've read up to line 4,211". The logbook doesn't care how many readers there are or how far behind they are.

That is Kafka: a **distributed, replicated, append-only log**. Producers append. Consumers read from a position they choose. **Nothing is removed when it is read.**

Compare how a queue and a log behave when three teams want the same message:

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

> **Aha!** The only per-reader state a Kafka broker keeps is **one number per partition**: "this group has read up to here". Adding a fourth team means adding a fourth number. The data isn't copied, and no existing reader is affected. That's why the eleventh consumer group costs almost nothing.

Where the analogy breaks: a ship's logbook is kept for ever. A Kafka log is trimmed by **retention**, by age or size, whether or not anyone has read it.

> **Boundary check:** "nothing is removed when it's read" is not "nothing is ever removed". If a reader falls further behind than retention, the records it hasn't read yet are deleted from under it, and the broker never warns the reader that it missed anything.

**Edge cases and exceptions:**

- **A bookmark that points at deleted pages.** A consumer behind retention gets "offset out of range", and `auto.offset.reset` decides what happens: `earliest` jumps to the oldest record still there (a silent gap), `latest` skips to now (a bigger silent gap). Alert when any group's lag approaches retention.
- **A brand-new reader.** A new group has no bookmark, so it also follows `auto.offset.reset`. Decide deliberately: a new analytics job probably wants `earliest`; a new alerting job probably doesn't want seven days of old alarms.

### Three superpowers — and the bill that comes with them

Because the log is not consumed, three things follow directly:

| Because… | You get |
|---|---|
| The messages are still there after reading | **Replay** — move a bookmark back and reprocess last Monday |
| A reader costs only a bookmark | **Near-free fan-out** — many independent teams on one stream |
| Reading is a sequential file read, often from the OS page cache | **Throughput** — millions of messages per second per cluster |

And three limits follow just as directly, because **a log is a file**, and files don't do per-item operations:

| Because… | You don't get |
|---|---|
| You can't edit the middle of a file | **Per-message TTL, priority or scheduling** |
| You can't cheaply delete one line | **Targeted deletion** (a real GDPR headache — more below) |
| The broker doesn't track individual messages | **A native dead-letter queue** — you build it yourself |

These aren't features someone forgot. They are structurally incompatible with "a file you append to". Keep both lists in your head and most Kafka design decisions become obvious.

**The everyday analogy:** a library's reference copy versus its lending copy. The reference copy stays on the shelf, and anyone can read it, as often as they like (a log). The lending copy leaves with one borrower, and the next person waits or goes without (a queue). Nobody expects the reference copy to remind them when it's due back.

> **Boundary check:** fan-out is nearly free on **storage**, not on **network**. Ten consumer groups reading the full clickstream move the bytes off the brokers ten times. On Event Hubs that shows up as egress against your throughput or processing units; on self-hosted Kafka, as broker network load.

**Edge cases and exceptions:**

- **The slow reader hurts the fast ones.** A group replaying last week reads old segments from disk and pushes recent data out of the page cache. Real-time readers on the same brokers then read from disk too. Schedule big replays off-peak, or throttle them with client quotas.
- **Replay only reaches back as far as retention.** Seven days of retention means a bug found on day eight can't be replayed from the log. Capture or tiered storage extends the reach.

### Topics, partitions and offsets — the logbook has many volumes

One logbook can only be written so fast and read by so many people at once. So Kafka splits each **topic** (a named log, like `orders.v1`) into **partitions** — think of them as separate volumes of the logbook, each with its own line numbers.

| Term | What it is | Plain English |
|---|---|---|
| **Topic** | A named log | The stream you publish to |
| **Partition** | One ordered slice of a topic | One volume of the logbook. The unit of **ordering** *and* **parallelism** |
| **Offset** | A position inside a partition | A line number — record 1,044,235 in volume 7 |
| **Broker** | A server holding partition data | One machine in the cluster |
| **Consumer group** | A named team of readers sharing partitions | How you scale reading |

Two rules hold everything up:

1. **Within a partition, order is strict.** Line 5 is always after line 4.
2. **Across partitions, there is no order at all.** Volume 3 line 10 and volume 7 line 10 have no relationship.

So how do you keep all events for **order QC-20417** in order? You give each message a **key** — `QC-20417` — and Kafka hashes the key to pick a partition. Same key, same partition, every time. Same partition, strict order. You get **per-entity ordering for free**, and different orders still spread across all partitions for parallelism.

> **Aha!** Ordering and parallelism aren't enemies in Kafka — as long as you choose the *smallest* thing that needs ordering. Key by `orderId`, and a million orders spread across 120 partitions while each order's events stay in sequence. Key by `"all"`, and you've built a single-lane road.

**Worked example: three orders on `orders.v1`** (partition numbers illustrative):

| Event, in the order produced | Key | Partition | Offset in that partition |
|---|---|---|---|
| `OrderPlaced` | QC-20417 | 7 | 1,044,235 |
| `OrderPlaced` | QC-30001 | 93 | 881,102 |
| `PaymentCaptured` | QC-20417 | 7 | 1,044,236 |
| `OrderShipped` | QC-20417 | 7 | 1,044,240 |

QC-20417's three events are in order in partition 7. Whether QC-30001's event is "before" or "after" them has no meaning: different volume, different line numbers.

> **Boundary check:** the broker keeps the order the producer **delivered**. If a producer retries a failed batch after a later one succeeded, the order on disk is already wrong. Idempotent producers keep per-partition order even with several requests in flight; without idempotence, set `max.in.flight.requests.per.connection=1` or accept reordering.

**Edge cases and exceptions:**

- **A `null` key.** Records with no key are spread across partitions in batches. That's fine for independent events and useless for anything that needs order.
- **Offsets aren't counts.** Transaction markers and compaction leave gaps, so "end offset minus start offset" overstates the number of records. Use it for lag, not for reconciliation.

> **Mini-challenge:** Meghna must key `clickstream.v1`. The options are `sessionId`, `productId` or no key. Recommendations need each session's views in order. Which one, and what's the risk?
>
> <details><summary>Answer</summary>
>
> `sessionId`: it's the smallest unit that needs order, and there are millions of sessions, so load spreads well. `productId` would create hot partitions on Black Friday's best-sellers. No key loses session order. The risk with `sessionId` is a bot session generating huge volumes on one partition; filter or sub-shard bots.
>
> </details>

### Brokers, replicas, leaders, followers and the ISR

A logbook kept on one ship sinks with the ship. So each partition is **replicated** to several brokers — usually three.

**In plain English:** every partition is kept on three machines, one of which is in charge. Only copies that are fully up to date are allowed to take over.

- One replica is the **leader**: it accepts all writes and serves reads.
- The others are **followers**: they continuously pull new records from the leader.
- The followers that are fully caught up form the **ISR** — the **in-sync replica set**. These are the copies that count for durability.

If the leader's broker dies, a follower **from the ISR** is promoted to leader and life continues. If a follower falls behind (slow disk, network trouble), it's dropped from the ISR until it catches up.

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

Two groups, one copy of the data, two completely independent sets of bookmarks. Payments can be real-time while Recommendations replays last week.

**The everyday analogy:** a wedding planner keeps the master guest list, and two assistants copy every change into their own notebooks. If the planner loses her phone, an assistant whose notebook is **up to date** takes over. An assistant who stopped copying an hour ago is not allowed to, or guests would vanish. The up-to-date assistants are the ISR.

> **Boundary check:** replication protects you from losing a **broker**, not from bad **data**. A producer bug that writes nonsense, or a poison record, is copied faithfully to all three replicas within milliseconds. Replication is not a backup; retention, Capture and the outbox are your recovery tools.

**Edge cases and exceptions:**

- **Three replicas, one zone.** If all replicas of a partition sit in the same availability zone, a zone outage takes them all. Strimzi's rack awareness (and Event Hubs zone redundancy) spread them out.
- **A follower that is slow, not dead.** A follower that falls behind for longer than a broker setting (`replica.lag.time.max.ms`) is dropped from the ISR. A cluster with a slow disk can therefore shrink its ISRs without any broker going down.

### `acks` and `min.insync.replicas` — the durability contract

When a producer sends a record, **when is it "written"?** That's the `acks` setting:

**In plain English:** you decide how many copies must exist before Kafka tells the producer "saved". The answer decides what a broker failure can cost you.

| `acks` | Producer waits for | Risk |
|---|---|---|
| `0` | Nothing — fire and forget | Loses messages freely. Fine for throwaway telemetry only |
| `1` | The leader only | Leader dies before followers copy it → acknowledged data lost |
| `all` | All **in-sync** replicas | Safe — **only if** paired with `min.insync.replicas` |

Here's the trap that bites more teams than any other Kafka setting. `acks=all` means "all **in-sync** replicas" — and the in-sync set can **shrink**. If two followers fall behind, the ISR is just the leader. "All" now means "one". You're back to `acks=1` and nobody noticed.

The fix is a second setting **on the broker or topic**:

```text
# producer
acks=all                 # wait for every in-sync replica

# broker / topic
min.insync.replicas=2    # and "every" must mean at least 2
```

With replication factor 3 and `min.insync.replicas=2`, you survive losing one broker. Lose a second, and the broker **rejects writes** with `NOT_ENOUGH_REPLICAS` instead of quietly accepting data it can't protect. **Loud failure beats silent loss.**

The same shrunken ISR under both settings:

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

> **Production war story:** At a company much like QuickCart (call it incident **K3**), a broker failed and about **4,000 acknowledged orders** vanished downstream. Producers had logged success for every one. `acks=all` was set; `min.insync.replicas` had been left at **1**. The ISR had silently shrunk to one replica — and that replica died. Nobody's monitoring caught it. A **finance reconciliation, three days later**, did. It was recoverable only because an outbox table ([Chapter 3](#messaging-outbox)) still held every event. Their fix: `min.insync.replicas=2` everywhere, plus a CI check that **fails the build** if any topic has `acks=all` with `min.insync.replicas=1`.

One more broker setting belongs in this contract: `unclean.leader.election.enable=false`. If it's `true`, an **out-of-sync** replica may become leader when no in-sync one is left — and it will silently discard every record it hadn't copied. Keep it off. Turn it on only as a signed-off, written-down, data-losing decision during an incident.

**The everyday analogy:** a company account that needs two signatures on every payment. If only one signatory is in the office, the bank refuses the cheque rather than accept it with one signature. Annoying on the day, and exactly why the account was set up that way.

**Worked example: a careless rolling restart.** Replication factor 3, `min.insync.replicas=2`:

| Moment | In-sync replicas | Writes with `acks=all` |
|---|---|---|
| Normal | 3 | Accepted |
| Broker 1 restarting | 2 | Accepted |
| Broker 2 restarted **before broker 1 has caught up** | 1 | **Rejected**: `NOT_ENOUGH_REPLICAS` |
| Broker 1 back in sync | 2 | Accepted again |

The rejection is the system working. The lesson for operations: a rolling restart must wait until the previous broker is back **in sync**, not merely back **up**. Strimzi does this check for you.

> **Boundary check:** `min.insync.replicas` only constrains producers that ask for `acks=all`. A producer configured with `acks=1` ignores it completely, so one team's "faster" setting can quietly undo the cluster's durability promise for their topic.

**Edge cases and exceptions:**

- **`min.insync.replicas` equal to the replication factor.** RF 3 with a minimum of 3 means any single broker restart blocks writes. Keep the minimum one below RF.
- **RF 2.** With a minimum of 2 you can't lose a broker for writes; with a minimum of 1 you can lose acknowledged data. RF 3 exists because neither is acceptable for orders.

### KRaft — the cluster's memory

Someone has to remember *which broker leads which partition*, which topics exist and who's in the ISR. For years that was a separate ZooKeeper ensemble. Modern Kafka uses **KRaft** — a small set of **controller** nodes inside Kafka itself, agreeing via the Raft consensus protocol. ZooKeeper was removed entirely in **Kafka 4.0**.

What it means for you: fewer moving parts, faster failover, and much higher partition counts per cluster. Run **three** controllers (tolerates losing one) — never two, because two can't form a majority after losing one.

**The everyday analogy:** a club committee that votes on decisions. Three members can outvote one absentee. Two members can't decide anything if one is ill, and four are no more resilient than three, because losing two still leaves a tie.

> **Boundary check:** controllers manage **metadata**: who leads what, which topics exist. If the controller quorum is lost, existing leaders may keep serving reads and writes for a while, but nothing can change: no new leaders when a broker dies, no topic changes. Treat lost quorum as an emergency even when traffic looks normal.

**Edge cases and exceptions:**

- **Upgrading an old ZooKeeper cluster.** You can't jump straight to Kafka 4.0; the cluster must first migrate to KRaft on a 3.x release that supports the migration. Plan it as its own project.
- **Combined mode.** Running controller and broker in one process is fine on a laptop. In production, separate controllers so a busy broker can't starve the quorum.

### Producers: keys, idempotence, batching and compression

A good producer does five things, and the first is the one people skip:

1. **One producer per process**, created at startup, kept for the process lifetime. Creating one per message opens new TCP connections and a new background batching thread every time — the most common Kafka performance bug.
2. **Key every message** with the entity whose order matters.
3. **Turn on idempotence** (`enable.idempotence=true`). The broker remembers a sequence number per producer and silently drops a repeat caused by a network retry. It costs almost nothing.
4. **Batch.** `linger.ms` says "wait up to N ms to fill a batch before sending". `linger.ms=5` is often a big throughput win for a tiny latency cost — the most under-used knob in Kafka.
5. **Compress.** `zstd` or `lz4` on batches shrinks network and disk dramatically for JSON.

And then: **await the delivery report.** A message sitting in the producer's in-memory buffer has not been sent. If the process dies, it's gone.

> **Watch out!** Idempotence removes duplicates **caused by the producer retrying**. It does *not* stop your application from calling `Produce` twice for the same business event (for example, after a crash and restart). That's what an idempotency key in a header plus an idempotent consumer is for — see [Chapter 2](#messaging-delivery).

**The everyday analogy:** a postman who runs to the post box with each letter, versus one who waits five minutes to fill his bag. The second delivers many more letters a day, and each letter is a few minutes later. `linger.ms` is those few minutes, measured in milliseconds.

**Worked example: clickstream at 8,000 events a second** (illustrative). With `linger.ms=0`, the producer sends whenever it can, so each request carries a handful of records and the brokers handle thousands of small requests a second. With `linger.ms=5`, each request carries batches of dozens of records per partition, and compression works much better on a full batch of similar JSON. Same events, a fraction of the requests, about 5 ms more latency on a stream nobody reads in real time.

> **Boundary check:** idempotence is per producer **session**. A restarted process gets a new producer ID, so the broker can't recognise a record it already accepted from the old one. Duplicates across restarts are the application's problem, which is why the outbox relay sends a `message-id` header.

**Edge cases and exceptions:**

- **The buffer fills up.** If brokers are slow, `Produce` eventually fails with a local "queue full" error instead of blocking for ever. Back off and retry, or let the outbox hold the backlog.
- **Messages that time out in the buffer.** After `message.timeout.ms`, an unsent record fails in its delivery report. If nobody awaits the report, it's lost silently.

### Transactions — exactly-once, but only inside Kafka

Kafka has real transactions: a producer can write to several partitions **and** commit the consumer offsets it read from, **atomically**. Either all of it happens or none of it does. Readers with `isolation.level=read_committed` never see the half-finished output.

That gives you **exactly-once processing for Kafka-to-Kafka** pipelines: read from `orders.v1`, compute, write to `payments.v1`, commit — as one unit.

The boundary is sharp: **a Kafka transaction does not include your database, an HTTP call or an email.** The moment anything outside Kafka is in the loop, you're back to at-least-once plus idempotency. Teams that read "exactly-once semantics" on a slide and assume it covers their SQL write learn this the expensive way.

**The everyday analogy:** a shop till that prints your receipt and updates the stock book in one action: either both happen or neither. But the till can't make the delivery van leave. Anything outside the till still needs its own safeguard.

**Edge cases and exceptions:**

- **A hung transaction stalls readers.** `read_committed` consumers can't read past the oldest open transaction in a partition. A producer that stalls mid-transaction holds them back until `transaction.timeout.ms` aborts it. Keep that timeout modest and alert on consumer lag in transactional pipelines.
- **Zombies need a stable id.** Fencing works only if the restarted instance uses the **same** `transactional.id`. Generate it from a GUID and two instances can both commit.

> **Mini-challenge:** a pipeline reads `orders.v1`, writes `payments.v1` in a Kafka transaction, and also inserts a row into Azure SQL. It crashes after the SQL insert but before `CommitTransaction`. What does the restarted pipeline do, and what ends up in SQL?
>
> <details><summary>Answer</summary>
>
> The transaction aborts, so neither the `payments.v1` records nor the offsets were committed. The restarted pipeline reprocesses the batch and writes `payments.v1` again, exactly once as far as Kafka readers can tell. SQL gets the row **twice**, unless the insert is idempotent (a unique key on the message ID). Kafka's exactly-once stopped at the edge of Kafka.
>
> </details>

### Consumers, consumer groups and offsets

A **consumer group** is a named team that splits a topic's partitions between its members. The rules are simple and strict:

- Each partition is read by **exactly one** member of a group at a time.
- Two consumers in the **same** group **split** the work.
- Two consumers in **different** groups each get **all** the messages, with their own bookmarks.
- **More members than partitions?** The extras sit idle. Partitions are the parallelism ceiling.

The bookmark itself is the **committed offset**. And *when* you commit decides your delivery semantics:

| You commit… | If you crash mid-work | Semantics |
|---|---|---|
| **Before** processing (or auto-commit on a timer) | The message is skipped forever | At-most-once — **silent loss** |
| **After** processing | The message is redelivered | At-least-once — duplicates, handled by idempotency |

So: **`enable.auto.commit=false`**, always, for anything that matters. Auto-commit saves your position on a timer whether or not the work succeeded.

One detail to tattoo somewhere: the offset you commit is **"the next record I want"** — the processed offset **plus one**. Commit `result.Offset` instead of `result.Offset + 1` and every restart reprocesses exactly one message. It's a maddening bug to find.

> **Aha!** The group name *is* the bookmark's identity. Rename the group, or derive it from a hostname or a GUID, and you start from scratch — either flooding yourself with history (`earliest`) or silently skipping everything (`latest`). Treat group IDs as production configuration.

**The everyday analogy:** a warehouse with twelve aisles and a team of pickers. Each aisle is assigned to one picker, who works down it in order and ticks a clipboard at the end of the aisle. Hire a fifteenth picker and three stand by the door, because there are only twelve aisles.

**Worked example: scaling past the partition count.** The recommendations projector reads a 12-partition topic. Lag rises on Black Friday, and the autoscaler goes from 6 pods to 20:

| Pods | Partitions per pod | Pods doing work |
|---|---|---|
| 6 | 2 | 6 |
| 12 | 1 | 12 |
| 20 | 1 or 0 | 12, with 8 idle and still billed |

Beyond 12, more pods add cost and rebalances, not throughput. Cap the autoscaler's maximum at the partition count.

> **Boundary check:** one consumer per partition means one **slow** record holds back its whole partition. The group can't hand the next record in that partition to an idle colleague. That's the price of ordering, and the reason poison records need the bounded retry and DLQ topic from section 3.

**Edge cases and exceptions:**

- **`auto.offset.reset` runs rarely.** It applies only when a group has **no** committed offset (a new group, or expired offsets), not on every restart. Teams test it once and forget it, then meet it again after a long weekend (incident K5).
- **Committing from the wrong thread.** Offsets for a partition must be committed by the consumer that owns it. Hand records to a worker pool and commit out of order, and a crash can skip records that weren't finished.

### Rebalancing — when the team changes

When a member joins, leaves or is declared dead, the group **rebalances**: partitions are redistributed. How that happens matters enormously:

**In plain English:** whenever the team of readers changes, Kafka reshuffles who reads which partition, and reading pauses while it does.

| Strategy | What happens | Effect on a rolling deploy |
|---|---|---|
| **Eager** (old default) | Every member stops, gives back *all* partitions, then everything is reassigned | 20 pods restarting = 20 full stop-the-world pauses |
| **Cooperative sticky** | Only the partitions that must move are moved; everyone else keeps working | Small, incremental hand-offs |
| **Static membership** (`group.instance.id`) | A member that comes back within `session.timeout.ms` reclaims its **exact** partitions — no rebalance at all | Near-zero gap with stable pod identities (e.g. a StatefulSet) |

And then there are the **two timeouts** that everyone confuses:

| Setting | Measures | Runs on |
|---|---|---|
| `session.timeout.ms` | "Have I heard a heartbeat from you?" | A **background thread** — almost always healthy |
| `max.poll.interval.ms` (default 5 minutes) | "Have you come back for more records?" — i.e. how long **your processing** may take between polls | **Your** processing loop |

**The rebalance loop** — QuickCart's 3 AM page — happens when processing a batch takes longer than `max.poll.interval.ms`:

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

The fix is **`max.poll.interval.ms`** (raise it above the realistic worst case) and **`max.poll.records`** (make each batch smaller) — **not** `session.timeout.ms`, which is the wrong turn almost everyone takes first. Heartbeats are fine; your processing is slow. And if the work is genuinely long — minutes per item — it's probably a **job-queue** workload that belongs on Service Bus or RabbitMQ, not on the log.

> **Boundary check:** cooperative rebalancing shrinks the pause but doesn't remove it: the partitions that move still stop briefly. Static membership trades the other way: a pod that **crashes** keeps its partitions reserved until `session.timeout.ms` passes, so those partitions sit unread for up to that long.

**Edge cases and exceptions:**

- **Switching from eager to cooperative.** You can't flip the assignor in one deploy; old and new members must agree. The usual route is two rolling deploys, the first listing both strategies. Check your client's documentation.
- **The newer rebalance protocol.** Recent Kafka versions move assignment to the broker side (KIP-848), which reduces client-side stop-the-world behaviour. Check support in your Kafka version, client and managed service before relying on it.

> **Mini-challenge:** the projector polls up to 500 records, and on a bad night each takes 1 second to apply. `max.poll.interval.ms` is the 5-minute default. Predict what happens, then pick the cheapest fix.
>
> <details><summary>Answer</summary>
>
> 500 seconds per batch exceeds 300 seconds, so the member is evicted mid-batch, the group rebalances, and the batch starts again: the sawtooth. The cheapest fix is `max.poll.records=100` (about 100 seconds a batch, with margin). Raising `max.poll.interval.ms` also works, but makes real failures slower to detect.
>
> </details>

### Retention, compaction and tiered storage

Since reading doesn't delete anything, **something else** has to. That's the topic's cleanup policy:

| Policy | Keeps | Use for | Example |
|---|---|---|---|
| `delete` | Everything newer than `retention.ms` / within `retention.bytes` | **Events** — facts that age out | `OrderPlaced`, `ProductViewed` |
| `compact` | The **newest value per key**, forever; older values for the same key are cleaned up | **State** — a rebuildable table | Current price of SKU-42, current stock level |
| `delete,compact` | Newest per key, but nothing older than the retention window | State with a hard age ceiling | Rare — be sure you mean it |

A **compacted** topic is magic for bootstrapping: a brand-new service reads it from offset 0 and arrives at **current state** without querying anyone's database. Writing a key with a **null value** (a *tombstone*) deletes that key.

Here's what compaction does to a small keyed state topic (the keys and values are placeholders):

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

> **Watch out!** Never compact an **event stream**. You'll keep only the latest event per order and throw away the history — which is exactly what an event stream exists to keep.

**Tiered storage** moves old log segments from broker disks to cheap object storage (S3, Azure Blob) while keeping them readable. It turns "we can afford 7 days" into "we can afford a year" — and it's the long-term cure for full disks.

**The everyday analogy:** `delete` is a CCTV recorder that overwrites footage older than 30 days. `compact` is your phone's contacts list: it keeps only each person's latest number, and deleting a contact removes them.

> **Boundary check:** compaction is lazy. The active segment is never compacted, and the cleaner runs on its own schedule, so readers can see several old values for a key before the newest. A compacted topic promises "at least the latest value per key", not "only" the latest.

**Edge cases and exceptions:**

- **Retention is per segment, not per record.** A segment is deleted only when its newest record passes `retention.ms`. On a quiet topic with large segments, data can live well beyond the configured retention. Tune `segment.ms` if that matters.
- **Tombstones don't last for ever.** A tombstone is kept for `delete.retention.ms` (a day by default), then removed. A consumer offline for longer never sees the delete, and keeps the deleted key in its own copy.

### GDPR in an append-only world

"Delete everything about this customer" collides head-on with "you can't edit the middle of a file". There are three honest answers:

1. **Crypto-shredding** — encrypt each customer's personal fields with a per-customer key; to erase, destroy the key. The bytes remain, permanently unreadable. The standard answer.
2. **Compacted topic + tombstone** — works only for keyed *state* topics.
3. **Short retention on personal-data topics** — keep PII 30 days; keep anonymous aggregates forever. Design the split up front.

Don't promise erasure on an event topic without one of these in place. Retrofitting it is a project, not a patch.

**The everyday analogy:** crypto-shredding is destroying the only key to a safe-deposit box. The box stays in the vault, but nobody can ever open it again.

> **Boundary check:** crypto-shredding covers only the fields you encrypted. If the customer's email is the **record key**, or sits in a header, it's still readable. Never use personal data as a key; use an opaque customer ID.

**Edge cases and exceptions:**

- **Copies downstream.** Capture files, data-lake tables, DLQ topics and read models all hold copies. Erasure has to reach them, or each one becomes the place the data survives.
- **The key store is now critical.** Lose the key store and you've crypto-shredded **everyone**. Back it up, and test restoring it.

### Replay — moving the bookmark

Replay is just **resetting a group's committed offsets** — to the earliest, to a specific offset, or (most usefully) **to a timestamp**: "everything since Monday 06:00". The group must be **stopped** first (an offset reset requires no active members), then you restart it and it reprocesses from there.

Two production rules make replay safe:

- **Your consumer must be idempotent.** You *will* reprocess things it already handled.
- **Replay into a new place, then switch.** Rebuild a fresh read model alongside the old one, verify it, then flip traffic — don't overwrite the live one while customers read it.

> **Production war story:** Incident **K5**. Tuesday after a long holiday weekend, a consumer group suddenly started reprocessing **seven days** of history — 40 million duplicate messages. Why? `offsets.retention.minutes` defaults to **7 days**. The group had been idle over the break, its committed offsets expired, and `auto.offset.reset=earliest` did exactly what it was told. **Idempotency absorbed the damage**; without it, this would have been a data-corruption incident. Fix: raise offset retention to **14 days or more**, and alert when any group's committed offset disappears.

**The everyday analogy:** rewatching a recorded football match. Rewinding the recording is harmless. Phoning the bookmaker again about every goal is not. Replay re-reads events; whatever your consumer **does** with them happens again.

> **Boundary check:** replay is safe for consumers that **rebuild state** (a read model, a cache, a search index). It's dangerous for consumers with **side effects** (emails, payments, partner APIs). Never reset the offsets of a side-effecting group without a replay mode that switches the side effects off.

**Edge cases and exceptions:**

- **Timestamps you didn't set.** "Reset to Monday 06:00" uses record timestamps, normally set by the producer's clock. A producer with a skewed clock makes the cut-off imprecise. Start a little earlier and rely on idempotency.
- **History older than retention.** The offsets no longer exist. Replay from Capture or tiered storage instead, which is a different code path you should test before you need it.

> **Mini-challenge:** after fixing the projector bug, Tarun proposes resetting **every** group on `orders.v1` to Monday 06:00 "to be safe". Which groups would you leave alone?
>
> <details><summary>Answer</summary>
>
> Every group with side effects: the email sender would re-send four days of order confirmations, and Payments would see four days of orders again (safe only if it's perfectly idempotent, and still a needless risk). Reset only the broken projector, preferably by starting a new group into a fresh container.
>
> </details>

### Partition count — the number you can't take back

You can **increase** a topic's partition count. You can **never decrease** it. And increasing it has a nasty side-effect: the key-to-partition mapping is `hash(key) % partitions`, so **changing the denominator moves keys**. Events for the same order that were in partition 7 may now land in partition 93 — and two consumers can process them concurrently, out of order.

Here's what changing the denominator does to one order:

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

> **Production war story:** Incident **K10**. Two days after a team scaled a topic from 60 to 120 partitions, support started seeing orders marked "shipped" before "paid". No alert existed for out-of-order processing; **customers** found it. The lesson: size partitions for peak parallelism **up front**, drain in-flight keys before expanding, and add a **sequence number per key** that the consumer asserts is increasing — the check that would have caught it in minutes.

The sizing rule that works:

```text
partitions = ceil(peak_msgs_per_sec
                  / msgs_per_sec_one_consumer_handles)
             x 2
```

The ×2 is headroom. For QuickCart's clickstream — about 100,000 events/sec at Black Friday peak, one consumer handling \~2,000/sec — that's 50 consumers, so 100+ partitions. Round to a number with useful factors (**120**) so consumer counts divide evenly.

And watch for **skew**: if one key dominates (a giant B2B customer, a `null` key that always hashes to the same place, a constant like `"EU"`), one partition does all the work while the rest idle. Adding consumers changes nothing. Fix it by keying on the *real* ordering unit (usually the order, not the customer) or by sub-sharding the hot key.

> **Boundary check:** more partitions aren't free. Each one is open files and replication work on the brokers, more leader elections when a broker fails, and on Event Hubs a number bounded by your tier. "Size for peak × 2" is a ceiling for one stream, not a habit for every topic.

**Edge cases and exceptions:**

- **Changing the count on Event Hubs.** Whether you can increase partitions at all depends on the tier; check the quotas page. Assume the number you pick at creation is the number you live with.
- **Expanding safely.** If you must expand a keyed topic, pause producers for the affected keys, let consumers drain, then expand. Or create a new topic with the right count and migrate consumers deliberately.

> **Mini-challenge:** a new `inventory.v1` stream peaks at 30,000 events a second, and one consumer handles 1,500 a second. How many partitions?
>
> <details><summary>Answer</summary>
>
> 30,000 / 1,500 = 20 consumers, × 2 for headroom = 40. Round up to a number with useful factors, such as 48 or 60, so 6, 8, 12 or 24 consumers divide evenly.
>
> </details>

### Share groups — "Queues for Kafka"

Historically, a Kafka partition is owned by **one** consumer in a group, which makes Kafka awkward for job-queue workloads: you can't have 200 workers on a 12-partition topic, and one slow message blocks everything behind it in that partition. **Share groups** (KIP-932, nicknamed "Queues for Kafka") let many consumers cooperatively read the **same** partition with per-record acknowledgement and redelivery — much more queue-like.

It's new. It arrived as early access in Kafka 4.0 and has been maturing since. Before you bet a production workload on it, **check its maturity in the Kafka version you run, and whether your managed provider (Event Hubs, Confluent) supports it.** For now, the honest default is still: queue workloads go to a queue.

**The everyday analogy:** a post office with one snaking queue feeding every counter, instead of a separate line per counter. Whoever is free serves the next customer, and a slow customer at counter 3 holds up nobody else.

> **Boundary check:** share groups give up **per-key ordering**: two records for QC-20417 can be processed at the same time by different consumers. They also don't add per-message TTL, scheduling or sessions. If you need ordering, a classic consumer group is still the tool; if you need those features, use Service Bus.

## How Service Bus, Kafka and RabbitMQ handle it

### Concept by concept

| Concept | Kafka / Event Hubs | Azure Service Bus | RabbitMQ |
|---|---|---|---|
| **Storage model** | Append-only log; reading doesn't delete | Broker tracks each message; Complete deletes | Broker tracks each message; ack deletes (streams excepted) |
| **Replay** | **Native** — reset offsets to a time | No — once completed, it's gone (use auditing/Capture elsewhere) | Only with RabbitMQ **streams**; classic/quorum queues: no |
| **Fan-out** | Many consumer groups on **one copy** | Topic + subscriptions; each subscription holds its own copy | Exchange + one queue per consumer; each queue is a full copy |
| **Ordering** | Per partition, via key — free | Per **session** (FIFO via `SessionId`) | Per queue, single active consumer; breaks with competing consumers |
| **Parallelism ceiling** | Number of partitions | No ceiling — unless sessions are on (then: active sessions) | No ceiling — downstream becomes the limit |
| **Per-message TTL / scheduling / priority** | None | **Yes** — TTL, scheduled enqueue, deferral | TTL yes, priority queues yes, delay via plugin/TTL+DLX |
| **Dead-letter queue** | **You build it** (a topic + reason headers) | **Native**, with reason + description | Dead-letter exchange + `x-death` header |
| **Filtering / routing** | None in the broker — consumer filters | SQL and correlation filters on subscriptions | Exchanges and bindings — the richest routing |
| **Throughput sweet spot** | Hundreds of thousands to millions/sec | Thousands to tens of thousands/sec per namespace | Tens of thousands/sec per node |
| **Per-reader state on broker** | One offset per partition per group | Lock + delivery count per message | Unacked set per channel |

The one-sentence version: **Kafka is superb at "many readers of one durable stream" and mediocre at "a list of jobs with retry rules".** Service Bus and RabbitMQ are the opposite.

**Worked example: one `OrderPlaced`, three teams that need it** (Payments, Inventory, Recommendations):

| | Kafka or Event Hubs | Service Bus | RabbitMQ |
|---|---|---|---|
| Copies stored | 1 (times replication) | 3 subscriptions, one copy each | 3 queues, one copy each |
| Broker state per team | 1 offset per partition | Lock and delivery count per message | Unacked set per channel |
| Recommendations replays Monday | Reset its offsets | Impossible: completed means deleted | Impossible on classic and quorum queues |
| A fourth team joins | Add a group; reads history if it wants | Add a subscription; sees only new messages | Add a queue and binding; sees only new messages |

> **Boundary check:** the throughput row in the table above is order-of-magnitude guidance, not a benchmark. Message size, partitions, tier and client settings move each number by a factor of ten in either direction. Load-test your own payloads before you choose on throughput alone.

> **Production war story:** A team used Kafka as a job queue for PDF generation. Some PDFs took 4 minutes; `max.poll.interval.ms` was the 5-minute default. Under load, a batch of slow jobs exceeded it, the consumer was evicted mid-job, the group rebalanced, the jobs restarted — forever. They reported it as "Kafka is dropping our jobs". Kafka dropped nothing. The workload — long-running, individually-retriable jobs with no fan-out — was a **queue** workload. They moved it to a queue and kept Kafka for the event stream. That hybrid split is the right answer far more often than people expect (more in [Chapter 7](#messaging-choosing)).

### Event Hubs — Kafka-shaped, Azure-managed

**Azure Event Hubs** is Azure's own partitioned, append-only event log. It speaks two protocols: its own (AMQP, with the `Azure.Messaging.EventHubs` SDK) and the **Kafka protocol** — point an existing Kafka client at it and it mostly just works. Here's the translation table:

| Kafka concept | Event Hubs equivalent | Notes |
|---|---|---|
| Cluster | **Namespace** | The endpoint `<ns>.servicebus.windows.net` |
| Topic | **Event hub** | One per stream |
| Partition | Partition | Count chosen at creation; limits and changeability depend on tier — check the quotas page |
| Consumer group | Consumer group | Recommended: one active reader per partition per group |
| Committed offset | **Checkpoint** | Native SDK stores checkpoints in **Blob Storage**; Kafka clients' offsets are stored by the service |
| Broker capacity | **Throughput units** (Standard), **processing units** (Premium), **capacity units** (Dedicated) | Standard TUs can auto-inflate |
| Retention | Retention period per event hub | Much longer on Premium/Dedicated than Standard — check current limits |
| Long-term archive | **Capture** | Automatically writes events to Blob/ADLS as Avro or Parquet — replay beyond retention |
| Confluent Schema Registry | **Azure Schema Registry** (in the namespace) | Avro and JSON Schema; see [Chapter 10](#messaging-schemas) |
| Compaction | **Log compaction** (GA on Premium/Dedicated) | Keyed state topics |
| Kafka transactions, Kafka Streams | Supported in **public preview** on Premium/Dedicated (as of the last check) | Verify current status before you depend on them |
| Kafka Connect | Runs against Event Hubs, but **you host the Connect workers** | Not a managed Connect service |
| Broker admin / KRaft internals | Not exposed | It's PaaS — no broker configs to tune |

> **Watch out!** Event Hubs is **Kafka-compatible**, not Kafka. Your producer code will usually work unchanged — but features have landed tier by tier and some are still in preview. Teams have committed to Event Hubs as a drop-in Kafka and *then* discovered a feature they relied on wasn't available on their tier. **Check the current compatibility list against your actual feature needs before choosing.**

**The everyday analogy:** a serviced flat versus a house you own. The serviced flat has the same rooms and you can move your furniture in, but you can't knock down a wall or change the boiler settings. You also never fix the boiler.

**Edge cases and exceptions:**

- **Client defaults tuned for self-hosted Kafka.** Timeouts and metadata refresh intervals that suit your own brokers can misbehave against a PaaS endpoint. Microsoft publishes recommended Kafka client settings for Event Hubs; check them.
- **Throttling looks like slowness.** When you exceed your throughput or processing units, Event Hubs throttles rather than failing loudly. Kafka clients see slower requests and retries. Alert on throttled requests, as section 9 shows.

Event Hubs tiers, in shape (never quote limits from memory — check the quotas page on the day):

| Tier | What you get | Good for |
|---|---|---|
| **Basic** | Minimal: one consumer group, short retention, **no Kafka endpoint** | Toy and tiny workloads |
| **Standard** | Throughput units (with auto-inflate), Kafka endpoint, Capture (billed separately), multiple consumer groups | Most production streams |
| **Premium** | Dedicated-style isolation on processing units, longer retention, compaction, preview Kafka transactions/Streams, more partitions | Serious streaming with predictable latency |
| **Dedicated** | Single-tenant clusters on capacity units, the highest limits | Very large or very sensitive workloads |

### Where to run "real" Kafka on Azure

| Option | Ops burden | Cost shape | Choose when |
|---|---|---|---|
| **Event Hubs (Kafka endpoint)** | Near zero | Pay for capacity units of the tier | You want the Kafka protocol on PaaS and your feature list fits |
| **Confluent Cloud on Azure** (Azure Native ISV service) | Near zero | Highest; watch egress, partitions and connectors | You need **full** Kafka — Connect, ksqlDB/Flink, Schema Registry, Cluster Linking — without a Kafka team |
| **Strimzi on AKS** | High but automated by the operator | Cheapest at scale — **plus the engineers** | You already run AKS well and have (or will hire) a platform team |
| **Self-managed on VMs** | Highest | Cheap infra, expensive people | Rarely the right answer today on Azure |

Don't pick HDInsight for new Kafka work; the managed options above are where the investment is.

> **Aha!** The cost line nobody puts in the spreadsheet is **engineering time**. A serious self-hosted cluster needs roughly half to one full-time engineer — upgrades, rebalancing, certificate rotations, 3 AM pages. The crossover where self-hosting beats managed is usually around that one engineer's cost. Do the arithmetic honestly, on-call included.

**Worked example: QuickCart's choice.** Meghna's shortlist and the deciding question for each:

| Option | The deciding question | QuickCart's answer |
|---|---|---|
| Event Hubs | Does our feature list fit? | Yes: producers, consumers, Capture, compaction. No Connect or Streams yet |
| Confluent Cloud | Do we need the ecosystem? | Not yet |
| Strimzi on AKS | Do we have a Kafka team? | No: Chetan has one SRE for everything |

Event Hubs Premium won, with a written trigger to revisit: "the day we need managed Connect or Flink".

> **Boundary check:** this decision goes stale. Prices, tiers and Event Hubs' Kafka feature list change several times a year. Write the trigger for revisiting it into the decision record, as QuickCart did.

The four options on two axes. These placements are judgement calls from the table above, not measurements:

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

### Kafka vs Event Hubs vs Service Bus — when to choose which

| You need… | Pick | Because |
|---|---|---|
| Several independent teams reading the same stream | **Kafka / Event Hubs** | One copy, many bookmarks |
| Replay after a bug, or bootstrapping a new service from history | **Kafka / Event Hubs** (+ Capture for long history) | Offsets can move backwards |
| Sustained throughput in the tens or hundreds of thousands per second | **Kafka / Event Hubs** | Sequential append and read |
| Change data capture from a database | **Kafka** (Debezium + Connect) or Event Hubs with self-hosted Connect | The log is the natural CDC shape |
| Commands with retries, a native DLQ, scheduling, TTL, sessions | **Service Bus** | Per-message features are built in |
| Content-based routing to many subscribers | **Service Bus** (filters) or RabbitMQ | The log can't filter |
| Long-running jobs (minutes each) | **Service Bus** or RabbitMQ | Lock renewal, per-message settlement, no rebalance loop |
| Full Kafka ecosystem (Connect, Streams, Flink, ksqlDB) on Azure | **Confluent Cloud** or Strimzi on AKS | Beyond what Event Hubs offers |
| Azure-native, minimal ops, Kafka clients already written | **Event Hubs** | Change a connection string, not your code |

**The decision rule:** *If the question is "who else needs to know this happened, now and later?", use a log. If the question is "who will do this job, exactly once, with retries?", use a queue.* QuickCart ended up with both: **Event Hubs** for clickstream, inventory and order **events**, and **Service Bus** for commands like `CapturePayment` and `GenerateInvoice`.

> **Mini-challenge:** place each workload: (a) `GenerateInvoice`, a 40-second PDF job per order; (b) `PriceChanged`, which 12 services cache and new services must bootstrap from; (c) change data capture from the orders database.
>
> <details><summary>Answer</summary>
>
> (a) Service Bus: a long, individually retried job with no fan-out. (b) A compacted log topic: many readers, and a newcomer reads from offset 0 to get every current price. (c) A log: CDC is naturally an ordered stream of changes, usually through Debezium and Kafka Connect (self-hosted Connect workers if you're on Event Hubs).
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

Everything below is **shape only — check names against the package version you install** (`Confluent.Kafka`, `Azure.Messaging.EventHubs`, `Azure.Messaging.EventHubs.Processor`, `Azure.Identity`, `Azure.Storage.Blobs`).

### 1. Create the Event Hubs namespace and hubs

**The algorithm, in plain English:**

1. Create one **namespace** per environment — Premium for production streams that need longer retention and predictable latency, Standard for the rest.
2. **Disable local (SAS key) auth** so only Microsoft Entra identities can connect.
3. Create one **event hub per stream**, with a partition count sized for peak parallelism (you may not be able to change it later).
4. Create one **consumer group per reading team** — never share `$Default` between teams.
5. Grant each app's **managed identity** the narrowest role: *Azure Event Hubs Data Sender* or *Data Receiver*, scoped to the hub.
6. Turn on **Capture** for any stream you might want to replay beyond retention.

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

**The algorithm, in plain English:**

1. Build **one** producer at startup; reuse it for the life of the process.
2. Enable **idempotence** so network retries can't create duplicate records.
3. Ask for `acks=all` (and make sure the topic has `min.insync.replicas=2` — on Event Hubs, durability is managed for you).
4. **Key** every message by the entity whose order matters — `orderId`, not `customerId`, not random.
5. Put the **message identity** (an idempotency key) and the **correlation ID** in **headers**, so consumers can dedupe and trace before deserialising.
6. Send and **await** the delivery report. Log partition and offset.
7. On failure, check whether it's **retriable**: back off and retry; otherwise log and stop — don't spin.
8. **Flush** on shutdown.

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

> **Aha!** In QuickCart's real system, `PublishAsync` is called by the **outbox relay** ([Chapter 3](#messaging-outbox)), not by the checkout request. The request writes the order and the outbox row in one SQL transaction; the relay publishes. That's how K3-style losses become recoverable instead of permanent.

### 3. The safe consumer: manual commits, cooperative rebalancing, bounded retry and a DLQ topic

**The algorithm, in plain English:**

1. Join a **named** consumer group — the name is your bookmark.
2. Turn **off** auto-commit.
3. Use **cooperative-sticky** assignment, and set `max.poll.interval.ms` above your worst-case batch time.
4. Poll in a loop. Never block the loop for long; that's what evicts you.
5. For each record, check the **idempotency key** first. Seen it? Skip to committing.
6. Do the work and **record the key** — ideally in the same database transaction.
7. On failure: retry **a few times** with backoff (keep the total well under the poll interval). Still failing? Publish to a **dead-letter topic** with the reason in headers, then **commit past it**. Never let one bad record wedge a partition.
8. **Commit in batches** (every \~100 records), and always commit on partition revoke and on shutdown.
9. On shutdown, **`Close()`** — it leaves the group cleanly so the rebalance takes milliseconds, not a 45-second timeout.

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

> **Watch out!** `StoreOffset` + `Commit()` works only with `EnableAutoOffsetStore = false` (set in the config above) — otherwise the client stores offsets as records are *delivered*, not when you finish them. Either do that, or commit explicit `TopicPartitionOffset(result.TopicPartition, result.Offset + 1)` values like the repo samples do. Pick one approach and test it with a kill-mid-batch test.

> **Mini-challenge:** the DLQ topic is briefly unavailable, so `DeadLetterAsync` throws. Trace what happens to the record and to the service.
>
> <details><summary>Answer</summary>
>
> The exception escapes `HandleAsync` and the loop. The `finally` block commits only offsets already **stored**, which excludes this record, then closes the consumer. In recent .NET versions an unhandled `BackgroundService` exception stops the host by default, so the pod restarts and the record is redelivered. Nothing is lost, which is the right failure. Make it loud: alert on restarts, and consider retrying the DLQ produce a few times first.
>
> </details>

### 4. The Event Hubs-native way: `EventProcessorClient` with Blob checkpoints

If you're on Event Hubs and don't need the Kafka protocol, the native SDK handles partition ownership, load balancing across instances and checkpointing for you.

**The algorithm, in plain English:**

1. Point the processor at a **Blob container** — that's where ownership and checkpoints live.
2. Use a **dedicated consumer group** per reading application.
3. Decide where a partition starts when there's **no checkpoint** yet (for a replay: "7 days ago").
4. For each event: dedupe, process, and **checkpoint every N events** (not every event — each checkpoint is a Blob write).
5. Handle errors in the error handler — never let an exception escape the event handler.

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

> **Boundary check:** the event handler above logs a failure and moves on, so the next checkpoint carries the partition past the failed event. That's deliberate (one bad event must not wedge a partition), but it means a failure is skipped for good unless you also send it to a DLQ hub. Logging alone is not a dead-letter queue.

### 5. Kafka clients on the Event Hubs Kafka endpoint, with Entra ID

Existing `Confluent.Kafka` code can talk to Event Hubs by changing connection settings. Use **OAuth with Microsoft Entra**, not a connection string pasted into config.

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

Shape only — check the current Microsoft Learn sample for the exact scope and client settings.

### 6. Transactions: exactly-once from Kafka to Kafka

**The algorithm, in plain English:**

1. Give the producer a **stable `transactional.id`** — derived from what this instance owns, never a GUID. That's what lets Kafka **fence out zombies** (an old instance still running with the same id).
2. Call `InitTransactions` **once** at startup.
3. For each batch: **begin**, produce the outputs, send the **input offsets into the transaction**, then **commit**.
4. On a retriable abort: abort and reprocess the batch. On a fatal error: exit and let the orchestrator restart you.
5. Downstream readers use `isolation.level=read_committed`.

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

> **Watch out!** This is exactly-once **between Kafka topics only**. If `Transform` writes to SQL or calls PayGate, you're back to at-least-once — use the outbox and idempotent consumers instead. Also confirm transactions are supported (and GA) on your platform before relying on them; on Event Hubs they've been in preview on Premium and Dedicated.

### 7. The replay: rebuilding the recommendations model in 20 minutes

Here's what QuickCart's next bad-deploy day looks like with a log.

**The algorithm, in plain English:**

1. **Fix the bug** and deploy the corrected projector — but **stopped**.
2. Create a **fresh** target (a new Cosmos DB container, `recs-v3`). Never replay over the live model.
3. Point the corrected projector at a **new consumer group** (or reset the existing group's offsets **to a timestamp** just before the bug).
4. Start it. It reads from that timestamp at full speed — **idempotently**.
5. Watch the **lag and seconds-to-drain** fall to zero.
6. **Verify** the new model (spot-check top products, compare counts).
7. **Switch** reads to `recs-v3`. Keep `recs-v2` for a day, then delete it.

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

On self-hosted Kafka or Confluent, step 3 is the CLI (with the group **stopped**):

```bash
kafka-consumer-groups.sh --bootstrap-server $BS \
  --group recommendations-v3 --topic orders.v1 \
  --reset-offsets --to-datetime 2026-11-02T05:55:00.000 --execute
```

On Event Hubs with the native SDK, the cleanest replay is a **new consumer group** (`recommendations-v3`) with `DefaultStartingPosition = EventPosition.FromEnqueuedTime(...)` as in section 4 — no checkpoints exist yet, so every partition starts at your timestamp. For history **older than retention**, replay from **Capture** files in Blob/ADLS.

### 8. Self-hosted on AKS with Strimzi: topics and brokers as code

If QuickCart had chosen full Kafka on AKS, every topic would live in Git as a custom resource, never created by hand:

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

And the broker settings that prevent the classic outages:

```yaml
# in the Kafka custom resource, spec.kafka.config
min.insync.replicas: 2                  # K3
unclean.leader.election.enable: false   # no silent data loss on failover
auto.create.topics.enable: false        # a typo should fail, not create a topic
offsets.retention.minutes: 20160        # 14 days — K5
group.initial.rebalance.delay.ms: 3000  # let a rolling deploy settle
```

Also: three KRaft controllers, brokers spread across availability zones (rack awareness), a **PodDisruptionBudget**, and a JVM heap of only \~20–25% of container memory — Kafka wants the **page cache**, not a giant heap. A 6 GB heap in a 32 GB container is right; 24 GB will thrash.

Put together, the self-hosted layout looks like this:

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

Lag is the one number that tells you whether you're keeping up. But **read it as a trend, not a level**: lag of 50,000 that's falling is fine; lag of 5,000 that's climbing is an incident.

The two numbers to put on the dashboard:

```promql
# Seconds to drain — THE number during an incident
sum by (consumergroup) (kafka_consumergroup_lag)
  / clamp_min(sum by (consumergroup) (rate(kafka_consumergroup_current_offset[5m])), 1)

# Skew ratio — is one partition doing all the suffering? (> ~5 means yes, and more consumers won't help)
max by (consumergroup) (kafka_consumergroup_lag)
  / clamp_min(avg by (consumergroup) (kafka_consumergroup_lag), 1)
```

For Event Hubs, compare **incoming messages** with **outgoing messages** per consumer group in Azure Monitor, and compute lag from checkpoints versus each partition's last enqueued sequence number (the processor can expose this via `ReadLastEnqueuedEventProperties`). Alert on **throttled requests** too — they mean you're out of throughput or processing units.

The short alert list (more in [Chapter 11](#messaging-operations)):

| Signal | Alert when | Catches |
|---|---|---|
| Seconds to drain | > 5 minutes of traffic for 10 minutes | Falling behind |
| Per-partition lag skew | Skew ratio > 5 | Hot keys (K4), poison records (K6) |
| Rebalance rate | > 1 per minute sustained | Rebalance loops (K1, K9) |
| Under-replicated partitions | > 0 for 5 minutes | Broker or follower trouble |
| Offline partitions | > 0 for 1 minute — page | Data unavailable |
| Days until disk full | < 7 days | Disk-full outages (K2) |
| Replication lag to DR | Rising for 15 minutes | Silent mirror failure (K8) |
| DLQ topic rate | > 0 sustained | Something upstream is broken |
| Event Hubs throttled requests | > 0 sustained | Out of capacity |

### Production guardrails

- [ ] Producer: `acks=all`, `enable.idempotence=true`, `linger.ms` ≈ 5, compression on, **await** delivery reports, one producer per process.
- [ ] Topic/broker: replication factor 3, `min.insync.replicas=2`, `unclean.leader.election.enable=false`, `auto.create.topics.enable=false`.
- [ ] Every message has a **key** (the ordering unit), a **message-id** header and a **correlation-id** header.
- [ ] Consumer: auto-commit **off**, cooperative-sticky, `max.poll.interval.ms` > worst-case batch, commit **after** work, commit **processed + 1**.
- [ ] Consumers are **idempotent** — replays and redeliveries are normal.
- [ ] Bounded retry → **DLQ topic with reason headers** → commit past. Never infinite retry on the main path.
- [ ] Partitions sized for **peak × 2** up front; per-key **sequence numbers** asserted in consumers.
- [ ] `offsets.retention.minutes` ≥ 14 days; alert if a group's offsets vanish.
- [ ] Consumer group IDs are **configuration**, not derived from hostnames.
- [ ] Liveness probes check broker connectivity on a **separate** thread pool — never processing health.
- [ ] Event Hubs: local auth **disabled**, managed identities with Data Sender/Receiver roles, Capture on for replayable streams, one consumer group per team.
- [ ] GDPR plan decided **before** the first PII event: crypto-shredding, tombstones or short retention.
- [ ] Monitor the **outcome** (lag, replication lag), not just the component (process up).
- [ ] Topics and ACLs **as code** in Git; no ad-hoc CLI changes in production.

## Hands-on lab

Run a single-node Kafka (KRaft mode, no ZooKeeper) and watch the log behave.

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

**What to observe:**

1. Every `QC-20417` event lands in the **same partition**, in order. `QC-30001` may land elsewhere.
2. Open a **second terminal** with the same consumer command (same `--group recs`). Watch the log line about partition assignment — the two consumers now **split** the three partitions. Produce more messages and see which terminal gets them.
3. **Kill one consumer** (Ctrl+C). Within seconds the survivor takes over its partitions — that's a **rebalance**.
4. Start a consumer with a **different** group (`--group audit`) and `--from-beginning`. It gets **everything**, independently. That's fan-out.
5. Stop all consumers in `recs`, then **replay**:

```bash
docker exec -it kafka /opt/kafka/bin/kafka-consumer-groups.sh --bootstrap-server localhost:9092 \
  --group recs --topic orders.v1 --reset-offsets --to-earliest --execute
```

Start the `recs` consumer again (without `--from-beginning`) and watch every message come back. Try `--to-datetime` with a time a few minutes ago.

> **Mini-challenge:** Increase the topic to 6 partitions (`kafka-topics.sh --alter --partitions 6`), then produce more `QC-20417` events. Do they still land in the original partition? Now you've *seen* incident K10.

## Production war stories

> **Production war story — K2, disk full, broker down.** Retention was set to 30 days when the cluster was quiet. Traffic tripled over eight months; nobody watched the disk graph. One broker filled its volume and crash-looped; under-replicated partitions climbed. Detection came **after** the failure — from the pod crash alert. Recovery: temporarily cut retention on the biggest topic, let the cleaner run, then expand the volume. **Never delete `.log` files by hand** — the broker holds open handles and segment metadata, and you'll corrupt the partition. Prevention: alert on "days until full", not on "disk at 90%".

> **Production war story — K7, liveness probes killing healthy consumers.** Consumer pods restarted every few minutes. The liveness endpoint ran on the same thread pool as message processing; under load the probe timed out, Kubernetes killed a perfectly healthy pod, the group rebalanced, the survivors got more work and slowed down, their probes timed out too… A death spiral built entirely out of good intentions. Fix: probe on a dedicated thread, have liveness check **broker connectivity**, not processing health — and never let readiness and liveness measure the same thing.

The spiral, drawn as the loop it was:

```mermaid
flowchart TB
  L["Heavy load"] --> P["Liveness probe shares the processing<br/>thread pool and times out"]
  P --> K["Kubernetes kills<br/>a healthy pod"]
  K --> R["The group rebalances"]
  R --> S["Survivors get more partitions<br/>and slow down"]
  S -->|"their probes time out too"| P
  FIX["Probe on a dedicated thread<br/>liveness checks broker connectivity"] -.->|"breaks the loop"| P
```

> **Production war story — K8, cross-region replication silently stopped.** A scheduled DR drill discovered the standby region was **11 days** behind. MirrorMaker 2's connector had failed after a certificate rotation and sat in `FAILED` state; nobody monitored the connector, only the clusters. Lesson that generalises far beyond Kafka: **monitor the outcome** — "is data arriving in the other region?" — because a component can be `RUNNING` and doing nothing. (With Confluent, Cluster Linking is the managed alternative to MirrorMaker 2; with Event Hubs, look at its geo-replication options — and test failover either way.)

> **Production war story — K9, rebalance storm on every deploy.** Every deploy of a 20-instance consumer caused a 4-minute processing gap: eager rebalancing meant twenty full stop-the-world reassignments. Switching to **cooperative-sticky** plus **static membership** on a StatefulSet cut the deploy gap from about 4 minutes to **under 10 seconds**.

## Interview corner

**Q: What is a partition, and why does the count matter so much?**
One ordered slice of a topic — the unit of both ordering (strict within, none across) and parallelism (one consumer per partition per group). You can increase it but never decrease it, and increasing it remaps keys, breaking ordering for in-flight keys. Size it for peak up front. → [Foundational bank](#messaging-interview-foundational)

**Q: `acks=all` is set. Are you durable?**
Not by itself. "All" means all *in-sync* replicas, and the ISR can shrink to one. You need `min.insync.replicas=2` on the topic (with RF 3) so the broker rejects writes rather than accepting unprotected ones — plus `unclean.leader.election.enable=false`. → [Production bank](#messaging-interview-production)

**Q: A consumer group's throughput is a sawtooth and logs are full of "revoked/assigned". What's wrong?**
A rebalance loop: processing exceeds `max.poll.interval.ms`, the member is evicted mid-batch, and it repeats. Raise the poll interval and/or lower `max.poll.records`; use cooperative-sticky; move genuinely long work to a job queue. Raising `session.timeout.ms` doesn't help. → [Production bank](#messaging-interview-production)

**Q: Is Event Hubs a drop-in replacement for Kafka?**
It's Kafka-protocol-compatible PaaS, so clients mostly work unchanged — but it's not the full Kafka ecosystem. Compaction is available on Premium/Dedicated, transactions and Streams have been in preview there, Connect workers are yours to host, and broker internals aren't tunable. Check the feature list against your needs per tier. → [Principal bank](#messaging-interview-principal)

**Q: How do you rebuild a corrupted read model from Kafka?**
Fix and deploy the consumer stopped, create a fresh target, reset a group's offsets to a timestamp before the bug (or use a new group starting there), replay idempotently, verify, then switch reads. Use Capture or tiered storage for history beyond retention. → [Principal bank](#messaging-interview-principal)

## Check your understanding

1. Three teams consume `orders.v1` in three consumer groups. How many copies of each record does Kafka store, and what per-team state does it keep?

<details><summary>Answer</summary>

One copy (times the replication factor), and one committed offset per partition per group. That's why another group costs almost nothing.

</details>

2. `acks=all` is set and the ISR has shrunk to the leader alone. With `min.insync.replicas=1`, what happens to the next write? With 2?

<details><summary>Answer</summary>

With 1, it's acknowledged after one copy, and lost if that broker dies (incident K3). With 2, it's rejected with `NOT_ENOUGH_REPLICAS`: loud, and the outbox retries later.

</details>

3. A consumer group's throughput draws a sawtooth all night. Which setting do you change first, and which one is the trap?

<details><summary>Answer</summary>

Lower `max.poll.records` or raise `max.poll.interval.ms`: processing is too slow between polls. Raising `session.timeout.ms` is the trap; heartbeats were fine all along.

</details>

4. A topic goes from 60 to 120 partitions. What breaks?

<details><summary>Answer</summary>

Keys remap, so new events for an in-flight order can land in a different partition, read by a different consumer, and be processed out of order (incident K10).

</details>

5. You must erase a customer's data, and their email address is the record key on `customers.v1`. Does crypto-shredding the value fields solve it?

<details><summary>Answer</summary>

No. The key is still readable. Use opaque IDs as keys, and on a compacted topic write a tombstone for the key as well.

</details>

6. Long-running invoice PDFs (minutes each, no fan-out, individual retries): Kafka or Service Bus?

<details><summary>Answer</summary>

Service Bus. It's a job-queue workload: lock renewal, per-message settlement and a native DLQ, with no rebalance loop.

</details>

## Key takeaways

- Kafka is a **logbook, not a to-do list**: reading doesn't delete, every reader has its own bookmark. That gives **replay, cheap fan-out and throughput** — and takes away per-message TTL, priority, scheduling and a native DLQ.
- **Partitions** are both the ordering unit and the parallelism ceiling. Key by the smallest entity that needs order. Size for peak × 2 — you can't shrink, and growing remaps keys.
- Durability is **two settings**: `acks=all` **and** `min.insync.replicas=2` (plus no unclean leader election).
- Consumers: **auto-commit off**, commit **after** work, commit **processed + 1**, **idempotent** handlers, bounded retry → DLQ topic → commit past.
- The **rebalance loop** is fixed with `max.poll.interval.ms` / smaller batches and cooperative-sticky + static membership — not session timeout.
- Raise **offset retention** to 14+ days, or a long weekend replays your whole topic.
- On Azure: **Event Hubs** for Kafka-protocol PaaS (check the per-tier feature list), **Confluent Cloud** for the full ecosystem, **Strimzi on AKS** if you have a platform team. Use **Capture** for replay beyond retention.
- Logs for **events many teams need**, queues for **jobs one worker must finish**. Most serious platforms — QuickCart included — run both.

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
