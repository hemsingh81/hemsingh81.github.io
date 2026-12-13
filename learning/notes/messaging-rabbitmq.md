---
title: Chapter 6 · RabbitMQ, the smart router
track: Messaging
date: 2026-12-01
summary: QuickCart inherits a RabbitMQ estate and learns why RabbitMQ is the best router and task queue of the three brokers, and exactly how it hurts you when prefetch, unbounded queues and silent drops are left on their defaults.
---

## In short

RabbitMQ is a **post office with a sorting room**. Publishers drop letters at an **exchange**, and the exchange's rules (**bindings**) decide which mailboxes (**queues**) get a copy. That split between *routing* and *storage* is RabbitMQ's superpower: new consumers can subscribe to a filtered slice of traffic without the publisher changing a line. It's also the fastest of the three brokers.

> **Related tracks:** [Kubernetes and AKS: Ch 7 · StatefulSets and persistent storage on Azure](#k8s-stateful-storage).

It has three traps that every team falls into once:
- **Unlimited prefetch.**
- **Unbounded queues that block every publisher in the cluster.**
- **Messages that silently vanish when nothing is bound to receive them.**

This chapter is about using the superpower and closing the traps.

---

## The production crisis

### Tuesday, 09:40 — "We scaled to twenty. Nothing changed."

Nine days after QuickCart closed the deal to buy **NorthStar Logistics**, the first real integration went live. QuickCart's Shipping service now sends `AllocateShipment` commands into NorthStar's warehouse system. NorthStar turns each one into a pick list for the warehouse floor.

NorthStar's messaging estate was one RabbitMQ cluster: three nodes on virtual machines, version 3.x, **classic mirrored queues**, and one person who understood it. That person was **Jayant Verma**, NorthStar's last remaining platform engineer.

Overnight, a firmware update froze the handheld scanners, so the pick-list consumer stopped acknowledging messages. By morning the `pick.list.work` queue held **48,000 messages**. The fix looked obvious.

At 07:15 the Berlin shift supervisor rings Shipping: forty pickers are standing by empty trolleys, and the screens on the warehouse wall say "No work available". Upstairs, QuickCart's dashboard says 48,000 picks are waiting. Both are telling the truth.

"Scale the pickers," said Tarun, who now led Checkout and had volunteered to help with the integration. "We've got capacity. Twenty pods."

At 09:40 the Kubernetes deployment showed **twenty healthy pods**. The queue drained at exactly the same speed as before. One pod sat at 100% CPU. **Nineteen were idle.**

You opened a shell on the broker and ran one command:

```bash
rabbitmqctl list_consumers queue_name channel_pid prefetch_count
```

One consumer showed a prefetch count of `0`, which in RabbitMQ means *unlimited*. That consumer had connected first, and it was holding **48,000 unacknowledged messages** in its own memory. The other nineteen had nothing to do, because there was nothing left in the queue to give them. Every message had already been handed to the first worker.

"It took the whole queue," you told Tarun. "Prefetch is how many letters a postman can carry before coming back to the sorting room. Ours were set to *unlimited*. The first postman took every letter in the building."

The fix was one line, `BasicQos(prefetchCount: 20)`, and a rolling restart. By 11:05 the backlog was gone.

> **Aha!** Adding consumers does nothing if one consumer is allowed to hoard the queue. In RabbitMQ, **scaling out only works once prefetch is set.**

### Thursday, 13:52 — "Everything is down. Except it isn't."

Two days later, at 13:52, every service that published to NorthStar's RabbitMQ cluster started timing out **at the same moment**:
- Shipping's outbox relay
- the pick-list publisher
- the returns service

The broker's own health check said **healthy**. Consumers were still consuming. Publishers were simply... stuck.

At QuickCart, 2,300 orders sat on "Processing" because Shipping could not hand them to the warehouse. For the next **37 minutes**, nothing shipped.

Jayant found it first. A cost-saving script had scaled NorthStar's **forklift telemetry consumer** to zero replicas three days earlier. Nobody noticed. The `forklift.telemetry` queue quietly grew to **12 million messages**, all sitting in broker memory. At 13:52 memory crossed RabbitMQ's **high watermark**, and RabbitMQ did exactly what it's designed to do: it **blocked every publisher in the cluster**, on every queue, to protect itself.

> **Production war story:** *A forklift telemetry backlog stopped QuickCart from shipping orders.* Read that sentence twice. A low-value workload nobody watched became an outage for the most valuable workload in the company, because they shared a memory budget and the queue had no size limit.

### The audit that followed

Naina asked for a full review of NorthStar's estate before anything else touched it. You and Jayant found more:

| Finding | Risk |
|---|---|
| Every durable queue was a **classic mirrored queue** | Mirrored queues were **removed in RabbitMQ 4.0**, so the cluster can't be upgraded without migrating. They can also lose messages after a network split. |
| Prefetch left at the default on 11 of 14 consumers | Tuesday's incident, waiting to happen again |
| No queue had `x-max-length` | Thursday's incident, waiting to happen again |
| Publishers didn't use **publisher confirms** | A publish "succeeded" the moment bytes left the socket buffer |
| Publishers didn't set `mandatory` | A binding typo last spring silently dropped **six hours** of returns messages; nobody noticed for a week |
| The monitoring script polled the management HTTP API for every queue, every 60 seconds | The broker spent more CPU answering monitoring than moving messages |
| One shared channel used across a thread pool in the returns service | "Unknown delivery tag" errors dismissed as noise for weeks |

"So is RabbitMQ the problem?" Naina asked. "Should we rip it out?"

"No," you said. "RabbitMQ is the best router and the best task queue we own. The problem is that it was run on its defaults, and RabbitMQ's defaults are tuned for a laptop demo, not a warehouse at peak. Let me show you how it really works."

---

## The core concept in plain English

### The post office with a sorting room

Most messaging systems make the **publisher choose the destination**. That sounds harmless until requirements change.

Imagine QuickCart's Shipping service is told to send each allocation to three places:

```csharp
// The publisher must KNOW every consumer that exists. Forever.
await Send("pick.list.work",   allocation);
await Send("carrier.booking",  allocation);
await Send("audit.all",        allocation);
```

Then the fraud team asks to see high-value shipments to the EU. Someone has to edit, review, test and deploy **Shipping**, the service fraud doesn't own, to add a feature that has nothing to do with shipping. Then again for the next team, and the next. The publisher slowly fills up with knowledge about every listener in the company.

RabbitMQ flips this around. The publisher describes **what happened** and stops there:

```csharp
// The publisher knows nothing about who is listening. It never will.
await Publish(exchange: "shipments", routingKey: "shipment.eu.allocated", allocation);
```

The **exchange** is the sorting room. It holds a list of rules (**bindings**) that say "letters whose address matches this pattern go into that mailbox". The **queue** is the mailbox: it stores letters until a **consumer**, the postman, collects them.

```mermaid
flowchart TB
  P["Shipping service<br/>publishes shipment.eu.allocated"]
  X["Exchange: shipments<br/>type topic, the sorting room"]
  subgraph BINDINGS["Bindings, the sorting rules"]
    B1["shipment.*.allocated"]
    B2["shipment.eu.*"]
    B3["the hash wildcard<br/>matches every key"]
  end
  Q1["Queue: pick.list.work"]
  Q2["Queue: eu.customs.work"]
  Q3["Queue: audit.all"]
  C1["Pick-list workers"]
  C2["Customs workers"]
  C3["Audit writer"]
  P --> X
  X --> B1 --> Q1 --> C1
  X --> B2 --> Q2 --> C2
  X --> B3 --> Q3 --> C3
```

Now the fraud team onboards **themselves**:

```bash
# Run by the fraud team. Nobody else involved. Nothing redeployed.
rabbitmqadmin declare queue name=fraud.review queue_type=quorum durable=true
rabbitmqadmin declare binding source=shipments destination=fraud.review routing_key="shipment.eu.*"
```

**Zero changes to the publisher. Zero deploys. Zero coordination meetings.** Messages start arriving seconds later.

Where the analogy breaks: a real sorting office keeps undeliverable letters in a dead-letter office. RabbitMQ's sorting room, by default, drops them on the floor. And it never sorts letters retroactively: the fraud queue sees only shipments published **after** its binding exists.

> **Boundary check:** routing decouples who **receives**, not what the message **means**. Fraud still depends on the shape of `AllocateShipment` and on the routing-key convention. Change either and you break consumers the publisher has never heard of ([Chapter 10](#messaging-schemas)).

**Edge cases and exceptions:**

- **Each binding is a full copy.** Four bound queues means four stored copies of every matching message, each using memory and disk. Cheap at 50 a second, not at 50,000.
- **Consumers with admin rights can break each other.** If any team may declare bindings anywhere, a typo can route the warehouse's work into the wrong queue. Give each team configure rights only on its own queue names (see Security below).

> **Aha!** The publisher writes an address on the envelope; the exchange is the sorting office; adding a new recipient means updating the sorting rules, not retraining the person who wrote the letter. Kafka has no equivalent: a consumer reads the whole topic and filters in its own code. Service Bus gets partway there with subscription filters, but those live on one topic and are managed centrally.

The protocol behind all this is **AMQP 0-9-1**, an open wire protocol. RabbitMQ also speaks AMQP 1.0, MQTT and STOMP, but 0-9-1 is the one almost every .NET team uses, through the `RabbitMQ.Client` library.

### Four ways to sort the mail: exchange types

| Exchange type | How it routes | NorthStar example | Use it for |
|---|---|---|---|
| **direct** | Exact match on the routing key | Key `warehouse.berlin` → queue bound with `warehouse.berlin` | Simple point-to-point dispatch where the key is a fixed name |
| **topic** | Pattern match on dot-separated words: `*` = exactly one word, `#` = zero or more | `shipment.eu.allocated` matches `shipment.*.allocated`, `shipment.eu.*` and `#`, but **not** `shipment.us.*` | **The default choice.** Almost every real topology. |
| **fanout** | Ignores the key and copies to **every** bound queue | Dead-letter exchange → one parked queue; "cache invalidate" broadcast | Broadcast, and dead-letter targets |
| **headers** | Matches on message header values instead of the key | `x-match: all`, `region=eu`, `priority=high` | Rare. Slower. Only for genuinely multi-attribute routing. |

There's also the **default exchange**, an exchange with an empty name (`""`). Every queue is automatically bound to it using the queue's own name as the key. Publishing to exchange `""` with routing key `orders.retry` drops the message straight into the `orders.retry` queue. It's handy for the retry trick later in this chapter, but don't build normal traffic on it, because it brings back the "publisher names the destination" problem.

Two more routing tools worth knowing:
- **Exchange-to-exchange bindings.** An exchange can be bound to another exchange, so `shipments` can forward `shipment.eu.#` into a separate `eu.shipments` exchange that the EU team manages on its own.
- **Alternate exchange.** When a message matches no binding, it goes here instead of vanishing. More on this shortly, because vanishing is the default.

**One message, four exchanges.** `shipment.eu.allocated` for QC-20417, with header `priority=high`:

| Exchange type | Bound queues and their rules | Who gets a copy |
|---|---|---|
| direct | `pick.list.work` on `shipment.eu.allocated`; `eu.customs.work` on `shipment.eu` | Only `pick.list.work`: exact match |
| topic | `shipment.*.allocated`, `shipment.eu.*`, `shipment.us.*` | The first two |
| fanout | Any three queues | All three, key ignored |
| headers | `x-match: all` with `region=eu`, `priority=high` | Only if the message carries **both** headers |

> **Boundary check:** topic matching is fast for normal topologies, but every binding is checked on every publish. Thousands of bindings on one exchange, or headers exchanges with many rules, cost broker CPU per message. If routing needs real business logic ("orders over €500 from new customers"), compute a routing key in the publisher rather than encoding it in bindings.

### Design routing keys like an address: entity.region.event

The routing key is the address on the envelope, and good addresses are hierarchical. QuickCart standardised on:

```
<entity>.<region>.<event>
shipment.eu.allocated
shipment.us.cancelled
pick.berlin.created
return.eu.received
```

With that shape, every future question has an obvious binding:

| Who wants what | Binding |
|---|---|
| Every allocation, anywhere | `shipment.*.allocated` |
| Everything about EU shipments | `shipment.eu.*` |
| Everything about returns | `return.#` |
| Literally everything (audit) | `#` |

> **Watch out!** Routing keys are a contract. Renaming `shipment.eu.allocated` to `shipment.europe.allocated` silently breaks every binding that matched `shipment.eu.*`. Treat key changes like schema changes. [Chapter 10](#messaging-schemas) covers how.

**Edge cases and exceptions:**

- **`#` matches zero words.** `shipment.#` matches `shipment.eu.allocated` and also a bare `shipment`. `shipment.*` matches neither of those.
- **Dots inside values.** A region code like `eu.west` adds a word and shifts every position: `shipment.eu.west.allocated` no longer matches `shipment.*.allocated`. Normalise values (`eu-west`) before they go into keys.
- **Key length.** Routing keys are limited to 255 bytes. Keep identifiers like order IDs out of keys; they belong in properties.

> **Mini-challenge:** Using QuickCart's bindings (`pick.list.work` on `shipment.*.allocated`, `eu.customs.work` on `shipment.eu.*`, `audit.all` on `#`, and fraud on `shipment.eu.*`), which queues receive `shipment.eu.cancelled`, and which receive `return.eu.received`?
>
> <details><summary>Answer</summary>
>
> `shipment.eu.cancelled` reaches `eu.customs.work`, `fraud.review` and `audit.all`, but not `pick.list.work`, because `allocated` doesn't match `cancelled`. `return.eu.received` reaches only `audit.all`. If nothing were bound with `#`, that return would match no binding and be dropped, which is why `mandatory: true` matters.
>
> </details>

### The mailboxes: classic, quorum and stream queues

| Queue type | How it's stored and replicated | Use it for |
|---|---|---|
| **Quorum** | Replicated across nodes with the **Raft** consensus algorithm; a write is safe once a majority of replicas have it | **The default for anything durable.** Orders, shipments, payments. |
| **Stream** | A replicated, append-only log; reading doesn't delete | Replay and large fan-out, the Kafka-shaped workloads, without leaving RabbitMQ |
| **Classic** | One node; no replication in 4.x | Genuinely transient work: per-connection reply queues, caches you can rebuild |

**Why classic mirrored queues are gone.** Older RabbitMQ could "mirror" a classic queue across nodes. During a network partition, both halves of the cluster could keep accepting writes. When the network healed, one half's messages were **discarded**. That's documented behaviour, and it's why mirroring was deprecated and then **removed in RabbitMQ 4.0**.

Quorum queues fix this with Raft. Raft is like a committee that only acts on a majority vote: with three replicas, any two agree on the truth, and the lone node on the wrong side of a split simply refuses to accept writes. A partition becomes a slow-down, not data loss.

**What a node loss looks like.** NorthStar's target cluster has three nodes, one per zone, and every quorum queue has three replicas:

| Nodes up | `pick.list.work` | What publishers see |
|---|---|---|
| 3 of 3 | Normal | Normal |
| 2 of 3 (one zone lost) | A new leader is elected in seconds; still a majority | A short pause, then normal |
| 1 of 3 | No majority: refuses writes and deliveries | Publishes fail or time out; nothing is lost |

Here's the same network split under both designs:

```mermaid
flowchart LR
  subgraph MIR["Classic mirrored queue"]
    M1["Side A of the split<br/>accepts writes"]
    M2["Side B of the split<br/>accepts writes too"]
    M3["Network heals<br/>one side's messages are discarded"]
    M1 --> M3
    M2 --> M3
  end
  subgraph QUO["Quorum queue, three replicas, Raft"]
    Q1["Majority side, two replicas<br/>keeps accepting writes"]
    Q2["Minority side, one replica<br/>refuses writes"]
    Q3["Network heals<br/>the minority catches up, nothing lost"]
    Q1 --> Q3
    Q2 --> Q3
  end
```

> **Aha!** If a cluster still has classic mirrored queues, migrating them isn't a style preference. It's a blocker for upgrading to RabbitMQ 4.x, and it's a data-loss risk today.

> **Boundary check:** quorum queues trade throughput and features for safety. Every write goes to a majority over the network, so they use more disk and network than classic queues, and some classic features (exclusive queues, non-durable queues, the full range of priorities) don't apply. Use them for anything you'd be upset to lose, and accept the cost.

**Streams** deserve a special mention because they answer the question Thursday's crisis raised: *what if we genuinely need to keep messages to re-read later?* A stream keeps messages after they're read, retained by size or age. Each consumer picks a starting offset (`first`, `last`, `next`, a timestamp, or a specific offset), and **super streams** split one logical stream into partitions for parallelism.

Streams are RabbitMQ's answer to "I need a bit of Kafka". They're much newer and less battle-tested than the rest of the product, and they're not a seven-year archive. For serious replay, [Chapter 5](#messaging-kafka) is still the right tool.

**Priority.** Classic queues support real priority queues (`x-max-priority`, technically up to 255 levels, but keep it to 10 or fewer). Recent 4.x quorum queues add a simpler two-level priority, normal and high; check the docs for your version. Neither Kafka nor Service Bus has priority at all. If paid-tier jobs must jump the line, RabbitMQ is the only one of the three that does it natively.

**Edge cases and exceptions:**

- **Streams don't ack per message.** A stream consumer tracks an offset. There's no per-message nack or dead-lettering, so poison handling is yours, as on Kafka.
- **Priority starves the low tier.** If high-priority work never stops arriving, normal work waits indefinitely. Watch the age of the oldest normal message, not just queue depth.

> **Mini-challenge:** Jayant wants `pick.list.work` to survive the loss of **two** of its nodes at once. How many replicas does it need, and what does that cost?
>
> <details><summary>Answer</summary>
>
> Five. A Raft majority of five is three, so two can fail and three still agree. It means five copies of every message, writes waiting for three acknowledgements, and a five-node cluster spread across zones. For most queues, three replicas and fast node replacement are the better trade.
>
> </details>

### The acknowledgement contract

When RabbitMQ hands a message to a consumer, the message becomes **unacknowledged**. It's invisible to every other consumer until this one settles it:

**The everyday analogy:** a dry cleaner's ticket. While you hold the ticket, the shirt is set aside for you and nobody else can claim it. Hand the ticket back ("done") and it's gone for good. Lose the ticket (your connection drops) and the shirt goes back on the rail for someone else.

| Call | What happens |
|---|---|
| `BasicAck` | Done. The broker deletes the message. |
| `BasicNack(requeue: false)` | Rejected. If the queue has a dead-letter exchange, the message goes there; otherwise it's dropped. |
| `BasicNack(requeue: true)` | Put **back at the head of the queue**, ready for immediate redelivery. |
| *(connection drops)* | Every unacknowledged message returns to the queue with `redelivered = true`. |

That third row is a trap worth saying loudly. A message that **always** fails (malformed JSON, say) gets requeued to the head and redelivered instantly, forever. It pins a CPU core at 100%, blocks everything behind it, and fills the log disk. That's the **requeue poison loop**, and [Chapter 8](#messaging-failures) is built around it.

**QC-20417's allocation, step by step.** The pick-list worker receives it with delivery tag 7 on its channel. The warehouse API times out. The worker publishes a copy to `pick.list.work.retry.30s`, waits for the confirm, then acks tag 7. Thirty seconds later the copy is back in `pick.list.work`, delivered with a **new** tag on whichever channel receives it. Tags are per channel and per delivery, never a message identity; that's what `MessageId` is for.

The whole contract as a message's lifecycle, including the ways it can leave through the dead-letter exchange (covered below):

```mermaid
stateDiagram-v2
  state "Dead-lettered" as DeadLettered
  [*] --> Ready: published and routed to the queue
  Ready --> Unacked: delivered to a consumer
  Unacked --> Acked: BasicAck
  Acked --> [*]: deleted by the broker
  Unacked --> Ready: nack with requeue, or the connection drops
  Unacked --> DeadLettered: nack without requeue, or past the delivery limit
  Unacked --> Dropped: nack without requeue and no DLX
  Ready --> DeadLettered: TTL expired, or the queue is full
  DeadLettered --> [*]: routed by the DLX, with an x-death header
  Dropped --> [*]
```

> **Watch out!** Never write `catch (Exception) { BasicNack(requeue: true); }`. Requeue only when you **know** the fault is transient **and** you have a retry ceiling. On quorum queues, set `x-delivery-limit` as a broker-side backstop: after N redeliveries the broker dead-letters the message itself. RabbitMQ 4.0 introduced a default delivery limit for quorum queues; set your own value explicitly so it's visible in code.

And never use `autoAck: true` for work you care about. With auto-ack, the broker deletes the message the moment it writes it to the socket, **before your code has even seen it**. A crash at that point means the message is simply gone. That's **at-most-once**, as [Chapter 2](#messaging-delivery) explains.

> **Boundary check:** an ack tells the broker "delete it", not "it was processed correctly". If the handler acks first and does the work second, or acks after swallowing an exception, the broker can't know. The contract is only as good as the order of your code.

**Edge cases and exceptions:**

- **Acking on the wrong channel.** A delivery tag is only valid on the channel that received it. Acking it on another channel triggers `PRECONDITION_FAILED - unknown delivery tag`, which closes that channel and returns all its unacked messages. That's NorthStar's "noise".
- **`multiple: true` with concurrent handlers.** It acks every earlier tag on the channel too, including messages another handler is still working on. Use it only when you process in order on one thread.
- **Redelivered is a hint, not a count.** `redelivered = true` says "this may have been delivered before". It doesn't say how often; use the quorum queue's delivery count header or your own idempotency store.

### Prefetch: how many letters a postman carries

**Prefetch** (set with `basic.qos`) is how many unacknowledged messages the broker will push to one consumer at once. Think of it as the size of the postman's sack.

- **Unlimited (the default, `0`).** The first postman to arrive takes every letter in the building. Everyone else stands around. That was Tuesday. And those letters now count against the broker's memory budget, which feeds straight into Thursday's problem.
- **Too small (say 1).** The postman carries one letter, walks to the door, delivers it, walks back, collects one more. Most of his time is spent walking, not delivering.
- **About right.** Enough to keep the postman busy during the round trip, not so many that one hoards the work.

**Tuesday, in numbers.** Say each pick list takes about 100 ms, so one pod handles 10 a second (illustrative). With unlimited prefetch, one pod holds all 48,000 and drains them at 10 a second: about 80 minutes, which is roughly what 09:40 to 11:05 looked like. With prefetch 20 and twenty pods, 400 messages are in flight, the rest wait in the queue for whoever is free, and the drain runs at about 200 a second: four minutes.

A useful rule of thumb from the repo's runbooks:

> **prefetch ≈ (messages per second one consumer can handle) × (round-trip time in seconds) × 2**

In practice:

| Handler speed | Typical prefetch |
|---|---|
| Fast, under 10 ms per message | 50–200 |
| Normal, sub-second | **20** (a sane starting point) |
| Slow, seconds to minutes (PDFs, video) | 1–10 |

How do you know if you got it wrong? RabbitMQ exposes a metric almost nobody knows about: **`consumer_utilisation`**, the fraction of time a queue's consumers were able to receive a new message.

| `consumer_utilisation` | Meaning | Action |
|---|---|---|
| \~1.0 | Consumers are saturated: genuinely too slow | Scale out, or make the handler faster |
| \~0.3 | Consumers are idle, waiting for messages | **Prefetch is too low**; raise it |
| \~0.0 | Consumers are attached but not consuming | Stuck in the handler; take a thread dump |

Newer releases may show this as **consumer capacity**; check the name in your version's UI and metrics.

> **Boundary check:** prefetch spreads work; it doesn't make a slow handler fast. If every consumer is busy (`consumer_utilisation` near 1.0), raising prefetch just moves messages from the queue into consumer memory.

**Edge cases and exceptions:**

- **`global` means different things.** In RabbitMQ, `global: false` applies the limit per consumer, and `global: true` shares it across the whole channel. Other AMQP brokers use the opposite meaning. Always pass it explicitly.
- **Very slow handlers.** With 10-minute PDF jobs, prefetch 20 lets one pod reserve over three hours of work while new pods sit idle, and it risks `consumer_timeout`. Use 1 for minute-long jobs.

> **Mini-challenge:** After the fix, `pick.list.work` has twenty consumers at prefetch 20, `consumer_utilisation` reads 0.25, and the queue holds 30,000 ready messages that drain slowly. Each handler takes 5 ms; the broker is in another zone, 20 ms away. What's wrong?
>
> <details><summary>Answer</summary>
>
> Prefetch is too low for the round trip. Each consumer can handle 200 a second but spends most of its time waiting for the next batch. The rule of thumb gives 200 × 0.02 × 2 = 8 as a minimum, but with 5 ms handlers the table's 50 to 200 is a better start. Raise it, watch utilisation climb towards 1.0, and stop when it stops helping.
>
> </details>

### Durability is three switches, not one

A message survives a broker restart only if **all** of these are true:

| Switch | Where | What happens if you skip it |
|---|---|---|
| Queue declared `durable: true` | Queue declaration | The queue itself disappears on restart, along with everything in it |
| Message `Persistent = true` | Each message's properties | The queue survives, empty |
| **Publisher confirms** enabled | Channel creation | You'll never know if the broker actually got the message |

And a fourth switch that isn't about restarts but loses just as many messages:

| Switch | Where | What happens if you skip it |
|---|---|---|
| `mandatory: true` + a return handler (or an alternate exchange) | Each publish | A message matching no binding is **silently dropped**, and the publisher thinks it succeeded |

Without confirms, `BasicPublish` is fire-and-forget into a socket buffer. It returns success even if the broker crashes a microsecond later. Confirms make the broker reply "I've got it, and it's on disk on a majority of replicas". Persistence plus confirms costs throughput, roughly 4× on small messages in the repo's measurements. Pay it on the order path; skip it for telemetry you can afford to lose.

**The everyday analogy:** sending something valuable by post. A sturdy envelope (persistent message) is pointless if the sorting office burns down overnight (non-durable queue), and both are pointless if you never got a receipt (confirms). And a receipt for a letter with no matching address (no `mandatory`) is just a receipt for the bin.

> **Boundary check:** these switches protect against a broker **restart** and a lost publish. On a single-node classic queue, a lost disk still loses everything; only quorum replication protects against a dead node. And none of them protect against a consumer that acks and then fails to do the work.

**Edge cases and exceptions:**

- **An unroutable message still gets a confirm.** With `mandatory`, the broker sends `basic.return` **and then** an ack. Code that only checks confirms marks it published. Handle returns, as the publisher below does.

> **Production war story:** NorthStar's binding typo, `return.eu.receive` instead of `return.eu.received`, meant the returns exchange had no matching queue. RabbitMQ dropped every message without an error. Publishers logged success. **Six hours** of returns were gone and unrecoverable, because they had never been stored anywhere. `mandatory: true` would have turned that silence into an alert in the first second.

### The emergency brake: memory and disk alarms

RabbitMQ keeps messages in memory until they're consumed or paged to disk, which makes it more memory-sensitive than Kafka. Two thresholds stop the world:

- **`vm_memory_high_watermark`.** When the broker's memory use crosses this fraction of available memory, RabbitMQ **blocks every publishing connection, cluster-wide**. Consumers keep draining. It's a brake, not a crash, but to a publisher it's indistinguishable from a total outage. (The default fraction has changed between versions; QuickCart sets `0.6` explicitly so nobody has to remember.)
- **`disk_free_limit`.** When free disk drops below this, publishing also blocks. Set it to at least the memory limit, because a memory flush has to land somewhere.

Before the alarm, RabbitMQ also uses **flow control**: a credit system that slows down an individual connection publishing faster than the broker can write. Flow control is a tap being turned down; the memory alarm is the main valve slamming shut.

**Why one queue blocked everything.** The memory watermark is a **node-wide** budget, and the alarm blocks publishing connections across the **whole cluster**, not just to the queue that caused it. Twelve million telemetry messages of a few hundred bytes each are several gigabytes once you add per-message overhead (illustrative), easily past 60% of an 8 GB node. Shipping's publisher had never sent a message to `forklift.telemetry`, and it was blocked anyway.

**The fix that would have prevented Thursday** is one pair of arguments per queue:

```
x-max-length: 1000000
x-overflow:   reject-publish
```

Now one queue that grows too large rejects new publishes **to itself**, instead of blocking publishers **to every queue in the cluster**. The blast radius shrinks from "the company" to "one workload". The `x-overflow` setting decides what happens at the limit:

| `x-overflow` | Behaviour at the limit | Use when |
|---|---|---|
| `drop-head` (the default) | Silently deletes the **oldest** message to make room | Only for data where newest-wins and loss is fine (live telemetry) |
| `reject-publish` | Refuses the new publish; with confirms on, the publisher gets a nack | **The safe default for business messages.** The publisher knows and can back off. |
| `reject-publish-dlx` | Refuses, and dead-letters the rejected message | You want a record of what was turned away |

> **Aha!** A bounded queue converts a cluster-wide outage into a single, visible, local failure. That's the single most valuable line of RabbitMQ configuration you'll ever write.

> **Boundary check:** a bound moves the pain, it doesn't remove it. With `reject-publish`, the telemetry publisher now gets nacks and must decide what to do: drop, buffer locally, or alert. And a length bound doesn't cap memory if messages are huge; add `x-max-length-bytes` for queues with variable payload sizes.

**Edge cases and exceptions:**

- **Quorum queues support fewer overflow modes.** They support `drop-head` and `reject-publish` but not `reject-publish-dlx` (check your version). A policy that sets it on a quorum queue won't behave as you expect.
- **One node's disk alarm blocks every node's publishers.** Alarms are cluster-wide even when only one node is short of disk. Alert per node.

Thursday, replayed with and without the bound:

```mermaid
flowchart TB
  subgraph UNB["Unbounded queue, what happened"]
    U1["Forklift telemetry consumer<br/>scaled to zero"] --> U2["forklift.telemetry grows<br/>to 12 million messages"]
    U2 --> U3["Broker memory crosses<br/>the high watermark"]
    U3 --> U4["Every publisher in the cluster blocked<br/>Shipping, pick lists, returns"]
    U4 --> U5["2,300 orders stuck on Processing<br/>nothing ships for 37 minutes"]
  end
  subgraph BND["Bounded queue, x-max-length with reject-publish"]
    B1["Forklift telemetry consumer<br/>scaled to zero"] --> B2["forklift.telemetry reaches<br/>its length limit"]
    B2 --> B3["Only publishes to that one queue<br/>are rejected, loudly"]
    B3 --> B4["Shipping and every other<br/>publisher carry on"]
  end
```

> **Mini-challenge:** Jayant proposes bounding `forklift.telemetry` with `x-overflow: drop-head` instead of `reject-publish`, "because telemetry is fine to lose". Is he right, and what would you ask first?
>
> <details><summary>Answer</summary>
>
> Probably, for telemetry. Ask who reads it and what for. If it's a live dashboard, dropping the oldest readings is exactly right: newest wins. If anyone uses it for billing, safety audits or forklift maintenance records, dropping silently is data loss and `reject-publish` (with the publisher buffering or alerting) is safer. The real question is the one behind Thursday: should this data be in a queue at all?
>
> </details>

### Connections, channels and threads

- A **connection** is a TCP socket: expensive. Use **one per process** (or a small number).
- A **channel** is a lightweight session inside a connection: cheap. Use many.
- **A channel is not thread-safe.** Two threads publishing or acking on the same channel corrupt its **delivery-tag** sequence, so acks land on the wrong messages. That was NorthStar's "unknown delivery tag" mystery: some messages were acknowledged without ever being processed.

**The everyday analogy:** a connection is one phone line into the building; channels are separate calls on a switchboard. Lines are expensive to install; calls are cheap. But two people talking on the same call at once garble each other's orders, and nobody on the other end can tell whose "yes" was whose.

**Edge cases and exceptions:**

- **Connection churn.** Opening a connection per publish (the classic serverless mistake) costs a TCP and TLS handshake each time and can exhaust broker file handles at peak. Keep connections long-lived.
- **A channel error closes the channel.** A `406` or `404` from one bad call closes the channel and returns its unacked messages. Code that keeps using a closed channel fails on every later call; recreate it.

Rule: **one channel per thread or per worker, never shared.** Hide that rule behind your shared library's API so nobody has to remember it.

### Dead-letter exchanges and the x-death audit trail

A queue can name a **dead-letter exchange** (`x-dead-letter-exchange`). A message is dead-lettered when it's:

| Reason (in `x-death`) | Cause |
|---|---|
| `rejected` | A consumer called `BasicNack(requeue: false)` |
| `expired` | Its TTL ran out before anyone consumed it |
| `maxlen` | The queue was full and its overflow mode dead-letters |
| `delivery_limit` | A quorum queue's redelivery cap was hit: a poison message |

When RabbitMQ dead-letters a message, it adds an **`x-death`** header: a list recording the original queue, the original exchange and routing key, the reason, a count and a timestamp. That's the richest failure audit trail of the three brokers. Service Bus gives you a reason and a description; Kafka gives you nothing unless you build it.

**The everyday analogy:** a post office's returned-letter section, if it stapled a slip to every envelope: "tried at this address, refused, three times, on these dates". You don't have to guess why it came back.

**QC-20417's parked copy.** After its last retry fails, the parked message's newest `x-death` entry says queue `pick.list.work`, reason `rejected`, with the original exchange `shipments` and routing key `shipment.eu.allocated`. Entries for the retry tiers' expirations can sit below it, so the header reads like the message's travel history (how republished copies carry earlier entries has changed between versions; check yours).

Unlike Service Bus, dead-lettering in RabbitMQ is **not automatic**. You wire the dead-letter exchange and its parking queue yourself. A few lines of topology buy you an excellent audit trail.

> **Boundary check:** dead-lettering on quorum queues is **at-most-once** by default: if the dead-letter target is unavailable at that moment, the message can be lost. RabbitMQ offers an at-least-once dead-letter strategy for quorum queues, which requires `overflow: reject-publish` (check the docs for your version). Use it for business queues.

**Edge cases and exceptions:**

- **The DLX doesn't exist.** If `x-dead-letter-exchange` names an exchange nobody declared, dead-lettered messages are silently dropped. Declare it in the same topology code, and test it.
- **Dead-letter cycles.** A message dead-lettered round a loop back to the same queue with no rejection in between is dropped by the broker to stop infinite cycles. The TTL retry trick avoids this because each round includes a real consumer rejection or republish.

### Delayed retry: the TTL trick, and the plugin

Core RabbitMQ has no "deliver this in 30 seconds". The standard idiom uses two features you already know:

1. Next to the work queue `pick.list.work`, declare a queue `pick.list.work.retry.30s` with `x-message-ttl: 30000` and **no consumer**.
2. Point its dead-lettering **straight back at the work queue**: dead-letter exchange `""` (the default exchange) and `x-dead-letter-routing-key: pick.list.work`.
3. To retry a message later, publish a copy into the retry queue and ack the original.
4. Thirty seconds later the TTL expires, the message is dead-lettered, and it lands **back in `pick.list.work`**, and only there.

Delayed retry, with no scheduler and no timer service. For **exponential backoff**, declare several retry queues per work queue with increasing TTLs (`.retry.30s`, `.retry.5m`, `.retry.30m`) and pick one based on an `x-retry-count` header.

**The everyday analogy:** a "try again later" tray with an egg timer. You put the failed job in the tray, the timer rings after 30 seconds, and the job slides back into the in-tray. One tray per timer length, so a 30-second job never waits behind a 30-minute one.

> **Watch out!** Many tutorials (including older versions of QuickCart's own notes) dead-letter the retry queue back into the **main exchange**. That has two bugs. First, a dead-lettered message keeps the routing key it was published to the retry queue with, which is the retry queue's name, so it no longer matches the original bindings. Second, even with the right key, it's routed to **every** queue bound to that key, so a retry for the pick-list worker also lands in customs and audit a second time. One retry queue per work queue, dead-lettering straight back to that queue, avoids both.

```mermaid
flowchart TB
  X["Exchange: shipments"]
  W["Queue: pick.list.work<br/>quorum, x-delivery-limit 5"]
  C["Consumer"]
  R["Queue: pick.list.work.retry.30s<br/>TTL 30s, no consumer"]
  D["Exchange: warehouse.dlx<br/>fanout"]
  P["Queue: warehouse.parked<br/>humans read this"]
  X --> W --> C
  C -->|"transient failure<br/>republish, retry-count plus 1"| R
  R -->|"TTL expires<br/>dead-letters to pick.list.work only"| W
  C -->|"permanent failure or out of retries<br/>nack, requeue false"| D
  D --> P
```

There's also a community plugin, **`rabbitmq_delayed_message_exchange`**, which adds a delayed exchange type. It's convenient but has real limits: delayed messages are held on a single node rather than replicated, so a node loss can lose them, and it's not designed for millions of pending messages. Check it's compatible with your 4.x version before relying on it. For anything business-critical, QuickCart uses the TTL queues.

**How long until QC-20417 is parked?** With the consumer's tiers (30 s, 30 s, 5 m, 5 m, 30 m), a message that fails every time is retried five times over about 41 minutes, then parked on the sixth failure. If the warehouse API recovers at minute 8, the third retry at about minute 6 still fails, and the fourth, about 11 minutes in, succeeds.

> **Boundary check:** TTL expiry only happens at the **head** of a queue. A queue where every message has the same TTL works perfectly; a queue where messages carry different per-message TTLs can hold a 30-second message behind a 30-minute one. That's why each delay gets its own queue.

**Edge cases and exceptions:**

- **Retries reorder messages.** A retried message goes to the back of the work queue, behind newer ones. If order matters per order ID, TTL retry breaks it; park instead, or use a design that keeps order ([Chapter 8](#messaging-failures/h-the-wedged-partition-skip-park-or-stop-the-line)).
- **Retry queues need bounds too.** A downstream outage sends everything into `.retry.30m`. Bound retry queues with the same policy, or they become the next Thursday.

> **Mini-challenge:** Tarun changes the retry tiers to 1 s, 1 s, 1 s, 1 s, 1 s "so customers aren't kept waiting". The warehouse API goes down for 10 minutes during a busy hour. What happens?
>
> <details><summary>Answer</summary>
>
> Every failing message burns through five retries in about 5 seconds and lands in the parking queue. Within a minute or two, nearly everything published during the outage is parked, so recovery needs a human-run replay instead of happening by itself. Retry tiers should span the outages you expect to recover from on their own; that's why QuickCart's tiers reach 30 minutes.
>
> </details>

### consumer_timeout: the broker hangs up on slow consumers

If a consumer holds an unacknowledged message longer than **`consumer_timeout`** (30 minutes by default), the broker **cancels that consumer** and returns its messages to the queue. The nasty part is that the client library often doesn't make this obvious. The pod stays up, logs nothing alarming, and consumes nothing. Dashboards show a growing queue with **zero consumers** next to perfectly healthy pods.

**The everyday analogy:** a restaurant that releases your table if you haven't ordered within 30 minutes. Fair enough, unless you were still reading the menu and nobody told you the table had gone.

Two defences:
1. Set `consumer_timeout` to match your real worst-case handler time.
2. Handle the consumer-cancelled event in code: log it, and **exit the process** so Kubernetes restarts it cleanly.

> **Boundary check:** raising `consumer_timeout` to hours hides stuck handlers and keeps messages locked away from healthy consumers. If a job genuinely takes longer than about 30 minutes, ack it early into your own job store and track progress there, rather than holding a message open.

**Edge cases and exceptions:**

- **Per-queue overrides.** Newer versions let you set the timeout per queue through a policy or argument (check yours). Long-running PDF queues can get a longer limit without loosening it everywhere.

Here's the difference that second defence makes:

```mermaid
sequenceDiagram
  participant B as RabbitMQ broker
  participant C as Consumer pod
  participant K as Kubernetes
  B->>C: deliver a message, now unacked
  Note over C: the handler is stuck past consumer_timeout, 30 minutes by default
  B->>C: cancel this consumer
  B->>B: return its unacked messages to the queue
  alt cancellation not handled
    Note over C: pod stays up, logs nothing alarming, consumes nothing
    Note over B: queue grows with zero consumers
  else cancellation handled
    C->>C: log it and exit the process
    K->>C: restart the pod
    C->>B: reconnect and consume again
  end
```

### Clustering, quorum and rolling restarts

- Run **3 or 5 nodes**, always an odd number, because quorum queues need a majority. Beyond about 7, run separate clusters rather than growing one.
- Spread nodes across **availability zones**.
- **Never stretch one cluster across regions.** Inter-node latency causes false partitions. Connect regions with **federation** (links exchanges or queues between independent clusters and tolerates latency) or **shovel** (moves messages from A to B; ideal for migrations and replaying dead letters).
- **Restart one node at a time.** A quorum queue with three replicas needs two alive. Restart all five at once and every queue loses its majority simultaneously.

**The everyday analogy:** a committee that needs a quorum to vote. Send three of five members on the same coffee break and the committee can't decide anything, however good the remaining two are.

> **Boundary check:** spreading three nodes across three zones survives one zone outage, not two. And an AKS node-pool upgrade drains nodes on its own schedule; without a PodDisruptionBudget of `maxUnavailable: 1`, it can take two RabbitMQ pods at once.

**Edge cases and exceptions:**

- **Zonal disks pin pods.** Azure managed disks are zonal, so a RabbitMQ pod can only restart in the zone where its disk lives. Keep spare capacity in each zone, not just in the cluster.

> **Mini-challenge:** During a planned AKS upgrade, two of NorthStar's three RabbitMQ pods are evicted at the same time. What happens to publishers and to the messages already in `pick.list.work`?
>
> <details><summary>Answer</summary>
>
> With one of three replicas left, quorum queues have no majority. Publishes to them fail or time out, and consumers get nothing, for as long as the second pod is down. The messages are safe on disk and reappear when a majority returns. A PodDisruptionBudget with `maxUnavailable: 1` would have made the upgrade wait for each pod to rejoin before evicting the next.
>
> </details>

### A queue is a working set, not an archive

Thursday's real root cause wasn't a missing setting. It was a **design mistake**: a requirement to "keep telemetry for replay" had been implemented as a queue nobody consumed. Queues are built to be **empty most of the time**. Thousands of messages is normal; tens of millions is an emergency.

| You need | Use |
|---|---|
| Work that's done once and deleted | A quorum queue |
| A few days of replay inside RabbitMQ | A stream |
| Months or years of retention, many readers | Kafka or Event Hubs ([Chapter 5](#messaging-kafka)) |

---

## How Service Bus, Kafka and RabbitMQ handle it

Every concept above exists in some form in all three brokers, but each makes a different trade-off.

**One request, three brokers.** Fraud wants "high-value EU shipments" without touching Shipping:

- **RabbitMQ:** fraud declares `fraud.review` and binds it to `shipment.eu.*`. Done in minutes, by the fraud team. "High value" still needs the publisher to put a value in a header or the key, or fraud filters in code.
- **Service Bus:** a new subscription on the `shipments` topic with a SQL filter on `region = 'eu' AND value > 500`. Filters can read properties, so "high value" is possible, but the subscription is created through the platform team's Bicep.
- **Kafka:** fraud consumes the whole `shipments` topic and discards everything except EU high-value events in its own code. Easiest to start; it reads and pays for every message.

| Concept | RabbitMQ | Azure Service Bus | Kafka / Event Hubs |
|---|---|---|---|
| **Routing** | **Best of the three.** Four exchange types, wildcard patterns, exchange chains; consumers add bindings themselves | Topic subscriptions with **SQL or correlation filters**, managed on the topic | **None.** Consumers read the whole topic and filter in code, or you split into more topics |
| **Settlement** | Ack / nack / nack-requeue | Complete / Abandon / DeadLetter / **Defer** (four outcomes) | Commit an offset: everything before it is "done" |
| **Prefetch** | A throughput setting; **unlimited by default** | A **correctness** risk: prefetched messages hold locks that can expire. Start at 0. | `max.poll.records` and fetch sizes: batching, not locking |
| **Delayed retry** | TTL queue trick, or a plugin | **Native** scheduled messages and abandon-with-delivery-count | Retry topics per delay tier, built by you |
| **Dead-lettering** | Dead-letter exchange you wire, with the `x-death` audit trail | **Built in** per entity, with reason and description | **You build it** (a DLQ topic plus headers) |
| **Back-pressure** | Memory/disk alarms **block publishers cluster-wide**; bounded queues contain it | Throttling (`ServerBusy`) per namespace; entity size quotas | Producers rarely blocked; the problem shows up as **consumer lag** and disk |
| **Replay** | Streams only | **None.** Completed means deleted. | **Excellent.** Reset offsets and read again. |
| **Ordering** | Per queue with one consumer; consistent-hash exchange plugin or super streams for keyed ordering | Per **session** (`SessionId`); costs concurrency | Per **partition** by key; free, but capped by partition count |
| **Priority** | **Yes** | No; use separate queues | No; use separate topics |
| **Request/reply** | **Native** (`ReplyTo`, `CorrelationId`, direct reply-to) | Possible with sessions and reply queues | Awkward; not its shape |
| **Replication** | Raft (quorum queues, streams) | Managed by Azure | In-sync replicas, `acks=all` + `min.insync.replicas` |
| **Consumer ceiling** | **None.** Any number of consumers per queue. | None, unless sessions | **Partition count** |
| **Latency** (rough, repo load tests) | **p99 \~5–15 ms** | p99 \~100–200 ms | p99 \~10–50 ms |
| **Managed on Azure** | No first-party service | **It's only managed** | Event Hubs (Kafka protocol), Confluent Cloud |

### When RabbitMQ is the right call

- **Task queues and background jobs.** PDF generation, image resizing, label printing. Handlers that take minutes are fine. On Kafka, long handlers fight `max.poll.interval.ms` and cause rebalance loops.
- **Routing that changes without redeploys.** A cross-team integration bus where consumers come and go.
- **Priority work.** Paid-tier or urgent jobs jumping the line.
- **Request/reply.** Synchronous-feeling calls over asynchronous transport.
- **Lowest latency.** Single-digit milliseconds end to end.
- **Portability.** On-premises warehouses, edge sites, any cloud, a laptop. NorthStar's warehouses run RabbitMQ on-site for exactly this reason.

### When it isn't

- **Long retention or replay.** Streams help; Kafka is better.
- **Sustained throughput above \~50k msg/sec.** Possible with effort, but it's fighting the product.
- **Many independent readers of the same data.** Every bound queue is a **full copy**, so ten readers means ten copies in memory and on disk. Kafka's fan-out is nearly free.
- **Nobody owns operations.** On Azure you run it yourself. Memory watermarks, partitions, prefetch and queue-depth discipline are ongoing work.

> **Boundary check:** "fastest" and "best router" are true per message and per binding. They don't make RabbitMQ the right choice for a workload that needs a week of replay or a dozen independent readers, where its copy-per-queue model costs more than a log.

### The honest one-liners

> **RabbitMQ** is the best router and task queue of the three, and it is **not a log**.
> **Service Bus** is the managed workhorse for business commands, and it is **not a log** either.
> **Kafka** is the log, and it is a poor job queue.

The same one-liners on two axes. The placements are judgement calls from the table above, not measurements:

```mermaid
quadrantChart
  title Routing against replay
  x-axis No replay --> Full replay
  y-axis No broker routing --> Rich broker routing
  quadrant-1 Nobody does both well
  quadrant-2 Routers and task queues
  quadrant-3 Simple queues
  quadrant-4 Logs
  RabbitMQ: [0.28, 0.92]
  Service Bus: [0.12, 0.62]
  Kafka and Event Hubs: [0.8, 0.1]
```

[Chapter 7](#messaging-choosing) turns those one-liners into a decision.

---

> **Mini-challenge:** Meghna wants every shipment event available for a nightly analytics job **and** replayable for the last 7 days. Jayant suggests binding a new `analytics.all` quorum queue with `#`. What do you recommend?
>
> <details><summary>Answer</summary>
>
> Not a quorum queue. Data that sits waiting for a nightly job is the Thursday design again: a queue used as an archive, growing all day. For a few days of replay inside RabbitMQ, a stream bound with `#` works, since reading doesn't delete and retention is by age or size. If analytics is the start of a bigger replay need, bridge the events to Event Hubs or Kafka ([Chapter 5](#messaging-kafka)) and keep RabbitMQ for routing work.
>
> </details>

## The Azure and C# implementation

### Azure architecture at a glance

Here's NorthStar's RabbitMQ estate after the clean-up, running on Azure. Every box with an icon is a real Azure service, shown with Microsoft's official architecture icon. Click **Enlarge** to see it full screen.

```mermaid
flowchart TB
  subgraph CLUSTER["NorthStar cluster"]
    AKSN["AKS<br/>nodes across 3 availability zones"]
    OP["RabbitMQ Cluster Operator"]
    RQ["RabbitMQ 4<br/>3 nodes, quorum queues"]
    AKSN --- OP --> RQ
  end
  WMS["Warehouse services"] -->|"publisher confirms"| RQ
  RQ --> PK["Pickers<br/>prefetch 20, manual ack"]
  RQ -.->|"dead-letter exchange"| PARK["Parked queue and triage"]
  KV["Key Vault<br/>broker credentials"] -.-> WMS
  RQ -->|"Prometheus metrics"| GF["Managed Grafana"]
  RQ -.->|"bridge, Chapter 10"| SB["Service Bus"]
```

### Where RabbitMQ lives on Azure

Azure has no first-party managed RabbitMQ, so you choose how to run it:

| Option | Ops burden | When to choose it | Watch out |
|---|---|---|---|
| **AKS + RabbitMQ Cluster Operator** | Medium | **QuickCart's choice.** Kubernetes-native lifecycle: scaling, rolling upgrades, TLS | You own upgrades, backups and capacity |
| **+ Messaging Topology Operator** | Low extra | Declare queues, exchanges, bindings, policies and users as Kubernetes resources in Git | Keep topology out of the management UI |
| **Helm chart (e.g. Bitnami)** | Medium | Quick start for one or two clusters | Bitnami changed its free image and chart terms in 2025; check current terms before depending on them |
| **Virtual machines** | High | Legacy estates; no Kubernetes | Patching, Erlang upgrades and clustering by hand |
| **Hosted RabbitMQ provider** (e.g. CloudAMQP, via Azure Marketplace; check availability) | Near zero | Small teams that want RabbitMQ semantics without running it | Plan limits, region choice, data residency |

**Licensing.** RabbitMQ is open source under the **Mozilla Public License 2.0**, with no per-node fees. Broadcom (formerly VMware) sells a commercial edition, Tanzu RabbitMQ, with support and extra features. Prices aren't public.

> **Boundary check:** running RabbitMQ yourself means you own what Service Bus gives you for free: patching, Erlang and RabbitMQ upgrades, backups of definitions, capacity, certificates and on-call. Budget the people, not just the VMs.

QuickCart's target layout for the NorthStar estate:

```mermaid
flowchart TB
  subgraph AKS["AKS cluster, 3 availability zones, private"]
    subgraph RMQ["RabbitmqCluster: northstar, 3 nodes"]
      N1["Node zone 1"]
      N2["Node zone 2"]
      N3["Node zone 3"]
    end
    OP["Cluster Operator<br/>and Topology Operator"]
    W["Warehouse workers<br/>prefetch 20"]
    S["Shipping bridge<br/>publisher confirms"]
  end
  DISK["Azure managed disks<br/>Premium SSD, per node"]
  PROM["Azure Monitor<br/>managed Prometheus and Grafana"]
  KV["Key Vault<br/>TLS certs and secrets"]
  OP --> RMQ
  W --> RMQ
  S --> RMQ
  RMQ --> DISK
  RMQ -->|"rabbitmq_prometheus plugin<br/>port 15692"| PROM
  KV -.->|"CSI secret store"| RMQ
```

The cluster, as code with the Cluster Operator (shape only; check the CRD fields for your operator version):

```yaml
apiVersion: rabbitmq.com/v1beta1
kind: RabbitmqCluster
metadata:
  name: northstar
  namespace: messaging
spec:
  replicas: 3                         # odd: quorum queues need a majority
  image: rabbitmq:4-management        # pin an exact version in production
  resources:
    requests: { cpu: "2", memory: 8Gi }
    limits:   { cpu: "4", memory: 8Gi }
  persistence:
    storageClassName: managed-csi-premium
    storage: 200Gi
  service:
    type: ClusterIP                   # never expose AMQP or the UI publicly
  affinity:                           # one node per availability zone
    podAntiAffinity:
      requiredDuringSchedulingIgnoredDuringExecution:
        - labelSelector:
            matchLabels: { app.kubernetes.io/name: northstar }
          topologyKey: topology.kubernetes.io/zone
  rabbitmq:
    additionalPlugins: [rabbitmq_prometheus, rabbitmq_shovel, rabbitmq_shovel_management]
    additionalConfig: |
      default_queue_type = quorum
      vm_memory_high_watermark.relative = 0.6
      disk_free_limit.absolute = 8GB
      consumer_timeout = 1800000
      heartbeat = 30
```

The queue and the guard rail, as Topology Operator resources:

```yaml
apiVersion: rabbitmq.com/v1beta1
kind: Queue
metadata: { name: pick-list-work, namespace: messaging }
spec:
  name: pick.list.work
  vhost: /warehouse
  type: quorum
  durable: true
  arguments:
    x-dead-letter-exchange: warehouse.dlx
    x-delivery-limit: 5
  rabbitmqClusterReference: { name: northstar }
---
# A policy bounds EVERY queue in the vhost, including ones somebody forgets.
apiVersion: rabbitmq.com/v1beta1
kind: Policy
metadata: { name: bound-every-queue, namespace: messaging }
spec:
  name: bound-every-queue
  vhost: /warehouse
  pattern: ".*"
  applyTo: queues
  definition:
    max-length: 1000000
    overflow: reject-publish
  rabbitmqClusterReference: { name: northstar }
```

> **Aha!** A **policy** applies to every matching queue, including the one a future engineer declares without thinking about limits. That's how you make "every queue is bounded" true by default instead of true by discipline.

> **Watch out!** Arguments set when a queue is declared (`x-max-length`) win over policy values for that queue, and re-declaring a queue with *different* arguments fails with a channel error. Pick one place for each setting, and keep it in Git.

### Topology as code

**The algorithm, in plain English:**
1. Declare exchanges first: the main topic exchange, the dead-letter fanout exchange.
2. Declare quorum queues with a dead-letter exchange, a delivery limit and a length bound.
3. Bind each queue with a routing-key **pattern**, never an exact one-off key unless you mean it.
4. Declare the parking queue and bind it to the dead-letter exchange.
5. Declare the retry queues, one set per work queue: TTL, no consumer, dead-lettering through the default exchange straight back to their own work queue.
6. Run this at startup and in CI. Declaring is idempotent, but declaring the **same name with different arguments** throws a `406 PRECONDITION_FAILED` and kills the channel, so a CI test catches drift before production does.

**Edge cases and exceptions:**

- **Changing a queue's arguments.** You can't redeclare `pick.list.work` with a new `x-delivery-limit`. Either move the setting into a policy (policies can change live) or create a new queue, bind it, and shovel the old one across.

```csharp
// Shape only — check names against the RabbitMQ.Client version you install (v7+, async API).
using RabbitMQ.Client;

public static class WarehouseTopology
{
    public const string Exchange = "shipments";
    public const string DeadLetterExchange = "warehouse.dlx";
    public const string ParkedQueue = "warehouse.parked";

    public static async Task DeclareAsync(IChannel ch, CancellationToken ct)
    {
        // Step 1
        await ch.ExchangeDeclareAsync(Exchange, ExchangeType.Topic, durable: true, autoDelete: false, cancellationToken: ct);
        await ch.ExchangeDeclareAsync(DeadLetterExchange, ExchangeType.Fanout, durable: true, autoDelete: false, cancellationToken: ct);

        // Step 2
        var work = new Dictionary<string, object?>
        {
            ["x-queue-type"] = "quorum",
            ["x-dead-letter-exchange"] = DeadLetterExchange,
            ["x-delivery-limit"] = 5,             // poison messages park themselves
            ["x-max-length"] = 1_000_000,         // bounded...
            ["x-overflow"] = "reject-publish",    // ...and loud when full
        };

        // Step 3: patterns, not one-off keys
        foreach (var (queue, pattern) in new[]
        {
            ("pick.list.work",   "shipment.*.allocated"),
            ("eu.customs.work",  "shipment.eu.*"),
            ("audit.all",        "#"),
        })
        {
            await ch.QueueDeclareAsync(queue, durable: true, exclusive: false, autoDelete: false, arguments: work, cancellationToken: ct);
            await ch.QueueBindAsync(queue, Exchange, pattern, cancellationToken: ct);
        }

        // Step 4
        await ch.QueueDeclareAsync(ParkedQueue, durable: true, exclusive: false, autoDelete: false,
            arguments: new Dictionary<string, object?> { ["x-queue-type"] = "quorum" }, cancellationToken: ct);
        await ch.QueueBindAsync(ParkedQueue, DeadLetterExchange, routingKey: "", cancellationToken: ct);

        // Step 5: exponential backoff tiers, one set per work queue
        foreach (var workQueue in new[] { "pick.list.work", "eu.customs.work" })
        foreach (var (tier, ttlMs) in RetryTiers)
        {
            await ch.QueueDeclareAsync($"{workQueue}.retry.{tier}", durable: true, exclusive: false, autoDelete: false,
                arguments: new Dictionary<string, object?>
                {
                    ["x-queue-type"] = "quorum",
                    ["x-message-ttl"] = ttlMs,
                    ["x-dead-letter-exchange"] = "",               // the default exchange...
                    ["x-dead-letter-routing-key"] = workQueue,     // ...routes back to THIS work queue only
                }, cancellationToken: ct);
        }
    }

    public static readonly (string Tier, int TtlMs)[] RetryTiers = [("30s", 30_000), ("5m", 300_000), ("30m", 1_800_000)];
}
```

### The publisher

**The algorithm, in plain English:**
1. One connection per process, created once. Connect to **all** nodes, not one.
2. Turn on automatic recovery and heartbeats, so half-dead connections are noticed.
3. Create the channel **with publisher confirms enabled**; confirms are per channel and requested at creation.
4. Publish to an **exchange** with a hierarchical routing key, never to a queue.
5. Set `mandatory: true`, and treat a returned message as a production defect: alert on it.
6. Mark the message persistent, and give it a **deterministic** `MessageId` (`QC-20417:allocate-shipment`) for consumer idempotency.
7. Never publish on one channel from two threads at once; serialise with a lock or use one channel per worker.
8. If the broker nacks or returns the message, **throw**. Never tell the caller it worked.
9. On the order path, call this from the **outbox relay** ([Chapter 3](#messaging-outbox)), not from the request handler.

```csharp
// Shape only — RabbitMQ.Client v7+ async API.
using System.Text.Json;
using RabbitMQ.Client;
using RabbitMQ.Client.Events;
using RabbitMQ.Client.Exceptions;

public sealed record AllocateShipment(string OrderId, string Region, string WarehouseId, int Lines);

public sealed class ShipmentPublisher : IAsyncDisposable
{
    private readonly IConnection _conn;
    private readonly IChannel _ch;
    private readonly SemaphoreSlim _lock = new(1, 1);   // step 7
    private readonly ILogger _log;

    private ShipmentPublisher(IConnection conn, IChannel ch, ILogger log) { _conn = conn; _ch = ch; _log = log; }

    public static async Task<ShipmentPublisher> CreateAsync(string[] hosts, ILogger log, CancellationToken ct)
    {
        var factory = new ConnectionFactory
        {
            VirtualHost = "/warehouse",
            UserName = Environment.GetEnvironmentVariable("RABBIT_USER")!,
            Password = Environment.GetEnvironmentVariable("RABBIT_PASSWORD")!,   // from Key Vault via CSI, never in code
            AutomaticRecoveryEnabled = true,                                     // step 2
            TopologyRecoveryEnabled = true,
            RequestedHeartbeat = TimeSpan.FromSeconds(30),
            ClientProvidedName = $"shipping-bridge-{Environment.MachineName}",
            Ssl = new SslOption { Enabled = true, ServerName = "northstar.messaging.svc" },
        };

        // Step 1: all nodes, so one node down isn't an outage you built yourself
        var endpoints = hosts.Select(h => new AmqpTcpEndpoint(h, 5671, factory.Ssl)).ToList();
        var conn = await factory.CreateConnectionAsync(endpoints, ct);

        // Step 3
        var ch = await conn.CreateChannelAsync(
            new CreateChannelOptions(publisherConfirmationsEnabled: true,
                                     publisherConfirmationTrackingEnabled: true), ct);

        var publisher = new ShipmentPublisher(conn, ch, log);
        ch.BasicReturnAsync += publisher.OnReturnedAsync;                       // step 5
        await WarehouseTopology.DeclareAsync(ch, ct);
        return publisher;
    }

    public async Task PublishAsync(AllocateShipment cmd, string correlationId, CancellationToken ct)
    {
        var props = new BasicProperties
        {
            Persistent = true,                                                   // step 6
            MessageId = $"{cmd.OrderId}:allocate-shipment",                      // deterministic
            CorrelationId = correlationId,                                       // trace across async hops
            Type = nameof(AllocateShipment),
            ContentType = "application/json",
            Headers = new Dictionary<string, object?> { ["schema-version"] = 1, ["x-retry-count"] = 0 },
        };

        await _lock.WaitAsync(ct);
        try
        {
            // Steps 4 and 5: exchange + pattern-friendly key + mandatory.
            // With confirmation tracking on, this await completes only after the broker confirms.
            await _ch.BasicPublishAsync(
                exchange: WarehouseTopology.Exchange,
                routingKey: $"shipment.{cmd.Region}.allocated",
                mandatory: true,
                basicProperties: props,
                body: JsonSerializer.SerializeToUtf8Bytes(cmd),
                cancellationToken: ct);
        }
        catch (PublishException ex)
        {
            // Step 8: nacked or unroutable. NOT stored. The outbox row stays unsent and is retried.
            _log.LogError(ex, "Publish failed for {MessageId} (returned={Returned})", props.MessageId, ex.IsReturn);
            throw;
        }
        finally { _lock.Release(); }
    }

    private Task OnReturnedAsync(object sender, BasicReturnEventArgs e)
    {
        // A binding typo or a missing queue. Treat as an incident, not a warning.
        _log.LogCritical("UNROUTABLE {Exchange}/{Key}: {Code} {Text} id={Id}",
            e.Exchange, e.RoutingKey, e.ReplyCode, e.ReplyText, e.BasicProperties.MessageId);
        return Task.CompletedTask;
    }

    public async ValueTask DisposeAsync()
    {
        await _ch.CloseAsync();       // waits for outstanding confirms
        await _conn.CloseAsync();
        _lock.Dispose();
    }
}
```

Here are the three ways a publish can end, and what the outbox relay sees in each:

```mermaid
sequenceDiagram
  participant O as Outbox relay
  participant P as ShipmentPublisher
  participant X as Broker, exchange shipments
  participant Q as Queue pick.list.work
  O->>P: PublishAsync AllocateShipment for QC-20417
  P->>X: publish shipment.eu.allocated, mandatory, persistent
  alt a binding matches
    X->>Q: route a copy
    Note over X,Q: stored on a majority of replicas
    X-->>P: confirm
    P-->>O: returns normally
    O->>O: mark the outbox row sent
  else no binding matches
    X-->>P: basic.return 312 NO_ROUTE
    P-->>O: PublishException, the row stays unsent
  else the broker nacks
    X-->>P: nack
    P-->>O: PublishException, the row stays unsent
  end
```

> **Try this yourself:** comment out `mandatory: true`, publish with a routing key nobody binds (`shipment.mars.allocated`), and watch the publish "succeed". Put it back, and watch `OnReturnedAsync` fire. That one flag is the difference between a log line and six lost hours.

**Edge cases and exceptions:**

- **One publish at a time.** The lock plus an awaited confirm means one message in flight per publisher. At 5 ms per confirm (illustrative), that's about 200 messages a second. Enough for the Shipping bridge; for more, publish a batch and await all its confirms together, or use several channels.
- **Blocked connections.** When the memory alarm fires, `BasicPublishAsync` simply waits. Without a cancellation token with a timeout, the relay hangs silently. Pass a token, and log the connection's blocked event.

### The consumer

**The algorithm, in plain English:**
1. Set **prefetch** with `global: false` (per consumer). Start at 20.
2. Consume with **manual acknowledgement** (`autoAck: false`).
3. Check the **idempotency key** first. Redelivery after every reconnect is normal, so duplicates are normal ([Chapter 2](#messaging-delivery)).
4. Do the work, record it as processed, **then** ack, in that order.
5. Choose the failure path on purpose:
   - can never succeed (bad JSON, unknown version) → `nack(requeue: false)` → parked;
   - transient and under the retry ceiling → publish a copy to the right **retry queue** with `x-retry-count + 1`, **then** ack the original;
   - out of retries → `nack(requeue: false)` → parked.
6. Watch for the broker **cancelling** the consumer (`consumer_timeout`): log it and exit so Kubernetes restarts the pod.
7. On shutdown: cancel the consumer, let in-flight work finish, then close.
8. Create **one channel per consumer**. Never share it across threads.

The failure paths in steps 3 to 5, as a decision tree:

```mermaid
flowchart TB
  D["Delivery from pick.list.work<br/>prefetch 20, manual ack"] --> S{"MessageId already<br/>processed?"}
  S -->|"yes"| A1["Ack, nothing else"]
  S -->|"no"| J{"Body parses?"}
  J -->|"no"| PARK["Nack, requeue false<br/>dead-lettered to warehouse.parked"]
  J -->|"yes"| W{"Pick list created?"}
  W -->|"yes"| A2["Record MessageId, then ack"]
  W -->|"no, it threw"| T{"Transient and x-retry-count<br/>still under 5?"}
  T -->|"yes"| R["Publish a copy to the next retry tier<br/>30s, 30s, 5m, 5m, then 30m"]
  R --> A3["Ack the original<br/>after the copy is confirmed"]
  T -->|"no"| PARK
```

```csharp
// Shape only — RabbitMQ.Client v7+ async API.
public sealed class PickListConsumer(IConnection conn, IIdempotencyStore seen, IHostApplicationLifetime life,
                                     ILogger<PickListConsumer> log) : BackgroundService
{
    private const string Queue = "pick.list.work";
    private const int MaxRetries = 5;
    // Attempt 1-2 wait 30s, 3-4 wait 5m, 5 waits 30m. Queues declared in WarehouseTopology.
    private static readonly string[] RetryTiers =
        [$"{Queue}.retry.30s", $"{Queue}.retry.30s", $"{Queue}.retry.5m", $"{Queue}.retry.5m", $"{Queue}.retry.30m"];

    protected override async Task ExecuteAsync(CancellationToken stop)
    {
        // Step 8: this consumer's own channel
        var ch = await conn.CreateChannelAsync(new CreateChannelOptions(
            publisherConfirmationsEnabled: true, publisherConfirmationTrackingEnabled: true), stop);

        // Step 1
        await ch.BasicQosAsync(prefetchSize: 0, prefetchCount: 20, global: false, cancellationToken: stop);

        var consumer = new AsyncEventingBasicConsumer(ch);
        consumer.ReceivedAsync += (_, ea) => HandleAsync(ch, ea, stop);

        // Step 6: fires when the broker cancels us (e.g. consumer_timeout). Check the event name in your client version.
        consumer.UnregisteredAsync += (_, _) =>
        {
            log.LogCritical("Consumer on {Queue} was cancelled by the broker; exiting so the pod restarts", Queue);
            life.StopApplication();
            return Task.CompletedTask;
        };

        // Step 2
        var tag = await ch.BasicConsumeAsync(Queue, autoAck: false, consumer: consumer, cancellationToken: stop);

        try { await Task.Delay(Timeout.Infinite, stop); }
        catch (OperationCanceledException) { }
        finally
        {
            // Step 7
            await ch.BasicCancelAsync(tag);
            await Task.Delay(TimeSpan.FromSeconds(5));
            await ch.CloseAsync();
        }
    }

    private async Task HandleAsync(IChannel ch, BasicDeliverEventArgs ea, CancellationToken ct)
    {
        var id = ea.BasicProperties.MessageId ?? throw new InvalidOperationException("MessageId is required");
        var retries = RetryCount(ea.BasicProperties);
        try
        {
            // Step 3
            if (await seen.AlreadyProcessedAsync(id, ct))
            {
                await ch.BasicAckAsync(ea.DeliveryTag, multiple: false, ct);
                return;
            }

            var cmd = JsonSerializer.Deserialize<AllocateShipment>(ea.Body.Span)
                      ?? throw new JsonException("empty body");

            // Step 4: work, record, ack
            await CreatePickListAsync(cmd, ct);
            await seen.MarkProcessedAsync(id, ct);
            await ch.BasicAckAsync(ea.DeliveryTag, multiple: false, ct);
        }
        catch (OperationCanceledException) when (ct.IsCancellationRequested)
        {
            // Shutting down: neither ack nor nack. Closing the channel returns the message to the queue.
        }
        catch (JsonException ex)
        {
            log.LogError(ex, "Unparseable {Id}: parking", id);                   // never retry garbage
            await ch.BasicNackAsync(ea.DeliveryTag, multiple: false, requeue: false, ct);
        }
        catch (Exception ex) when (IsTransient(ex) && retries < MaxRetries)
        {
            log.LogWarning(ex, "Attempt {N} failed for {Id}: delayed retry via {Tier}", retries + 1, id, RetryTiers[retries]);
            await RepublishToRetryAsync(ch, ea, RetryTiers[retries], retries + 1, ct);
            await ch.BasicAckAsync(ea.DeliveryTag, multiple: false, ct);         // ack AFTER the retry copy is confirmed
        }
        catch (Exception ex)
        {
            log.LogError(ex, "Giving up on {Id} after {N} attempts: parking", id, retries);
            await ch.BasicNackAsync(ea.DeliveryTag, multiple: false, requeue: false, ct);
        }
    }

    private static async Task RepublishToRetryAsync(IChannel ch, BasicDeliverEventArgs ea, string tier, int next, CancellationToken ct)
    {
        var headers = new Dictionary<string, object?>(ea.BasicProperties.Headers ?? new Dictionary<string, object?>())
        {
            ["x-retry-count"] = next,
            ["x-original-routing-key"] = ea.RoutingKey,
        };
        var props = new BasicProperties
        {
            Persistent = true,
            MessageId = ea.BasicProperties.MessageId,          // same identity, so dedupe still works
            CorrelationId = ea.BasicProperties.CorrelationId,
            Type = ea.BasicProperties.Type,
            ContentType = ea.BasicProperties.ContentType,
            Headers = headers,
        };
        // Default exchange "" routes straight to the queue named in the routing key.
        // When the TTL expires, the retry queue dead-letters to "" with routing key
        // "pick.list.work", so the message comes back to THIS queue only, not to every
        // queue bound on the shipments exchange.
        await ch.BasicPublishAsync("", tier, mandatory: true, basicProperties: props, body: ea.Body, cancellationToken: ct);
    }

    private static int RetryCount(IReadOnlyBasicProperties p) =>
        p.Headers?.TryGetValue("x-retry-count", out var v) == true
            ? v switch { int i => i, long l => (int)l, _ => 0 }
            : 0;

    private static bool IsTransient(Exception ex) => ex is TimeoutException or HttpRequestException;
    private static Task CreatePickListAsync(AllocateShipment cmd, CancellationToken ct) => Task.CompletedTask;
}
```

> **Watch out!** Test the retry path in CI, end to end: fail a message on purpose, wait for the TTL, and assert it comes back to **this** queue exactly once and to no other queue. A retry that dead-letters into the main exchange instead (the common mistake) either loses its routing key or duplicates into every bound queue. The code also records `x-original-routing-key`, so a parked message can always be replayed to the right place.

**Edge cases and exceptions:**

- **Shutdown mid-message.** When the pod stops, the token is cancelled and the handler throws `OperationCanceledException`. The handler neither acks nor nacks it, so closing the channel returns the message to the queue for another pod, rather than parking a perfectly good message.
- **Two deliveries of one message at once.** After a reconnect, a redelivery can arrive while the first copy is still in a handler on another pod. "Check, then mark" lets both through. Make `MarkProcessedAsync` an insert that fails on a duplicate key, in the same transaction as the pick list.
- **Handlers run one at a time per channel by default.** The v7 client dispatches one delivery at a time unless you raise its consumer dispatch concurrency (check the option name). Prefetch 20 doesn't mean 20 in parallel.

> **Mini-challenge:** The warehouse API is down for 45 minutes. Using the consumer's tiers, what happens to a message first received at minute 0, and what would you change if outages like this are common?
>
> <details><summary>Answer</summary>
>
> It retries at about 0.5, 1, 6, 11 and 41 minutes, fails each time, and is parked at the sixth failure, around minute 41, a few minutes before the API recovers. Someone must replay it. If 45-minute outages are normal, add a longer tier (or two 30-minute tiers), or let the consumer pause consuming while a circuit breaker on the warehouse API is open, so messages wait in the queue instead of burning retries ([Chapter 8](#messaging-failures)).
>
> </details>

### Parked-queue triage and replay

**The algorithm, in plain English:**
1. **Look before you act.** Pull messages one at a time with `BasicGet`. Never attach a streaming consumer to a parking queue.
2. Read **`x-death`**: original queue, exchange, routing key, reason, count. (String values arrive as `byte[]`, which trips up everyone the first time.)
3. **Group by reason.** A thousand parked messages is usually one bug.
4. **Fix the cause first.** Replaying into an unfixed consumer refills the parking queue and burns an hour.
5. Replay to the **original queue** named in `x-death`, through the default exchange, so only the consumer that failed sees the message again. (Replaying to the original *exchange* would also re-deliver it to every other queue bound to that key.) Reset `x-retry-count`; keep the `MessageId`.
6. Ack the parked copy **only after** the replay publish is confirmed.

For bulk replay after a fix, a **shovel** does the same job without code, as long as each work queue has its own parking queue (which is worth doing once a vhost has more than a couple of work queues):

```bash
rabbitmqctl set_parameter shovel replay-picklist \
  '{"src-uri":"amqp:///warehouse","src-queue":"pick.list.parked",
    "dest-uri":"amqp:///warehouse","dest-queue":"pick.list.work",
    "dest-add-forward-headers":true,"ack-mode":"on-confirm",
    "src-delete-after":"queue-length"}'
```

`src-delete-after: queue-length` makes the shovel stop after moving what was there when it started. Without it, a message that fails again loops forever between the queues. Remove the shovel when you're done: `rabbitmqctl clear_parameter shovel replay-picklist`.

[Chapter 8](#messaging-failures) goes deeper on DLQ triage across all three brokers.

### Security: TLS, vhosts, permissions and Entra ID

| Layer | QuickCart's setting |
|---|---|
| **Transport** | TLS 1.2+ for clients **and** between nodes. AMQP on 5671 only; 5672 closed. |
| **Isolation** | One **vhost** per bounded context (`/warehouse`, `/returns`). Separate vhosts have separate exchanges, queues and permissions. |
| **Authorization** | Per-vhost permissions as three regexes: configure, write, read. The Shipping bridge can **write** to `shipments` and nothing else. |
| **Authentication** | Service identities via the **OAuth 2.0 plugin with Microsoft Entra ID** as the token issuer (RabbitMQ documents this setup; check the guide for your version). The app gets a token from Entra ID (for example with a managed identity) and presents it as the password, refreshing it before it expires. |
| **Defaults** | The `guest` user is **deleted**. (It can only connect from localhost anyway, which breaks every first Docker deployment.) |
| **Network** | `ClusterIP` services only, Kubernetes NetworkPolicy, private AKS. The management UI is reached by `kubectl port-forward`, **never** a public IP. |
| **Data** | Encrypt disks (Azure managed disks do by default); encrypt PII **in the payload**, because RabbitMQ has no message-level encryption. |
| **Compliance** | Entirely on you. There's no inherited certification as there is with Service Bus, a real cost difference that rarely appears in comparisons. |

**Edge cases and exceptions:**

- **Tokens expire; connections don't.** An Entra ID token presented at connect time expires, typically after an hour or so. A long-lived AMQP connection must refresh its credentials before then, or the broker closes it. Check how your client version supports updating the secret on an open connection.

### Monitoring: the alerts that would have caught both crises

Use the built-in **`rabbitmq_prometheus`** plugin (port 15692) and scrape it with **Azure Monitor managed Prometheus**, visualised in **Azure Managed Grafana**. **Never poll the management HTTP API** for machine monitoring: it aggregates across every queue and is expensive. On a cluster with tens of thousands of queues it can use more CPU than the actual traffic. The management API is for humans; the Prometheus endpoint is for machines.

| Alert | Expression (PromQL) | Why |
|---|---|---|
| **Publishers blocked** (page) | `sum(rabbitmq_connections_blocked) > 0` for 1m | Thursday's outage, from the app's point of view |
| **Memory near watermark** (page) | `100 * rabbitmq_process_resident_memory_bytes / rabbitmq_resident_memory_limit_bytes > 70` for 5m | The leading indicator: fires **before** the brake |
| **Queue has messages but no consumers** (page) | `rabbitmq_queue_consumers{queue=~".*\\.work"} == 0 and rabbitmq_queue_messages_ready > 0` for 5m | The forklift consumer at zero; the `consumer_timeout` cancellation |
| **Consumers starved** (ticket) | `avg by (queue)(rabbitmq_queue_consumer_utilisation) < 0.4` with backlog | Prefetch too low, or Tuesday's hoarding |
| **Queue not draining** (page) | `deriv(rabbitmq_queue_messages_ready[15m]) > 0 and rabbitmq_queue_messages_ready > 10000` | Growing and won't catch up |
| **Network partition** (page) | `sum(rabbitmq_cluster_partition_count) > 0` | Split brain |
| **Parked queue not empty** (ticket to owner) | `rabbitmq_queue_messages{queue=~".*parked"} > 0` for 15m | Poison messages need a human |
| **Unroutable messages** (page) | Counter from your `BasicReturn` handler `> 0` | Binding typos, missing queues |

Metric names change between plugin versions; check each expression against your cluster's `/metrics` output before trusting the alert.

**Thursday with these alerts.** Three days before the outage, the forklift consumer scaled to zero: "Queue has messages but no consumers" pages within 5 minutes. Ignore that, and "Queue not draining" pages once the backlog passes 10,000. Ignore that too, and "Memory near watermark" fires well before 13:52. Three chances, three days early, instead of 37 minutes of nothing shipping.

### Production guardrails

- [ ] Every durable queue is a **quorum** queue; `rabbitmqctl list_queues name type` shows no classic mirrored queues.
- [ ] Every queue is **bounded** by a vhost-wide policy: `max-length` + `overflow: reject-publish`.
- [ ] **Prefetch** is set in the shared client library (20 by default), not left to each service.
- [ ] Publishers use **confirms**, **persistent** messages and **`mandatory: true`** with an alerting return handler.
- [ ] Consumers use **manual ack**, ack **after** the work, and are **idempotent** on a deterministic `MessageId`.
- [ ] `BasicNack(requeue: true)` appears nowhere without a retry ceiling; quorum queues have `x-delivery-limit`.
- [ ] Retry queues dead-letter back to **their own work queue**, not the main exchange, and a CI test proves a retried message returns exactly once.
- [ ] Every work queue has a **dead-letter exchange** and a **parking queue** with a named owner and an alert.
- [ ] One connection per process, **one channel per thread**; enforced by the library's API shape.
- [ ] `consumer_timeout` matches the real worst-case handler; consumer cancellation exits the process.
- [ ] Topology lives in **Git** (code or Topology Operator), is tested in CI, and is never typed into the UI.
- [ ] 3 or 5 nodes across zones; **one node at a time** restarts (`OrderedReady`, PodDisruptionBudget `maxUnavailable: 1`).
- [ ] Monitoring scrapes the **Prometheus** endpoint; the management UI is never public and never polled by scripts.
- [ ] No workload uses a queue as an archive. Replay needs go to a stream or to Kafka.

---

## Hands-on lab

You need Docker and the .NET SDK. Fifteen minutes.

```bash
docker run -d --name rabbit -p 5672:5672 -p 15672:15672 rabbitmq:4-management
# Management UI: http://localhost:15672  (guest / guest — local only)
```

**Lab 1: watch one consumer starve nineteen.**
1. In the UI, create a quorum queue `lab.work`, then publish about 5,000 messages to it. Use a small console app, or RabbitMQ's PerfTest tool (`docker run --rm --network host pivotalrabbitmq/perf-test --help` lists the flags for producers, consumers, prefetch and consumer latency).
2. Start **one** slow consumer (sleep 200 ms per message) with prefetch left at the default.
3. Now start **nineteen more** consumers.
4. Open **Queues → lab.work → Consumers**. Observe: one consumer holds thousands of unacked messages; nineteen hold zero.
5. Stop everything, refill the queue, and repeat with `BasicQos(prefetchCount: 20)`. Observe: work spreads across all twenty, and `consumer_utilisation` climbs.

**Lab 2: pull the emergency brake.**
1. Lower the memory watermark to something tiny: `docker exec rabbit rabbitmqctl set_vm_memory_high_watermark absolute 50MB` (check the exact syntax for your version with `rabbitmqctl help set_vm_memory_high_watermark`).
2. Publish steadily from a producer. Observe: the **Connections** tab shows your publisher as **blocked**, and your publish calls hang. Consumers still work.
3. Now declare a second queue with `x-max-length: 1000` and `x-overflow: reject-publish`, restore the watermark (`set_vm_memory_high_watermark 0.6`), and publish 2,000 messages to it with confirms on. Observe: the extra publishes are **nacked** for that one queue only; nothing else is affected.

**Lab 3: lose a message, then catch it.**
1. Publish to a topic exchange with a routing key no queue is bound to, **without** `mandatory`. The publish succeeds, and the message is gone.
2. Repeat **with** `mandatory: true` and a `BasicReturnAsync` handler. Observe: the return fires with reply code `312 NO_ROUTE`.

> **Mini-challenge:** add a second retry tier (`retry.5m`) to Lab 1's consumer and prove, using the `x-death` header on the parked copy, how many times a deliberately failing message went round before it was parked.

---

## Production war stories

### The partition that ate 8,000 messages

A brief network blip split a five-node cluster 3–2. When it healed, about **8,000 messages had vanished**. The queues were **classic mirrored queues**: both halves accepted writes during the split, and on heal one half's messages were discarded. It's documented behaviour. The loss was only found by reconciliation against the upstream system. Every durable queue was migrated to **quorum queues** that quarter. With Raft, the minority side refuses writes and the majority keeps working: a slow-down, not divergence.

### The upgrade that restarted everyone at once

A routine version upgrade made **every quorum queue unavailable for 8 minutes**. The StatefulSet used `podManagementPolicy: Parallel`, so all five nodes restarted together, and with no majority alive no queue could elect a leader. The fix: `OrderedReady`, a PodDisruptionBudget with `maxUnavailable: 1`, and a readiness probe that only reports ready once the node has **fully rejoined** the cluster. (The Cluster Operator handles most of this for you, one of the reasons QuickCart chose it.)

### Acked but never processed

For weeks, a service logged occasional "unknown delivery tag" errors, and the team dismissed them as noise. Then a specific order turned up **acknowledged but never processed**. One channel was being shared across a thread pool. Concurrent acks corrupted the channel's delivery-tag sequence, so acks landed on the wrong messages. The fix was one channel per worker, enforced by a channel pool in the shared library whose API makes sharing impossible. The lesson: **"rare, harmless-looking" errors from a messaging client are almost never harmless.**

---

## Interview corner

**Q: What is a routing key, and why does RabbitMQ's exchange model matter?**
A label on the message that the exchange matches against binding patterns. With a topic exchange, `shipment.eu.allocated` matches `shipment.*.allocated`, `shipment.eu.*` and `#`. Publishers never name queues, so new consumers subscribe by adding bindings, with no producer change and no redeploy. Full answer in the [foundational bank](#messaging-interview-foundational).

**Q: Explain prefetch, and why RabbitMQ's default is dangerous.**
It's the number of unacked messages pushed to one consumer. The default is unlimited, so the first consumer hoards the queue while the others idle, and that memory counts toward the watermark. Set it per consumer (`global: false`), starting at about 20; read `consumer_utilisation` to tune it. On Service Bus, prefetch is a *correctness* risk because prefetched messages hold locks. See the [production bank](#messaging-interview-production).

**Q: Your RabbitMQ cluster is blocking publishers. Walk me through it.**
Recognise it: all publishers stall at once and consumers keep working, so it's a watermark, not a crash. Find the deep queue (`list_queues name messages memory`), drain it by scaling its consumers, buy temporary headroom by raising the watermark (and set a reminder to revert it), and free disk if that was the trigger. Purging a non-critical queue is the last resort. Then prevent it: bound every queue with `reject-publish`, and ask why a queue was being used as an archive.

**Q: You inherit a queue with 40 million messages. What do you do?**
Stabilise first: are publishers blocked? Then decide whether the data is still worth processing, which is a business decision. If it is, shovel the backlog to **separate** infrastructure and drain it there so recovery doesn't compete with live traffic. Then fix both causes: why it grew, and why it was **allowed** to grow. The [principal bank](#messaging-interview-principal) has the full model answer with follow-ups.

**Q: Why were classic mirrored queues removed, and what replaces them?**
During a partition both sides could accept writes, and on heal one side's messages were discarded. **Quorum queues** use Raft: only the majority side accepts writes, so a partition degrades availability instead of losing data.

---

## Check your understanding

1. Twenty consumer pods, one at 100% CPU and nineteen idle. What's the most likely cause?

<details><summary>Answer</summary>

Unlimited prefetch. The first consumer took every message into its own buffer, leaving nothing for the others. Set a per-consumer prefetch (start at 20) and restart.

</details>

2. Why did a forklift telemetry backlog stop Shipping, which never published to that queue?

<details><summary>Answer</summary>

The memory high watermark is node-wide and the alarm blocks publishers across the whole cluster. One unbounded queue used up the shared memory budget.

</details>

3. A publish with `mandatory: true` matches no binding. What does the publisher receive?

<details><summary>Answer</summary>

A `basic.return` with reply code 312 `NO_ROUTE`, followed by a confirm. Code that checks only the confirm would wrongly mark it published.

</details>

4. Why does each retry tier dead-letter through the default exchange instead of back to `shipments`?

<details><summary>Answer</summary>

Through `shipments` the message would carry the retry queue's name as its key and match nothing, or, with the right key, be copied to every bound queue. The default exchange sends it to its own work queue only.

</details>

5. You need 7 days of replay for shipment events. Quorum queue, stream or Kafka?

<details><summary>Answer</summary>

Not a quorum queue: that's a queue used as an archive. A stream is enough for a few days inside RabbitMQ; Kafka or Event Hubs if replay needs grow.

</details>

6. A five-node cluster restarts all nodes at once during an upgrade. What happens to quorum queues?

<details><summary>Answer</summary>

No queue has a majority, so none can elect a leader. They're unavailable until enough nodes rejoin. Restart one node at a time.

</details>

## Key takeaways

- RabbitMQ's superpower is **routing**: publishers send to an exchange with a hierarchical key, and consumers subscribe by binding patterns, with no producer changes ever.
- **Topic exchange** by default; **quorum queues** for anything durable; **streams** for short replay; never classic mirrored queues.
- Durability needs **durable queues + persistent messages + publisher confirms**, plus **`mandatory`** so unroutable messages can't vanish silently.
- **Set prefetch** (start at 20). Unlimited prefetch makes scaling out useless, and `consumer_utilisation` tells you when you've got it wrong.
- **Bound every queue** with `reject-publish`, ideally through a vhost-wide policy. Otherwise one forgotten backlog blocks every publisher in the cluster.
- Never requeue blindly. Use **TTL retry queues** (one set per work queue, dead-lettering straight back to it) for backoff, **dead-letter exchanges** for parking, and the **`x-death`** header for triage.
- **One channel per thread.** Handle **consumer cancellation**. Restart **one node at a time**.
- On Azure you run it yourself: **AKS + Cluster Operator + Topology Operator**, private networking, Entra ID tokens via the OAuth 2 plugin, and managed Prometheus for monitoring.
- RabbitMQ is the best router and task queue of the three, and it is **not a log**. [Chapter 7](#messaging-choosing) puts all three side by side.

---

## Sources

- RabbitMQ documentation: AMQP 0-9-1 model, exchanges and routing, quorum queues, streams and super streams, publisher confirms and consumer acknowledgements, consumer prefetch, dead-letter exchanges, TTL, queue length limits, memory and disk alarms, flow control, consumer timeout, clustering, federation and shovel, the Prometheus plugin, OAuth 2.0 with Microsoft Entra ID: [rabbitmq.com/docs](https://www.rabbitmq.com/docs)
- RabbitMQ blog and release notes for 4.0 (removal of classic queue mirroring; quorum queue delivery limits): [rabbitmq.com/release-information](https://www.rabbitmq.com/release-information)
- RabbitMQ Cluster Operator and Messaging Topology Operator: [rabbitmq.com/kubernetes/operator](https://www.rabbitmq.com/kubernetes/operator/operator-overview)
- RabbitMQ .NET client (v7 async API): [github.com/rabbitmq/rabbitmq-dotnet-client](https://github.com/rabbitmq/rabbitmq-dotnet-client)
- Microsoft Learn: Azure Monitor managed service for Prometheus; Azure Managed Grafana; AKS availability zones; Azure Key Vault provider for Secrets Store CSI Driver: [learn.microsoft.com](https://learn.microsoft.com/azure/)
- Gregor Hohpe and Bobby Woolf, *Enterprise Integration Patterns*: message router, dead letter channel, competing consumers.
- Martin Kleppmann, *Designing Data-Intensive Applications*, chapter 11: message brokers vs logs.
