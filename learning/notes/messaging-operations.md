---
title: Chapter 11 · Operations and 3 AM war stories
track: Messaging
date: 2026-12-01
summary: QuickCart's Black Friday war room meets climbing lag, a dead-letter queue that filled silently for three weeks, a failover that lost in-flight messages and a Kafka disk running out, and comes out with the alerts, runbooks and habits that make 3 AM boring.
---

A list has been getting longer for three weeks. Behind every line, somebody waits for a parcel. The list isn't secret. It just has no owner. After this page, you can choose the alerts, owners and written steps that find such a list on day one.

## Learning objectives

After reading this page, you'll be able to:

- Choose alerts that show a problem early
- Explain the shapes of consumer lag and their fixes
- Plan capacity, SLOs and disaster recovery
- Write runbooks and blameless reviews

## In short

Building a messaging system is half the job. **Running it at 3 AM** is the other half. The rules are simple:

- **Alert on the trend, not the level**: time-to-drain (time to clear the waiting messages), not queue depth.
- **Watch the result, not the part**: is data arriving, not "is the pod up".
- **DLQ depth above zero is never normal.**
- **Every page (urgent call to a person) links to a runbook** (written steps).

Know what your disaster recovery (your plan for losing a whole region) **really copies** before you need it. Count cost in **operations, not messages**. And learn from the thirty incident patterns that keep coming back in Service Bus, Kafka and RabbitMQ.

> **Related tracks:** [Observability and SRE: Ch 7 · KQL for production forensics](#sre-kql); [Observability and SRE: Ch 8 · Calm incident command and on-call](#sre-incident-command).

## Words you need

| Word | Simple meaning |
|---|---|
| Lag / backlog | Messages that are waiting to be processed |
| Drain rate | How fast the waiting messages are cleared |
| Time to drain | Waiting messages ÷ drain rate |
| DLQ | Dead-letter queue, where failed messages are kept |
| Page | An urgent alert that wakes a person |
| Runbook | Written steps for one kind of problem |
| Failover | Switching to a spare region or server |
| RPO | How much recent data you can lose in a failure |
| SLO | A target for how well a service must work |
| Error budget | How much failure the target allows |
| Throttling | The service slows you down because you send too much |
| Backpressure | The system tells senders to slow down |
| Retention | How long messages are kept |
| Outbox | A database table that holds messages before sending |

## The production crisis

Some problems are loud tonight. Others don't make a sound.

**Black Friday, year 4. The war room (incident room) is a meeting room with three screens, a whiteboard and far too much coffee.**

QuickCart now runs a planned mix of brokers ([Chapter 7](#messaging-choosing)):

- **Azure Service Bus Premium** for commands and business events: payments, shipping, notifications, and, since [Chapter 10](#messaging-schemas), most of NorthStar's warehouse traffic.
- **Kafka that they run themselves on AKS**, looked after by Nisha's team, for the high-volume streams: clickstream, inventory changes, the recommendations feed. [Chapter 7](#messaging-choosing) moved new streams to Event Hubs. These older ones will move after Black Friday.
- **One last RabbitMQ cluster** at NorthStar. It carries customs messages until their migration finishes in January.

A normal Tuesday has about 8,000 events a second. The forecast for tonight is **100,000**.

Suresh is incident commander (the person in charge during an incident). Nisha watches the streams. Anjali watches payments. You watch everything else.

**Thursday 23:58.** Suresh says to the room, "Two minutes. We scaled up the messaging units (Service Bus capacity blocks) this afternoon. Kafka has 2× spare partitions. Consumers are on KEDA (adds consumers when queues grow). Anyone nervous?" Silence.

Everyone is nervous. Someone has taped a printed sign to the main screen: *If it's red, say it out loud.*

**00:00.** The sale opens. The order rate graph goes almost straight up.

**00:41. The first scare.** Nisha says, "Inventory lag is at 2.1 million." Somebody swears. Nisha holds up a hand. "Wait. It's **falling**. Time to drain is four minutes."

Two screens away, the payments subscription has only 6,000 messages waiting, and nobody is looking at it. You are, because its time-to-drain line is going **up**: 9 minutes, 11 minutes, 14 minutes. The payment worker's KEDA scaler has reached its `maxReplicaCount` (maximum copies).

Someone set it months ago from the number of PayGate connections. Anjali calls PayGate's account team, and they raise QuickCart's connection limit. Suresh raises the maximum. By 01:20 the line goes down.

> **Aha!** 2.1 million messages that are falling is **fine**. 6,000 messages that are rising is an **incident**. That is the first lesson of this chapter.

**02:13. The second problem comes from outside.** A customer-support lead writes in the incident channel: *"Customer says her order from three weeks ago never shipped. Geeta, QC-20417... wait, no, that's an old one. This is QC-61904. Is this related?"*

It is not related to tonight. It is worse. You open the `shipping-label-requests` subscription, created during the NorthStar migration.

**Its dead-letter queue holds 12,000 messages.** Three weeks ago, the carrier (delivery company) changed a response field. The consumer threw an error, abandoned five times, and Service Bus dead-lettered each message, exactly as designed. Every other subscription has a DLQ alert.

It was added by hand for each one, and nobody added it to the new ones.

**03:02. The third.** Nisha goes pale. "Broker 4's disk is at 88%. At this rate it's full in **under ten hours**."

After the recommendations replay in [Chapter 5](#messaging-kafka), she raised retention on `recommendations.events` from 3 days to 14 "just for the replay". Nobody changed it back. Tonight that topic gets 10× normal traffic.

A full broker would crash. Then its partitions' leadership would move to the other brokers and fill *them* faster. She sets retention back to 3 days.

The log cleaner starts to delete old files, and by 03:40 the disk is at 61%.

**04:30. The fourth.** Azure Service Health posts a warning: network problems in QuickCart's primary region. Payment sends start to time out.

Anjali asks, "Do we fail over?" The payments namespace uses **Geo-Disaster Recovery** with an alias (one fixed address that can point to another region). Suresh decides at 04:52 and runs the failover. Sends work again in about a minute.

At 05:30, Anjali's reconciliation job (a job that checks records match) reports **2,950 payment commands that the old primary accepted but never processed**. They did not fail. They **disappeared**.

Geo-DR copies **metadata** (queues, topics, subscriptions, rules) but **not the messages inside them**. This is written in the documentation. Nobody in the room had read that line.

[Chapter 3](#messaging-outbox) saves them. Every one of those commands was first written to an **outbox table**. Anjali sends the unprocessed rows again from the outbox. Idempotent consumers ignore the few that had in fact been processed. Every order is charged exactly once.

**07:00.** Black Friday is still running. The war room is quieter. Meera arrives with pastries and a question:

> **Meera:** "How many of tonight's problems did an alert find first?"
> **Suresh:** "One. The payments lag, and only because you were looking at the right graph."
> **You:** "A customer found the DLQ. Nisha's habit of checking found the disk. A reconciliation job found the failover loss."
> **Meera:** "We got lucky four times. I want us to never need luck."

The night in one picture:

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

The rest of this page is the work that replaced the luck.

## The core concept in plain English

**Lag** means how far consumers are behind. Here you learn what to watch, what to page on and what recovery really copies.

> [!IMPORTANT]
> Alert on the trend. Time to drain tells you more than queue depth.

### Operating is a different job from building

Building a messaging system is like building a plane. Running it is **flying it at night, in a storm, using only instruments**. You cannot see the engines.

You only see gauges (meters). So everything depends on three things: having the **right gauges**, reading them **correctly**, and having a **checklist** for each kind of emergency, written while you were calm.

**In plain English:** once a messaging system is live, you cannot watch messages move. You watch numbers about them. You decide early which numbers mean "act now".

But a plane's gauges are designed with the plane, and every pilot learns the same ones. Your gauges are only what someone remembered to set up. The Black Friday DLQ had no gauge at all, because its subscription was added after the dashboards were built.

**Black Friday night, by what found each problem:**

| Problem | Found by | What should have found it |
|---|---|---|
| Payments falling behind | You, looking at the right graph | A time-to-drain alert |
| 12,000 stuck shipments | A customer, three weeks late | A DLQ-above-zero alert on every queue and subscription |
| Broker 4's disk | Nisha's habit | A days-until-full alert |
| 2,950 lost commands | A reconciliation job, afterwards | A known, written RPO and a drill |

Suresh reads the second column aloud. "You, a customer, a habit and a night job."

"I'm not an alert," you say. "If I had gone for a coffee at 00:41, nobody would have seen the payments line."

> **Boundary check:** good gauges help you **notice** faster. They do not fix anything. A team with perfect dashboards and no runbooks still makes it up at 3 AM. Instruments, checklists and practice are three separate investments, and you need all three.

### Four principles that make 3 AM boring

**1. Alert on the trend, not the level.** Think of a bathtub with the tap fully on and the plug out. It can hold a lot of water and still be emptying fast.

Raw depth ("400,000 messages") pages someone at every traffic peak. A team that gets paged for nothing learns to ignore pages. Alert on **"we will not catch up"** instead:

> **time to drain = backlog ÷ drain rate**

"Lag is 400,000" means nothing to an incident commander. "We will catch up in 12 minutes" is something they can decide on.

**2. Watch the result, not the part.** A replication connector (a copying tool) can show `RUNNING` and copy nothing. A consumer pod can show `Ready` and consume nothing. A Service Bus namespace can be healthy while one subscription's DLQ fills. Ask **"is data arriving where it should?"**, not "is the process running?". For example, count the parcels that got a label, not the pods that are green.

**3. Every page links to a runbook.** An alert with no written response is only a notice. At 3 AM nobody invents a good procedure. For example, the runbook for slow payments can say: "First, check PayGate's connection limit."

**4. DLQ depth above zero is never normal.** Not "above 100". **Zero.** A dead-lettered message is a customer whose order, refund or email is stuck. One alert on `DLQ > 0` would have found QuickCart's 12,000 stuck shipments on day one, not in week three.

**Worked example: 00:41, the two numbers side by side** (rates are illustrative and match the night):

| | Inventory (Kafka) | Payments (Service Bus) |
|---|---|---|
| Backlog | 2,100,000 | 6,000 |
| Arriving per second | 60,000 | 900 |
| Processed per second | 68,750 | 890 |
| Net drain per second | +8,750 | −10 (growing) |
| Time to drain | 2,100,000 ÷ 8,750 = 240 s, about **4 minutes** | **Never**, at this rate |

The smaller number was the emergency. Depth alone would have paged for inventory and said nothing about payments, the wrong way round.

> **Boundary check:** time to drain is a **forecast** from the last few minutes. A burst of new traffic can turn "4 minutes" into "40" in one reading, and a quiet moment makes it look too good. Use it together with **age of the oldest message**, which shows what a customer is feeling right now.

**Edge cases and exceptions:**

- **Dead letters you meant to create.** A team may dead-letter business rejections on purpose (a declined card). Then "DLQ > 0" fires all day and people mute it. Send business results to their own queue or event, and keep the DLQ for failures only.
- **A drain rate of zero.** Time to drain is then infinite. Put a limit on the graph (the monitor below uses one day) and alert on "not moving" separately. An infinite value breaks most charts and some alert rules.
- **Scheduled messages.** A queue full of retries planned for later looks like a backlog, but they are not due yet. Watch `ScheduledMessages` separately from `ActiveMessages`.

> **Mini-challenge:** at 01:25, payments has 9,000 messages waiting. 900 arrive a second, and 1,200 a second are processed after Suresh raised the KEDA maximum. What is the time to drain, and should anyone be paged?
>
> <details><summary>Answer</summary>
>
> The net drain is 300 a second, so 9,000 ÷ 300 = 30 seconds. No page: the backlog is shrinking fast. Keep watching the age of the oldest message until it is back inside the payments SLO.
>
> </details>

### Consumer lag: four shapes, four different fixes

Lag is the gap between what has been published and what has been processed. **The level of lag tells you little. Its shape tells you almost everything.** Measure twice, 30 seconds apart, and compare:

| Shape | What you see | Diagnosis | Fix |
|---|---|---|---|
| **Slow** | Consumers are moving, but slower than producers | Not enough consumers, or a slow handler | Scale out (up to the limit), or make the handler faster |
| **Stuck** | The position does not move at all | Poison message, deadlock (two parts waiting on each other), rebalance loop, many expired locks | Find the cause. Scaling does nothing |
| **Skewed** (uneven) | Only some partitions or sessions are behind | One very busy key | Change the key or split it. Scaling does nothing |
| **Dead** | Backlog grows, **zero consumers connected** | Consumers crashed, were cancelled or scaled to zero | Restart. Then find out why nobody noticed |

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

> **Watch out!** **Scale on lag or queue depth, never on CPU.** A worker that waits on a slow payment API uses almost no CPU. Meanwhile, its backlog grows to a million. CPU-based autoscaling fails without any sign, exactly when you need it.

**The everyday example:** supermarket tills.

- **Slow**: every till works but the queues grow, so open more tills.
- **Stuck**: one till's scanner has frozen and nobody moves.
- **Skewed**: a bus group all joined till 3, and the other tills are empty.
- **Dead**: the queues are full and no cashiers have arrived.

Opening more tills only fixes the first one.

> **Boundary check:** the diagram trusts the lag number. On Kafka, lag is measured from **committed** offsets. A consumer that commits every 100 records, or only on rebalance, can look stuck between commits while it works fine. Check the processing speed from the consumer's own metrics before you say "stuck".

**Edge cases and exceptions:**

- **Stuck that looks slow.** In a Service Bus lock-expiry storm (incident A1), messages keep being delivered again. So the position moves, and each one is processed several times. The sign is a rising `DeliveryCount`, not the shape of the backlog.
- **Dead that looks healthy.** RabbitMQ's `consumer_timeout` can cancel a consumer while the pod still shows `Ready` (incident R6). "Are consumers connected?" is the only honest check.

> **Mini-challenge:** here are two readings of the `recs-projector` group, 30 seconds apart. Partition 0 lag is 12 then 12. Partition 1 lag is 40 then 38. Partition 2 lag is 950,000 then 1,010,000. Members connected: 3. Which shape is it, and what do you do first?
>
> <details><summary>Answer</summary>
>
> **Skewed**, and partition 2 is also falling further behind. The others are almost empty. Adding consumers will not help, because only one consumer can read partition 2. Find the very busy key on partition 2 (or a poison record, if its committed offset does not move at all) and split the key.
>
> </details>

### Backpressure: how the system says "slow down"

Backpressure is the system telling producers it cannot keep up, so they slow down and do not make things worse. Each broker does this differently, and the difference matters at 3 AM:

- **Kafka** rarely pushes back. The broker accepts and stores, and **lag just grows**. Producers only feel it when their own local buffer fills (`Local: Queue full` or a send that waits). The danger is quiet: disks fill up.
- **Service Bus** pushes back **per namespace or per queue/topic**. When you go over the tier's capacity, sends are throttled (`ServiceBusy`). When a queue reaches its maximum size, sends are rejected.
- **RabbitMQ** pushes back **very hard**. When a node passes its **memory or disk watermark** (limit line), it **blocks every publisher in the cluster**. One deep queue can stop checkout. The fix is to limit every queue (`x-max-length` + `x-overflow: reject-publish`), so one workload's growth is only that workload's problem.

Follow the dashed line. That's the RabbitMQ fix:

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

**The everyday example:** three ways a road system copes with traffic. Kafka is a car park that accepts cars until the last space is gone. Service Bus is a traffic light on the entry road that holds you for a moment when the motorway is busy.

RabbitMQ at its watermark is a police officer who closes **every** entry road because one junction is blocked.

> **Boundary check:** limiting RabbitMQ queues with `reject-publish` moves the problem to the publisher. It does not remove it. The publisher must use **publisher confirms** (the broker says "saved") and handle a rejection (retry later, or write to an outbox). If not, a rejected message is just lost. Backpressure only works if someone upstream listens.

**Edge cases and exceptions:**

- **Kafka producers that wait.** When the producer's local buffer is full, a send can hold up the calling thread until the producer's blocking timeout. If that thread handles an API request, checkout slows down although the broker is "healthy".
- **Service Bus queue full.** A queue at its maximum size rejects sends with a quota (limit) error. Retrying at once will not help. The consumers must clear messages first. So "pause and alert", not "retry".

> **Mini-challenge:** NorthStar's customs publisher sends to a RabbitMQ queue with `x-max-length` 100,000 and `reject-publish`, without publisher confirms. The customs consumer is down for an hour. What happens to customs messages?
>
> <details><summary>Answer</summary>
>
> When the queue holds 100,000 messages, RabbitMQ rejects new publishes. Without confirms, the publisher never knows, so later messages are lost without any sign. Turn on publisher confirms, treat a nack as "not sent", and keep unsent messages in an outbox until the queue has room.
>
> </details>

### Capacity planning on a napkin

You do not need a spreadsheet to avoid the worst surprises. QuickCart's quick Black Friday sum (illustrative numbers):

- **Peak rate:** 100,000 events/s × about 1 KB = **about 100 MB/s** coming in.
- **Kafka disk at that rate:**
  - 100 MB/s × 86,400 s ≈ **8.6 TB per day**.
  - With 3 replicas (copies) ≈ **26 TB per day** of disk writes.
  - That is why the clickstream keeps **3 days** on the brokers and moves older data to cheap storage (tiered storage or Event Hubs Capture-style archiving). It is also why 14-day retention on a busy topic almost filled broker 4.
- **Partitions:** if one consumer handles about 2,000 events/s, the peak needs at least 50 partitions. With 2× spare, **about 100**. Set this **at the start**, because adding partitions later moves keys and breaks order (incident K10).
- **Service Bus:** you buy Premium capacity in **messaging units**, in **steps** (going from 4 to 8 doubles both capacity and cost. There is no 6). In a load test, measure your own messages per second per unit with **your** message sizes. Do not trust a general number.
- **RabbitMQ:** memory is the limit. Every queue with a backlog holds it in memory (or slowly moves it to disk). Limit every queue.

> **Aha!** Capacity is not one number. It is a **number plus a growth rate**. "Disk is at 60%" is fine. "Disk is at 60% and full in 6 days" is an incident you get to fix in daytime.

**The everyday example:** a wedding cook does not need a spreadsheet to know that 300 guests, three courses and one oven means trouble. Count the guests, the plates per guest and the plates the kitchen can make per hour. The quick sum finds impossible plans. A tasting (a load test) finds the rest.

**Worked example: broker 4 at 03:02, as a quick sum** (illustrative). Six brokers each have a 4 TB data disk. `recommendations.events` normally writes 2 MB/s. Tonight it writes 20 MB/s. With 3 replicas spread over 6 brokers, each broker stores about half of this topic's writes:

- Broker 4's share tonight: about 10 MB/s, or about 36 GB an hour, from this topic alone.
- With 14-day retention, nothing old is deleted yet, so all of these gigabytes stay.
- 12% of 4 TB free is about 480 GB. Add the growth of other topics and you get Nisha's "under ten hours".

With 3-day retention, old files are deleted as fast as new ones arrive, and disk use stays level. Retention is a capacity setting, not only a data setting.

> **Boundary check:** this quick maths is right within a factor of two, not ten percent. It ignores compression, uneven partition placement, file rollover and index files. Use it to find impossible plans and to set alert limits. Then confirm with a load test using real message sizes.

**Edge cases and exceptions:**

- **Plan for one broker down.** With six brokers, losing one moves its partition leaders to the other five. Each gets about 20% more load, at the worst possible time. Peak capacity must survive N−1 (one fewer).
- **Replays count as peaks.** A replay reads at full speed. It may also write a new read model (a copy of data built for reading) at full speed. Put replays into the capacity plan like traffic.

### SLOs for a messaging system

A service level objective (SLO) is a promise written as a number. For messaging, QuickCart makes these kinds of promise:

| SLO | Target | Error budget | Measured as |
|---|---|---|---|
| Order acceptance availability | 99.95% | about 21 min/month | Successful order submissions ÷ attempts |
| Order → payment authorised | p99 < 1 s | 1% over | Full trace from the outbox insert to the payment event |
| Order → "shipped" notification | p99 < 5 min | 1% over | Full trace |
| Analytics freshness | < 5 min | 5% over | Data lake watermark (how far data has arrived) vs event time |
| **Order loss** | **0** | **None** | Orders in the database vs orders fulfilled or cancelled |
| **Duplicate charges** | **0** | **None** | Reconciliation against PayGate |

The two zero-budget SLOs are **business promises**, not engineering targets. Any failure gets an incident review, however short. For example, one customer who paid twice is enough.

**The everyday example:** a train company promises "95% of trains within five minutes of the timetable". The promise tells passengers what to expect. It also tells the company how many late trains it can have before it must stop and fix things. The error budget is the number of late trains allowed.

**Worked example: payments on Black Friday** (illustrative). The SLO is p99 under 1 second. From 00:41 to 01:20, the payments backlog made most orders wait minutes.

So nearly all of those 39 minutes broke the SLO. If the SLO is measured monthly, one bad 39-minute period can use a big part of the month's budget for "1% over". That is the sign to fix the KEDA maximum **before** the next sale, not after.

> **Boundary check:** an SLO measured from traces depends on trace **sampling** (keeping only some). If you keep 5% of traces, and slow requests are the most likely to time out before their trace is sent, your p99 looks better than the truth. Measure delay SLOs from metrics recorded on every message. Use traces to explain them.

**Edge cases and exceptions:**

- **Zero-budget SLOs measured late.** "Order loss: 0" is checked by reconciliation. If it runs once a night, a loss can stay hidden for a day. Run it more often on peak days.
- **Event time or processing time.** Analytics freshness uses event time (when it happened). A replay of old events makes freshness look terrible although nothing is wrong. Leave replays out, or mark them.

### Page or ticket?

Waking someone up is costly. Do it only when a person must act **now**. P1 is the most urgent level, then P2, then P3.

| Alert | Condition | Response |
|---|---|---|
| Order loss detected | Orders without a matching event > 0 | **P1, page** |
| Duplicate charge detected | Reconciliation mismatch > 0 | **P1, page** |
| "Everything stopped" | Kafka offline partitions, RabbitMQ blocked publishers, Service Bus server errors | **P1, page** |
| Delay on the critical path | p99 > 1 s for 5 min | P2, page |
| Lag not going down | Time to drain > 15 min | P2, page |
| No consumers | Consumers = 0 with backlog > 0 | P2, page |
| DLQ depth | > 0 for 15 min | P3, ticket with a named owner, same day |
| Throttling | > 0 for 5 min | P3, ticket (page if it continues) |
| Early warning signs | Disk full in < 7 days, Service Bus CPU > 70%, RabbitMQ memory > 70% of watermark | P3, ticket today |

**The everyday example:** a hospital's emergency call and its morning round. A heart attack gets everyone running now. A patient whose blood pressure is slowly changing is checked on the morning round. If you call the emergency team for the second case, you tire out the team.

> **Boundary check:** "early warning, P3 ticket" assumes you have lots of time left. At 03:02, broker 4 would be full in **under ten hours**. That is a page, not a ticket. Give early-warning alerts two limits: a ticket at 7 days, a page at 24 hours.

**Edge cases and exceptions:**

- **Pages nobody can act on.** An alert for a fault on Azure's side (`ServerErrors`) with no failover option only wakes someone to watch. Send it to a ticket and subscribe to Service Health, unless your runbook has a real action.
- **Alert floods.** One broker failure can fire lag, DLQ, throttling and consumer alerts together. Group related alerts, so the on-call person gets one page with context, not forty.

> **Mini-challenge:** give a level to each:
> (a) a DLQ on the analytics subscription has 3 messages;
> (b) payments time to drain is 25 minutes, for 10 minutes;
> (c) RabbitMQ memory is at 72% of watermark;
> (d) Kafka offline partitions = 2.
>
> <details><summary>Answer</summary>
>
> (a) P3 ticket to the analytics team, same day. (b) P2 page: customers are waiting for payment confirmation. (c) P3 ticket today, page if it keeps rising. (d) P1 page: data is not available right now.
>
> </details>

### Working out how long a backlog takes to clear

**In plain English:** after an outage, new messages keep arriving while you work through the old ones. So the backlog shrinks only by your **spare** speed, not your full speed.

**The everyday example:** you bail water from a boat that still leaks. Only the water you remove beyond the leak lowers the level.

Use this sum:

```text
time to clear = backlog / (processing rate - arrival rate)
```

This example uses numbers for illustration. A service receives 100 messages a second and can process 110. It was down for 10 minutes.

| Item | Value |
|---|---|
| Backlog | 100 × 600 = 60,000 |
| Spare speed | 110 - 100 = 10 a second |
| Time to clear | 6,000 seconds, or 100 minutes |

With a capacity of 200, the same backlog clears in 10 minutes.

So plan spare capacity from the recovery time the business needs:

1. Ask how late a message may be.
2. Take the longest outage you plan for.
3. Work out the rate needed to catch up in time.
4. Check that every step can reach that rate, including the database behind your consumers.

**When you can't add speed:** drop or summarise messages that are now useless, such as old location updates. Do the urgent ones first. Tell users how long the delay will be.

**The mistake people make:** they size for the normal peak with a little extra, and learn during an outage that recovery takes hours.

### Set the alarm on waiting time, not on the number

"Alert at 10,000 messages" is easy to write, but it says little. Ten thousand messages can be ten seconds of work or three hours.

**The everyday example:** twenty people wait at a supermarket till, and twenty wait at a passport office. The number is the same, and the evening is not.

This table uses numbers for illustration.

| Queue | Messages | Finished each second | Waiting time |
|---|---|---|---|
| Clicks | 10,000 | 2,000 | 5 seconds |
| Payments | 10,000 | 50 | more than 3 minutes |
| Medical letters | 3 | 0, the worker has stopped | no end |

The last line is the dangerous one. Three messages never reach a limit of 10,000, and still nobody gets a letter.

So measure the **age of the oldest message**: how long has the first one been waiting? Compare it with your promise.

1. Ask what the user was promised, for example "confirmed within two minutes".
2. Warn at half of that, and wake somebody at three quarters.
3. Set it for each queue on its own.
4. If your broker shows only the number, divide it by the messages finished each second. Watch for a zero there.
5. Use the same measure for scaling. "Add workers when the wait is longer than 30 seconds" still fits when the speed changes.

One message that fails again and again can also be the oldest. Then the age rises while the rest is fine, so look at the [dead-letter queue](#messaging-failures) as well.

Keep the number too, on the second line of the dashboard. It tells you about space and cost.

**The mistake:** the alarm rings each Black Friday, when the queue is long and fast. People switch it off, and then it's silent on the day when the worker stops.

### Replaying old events without starving live work

**In plain English:** a replay reads or resends old messages. It uses the same brokers, network, database and cache as live traffic. Without a limit, the old work can push out the new.

**The everyday example:** a delivery firm re-sends last week's parcels in the morning rush. Today's parcels wait behind them.

Plan a replay like a booked job:

1. **Find the shared parts** that both will use, and their spare capacity.
2. **Set a top speed** for the replay, below that spare amount. Where you can, use a separate consumer group or queue, and a throttle.
3. **Put live work first.** Give it its own workers and connection pool.
4. **Book the time.** Allow only as many replays at once as you can carry, and name an owner for each.
5. **Watch live delay and errors,** and pause the replay when they cross a line.
6. **Make handlers idempotent** (safe to run twice), and switch off side effects such as emails.

For example, with numbers for illustration, a database can take 1,000 writes a second and live traffic uses 700. Give the replay 200, not all 300. At that rate, 1.4 million old messages take about two hours.

**When a full-speed replay is fine:** when it writes to a separate copy that shares nothing with live work.

**The mistake people make:** they start the replay during an incident, at full speed, to finish sooner. They turn one problem into two.

### Disaster recovery: know what actually gets copied

The most dangerous sentence in operations is "we have DR" (disaster recovery). The right question is **"what exactly does our DR copy, and what does it lose?"**

| Option | What it replicates | What you lose on failover | Notes |
|---|---|---|---|
| **Service Bus Geo-Disaster Recovery** | **Metadata only**: queues, topics, rules, settings | **Every waiting message** in the old primary | The alias keeps the connection string. You start failover by hand. No automatic return; you pair again afterwards |
| **Service Bus Geo-Replication** (Premium) | **Metadata and message data** | Depends on the replication mode: messages not yet copied at the moment of a forced switch | One primary and one secondary. Check the docs for current modes and partitioned-namespace support |
| **Kafka MirrorMaker 2** (copying tool) | Topics, data, consumer offsets (converted) | Records not yet copied (the replication lag). Consumers continue from **about** the right place | Offsets differ between clusters, so plan for duplicates |
| **Confluent Cluster Linking** | Copy topics with offsets kept | Records not yet copied | A paid feature of Confluent Platform/Cloud |
| **Event Hubs Geo-DR** | Metadata only | Events still waiting | Check for newer data-copy options for your tier |
| **RabbitMQ federation / shovel** | Messages moved or copied between **separate** clusters | Whatever was not yet moved | **Never** stretch one cluster across regions |

Then comes the bigger design choice:

| | **Active-passive** | **Active-active** |
|---|---|---|
| How | One region serves. The other waits | Both regions serve real traffic |
| Good points | Simpler. No conflicts | Lower delay. No unused capacity. Failover happens all the time, so it really works |
| Bad points | Spare capacity is unused. Failover is rarely tested, so it rarely works | **Solving conflicts becomes your job** |
| RPO | Replication lag at the moment of failure | Same, per region |
| QuickCart uses it for | (Before tonight) payments | (After tonight) everything critical: separate namespaces and clusters per region, each user's orders owned by their home region, outbox for recovery |

> **Why a second region, and not only more zones?** Zones come first: they're close together, so no data is lost, and it's mostly a setting. But tonight the network of the whole region has trouble, and zones don't help against that. A second region does, and its copy is always a bit late. **I'd change when** an hour without payments costs less than running the second region for a year. [Duel in detail](#why-recovery/h-more-zones-or-a-second-region)

> **Aha!** **With asynchronous replication (copying a little later), the RPO is never zero.** Say it out loud in design reviews. Zero RPO across regions needs synchronous replication (wait for the copy) and the delay it brings. That is usually too slow to accept. What saves you is an **outbox** in the main database and **idempotent consumers** after it.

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
  OB->>P2: Anjali re-publishes the unprocessed rows
  P2->>CO: Delivered, including a few already processed
  Note over CO: Idempotency skips those, every order charged once
```

**The everyday example:** Geo-DR is a photocopy of the labels on your office filing cabinets, kept in another building. If the office floods, the other building has drawers with perfect labels and nothing inside. Geo-Replication copies the papers too, a little behind the originals.

> **Boundary check:** even data copying has an RPO when it is asynchronous. Whatever was not copied at the moment of a forced switch is lost. Synchronous modes, where they exist, avoid this loss but make every send slower (check the current Geo-Replication docs for the modes on your tier). Decide for each workload what you can afford. For example, a lost page click is a small gap in a chart. A lost payment command is a customer.

**Edge cases and exceptions:**

- **Clients that remember DNS** (the address lookup). The Geo-DR alias moves through DNS. Long-open connections and saved lookups keep talking to the old region until they reconnect. Test how long your clients take, not just the failover command.
- **Switching back.** Geo-DR does not switch back by itself. After a failover, you break the pairing and pair again in the other direction. Plan when, and practise it, or the next failover goes the wrong way.
- **Both regions changing data.** If both regions can change the same order, they can apply different updates. QuickCart avoids this by giving each customer's orders a home region.

> **Mini-challenge:** after the night, someone says, "Use Geo-Replication, so we can delete the outbox." Should QuickCart do that?
>
> <details><summary>Answer</summary>
>
> No. Geo-Replication reduces the loss on failover. It does not remove it when copying is asynchronous, and it does not cover the gap between the database commit and the send. The outbox is the source of truth for both. Keep it, and add Geo-Replication on top.
>
> </details>

### Blameless postmortems

After every incident, QuickCart writes a postmortem (review). "Blameless" does not mean nobody is responsible. It means the question is **"what in our system made this mistake easy?"**, not "who did it wrong?". People who fear blame hide details, and hidden details make incidents happen again.

**The everyday example:** pilots report their own near-misses. The report leads to a better checklist, not a punishment meeting. Flying is safer because pilots talk.

**Worked example: the 12,000 shipments, written two ways:**

| Blaming version | Blameless version |
|---|---|
| "The engineer who created `shipping-label-requests` forgot to add the DLQ alert." | "People created DLQ alerts by hand, for each subscription, after it existed. Nothing connected creating a subscription to creating its alert." |
| Action: "Remind engineers to add alerts." | Action: "Alerts in Bicep with the `*` entity dimension, created by the same module as the namespace." |

The first version gives you one careful engineer. The second gives you a system where the mistake cannot happen.

> **Boundary check:** blameless does not mean no actions. Every postmortem ends with actions that have an owner and a date. "Be more careful" is not one of them. For example, "DLQ alerts in Bicep, Suresh, by Friday" is. Blameless also does not cover harm done on purpose, which is a different process with different people.

## How Service Bus, Kafka and RabbitMQ handle it

Each broker hides something else. Find out what yours hides before the night when you need it.

### What you can see, and what you can't

| | **Azure Service Bus** | **Kafka (self-managed)** | **RabbitMQ** |
|---|---|---|---|
| Can you look inside the broker? | **No.** Only Azure Monitor metrics and the diagnostic logs you turned on **earlier** | Yes: JMX (Java monitoring) metrics, logs, command-line tools | Yes: Prometheus plugin, `rabbitmqctl`, management UI |
| The "everything stopped" signal | `ServerErrors`, `ThrottledRequests` | Offline partitions > 0; active controller count ≠ 1 | Blocked connections > 0 |
| How you measure lag | `ActiveMessages` + **age of the oldest message** (measured by your client) | Committed offset vs log-end offset **per partition**, and how fast it changes | `messages_ready`, `messages_unacked`, `consumer_utilisation` |
| DLQ signal | `DeadletteredMessages` per queue/subscription | The message rate of your own DLQ topic | Messages in your parked or dead-letter queues |
| Backpressure | Throttling and size limits | Producer buffer fills; lag grows | **Every publisher blocked** at the watermark |
| How you add capacity | Messaging units (in steps) | Brokers, partitions | Nodes, queues |
| Restart the broker? | Not possible. Scale or fail over | Restart one by one | Restart one node at a time |
| Replay processed messages? | **No.** Completed means deleted | Yes, within retention | No (except streams) |
| Details per consumer? | No. **Measure in the client** | Yes, per group, per partition | Yes, per consumer and channel |

**Event Hubs** is between Service Bus and Kafka. It is managed (no disks to fill, no brokers to restart), with metrics through Azure Monitor (`IncomingMessages`, `OutgoingMessages`, `ThrottledRequests`, capture metrics). But **consumer lag is not a built-in metric per consumer group**.

You calculate it in your client from the last sequence number added and your position (shown below).

**Worked example: "the consumer is stuck", checked on each broker:**

| Step | Service Bus | Kafka | RabbitMQ |
|---|---|---|---|
| Is anyone connected? | Only client metrics: active handlers per pod | `kafka-consumer-groups --describe`: members | Management UI: consumers on the queue |
| Is the position moving? | `ActiveMessages` and oldest-message age over 5 minutes | Committed offset per partition, twice, 30 s apart | `messages_ready` and ack rate |
| What is at the front? | `PeekMessagesAsync`: look without locking, no delivery count | Console consumer at the exact offset, in a new group | "Get messages" with requeue (it does count as a delivery) |

"So I just ask the broker," Anjali says.

"With Kafka, you can, even in the middle of the incident," Nisha says. "RabbitMQ answers, too."

"On Service Bus, every step needs measuring code that you added earlier," you say. "And payments run on Service Bus."

> **Mini-challenge:** at 02:13 you need to know why 12,000 messages were dead-lettered. Diagnostic logs were never turned on for that namespace. What can you still find out, and what is lost for ever?
>
> <details><summary>Answer</summary>
>
> A lot is still on the messages. Peek (look without removing) the DLQ and read each message's `DeadLetterReason`, `DeadLetterErrorDescription`, enqueued time and delivery count. The platform metrics show when `DeadletteredMessages` started to rise. What is lost is the history of operations: who sent or received what, and when, before logging was on.
>
> </details>

> **Boundary check:** "you can't look inside Service Bus" is about the **data plane** (the messages moving). You can always read counts and sizes of queues and topics through the management API. What you cannot get afterwards are logs you never turned on.

### The metrics that matter

"Twenty-eight rows," Meera says. "Who looks at all of them at 3 AM?"

"Nobody," Suresh says. "The alerts look at them. I look at three: time to drain, failed orders, and new dead letters."

**Azure Service Bus**

| Metric | Meaning | Alert when |
|---|---|---|
| `ActiveMessages` | Backlog per queue/subscription | More than about 10 minutes of normal traffic, **and** not falling |
| `DeadletteredMessages` | Poison or expired messages | **> 0** |
| `ScheduledMessages` | Messages planned for later | Unexpected growth |
| `ThrottledRequests` | Over capacity | > 0 for 5 min |
| `ServerErrors` | Fault on Azure's side | > 0 for 5 min (check Service Health) |
| `UserErrors` | Your bug: login, missing queue, bad filter | A rise that continues |
| `NamespaceCpuUsage` / `NamespaceMemoryUsage` (Premium) | Spare room | > 70% / > 75%: an **early warning**, scale before throttling |
| `ActiveConnections` | Connected clients | Sudden drop |
| `Size` | A queue or topic close to its maximum | > 80% |
| Client side: handler time, `DeliveryCount`, settle results, lock renewals, active sessions | What the broker will not tell you | More high delivery counts = locks are expiring |

**Kafka**

| Metric | Meaning | Alert when |
|---|---|---|
| Under-replicated partitions (copies are behind) | **The** main health signal | > 0 for 5 min (restarting brokers one by one causes short blips) |
| Offline partitions | Data not available | > 0 for 1 min: **page now** |
| Active controller count | The broker that manages the cluster | ≠ 1 |
| ISR shrinks (fewer copies in sync) | Data safety going down | Any rate that continues |
| Request handler idle % | How busy the broker is | < 20% |
| Consumer lag **per partition** | Who is behind | Time to drain > 15 min |
| Lag skew ratio (max ÷ average) | One very busy partition | > 5 |
| Rebalance rate | Rebalance loop | > 1 per minute |
| Disk days remaining | Capacity | < 7 days |

**RabbitMQ**

| Metric | Meaning | Alert when |
|---|---|---|
| `connections_blocked` | Publishers stopped in the whole cluster | > 0 for 1 min: **page** |
| Memory % of watermark | How close you are to the block | > 70% |
| Disk free vs limit | Block caused by disk | Getting close to the limit |
| `messages_ready` growth | Backlog not going down | Growing for 15 min |
| `consumer_utilisation` | \~1.0 full, \~0.3 waiting for work (prefetch too low), \~0 stuck | < 0.4 with a backlog |
| Consumers per queue | Nobody listening | 0 with messages ready |
| `messages_unacked` high and flat | Consumers holding messages without settling | Flat for 15 min |
| Partitions (network split) | Two halves that each think they are in charge (split brain) | > 0 |
| File descriptors (open files) | A problem that builds up quietly | > 80% |

> **Boundary check:** these limits are starting points, not laws. A namespace whose CPU is normally at 65% needs a different line from one that is at 10%. Review the limits after each peak, using the alerts that fired late or never fired.

**Edge cases and exceptions:**

- **Under-replicated partitions during maintenance.** Every one-by-one restart causes a burst. Turn off or delay that alert during planned work, or the on-call person learns to ignore it.
- **`UserErrors` that are normal.** Some client events, such as a lock lost during a planned shutdown, may count as user errors. Alert on a rise that continues above the normal level, not on any value above zero.

### Example queries

**Kafka (PromQL)**, the Prometheus query language, using kafka-exporter and JMX exporter metrics:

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

**RabbitMQ (PromQL)**, using the built-in `rabbitmq_prometheus` plugin. Never collect from the management API at large scale (that is incident R10):

```promql
sum(rabbitmq_connections_blocked)                                                   # everything stopped
100 * rabbitmq_process_resident_memory_bytes / rabbitmq_resident_memory_limit_bytes  # distance to the block
avg by (queue) (rabbitmq_queue_consumer_utilisation)                                # saturated vs starved
rabbitmq_queue_consumers == 0 and rabbitmq_queue_messages_ready > 0                  # nobody listening
deriv(rabbitmq_queue_messages_ready[10m])                                           # growing = not catching up
```

**Service Bus (KQL)**, the Azure log query language. It needs diagnostic settings (metrics to Log Analytics) and Application Insights turned on **before** the incident. Service Bus's own logs record management actions, not each dead-lettered message.

So the dead-letter **count** comes from metrics. The **reasons** come from your own code: a small DLQ inspector peeks at each dead letter and logs its `DeadLetterReason` as a custom event.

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

**Full delay, start to end (Application Insights)**, from the custom metric your consumers send:

```kusto
customMetrics
| where name == "messaging.end_to_end.latency"
| extend flow = tostring(customDimensions["flow"])
| summarize p50 = percentile(value, 50), p99 = percentile(value, 99) by bin(timestamp, 5m), flow
| render timechart
```

**Edge cases and exceptions:**

- **The disk query after a retention cut.** `deriv` (rate of change) over six hours sees use falling after Nisha's 03:40 fix. It reports months of space left, then swings back as traffic grows. Alert on it with a `for` duration (must be true for some time), and compare with the raw graph.
- **Empty results that mean "not turned on".** A KQL query that returns nothing may mean "no problem" or "diagnostic settings were never turned on". Keep one query that always returns rows (for example a count of any operational log) to prove the data is arriving.

## The Azure and C# implementation

You add telemetry, monitors, alerts, a dashboard, runbooks and drills.

> [!CAUTION]
> Geo-DR does not keep the messages that are waiting. Know this before you need it.

### Azure architecture at a glance

Start at the four sources, and look for the arrow that ends at a person. Every box with an icon is a real Azure service, shown with Microsoft's official architecture icon. Click **Enlarge** to see it full screen.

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

All code is **the general shape only. Check names against the package versions you install.** Packages: `Azure.Monitor.OpenTelemetry.AspNetCore`, `OpenTelemetry.Extensions.Hosting`, `Azure.Messaging.ServiceBus`, `Azure.Messaging.EventHubs.Processor`, `Azure.Identity`, `Confluent.Kafka`.

### 1. Turn on diagnostics before you need them

**The steps in plain English:**

1. Send the metrics and logs of every messaging resource to one Log Analytics workspace (log store).
2. Do it in your infrastructure code, so new namespaces and hubs get it automatically.
3. Do it **now**. Diagnostic logs do not go back in time. You cannot turn them on during an incident and read the last hour.

> **Boundary check:** logs cost money to collect and keep. Runtime audit logs on a busy namespace can be large. Check current prices. Decide which log types go to the costly fast-search level and which to cheaper long-term storage. "Everything, for ever" is a cost, not a plan.

```bash
az monitor diagnostic-settings create --name messaging-diagnostics \
  --resource "$SB_NAMESPACE_ID" --workspace "$LOG_ANALYTICS_ID" \
  --logs '[{"category":"OperationalLogs","enabled":true},
           {"category":"RuntimeAuditLogs","enabled":true},
           {"category":"ApplicationMetricsLogs","enabled":true}]' \
  --metrics '[{"category":"AllMetrics","enabled":true}]'
```

### 2. Client-side telemetry with OpenTelemetry

Service Bus shows you nothing inside the broker, so **your client code is your best view**. A message crosses several processes, so the trace must carry `traceparent` with it ([Chapter 2](#messaging-delivery) explains correlation ids).

**The steps in plain English:**

1. Turn on the Azure SDK's tracing. Send traces and metrics to Application Insights with the Azure Monitor OpenTelemetry distro (ready-made package).
2. For Kafka (the .NET client has no built-in tracing), start a **consumer span** (one timed step in a trace) yourself. Use the `traceparent` header as its parent.
3. Record four metrics on every message: **handler time**, **delivery count**, **settle result**, **full delay** (now minus event time).
4. Label them with the queue or topic and the consumer group, never with customer data.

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

> **Watch out!** Compare **handler time** with the **lock duration** (Service Bus) or **`max.poll.interval.ms`** (Kafka). When the p99 handler time gets close to either, you are days away from a lock-expiry storm (incident A1) or a rebalance loop (incident K1).

**Edge cases and exceptions:**

- **Full delay during a replay.** A replayed record's timestamp is days old, so the delay graph suddenly shows days. Mark replays and leave them out, or the payments SLO breaks for no reason.
- **Clock differences.** Kafka's record timestamp usually comes from the producer's clock. A producer a few seconds fast gives negative delays. Treat those as zero, and alert on machines with a large clock difference.

### 3. A Service Bus backlog monitor with age of oldest message

Azure Monitor already gives `ActiveMessages` and `DeadletteredMessages` per queue or subscription. It does not give **how old the oldest waiting message is**. That is the best single measure of "are customers waiting?". A small background service adds it.

**The steps in plain English:**

1. Every 60 seconds, for each subscription QuickCart cares about, read the runtime counts: active, dead-lettered and scheduled.
2. **Peek** at the first message (read without locking, and without counting as a delivery) and calculate its age.
3. Compare the active count with the last reading to estimate the drain rate and **time to drain**.
4. Publish all of it as metrics, labelled with the queue or subscription **and the team that owns it**.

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

> **Aha!** See the `owner` label. QuickCart's rule since Black Friday: **every DLQ has a named owning team**. The alert goes to that team's queue. It does not go to a shared inbox where everyone thinks someone else reads it.

> **Boundary check:** the monitor reads once a minute and peeks one message. So it is a gauge, not a full audit. On some queues, peek may also show deferred (set aside) messages (check the docs). An old deferred message can then make "oldest age" look worse than the real queue. If your consumers use deferral, leave deferred messages out.

### 4. Kafka lag and time to drain, as a health check

**The steps in plain English:**

1. Ask the cluster for the group's **committed offsets** (saved read positions) per partition.
2. Ask for each partition's **high watermark** (the end of the log).
3. Lag per partition = high watermark − committed offset. Keep the total and the **max** lag (the max catches skew).
4. Keep the last reading. Drain rate = how far the committed offsets moved per second.
5. Report **Degraded** (working, but badly) when time to drain is over 15 minutes, and **Unhealthy** when the group does not move at all.
6. Show it on a **readiness or diagnostics** endpoint, **never liveness** (the check that restarts a pod). If Kubernetes restarts a busy consumer because lag is high, it causes a rebalance, which raises lag more (incident K7).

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

**Event Hubs** makes this easier inside the processor. Turn on `TrackLastEnqueuedEventProperties` and compare each event's sequence number with the partition's last added one:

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

Alerts typed into the portal get forgotten. That is exactly how 12,000 shipments sat in a DLQ. QuickCart's rule: **an alert exists only if it is in Bicep**. The alert module is part of the same module that creates the namespace. So a new namespace cannot exist without its alerts.

**The steps in plain English:**

1. One action group (the list of who gets the alert) per owning team.
2. A metric alert on `DeadletteredMessages > 0`, split by **every** queue and subscription (the `*` dimension). A subscription added next month is covered automatically.
3. Alerts on `ThrottledRequests`, `ServerErrors` and the early warning sign `NamespaceCpuUsage`.
4. Every alert's description has a **runbook link**.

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

For "backlog not going down", a fixed limit on `ActiveMessages` is too rough, because Black Friday is *supposed* to have a big backlog. QuickCart alerts on the custom metrics from section 3 instead: **`servicebus.time_to_drain_seconds > 900` for 10 minutes**, and **`servicebus.oldest_age_seconds` above the flow's SLO**.

> **Boundary check:** the `*` dimension makes an alert cover future queues and topics. But a metric alert can only watch a limited number of dimension combinations (check the current limit). A namespace with thousands of them may need several alert rules, or an alert based on logs.

> **Mini-challenge:** the DLQ alert has `windowSize: 'PT15M'` with `timeAggregation: 'Maximum'`. A replay job empties a DLQ to zero. Then one new message is dead-lettered and replayed within four minutes. Does the alert fire?
>
> <details><summary>Answer</summary>
>
> Yes, as long as a metric reading during those four minutes showed a value above zero. The maximum over the 15-minute window is then at least 1. That is correct behaviour. Even a short dead-lettering means something failed, and the owning team should know why.
>
> </details>

For Kafka and RabbitMQ, the same rules live in Prometheus alert files (or Azure Monitor managed Prometheus rule groups), also in source control:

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

One dashboard, four rows. Anyone who walks past should know in five seconds if QuickCart is healthy.

| Row | Panels |
|---|---|
| **1 · Business** (the only row most people need) | Orders per minute against the same time last week · end-to-end p50/p99 (order → payment authorised) · failed orders per minute · **DLQ depth across every broker** (one number, red if > 0) |
| **2 · Are we keeping up?** | Time to drain per consumer group and subscription · age of oldest message · lag heatmap (coloured grid) by partition (skew is seen at once) · consumers connected per queue/group |
| **3 · Is the infrastructure healthy?** | Kafka under-replicated and offline partitions · RabbitMQ blocked connections and memory % of watermark · Service Bus CPU % and throttling · disk days left |
| **4 · What will this cost?** | Service Bus operations per day · messaging units in use · Kafka storage growth · data sent between regions |

And the **three numbers** for an incident commander:

1. **Time to drain**: "12 minutes", not "400,000 messages".
2. **Failed orders per minute**: is the business really affected?
3. **Change in DLQ depth**: are we losing data, or only delaying it?

### 7. The 3 AM playbook

Every page links here. Each entry is a short decision tree, written while people were calm.

**Triage (first sorting) in the first 90 seconds, before you form a theory:**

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

**Lag climbing** (Kafka, Event Hubs, Service Bus, RabbitMQ): use the lag diagram from earlier. Then:

1. **Dead** (no consumers): restart. Check for cancelled consumers (RabbitMQ `consumer_timeout`, incident R6), crash loops, and KEDA stuck at zero.
2. **Stuck**:
   - Kafka → search the consumer logs for `Revoked`/`Assigned` every few seconds. This is a rebalance loop (incident K1). Raise `max.poll.interval.ms` or lower `max.poll.records`. **Raising `session.timeout.ms` does nothing**.
   - Service Bus → is `DeliveryCount` rising? That means lock expiry (incident A1). Lower prefetch and concurrency, and check lock renewal.
   - Any broker → read the exact message at the stuck position **without** consuming it (`kafka-console-consumer --partition --offset`, Service Bus `PeekMessagesAsync`).
3. **Skewed**: find the very busy key and split that key. Scaling out will not help.
4. **Slow**: scale out, but check the **upper limit** first: Kafka partitions, active Service Bus sessions (incident A3), rate limits of services you call (tonight's PayGate connections).
5. **Emergency only**: if the backlog is really worthless (expired special offers), skip it. In Kafka, use `--reset-offsets --to-latest` with consumers stopped. Service Bus has no reset, so you empty or recreate the queue or topic. **This loses data on purpose, so a named person must decide it.**

**DLQ growing:**

1. **Do not fix anything yet.** Group dead letters by reason (the KQL above). A thousand dead letters is usually one bug.
2. Read a few messages with peek. Is it a **poison message** (bad data), a **change in another service** (like the carrier's field), a **filter error** (incident A9), or **expiry** (TTL)?
3. Fix the cause and deploy.
4. **Replay** from the DLQ and keep the business key of each message, so idempotent consumers ignore anything already done ([Chapter 8](#messaging-failures)). Is duplicate detection on? Then each copy needs a new `MessageId`.
5. Check that the DLQ is back to **zero**, and that its alert exists in code.

**Publishers blocked (RabbitMQ):**

1. Confirm: `rabbitmqctl list_connections name state | grep blocked`.
2. Find the queue that causes it: `rabbitmqctl list_queues name messages memory | sort -k3 -rn | head`.
3. **Empty it**: add consumers to that queue. This is the real fix.
4. Buy some room: raise `vm_memory_high_watermark` for a short time. Set a reminder to put it back. If it stays raised, the next block becomes an out-of-memory crash.
5. Last choice: purge (delete everything in) a **non-critical** queue. This destroys data.
6. Afterwards: put `x-max-length` + `x-overflow: reject-publish` on every queue, and ask why that queue was so deep.

**Rebalance loop (Kafka):** speed goes up and down like saw teeth, and logs are full of `Revoked`/`Assigned`. Raise `max.poll.interval.ms` above the realistic worst case, or lower `max.poll.records`. Move really long work off the consumer thread. Later, use cooperative-sticky assignment and static membership, so restarts do not rebalance at all.

**Throttling (Service Bus):**

1. Which namespace and queue or topic? (KQL above.)
2. Is CPU high? Add messaging units. It takes about a minute with no downtime. But it comes in steps, so it doubles the cost.
3. Is one noisy workload the cause (a clickstream on a command namespace is the classic case, incident A4)? Later, move it to Event Hubs or its own namespace.
4. Make sure clients back off (wait) on `ServiceBusy` and do not retry at once.

**Disk filling (Kafka):**

1. Look at days until full, not percent. How long do you really have?
2. Which topic grew? Check retention settings and recent changes (tonight: 14-day retention "just for the replay").
3. Reduce retention on the largest **non-critical** topic for a while. The log cleaner deletes old files.
4. Make the disk bigger if needed.
5. **Never delete `.log` files by hand.** The broker keeps them open and tracks them, so you will damage the partition.
6. Long term: tiered storage, a capacity review every three months using real growth rates, and the days-until-full alert.

> **Mini-challenge:** run 03:02 through this playbook. Which step would Nisha reach first? What is the one thing the playbook adds to what she did from memory?
>
> <details><summary>Answer</summary>
>
> Step 2, "which topic grew?", leads straight to the 14-day retention on `recommendations.events`, and step 3 is her fix. The playbook adds step 1: days until full, not percent. "88%" sounds like there are hours to work. "Under ten hours" tells you it is a page. The playbook also lets someone who is not Nisha do the fix.
>
> </details>

### 8. The major-outage runbook: outbox-only mode

QuickCart's most valuable runbook step came from the case study that its design was based on. When the streaming cluster (or a namespace) is down:

**T+0 (2 min) · confirm and declare.** (T+0 means minute zero of the incident.) You need a commander, a communications lead and two engineers. Start the timeline document **now**. Building it again later is always worse.

**T+2 (5 min) · stop the damage.** Orders are not lost. They are in the outbox. A broker that is down stops messages **moving on**, not orders **coming in**. If checkout fails because it waits for the broker, that is a bug. Switch publishing to outbox-only.

```bash
kubectl -n orders set env deploy/order-api PUBLISH_MODE=outbox-only
```

Orders now wait safely in the outbox and are sent when the broker returns. **This one step turns an outage into a delay.**

> **Boundary check:** outbox-only mode needs a healthy **database**. If the order database itself is down, the outbox cannot help, and you need a different runbook. The outbox also builds up a backlog that the relay must later publish at full speed. So the recovery step must expect that spike.

**T+7 · recover or fail over.**

| Option | Time to recover | Data loss | When |
|---|---|---|---|
| A. Restore the brokers | 10–30 min | None | The brokers can be saved (a full disk is the usual cause) |
| B. Send the region's traffic to the other region | about 5 min | None; extra delay | Brokers cannot be saved and the other region has capacity |
| C. Unclean leader election (Kafka lets a copy that is behind take over) | about 2 min | **Yes** | Last choice, approved by a **named business decision-maker**, never by an engineer alone |

**Try A, prepare B at the same time, and do not think about C until A has clearly failed.** After C, check against the outbox at once. It is the trusted record, and that is why it exists.

**T+30 · recovery.** Do these in order:

1. Partitions are back online and under-replicated count is zero.
2. Set `PUBLISH_MODE=normal`.
3. **Watch the outbox empty. Expect a big lag spike and stay calm.**
4. Check that nobody was charged twice (check, do not guess).
5. Bring traffic back step by step: 10%, 50%, 100%.

"In step 3, the lag jumps, and somebody wants to restart everything," Nisha says.

"Then I say: let it run," Suresh answers. "The orders are coming out of the outbox. That's the repair, not the next outage."

**T+24h · blameless review** (template below).

The whole runbook as one diagram:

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

A failover that was never tested is not a DR plan. It is only a hope. QuickCart now runs a drill (practice) **every three months**, in working hours, with the people who would be on call:

1. Announce the drill. Choose a quiet time.
2. Just before failover, count the waiting messages on the primary. **That number is your real RPO for Geo-DR.**
3. Fail over (Service Bus Geo-DR: `az servicebus georecovery-alias fail-over`; Geo-Replication: make the secondary the primary; Kafka: point clients to the copy cluster).
4. Measure: time until sends work, time until consumers are processing, and messages lost or duplicated (check against the outbox).
5. Switch back and **pair again** (Geo-DR does not switch back by itself).
6. Write down what surprised you. There is always something.

> **Boundary check:** a drill at a quiet time measures a quiet failover. It proves the steps work. It does not prove the RPO at peak, when many more messages are on the way. Scale the drill's number up by peak traffic before you write it into the DR document.

Copy health between regions is watched **as a result**: "Is data arriving in the other region within N seconds?" A heartbeat (a fake test message) is published every minute and timed at the other side. A MirrorMaker connector can show `RUNNING` and copy nothing for eleven days (incident K8). A heartbeat cannot hide this.

Here is the heartbeat check in time order:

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

- **Entra ID everywhere.** Use managed identities with only the rights they need. Use `Azure Service Bus Data Sender` for producers and `Data Receiver` for consumers. Use `Data Owner` only for the monitoring and setup identities. **Turn off local (SAS key, shared password) login** on namespaces where nothing needs it.
- **Change (rotate) the secrets you cannot remove.** Kafka SASL passwords and TLS certificates expire. A certificate change is exactly what silently broke replication in incident K8. So end every change by asking "is data still arriving?".
- **Private endpoints** (private network addresses) for namespaces and the Kafka cluster. No public network access in production.
- **RuntimeAuditLogs** (Service Bus) answer "who sent, received or deleted this?" afterwards. Turn them on in advance, like everything else.

### 11. Cost operations

Messaging bills surprise people in two ways. QuickCart met both in year 2:

- **Count operations, not messages** (incident A4). On Service Bus Standard, one event published to a topic with six subscriptions is **1 send + 6 deliveries + 6 completions = 13 operations**. A team that planned for "8,000 messages a second" was really paying for about 104,000 operations a second. The clickstream moved to Event Hubs, which charges by volume, not by operation.
- **Empty receives cost money too** (incident A5). A hand-written receive loop with a 1-second timeout on a quiet queue made millions of paid operations a month and did nothing. Use `ServiceBusProcessor` and the default long-polling (each request waits a while for a message).
- **Steps:** Premium messaging units and Event Hubs capacity units double the cost when you scale up. Scale **back down** after peaks. QuickCart puts the scale-down in the same change ticket as the Black Friday scale-up.
- **Storage and data transfer:** Kafka retention adds up over time. Copying data between regions is charged, and people often forget it.
- **Protections:** Azure budgets with alerts per resource group, cost labels per team, and row 4 of the wall dashboard.

One event goes in, and thirteen operations are on the bill (incident A4):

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
- [ ] A **DLQ > 0** alert on every queue and subscription (use the `*` dimension), sent to a **named owning team**, with a planned replay procedure.
- [ ] Lag alerts use **time-to-drain** and **age-of-oldest-message**, not raw depth.
- [ ] An "everything stopped" alert per broker: offline partitions, blocked publishers, server errors.
- [ ] `consumers == 0` with backlog > 0 pages someone.
- [ ] Early warning signs: disk days left < 7, Service Bus CPU > 70%, RabbitMQ memory > 70% of watermark.
- [ ] Every alert that pages links to a runbook. Someone other than the author has **walked through** every runbook.
- [ ] Health checks for lag are **readiness/diagnostic**, never liveness.
- [ ] Autoscaling on lag or depth, with `maxReplicaCount` set from the limits of **services you call** and the session or partition counts.
- [ ] DR written down as **"what is copied, what is lost, RPO in messages"**, and drilled every three months.
- [ ] Copying between regions is watched with a **heartbeat** (the result), not the connector state (the part).
- [ ] Outbox-only publishing mode exists and has been tested.
- [ ] Short-term changes (raised retention, raised watermarks, extra units) have an **expiry reminder**.
- [ ] Cost is estimated in **operations**, with budgets and labels per team.
- [ ] Setting checks in CI: `min.insync.replicas ≥ 2` with `acks=all`, prefetch set on purpose, `$Default` removed on filtered subscriptions.

## Hands-on lab

**Lab 1: watch lag shapes on Kafka (30 minutes).**

1. Start a one-node Kafka in Docker (for example the `apache/kafka` image) and create a topic with 6 partitions.
2. Send 100,000 messages with keys. Start one consumer that sleeps 5 ms on purpose for each message.
3. Run `kafka-consumer-groups.sh --describe --group lab` twice, 30 seconds apart. Work out the time to drain by hand.
4. Add a second consumer. The drain rate should roughly double. Add six more. **See:** the two extra consumers get no partitions and do nothing.
5. Send 50,000 messages with the **same key**. **See:** one partition has the lag, and no number of consumers helps. That is skew.

**Lab 2: prove your DLQ alert works (20 minutes).** In a dev Service Bus namespace, create a queue with `MaxDeliveryCount = 1`. Deploy the Bicep alert from section 5. Then receive a message and abandon it.

It goes to the DLQ on the next delivery attempt. **See:** how long until the alert reaches you. If it never does, you have found the most valuable bug of the week.

**Lab 3: block RabbitMQ on purpose (15 minutes).**

1. `docker run -d --name rabbit -p 5672:5672 -p 15672:15672 rabbitmq:4-management`
2. Start a publisher in a loop.
3. `docker exec rabbit rabbitmqctl set_vm_memory_high_watermark 0.0001` (a very small watermark on purpose).
4. **See:** the publisher hangs, the connection shows as **blocked** in the UI, and consumers keep working. This is what "everything stopped" looks like from the application.
5. Put it back: `docker exec rabbit rabbitmqctl set_vm_memory_high_watermark 0.6`.

> **Try this yourself:** after Lab 3, add `x-max-length` and `x-overflow: reject-publish` to the queue. Repeat with a slow consumer instead of a tiny watermark. Now only **that** queue's publisher gets rejections, and everyone else keeps going.

## Production war stories

Thirty incidents sound like thirty things to learn. Read the root causes, and it's far fewer.

### The gallery of thirty

The same thirty incident shapes keep appearing wherever these brokers run. QuickCart has now met most of them. Here they all are, one line each: what to watch for, and the alert that would have caught it.

| ID | Broker | What happened | Root cause | How it was found | Fix | Alert to add |
|---|---|---|---|---|---|---|
| K1 | Kafka | Speed jumps between full and zero | Handler slower than `max.poll.interval.ms`; removed from the group mid-work, again and again | Another team: "data is old" | Raise poll interval or use smaller batches; cooperative-sticky | Rebalance rate > 1/min |
| K2 | Kafka | Broker crashes again and again | Retention set in a quiet time; traffic tripled; disk full | Pod crash, afterwards | Cut retention, let the cleaner run, make the disk bigger | Disk full in < 7 days |
| K3 | Kafka | \~4,000 confirmed orders missing after a broker died | `acks=all` with `min.insync.replicas=1`: "all" meant "one" | Finance, three days later | `min.insync.replicas=2`; settings check in CI; replay from outbox | ISR shrinking |
| K4 | Kafka | Lag on one partition only; more consumers change nothing | Keyed by customer; one very large customer on one partition | Lag dashboard per partition | Key by the real ordering unit (the order), split very busy keys | Skew ratio > 5 |
| K5 | Kafka | After a long weekend, a group processes 7 days again | The idle group's committed offsets expired | Lag jumped to the whole topic | Reset to a point in time; idempotency handled duplicates | Committed offsets disappearing; keep offsets longer |
| K6 | Kafka | One partition stuck; same error every 200 ms | Poison message; endless retry on the main path | Lag per partition + error rate | Limited retry → DLQ topic → commit past | DLQ topic getting messages |
| K7 | Kafka | Consumer pods restart every few minutes | Liveness check ran on the busy thread pool; healthy pods were killed | Restart counts, in the end | Separate thread for the check; liveness ≠ readiness | Restart rate that matches rebalances |
| K8 | Kafka | Standby region 11 days behind | MirrorMaker connector failed after a certificate change | A planned DR drill | Restart; monitor copying with a heartbeat | Replication **lag** (result), not connector state |
| K9 | Kafka | 4-minute processing gap on every deploy | Eager rebalancing (everyone stops); 20 pods = 20 full rebalances | Lag saw-tooth matching deploys | Cooperative-sticky + static membership | Rebalance rate during deploys |
| K10 | Kafka | "Shipped" shown before "paid" | Partitions added; keys moved while messages were waiting | Customer complaints | Set partition count at the start; empty before adding | Out-of-order sequence per key > 0 |
| A1 | Service Bus | Repeated payment attempts; delivery counts rising | Prefetch 100 with 2 s handlers: locks on waiting messages expired | PayGate reported duplicates; idempotency saved the day | Prefetch 0, lower concurrency, lock renewal | p95 delivery count > 2 |
| A2 | Service Bus | "High-value" subscription gets every order | The `$Default` (1=1, always true) rule was left in place; rules are ORed (any one match is enough) | Fraud team: 50× the expected volume | Delete `$Default` in the setup code | Rule-count test in CI |
| A3 | Service Bus | KEDA scales to 60 pods; speed does not change | Sessions: parallel work = active sessions (only 8) | Load test, by luck | Realistic session counts; limit replicas | Active sessions vs replicas |
| A4 | Service Bus | Bill up by thousands per month, constant throttling | Clickstream on Standard: 13 operations per event | Finance, three months late | Move the heavy stream to Event Hubs | Cost per resource; operations per day |
| A5 | Service Bus | Operations 20× messages on a quiet queue | Hand-written receive loop with a 1 s timeout | Cost review | `ServiceBusProcessor`, default long polling | Ratio of operations to messages |
| A6 | Service Bus | `ServiceBusy` during a sale | Messaging units sized for average, not peak | Throttling alert, on time | Scale units (about a minute); scale up before peaks | CPU > 70% as an early warning |
| A7 | Service Bus | Orders from 3 weeks ago never shipped; 12,000 in a DLQ | Another service's response changed; no DLQ alert | **A customer** | Fix, replay with the same business keys | **DLQ > 0**, named owner |
| A8 | Service Bus | \~3,000 waiting messages gone after failover | Geo-DR copies metadata only | The drill (or, at QuickCart, a real night) | Outbox replay; separate namespaces or Geo-Replication | Written RPO; drills |
| A9 | Service Bus | DLQ filling with `FilterEvaluationExceptionOccurred` | A producer renamed a property that a SQL filter used | The A7 alert, within minutes | Fix filter; shared contracts package | DLQ > 0 (the fix from the last incident caught this one) |
| A10 | Service Bus | \~200 notifications never sent, with no sign | `ReceiveAndDelete` (deleted on receive) + pods killed mid-batch | A customer | PeekLock; longer shutdown time | Code review rule; counts of sent vs expected |
| R1 | RabbitMQ | Every publisher in the cluster hangs | One telemetry (system data) queue reached 12M messages; the memory watermark blocked all | Every service alerting at once | Empty it; limit every queue | Blocked connections > 0; memory > 70% |
| R2 | RabbitMQ | 20 consumers, speed of only one | Unlimited prefetch: the first consumer took everything | `list_consumers` | Set prefetch in the shared library | Consumer utilisation < 0.4 |
| R3 | RabbitMQ | One consumer at 100% CPU, no work done | `nack(requeue: true)` on a broken message, forever | Disk alert from the size of the logs | `requeue: false` + DLX; delivery limit | DLQ depth; error log rate |
| R4 | RabbitMQ | \~8,000 messages gone after a short network problem | Classic mirrored queues (copied queues) stopped matching during a network split | Reconciliation | Quorum queues | Network partitions > 0 |
| R5 | RabbitMQ | New consumer receives nothing; publishers report success | Typing mistake in a binding key; messages with no route silently dropped | The consumer team, six hours later | `mandatory` + return handler; layout as code | Returned/unroutable messages > 0 |
| R6 | RabbitMQ | Queue growing, consumers = 0, pods "healthy" | `consumer_timeout` cancelled the consumer with no sign | Queue depth alert | On cancel, the handler stops the pod; realistic timeout | Consumers == 0 with backlog |
| R7 | RabbitMQ | Memory at 90%, publish delay 10× | A queue used as a 30-day archive | Memory alert | Move to Kafka (or RabbitMQ streams) | Queue length limits |
| R8 | RabbitMQ | "Unknown delivery tag"; acks on the wrong messages | One channel (connection lane) shared by many threads | Weeks of ignored errors | One channel per worker; a pool in the shared library | Channel errors > 0 |
| R9 | RabbitMQ | Every quorum queue down for 8 minutes during an upgrade | All nodes restarted at the same time, so no majority | At once | Restart in order; disruption budget; ready only when rejoined | Node count below majority |
| R10 | RabbitMQ | Broker CPU jumps every minute | Monitoring asked the management API about 40,000 queues | Profiling (measuring where time goes) | Prometheus plugin | Cost of collecting; management API use |

### Five root causes behind most of them

| Pattern | Incidents |
|---|---|
| **A default that is wrong for production** | K1, K5, R2, R3, A1: poll interval, offset retention, unlimited prefetch, requeue, prefetch with slow handlers |
| **A guarantee that was not what it seemed** | K3, A8, R4: `acks=all` without min in-sync replicas, Geo-DR without messages, mirrored queues not matching |
| **Silence instead of failure** | R5, A2, A7, A9: unrouted messages dropped, `$Default` matching everything, DLQs filling with nobody watching |
| **Using a broker as something it is not** | R7, A4, K1: a queue as an archive, a command broker for very high volume, a log as a queue for slow jobs |
| **Watching the part, not the result** | K8, R6: a running connector that copies nothing, a healthy pod that consumes nothing |

"Which one was our dead-letter queue?" Anjali asks.

"Silence," you say. "12,000 labels, and not one alarm. The failover is the row above: a guarantee that wasn't what it seemed."

A customer, finance or a drill found **eight of the thirty** (K3, K8, K10, A4, A5, A7, A8, A10), not monitoring. In every case, the alert that would have caught them was **cheap**.

### The five alerts to add today

1. **DLQ depth > 0**: every broker, every queue, a named owner. It catches A7, A9 and half of everything else.
2. **The "everything stopped" signal** per broker: offline partitions, blocked publishers, throttling and server errors.
3. **`consumers == 0`** on any queue or group that should have consumers. It catches R6 and a silent scale-to-zero.
4. **Replication lag measured as data arriving**, not "is the connector running". It catches K8.
5. **Setting checks in CI**: `min.insync.replicas ≥ 2` with `acks=all`, prefetch set on purpose, `$Default` removed. It catches K3, R2 and A2 before they reach production.

Add time-to-drain and disk-days-remaining to these, and they would have caught **most of the thirty** before a customer did.

### The one architectural lesson

The most expensive incidents (K3, K10, R1, R7, A4) were not mistakes in daily running. They were **the wrong system, or the wrong assumption, for the workload**, found late:

- a queue used as an archive;
- a very high-volume stream on per-operation billing;
- a safety guarantee that was assumed and never checked;
- an ordering guarantee broken by a scaling change that nobody knew would break it.

**Configuration fixes running mistakes. Only design fixes these.** That is why [Chapter 7](#messaging-choosing) exists, and why its last question is "what did we give up?".

### QuickCart's own Black Friday stories, revisited

> **Production war story: the 12,000 shipments.** The fix was more than a replay. QuickCart moved every alert into Bicep and used the `*` entity dimension, so new subscriptions are covered automatically. It also gave every DLQ an owning team. Six weeks later, the same alert caught a filter error (the same shape as A9) within four minutes.

> **Production war story: the failover that lost 2,950 commands.** The payments namespaces moved from Geo-DR to **Geo-Replication**. The bigger lesson went into the design: separate namespaces per region, each region owns its customers' orders, and the outbox is the source of truth. The drill every three months now records "messages waiting at failover" on a dashboard. It is no longer a surprise in a reconciliation.

> **Production war story: the replay retention.** Nisha now keeps a "temporary changes" list in the team chat, with an end date for each item. Longer retention, raised watermarks, extra messaging units: if it is temporary, it has a date. A bot reminds the owner the day before.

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

Use this section to practise. Read each question, try your own answer, then compare.

**Q: What is consumer lag, and how should you alert on it?**
It is the gap between what has been published and what has been processed. Alert on its **trend**, as **time to drain** (backlog ÷ drain rate) and age of the oldest message, not its level. 50,000 and falling is fine. 5,000 and rising is an incident. More in the [foundational bank](#messaging-interview-foundational).

**Q: A Kafka consumer group is "stuck". How do you diagnose it?**
Run the group description twice, 30 seconds apart.

- Not moving = stuck. Check for a rebalance loop first, then a poison message that you can read at the exact offset.
- Moving slowly = scale out.
- Only some partitions = skew.
- No members = dead.

The full answer is in the [production bank](#messaging-interview-production).

**Q: What does Service Bus Geo-Disaster Recovery replicate?**
Metadata only: queues, topics, rules and settings. Waiting messages are lost on failover. Geo-Replication on Premium copies data too. In both cases, state the RPO honestly and keep an outbox. See the [principal bank](#messaging-interview-principal).

**Q: What is backpressure, and how does each broker apply it?**
Kafka mostly does not apply it. Lag and disk grow, and producers notice only when their local buffer is full. Service Bus throttles, and rejects at queue or topic limits. RabbitMQ blocks **all** publishers in the cluster at its memory or disk watermark. That is why every queue should have a limit.

**Q: Which five alerts would you add on day one?**
These are: DLQ > 0; the everything-stopped signal per broker; consumers == 0 with backlog. Also replication lag measured as data arriving, and setting checks in CI. Then add time-to-drain and disk-days-remaining.

## Check your understanding

1. Queue A has 500,000 messages and is draining at a net 5,000 a second. Queue B has 2,000 and is growing by 20 a second. Which one pages?

<details><summary>Answer</summary>

Queue B. A empties in 100 seconds. B will never empty at its current rate. Alert on time to drain, not depth.

</details>

2. Lag on one Kafka partition is climbing while the others are near zero. Will doubling the consumers help?

<details><summary>Answer</summary>

No. It is skew: one partition can have only one consumer. Find the very busy key or a poison record on that partition.

</details>

3. What does Service Bus Geo-Disaster Recovery copy, and what saved QuickCart's 2,950 commands?

<details><summary>Answer</summary>

Only metadata (queues, topics, rules, settings), and no messages. The outbox saved them. Unprocessed rows were published again, and idempotent consumers ignored the ones already done.

</details>

4. One RabbitMQ queue grows to 12 million messages. Why does checkout stop, and what prevents it?

<details><summary>Answer</summary>

The node passes its memory watermark and blocks every publisher in the cluster. Limit every queue with `x-max-length` and `reject-publish`, and use publisher confirms, so rejections are handled.

</details>

5. Your new subscription went live last week. How do you make sure its DLQ has an alert without anyone having to remember?

<details><summary>Answer</summary>

Create alerts in the same infrastructure code as the namespace, using the `*` entity dimension. Then every queue and subscription, including future ones, is covered automatically.

</details>

6. A disk-days-remaining alert says 0.4 days. The table says early warning signs are P3 tickets. Ticket or page?

<details><summary>Answer</summary>

Page. Early warnings need two limits: a ticket when there is about a week left, and a page when there is about a day or less.

</details>

## Key takeaways

1. **Alert on the trend, not the level.** Time to drain and age of the oldest message are better than queue depth every time.
2. **Watch the result, not the part.** Is data arriving? A heartbeat cannot hide the truth. A `RUNNING` status can.
3. **DLQ depth above zero is never normal**, and every DLQ needs a named owner.
4. **Alerts and runbooks live in code.** They are created with the resource, linked from every page, and walked through in calm times.
5. **Know exactly what your DR copies.** Geo-DR loses waiting messages, and asynchronous copying never has zero RPO. The **outbox** is what saves you.
6. **Count cost in operations**, scale capacity back down after peaks, and give every temporary change an end date.
7. The thirty incidents come from **five root causes**. Most were cheap to catch. The expensive ones were design mistakes, not settings.

## Epilogue: QuickCart, a year later

The same night, one year and one long list of fixes later.

On the next Black Friday, the war room has two screens and much less coffee.

At 00:38 the payments time-to-drain alert fires. It goes straight to Anjali's team, with a runbook link. KEDA is already at its maximum. The runbook says to check PayGate's limits, which were raised in advance this year. It is solved in nine minutes, and Suresh does not need to organise anything.

At 02:50 a DLQ alert fires on a brand-new subscription that did not exist last week. The `*` dimension caught it. Twelve messages, one bug, fixed by 03:30.

At 04:00, the number from the last failover drill is on the wall dashboard: **"In-flight at failover: 0. Geo-Replication lag: 1.8 s."** Nobody needs to look at it tonight.

Meera walks in at 07:00 with pastries again.

> **Meera:** "How many times did we get lucky?"
> **Suresh:** "Zero. Everything that went wrong, an alert told us first."
> **Meera:** "Good. That's the whole point."

That is the end of QuickCart's journey, from a lunchtime crash in [Chapter 1](#messaging-why) to a boring Black Friday. You have seen every idea in this section fail in production and get fixed. The last step is to show you can explain it under pressure.

Go to the interview bank. Start with the [foundational questions](#messaging-interview-foundational), then [intermediate and production](#messaging-interview-production), and last the [principal and system design](#messaging-interview-principal) cases.

## Next steps

- [The QuickCart story](#messaging-story)
- [Chapter 7 · Choosing a broker](#messaging-choosing)
- [Chapter 8 · Poison messages, DLQs and sagas](#messaging-failures)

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
