---
title: The QuickCart story
track: Messaging
date: 2026-12-01
summary: The premise, the cast, the crises and the map of a story-driven masterclass on messaging with Azure Service Bus, Kafka, Event Hubs, RabbitMQ and Dapr, plus a hands-on lab kit.
---

## In short

This section teaches messaging systems: queues, topics, event streams, delivery guarantees, the outbox, poison messages, sagas and the operations that keep it all alive. It does it through **one story**. You join **QuickCart**, an online retailer, as its messaging architect. It's a tiny shop that calls everything over HTTP, and you stay until it handles **100,000 events a second on Black Friday**. Every chapter opens with a real production crisis, explains the idea in plain English, shows how **Azure Service Bus**, **Apache Kafka** (and **Azure Event Hubs**) and **RabbitMQ** each handle it, and ends with working C# and Azure configuration.

> **Related tracks:** [Observability and SRE: The PulsePay story and cross-link map](#sre-story); [Azure Services Field Guide: Ch 5 · Messaging, events, APIs and workflows](#azs-integration).

## Launch week

It's 11:52 on a Wednesday morning, and QuickCart's entire engineering department is three people around one desk.

Naina Oberoi, co-founder and CTO, has a mug that says *Ship it* and a laptop showing a chart that has just gone vertical. A tech blogger has posted a link to QuickCart's noise-cancelling headphones deal, and orders are arriving faster than at any point in the company's eleven-month life.

"Forty orders a minute," says Tarun Bhatia, engineer number one, who wrote most of the checkout code. "That's a record."

"Is it holding up?" Naina asks.

Tarun refreshes. "Checkout's a bit slow. Two seconds. Three. Eight..."

You started on Monday. Your title is **messaging architect**, which made everyone laugh at your welcome lunch, because QuickCart has no messaging. It has one ASP.NET Core application that, when a customer taps **Buy**, calls the payment provider, then the inventory service, then the email provider, one after the other, and waits for every answer before telling the customer anything.

At 12:09, the email provider starts answering in thirty seconds instead of three hundred milliseconds.

At 12:14, checkout stops working completely.

Nobody's card has been declined. No stock has run out. The site is down because **a confirmation email is slow**, an email the customer would have been perfectly happy to receive ten minutes later.

Here's what one tap of **Buy** looked like that lunchtime:

```mermaid
sequenceDiagram
  participant C as Customer
  participant A as Checkout app
  participant P as PayGate
  participant I as Inventory service
  participant E as Email provider
  C->>A: tap Buy
  A->>P: charge the card
  P-->>A: OK
  A->>I: reserve stock
  I-->>A: OK
  A->>E: send the confirmation email
  Note over E: from 12:09, about thirty seconds instead of three hundred milliseconds
  E-->>A: OK, eventually
  A-->>C: order confirmed, only now
  Note over C,E: Every request waits on the slowest answer. At 12:14 checkout stops.
```

Naina looks at you. "Okay. This is your job now, isn't it?"

"It is," you say. "And the first thing I'm going to do is make sure an email can never take down checkout again."

"How?"

"We stop *calling* things that don't need to answer us. We start *telling* them."

Over the next four years, that one idea, *tell, don't wait*, will grow into a platform with two brokers, forty consumer services, a dead-letter queue triage rota and a Black Friday war room. You'll learn every lesson in this section the way real teams learn them: at the worst possible moment.

## The premise

Most messaging tutorials start with the products: "Here is Kafka. Here is RabbitMQ. Here is a feature table." That's backwards, for one simple reason:

> **Aha!** You can't meaningfully compare three things you don't yet understand. A feature table read too early just confirms whatever you already believed.

So this section is **problem first, always**. Nobody introduces a dead-letter queue until a poison message has pinned a CPU at 100%. Nobody explains the outbox pattern until 3,200 orders have quietly failed to ship. By the time you meet each idea, you'll already know why it exists.

Three promises run through every page:

1. **Plain English before jargon.** Every term is explained the first time it appears, usually with an everyday analogy.
2. **The algorithm before the code.** Each implementation gives you the steps in words first. The algorithm is the part that transfers between languages and brokers; the C# is just one way to type it.
3. **Honest trade-offs.** No broker wins everything. Each chapter shows what you *give up* with each choice, not just what you gain.

## Meet the cast

| Character | Role | What they care about |
|---|---|---|
| **Naina Oberoi** | Co-founder and CTO | Keeping the site up and the company alive. Asks "what does it cost?" and "what happens at 3 a.m.?" |
| **Tarun Bhatia** | Engineer #1, .NET; later leads Checkout | Shipping features. Wrote the first checkout. Learns messaging the hard way, alongside you. |
| **Pallavi Shah** | Payments lead | Never charging a customer twice. Has strong opinions about the word "retry". |
| **Meghna Joshi** | Data and streaming engineer, joins in Chapter 5 | Analytics, recommendations and the event history everyone suddenly wants to replay. |
| **Chetan Mehta** | SRE lead, joins in Chapter 8 | Alerts, runbooks and sleeping through the night. Hates dashboards nobody looks at. |
| **Jayant Verma** | NorthStar's last platform engineer, joins in Chapter 6 | The RabbitMQ estate he inherited and knows better than anyone. |
| **Hema Wadhwa** | CFO | Why there are three broker bills, three skill sets and three pagers (Chapter 7). |
| **Vinod Lal** | Board member | Asks the awkward "why not just one broker?" question in Chapter 7. |
| **You** | QuickCart's messaging architect | Every decision about how services talk to each other, and owning the consequences. |

A few recurring names:

- **Ishita** is a loyal customer. Her order **QC-20417** turns up in several incidents, sometimes in ways she'd rather it hadn't.
- **Manoj** and **Harish** are customers too: Manoj's cancelled order ships anyway in Chapter 2, and Harish pays for a laptop that's out of stock in Chapter 8.
- **PayGate** is QuickCart's payment provider (made up). Its timeouts are behind more than one bad night.
- **NorthStar Logistics** is a warehouse company (made up). QuickCart buys it in Chapter 6, and inherits its RabbitMQ estate along with its warehouses.

## The growth timeline and crisis map

QuickCart sells electronics and home goods. It starts in one city, then expands into the EU, the US and APAC. Each stage brings more traffic, and each one breaks something new.

| Stage | Volume | Brokers in use | The crisis | Chapter |
|---|---|---|---|---|
| Launch year | \~20,000 orders a day | None, just HTTP calls | A slow email provider takes checkout down at lunchtime | [Ch 1](#messaging-why) |
| Year 2 | \~200,000 orders a day | First Service Bus queue | 1,100 orders lost; Ishita charged twice for QC-20417; a cancellation processed before the order | [Ch 2](#messaging-delivery) |
| Year 2 | Same | Service Bus | Dual write: 3,200 orders saved but never shipped, plus a "ghost shipment" | [Ch 3](#messaging-outbox) |
| Year 2–3 | Thousands of messages a second at peak | Service Bus Premium | A lock-expiry storm processes invoices 3–4 times; a filter rule that lets everything through; sessions capping concurrency | [Ch 4](#messaging-service-bus) |
| Year 3 | Clickstream firehose arrives | + a replayable log (Kafka / Event Hubs) | A corrupted recommendations model needs 7 days of events that the queue already deleted | [Ch 5](#messaging-kafka) |
| Year 3 | + NorthStar warehouses | + RabbitMQ (inherited) | One consumer hoards the queue while 19 starve; then every publisher is blocked | [Ch 6](#messaging-rabbitmq) |
| Year 3 | Planning for 100,000 events a second | Three brokers | The board asks: "Why do we run three brokers?" | [Ch 7](#messaging-choosing) |
| Black Friday, year 3 | Peak \~100,000 events a second, \~12× a normal Tuesday | All three | A poison message pins CPU at 100%; a wedged partition; a checkout half-done (payment taken, stock not reserved) | [Ch 8](#messaging-failures) |
| Year 4 | 40 consumer services | + Dapr and KEDA | Manual scaling is too slow; the CloudEvents envelope surprise | [Ch 9](#messaging-dapr-keda) |
| Year 4 | Same | Moving NorthStar off RabbitMQ | A renamed field breaks 14 consumers at 2 a.m.; the bridge-and-shadow migration | [Ch 10](#messaging-schemas) |
| Black Friday, year 4 | Peak again | Two brokers, deliberately | The war room: climbing lag, a DLQ that filled silently for three weeks, a geo failover that lost in-flight messages, a disk filling up | [Ch 11](#messaging-operations) |

> **Watch out!** The volumes and timings in this story are illustrative. They're realistic for a retailer of this size, but your numbers will differ. Measure your own.

## How the architecture evolves

Here's the journey in one picture. Each step is forced by a crisis, never by a blog post.

```mermaid
flowchart TB
  S1["Stage 1 · Launch<br/>One app calls Payments, Inventory<br/>and email over HTTP, and waits"]
  S2["Stage 2 · The first queue<br/>Email and analytics move onto<br/>a Service Bus queue"]
  S3["Stage 3 · Topics and the outbox<br/>OrderPlaced fans out through topics<br/>an outbox guarantees every publish"]
  S4["Stage 4 · The firehose<br/>A replayable log for clickstream<br/>and inventory facts"]
  S5["Stage 5 · The acquisition<br/>NorthStar's RabbitMQ<br/>routes warehouse work"]
  S6["Stage 6 · The platform<br/>Log for facts, queue for commands<br/>Dapr and KEDA scale 40 consumers"]
  S1 -->|"lunch outage"| S2
  S2 -->|"lost and doubled orders"| S3
  S3 -->|"we need to replay last week"| S4
  S4 -->|"we bought a company"| S5
  S5 -->|"three brokers, one team"| S6
```

Notice what *doesn't* happen. QuickCart never decides to "adopt event-driven architecture" in a meeting. It adds exactly one thing at a time, each to cure a specific pain. That's the healthiest way to grow a messaging platform, and the main habit this section wants to build in you.

## The destination: Black Friday at 100,000 events a second

By the end of the story, QuickCart's messaging backbone looks like this. Don't worry if half the boxes mean nothing yet; each chapter adds one piece.

```mermaid
flowchart TB
  subgraph EDGE["Edge"]
    WEB["Web and mobile apps"]
    GW["Front Door and API Management"]
  end
  subgraph CORE["Services on Azure Container Apps"]
    CK["Checkout and Orders<br/>Azure SQL plus outbox table"]
    PAY["Payments"]
    INV["Inventory"]
    SHIP["Shipping and NorthStar warehouses"]
    NOT["Notifications"]
    AN["Analytics and recommendations"]
  end
  subgraph BACKBONE["Messaging backbone"]
    SB["Service Bus Premium<br/>commands and business workflows"]
    LOG["Replayable log<br/>Event Hubs or Kafka<br/>facts, clickstream, replay"]
  end
  SCALE["KEDA and Dapr<br/>scale consumers from zero"]
  WEB --> GW --> CK
  CK -->|"outbox relay"| SB
  CK -->|"facts"| LOG
  SB --> PAY
  SB --> INV
  SB --> SHIP
  SB --> NOT
  LOG --> AN
  SCALE -.->|"watches queue depth and lag"| SB
  SCALE -.->|"watches queue depth and lag"| LOG
```

Two brokers, each doing what it's best at:

- **Service Bus** carries **commands and business workflows**: "charge this card", "reserve this stock", "ship this parcel". Each message is a job that must be done once, retried if it fails, and dead-lettered if it can't be done.
- **A replayable log** carries **facts**: "an order was placed", "a product was viewed", "stock changed". Many teams read the same facts independently, and anyone can rewind and replay last week.

The boundary rule QuickCart writes on the wall, and you'll meet again in Chapter 7:

> **Aha!** Past-tense facts go to the log. Imperative commands go to the queue.

And NorthStar's RabbitMQ? It earns its place for a while as a brilliant router, then retires gracefully in Chapter 10 through a bridge, with no big-bang cut-over.

## The three brokers in one sentence each

| Broker | In one sentence |
|---|---|
| **Apache Kafka** (and **Azure Event Hubs**, which speaks the Kafka protocol) | A log you can rewind. Nothing is deleted when it's read, so many teams read the same event independently and you can replay last Tuesday. |
| **Azure Service Bus** | A managed queue with enterprise manners. A message is a job: locked while you work, deleted when done, parked in a dead-letter queue when it won't go through. |
| **RabbitMQ** | A smart router. Publishers hand messages to an exchange, which decides where copies go, so you can rewire consumers without touching publishers. |

And at a glance (the numbers are indicative, from load tests on typical setups; always measure your own):

| | Kafka / Event Hubs | Azure Service Bus | RabbitMQ |
|---|---|---|---|
| **Shape** | Log | Queue + topics | Router + queues |
| **After a message is read** | It stays; the reader moves a bookmark | Locked, then deleted on success | Locked, then deleted on ack (stream queues excepted) |
| **Throughput** | Very high: hundreds of thousands to millions a second | Moderate; scales with Premium messaging units | High: tens of thousands a second |
| **Replay** | Excellent | None | Stream queues only |
| **Ordering** | Per key, almost free | Per session, costs concurrency | Per queue, costs parallelism |
| **Routing and filtering** | None in the broker | SQL and correlation filters on subscriptions | The best: four exchange types |
| **Dead-letter queue** | You build it | Built in | Dead-letter exchange plus `x-death` |
| **Scheduling and per-message TTL** | No | Yes | TTL yes; scheduling via plugin |
| **Operations burden** | High if self-hosted; low on Event Hubs | Lowest: fully managed | Medium |
| **Best for** | Streams, CDC, analytics, event sourcing | Business workflows on Azure | Task queues, routing, low-latency work |

Here are two rows of that table, throughput and operations burden, plotted against each other. The placements are judgement calls, not benchmarks:

```mermaid
quadrantChart
  title Throughput against operations burden
  x-axis Lower throughput --> Higher throughput
  y-axis Light operations --> Heavy operations
  quadrant-1 Raw speed you run yourself
  quadrant-2 Slow and heavy
  quadrant-3 Managed and moderate
  quadrant-4 Managed scale
  Kafka self hosted: [0.84, 0.85]
  Event Hubs: [0.8, 0.15]
  Service Bus: [0.3, 0.08]
  RabbitMQ: [0.6, 0.5]
```

Four truths hold for all three, and they're the spine of this whole section:

1. **At-least-once is the real contract.** Exactly-once only exists inside Kafka, Kafka-to-Kafka. What you build is *effectively once*: at-least-once delivery plus an idempotency key. Duplicates are normal operation, not a fault ([Chapter 2](#messaging-delivery)).
2. **Dual writes don't work.** "Save the order, then publish" can half-fail. Use the **outbox pattern** ([Chapter 3](#messaging-outbox)).
3. **A dead-letter queue needs an owner and an alert at depth > 0.** A DLQ nobody reads is a slow-motion data-loss machine ([Chapter 8](#messaging-failures)).
4. **Ordering always costs parallelism.** Decide the *smallest* unit that needs it: usually one order or one customer, almost never "everything" ([Chapter 2](#messaging-delivery)).

## The five questions

When someone asks "which broker should we use?", resist the feature table. Ask these five questions, in order. For most systems, the first three settle it.

**Question zero: do you need a broker at all?** A synchronous call, a database table polled by a worker, or a scheduled batch job beats a broker you'd have to operate. [Chapter 1](#messaging-why) shows exactly when.

1. **Do several teams need the same message, at different times, with the ability to re-read history?** Yes → question 2. No → question 4.
2. **Is your sustained peak above roughly 50,000 messages a second?** Yes → **Kafka** (or Event Hubs). No, but replay still matters → question 3.
3. **Are you all-in on Azure and want zero brokers to operate?** Yes → **Service Bus**, plus **Event Hubs** if you need replay. No → **Kafka**.
4. **Do you need per-message scheduling, per-message TTL, priority, or routing rules that change without a redeploy?** Yes → **Service Bus** on Azure (scheduling, TTL, sessions), **RabbitMQ** off Azure. No → question 5.
5. **Is a small operations team a hard constraint?** Yes, on Azure → **Service Bus**. Yes, not on Azure → **RabbitMQ**. No → **RabbitMQ**.

The same questions as a decision tree:

```mermaid
flowchart TB
  Z{"Question zero<br/>do you need a broker at all?"}
  NB["Synchronous call, polled table<br/>or scheduled batch job"]
  Q1{"1 · Several teams, same message,<br/>different times, with history?"}
  Q2{"2 · Sustained peak above<br/>about 50,000 a second?"}
  Q3{"3 · All-in on Azure and want<br/>zero brokers to operate?"}
  Q4{"4 · Per-message scheduling, TTL,<br/>priority or routing without redeploys?"}
  Q5{"5 · Small operations team<br/>a hard constraint?"}
  KEH["Kafka or Event Hubs"]
  SBR["Service Bus<br/>plus Event Hubs if you need replay"]
  KAF["Kafka"]
  SBO["Service Bus"]
  RMQ["RabbitMQ"]
  Z -->|"no"| NB
  Z -->|"yes"| Q1
  Q1 -->|"yes"| Q2
  Q1 -->|"no"| Q4
  Q2 -->|"yes"| KEH
  Q2 -->|"no, but replay still matters"| Q3
  Q3 -->|"yes"| SBR
  Q3 -->|"no"| KAF
  Q4 -->|"yes, on Azure"| SBO
  Q4 -->|"yes, not on Azure"| RMQ
  Q4 -->|"no"| Q5
  Q5 -->|"yes, on Azure"| SBO
  Q5 -->|"yes, not on Azure"| RMQ
  Q5 -->|"no"| RMQ
```

**The tie-breaker**, when two options both fit: pick the one your team can debug at 3 a.m. Operational familiarity beats a 15% benchmark advantage every time.

> **Mini-challenge:** Run the five questions for a system you work on today. Write down the answer *and* the thing you'd give up. If you can't name what you'd give up, you haven't finished choosing. [Chapter 7](#messaging-choosing) shows how.

## The master table of contents

| Page | The crisis | What you'll own afterwards |
|---|---|---|
| [The QuickCart story](#messaging-story) | (this page) | The map, the cast, the five questions and a lab kit |
| [Ch 1 · Why messaging](#messaging-why) | An email provider takes checkout down | Why synchronous chains cascade; queues vs topics vs streams; when *not* to use a broker |
| [Ch 2 · Delivery, ordering and idempotency](#messaging-delivery) | Lost orders, a double charge, a cancel before an order | At-most-once vs at-least-once, the exactly-once myth, partition keys, idempotency keys, correlation IDs |
| [Ch 3 · The dual-write trap and the outbox](#messaging-outbox) | 3,200 orders never shipped | Why 2PC fails, the transactional outbox, the inbox, change data capture |
| [Ch 4 · Azure Service Bus](#messaging-service-bus) | A lock-expiry storm and a leaky filter | Queues, topics, filters, PeekLock, lock renewal, sessions, scheduling, TTL, geo-recovery |
| [Ch 5 · Kafka and Event Hubs](#messaging-kafka) | Seven days of history, already deleted | Logs, partitions, consumer groups, offsets, rebalancing, retention and replay |
| [Ch 6 · RabbitMQ](#messaging-rabbitmq) | Starved consumers and blocked publishers | Exchanges, bindings, quorum queues, prefetch, TTL retry loops |
| [Ch 7 · Choosing a broker](#messaging-choosing) | "Why do we run three brokers?" | Choosing by workload, one problem three ways, hybrids, honest cost |
| [Ch 8 · Poison messages, DLQs and sagas](#messaging-failures) | 100% CPU and a half-finished checkout | Backoff, circuit breakers, DLQ triage and replay, choreography vs orchestration |
| [Ch 9 · Dapr, KEDA and cloud-native consumers](#messaging-dapr-keda) | Black Friday scaling by hand | Broker abstraction and what it costs; scaling consumers from zero on Container Apps and AKS |
| [Ch 10 · Schemas, testing and migration](#messaging-schemas) | A renamed field breaks 14 consumers | Schema evolution, contract testing, moving between brokers safely |
| [Ch 11 · Operations and 3 AM war stories](#messaging-operations) | The Black Friday war room | Consumer lag, DLQ alerts, runbooks, geo-recovery and thirty incident patterns |
| [Interview · Foundational](#messaging-interview-foundational) | | 18 fundamentals questions with follow-ups |
| [Interview · Intermediate and production](#messaging-interview-production) | | 22 production questions with follow-ups |
| [Interview · Principal and system design](#messaging-interview-principal) | | 18 principal questions and full design scenarios |

## How every chapter works

Every chapter from 1 to 11 follows the same loop. Once you know it, you can find anything quickly.

1. **The production crisis.** A real incident at QuickCart, with timestamps, numbers and the people involved. This is the "why should I care?" part.
2. **The core concept in plain English.** The mechanics, explained with everyday analogies *before* any vendor names or code.
3. **How Service Bus, Kafka and RabbitMQ handle it.** The same problem through three lenses: why, when, pros, cons and trade-offs, usually in a comparison table. Event Hubs, Event Grid and Storage Queues join in when they're relevant.
4. **The Azure and C# implementation.** The algorithm in plain English first, then clean C#, Azure configuration (Bicep or `az` CLI) and a checklist of **production guardrails**.

Then four extras:

- **Hands-on lab:** a short exercise you can run on a laptop, with what to watch for. This is the part that actually teaches you. Reading about prefetch doesn't teach prefetch; watching one consumer starve nineteen others does.
- **Production war stories:** two or three more short incidents and their lessons.
- **Interview corner:** quick questions with short answers, linking to the full [interview bank](#messaging-interview-foundational).
- **Key takeaways and sources.**

Look out for these callouts:

> **Aha!** The moment an idea clicks.

> **Watch out!** A trap that has caught real teams.

> **Production war story:** A short incident worth remembering.

> **Try this yourself:** Something to run, not just read.

## Choose your reading path

| You are | Read | Time |
|---|---|---|
| **New to messaging** | This page → Ch 1 → Ch 2 → Ch 3, then **one** broker chapter deeply, then the rest in order | About 2 weeks of evenings |
| **Learning properly** | Ch 1–3, then pick **one** broker (Ch 4, 5 or 6) and do its lab. Only then read Ch 7 to compare | 3–4 evenings for the core |
| **Picking a broker this week** | The five questions above → [Ch 7](#messaging-choosing) → the broker chapter you're leaning towards | 2 hours |
| **On call tomorrow** | [Ch 11](#messaging-operations) → [Ch 8](#messaging-failures) → your broker's chapter, war stories first | 3 hours |
| **Interview in 2 weeks** | Week 1: Ch 1–3 and Ch 7, plus the [foundational](#messaging-interview-foundational) bank. Week 2: your broker, Ch 8 and Ch 11, then the [production](#messaging-interview-production) and [principal](#messaging-interview-principal) banks out loud | 2 weeks |
| **Building on Azure right now** | Ch 1 → Ch 2 → Ch 3 → [Ch 4](#messaging-service-bus) → Ch 8 → [Ch 9](#messaging-dapr-keda) | 4–5 evenings |

> **Watch out!** Don't start with the comparison. The instinct is to open Chapter 7 first and pick a winner. It doesn't work: you can't weigh three things you don't yet understand. **Learn one broker properly first, then compare.** Everything lands differently after that.

Which broker to learn first?

| Pick | If |
|---|---|
| **RabbitMQ** | You want to learn fastest. One Docker command, a management UI you can click, immediate feedback. The best broker *for learning*, even if you end up using another. |
| **Azure Service Bus** | Your company is on Azure and this is what you'll use. |
| **Kafka** | Your job needs it, or streams and replay are your actual problem. |

## Your hands-on lab kit

You don't need a big budget. Everything below runs on a laptop with Docker, plus one small Azure resource if you want the real Service Bus.

### RabbitMQ (the fastest way to learn)

```bash
docker run -d --name rabbit -p 5672:5672 -p 15672:15672 rabbitmq:4-management
# Management UI: http://localhost:15672   (user guest / password guest, local only)
```

Five experiments that take twenty minutes and teach more than an hour of reading:

1. Publish a message by hand in the management UI. Watch it sit in the queue.
2. Write a consumer that acknowledges. Watch the queue drain.
3. **Kill the consumer mid-message.** Watch the message come back. That's *at-least-once*, live ([Chapter 2](#messaging-delivery)).
4. Set prefetch to unlimited and start three consumers. Watch one take everything while two sit idle ([Chapter 6](#messaging-rabbitmq)).
5. Reject a message that always fails *with requeue on*. Watch the CPU climb, then kill it quickly ([Chapter 8](#messaging-failures)).

### Kafka (single node, no ZooKeeper)

Modern Kafka runs in **KRaft mode**, with its own built-in metadata controller, so there's no ZooKeeper to install. (ZooKeeper support was removed entirely in Kafka 4.0.) The official image starts a single-node KRaft broker with sensible defaults:

```bash
docker run -d --name kafka -p 9092:9092 apache/kafka:latest
# Pin a specific version tag rather than "latest" once you're past the first experiment.

# Create a topic with 4 partitions, then produce and consume from inside the container
docker exec -it kafka /opt/kafka/bin/kafka-topics.sh --bootstrap-server localhost:9092 \
  --create --topic order-events --partitions 4 --replication-factor 1
docker exec -it kafka /opt/kafka/bin/kafka-console-producer.sh --bootstrap-server localhost:9092 \
  --topic order-events --property parse.key=true --property key.separator=:
docker exec -it kafka /opt/kafka/bin/kafka-console-consumer.sh --bootstrap-server localhost:9092 \
  --topic order-events --from-beginning --group lab --property print.key=true
```

Then try the experiment that makes Kafka click: stop the consumer, produce more, start a *second* consumer group, and notice it reads everything from the beginning while the first group carries on from its bookmark ([Chapter 5](#messaging-kafka)).

### Azure Service Bus, two ways

**Option 1: the local emulator.** Microsoft publishes a **Service Bus emulator** for local development. It runs in Docker alongside a small SQL container and reads a JSON file that declares your queues and topics. It's great for unit and integration tests, but it doesn't behave exactly like the cloud service, so check its current status and limitations on Microsoft Learn before you rely on it. Its connection string uses a development flag along these lines:

```text
Endpoint=sb://localhost;SharedAccessKeyName=RootManageSharedAccessKey;SharedAccessKey=SAS_KEY_VALUE;UseDevelopmentEmulator=true;
```

**Option 2: a real dev namespace, keyless.** A Standard-tier namespace is cheap enough for learning, and you can switch off shared keys entirely, so you sign in with your own Microsoft Entra identity, exactly as production will.

```bash
# Shape only: check flag names against your az CLI version.
RG=rg-quickcart-dev
NS=sb-quickcart-dev-$RANDOM          # namespace names must be globally unique
az group create -n $RG -l westeurope

az servicebus namespace create -g $RG -n $NS --sku Standard --disable-local-auth true
az servicebus queue create -g $RG --namespace-name $NS -n order-placed \
  --max-delivery-count 10 --enable-dead-lettering-on-message-expiration true

# Give yourself data-plane rights, using your Entra identity rather than a key
ME=$(az ad signed-in-user show --query id -o tsv)
SCOPE=$(az servicebus namespace show -g $RG -n $NS --query id -o tsv)
az role assignment create --assignee $ME --role "Azure Service Bus Data Owner" --scope $SCOPE

# When you're done for the day
az group delete -n $RG --yes --no-wait
```

In code, you then connect with the namespace name and `DefaultAzureCredential`. There's no connection string or secret anywhere; [Chapter 1](#messaging-why) shows the full setup.

> **Watch out!** Role assignments can take a few minutes to take effect. If your first send fails with "Unauthorized", get a coffee and try again before you start debugging.

### The .NET packages used throughout

```bash
dotnet add package Azure.Messaging.ServiceBus
dotnet add package Azure.Identity
dotnet add package Microsoft.Extensions.Azure
dotnet add package Confluent.Kafka          # Kafka and the Event Hubs Kafka endpoint
dotnet add package RabbitMQ.Client          # v7 or later: the async API
dotnet add package Dapr.Client              # Chapter 9
```

All code in this section targets modern .NET (8 or later) and is marked **shape only**: check names against the package version you install.

## Vocabulary: the words you'll own

You need about thirty words. Here are the honest definitions, not the marketing ones, with the chapter that teaches each one properly.

| Term | What it really means | Chapter |
|---|---|---|
| **Producer** | Code that puts a message into a broker | [1](#messaging-why) |
| **Consumer** | Code that takes a message out and does something with it | [1](#messaging-why) |
| **Broker** | A server that accepts messages, holds them safely, and delivers them to consumers | [1](#messaging-why) |
| **Queue** | A list of work consumed by competing workers. Each message goes to *one* worker | [1](#messaging-why) |
| **Topic** | A named place to publish to. In Service Bus it's a fan-out point with subscriptions; in Kafka it's a partitioned log. Same word, different things | [1](#messaging-why) |
| **Event stream (log)** | An append-only record that consumers read without deleting, and can rewind | [1](#messaging-why), [5](#messaging-kafka) |
| **Command / event** | A command asks for something to happen ("ChargeCard"); an event says something already happened ("OrderPlaced") | [1](#messaging-why) |
| **Ack / settle** | The consumer telling the broker "I'm done with this one". Until then, the broker assumes you might fail | [2](#messaging-delivery) |
| **At-least-once** | Never lose a message, but sometimes deliver it twice. The real-world default | [2](#messaging-delivery) |
| **Exactly-once** | Real only inside Kafka. End to end, you build *effectively once* instead | [2](#messaging-delivery) |
| **Idempotency** | Doing something twice has the same effect as doing it once | [2](#messaging-delivery) |
| **Idempotency key** | A stable ID that lets a consumer spot "I've already done this one" | [2](#messaging-delivery) |
| **Correlation ID** | An ID that ties together every message and log line belonging to one business action | [2](#messaging-delivery) |
| **Dual write** | Writing to a database *and* a broker as two separate steps, which can half-fail | [3](#messaging-outbox) |
| **Outbox** | A table written in the same transaction as your business data, then published by a separate relay | [3](#messaging-outbox) |
| **CDC** | Change data capture: turning database changes into a stream of events | [3](#messaging-outbox) |
| **Subscription** | Service Bus's durable, filtered copy of a topic | [4](#messaging-service-bus) |
| **PeekLock** | Service Bus's "lock it while I work, delete it when I'm done" receive mode | [4](#messaging-service-bus) |
| **Session** | A Service Bus group of messages (for example, one order) delivered in order to one consumer at a time | [4](#messaging-service-bus) |
| **Partition** | One ordered slice of a Kafka topic: the unit of both parallelism and ordering | [5](#messaging-kafka) |
| **Offset** | A bookmark: "this consumer group has read up to here" | [5](#messaging-kafka) |
| **Consumer group** | A named team of consumers that splits a topic's partitions between them | [5](#messaging-kafka) |
| **Consumer lag** | How far behind a reader is. The most useful health number in a streaming system | [5](#messaging-kafka), [11](#messaging-operations) |
| **Rebalance** | Kafka reshuffling partitions between consumers when one joins, leaves or looks dead | [5](#messaging-kafka) |
| **Exchange** | RabbitMQ's router. Stores nothing; decides which queues get a copy | [6](#messaging-rabbitmq) |
| **Binding / routing key** | The rule connecting an exchange to a queue, and the label it matches on | [6](#messaging-rabbitmq) |
| **Prefetch** | How many unacknowledged messages a consumer may hold at once. Mis-set, it causes outages in both directions | [6](#messaging-rabbitmq) |
| **Backpressure** | The system telling producers to slow down, by blocking or rejecting | [6](#messaging-rabbitmq), [11](#messaging-operations) |
| **TTL** | Time to live: discard (or dead-letter) a message nobody handled in time | [4](#messaging-service-bus), [6](#messaging-rabbitmq) |
| **Poison message** | A message that fails every time, no matter how often you retry it | [8](#messaging-failures) |
| **DLQ** | Dead-letter queue: where messages wait for a human after failing too many times | [8](#messaging-failures) |
| **Saga** | A multi-step business process across services, with compensating steps to undo partial work | [8](#messaging-failures) |
| **Dapr** | A sidecar that gives your code one pub/sub API over many brokers | [9](#messaging-dapr-keda) |
| **KEDA** | Kubernetes event-driven autoscaling: scales consumers on queue depth or lag, including to zero | [9](#messaging-dapr-keda) |
| **CloudEvents** | A standard envelope format for events, which Dapr wraps around your messages by default | [9](#messaging-dapr-keda) |
| **Schema evolution** | Changing a message's shape without breaking the consumers that read it | [10](#messaging-schemas) |

## A promise before you begin

Messaging has a reputation for being hard. It isn't, really. It's a handful of simple ideas: *ack before or after*, *a key gives you order*, *write the outbox in the same transaction*. They interact in ways that only show up under real load, at real scale, at the worst possible moment.

That's why this section is a story. You'll watch each idea fail before you see it work, and that's what makes it stick. By the end, you'll be able to:

- design a consumer that survives duplicates, poison messages and a schema change,
- choose between Service Bus, Kafka, Event Hubs and RabbitMQ, and defend what you gave up,
- run a messaging platform on Azure without lying about it on your on-call rotation, and
- answer the questions that separate a mid-level engineer from a principal in an interview.

Ready? It's 12:14 on a Wednesday, and checkout is down. Let's go to [Chapter 1](#messaging-why).

## Sources

- Microsoft Learn: [Azure Service Bus messaging overview](https://learn.microsoft.com/azure/service-bus-messaging/service-bus-messaging-overview)
- Microsoft Learn: [Azure Event Hubs for Apache Kafka](https://learn.microsoft.com/azure/event-hubs/azure-event-hubs-apache-kafka-overview)
- Microsoft Learn: [Choose between Azure messaging services](https://learn.microsoft.com/azure/service-bus-messaging/compare-messaging-services)
- Microsoft Learn: [Test locally with the Azure Service Bus emulator](https://learn.microsoft.com/azure/service-bus-messaging/overview-emulator)
- Apache Kafka documentation: [KRaft mode and the quick start](https://kafka.apache.org/documentation/)
- RabbitMQ documentation: [Quorum queues](https://www.rabbitmq.com/docs/quorum-queues) and [Consumer prefetch](https://www.rabbitmq.com/docs/consumer-prefetch)
- Dapr documentation: [Publish and subscribe overview](https://docs.dapr.io/developing-applications/building-blocks/pubsub/pubsub-overview/)
- KEDA documentation: [Scalers](https://keda.sh/docs/latest/scalers/)
- Gregor Hohpe and Bobby Woolf, *Enterprise Integration Patterns*
- Martin Kleppmann, *Designing Data-Intensive Applications*
