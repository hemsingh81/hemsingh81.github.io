---
title: Chapter 7 · Choosing a broker
track: Messaging
date: 2026-12-01
summary: QuickCart's board asks why the company runs three message brokers, nine weeks before a 100,000-events-a-second Black Friday, and the architecture review that follows shows how to choose honestly between Service Bus, Kafka, Event Hubs, RabbitMQ and their Azure cousins.
---

## In short

There's no best broker, only the right broker **for a shape of traffic**. Kafka and Event Hubs are **logs**: many readers, replay, huge throughput. Service Bus is a managed **queue** for business commands: locks, retries, sessions, scheduling and dead-lettering, all built in. RabbitMQ is a **router** and task queue: the best routing and the lowest latency, but you run it yourself.

> **Related tracks:** [Azure Services Field Guide: Which Azure service should I pick? The master lookup](#azs-chooser); [Azure Services Field Guide: Ch 5 · Messaging, events, APIs and workflows](#azs-integration).

Most systems at scale have **two shapes of traffic** (a firehose and a stream of commands), so the honest answer is often **two brokers, chosen deliberately, with the boundary written down**. This chapter shows how to reach that answer, and how to defend it to a CFO.

---

## The production crisis

### Monday, 07:30 — the slide nobody wanted

Nine weeks before Black Friday in year 3, QuickCart's quarterly board review reached slide 14. **Hema Wadhwa**, the CFO, had titled it "Messaging: why three?"

| Line item | Monthly | Owner |
|---|---|---|
| Azure Service Bus Premium, two regions | rising | Checkout and Payments |
| Azure Event Hubs, Meghna's clickstream and order-event stream | rising | Data |
| RabbitMQ on AKS, inherited with NorthStar | rising | Jayant (alone) |
| On-call rotations that page for messaging | **three** | three teams |

"Three brokers," Hema said. "Three bills, three sets of skills, three pagers. We are a retailer, not a messaging company."

**Vinod Lal**, the newest board member, had an answer ready. "Netflix runs on Kafka. LinkedIn invented it. Why don't we pick Kafka for everything and switch the other two off?"

"Or just Azure," Hema said. "We're on Azure. Use the Azure one."

Everyone turned to Naina. She turned to you.

"You have three weeks," she said. "Black Friday this year is **100,000 events a second for four hours**, about twelve times a normal Tuesday. I want one recommendation. I want to know what it costs, including people. And I want to know **what we give up**, written down, because every option gives something up."

### What the last three months had already taught you

You didn't start from zero. Every chapter so far had left a scar:

| What happened | What it says about choosing |
|---|---|
| Meghna's team needed to **replay seven days** of order events to rebuild recommendations; Service Bus had deleted them on completion ([Chapter 5](#messaging-kafka)) | Anything that might be **re-read** can't live only in a queue |
| A lock-expiry storm processed invoices three or four times on Service Bus ([Chapter 4](#messaging-service-bus)) | Every broker has a signature failure, and the team must know it |
| NorthStar's RabbitMQ blocked every publisher because a telemetry queue grew to 12 million ([Chapter 6](#messaging-rabbitmq)) | A **queue is not an archive**, and shared infrastructure spreads one team's mistake to everyone |
| An early prototype ran PDF rendering through Kafka and hit rebalance loops | A **log is a poor job queue** |

"So Vinod's right that three is too many," Tarun said, "and wrong that one is the answer?"

"Maybe," you said. "Let's not guess. Let's do it properly."

---

## The core concept in plain English

### Three products, three promises

Forget brand names for a moment. Message brokers make one of three promises:

| Shape | Everyday picture | The promise | Products |
|---|---|---|---|
| **The log** | A library archive. Every reader borrows a photocopy; the original stays on the shelf, in order, for years. | "Anyone can read this, at any pace, as many times as they like." | **Kafka**, **Event Hubs**, RabbitMQ **streams** |
| **The queue** | The ticket rail in a restaurant kitchen. Each order ticket is taken by **one** cook, who spikes it when the dish is done. Burnt dishes go to the manager. | "Exactly one worker will handle this job, and it won't be lost if they drop it." | **Service Bus**, RabbitMQ **queues**, Storage Queues |
| **The router** | A post office sorting room. Letters are copied into the right mailboxes by address rules that change without telling the sender. | "The right people get a copy, and new people can sign up without me changing anything." | **RabbitMQ** exchanges; Service Bus **topic filters**; Event Grid **subscriptions** |

Here's what happens to one message under each promise:

```mermaid
flowchart LR
  subgraph LOG["The log"]
    lp["Producer"] --> lg[("Log, kept in order")]
    lg --> lr1["Reader A<br/>at its own offset"]
    lg --> lr2["Reader B<br/>rereads it next month"]
  end
  subgraph QUEUE["The queue"]
    qp["Producer"] --> qq["Queue"]
    qq -->|"one worker takes it"| qw["Worker"]
    qq -.->|"keeps failing"| qd["Dead-letter queue<br/>for a human"]
  end
  subgraph ROUTER["The router"]
    rp["Producer"] --> rx{"Address rules"}
    rx -->|"copy"| rm1["Mailbox A"]
    rx -->|"copy"| rm2["Mailbox B<br/>signed up later"]
  end
```

> **Aha!** Most arguments about brokers are really arguments about which promise you need. "We need Kafka" usually means "we need replay". "We need Service Bus" usually means "we need retries and a dead-letter queue we don't have to build". Say the promise out loud, and half the debate ends.

### Two shapes of traffic

Look at what actually flows through a system like QuickCart's, and it splits into two very different shapes:

| | **Firehose** | **Commands** |
|---|---|---|
| Volume | 10k–1M per second | 100–10k per second |
| Readers | Many, some not built yet | **One owner** per message |
| Value of one message | Low on its own | High on its own (money, stock, a parcel) |
| On failure | A little lag or loss is survivable | Must retry, then reach a human |
| Replay | Expected and useful | **Dangerous**: replaying `CapturePayment` charges people twice |
| Grammar | **Past tense**: `OrderPlaced`, `ProductViewed` | **Imperative**: `CapturePayment`, `AllocateShipment` |
| Natural home | **Log** (Kafka / Event Hubs) | **Queue** (Service Bus / RabbitMQ) |

If your system has only one shape, use one broker. If it has **both**, forcing them onto one product means rebuilding the other product's strengths in your own application code, badly and forever. Teams that put job queues on Kafka end up hand-building retry topics, scheduling, priority and dead-lettering. Teams that put clickstreams on Service Bus get throttled and a five-figure bill.

### Question zero: do you need a broker at all?

Before choosing **which** broker, check that you need one. Tick every statement that's true:

- [ ] The producer must not wait for the consumer to finish
- [ ] The consumer can be down without the producer failing
- [ ] Traffic is spiky and something must absorb the spike
- [ ] More than one system needs the same event
- [ ] Work must be retried independently of the original request

**Zero or one tick:** you probably don't need a broker. A synchronous call, a database table polled by a worker, or a scheduled batch job is simpler and easier to debug. Under about **100 messages a second with one consumer**, a table really is a fine queue ([Chapter 1](#messaging-why) explains why). **Two or more:** keep going.

### The five questions, in order

1. **Do several teams need the same message, at different times, with history?** Yes → question 2. No → question 4.
2. **Is sustained peak above ~50k messages per second?** Yes → **Kafka or Event Hubs**. No, but replay still matters → question 3.
3. **Are you all-in on Azure and want zero brokers to operate?** Yes → **Event Hubs** for the log (plus **Service Bus** if you also have commands). No → **Kafka** (managed if possible).
4. **Do you need per-message scheduling, per-message TTL, priority, or routing that changes without a redeploy?** Yes → **Service Bus** on Azure (scheduling, TTL, sessions), **RabbitMQ** off Azure or when rich routing and priority matter most. No → question 5.
5. **Is a small ops team your hard constraint?** Yes, on Azure → **Service Bus**. Yes, not on Azure → a **managed** RabbitMQ or queue. No → **RabbitMQ** is a fine, portable choice.

**The tie-breaker:** if two options survive, pick the one **your team can debug at 3 AM**. Operational familiarity beats a 15% benchmark win every time.

### What decides harder than features

Feature tables feel objective, so teams over-weight them. Three other things decide harder.

**1. Your team.** Answer honestly:
- Has anyone here run this broker **in production**, not in a proof of concept?
- Is there a real 24/7 on-call rotation, or is it one person's phone?
- Who does the version upgrade nobody wants to do?
- When it breaks at 3 AM, is there a second person to call?

Two or fewer honest yeses **rules out self-hosted Kafka**, whatever the benchmarks say. The pattern that repeats everywhere: a team picks the technically superior option, runs it badly, and blames the technology.

**2. Your scale, today and in two years.** The right answer moves by roughly an order of magnitude at each step:

| Volume | What actually matters | Reasonable choice |
|---|---|---|
| < 100/sec | Nothing about the broker | A **database table** polled by a worker |
| 100 – 1k/sec | Simplicity, time to ship | **Service Bus**, RabbitMQ, even **Storage Queues** |
| 1k – 10k/sec | Retry ergonomics, routing, ops burden | **Service Bus** (managed) or **RabbitMQ** (portable) |
| 10k – 50k/sec | Fan-out cost, retention, tuning | **Kafka / Event Hubs** if replay or many readers; RabbitMQ needs care |
| 50k – 500k/sec | Throughput, partitioning, storage | **Kafka / Event Hubs** |
| > 500k/sec | Everything | Kafka, tuned, with a dedicated team; or Event Hubs Dedicated |

Design for a growth **curve** you can already see in your data, never for a growth **hope**. A startup that chooses self-hosted Kafka for 200 messages a second "because of the Series B" buys a year of operational drag for scale it may never reach.

**3. What leaving costs.** About half of these systems eventually migrate. Price the exit before you sign up:

| From → to | Difficulty | The expensive part |
|---|---|---|
| RabbitMQ → Kafka | Hard | Kafka has no routing; every binding becomes a topic or consumer-side filter |
| Kafka → anything | Hard | You lose replay; everything that depends on it must be redesigned first |
| Service Bus → RabbitMQ | Medium | Rebuild sessions, scheduling, duplicate detection and automatic DLQs by hand |
| Service Bus → Event Hubs | Easy-ish | Same cloud and identity model; different semantics |
| Self-hosted → managed version of itself | Easy | Mostly configuration |
| Anything → another cloud | Easy for Kafka/RabbitMQ; **a rewrite** for Service Bus | Portability is free until the day you need it |

Three habits keep the exit affordable, and all are cheap up front and expensive to retrofit:
- **Wrap publish and consume behind your own interface**, but don't build a lowest-common-denominator facade that hides the features you chose the broker for.
- **Keep messages self-describing**, with type, version and id in the body or standard headers.
- **Make every consumer idempotent.** That's what makes every incremental migration in [Chapter 10](#messaging-schemas) possible.

### Reasons that are not reasons

| The argument | Why it fails |
|---|---|
| "Netflix / LinkedIn / Uber use Kafka" | They have platform teams larger than your whole engineering organisation |
| "It's the industry standard" | For streaming, yes. Most workloads aren't streaming. |
| "We might need the scale later" | You might. You definitely need to ship now. Migration is the answer to "later". |
| "Our cloud provider recommends it" | They recommend their product. Not dishonest; not neutral either. |
| "It benchmarked 15% faster" | Fifteen percent won't matter. Being unable to debug it at 3 AM will. |
| "It's free and open source" | The licence is free. The engineer who runs it is not. |
| "The team wants to learn it" | A fine training goal. Not a production selection criterion. Say which one you're doing. |

The test is simple: **does the reason survive being written down?** "We chose Kafka because two of us have run it in production and we need replay" is a good decision record. "We chose Kafka because it's the standard" is a regret waiting for a date.

---

## How Service Bus, Kafka and RabbitMQ handle it

### The side-by-side table

Latency and throughput figures are **rough planning numbers from load tests in the source material, not vendor guarantees**. Measure your own workload before you rely on them.

| Attribute | Apache Kafka | Azure Service Bus | RabbitMQ |
|---|---|---|---|
| **Model** | Distributed, partitioned **log** | Managed **queues and topics** | **Router** (exchanges) + queues |
| **Ordering** | Per partition, by key: **free** | Per **session**: costs concurrency | Per queue with one consumer: costs parallelism |
| **Delivery** | At-least-once; exactly-once only Kafka-to-Kafka | At-least-once + **duplicate detection** window | At-least-once |
| **Replay** | **Excellent**: reset offsets | **None**: completed means deleted | **Streams** only |
| **Fan-out cost** | Near zero: one copy, many readers | One copy per subscription | One full copy per bound queue |
| **Routing / filtering** | None: filter in the consumer | **SQL and correlation filters** on subscriptions | **Best**: four exchange types, wildcards, chains |
| **Dead-lettering** | You build it | **Built in**, with reason | Dead-letter exchange + `x-death` audit trail |
| **Per-message TTL / scheduling / priority** | No / no / no | **Yes / yes** / no | **Yes** / plugin or TTL trick / **yes** |
| **Throughput shape** | Millions/sec on a tuned cluster | Planning figure ~1k msgs/sec per messaging unit (Premium scales in 1, 2, 4, 8, 16 units) | ~20k–50k/sec per cluster with quorum queues |
| **Latency p99 (rough)** | 10–50 ms | 100–200 ms | **5–15 ms** |
| **Consumer ceiling** | **Partition count** | None, unless sessions | None |
| **Max message size** | 1 MB default (tunable; large messages hurt) | Large on Premium (up to 100 MB; check current limits) | 128 MB technically; keep ≪ 1 MB |
| **Ops burden** | **High**: 0.5–1.5 people for a serious estate | **Lowest**: nothing to run | Medium: watermarks, partitions, upgrades |
| **Managed on Azure** | **Event Hubs** (Kafka protocol), Confluent Cloud (Azure Native ISV service) | **It's only managed** | No first-party service; AKS, VMs or a hosted provider |
| **Runs on-premises** | Yes | **No** | Yes |
| **Cost drivers** | Compute, disk, network, **engineers** | Messaging units (Premium) or **operations** (Standard) | Compute, **engineers** |
| **Ecosystem** | Connect, Streams, Flink, Debezium, schema registries | Azure Functions, Logic Apps, Container Apps, KEDA | Plugins, federation, shovel, many protocols |
| **Signature outage** | **Rebalance loop** | **Lock-expiry storm** and throttling | **Blocked publishers** |

### The rest of the Azure family

Service Bus isn't Azure's only messaging service, and two of the cheapest are often forgotten.

| | **Event Hubs** | **Event Grid** | **Storage Queues** |
|---|---|---|---|
| **Shape** | Log (Kafka-compatible endpoint) | Event **router**: push notifications that "something happened" | Simple queue |
| **Best for** | Firehose ingestion, clickstream, telemetry, Kafka workloads without running Kafka | Reacting to Azure resource events (a blob landed, a resource changed), webhooks, light pub/sub fan-out | Cheap, simple background work at modest scale |
| **Replay** | Yes, within retention (Standard up to 7 days; Premium and Dedicated longer; **Capture** to Data Lake for years) | No | No |
| **Ordering** | Per partition | None guaranteed | None guaranteed |
| **Delivery** | Pull, consumer groups, checkpoints | **Push** with retries and backoff (for hours by default), dead-letter to Blob Storage; namespace topics add **pull** delivery and an **MQTT** broker | Pull with a **visibility timeout** |
| **What it lacks** | Not full Kafka: no managed Connect or Streams runtime; check the current feature list for compaction (Premium/Dedicated) and transactions | Not a work queue: no sessions, no long-lived backlog for slow consumers | Small messages (64 KB), no topics, no sessions, no dead-letter queue built in |
| **Watch out** | Partition count: fixed at creation on Standard; can be **increased but never decreased** on Premium/Dedicated (check) | Subscribers must be reachable and fast, or events pile into dead-letter storage | Per-queue throughput targets (around 2,000 small messages/sec; check current targets) |

> **Aha!** "Azure-native" doesn't mean "Service Bus only". Azure itself splits messaging into a log (Event Hubs), a queue (Service Bus) and a router (Event Grid), the same three promises from the start of this chapter. The cloud provider made the same decision you're about to make.

### Reading the table honestly

**Latency** is the most over-rated row. RabbitMQ wins, but if 40 ms versus 3 ms decides your architecture, the broker isn't your bottleneck. Look at where the time really goes on a QuickCart checkout:

| Hop | Typical | Share of a 1-second budget |
|---|---|---|
| Client → Front Door → Order API | 20–80 ms | ~8% |
| Order API → database write (with outbox row) | 5–20 ms | ~2% |
| **Broker publish → consume** | **3–200 ms** | **0.3%–20%** |
| Payment worker → PayGate | **200–800 ms** | **20%–80%** |
| Payment worker → database write | 5–30 ms | ~3% |

The same checkout in time order, with the slowest hop marked:

```mermaid
sequenceDiagram
  participant C as Client
  participant API as Order API
  participant DB as Database
  participant BR as Broker
  participant PW as Payment worker
  participant PG as PayGate
  C->>API: Place order via Front Door, 20 to 80 ms
  API->>DB: Write order and outbox row, 5 to 20 ms
  DB->>BR: Outbox row published
  BR->>PW: Consumed 3 to 200 ms after publish
  PW->>PG: Authorise payment
  PG-->>PW: Authorised, 200 to 800 ms round trip
  PW->>DB: Write the result, 5 to 30 ms
  Note over PW,PG: 20 to 80 percent of the 1-second budget
```

The payment provider's bad day costs more than any broker choice. Optimise the broker only after the budget says it matters.

**Throughput** numbers assume the workload each product is built for. Kafka's millions per second are real for batched, keyed, sequential traffic. Kafka used as a job queue, one message per poll with slow handlers, performs unremarkably and rebalances constantly.

**Ops burden** is the most **under**-rated row. "High" for self-hosted Kafka means a person, most of a year, every year. That salary usually dwarfs every infrastructure line in the spreadsheet, and it's the line most spreadsheets leave out.

**Consumer ceiling** is the row that bites in year two. Kafka and Event Hubs parallelism is capped by a partition count you chose in year one.

### Choose by workload

Find the row that matches what you're building, and **read the "why" column**. If your situation differs from the reason, the recommendation doesn't hold.

| What you're building | Pick | Why |
|---|---|---|
| **Checkout / order commands** | **Service Bus** (or RabbitMQ off Azure) | Retries, dead-lettering and per-order ordering are broker features, not your code |
| **Payments and refunds** | **Service Bus** | Duplicate detection, sessions, transactions; correctness matters, volume doesn't |
| **Saga / workflow steps** | **Service Bus** | Session state survives restarts; scheduled messages give you timeouts with no timer service ([Chapter 8](#messaging-failures)) |
| **Notifications** (email, SMS, push) | **Service Bus** | "Send at 09:00 tomorrow, cancel if the order changes" is one call |
| **Background jobs** (PDFs, images, exports) | **RabbitMQ**, or Service Bus on Azure | Long handlers are fine; RabbitMQ adds priority |
| **Priority work** (paid tier first) | **RabbitMQ** | The only one of the three with real priority queues |
| **Request/reply over messaging** | **RabbitMQ** | `ReplyTo` + `CorrelationId` + direct reply-to is native, and latency is lowest |
| **Cross-team integration bus** with changing routes | **RabbitMQ** | Add a binding, get a filtered slice; no producer change |
| **Clickstream / product analytics** | **Event Hubs / Kafka** | Near-free fan-out; per-operation billing would hurt |
| **IoT / device and rider telemetry** | **Event Hubs / Kafka** (Event Grid MQTT for device connectivity) | Throughput and partition-by-device |
| **Change data capture** | **Kafka** (Debezium), or Event Hubs' Kafka endpoint | Replay plus compaction *is* the pattern |
| **Event sourcing / audit log** | **Kafka** (+ tiered storage) or Event Hubs + **Capture** | Retention measured in years is a log problem |
| **React to Azure resource events** (blob uploaded → resize) | **Event Grid** | Push, built-in system topics, no infrastructure |
| **Low-volume, simple background work** | **Storage Queues** (or a database table) | Cheapest thing that works |
| **Absorb a flash-sale spike** | Any; **Event Hubs / Kafka** above ~50k/sec | Every broker buffers; only logs buffer at that rate |
| **Competing consumers, no ordering** | Any; pick what you already run | The easiest problem in messaging; don't over-engineer it |

### One problem, three ways

**The requirement.** Ishita places order `QC-20417`. Five things must happen: capture payment, reserve stock, allocate a shipment, notify her, and record the event for analytics. Payment steps for one order must run in sequence. Failed payments retry three times with backoff, then go to a human. Analytics must survive a bug and be reprocessable.

**With Kafka (or Event Hubs).** The Order API writes to an **outbox**; CDC publishes `OrderPlaced` to `orders.v1`, keyed by `orderId`. Five consumer groups read the same log independently. Ordering per order is free, a sixth reader costs nothing, and reprocessing analytics is an offset reset.

**What you build yourself:** dead-letter topics with reason headers and a triage tool; retry backoff (in-process or retry topics per delay tier); scheduling for "remind her in 24 hours"; a poison-message guard so one bad record can't wedge a partition. *Roughly 2–3 weeks of engineering, then maintenance forever.*

**With Service Bus.** The Order API publishes to a topic `order-events` with filtered subscriptions; payments flow into a **session-enabled** queue with `SessionId = orderId`, and the session can also hold saga state. Retries are `MaxDeliveryCount`; dead-lettering is automatic with a reason; the 24-hour reminder is one `ScheduleMessageAsync` call.

**What you build yourself:** a DLQ drain job, and almost nothing else. **What you can't do at all:** reprocess analytics. Completed means deleted. That single requirement forces a second product.

**With RabbitMQ.** A topic exchange `orders` with bindings to quorum work queues, a stream queue for a few days of replay, a dead-letter exchange and TTL retry queues. Routing is the best of the three, the `x-death` audit trail is the richest, and latency is the lowest.

**What you build yourself:** per-order ordering (consistent-hash exchange plugin or super streams); scheduling (plugin or TTL trick); analytics retention beyond a stream's few days. **The risk you carry:** every queue must be bounded, or the analytics backlog blocks checkout ([Chapter 6](#messaging-rabbitmq)).

| | Kafka / Event Hubs | Service Bus | RabbitMQ |
|---|---|---|---|
| Ordering per order | Free, by key | Sessions (costs concurrency) | Plugin or super streams |
| Retry + DLQ | **You build it** | **Native** | Native-ish, best audit trail |
| Scheduling | **None** | **Native** | Plugin / TTL trick |
| Fan-out to five readers | Free | Five copies | Five copies |
| Analytics replay | **Native** | **Impossible** | A few days |
| Routing flexibility | None | Good filters | **Best** |
| Code you write | Most | **Least** | Middle |

**No column wins every row.** That's the whole lesson. Kafka wins analytics outright and loses retry ergonomics outright; Service Bus is the exact inverse. When a system needs both, two brokers is a design decision, not a failure to choose.

### Three archetypes that fool people

- **"It's just a queue" that's actually a stream.** Someone asks for a queue; six months later four teams want copies and one wants last month's. That was always a log. The tell at design time: *"Could another team ever want this data?"* If nobody can firmly say no, it's a log.
- **"It's a stream" that's actually a job queue.** High volume suggests Kafka, but if each message is a long-running, individually retried unit of work, that's a queue, whatever the volume.
- **"We need real time" that means "within five minutes".** Real time is expensive; five-minute freshness is nearly free. Ask what breaks if the data is a minute old. Usually nothing, and the answer changes the design.

---

## The Azure and C# implementation

### QuickCart's architecture review

You spent the first week on requirements, because **prioritisation is the whole exercise**. Not everything can be P0.

| # | Requirement | Priority | Measurable target |
|---|---|---|---|
| 1 | **No lost orders** | **P0** | An accepted order is always fulfilled or explicitly cancelled |
| 2 | **No double charges** | **P0** | Zero duplicate payment captures |
| 3 | Peak throughput | P0 | **100k events/sec** sustained for 4 hours |
| 4 | Critical-path latency | P0 | Order → payment authorised, **p99 < 1 s** |
| 5 | Multi-region | P0 | Survive losing one region (EU, US, APAC) |
| 6 | GDPR erasure | P0 | Personal data deleted within 30 days of a request |
| 7 | PCI DSS scope | P0 | Card data **never** enters the messaging layer (tokens only) |
| 8 | Analytics retention | P1 | **7 years**, queryable |
| 9 | Disaster recovery | P1 | **RTO 15 min, RPO 60 s** for order data |
| 10 | Inventory consistency | P1 | Oversell < 0.1% of units, always reconcilable |
| 11 | Non-critical latency | P2 | Shipping and notifications within 5 minutes |
| 12 | Cost | P2 | Within the budget Hema sets, people included |

**Three requirements do most of the deciding:**
- **#1 and #2 together** rule out any fire-and-forget design. They force the **transactional outbox** ([Chapter 3](#messaging-outbox)) plus **idempotent consumers** ([Chapter 2](#messaging-delivery)). No broker setting achieves them alone, and that's the most important realisation in the whole review.
- **#8 (7-year retention)** rules out **Service Bus as the only broker**. It deletes on completion and has no replay, whatever the TTL settings.
- **#3 (100k/sec)** rules out **RabbitMQ as the only broker**, and Service Bus for the firehose.

Everything else is a trade-off. Those three are **constraints**: an option that fails one is out, however well it scores elsewhere.

Drawn out, the three constraints act as filters before any scoring happens:

```mermaid
flowchart TB
  r12["Requirements 1 and 2<br/>no lost orders, no double charges"]
  r8["Requirement 8<br/>7-year retention"]
  r3["Requirement 3<br/>100k events per second"]
  all["Every design needs a transactional outbox<br/>and idempotent consumers"]
  nosb["Service Bus as the only broker is out"]
  norm["RabbitMQ as the only broker is out"]
  nofire["Service Bus is out for the firehose"]
  cand["Options that pass every constraint<br/>are then compared on scores"]
  r12 --> all
  r8 --> nosb
  r3 --> norm
  r3 --> nofire
  all --> cand
  nosb --> cand
  norm --> cand
  nofire --> cand
```

**Explicit non-requirements**, written down because they save months:
- **Global ordering.** Not needed; **per-order** ordering is enough. That's the difference between a feasible design and an impossible one.
- **Synchronous inventory for every SKU.** Only the ~2% of genuinely scarce items. The rest can be eventually consistent and reconciled.
- **Real-time analytics.** Five minutes of lag to the warehouse is fine.
- **Zero RPO across regions.** Impossible with asynchronous replication. Sixty seconds is agreed and signed.

### Candidate A: Kafka-centric

```mermaid
flowchart TB
  FD["Azure Front Door"]
  subgraph EU["EU region, active"]
    API["Order API"]
    DB["Order DB with outbox"]
    CDC["Debezium CDC"]
    K["Kafka cluster<br/>orders.v1, 120 partitions<br/>RF 3, min.insync 2"]
    PAY["Payment consumers"]
    OPS["Inventory, shipping,<br/>notification consumers"]
  end
  LINK["Cluster linking or<br/>MirrorMaker 2 to US and APAC"]
  LAKE["Data Lake, 7 years<br/>via Kafka Connect"]
  FD --> API --> DB --> CDC --> K
  K --> PAY
  K --> OPS
  K -.->|"replication, about 150 ms lag"| LINK
  K --> LAKE
```

- **Ordering:** free per order with `key = orderId`. **Analytics:** Kafka Connect to Parquet in the lake. **GDPR:** per-customer encryption keys, so deleting the key "erases" the data in an append-only log (**crypto-shredding**).
- **Where it hurts:** no native dead-lettering, retry backoff or scheduling, so 2–3 weeks of building plus maintenance. **Operational weight:** a serious multi-region Kafka estate is 1–1.5 engineers. **Partition count is a one-way door:** 120 chosen now (100k/sec ÷ ~1.6k per consumer, ×2 headroom) can never be lowered.

### Candidate B: Azure-native (Event Hubs + Service Bus)

```mermaid
flowchart TB
  FD["Azure Front Door"]
  subgraph EU["EU region, active"]
    API["Order API<br/>DB with outbox"]
    EH["Event Hubs<br/>order and click firehose"]
    BR["Bridge<br/>events to commands"]
    SB["Service Bus Premium<br/>payment queue with sessions,<br/>stock, shipping, notify queues"]
    W["Command workers"]
    DLQ["Dead-letter queues<br/>built in"]
  end
  CAP["Event Hubs Capture<br/>to Data Lake, 7 years"]
  COS["Cosmos DB<br/>idempotency store, multi-region"]
  FD --> API --> EH --> BR --> SB --> W
  SB -.->|"after max deliveries"| DLQ
  EH --> CAP
  W --> COS
```

- **The key insight:** Service Bus alone can't do 100k/sec or 7-year retention, so this design uses **two Azure products**: Event Hubs for the firehose and the analytics tail, Service Bus for the commands. That's not a workaround; it's the correct Azure-native design.
- **Cross-region:** independent namespaces per region behind Front Door. **Not** Service Bus **Geo-Disaster Recovery**, which replicates **metadata only**, so in-flight messages stay in the failed region. Service Bus **Geo-Replication** (Premium, generally available) replicates messages too; it's worth evaluating for the command tier, but it's a primary–secondary model with a promotion step, so rehearse it.
- **Where it hurts:** two products with different semantics and scaling models. **Event Hubs is Kafka-compatible, not Kafka**: there's no managed Connect or Streams runtime, so check the current feature list before assuming compaction or transactions. **Lock-in** is total. Service Bus **p99 of 100–200 ms** eats into the 1-second budget. **Messaging units are a step function**: 8 → 16 doubles the bill.

### Candidate C: RabbitMQ-centric

```mermaid
flowchart TB
  FD["Global edge"]
  subgraph EU["EU region, active"]
    API["Order API"]
    X["Topic exchange: orders"]
    ST["Stream queue<br/>7 days replay"]
    Q["Quorum work queues<br/>payment, stock, shipping"]
    W["Workers"]
    PK["Parked queue<br/>via dead-letter exchange"]
  end
  FED["Federation to<br/>US and APAC clusters"]
  SEP["A separate analytics pipeline<br/>RabbitMQ is not a 7-year store"]
  FD --> API --> X
  X --> ST
  X --> Q --> W
  W -.->|"nack, no requeue"| PK
  X -.-> FED
  ST --> SEP
```

- **What it's genuinely good at:** the command side. Routing is the best of the three, latency the lowest, and the `x-death` trail the richest.
- **Where it fails, specifically:**
  - **100k/sec** is reachable only by sharding across four or five federated clusters, which means five clusters to run and cross-cluster routing to own.
  - **7-year retention** is impossible; streams do days. Analytics needs a separate pipeline, at which point you have two systems anyway, and the second is doing what a log does natively.
  - **Watermark risk at scale**: one deep queue blocks publishers cluster-wide on Black Friday. That's [Chapter 6](#messaging-rabbitmq)'s crisis, at twenty times the stakes.

### The scorecard

Scored 1–5 against the prioritised requirements. **A failed constraint isn't compensated by a good score elsewhere.**

| # | Requirement | Pri | A: Kafka | B: Azure | C: RabbitMQ |
|---|---|---|---|---|---|
| 1 | No lost orders | P0 | 5: outbox + RF 3 | 5: outbox + managed | 5: outbox + quorum |
| 2 | No double charges | P0 | 5: idempotency | 5: idempotency + dup detection | 5: idempotency |
| 3 | 100k events/sec | P0 | **5** | **5** (Event Hubs) | **2: five federated clusters** |
| 4 | p99 < 1 s critical path | P0 | 5: ~50 ms broker | 3: ~200 ms broker | 5: ~15 ms broker |
| 5 | Multi-region | P0 | 4: cluster linking | 4: independent namespaces | 3: federation |
| 6 | GDPR erasure | P0 | 3: crypto-shredding needed | 5: transient by design | 4: transient |
| 7 | PCI scope | P0 | 5: tokens only | 5 | 5 |
| 8 | 7-year retention | P1 | **5: tiered storage / lake** | **5: Capture → Data Lake** | **1: impossible** |
| 9 | RTO 15 min / RPO 60 s | P1 | 4 | 4 | 3 |
| 10 | Inventory consistency | P1 | 5: keyed ordering | 4: sessions | 4: consistent hash |
| 11 | Non-critical < 5 min | P2 | 5 | 5 | 5 |
| 12 | Cost (people included) | P2 | 4 | 3 | 4 |
| — | **Operational burden** | — | **2: highest** | **5: lowest** | 3 |
| — | **Portability** | — | 5 | **1: total lock-in** | 5 |
| — | **Time to first production** | — | 2: ~4 months | **4: ~2 months** | 3: ~3 months |

**Totals: A = 64, B = 63, C = 57.** The totals are close and mostly beside the point: **C fails two constraints outright**, and that ends its candidacy.

**What the table doesn't show:**
- Kafka's weakest area, **dead-letter and retry ergonomics**, isn't a requirement, so it doesn't score, but it's weeks of real work.
- Azure's weakest area, **latency**, spends 200 ms of a 1-second budget on transport while PayGate also needs its share.
- RabbitMQ's strongest area, **routing**, isn't rewarded by any requirement here. That's a fair reflection of *this* problem, not of RabbitMQ.

### The recommendation: two brokers, deliberately

Neither pure design is best, because QuickCart has **two shapes of traffic**.

```mermaid
flowchart TB
  subgraph FIRE["The firehose, about 100k per second"]
    F1["OrderPlaced, PaymentCaptured<br/>and other facts"]
    F2["Clickstream and inventory changes"]
  end
  subgraph CMD["The commands, about 3k per second"]
    C1["CapturePayment, ReserveStock"]
    C2["AllocateShipment, SendNotification"]
  end
  EH["Event Hubs, Kafka protocol<br/>replay, fan-out, Capture to 7 years"]
  BR["Bridge<br/>one owner, idempotent, copies"]
  SB["Service Bus Premium<br/>sessions, scheduling, DLQ, retries"]
  LAKE["Data Lake"]
  FIRE --> EH
  EH --> BR --> SB
  SB --> CMD
  EH --> LAKE
```

**For QuickCart specifically:**
- **The log is Event Hubs**, using its Kafka endpoint where teams want Kafka clients. Meghna's team already runs it, it scores 5 on operations, and Capture gives the 7-year tail without a Connect cluster. If QuickCart ever needs full Kafka (Streams, Connect, compaction-heavy CDC), Confluent Cloud on Azure is the managed step up, not a self-hosted cluster.
- **The queue is Service Bus Premium** for every command with an owner, retries or a deadline.
- **RabbitMQ stays only until NorthStar's command traffic is migrated** to Service Bus after Black Friday ([Chapter 10](#messaging-schemas) tells that story). Nothing new goes onto it. So the answer to the board is **from three to two, on purpose**.

**The boundary rule**, one sentence any engineer can apply without asking:

> **An event that many services observe, and that anyone might replay → the log (Event Hubs).**
> **A command with one owner, retry semantics and a dead-letter path → the queue (Service Bus).**

Tested against real QuickCart messages:

| Message | Log or queue? | Why |
|---|---|---|
| `OrderPlaced` | **Log** | Five teams observe it; analytics replays it |
| `CapturePayment` | **Queue** | One owner, retries, must **never** be replayed |
| `InventoryLevelChanged` | **Log** | Many readers; can rebuild a read model |
| `AllocateShipment` | **Queue** | One owner, retries, dead-letter path |
| `PaymentCaptured` | **Log** | A fact others react to |
| `RefundCustomer` | **Queue** | Money. One owner. Never replayed. |
| `SendOrderConfirmationEmail` | **Queue** | Scheduled, retried, dead-lettered |
| `ProductViewed` | **Log** | Firehose; loss of a few is survivable |

> **Aha!** **Past-tense facts go to the log; imperative commands go to the queue.** It's a surprisingly reliable rule, and much easier to teach than any feature comparison.

**The four rules that keep a hybrid sane:**
1. **The boundary is written down** and applied without debate.
2. **One team owns the bridge.** It's the highest-risk component in the design.
3. **The bridge copies, never moves**, and is **idempotent** in both directions.
4. **The cost of two brokers is counted honestly**: two runbooks, two upgrade cycles, two sets of failure modes.

| Good hybrid | Bad hybrid |
|---|---|
| One written rule anyone can apply | "Ask Jayant, he knows which one" |
| The bridge has an owner and tests | The bridge is a contractor's script |
| Both brokers monitored to the same standard | One has dashboards, the other has hope |
| A new message type has an obvious home | Every new message type is a meeting |
| Two brokers **chosen** | Two brokers **accumulated** |

### If you must pick one

- **On Azure, and operations capacity is the constraint** → **Candidate B**. It meets every P0. Accept the latency and the lock-in.
- **Portability or extreme scale is the constraint** → **Candidate A** (managed Kafka if possible). Accept the dead-letter engineering and the people cost.
- **Neither** → **not C**. It fails two requirements that aren't negotiable.

### Service level objectives

| SLO | Target | Error budget | Measured as |
|---|---|---|---|
| Order acceptance availability | 99.95% | ~21 min/month | Successful submissions ÷ attempts |
| Order → payment authorised | p99 < 1 s | 1% over | End-to-end trace |
| Order → shipped notification | p99 < 5 min | 1% over | End-to-end trace |
| **Order loss** | **0** | **None** | Orders in DB vs fulfilled or cancelled |
| **Duplicate charges** | **0** | **None** | PayGate reconciliation |
| Analytics freshness | < 5 min | 5% over | Lake watermark vs event time |

The two zero-budget SLOs are **business commitments**, not engineering targets. Any breach is an incident review, however brief.

### The honest cost method

Hema's real question was money, so you gave her a **method**, not just a number:

> **Monthly cost = infrastructure + (people × loaded annual cost ÷ 12) + data transfer + storage growth**

Then you filled it in twice, using the rough figures from the source material's model of this exact workload (**indicative, July 2026; verify against the Azure pricing calculator before quoting**):

| | Self-hosted Kafka + Service Bus | Fully managed: Event Hubs + Service Bus |
|---|---|---|
| Infrastructure (brokers or Premium units, storage, cross-region transfer, idempotency store, monitoring) | ≈ $29.8k | ≈ $33.9k |
| People | 1.5 engineers ≈ $18.75k | 0.25 engineers ≈ $3.1k |
| **Total** | **≈ $48.6k** | **≈ $37.0k** |

Self-hosted looks cheaper on infrastructure alone, and that's the number that ends up in most spreadsheets. **Adding the people reverses the conclusion**, and managed reaches production about two months sooner.

**The Service Bus modelling mistake.** On the **Standard** tier you pay per **operation**, not per message. One message through a topic with three subscriptions, all completed, is **1 send + 3 deliveries + 3 completions = 7 operations**. Teams under-model Standard by 5–10× because they count messages. At firehose volume, **Premium's** flat per-unit price, or a log, is the answer.

| Cost driver | Risk | Control |
|---|---|---|
| Cross-region transfer | Grows quietly with replication | Replicate only what the other region needs |
| Data Lake growth | Seven years compounds | Lifecycle policies: hot → cool → archive |
| Service Bus operations (Standard) | Empty receives are billed too | Premium, or long polling |
| Messaging units | Step function: 8 → 16 doubles the bill | Scale consumers before scaling the namespace |
| Peak-sized capacity | Sized for Black Friday, idle in February | Managed tiers scale by config; plan scale-down dates |

### Building the backbone

**The algorithm, in plain English:**
1. One **Event Hubs** namespace per region, with an event hub `orders` sized for peak parallelism. Partitions are a one-way door, so size for next year's peak, not today's, within the tier's partition limit (if 100k/sec needs more partitions than Premium allows per event hub, that's the signal to look at a Dedicated cluster or to split the stream).
2. Turn on **Capture** to the Data Lake for the 7-year tail.
3. One **Service Bus Premium** namespace per region, with **one queue per command**: sessions on the payment queue, duplicate detection on every queue, a sensible `MaxDeliveryCount`.
4. Every app uses a **managed identity** with the narrowest data-plane role: Event Hubs Data Sender/Receiver, Service Bus Data Sender/Receiver. **No connection strings.** Disable local (SAS) auth.
5. Turn on **diagnostic settings** on day one; you can't add history retroactively.

```bicep
// Shape only — check API versions and property names against current Bicep docs.
param location string = resourceGroup().location
param region string // eu | us | apac

resource eh 'Microsoft.EventHub/namespaces@2024-01-01' = {
  name: 'qc-${region}-events'
  location: location
  sku: { name: 'Premium', tier: 'Premium', capacity: 4 }          // processing units; load-test before Black Friday
  properties: { disableLocalAuth: true, zoneRedundant: true }
}

resource orders 'Microsoft.EventHub/namespaces/eventhubs@2024-01-01' = {
  parent: eh
  name: 'orders'
  properties: {
    partitionCount: 100                                             // can't be lowered later; check the per-tier maximum
                                                                    // (Premium caps partitions per event hub; Dedicated goes higher)
    retentionDescription: { cleanupPolicy: 'Delete', retentionTimeInHours: 168 }
    // captureDescription: { enabled: true, ... }                   // Capture to the Data Lake for the 7-year tail
  }
}

resource sb 'Microsoft.ServiceBus/namespaces@2024-01-01' = {
  name: 'qc-${region}-commands'
  location: location
  sku: { name: 'Premium', tier: 'Premium', capacity: 8 }          // messaging units: 1, 2, 4, 8, 16
  properties: { disableLocalAuth: true, zoneRedundant: true }
}

resource capturePayment 'Microsoft.ServiceBus/namespaces/queues@2024-01-01' = {
  parent: sb
  name: 'capture-payment'
  properties: {
    requiresSession: true                                           // per-order ordering
    requiresDuplicateDetection: true
    duplicateDetectionHistoryTimeWindow: 'PT1H'
    maxDeliveryCount: 5
    lockDuration: 'PT1M'
    deadLetteringOnMessageExpiration: true
  }
}

// Repeat for reserve-stock, allocate-shipment, send-notification (no sessions needed on notify).
```

### The bridge: events in, commands out

The bridge is the highest-risk part of the design, so it gets the most care.

**The algorithm, in plain English:**
1. Read `orders` from Event Hubs with its **own consumer group** (`bridge`), using a **checkpoint store** in Blob Storage.
2. For each `OrderPlaced` event, map it to the commands it implies (`CapturePayment`, `ReserveStock`).
3. Give every command a **deterministic** `MessageId`, such as `QC-20417:capture-payment`. Service Bus **duplicate detection** then drops a re-sent copy inside its window, and consumers stay idempotent beyond it.
4. Set `SessionId = orderId` on session-enabled queues, and copy the **correlation ID** from the event.
5. **Send first, checkpoint second.** If the bridge crashes between them, it re-sends on restart, which is safe because of step 3. That's at-least-once by design.
6. An event that can't be mapped (unknown version, bad data) goes to a **bridge-parked** queue with the reason, and the bridge **moves on**. One bad event must never stall a partition.
7. **Copy, never move.** The bridge doesn't delete or alter the log; other readers keep their own view.
8. Emit metrics: per-partition lag, commands sent, events parked.

Here's why "send first, checkpoint second" is safe, shown for one order with and without a crash:

```mermaid
sequenceDiagram
  participant EH as Event Hubs orders
  participant BR as Bridge
  participant SB as Service Bus
  participant CK as Checkpoint store
  EH->>BR: OrderPlaced for QC-20417
  BR->>SB: CapturePayment with MessageId QC-20417:capture-payment
  BR->>SB: ReserveStock with MessageId QC-20417:reserve-stock
  alt Normal run
    BR->>CK: Checkpoint after the sends
  else Crash before the checkpoint
    Note over BR: Restarts from the last checkpoint
    EH->>BR: OrderPlaced for QC-20417 again
    BR->>SB: Same deterministic MessageIds re-sent
    Note over SB: Duplicate detection drops the copies
  end
```

```csharp
// Shape only — check names against Azure.Messaging.EventHubs.Processor and Azure.Messaging.ServiceBus versions.
using Azure.Identity;
using Azure.Messaging.EventHubs;
using Azure.Messaging.EventHubs.Processor;
using Azure.Messaging.ServiceBus;
using Azure.Storage.Blobs;

public sealed class OrderEventsToCommandsBridge(ILogger<OrderEventsToCommandsBridge> log) : BackgroundService
{
    private readonly DefaultAzureCredential _cred = new();   // managed identity in Azure

    protected override async Task ExecuteAsync(CancellationToken stop)
    {
        var checkpoints = new BlobContainerClient(new Uri("https://qceucheckpoints.blob.core.windows.net/bridge"), _cred);

        // Step 1: our own consumer group, so we never disturb other readers
        var processor = new EventProcessorClient(checkpoints, consumerGroup: "bridge",
            fullyQualifiedNamespace: "qc-eu-events.servicebus.windows.net", eventHubName: "orders", credential: _cred);

        await using var sb = new ServiceBusClient("qc-eu-commands.servicebus.windows.net", _cred);
        var payment = sb.CreateSender("capture-payment");
        var stock   = sb.CreateSender("reserve-stock");
        var parked  = sb.CreateSender("bridge-parked");

        var sinceCheckpoint = 0;

        processor.ProcessEventAsync += async args =>
        {
            if (!args.HasEvent) return;
            var evt = args.Data;
            var correlationId = evt.Properties.TryGetValue("correlation-id", out var c) ? c?.ToString() : null;

            try
            {
                // Step 2
                var order = OrderPlacedV1.Parse(evt.EventBody);     // throws on unknown version / bad data

                // Steps 3 and 4: deterministic ids, session per order, correlation carried across the hop
                await payment.SendMessageAsync(new ServiceBusMessage(BinaryData.FromObjectAsJson(
                        new CapturePayment(order.OrderId, order.PaymentToken, order.Total, order.Currency)))
                {
                    MessageId = $"{order.OrderId}:capture-payment",
                    SessionId = order.OrderId,
                    CorrelationId = correlationId,
                    Subject = nameof(CapturePayment),
                    ApplicationProperties = { ["schema-version"] = 1 },
                }, stop);

                await stock.SendMessageAsync(new ServiceBusMessage(BinaryData.FromObjectAsJson(
                        new ReserveStock(order.OrderId, order.Lines)))
                {
                    MessageId = $"{order.OrderId}:reserve-stock",
                    SessionId = order.OrderId,
                    CorrelationId = correlationId,
                    Subject = nameof(ReserveStock),
                }, stop);
            }
            catch (Exception ex) when (ex is FormatException or NotSupportedException)
            {
                // Step 6: park it with the reason, and keep the partition moving
                log.LogError(ex, "Unmappable event at partition {P} offset {O}", args.Partition.PartitionId, evt.Offset);
                await parked.SendMessageAsync(new ServiceBusMessage(evt.EventBody)
                {
                    MessageId = $"bridge:{args.Partition.PartitionId}:{evt.SequenceNumber}",
                    CorrelationId = correlationId,
                    ApplicationProperties = { ["reason"] = ex.GetType().Name, ["partition"] = args.Partition.PartitionId },
                }, stop);
            }

            // Step 5: send first, checkpoint second. Checkpoint every 100 events to keep Blob writes cheap;
            // a crash re-sends at most 100 events, which duplicate detection and idempotent consumers absorb.
            if (++sinceCheckpoint >= 100)
            {
                await args.UpdateCheckpointAsync(stop);
                sinceCheckpoint = 0;
            }
        };

        processor.ProcessErrorAsync += args =>
        {
            log.LogError(args.Exception, "Bridge error in {Operation} on partition {P}", args.Operation, args.PartitionId);
            return Task.CompletedTask;
        };

        await processor.StartProcessingAsync(stop);
        try { await Task.Delay(Timeout.Infinite, stop); }
        catch (OperationCanceledException) { }
        finally { await processor.StopProcessingAsync(); }
    }
}

public sealed record CapturePayment(string OrderId, string PaymentToken, decimal Amount, string Currency);
public sealed record ReserveStock(string OrderId, IReadOnlyList<OrderLine> Lines);
```

> **Watch out!** The checkpoint counter above is shared across partitions, which is fine to show the shape but sloppy in production: keep a counter **per partition**, and checkpoint on a timer as well, so a quiet partition doesn't sit un-checkpointed for hours. And don't let a send failure silently skip an event: the processor **doesn't retry a failed event for you**. The Service Bus client already retries transient errors; if a send still fails after that, alert loudly and stop the processor so it restarts from the last checkpoint. Deterministic ids absorb the re-sends.

> **Watch out!** Duplicate detection only covers its **time window**. Replays older than the window (a bridge restored from an old checkpoint, a deliberate reprocess) will create real duplicates in Service Bus. Consumer idempotency ([Chapter 2](#messaging-delivery)) is the guarantee; duplicate detection is the cheap first filter.

### The decision tree

```mermaid
flowchart TB
  Z{"Two or more reasons<br/>to need a broker?"}
  T["Database table, direct call<br/>or batch job"]
  Q1{"Several teams need it,<br/>at different times, with history?"}
  Q2{"Sustained peak above<br/>about 50k per second?"}
  Q3{"All-in on Azure and want<br/>zero brokers to operate?"}
  Q4{"Need scheduling, TTL, priority<br/>or routing without redeploys?"}
  Q5{"Small ops team is<br/>the hard constraint?"}
  LOG["Event Hubs or managed Kafka"]
  KAF["Kafka, managed if possible"]
  SB["Service Bus"]
  RMQ["RabbitMQ"]
  Z -->|"no"| T
  Z -->|"yes"| Q1
  Q1 -->|"yes"| Q2
  Q1 -->|"no"| Q4
  Q2 -->|"yes"| LOG
  Q2 -->|"no"| Q3
  Q3 -->|"yes"| SB
  Q3 -->|"no"| KAF
  Q4 -->|"yes, on Azure"| SB
  Q4 -->|"yes, not on Azure"| RMQ
  Q4 -->|"no"| Q5
  Q5 -->|"yes, on Azure"| SB
  Q5 -->|"no"| RMQ
```

If your answers land on **both** a log and a queue for different messages, that's the hybrid signal. Apply the boundary rule.

### The decision record

You ended the review with one page that went into the repo next to the code, and into Hema's board pack:

| Question | QuickCart's answer |
|---|---|
| **We chose** | Event Hubs (the log) + Service Bus Premium (the queue). RabbitMQ is retired from the platform after NorthStar's migration. |
| **Because** | Two traffic shapes; both products are managed, so operations cost is near zero; Capture meets 7-year retention; Service Bus gives sessions, scheduling and dead-lettering with no code |
| **We gave up** | Portability (Service Bus is Azure-only); ~150 ms of latency budget versus RabbitMQ; full Kafka features (Connect, Streams) unless we add Confluent later; one fewer skill set to hire for |
| **We assumed** | Peak 100k events/sec for 4 h; ~3k commands/sec; a platform team of 4; 7-year analytics |
| **Ordering unit** | Per order (`orderId` as partition key and `SessionId`) |
| **Idempotency key** | `{orderId}:{command}`, checked against a multi-region Cosmos DB store |
| **DLQ owner** | Each command queue's owning team; the bridge-parked queue belongs to Platform |
| **On-call** | Platform for both brokers; one runbook set |
| **Cost at 3× volume** | Event Hubs processing units scale by config; Service Bus 8 → 16 messaging units is the step to plan for |
| **We will revisit if** | Sustained volume grows 10×; we need Kafka Streams or Connect; we leave Azure; or the team that made this call has fully turned over |
| **Leaving would cost** | The command tier is a rewrite (Service Bus is Azure-only); the log tier is moderate (Kafka protocol) |

> **Aha!** If the **"we gave up"** row is empty, the analysis isn't finished. Every option costs something, and a decision record that claims otherwise is one nobody has finished thinking about.

Hema read it twice. "So we go from three to two, and the two are both things we don't have to run."

"And we can tell you exactly what we gave up," Naina said.

Vinod wasn't quite done. "And if we need Kafka later?"

"Then the log tier already speaks Kafka's protocol," you said, "and the boundary rule tells us which messages move. It's in the record, under 'revisit if'."

### Production guardrails

- [ ] **Question zero** asked and answered in writing: two or more real reasons for a broker.
- [ ] The **boundary rule** is one sentence, in the repo, with a message-classification table.
- [ ] Every option was checked against **constraints first**; scores only compare options that pass them.
- [ ] The cost model includes **people**, cross-region transfer and storage growth, and is recalculated at **3× volume**.
- [ ] The **bridge** has a named owning team, deterministic message ids, send-then-checkpoint, and a parked path that never stalls a partition.
- [ ] **Partition counts** are sized for next year's peak; everyone knows they can't be lowered.
- [ ] **Managed identities and data-plane RBAC** everywhere; local/SAS auth disabled.
- [ ] Both brokers have **the same standard** of dashboards, alerts and runbooks ([Chapter 11](#messaging-operations)).
- [ ] The **decision record** includes "we gave up", "we assumed" and "we will revisit if".
- [ ] A **revisit date** is in the calendar (annually, or on a 10× volume change), so the decision isn't re-made during an outage.

---

## Hands-on lab

**Score your own system.** Thirty minutes with a whiteboard, or a blank page, and one real system you work on.

1. **Question zero.** Tick the five "do you need a broker" statements for your system. If you tick fewer than two, write down what you'd use instead.
2. **Classify ten real messages.** List ten message types from your system. For each, write **past tense or imperative**, **how many readers**, and **would replaying it be useful or dangerous**. Mark each **log** or **queue**.
3. **Hard constraints.** For each, mark what it eliminates: on-premises required (Service Bus out); replay required (Service Bus alone out); peak above 50k/sec (RabbitMQ and Service Bus out for that traffic); team of two with no Kafka experience (self-hosted Kafka out); sub-5 ms broker latency (RabbitMQ in).
4. **The five questions.** Walk the decision tree for each traffic shape you found in step 2.
5. **Sanity check.** Can you name the on-call person? Do you know the broker's signature outage? Have you **calculated** (not guessed) the cost at 3× today's volume, people included? Do you know what leaving would cost?
6. **Fill in the decision record** table above for your system. Pay special attention to **"we gave up"**.

> **Mini-challenge:** find one message in your system that's on the "wrong" broker today: a fact stuck in a queue that someone has asked to replay, or a command on a log with a home-grown retry loop. Write a three-line proposal for moving it, using the boundary rule as the justification.

---

## Production war stories

### The bill nobody saw coming

A team put product-view tracking, a classic firehose, onto **Service Bus Standard** because "it's our messaging service". Standard bills per **operation**. Every event went to a topic with four subscriptions, and consumers polled constantly, including empty receives. Nobody modelled operations, only messages. Finance found the **five-figure monthly charge** months later during a cost review. The fix took a week: clickstream moved to **Event Hubs**, and Service Bus went back to commands. The lesson: **a firehose on per-operation billing is a design mistake, not a pricing surprise.**

### The log that became a job queue

An early QuickCart prototype rendered invoice PDFs from a **Kafka** topic. Rendering took 30–90 seconds. Handlers regularly exceeded `max.poll.interval.ms`, so consumers were evicted mid-work, the group **rebalanced**, the work was redelivered, and evicted again. Throughput collapsed into a loop:

```mermaid
stateDiagram-v2
  [*] --> Assigned
  Assigned --> Rendering: consumer polls an invoice job
  Rendering --> Done: render finishes inside the poll interval
  Rendering --> Evicted: handler runs past max.poll.interval.ms
  Evicted --> Rebalancing: group reassigns partitions
  Rebalancing --> Assigned: same job redelivered
  Done --> [*]
```

The team raised the poll interval twice, then started building retry topics, a scheduler and a dead-letter tool. Three weeks in, someone asked the right question: *"Is this a stream or a set of jobs?"* It was jobs. It moved to a Service Bus queue in two days, with retries and dead-lettering built in.

### The hybrid that nobody designed

Before the review, QuickCart already had "a hybrid": three brokers, no written boundary, and a bridge from RabbitMQ to Service Bus that a contractor had written as a console app on one VM. When the VM was patched and rebooted, the bridge didn't restart, and shipment confirmations stopped for four hours. Nobody owned it, nobody monitored it, and the only person who understood which messages went where was Jayant. **On an architecture diagram, a good hybrid and a bad hybrid look identical.** The difference is a written rule, an owner and tests.

---

## Interview corner

**Q: Compare fan-out in Kafka, RabbitMQ and Service Bus.**
Kafka keeps one copy on disk and each consumer group reads it with its own offset, so the eleventh reader is nearly free. RabbitMQ writes a full copy into every bound queue, and Service Bus keeps an independent copy per subscription. On those two, "we might add consumers later" is a real capacity decision. More in the [foundational bank](#messaging-interview-foundational).

**Q: When would you choose Service Bus over Kafka?**
On Azure with no appetite to operate brokers; for business workflow rather than a firehose; when you need sessions, scheduling, per-message TTL or broker-side filters; moderate throughput; a small team. The disqualifier, stated up front: if anyone needs to reprocess the events later, Service Bus alone is out. Pair it with Event Hubs.

**Q: Compare the cost of the options honestly at high volume.**
Use a method, not a vendor number: infrastructure + people + transfer + storage growth, recalculated at 3× volume. The line everyone omits is people: a serious self-hosted Kafka estate costs a meaningful fraction of an engineer, which usually reverses the infrastructure-only comparison. And on Service Bus Standard, count **operations**, not messages. See the [production bank](#messaging-interview-production).

**Q: When would you deliberately run two brokers, and how do you stop it becoming a mess?**
When the system has two shapes of traffic: a firehose (many readers, replay) and commands (one owner, retries, dead-lettering). Then four rules: write the boundary down in one sentence; one team owns the bridge; the bridge copies, never moves, and is idempotent; count the cost of two brokers honestly. The [principal bank](#messaging-interview-principal) has follow-ups on bridge failure modes.

**Q: Is Event Hubs "managed Kafka"?**
It's **Kafka-protocol compatible**: most Kafka clients connect and produce and consume. It isn't the Kafka project, though. There's no managed Connect or Streams runtime, and some features (compaction, transactions) depend on tier or preview status, so check the current feature list. For full Kafka on Azure without running it, Confluent Cloud is the managed option.

---

## Key takeaways

- Brokers make one of three promises: **log** (re-readable history), **queue** (one owner, retries, dead-letter) or **router** (copies by rules). Name the promise before naming a product.
- Most large systems have **two shapes of traffic**. **Past-tense facts go to the log; imperative commands go to the queue.**
- Ask **question zero** first: under ~100 messages a second with one consumer, a database table is a fine queue.
- **Constraints eliminate; scores only compare survivors.** Seven-year retention rules out Service Bus alone; 100k/sec rules out RabbitMQ alone.
- **Team, scale and exit cost** decide harder than feature tables. Pick what your team can debug at 3 AM.
- Count **people** in the cost, and count **operations**, not messages, on Service Bus Standard.
- "Azure-native" means **Event Hubs + Service Bus** (+ Event Grid for resource events, Storage Queues for the simple stuff), not one product.
- A hybrid is good only with a **written boundary, an owned and idempotent bridge, and honest operations cost**.
- QuickCart's answer: **from three brokers to two, deliberately**, with what it gave up written down.

---

## Sources

- Microsoft Learn: Compare Azure messaging services (Event Grid, Event Hubs, Service Bus); Storage Queues compared with Service Bus queues; Service Bus Premium and messaging units; Service Bus Geo-Disaster Recovery and Geo-Replication; Event Hubs features, tiers and quotas; Event Hubs for Apache Kafka; Event Hubs Capture; Event Grid delivery and retry: [learn.microsoft.com/azure/service-bus-messaging](https://learn.microsoft.com/azure/service-bus-messaging/), [learn.microsoft.com/azure/event-hubs](https://learn.microsoft.com/azure/event-hubs/), [learn.microsoft.com/azure/event-grid](https://learn.microsoft.com/azure/event-grid/)
- Azure Architecture Center: asynchronous messaging options; choosing a messaging service: [learn.microsoft.com/azure/architecture](https://learn.microsoft.com/azure/architecture/)
- Azure pricing calculator, for current Event Hubs and Service Bus prices: [azure.microsoft.com/pricing/calculator](https://azure.microsoft.com/pricing/calculator/)
- Apache Kafka documentation: design, consumer groups, delivery semantics: [kafka.apache.org/documentation](https://kafka.apache.org/documentation/)
- Confluent Cloud on Azure (Azure Native ISV service): [learn.microsoft.com/azure/partner-solutions/apache-kafka-confluent-cloud](https://learn.microsoft.com/azure/partner-solutions/apache-kafka-confluent-cloud/)
- RabbitMQ documentation: exchanges, quorum queues, streams: [rabbitmq.com/docs](https://www.rabbitmq.com/docs)
- Martin Kleppmann, *Designing Data-Intensive Applications*, chapter 11 (logs vs message brokers).
- Gregor Hohpe and Bobby Woolf, *Enterprise Integration Patterns* (message channel, router, dead letter channel).
- Michael Nygard, "Documenting Architecture Decisions" (the ADR format).
