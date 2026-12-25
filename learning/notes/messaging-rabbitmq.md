---
title: Chapter 6 · RabbitMQ, the smart router
track: Messaging
date: 2026-12-01
summary: QuickCart inherits a RabbitMQ estate and learns why RabbitMQ is the best router and task queue of the three brokers, and exactly how it hurts you when prefetch, unbounded queues and silent drops are left on their defaults.
---

In a warehouse in Berlin, forty people stand next to empty trolleys, and the screens on the wall say "No work available". Upstairs, another screen says that 48,000 jobs are waiting. Both screens are right. After this page, you can route messages with RabbitMQ, share the work fairly between many workers, and close the traps in its default settings.

## Learning objectives

After reading this page, you'll be able to:

- Explain exchanges, bindings and queues
- Choose the right exchange type and queue type
- Fix problems caused by unlimited prefetch and unbounded queues
- Set up retries, dead-lettering and alerts

## In short

RabbitMQ is like a **post office with a sorting room**. Publishers (senders) give letters to an **exchange**. The exchange's rules (**bindings**) decide which mailboxes (**queues**) get a copy.

*Routing* (choosing where) is separate from *storage* (keeping). That is RabbitMQ's great strength. A new consumer can subscribe to a filtered part of the traffic, and the publisher does not change one line. RabbitMQ is also the fastest of the three brokers.

> **Related tracks:** [Kubernetes and AKS: Ch 7 · StatefulSets and persistent storage on Azure](#k8s-stateful-storage).

Every team falls into its three traps once:
- **Unlimited prefetch.**
- **Unbounded queues that block every publisher in the cluster.**
- **Messages that disappear silently when no queue is bound to receive them.**

This chapter is about using the strength and closing the traps.

## Words you need

| Word | Simple meaning |
|---|---|
| Broker | The server that receives, stores and hands out messages |
| Exchange | The sorting point where publishers send messages |
| Queue | The mailbox that stores messages until a consumer takes them |
| Binding | A rule that connects an exchange to a queue |
| Routing key | The address text on a message |
| Publisher | A program that sends messages |
| Consumer | A program that receives messages |
| Ack | "I finished this message." The broker then deletes it |
| Prefetch | How many unfinished messages a consumer may hold at once |
| Publisher confirm | The broker says "I have your message" |
| Dead-letter exchange | Where rejected or expired messages go |
| Quorum queue | A queue copied to several servers; most copies must agree |
| Backlog | Messages that are still waiting |
| TTL (time to live) | How long a message may wait before it expires |

---

## The production crisis

Two incidents came in the same week, and both times the health checks were green.

### Tuesday, 09:40 — "We scaled to twenty. Nothing changed."

QuickCart bought **NorthStar Logistics**. Nine days after the deal closed, the first real connection between the two went live. QuickCart's Shipping service now sends `AllocateShipment` commands to NorthStar's warehouse system. NorthStar turns each one into a pick list (a list of items to collect) for the warehouse workers.

NorthStar's messaging setup was one RabbitMQ cluster: three nodes on virtual machines, version 3.x, **classic mirrored queues**, and one person who understood it. That person was **Arjun**, the last platform engineer left at NorthStar.

During the night, a software update froze the handheld scanners. So the pick-list consumer stopped acknowledging (confirming) messages. By morning, the `pick.list.work` queue had **48,000 messages**. The fix looked obvious.

At 07:15, the Berlin shift manager calls Shipping. Forty pickers (warehouse workers) stand next to empty trolleys, and the screens on the wall say "No work available". Upstairs, QuickCart's dashboard says that 48,000 picks are waiting. Both are true.

"Add more pickers," said Amit. He now led Checkout and had offered to help with the integration. "We have capacity. Twenty pods."

At 09:40, Kubernetes showed **twenty healthy pods**. The queue emptied at exactly the same speed as before. One pod used 100% CPU. **Nineteen did nothing.**

You opened a command line on the broker and ran one command:

```bash
rabbitmqctl list_consumers queue_name channel_pid prefetch_count
```

One consumer showed a prefetch count of `0`, which in RabbitMQ means *no limit*. That consumer connected first, and it held **48,000 unacknowledged messages** in its own memory. The other nineteen had nothing to do, because the queue had nothing left to give them. Every message was already given to the first worker.

"It took the whole queue," you told Amit. "Prefetch is how many letters a postman can carry before he returns to the sorting room. Ours was *no limit*. The first postman took every letter in the building."

The fix was one line, `BasicQos(prefetchCount: 20)`, and a rolling restart (pods restarted one by one). By 11:05 the backlog was gone.

> **Aha!** More consumers do not help if one consumer can keep the whole queue. In RabbitMQ, **adding consumers works only after you set prefetch.**

### Thursday, 13:52 — "Everything is down. Except it isn't."

Two days later, at 13:52, every service that published to NorthStar's RabbitMQ cluster started to time out **at the same moment**:
- Shipping's outbox relay
- the pick-list publisher
- the returns service

The broker's own health check said **healthy**. Consumers were still working. Publishers were simply stuck.

At QuickCart, 2,300 orders stayed on "Processing", because Shipping could not give them to the warehouse. For the next **37 minutes**, nothing was shipped.

Arjun found the cause first. Three days earlier, a cost-saving script had reduced NorthStar's **forklift telemetry consumer** to zero copies. (Telemetry is data that machines report.) Nobody noticed. The `forklift.telemetry` queue grew silently to **12 million messages**, all in the broker's memory.

At 13:52, memory passed RabbitMQ's **high watermark** (the memory limit). RabbitMQ then did exactly what it is designed to do: it **blocked every publisher in the cluster**, on every queue, to protect itself.

"Who needs the forklift data right now?" asked Meera.

"Nobody," said Arjun. "That's why nobody looked."

> **Production war story:** *A backlog of forklift data stopped QuickCart from shipping orders.* Read that sentence twice. A job with little value, that nobody watched, caused an outage for the most valuable job in the company. They shared the same memory, and the queue had no size limit.

### The audit that followed

Meera asked for a full review of NorthStar's setup before anything else used it. You and Arjun found more:

| Finding | Risk |
|---|---|
| Every durable (saved to disk) queue was a **classic mirrored queue** | Mirrored queues were **removed in RabbitMQ 4.0**, so you cannot upgrade the cluster without moving off them. They can also lose messages after a network split. |
| 11 of 14 consumers used the default prefetch | Tuesday's incident can happen again |
| No queue had `x-max-length` (a size limit) | Thursday's incident can happen again |
| Publishers did not use **publisher confirms** | A publish "succeeded" as soon as the data left the sender's network buffer |
| Publishers did not set `mandatory` (return the message if no queue gets it) | A typing mistake in a binding last spring silently dropped **six hours** of returns messages; nobody noticed for a week |
| The monitoring script asked the management HTTP API about every queue, every 60 seconds | The broker used more CPU answering monitoring than moving messages |
| The returns service shared one channel between many threads | "Unknown delivery tag" errors were ignored as noise for weeks |

"So is RabbitMQ the problem?" Meera asked. "Should we remove it?"

"No," you said. "RabbitMQ is the best router and the best task queue that we have. The problem is that it ran on its default settings. RabbitMQ's defaults are made for a laptop demo, not a warehouse at its busiest. Let me show you how it really works."

---

## The core concept in plain English

An **exchange** is the part that receives a message and sends copies to queues. You learn routing first, then safety, limits and clustering.

> [!WARNING]
> Give every queue a size limit. One forgotten backlog can block every publisher in the cluster.

### The post office with a sorting room

In most messaging systems, the **publisher chooses the destination**. That sounds harmless until the requirements change.

Imagine that QuickCart's Shipping service must send each allocation (assignment of a shipment) to three places:

```csharp
// The publisher must KNOW every consumer that exists. Forever.
await Send("pick.list.work",   allocation);
await Send("carrier.booking",  allocation);
await Send("audit.all",        allocation);
```

Then the fraud team asks to see expensive shipments to the EU. Someone has to edit, review, test and deploy **Shipping**. The fraud team does not own this service, and the new feature has nothing to do with shipping.

The same happens for the next team, and the next. Slowly, the publisher knows about every listener in the company.

RabbitMQ turns this around. The publisher says **what happened** and nothing more:

```csharp
// The publisher knows nothing about who is listening. It never will.
await Publish(exchange: "shipments", routingKey: "shipment.eu.allocated", allocation);
```

The **exchange** is the sorting room. It keeps a list of rules (**bindings**). A rule says "letters with an address like this go into that mailbox". The **queue** is the mailbox. It keeps letters until a **consumer**, the postman, collects them.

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

Now the fraud team can join **by themselves**:

```bash
# Run by the fraud team. Nobody else involved. Nothing redeployed.
rabbitmqadmin declare queue name=fraud.review queue_type=quorum durable=true
rabbitmqadmin declare binding source=shipments destination=fraud.review routing_key="shipment.eu.*"
```

**No changes to the publisher. No deployments. No meetings.** Messages start to arrive seconds later.

But a real post office keeps letters that it cannot deliver in a dead-letter office. RabbitMQ's sorting room, by default, throws them away. Also, it never sorts old letters again. The fraud queue sees only shipments published **after** its binding exists.

> **Boundary check:** Routing separates who **receives** from what the message **means**. Fraud still depends on the structure of `AllocateShipment` and on the rules for routing keys. If you change either one, you break consumers that the publisher does not know about ([Chapter 10](#messaging-schemas)). For example, Shipping renames one field, and the fraud team's code stops working.

**Special cases:**

- **Each binding makes a full copy.** With four bound queues, every matching message is stored four times, and each copy uses memory and disk. That is cheap at 50 a second, but not at 50,000.
- **Consumers with admin rights can break each other.** If any team can create bindings anywhere, a typing mistake can send the warehouse's work to the wrong queue. Give each team configure rights only on its own queue names (see Security below).

> **Aha!** The publisher writes an address on the envelope, and the exchange is the sorting office. To add a new receiver, you change the sorting rules. You do not teach the letter writer again. Kafka has nothing like this: a consumer reads the whole topic and filters in its own code. Service Bus does part of it with subscription filters, but they belong to one topic and are managed in one central place.

The protocol (communication rules) behind all this is **AMQP 0-9-1**, which is open. RabbitMQ also speaks AMQP 1.0, MQTT and STOMP. But almost every .NET team uses 0-9-1, through the `RabbitMQ.Client` library.

### Four ways to sort the mail: exchange types

| Exchange type | How it routes | NorthStar example | Use it for |
|---|---|---|---|
| **direct** | The routing key must match exactly | Key `warehouse.berlin` → a queue bound with `warehouse.berlin` | Simple one-to-one sending where the key is a fixed name |
| **topic** | Matches a pattern of words separated by dots: `*` = exactly one word, `#` = zero or more | `shipment.eu.allocated` matches `shipment.*.allocated`, `shipment.eu.*` and `#`, but **not** `shipment.us.*` | **The default choice.** Almost every real setup. |
| **fanout** | Ignores the key and copies to **every** bound queue | Dead-letter exchange → one parking queue; a "clear the cache" message to all | Sending to everyone, and as a target for dead letters |
| **headers** | Matches header values in the message, not the key | `x-match: all`, `region=eu`, `priority=high` | Rare. Slower. Only when routing really needs several values. |

There is also the **default exchange**, which has an empty name (`""`). Every queue is bound to it automatically, with the queue's own name as the key. So a publish to exchange `""` with routing key `orders.retry` goes straight into the `orders.retry` queue.

It is useful for the retry method later in this chapter. But do not use it for normal traffic, because then the publisher names the destination again.

Two more routing tools are useful:
- **Exchange-to-exchange bindings.** You can bind an exchange to another exchange. So `shipments` can forward `shipment.eu.#` to a separate `eu.shipments` exchange that the EU team manages itself.
- **Alternate exchange.** A message that matches no binding goes here and does not disappear. More about this soon, because disappearing is the default.

**One message, four exchange types.** `shipment.eu.allocated` for QC-20417, with header `priority=high`:

| Exchange type | Bound queues and their rules | Who gets a copy |
|---|---|---|
| direct | `pick.list.work` on `shipment.eu.allocated`; `eu.customs.work` on `shipment.eu` | Only `pick.list.work`: exact match |
| topic | `shipment.*.allocated`, `shipment.eu.*`, `shipment.us.*` | The first two |
| fanout | Any three queues | All three, key ignored |
| headers | `x-match: all` with `region=eu`, `priority=high` | Only if the message carries **both** headers |

> **Boundary check:** Topic matching is fast for normal setups. But the broker checks every binding on every publish. Thousands of bindings on one exchange, or headers exchanges with many rules, use more broker CPU for each message. If routing needs real business logic ("orders over €500 from new customers"), calculate a routing key in the publisher. Do not try to express it in bindings.

### Design routing keys like an address: entity.region.event

The routing key is the address on the envelope, and good addresses have levels. QuickCart uses this standard:

```
<entity>.<region>.<event>
shipment.eu.allocated
shipment.us.cancelled
pick.berlin.created
return.eu.received
```

With this shape, every future question has a clear binding:

| Who wants what | Binding |
|---|---|
| Every allocation, anywhere | `shipment.*.allocated` |
| Everything about EU shipments | `shipment.eu.*` |
| Everything about returns | `return.#` |
| Literally everything (audit) | `#` |

"Can I change `eu` to `europe`? It's easier to read," said Amit.

"Who listens to `shipment.eu.*`?" asked Arjun.

"I don't know."

"The broker won't tell you either. It just stops sending them letters."

> **Watch out!** Routing keys are a contract (an agreement). If you rename `shipment.eu.allocated` to `shipment.europe.allocated`, every binding that matched `shipment.eu.*` breaks silently. Treat a key change like a schema (message structure) change. [Chapter 10](#messaging-schemas) explains how.

**Special cases:**

- **`#` also matches zero words.** `shipment.#` matches `shipment.eu.allocated` and also just `shipment`. `shipment.*` matches neither of those.
- **Dots inside values.** A region code like `eu.west` adds a word and moves every position: `shipment.eu.west.allocated` no longer matches `shipment.*.allocated`. Change such values (to `eu-west`) before you put them into keys.
- **Key length.** A routing key can be at most 255 bytes. Do not put IDs like order IDs in keys; put them in message properties. For example, the key says `shipment.eu.allocated`, and a property says QC-20417.

> **Mini-challenge:** QuickCart's bindings are: `pick.list.work` on `shipment.*.allocated`, `eu.customs.work` on `shipment.eu.*`, `audit.all` on `#`, and fraud on `shipment.eu.*`. Which queues receive `shipment.eu.cancelled`? Which receive `return.eu.received`?
>
> <details><summary>Answer</summary>
>
> `shipment.eu.cancelled` goes to `eu.customs.work`, `fraud.review` and `audit.all`, but not to `pick.list.work`, because `allocated` does not match `cancelled`. `return.eu.received` goes only to `audit.all`. If nothing were bound with `#`, that return would match no binding and be dropped. That is why `mandatory: true` matters.
>
> </details>

### The mailboxes: classic, quorum and stream queues

| Queue type | How it's stored and replicated | Use it for |
|---|---|---|
| **Quorum** | Copied across nodes with the **Raft** method (nodes vote); a write is safe when most copies have it | **The default for anything that must survive.** Orders, shipments, payments. |
| **Stream** | A copied log that only adds at the end; reading does not delete | Replay and many readers, the Kafka-like work, without leaving RabbitMQ |
| **Classic** | On one node; no copies in 4.x | Only for temporary data: reply queues for one connection, caches that you can rebuild |

**Why classic mirrored queues were removed.** Older RabbitMQ could "mirror" (copy) a classic queue to other nodes. During a network split, both halves of the cluster could still accept writes. When the network worked again, the messages of one half were **thrown away**. For example, both halves accept new pick lists for ten minutes, and then the pick lists of one half are gone.

This is documented behaviour. It is why mirroring was deprecated and then **removed in RabbitMQ 4.0**.

Quorum queues fix this with Raft. Raft is like a committee that acts only when most members agree. With three replicas, any two agree on the truth. The single node on the wrong side of a split refuses to accept writes. So a network split makes things slower, but no data is lost.

**What happens when a node is lost.** NorthStar's target cluster has three nodes, one in each zone, and every quorum queue has three replicas:

| Nodes up | `pick.list.work` | What publishers see |
|---|---|---|
| 3 of 3 | Normal | Normal |
| 2 of 3 (one zone lost) | A new leader is chosen in seconds; still a majority | A short pause, then normal |
| 1 of 3 | No majority: it refuses writes and deliveries | Publishes fail or time out; nothing is lost |

Here is the same network split with both designs:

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

> **Aha!** If a cluster still has classic mirrored queues, moving away from them is not a matter of taste. They block the upgrade to RabbitMQ 4.x, and they are a risk of data loss today.

> **Boundary check:** Quorum queues give up some speed and features to be safe. Every write goes to most copies over the network, so they use more disk and network than classic queues. Some classic features (exclusive queues, non-durable queues, all the priority levels) do not work. Use them for anything that you would be upset to lose, and accept the cost.

**Streams** need a special note. They answer a question from Thursday's crisis: *what if we really need to keep messages and read them again later?* A stream keeps messages after they are read, limited by size or age.

Each consumer chooses a starting offset (position): `first`, `last`, `next`, a time, or an exact offset. **Super streams** split one stream into partitions, so work runs in parallel.

Streams are RabbitMQ's answer to "I need a little bit of Kafka". They are much newer and less tested than the rest of the product, and they are not an archive for seven years. For serious replay, [Chapter 5](#messaging-kafka) is still the right tool.

**Priority.** Classic queues support real priority queues (`x-max-priority`, up to 255 levels in theory, but keep it to 10 or fewer). Recent 4.x quorum queues add a simpler system with two levels, normal and high; check the docs for your version.

Kafka and Service Bus have no priority at all. If jobs of paying customers must go first, only RabbitMQ of the three does this itself.

**Special cases:**

- **Streams do not confirm each message.** A stream consumer tracks an offset. There is no nack (reject) or dead-lettering per message. So you handle poison messages (that always fail) yourself, as on Kafka.
- **Priority can block the low level for ever.** If high-priority work never stops arriving, normal work waits without end. Watch the age of the oldest normal message, not only the queue size.

> **Mini-challenge:** Arjun wants `pick.list.work` to survive the loss of **two** of its nodes at the same time. How many replicas does it need, and what does that cost?
>
> <details><summary>Answer</summary>
>
> Five. A Raft majority of five is three, so two can fail and three still agree. The cost: five copies of every message, each write waits for three confirmations, and a five-node cluster spread over zones. For most queues, three replicas and quick node replacement are the better choice.
>
> </details>

### The acknowledgement contract

When RabbitMQ gives a message to a consumer, the message becomes **unacknowledged** (not yet confirmed). No other consumer can see it until this one settles (finishes) it:

**An everyday example:** a dry cleaner's ticket. While you have the ticket, your shirt is kept for you and nobody else can take it. Give back the ticket ("done") and it is finished. Lose the ticket (your connection drops), and the shirt goes back for someone else.

| Call | What happens |
|---|---|
| `BasicAck` | Done. The broker deletes the message. |
| `BasicNack(requeue: false)` | Rejected. If the queue has a dead-letter exchange, the message goes there; if not, it is dropped. |
| `BasicNack(requeue: true)` | Put **back at the front of the queue**, ready to be delivered again at once. |
| *(connection drops)* | Every unacknowledged message returns to the queue with `redelivered = true`. |

The third row is a serious trap. A message that **always** fails (broken JSON, for example) goes back to the front and is delivered again at once, for ever. It keeps one CPU core at 100%, blocks everything behind it, and fills the log disk.

This is the **requeue poison loop**, and [Chapter 8](#messaging-failures) is built around it.

**QC-20417's allocation, step by step.**

1. The pick-list worker receives it with delivery tag (number) 7 on its channel.
2. The warehouse API times out.
3. The worker publishes a copy to `pick.list.work.retry.30s`, waits for the confirm, then acks tag 7.
4. Thirty seconds later, the copy is back in `pick.list.work`. It arrives with a **new** tag on any channel.

Tags belong to one channel and one delivery. They never identify a message; `MessageId` does that.

Here is the whole life of a message, including the ways it can leave through the dead-letter exchange (explained below):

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

> **Watch out!** Never write `catch (Exception) { BasicNack(requeue: true); }`. Requeue only when you **know** the fault is temporary **and** you have a maximum number of retries. On quorum queues, set `x-delivery-limit` as a safety net in the broker: after N redeliveries, the broker dead-letters the message itself. RabbitMQ 4.0 added a default delivery limit for quorum queues. Set your own value, so that it is visible in code.

Never use `autoAck: true` for work that matters. With auto-ack, the broker deletes the message as soon as it sends it, **before your code has even seen it**. A crash at that moment loses the message. That is **at-most-once** (zero or one delivery), as [Chapter 2](#messaging-delivery) explains.

> **Boundary check:** An ack tells the broker "delete it", not "it was processed correctly". The handler may ack first and work later, or ack after it hides an error. The broker cannot know this. The guarantee is only as good as the order of your code.

**Special cases:**

- **Acking on the wrong channel.** A delivery tag works only on the channel that received it. An ack on another channel causes `PRECONDITION_FAILED - unknown delivery tag`. This closes that channel and returns all its unacked messages. That was NorthStar's "noise".
- **`multiple: true` with several handlers at once.** It also acks every earlier tag on the channel, including messages that another handler is still working on. For example, an ack for tag 12 also confirms tag 9, and nobody has finished that one. Use it only when you process in order on one thread.
- **"Redelivered" is a hint, not a count.** `redelivered = true` means "this may have been delivered before". It does not say how many times. Use the quorum queue's delivery count header, or your own idempotency store (list of processed IDs).

### Prefetch: how many letters a postman carries

**Prefetch** (set with `basic.qos`) is the number of unacknowledged messages that the broker sends to one consumer at one time. Think of it as the size of the postman's bag.

- **No limit (the default, `0`).** The first postman to arrive takes every letter in the building, and the others stand and wait. That was Tuesday. These letters also use the broker's memory, which leads straight to Thursday's problem.
- **Too small (for example 1).** The postman takes one letter, walks to the door, delivers it, walks back and takes one more. Most of his time goes to walking, not delivering.
- **About right.** Enough to keep the postman busy during the trip back and forth, but not so many that one postman keeps all the work.

**Tuesday, in numbers.** Say each pick list takes about 100 ms, so one pod handles 10 a second (illustrative). With no prefetch limit, one pod holds all 48,000 and processes 10 a second. That is about 80 minutes, roughly the time from 09:40 to 11:05.

With prefetch 20 and twenty pods, 400 messages are in progress. The others wait in the queue for any free pod. The speed is about 200 a second, so it takes four minutes.

A useful simple rule from the repo's runbooks (operation guides):

> **prefetch ≈ (messages per second one consumer can handle) × (round-trip time in seconds) × 2**

"So is 200 always better than 20?" asked Amit.

"For jobs of 5 milliseconds, it can be," said Arjun. "For slow jobs, one pod fills its bag, and the others stand and wait again."

| Handler speed | Typical prefetch |
|---|---|
| Fast, under 10 ms per message | 50–200 |
| Normal, sub-second | **20** (a sane starting point) |
| Slow, seconds to minutes (PDFs, video) | 1–10 |

How do you know if your value is wrong? RabbitMQ has a metric that almost nobody knows: **`consumer_utilisation`**. It is the share of time in which a queue's consumers could receive a new message.

| `consumer_utilisation` | Meaning | Action |
|---|---|---|
| \~1.0 | Consumers are fully busy: really too slow | Add consumers, or make the handler faster |
| \~0.3 | Consumers have nothing to do and wait for messages | **Prefetch is too low**; raise it |
| \~0.0 | Consumers are connected but take nothing | Stuck inside the handler; take a thread dump (a list of what each thread is doing) |

Newer releases may call this **consumer capacity**. Check the name in your version's screens and metrics.

> **Boundary check:** Prefetch shares out work. It does not make a slow handler fast. If every consumer is busy (`consumer_utilisation` near 1.0), a higher prefetch only moves messages from the queue into the consumer's memory.

**Special cases:**

- **`global` has a different meaning in different brokers.** In RabbitMQ, `global: false` applies the limit to each consumer, and `global: true` shares it over the whole channel. Other AMQP brokers use the opposite meaning. Always set it explicitly.
- **Very slow handlers.** With PDF jobs of 10 minutes, prefetch 20 lets one pod keep more than three hours of work while new pods do nothing. It also risks `consumer_timeout`. Use 1 for jobs that take minutes.

> **Mini-challenge:** After the fix, `pick.list.work` has twenty consumers with prefetch 20. `consumer_utilisation` shows 0.25. The queue has 30,000 ready messages that go down slowly. Each handler takes 5 ms, and the broker is in another zone, 20 ms away. What is wrong?
>
> <details><summary>Answer</summary>
>
> Prefetch is too low for the travel time. Each consumer can handle 200 a second, but it spends most of its time waiting for the next batch. The simple rule gives 200 × 0.02 × 2 = 8 as a minimum. But with 5 ms handlers, the 50 to 200 in the table is a better start. Raise it, watch utilisation go towards 1.0, and stop when it stops helping.
>
> </details>

### Durability is three switches, not one

A message survives a broker restart only if **all** of these are true:

| Switch | Where | What happens if you skip it |
|---|---|---|
| Queue declared `durable: true` | When you declare the queue | The queue itself disappears at restart, with everything in it |
| Message `Persistent = true` | In the properties of each message | The queue survives, but empty |
| **Publisher confirms** on | When you create the channel | You will never know if the broker really got the message |

There is a fourth switch. It is not about restarts, but it loses just as many messages:

| Switch | Where | What happens if you skip it |
|---|---|---|
| `mandatory: true` + a return handler (or an alternate exchange) | On each publish | A message that matches no binding is **silently dropped**, and the publisher thinks it succeeded |

Without confirms, `BasicPublish` just puts the data in a network buffer and forgets it. It returns success even if the broker crashes a moment later. With confirms, the broker replies "I have it, and most replicas have it on disk".

Persistent messages plus confirms make publishing slower, about 4× for small messages in the repo's measurements. Pay this cost for orders. Skip it for telemetry that you can lose.

**An everyday example:** sending something valuable by post. A strong envelope (persistent message) does not help if the sorting office burns down at night (non-durable queue). Neither helps if you never got a receipt (confirms). And a receipt for a letter with a wrong address (no `mandatory`) is only a receipt for the rubbish bin.

> **Boundary check:** These switches protect you against a broker **restart** and a lost publish. On a classic queue on one node, a lost disk still loses everything. Only quorum copies protect you against a dead node. None of them protect you against a consumer that acks and then fails to do the work.

**Special cases:**

- **A message with no route still gets a confirm.** With `mandatory`, the broker sends `basic.return` **and then** an ack. Code that checks only confirms marks it as published. Handle returns, as the publisher below does.

> **Production war story:** NorthStar had a typing mistake in a binding: `return.eu.receive` and not `return.eu.received`. So the returns exchange had no matching queue. RabbitMQ dropped every message without an error. Publishers logged success. **Six hours** of returns were lost for ever, because they were never stored anywhere. `mandatory: true` would have raised an alert in the first second.

### The emergency brake: memory and disk alarms

RabbitMQ keeps messages in memory until they are consumed or moved to disk. So it needs memory more carefully than Kafka. Two limits stop everything:

- **`vm_memory_high_watermark`.** When the broker uses more than this share of memory, RabbitMQ **blocks every publishing connection, in the whole cluster**. Consumers continue to empty queues. It is a brake, not a crash. But to a publisher it looks like a total failure. (The default share has changed between versions. QuickCart sets `0.6` explicitly, so nobody has to remember it.)
- **`disk_free_limit`.** When free disk space falls below this, publishing also stops. Set it to at least the memory limit, because data moved out of memory needs space on disk.

Before the alarm, RabbitMQ also uses **flow control**. It is a credit system that slows down one connection that publishes faster than the broker can write. Flow control is like turning a tap down. The memory alarm is like closing the main water valve.

**Why one queue blocked everything.** The memory limit belongs to the **whole node**. The alarm blocks publishing connections in the **whole cluster**, not only for the queue that caused it. There were twelve million telemetry messages of a few hundred bytes. With the extra data kept per message, that is several gigabytes (illustrative).

That is easily more than 60% of an 8 GB node. Shipping's publisher never sent a message to `forklift.telemetry`, and it was blocked anyway.

**The fix that would have stopped Thursday** is two arguments on each queue:

```
x-max-length: 1000000
x-overflow:   reject-publish
```

Now a queue that grows too large rejects new messages **only for itself**. It does not block publishers **of every queue in the cluster**. The damage shrinks from "the whole company" to "one job". The `x-overflow` setting decides what happens at the limit:

| `x-overflow` | What happens at the limit | Use when |
|---|---|---|
| `drop-head` (the default) | Silently deletes the **oldest** message to make space | Only when the newest data matters and loss is fine (live telemetry) |
| `reject-publish` | Refuses the new message; with confirms on, the publisher gets a nack | **The safe default for business messages.** The publisher knows and can slow down. |
| `reject-publish-dlx` | Refuses it, and dead-letters the rejected message | You want a record of what was refused |

> **Aha!** A queue with a size limit turns a failure of the whole cluster into one visible, local failure. This is the most valuable line of RabbitMQ settings that you will ever write.

> **Boundary check:** A limit moves the problem; it does not remove it. With `reject-publish`, the telemetry publisher now gets nacks and must decide what to do: drop, keep locally or alert. A limit on the number of messages does not limit memory if messages are huge. Add `x-max-length-bytes` for queues with messages of different sizes.

**Special cases:**

- **Quorum queues support fewer overflow modes.** They support `drop-head` and `reject-publish`, but not `reject-publish-dlx` (check your version). A policy that sets it on a quorum queue will not work as you expect.
- **One node's disk alarm blocks publishers on every node.** Alarms cover the whole cluster, even if only one node is short of disk. For example, the disk in zone 2 is full, and a publisher in zone 3 stops. Set an alert for each node.

Here is Thursday again, with and without the limit:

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

> **Mini-challenge:** Arjun suggests a size limit on `forklift.telemetry` with `x-overflow: drop-head` and not `reject-publish`, "because telemetry is fine to lose". Is he right, and what would you ask first?
>
> <details><summary>Answer</summary>
>
> Probably, for telemetry. Ask who reads it and why. For a live dashboard, dropping the oldest readings is exactly right: the newest values matter. If someone uses it for billing, safety checks or forklift repair records, silent dropping is data loss. Then `reject-publish` (with the publisher keeping data or alerting) is safer. The real question is the one behind Thursday: should this data be in a queue at all?
>
> </details>

### Connections, channels and threads

- A **connection** is a network (TCP) socket, and it is expensive. Use **one per process** (or a few).
- A **channel** is a light session inside a connection, and it is cheap. Use many.
- **A channel is not thread-safe.** If two threads publish or ack on the same channel, they damage its sequence of **delivery tags**. Then acks reach the wrong messages. That was NorthStar's "unknown delivery tag" mystery: some messages were confirmed although nobody processed them.

**An everyday example:** a connection is one phone line into the building, and channels are separate calls on the switchboard. New lines are expensive; calls are cheap. But if two people talk on the same call at once, their orders get mixed, and the other side cannot tell whose "yes" was whose.

**Special cases:**

- **Opening connections again and again.** A new connection for each publish (a common serverless mistake) costs a network and TLS setup each time. At peak, it can use up all the broker's file handles. Keep connections open for a long time.
- **A channel error closes the channel.** A `406` or `404` from one bad call closes the channel and returns its unacked messages. Code that keeps using a closed channel fails on every later call. Create it again.

Rule: **one channel for each thread or worker, never shared.** Hide this rule inside your shared library, so nobody has to remember it.

### Dead-letter exchanges and the x-death audit trail

A queue can name a **dead-letter exchange** (`x-dead-letter-exchange`). A message is dead-lettered (moved there) in these cases:

| Reason (in `x-death`) | Cause |
|---|---|
| `rejected` | A consumer called `BasicNack(requeue: false)` |
| `expired` | Its TTL ended before anyone consumed it |
| `maxlen` | The queue was full, and its overflow mode dead-letters |
| `delivery_limit` | It reached the maximum redeliveries of a quorum queue: a poison message |

When RabbitMQ dead-letters a message, it adds an **`x-death`** header. This is a list with the first queue, the first exchange and routing key, the reason, a count and a time. It is the richest failure history of the three brokers.

Service Bus gives you a reason and a description. Kafka gives you nothing unless you build it.

**An everyday example:** a post office's returned-letter desk that adds a slip to every envelope: "tried this address, refused, three times, on these dates". You do not need to guess why it came back.

**QC-20417's parked copy.** After the last retry fails, the message goes to a parking queue. Its newest `x-death` entry says: queue `pick.list.work`, reason `rejected`, first exchange `shipments` and routing key `shipment.eu.allocated`. Entries from the expiry of the retry queues can be below it.

So the header reads like the travel history of the message. (How republished copies keep older entries has changed between versions; check yours.)

Unlike in Service Bus, dead-lettering in RabbitMQ is **not automatic**. You connect the dead-letter exchange and its parking queue yourself. A few lines of setup give you an excellent history.

> **Boundary check:** By default, dead-lettering on quorum queues is **at-most-once**: if the dead-letter target is not available at that moment, the message can be lost. RabbitMQ also has an at-least-once mode for quorum queues. It needs `overflow: reject-publish` (check the docs for your version). Use it for business queues.

**Special cases:**

- **The DLX (dead-letter exchange) does not exist.** `x-dead-letter-exchange` may name an exchange that nobody declared. Then dead-lettered messages are silently dropped. Declare it in the same setup code, and test it.
- **Dead-letter loops.** A message may be dead-lettered in a circle back to the same queue with no rejection in between. The broker then drops it to stop an endless loop. The TTL retry method avoids this, because each round includes a real rejection or publish by a consumer.

### Delayed retry: the TTL trick, and the plugin

Core RabbitMQ cannot "deliver this in 30 seconds". The usual way uses two features that you already know:

1. Next to the work queue `pick.list.work`, declare a queue `pick.list.work.retry.30s` with `x-message-ttl: 30000` and **no consumer**.
2. Send its dead letters **straight back to the work queue**: dead-letter exchange `""` (the default exchange) and `x-dead-letter-routing-key: pick.list.work`.
3. To retry a message later, publish a copy into the retry queue and ack the original.
4. Thirty seconds later the TTL ends. The message is dead-lettered and arrives **back in `pick.list.work`**, and only there.

This gives delayed retry with no scheduler and no timer service. For **exponential backoff** (longer waits each time), declare several retry queues for each work queue with growing TTLs (`.retry.30s`, `.retry.5m`, `.retry.30m`). Choose one by an `x-retry-count` header.

**An everyday example:** a "try again later" tray with a kitchen timer. You put the failed job in the tray, the timer rings after 30 seconds, and the job returns to the work tray. Use one tray for each timer length, so a 30-second job never waits behind a 30-minute job.

> **Watch out!** Many tutorials (also older versions of QuickCart's own notes) send the retry queue's dead letters back to the **main exchange**. That has two bugs. First, a dead-lettered message keeps the routing key that it was published to the retry queue with. That key is the retry queue's name, so it no longer matches the original bindings. Second, even with the right key, it goes to **every** queue bound to that key. So a retry for the pick-list worker also arrives in customs and audit a second time. Use one retry queue for each work queue, and send it straight back to that queue. This avoids both bugs.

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

There is also a community plugin, **`rabbitmq_delayed_message_exchange`**, which adds a delayed exchange type. It is easy to use but has real limits. It keeps delayed messages on one node without copies, so losing the node can lose them.

It is also not made for millions of waiting messages. Check that it works with your 4.x version before you depend on it. For anything critical, QuickCart uses the TTL queues.

**When is QC-20417 parked?** The consumer's steps are 30 s, 30 s, 5 m, 5 m, 30 m. A message that fails every time is retried five times over about 41 minutes, and parked at the sixth failure.

If the warehouse API works again at minute 8, the third retry at about minute 6 still fails. The fourth, about 11 minutes in, succeeds.

> **Boundary check:** A TTL expires only at the **front** of a queue. A queue where every message has the same TTL works perfectly. A queue with different TTLs per message can hold a 30-second message behind a 30-minute one. That is why each delay has its own queue.

**Special cases:**

- **Retries change the order.** A retried message goes to the back of the work queue, behind newer ones. If order for each order ID matters, TTL retry breaks it. Park the message, or use a design that keeps order ([Chapter 8](#messaging-failures/h-the-wedged-partition-skip-park-or-stop-the-line)).
- **Retry queues need limits too.** When a later service is down, everything goes into `.retry.30m`. Limit retry queues with the same policy, or they become the next Thursday.

> **Mini-challenge:** Amit changes the retry steps to 1 s, 1 s, 1 s, 1 s, 1 s "so customers do not wait". The warehouse API is down for 10 minutes in a busy hour. What happens?
>
> <details><summary>Answer</summary>
>
> Every failing message uses its five retries in about 5 seconds and goes to the parking queue. Within a minute or two, almost everything published during the problem is parked. So a person must replay it, and it does not recover by itself. Retry steps should cover the outages that you expect to fix themselves. That is why QuickCart's steps go up to 30 minutes.
>
> </details>

### consumer_timeout: the broker hangs up on slow consumers

A consumer may hold an unacknowledged message longer than **`consumer_timeout`** (30 minutes by default). Then the broker **cancels that consumer** and returns its messages to the queue. The bad part is that the client library often does not show this clearly.

The pod stays up, logs nothing worrying and processes nothing. Dashboards show a growing queue with **zero consumers**, next to pods that look perfectly healthy.

**An everyday example:** a restaurant gives your table to others if you do not order within 30 minutes. That is fair, unless you were still reading the menu and nobody told you.

Two protections:
1. Set `consumer_timeout` to fit your real worst-case handler time.
2. Handle the "consumer cancelled" event in code: log it, and **stop the process**, so Kubernetes restarts it cleanly.

> **Boundary check:** A `consumer_timeout` of many hours hides stuck handlers and keeps messages away from healthy consumers. If a job really takes more than about 30 minutes, save it in your own job store, ack the message early and track progress there. Do not keep a message open.

**Special cases:**

- **Settings per queue.** Newer versions let you set the timeout for one queue with a policy or argument (check yours). Long PDF queues can get a longer limit without changing the limit everywhere.

Here is the difference that the second protection makes:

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

- Run **3 or 5 nodes**, always an odd number, because quorum queues need a majority. Above about 7, run separate clusters and do not grow one.
- Spread nodes over **availability zones** (separate data centres).
- **Never stretch one cluster over regions.** The delay between nodes causes false network splits. Connect regions with **federation** or **shovel**. Federation links exchanges or queues between separate clusters and accepts delay. Shovel moves messages from A to B; it is very good for migrations and for replaying dead letters.
- **Restart one node at a time.** A quorum queue with three replicas needs two alive. If you restart all five at once, every queue loses its majority at the same moment.

"One cluster for Europe and the US would be simpler," said Meera.

"Until the line between them is slow for a minute," said Arjun. "Then each side thinks that the other one is dead."

**An everyday example:** a committee needs a minimum number of members to vote. If three of five members take a coffee break together, the committee cannot decide anything, however good the other two are.

> **Boundary check:** Three nodes in three zones survive one zone failure, not two. Also, an AKS node-pool upgrade removes nodes on its own schedule. Without a PodDisruptionBudget of `maxUnavailable: 1`, it can stop two RabbitMQ pods at once.

**Special cases:**

- **Zonal disks tie pods to a zone.** Azure managed disks belong to one zone. So a RabbitMQ pod can restart only in the zone where its disk is. Keep spare capacity in each zone, not only in the cluster.

> **Mini-challenge:** During a planned AKS upgrade, two of NorthStar's three RabbitMQ pods are removed at the same time. What happens to publishers, and to the messages already in `pick.list.work`?
>
> <details><summary>Answer</summary>
>
> With one of three replicas left, quorum queues have no majority. Publishes to them fail or time out, and consumers get nothing, while the second pod is down. The messages are safe on disk and come back when a majority returns. A PodDisruptionBudget with `maxUnavailable: 1` would have made the upgrade wait until each pod rejoined before it removed the next one.
>
> </details>

### A queue is a working set, not an archive

The real cause of Thursday was not a missing setting. It was a **design mistake**. Someone needed to "keep telemetry to replay it", and built it as a queue that nobody read. Queues are made to be **empty most of the time**. Thousands of messages are normal. Tens of millions are an emergency.

| You need | Use |
|---|---|
| Work that is done once and then deleted | A quorum queue |
| Replay of a few days inside RabbitMQ | A stream |
| Keeping data for months or years, with many readers | Kafka or Event Hubs ([Chapter 5](#messaging-kafka)) |

---

## How Service Bus, Kafka and RabbitMQ handle it

All the ideas above exist in some form in all three brokers, but each makes a different choice.

**One request, three brokers.** Fraud wants "expensive EU shipments" without changing Shipping:

- **RabbitMQ:** fraud declares `fraud.review` and binds it to `shipment.eu.*`. The fraud team does it in minutes. For "expensive", the publisher still needs to put a value in a header or the key, or fraud filters in its code.
- **Service Bus:** a new subscription on the `shipments` topic with a SQL filter `region = 'eu' AND value > 500`. Filters can read properties, so "expensive" is possible. But the platform team's Bicep creates the subscription.
- **Kafka:** fraud reads the whole `shipments` topic and throws away everything except expensive EU events in its own code. It is the easiest way to start, but it reads and pays for every message.

| Concept | RabbitMQ | Azure Service Bus | Kafka / Event Hubs |
|---|---|---|---|
| **Routing** | **Best of the three.** Four exchange types, patterns with wildcards, chains of exchanges; consumers add bindings themselves | Topic subscriptions with **SQL or correlation filters**, managed on the topic | **None.** Consumers read the whole topic and filter in code, or you split into more topics |
| **Settlement** (finishing a message) | Ack / nack / nack-requeue | Complete / Abandon / DeadLetter / **Defer** (four results) | Commit an offset: everything before it is "done" |
| **Prefetch** | A speed setting; **no limit by default** | A risk to **correct results**: prefetched messages hold locks that can expire. Start at 0. | `max.poll.records` and fetch sizes: batching, not locking |
| **Delayed retry** | TTL queue method, or a plugin | **Built-in** scheduled messages, and abandon with a delivery count | Retry topics for each delay, that you build |
| **Dead-lettering** | A dead-letter exchange that you connect, with the `x-death` history | **Built in** for each entity, with reason and description | **You build it** (a DLQ topic plus headers) |
| **Back-pressure** (slowing senders) | Memory/disk alarms **block publishers in the whole cluster**; size limits contain it | Throttling (`ServerBusy`) per namespace; size limits per entity | Producers are rarely blocked; the problem shows as **consumer lag** and disk use |
| **Replay** | Streams only | **None.** Completed means deleted. | **Excellent.** Reset offsets and read again. |
| **Ordering** | Per queue with one consumer; consistent-hash exchange plugin or super streams for keyed ordering | Per **session** (`SessionId`); costs concurrency | Per **partition** by key; free, but capped by partition count |
| **Priority** | **Yes** | No; use separate queues | No; use separate topics |
| **Request/reply** | **Built in** (`ReplyTo`, `CorrelationId`, direct reply-to) | Possible with sessions and reply queues | Difficult; it is not made for this |
| **Replication** | Raft (quorum queues, streams) | Managed by Azure | In-sync replicas, `acks=all` + `min.insync.replicas` |
| **Consumer ceiling** | **None.** Any number of consumers per queue. | None, unless sessions | **Partition count** |
| **Latency** (delay; rough, repo load tests) | **p99 \~5–15 ms** | p99 \~100–200 ms | p99 \~10–50 ms |
| **Managed on Azure** | No service from Microsoft | **It's only managed** | Event Hubs (Kafka protocol), Confluent Cloud |

### When RabbitMQ is the right call

- **Task queues and background jobs.** Creating PDFs, resizing images, printing labels. Handlers that take minutes are fine. On Kafka, long handlers go past `max.poll.interval.ms` and cause rebalance loops.
- **Routing that changes without new deployments.** A shared message system between teams where consumers come and go.
- **Priority work.** Jobs of paying customers or urgent jobs go first. For example, a parcel for today is picked before a parcel for Friday.
- **Request/reply.** Calls that feel like normal calls, but travel over messages.
- **Lowest latency.** A few milliseconds from start to end.
- **Runs anywhere.** Warehouses on their own servers, edge sites, any cloud, a laptop. NorthStar's warehouses run RabbitMQ on site for exactly this reason.

> **Why RabbitMQ in the warehouses, and not Service Bus?** A warehouse must also pick parcels when its internet line is dead. RabbitMQ runs on a server in the building, and Service Bus runs only in Azure. The price: a safe queue needs copies on several servers, and somebody like Arjun must patch them. **I'd change when** the program runs in Azure anyway and the team is small. Then Service Bus wins. [Duel in detail](#why-messaging/h-service-bus-or-rabbitmq)

### When it isn't

- **Long retention or replay.** Streams help; Kafka is better.
- **A constant load above \~50k msg/sec.** It is possible with effort, but you are working against the product.
- **Many separate readers of the same data.** Every bound queue is a **full copy**, so ten readers mean ten copies in memory and on disk. Kafka's fan-out is almost free.
- **Nobody owns operations.** On Azure you run it yourself. Memory limits, network splits, prefetch and control of queue size are constant work.

> **Boundary check:** "Fastest" and "best router" are true for each message and each binding. That does not make RabbitMQ right for a job that needs one week of replay or a dozen separate readers. For that, its copy per queue costs more than a log.

### The honest one-liners

> **RabbitMQ** is the best router and task queue of the three, and it is **not a log**.
> **Service Bus** is the managed, strong worker for business commands, and it is **not a log** either.
> **Kafka** is the log, and it is a poor job queue.

"So which one is the best?" asked Meera.

"Best at what?" asked Arjun.

Look at the top right corner of this picture. It's empty, because nobody does both things well. The positions are judgements from the table above, not measurements:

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

[Chapter 7](#messaging-choosing) turns these short sentences into a decision.

---

> **Mini-challenge:** Nisha wants every shipment event for a nightly analytics job, **and** able to be replayed for the last 7 days. Arjun suggests a new `analytics.all` quorum queue bound with `#`. What do you advise?
>
> <details><summary>Answer</summary>
>
> Not a quorum queue. Data that waits for a nightly job is Thursday's design again: a queue used as an archive that grows all day. For a few days of replay inside RabbitMQ, a stream bound with `#` works, because reading does not delete and data is kept by age or size. If analytics is the start of a bigger replay need, send the events to Event Hubs or Kafka ([Chapter 5](#messaging-kafka)) and keep RabbitMQ for routing work.
>
> </details>

## The Azure and C# implementation

You define queues as code, write the publisher and consumer, and add security and monitoring.

> [!CAUTION]
> A message with no matching queue can vanish silently. Publish with the `mandatory` flag.

### Azure architecture at a glance

NorthStar's RabbitMQ after the clean-up runs on Azure. Look for the parked queue: there, a person reads what has failed. Every box with an icon is a real Azure service, with Microsoft's official icon. Click **Enlarge** to see it full screen.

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

Azure has no managed RabbitMQ service of its own, so you choose how to run it:

| Option | Operations work | When to choose it | Watch out |
|---|---|---|---|
| **AKS + RabbitMQ Cluster Operator** | Medium | **QuickCart's choice.** Kubernetes manages its life: scaling, upgrades one by one, TLS | You own upgrades, backups and capacity |
| **+ Messaging Topology Operator** | Little extra | Declare queues, exchanges, bindings, policies and users as Kubernetes resources in Git | Do not change the setup in the management screen |
| **Helm chart (e.g. Bitnami)** | Medium | A quick start for one or two clusters | Bitnami changed the terms of its free images and charts in 2025; check the current terms before you depend on them |
| **Virtual machines** | High | Old systems; no Kubernetes | You patch, upgrade Erlang and set up clustering by hand |
| **Hosted RabbitMQ provider** (e.g. CloudAMQP, via Azure Marketplace; check availability) | Almost none | Small teams that want RabbitMQ behaviour without running it | Plan limits, choice of regions, where data is stored |

**Licensing.** RabbitMQ is open source under the **Mozilla Public License 2.0**, with no fee per node. Broadcom (formerly VMware) sells a paid edition, Tanzu RabbitMQ, with support and extra features. Prices are not public.

> **Boundary check:** If you run RabbitMQ yourself, you own everything that Service Bus gives you free. This means patching, upgrades of Erlang and RabbitMQ, and backups of definitions. It also means capacity, certificates and on-call. Plan for the people, not only the VMs.

QuickCart's target design for the NorthStar setup:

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

The cluster as code with the Cluster Operator (shape only; check the CRD fields for your operator version):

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

The queue and its safety limit, as Topology Operator resources:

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

> **Aha!** A **policy** applies to every matching queue, also one that a future engineer creates without thinking about limits. So "every queue has a limit" is true by default, not only when people remember.

> **Watch out!** Arguments set when a queue is declared (`x-max-length`) win over policy values for that queue. Declaring a queue again with *different* arguments fails with a channel error. Choose one place for each setting, and keep it in Git.

### Topology as code

**The method, in plain English:**
1. Declare the exchanges first: the main topic exchange and the dead-letter fanout exchange.
2. Declare quorum queues with a dead-letter exchange, a delivery limit and a size limit.
3. Bind each queue with a routing-key **pattern**. Use an exact key for one case only if you really mean it.
4. Declare the parking queue and bind it to the dead-letter exchange.
5. Declare the retry queues, one set for each work queue. Each has a TTL and no consumer. Its dead letters go through the default exchange straight back to its own work queue.
6. Run this at startup and in CI. Declaring again changes nothing. But declaring the **same name with different arguments** throws `406 PRECONDITION_FAILED` and closes the channel. So a CI test finds differences before production does.

**Special cases:**

- **Changing a queue's arguments.** You cannot declare `pick.list.work` again with a new `x-delivery-limit`. Either put the setting into a policy (policies can change while running), or create a new queue, bind it, and move the old messages with a shovel.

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

**The method, in plain English:**
1. One connection per process, created once. Connect to **all** nodes, not only one.
2. Turn on automatic recovery and heartbeats (alive signals), so half-dead connections are noticed.
3. Create the channel **with publisher confirms on**. Confirms belong to one channel, and you ask for them when you create it.
4. Publish to an **exchange** with a routing key that has levels, never to a queue.
5. Set `mandatory: true`. Treat a returned message as a bug in production, and alert on it.
6. Mark the message persistent. Give it a **deterministic** `MessageId` (`QC-20417:allocate-shipment`), so consumers can remove duplicates.
7. Never publish on one channel from two threads at the same time. Use a lock, or one channel per worker.
8. If the broker nacks or returns the message, **throw an error**. Never tell the caller that it worked.
9. For orders, call this from the **outbox relay** ([Chapter 3](#messaging-outbox)), not from the request handler.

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

A publish can end in three ways. Here is what the outbox relay sees in each:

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

> **Try this yourself:** Comment out `mandatory: true` and publish with a routing key that nobody binds (`shipment.mars.allocated`). Watch the publish "succeed". Put the line back and watch `OnReturnedAsync` run. That one setting is the difference between a log line and six lost hours.

**Special cases:**

- **One publish at a time.** The lock plus waiting for the confirm means one message on the way per publisher. At 5 ms per confirm (illustrative), that is about 200 messages a second. This is enough for the Shipping connection. For more, publish a batch and wait for all its confirms together, or use several channels.
- **Blocked connections.** When the memory alarm fires, `BasicPublishAsync` just waits. Without a cancellation token with a time limit, the relay hangs silently. Pass a token, and log the connection's "blocked" event.

### The consumer

**The method, in plain English:**
1. Set **prefetch** with `global: false` (for each consumer). Start at 20.
2. Consume with **manual acknowledgement** (`autoAck: false`), so your code sends the ack.
3. Check the **idempotency key** first. Delivery again after every reconnect is normal, so duplicates are normal ([Chapter 2](#messaging-delivery)).
4. Do the work, record it as processed, **then** ack, in that order.
5. Choose the failure path on purpose:
   - it can never succeed (bad JSON, unknown version) → `nack(requeue: false)` → parked;
   - a temporary fault, and retries are left → publish a copy to the right **retry queue** with `x-retry-count + 1`, **then** ack the original;
   - no retries left → `nack(requeue: false)` → parked.
6. Watch for the broker **cancelling** the consumer (`consumer_timeout`). Log it and exit, so Kubernetes restarts the pod.
7. At shutdown: cancel the consumer, let the work in progress finish, then close.
8. Create **one channel per consumer**. Never share it between threads.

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

> **Watch out!** Test the whole retry path in CI. Make a message fail on purpose and wait for the TTL. Then check that it comes back to **this** queue exactly once, and to no other queue. A common mistake is a retry that dead-letters into the main exchange. It either loses its routing key or is copied into every bound queue. The code also saves `x-original-routing-key`, so a parked message can always be replayed to the right place.

**Special cases:**

- **Shutdown in the middle of a message.** When the pod stops, the token is cancelled and the handler throws `OperationCanceledException`. The handler does not ack or nack. So closing the channel returns the message to the queue for another pod. A good message is not parked.
- **Two deliveries of one message at the same time.** After a reconnect, a second delivery can arrive while another pod is still handling the first copy. "Check, then mark" lets both pass. Make `MarkProcessedAsync` an insert that fails on a duplicate key, in the same transaction as the pick list.
- **By default, handlers run one at a time per channel.** The v7 client gives one delivery at a time. To change this, increase its consumer dispatch concurrency (check the option name). Prefetch 20 does not mean 20 at the same time.

> **Mini-challenge:** The warehouse API is down for 45 minutes. With the consumer's retry steps, what happens to a message first received at minute 0? What would you change if such outages are common?
>
> <details><summary>Answer</summary>
>
> It retries at about 0.5, 1, 6, 11 and 41 minutes and fails each time. It is parked at the sixth failure, around minute 41, a few minutes before the API works again. Someone must replay it. If 45-minute outages are normal, add a longer step (or two 30-minute steps). Or let the consumer stop consuming while a circuit breaker (automatic stop switch) on the warehouse API is open. Then messages wait in the queue and do not use up retries ([Chapter 8](#messaging-failures)).
>
> </details>

### Parked-queue triage and replay

"A thousand parked messages? That's a week of work!" said Amit.

"Usually it's one bug," said Arjun. "Read first, replay later."

**The method, in plain English:**
1. **Look before you act.** Get messages one at a time with `BasicGet`. Never connect a normal streaming consumer to a parking queue.
2. Read **`x-death`**: first queue, exchange, routing key, reason, count. (Text values arrive as `byte[]`, which surprises everyone the first time.)
3. **Group by reason.** A thousand parked messages usually have one bug.
4. **Fix the cause first.** If you replay into a consumer that is still broken, the parking queue fills again and you lose an hour.
5. Replay to the **original queue** named in `x-death`, through the default exchange. Then only the failed consumer sees the message again. (Replaying to the original *exchange* would also deliver it again to every other queue bound to that key.) Reset `x-retry-count`, but keep the `MessageId`.
6. Ack the parked copy **only after** the broker confirms the replay publish.

After a fix, you can replay many messages with a **shovel**, without any code. This works if each work queue has its own parking queue (worth doing when a vhost, a virtual broker, has more than a few work queues):

```bash
rabbitmqctl set_parameter shovel replay-picklist \
  '{"src-uri":"amqp:///warehouse","src-queue":"pick.list.parked",
    "dest-uri":"amqp:///warehouse","dest-queue":"pick.list.work",
    "dest-add-forward-headers":true,"ack-mode":"on-confirm",
    "src-delete-after":"queue-length"}'
```

`src-delete-after: queue-length` makes the shovel stop after it moved the messages that were there when it started. Without it, a message that fails again goes round between the queues for ever. Remove the shovel when you finish: `rabbitmqctl clear_parameter shovel replay-picklist`.

[Chapter 8](#messaging-failures) explains DLQ checking for all three brokers in more detail.

### Security: TLS, vhosts, permissions and Entra ID

"Service Bus came with its certifications. And this one?" asked Meera.

"Read the last row," you said. "Here, that's our work."

| Layer | QuickCart's setting |
|---|---|
| **Transport** | TLS (encryption) 1.2+ for clients **and** between nodes. AMQP only on 5671; 5672 closed. |
| **Isolation** | One **vhost** for each business area (`/warehouse`, `/returns`). Separate vhosts have separate exchanges, queues and permissions. |
| **Authorization** (what you may do) | Permissions per vhost as three patterns: configure, write, read. The Shipping connection can **write** to `shipments` and do nothing else. |
| **Authentication** (who you are) | Service identities through the **OAuth 2.0 plugin with Microsoft Entra ID**, which creates the tokens (RabbitMQ documents this; check the guide for your version). The app gets a token from Entra ID (for example with a managed identity) and sends it as the password. It gets a new one before the old one expires. |
| **Defaults** | The `guest` user is **deleted**. (It can connect only from localhost anyway, which breaks every first Docker setup.) |
| **Network** | Only `ClusterIP` services, Kubernetes NetworkPolicy, private AKS. Reach the management screen with `kubectl port-forward`, **never** by a public IP. |
| **Data** | Encrypt disks (Azure managed disks do this by default). Encrypt personal data **inside the message body**, because RabbitMQ cannot encrypt single messages. |
| **Compliance** | All your responsibility. You get no ready certification, as you do with Service Bus. This is a real cost difference that comparisons rarely show. |

**Special cases:**

- **Tokens expire; connections do not.** An Entra ID token given at connect time expires, usually after about an hour. A long AMQP connection must get new credentials before then, or the broker closes it. Check how your client version updates the secret on an open connection.

### Monitoring: the alerts that would have caught both crises

Use the built-in **`rabbitmq_prometheus`** plugin (port 15692). Collect its data with **Azure Monitor managed Prometheus** and show it in **Azure Managed Grafana**. **Never poll the management HTTP API** for automatic monitoring.

It adds up data from every queue and is expensive. On a cluster with tens of thousands of queues, it can use more CPU than the real traffic. The management API is for people; the Prometheus address is for machines.

| Alert | Expression (PromQL) | Why |
|---|---|---|
| **Publishers blocked** (page: wake someone) | `sum(rabbitmq_connections_blocked) > 0` for 1m | Thursday's outage, as the app sees it |
| **Memory near the limit** (page) | `100 * rabbitmq_process_resident_memory_bytes / rabbitmq_resident_memory_limit_bytes > 70` for 5m | The early warning: it fires **before** the brake |
| **Queue has messages but no consumers** (page) | `rabbitmq_queue_consumers{queue=~".*\\.work"} == 0 and rabbitmq_queue_messages_ready > 0` for 5m | The forklift consumer at zero; the `consumer_timeout` cancellation |
| **Consumers waiting for work** (ticket) | `avg by (queue)(rabbitmq_queue_consumer_utilisation) < 0.4` with a backlog | Prefetch too low, or one consumer keeping everything, as on Tuesday |
| **Queue not emptying** (page) | `deriv(rabbitmq_queue_messages_ready[15m]) > 0 and rabbitmq_queue_messages_ready > 10000` | It grows and will not catch up |
| **Network split** (page) | `sum(rabbitmq_cluster_partition_count) > 0` | The cluster is split in two |
| **Parked queue not empty** (ticket to the owner) | `rabbitmq_queue_messages{queue=~".*parked"} > 0` for 15m | Poison messages need a person |
| **Messages with no route** (page) | A counter from your `BasicReturn` handler `> 0` | Typing mistakes in bindings, missing queues |

Metric names change between plugin versions. Check each expression against your cluster's `/metrics` output before you trust the alert.

**Thursday with these alerts.** Three days before the outage, the forklift consumer was scaled to zero. "Queue has messages but no consumers" pages within 5 minutes. If you ignore it, "Queue not emptying" pages when the backlog passes 10,000.

If you ignore that too, "Memory near the limit" fires well before 13:52. That is three chances, three days early, instead of 37 minutes with nothing shipped.

### Production guardrails

The second and the third point alone would have prevented both incidents.

- [ ] Every durable queue is a **quorum** queue; `rabbitmqctl list_queues name type` shows no classic mirrored queues.
- [ ] Every queue has a **size limit** from a policy for the whole vhost: `max-length` + `overflow: reject-publish`.
- [ ] **Prefetch** is set in the shared client library (20 by default), not left to each service.
- [ ] Publishers use **confirms**, **persistent** messages and **`mandatory: true`** with a return handler that alerts.
- [ ] Consumers use **manual ack**, ack **after** the work, and are **idempotent** on a deterministic `MessageId`.
- [ ] `BasicNack(requeue: true)` never appears without a maximum number of retries; quorum queues have `x-delivery-limit`.
- [ ] Retry queues send dead letters back to **their own work queue**, not the main exchange. A CI test proves that a retried message returns exactly once.
- [ ] Every work queue has a **dead-letter exchange** and a **parking queue** with a named owner and an alert.
- [ ] One connection per process, **one channel per thread**; the library's design enforces it.
- [ ] `consumer_timeout` fits the real worst-case handler; a cancelled consumer stops the process.
- [ ] The setup lives in **Git** (code or Topology Operator), is tested in CI, and is never typed into the management screen.
- [ ] 3 or 5 nodes over zones; restart **one node at a time** (`OrderedReady`, PodDisruptionBudget `maxUnavailable: 1`).
- [ ] Monitoring reads the **Prometheus** address; the management screen is never public, and scripts never poll it.
- [ ] No job uses a queue as an archive. For replay, use a stream or Kafka.

---

## Hands-on lab

Here you make Tuesday and Thursday happen again, but on your own laptop. You need Docker and the .NET SDK. Fifteen minutes.

```bash
docker run -d --name rabbit -p 5672:5672 -p 15672:15672 rabbitmq:4-management
# Management UI: http://localhost:15672  (guest / guest — local only)
```

**Lab 1: watch one consumer take work from nineteen.**
1. In the management screen, create a quorum queue `lab.work`. Then publish about 5,000 messages to it. Use a small console app, or RabbitMQ's PerfTest tool (`docker run --rm --network host pivotalrabbitmq/perf-test --help` shows the options for producers, consumers, prefetch and consumer delay).
2. Start **one** slow consumer (wait 200 ms per message) with the default prefetch.
3. Now start **nineteen more** consumers.
4. Open **Queues → lab.work → Consumers**. Look: one consumer holds thousands of unacked messages, and nineteen hold none.
5. Stop everything, fill the queue again, and repeat with `BasicQos(prefetchCount: 20)`. Look: the work spreads over all twenty, and `consumer_utilisation` goes up.

**Lab 2: pull the emergency brake.**
1. Set the memory limit very low: `docker exec rabbit rabbitmqctl set_vm_memory_high_watermark absolute 50MB` (check the exact command for your version with `rabbitmqctl help set_vm_memory_high_watermark`).
2. Publish all the time from a producer. Look: the **Connections** tab shows your publisher as **blocked**, and your publish calls hang. Consumers still work.
3. Now declare a second queue with `x-max-length: 1000` and `x-overflow: reject-publish`. Set the limit back (`set_vm_memory_high_watermark 0.6`), and publish 2,000 messages to it with confirms on. Look: the extra messages are **nacked** for that one queue only, and nothing else changes.

**Lab 3: lose a message, then catch it.**
1. Publish to a topic exchange with a routing key that no queue is bound to, **without** `mandatory`. The publish succeeds, and the message is gone.
2. Do it again **with** `mandatory: true` and a `BasicReturnAsync` handler. Look: the return arrives with reply code `312 NO_ROUTE`.

> **Mini-challenge:** Add a second retry step (`retry.5m`) to the consumer of Lab 1. Then use the `x-death` header on the parked copy to prove how many times a message that fails on purpose went round before it was parked.

---

## Production war stories

Three ordinary days: a short network problem, a normal upgrade, and a few strange lines in a log.

### The partition that ate 8,000 messages

A short network problem split a five-node cluster into 3 and 2. When it was fixed, about **8,000 messages had disappeared**. The queues were **classic mirrored queues**.

Both halves accepted writes during the split, and afterwards one half's messages were thrown away. This is documented behaviour. The team found the loss only by comparing with the sending system.

All durable queues moved to **quorum queues** that quarter. With Raft, the smaller side refuses writes and the larger side keeps working: slower, but the two sides never differ.

### The upgrade that restarted everyone at once

A normal version upgrade made **every quorum queue unavailable for 8 minutes**. The StatefulSet used `podManagementPolicy: Parallel`, so all five nodes restarted together. With no majority alive, no queue could choose a leader.

The fix: `OrderedReady`, a PodDisruptionBudget with `maxUnavailable: 1`, and a readiness probe that says "ready" only when the node has **fully rejoined** the cluster. (The Cluster Operator does most of this for you, one reason why QuickCart chose it.)

### Acked but never processed

For weeks, a service logged some "unknown delivery tag" errors, and the team ignored them as noise. Then one order was found **acknowledged but never processed**. One channel was shared by many threads.

Acks at the same time damaged the channel's sequence of delivery tags, so acks reached the wrong messages. The fix was one channel per worker. A channel pool in the shared library enforces it, so sharing is not possible.

The lesson: **"rare, harmless-looking" errors from a messaging client are almost never harmless.**

---

## Interview corner

Answer aloud before you read on. Arjun knows the third question from real life.

**Q: What is a routing key, and why does RabbitMQ's exchange model matter?**
It is a label on the message that the exchange compares with binding patterns. With a topic exchange, `shipment.eu.allocated` matches `shipment.*.allocated`, `shipment.eu.*` and `#`. Publishers never name queues. So new consumers subscribe by adding bindings, with no change and no new deployment of the producer. Full answer in the [foundational bank](#messaging-interview-foundational).

**Q: Explain prefetch, and why RabbitMQ's default is dangerous.**
It is the number of unacked messages sent to one consumer. The default has no limit. So the first consumer keeps the whole queue while the others wait, and that memory counts against the limit. Set it for each consumer (`global: false`), starting at about 20, and use `consumer_utilisation` to tune it. On Service Bus, prefetch is a risk to *correct results*, because prefetched messages hold locks. See the [production bank](#messaging-interview-production).

**Q: Your RabbitMQ cluster is blocking publishers. Walk me through it.**
Recognise it: all publishers stop at once and consumers keep working, so it is a memory or disk limit, not a crash. Find the big queue (`list_queues name messages memory`). Empty it by adding consumers. Get temporary space by raising the limit (and set a reminder to set it back). Free disk space if disk was the cause. Deleting the messages of an unimportant queue is the last choice. Then stop it happening again: limit every queue with `reject-publish`, and ask why a queue was used as an archive.

**Q: You inherit a queue with 40 million messages. What do you do?**
First make things stable: are publishers blocked? Then decide if the data is still worth processing, which is a business decision. If it is, move the backlog with a shovel to **separate** servers and process it there, so recovery does not compete with live traffic. Then fix both causes: why it grew, and why it was **allowed** to grow. The [principal bank](#messaging-interview-principal) has the full model answer with follow-up questions.

**Q: Why were classic mirrored queues removed, and what replaces them?**
During a network split, both sides could accept writes, and afterwards one side's messages were thrown away. **Quorum queues** use Raft: only the side with the majority accepts writes. So a split reduces availability, but loses no data.

---

## Check your understanding

1. Twenty consumer pods, one at 100% CPU and nineteen idle. What's the most likely cause?

<details><summary>Answer</summary>

No prefetch limit. The first consumer took every message into its own buffer, and nothing was left for the others. Set a prefetch for each consumer (start at 20) and restart.

</details>

2. Why did a forklift telemetry backlog stop Shipping, which never published to that queue?

<details><summary>Answer</summary>

The memory limit covers the whole node, and the alarm blocks publishers in the whole cluster. One queue with no size limit used all the shared memory.

</details>

3. A publish with `mandatory: true` matches no binding. What does the publisher receive?

<details><summary>Answer</summary>

A `basic.return` with reply code 312 `NO_ROUTE`, and then a confirm. Code that checks only the confirm would wrongly mark it as published.

</details>

4. Why does each retry tier dead-letter through the default exchange instead of back to `shipments`?

<details><summary>Answer</summary>

Through `shipments`, the message would have the retry queue's name as its key and would match nothing. With the right key, it would be copied to every bound queue. The default exchange sends it only to its own work queue.

</details>

5. You need 7 days of replay for shipment events. Quorum queue, stream or Kafka?

<details><summary>Answer</summary>

Not a quorum queue, because that is a queue used as an archive. A stream is enough for a few days inside RabbitMQ. Use Kafka or Event Hubs if the replay needs grow.

</details>

6. A five-node cluster restarts all nodes at once during an upgrade. What happens to quorum queues?

<details><summary>Answer</summary>

No queue has a majority, so no queue can choose a leader. They are not available until enough nodes rejoin. Restart one node at a time.

</details>

## Key takeaways

- RabbitMQ's great strength is **routing**. Publishers send to an exchange with a key that has levels, and consumers subscribe with binding patterns. Producers never change.
- Use a **topic exchange** by default, **quorum queues** for anything that must survive and **streams** for short replay. Never use classic mirrored queues.
- Safe messages need **durable queues + persistent messages + publisher confirms**. Add **`mandatory`**, so a message with no route cannot disappear silently.
- **Set prefetch** (start at 20). With no limit, adding consumers is useless. `consumer_utilisation` tells you when the value is wrong.
- **Give every queue a size limit** with `reject-publish`, best through a policy for the whole vhost. If not, one forgotten backlog blocks every publisher in the cluster.
- Never requeue without thinking. Use **TTL retry queues** (one set per work queue, sending straight back to it) for backoff, **dead-letter exchanges** for parking, and the **`x-death`** header to find the cause.
- **One channel per thread.** Handle **consumer cancellation**. Restart **one node at a time**.
- On Azure you run it yourself. Use **AKS + Cluster Operator + Topology Operator**, private networking and Entra ID tokens through the OAuth 2 plugin. Use managed Prometheus for monitoring.
- RabbitMQ is the best router and task queue of the three, and it is **not a log**. [Chapter 7](#messaging-choosing) compares all three.

---

## Next steps

- [Chapter 7 · Choosing a broker](#messaging-choosing)
- [Chapter 8 · Poison messages, DLQs and sagas](#messaging-failures)
- [Chapter 11 · Operations and 3 AM war stories](#messaging-operations)

## Sources

- RabbitMQ documentation: AMQP 0-9-1 model, exchanges and routing, quorum queues, streams and super streams. Publisher confirms and consumer acknowledgements, consumer prefetch, dead-letter exchanges, TTL and queue length limits. Memory and disk alarms, flow control, consumer timeout and clustering. Federation and shovel, the Prometheus plugin, and OAuth 2.0 with Microsoft Entra ID. Link: [rabbitmq.com/docs](https://www.rabbitmq.com/docs)
- RabbitMQ blog and release notes for 4.0 (removal of classic queue mirroring; quorum queue delivery limits): [rabbitmq.com/release-information](https://www.rabbitmq.com/release-information)
- RabbitMQ Cluster Operator and Messaging Topology Operator: [rabbitmq.com/kubernetes/operator](https://www.rabbitmq.com/kubernetes/operator/operator-overview)
- RabbitMQ .NET client (v7 async API): [github.com/rabbitmq/rabbitmq-dotnet-client](https://github.com/rabbitmq/rabbitmq-dotnet-client)
- Microsoft Learn: Azure Monitor managed service for Prometheus; Azure Managed Grafana; AKS availability zones; Azure Key Vault provider for Secrets Store CSI Driver: [learn.microsoft.com](https://learn.microsoft.com/azure/)
- Gregor Hohpe and Bobby Woolf, *Enterprise Integration Patterns*: message router, dead letter channel, competing consumers.
- Martin Kleppmann, *Designing Data-Intensive Applications*, chapter 11: message brokers vs logs.
