---
title: Chapter 7 · Choosing a broker
track: Messaging
date: 2026-12-01
summary: QuickCart's board asks why the company runs three message brokers, nine weeks before a 100,000-events-a-second Black Friday, and the architecture review that follows shows how to choose honestly between Service Bus, Kafka, Event Hubs, RabbitMQ and their Azure cousins.
---

Slide 14 shows three logos side by side, and a short question above them: why three? All three products carry messages, and all three send a bill. It's a fair question, and nobody in the room has a short answer. After this page, you can sort your own messages, choose a broker with five questions, and write down what you give up.

## Learning objectives

After reading this page, you'll be able to:

- Compare a log, a queue and a router
- Use the five questions to choose a broker
- Decide when you don't need a broker
- Write down a decision, including what you give up

## In short

There is no best broker. There is only the right broker **for one kind of traffic**.

- Kafka and Event Hubs are **logs**: many readers, replay (reading old events again) and very high speed.
- Service Bus is a managed **queue** for business commands. Locks, retries, sessions, scheduling and dead-lettering (moving failed messages aside) are all built in.
- RabbitMQ is a **router** and task queue. It has the best routing and the lowest delay, but you run it yourself.

> **Related tracks:** [Azure Services Field Guide: Which Azure service should I pick? The master lookup](#azs-chooser); [Azure Services Field Guide: Ch 5 · Messaging, events, APIs and workflows](#azs-integration).

Most large systems have **two kinds of traffic**: a very large stream of events (a firehose) and a stream of commands. So the honest answer is often **two brokers, chosen on purpose, with the border between them written down**.

And the answer must also make sense to a finance chief (CFO).

## Words you need

| Word | Simple meaning |
|---|---|
| Broker | The server that receives, stores and hands out messages |
| Log | Messages stay after reading. Readers keep their own position |
| Queue | Each message is one job for one worker |
| Router | Copies messages to the right queues by rules |
| Command | An order to do something, for one owner |
| Event | A fact that something happened |
| Replay | Read old messages again |
| Fan-out | One message goes to many readers |
| Dead-letter queue | A side queue for messages that cannot succeed |
| ADR | A short written record of one design decision |
| Bridge | A program that copies messages from one broker to another |
| Outbox | A database table that keeps events until they are sent |
| Idempotent | Safe to repeat. Doing it twice gives the same result as once |
| Ops | The work of running and fixing systems |

---

## The production crisis

QuickCart now runs more brokers than it wants. Someone has to decide what stays.

### Monday, 07:30 — the slide nobody wanted

It is nine weeks before Black Friday in year 3. QuickCart's board meeting reaches slide 14. The coffee is still hot, the projector fan is the loudest sound, and three product logos stand side by side on the screen. **Seema**, the CFO, gave the slide the title "Messaging: why three?"

| Line item | Monthly | Owner |
|---|---|---|
| Azure Service Bus Premium, two regions | rising | Checkout and Payments |
| Azure Event Hubs, Nisha's clickstream and order-event stream | rising | Data |
| RabbitMQ on AKS, inherited with NorthStar | rising | Arjun (alone) |
| On-call rotations that page for messaging | **three** | three teams |

"Three brokers," Seema said. "Three bills, three sets of skills, three pagers (on-call alerts). We are a shop, not a messaging company."

**Ashok**, the newest board member, had an answer ready. "Netflix runs on Kafka. LinkedIn invented it. Why not use Kafka for everything and switch off the other two?"

"Or only Azure," Seema said. "We are on Azure. Use the Azure one."

Everyone looked at Meera. She looked at you.

"You have three weeks," she said. "Black Friday this year is **100,000 events a second for four hours**, about twelve times a normal Tuesday. I want one recommendation. I want to know what it costs, including people. And I want to know **what we give up**, in writing, because every choice gives something up."

### What the last three months had already taught you

You did not start from zero. Every chapter until now had taught a painful lesson:

| What happened | What it says about choosing |
|---|---|
| Nisha's team needed to **replay four days** of order events to build recommendations again, but Service Bus had deleted them when they were completed ([Chapter 5](#messaging-kafka)) | Anything that may be **read again** cannot live only in a queue |
| Expired locks made Service Bus process invoices three or four times ([Chapter 4](#messaging-service-bus)) | Every broker has its own typical failure, and the team must know it |
| NorthStar's RabbitMQ blocked every publisher because a telemetry queue grew to 12 million messages ([Chapter 6](#messaging-rabbitmq)) | A **queue is not an archive**, and shared systems spread one team's mistake to everyone |
| An early test version created PDFs through Kafka and hit rebalance loops | A **log is a bad job queue** |

"So Ashok is right that three is too many," Amit said, "and wrong that one is the answer?"

"Maybe," you said. "Let us not guess. Let us do it properly."

---

## The core concept in plain English

Each product makes a different promise. So sort the promises first, and then ask the questions in order.

> [!TIP]
> Name the promise you need, a log, a queue or a router, before you name a product.

### Three products, three promises

Forget the product names for a moment. A message broker makes one of three promises:

| Shape | Everyday picture | The promise | Products |
|---|---|---|---|
| **The log** | A library archive. Every reader gets a photocopy; the original stays on the shelf, in order, for years. | "Anyone can read this, at any speed, as often as they like." | **Kafka**, **Event Hubs**, RabbitMQ **streams** |
| **The queue** | The order rail in a restaurant kitchen. **One** cook takes each ticket and removes it when the dish is done. Burnt dishes go to the manager. | "Exactly one worker will do this job, and it will not be lost if they drop it." | **Service Bus**, RabbitMQ **queues**, Storage Queues |
| **The router** | A post office sorting room. Letters are copied into the right mailboxes by address rules that can change without telling the sender. | "The right people get a copy, and new people can join without me changing anything." | **RabbitMQ** exchanges; Service Bus **topic filters**; Event Grid **subscriptions** |

Here is what happens to one message with each promise:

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

**In plain English:** before you compare products, decide what promise you need from the broker. These are three different jobs: "keep everything so anyone can read it again", "make sure exactly one worker does this job" and "send copies to whoever asked". Each product is built around one of them.

> **Boundary check:** The promises are about how you **use** a product. They are not hard walls between products. RabbitMQ has streams, Kafka is getting queue-like share groups ([Chapter 5](#messaging-kafka/h-share-groups-queues-for-kafka)), and Service Bus topics can route. A product's second promise is usually weaker than another product's main promise. So choose by the main promise, and treat the rest as an extra.

**Special cases:**

- **One message, two promises.** `OrderPlaced` is a fact that many teams watch (log) **and** the start of a job with one owner (queue). This is not a conflict. It is why the recommendation later in this chapter has a bridge (a program that copies messages between brokers).
- **Small but important.** An audit history of refunds is only a few messages a minute, but you must be able to read it again for years. The amount does not decide the promise; the need for history does.

> **Mini-challenge:** QuickCart's web pods need a "price changed for SKU LAP-15" hint, so they delete an old price from their cache. Every pod must get it. Nobody needs last week's hints. A lost hint only means an old price for up to a minute. Which promise is this?
>
> <details><summary>Answer</summary>
>
> The router: every subscriber needs its own copy, and there is no history and no single owner. A light fan-out fits: a Service Bus topic with one subscription for each group of pods, Event Grid, or a Redis pub/sub channel. A log would work but keeps a history that nobody wants. A queue would give the hint to only one pod.
>
> </details>

> **Aha!** Most arguments about brokers are really about which promise you need. "We need Kafka" usually means "we need replay". "We need Service Bus" usually means "we need retries and a dead-letter queue that we do not have to build". Say the promise aloud, and half of the argument ends.

### Two shapes of traffic

Look at what really flows through a system like QuickCart's. It splits into two very different kinds:

| | **Firehose** | **Commands** |
|---|---|---|
| Volume | 10k–1M per second | 100–10k per second |
| Readers | Many, some not built yet | **One owner** per message |
| Value of one message | Low by itself | High by itself (money, stock, a parcel) |
| On failure | A little delay or loss is acceptable | Must retry, and then reach a person |
| Replay | Expected and useful | **Dangerous**: replaying `CapturePayment` charges people twice |
| Grammar | **Past tense**: `OrderPlaced`, `ProductViewed` | **Command form**: `CapturePayment`, `AllocateShipment` |
| Best home | **Log** (Kafka / Event Hubs) | **Queue** (Service Bus / RabbitMQ) |

"But both are only messages," said Ashok.

"What happens if we read yesterday's `ProductViewed` again?" you asked.

"Nothing. Somebody counts the clicks once more."

"And yesterday's `CapturePayment`?"

Seema put down her pen. "Then every customer pays twice."

If your system has only one kind, use one broker. It may have **both**. If you force both onto one product, you must build the other product's strengths in your own code, badly and for ever.

Teams that put job queues on Kafka end up building retry topics, scheduling, priority and dead-lettering by hand. Teams that put clickstreams on Service Bus get throttled (slowed) and a five-figure bill.

**An everyday example:** a city has a river and a postal service. The river carries a huge amount, nobody signs for one drop, and anyone downstream can take water. The post carries much less.

But every registered letter has one receiver, a receipt, and a return path when the address is wrong. Nobody sends letters down the river, and nobody posts the river.

**QuickCart's Black Friday, sorted by kind.** At the planned peak, about 100,000 events a second are facts: clicks, `OrderPlaced`, `InventoryLevelChanged`. Only about 3,000 a second are commands: `CapturePayment`, `ReserveStock`, `AllocateShipment`. The commands are 3% of the traffic and almost all of the money.

If you put them on the log, you build retries and dead-lettering by hand for the most important 3%. If you put the facts on the queue, you pay per operation or per unit for the least important 97%.

> **Boundary check:** Amount alone does not decide the split. A small system with both kinds (a few hundred facts and commands a second) still has two kinds. But at that size, one well-chosen broker usually covers both. Two brokers are worth the extra operations cost only when the amount or the need for replay makes one product painful.

### Question zero: do you need a broker at all?

Before you choose **which** broker, check that you need one. Tick every true statement:

- [ ] The producer must not wait until the consumer finishes
- [ ] The consumer can be down and the producer still works
- [ ] Traffic has sudden peaks, and something must hold them
- [ ] More than one system needs the same event
- [ ] Work must be retried separately from the first request

**Zero or one tick:** you probably do not need a broker. A direct call, a database table that a worker checks, or a planned batch job is simpler and easier to debug. Below about **100 messages a second with one consumer**, a table really is a good queue ([Chapter 1](#messaging-why) explains why). **Two or more ticks:** continue.

**An everyday example:** you do not hire a moving company to carry one chair to the flat next door. A broker is like a moving company: great for a big move, silly and costly for one chair.

**A real "no broker" decision at QuickCart.** The nightly import of supplier prices loads about 40,000 rows. One consumer reads them, and nobody else is interested. It ticks one box (the consumer can be down). The team uses a `PriceImports` table. The importer adds rows with status `Pending`. A worker takes a batch with `UPDATE TOP (100) ... OUTPUT ... WITH (READPAST)` (Azure SQL) or `SELECT ... FOR UPDATE SKIP LOCKED` (PostgreSQL). There is no broker bill, no new on-call alert, and you can see the "queue" with one `SELECT`.

> **Boundary check:** A table is a good queue only while checking it stays cheap and one team owns it. Above a few hundred messages a second, three problems arrive together: workers fight over rows, indexes change all the time, and other teams want the rows. That is the sign to move.

**Special cases:**

- **Stuck claims.** A worker takes rows and dies, so they stay `InProgress` for ever. Save the time of the claim and let another worker take rows that are older than a time limit. You have just built a lock duration again.
- **A second reader appears.** When another team wants the same rows, you need fan-out, and the table becomes a log in disguise. Ask question zero again then.

### The five questions, in order

1. **Do several teams need the same message, at different times, with history?** Yes → question 2. No → question 4.
2. **Is the constant peak above \~50k messages per second?** Yes → **Kafka or Event Hubs**. No, but replay still matters → question 3.
3. **Do you use only Azure and want to run no brokers?** Yes → **Event Hubs** for the log (plus **Service Bus** if you also have commands). No → **Kafka** (managed if possible).
4. **Do you need scheduling or TTL for single messages, priority, or routing that changes without a new deployment?** Yes → **Service Bus** on Azure (scheduling, TTL, sessions). Use **RabbitMQ** outside Azure, or when rich routing and priority matter most. No → question 5.
5. **Is your small operations team the hard limit?** Yes, on Azure → **Service Bus**. Yes, not on Azure → a **managed** RabbitMQ or queue. No → **RabbitMQ** is a good choice that runs anywhere.

**The tie-breaker:** if two options are still possible, choose the one that **your team can debug at 3 AM**. Knowing how to run it is worth more than winning a speed test by 15%.

**Two QuickCart messages, step by step.**

- `ProductViewed`: several teams want it with history (Q1 yes). The peak is far above 50k a second (Q2 yes). Answer: **Event Hubs or Kafka**.
- `SendOrderConfirmationEmail`: one owner (Q1 no). It needs "send at 09:00" scheduling and an expiry per message (Q4 yes), and QuickCart is on Azure. Answer: **Service Bus**.

Two messages give two answers: the first sign of a mixed (hybrid) design.

> **Boundary check:** The line of 50k a second is a planning guide, not a physical limit. You can push Service Bus Premium and RabbitMQ above it with enough units or clusters. The question is whether you want to pay for that and not use a product built for it. Calculate again with your message sizes.

> **Mini-challenge:** The image team wants a broker for thumbnail (small picture) jobs. There are about 200 a second, one owner per job, and each job takes 5 to 40 seconds. Images of paying customers should go first. QuickCart is on Azure. Go through the five questions. Where do you end up, and what is the problem?
>
> <details><summary>Answer</summary>
>
> Q1 is no (one owner, no history), so go to Q4: priority is needed. On Azure, the tree says Service Bus, but Service Bus has no real priority queues. The usual Azure answer is two queues, `thumbnails-paid` and `thumbnails-free`, with more consumers (or first claim) on the paid one. RabbitMQ is the honest other choice if real priority in one queue matters more than staying fully managed. In both cases, not Kafka: long jobs that are retried one by one belong in a queue.
>
> </details>

### What decides harder than features

Feature tables look objective, so teams give them too much weight. Three other things matter more.

**1. Your team.** Answer honestly:
- Has anyone here run this broker **in production**, not only in a test project?
- Is there a real 24/7 on-call rota, or is it one person's phone?
- Who does the version upgrade that nobody wants to do?
- When it breaks at 3 AM, is there a second person to call?

If you can answer "yes" honestly two times or fewer, **do not host Kafka yourself**, whatever the speed tests say. The same story happens everywhere: a team chooses the technically better option, runs it badly, and blames the technology.

**2. Your scale, today and in two years.** The right answer changes at about every ten-times step:

| Volume | What actually matters | Reasonable choice |
|---|---|---|
| < 100/sec | Nothing about the broker | A **database table** that a worker checks |
| 100 – 1k/sec | Simplicity, time to release | **Service Bus**, RabbitMQ, even **Storage Queues** |
| 1k – 10k/sec | Easy retries, routing, operations work | **Service Bus** (managed) or **RabbitMQ** (runs anywhere) |
| 10k – 50k/sec | Fan-out cost, retention, tuning | **Kafka / Event Hubs** if you need replay or have many readers; RabbitMQ needs care |
| 50k – 500k/sec | Speed, partitions, storage | **Kafka / Event Hubs** |
| > 500k/sec | Everything | Kafka, tuned, with its own team; or Event Hubs Dedicated |

Design for a growth **line** that you can already see in your data, never for growth that you **hope** for. A young company chooses self-hosted Kafka for 200 messages a second "because investment is coming". It gets a year of extra operations work for a scale that it may never reach.

**3. What leaving costs.** About half of these systems move to another broker one day. Calculate the cost of leaving before you sign:

| From → to | Difficulty | The expensive part |
|---|---|---|
| RabbitMQ → Kafka | Hard | Kafka has no routing; every binding becomes a topic or a filter in the consumer |
| Kafka → anything | Hard | You lose replay; you must first redesign everything that depends on it |
| Service Bus → RabbitMQ | Medium | Build sessions, scheduling, duplicate detection and automatic DLQs again by hand |
| Service Bus → Event Hubs | Fairly easy | Same cloud and identity system; different behaviour |
| Self-hosted → managed version of the same product | Easy | Mostly settings |
| Anything → another cloud | Easy for Kafka/RabbitMQ; **a rewrite** for Service Bus | Being able to move costs nothing until the day you need it |

Three habits keep leaving affordable. All are cheap at the start and expensive to add later:
- **Put publish and consume behind your own interface.** But do not build a layer with only the common features. It hides the features that you chose the broker for. For example, it would hide the sessions that keep the payment steps of one order in sequence.
- **Make messages describe themselves**, with type, version and ID in the body or in standard headers.
- **Make every consumer idempotent.** That is what makes every step-by-step move in [Chapter 10](#messaging-schemas) possible.

**An everyday example:** you buy a racing car that nobody in the family can repair. It wins every comparison in the brochure, and it spends most of the year in a garage far away. The simple family car that anyone can repair gets you further over a year.

> **Boundary check:** "Managed" reduces the operations work; it does not remove it. Event Hubs still has partition numbers that you cannot reduce. Service Bus still throttles when its units are used up. Both still need dashboards, alerts and someone who understands them at 3 AM. Score managed options as "low ops", never "no ops".

**Special cases:**

- **The one-person setup.** Arjun knows NorthStar's RabbitMQ better than anyone, and he is the only one. A broker that only one person can run counts as "nobody can run it" in the week of his holiday.
- **Skills that you can hire.** In some job markets, Kafka engineers are easy to find and RabbitMQ experts are rare, or the opposite. Hiring is part of "your team".

### Reasons that are not reasons

| The argument | Why it fails |
|---|---|
| "Netflix / LinkedIn / Uber use Kafka" | Their platform teams are bigger than your whole engineering department |
| "It's the industry standard" | For streaming, yes. Most work is not streaming. |
| "We might need the scale later" | Maybe. You surely need to release now. A later move to another broker is the answer to "later". |
| "Our cloud provider recommends it" | They recommend their own product. That is not dishonest, but it is not neutral. |
| "It benchmarked 15% faster" | 15% will not matter. Being unable to debug it at 3 AM will. |
| "It's free and open source" | The licence is free. The engineer who runs it is not. |
| "The team wants to learn it" | A good goal for training. Not a reason to choose for production. Say which of the two you are doing. |

The test is simple: **does the reason still sound right when you write it down?** "We chose Kafka because two of us have run it in production and we need replay" is a good decision record.

"We chose Kafka because it's the standard" is a mistake that you will regret later.

> **Mini-challenge:** A draft decision record says: "We chose RabbitMQ because it has the lowest latency. It's free and open source. NorthStar's warehouse team already runs it in production." Which reasons still sound right when written down?
>
> <details><summary>Answer</summary>
>
> Only the last one, and it is a strong one: real production experience. "Lowest latency" counts only if a measured delay target needs it. QuickCart's checkout time is mostly PayGate, so it does not. "Free and open source" is about the licence, not the cost. The cost is the engineers who run it.
>
> </details>

---

### Choosing with a small, fair trial

**In plain English:** you rarely have all the numbers when you must choose a broker or a processing engine. Waiting is also a choice, and it has a price. So test the doubt that matters most.

**The everyday example:** before you buy shoes, you walk in both pairs on the same floor. Reading the two boxes tells you little.

Work like this:

1. **Ask which number would change the choice.** If both options cope with ten times your guess, the guess is good enough.
2. **Make a low guess and a high guess,** and write down why.
3. **Test the biggest doubt** for a day or two.
4. **Make the trial fair.** Use the same input, the same result to produce, the same delay target and the same failure to survive.
5. **Count the whole cost:** machines, licences, and the hours to run and repair it.
6. **Check how each tool is used.** Batch size, partitions, parallel workers and saved progress can change cost many times over.
7. **Prefer what is easier to leave,** and write down when you'll look again.

This table is a result sheet, with numbers for illustration.

| Engine | Setting | Events a second | Monthly cost units |
|---|---|---|---|
| A | As first tried | 5,000 | 9 |
| A | Tuned by someone who knows it | 5,000 | 2 |
| B | Tuned by someone who knows it | 5,000 | 3 |

The first row would have led you to the wrong choice.

**When to skip the trial:** if your team already runs one option and the load is small, use it.

**The mistake people make:** they compare one tool tuned by an expert with another tool on default settings.

## How Service Bus, Kafka and RabbitMQ handle it

Ashok wanted one name. First, he got a table with eighteen rows.

### The side-by-side table

The delay and speed numbers are **rough planning numbers from load tests in the source material, not promises from the vendors**. Measure your own load before you depend on them.

**In plain English:** this table is a map, not a final answer.

"So I count the rows that each product wins?" asked Ashok.

"Only the rows that we need," you said. "Nobody here sends messages of 128 MB. But we do need replay."

| Attribute | Apache Kafka | Azure Service Bus | RabbitMQ |
|---|---|---|---|
| **Model** | A log, spread over servers and split into partitions | Managed **queues and topics** | **Router** (exchanges) + queues |
| **Ordering** | Per partition, by key: **free** | Per **session**: reduces parallel work | Per queue with one consumer: reduces parallel work |
| **Delivery** | At-least-once; exactly-once only Kafka-to-Kafka | At-least-once + **duplicate detection** window | At-least-once |
| **Replay** | **Excellent**: reset offsets | **None**: completed means deleted | **Streams** only |
| **Fan-out cost** | Almost zero: one copy, many readers | One copy per subscription | One full copy per bound queue |
| **Routing / filtering** | None: filter in the consumer | **SQL and correlation filters** on subscriptions | **Best**: four exchange types, wildcards, chains |
| **Dead-lettering** | You build it | **Built in**, with reason | Dead-letter exchange + `x-death` audit trail |
| **Per-message TTL / scheduling / priority** | No / no / no | **Yes / yes** / no | **Yes** / plugin or TTL trick / **yes** |
| **Speed** | Millions/sec on a tuned cluster | Planning number \~1k msgs/sec per messaging unit (Premium grows in 1, 2, 4, 8, 16 units) | \~20k–50k/sec per cluster with quorum queues |
| **Latency p99 (delay, rough)** | 10–50 ms | 100–200 ms | **5–15 ms** |
| **Limit on consumers** | **Number of partitions** | None, unless sessions | None |
| **Max message size** | 1 MB by default (can be changed; large messages cause problems) | Large on Premium (up to 100 MB; check current limits) | 128 MB in theory; keep ≪ 1 MB |
| **Ops work** | **High**: 0.5–1.5 people for a serious setup | **Lowest**: nothing to run | Medium: memory limits, network splits, upgrades |
| **Managed on Azure** | **Event Hubs** (Kafka protocol), Confluent Cloud (Azure Native ISV service) | **It's only managed** | No first-party service; AKS, VMs or a hosted provider |
| **Runs on your own servers** | Yes | **No** | Yes |
| **What you pay for** | Compute, disk, network, **engineers** | Messaging units (Premium) or **operations** (Standard) | Compute, **engineers** |
| **Tools around it** | Connect, Streams, Flink, Debezium, schema registries | Azure Functions, Logic Apps, Container Apps, KEDA | Plugins, federation, shovel, many protocols |
| **Typical failure** | **Rebalance loop** | **Storm of expired locks** and throttling | **Blocked publishers** |

> **Boundary check:** Every row assumes that you use the product for its own kind of traffic and set it up well. Kafka's fan-out is free only for readers that keep up inside retention. Service Bus keeps order cheaply only with many active sessions. RabbitMQ's delay stays low only while queues stay short. If you use a product for the wrong kind of traffic, its row in this table is no longer true.

**Special cases:**

- **Big messages.** All three are made for small messages. A 5 MB order document hurts all of them, in different ways. Use the claim-check pattern ([Chapter 4](#messaging-service-bus/h-big-messages-the-claim-check-pattern)) with any choice.
- **Units come in steps.** Service Bus Premium goes from 8 to 16 messaging units in one step. A load that needs 8.5 units pays for 16. Plan with the steps in mind.

### The rest of the Azure family

Service Bus is not Azure's only messaging service. Two of the cheapest are often forgotten.

| | **Event Hubs** | **Event Grid** | **Storage Queues** |
|---|---|---|---|
| **Shape** | Log (with a Kafka-compatible address) | Event **router**: sends you "something happened" notices | Simple queue |
| **Best for** | Taking in very large streams, clickstream, telemetry, Kafka work without running Kafka | Reacting to Azure resource events (a file arrived, a resource changed), webhooks, light pub/sub fan-out | Cheap, simple background work at small or medium size |
| **Replay** | Yes, within retention (Standard up to 7 days; Premium and Dedicated longer; **Capture** to Data Lake for years) | No | No |
| **Ordering** | Per partition | No guarantee | No guarantee |
| **Delivery** | Pull (you ask), consumer groups, checkpoints (saved positions) | **Push** (it calls you) with retries and backoff (for hours by default), dead-letter to Blob Storage; namespace topics add **pull** delivery and an **MQTT** broker | Pull with a **visibility timeout** (the message is hidden for a time) |
| **What it lacks** | Not full Kafka: no managed Connect or Streams; check the current feature list for compaction (Premium/Dedicated) and transactions | Not a work queue: no sessions, no long backlog for slow consumers | Small messages (64 KB), no topics, no sessions, no built-in dead-letter queue |
| **Watch out** | Partition number: fixed at creation on Standard; on Premium/Dedicated you can **increase it but never reduce it** (check) | Subscribers must be reachable and fast, or events pile up in dead-letter storage | Speed target per queue (around 2,000 small messages/sec; check current targets) |

**An everyday example:** a hospital does not use one kind of message for everything. The pager beep (Event Grid) says "something happened, come now". The patient's notes (Event Hubs) are the full history that anyone can read.

The porter's job list (Service Bus) gives each task to exactly one porter. The message box by the door (Storage Queues) is for small things that are not urgent.

**Special cases:**

- **Event Grid and a slow subscriber.** Push delivery means that Event Grid calls you. If your address is slow or down, it retries with waits and at last dead-letters to Blob Storage. Nobody looks there unless you set an alert. For slow consumers, put a Service Bus or Storage queue behind the push.
- **The 64 KB limit of Storage Queues.** A message that grows past it fails when you send it. This usually happens on the day a customer has a very long order. Store large content in a blob and put the address in the queue.

> **Aha!** "Azure-native" does not mean "only Service Bus". Azure itself splits messaging into a log (Event Hubs), a queue (Service Bus) and a router (Event Grid). These are the same three promises as at the start of this chapter. The cloud provider made the same decision that you are about to make.

### Reading the table honestly

**People give latency (delay) too much importance.** RabbitMQ wins it. But if 40 ms or 3 ms decides your design, the broker is not your slowest part. Look at where the time really goes in a QuickCart checkout:

| Hop | Typical | Share of a 1-second budget |
|---|---|---|
| Client → Front Door → Order API | 20–80 ms | \~8% |
| Order API → database write (with outbox row) | 5–20 ms | \~2% |
| **Broker publish → consume** | **3–200 ms** | **0.3%–20%** |
| Payment worker → PayGate | **200–800 ms** | **20%–80%** |
| Payment worker → database write | 5–30 ms | \~3% |

The same checkout in time order, with the slowest step marked:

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

A bad day at the payment provider costs more than any broker choice. For example, PayGate needs 800 ms and not 200. That is 600 ms more, and no broker can save so much. Make the broker faster only when the time budget shows that it matters.

**Speed** numbers assume the kind of work that each product is made for. Kafka's millions per second are real for batched, keyed, sequential traffic. Kafka used as a job queue, with one message per poll and slow handlers, is not fast and rebalances all the time.

**Operations work** is the row that people give **too little** importance.

"But Kafka is free," said Ashok.

"The licence is," you said. "If we host it ourselves, it takes most of one person's year, every year."

"That person isn't in my spreadsheet," said Seema.

Most spreadsheets forget that salary, and it is usually much bigger than every infrastructure cost.

**The limit on consumers** is the row that hurts in year two. Parallel work on Kafka and Event Hubs is limited by the number of partitions that you chose in year one. For example, with 12 partitions and 20 pods, 8 pods have nothing to do.

> **Boundary check:** The latency argument changes when the broker is **inside** a tight loop. Suppose a request/reply over messages makes five broker steps for each user action. It pays the broker's p99 five times. Then latency really is a reason to choose, or a sign that the design needs fewer steps.

### Choose by workload

Find the row that matches what you are building, and **read the "why" column**. If your case is different from the reason, the advice is not valid.

| What you're building | Pick | Why |
|---|---|---|
| **Checkout / order commands** | **Service Bus** (or RabbitMQ outside Azure) | Retries, dead-lettering and order per order ID are broker features, not your code |
| **Payments and refunds** | **Service Bus** | Duplicate detection, sessions, transactions; being correct matters, amount does not |
| **Saga / workflow steps** | **Service Bus** | Session state survives restarts; scheduled messages give you time limits without a timer service ([Chapter 8](#messaging-failures)) |
| **Notifications** (email, SMS, push) | **Service Bus** | "Send at 09:00 tomorrow, cancel if the order changes" is one call |
| **Background jobs** (PDFs, images, exports) | **RabbitMQ**, or Service Bus on Azure | Long handlers are fine; RabbitMQ also has priority |
| **Priority work** (paid tier first) | **RabbitMQ** | The only one of the three with real priority queues |
| **Request/reply over messaging** | **RabbitMQ** | `ReplyTo` + `CorrelationId` + direct reply-to is built in, and delay is lowest |
| **A shared bus between teams** with changing routes | **RabbitMQ** | Add a binding and get a filtered part; the producer does not change |
| **Clickstream / product analytics** | **Event Hubs / Kafka** | Almost free fan-out; paying per operation would be expensive |
| **IoT / device and rider telemetry** | **Event Hubs / Kafka** (Event Grid MQTT to connect devices) | Speed and partitions by device |
| **Change data capture** | **Kafka** (Debezium), or the Kafka address of Event Hubs | Replay plus compaction *is* the pattern |
| **Event sourcing / audit log** | **Kafka** (+ tiered storage) or Event Hubs + **Capture** | Keeping data for years is a job for a log |
| **React to Azure resource events** (a file uploaded → resize it) | **Event Grid** | Push, built-in system topics, nothing to run |
| **Small, simple background work** | **Storage Queues** (or a database table) | The cheapest thing that works |
| **Hold a sudden sale peak** | Any; **Event Hubs / Kafka** above \~50k/sec | Every broker can hold a queue; only logs hold it at that speed |
| **Competing consumers, no ordering** | Any; choose what you already run | The easiest problem in messaging; do not build too much |

> **Mini-challenge:** The fraud team wants every `PaymentCaptured` event of the last 90 days to train a model, and trains it again every week. It also wants an alert job to "process each new capture exactly once". Which row (or rows) of the table apply?
>
> <details><summary>Answer</summary>
>
> Both read the same fact, so the answer is the log. In QuickCart's design, `PaymentCaptured` is already on Event Hubs. The weekly training reads 90 days from Capture in the Data Lake (Standard keeps at most 7 days; check the current limits for Premium and Dedicated). The alert job is just another consumer group with its own checkpoint and an idempotent handler. "Exactly once" means effectively-once (duplicates have no effect), as in [Chapter 2](#messaging-delivery). No new broker and no queue.
>
> </details>

### One problem, three ways

**The requirement.** Geeta places order `QC-20417`. Five things must happen: capture payment, reserve stock, allocate (assign) a shipment, tell her, and record the event for analytics. Payment steps of one order must run in sequence.

Failed payments retry three times with waits, then go to a person. Analytics must survive a bug and must be able to be processed again.

**With Kafka (or Event Hubs).** The Order API writes to an **outbox**. CDC publishes `OrderPlaced` to `orders.v1`, with `orderId` as the key. Five consumer groups read the same log separately. Order for each order ID is free, a sixth reader costs nothing, and processing analytics again is just moving the offset back.

**What you build yourself:** dead-letter topics with reason headers, and a tool to check them. Retry waits (in the process, or a retry topic for each delay). Scheduling for "remind her in 24 hours". A guard against poison messages, so one bad record cannot block a partition. *About 2–3 weeks of engineering, then care for ever.*

**With Service Bus.** The Order API publishes to a topic `order-events` with filtered subscriptions. Payments go into a queue **with sessions**, with `SessionId = orderId`, and the session can also keep the saga state. Retries are `MaxDeliveryCount`. Dead-lettering is automatic, with a reason. The 24-hour reminder is one `ScheduleMessageAsync` call.

**What you build yourself:** a job that empties the DLQ, and almost nothing else. **What you cannot do at all:** process analytics again. Completed means deleted. This one requirement forces a second product.

**With RabbitMQ.** A topic exchange `orders` with bindings to quorum work queues, a stream queue for a few days of replay, a dead-letter exchange and TTL retry queues. Its routing is the best of the three, its `x-death` history is the richest, and its delay is the lowest.

**What you build yourself:** order per order ID (a consistent-hash exchange plugin or super streams). Scheduling (plugin or TTL method). Keeping analytics data longer than a stream's few days. **The risk that you carry:** every queue must have a size limit, or the analytics backlog blocks checkout ([Chapter 6](#messaging-rabbitmq)).

| | Kafka / Event Hubs | Service Bus | RabbitMQ |
|---|---|---|---|
| Order per order ID | Free, by key | Sessions (less parallel work) | Plugin or super streams |
| Retry + DLQ | **You build it** | **Built in** | Mostly built in, best history |
| Scheduling | **None** | **Built in** | Plugin / TTL method |
| Fan-out to five readers | Free | Five copies | Five copies |
| Analytics replay | **Built in** | **Impossible** | A few days |
| Routing flexibility | None | Good filters | **Best** |
| Code you write | Most | **Least** | Middle |

**No column wins every row.** That is the whole lesson. Kafka wins analytics clearly and loses easy retries clearly. Service Bus is exactly the opposite. When a system needs both, using two brokers is a design decision, not a failure to choose.

> **Boundary check:** The "2–3 weeks" for Kafka's missing parts is only the building. Running them never ends. The retry topics need monitoring, the DLQ tool needs an owner, and every new consumer team must learn your own rules. Count the care cost, not only the first build.

### Three archetypes that fool people

- **"It's just a queue" that is really a stream.** Someone asks for a queue. Six months later, four teams want copies and one wants last month's data. That was always a log. The sign at design time: *"Could another team ever want this data?"* If nobody can say a firm "no", it is a log.
- **"It's a stream" that is really a job queue.** High volume suggests Kafka. But if each message is a long job that is retried on its own, it is a queue, whatever the volume.
- **"We need real time" that means "within five minutes".** Real time is expensive. Data that is five minutes old is almost free. Ask what breaks if the data is one minute old. Usually nothing, and that answer changes the design. For example, Seema's sales chart can be five minutes old, and she decides the same.

**Special cases:**

- **A queue that is really two things.** One team also wants 30 days of history from a "notifications" queue, for complaints. That is a queue **and** a log. Keep the queue for sending, and publish a `NotificationSent` fact to the log for history.
- **Real time that really is real time.** Fraud checks inside checkout truly need answers in less than a second. Usually these are not messaging problems at all: they are a direct call with a time limit and a backup plan.

---

## The Azure and C# implementation

You have three weeks, three drawings and one recommendation to write.

> [!IMPORTANT]
> Remove options that break a hard limit first. Score only the ones that are left.

### QuickCart's architecture review

You used the first week for requirements, because **choosing priorities is the whole job**. Not everything can be P0 (the highest priority).

| # | Requirement | Priority | Measurable target |
|---|---|---|---|
| 1 | **No lost orders** | **P0** | An accepted order is always delivered or clearly cancelled |
| 2 | **No double charges** | **P0** | Zero duplicate payment captures |
| 3 | Peak throughput | P0 | **100k events/sec** sustained for 4 hours |
| 4 | Delay on the critical path | P0 | Order → payment authorised, **p99 < 1 s** |
| 5 | Multi-region | P0 | Survive the loss of one region (EU, US, APAC) |
| 6 | GDPR erasure | P0 | Personal data deleted within 30 days of a request |
| 7 | PCI DSS scope (card security rules) | P0 | Card data **never** enters the messaging system (only tokens) |
| 8 | Analytics retention | P1 | **7 years**, queryable |
| 9 | Disaster recovery | P1 | **RTO** (time to recover) 15 min, **RPO** (data you may lose) 60 s for order data |
| 10 | Stock consistency | P1 | Selling more than we have < 0.1% of units, always able to check and correct |
| 11 | Delay for less urgent work | P2 | Shipping and notifications within 5 minutes |
| 12 | Cost | P2 | Inside the budget that Seema sets, people included |

**Three requirements decide most of it:**
- **#1 and #2 together** rule out any "send and forget" design. They force the **transactional outbox** ([Chapter 3](#messaging-outbox)) plus **idempotent consumers** ([Chapter 2](#messaging-delivery)). No broker setting does this alone, and that is the most important finding of the whole review.
- **#8 (keep 7 years)** rules out **Service Bus as the only broker**. It deletes on completion and has no replay, whatever the TTL settings.
- **#3 (100k/sec)** rules out **RabbitMQ as the only broker**, and Service Bus for the firehose.

Everything else is a trade-off (you give up one thing to get another). These three are **constraints** (hard limits). An option that fails one is out, however good it is in other ways.

**An everyday example:** hiring a delivery driver. A driving licence is not a score out of five. Without one, a great interview does not matter. Being on time, knowing the area and good manners get scores. You compare those only between people who may legally drive.

As a picture, the three hard limits act as filters before any scoring:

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

**Clear non-requirements** (things we do not need), written down because they save months:
- **One order for all messages.** Not needed; order **for each order ID** is enough. That makes the design possible and not impossible.
- **Immediate stock updates for every product.** Only for the \~2% of items that are really rare. The others can become correct a little later (eventual consistency) and be checked.
- **Real-time analytics.** Five minutes of delay to the data warehouse is fine.
- **Zero RPO across regions.** This is impossible when data is copied with a delay (asynchronous replication). Sixty seconds is agreed and signed.

### Candidate A: Kafka-centric

"One system for everything," said Ashok. "What don't I see in this drawing?"

"The parts that we must build ourselves," you said. "Retry waits, dead letters and scheduling."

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

- **Ordering:** free for each order with `key = orderId`. **Analytics:** Kafka Connect writes Parquet files to the data lake. **GDPR:** an encryption key for each customer. Deleting the key "erases" the data in a log that only adds to the end (**crypto-shredding**).
- **Where it hurts:** no built-in dead-lettering, retry waits or scheduling, so 2–3 weeks of building plus care. **Operations weight:** a serious Kafka setup in several regions needs 1–1.5 engineers. **You cannot undo the partition number:** 120 chosen now (100k/sec ÷ \~1.6k per consumer, ×2 spare room) can never be reduced.

### Candidate B: Azure-native (Event Hubs + Service Bus)

"I said: use the Azure one," said Seema. "You drew two."

"One of them can't keep events for seven years," you said. "The other one can't send a failed payment to a person."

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

- **The key idea:** Service Bus alone cannot do 100k/sec or keep data for 7 years. So this design uses **two Azure products**: Event Hubs for the very large streams and the analytics history, Service Bus for the commands. This is not a trick to get around a limit. It is the correct Azure-native design.
- **Across regions:** a separate namespace in each region behind Front Door. **Not** Service Bus **Geo-Disaster Recovery**, which copies **only metadata**, so waiting messages stay in the failed region. Service Bus **Geo-Replication** (Premium, generally available) copies messages too. It is worth testing for the command side. But it has one main and one second region with a switch step, so practise it.
- **Where it hurts:** there are two products with different behaviour and scaling. **Event Hubs is compatible with Kafka, but is not Kafka.** It has no managed Connect or Streams. So check the current feature list before you assume compaction or transactions. You are **fully locked in** to Azure. Service Bus **p99 of 100–200 ms** uses part of the 1-second budget. **Messaging units grow in steps**: 8 → 16 doubles the bill.

### Candidate C: RabbitMQ-centric

"Be honest, even if I'm in the room," said Arjun.

"For the commands, it's very good," you said. "Now look at the box at the bottom. That's a second system."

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

- **What it is really good at:** the command side. Its routing is the best of the three, its delay the lowest and its `x-death` history the richest.
- **Exactly where it fails:**
  - **100k/sec** is possible only by splitting across four or five federated (linked) clusters. That is five clusters to run and routing between clusters to manage.
  - **Keeping data for 7 years** is impossible; streams keep days. Analytics needs a separate pipeline. Then you have two systems anyway, and the second one does what a log does by itself.
  - **Memory limit risk at large scale**: one very large queue blocks publishers in the whole cluster on Black Friday. That is the crisis of [Chapter 6](#messaging-rabbitmq), with twenty times more at risk.

### The scorecard

Each option gets 1–5 points for each requirement. **A good score in one place does not repair a failed hard limit.**

| # | Requirement | Pri | A: Kafka | B: Azure | C: RabbitMQ |
|---|---|---|---|---|---|
| 1 | No lost orders | P0 | 5: outbox + RF 3 | 5: outbox + managed | 5: outbox + quorum |
| 2 | No double charges | P0 | 5: idempotency | 5: idempotency + dup detection | 5: idempotency |
| 3 | 100k events/sec | P0 | **5** | **5** (Event Hubs) | **2: five federated clusters** |
| 4 | p99 < 1 s critical path | P0 | 5: \~50 ms broker | 3: \~200 ms broker | 5: \~15 ms broker |
| 5 | Multi-region | P0 | 4: cluster linking | 4: independent namespaces | 3: federation |
| 6 | GDPR erasure | P0 | 3: needs crypto-shredding | 5: short-lived by design | 4: short-lived |
| 7 | PCI scope | P0 | 5: tokens only | 5 | 5 |
| 8 | 7-year retention | P1 | **5: tiered storage / lake** | **5: Capture → Data Lake** | **1: impossible** |
| 9 | RTO 15 min / RPO 60 s | P1 | 4 | 4 | 3 |
| 10 | Stock consistency | P1 | 5: order by key | 4: sessions | 4: consistent hash |
| 11 | Non-critical < 5 min | P2 | 5 | 5 | 5 |
| 12 | Cost (people included) | P2 | 4 | 3 | 4 |
| — | **Operational burden** | — | **2: highest** | **5: lowest** | 3 |
| — | **Portability** | — | 5 | **1: total lock-in** | 5 |
| — | **Time to first production** | — | 2: \~4 months | **4: \~2 months** | 3: \~3 months |

**Totals: A = 64, B = 63, C = 57.** The totals are close and mostly do not matter: **C fails two hard limits**, so C is out.

> **Boundary check:** A difference of one point between A and B means nothing. Change one judgement, for example Kafka's multi-region from 4 to 3, and the "winner" changes. A scorecard makes the reasons visible so people can argue about them. It does not give a number that you must obey. When the totals are this close, the decision depends on things the table cannot measure: the team, the cost of leaving and what you give up.

> **Mini-challenge:** Ashok reads the scorecard and says, "A wins, 64 to 63. Done." What do you say?
>
> <details><summary>Answer</summary>
>
> One point is smaller than the error in the scoring. Also, the rows are not weighted by priority: a P2 row counts as much as a P0 row. If you count the P0 rows twice, the gap does not change: both score 32 on the P0 rows. For QuickCart, two things separate A and B. One is the operations work (2 against 5) with a platform team of four. The other is the time to production (about four months against two), with Black Friday nine weeks away. These decide it, and they point to B or the mixed design built on it.
>
> </details>

**What the table does not show:**
- Kafka's weakest area, **dead letters and retries**, is not a requirement, so it gets no score. But it is weeks of real work.
- Azure's weakest area, **delay**, uses 200 ms of a 1-second budget just to move messages, while PayGate also needs its part.
- RabbitMQ's strongest area, **routing**, gets no reward from any requirement here. That is a fair view of *this* problem, not of RabbitMQ.

### The recommendation: two brokers, deliberately

Neither single-product design is best, because QuickCart has **two kinds of traffic**.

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

**For QuickCart:**
- **The log is Event Hubs**, with its Kafka address where teams want Kafka clients. Nisha's team already runs it, it scores 5 on operations, and Capture keeps the 7-year history without a Connect cluster. If QuickCart ever needs full Kafka (Streams, Connect, CDC that uses compaction a lot), the managed next step is Confluent Cloud on Azure, not a self-hosted cluster.
- **The queue is Service Bus Premium** for every command that has an owner, retries or a time limit.
- **RabbitMQ stays only until NorthStar's command traffic moves** to Service Bus after Black Friday ([Chapter 10](#messaging-schemas) tells that story). Nothing new goes onto it. So the answer to the board is **from three to two, on purpose**.

> **Why Service Bus, and not Event Grid, for the commands?** `AllocateShipment` must wait until the warehouse is ready. Event Grid pushes at its own speed and gives up after 24 hours at most. It has no lock and no sessions. In Service Bus, the worker takes the next command when it's free, and you choose how long a message lives. **I'd change when** the message is only small news and a repeat does no harm. [Duel in detail](#why-events/h-event-grid-or-service-bus)

**The boundary rule**, one sentence that any engineer can use without asking:

> **Is it an event that many services watch, and that someone may replay? → the log (Event Hubs).**
> **Is it a command with one owner, retry rules and a dead-letter path? → the queue (Service Bus).**

Tested with real QuickCart messages:

| Message | Log or queue? | Why |
|---|---|---|
| `OrderPlaced` | **Log** | Five teams watch it; analytics replays it |
| `CapturePayment` | **Queue** | One owner, retries, must **never** be replayed |
| `InventoryLevelChanged` | **Log** | Many readers; can build a read model again |
| `AllocateShipment` | **Queue** | One owner, retries, dead-letter path |
| `PaymentCaptured` | **Log** | A fact that others react to |
| `RefundCustomer` | **Queue** | Money. One owner. Never replayed. |
| `SendOrderConfirmationEmail` | **Queue** | Scheduled, retried, dead-lettered |
| `ProductViewed` | **Log** | Very large stream; losing a few is acceptable |

**Special cases:**

- **A command that others want to watch.** Finance wants to see every `CapturePayment` to check the accounts. Do not put the command on the log. Let the payments service publish the **result**, `PaymentCaptured` or `PaymentFailed`, as a fact. Commands stay private; results become public.
- **A fact that one consumer must retry.** Shipping reads `OrderPlaced` from the log but needs retries and a dead-letter path for its own work. The bridge is made for exactly this: the fact stays on the log, and a command for shipping goes to a queue.
- **`OrderCancelled`.** It is in the past tense and many teams care, so it is a fact on the log. The **work** that it starts (`RefundCustomer`, `ReleaseStock`) is commands. One cancellation gives three messages on two brokers.

> **Aha!** **Facts in the past tense go to the log; commands go to the queue.** This rule is surprisingly reliable. It is also much easier to teach than any feature comparison.

**Four rules that keep a mixed design healthy:**
1. **The boundary is written down** and used without debate.
2. **One team owns the bridge.** It is the riskiest part of the design.
3. **The bridge copies and never moves**, and it is **idempotent** in both directions.
4. **Count the cost of two brokers honestly**: two runbooks, two upgrade plans, two sets of ways to fail.

| Good hybrid | Bad hybrid |
|---|---|
| One written rule that anyone can use | "Ask Arjun, he knows which one" |
| The bridge has an owner and tests | The bridge is a script written by a contractor |
| Both brokers monitored to the same level | One has dashboards, the other has only hope |
| A new message type has a clear home | Every new message type needs a meeting |
| Two brokers **chosen** | Two brokers **collected by accident** |

> **Boundary check:** Two brokers double some things that the diagram does not show. You get two identity setups, two sets of quotas and two upgrade calendars. You also get two places where a message can be "stuck". The mixed design is worth it only while the traffic really has two kinds. If the large streams shrink or move away, check again if one broker is now enough.

### If you must pick one

- **On Azure, and operations capacity is the hard limit** → **Candidate B**. It meets every P0. Accept the delay and the lock-in.
- **Moving freely or extreme scale is the hard limit** → **Candidate A** (managed Kafka if possible). Accept the dead-letter engineering and the people cost.
- **Neither** → **not C**. It fails two requirements that you cannot give up.

### Service level objectives

| SLO | Target | Error budget | Measured as |
|---|---|---|---|
| Order acceptance availability | 99.95% | \~21 min/month | Successful orders ÷ attempts |
| Order → payment authorised | p99 < 1 s | 1% over | End-to-end trace |
| Order → shipped notification | p99 < 5 min | 1% over | End-to-end trace |
| **Order loss** | **0** | **None** | Orders in the database compared with orders delivered or cancelled |
| **Duplicate charges** | **0** | **None** | Checking against PayGate's records |
| Analytics freshness | < 5 min | 5% over | Time of the newest data in the lake compared with event time |

The two SLOs (service level objectives, targets) with zero budget are **business promises**, not only engineering targets. Any failure gets an incident review, even a short one.

> **Boundary check:** No broker alone gives "order loss 0" or "duplicate charges 0". The outbox, idempotent consumers and a daily check that **proves** them give these two. This check would have found the lost orders of [Chapter 2](#messaging-delivery) days earlier.

### The honest cost method

Seema's real question was about money, so you gave her a **method**, not only a number:

> **Monthly cost = infrastructure + (people × loaded annual cost ÷ 12) + data transfer + storage growth**

Then you filled it in twice. You used the rough numbers from the source material's model of this exact workload. They are **indicative, July 2026; check with the Azure pricing calculator before you quote them**:

| | Self-hosted Kafka + Service Bus | Fully managed: Event Hubs + Service Bus |
|---|---|---|
| Infrastructure (brokers or Premium units, storage, transfer between regions, idempotency store, monitoring) | ≈ $29.8k | ≈ $33.9k |
| People | 1.5 engineers ≈ $18.75k | 0.25 engineers ≈ $3.1k |
| **Total** | **≈ $48.6k** | **≈ $37.0k** |

Self-hosted looks cheaper if you count only infrastructure, and that is the number in most spreadsheets. **When you add the people, the result is the opposite**, and the managed design reaches production about two months sooner.

**The Service Bus calculation mistake.** On the **Standard** tier you pay for each **operation**, not each message. One message through a topic with three subscriptions, all completed, is **1 send + 3 deliveries + 3 completions = 7 operations**.

Teams calculate Standard 5–10× too low because they count messages. For very large streams, the answer is **Premium's** fixed price per unit, or a log.

> **Boundary check:** The method is only as honest as the numbers you put in. "People" means the full cost of a person, on-call included. "Infrastructure" means capacity for the peak, unless you have planned dates to reduce it. All numbers here are only examples. The method stays true when prices change; the numbers do not.

| Cost driver | Risk | Control |
|---|---|---|
| Transfer between regions | Grows quietly with replication | Copy only what the other region needs |
| Data Lake growth | Seven years of data adds up | Lifecycle rules: hot → cool → archive storage |
| Service Bus operations (Standard) | Empty receives are also charged | Premium, or long polling |
| Messaging units | Grow in steps: 8 → 16 doubles the bill | Add consumers before you make the namespace bigger |
| Capacity sized for the peak | Sized for Black Friday, unused in February | Managed tiers scale by settings; plan dates to reduce |

### Building the backbone

**The method, in plain English:**
1. One **Event Hubs** namespace per region, with an event hub `orders` sized for peak parallel work. You cannot reduce partitions later, so size for next year's peak, not today's, inside the tier's partition limit. If 100k/sec needs more partitions than Premium allows per event hub, look at a Dedicated cluster or split the stream.
2. Turn on **Capture** to the Data Lake to keep 7 years of data.
3. One **Service Bus Premium** namespace per region, with **one queue per command**: sessions on the payment queue, duplicate detection on every queue and a sensible `MaxDeliveryCount`.
4. Every app uses a **managed identity** with the smallest data role: Event Hubs Data Sender/Receiver, Service Bus Data Sender/Receiver. **No connection strings.** Turn off local (SAS) sign-in.
5. Turn on **diagnostic settings** on the first day; you cannot add past data later.

**Special cases:**

- **The partition limit per event hub.** If the peak needs more partitions than the tier allows, more processing units do not help. Split the stream (for example clicks and orders in separate event hubs) or move to Dedicated.
- **Turning off local sign-in breaks old tools.** A forgotten script or partner connection with a SAS connection string stops working on the day `disableLocalAuth` goes live. First make a list of all callers.
- **Sessions are set when you create a queue**, like duplicate detection ([Chapter 2](#messaging-delivery)). To change your mind, you need a new queue and a move.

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

The bridge is the riskiest part of the design, so it gets the most care.

**An everyday example:** a clerk reads the morning newspaper and turns each important story into a work order. The clerk does not change or tear the newspaper; other readers still get their copy. If the clerk reads the same story twice, the work order number is the same, so the depot sees the duplicate.

**The method, in plain English:**
1. Read `orders` from Event Hubs with its **own consumer group** (`bridge`), and save positions in a **checkpoint store** in Blob Storage.
2. For each `OrderPlaced` event, create the commands that it needs (`CapturePayment`, `ReserveStock`).
3. Give every command a **deterministic** `MessageId`, such as `QC-20417:capture-payment`. Service Bus **duplicate detection** then drops a copy sent again inside its window. Consumers stay idempotent for later copies.
4. Set `SessionId = orderId` on queues with sessions, and copy the **correlation ID** from the event.
5. **Send first, save the checkpoint second.** If the bridge crashes between them, it sends again after restart. This is safe because of step 3. It is at-least-once by design.
6. An event that cannot be turned into a command (unknown version, bad data) goes to a **bridge-parked** queue with the reason, and the bridge **continues**. One bad event must never stop a partition.
7. **Copy, never move.** The bridge does not delete or change the log; other readers keep their own view.
8. Send metrics: lag per partition, commands sent, events parked.

Here is why "send first, checkpoint second" is safe, shown for one order with and without a crash:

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

> **Watch out!** The checkpoint counter above is shared between partitions. That is fine to show the idea but careless in production. Keep a counter **for each partition**, and also save a checkpoint on a timer, so a quiet partition does not go hours without one. Also, never let a failed send silently skip an event. The processor **does not retry a failed event for you**. The Service Bus client already retries temporary errors. If a send still fails after that, raise a loud alert and stop the processor, so it starts again from the last checkpoint. Deterministic IDs absorb the messages sent again.

> **Boundary check:** The bridge keeps the order of each order ID **inside** each command queue. This is because it sends one order's commands in log order with the same `SessionId`. It does not keep order **between** queues: `ReserveStock` can be processed before `CapturePayment`. A rule that covers both ("do not reserve until paid") belongs in a saga ([Chapter 8](#messaging-failures)), not in the bridge.

**Special cases:**

- **A parked event, and then the next ones.** Say `OrderPlaced` for an order is parked because it cannot be read. A later `OrderCancelled` for the same order still passes, and it creates commands for an order that nobody started. Consumers must accept this ([Chapter 2](#messaging-delivery)). When you fix a parked event, replay it before or together with the later ones.
- **The speed limit of the bridge.** The bridge is one consumer group, so its parallel work is limited by the number of partitions. If Service Bus gets slow, the bridge falls behind on every partition at the same time. Alert on bridge lag separately from the other readers of the log.
- **Throttling on the queue side.** When Service Bus throttles, the bridge's sends fail after the client's retries. Stopping the processor (as "Watch out" says) is right: the log keeps the events safely until the queue recovers.

> **Mini-challenge:** An engineer "simplifies" the bridge: it saves the checkpoint **before** it sends the commands, "so we never send anything twice". What happens if it crashes between the checkpoint and the sends?
>
> <details><summary>Answer</summary>
>
> The checkpoint already says that the event was handled. So after restart, the bridge skips it, and the commands are never sent. That order is never charged, reserved or shipped. It is a lost order, the one SLO with zero budget. Send first, save the checkpoint second, and let deterministic message IDs absorb duplicates. Duplicates are annoying; losses are an incident.
>
> </details>

> **Watch out!** Duplicate detection covers only its **time window**. Messages sent again after the window create real duplicates in Service Bus. This happens with a bridge restored from an old checkpoint, or a planned reprocessing. Consumer idempotency ([Chapter 2](#messaging-delivery)) is the real protection. Duplicate detection is only the cheap first filter.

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
  EH["Event Hubs"]
  KAF["Kafka, managed if possible"]
  SB["Service Bus"]
  RMQ["RabbitMQ"]
  Z -->|"no"| T
  Z -->|"yes"| Q1
  Q1 -->|"yes"| Q2
  Q1 -->|"no"| Q4
  Q2 -->|"yes"| LOG
  Q2 -->|"no"| Q3
  Q3 -->|"yes"| EH
  Q3 -->|"no"| KAF
  Q4 -->|"yes, on Azure"| SB
  Q4 -->|"yes, not on Azure"| RMQ
  Q4 -->|"no"| Q5
  Q5 -->|"yes, on Azure"| SB
  Q5 -->|"no"| RMQ
```

If your answers give **both** a log and a queue for different messages, you need the mixed design. Use the boundary rule.

> **Boundary check:** The tree assumes that you already decided the hard limits, such as "must run on our own servers" or "must not leave Azure". Apply those first. They remove branches before you start.

### The decision record

You ended the review with one page. It went into the code repo and into Seema's board papers:

| Question | QuickCart's answer |
|---|---|
| **We chose** | Event Hubs (the log) + Service Bus Premium (the queue). RabbitMQ is removed from the platform after NorthStar's move. |
| **Because** | Two kinds of traffic; both products are managed, so operations cost is near zero; Capture meets the 7-year retention; Service Bus gives sessions, scheduling and dead-lettering with no code |
| **We gave up** | Freedom to move (Service Bus is only on Azure); \~150 ms of the delay budget compared with RabbitMQ; full Kafka features (Connect, Streams) unless we add Confluent later; one fewer skill set to hire for |
| **We assumed** | A peak of 100k events/sec for 4 h; \~3k commands/sec; a platform team of 4; 7-year analytics |
| **Ordering unit** | Per order (`orderId` as partition key and `SessionId`) |
| **Idempotency key** | `{orderId}:{command}`, checked against a multi-region Cosmos DB store |
| **DLQ owner** | The team that owns each command queue; the bridge-parked queue belongs to the Platform team |
| **On-call** | Platform team for both brokers; one set of runbooks |
| **Cost at 3× volume** | Event Hubs processing units grow by settings; Service Bus from 8 to 16 messaging units is the step to plan for |
| **We will revisit if** | Constant volume grows 10×; we need Kafka Streams or Connect; we leave Azure; or everyone in the team that decided has left |
| **Leaving would cost** | The command side must be written again (Service Bus is only on Azure); the log side is a medium job (Kafka protocol) |

> **Boundary check:** A decision record protects the decision only if someone reads it when things change. "We will revisit if" needs a named owner and a calendar date. For example: Meera, the first Monday in February. If not, it becomes an old history document on the day it is merged.

> **Aha!** If the **"we gave up"** row is empty, the analysis is not finished. Every option costs something. A record that says otherwise has not been thought through.

Seema read it twice. "So we go from three to two, and we do not have to run either of the two."

"And we can tell you exactly what we gave up," Meera said.

Ashok had one more question. "And if we need Kafka later?"

"The log side already speaks Kafka's protocol," you said, "and the boundary rule tells us which messages move. It is in the record, under 'revisit if'."

### Production guardrails

Do the first two before anybody says a product name.

- [ ] **Question zero** asked and answered in writing: two or more real reasons for a broker.
- [ ] The **boundary rule** is one sentence, in the repo, with a table that sorts each message type.
- [ ] Every option was checked against the **hard limits first**; scores compare only the options that pass.
- [ ] The cost model includes **people**, transfer between regions and storage growth, and is calculated again at **3× volume**.
- [ ] The **bridge** has a named owner team, deterministic message IDs, send then checkpoint, and a parking path that never stops a partition.
- [ ] **Partition numbers** are sized for next year's peak; everyone knows that they cannot be reduced.
- [ ] **Managed identities and data roles** everywhere; local/SAS sign-in turned off.
- [ ] Both brokers have the **same level** of dashboards, alerts and runbooks ([Chapter 11](#messaging-operations)).
- [ ] The **decision record** includes "we gave up", "we assumed" and "we will revisit if".
- [ ] A **date to look again** is in the calendar (every year, or when volume changes 10×). Then nobody decides again in the middle of an outage.

---

## Hands-on lab

**Score your own system.** Take thirty minutes with a whiteboard or an empty page, and one real system that you work on.

1. **Question zero.** Tick the five "do you need a broker" statements for your system. If you tick fewer than two, write down what you would use.
2. **Sort ten real messages.** List ten message types of your system. For each, write **past tense or command**, **how many readers**, and **would replay be useful or dangerous**. Mark each one **log** or **queue**.
3. **Hard limits.** For each, mark what it removes. Must run on your own servers: Service Bus is out. Must replay: Service Bus alone is out. Peak above 50k/sec: RabbitMQ and Service Bus are out for that traffic. A team of two with no Kafka experience: self-hosted Kafka is out. Broker delay under 5 ms: RabbitMQ is in.
4. **The five questions.** Go through the decision tree for each kind of traffic that you found in step 2.
5. **Final check.** Can you name the on-call person? Do you know the broker's typical failure? Have you **calculated** (not guessed) the cost at 3× today's volume, with people? Do you know what leaving would cost?
6. **Fill in the decision record** table above for your system. Think especially about **"we gave up"**.

> **Mini-challenge:** Find one message in your system that is on the "wrong" broker today. It may be a fact stuck in a queue that someone wants to replay, or a command on a log with your own retry loop. Write a proposal of three lines to move it, and use the boundary rule as the reason.
>
> <details><summary>Answer</summary>
>
> A model answer from QuickCart's own history: "**Move** `RenderInvoicePdf` jobs from Kafka to a Service Bus queue. **Because** each one is a command with one owner and runs a long time. Each is retried and dead-lettered on its own. Our own retry topics copy what Service Bus already does. **Keep** an `InvoiceIssued` fact on the log for the teams that watch invoices." Your answer should name the message and the rule that it breaks today. It should also name what stays on the first broker.
>
> </details>

---

## Production war stories

All three systems worked well at first. The trouble came with a bill, a long job and a restart.

### The bill nobody saw coming

A team put product-view tracking, a typical very large stream, on **Service Bus Standard**, because "it's our messaging service". Standard charges for each **operation**. Every event went to a topic with four subscriptions, and consumers checked all the time, including empty receives.

Nobody calculated operations, only messages. Finance found the **five-figure monthly bill** months later in a cost review. The fix took a week: the clickstream moved to **Event Hubs**, and Service Bus returned to commands.

The lesson: **a very large stream on per-operation billing is a design mistake, not a price surprise.**

### The log that became a job queue

An early QuickCart test version created invoice PDFs from a **Kafka** topic. Creating a PDF took 30–90 seconds. Handlers often took longer than `max.poll.interval.ms`, so consumers were removed in the middle of work. The group **rebalanced**, the work was delivered again, and the consumer was removed again. Speed fell into a loop:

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

The team raised the poll interval twice. Then they started to build retry topics, a scheduler and a dead-letter tool. After three weeks, someone asked the right question: *"Is this a stream or a set of jobs?"* It was jobs.

They moved it to a Service Bus queue in two days, with retries and dead-lettering built in.

### The hybrid that nobody designed

Before the review, QuickCart already had a "mixed design": three brokers, no written boundary, and a bridge from RabbitMQ to Service Bus. A contractor wrote the bridge as a small console app on one VM.

When the VM was patched and restarted, the bridge did not start again, and shipment confirmations stopped for four hours. Nobody owned it, nobody monitored it, and only Arjun knew which messages went where. **On an architecture diagram, a good mixed design and a bad one look the same.** The difference is a written rule, an owner and tests.

---

## Interview corner

Say your answer aloud first. Does it start with the traffic, or with a product name?

**Q: Compare fan-out in Kafka, RabbitMQ and Service Bus.**
Kafka keeps one copy on disk, and each consumer group reads it with its own offset. So the eleventh reader is almost free. RabbitMQ writes a full copy into every bound queue, and Service Bus keeps a separate copy for each subscription. With those two, "we may add consumers later" is a real capacity decision. More in the [foundational bank](#messaging-interview-foundational).

**Q: When would you choose Service Bus over Kafka?**
Choose it on Azure when you do not want to run brokers. It suits business workflows and streams that are not very large. It suits you when you need sessions, scheduling, TTL per message or filters in the broker. It suits medium speed and a small team. Say the deal-breaker first: if anyone needs to process the events again later, Service Bus alone is out. Use it together with Event Hubs.

**Q: Compare the cost of the options honestly at high volume.**
Use a method, not a vendor's number. Add infrastructure + people + transfer + storage growth, and calculate again at 3× volume. Everyone forgets people: a serious self-hosted Kafka setup costs a large part of an engineer. That usually changes the result of a comparison that counts only infrastructure. On Service Bus Standard, count **operations**, not messages. See the [production bank](#messaging-interview-production).

**Q: When would you deliberately run two brokers, and how do you stop it becoming a mess?**
Do it when the system has two kinds of traffic. One is a very large stream (many readers, replay). The other is commands (one owner, retries, dead-lettering). Then use four rules. Write the boundary in one sentence. One team owns the bridge. The bridge copies, never moves, and is idempotent. Count the cost of two brokers honestly. The [principal bank](#messaging-interview-principal) has follow-up questions on how the bridge can fail.

**Q: Is Event Hubs "managed Kafka"?**
It is **compatible with the Kafka protocol**: most Kafka clients can connect, produce and consume. But it is not the Kafka project. It has no managed Connect or Streams, and some features (compaction, transactions) depend on the tier or are in preview, so check the current feature list. For full Kafka on Azure without running it yourself, Confluent Cloud is the managed choice.

---

## Check your understanding

1. Name the three promises a broker can make, with one product for each.

<details><summary>Answer</summary>

The log (Kafka, Event Hubs): history that many readers can read again. The queue (Service Bus): one owner for each job, retries and dead-lettering. The router (RabbitMQ exchanges, Event Grid): copies by rules.

</details>

2. A team has 60 messages a second and one consumer. What do you ask first?

<details><summary>Answer</summary>

Question zero: do they need a broker at all? At that volume with one reader, a database table that a worker checks is often the simpler answer.

</details>

3. Why does keeping analytics data for seven years rule out Service Bus as the only broker, whatever its TTL?

<details><summary>Answer</summary>

Service Bus deletes a message when it is completed, and it has no replay. TTL only limits how long a message that nobody has consumed waits.

</details>

4. One message goes through a Service Bus Standard topic with three subscriptions, and all complete it. How many paid operations?

<details><summary>Answer</summary>

Seven: one send, three deliveries and three completions. Count operations, not messages.

</details>

5. `RefundCustomer`: log or queue? `PaymentCaptured`?

<details><summary>Answer</summary>

`RefundCustomer` is a command with one owner that must never be replayed: queue. `PaymentCaptured` is a fact in the past tense that others react to: log.

</details>

6. The bridge crashes after it sends commands but before it saves the checkpoint. What happens at restart, and why is it safe?

<details><summary>Answer</summary>

It reads again from the last checkpoint and sends the same commands with the same deterministic `MessageId`s. Duplicate detection drops them inside its window, and idempotent consumers handle the rest.

</details>

## Key takeaways

- A broker makes one of three promises: **log** (history that you can read again), **queue** (one owner, retries, dead-letter) or **router** (copies by rules). Name the promise before you name a product.
- Most large systems have **two kinds of traffic**. **Facts in the past tense go to the log; commands go to the queue.**
- Ask **question zero** first: below \~100 messages a second with one consumer, a database table is a good queue.
- **Hard limits remove options; scores only compare the ones left.** Keeping 7 years rules out Service Bus alone; 100k/sec rules out RabbitMQ alone.
- **Team, scale and cost of leaving** matter more than feature tables. Choose what your team can debug at 3 AM.
- Count **people** in the cost, and on Service Bus Standard count **operations**, not messages.
- "Azure-native" means **Event Hubs + Service Bus** (+ Event Grid for resource events, Storage Queues for simple work), not one product.
- A mixed design is good only with a **written boundary, an owned and idempotent bridge, and an honest operations cost**.
- QuickCart's answer: **from three brokers to two, on purpose**, with what it gave up written down.

---

## Next steps

- [Chapter 4 · Azure Service Bus, the enterprise workhorse](#messaging-service-bus)
- [Chapter 5 · Kafka and Event Hubs, the replayable firehose](#messaging-kafka)
- [Chapter 6 · RabbitMQ, the smart router](#messaging-rabbitmq)

## Sources

- Microsoft Learn: Compare Azure messaging services (Event Grid, Event Hubs, Service Bus). Storage Queues compared with Service Bus queues. Service Bus Premium and messaging units. Service Bus Geo-Disaster Recovery and Geo-Replication. Event Hubs features, tiers and quotas; Event Hubs for Apache Kafka; Event Hubs Capture. Event Grid delivery and retry. Links: [learn.microsoft.com/azure/service-bus-messaging](https://learn.microsoft.com/azure/service-bus-messaging/), [learn.microsoft.com/azure/event-hubs](https://learn.microsoft.com/azure/event-hubs/), [learn.microsoft.com/azure/event-grid](https://learn.microsoft.com/azure/event-grid/)
- Azure Architecture Center: asynchronous messaging options; choosing a messaging service: [learn.microsoft.com/azure/architecture](https://learn.microsoft.com/azure/architecture/)
- Azure pricing calculator, for current Event Hubs and Service Bus prices: [azure.microsoft.com/pricing/calculator](https://azure.microsoft.com/pricing/calculator/)
- Apache Kafka documentation: design, consumer groups, delivery semantics: [kafka.apache.org/documentation](https://kafka.apache.org/documentation/)
- Confluent Cloud on Azure (Azure Native ISV service): [learn.microsoft.com/azure/partner-solutions/apache-kafka-confluent-cloud](https://learn.microsoft.com/azure/partner-solutions/apache-kafka-confluent-cloud/)
- RabbitMQ documentation: exchanges, quorum queues, streams: [rabbitmq.com/docs](https://www.rabbitmq.com/docs)
- Martin Kleppmann, *Designing Data-Intensive Applications*, chapter 11 (logs vs message brokers).
- Gregor Hohpe and Bobby Woolf, *Enterprise Integration Patterns* (message channel, router, dead letter channel).
- Michael Nygard, "Documenting Architecture Decisions" (the ADR format).
