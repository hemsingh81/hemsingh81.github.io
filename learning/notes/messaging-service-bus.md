---
title: Chapter 4 · Azure Service Bus, the enterprise workhorse
track: Messaging
date: 2026-12-01
summary: A deep dive into Azure Service Bus told through QuickCart's move to Premium, covering queues, topics, filters, PeekLock and lock renewal, settlement, sessions, scheduling, TTL, duplicate detection, transactions, geo options, security, monitoring and cost, with C# and Bicep for each.
---

## In short

Azure Service Bus is a **job board with leases**, not a log. A message is a piece of work: the broker hands it to one worker, **locks** it for a short time, and deletes it only when that worker says "done". Almost every Service Bus outage is somebody forgetting that the lock is a lease that runs out.

> **Related tracks:** [Azure Services Field Guide: Ch 5 · Messaging, events, APIs and workflows](#azs-integration); [Observability and SRE: Ch 3 · Tracing across async boundaries](#sre-async-tracing).

This chapter covers every feature you'll use in production: queues, topics, filters, PeekLock, lock renewal, prefetch, the four ways to settle a message, sessions, scheduling, TTL, duplicate detection, auto-forwarding, transactions, large messages, throttling, geo-recovery, security, monitoring and cost. You'll see how Kafka and RabbitMQ handle the same problem, and get the C# and Bicep to do it properly.

---

## The production crisis

### "Why did Ishita get four invoices?"

It's year two. QuickCart has outgrown its first queues. The checkout events you introduced in [Chapter 1](#messaging-why) now flow through a **Service Bus Premium** namespace called `qc-orders-sb-eu`. It has four messaging units, a topic called `order-events` and a handful of subscriptions. Idempotency keys exist since the double-charge disaster in [Chapter 2](#messaging-delivery). An outbox relay publishes every event since the ghost shipments in [Chapter 3](#messaging-outbox). Everyone feels grown-up.

Then comes the end-of-quarter sale.

**09:00.** The sale opens. Orders jump to roughly six times normal. The **invoice worker** subscribes to `PaymentCaptured`, renders a PDF invoice and emails it. It's handling about 40 invoices a second and keeping up.

**09:12.** The template service that the PDF renderer calls for fonts and logos starts to slow down. A PDF that took 3 seconds now takes 25.

**09:14.** Tarun Bhatia, Checkout lead, posts in the incident channel:

> **Tarun:** "Customer support is getting calls. People are receiving the same invoice two, three, four times."

**09:16.** Ishita, a loyal QuickCart customer, has four identical emails for order **QC-20417**, each with a PDF attached. She forwards all four to support with one word: *"Really?"*

**09:21.** Pallavi Shah, payments lead, joins with the question that matters most:

> **Pallavi:** "Is the *payment capture* running more than once too?"

It is. The capture handler is being delivered three and four times. But since Chapter 2, every capture carries an **idempotency key** to PayGate, so PayGate quietly returns the original result for every repeat. **Nobody is charged twice.** The invoices had no such protection.

**09:40.** You open the worker configuration and find the cause in four lines:

```csharp
PrefetchCount = 200,              // "tuned for throughput" six months ago
MaxConcurrentCalls = 8,
MaxAutoLockRenewalDuration = TimeSpan.Zero,   // renewal switched off
// queue lock duration: 60 seconds (the default)
```

Two hundred messages sit in each worker's local buffer, **already locked**, with the 60-second clock running. At 25 seconds per PDF and 8 at a time, the last message in that buffer waits more than **ten minutes** before anyone touches it. Its lock expired nine minutes ago. The broker has already given it to another worker, and to another after that.

### The same week, two more surprises

**Wednesday.** The fraud team adds a `high-value-orders` subscription with a careful filter: `[high-value] = true`. Within an hour they're drowning, because it receives **every order**, about 50 times the expected volume. The filter is correct in the portal. Nothing is wrong with it. Something is wrong *next to* it.

**Friday.** Before Black Friday you run a load test. KEDA scales the payment worker to **60 pods**. Throughput doesn't move, the backlog grows, and most pods sit idle. The queue has sessions turned on, and the test script uses **8 test orders**.

Naina Oberoi, CTO, sums up the week:

> **Naina:** "We picked Service Bus *because* it was the boring, managed option. Why is the boring option on fire three times in one week?"
>
> **You:** "Because we've been treating it like a database table. It's a lease system. Once we design for leases, it really is boring, in the best way."

This chapter is that redesign.

> **Production war story:** These three crises are the three most common Service Bus incidents in real systems. A lock-expiry storm, the `$Default` rule and the session concurrency cap each show up in teams' first year on the product. None of them throws an error. All three look like "the system is working, just strangely".

---

## The core concept in plain English

### A message is a job, not a fact

Kafka (Chapter 5) keeps a **log**: a permanent diary that many readers can reread. Service Bus keeps a **to-do board**. Every card on the board is a job. A worker takes a card, the board marks it as taken, and the card disappears when the worker says it's finished. If the worker never comes back, the card goes back on the board for someone else.

Everything in this chapter follows from that one idea:

| The idea | What follows |
|---|---|
| A message is a job | Once completed, it's **deleted**. There is no replay. |
| One worker owns a job at a time | The broker needs a **lock** so two workers don't do the same job. |
| The broker can't tell slow from dead | The lock must **expire**, so a crashed worker can't hide a job forever. |
| Jobs can fail | Every job needs an ending: done, retry, give up or later. Those are the four **settlement** calls. |
| Some jobs fail forever | They go to a **dead-letter queue** for a human, instead of looping forever. |

> **Aha!** The question "can we reprocess last week's orders?" has no answer on Service Bus, because completed messages no longer exist. If you might ever need replay, you need a log next to it. That's why QuickCart adds Event Hubs in [Chapter 5](#messaging-kafka).

### The building blocks

| Block | Plain English | Analogy |
|---|---|---|
| **Namespace** | The container: one hostname, one bill, one capacity setting | The post office building |
| **Queue** | Point to point: each message goes to exactly one worker | A single counter with a queue of people |
| **Topic** | Publish/subscribe: one message in, one copy per subscription | A printing press |
| **Subscription** | A named, durable copy of a topic's messages, with a filter. Behaves like a queue. | A personalised edition of the newspaper |
| **Rule / filter** | A broker-side test on message properties that decides which subscription gets a copy | The sorting machine |
| **Session** | A group of messages with the same `SessionId`, delivered in order to one worker at a time | A personal banker who handles only your account |
| **Dead-letter queue (DLQ)** | A built-in sub-queue on every queue and subscription, for messages that will never succeed | The "return to sender" shelf |
| **Messaging unit (MU)** | Premium's unit of dedicated capacity | Renting more counters at the post office |

Here's how those blocks nest inside one namespace:

```mermaid
flowchart TB
  NS["Namespace<br/>one hostname, one bill, one capacity setting"]
  Q["Queue<br/>each message to one worker"]
  T["Topic<br/>one copy per subscription"]
  S["Subscription<br/>a durable copy that behaves like a queue"]
  R["Rules, each with a filter<br/>on message properties"]
  QD["Dead-letter queue<br/>built into every queue"]
  SD["Dead-letter queue<br/>built into every subscription"]
  SE["Sessions, if switched on<br/>messages grouped by SessionId"]
  NS -->|"contains"| Q
  NS -->|"contains"| T
  T -->|"one or more"| S
  S -->|"decide which copies arrive"| R
  Q --> QD
  S --> SD
  Q -.-> SE
  S -.-> SE
```

### PeekLock: a library loan with a due date

There are two ways to receive a message, and they're the two answers to "do we acknowledge before or after the work?" from [Chapter 2](#messaging-delivery):

- **ReceiveAndDelete** is **at-most-once**. The broker deletes the message the moment it puts it on the wire. If your process dies a millisecond later, the message never existed: no retry, no trace, no DLQ.
- **PeekLock** is **at-least-once**, and it's the default. The broker gives you a copy and keeps its own, marked *locked*. Other workers can't see it. When you finish, you tell the broker what happened.

Think of PeekLock as a **library loan**. You borrow the book (the message) and it's yours until the due date (the **lock duration**, 60 seconds by default, 5 minutes at most). You have three options:

1. **Return it on time** (settle the message).
2. **Renew the loan** before it's due (lock renewal).
3. **Do nothing.** The library assumes you lost it and lends it to someone else (the lock expires and the message is redelivered).

Option 3 is how Ishita got four invoices. The library didn't know the first borrower was still reading. It saw an overdue book and lent it out again.

```mermaid
sequenceDiagram
  participant SB as Service Bus
  participant A as Invoice worker A
  participant B as Invoice worker B
  participant E as Email service
  SB->>A: deliver invoice for QC-20417, lock 60 s
  Note over A: message waits in the prefetch buffer
  Note over SB: 60 s pass with no renewal, lock expires
  SB->>B: redeliver, DeliveryCount 2
  B->>E: send invoice email
  A->>E: send invoice email
  A->>SB: complete
  SB-->>A: MessageLockLost
  Note over A,B: two emails, no error until the very end
```

> **Aha!** Worker A only finds out its lock was lost when it tries to **complete**, *after* it has already sent the email. The error arrives after the damage. That's why lock-expiry duplicates look like "no errors, just weird customer complaints".

### Prefetch: the hidden lock timer

**Prefetch** lets the client pull messages into a local buffer before your code asks for them. It saves round trips. The catch is that **a prefetched message is already locked**, and its clock starts the moment it lands in the buffer, not when your handler picks it up. The processor's automatic lock renewal only starts when the message reaches your handler, so a message waiting in the buffer gets no renewal.

A simple formula tells you whether you're safe:

> **Worst-case wait in the buffer ≈ (prefetch count ÷ concurrent handlers) × handler time**

QuickCart's sale day: (200 ÷ 8) × 25 s = **625 seconds**, against a 60-second lock. The last message was doomed before it arrived.

**Default to `PrefetchCount = 0`.** Turn it on only after you've measured that you need it. If you do, keep the formula's answer well under the lock duration, even with your *slow-day* handler time.

### Settlement: every message needs an ending

Every message you receive in PeekLock mode must end in exactly one of four ways, on every code path:

| Call | What happens | Use it when | Library analogy |
|---|---|---|---|
| `CompleteMessageAsync` | Deleted | The work succeeded | Return the book |
| `AbandonMessageAsync` | Lock released, `DeliveryCount` + 1, redelivered straight away | A transient failure worth retrying now | Hand it back unread so someone can try again |
| `DeadLetterMessageAsync` | Moved to the DLQ with a reason you write | It will **never** succeed: bad data, a business rejection | Send it to the repair desk with a note |
| `DeferMessageAsync` | Hidden, but kept; fetch it later **by sequence number** | It arrived early and you need it later, not now | "Hold this for me behind the desk" |

```mermaid
flowchart TB
  R["Message received<br/>PeekLock, locked for you"] --> D{"What happened?"}
  D -->|"work succeeded"| C["Complete<br/>message deleted"]
  D -->|"transient failure"| A["Abandon<br/>lock released, DeliveryCount + 1"]
  D -->|"will never succeed"| X["DeadLetter<br/>parked with a reason"]
  D -->|"arrived early"| F["Defer<br/>fetch later by sequence number"]
  D -->|"you said nothing"| T["Lock expires<br/>like Abandon, plus a duplicate risk"]
  A --> M{"DeliveryCount over MaxDeliveryCount?"}
  T --> M
  M -->|"no"| R
  M -->|"yes"| X
```

Two rules make this safe:

1. **Let `MaxDeliveryCount` do the retry counting.** After the set number of deliveries (QuickCart uses 5), the broker dead-letters the message on its own. Don't build a second retry counter in your own code.
2. **Dead-letter what will never work, straight away.** A malformed body will never parse, and a declined card will never be approved. Abandoning those five times means five wasted deliveries and five misleading log lines.

### Topics, subscriptions and the `$Default` trap

A **topic** is a printing press, and each **subscription** is a personalised edition. Each subscription has **rules**, and each rule has a **filter**. A message gets copied into a subscription if **any** of its rules match.

Read that sentence again: *any of its rules*. That's the whole `$Default` story:

1. Every new subscription is created with a rule called `$Default` whose filter is `1=1`, so it matches everything.
2. The fraud team **added** a rule: `[high-value] = true`.
3. Rules are combined with **OR**. Everything matched `$Default`, so everything was delivered.

The filter was right. The rule they forgot to delete was wrong.

Here's one ordinary order arriving at the fraud team's subscription:

```mermaid
flowchart TB
  M["OrderPlaced for an ordinary order<br/>property high-value = false"] --> T["Topic order-events"]
  T --> SUB["Subscription fraud-review<br/>two rules"]
  SUB --> R1["Rule $Default<br/>filter 1=1, always true"]
  SUB --> R2["The fraud team's rule<br/>high-value = true"]
  R1 -->|"matches"| ANY{"Does any rule match?"}
  R2 -->|"does not match"| ANY
  ANY -->|"yes, rules are ORed"| IN["Copied into fraud-review<br/>so every order arrives"]
  IN -.->|"the fix"| FIX["Delete $Default, or create the<br/>subscription with your rule"]
```

> **Watch out!** This is the most common Service Bus misconfiguration in production, and it fails quietly. "Too much data" doesn't raise an alarm the way "no data" does. Always **delete `$Default` before adding your own rule**, or create the subscription with your rule from the start. Then add a test that counts the rules on each subscription.

Filters come in three kinds:

| Filter | How it matches | Speed | Use it for |
|---|---|---|---|
| **Correlation filter** | Exact matches on system properties (`Subject`, `CorrelationId`, `To`...) and application properties | Fastest, most efficient | "type = OrderPlaced", "region = eu" |
| **SQL filter** | A SQL-like expression over properties: `sys.Label = 'OrderPlaced' AND [high-value] = true` | Slower, more flexible | Ranges, AND/OR, `LIKE`, `IN` |
| **True / False filter** | Everything or nothing | Instant | Audit taps; switching a subscription off |

A rule can also carry an **action**: a small SQL `SET` that rewrites properties on the copy, for example `SET [priority] = 'high'`. It's useful for tagging, but don't let it grow into business logic.

> **Aha!** Filters read **properties**, never the body. The broker never deserialises your payload. So any fact you want to route on (region, type, high-value, tenant) must be copied into `ApplicationProperties` by the sender. If it's only in the JSON body, no filter can see it.

### Sessions: a personal banker per customer

A normal queue is a pool of bank tellers: whoever is free takes the next customer. That's great for throughput but bad for order. Two messages about the same order can be handled by two workers at once, and they may finish in the wrong order.

A **session** is a **personal banker**. All messages with the same `SessionId` (QuickCart uses the order ID) go to **one worker at a time, in order**. That worker holds a **session lock**, not just a message lock. No one else can touch that session until the lock is released.

Sessions come with two bonuses and one big cost:

- **Bonus 1: session state.** The broker keeps a small blob per session. Store saga progress there ("payment captured, waiting for stock") and a restarted worker carries on instead of starting over.
- **Bonus 2: deferral works well.** If `StockReserved` arrives before `PaymentCaptured`, defer it and fetch it once the payment message arrives.
- **The cost: concurrency is capped by the number of active sessions.** If only 8 orders are in flight, at most 8 workers can do anything, however many pods you run.

> **Maximum useful parallelism = min(active sessions, pods × MaxConcurrentSessions)**

That's the Friday load test: 8 sessions and 60 pods, so 52 pods idle.

> **Aha!** Sessions don't make Service Bus slower. They make it **as parallel as your data is**. Real Black Friday traffic has tens of thousands of active orders, so sessions are fine in production. The load test was wrong because its data had only 8 sessions. Always load-test with **realistic key cardinality**: how many different order IDs are in flight at once.

### Time-based features: post-dated letters and expiry dates

- **Scheduled messages** are post-dated letters. `ScheduleMessageAsync` says "deliver this at 09:00 tomorrow" and returns a **sequence number**. You can cancel the delivery with that number. QuickCart uses this for "your delivery is tomorrow" reminders and for backoff retries. No Hangfire, no cron, no timer service.
- **Time to live (TTL)** is an expiry date. Set it per message (`TimeToLive`) or per entity as a default. A payment authorisation that's 30 minutes old is worse than useless, so let the broker throw it out. With **dead-lettering on expiration** turned on, expired messages go to the DLQ instead of vanishing silently.

> **Watch out!** A queue is not an archive. The Basic tier caps TTL at 14 days. Standard and Premium allow much longer TTLs, but a million old messages in a queue is a backlog, not a history. If you need history, use a log (Chapter 5) or a database.

### Duplicate detection: a bouncer with a short memory

Turn on **duplicate detection** for an entity and the broker remembers every `MessageId` it has seen within a **time window**. The default is 10 minutes, and it can be set up to 7 days. If a sender retries a send that actually succeeded (the network dropped the reply, not the message), the second copy is silently dropped.

It works only if the `MessageId` is **deterministic**: `QC-20417:OrderPlaced`, never `Guid.NewGuid()`. A new GUID on every retry means every retry looks like a new guest.

> **Aha!** Duplicate detection protects the **sending** side within a time window. It does nothing about lock expiry, abandon-and-redeliver, or a replay from the DLQ next week. Your consumers still need to be **idempotent** ([Chapter 2](#messaging-delivery)). Think of it as a seatbelt, not a crash-proof car.

### Auto-forwarding and chaining

Any queue or subscription can **auto-forward** to another queue or topic in the same namespace. QuickCart uses this two ways:

- A `payments` subscription forwards into the session-enabled `payment-commands` queue. The topic does the fan-out; the queue does the ordering.
- Several subscriptions forward their **dead letters** to one central `dlq-triage` queue (`ForwardDeadLetteredMessagesTo`), so one triage job watches everything.

Chains have a small maximum hop count, so keep them short. Learn the **transfer dead-letter queue** too: if a forward fails (the target is full, disabled or deleted), the message lands in a separate sub-queue that people forget to watch.

### Transactions: atomic, but only inside the namespace

Service Bus supports transactions **within one namespace**. You can complete an incoming message *and* send two outgoing messages as one unit: all three happen, or none do. That's how a workflow step avoids "I completed the input but crashed before sending the output".

> **Watch out!** A Service Bus transaction **cannot include your database**. "Save the order row and publish the event atomically" is still the dual-write problem, and it still needs the outbox from [Chapter 3](#messaging-outbox). Distributed transactions across your database and the broker are not supported.

### Big messages: the claim-check pattern

The Standard tier caps messages at 256 KB. Premium supports **large messages** (up to 100 MB, set per entity; check the current limit). Bigger is not better, though: a 50 MB message is slow to send, slow to lock and painful to dead-letter.

The grown-up answer is the **claim check**: put the big thing in Blob Storage and send a small message containing its address, like a coat-check ticket. QuickCart's invoice PDFs, warehouse manifests and product image batches all travel this way.

### Geo options: copying the building vs copying the post

Service Bus has two geo features, and the difference decides whether a regional disaster loses data:

| | Geo-Disaster Recovery (Geo-DR) | Geo-Replication (Premium) |
|---|---|---|
| **What's copied** | **Metadata only**: queues, topics, subscriptions, rules | **Metadata and messages** (message data and state changes) |
| **In-flight messages at failover** | **Lost** | Kept, up to whatever had replicated (depends on the replication mode) |
| **Analogy** | Copying the floor plan of the post office | Copying the floor plan **and** the post |
| **Failover** | Manual; the pairing breaks and must be rebuilt before fail-back | Promote the secondary (planned or forced) |
| **Status** | Long available on Standard and Premium | Generally available for Premium; support for partitioned namespaces was rolling out, so check current status |

```mermaid
flowchart TB
  subgraph DR["Geo-Disaster Recovery"]
    AL1["Alias hostname"] --> P1["Primary namespace<br/>West Europe"]
    P1 -.->|"metadata only"| S1["Secondary namespace<br/>North Europe"]
  end
  subgraph GR["Geo-Replication, Premium"]
    AL2["Namespace hostname"] --> P2["Primary region"]
    P2 -->|"metadata and messages"| S2["Secondary region"]
  end
  subgraph IND["Independent namespaces"]
    OUT["Outbox per region<br/>can republish"] --> R1["Region A namespace"]
    OUT --> R2["Region B namespace"]
  end
```

QuickCart learns the Geo-DR lesson the painful way in year four ([Chapter 11](#messaging-operations)): a failover drill that "worked" but lost every in-flight message. For now, write it on the wall: **Geo-DR moves the building, not the post.**

---

## How Service Bus, Kafka and RabbitMQ handle it

Every concept above exists in some form on all three brokers, built very differently. This table is the one to keep. [Chapter 7](#messaging-choosing) covers the full decision.

| Concept | Azure Service Bus | Apache Kafka / Event Hubs | RabbitMQ |
|---|---|---|---|
| **Core model** | Managed queues and topics; a message is a job | Append-only, partitioned log; a message is a fact | A smart router (exchanges) in front of queues |
| **"I'm working on it"** | PeekLock with a **lock that expires** | No lock. The consumer owns a **partition** and moves an **offset** | Unacked delivery held by the **channel** until you ack, nack or disconnect |
| **Slow consumer** | Lock expires, message redelivered elsewhere | Exceed `max.poll.interval.ms` and you're kicked out; the group **rebalances** | `consumer_timeout` closes the channel; messages requeue |
| **Retry** | Abandon; `MaxDeliveryCount` then automatic DLQ | You build it: retry topics, pause/seek | Nack/requeue (a loop risk) or dead-letter exchange + TTL retry queues |
| **Dead letters** | **Built in** on every entity, with a reason | You build a DLQ topic | Dead-letter exchange; `x-death` header records history |
| **Ordering** | Per **session**; costs concurrency | Per **partition** by key; nearly free | Per **queue** with one consumer; costs parallelism |
| **Routing / filtering** | SQL and correlation filters on properties | None at the broker; consumers filter | Exchanges: direct, topic, fanout, headers |
| **Delayed delivery** | **Native**, per message, cancellable | Not built in; needs an external scheduler | Plugin or a TTL + dead-letter trick |
| **Per-message TTL** | Yes | No (retention is per topic) | Yes |
| **Duplicate detection** | **At the broker**, by `MessageId`, within a window | Idempotent producer, plus transactions within Kafka | None at the broker; consumers dedupe |
| **Transactions** | Within a namespace, across entities | Producer transactions; read-process-write in Kafka | Publisher confirms (per channel); transactions exist but are slow |
| **Replay** | **None**: completed means deleted | **Excellent**: rewind the offset | Only with stream queues |
| **Max message size** | 256 KB Standard; large messages on Premium | About 1 MB by default (tunable) | Large is possible; keep it small |
| **Who runs it** | **Microsoft. Only managed.** | You, Confluent, or Event Hubs' Kafka endpoint | You, an operator on AKS, or a hosted provider |

### Why, when, pros and cons

**Service Bus wins when** the work is business workflow (orders, payments, approvals, fulfilment) and you want features that are **broker settings, not code**: sessions, scheduling, per-message TTL, broker-side filters, DLQs and duplicate detection. Zero brokers to run, Entra ID for security, private endpoints, and Azure's compliance certificates.

**Service Bus loses when:**

- **You need replay.** This rules it out on its own. No setting fixes it.
- **The workload is a firehose.** Tens of thousands of events per second, each copied into many subscriptions, costs a lot and throttles on Service Bus. Event Hubs and Kafka are built and priced for that shape. QuickCart moves its clickstream in [Chapter 5](#messaging-kafka).
- **You must run outside Azure** or on-premises.
- **You need the lowest possible latency.** A managed service with more layers adds tens of milliseconds. That rarely matters, but it's real.
- **You need to look inside the broker during an incident.** You can't: no logs, no shell, only the metrics and diagnostics you turned on in advance.

**Azure's other messaging services**, for completeness:

| Service | Shape | Choose it over Service Bus when |
|---|---|---|
| **Event Hubs** | Partitioned event stream with retention and replay; speaks the Kafka protocol | High-volume telemetry, clickstream, CDC, or anything you'll replay |
| **Event Grid** | Push-based event routing; reacts to Azure resource events | "Tell me when a blob lands" style notifications; very wide fan-out with no workflow |
| **Storage Queues** | Very simple, very cheap queue | You need basic jobs at huge scale and none of Service Bus's features |

---

## The Azure and C# implementation

### Azure architecture at a glance

Here's QuickCart's Service Bus estate from this chapter in one picture. Every box with an icon is a real Azure service, shown with Microsoft's official architecture icon. Click **Enlarge** to see it full screen.

```mermaid
flowchart TB
  CO["Checkout<br/>Container Apps"] -->|"OrderPlaced"| T["Service Bus Premium<br/>topic: orders"]
  T --> S1["Subscription: fulfilment<br/>SQL filter"]
  T --> S2["Subscription: invoices<br/>sessions keyed by order"]
  T --> S3["Subscription: fraud<br/>correlation filter, catch-all rule removed"]
  S1 --> W1["Fulfilment worker<br/>AKS"]
  S2 --> W2["Invoice worker<br/>Azure Functions"]
  W2 --> BL["Blob Storage<br/>claim-check PDFs"]
  S1 -.->|"after max delivery count"| DLQ["Dead-letter queue"]
  W1 -.->|"keyless access"| MI["Managed identity"]
  T -.-> MON["Azure Monitor<br/>DLQ and throttling alerts"]
  T -.->|"Geo-Replication"| T2["Service Bus Premium<br/>secondary region"]
```


> **Shape only.** The code uses `Azure.Messaging.ServiceBus` and `Azure.Identity` on modern .NET. Check names against the package versions you install.

### 1. Pick the tier and size the namespace

**The algorithm, in plain English:**

1. If you need topics, sessions or transactions, **Basic is out**: it has queues only.
2. If you need private networking, predictable latency, large messages or dedicated capacity, choose **Premium**.
3. **Standard** suits dev/test and small, steady production loads. You share capacity with other tenants and **pay per operation**, including receives that return nothing.
4. On Premium, capacity is **messaging units** in fixed steps (1, 2, 4, 8, 16). Each step doubles both capacity and cost. There's no "6".
5. Estimate from a load test, not a brochure. A rough planning number is about a thousand small messages per second per messaging unit, but measure your own message sizes and patterns.
6. If one namespace at its maximum still isn't enough, **split by domain** (orders, notifications, telemetry) before you shard by key, and move firehoses to Event Hubs.

The same choice as a decision tree:

```mermaid
flowchart TB
  Q2{"Need private networking, predictable latency,<br/>large messages or dedicated capacity?"}
  Q1{"Need topics, sessions<br/>or transactions?"}
  B["Basic<br/>queues only, never production"]
  S["Standard<br/>shared capacity, pay per operation<br/>dev, test and small steady loads"]
  P["Premium<br/>dedicated messaging units"]
  MU["Pick 1, 2, 4, 8 or 16 MUs<br/>from a load test, not a brochure"]
  SPLIT["Split by domain<br/>and move firehoses to Event Hubs"]
  Q2 -->|"yes"| P
  Q2 -->|"no"| Q1
  Q1 -->|"yes"| S
  Q1 -->|"no"| B
  P --> MU
  MU -.->|"still not enough at the maximum"| SPLIT
```

| | Basic | Standard | Premium |
|---|---|---|---|
| Queues | Yes | Yes | Yes |
| Topics and subscriptions | **No** | Yes | Yes |
| Sessions, transactions, duplicate detection | **No** | Yes | Yes |
| Max message size | 256 KB | 256 KB | **Large messages** (up to 100 MB, check the current limit) |
| Private endpoints / VNet | No | No | **Yes** |
| Capacity | Shared | Shared, throttled by credits | **Dedicated** messaging units |
| Billing model | Per operation | Base fee + per operation | **Per messaging unit per hour**; operations included |
| Zone redundancy | No | No | Yes, in supported regions |

> **Watch out!** On Premium you'll also see **partitioned namespaces**: the namespace is split into partitions for more throughput, and the messaging units are spread across them. It can't be turned on or off after creation, and some features behave differently across partitions. Check the current feature list before using it with sessions, transactions or geo-replication.

### 2. Topology as code: Bicep for the namespace, entities, rules and roles

**The algorithm:**

1. Declare the namespace with **local (SAS) authentication turned off**, TLS 1.2 or higher, public access disabled, and zone redundancy on.
2. Declare every queue, topic and subscription with **explicit settings**. Never rely on portal defaults; they differ by tier and change over time.
3. Declare each subscription's filter. Either **override the `$Default` rule** by declaring a rule with that exact name, or delete it in a post-deploy step. Then **verify** it.
4. Grant each app identity the **smallest role on the smallest scope**: Sender on one topic, Receiver on one queue. Never Data Owner on the namespace.

```bicep
// Shape only. Check the latest Microsoft.ServiceBus API version before use.
param location string = resourceGroup().location
param namespaceName string = 'qc-orders-sb-eu'
param paymentWorkerPrincipalId string
param checkoutApiPrincipalId string

resource sb 'Microsoft.ServiceBus/namespaces@2024-01-01' = {
  name: namespaceName
  location: location
  sku: { name: 'Premium', tier: 'Premium', capacity: 4 }
  properties: {
    disableLocalAuth: true          // no connection strings, Entra ID only
    minimumTlsVersion: '1.2'
    publicNetworkAccess: 'Disabled' // reach it through a private endpoint
    zoneRedundant: true
  }
}

resource orderEvents 'Microsoft.ServiceBus/namespaces/topics@2024-01-01' = {
  parent: sb
  name: 'order-events'
  properties: {
    requiresDuplicateDetection: true
    duplicateDetectionHistoryTimeWindow: 'PT10M'
    defaultMessageTimeToLive: 'P7D'
    maxSizeInMegabytes: 5120
    supportOrdering: true
  }
}

resource paymentCommands 'Microsoft.ServiceBus/namespaces/queues@2024-01-01' = {
  parent: sb
  name: 'payment-commands'
  properties: {
    requiresSession: true                   // one order at a time, in order
    maxDeliveryCount: 5                     // then automatic dead-letter
    lockDuration: 'PT1M'
    defaultMessageTimeToLive: 'P14D'
    deadLetteringOnMessageExpiration: true  // expired is visible, not silent
    requiresDuplicateDetection: true
    duplicateDetectionHistoryTimeWindow: 'PT10M'
    maxSizeInMegabytes: 5120
  }
}

resource paymentsSub 'Microsoft.ServiceBus/namespaces/topics/subscriptions@2024-01-01' = {
  parent: orderEvents
  name: 'payments'
  properties: {
    lockDuration: 'PT1M'
    maxDeliveryCount: 5
    deadLetteringOnMessageExpiration: true
    deadLetteringOnFilterEvaluationExceptions: true   // filter errors become visible
    forwardTo: paymentCommands.name                   // fan-out here, ordering there
  }
}

resource fraudSub 'Microsoft.ServiceBus/namespaces/topics/subscriptions@2024-01-01' = {
  parent: orderEvents
  name: 'fraud-review'
  properties: {
    lockDuration: 'PT1M'
    maxDeliveryCount: 5
    deadLetteringOnMessageExpiration: true
    deadLetteringOnFilterEvaluationExceptions: true
  }
}

// Declaring a rule named $Default replaces the match-everything rule with ours.
resource fraudRule 'Microsoft.ServiceBus/namespaces/topics/subscriptions/rules@2024-01-01' = {
  parent: fraudSub
  name: '$Default'
  properties: {
    filterType: 'SqlFilter'
    sqlFilter: { sqlExpression: 'sys.Label = \'OrderPlaced\' AND [high-value] = true' }
  }
}

resource paymentsRule 'Microsoft.ServiceBus/namespaces/topics/subscriptions/rules@2024-01-01' = {
  parent: paymentsSub
  name: '$Default'
  properties: {
    filterType: 'CorrelationFilter'
    correlationFilter: { label: 'OrderPlaced' }   // the fastest kind of filter
  }
}

// Built-in role IDs: check them in your tenant before relying on them.
var sbDataSender = subscriptionResourceId('Microsoft.Authorization/roleDefinitions', '69a216fc-b8fb-44d8-bc22-1f3c2cd27a39')
var sbDataReceiver = subscriptionResourceId('Microsoft.Authorization/roleDefinitions', '4f6d3b9b-027b-4f4c-9142-0e5a2a2247e0')

resource checkoutCanSend 'Microsoft.Authorization/roleAssignments@2022-04-01' = {
  name: guid(orderEvents.id, checkoutApiPrincipalId, sbDataSender)
  scope: orderEvents                       // one topic, not the namespace
  properties: {
    roleDefinitionId: sbDataSender
    principalId: checkoutApiPrincipalId
    principalType: 'ServicePrincipal'
  }
}

resource workerCanReceive 'Microsoft.Authorization/roleAssignments@2022-04-01' = {
  name: guid(paymentCommands.id, paymentWorkerPrincipalId, sbDataReceiver)
  scope: paymentCommands                   // one queue, not the namespace
  properties: {
    roleDefinitionId: sbDataReceiver
    principalId: paymentWorkerPrincipalId
    principalType: 'ServicePrincipal'
  }
}
```

**Verify after every deployment.** One CLI line in the pipeline catches the fraud-team incident before it ships:

```bash
# Fail the pipeline if a filtered subscription still has a match-all rule.
az servicebus topic subscription rule list -g rg-qc-messaging \
  --namespace-name qc-orders-sb-eu --topic-name order-events \
  --subscription-name fraud-review \
  --query "[?sqlFilter.sqlExpression=='1=1'] | length(@)"
# Expect 0.
```

If you manage topology from code instead (for example a provisioning job in the release pipeline), `ServiceBusAdministrationClient` can create a subscription **together with its first rule**, so the catch-all never exists:

```csharp
// Run from a pipeline identity with Manage rights, never from the app itself.
var admin = new ServiceBusAdministrationClient(
    "qc-orders-sb-eu.servicebus.windows.net", new DefaultAzureCredential());

if (!await admin.SubscriptionExistsAsync("order-events", "fraud-review"))
{
    await admin.CreateSubscriptionAsync(
        new CreateSubscriptionOptions("order-events", "fraud-review")
        {
            MaxDeliveryCount = 5,
            LockDuration = TimeSpan.FromMinutes(1),
            DeadLetteringOnMessageExpiration = true,
            EnableDeadLetteringOnFilterEvaluationExceptions = true,
        },
        // This rule REPLACES $Default instead of sitting next to it.
        new CreateRuleOptions("high-value",
            new SqlRuleFilter("sys.Label = 'OrderPlaced' AND [high-value] = true")));
}

// A test that would have caught the fraud incident:
await foreach (var rule in admin.GetRulesAsync("order-events", "fraud-review"))
{
    if (rule.Name == "$Default" && rule.Filter is TrueRuleFilter)
        throw new InvalidOperationException("fraud-review still matches everything");
}
```

> **Try this yourself:** run `az servicebus topic subscription rule list` against every subscription in your own namespace today. Count how many have a `$Default` rule sitting next to a custom rule. In most teams the answer isn't zero.

### 3. Sending: one client, deterministic IDs, properties for routing

**The algorithm:**

1. Create **one `ServiceBusClient` per process** and keep it. It owns the AMQP connection. A client per request exhausts sockets.
2. Authenticate with **managed identity** through `DefaultAzureCredential`. A connection string is a password with no expiry date.
3. Give every message a **deterministic `MessageId`** so duplicate detection works on retries.
4. Set **`SessionId`** when per-order ordering matters.
5. Copy routing facts into **`ApplicationProperties`** and **`Subject`**, because filters can't read the body.
6. Set a **per-message TTL** when old messages are worse than no message.
7. Send many messages as a **batch**. Let `TryAddMessage` tell you when the batch is full, and handle a single message that's too big even for an empty batch.
8. **Schedule** instead of sleeping, and keep the sequence number if you might cancel.

```csharp
public sealed record OrderPlaced(
    string OrderId, string CustomerId, string Region,
    decimal Total, string Currency, DateTimeOffset PlacedAtUtc);

public sealed class OrderEventSender : IAsyncDisposable
{
    private readonly ServiceBusClient _client;
    private readonly ServiceBusSender _orderEvents;
    private readonly ServiceBusSender _reminders;

    public OrderEventSender(string fullyQualifiedNamespace)
    {
        // Steps 1 + 2: one client, no secrets.
        _client = new ServiceBusClient(fullyQualifiedNamespace, new DefaultAzureCredential(),
            new ServiceBusClientOptions
            {
                TransportType = ServiceBusTransportType.AmqpTcp, // WebSockets only if a firewall forces it
                RetryOptions = new ServiceBusRetryOptions
                {
                    Mode = ServiceBusRetryMode.Exponential,
                    MaxRetries = 5,
                    Delay = TimeSpan.FromMilliseconds(200),
                    MaxDelay = TimeSpan.FromSeconds(30),
                    TryTimeout = TimeSpan.FromSeconds(30),        // long enough to long-poll
                },
            });

        // Senders are cheap and thread-safe: one per destination, kept for the app's lifetime.
        _orderEvents = _client.CreateSender("order-events");
        _reminders = _client.CreateSender("delivery-reminders");
    }

    public Task PublishAsync(OrderPlaced order, CancellationToken ct) =>
        _orderEvents.SendMessageAsync(Build(order), ct);

    private static ServiceBusMessage Build(OrderPlaced order)
    {
        var m = new ServiceBusMessage(JsonSerializer.SerializeToUtf8Bytes(order))
        {
            MessageId = $"{order.OrderId}:OrderPlaced",   // step 3: NOT Guid.NewGuid()
            SessionId = order.OrderId,                    // step 4
            Subject = nameof(OrderPlaced),                // matchable as sys.Label
            CorrelationId = order.OrderId,                // ties logs together across hops
            ContentType = "application/json",
            TimeToLive = TimeSpan.FromHours(24),          // step 6
        };
        m.ApplicationProperties["region"] = order.Region;            // step 5
        m.ApplicationProperties["high-value"] = order.Total > 1000m;
        m.ApplicationProperties["schema-version"] = 1;
        return m;
    }

    // Step 7: batching. Often the difference between hundreds and thousands of messages a second.
    public async Task PublishManyAsync(IReadOnlyList<OrderPlaced> orders, CancellationToken ct)
    {
        var batch = await _orderEvents.CreateMessageBatchAsync(ct);
        try
        {
            foreach (var order in orders)
            {
                var message = Build(order);
                if (batch.TryAddMessage(message)) continue;

                if (batch.Count == 0)
                {
                    // Too big even on its own. It will NEVER fit. Use a claim check instead.
                    throw new InvalidOperationException($"{message.MessageId} exceeds the max size");
                }

                await _orderEvents.SendMessagesAsync(batch, ct);
                batch.Dispose();
                batch = await _orderEvents.CreateMessageBatchAsync(ct);
                if (!batch.TryAddMessage(message))
                    throw new InvalidOperationException($"{message.MessageId} exceeds the max size");
            }
            if (batch.Count > 0) await _orderEvents.SendMessagesAsync(batch, ct);
        }
        finally { batch.Dispose(); }
    }

    // Step 8: "remind Ishita the day before delivery", and cancel if the date moves.
    public async Task<long> ScheduleReminderAsync(string orderId, DateTimeOffset deliveryDay, CancellationToken ct)
    {
        var reminder = new ServiceBusMessage(BinaryData.FromObjectAsJson(new { orderId }))
        {
            MessageId = $"{orderId}:DeliveryReminder:{deliveryDay:yyyyMMdd}",
            Subject = "DeliveryReminder",
        };
        return await _reminders.ScheduleMessageAsync(reminder, deliveryDay.AddDays(-1), ct);
        // Store the returned sequence number with the order.
    }

    public Task CancelReminderAsync(long sequenceNumber, CancellationToken ct) =>
        _reminders.CancelScheduledMessageAsync(sequenceNumber, ct);

    public async ValueTask DisposeAsync()
    {
        await _orderEvents.DisposeAsync();
        await _reminders.DisposeAsync();
        await _client.DisposeAsync();
    }
}
```

> **Watch out!** QuickCart sends through the **outbox relay** from [Chapter 3](#messaging-outbox), never straight from the checkout request. The sender above is what the relay calls. Its deterministic `MessageId` plus duplicate detection is what makes the relay's "publish, then crash before marking as sent" case harmless.

### 4. Receiving: Processor vs Receiver, and settling on every path

Two client types read messages, and the choice matters:

| | `ServiceBusProcessor` | `ServiceBusReceiver` |
|---|---|---|
| **Style** | Push: you register a handler, it pumps messages | Pull: you call `ReceiveMessagesAsync` in your own loop |
| **Lock renewal** | **Automatic**, up to `MaxAutoLockRenewalDuration` | Manual: you call `RenewMessageLockAsync` |
| **Concurrency** | `MaxConcurrentCalls` (or sessions settings) | Whatever your loop does |
| **Long polling** | Handled for you | Your `TryTimeout` and wait time; short timeouts mean billed empty receives on Standard |
| **Use it for** | **Almost every worker** | DLQ drain jobs, batch jobs, admin tools, precise control |

**The algorithm for a worker:**

1. Receive in **PeekLock**.
2. Turn **auto-complete off**, so every outcome is your explicit decision.
3. Set **`PrefetchCount = 0`** and a modest **`MaxConcurrentCalls`**. Raise them only with evidence.
4. Set **`MaxAutoLockRenewalDuration`** to your **worst realistic** handler time, not the average.
5. **Check the idempotency store first.** If the message is already processed, complete and return.
6. Do the work, record it as processed, then **complete**.
7. Bad data or a business rejection: **dead-letter** with a clear reason, straight away.
8. Anything else: **abandon** and let `MaxDeliveryCount` count.

```csharp
public sealed class InvoiceWorker : BackgroundService
{
    private readonly ServiceBusProcessor _processor;
    private readonly IIdempotencyStore _processed;
    private readonly IInvoiceRenderer _renderer;
    private readonly ILogger<InvoiceWorker> _log;

    public InvoiceWorker(ServiceBusClient client, IIdempotencyStore processed,
                         IInvoiceRenderer renderer, ILogger<InvoiceWorker> log)
    {
        (_processed, _renderer, _log) = (processed, renderer, log);

        _processor = client.CreateProcessor("order-events", "invoices", new ServiceBusProcessorOptions
        {
            ReceiveMode = ServiceBusReceiveMode.PeekLock,           // step 1
            AutoCompleteMessages = false,                           // step 2
            PrefetchCount = 0,                                      // step 3: the sale-day fix
            MaxConcurrentCalls = 8,
            MaxAutoLockRenewalDuration = TimeSpan.FromMinutes(5),   // step 4: slow-day worst case
        });
        _processor.ProcessMessageAsync += HandleAsync;
        _processor.ProcessErrorAsync += args =>
        {
            // Connection and lock-renewal problems arrive here, not in the handler.
            _log.LogWarning(args.Exception, "Service Bus error from {Source} on {Entity}",
                args.ErrorSource, args.EntityPath);
            return Task.CompletedTask;
        };
    }

    protected override async Task ExecuteAsync(CancellationToken stoppingToken)
    {
        await _processor.StartProcessingAsync(stoppingToken);
        try { await Task.Delay(Timeout.Infinite, stoppingToken); }
        catch (OperationCanceledException) { }
        finally { await _processor.StopProcessingAsync(); }   // let in-flight messages finish
    }

    private async Task HandleAsync(ProcessMessageEventArgs args)
    {
        var msg = args.Message;
        var ct = args.CancellationToken;
        var key = $"invoice:{msg.MessageId}";

        try
        {
            if (await _processed.ExistsAsync(key, ct))              // step 5
            {
                await args.CompleteMessageAsync(msg, ct);
                return;
            }

            var captured = msg.Body.ToObjectFromJson<PaymentCaptured>()
                           ?? throw new JsonException("empty body");

            await _renderer.RenderAndEmailAsync(captured, ct);       // the slow part
            await _processed.AddAsync(key, ct);                      // step 6
            await args.CompleteMessageAsync(msg, ct);
        }
        catch (JsonException ex)                                     // step 7
        {
            await args.DeadLetterMessageAsync(msg, "DeserializationFailed", Truncate(ex.Message), ct);
        }
        catch (InvoiceRejectedException ex)                          // step 7: a business "no"
        {
            await args.DeadLetterMessageAsync(msg, "InvoiceRejected", ex.Reason, ct);
        }
        catch (Exception ex)                                         // step 8
        {
            _log.LogWarning(ex, "Transient failure on {Id}, delivery {Count}", msg.MessageId, msg.DeliveryCount);
            await args.AbandonMessageAsync(msg, cancellationToken: ct);
        }
    }

    private static string Truncate(string s) => s.Length <= 1000 ? s : s[..1000];
}
```

> **Aha!** The idempotency check isn't optional decoration. The worker above still sends a **second email** if it crashes after `RenderAndEmailAsync` but before `AddAsync`. Fully exactly-once email isn't possible, but you can shrink the window: record "email sent" with the email provider's own idempotency key, or render first, store, and send in a separate step. [Chapter 2](#messaging-delivery) explains why this window can never be fully closed.

#### Defer: when the second message arrives first

**The algorithm:**

1. A message arrives that you can't handle **yet** (for example `StockReserved` before `PaymentCaptured`).
2. Call **defer**. The message is hidden but kept, and it keeps its **sequence number**.
3. **Store the sequence number** somewhere you'll look later. Session state is perfect for this.
4. When the missing message arrives, **receive the deferred one by its sequence number**, process it, and complete it.

```csharp
// Inside a session handler (see section 6). Shape only.
if (msg.Subject == "StockReserved" && state.Step != "PaymentCaptured")
{
    state.DeferredSequenceNumbers.Add(msg.SequenceNumber);     // step 3
    await args.SetSessionStateAsync(BinaryData.FromObjectAsJson(state), ct);
    await args.DeferMessageAsync(msg, cancellationToken: ct);   // step 2
    return;
}

// Later, once PaymentCaptured has been handled:
var deferred = await args.GetReceiveActions()
    .ReceiveDeferredMessagesAsync(state.DeferredSequenceNumbers, ct);   // step 4
```

> **Watch out!** A deferred message you lose track of is effectively gone. It sits in the queue until its TTL expires, invisible to every normal receive. Always store the sequence number in durable state **before** deferring.

### 5. Locks, renewal and prefetch: the sale-day fix

**The algorithm for choosing lock settings:**

1. Measure your handler's **p99 duration on a bad day**, when downstream services are slow, not when they're healthy.
2. If it's comfortably under the lock duration (60 seconds by default), you're done. Leave prefetch at 0.
3. If not, set **`MaxAutoLockRenewalDuration`** above that bad-day p99. The processor renews in the background.
4. If work can take many minutes, **split it**: complete the message quickly after writing a "to do" record, and do the slow part through a claim check or a second queue.
5. Raise the entity's **lock duration** (up to 5 minutes) only as a last resort. Longer locks also mean a crashed worker hides a message for longer.
6. Only turn prefetch on with proof, and keep (prefetch ÷ concurrency) × bad-day handler time well under the lock.

QuickCart's changes after the sale:

| Setting | Before | After | Why |
|---|---|---|---|
| `PrefetchCount` | 200 | **0** | No locked messages waiting in a buffer |
| `MaxAutoLockRenewalDuration` | `0` (off) | **5 minutes** | Covers a 25-second PDF with room to spare |
| `MaxConcurrentCalls` | 8 | 8 | Concurrency wasn't the problem, prefetch was |
| Invoice design | Render and email in one handler | **Render, store the PDF in Blob, then a separate `SendInvoice` message** | The slow step can't hold the lock on the cheap one |
| Email | No idempotency | **Email provider idempotency key = invoice ID** | A duplicate delivery can't become a duplicate email |
| Monitoring | None | **`DeliveryCount` histogram and lock-renewal counter** | A rising tail means locks are expiring |

Here's the redesigned invoice path, with renewal doing its job in the background:

```mermaid
sequenceDiagram
  participant SB as Service Bus
  participant P as Processor
  participant H as Invoice handler
  participant BL as Blob Storage
  SB->>P: deliver PaymentCaptured for QC-20417, lock 60 s
  Note over P: PrefetchCount 0, so nothing waits locked in a buffer
  P->>H: hand over the message
  loop while the handler renders the PDF, for up to 5 minutes
    P->>SB: renew the lock
  end
  H->>BL: store the rendered PDF
  H->>SB: send a separate SendInvoice message
  H->>SB: complete PaymentCaptured
  Note over SB,H: One delivery. A slow template service only adds delay.
```

> **Production war story:** in a near-identical incident in the source material, a payment worker had prefetch 100 and a 2-second handler. Messages near the back of the buffer expired before being touched and were redelivered across the fleet. The payment provider flagged duplicate capture *attempts*, and idempotency keys meant no customer was charged twice. Without them, it would have been a refund exercise. The fix was the same: prefetch 0, lower concurrency, renewal sized for the worst case, and an alert on the delivery-count tail.

### 6. Sessions: ordered sagas with built-in state

**The algorithm:**

1. Turn on **`requiresSession`** on the queue. It can't be changed later, so decide up front.
2. Senders set **`SessionId = orderId`**.
3. Use a **session processor**. `MaxConcurrentSessions` is how many *different* orders one instance handles at once. **`MaxConcurrentCallsPerSession` stays at 1**; raising it destroys the ordering you turned sessions on for.
4. Read **session state** at the start of each message, advance the saga, write state back, then complete. The order matters: if you crash between writing state and completing, the redelivered message sees the new state and can skip safely.
5. When the saga finishes, **clear the state and release the session** so it doesn't linger.
6. Size the fleet by **realistic concurrent sessions**, and cap autoscaling there. More pods than active sessions means idle pods.

```csharp
public sealed class OrderSagaWorker : BackgroundService
{
    private readonly ServiceBusSessionProcessor _processor;

    public OrderSagaWorker(ServiceBusClient client)
    {
        _processor = client.CreateSessionProcessor("payment-commands", new ServiceBusSessionProcessorOptions
        {
            MaxConcurrentSessions = 32,          // 32 different orders at once per instance
            MaxConcurrentCallsPerSession = 1,    // step 3: always 1
            AutoCompleteMessages = false,
            MaxAutoLockRenewalDuration = TimeSpan.FromMinutes(5),
            SessionIdleTimeout = TimeSpan.FromSeconds(30),   // let go of quiet sessions
        });
        _processor.ProcessMessageAsync += HandleAsync;
        _processor.ProcessErrorAsync += _ => Task.CompletedTask;   // log it in real code
    }

    protected override async Task ExecuteAsync(CancellationToken stoppingToken)
    {
        await _processor.StartProcessingAsync(stoppingToken);
        try { await Task.Delay(Timeout.Infinite, stoppingToken); }
        catch (OperationCanceledException) { }
        finally { await _processor.StopProcessingAsync(); }
    }

    private static async Task HandleAsync(ProcessSessionMessageEventArgs args)
    {
        var ct = args.CancellationToken;
        var raw = await args.GetSessionStateAsync(ct);                       // step 4
        var state = raw is null ? new SagaState(args.SessionId, "Started")
                                : raw.ToObjectFromJson<SagaState>()!;

        var next = (state.Step, args.Message.Subject) switch
        {
            ("Started", "OrderPlaced")            => state with { Step = "AwaitingPayment" },
            ("AwaitingPayment", "PaymentCaptured") => state with { Step = "AwaitingStock" },
            ("AwaitingStock", "StockReserved")     => state with { Step = "Completed" },
            _ => state,   // already handled or unexpected: no change, still complete it
        };

        await args.SetSessionStateAsync(BinaryData.FromObjectAsJson(next), ct);
        await args.CompleteMessageAsync(args.Message, ct);

        if (next.Step == "Completed")                                       // step 5
        {
            await args.SetSessionStateAsync(null, ct);
            args.ReleaseSession();
        }
    }

    private sealed record SagaState(string OrderId, string Step);
}
```

The saga in that handler is a small state machine, kept in session state between messages:

```mermaid
stateDiagram-v2
  [*] --> Started: first message, no session state yet
  Started --> AwaitingPayment: OrderPlaced
  AwaitingPayment --> AwaitingStock: PaymentCaptured
  AwaitingStock --> Completed: StockReserved
  Completed --> [*]: clear the state and release the session
  note right of AwaitingPayment
    A duplicate or unexpected message leaves
    the state unchanged and is still completed
  end note
```

Fixing the Friday load test took **one line in the test script**: generate 20,000 distinct order IDs instead of 8. The real production fix was a cap. QuickCart set its KEDA `maxReplicaCount` near the realistic concurrent-session count divided by `MaxConcurrentSessions`. That saved money and stopped the "why are 50 pods idle?" questions. [Chapter 9](#messaging-dapr-keda) covers KEDA in depth.

> **Mini-challenge:** QuickCart's notification queue also has sessions turned on "for ordering". Is per-customer ordering of marketing emails worth capping concurrency? What would you lose by turning it off, and what would you gain?

### 7. Filters and actions in code

**The algorithm:**

1. Decide the routing facts (type, region, value band, tenant) and put them in **a shared contract package** of property names, so a producer can't rename one by accident.
2. Prefer **correlation filters** for simple equality; they're the cheapest.
3. Use **SQL filters** for ranges and combinations.
4. Keep **dead-lettering on filter evaluation exceptions** turned on, so a broken filter becomes a visible DLQ entry instead of silent misrouting.

```csharp
public static class OrderProps   // step 1: one source of truth for property names
{
    public const string Region = "region";
    public const string HighValue = "high-value";
    public const string SchemaVersion = "schema-version";
}

// Step 2: correlation filter, exact matches only, very fast.
var euInventory = new CreateRuleOptions("eu-orders", new CorrelationRuleFilter
{
    Subject = "OrderPlaced",
    ApplicationProperties = { [OrderProps.Region] = "eu" },
});

// Step 3: SQL filter plus an action that tags the copy.
var priorityFraud = new CreateRuleOptions("very-high-value",
    new SqlRuleFilter($"sys.Label = 'OrderPlaced' AND [{OrderProps.HighValue}] = true"))
{
    Action = new SqlRuleAction("SET [review-priority] = 'urgent'"),
};
```

> **Production war story:** in the source material, a producer deploy renamed `customer-tier` to `customerTier`. A SQL filter referencing the old name started throwing on every message, and the subscription's DLQ filled with `FilterEvaluationExceptionOccurred`. A DLQ-depth alert added after an earlier incident fired within minutes. **The fix from one incident caught the next one.** The lasting fix was the shared property-name package.

### 8. Transactions: complete-and-send as one step

**The algorithm:**

1. Turn on **cross-entity transactions** on the client.
2. Inside one transaction scope, **receive and complete** the input message and **send** the output messages.
3. Commit. If anything fails, everything rolls back: the input message becomes available again and no outputs were sent.
4. Remember the limit: **everything must be in the same namespace**, and your database is **not** part of it.

```csharp
var client = new ServiceBusClient(fqns, new DefaultAzureCredential(),
    new ServiceBusClientOptions { EnableCrossEntityTransactions = true });   // step 1

var receiver = client.CreateReceiver("payment-commands");
var toShipping = client.CreateSender("shipping-commands");
var toEvents = client.CreateSender("order-events");

var msg = await receiver.ReceiveMessageAsync(TimeSpan.FromSeconds(30), ct);
if (msg is not null)
{
    using (var tx = new TransactionScope(TransactionScopeAsyncFlowOption.Enabled))
    {
        // The first operation picks the entity the transaction runs through.
        await receiver.CompleteMessageAsync(msg, ct);                        // step 2
        await toShipping.SendMessageAsync(new ServiceBusMessage("ship QC-20417") { MessageId = "QC-20417:Ship" }, ct);
        await toEvents.SendMessageAsync(new ServiceBusMessage("payment done") { MessageId = "QC-20417:PaymentCompleted" }, ct);
        tx.Complete();                                                       // step 3
    }
}
```

> **Watch out!** People see "transactions" and try to put an EF Core `SaveChanges` inside the same scope. It won't work the way they hope; the broker and your database don't share a transaction coordinator. For "database + broker", use the outbox ([Chapter 3](#messaging-outbox)).

### 9. Big payloads: the claim check

**The algorithm:**

1. Write the large payload (PDF, manifest, image batch) to **Blob Storage** with a name derived from the business ID.
2. Send a **small message** with the blob's location, size, content hash and type.
3. The consumer reads the message, **downloads the blob with its own managed identity**, verifies the hash, and processes it.
4. Clean up with a Blob **lifecycle policy** after the retention period, not inside the handler.

```csharp
// Sender side
var blob = container.GetBlobClient($"invoices/{orderId}.pdf");
await blob.UploadAsync(BinaryData.FromBytes(pdfBytes), overwrite: true, ct);    // step 1

var ticket = new ServiceBusMessage(BinaryData.FromObjectAsJson(new
{
    orderId,
    blobUri = blob.Uri.ToString(),                 // no SAS token: the consumer uses managed identity
    sha256 = Convert.ToHexString(SHA256.HashData(pdfBytes)),
}))
{ MessageId = $"{orderId}:SendInvoice", Subject = "SendInvoice" };
await invoiceSender.SendMessageAsync(ticket, ct);                                 // step 2
```

### 10. Throughput, throttling and the bill

**How each tier bills** (check the Azure pricing page for current numbers; this page never quotes prices):

| Tier | You pay for | The trap |
|---|---|---|
| **Basic** | Operations | No topics or sessions. You'll outgrow it immediately. |
| **Standard** | A base fee **plus every operation**: sends, deliveries, completes, **and receives that return nothing** | Fan-out and polling multiply the operation count far beyond the message count |
| **Premium** | **Messaging units per hour**; operations included | Capacity is a step function; you pay for peak headroom all month |

**Count operations, not messages.** On a topic, one message costs:

> **operations per message ≈ 1 send + (subscriptions × 2)**, one delivery and one complete per subscription

At 8,000 events a second with six subscriptions, that's **13 operations per event**: about 104,000 operations a second, or roughly 270 billion a month at that rate. That's how a clickstream on Standard turns into a shock on the invoice. A team that budgets "8,000 operations a second" is off by 13 times.

> **Watch out!** **Empty receives are billed on Standard.** A hand-written loop with a one-second `TryTimeout` in a `while (true)` generates millions of billed operations a month on an *idle* queue. Use `ServiceBusProcessor`, or keep `TryTimeout` at the 30-second default so the call long-polls. If you see an operation count far above the message count, look for this first.

**Premium throttling** (`ServiceBusException` with reason `ServiceBusy`) means you've used up your messaging units. The SDK retries it with backoff. Your jobs:

1. **Alert on namespace CPU above about 70%** as a *leading* indicator, before throttling starts.
2. **Pre-scale before known peaks** (sales, Black Friday). Scaling from 4 to 8 MUs takes a minute or two with no downtime, and doubles the hourly cost while it's on.
3. **Scale back down after the peak.** Nobody remembers to, so put it in the runbook.

```bash
# Pre-scale before the sale, scale back after. Only 1, 2, 4, 8, 16 are valid.
az servicebus namespace update -g rg-qc-messaging -n qc-orders-sb-eu --capacity 8
```

### 11. Geo-recovery: what to deploy and how to fail over

**The algorithm for choosing:**

1. Write down your **RPO** (how much data you can lose) and **RTO** (how long you can be down) for *messages*, not just for databases.
2. If losing in-flight messages is acceptable and you mainly need the **entity definitions** in a second region, Geo-DR is enough.
3. If in-flight messages must survive, use **Geo-Replication** on Premium, and understand its replication mode and how it promotes.
4. If you need **active-active** (both regions serving traffic) or full control, run **independent namespaces per region** with an outbox in each region that can republish.
5. Whatever you pick, **drill it**. An untested failover is a hope, not a plan.

| Option | RPO for messages | Effort | Fits QuickCart for |
|---|---|---|---|
| **Geo-DR (metadata only)** | **Everything in flight is lost** | Low | Notification queues where a lost reminder is acceptable |
| **Geo-Replication (Premium)** | Small (depends on the replication mode) | Medium | Payment and order commands |
| **Independent namespaces + outbox replay** | Whatever the outbox can rebuild | High | Regional order intake in the EU, US and APAC ([Chapter 7](#messaging-choosing)) |

**Geo-DR failover runbook (short):**

1. Confirm the outage is regional (Azure Service Health) and that the SDK's retries aren't enough.
2. Page the messaging lead **and a business decision-maker**. In-flight messages will be lost, so this is a business call.
3. Fail over the alias: `az servicebus georecovery-alias fail-over -g <rg> --namespace-name <secondary> --alias <alias>`. Run it against the secondary namespace.
4. Clients using the **alias hostname** reconnect to the new primary.
5. **Republish from the outbox** for the window around the failover. This is why the outbox matters.
6. Afterwards, **rebuild the pairing** before you can ever fail back.

**Geo-Replication promotion (short):** promote the secondary to primary (a *planned* promotion when the primary is healthy, a *forced* one when it isn't). Clients keep using the namespace hostname. Then check how many messages may not have replicated in the chosen mode, and reconcile from the outbox. Check the current docs for the exact commands and replication-mode trade-offs, because this feature is newer and still changing.

### 12. Security: zero passwords, smallest scopes

**The algorithm:**

1. **`disableLocalAuth: true`**, so connection strings and SAS keys simply don't work.
2. Every app uses a **managed identity** (workload identity on AKS) through `DefaultAzureCredential` in development, and preferably `ManagedIdentityCredential` in production.
3. Grant **Data Sender**, **Data Receiver** or **Data Owner** per **entity**, never Data Owner on the namespace.
4. Reach Premium through a **private endpoint** (`privatelink.servicebus.windows.net`) with public network access disabled.
5. Use **customer-managed keys** only if your compliance regime requires you to hold the key.
6. Turn on **diagnostic settings** on day one. They don't record anything retroactively.

| Role | Can do | Give it to |
|---|---|---|
| **Azure Service Bus Data Sender** | Send | Checkout API, outbox relay |
| **Azure Service Bus Data Receiver** | Receive and settle | Workers |
| **Azure Service Bus Data Owner** | Send, receive and manage entities | The provisioning pipeline, nothing else |

> **Aha!** Least privilege isn't only about attackers. With namespace-wide Owner rights, a buggy app can delete a queue during a deploy. With Receiver rights on one queue, it physically can't.

### 13. Monitoring: you can't look inside, so instrument around it

The defining fact: **you can't log in to the broker.** No broker logs, no shell, no thread dumps. You get Azure Monitor metrics, the diagnostic logs you enabled **in advance**, and your own client-side telemetry.

**Broker metrics that matter:**

| Metric | Means | Alert when |
|---|---|---|
| `ActiveMessages` | Backlog per entity | More than about 10 minutes of normal traffic |
| `DeadletteredMessages` | Something will never succeed | **Above 0, always** |
| `ThrottledRequests` | Over capacity | Above 0 for 5 minutes |
| `ServerErrors` | Azure-side fault | Above 0 for 5 minutes; check Service Health |
| `UserErrors` | Your bug: auth, missing entity, bad filter | A sustained rate |
| `NamespaceCpuUsage` | Premium headroom | Above about 70%: scale before throttling |
| `ActiveConnections` | Are consumers attached? | Drops to 0 while messages wait |
| `Size` | Approaching the entity cap | Above 80% of the maximum |

**Client-side metrics** carry more weight here than on a self-hosted broker, because the client is the only place you can see:

| Client metric | Why | Catches |
|---|---|---|
| Handler duration histogram | Compare against the lock duration | Lock-expiry storms |
| `DeliveryCount` distribution | A rising tail means locks expiring or poison messages | Sale-day duplicates |
| Settlement outcomes (complete, abandon, dead-letter, defer) | The shape of your failure handling | Silent dead-lettering |
| Lock renewal count | Renewals mean handlers are slow | Slow dependencies |
| Active session count | The real concurrency ceiling | The 60-idle-pods test |

```csharp
// Program.cs: traces and metrics to Application Insights.
// The Azure Monitor OpenTelemetry Distro picks up Azure SDK spans; check the
// SDK docs if you wire OpenTelemetry by hand.
builder.Services.AddOpenTelemetry()
    .WithMetrics(m => m.AddMeter("QuickCart.Messaging"))
    .UseAzureMonitor();

// In the worker
static readonly Meter Meter = new("QuickCart.Messaging");
static readonly Histogram<double> HandlerSeconds = Meter.CreateHistogram<double>("sb.handler.duration", "s");
static readonly Histogram<int> DeliveryCounts = Meter.CreateHistogram<int>("sb.delivery.count");

DeliveryCounts.Record(msg.DeliveryCount, new KeyValuePair<string, object?>("entity", "invoices"));
HandlerSeconds.Record(sw.Elapsed.TotalSeconds,
    new KeyValuePair<string, object?>("entity", "invoices"),
    new KeyValuePair<string, object?>("outcome", outcome));
```

**KQL for what metrics don't show** (diagnostic log schemas change, so check the current table and column names):

```kusto
// Dead-letter reasons, grouped. Run this BEFORE fixing anything:
// a thousand dead letters is usually one bug.
AzureDiagnostics
| where ResourceProvider == "MICROSOFT.SERVICEBUS"
| where Category == "OperationalLogs" and OperationName == "DeadLetter"
| summarize count() by Reason = tostring(parse_json(Properties).reason), EntityName
| order by count_ desc
```

```kusto
// Operations per day, the cost early-warning. Catches the clickstream bill
// and the empty-receive loop before finance does.
AzureMetrics
| where ResourceProvider == "MICROSOFT.SERVICEBUS"
| where MetricName in ("IncomingMessages", "OutgoingMessages", "IncomingRequests")
| summarize Total = sum(Total) by bin(TimeGenerated, 1d), MetricName
| render columnchart
```

> **Watch out!** **A DLQ alert at "above 100" is too late.** The correct steady state for a dead-letter queue is **zero**. Alert on **above 0**, give every DLQ a **named owner**, and run a scheduled drain-and-triage job. QuickCart learns the cost of skipping this in [Chapter 11](#messaging-operations), and [Chapter 8](#messaging-failures) covers DLQ triage and replay in depth.

### 14. A quick health check from code

When the portal is slow and you need numbers in a script or a dashboard API:

```csharp
var admin = new ServiceBusAdministrationClient(fqns, new DefaultAzureCredential());

var q = (await admin.GetQueueRuntimePropertiesAsync("payment-commands", ct)).Value;
Console.WriteLine($"active={q.ActiveMessageCount} dlq={q.DeadLetterMessageCount} " +
                  $"scheduled={q.ScheduledMessageCount} transferDlq={q.TransferDeadLetterMessageCount}");

var s = (await admin.GetSubscriptionRuntimePropertiesAsync("order-events", "invoices", ct)).Value;
Console.WriteLine($"invoices: active={s.ActiveMessageCount} dlq={s.DeadLetterMessageCount}");
```

> **Aha!** `TransferDeadLetterMessageCount` is the queue everybody forgets. It fills when auto-forwarding fails, and no default dashboard shows it. Put it on yours.

### QuickCart's architecture after the redesign

```mermaid
flowchart TB
  API["Outbox relay<br/>deterministic MessageId"] --> TOPIC["Topic order-events<br/>duplicate detection on"]
  TOPIC --> S1["Sub payments<br/>correlation filter OrderPlaced"]
  TOPIC --> S2["Sub fraud-review<br/>high-value only"]
  TOPIC --> S3["Sub invoices<br/>PaymentCaptured"]
  TOPIC --> S4["Sub audit<br/>everything, on purpose"]
  S1 -->|"auto-forward"| Q1["Queue payment-commands<br/>sessions, key orderId"]
  Q1 --> PAY["Saga worker<br/>session state"]
  S2 --> FRAUD["Fraud review"]
  S3 --> INV["Invoice worker<br/>prefetch 0, renewal 5 min"]
  INV -->|"claim check"| BLOB["Blob Storage<br/>invoice PDFs"]
  Q1 -.->|"after 5 deliveries"| DLQ["Central DLQ triage<br/>alert above 0"]
  S3 -.->|"after 5 deliveries"| DLQ
```

### Production guardrails

- [ ] **Premium** for production; Basic never.
- [ ] `disableLocalAuth: true`; managed identities only; **roles scoped per entity**.
- [ ] Private endpoint with public access disabled (Premium).
- [ ] Topology in **Bicep or the operator**, never by hand in the portal.
- [ ] **No `$Default` rule** next to a custom rule; a pipeline check enforces it.
- [ ] `deadLetteringOnFilterEvaluationExceptions` and `deadLetteringOnMessageExpiration` **on**.
- [ ] **PeekLock** everywhere; `ReceiveAndDelete` needs a written justification.
- [ ] `AutoCompleteMessages = false`; every path settles explicitly.
- [ ] `PrefetchCount = 0` unless measured; `MaxAutoLockRenewalDuration` at least the bad-day p99.
- [ ] Deterministic `MessageId`; duplicate detection on; **consumers idempotent anyway**.
- [ ] Sessions only where ordering is genuinely needed; autoscale capped at realistic session count.
- [ ] Routing facts in `ApplicationProperties`, with names from a **shared contract package**.
- [ ] Claim check for anything big; never rely on 100 MB messages.
- [ ] Alerts: DLQ **above 0**, throttling, CPU above 70%, no consumers while messages wait, delivery-count tail.
- [ ] Diagnostic settings on from day one.
- [ ] A cost alert on **operations** (Standard) or **MU hours** (Premium).
- [ ] A documented, **drilled** geo plan with an honest RPO for in-flight messages.
- [ ] Graceful shutdown: `StopProcessingAsync` and a termination grace period long enough for in-flight work.

---

## Hands-on lab

**Goal:** see the lease model fail in front of you, then fix it.

**Setup.** Use the **Service Bus emulator** for local development. Microsoft publishes it as a Docker-based installer that runs alongside a SQL container; check its current status, supported features and config schema. You define entities in a JSON config file, and connect with the emulator's documented development connection string (it uses `UseDevelopmentEmulator=true`). If a feature you need isn't supported by the emulator, use a small **Standard** dev namespace instead. Sessions need Standard or above.

**Exercise 1: make a lock expire.**

1. Create a queue with a **30-second lock duration** and `MaxDeliveryCount = 5`.
2. Write a processor with `MaxAutoLockRenewalDuration = TimeSpan.Zero` and a handler that waits 45 seconds before completing.
3. Send one message. **Watch:** `DeliveryCount` goes to 2 while the first handler is still running, then the first `CompleteMessageAsync` throws `MessageLockLost`.
4. Set `MaxAutoLockRenewalDuration` to 2 minutes and repeat. **Watch:** one delivery, no error.

**Exercise 2: the prefetch trap.**

1. Same queue, renewal on, handler takes 2 seconds, `MaxConcurrentCalls = 1`, **`PrefetchCount = 50`**.
2. Send 50 messages. **Watch:** messages near the back of the buffer get redelivered even though renewal is on. Renewal starts in the handler, not in the buffer.
3. Set prefetch to 0. Duplicates stop.

**Exercise 3: the `$Default` rule.**

1. Create a topic and a subscription, then **add** a rule `[high-value] = true` without deleting anything.
2. Send one message with `high-value = false`. **Watch:** it arrives anyway.
3. Delete `$Default` and resend. It's filtered out.

**Exercise 4: sessions cap concurrency.**

1. Make a session queue. Run a processor with `MaxConcurrentSessions = 20`.
2. Send 200 messages spread over **4** session IDs. **Watch:** only 4 handlers are ever busy.
3. Spread them over 200 session IDs. **Watch:** 20 busy handlers.

Exercise 4 is the sessions formula from earlier, made visible:

```mermaid
flowchart LR
  subgraph RUN1["Run 1 · 200 messages over 4 session IDs"]
    A1["4 sessions<br/>50 messages each"] --> A2["Processor<br/>MaxConcurrentSessions 20"] --> A3["4 handlers busy<br/>16 slots idle"]
  end
  subgraph RUN2["Run 2 · 200 messages over 200 session IDs"]
    B1["200 sessions<br/>1 message each"] --> B2["Processor<br/>MaxConcurrentSessions 20"] --> B3["20 handlers busy<br/>the rest wait their turn"]
  end
```

**Exercise 5: ReceiveAndDelete loses work.**

1. Receive in `ReceiveAndDelete` mode, and kill the process (Ctrl+C) during a slow handler.
2. **Watch:** the message is gone. No DLQ entry, no redelivery, no trace.

> **Try this yourself:** after Exercise 1, look at the dead-lettered message's `DeadLetterReason`. Then dead-letter one yourself with a custom reason and description. You'll see why writing a meaningful reason pays off the first time you triage at 3 AM.

---

## Production war stories

### "Finance found it, three months late"

A team ran a clickstream on **Standard**: about 8,000 events a second into a topic with six subscriptions. Every event was 13 billed operations. The bill rose by thousands a month with no traffic change, and the namespace was throttling constantly. Finance found it in a cost review. **Lesson:** model *operations*, put a cost alert on every messaging resource, and move firehoses to Event Hubs. QuickCart does exactly that with its clickstream in [Chapter 5](#messaging-kafka).

### "The idle queue that cost money"

A low-traffic queue on Standard showed **20 times** more operations than messages. Someone had overridden `TryTimeout` to one second in a hand-rolled `while (true)` receive loop, so every empty poll was billed. The SDK default had been changed "for responsiveness" with no record of why. **Lesson:** use `ServiceBusProcessor`; if you must hand-roll a loop, long-poll.

### "Two hundred missing emails after a routine deploy"

A notification consumer used `ReceiveAndDelete` "because it's faster". A rolling deploy killed pods mid-batch. About 200 messages had been deleted on delivery and never processed. There were no errors and no trace; a customer complaint revealed it. **Lesson:** PeekLock by default, `ReceiveAndDelete` only with written justification, and a termination grace period long enough for in-flight work.

### "Throttled on Premium, on the biggest day of the year"

A shop sized its Premium namespace for **average** load: 4 messaging units. Peak was five times average. Sends failed intermittently with `ServiceBusy`. Scaling to 8 MUs took about 90 seconds and fixed it. **Lesson:** alert on namespace CPU above 70% as a leading signal, and **pre-scale** before known peaks. QuickCart now has "scale Service Bus to 8 MUs" as step 3 in its Black Friday runbook, and "scale back to 4" as step 19.

---

## Interview corner

**Q: What's the difference between PeekLock and ReceiveAndDelete, and which do you use?**
PeekLock locks the message and deletes it only when you complete it, giving at-least-once delivery. ReceiveAndDelete deletes on delivery, giving at-most-once: a crash loses the message without trace. Use PeekLock for anything that matters, and make consumers idempotent. More in the [foundational bank](#messaging-interview-foundational).

**Q: Customers are receiving duplicate emails, and there are no errors in the logs. What do you check first?**
Lock expiry. Compare handler duration with lock duration, check `PrefetchCount` (prefetched messages are already locked), confirm auto lock renewal is configured for the worst case, and look at the `DeliveryCount` distribution. Then make the side effect idempotent. More in the [production bank](#messaging-interview-production).

**Q: A new subscription with a correct filter receives everything. Why?**
The `$Default` rule (`1=1`) is still there. Rules are ORed, so it matches everything. Delete it, or create the subscription with your rule from the start, and add a test that counts rules.

**Q: We scaled to 60 pods and throughput didn't change. The queue uses sessions.**
Session concurrency is capped by the number of active sessions. Useful parallelism is min(active sessions, pods × `MaxConcurrentSessions`). Load-test with realistic key cardinality, and cap autoscaling there.

**Q: Is Geo-DR enough for your payment commands?**
No. Geo-DR copies metadata only, so in-flight messages are lost on failover. For payments, use Geo-Replication on Premium or independent regional namespaces with an outbox that can republish, and drill it. See the [principal bank](#messaging-interview-principal) for the full multi-region design question.

---

## Key takeaways

1. **Service Bus is a lease system.** A message is a job, locked for a while and deleted on completion. There's no replay; pair it with a log if you'll ever need one.
2. **The lock is a due date.** Renew it for slow work, keep prefetch at 0 unless proven, and size `MaxAutoLockRenewalDuration` for the *bad* day.
3. **Settle every message explicitly**: complete, abandon, dead-letter or defer. Let `MaxDeliveryCount` count retries, and dead-letter bad data immediately.
4. **Delete `$Default`.** Rules are ORed, and the catch-all wins. Test the rule count.
5. **Sessions give ordering and free saga state**, but parallelism equals the number of active sessions.
6. **Duplicate detection is a seatbelt, not a guarantee.** Deterministic `MessageId`s plus idempotent consumers.
7. **Transactions stop at the namespace boundary.** Database plus broker still needs the outbox.
8. **Count operations, not messages**, on Standard. Pre-scale messaging units before peaks on Premium.
9. **Geo-DR copies the building, not the post.** Decide your in-flight RPO, then choose Geo-Replication or independent namespaces, and drill it.
10. **You can't look inside the broker.** Diagnostics on day one, client-side metrics, and a DLQ alert at **above 0** with a named owner.

Next: [Chapter 5 · Kafka and Event Hubs](#messaging-kafka), where QuickCart needs the one thing Service Bus can never give it: the ability to go back in time.

---

## Sources

- Microsoft Learn: *Azure Service Bus messaging overview*; *Service Bus queues, topics, and subscriptions*; *Message transfers, locks, and settlement*; *Message sessions*; *Message deferral*; *Scheduled messages*; *Message expiration (time to live)*; *Duplicate detection*; *Topic filters and actions*; *Chaining Service Bus entities with autoforwarding*; *Overview of Service Bus transaction processing*; *Large messages support in Premium*; *Service Bus Premium and Standard messaging tiers*; *Partitioned namespaces*; *Azure Service Bus Geo-Disaster Recovery*; *Azure Service Bus Geo-Replication*; *Authenticate a managed identity with Microsoft Entra ID to access Service Bus*; *Azure Service Bus metrics in Azure Monitor*; *Overview of the Service Bus emulator*; *Best practices for performance improvements using Service Bus messaging*.
- Azure SDK for .NET: `Azure.Messaging.ServiceBus` client library documentation (`ServiceBusProcessor`, `ServiceBusSessionProcessor`, `ServiceBusAdministrationClient`).
- Azure Architecture Center: *Claim-Check pattern*; *Competing Consumers pattern*; *Sequential Convoy pattern*.
- Gregor Hohpe and Bobby Woolf, *Enterprise Integration Patterns*: Dead Letter Channel, Claim Check, Message Filter, Content-Based Router.
- Martin Kleppmann, *Designing Data-Intensive Applications*, chapter 11: message brokers vs logs.
- Chris Richardson, microservices.io: *Transactional outbox*, *Saga*.
- The source repository's Service Bus tutorial sections, runbook, monitoring guide, C# samples and production incidents A1–A10, rewritten here as QuickCart's story.
