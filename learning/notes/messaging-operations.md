---
title: Chapter 11 · Operations and 3 AM war stories
track: Messaging
date: 2026-12-01
summary: QuickCart's Black Friday war room meets climbing lag, a dead-letter queue that filled silently for three weeks, a failover that lost in-flight messages and a Kafka disk running out, and comes out with the alerts, runbooks and habits that make 3 AM boring.
---

## In short

Building a messaging system is half the job. **Running it at 3 AM** is the other half. The tools are simple: **alert on the trend, not the level** (time-to-drain, not queue depth); **monitor the outcome, not the component** (is data arriving, not is the pod up); **DLQ depth above zero is never normal**; and **every page links to a runbook**. Know what your disaster recovery **actually replicates** before you need it, model cost in **operations, not messages**, and learn from the thirty incident patterns that keep repeating across Service Bus, Kafka and RabbitMQ.

> **Related tracks:** [Observability and SRE: Ch 7 · KQL for production forensics](#sre-kql); [Observability and SRE: Ch 8 · Calm incident command and on-call](#sre-incident-command).

## The production crisis

**Black Friday, year 4. The war room is a meeting room with three screens, a whiteboard and far too much coffee.**

QuickCart now runs a deliberate hybrid ([Chapter 7](#messaging-choosing)):

- **Azure Service Bus Premium** for commands and business events: payments, shipping, notifications, and since [Chapter 10](#messaging-schemas) most of NorthStar's warehouse traffic.
- **Self-managed Kafka on AKS**, run by Meghna's team, for the high-volume streams: clickstream, inventory changes, the recommendations feed. [Chapter 7](#messaging-choosing) moved new streams to Event Hubs, but migrating these is scheduled for after Black Friday.
- **One remaining RabbitMQ cluster** at NorthStar, carrying customs messages until their migration finishes in January.

Normal Tuesday: about 8,000 events a second. Tonight's forecast: **100,000**.

Chetan is incident commander. Meghna watches the streams. Pallavi watches payments. You watch everything else.

**Thursday 23:58.** Chetan, to the room: "Two minutes. Messaging units on the Service Bus namespaces were pre-scaled this afternoon. Kafka has 2× partition headroom. Consumers are on KEDA. Anyone nervous?" Silence. Everyone is nervous. Someone has taped a printed sign to the main screen: *If it's red, say it out loud.*

**00:00.** Doors open. The order rate graph goes nearly vertical.

**00:41. The first scare.** Meghna: "Inventory lag is at 2.1 million." Somebody swears. Meghna holds up a hand. "Wait. It's **falling**. Time to drain is four minutes." Two screens over, the payments subscription has only 6,000 messages waiting, and nobody's looking at it. You are, because its time-to-drain line is going **up**: 9 minutes, 11 minutes, 14 minutes. The payment worker's KEDA scaler has hit its `maxReplicaCount`, which was set months ago from the number of PayGate connections. Pallavi calls PayGate's account team, who raise QuickCart's connection limit; Chetan raises the cap. By 01:20 the line bends down.

> **Aha!** 2.1 million messages that are falling is **fine**. 6,000 messages that are climbing is an **incident**. That's the first lesson of this chapter.

**02:13. The second one arrives from outside.** A customer-support lead posts in the incident channel: *"Customer says her order from three weeks ago never shipped. Ishita, QC-20417... wait, no, that's an old one. This is QC-61904. Is this related?"* It isn't related to tonight. It's worse. You open the `shipping-label-requests` subscription, created during the NorthStar migration. **Its dead-letter queue holds 12,000 messages.** The carrier changed a response field three weeks ago; the consumer threw, abandoned five times, and Service Bus dead-lettered each message exactly as designed. The DLQ alert that every other subscription has? It was added by hand, per subscription, and nobody added it to the new ones.

**03:02. The third.** Meghna goes pale. "Broker 4's disk is at 88%. At this rate it's full in **under ten hours**." After the recommendations replay in [Chapter 5](#messaging-kafka) she raised retention on `recommendations.events` from 3 days to 14 "just for the replay". Nobody changed it back. Tonight that topic is taking 10× normal traffic. A full broker would crash, then its partitions' leadership moves to the others and fills *them* faster. She cuts retention back to 3 days, the log cleaner starts deleting old segments, and by 03:40 the disk is at 61%.

**04:30. The fourth.** Azure Service Health posts an advisory: degraded networking in QuickCart's primary region. Payment sends start timing out. Pallavi: "Do we fail over?" The payments namespace uses **Geo-Disaster Recovery** with an alias. Chetan makes the call at 04:52 and runs the failover. Sends recover in about a minute.

At 05:30 Pallavi's reconciliation job reports **2,950 payment commands accepted by the old primary but never processed**. They didn't fail. They **vanished**. Geo-DR replicates **metadata** (queues, topics, subscriptions, rules) but **not the messages inside them**. That's documented. Nobody in the room had read that line.

They're saved by [Chapter 3](#messaging-outbox). Every one of those commands was written to an **outbox table** first. Pallavi re-publishes the unprocessed rows from the outbox, idempotent consumers ignore the few that had in fact been processed, and every order is charged exactly once.

**07:00.** Black Friday is still going. The war room is quieter. Naina arrives with pastries and a question:

> **Naina:** "How many of tonight's problems did an alert find first?"
> **Chetan:** "One. The payments lag, and only because you were staring at the right graph."
> **You:** "The DLQ was found by a customer. The disk by Meghna's habit of checking. The failover loss by a reconciliation job."
> **Naina:** "We got lucky four times. I want us to never need luck."

Here's the night at a glance:

```mermaid
timeline
  title Black Friday year 4, the war room
  23.58 : Messaging units pre-scaled, 2x partition headroom, consumers on KEDA
  00.41 : Inventory lag 2.1 million but falling : Payments only 6,000 but time to drain climbing
  02.13 : A customer finds 12,000 messages in a DLQ nobody alerted on
  03.02 : Broker 4 disk at 88 percent after a forgotten retention change
  04.52 : Geo-DR failover of the payments namespace
  05.30 : 2,950 commands lost with the old primary, recovered from the outbox
```

This chapter is how QuickCart stopped needing luck.

## The core concept in plain English

### Operating is a different job from building

Building a messaging system is like building a plane. Operating it is **flying it at night, in a storm, with instruments**. You can't see the engines. You only see gauges. So everything depends on: having the **right gauges**, reading them **correctly**, and having a **checklist** for each kind of emergency, written while you were calm.

**In plain English:** once a messaging system is live, you can't watch messages move. You watch numbers about them, and you decide in advance which numbers mean "act now".

Where the analogy breaks: a plane's gauges were designed with the plane, and every pilot learns the same ones. Your gauges are whatever someone remembered to wire up. Black Friday's DLQ had no gauge at all, because it was added to a subscription created after the dashboards were built.

**Black Friday night, by what found each problem:**

| Problem | Found by | What should have found it |
|---|---|---|
| Payments falling behind | You, staring at the right graph | A time-to-drain alert |
| 12,000 stuck shipments | A customer, three weeks late | A DLQ-above-zero alert on every entity |
| Broker 4's disk | Meghna's habit | A days-until-full alert |
| 2,950 lost commands | A reconciliation job, after the fact | A known, documented RPO and a drill |

> **Boundary check:** good gauges shorten the time to **notice**; they don't fix anything. A team with perfect dashboards and no runbooks still improvises at 3 AM. Instruments, checklists and practice are three different investments, and you need all three.

### Four principles that make 3 AM boring

**1. Alert on the trend, not the level.** A bathtub with the tap on full and the plug pulled can hold a lot of water and still be emptying fast. Raw depth ("400,000 messages") pages someone for every traffic spike, and a team that's paged for nothing learns to ignore pages. Alert instead on **"we will not catch up"**:

> **time to drain = backlog ÷ drain rate**

"Lag is 400,000" means nothing to an incident commander. "We'll be caught up in 12 minutes" is a decision they can make.

**2. Monitor the outcome, not the component.** A replication connector can be `RUNNING` and copying nothing. A consumer pod can be `Ready` and consuming nothing. A Service Bus namespace can be perfectly healthy while one subscription's DLQ fills up. Ask **"is data arriving where it should?"**, not "is the process up?".

**3. Every page links to a runbook.** An alert with no documented response is just a notification. At 3 AM nobody invents a good procedure.

**4. DLQ depth above zero is never normal.** Not "above 100". **Zero.** A dead-lettered message is a customer whose order, refund or email is stuck. One alert on `DLQ > 0` would have found QuickCart's 12,000 stuck shipments on day one instead of week three.

**Worked example: 00:41, the two numbers side by side** (rates illustrative, consistent with the night):

| | Inventory (Kafka) | Payments (Service Bus) |
|---|---|---|
| Backlog | 2,100,000 | 6,000 |
| Arriving per second | 60,000 | 900 |
| Processed per second | 68,750 | 890 |
| Net drain per second | +8,750 | −10 (growing) |
| Time to drain | 2,100,000 ÷ 8,750 = 240 s, about **4 minutes** | **Never**, at this rate |

The smaller number was the emergency. Depth alone would have paged for inventory and stayed silent for payments, exactly backwards.

> **Boundary check:** time to drain is a **projection** from the last few minutes' rates. A burst of new traffic can turn "4 minutes" into "40" in one sample, and a pause in traffic flatters it. Pair it with **age of the oldest message**, which measures what a customer is actually experiencing right now.

**Edge cases and exceptions:**

- **Dead letters you meant to create.** If a team dead-letters business rejections on purpose (a declined card), "DLQ > 0" fires all day and gets muted. Route business outcomes to their own queue or event, and keep the DLQ for failures only.
- **A drain rate of zero.** Time to drain is infinite. Graph it with a cap (the monitor below uses one day) and alert on "not moving" separately; an infinite value breaks most charts and some alert rules.
- **Scheduled messages.** A queue full of deliberately scheduled retries looks like a backlog but isn't due yet. Watch `ScheduledMessages` separately from `ActiveMessages`.

> **Mini-challenge:** at 01:25, payments shows 9,000 messages waiting, arriving at 900 a second, processed at 1,200 a second after Chetan raised the KEDA cap. What's the time to drain, and should anyone be paged?
>
> <details><summary>Answer</summary>
>
> Net drain is 300 a second, so 9,000 ÷ 300 = 30 seconds. No page: the backlog is shrinking fast. Keep watching the age of the oldest message until it's back inside the payments SLO.
>
> </details>

### Consumer lag: four shapes, four different fixes

Lag is the gap between what has been published and what has been processed. **The level of lag tells you little. Its shape tells you almost everything.** Run the measurement twice, 30 seconds apart, and compare:

| Shape | What you see | Diagnosis | Fix |
|---|---|---|---|
| **Slow** | Consumers are moving, but slower than producers | Under-provisioned or slow handler | Scale out (up to the ceiling), or make the handler faster |
| **Stuck** | Position not moving at all | Poison message, deadlock, rebalance loop, lock-expiry storm | Find the cause; scaling does nothing |
| **Skewed** | Only some partitions or sessions are behind | One hot key | Change the key or sub-shard it; scaling does nothing |
| **Dead** | Backlog growing, **zero consumers attached** | Consumers crashed, cancelled or scaled to zero | Restart; then find out why nobody noticed |

```mermaid
flowchart TB
  A["Lag alert fires"] --> B{"Is lag falling?"}
  B -->|"yes"| C["Watch time to drain<br/>no action yet"]
  B -->|"no"| D{"Any consumers attached?"}
  D -->|"no"| E["DEAD<br/>restart and find why"]
  D -->|"yes"| F{"Is the position moving?"}
  F -->|"no"| G["STUCK<br/>check rebalance loop<br/>poison message, locks"]
  F -->|"yes"| H{"Behind on all<br/>partitions or sessions?"}
  H -->|"no, only some"| I["SKEWED<br/>hot key, scaling won't help"]
  H -->|"yes"| J{"Below the<br/>concurrency ceiling?"}
  J -->|"yes"| K["SLOW<br/>scale out"]
  J -->|"no"| L["At the ceiling<br/>faster handler or<br/>more partitions"]
```

> **Watch out!** **Scale on lag or queue depth, never on CPU.** A worker waiting on a slow payment API uses almost no CPU while its backlog grows to a million. CPU-based autoscaling fails silently in exactly the situation you needed it for.

**The everyday analogy:** supermarket tills. **Slow**: every till is working but the queues grow, so open more tills. **Stuck**: one till's scanner has frozen and nobody moves. **Skewed**: a coach party all joined till 3 while the others are empty. **Dead**: the queues are full and no cashiers have turned up. Opening more tills only fixes the first.

> **Boundary check:** the tree trusts the lag number, and on Kafka lag is measured from **committed** offsets. A consumer that commits every 100 records, or only on rebalance, can look stuck between commits while it's working fine. Check the processing rate from the consumer's own metrics before declaring "stuck".

**Edge cases and exceptions:**

- **Stuck that looks slow.** In a Service Bus lock-expiry storm (incident A1), the position moves because messages keep being redelivered, but each one is processed several times. The tell is a rising `DeliveryCount`, not the backlog shape.
- **Dead that looks healthy.** RabbitMQ's `consumer_timeout` can cancel a consumer while the pod stays `Ready` (incident R6). "Consumers attached" is the only honest check.

> **Mini-challenge:** two samples of the `recs-projector` group, 30 seconds apart: partition 0 lag 12 then 12, partition 1 lag 40 then 38, partition 2 lag 950,000 then 1,010,000. Members attached: 3. Which shape, and what's your first move?
>
> <details><summary>Answer</summary>
>
> **Skewed**, and partition 2 is also falling further behind: the others are nearly drained. Adding consumers won't help, because only one consumer can read partition 2. Find the hot key on partition 2 (or a poison record, if its committed offset isn't moving at all) and sub-shard it.
>
> </details>

### Backpressure: how the system says "slow down"

Backpressure is the system telling producers it can't keep up, so they slow down instead of making things worse. Each broker does it differently, and the differences matter at 3 AM:

- **Kafka** rarely pushes back. The broker accepts and stores; **lag just grows**. Producers only feel it when their own local buffer fills (`Local: Queue full` or a blocking produce). The danger is quiet: disks fill up.
- **Service Bus** pushes back **per namespace or entity**: sends are throttled (`ServiceBusy`) when you exceed the tier's capacity, and rejected when an entity reaches its maximum size.
- **RabbitMQ** pushes back **brutally**: when a node crosses its **memory or disk watermark**, it **blocks every publisher in the cluster**. One deep queue can stop checkout. The fix is to bound every queue (`x-max-length` + `x-overflow: reject-publish`) so one workload's growth is that workload's problem.

The three behaviours side by side, with the RabbitMQ fix as the dashed path:

```mermaid
flowchart LR
  subgraph KAFKA["Kafka"]
    k1["Producers keep sending"] --> k2["Broker accepts and stores"] --> k3["Lag grows quietly<br/>until disks fill"]
  end
  subgraph SBUS["Service Bus"]
    s1["Sends above the<br/>tier's capacity"] --> s2["ServiceBusy<br/>throttling"] --> s3["Rejected when an entity<br/>reaches its maximum size"]
  end
  subgraph RMQ["RabbitMQ"]
    r1["One queue grows deep"] --> r2["Node crosses its memory<br/>or disk watermark"] --> r3["Every publisher in<br/>the cluster is blocked"]
    r1 -.->|"bounded with x-max-length"| r4["Only that queue's<br/>publisher is rejected"]
  end
```

**The everyday analogy:** three ways a motorway copes with traffic. Kafka is a car park that keeps accepting cars until the last space is gone. Service Bus is a slip-road traffic light that holds you for a moment when the motorway is busy. RabbitMQ at its watermark is a police officer who closes **every** slip road because one junction is jammed.

> **Boundary check:** bounding RabbitMQ queues with `reject-publish` moves the problem to the publisher; it doesn't make it disappear. Unless the publisher uses **publisher confirms** and handles the rejection (retry later, or write to an outbox), a rejected message is simply lost. Backpressure only works if somebody upstream listens.

**Edge cases and exceptions:**

- **Kafka producers that block.** When the producer's local buffer is full, a send can block the calling thread for up to the producer's blocking timeout. If that thread is an API request thread, checkout slows down although the broker is "healthy".
- **Service Bus entity full.** A queue that reaches its maximum size rejects sends with a quota error. Retrying the same send at once won't help; the consumers must drain first, so treat it as "pause and alert", not "retry".

> **Mini-challenge:** NorthStar's customs publisher sends to a RabbitMQ queue with `x-max-length` 100,000 and `reject-publish`, without publisher confirms. The customs consumer is down for an hour. What happens to customs messages?
>
> <details><summary>Answer</summary>
>
> Once the queue holds 100,000 messages, RabbitMQ rejects new publishes, but without confirms the publisher never learns about it, so later messages are silently lost. Turn on publisher confirms, treat a nack as "not sent", and keep unsent messages in an outbox until the queue has room.
>
> </details>

### Capacity planning on a napkin

You don't need a spreadsheet to avoid the worst surprises. QuickCart's Black Friday napkin (illustrative numbers):

- **Peak rate:** 100,000 events/s × about 1 KB = **about 100 MB/s** coming in.
- **Kafka disk at that rate:** 100 MB/s × 86,400 s ≈ **8.6 TB per day**, × 3 replicas ≈ **26 TB per day** of disk writes. That's why the clickstream keeps **3 days** on the brokers and moves older data to cheap storage (tiered storage or Event Hubs Capture-style archiving), and why raising retention to 14 days on a hot topic nearly filled broker 4.
- **Partitions:** if one consumer instance handles about 2,000 events/s, peak needs at least 50 partitions; with 2× headroom, **about 100**. Sized **up front**, because adding partitions later moves keys and breaks ordering (incident K10).
- **Service Bus:** Premium capacity is bought in **messaging units**, a **step function** (going from 4 to 8 doubles both capacity and cost; there's no 6). Measure your own messages-per-second per messaging unit with **your** message sizes in a load test. Don't trust a generic number.
- **RabbitMQ:** memory is the limit. Every queue holding a backlog holds it in memory (or pages it to disk slowly). Bound every queue.

> **Aha!** Capacity isn't a number. It's a **number plus a growth rate**. "Disk is at 60%" is fine. "Disk is at 60% and full in 6 days" is an incident you get to fix in daylight.

**The everyday analogy:** a wedding caterer doesn't need a spreadsheet to know that 300 guests, three courses and one oven means trouble. Count the guests, the plates per guest and the plates per hour the kitchen can do. The napkin catches the impossible plans; the tasting session (a load test) catches the rest.

**Worked example: broker 4 at 03:02, on the napkin** (illustrative). Six brokers each have a 4 TB data volume. `recommendations.events` normally writes 2 MB/s; tonight it's 20 MB/s, and with 3 replicas spread over 6 brokers each broker stores about half of that topic's writes:

- Broker 4's share tonight: about 10 MB/s, or about 36 GB an hour, from this topic alone.
- With 14-day retention, nothing old is deleted yet, so every one of those gigabytes stays.
- 12% of 4 TB free is about 480 GB. Add the other topics' growth and you get Meghna's "under ten hours".

With 3-day retention, the cleaner deletes old segments as fast as new ones arrive, and usage levels off. Retention is a capacity setting, not just a data setting.

> **Boundary check:** napkin maths is good to within a factor of two, not ten percent. It ignores compression, uneven partition placement, segment rollover and index files. Use it to find impossible plans and to set alert thresholds, then confirm with a load test using real message sizes.

**Edge cases and exceptions:**

- **Plan for one broker down.** With six brokers, losing one moves its leaders onto the other five, about 20% more load each, at the worst possible moment. Peak capacity must survive N−1.
- **Replays count as peaks.** A replay reads at full speed and may write a new read model at full speed. Book replays into the capacity plan like traffic.

### SLOs for a messaging system

A service level objective is a promise written as a number. For messaging, QuickCart promises four kinds of thing:

| SLO | Target | Error budget | Measured as |
|---|---|---|---|
| Order acceptance availability | 99.95% | about 21 min/month | Successful order submissions ÷ attempts |
| Order → payment authorised | p99 < 1 s | 1% over | End-to-end trace from the outbox insert to the payment event |
| Order → "shipped" notification | p99 < 5 min | 1% over | End-to-end trace |
| Analytics freshness | < 5 min | 5% over | Lake watermark vs event time |
| **Order loss** | **0** | **None** | Orders in the database vs orders fulfilled or cancelled |
| **Duplicate charges** | **0** | **None** | Reconciliation against PayGate |

The two zero-budget SLOs are **business commitments**, not engineering targets. Any breach is an incident review, however short.

**The everyday analogy:** a train operator promising "95% of trains within five minutes of the timetable". The promise tells passengers what to expect and tells the operator how many late trains it can afford before it must stop and fix things. The error budget is the late trains you're allowed.

**Worked example: payments on Black Friday** (illustrative). The SLO is p99 under 1 second. From 00:41 to 01:20 the payments backlog meant most orders waited minutes, so nearly all of those 39 minutes breached it. If the SLO is measured monthly, one bad 39-minute window can consume a big slice of a month's budget for "1% over". That's the signal to fix the KEDA cap **before** the next sale, not after.

> **Boundary check:** an SLO measured from traces inherits the trace **sampling**. If you keep 5% of traces, and the slow requests are the ones most likely to time out before their span is exported, your p99 looks better than reality. Measure latency SLOs from metrics recorded on every message, and use traces to explain them.

**Edge cases and exceptions:**

- **Zero-budget SLOs measured late.** "Order loss: 0" is checked by reconciliation. If reconciliation runs nightly, a loss can sit undetected for a day. Run it more often on peak days.
- **Event time versus processing time.** Analytics freshness uses event time. A replay of old events makes freshness look terrible although nothing is wrong. Exclude replays, or tag them.

### Page or ticket?

Waking someone up is expensive. Do it only when a human must act **now**.

| Alert | Condition | Response |
|---|---|---|
| Order loss detected | Orders without a matching event > 0 | **P1, page** |
| Duplicate charge detected | Reconciliation mismatch > 0 | **P1, page** |
| "Everything stopped" | Kafka offline partitions, RabbitMQ blocked publishers, Service Bus server errors | **P1, page** |
| Critical path latency | p99 > 1 s for 5 min | P2, page |
| Lag not draining | Time to drain > 15 min | P2, page |
| No consumers | Consumers = 0 with backlog > 0 | P2, page |
| DLQ depth | > 0 for 15 min | P3, ticket with a named owner, same day |
| Throttling | > 0 for 5 min | P3, ticket (page if it lasts) |
| Leading indicators | Disk full in < 7 days, Service Bus CPU > 70%, RabbitMQ memory > 70% of watermark | P3, ticket today |

**The everyday analogy:** a hospital's crash call and its ward round. A cardiac arrest gets everyone running now. A patient whose blood pressure is drifting gets looked at on the morning round. Calling a crash team for the second burns out the crash team.

> **Boundary check:** "leading indicator, P3 ticket" assumes the runway is long. At 03:02 broker 4 was full in **under ten hours**, which is a page, not a ticket. Write leading-indicator alerts with two thresholds: a ticket at 7 days, a page at 24 hours.

**Edge cases and exceptions:**

- **Pages that nobody can act on.** An alert for an Azure-side fault (`ServerErrors`) with no failover option just wakes someone to watch. Route it to a ticket plus a Service Health subscription, unless your runbook has a real action.
- **Alert storms.** One broker outage can fire lag, DLQ, throttling and consumer alerts at once. Group related alerts so the on-call gets one page with context, not forty.

> **Mini-challenge:** classify these: (a) a DLQ on the analytics subscription has 3 messages; (b) payments time to drain 25 minutes for 10 minutes; (c) RabbitMQ memory at 72% of watermark; (d) Kafka offline partitions = 2.
>
> <details><summary>Answer</summary>
>
> (a) P3 ticket to the analytics team, same day. (b) P2 page: customers are waiting for payment confirmation. (c) P3 ticket today, page if it keeps rising. (d) P1 page: data is unavailable right now.
>
> </details>

### Disaster recovery: know what actually gets copied

The most dangerous sentence in operations is "we have DR". The right question is **"what exactly does our DR copy, and what does it lose?"**

| Option | What it replicates | What you lose on failover | Notes |
|---|---|---|---|
| **Service Bus Geo-Disaster Recovery** | **Metadata only**: entities, rules, settings | **Every in-flight message** in the old primary | Alias keeps the connection string; manual failover; no automatic failback; you re-pair afterwards |
| **Service Bus Geo-Replication** (Premium) | **Metadata and message data** | Depends on the replication mode: messages not yet replicated at the moment of a forced promotion | Primary and one secondary; check the docs for current modes and partitioned-namespace support |
| **Kafka MirrorMaker 2** | Topics, data, consumer offsets (translated) | Records not yet mirrored (the replication lag); consumers resume **approximately** | Offsets differ between clusters, so design for duplicates |
| **Confluent Cluster Linking** | Mirror topics with offsets preserved | Records not yet mirrored | A commercial feature of Confluent Platform/Cloud |
| **Event Hubs Geo-DR** | Metadata only | In-flight events | Check for newer data-replication options for your tier |
| **RabbitMQ federation / shovel** | Messages moved or copied between **independent** clusters | Whatever wasn't yet shovelled | **Never** stretch one cluster across regions |

Then the bigger design choice:

| | **Active-passive** | **Active-active** |
|---|---|---|
| How | One region serves; the other waits | Both regions serve real traffic |
| Pros | Simpler; no conflicts | Better latency; no wasted capacity; failover is continuous, so it actually works |
| Cons | Standby capacity wasted; failover rarely tested, so it rarely works | **Conflict resolution becomes your problem** |
| RPO | Replication lag at the moment of failure | Same, per region |
| QuickCart uses it for | (Before tonight) payments | (After tonight) everything critical: independent namespaces and clusters per region, each user's orders owned by their home region, outbox for recovery |

> **Aha!** **With asynchronous replication, the RPO is never zero.** Say it out loud in design reviews. Zero RPO across regions needs synchronous replication and the latency that comes with it, which is usually unacceptable. What saves you is an **outbox** in the source of truth and **idempotent consumers** downstream.

The 04:52 failover shows both halves of that sentence:

```mermaid
sequenceDiagram
  participant PR as Producers
  participant OB as Outbox table
  participant P1 as Old primary
  participant P2 as Secondary
  participant CO as Payment consumers
  PR->>OB: Every command written to the outbox first
  OB->>P1: Commands published through the alias
  Note over P1: Primary region networking degrades
  Note over P1,P2: Geo-DR failover moves the alias to the secondary
  OB->>P2: New sends recover in about a minute
  Note over P1: 2,950 accepted commands stranded, Geo-DR copied no messages
  OB->>P2: Pallavi re-publishes the unprocessed rows
  P2->>CO: Delivered, including a few already processed
  Note over CO: Idempotency skips those, every order charged once
```

**The everyday analogy:** Geo-DR is a photocopy of the labels on your office's filing cabinets, kept in another building. If the office floods, the other building has perfectly labelled, empty drawers. Geo-Replication copies the papers too, a little behind the originals.

> **Boundary check:** even data replication has an RPO when it's asynchronous: whatever hadn't been copied at the moment of a forced promotion is lost. Synchronous modes, where offered, trade that loss for higher latency on every send (check the current Geo-Replication docs for the modes on your tier). Decide per workload which you can afford.

**Edge cases and exceptions:**

- **Clients that cache DNS.** The Geo-DR alias moves by DNS. Long-lived connections and cached lookups keep talking to the old region until they reconnect. Test how long your clients take, not just the failover command.
- **Failing back.** Geo-DR doesn't fail back on its own; after a failover you break the pairing and re-pair in the other direction. Plan when, and practise it, or the next failover goes the wrong way.
- **Active-active ownership.** If both regions can change the same order, two regions can apply different updates. QuickCart avoids this by giving each customer's orders a home region.

> **Mini-challenge:** after the night, someone proposes "Geo-Replication, so we can delete the outbox". Should QuickCart?
>
> <details><summary>Answer</summary>
>
> No. Geo-Replication narrows the loss on failover; it doesn't remove it when replication is asynchronous, and it doesn't cover the gap between the database commit and the send. The outbox is the source of truth for both. Keep it, and add Geo-Replication on top.
>
> </details>

### Blameless postmortems

After every incident, QuickCart writes a postmortem. "Blameless" doesn't mean nobody is responsible. It means the question is **"what about our system made this mistake easy?"**, not "who messed up?". People who fear blame hide details; hidden details repeat incidents.

**The everyday analogy:** aviation's near-miss reporting. Pilots report their own mistakes because the report leads to a better checklist, not a disciplinary hearing. Airlines are safer because pilots talk.

**Worked example: the 12,000 shipments, written two ways:**

| Blaming version | Blameless version |
|---|---|
| "The engineer who created `shipping-label-requests` forgot to add the DLQ alert." | "DLQ alerts were created by hand, per subscription, after the subscription existed. Nothing connected creating a subscription to creating its alert." |
| Action: "Remind engineers to add alerts." | Action: "Alerts in Bicep with the `*` entity dimension, created by the same module as the namespace." |

The first version produces a careful engineer. The second produces a system where the mistake can't happen.

> **Boundary check:** blameless isn't actionless. Every postmortem ends with owned, dated actions, and "be more careful" is not one of them. It also doesn't cover deliberate misconduct, which is a different process with different people.

## How Service Bus, Kafka and RabbitMQ handle it

### What you can see, and what you can't

| | **Azure Service Bus** | **Kafka (self-managed)** | **RabbitMQ** |
|---|---|---|---|
| Can you look inside the broker? | **No.** Only Azure Monitor metrics and the diagnostic logs you enabled **in advance** | Yes: JMX metrics, logs, CLI tools | Yes: Prometheus plugin, `rabbitmqctl`, management UI |
| The "everything stopped" signal | `ServerErrors`, `ThrottledRequests` | Offline partitions > 0; active controller count ≠ 1 | Blocked connections > 0 |
| How you measure lag | `ActiveMessages` + **age of the oldest message** (client-side) | Committed offset vs log-end offset **per partition**, and its rate | `messages_ready`, `messages_unacked`, `consumer_utilisation` |
| DLQ signal | `DeadletteredMessages` per entity | Your own DLQ topic's message rate | Messages in your parked or dead-letter queues |
| Backpressure | Throttling and entity size limits | Producer buffer fills; lag grows | **Cluster-wide publisher block** at the watermark |
| Scaling unit | Messaging units (step function) | Brokers, partitions | Nodes, queues |
| Restart the broker? | Not possible. Scale or fail over | Rolling restart | Rolling restart (one node at a time) |
| Replay processed messages? | **No.** Completed means deleted | Yes, within retention | No (except streams) |
| Per-consumer detail? | No. **Instrument the client** | Yes, per group, per partition | Yes, per consumer and channel |

**Event Hubs** sits between Service Bus and Kafka: managed (no disks to fill, no brokers to restart), metrics through Azure Monitor (`IncomingMessages`, `OutgoingMessages`, `ThrottledRequests`, capture metrics), but **consumer lag isn't a built-in per-consumer-group metric**. You calculate it client-side from the last enqueued sequence number versus your position (shown below).

**Worked example: "the consumer is stuck", investigated on each broker:**

| Step | Service Bus | Kafka | RabbitMQ |
|---|---|---|---|
| Is anyone attached? | Client metrics only: active handlers per pod | `kafka-consumer-groups --describe`: members | Management UI: consumers on the queue |
| Is the position moving? | `ActiveMessages` and oldest-message age over 5 minutes | Committed offset per partition, twice, 30 s apart | `messages_ready` and ack rate |
| What's at the head? | `PeekMessagesAsync`: no lock, no delivery count | Console consumer at the exact offset, in a new group | "Get messages" with requeue (it does count as a delivery) |

On Service Bus every step depends on instrumentation you added beforehand. On Kafka and RabbitMQ you can ask the broker during the incident.

> **Mini-challenge:** at 02:13 you need to know why 12,000 messages were dead-lettered, and diagnostic logs were never enabled on that namespace. What can you still find out, and what is gone for good?
>
> <details><summary>Answer</summary>
>
> Plenty survives on the messages themselves: peek the DLQ and read each message's `DeadLetterReason`, `DeadLetterErrorDescription`, enqueued time and delivery count, and the platform metrics show when `DeadletteredMessages` started rising. What's gone is the operation history: who sent or received what, and when, before logging was switched on.
>
> </details>

> **Boundary check:** "you can't look inside Service Bus" applies to the **data plane**. You can still read entity runtime properties (counts, sizes) through the management API at any time; what you can't get after the fact are logs you never enabled.

### The metrics that matter

**Azure Service Bus**

| Metric | Meaning | Alert when |
|---|---|---|
| `ActiveMessages` | Backlog per entity | More than about 10 minutes of normal traffic, **and** not falling |
| `DeadletteredMessages` | Poison or expired messages | **> 0** |
| `ScheduledMessages` | Future deliveries waiting | Unexpected growth |
| `ThrottledRequests` | Over capacity | > 0 for 5 min |
| `ServerErrors` | Azure-side fault | > 0 for 5 min (check Service Health) |
| `UserErrors` | Your bug: auth, missing entity, bad filter | Sustained rise |
| `NamespaceCpuUsage` / `NamespaceMemoryUsage` (Premium) | Headroom | > 70% / > 75%: **leading** indicator, scale before throttling |
| `ActiveConnections` | Clients attached | Sudden drop |
| `Size` | Entity approaching its maximum | > 80% |
| Client side: handler duration, `DeliveryCount`, settlement outcomes, lock renewals, active sessions | What the broker won't tell you | Rising delivery count tail = locks expiring |

**Kafka**

| Metric | Meaning | Alert when |
|---|---|---|
| Under-replicated partitions | **The** health signal | > 0 for 5 min (a rolling restart causes brief blips) |
| Offline partitions | Data unavailable | > 0 for 1 min: **page now** |
| Active controller count | Cluster brain | ≠ 1 |
| ISR shrinks | Durability degrading | Any sustained rate |
| Request handler idle % | Broker saturation | < 20% |
| Consumer lag **per partition** | Who is behind | Time to drain > 15 min |
| Lag skew ratio (max ÷ average) | Hot partition | > 5 |
| Rebalance rate | Rebalance loop | > 1 per minute |
| Disk days remaining | Capacity | < 7 days |

**RabbitMQ**

| Metric | Meaning | Alert when |
|---|---|---|
| `connections_blocked` | Publishers stalled cluster-wide | > 0 for 1 min: **page** |
| Memory % of watermark | Distance to the block | > 70% |
| Disk free vs limit | Disk-based block | Approaching the limit |
| `messages_ready` growth | Backlog not draining | Growing for 15 min |
| `consumer_utilisation` | \~1.0 saturated, \~0.3 starved (prefetch too low), \~0 stuck | < 0.4 with a backlog |
| Consumers per queue | Nobody listening | 0 with messages ready |
| `messages_unacked` high and flat | Consumers holding without settling | Flat for 15 min |
| Partitions (network split) | Split brain | > 0 |
| File descriptors | Quiet killer | > 80% |

> **Boundary check:** these thresholds are starting points, not laws. A namespace whose CPU normally sits at 65% needs a different line from one that idles at 10%. Review thresholds after each peak, using the alerts that fired late or never fired.

**Edge cases and exceptions:**

- **Under-replicated partitions during maintenance.** Every rolling restart produces a burst. Suppress or delay that alert during planned work, or the on-call learns to ignore it.
- **`UserErrors` that are normal.** Some client-side conditions, such as a lock lost during a deliberate shutdown, can count as user errors. Alert on a sustained rise against a baseline, not on any value above zero.

### Example queries

**Kafka (PromQL)**, using kafka-exporter and JMX exporter metrics:

```promql
# Estimated seconds to drain, per consumer group. THE number for an incident.
sum by (consumergroup) (kafka_consumergroup_lag)
  / clamp_min(sum by (consumergroup) (rate(kafka_consumergroup_current_offset[5m])), 1)

# Skew: is one partition doing all the suffering? Above ~5, scaling won't help.
max by (consumergroup) (kafka_consumergroup_lag)
  / clamp_min(avg by (consumergroup) (kafka_consumergroup_lag), 1)

# Days until a broker disk is full at the current growth rate (the alert that would have caught 03:02).
kubelet_volume_stats_available_bytes{persistentvolumeclaim=~"data-.*-kafka-.*"}
  / clamp_min(deriv(kubelet_volume_stats_used_bytes{persistentvolumeclaim=~"data-.*-kafka-.*"}[6h]), 1)
  / 86400

# Rebalances per minute: a loop shows up here long before anyone reads the logs.
sum by (consumergroup) (rate(kafka_consumer_coordinator_rebalance_total[10m])) * 60
```

**RabbitMQ (PromQL)**, using the built-in `rabbitmq_prometheus` plugin (never scrape the management API at scale; that's incident R10):

```promql
sum(rabbitmq_connections_blocked)                                                   # everything stopped
100 * rabbitmq_process_resident_memory_bytes / rabbitmq_resident_memory_limit_bytes  # distance to the block
avg by (queue) (rabbitmq_queue_consumer_utilisation)                                # saturated vs starved
rabbitmq_queue_consumers == 0 and rabbitmq_queue_messages_ready > 0                  # nobody listening
deriv(rabbitmq_queue_messages_ready[10m])                                           # growing = not catching up
```

**Service Bus (KQL)**, which needs diagnostic settings (metrics to Log Analytics) and Application Insights turned on **before** the incident. Service Bus's own logs record management operations, not each message that gets dead-lettered, so the dead-letter **count** comes from metrics and the **reasons** come from your own code: a small DLQ inspector peeks each dead letter and logs its `DeadLetterReason` as a custom event.

```kusto
// How many dead letters, where? (platform metric, shape only: check the metric name for your namespace)
AzureMetrics
| where ResourceProvider == "MICROSOFT.SERVICEBUS" and MetricName == "DeadletteredMessages"
| summarize DeadLetters = max(Maximum) by bin(TimeGenerated, 5m), Resource
| order by TimeGenerated desc
```

```kusto
// Dead-letter reasons, grouped, from the DLQ inspector's custom events.
// Run this BEFORE fixing anything: a thousand dead letters is usually one bug.
customEvents
| where name == "DeadLetterInspected"
| summarize count() by Reason = tostring(customDimensions.DeadLetterReason),
                       Entity = tostring(customDimensions.Entity)
| order by count_ desc
```

```kusto
// Throttling by namespace over time: which namespace is over capacity, and when did it start?
AzureMetrics
| where ResourceProvider == "MICROSOFT.SERVICEBUS" and MetricName == "ThrottledRequests"
| where Total > 0
| summarize sum(Total) by bin(TimeGenerated, 5m), Resource
| render timechart
```

```kusto
// Operations per day, for cost: catches the billing surprises (incidents A4 and A5).
AzureMetrics
| where ResourceProvider == "MICROSOFT.SERVICEBUS"
| where MetricName in ("IncomingMessages", "OutgoingMessages")
| summarize Operations = sum(Total) by bin(TimeGenerated, 1d), MetricName
| render columnchart
```

**Event Hubs (KQL)**: are we falling behind on a hub?

```kusto
AzureMetrics
| where ResourceProvider == "MICROSOFT.EVENTHUB"
| where MetricName in ("IncomingMessages", "OutgoingMessages", "ThrottledRequests")
| summarize Total = sum(Total) by bin(TimeGenerated, 5m), MetricName
| render timechart
```

**End-to-end latency (Application Insights)**, from the custom metric your consumers emit:

```kusto
customMetrics
| where name == "messaging.end_to_end.latency"
| extend flow = tostring(customDimensions["flow"])
| summarize p50 = percentile(value, 50), p99 = percentile(value, 99) by bin(timestamp, 5m), flow
| render timechart
```

**Edge cases and exceptions:**

- **The disk query after a retention cut.** `deriv` over six hours sees usage falling after Meghna's 03:40 fix and reports months of runway, then swings back as traffic grows. Alert on it with a `for` duration, and sanity-check it against the raw graph.
- **Empty results that mean "not enabled".** A KQL query that returns nothing may mean "no problem" or "diagnostic settings were never turned on". Keep one query that always returns rows (for example a count of any operational log) to prove the pipe works.

## The Azure and C# implementation

### Azure architecture at a glance

Here's QuickCart's monitoring setup for the Black Friday war room. Every box with an icon is a real Azure service, shown with Microsoft's official architecture icon. Click **Enlarge** to see it full screen.

```mermaid
flowchart TB
  SB["Service Bus Premium"] -->|"active, DLQ and throttled metrics"| MON["Azure Monitor"]
  EH["Event Hubs"] -->|"incoming vs outgoing, lag"| MON
  KF["Kafka on AKS<br/>Prometheus metrics"] --> GF["Managed Grafana"]
  APPS["Consumers<br/>Container Apps"] -->|"OpenTelemetry spans"| AI["Application Insights"]
  AI --> LA["Log Analytics<br/>KQL: oldest message age, time to drain"]
  MON --> AL["Alert rules<br/>DLQ above zero, lag trend"]
  AL --> AG["Action group<br/>pages the on-call SRE"]
  LA --> GF
  MON --> GF
  EH -->|"Capture"| BL["Blob Storage<br/>replayable archive"]
```

All code is **shape only. Check names against the package versions you install.** Packages: `Azure.Monitor.OpenTelemetry.AspNetCore`, `OpenTelemetry.Extensions.Hosting`, `Azure.Messaging.ServiceBus`, `Azure.Messaging.EventHubs.Processor`, `Azure.Identity`, `Confluent.Kafka`.

### 1. Turn on diagnostics before you need them

**The algorithm in plain English:**

1. Send every messaging resource's metrics and logs to one Log Analytics workspace.
2. Do it in your infrastructure code, so new namespaces and hubs get it automatically.
3. Do it **now**. Diagnostic logs aren't retroactive: you can't switch them on during an incident and read the last hour.

> **Boundary check:** logs cost money to ingest and keep. Runtime audit logs on a busy namespace can be large; check current pricing and decide which categories to keep in an expensive interactive tier and which in cheaper long-term storage. "Everything, for ever" is a budget line, not a policy.

```bash
az monitor diagnostic-settings create --name messaging-diagnostics \
  --resource "$SB_NAMESPACE_ID" --workspace "$LOG_ANALYTICS_ID" \
  --logs '[{"category":"OperationalLogs","enabled":true},
           {"category":"RuntimeAuditLogs","enabled":true},
           {"category":"ApplicationMetricsLogs","enabled":true}]' \
  --metrics '[{"category":"AllMetrics","enabled":true}]'
```

### 2. Client-side telemetry with OpenTelemetry

Because Service Bus won't show you anything inside the broker, **the client is your best observability**. And since a message crosses process boundaries, traces must carry the `traceparent` with it ([Chapter 2](#messaging-delivery) covers correlation ids).

**The algorithm in plain English:**

1. Turn on the Azure SDK's tracing and send traces and metrics to Application Insights through the Azure Monitor OpenTelemetry distro.
2. For Kafka (no built-in instrumentation in the .NET client), start a **consumer span** yourself, using the `traceparent` header as the parent.
3. Record four metrics on every message: **handler duration**, **delivery count**, **settlement outcome**, **end-to-end latency** (now minus event time).
4. Tag them with the entity or topic and the consumer group, never with customer data.

```csharp
using System.Diagnostics;
using System.Diagnostics.Metrics;
using Azure.Monitor.OpenTelemetry.AspNetCore;

// Azure SDK messaging tracing has been behind an "experimental" switch; check current guidance.
AppContext.SetSwitch("Azure.Experimental.EnableActivitySource", true);

builder.Services.AddOpenTelemetry()
    .UseAzureMonitor()                                        // traces, metrics and logs to Application Insights
    .WithTracing(t => t
        .AddSource("Azure.Messaging.ServiceBus.*")            // spans from the Service Bus SDK
        .AddSource(MessagingTelemetry.SourceName))            // our own Kafka/RabbitMQ spans
    .WithMetrics(m => m.AddMeter(MessagingTelemetry.SourceName));

public static class MessagingTelemetry
{
    public const string SourceName = "QuickCart.Messaging";
    public static readonly ActivitySource Source = new(SourceName);
    private static readonly Meter Meter = new(SourceName);

    public static readonly Histogram<double> HandlerDuration =
        Meter.CreateHistogram<double>("messaging.handler.duration", unit: "s");
    public static readonly Histogram<int> DeliveryCount =
        Meter.CreateHistogram<int>("messaging.delivery.count");
    public static readonly Histogram<double> EndToEndLatency =
        Meter.CreateHistogram<double>("messaging.end_to_end.latency", unit: "s");
    public static readonly Counter<long> Settlements =
        Meter.CreateCounter<long>("messaging.settlements");          // tag: outcome = complete/abandon/deadletter
    public static readonly Counter<long> OutOfOrder =
        Meter.CreateCounter<long>("messaging.out_of_order");         // the K10 check: alert on > 0
}
```

A Kafka consumer span that joins the producer's trace:

```csharp
public async Task ProcessAsync(ConsumeResult<string, string> result, CancellationToken ct)
{
    // Continue the trace the producer started.
    ActivityContext parent = default;
    if (result.Message.Headers.TryGetLastBytes("traceparent", out var tp))
        ActivityContext.TryParse(Encoding.UTF8.GetString(tp), null, out parent);

    using var activity = MessagingTelemetry.Source.StartActivity(
        $"{result.Topic} process", ActivityKind.Consumer, parent);

    // Attribute names follow the OpenTelemetry messaging conventions (check the current spec version).
    activity?.SetTag("messaging.system", "kafka");
    activity?.SetTag("messaging.destination.name", result.Topic);
    activity?.SetTag("messaging.consumer.group.name", _groupId);
    activity?.SetTag("messaging.destination.partition.id", result.Partition.Value.ToString());
    activity?.SetTag("messaging.kafka.offset", result.Offset.Value);

    var sw = Stopwatch.StartNew();
    var outcome = "complete";
    try
    {
        await _handler.HandleAsync(result.Message, ct);
    }
    catch (Exception ex)
    {
        outcome = "failed";
        activity?.SetStatus(ActivityStatusCode.Error, ex.Message);
        throw;
    }
    finally
    {
        var tags = new TagList { { "topic", result.Topic }, { "outcome", outcome } };
        MessagingTelemetry.HandlerDuration.Record(sw.Elapsed.TotalSeconds, tags);
        MessagingTelemetry.EndToEndLatency.Record(
            (DateTimeOffset.UtcNow - result.Message.Timestamp.UtcDateTime).TotalSeconds, tags);
    }
}
```

> **Watch out!** Compare **handler duration** with the **lock duration** (Service Bus) or **`max.poll.interval.ms`** (Kafka). When the p99 handler time creeps towards either, you're days away from a lock-expiry storm (incident A1) or a rebalance loop (incident K1).

**Edge cases and exceptions:**

- **End-to-end latency during a replay.** A replayed record's timestamp is days old, so the latency histogram suddenly reports days. Tag replays and exclude them, or the payments SLO breaks for no reason.
- **Clock skew.** Kafka's record timestamp usually comes from the producer's clock. A producer a few seconds fast produces negative latencies. Clamp at zero and alert on hosts with large skew.

### 3. A Service Bus backlog monitor with age of oldest message

Azure Monitor already gives you `ActiveMessages` and `DeadletteredMessages` per entity. What it doesn't give you is **how old the oldest waiting message is**, which is the best single measure of "are customers waiting?". A small background service fills the gap.

**The algorithm in plain English:**

1. Every 60 seconds, for each subscription QuickCart cares about, read the runtime properties: active, dead-lettered and scheduled counts.
2. **Peek** (read without locking, without counting as a delivery) the first message and compute its age.
3. Compare this sample's active count with the previous one to estimate the drain rate and **time to drain**.
4. Publish everything as metrics, tagged with the entity **and its owning team**.

```csharp
using Azure.Identity;
using Azure.Messaging.ServiceBus;
using Azure.Messaging.ServiceBus.Administration;
using System.Collections.Concurrent;
using System.Diagnostics.Metrics;

public sealed class ServiceBusBacklogMonitor(
    ServiceBusAdministrationClient admin,   // needs manage rights: give a dedicated monitoring identity
    ServiceBusClient client,                // "Azure Service Bus Data Owner" scoped to the namespace
    IReadOnlyList<WatchedSubscription> watched,
    ILogger<ServiceBusBacklogMonitor> log) : BackgroundService
{
    private static readonly Meter Meter = new("QuickCart.Messaging.Backlog");
    // Read by the gauge callbacks on the exporter's thread while the loop writes: must be thread-safe.
    private readonly ConcurrentDictionary<string, BacklogSample> _latest = new();
    private readonly Dictionary<string, (long Active, DateTimeOffset At)> _previous = new();

    protected override async Task ExecuteAsync(CancellationToken ct)
    {
        Meter.CreateObservableGauge("servicebus.active", () => Observe(s => s.Active));
        Meter.CreateObservableGauge("servicebus.deadlettered", () => Observe(s => s.DeadLettered));
        Meter.CreateObservableGauge("servicebus.oldest_age_seconds", () => Observe(s => s.OldestAgeSeconds));
        Meter.CreateObservableGauge("servicebus.time_to_drain_seconds", () => Observe(s => s.TimeToDrainSeconds));

        using var timer = new PeriodicTimer(TimeSpan.FromSeconds(60));
        do
        {
            foreach (var w in watched)
            {
                try { _latest[w.Key] = await SampleAsync(w, ct); }
                catch (Exception ex) { log.LogWarning(ex, "Backlog sample failed for {Entity}", w.Key); }
            }
        } while (await timer.WaitForNextTickAsync(ct));
    }

    private async Task<BacklogSample> SampleAsync(WatchedSubscription w, CancellationToken ct)
    {
        SubscriptionRuntimeProperties props =
            await admin.GetSubscriptionRuntimePropertiesAsync(w.Topic, w.Subscription, ct);

        // Peek the head of the queue: no lock, no delivery count, no side effects.
        await using var receiver = client.CreateReceiver(w.Topic, w.Subscription);
        var head = await receiver.PeekMessageAsync(cancellationToken: ct);
        var oldestAge = head is null ? 0 : (DateTimeOffset.UtcNow - head.EnqueuedTime).TotalSeconds;

        // Time to drain from two samples: backlog / (how fast it shrank).
        var now = DateTimeOffset.UtcNow;
        double timeToDrain = 0;
        if (_previous.TryGetValue(w.Key, out var prev))
        {
            var drained = prev.Active - props.ActiveMessageCount;           // positive when shrinking
            var perSecond = drained / Math.Max(1, (now - prev.At).TotalSeconds);
            timeToDrain = props.ActiveMessageCount == 0 ? 0
                        : perSecond > 0 ? props.ActiveMessageCount / perSecond
                        : double.PositiveInfinity;                          // not draining at all
        }
        _previous[w.Key] = (props.ActiveMessageCount, now);

        return new BacklogSample(w, props.ActiveMessageCount, props.DeadLetterMessageCount, oldestAge,
            double.IsInfinity(timeToDrain) ? 86_400 : timeToDrain);          // cap "never" at a day for graphs
    }

    private IEnumerable<Measurement<double>> Observe(Func<BacklogSample, double> pick) =>
        _latest.Values.Select(s => new Measurement<double>(pick(s),
            new("entity", s.Watched.Key), new("owner", s.Watched.OwnerTeam)));
}

public sealed record WatchedSubscription(string Topic, string Subscription, string OwnerTeam)
{
    public string Key => $"{Topic}/{Subscription}";
}

public sealed record BacklogSample(WatchedSubscription Watched, long Active, long DeadLettered,
    double OldestAgeSeconds, double TimeToDrainSeconds);
```

> **Aha!** Notice the `owner` tag. QuickCart's rule since Black Friday: **every DLQ has a named owning team**, and the alert routes to that team's queue, not a shared inbox that everyone assumes someone else reads.

> **Boundary check:** the monitor samples once a minute and peeks one message, so it's a gauge, not an audit. Deferred messages can also appear in peeks on some entities (check the docs), so an old deferred message can make "oldest age" look worse than the real queue. Exclude deferred messages if your consumers use deferral.

### 4. Kafka lag and time to drain, as a health check

**The algorithm in plain English:**

1. Ask the cluster for the group's **committed offsets** per partition.
2. Ask for each partition's **high watermark** (the end of the log).
3. Lag per partition = high watermark − committed offset. Total and **max** lag (the max catches skew).
4. Keep the previous sample; drain rate = how much the committed offsets moved per second.
5. Report **Degraded** when time to drain exceeds 15 minutes, and **Unhealthy** when the group isn't moving at all.
6. Expose it on a **readiness or diagnostics** endpoint, **never liveness**: Kubernetes restarting a busy consumer because lag is high causes a rebalance, which raises lag further (incident K7).

```csharp
using Confluent.Kafka;
using Confluent.Kafka.Admin;
using Microsoft.Extensions.Diagnostics.HealthChecks;

public sealed class KafkaLagHealthCheck(IAdminClient admin, IConsumer<Ignore, Ignore> probe,
    string groupId, string topic, int partitions) : IHealthCheck
{
    private (long Committed, DateTimeOffset At)? _previous;

    public async Task<HealthCheckResult> CheckHealthAsync(HealthCheckContext context, CancellationToken ct = default)
    {
        var tps = Enumerable.Range(0, partitions).Select(p => new TopicPartition(topic, p)).ToList();

        var groupOffsets = await admin.ListConsumerGroupOffsetsAsync(
            new[] { new ConsumerGroupTopicPartitions(groupId, tps) });

        long totalLag = 0, maxLag = 0, totalCommitted = 0;
        foreach (var tpo in groupOffsets[0].Partitions)
        {
            var end = probe.QueryWatermarkOffsets(tpo.TopicPartition, TimeSpan.FromSeconds(5)).High.Value;
            var committed = tpo.Offset == Offset.Unset ? 0 : tpo.Offset.Value;
            var lag = Math.Max(0, end - committed);
            totalLag += lag; maxLag = Math.Max(maxLag, lag); totalCommitted += committed;
        }

        var now = DateTimeOffset.UtcNow;
        var hadPrevious = _previous is not null;                          // first check: no rate yet
        double? drainSeconds = null;
        if (_previous is { } prev)
        {
            var rate = (totalCommitted - prev.Committed) / Math.Max(1, (now - prev.At).TotalSeconds);
            drainSeconds = rate > 0 ? totalLag / rate : null;                 // null = not moving
        }
        _previous = (totalCommitted, now);

        var data = new Dictionary<string, object>
        {
            ["totalLag"] = totalLag, ["maxPartitionLag"] = maxLag,
            ["skewRatio"] = partitions == 0 ? 0 : maxLag / Math.Max(1.0, (double)totalLag / partitions),
            ["timeToDrainSeconds"] = drainSeconds ?? -1
        };

        if (hadPrevious && totalLag > 0 && drainSeconds is null)
            return HealthCheckResult.Unhealthy("Group has lag and is not moving: stuck or dead", data: data);
        if (drainSeconds > 900)
            return HealthCheckResult.Degraded($"Time to drain {drainSeconds:N0}s", data: data);
        return HealthCheckResult.Healthy(data: data);
    }
}
```

**Event Hubs** makes this easier from inside the processor: turn on `TrackLastEnqueuedEventProperties` and compare each event's sequence number with the partition's last enqueued one:

```csharp
var processor = new EventProcessorClient(checkpointStore, "inventory-projection",
    "quickcart-streams.servicebus.windows.net", "inventory-changed", new DefaultAzureCredential(),
    new EventProcessorClientOptions { TrackLastEnqueuedEventProperties = true });

processor.ProcessEventAsync += async args =>
{
    var last = args.Partition.ReadLastEnqueuedEventProperties();
    var lag = (last.SequenceNumber ?? 0) - args.Data.SequenceNumber;       // events behind on this partition
    PartitionLag.Record(lag, new KeyValuePair<string, object?>("partition", args.Partition.PartitionId));
    await HandleAsync(args.Data, args.CancellationToken);
    await args.UpdateCheckpointAsync(args.CancellationToken);              // checkpoint in batches in real code
};
```

### 5. Alerts as code (Bicep)

Alerts typed into the portal get forgotten, which is exactly how 12,000 shipments sat in a DLQ. QuickCart's rule: **an alert exists if and only if it's in Bicep**, and the alert module is part of the same module that creates the namespace, so a new namespace can't exist without its alerts.

**The algorithm in plain English:**

1. One action group per owning team.
2. A metric alert on `DeadletteredMessages > 0`, split by **every** entity (the `*` dimension), so a subscription added next month is covered automatically.
3. Alerts on `ThrottledRequests`, `ServerErrors` and the leading indicator `NamespaceCpuUsage`.
4. Every alert's description carries a **runbook link**.

```bicep
param namespaceId string
param actionGroupId string
param runbookBaseUrl string

resource dlqAlert 'Microsoft.Insights/metricAlerts@2018-03-01' = {
  name: 'sb-deadletter-nonzero'
  location: 'global'
  properties: {
    description: 'Dead-lettered messages on any entity. Zero is the only normal. Runbook: ${runbookBaseUrl}#dead-letter-queue-filling'
    severity: 2
    enabled: true
    scopes: [ namespaceId ]
    evaluationFrequency: 'PT5M'
    windowSize: 'PT15M'
    criteria: {
      'odata.type': 'Microsoft.Azure.Monitor.SingleResourceMultipleMetricCriteria'
      allOf: [
        {
          name: 'DeadLettered'
          criterionType: 'StaticThresholdCriterion'
          metricNamespace: 'Microsoft.ServiceBus/namespaces'
          metricName: 'DeadletteredMessages'
          operator: 'GreaterThan'
          threshold: 0
          timeAggregation: 'Maximum'
          dimensions: [
            { name: 'EntityName', operator: 'Include', values: [ '*' ] }   // every entity, including future ones
          ]
        }
      ]
    }
    actions: [ { actionGroupId: actionGroupId } ]
  }
}

resource throttleAlert 'Microsoft.Insights/metricAlerts@2018-03-01' = {
  name: 'sb-throttled'
  location: 'global'
  properties: {
    description: 'Service Bus throttling. Runbook: ${runbookBaseUrl}#throttling'
    severity: 2
    enabled: true
    scopes: [ namespaceId ]
    evaluationFrequency: 'PT1M'
    windowSize: 'PT5M'
    criteria: {
      'odata.type': 'Microsoft.Azure.Monitor.SingleResourceMultipleMetricCriteria'
      allOf: [
        {
          name: 'Throttled'
          criterionType: 'StaticThresholdCriterion'
          metricNamespace: 'Microsoft.ServiceBus/namespaces'
          metricName: 'ThrottledRequests'
          operator: 'GreaterThan'
          threshold: 0
          timeAggregation: 'Total'
        }
      ]
    }
    actions: [ { actionGroupId: actionGroupId } ]
  }
}

// Leading indicator: scale messaging units BEFORE throttling starts (Premium only).
resource cpuAlert 'Microsoft.Insights/metricAlerts@2018-03-01' = {
  name: 'sb-cpu-high'
  location: 'global'
  properties: {
    description: 'Namespace CPU above 70%: add messaging units. Runbook: ${runbookBaseUrl}#messaging-unit-saturation'
    severity: 3
    enabled: true
    scopes: [ namespaceId ]
    evaluationFrequency: 'PT5M'
    windowSize: 'PT15M'
    criteria: {
      'odata.type': 'Microsoft.Azure.Monitor.SingleResourceMultipleMetricCriteria'
      allOf: [
        {
          name: 'Cpu'
          criterionType: 'StaticThresholdCriterion'
          metricNamespace: 'Microsoft.ServiceBus/namespaces'
          metricName: 'NamespaceCpuUsage'
          operator: 'GreaterThan'
          threshold: 70
          timeAggregation: 'Maximum'
        }
      ]
    }
    actions: [ { actionGroupId: actionGroupId } ]
  }
}
```

For "backlog not draining", a static threshold on `ActiveMessages` is too blunt (Black Friday is *supposed* to have a big backlog). QuickCart alerts on the custom metrics from section 3 instead: **`servicebus.time_to_drain_seconds > 900` for 10 minutes** and **`servicebus.oldest_age_seconds` above the flow's SLO**.

> **Boundary check:** the `*` dimension makes an alert cover future entities, but a metric alert can only monitor a limited number of dimension combinations (check the current limit). A namespace with thousands of entities may need several alert rules, or a log-based alert instead.

> **Mini-challenge:** the DLQ alert has `windowSize: 'PT15M'` with `timeAggregation: 'Maximum'`. A replay job drains a DLQ to zero, then one new message is dead-lettered and replayed within four minutes. Does the alert fire?
>
> <details><summary>Answer</summary>
>
> Yes, as long as the metric sample during those four minutes recorded a value above zero: the maximum over the 15-minute window is at least 1. That's the right behaviour: even a briefly dead-lettered message means something failed, and the owning team should know why.
>
> </details>

For Kafka and RabbitMQ, the equivalent rules live in Prometheus alerting files (or Azure Monitor managed Prometheus rule groups), also in source control:

```yaml
groups:
- name: messaging-critical
  rules:
  - alert: KafkaOfflinePartitions
    expr: sum(kafka_controller_kafkacontroller_offlinepartitionscount) > 0
    for: 1m
    labels: { severity: critical, page: "true" }
    annotations: { runbook: "https://…/runbooks/kafka#partitions-offline" }

  - alert: KafkaConsumerLagNotDraining
    expr: |
      sum by (consumergroup) (kafka_consumergroup_lag)
        / clamp_min(sum by (consumergroup) (rate(kafka_consumergroup_current_offset[5m])), 1) > 900
    for: 10m
    labels: { severity: warning, page: "true" }
    annotations: { runbook: "https://…/runbooks/kafka#consumer-lag" }

  - alert: KafkaDiskFullWithinAWeek
    expr: |
      kubelet_volume_stats_available_bytes{persistentvolumeclaim=~"data-.*-kafka-.*"}
        / clamp_min(deriv(kubelet_volume_stats_used_bytes{persistentvolumeclaim=~"data-.*-kafka-.*"}[6h]), 1)
        / 86400 < 7
    for: 30m
    labels: { severity: critical, page: "true" }

  - alert: RabbitMQPublishersBlocked
    expr: sum(rabbitmq_connections_blocked) > 0
    for: 1m
    labels: { severity: critical, page: "true" }
    annotations: { runbook: "https://…/runbooks/rabbitmq#publishers-blocked" }

  - alert: RabbitMQNoConsumers
    expr: rabbitmq_queue_consumers == 0 and rabbitmq_queue_messages_ready > 0
    for: 5m
    labels: { severity: critical, page: "true" }
```

### 6. The dashboard on the wall

One dashboard, four rows. Anyone walking past should know in five seconds whether QuickCart is healthy.

| Row | Panels |
|---|---|
| **1 · Business** (the only row most people need) | Orders per minute vs the same time last week · end-to-end p50/p99 (order → payment authorised) · failed orders per minute · **DLQ depth across every broker** (one number, red if > 0) |
| **2 · Are we keeping up?** | Time to drain per consumer group and subscription · age of oldest message · lag heatmap by partition (skew is visible instantly) · consumers attached per queue/group |
| **3 · Is the infrastructure healthy?** | Kafka under-replicated and offline partitions · RabbitMQ blocked connections and memory % of watermark · Service Bus CPU % and throttling · disk days remaining |
| **4 · What will this cost?** | Service Bus operations per day · messaging units in use · Kafka storage growth · cross-region transfer |

And the **three numbers** for an incident commander:

1. **Time to drain**: "12 minutes", not "400,000 messages".
2. **Failed orders per minute**: is the business actually affected?
3. **DLQ depth change**: is data being lost, or only delayed?

### 7. The 3 AM playbook

Every page links here. Each entry is a short decision tree written in daylight.

**Triage in the first 90 seconds, before forming a theory:**

```mermaid
flowchart TB
  P["Page fires"] --> Q{"Are customers affected?<br/>failed orders, checkout errors"}
  Q -->|"yes"| S["Declare incident<br/>name a commander<br/>start the timeline"]
  Q -->|"no"| T["Investigate<br/>no war room yet"]
  S --> U{"Which broker shows the<br/>everything-stopped signal?"}
  U -->|"Kafka offline partitions"| K["Kafka quorum runbook"]
  U -->|"RabbitMQ blocked publishers"| R["Blocked publishers runbook"]
  U -->|"Service Bus server errors"| B["Service Health, then<br/>failover runbook"]
  U -->|"none"| L["Lag, DLQ or throttling<br/>runbooks"]
  K --> O["Can the outbox absorb it?<br/>switch to outbox-only publishing"]
  B --> O
```

**Lag climbing** (Kafka, Event Hubs, Service Bus, RabbitMQ): use the lag decision tree from earlier. Then:

1. **Dead** (no consumers): restart; check for cancelled consumers (RabbitMQ `consumer_timeout`, incident R6), crash loops, KEDA stuck at zero.
2. **Stuck**: Kafka → grep consumer logs for `Revoked`/`Assigned` every few seconds (rebalance loop, incident K1: raise `max.poll.interval.ms` or lower `max.poll.records`; **raising `session.timeout.ms` does nothing**). Service Bus → is `DeliveryCount` rising? (lock expiry, incident A1: lower prefetch and concurrency, check lock renewal). Any broker → read the exact message at the stuck position **without** consuming it (`kafka-console-consumer --partition --offset`, Service Bus `PeekMessagesAsync`).
3. **Skewed**: find the hot key; mitigate by sub-sharding that key; scaling won't help.
4. **Slow**: scale out, but check the **ceiling** first: Kafka partitions, active Service Bus sessions (incident A3), downstream rate limits (tonight's PayGate connections).
5. **Emergency only**: if a backlog is genuinely worthless (expired promotions), skip it: Kafka `--reset-offsets --to-latest` with consumers stopped; Service Bus has no reset, so you drain or recreate the entity. **Data loss, deliberate, with a named decision-maker.**

**DLQ growing:**

1. **Don't fix anything yet.** Group dead letters by reason (the KQL above). A thousand dead letters is usually one bug.
2. Read a few messages with peek. Is it a **poison message** (bad data), a **downstream change** (like the carrier's field), a **filter error** (incident A9), or **expiry** (TTL)?
3. Fix the cause and deploy.
4. **Replay** from the DLQ with original message ids preserved, so idempotent consumers ignore anything already done ([Chapter 8](#messaging-failures)).
5. Confirm the DLQ is back at **zero**, and that its alert exists in code.

**Publishers blocked (RabbitMQ):**

1. Confirm: `rabbitmqctl list_connections name state | grep blocked`.
2. Find the culprit: `rabbitmqctl list_queues name messages memory | sort -k3 -rn | head`.
3. **Drain it**: scale that queue's consumers. This is the real fix.
4. Buy headroom: raise `vm_memory_high_watermark` temporarily (and set a reminder to revert it; a permanently raised watermark turns the next block into an out-of-memory crash).
5. Last resort: purge a **non-critical** queue. Destructive.
6. Afterwards: `x-max-length` + `x-overflow: reject-publish` on every queue, and ask why that queue was so deep.

**Rebalance loop (Kafka):** throughput sawtooths, logs full of `Revoked`/`Assigned`. Raise `max.poll.interval.ms` above the realistic worst case or reduce `max.poll.records`; move genuinely long work off the consumer thread. Longer term: cooperative-sticky assignment and static membership so restarts don't rebalance at all.

**Throttling (Service Bus):**

1. Which namespace and entity? (KQL above.)
2. Is CPU high? Scale messaging units: it takes about a minute and needs no downtime, but it's a step function, so it doubles cost.
3. Is one noisy workload to blame (a clickstream on a command namespace is the classic, incident A4)? Move it to Event Hubs or its own namespace later.
4. Make sure clients back off on `ServiceBusy` rather than retrying instantly.

**Disk filling (Kafka):**

1. Days-until-full, not percent: how long do you really have?
2. Which topic grew? Check retention settings and recent changes (tonight: a 14-day retention "just for the replay").
3. Reduce retention on the largest **non-critical** topic temporarily; the log cleaner deletes old segments.
4. Expand the volume if needed.
5. **Never delete `.log` files by hand.** The broker holds open handles and segment metadata; you'll corrupt the partition.
6. Long term: tiered storage, a quarterly capacity review using real growth rates, and the days-until-full alert.

> **Mini-challenge:** replay 03:02 against this playbook. Which step would Meghna have reached first, and what's the one thing the playbook adds that she did from memory?
>
> <details><summary>Answer</summary>
>
> Step 2, "which topic grew?", leads straight to the 14-day retention on `recommendations.events`, and step 3 is her fix. What the playbook adds is step 1: days-until-full, not percent. "88%" sounds like hours of work left; "under ten hours" tells you it's a page. The playbook also makes the fix repeatable by someone who isn't Meghna.
>
> </details>

### 8. The major-outage runbook: outbox-only mode

QuickCart's single most valuable runbook step came from the case study it based its architecture on. When the streaming cluster (or a namespace) is down:

**T+0 (2 min) · confirm and declare.** Commander, comms lead, two engineers. Start the timeline document **now**; reconstructing it later is always worse.

**T+2 (5 min) · stop the bleeding.** Orders aren't lost; they're in the outbox. The broker being down stops **propagation**, not **acceptance**. If checkout is failing because it waits for the broker, that's a bug: switch publishing to outbox-only.

```bash
kubectl -n orders set env deploy/order-api PUBLISH_MODE=outbox-only
```

Orders now pile up safely in the outbox and drain when the broker returns. **This one step turns an outage into a delay.**

> **Boundary check:** outbox-only mode depends on the **database** being healthy. If the outage is the order database itself, the outbox can't help, and you're in a different runbook. It also stores a backlog that the relay must later publish at full speed, so the recovery step must expect the spike.

**T+7 · recover or fail over.**

| Option | Time to recover | Data loss | When |
|---|---|---|---|
| A. Restore the brokers | 10–30 min | None | The brokers are recoverable (disk full is the usual cause) |
| B. Send the region's traffic to the other region | about 5 min | None; extra latency | Brokers unrecoverable and the other region has capacity |
| C. Unclean leader election (Kafka) | about 2 min | **Yes** | Last resort, signed off by a **named business decision-maker**, never an engineer alone |

**Try A, prepare B in parallel, don't consider C until A has clearly failed.** After C, immediately reconcile from the outbox. It's the authoritative record; that's why it exists.

**T+30 · recovery.** Partitions back online and under-replicated at zero → `PUBLISH_MODE=normal` → **watch the outbox drain; expect a big lag spike and don't panic** → verify no duplicate charges (verify, don't assume) → bring traffic back gradually: 10%, 50%, 100%.

**T+24h · blameless review** (template below).

The whole runbook as one flow:

```mermaid
flowchart TB
  dec["T+0 · confirm and declare<br/>commander, comms lead, two engineers"] --> pm["T+2 · PUBLISH_MODE outbox-only<br/>orders pile up safely in the outbox"]
  pm --> a["T+7 · option A<br/>restore the brokers, 10 to 30 min"]
  pm -.->|"prepared in parallel"| b["Option B<br/>send the region's traffic to the other region"]
  a --> back{"Brokers back?"}
  back -->|"yes"| rec["T+30 · PUBLISH_MODE normal<br/>watch the outbox drain"]
  back -->|"no, other region has capacity"| b
  back -.->|"last resort, A clearly failed"| c["Option C · unclean leader election<br/>named business sign-off, data loss"]
  b --> rec
  c --> recon["Reconcile from the outbox"]
  recon --> rec
  rec --> ramp["Verify no duplicate charges<br/>then traffic back 10, 50, 100 percent"]
```

### 9. Failover drills

An untested failover isn't a DR plan. It's a hope. QuickCart now runs one **every quarter**, in business hours, with the people who'd be on call:

1. Announce the drill; pick a low-traffic window.
2. Record the in-flight message count on the primary just before failover. **That number is your real RPO for Geo-DR.**
3. Fail over (Service Bus Geo-DR: `az servicebus georecovery-alias fail-over`; Geo-Replication: promote the secondary; Kafka: repoint clients to the mirror cluster).
4. Measure: time until sends succeed, time until consumers are processing, messages lost or duplicated (reconcile against the outbox).
5. Fail back and **re-pair** (Geo-DR has no automatic failback).
6. Write down what surprised you. There is always something.

> **Boundary check:** a drill in a quiet window measures a quiet failover. It proves the procedure works; it doesn't prove the RPO at peak, when far more messages are in flight. Scale the drill's in-flight number by peak traffic before writing it into the DR document.

Replication health is monitored **as an outcome**: "is data arriving in the other region within N seconds?", measured by a synthetic heartbeat message published every minute and timed at the far side. A MirrorMaker connector can be `RUNNING` and copying nothing for eleven days (incident K8). A heartbeat can't lie.

Here's the heartbeat check in time order:

```mermaid
sequenceDiagram
  participant HB as Heartbeat publisher
  participant RA as Primary region
  participant RB as Other region
  participant CK as Heartbeat checker
  loop Every minute
    HB->>RA: Synthetic heartbeat with its send time
    RA->>RB: Replicated
    RB->>CK: Heartbeat arrives
    CK->>CK: Alert if the newest one is older than N seconds
  end
  Note over RA,RB: A connector can report RUNNING and copy nothing
```

### 10. Security operations, briefly

- **Entra ID everywhere.** Managed identities with least-privilege roles (`Azure Service Bus Data Sender` for producers, `Data Receiver` for consumers, `Data Owner` only for the monitoring and provisioning identities). **Disable local (SAS key) authentication** on namespaces where nothing needs it.
- **Rotate what you can't remove.** Kafka SASL credentials and TLS certificates expire. A certificate rotation is exactly what silently broke replication in incident K8, so every rotation ends with "is data still arriving?".
- **Private endpoints** for namespaces and the Kafka cluster; no public network access for production.
- **RuntimeAuditLogs** (Service Bus) answer "who sent, received or deleted this?" after the fact. Enabled in advance, like everything else.

### 11. Cost operations

Messaging bills surprise people in two ways, both of which QuickCart met in year 2:

- **Model operations, not messages** (incident A4). On Service Bus Standard, one event published to a topic with six subscriptions is **1 send + 6 deliveries + 6 completions = 13 operations**. A team that budgeted "8,000 messages a second" was really paying for about 104,000 operations a second. The clickstream moved to Event Hubs, which bills by throughput, not operations.
- **Empty receives are billed too** (incident A5). A hand-written receive loop with a 1-second timeout on an idle queue generated millions of billed operations a month doing nothing. Use `ServiceBusProcessor` and the default long-polling.
- **Step functions:** Premium messaging units and Event Hubs capacity units double cost when you scale up. Scale **back down** after peaks (QuickCart puts the scale-down in the same change ticket as the Black Friday scale-up).
- **Storage and egress:** Kafka retention compounds, and cross-region replication traffic is billed and routinely forgotten.
- **Guardrails:** Azure budgets with alerts per resource group, cost tags per team, and row 4 of the wall dashboard.

Here's where incident A4's thirteen operations per event come from:

```mermaid
flowchart LR
  ev["One event published"] -->|"1 send"| topic["Service Bus Standard topic<br/>six subscriptions"]
  topic -->|"6 deliveries"| subs["Six consumers<br/>one per subscription"]
  subs -->|"6 completions"| done["13 billed operations<br/>for one event"]
  done --> scale["8,000 events a second<br/>about 104,000 operations a second"]
```

### Production guardrails

- [ ] Diagnostic settings on every messaging resource, **in infrastructure code**.
- [ ] Alerts exist **only as code**, created by the same module that creates the resource.
- [ ] **DLQ > 0** alert on every entity (use the `*` dimension), routed to a **named owning team**, with a scheduled replay procedure.
- [ ] Lag alerts are **time-to-drain** and **age-of-oldest-message**, not raw depth.
- [ ] An "everything stopped" alert per broker: offline partitions, blocked publishers, server errors.
- [ ] `consumers == 0` with backlog > 0 pages someone.
- [ ] Leading indicators: disk days remaining < 7, Service Bus CPU > 70%, RabbitMQ memory > 70% of watermark.
- [ ] Every paging alert links to a runbook; every runbook has been **walked through** by someone other than its author.
- [ ] Health checks for lag are **readiness/diagnostic**, never liveness.
- [ ] Autoscaling on lag or depth, with `maxReplicaCount` set from **downstream** limits and session or partition counts.
- [ ] DR documented as **"what is replicated, what is lost, RPO in messages"**, and drilled quarterly.
- [ ] Replication monitored with a **heartbeat** (outcome), not connector state (component).
- [ ] Outbox-only publishing mode exists and has been tested.
- [ ] Temporary changes (raised retention, raised watermarks, scaled-up units) have an **expiry reminder**.
- [ ] Cost modelled in **operations**, with budgets and per-team tags.
- [ ] Config assertions in CI: `min.insync.replicas ≥ 2` with `acks=all`, explicit prefetch, `$Default` removed on filtered subscriptions.

## Hands-on lab

**Lab 1: watch lag shapes on Kafka (30 minutes).**

1. Start a single-node Kafka in Docker (for example the `apache/kafka` image) and create a topic with 6 partitions.
2. Produce 100,000 keyed messages. Start one consumer with a deliberate 5 ms sleep per message.
3. Run `kafka-consumer-groups.sh --describe --group lab` twice, 30 seconds apart. Calculate time to drain by hand.
4. Add a second consumer. Watch the drain rate roughly double. Add six more. **Observe:** the two extra consumers get no partitions and sit idle.
5. Produce 50,000 messages with the **same key**. **Observe:** one partition's lag, and nothing you do with consumer count helps. That's skew.

**Lab 2: prove your DLQ alert works (20 minutes).** In a dev Service Bus namespace, create a queue with `MaxDeliveryCount = 1`, deploy the Bicep alert from section 5, then receive a message and abandon it. It goes to the DLQ on the next delivery attempt. **Observe:** how long until the alert reaches you. If it never does, you've just found the most valuable bug of the week.

**Lab 3: block RabbitMQ on purpose (15 minutes).**

1. `docker run -d --name rabbit -p 5672:5672 -p 15672:15672 rabbitmq:4-management`
2. Start a publisher in a loop.
3. `docker exec rabbit rabbitmqctl set_vm_memory_high_watermark 0.0001` (a deliberately tiny watermark).
4. **Observe:** the publisher hangs, the connection shows as **blocked** in the UI, and consumers keep working. That's what "everything stopped" looks like from the application.
5. Restore it: `docker exec rabbit rabbitmqctl set_vm_memory_high_watermark 0.6`.

> **Try this yourself:** After Lab 3, add `x-max-length` and `x-overflow: reject-publish` to the queue and repeat with a slow consumer instead of a tiny watermark. Notice the difference: now only **that** queue's publisher gets rejections, and everyone else keeps going.

## Production war stories

### The gallery of thirty

The same thirty incident shapes keep turning up wherever these brokers run. QuickCart has now met most of them. Here they all are, one line each: what to watch for, and the alert that would have caught it.

| ID | Broker | What happened | Root cause | How it was found | Fix | Alert to add |
|---|---|---|---|---|---|---|
| K1 | Kafka | Throughput sawtooths between full speed and zero | Handler slower than `max.poll.interval.ms`; evicted mid-work, forever | Downstream team: "data is stale" | Raise poll interval or shrink batches; cooperative-sticky | Rebalance rate > 1/min |
| K2 | Kafka | Broker in a crash loop | Retention set when quiet; traffic tripled; disk full | Pod crash, after the fact | Cut retention, let the cleaner run, expand the volume | Disk full in < 7 days |
| K3 | Kafka | \~4,000 acknowledged orders missing after a broker died | `acks=all` with `min.insync.replicas=1`: "all" meant "one" | Finance, three days later | `min.insync.replicas=2`; CI config audit; replay from outbox | ISR shrinking |
| K4 | Kafka | Lag on one partition only; adding consumers changes nothing | Keyed by customer; one giant customer on one partition | Per-partition lag dashboard | Key by the real ordering unit (the order), sub-shard hot keys | Skew ratio > 5 |
| K5 | Kafka | After a long weekend, a group reprocesses 7 days | Idle group's committed offsets expired | Lag spiked to the whole topic | Reset to a timestamp; idempotency absorbed duplicates | Committed offsets disappearing; longer offset retention |
| K6 | Kafka | One partition stuck; same exception every 200 ms | Poison message; unbounded retry on the main path | Per-partition lag + error rate | Bounded retry → DLQ topic → commit past | DLQ topic receiving messages |
| K7 | Kafka | Consumer pods restart every few minutes | Liveness probe on the busy thread pool; healthy pods killed | Restart counts, eventually | Separate probe thread; liveness ≠ readiness | Restart rate correlated with rebalances |
| K8 | Kafka | Standby region 11 days behind | MirrorMaker connector failed after a certificate rotation | A scheduled DR drill | Restart; heartbeat-based replication monitoring | Replication **lag** (outcome), not connector state |
| K9 | Kafka | 4-minute processing gap on every deploy | Eager rebalancing; 20 pods = 20 full rebalances | Lag sawtooth aligned with deploys | Cooperative-sticky + static membership | Rebalance rate during deploys |
| K10 | Kafka | "Shipped" shown before "paid" | Partitions increased; keys moved mid-flight | Customer complaints | Size partitions up front; drain before expanding | Out-of-order sequence per key > 0 |
| A1 | Service Bus | Duplicate payment attempts; delivery counts climbing | Prefetch 100 with 2 s handlers: buffered locks expired | PayGate flagged duplicates; idempotency saved the day | Prefetch 0, lower concurrency, lock renewal | p95 delivery count > 2 |
| A2 | Service Bus | "High-value" subscription receives every order | `$Default` (1=1) rule left in place; rules are ORed | Fraud team: 50× expected volume | Delete `$Default` in provisioning code | Rule-count test in CI |
| A3 | Service Bus | KEDA scales to 60 pods; throughput flat | Sessions: concurrency = active sessions (only 8) | Load test, luckily | Realistic session counts; cap replicas | Active sessions vs replicas |
| A4 | Service Bus | Bill up thousands per month, constant throttling | Clickstream on Standard: 13 operations per event | Finance, three months late | Move the firehose to Event Hubs | Cost per resource; operations per day |
| A5 | Service Bus | Operations 20× messages on a quiet queue | Hand-rolled receive loop with a 1 s timeout | Cost audit | `ServiceBusProcessor`, default long polling | Operations vs messages ratio |
| A6 | Service Bus | `ServiceBusy` during a sale | Messaging units sized for average, not peak | Throttling alert, on time | Scale units (about a minute); pre-scale before peaks | CPU > 70% as a leading indicator |
| A7 | Service Bus | Orders from 3 weeks ago never shipped; 12,000 in a DLQ | Downstream response changed; no DLQ alert | **A customer** | Fix, replay with original ids | **DLQ > 0**, named owner |
| A8 | Service Bus | \~3,000 in-flight messages gone after failover | Geo-DR copies metadata only | The drill (or, at QuickCart, a real night) | Outbox replay; independent namespaces or Geo-Replication | Documented RPO; drills |
| A9 | Service Bus | DLQ filling with `FilterEvaluationExceptionOccurred` | A producer renamed a property a SQL filter used | The A7 alert, within minutes | Fix filter; shared contracts package | DLQ > 0 (the last incident's fix caught this one) |
| A10 | Service Bus | \~200 notifications silently never sent | `ReceiveAndDelete` + pods killed mid-batch | A customer | PeekLock; longer shutdown grace | Code review rule; sent vs expected counts |
| R1 | RabbitMQ | Every publisher in the cluster hangs | One telemetry queue hit 12M messages; memory watermark blocked all | Every service alerting at once | Drain; bound every queue | Blocked connections > 0; memory > 70% |
| R2 | RabbitMQ | 20 consumers, throughput of 1 | Unlimited prefetch: first consumer took everything | `list_consumers` | Prefetch in the shared library | Consumer utilisation < 0.4 |
| R3 | RabbitMQ | One consumer at 100% CPU, zero throughput | `nack(requeue: true)` on a malformed message, forever | Disk alert from log volume | `requeue: false` + DLX; delivery limit | DLQ depth; error log rate |
| R4 | RabbitMQ | \~8,000 messages vanished after a network blip | Classic mirrored queues diverged in a partition | Reconciliation | Quorum queues | Network partitions > 0 |
| R5 | RabbitMQ | New consumer receives nothing; publishers report success | Binding-key typo; unroutable messages silently dropped | The consumer team, six hours later | `mandatory` + return handler; topology as code | Returned/unroutable messages > 0 |
| R6 | RabbitMQ | Queue growing, consumers = 0, pods "healthy" | `consumer_timeout` cancelled the consumer silently | Queue depth alert | Cancel handler exits the pod; realistic timeout | Consumers == 0 with backlog |
| R7 | RabbitMQ | Memory at 90%, publish latency 10× | A queue used as a 30-day archive | Memory alert | Move to Kafka (or RabbitMQ streams) | Queue length bounds |
| R8 | RabbitMQ | "Unknown delivery tag"; acks on the wrong messages | One channel shared across threads | Weeks of dismissed errors | Channel per worker; pool in the shared library | Channel errors > 0 |
| R9 | RabbitMQ | Every quorum queue down for 8 minutes during an upgrade | All nodes restarted in parallel; no majority | Immediately | Ordered restarts; disruption budget; readiness = rejoined | Node count below majority |
| R10 | RabbitMQ | Broker CPU spikes every minute | Monitoring polled the management API for 40,000 queues | Profiling | Prometheus plugin | Scrape cost; management API usage |

### Five root causes behind most of them

| Pattern | Incidents |
|---|---|
| **A default that's wrong for production** | K1, K5, R2, R3, A1: poll interval, offset retention, unlimited prefetch, requeue, prefetch with slow handlers |
| **A guarantee that wasn't what it looked like** | K3, A8, R4: `acks=all` without min in-sync replicas, Geo-DR without messages, mirrored queues diverging |
| **Silence instead of failure** | R5, A2, A7, A9: dropped unroutable messages, `$Default` matching everything, DLQs filling unwatched |
| **Using a broker as something it isn't** | R7, A4, K1: a queue as an archive, a command broker as a firehose, a log as a slow job queue |
| **Monitoring the component, not the outcome** | K8, R6: a running connector copying nothing, a healthy pod consuming nothing |

**Eight of the thirty** (K3, K8, K10, A4, A5, A7, A8, A10) were found by a customer, by finance or by a drill, not by monitoring. In every case the alert that would have caught them was **cheap**.

### The five alerts to add today

1. **DLQ depth > 0**: every broker, every queue, a named owner. Catches A7, A9 and half of everything else.
2. **The "everything stopped" signal** per broker: offline partitions, blocked publishers, throttling and server errors.
3. **`consumers == 0`** on any queue or group that should have consumers. Catches R6 and silent scale-to-zero.
4. **Replication lag as data arriving**, not "is the connector running". Catches K8.
5. **Config assertions in CI**: `min.insync.replicas ≥ 2` with `acks=all`, prefetch set explicitly, `$Default` removed. Catches K3, R2 and A2 before they ship.

Together with time-to-drain and disk-days-remaining, those would have caught **most of the thirty** before a customer did.

### The one architectural lesson

The most expensive incidents (K3, K10, R1, R7, A4) weren't operational slips. They were **the wrong system, or the wrong assumption, for the workload**, discovered late: a queue used as an archive, a firehose on per-operation billing, a durability guarantee assumed instead of verified, an ordering guarantee broken by a scaling change nobody knew was breaking it. **Configuration fixes operational mistakes. Only design fixes these.** That's why [Chapter 7](#messaging-choosing) exists, and why its last question is "what did we give up?".

### QuickCart's own Black Friday stories, revisited

> **Production war story: the 12,000 shipments.** The fix wasn't just a replay. QuickCart moved every alert into Bicep, using the `*` entity dimension so new subscriptions are covered automatically, and gave every DLQ an owning team. Six weeks later the same alert caught a filter error (the same shape as A9) within four minutes.

> **Production war story: the failover that lost 2,950 commands.** The payments namespaces moved from Geo-DR to **Geo-Replication**, and the bigger lesson went into the architecture: independent namespaces per region, each region owning its customers' orders, the outbox as the source of truth. The quarterly drill now records "in-flight messages at failover" as a number on a dashboard, not a surprise in a reconciliation.

> **Production war story: the replay retention.** Meghna now keeps a "temporary changes" list in the team channel with an expiry date for each item. Retention increases, raised watermarks, scaled-up messaging units: if it's temporary, it has a date, and a bot reminds the owner the day before.

### The postmortem template

QuickCart's blameless template, used for every P1 and P2:

```markdown
# Postmortem: <short title>   (Sev <n>, <date>)

## Summary
Two or three sentences a non-engineer understands. Customer impact in numbers.

## Impact
- Customers affected / orders delayed / orders lost / duplicate charges
- Duration: detected at … , mitigated at … , resolved at …
- SLOs breached and error budget consumed

## Timeline (UTC)
| Time | What happened | Who |
|---|---|---|

## Root cause
What about our SYSTEM made this possible. Not "who".

## Detection
How did we find out? How long after it started? What would have found it sooner?

## What went well
## What went badly
## Where we got lucky

## Action items
| Action | Type (prevent / detect / mitigate) | Owner | Due date |
|---|---|---|---|
("Improve monitoring" is not an action item. "Add DLQ>0 alert with * dimension to sb-alerts.bicep" is.)
```

## Interview corner

**Q: What is consumer lag, and how should you alert on it?**
The gap between what's been published and what's been processed. Alert on its **trend**, as **time to drain** (backlog ÷ drain rate) and age of the oldest message, not its level. 50,000 falling is fine; 5,000 climbing is an incident. More in the [foundational bank](#messaging-interview-foundational).

**Q: A Kafka consumer group is "stuck". How do you diagnose it?**
Run the group description twice, 30 seconds apart. Not moving = stuck (check for a rebalance loop first, then a poison message you can read at the exact offset). Moving slowly = scale. Only some partitions = skew. No members = dead. Full answer in the [production bank](#messaging-interview-production).

**Q: What does Service Bus Geo-Disaster Recovery replicate?**
Metadata only: entities, rules, settings. In-flight messages are lost on failover. Geo-Replication on Premium replicates data too. Either way, state the RPO honestly and keep an outbox. See the [principal bank](#messaging-interview-principal).

**Q: What's backpressure, and how does each broker apply it?**
Kafka mostly doesn't (lag and disk grow; producers feel a full local buffer). Service Bus throttles and rejects at entity limits. RabbitMQ blocks **all** publishers cluster-wide at its memory or disk watermark, which is why every queue should be bounded.

**Q: Which five alerts would you add on day one?**
DLQ > 0; the everything-stopped signal per broker; consumers == 0 with backlog; replication lag measured as data arriving; config assertions in CI. Then time-to-drain and disk-days-remaining.

## Check your understanding

1. Queue A has 500,000 messages and is draining at a net 5,000 a second. Queue B has 2,000 and is growing by 20 a second. Which one pages?

<details><summary>Answer</summary>

Queue B. A drains in 100 seconds; B will never drain at its current rate. Alert on time to drain, not depth.

</details>

2. Lag on one Kafka partition is climbing while the others are near zero. Will doubling the consumers help?

<details><summary>Answer</summary>

No. It's skew: one partition, one consumer. Find the hot key or a poison record on that partition.

</details>

3. What does Service Bus Geo-Disaster Recovery copy, and what saved QuickCart's 2,950 commands?

<details><summary>Answer</summary>

Metadata only (entities, rules, settings), no messages. The outbox saved them: unprocessed rows were re-published and idempotent consumers ignored the ones already done.

</details>

4. One RabbitMQ queue grows to 12 million messages. Why does checkout stop, and what prevents it?

<details><summary>Answer</summary>

The node crosses its memory watermark and blocks every publisher in the cluster. Bound every queue with `x-max-length` and `reject-publish`, and use publisher confirms so rejections are handled.

</details>

5. Your new subscription went live last week. How do you make sure its DLQ is alerted on without anyone remembering?

<details><summary>Answer</summary>

Create alerts in the same infrastructure code as the namespace, using the `*` entity dimension, so every entity, including future ones, is covered automatically.

</details>

6. A disk-days-remaining alert says 0.4 days. The table says leading indicators are P3 tickets. Ticket or page?

<details><summary>Answer</summary>

Page. Leading indicators need two thresholds: a ticket when the runway is about a week, and a page when it's about a day or less.

</details>

## Key takeaways

1. **Alert on the trend, not the level.** Time to drain and age of oldest message beat queue depth every time.
2. **Monitor the outcome, not the component.** Is data arriving? A heartbeat can't lie; a `RUNNING` status can.
3. **DLQ depth above zero is never normal**, and every DLQ needs a named owner.
4. **Alerts and runbooks live in code**, created with the resource, linked from every page, walked through in daylight.
5. **Know exactly what your DR copies.** Geo-DR loses in-flight messages; asynchronous replication never has zero RPO. The **outbox** is what saves you.
6. **Model cost in operations**, scale step-function capacity back down after peaks, and give every temporary change an expiry date.
7. The thirty incidents come from **five root causes**. Most were cheap to catch. The expensive ones were design mistakes, not configuration.

## Epilogue: QuickCart, a year later

The next Black Friday, the war room has two screens and a lot less coffee.

At 00:38 the payments time-to-drain alert fires, routed straight to Pallavi's team, with a runbook link. KEDA is already at its cap; the runbook says to check PayGate's limits, which were raised in advance this year. Resolved in nine minutes, without Chetan needing to coordinate anything.

At 02:50 a DLQ alert fires on a brand-new subscription that didn't exist last week. The `*` dimension caught it. Twelve messages, one bug, fixed by 03:30.

At 04:00 the quarterly failover drill's number is on the wall dashboard: **"In-flight at failover: 0. Geo-Replication lag: 1.8 s."** Nobody needs to look at it tonight.

Naina walks in at 07:00 with pastries again.

> **Naina:** "How many times did we get lucky?"
> **Chetan:** "Zero. Everything that went wrong, an alert told us first."
> **Naina:** "Good. That's the whole point."

That's the end of QuickCart's journey, from a lunchtime crash in [Chapter 1](#messaging-why) to a boring Black Friday. You've seen every idea in this section fail in production and get fixed. The last step is to prove you can explain it under pressure: head to the interview bank, starting with the [foundational questions](#messaging-interview-foundational), then [intermediate and production](#messaging-interview-production), and finally the [principal and system design](#messaging-interview-principal) scenarios.

## Sources

- Microsoft Learn, "Monitor Azure Service Bus" and "Azure Service Bus metrics" (learn.microsoft.com/azure/service-bus-messaging/monitor-service-bus).
- Microsoft Learn, "Azure Service Bus Geo-Disaster Recovery" and "Azure Service Bus Geo-Replication" (learn.microsoft.com/azure/service-bus-messaging).
- Microsoft Learn, "Monitor Azure Event Hubs" and "Event Hubs Geo-disaster recovery".
- Microsoft Learn, "Create metric alerts with Bicep" and the `Microsoft.Insights/metricAlerts` resource reference.
- Microsoft Learn, "Azure Monitor OpenTelemetry Distro for .NET" and "Distributed tracing in the Azure SDK for .NET".
- Microsoft Learn, "Azure Service Bus pricing" and "Event Hubs pricing" (check the current pricing pages before modelling cost).
- OpenTelemetry semantic conventions for messaging systems (opentelemetry.io/docs/specs/semconv/messaging).
- Apache Kafka documentation: monitoring, consumer group management, MirrorMaker 2 and geo-replication (kafka.apache.org/documentation).
- Confluent documentation: Cluster Linking (docs.confluent.io).
- RabbitMQ documentation: Monitoring with Prometheus, Memory and disk alarms, Flow control, Federation and Shovel (rabbitmq.com/docs).
- Google, *Site Reliability Engineering* and *The Site Reliability Workbook* (SLOs, alerting on symptoms, postmortem culture).
- Martin Kleppmann, *Designing Data-Intensive Applications* (replication and consistency).
- Gregor Hohpe and Bobby Woolf, *Enterprise Integration Patterns* (Dead Letter Channel, Message Store).
