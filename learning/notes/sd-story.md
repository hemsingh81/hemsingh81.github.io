---
title: The PulseStream story
track: System Design
date: 2026-12-01
summary: The premise, the cast, the growth from 100 users on one server to 100 million daily users, and the map of every chapter in a story-driven system design masterclass on Microsoft Azure.
---

A small bakery has one oven, and on a normal morning that's plenty. Then one Sunday the queue goes round the corner. The baker looks at the oven, then at the queue, and asks: what do I buy first? Software teams stand in front of the same question. After this page, you can find the chapter that answers it for your problem, and choose a study path that fits your time.

## Learning objectives

After reading this page, you'll be able to:

- Explain what PulseStream does and how it grows.
- Find the chapter that solves a given problem.
- Choose a study path that fits your goal and time.
- Name the main Azure services you'll meet.

## In short

This section teaches **system design** (planning how a software system is built) the way you learn it at work. You solve one painful problem at a time.

- You follow **PulseStream**, an app for social media and shopping.
- It grows from **100 users on one virtual machine** (a computer inside the cloud) to **100 million daily active users** across the world.
- Every chapter starts with a crisis. The crisis shows why you need a new idea.
- Then the chapter explains the idea in plain English and compares the good and bad points.
- Last, it builds the idea on **Microsoft Azure** (Microsoft's cloud) with real settings and C# code.

> **Related tracks:** [Azure Services Field Guide: The HorizonCloud story and Azure service map](#azs-story); [Databases in Depth: The ShopScale story and cross-link map](#db-story); [Observability and SRE: The PulsePay story and cross-link map](#sre-story).

## Words you need

| Word | Simple meaning |
|---|---|
| Architecture | The main parts of a system and how they connect |
| Server | A computer that answers requests from users |
| Request | One call from a browser or app to the server |
| Virtual machine (VM) | A computer inside the cloud that you rent |
| CPU | The part of a computer that does the work |
| Database | Where the app saves its data |
| Cache | A small, fast copy of data that is used often |
| Load balancer | A part that shares requests between many servers |
| Latency | How long one request takes |
| Traffic spike | A sudden, big jump in requests |
| Trade-off | What you lose to get something else |
| Estimate | A quick, rough calculation |
| Bottleneck | The one part that slows everything else |
| Region | A group of cloud data centres in one area |

## Launch week: one server, three people and a lot of hope

It is 11:40 p.m. on a Thursday in a small rented office in Pune. There are three laptops and one whiteboard. The pizza box has been empty for two hours.

**Meera**, co-founder and CTO (head of technology), is watching one graph on one screen. It shows the CPU of one virtual machine in one Azure region.

That one machine runs everything PulseStream does:

- the web app;
- the API (the part that other programs call);
- the database;
- the uploaded videos;
- the background jobs (work that runs without a user waiting).

Meera built most of it herself in four months.

**Rajesh**, co-founder and CEO (head of the company), is on the phone with a creator called **Priya**.

- Priya has 9,000 followers on another platform.
- She sells hand-painted sneakers.
- She has agreed to try something new: a **live shopping stream**.
- Viewers watch her paint a pair. They can buy it the second she finishes.

Rajesh calls this sale a "Drop".

**Amit**, engineer #1, is on the floor with his laptop on a cushion. He is fixing a bug in the comment box.

And **you** have just joined as PulseStream's founding architect (the first person who designs the system). Everyone else is busy with today's problems. Your job is to think about tomorrow.

"How many people are on?" Rajesh asks, covering the phone.

Meera looks at the dashboard. "Ninety-four. Ninety-seven. A hundred and three."

Rajesh grins. "A hundred people! Priya, you hear that? We have a *crowd*."

At 11:52 p.m., Priya starts painting. At 11:58 p.m., someone shares the stream link in a group of sneaker collectors. The group has 40,000 members.

At 11:59 p.m., the CPU graph goes from 12% to 100% and stays there. Comments stop loading. The video stops moving. The "Buy" button keeps spinning.

Amit looks up from the floor. "Is it me, or is everything slow?"

It is not only him. Every viewer's browser asks the server for new comments **every second**.

- 2,000 browsers × 1 request per second = 2,000 requests per second.
- One machine gets all of them. It was fine at 50.
- The database is on the same disk as the video files.
- So each new comment must wait behind a 200 MB video upload.

Follow the comments and the videos down to the bottom. They meet at one disk:

```mermaid
flowchart TB
  V["2,000 browsers<br/>each asks for new comments every second"]
  subgraph BOX["One virtual machine runs everything"]
    APP["Web app and API<br/>comfortable at 50 requests per second"]
    DB["Database"]
    VID["Uploaded video files"]
    DISK["One shared disk"]
    APP --> DB
    APP --> VID
    DB --> DISK
    VID --> DISK
  end
  V -->|"2,000 requests per second"| APP
  DISK -->|"comment writes wait behind 200 MB uploads"| OUT["CPU from 12% to 100%<br/>comments stop, video freezes, Buy spins"]
```

Meera restarts the app. It works for ninety seconds, then fails again. The Drop sells exactly one pair of sneakers. The buyer pays twice for it.

At 1:30 a.m., the four of you sit around the whiteboard. Rajesh deserves credit, because he is still smiling. "So," he says. "The good news is people *want* this."

Meera turns to you. "The bad news is this. Next time Priya goes live, it will not be 2,000 people. It will be 20,000. Then 2 million. What do we build?"

You pick up a marker. This section answers her question, one crisis at a time.

> **Aha!** System design is not about drawing the "perfect" architecture on day one. That design would have cost PulseStream a lot of money and taken a year to build. The company would have closed before launch. **Good system design is many decisions of the right size.** You make each one when a real problem shows you need it.

## The premise

**PulseStream** is an app for social media and shopping:

- **Creators** post short videos and run live shopping **Drops**. A Drop is a limited number of items sold during a live stream.
- **Viewers** follow creators, watch videos, comment, send direct messages and buy. They also scroll a personal **home feed** (their list of posts) and get **notifications** (alerts).
- **PulseStream Local** comes later. It shows pop-up shops (short-term shops) and events near you.

In this section, PulseStream grows from 100 users on one server to **100 million daily active users (DAU)** on five continents. At each stage of growth, something breaks. For example, at 2,000 viewers it's one shared disk. Later, it's a whole Azure region.

"Couldn't we just build a small shop?" Amit asks at the whiteboard.

"We could," you say. "But look at Priya's evening. She sent a video, people commented, and one pair was sold and paid twice. That's three hard problems before midnight."

So this kind of app has **every hard problem in one product**:

| PulseStream feature | The system design problems hiding inside it |
|---|---|
| Short videos | Large uploads, blob storage (storage for big files), transcoding (changing video format), CDNs (servers near users), bandwidth costs |
| Live streams and comments | Real-time (instant) connections, WebSockets, fan-out (sending one message to many people) to millions |
| Home feed | Read-heavy traffic (mostly reading), caching, fan-out on write vs read, ranking |
| Celebrity creators | Hotspots, hot partitions (one busy part of the data), cache stampedes, the "celebrity problem" |
| Drops (flash sales) | Huge traffic spikes, keeping stock counts correct, rate limiting, selling more than you have |
| Payments | Idempotency (safe to repeat), "exactly once" that is not really exact, transactions across many systems |
| Direct messages | Message order, delivery receipts, presence (who is online), offline sync |
| Search | Inverted indexes, relevance (best match first), typo tolerance |
| Notifications | Delivery on many channels, removing duplicates, user preferences |
| Global users | Many regions, data residency (where data must stay), latency, disaster recovery |
| PulseStream Local | Geospatial indexes (search by map location), proximity (nearby) search |

If you can design PulseStream, you can design almost anything an interviewer asks for.

## Why a story?

You have probably read system design material like this: "**Consistent hashing** is a method that places keys on nodes around a ring…" Three pages later, you can repeat the definition. But you still do not know *when you would need it*.

Real engineers do not learn that way. They learn consistent hashing on the night they add a fourth cache server. 75% of the cached items are suddenly not found, and the database fails. After that night, they never forget it.

So every chapter here follows the same steps, and the **problem always comes first**:

1. **The scaling crisis.** Something real breaks when the number of users grows. You feel the problem first.
2. **The core mechanism.** How the fix works inside, in plain English, with examples, numbered steps and diagrams.
3. **Trade-offs and alternatives.** Why and when to use it, and when *not* to use it. Its good points, bad points and hidden costs. This is the part interviewers really score.
4. **The Azure blueprint and code.** The real Azure services, settings and C# that build it.

> **Watch out!** Strong engineers often fail system design interviews for one reason. It is not missing knowledge. They **name a technology without the trade-off**.
>
> - Weak answer: "We will use Kafka."
> - Strong answer: "We will use a log that can be replayed, like Event Hubs. Three different teams must read the same events, each at its own speed. We accept a delay of a few seconds for that."
>
> The story trains you to always give the second kind of answer.

## Meet the cast

These are the people who appear in the chapters. Each one has a fixed role.

| Name | Fixed role |
|---|---|
| **Meera** | Co-founder and CTO |
| **Rajesh** | Co-founder and CEO; starts the campaigns and Drops that cause many of the crises |
| **Amit** | Backend engineer #1; later leads the Core Platform team |
| **Nisha** | Database and data engineer; joins in Part II (Chapter 4) |
| **Suresh** | SRE lead; joins in Part III (Chapter 7) |
| **Ritu** | Network and edge engineer; joins in Chapter 1 |
| **Priya** | Celebrity creator (in the end, 40 million followers). She causes the hotspots and stampedes. |
| **Raju** | A normal PulseStream user in Pune; the everyday user in examples |
| **You** | PulseStream's founding architect, later principal (most senior) architect. The story calls you "you". |

The engineers do not all arrive at once. This shows who is in the team at each stage of the story:

```mermaid
timeline
  title Who joins PulseStream, and when
  Launch week : Meera, CTO : Rajesh, CEO : Amit, engineer number 1 : You, founding architect
  Chapter 1 : Ritu joins for network and edge
  Part II, Chapter 4 : Nisha joins for databases and data
  Part III, Chapter 7 : Suresh joins as SRE lead
```

A few things to know about them:

- **Meera** asks two questions about every design: "What breaks first?" and "What does it cost when we are 10× bigger?"
- **Rajesh** is very good at marketing, and he often causes traffic spikes. If a chapter starts with a sudden jump, Rajesh probably launched something.
- **Amit** writes most of the early code. He is fast and practical. He does not like extra complexity without a clear reason. He is often right.
- **Nisha** joins when the database becomes the bottleneck. She thinks in indexes, query plans (how the database runs a query) and partition keys.
- **Suresh** joins when reliability becomes a problem for the whole company. He talks about error budgets (how much failure is allowed) and SLOs (reliability targets).
- **Ritu** joins in Chapter 1, when users far from the server complain. She looks after DNS, the CDN and everything at the edge (close to users).
- **Priya** is not an engineer, but she is the most important "load test" in the story. Each time she goes live, the team learns something about the system.
- **Raju** helps us remember the user. "Raju opens the app" means any normal user, doing normal things, who only wants it to work.

## The growth timeline

Read only the column "The crisis" first, from top to bottom. Every line is a bad evening for somebody. The last column tells you where it gets repaired.

| Milestone | Users | Engineering team | Architecture at this point | The crisis | Chapter |
|---|---|---|---|---|---|
| Launch | 100 → 1K | 3 | One VM in one region runs everything | Users far away wait 3+ seconds. A 24-hour DNS TTL (how long an address is remembered) leaves users on the old server. Asking for live comments again and again overloads the machine. | [Ch 1 · Networking, DNS, CDNs and the edge](#sd-networking) |
| Month 6 | 1K → 10K | 4 | Separate database; app on 2–3 servers | The single server dies during a stream. Round robin (taking turns) plus long-lived WebSockets overloads one server. | [Ch 2 · Load balancers, proxies and gateways](#sd-load-balancing) |
| Month 11 | 10K → 100K | 6 | Several app servers behind a load balancer, with autoscale (adding servers automatically) | A popular video starts autoscale, and users get logged out. Sticky sessions (one user always on one server) overload one server. | [Ch 3 · Scaling out and statelessness](#sd-scaling) |
| Year 2, early | 100K → 1M | 12 | App servers that keep no user data, one big database | Database CPU at 100%. Replicas (copies) cause "I posted but cannot see my post". At 5M, Priya's shard (piece of the data) becomes a hotspot. | [Ch 4 · Replication, partitioning and sharding](#sd-replication-sharding) |
| Year 2, spring | 1M → 3M | 25 | Replicas and shards | Like counts and analytics (usage data) events in the same relational database (tables with rows) slow everything down | [Ch 5 · SQL vs NoSQL and storage engines](#sd-storage-engines) |
| Year 2, autumn | 3M → 10M | 40 | Several kinds of storage | A cache stampede when Priya posts. Many cache items expire together at midnight. Bots (automatic programs) ask for IDs that do not exist. | [Ch 6 · Distributed caching](#sd-caching) |
| Year 3 | 10M → 20M | 70 | Caches, queues, zones | The network breaks between zones. Like counts and stock counts do not match. | [Ch 7 · CAP, PACELC and consistency models](#sd-consistency) |
| Year 3, summer | 20M → 40M | 110 | Many services | Bots and a retry storm (too many repeat requests) during a Drop. A slow payments service slows the whole API. | [Ch 8 · Rate limiting and fault tolerance](#sd-resilience) |
| Year 3, later | 40M → 60M | 180 | Everything sharded | The same ID appears twice after sharding. Two schedulers both run the job that pays creators. Comments appear in the wrong order. | [Ch 9 · IDs, locks, consensus and clocks](#sd-coordination) |
| Year 4 | 60M → 80M | 250 | Global, but one main region | Video uploads through API servers use all the bandwidth. `LIKE '%…%'` search takes too long. Analytics slows down the live system. | [Ch 10 · Blobs, search and data pipelines](#sd-data-pipelines) |
| Year 4, later | 80M → 100M DAU | 320 | Main region plus a backup region | A whole region fails during a global Drop. Failover (switching to backup) is too slow. Two regions save different values. | [Ch 11 · Multi-region and disaster recovery](#sd-multi-region) |
| Year 5 | 100M DAU | 400 | Many regions, all active | Six products built at full size | [Case studies 1–6](#sd-case-url-shortener) |

> **Aha!** See how the team grows **together with** the architecture.
>
> - At 100 users, three people cannot run 40 microservices (small separate services), and they should not try. Each of them would look after about 13 services, and nobody would fix the comment box.
> - At 100 million users, 400 engineers cannot all work in one codebase.
>
> **The system and the company grow together.** This is one of the most important ideas in system design. Interviewers for very senior (staff) roles ask about it.

## How the architecture evolves

Each box below is a stage of the company, not one part of the system. The words on the arrows matter most: they say what broke. For example, one server became two or three because the only one died during a stream.

```mermaid
flowchart TB
  subgraph S1["Stage 1 · 100 users"]
    A1["One VM<br/>web, API, database, files"]
  end
  subgraph S2["Stage 2 · 10K users"]
    A2["Load balancer<br/>+ stateless app servers<br/>+ separate database"]
  end
  subgraph S3["Stage 3 · 1M users"]
    A3["Read replicas<br/>+ Redis cache<br/>+ autoscaling app tier"]
  end
  subgraph S4["Stage 4 · 10M to 60M users"]
    A4["CDN at the edge<br/>+ sharded databases<br/>+ queues and event streams"]
  end
  subgraph S5["Stage 5 · 100M DAU"]
    A5["Multi-region active-active<br/>+ global routing<br/>+ per-region cells"]
  end
  A1 -->|"one server is a single point of failure"| A2
  A2 -->|"the database becomes the slowest part"| A3
  A3 -->|"one database and one region are not enough"| A4
  A4 -->|"one region failing takes everyone down"| A5
```

Every arrow is a crisis. Every crisis is a chapter.

## A preview of the destination

> [!NOTE]
> It is fine if many boxes mean nothing to you now. Each chapter adds a few of them.

By the end of Chapter 11, PulseStream looks like the picture below. By then, you can say why each box exists, what it costs, and what you would do without it.

```mermaid
flowchart TB
  subgraph EDGE["Edge"]
    DNS["Azure DNS"]
    AFD["Azure Front Door<br/>global edge, CDN cache, WAF"]
  end
  subgraph REGION["Each region: identical cell"]
    APIM["API Management<br/>auth, rate limits"]
    SVC["Services on Container Apps and AKS<br/>feed, post, video, Drops, chat, notify, search"]
    RT["Web PubSub<br/>live comments and chat"]
    subgraph ASYNC["Async"]
      EH["Event Hubs<br/>events and analytics"]
      SB["Service Bus<br/>commands and workflows"]
    end
    subgraph DATA["Data"]
      REDIS["Azure Managed Redis<br/>cache, counters, rate limits"]
      COSMOS["Cosmos DB<br/>multi-region writes"]
      SQL["Azure SQL Hyperscale<br/>orders and payments"]
      BLOB["Blob Storage + AI Search<br/>videos and search index"]
    end
  end
  OBS["Azure Monitor + Application Insights<br/>traces, metrics, SLOs"]
  DNS --> AFD --> APIM --> SVC
  AFD --> RT
  SVC --> ASYNC
  SVC --> DATA
  SVC -.->|"telemetry"| OBS
```

The **"each region: identical cell"** box (a cell is a full copy of the system) is the big idea of Chapter 11. PulseStream runs the same set of services in several Azure regions. Front Door sends each user to the nearest healthy one. The data layer keeps the regions in step.

> **Watch out!** This diagram is where you **end**, not where you start. Do not draw this for a new company with 100 users. That is the most expensive mistake in system design: **building for a size you do not have**.
>
> Meera's rule: "Every box on that diagram must be paid for by a crisis we have really had, or one we can prove is coming."

## The master table of contents

Do you have a problem at work right now? Then look for it in the middle column of the table, "The crisis that opens it", and start there. First, the parts on one map:

```mermaid
mindmap
  root((PulseStream system design))
    Story and Numbers
    Part I Front door and compute
      Networking and the edge
      Load balancing
      Scaling out
    Part II Data at scale
      Replication and sharding
      Storage engines
      Caching
    Part III Theory and reliability
      Consistency
      Rate limiting and resilience
      IDs, locks and clocks
    Part IV Advanced architectures
      Blobs, search and pipelines
      Multi-region
    Part V Six case studies
    Part VI Interview bank
```

| Page | The crisis that opens it | What you'll own after reading |
|---|---|---|
| [The PulseStream story](#sd-story) | Launch week fails at 2,000 viewers | The cast, the timeline, the map (you are here) |
| [Numbers every engineer should know](#sd-numbers) | Meera's quick maths saves launch day | Latency numbers, powers of two, availability nines (99.9% and so on), quick estimates, four worked PulseStream estimates |
| **Part I · Front door and compute (100 → 100K)** | | |
| [Ch 1 · Networking, DNS, CDNs and the edge](#sd-networking) | Users on other continents wait 3 seconds. A DNS TTL leaves users on an old server. Polling (asking again and again) overloads the server. | How a request travels: DNS, anycast, TCP and TLS handshakes (setup steps), HTTP/2 and HTTP/3, WebSockets vs SSE vs long polling, CDN and edge caching with Azure DNS and Front Door |
| [Ch 2 · Load balancers, proxies and gateways](#sd-load-balancing) | The only server dies during a stream | L4 vs L7, ways to share requests (round robin to consistent hashing), health checks, TLS termination (ending the secure connection), reverse proxies, API gateways, BFFs with Load Balancer, Application Gateway and APIM |
| [Ch 3 · Scaling out and statelessness](#sd-scaling) | Autoscale logs everyone out | A bigger machine vs more machines, moving login data off the server, why sticky sessions hurt, autoscale rules on App Service, VM Scale Sets and Container Apps |
| **Part II · Data at scale (100K → 10M)** | | |
| [Ch 4 · Replication, partitioning and sharding](#sd-replication-sharding) | Database at 100% CPU; then Priya's busy shard | One leader, many leaders or no leader; slow copies and reading your own writes; shard keys, hotspots, consistent hashing with virtual nodes; Azure SQL Hyperscale and Cosmos DB partitions |
| [Ch 5 · SQL vs NoSQL and storage engines](#sd-storage-engines) | Likes and analytics slow the relational database | Relational, document, key-value, wide-column, graph and time-series databases; B-trees vs LSM-trees, WAL, indexes, Bloom filters |
| [Ch 6 · Distributed caching](#sd-caching) | Stampede, avalanche and penetration (three cache failures) | Cache-aside, read-through, write-through, write-behind, refresh-ahead; eviction (removing old items); handling cache failures with Azure Managed Redis |
| **Part III · Distributed theory and reliability (10M → 100M)** | | |
| [Ch 7 · CAP, PACELC and consistency models](#sd-consistency) | A network break makes counts differ | CAP and PACELC in plain words, CP vs AP, the range of consistency levels, quorums (R + W > N), Cosmos DB consistency levels |
| [Ch 8 · Rate limiting and fault tolerance](#sd-resilience) | Bots and a retry storm during a Drop | Token bucket, leaky bucket, fixed and sliding windows, shared limits with Redis; timeouts, retries with jitter (random delay), circuit breakers, bulkheads, load shedding (refusing some requests) |
| [Ch 9 · IDs, locks, consensus and clocks](#sd-coordination) | Duplicate IDs and a double payment | UUIDs vs auto-increment vs Snowflake vs ULID; shared locks, leases and fencing tokens; choosing a leader; the basic idea of Raft and Paxos; clock drift, Lamport and vector clocks |
| **Part IV · Advanced architectures** | | |
| [Ch 10 · Blobs, search and data pipelines](#sd-data-pipelines) | Uploads overload the API; search takes too long | SAS tokens (temporary access keys) and uploads in small parts to Blob Storage; inverted indexes and Azure AI Search; batch vs stream processing with Event Hubs, Stream Analytics and Databricks |
| [Ch 11 · Multi-region and disaster recovery](#sd-multi-region) | A region fails during a global Drop | RPO and RTO, active-passive vs active-active, last-write-wins and CRDTs, Front Door and Traffic Manager, Cosmos DB multi-region writes |
| **Part V · Case studies at 100M DAU (Chapter 12)** | | |
| [Case 1 · URL shortener and rate limiter](#sd-case-url-shortener) | Share links at 100M DAU | Making short IDs, redirects at the edge, a shared rate limiter from start to end |
| [Case 2 · Global flash-sale checkout](#sd-case-flash-sale) | 5 million people, 10,000 sneakers, 10 seconds | Waiting rooms, safe stock updates, no overselling, checkout through a queue |
| [Case 3 · Notifications and news feed](#sd-case-news-feed) | Priya posts to 40 million followers | Fan-out on write vs read, the mix of both, ranking, notifications on many channels |
| [Case 4 · Chat and presence](#sd-case-chat) | DMs (direct messages) that must never arrive in the wrong order | Real-time messaging, receipts, presence, group chats, offline sync |
| [Case 5 · Video upload and streaming](#sd-case-video) | A million uploads a day | Uploads in parts, video format conversion, video quality that changes with network speed, CDN delivery |
| [Case 6 · Proximity search](#sd-case-proximity) | "Pop-up shops near me" | Geohashes, quadtrees, map-location indexes on Azure |
| **Part VI · Interview bank (Chapter 13)** | | |
| [The 45-minute system design interview](#sd-interview-framework) | You cannot think when asked to "Design YouTube" | A method you can reuse: requirements, estimates, API, data model, overall design, detailed parts, closing |
| [Interview · Tier 1](#sd-interview-tier1) | | Main building blocks: questions, model answers and follow-ups |
| [Interview · Tier 2](#sd-interview-tier2) | | Hard cases in scaling, storage and distributed systems |
| [Interview · Tier 3](#sd-interview-tier3) | | Staff and principal level architecture and failure cases |

## How every chapter works

"I like the code," Amit says. "Can I jump over the bad evening?"

"You can," you say. "Every chapter from 1 to 11 has the same layout, so you find the code at once. But then somebody asks why we need a second server. What do you answer?"

Amit looks at the one graph on the screen. "That it was 11:59 p.m."

| Section | What it does | Why it's there |
|---|---|---|
| **In short** | Two to four lines: the problem and the answer | So you can read the section quickly in a minute |
| **The scaling crisis** | A real incident at a real stage, with times, numbers and talk between people | So you feel *why* the idea exists before you learn *what* it is |
| **The core mechanism in plain English** | How it works inside, with examples, numbered steps and diagrams | Understanding is better than memorising. You can rebuild what you understand. |
| **Trade-offs and alternatives** | Why, when to use, when not to, good points, bad points, hidden costs | This is what makes a senior answer different from a junior one |
| **The Azure blueprint and code** | Exact Azure services, settings, C# and a safety checklist | So you can build it on Monday, not only talk about it |
| **Back-of-the-envelope** | A short worked estimate for the chapter's topic | Numbers turn opinions into decisions |
| **Production war stories** | Short stories of real system failures and their lessons | You learn from them without making the same mistake |
| **Interview corner** | Quick questions with short answers | Practice while the idea is fresh |
| **Key takeaways and sources** | The few things to remember, and where to learn more | Help for your memory and more reading |

You will also see these boxes everywhere:

> **Aha!** The point that makes the idea clear.

> **Watch out!** The mistake most people make.

> **Try this yourself:** A small experiment you can run on your laptop or in an Azure subscription.

> **Production war story:** What happened when someone got it wrong.

> **Mini-challenge:** A question to test yourself before you move on.

## How to study this section

"Which chapter can I leave out?" Rajesh asks. He has ten minutes, as always.

"It depends on what you need," you say. "For an interview, you talk and draw from the first day. For your work, you read one crisis and try it. But nobody leaves out the numbers page."

> [!TIP]
> If you're new to system design, read the pages in order and don't skip the numbers page.

Not sure which path is right for you? Choose one like this:

```mermaid
flowchart TB
  Q1{"Interview in about three weeks?"}
  Q1 -->|"yes"| P2["Path 2<br/>interview in three weeks"]
  Q1 -->|"no"| Q2{"Already know the theory,<br/>need the Azure mapping?"}
  Q2 -->|"yes"| P3["Path 3<br/>Azure blueprint and trade-offs sections, then case studies"]
  Q2 -->|"no"| Q3{"Want a fixed weekly schedule?"}
  Q3 -->|"yes"| P6["Six-week plan<br/>about an hour a day"]
  Q3 -->|"no"| P1["Path 1<br/>read in order at your own pace"]
```

### Path 1: Learn system design from zero

Read in order. Do not skip the "Numbers" page. Every later chapter uses it.

1. [The PulseStream story](#sd-story) → [Numbers every engineer should know](#sd-numbers)
2. Part I, Chapters 1–3 (one per sitting)
3. Part II, Chapters 4–6
4. Part III, Chapters 7–9
5. Part IV, Chapters 10–11
6. Case studies 1–3, then 4–6
7. [The interview framework](#sd-interview-framework), then the three tiers

### Path 2: Interview in three weeks

The column "Practise" is the harder half. For example, five questions a day out loud means that you hear yourself stop in the middle of an answer. That's the place to read again.

| Week | Read | Practise |
|---|---|---|
| 1 | [Numbers](#sd-numbers), Chapters 1–6, [the interview framework](#sd-interview-framework) | Tier 1 questions out loud, 5 a day; one estimate a day from the Numbers page |
| 2 | Chapters 7–11, case studies 1–3 | Tier 2 questions; redraw each case-study architecture from memory in 20 minutes |
| 3 | Case studies 4–6, re-read your weakest chapters | Tier 3 questions; two full mock interviews (45 minutes each) with a friend or a timer |

> **Try this yourself:** After each case study, close the page. Set a 35-minute timer. Design the same system on paper using the interview framework. Then compare. What you missed is your study list for the week.

### Path 3: Azure architect refresher

You already know the theory and want to see it on Azure. Read the **"Azure blueprint and code"** and **"Trade-offs"** sections of every chapter. Then read the case studies. Keep the [Azure service map below](#h-the-azure-services-you-ll-meet) open while you read.

### A six-week plan (about an hour a day)

If you miss a day, don't read twice as much on the next one. Move everything by a day, and keep the drawing at the weekend.

| Week | Monday–Thursday | Friday | Weekend |
|---|---|---|---|
| 1 | Story, Numbers, Ch 1, Ch 2 | Five Tier 1 questions out loud | Draw the stage-2 architecture from memory |
| 2 | Ch 3, Ch 4, Ch 5 | Estimate PulseStream's database size at 10M users | Read Ch 6 |
| 3 | Ch 7, Ch 8 | Implement a token bucket in C# | Read Ch 9 |
| 4 | Ch 10, Ch 11 | Five Tier 2 questions | Case study 1 |
| 5 | Case studies 2, 3, 4 | One timed mock design | Case study 5 |
| 6 | Case study 6, interview framework, Tier 3 | Two timed mock designs | Review your weakest three chapters |

## The Azure services you'll meet

Don't learn these names by heart. Read the left column, the job, and look up the name when you need it. Each chapter explains when to use a service and when not to.

| Job | Azure service | Chapter |
|---|---|---|
| Name resolution | Azure DNS | 1 |
| Global entry, caching, WAF | Azure Front Door (Standard / Premium) | 1, 2, 11 |
| DNS-based global routing | Traffic Manager | 11 |
| Real-time connections | Azure Web PubSub, Azure SignalR Service | 1, case 4 |
| Layer 4 load balancing | Azure Load Balancer | 2 |
| Layer 7 load balancing | Application Gateway, Application Gateway for Containers | 2 |
| API gateway | Azure API Management | 2, 8 |
| Compute | App Service, VM Scale Sets, Container Apps, AKS, Functions | 3 |
| Relational data | Azure SQL Database (Hyperscale), Azure Database for PostgreSQL | 4, 5 |
| Globally distributed NoSQL | Azure Cosmos DB | 4, 5, 7, 11 |
| Cache, counters, locks | Azure Managed Redis | 6, 8, 9 |
| Files and video | Azure Blob Storage | 10, case 5 |
| Search | Azure AI Search | 10 |
| Event streams | Event Hubs | 10 |
| Commands and workflows | Service Bus | 8, case 2 |
| Stream and batch processing | Stream Analytics, Databricks, Microsoft Fabric | 10 |
| Push, SMS, email | Notification Hubs, Azure Communication Services | case 3 |
| Location | Azure Maps | case 6 |
| Observability | Azure Monitor, Application Insights | throughout |

> **Watch out!** Azure product names change, and so do limits and prices. This section was checked in December 2026. When a page says "check the current limits", do it. Look up the number on Microsoft Learn before you put it in a design document.

## What you need before you start

You need less than you may think: one language, a little SQL, and paper.

- **You should know one backend (server-side) language well.** Code samples are in C# on modern .NET. But every method is explained in plain English first, so Java, Go, Python or Node developers will be fine.
- **Basic HTTP and SQL.** You should know what a GET request and a `SELECT … WHERE` look like.
- **An Azure subscription (optional).** You can read every "Try this yourself" without one. A free or pay-as-you-go subscription lets you run them. Delete the resources when you finish.
- **A notebook.** This is important. You learn system design by drawing boxes and arrows by hand, again and again.

You do **not** need to know distributed systems (many computers working together) theory. Part III teaches that.

## Glossary: forty words you'll own

| Term | Plain-English meaning | Chapter |
|---|---|---|
| **Latency** | How long one request takes | [Numbers](#sd-numbers) |
| **Throughput / QPS** | How many requests per second a system handles | [Numbers](#sd-numbers) |
| **p99** | 99% of requests are faster than this time; the rest are the slowest | [Numbers](#sd-numbers) |
| **Back-of-the-envelope** | A quick estimate with round numbers to find the size of a design | [Numbers](#sd-numbers) |
| **DNS** | The internet's phone book: names to IP addresses | [Ch 1](#sd-networking) |
| **TTL** | How long a saved answer (DNS or cache) stays valid | [Ch 1](#sd-networking) |
| **Anycast** | Many servers share one IP; the network sends you to the nearest | [Ch 1](#sd-networking) |
| **CDN** | Servers near users that keep copies of content | [Ch 1](#sd-networking) |
| **WebSocket** | A connection that stays open and sends data both ways instantly | [Ch 1](#sd-networking) |
| **Load balancer** | Shares requests across servers and skips unhealthy ones | [Ch 2](#sd-load-balancing) |
| **L4 vs L7** | Sharing by connection (TCP) vs by request (HTTP) | [Ch 2](#sd-load-balancing) |
| **Reverse proxy** | A server that receives requests for other servers | [Ch 2](#sd-load-balancing) |
| **API gateway** | One entry point for many APIs: login checks, limits, routing | [Ch 2](#sd-load-balancing) |
| **BFF** | Backend for Frontend: a small API for each type of app | [Ch 2](#sd-load-balancing) |
| **Vertical scaling** | A bigger machine | [Ch 3](#sd-scaling) |
| **Horizontal scaling** | More machines | [Ch 3](#sd-scaling) |
| **Stateless** | A server that keeps no user data between requests | [Ch 3](#sd-scaling) |
| **Sticky session** | Keeping a user on one server; usually a bad idea | [Ch 3](#sd-scaling) |
| **Replication** | Keeping copies of data on several machines | [Ch 4](#sd-replication-sharding) |
| **Replication lag** | How far behind a copy is | [Ch 4](#sd-replication-sharding) |
| **Sharding** | Splitting data across machines by a key | [Ch 4](#sd-replication-sharding) |
| **Hotspot** | One shard getting far more traffic than the others | [Ch 4](#sd-replication-sharding) |
| **Consistent hashing** | Placing keys on a ring so a new server moves only a few keys | [Ch 4](#sd-replication-sharding) |
| **B-tree** | The classic index on disk: fast reads, changes data in place | [Ch 5](#sd-storage-engines) |
| **LSM-tree** | Storage that adds new data at the end and merges later: fast writes | [Ch 5](#sd-storage-engines) |
| **WAL** | Write-ahead log: write down the plan before the change | [Ch 5](#sd-storage-engines) |
| **Bloom filter** | A very small structure that says "definitely not" or "maybe" | [Ch 5](#sd-storage-engines) |
| **Cache-aside** | The app reads the cache first and fills it if the item is missing | [Ch 6](#sd-caching) |
| **Cache stampede** | Many requests miss the cache at once and all go to the database | [Ch 6](#sd-caching) |
| **CAP theorem** | When the network breaks, choose correct data or an answer every time | [Ch 7](#sd-consistency) |
| **PACELC** | CAP, plus: when the network is fine, choose speed or correct data | [Ch 7](#sd-consistency) |
| **Quorum** | Enough replicas agree; R + W > N | [Ch 7](#sd-consistency) |
| **Token bucket** | A rate limiter that allows short bursts up to a limit | [Ch 8](#sd-resilience) |
| **Circuit breaker** | Stop calling a failing service for some time | [Ch 8](#sd-resilience) |
| **Bulkhead** | Separate resources so one failure cannot break everything | [Ch 8](#sd-resilience) |
| **Snowflake ID** | A 64-bit ID in time order, made without asking other servers | [Ch 9](#sd-coordination) |
| **Fencing token** | A number that goes up, used to block an old lock owner | [Ch 9](#sd-coordination) |
| **Consensus (Raft / Paxos)** | How replicas agree on one value even when some fail | [Ch 9](#sd-coordination) |
| **Inverted index** | Word → list of documents; how search engines work | [Ch 10](#sd-data-pipelines) |
| **RPO / RTO** | How much data you can lose / how long you can be down | [Ch 11](#sd-multi-region) |
| **CRDT** | A data type that joins changes made at the same time without conflict | [Ch 11](#sd-multi-region) |
| **Fan-out** | Sending one event to many receivers | [Case 3](#sd-case-news-feed) |

## Before you begin: three promises

It's late. At the whiteboard, Amit already draws a second server, a queue and a cache.

"What does the queue do?" Meera asks.

"Everybody has one," Amit says. He looks at the box for a moment, laughs, and wipes it away. "All right. Not yet."

That's the first of three rules. Use them in your own designs too.

1. **No box without a reason.** A problem introduces every part in this section. For example, Redis enters only when the database is too slow for the readers. If you cannot say which problem a box solves, it should not be in your design.
2. **No claim without a number.** "It will be fast" is not an answer. "It is one Redis read, under a millisecond inside the region" is an answer.
3. **No answer without a trade-off.** Every method costs something: money, speed, correct data, complexity or people's time. For example, a copy of the data makes reading faster, but the copy can be old. You will always say what it costs.

Back to the whiteboard in Pune. It is 1:45 a.m. Meera has written one line at the top: **"What breaks first?"** To answer that, you first need to do one thing fast: estimate. How many requests? How much data? How long does each step take?

That's the next page: [Numbers every engineer should know](#sd-numbers).

## Check your knowledge

**1. How does each chapter begin?**

<details><summary>Show answer</summary>

It begins with a crisis at PulseStream. The crisis shows why you need the new idea.

</details>

**2. How far does PulseStream grow in this story?**

<details><summary>Show answer</summary>

It grows from 100 users on one virtual machine to 100 million daily active users across the world.

</details>

**3. What are the three promises of this section?**

<details><summary>Show answer</summary>

No box without a reason, no claim without a number and no answer without a trade-off.

</details>

## Summary

- You follow PulseStream from one machine to a system used across the world.
- Every chapter starts with a problem, then explains the idea and compares the options.
- There are different study paths for beginners, interviews and Azure architects.
- Each new part of the design must solve a problem you can name.

## Next steps

- [Numbers every engineer should know](#sd-numbers)
- [Chapter 1 · Networking, DNS, CDNs and the edge](#sd-networking)

## Sources

- Martin Kleppmann, *Designing Data-Intensive Applications* (O'Reilly, 2017): the foundation for Parts II and III.
- Alex Xu, *System Design Interview: An Insider's Guide*, volumes 1 and 2: the interview framing and several classic case studies.
- Betsy Beyer, Chris Jones, Jennifer Petoff and Niall Richard Murphy (eds.), *Site Reliability Engineering* (Google, O'Reilly, 2016): availability, SLOs and error budgets.
- Jeff Dean, "Numbers Everyone Should Know" (talks, 2009–2010): the latency table on the next page.
- Melvin Conway, "How Do Committees Invent?" (1968): why architecture and organisation scale together.
- Microsoft Learn, *Azure Architecture Center*: reference architectures and the Well-Architected Framework.
- Microsoft Learn, *Azure Well-Architected Framework*: reliability, performance efficiency and cost optimisation pillars.
