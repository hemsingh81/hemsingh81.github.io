---
title: The QuickCart story
track: Messaging
date: 2026-12-01
summary: The premise, the cast, the crises and the map of a story-driven masterclass on messaging with Azure Service Bus, Kafka, Event Hubs, RabbitMQ and Dapr, plus a hands-on lab kit.
---

Your new job title makes everybody laugh at lunch: *messaging architect*, in a company that has no messaging. Two days later, somebody turns around and looks at you. After this page, you know the five questions that help you choose a broker, and you know which chapter solves which problem.

## Learning objectives

After reading this page, you'll be able to:

- Explain why a slow email service can stop checkout
- Use the five questions to start choosing a broker
- Find the chapter that solves each problem
- Choose a reading path and set up a lab on your laptop

## In short

This section teaches messaging systems (software that passes messages between programs). It covers:

- queues, topics and event streams;
- delivery guarantees and the outbox;
- poison messages and sagas;
- the daily operations work that keeps it all running.

It uses **one story**. You join **QuickCart**, an online shop, as its messaging architect. At first it is a tiny shop that calls everything over HTTP. You stay until it handles **100,000 events a second on Black Friday**.

Every chapter:

- starts with a real production problem;
- explains the idea in plain English;
- shows how **Azure Service Bus**, **Apache Kafka** (and **Azure Event Hubs**) and **RabbitMQ** each handle it;
- ends with working C# and Azure configuration.

> **Related tracks:** [Observability and SRE: The PulsePay story and cross-link map](#sre-story); [Azure Services Field Guide: Ch 5 · Messaging, events, APIs and workflows](#azs-integration).

## Words you need

| Word | Simple meaning |
|---|---|
| Message | A small packet of data one program sends to another |
| Broker | A server that receives messages, keeps them safe and passes them on |
| Producer | The program that sends a message |
| Consumer | The program that receives a message and acts on it |
| Queue | A waiting list of jobs. One worker takes each job |
| Topic | A named place you send to, so several readers can get a copy |
| Event stream (log) | A record you only add to. Readers can read it again |
| Synchronous | The caller waits for the answer before going on |
| Outbox | A database table that holds messages until they are sent |
| Dead-letter queue (DLQ) | A separate queue for messages that keep failing |
| Poison message | A message that fails every time |
| Idempotent | Safe to repeat. Doing it twice gives the same result as once |
| Saga | One business task done in several steps, with undo steps |

## Launch week

Read this part like a story. Chapter 1 comes back to every number.

> [!TIP]
> Don't try to learn every term now. Each chapter explains its own.

It is 11:52 on a Wednesday morning. QuickCart's whole engineering team is three people around one desk.

Meera is co-founder and CTO. Her mug says *Ship it*. Her laptop shows a chart that has just shot straight up. A tech blogger has shared a link to QuickCart's deal on noise-cancelling headphones. Orders are arriving faster than ever in the company's eleven-month life.

"Forty orders a minute," says Amit. He is engineer number one and wrote most of the checkout code. "That's a record."

"Is it holding up?" Meera asks.

Amit refreshes. "So far, yes. Just over a second."

You started on Monday. Your title is **messaging architect**, and the joke from your welcome lunch is still on the whiteboard: *Messages sent so far: 0*.

It has one ASP.NET Core application. When a customer taps **Buy**, it does these calls one after the other:

1. the payment provider;
2. the inventory (stock) service;
3. the email provider.

It waits for every answer before it tells the customer anything.

At 12:09, the email provider starts answering in thirty seconds instead of three hundred milliseconds.

At 12:14, checkout stops working completely.

No card has been declined. No stock has run out. The site is down because **a confirmation email is slow**. The customer would be happy to get that email ten minutes later.

This is what one tap of **Buy** looked like that lunchtime:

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

Meera looks at you. "Okay. This is your job now, isn't it?"

"It is," you say. "First, I will make sure an email can never stop checkout again."

"How?"

"We stop *calling* things that don't need to answer us. We start *telling* them."

Over the next four years, that one idea, *tell, don't wait*, grows into a large platform:

- two brokers;
- forty consumer services;
- a rota of people who check the dead-letter queue;
- a Black Friday emergency room for the team.

You will learn every lesson the way real teams learn it: at the worst possible time.

## The premise

Most messaging courses start with the products: "Here is Kafka. Here is RabbitMQ. Here is a feature table." That is the wrong order.

"Can't you just draw us a table?" asks Meera. "Three products, ticks and crosses?"

"I can," you say. "Which one would get the most ticks from you?"

She thinks. "The one with the name that I already know."

> **Aha!** You cannot really compare three things you do not understand yet. If you read a feature table too early, you just see what you already believed.

So this section always starts with the **problem**.

- You meet the dead-letter queue only after a poison message has kept a CPU at 100%.
- You meet the outbox pattern only after 3,200 orders have failed to ship without anyone noticing.

When you meet each idea, you already know why it exists.

Every page makes three promises:

1. **Plain English before special words.** Each term is explained the first time it appears, usually with an everyday example.
2. **The steps before the code.** Each solution gives the steps in words first. The steps work in any language and with any broker. C# is just one way to write them.
3. **Honest trade-offs.** No broker is best at everything. Each chapter shows what you *give up* with each choice, not only what you get. For example, Kafka lets you read last week again, but you build the dead-letter queue yourself.

## Meet the cast

Everybody here wants something different from the same message. Read the last column.

| Character | Role | What they care about |
|---|---|---|
| **Meera** | Co-founder and CTO | Keeping the site up and the company alive. Asks "what does it cost?" and "what happens at 3 a.m.?" |
| **Amit** | Engineer #1, .NET; later leads Checkout | Releasing features. Wrote the first checkout. Learns messaging from hard experience, with you. |
| **Anjali** | Payments lead | Never charging a customer twice. Has strong opinions about the word "retry". |
| **Nisha** | Data and streaming engineer, joins in Chapter 5 | Analytics, recommendations and the event history that everyone suddenly wants to read again. |
| **Suresh** | SRE lead (keeps the site running), joins in Chapter 8 | Alerts, runbooks (written fix-it steps) and sleeping all night. Hates dashboards that nobody looks at. |
| **Arjun** | NorthStar's last platform engineer, joins in Chapter 6 | The old RabbitMQ setup he was left with. He knows it better than anyone. |
| **Seema** | CFO | Why there are three broker bills, three skill sets and three pagers (Chapter 7). |
| **Ashok** | Board member | Asks the difficult "why not just one broker?" question in Chapter 7. |
| **You** | QuickCart's messaging architect | Every decision about how services talk to each other. You own the results. |

Some other names come up often:

- **Geeta** is a loyal customer. Her order **QC-20417** appears in several incidents, sometimes in ways she would not like.
- **Raju** and **Sonu** are customers too. In Chapter 2, Raju's cancelled order is sent anyway. In Chapter 8, Sonu pays for a laptop that is out of stock.
- **PayGate** is QuickCart's payment provider (made up). Its timeouts cause more than one bad night.
- **NorthStar Logistics** is a warehouse company (made up). QuickCart buys it in Chapter 6. It gets the warehouses and also their RabbitMQ setup.

## The growth timeline and crisis map

QuickCart sells electronics and home goods. It starts in one city. Then it grows into the EU, the US and APAC. Each stage brings more traffic, and each stage breaks something new. Often, today's repair is part of tomorrow's problem. For example, the queue that ends the lunch outage loses 1,100 orders a year later.

| Stage | Volume | Brokers in use | The crisis | Chapter |
|---|---|---|---|---|
| Launch year | \~20,000 orders a day | None, just HTTP calls | A slow email provider stops checkout at lunchtime | [Ch 1](#messaging-why) |
| Year 2 | \~200,000 orders a day | First Service Bus queue | 1,100 orders lost. Geeta charged twice for QC-20417. A cancellation handled before the order | [Ch 2](#messaging-delivery) |
| Year 2 | Same | Service Bus | Dual write (two separate saves): 3,200 orders saved but never shipped, plus a false "ghost shipment" | [Ch 3](#messaging-outbox) |
| Year 2–3 | Thousands of messages a second at peak | Service Bus Premium | Locks expire and invoices are processed 3–4 times. A filter rule lets everything through. Sessions limit how many run at once | [Ch 4](#messaging-service-bus) |
| Year 3 | A very large stream of click data arrives | + a replayable log (Kafka / Event Hubs) | A damaged recommendations model needs 7 days of events that the queue has already deleted | [Ch 5](#messaging-kafka) |
| Year 3 | + NorthStar warehouses | + RabbitMQ (taken over) | One consumer takes the whole queue while 19 get nothing. Then every sender is blocked | [Ch 6](#messaging-rabbitmq) |
| Year 3 | Planning for 100,000 events a second | Three brokers | The board asks: "Why do we run three brokers?" | [Ch 7](#messaging-choosing) |
| Black Friday, year 3 | Peak \~100,000 events a second, \~12× a normal Tuesday | All three | A poison message keeps CPU at 100%. A partition gets stuck. A checkout is half done (payment taken, stock not reserved) | [Ch 8](#messaging-failures) |
| Year 4 | 40 consumer services | + Dapr and KEDA | Scaling by hand is too slow. The CloudEvents envelope surprise | [Ch 9](#messaging-dapr-keda) |
| Year 4 | Same | Moving NorthStar off RabbitMQ | A renamed field breaks 14 consumers at 2 a.m. The step-by-step move using a bridge and a shadow copy | [Ch 10](#messaging-schemas) |
| Black Friday, year 4 | Peak again | Two brokers, on purpose, and one last RabbitMQ on its way out | The emergency room: rising lag, a DLQ that filled quietly for three weeks, a region failover that lost messages in progress, a disk filling up | [Ch 11](#messaging-operations) |

> **Watch out!** The volumes and timings in this story are illustrative. They are realistic for a shop of this size, but your numbers will be different. Measure your own.

## How the architecture evolves

The system grows one step at a time. Read the words on the arrows first: each one is a crisis, and never a blog post.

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

Notice what *does not* happen. QuickCart never decides in a meeting to "adopt event-driven architecture". It adds one thing at a time, and each thing fixes one real pain. For example, nobody compares three products and then picks RabbitMQ. It arrives with a company that QuickCart buys. This is the healthiest way to grow a messaging platform. It is the main habit this section wants you to learn.

## The destination: Black Friday at 100,000 events a second

At the end of the story, QuickCart's messaging system looks like this. Do not worry if half the boxes mean nothing yet. Each chapter adds one piece.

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

There are two brokers, and each does what it is best at:

- **Service Bus** carries **commands and business workflows**: "charge this card", "reserve this stock", "ship this parcel". Each message is a job. It must be done once. It is tried again if it fails. If it cannot be done, it goes to the dead-letter queue.
- **A replayable log** carries **facts**: "an order was placed", "a product was viewed", "stock changed". Many teams read the same facts on their own. Anyone can go back and read last week again.

QuickCart writes this dividing rule on the wall. You will see it again in Chapter 7:

> **Aha!** Past-tense facts go to the log. Commands (orders to do something) go to the queue.

"Ship Geeta's parcel?" asks Amit, to test it.

"That's a job," you say. "Queue."

"Geeta's parcel was shipped?"

"Already true," says Meera. "Log. Now even I can do it."

And NorthStar's RabbitMQ? For a while it is very useful, because it routes messages well. In Chapter 10 it is retired gently through a bridge (a program that copies messages across). There is no single big switch day.

## The three brokers in one sentence each

One sentence each is enough for today. Chapters 4, 5 and 6 do the rest.

| Broker | In one sentence |
|---|---|
| **Apache Kafka** (and **Azure Event Hubs**, which speaks the Kafka protocol) | A log you can rewind. Reading does not delete anything, so many teams read the same event on their own and you can replay last Tuesday. |
| **Azure Service Bus** | A managed queue with many business features. A message is a job: locked while you work, deleted when done, moved to a dead-letter queue when it keeps failing. |
| **RabbitMQ** | A smart router. Publishers give messages to an exchange. The exchange decides where copies go, so you can change consumers without changing publishers. |

The same facts in one table. The numbers are only a guide, from load tests on typical setups. Always measure your own.

| | Kafka / Event Hubs | Azure Service Bus | RabbitMQ |
|---|---|---|---|
| **Shape** | Log | Queue + topics | Router + queues |
| **After a message is read** | It stays. The reader moves a bookmark | Locked, then deleted on success | Locked, then deleted on ack (confirmation). Stream queues are the exception |
| **Throughput** (messages a second) | Very high: hundreds of thousands to millions a second | Medium. Grows with Premium messaging units | High: tens of thousands a second |
| **Replay** | Excellent | None | Stream queues only |
| **Ordering** | Per key, almost free | Per session, but fewer run at once | Per queue, but less parallel work |
| **Routing and filtering** | None in the broker | SQL and correlation filters on subscriptions | The best: four exchange types |
| **Dead-letter queue** | You build it | Built in | Dead-letter exchange plus `x-death` |
| **Scheduling and per-message TTL** | No | Yes | TTL yes. Scheduling needs a plugin |
| **Operations work** | High if you host it yourself. Low on Event Hubs | Lowest: fully managed | Medium |
| **Best for** | Streams, CDC, analytics, event sourcing | Business workflows on Azure | Task queues, routing, low-delay work |

Amit reads one row and is ready. "Kafka does millions a second. So Kafka wins."

"How many orders do we have?" you ask.

"Twenty thousand. A day."

"Then speed isn't our problem. Look at the row about operations work, and count the people at this desk."

"Three," says Amit.

In the chart, look at the height first. That's the work that stays with your team. The positions are opinions, not test results:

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

Four facts are true for all three. The whole section is built on them:

1. **At-least-once is the real promise.** Exactly-once only exists inside Kafka, from Kafka to Kafka. What you build is *effectively once*: at-least-once delivery plus an idempotency key (an ID that spots repeats). Duplicates are normal, not a fault ([Chapter 2](#messaging-delivery)).
2. **Dual writes do not work.** "Save the order, then publish" can fail halfway. For example, the server restarts between the two steps, and the warehouse never hears of the order. Use the **outbox pattern** ([Chapter 3](#messaging-outbox)).
3. **A dead-letter queue needs an owner and an alert at depth > 0.** If nobody reads a DLQ, you slowly lose data ([Chapter 8](#messaging-failures)).
4. **Ordering always reduces parallel work.** Choose the *smallest* unit that needs order. Usually it is one order or one customer, almost never "everything" ([Chapter 2](#messaging-delivery)).

## The five questions

Someone asks, "Which broker should we use?" Do not start with the feature table. Ask these five questions, in order. For most systems, the first three decide it.

**Question zero: do you need a broker at all?** Sometimes a simpler option is better than a broker you must run:

- a synchronous call (ask and wait);
- a database table that a worker checks again and again;
- a batch job that runs on a schedule.

For example, a sales report that Meera reads every Monday needs a clock, not a broker. [Chapter 1](#messaging-why) shows exactly when each one is enough.

1. **Do several teams need the same message, at different times, and need to read old messages again?** Yes → question 2. No → question 4.
2. **Is your steady peak above about 50,000 messages a second?** Yes → **Kafka** (or Event Hubs). No, but replay still matters → question 3.
3. **Do you use only Azure and want no brokers to run yourself?** Yes → **Service Bus**, plus **Event Hubs** if you need replay. No → **Kafka**.
4. **Do you need per-message scheduling, per-message TTL, priority, or routing rules that change without a new release?** Yes → **Service Bus** on Azure (scheduling, TTL, sessions). Off Azure, use **RabbitMQ**. No → question 5.
5. **Must a small operations team be able to run it?** Yes, on Azure → **Service Bus**. Yes, not on Azure → **RabbitMQ**. No → **RabbitMQ**.

The same questions as a decision tree (a chart you follow from top to bottom):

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

**If two options both fit**, choose the one your team can debug at 3 a.m. A broker your team knows well is better than a 15% speed advantage, every time. For example, a new and faster broker doesn't help if its error message means nothing to the person who was just woken up.

> **Mini-challenge:** Answer the five questions for a system you work on today. Write down the answer *and* what you would give up. If you cannot name what you would give up, you have not finished choosing. [Chapter 7](#messaging-choosing) shows how.

## The master table of contents

Look at the middle column first. If you know one of these bad days from your own work, start there.

| Page | The crisis | What you will know afterwards |
|---|---|---|
| [The QuickCart story](#messaging-story) | (this page) | The map, the cast, the five questions and a lab kit |
| [Ch 1 · Why messaging](#messaging-why) | An email provider stops checkout | Why a chain of waiting calls fails together. Queues vs topics vs streams. When *not* to use a broker |
| [Ch 2 · Delivery, ordering and idempotency](#messaging-delivery) | Lost orders, a double charge, a cancel before an order | At-most-once vs at-least-once, the exactly-once myth, partition keys, idempotency keys, correlation IDs |
| [Ch 3 · The dual-write trap and the outbox](#messaging-outbox) | 3,200 orders never shipped | Why 2PC fails, the transactional outbox, the inbox, change data capture |
| [Ch 4 · Azure Service Bus](#messaging-service-bus) | Many locks expire and a filter lets too much through | Queues, topics, filters, PeekLock, lock renewal, sessions, scheduling, TTL, geo-recovery (recovery in another region) |
| [Ch 5 · Kafka and Event Hubs](#messaging-kafka) | Seven days of history, already deleted | Logs, partitions, consumer groups, offsets, rebalancing, retention (how long data is kept) and replay |
| [Ch 6 · RabbitMQ](#messaging-rabbitmq) | Consumers with no work and blocked publishers | Exchanges, bindings, quorum queues, prefetch, TTL retry loops |
| [Ch 7 · Choosing a broker](#messaging-choosing) | "Why do we run three brokers?" | Choosing by type of work, one problem solved three ways, mixed setups, honest cost |
| [Ch 8 · Poison messages, DLQs and sagas](#messaging-failures) | 100% CPU and a half-finished checkout | Backoff (waiting longer between retries), circuit breakers, checking and replaying the DLQ, choreography vs orchestration |
| [Ch 9 · Dapr, KEDA and cloud-native consumers](#messaging-dapr-keda) | Scaling by hand on Black Friday | One API over many brokers and what it costs. Scaling consumers from zero on Container Apps and AKS |
| [Ch 10 · Schemas, testing and migration](#messaging-schemas) | A renamed field breaks 14 consumers | Changing message shapes, contract testing, moving between brokers safely |
| [Ch 11 · Operations and 3 AM war stories](#messaging-operations) | The Black Friday emergency room | Consumer lag, DLQ alerts, runbooks, geo-recovery and thirty incident patterns |
| [Interview · Foundational](#messaging-interview-foundational) | | 18 basic questions with follow-ups |
| [Interview · Intermediate and production](#messaging-interview-production) | | 22 production questions with follow-ups |
| [Interview · Principal and system design](#messaging-interview-principal) | | 18 principal-level questions and full design exercises |

## How every chapter works

Every chapter from 1 to 11 has the same parts. Once you know them, you can find anything quickly.

1. **The production crisis.** A real incident at QuickCart, with times, numbers and the people involved. It answers "why should I care?"
2. **The core concept in plain English.** How it works, explained with everyday examples *before* any product names or code.
3. **How Service Bus, Kafka and RabbitMQ handle it.** The same problem seen three ways: why, when, pros, cons and trade-offs, usually in a comparison table. Event Hubs, Event Grid and Storage Queues are included when they matter.
4. **The Azure and C# implementation.** First the steps in plain English. Then clean C#, Azure configuration (Bicep or `az` CLI) and a checklist of **production guardrails** (safety rules for live systems).

Then there are four extras:

- **Hands-on lab:** a short exercise you can run on a laptop, with what to look for. This part really teaches you. Reading about prefetch does not teach it. Watching one consumer take all the work from nineteen others does.
- **Production war stories:** two or three more short incidents and what they teach.
- **Interview corner:** quick questions with short answers, with links to the full [interview bank](#messaging-interview-foundational).
- **Key takeaways and sources.**

Look for these boxes:

> **Aha!** The moment an idea becomes clear.

> **Watch out!** A mistake that real teams have made.

> **Production war story:** A short incident worth remembering.

> **Try this yourself:** Something to run, not only read.

## Choose your reading path

You can read in order or follow a path that fits your goal.

| You are | Read | Time |
|---|---|---|
| **New to messaging** | This page → Ch 1 → Ch 2 → Ch 3, then **one** broker chapter carefully, then the rest in order | About 2 weeks of evenings |
| **Learning properly** | Ch 1–3, then choose **one** broker (Ch 4, 5 or 6) and do its lab. Only then read Ch 7 to compare | 3–4 evenings for the main part |
| **Choosing a broker this week** | The five questions above → [Ch 7](#messaging-choosing) → the chapter of the broker you prefer | 2 hours |
| **On call tomorrow** | [Ch 11](#messaging-operations) → [Ch 8](#messaging-failures) → your broker's chapter, war stories first | 3 hours |
| **Interview in 2 weeks** | Week 1: Ch 1–3 and Ch 7, plus the [foundational](#messaging-interview-foundational) bank. Week 2: your broker, Ch 8 and Ch 11. Then say the [production](#messaging-interview-production) and [principal](#messaging-interview-principal) answers out loud | 2 weeks |
| **Building on Azure right now** | Ch 1 → Ch 2 → Ch 3 → [Ch 4](#messaging-service-bus) → Ch 8 → [Ch 9](#messaging-dapr-keda) | 4–5 evenings |

"Can't I start with Chapter 7?" asks Amit. "The answer is in there."

"The answer, yes," you say. "But not yet your question. Do one lab first, and watch one broker work. Then you know what you compare."

> **Watch out!** Do not start with the comparison. **Learn one broker properly first, then compare.** After that, everything makes more sense.

Which broker should you learn first?

| Pick | If |
|---|---|
| **RabbitMQ** | You want to learn fastest. You need one Docker command, you get a management screen you can click, and you see results at once. It is the best broker *for learning*, even if you use another later. |
| **Azure Service Bus** | Your company uses Azure and this is what you will use. |
| **Kafka** | Your job needs it, or streams and replay are your real problem. |

## Your hands-on lab kit

You do not need a big budget. Everything below runs on a laptop with Docker. Add one small Azure resource if you want the real Service Bus.

### RabbitMQ (the fastest way to learn)

```bash
docker run -d --name rabbit -p 5672:5672 -p 15672:15672 rabbitmq:4-management
# Management UI: http://localhost:15672   (user guest / password guest, local only)
```

Try these five experiments. They take twenty minutes and teach more than an hour of reading:

1. Publish a message by hand in the management screen. Watch it wait in the queue.
2. Write a consumer that acknowledges (confirms it is done). Watch the queue empty.
3. **Stop the consumer while it is handling a message.** Watch the message come back. That is *at-least-once*, live ([Chapter 2](#messaging-delivery)).
4. Set prefetch (how many messages one consumer may hold) to unlimited and start three consumers. Watch one take everything while two wait with nothing ([Chapter 6](#messaging-rabbitmq)).
5. Reject a message that always fails *with requeue on* (put it back in the queue). Watch the CPU go up, then stop it quickly ([Chapter 8](#messaging-failures)).

### Kafka (single node, no ZooKeeper)

Modern Kafka runs in **KRaft mode**. It manages its own cluster data, so you do not need to install ZooKeeper (a separate service that older Kafka used). Kafka 4.0 removed ZooKeeper support completely. The official image starts a one-server KRaft broker with sensible default settings:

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

Then try the experiment that makes Kafka clear:

1. Stop the consumer and produce more messages.
2. Start a *second* consumer group.
3. See that it reads everything from the beginning.
4. See that the first group continues from its bookmark ([Chapter 5](#messaging-kafka)).

### Azure Service Bus, two ways

**Option 1: the local emulator.** Microsoft publishes a **Service Bus emulator** (a local copy that acts like the service) for development. It runs in Docker next to a small SQL container. It reads a JSON file that lists your queues and topics.

It is very good for unit and integration tests. But it does not behave exactly like the cloud service. Check its current status and limits on Microsoft Learn before you depend on it.

Its connection string uses a development setting, something like this:

```text
Endpoint=sb://localhost;SharedAccessKeyName=RootManageSharedAccessKey;SharedAccessKey=SAS_KEY_VALUE;UseDevelopmentEmulator=true;
```

**Option 2: a real dev namespace (your own Service Bus space), with no keys.** A Standard-tier namespace is cheap enough for learning. You can turn off shared keys completely. Then you sign in with your own Microsoft Entra identity, just like production will.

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

In code, you connect with the namespace name and `DefaultAzureCredential`. There is no connection string or secret anywhere. [Chapter 1](#messaging-why) shows the full setup.

> **Watch out!** A new role assignment can take a few minutes to start working. If your first send fails with "Unauthorized", wait a little and try again before you start debugging.

### The .NET packages used throughout

```bash
dotnet add package Azure.Messaging.ServiceBus
dotnet add package Azure.Identity
dotnet add package Microsoft.Extensions.Azure
dotnet add package Confluent.Kafka          # Kafka and the Event Hubs Kafka endpoint
dotnet add package RabbitMQ.Client          # v7 or later: the async API
dotnet add package Dapr.Client              # Chapter 9
```

All code in this section uses modern .NET (8 or later). It is marked **shape only**: check the names against the package version you install.

## Vocabulary: the words you'll own

You need about thirty words. Here are honest meanings, not sales language, with the chapter that teaches each one properly.

| Term | What it really means | Chapter |
|---|---|---|
| **Producer** | Code that puts a message into a broker | [1](#messaging-why) |
| **Consumer** | Code that takes a message out and does something with it | [1](#messaging-why) |
| **Broker** | A server that accepts messages, keeps them safe, and gives them to consumers | [1](#messaging-why) |
| **Queue** | A list of work shared by several workers. Each message goes to *one* worker | [1](#messaging-why) |
| **Topic** | A named place to publish to. In Service Bus it sends copies to subscriptions. In Kafka it is a log split into partitions. Same word, different things | [1](#messaging-why) |
| **Event stream (log)** | A record you only add to. Consumers read it without deleting, and can go back | [1](#messaging-why), [5](#messaging-kafka) |
| **Command / event** | A command asks for something to happen ("ChargeCard"). An event says something already happened ("OrderPlaced") | [1](#messaging-why) |
| **Ack / settle** | The consumer tells the broker "I have finished this one". Until then, the broker assumes you might fail | [2](#messaging-delivery) |
| **At-least-once** | Never lose a message, but sometimes deliver it twice. The normal real-world setting | [2](#messaging-delivery) |
| **Exactly-once** | Real only inside Kafka. From start to end, you build *effectively once* instead | [2](#messaging-delivery) |
| **Idempotency** | Doing something twice has the same effect as doing it once | [2](#messaging-delivery) |
| **Idempotency key** | A fixed ID that lets a consumer notice "I have already done this one" | [2](#messaging-delivery) |
| **Correlation ID** | An ID that links every message and log line of one business action | [2](#messaging-delivery) |
| **Dual write** | Writing to a database *and* a broker as two separate steps, which can half fail | [3](#messaging-outbox) |
| **Outbox** | A table written in the same transaction as your business data. A separate relay (sender program) publishes it later | [3](#messaging-outbox) |
| **CDC** | Change data capture: turning database changes into a stream of events | [3](#messaging-outbox) |
| **Subscription** | Service Bus's saved, filtered copy of a topic | [4](#messaging-service-bus) |
| **PeekLock** | Service Bus's receive mode: "lock it while I work, delete it when I finish" | [4](#messaging-service-bus) |
| **Session** | A Service Bus group of messages (for example, one order) delivered in order to one consumer at a time | [4](#messaging-service-bus) |
| **Partition** | One ordered part of a Kafka topic. It sets both parallel work and order | [5](#messaging-kafka) |
| **Offset** | A bookmark: "this consumer group has read up to here" | [5](#messaging-kafka) |
| **Consumer group** | A named team of consumers that share a topic's partitions | [5](#messaging-kafka) |
| **Consumer lag** | How far behind a reader is. The most useful health number in a streaming system | [5](#messaging-kafka), [11](#messaging-operations) |
| **Rebalance** | Kafka sharing partitions out again when a consumer joins, leaves or seems dead | [5](#messaging-kafka) |
| **Exchange** | RabbitMQ's router. It stores nothing. It decides which queues get a copy | [6](#messaging-rabbitmq) |
| **Binding / routing key** | The rule that connects an exchange to a queue, and the label it matches | [6](#messaging-rabbitmq) |
| **Prefetch** | How many unconfirmed messages a consumer may hold at once. A wrong value, too high or too low, causes outages | [6](#messaging-rabbitmq) |
| **Backpressure** | The system telling producers to slow down, by blocking or rejecting | [6](#messaging-rabbitmq), [11](#messaging-operations) |
| **TTL** | Time to live: remove (or dead-letter) a message nobody handled in time | [4](#messaging-service-bus), [6](#messaging-rabbitmq) |
| **Poison message** | A message that fails every time, however often you retry it | [8](#messaging-failures) |
| **DLQ** | Dead-letter queue: where messages wait for a person after failing too many times | [8](#messaging-failures) |
| **Saga** | A business process with many steps across services, with compensating (undo) steps for half-done work | [8](#messaging-failures) |
| **Dapr** | A sidecar (helper program next to your app) that gives your code one publish/subscribe API over many brokers | [9](#messaging-dapr-keda) |
| **KEDA** | Kubernetes event-driven autoscaling: adds or removes consumers based on queue depth or lag, even down to zero | [9](#messaging-dapr-keda) |
| **CloudEvents** | A standard wrapper format for events. Dapr puts it around your messages by default | [9](#messaging-dapr-keda) |
| **Schema evolution** | Changing a message's shape without breaking the consumers that read it | [10](#messaging-schemas) |

## A promise before you begin

"Is messaging hard?" asks Meera.

"Not really," you say. "It's a few simple ideas."

- *ack before or after* the work;
- *a key gives you order*;
- *write the outbox in the same transaction*.

"And where's the catch?"

"They affect each other. And you only see how under real load, at the worst possible time."

That is why this section is a story. You will see each idea fail before you see it work, and that helps you remember it. At the end, you will be able to:

- design a consumer that survives duplicates, poison messages and a schema change,
- choose between Service Bus, Kafka, Event Hubs and RabbitMQ, and explain what you gave up,
- run a messaging platform on Azure and be honest about it on your on-call rota, and
- answer the interview questions that separate a mid-level engineer from a principal engineer.

Ready? It is 12:14 on a Wednesday, and checkout is down. Let's go to [Chapter 1](#messaging-why).

## Check your knowledge

**1. Why did checkout stop working at QuickCart?**

<details><summary>Show answer</summary>

Checkout called the email provider and waited for it. The provider became very slow, so checkout stopped too.

</details>

**2. What is question zero when you choose a broker?**

<details><summary>Show answer</summary>

Do you need a broker at all? A synchronous call, a database table or a batch job may be enough.

</details>

**3. Why does a dead-letter queue need an owner and an alert?**

<details><summary>Show answer</summary>

If nobody reads it, you slowly lose data. So alert when its depth is above zero.

</details>

## Summary

- Don't make customers wait for work that can happen later: tell, don't wait.
- Duplicates are normal, so build for effectively once.
- Saving and then publishing can fail halfway. Use the outbox pattern.
- Past-tense facts go to the log, and commands go to the queue.
- Ordering reduces parallel work, so order the smallest unit that needs it.

## Next steps

- [Chapter 1 · Why messaging](#messaging-why)
- [Chapter 2 · Delivery, ordering and idempotency](#messaging-delivery)
- [Chapter 7 · Choosing a broker](#messaging-choosing)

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
