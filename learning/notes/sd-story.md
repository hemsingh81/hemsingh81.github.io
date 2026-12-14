---
title: The PulseStream story
track: System Design
date: 2026-12-01
summary: The premise, the cast, the growth from 100 users on one server to 100 million daily users, and the map of every chapter in a story-driven system design masterclass on Microsoft Azure.
---

## In short

This section teaches **system design** the way you actually learn it at work: one painful problem at a time. You'll follow **PulseStream**, a social-commerce app, from **100 users on a single virtual machine** to **100 million daily active users** across the world. Every chapter opens with the crisis that forced a new idea. Then it explains the idea in plain English, weighs the trade-offs, and builds it on **Microsoft Azure** with real configuration and C# code.

> **Related tracks:** [Azure Services Field Guide: The HorizonCloud story and Azure service map](#azs-story); [Databases in Depth: The ShopScale story and cross-link map](#db-story); [Observability and SRE: The PulsePay story and cross-link map](#sre-story).

## Launch week: one server, three people and a lot of hope

It's 11:40 p.m. on a Thursday in a small rented office in Pune. Three laptops, one whiteboard, and a pizza box that has been empty for two hours.

**Ira Deshpande**, co-founder and CTO, is watching a single graph on a single dashboard. It shows the CPU of a single virtual machine in a single Azure region. Everything PulseStream does runs on that box: the web app, the API, the database, the uploaded videos, the background jobs. Ira built most of it herself in four months.

**Ishaan Kapoor**, co-founder and CEO, is on the phone with a creator called **Anushka Rathore**. Anushka has 9,000 followers on another platform, sells hand-painted sneakers and has agreed to try something new: a **live shopping stream** where viewers watch her paint a pair and can buy it the second she finishes. Ishaan calls it a "Drop".

**Sid** (Siddharth Nair), engineer #1, is on the floor with his laptop on a cushion, fixing a bug in the comment box.

And **you** have just joined as PulseStream's founding architect. You're the person who has to think about tomorrow while everyone else is fighting today.

"How many people are on?" Ishaan asks, covering the phone.

Ira looks at the dashboard. "Ninety-four. Ninety-seven. A hundred and three."

Ishaan grins. "A hundred people! Anushka, you hear that? We have a *crowd*."

At 11:52 p.m., Anushka starts painting. At 11:58 p.m., someone shares the stream link in a sneaker-collectors group with 40,000 members. At 11:59 p.m., the CPU graph goes from 12% to 100% and stays there. Comments stop loading. The video freezes. The "Buy" button spins.

Sid looks up from the floor. "Is it me, or is everything slow?"

It's not him. Every viewer's browser is asking the server for new comments **every second**. 2,000 browsers × 1 request per second = 2,000 requests per second, against one machine that was happy at 50. The database sits on the same disk as the video files. Each new comment write waits behind a 200 MB video upload.

Here's why the one box fell over, in one picture:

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
  DISK -->|"comment writes queue behind 200 MB uploads"| OUT["CPU from 12% to 100%<br/>comments stop, video freezes, Buy spins"]
```

Ira restarts the app. It comes back for ninety seconds, then falls over again. The Drop sells exactly one pair of sneakers. The buyer's payment goes through twice.

At 1:30 a.m., the four of you sit around the whiteboard. Ishaan, to his credit, is still smiling. "So," he says. "The good news is people *want* this."

Ira turns to you. "The bad news is the next time Anushka goes live, it won't be 2,000 people. It'll be 20,000. Then 2 million. What do we build?"

You pick up a marker. This section is the answer to her question, one crisis at a time.

> **Aha!** System design isn't about drawing the "perfect" architecture on day one. That architecture would have cost PulseStream a fortune and taken a year to build, and the company would have died before launch. **Good system design is a sequence of right-sized decisions**, each one made when a real problem proves it's needed.

## The premise

**PulseStream** is a social-commerce app:

- **Creators** post short videos and run live shopping **Drops**: limited-edition releases sold during a live stream.
- **Viewers** follow creators, watch videos, scroll a personalised **home feed**, comment, chat in direct messages, get **notifications** and buy.
- **PulseStream Local**, launched later, shows nearby pop-up shops and events.

Over the course of this section, PulseStream grows from 100 users on one server to **100 million daily active users (DAU)** on five continents. Each growth milestone breaks something. Each break teaches one or more system design building blocks.

Why a social-commerce app? Because it has **every hard problem in one product**:

| PulseStream feature | The system design problems hiding inside it |
|---|---|
| Short videos | Large uploads, blob storage, transcoding, CDNs, bandwidth costs |
| Live streams and comments | Real-time connections, WebSockets, fan-out to millions |
| Home feed | Read-heavy traffic, caching, fan-out on write vs read, ranking |
| Celebrity creators | Hotspots, hot partitions, cache stampedes, the "celebrity problem" |
| Drops (flash sales) | Massive traffic spikes, inventory consistency, rate limiting, overselling |
| Payments | Idempotency, exactly-once illusions, distributed transactions |
| Direct messages | Ordering, delivery receipts, presence, offline sync |
| Search | Inverted indexes, relevance, typo tolerance |
| Notifications | Multi-channel delivery, deduplication, user preferences |
| Global users | Multi-region, data residency, latency, disaster recovery |
| PulseStream Local | Geospatial indexes, proximity search |

If you can design PulseStream, you can design almost anything an interviewer will throw at you.

## Why a story?

You've probably read system design material that goes like this: "**Consistent hashing** is a technique that maps keys to nodes on a ring…" Three pages later, you can recite the definition and still have no idea *when you'd actually need it*.

Real engineers don't learn that way. Real engineers learn consistent hashing on the night they add a fourth cache server, 75% of the cache misses at once, and the database falls over. After that night, they never forget it.

So every chapter here follows the same **problem-first loop**:

1. **The scaling crisis.** Something real breaks at a new user milestone. You feel the pain first.
2. **The core mechanism.** How the fix works under the hood, in plain English, with analogies, step-by-step algorithms and diagrams.
3. **Trade-offs and alternatives.** Why, when to use it, when *not* to use it, advantages, disadvantages and hidden costs. This is the part interviewers actually grade.
4. **The Azure blueprint and code.** The real Azure services, configuration and C# that implement it.

> **Watch out!** The most common reason strong engineers fail system design interviews isn't missing knowledge. It's **naming a technology without the trade-off**. "We'll use Kafka" is a weak answer. "We'll use a replayable log like Event Hubs here, because three different teams need to read the same events at their own pace, and we accept a few seconds of delay to get that" is a strong one. The story trains you to always say the second kind.

## Meet the cast

| Name | Fixed role |
|---|---|
| **Ira Deshpande** | Co-founder and CTO |
| **Ishaan Kapoor** | Co-founder and CEO; launches campaigns and Drops that cause many of the crises |
| **Siddharth Nair** ("Sid") | Backend engineer #1; later leads the Core Platform team |
| **Tanvi Reddy** | Database and data engineer; joins in Part II (Chapter 4) |
| **Nikhil Bose** | SRE lead; joins in Part III (Chapter 7) |
| **Gauri Patil** | Network and edge engineer; joins in Chapter 1 |
| **Anushka Rathore** | Celebrity creator (eventually 40 million followers) — the source of hotspots and stampedes |
| **Kunal** | A regular PulseStream user in Pune; the everyday user in examples |
| **You** | PulseStream's founding architect, later principal architect. Narration talks to "you". |

The engineers don't all arrive at once. Here's who is in the room at each stage of the story:

```mermaid
timeline
  title Who joins PulseStream, and when
  Launch week : Ira Deshpande, CTO : Ishaan Kapoor, CEO : Sid Nair, engineer number 1 : You, founding architect
  Chapter 1 : Gauri Patil joins for network and edge
  Part II, Chapter 4 : Tanvi Reddy joins for databases and data
  Part III, Chapter 7 : Nikhil Bose joins as SRE lead
```

A few things to know about them:

- **Ira** asks two questions about every design: "What breaks first?" and "What does it cost at 10× our size?"
- **Ishaan** is a brilliant marketer and a constant source of traffic spikes. If a chapter opens with a sudden surge, Ishaan probably launched something.
- **Sid** writes most of the early code. He's fast, practical and allergic to complexity he can't see a reason for. He's often right.
- **Tanvi** joins when the database becomes the bottleneck. She thinks in indexes, query plans and partition keys.
- **Nikhil** joins when reliability becomes a company-level problem. He speaks in error budgets and SLOs.
- **Gauri** joins in Chapter 1 when users far from the server complain. She owns DNS, the CDN and everything at the edge.
- **Anushka** is not an engineer, but she's the most important "load test" in the story. When she goes live, the whole system learns something.
- **Kunal** is how we keep the user in view: when we say "Kunal opens the app", we mean every ordinary user, doing ordinary things, who just wants it to work.

## The growth timeline

Here is PulseStream's journey, and the chapter each stage teaches.

| Milestone | Users | Engineering team | Architecture at this point | The crisis | Chapter |
|---|---|---|---|---|---|
| Launch | 100 → 1K | 3 | One VM in one region running everything | Far-away users wait 3+ seconds; a 24-hour DNS TTL strands users on the old server; polling for live comments melts the box | [Ch 1 · Networking, DNS, CDNs and the edge](#sd-networking) |
| Month 3 | 1K → 10K | 4 | Separate database; app on 2–3 servers | The single server dies mid-stream; round robin plus long-lived WebSockets overloads one server | [Ch 2 · Load balancers, proxies and gateways](#sd-load-balancing) |
| Month 6 | 10K → 100K | 6 | Load-balanced app tier with autoscale | A viral video triggers autoscale, users get logged out; sticky sessions melt one instance | [Ch 3 · Scaling out and statelessness](#sd-scaling) |
| Year 1 | 100K → 1M | 12 | Stateless app tier, one big database | Database CPU at 100%; replicas cause "I posted but can't see my post"; at 5M, Anushka's shard becomes a hotspot | [Ch 4 · Replication, partitioning and sharding](#sd-replication-sharding) |
| Year 1, later | 1M → 3M | 25 | Replicas and shards | Like counts and analytics events in the same relational database slow everything | [Ch 5 · SQL vs NoSQL and storage engines](#sd-storage-engines) |
| Year 2 | 3M → 10M | 40 | Polyglot storage | Cache stampede when Anushka posts; a midnight cache avalanche; bots probing IDs that don't exist | [Ch 6 · Distributed caching](#sd-caching) |
| Year 2, later | 10M → 20M | 70 | Caches, queues, zones | A network partition between zones; like counts and stock counts disagree | [Ch 7 · CAP, PACELC and consistency models](#sd-consistency) |
| Year 3 | 20M → 40M | 110 | Many services | Bots and a retry storm during a Drop; a slow payments dependency drags the API down | [Ch 8 · Rate limiting and fault tolerance](#sd-resilience) |
| Year 3, later | 40M → 60M | 180 | Sharded everything | Duplicate IDs after sharding; two schedulers both run the creator-payout job; comments out of order | [Ch 9 · IDs, locks, consensus and clocks](#sd-coordination) |
| Year 4 | 60M → 80M | 250 | Global, but one primary region | Video uploads through API servers exhaust bandwidth; `LIKE '%…%'` search times out; analytics fights production | [Ch 10 · Blobs, search and data pipelines](#sd-data-pipelines) |
| Year 4, later | 80M → 100M DAU | 320 | Primary plus standby region | A full regional outage during a global Drop; failover too slow; conflicting writes | [Ch 11 · Multi-region and disaster recovery](#sd-multi-region) |
| Year 5 | 100M DAU | 400 | Multi-region active-active | Six products built at full scale | [Case studies 1–6](#sd-case-url-shortener) |

> **Aha!** Notice how the team grows **alongside** the architecture. At 100 users, three people can't run 40 microservices, and they shouldn't try. At 100 million users, 400 engineers can't all work in one codebase. **Architecture and organisation scale together.** That's not a side note; it's one of the most important ideas in system design, and interviewers at staff level ask about it.

## How the architecture evolves

Here's the whole journey in one picture. Each box is a stage, not a single component. You'll build every one of them.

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
  A2 -->|"the database becomes the bottleneck"| A3
  A3 -->|"one database and one region are not enough"| A4
  A4 -->|"one region failing takes everyone down"| A5
```

Every arrow is a crisis. Every crisis is a chapter.

## A preview of the destination

By the end of Chapter 11, PulseStream looks like this. Don't worry if half of these boxes mean nothing to you yet. By the end, you'll be able to explain why each one exists, what it costs, and what you'd do without it.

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

That **"each region: identical cell"** box is the big idea of Chapter 11. PulseStream runs the same stack in several Azure regions. Front Door sends each user to the nearest healthy one, and the data layer keeps the regions in sync.

> **Watch out!** This diagram is a **destination**, not a starting point. If you drew this for a 100-user startup, you'd be making the most expensive mistake in system design: **building for scale you don't have**. Ira's rule: "Every box on that diagram must be paid for by a crisis we've actually had, or one we can prove is coming."

## The master table of contents

Here's the whole section as a map, part by part, before the detail in the table below:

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
| [The PulseStream story](#sd-story) | Launch week melts down at 2,000 viewers | The cast, the timeline, the map (you are here) |
| [Numbers every engineer should know](#sd-numbers) | Ira's napkin maths saves launch day | Latency numbers, powers of two, availability nines, back-of-the-envelope estimation, four worked PulseStream estimates |
| **Part I · Front door and compute (100 → 100K)** | | |
| [Ch 1 · Networking, DNS, CDNs and the edge](#sd-networking) | Users in other continents wait 3 seconds; a DNS TTL strands users; polling melts the server | How a request travels: DNS, anycast, TCP and TLS handshakes, HTTP/2 and HTTP/3, WebSockets vs SSE vs long polling, CDN and edge caching with Azure DNS and Front Door |
| [Ch 2 · Load balancers, proxies and gateways](#sd-load-balancing) | The only server dies mid-stream | L4 vs L7, balancing algorithms (round robin to consistent hashing), health checks, TLS termination, reverse proxies, API gateways, BFFs with Load Balancer, Application Gateway and APIM |
| [Ch 3 · Scaling out and statelessness](#sd-scaling) | Autoscale logs everyone out | Vertical vs horizontal scaling, moving session state out, why sticky sessions hurt, autoscale triggers on App Service, VM Scale Sets and Container Apps |
| **Part II · Data at scale (100K → 10M)** | | |
| [Ch 4 · Replication, partitioning and sharding](#sd-replication-sharding) | Database at 100% CPU; then Anushka's hot shard | Leader-follower, multi-leader, leaderless; replication lag and read-your-writes; shard keys, hotspots, consistent hashing with virtual nodes; Azure SQL Hyperscale and Cosmos DB partitions |
| [Ch 5 · SQL vs NoSQL and storage engines](#sd-storage-engines) | Likes and analytics choke the relational database | Relational, document, key-value, wide-column, graph and time-series; B-trees vs LSM-trees, WAL, indexes, Bloom filters |
| [Ch 6 · Distributed caching](#sd-caching) | Stampede, avalanche and penetration | Cache-aside, read-through, write-through, write-behind, refresh-ahead; eviction; surviving cache failures with Azure Managed Redis |
| **Part III · Distributed theory and reliability (10M → 100M)** | | |
| [Ch 7 · CAP, PACELC and consistency models](#sd-consistency) | A partition makes counts disagree | CAP and PACELC in plain words, CP vs AP, the consistency spectrum, quorums (R + W > N), Cosmos DB consistency levels |
| [Ch 8 · Rate limiting and fault tolerance](#sd-resilience) | Bots and a retry storm during a Drop | Token bucket, leaky bucket, fixed and sliding windows, distributed limits with Redis; timeouts, retries with jitter, circuit breakers, bulkheads, load shedding |
| [Ch 9 · IDs, locks, consensus and clocks](#sd-coordination) | Duplicate IDs and a double payout | UUIDs vs auto-increment vs Snowflake vs ULID; distributed locks, leases and fencing tokens; leader election; Raft and Paxos intuition; NTP drift, Lamport and vector clocks |
| **Part IV · Advanced architectures** | | |
| [Ch 10 · Blobs, search and data pipelines](#sd-data-pipelines) | Uploads exhaust the API; search times out | SAS tokens and chunked uploads to Blob Storage; inverted indexes and Azure AI Search; batch vs stream processing with Event Hubs, Stream Analytics and Databricks |
| [Ch 11 · Multi-region and disaster recovery](#sd-multi-region) | A regional outage during a global Drop | RPO and RTO, active-passive vs active-active, last-write-wins and CRDTs, Front Door and Traffic Manager, Cosmos DB multi-region writes |
| **Part V · Case studies at 100M DAU (Chapter 12)** | | |
| [Case 1 · URL shortener and rate limiter](#sd-case-url-shortener) | Share links at 100M DAU | ID encoding, redirects at the edge, a distributed rate limiter end to end |
| [Case 2 · Global flash-sale checkout](#sd-case-flash-sale) | 5 million people, 10,000 sneakers, 10 seconds | Waiting rooms, atomic inventory, no overselling, queue-based checkout |
| [Case 3 · Notifications and news feed](#sd-case-news-feed) | Anushka posts to 40 million followers | Fan-out on write vs read, the hybrid model, ranking, multi-channel notifications |
| [Case 4 · Chat and presence](#sd-case-chat) | DMs that must never arrive out of order | Real-time messaging, receipts, presence, group chats, offline sync |
| [Case 5 · Video upload and streaming](#sd-case-video) | A million uploads a day | Chunked uploads, transcoding pipelines, adaptive bitrate, CDN delivery |
| [Case 6 · Proximity search](#sd-case-proximity) | "Pop-up shops near me" | Geohashes, quadtrees, geo-indexes on Azure |
| **Part VI · Interview bank (Chapter 13)** | | |
| [The 45-minute system design interview](#sd-interview-framework) | You freeze on "Design YouTube" | A repeatable framework: requirements, estimates, API, data model, high-level design, deep dives, wrap-up |
| [Interview · Tier 1](#sd-interview-tier1) | | Core building blocks: questions, model answers and follow-ups |
| [Interview · Tier 2](#sd-interview-tier2) | | Scaling, storage and distributed edge cases |
| [Interview · Tier 3](#sd-interview-tier3) | | Staff and principal architecture and failure scenarios |

## How every chapter works

Every chapter from 1 to 11 follows the same shape, so you always know where you are.

| Section | What it does | Why it's there |
|---|---|---|
| **In short** | Two to four lines: the problem and the answer | So you can skim the section in a minute |
| **The scaling crisis** | A real incident at a real milestone, with times, numbers and dialogue | So you feel *why* the concept exists before learning *what* it is |
| **The core mechanism in plain English** | How it works under the hood, with analogies, numbered algorithms and diagrams | Understanding beats memorising; you can rebuild what you understand |
| **Trade-offs and alternatives** | Why, when to use, when not to, advantages, disadvantages, hidden costs | This is what separates a senior answer from a junior one |
| **The Azure blueprint and code** | Exact Azure services, configuration, C# and a guardrails checklist | So you can build it on Monday, not just talk about it |
| **Back-of-the-envelope** | A short worked estimate for the chapter's topic | Numbers turn opinions into decisions |
| **Production war stories** | Short incidents and their lessons | Experience you don't have to earn the hard way |
| **Interview corner** | Quick questions with short answers | Practice at the moment the idea is fresh |
| **Key takeaways and sources** | The handful of things to remember, and where to go deeper | Memory hooks and further reading |

You'll also see these callouts everywhere:

> **Aha!** The insight that makes the idea click.

> **Watch out!** The trap most people fall into.

> **Try this yourself:** A small experiment you can run on your laptop or in an Azure subscription.

> **Production war story:** What happened when someone got it wrong.

> **Mini-challenge:** A question to test yourself before you move on.

## How to study this section

Not sure which path fits you? Pick one like this:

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

Read in order. Don't skip the "Numbers" page; it's the toolkit every later chapter uses.

1. [The PulseStream story](#sd-story) → [Numbers every engineer should know](#sd-numbers)
2. Part I, Chapters 1–3 (one per sitting)
3. Part II, Chapters 4–6
4. Part III, Chapters 7–9
5. Part IV, Chapters 10–11
6. Case studies 1–3, then 4–6
7. [The interview framework](#sd-interview-framework), then the three tiers

### Path 2: Interview in three weeks

| Week | Read | Practise |
|---|---|---|
| 1 | [Numbers](#sd-numbers), Chapters 1–6, [the interview framework](#sd-interview-framework) | Tier 1 questions out loud, 5 a day; one estimate a day from the Numbers page |
| 2 | Chapters 7–11, case studies 1–3 | Tier 2 questions; redraw each case-study architecture from memory in 20 minutes |
| 3 | Case studies 4–6, re-read your weakest chapters | Tier 3 questions; two full mock interviews (45 minutes each) with a friend or a timer |

> **Try this yourself:** After each case study, close the page, set a 35-minute timer and design the same system on paper using the interview framework. Then compare. The gap between your version and the page is your study list for the week.

### Path 3: Azure architect refresher

You already know the theory and want the Azure mapping. Read the **"Azure blueprint and code"** and **"Trade-offs"** sections of every chapter, then the case studies. Keep the [Azure service map below](#h-the-azure-services-you-ll-meet) open as you go.

### A six-week plan (about an hour a day)

| Week | Monday–Thursday | Friday | Weekend |
|---|---|---|---|
| 1 | Story, Numbers, Ch 1, Ch 2 | Five Tier 1 questions out loud | Draw the stage-2 architecture from memory |
| 2 | Ch 3, Ch 4, Ch 5 | Estimate PulseStream's database size at 10M users | Read Ch 6 |
| 3 | Ch 7, Ch 8 | Implement a token bucket in C# | Read Ch 9 |
| 4 | Ch 10, Ch 11 | Five Tier 2 questions | Case study 1 |
| 5 | Case studies 2, 3, 4 | One timed mock design | Case study 5 |
| 6 | Case study 6, interview framework, Tier 3 | Two timed mock designs | Review your weakest three chapters |

## The Azure services you'll meet

A quick orientation, so the names don't surprise you. Each chapter explains when to use each one and when not to.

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

> **Watch out!** Azure product names change, and so do limits and prices. This section was checked in December 2026. When a page says "check the current limits", it means it: look up the number on Microsoft Learn before you put it in a design document.

## What you need before you start

- **Comfort with one backend language.** Code samples are in C# on modern .NET, but every algorithm is explained in plain English first, so Java, Go, Python or Node developers will be fine.
- **Basic HTTP and SQL.** You should know what a GET request and a `SELECT … WHERE` look like.
- **An Azure subscription (optional).** Every "Try this yourself" can be read without one, but a free or pay-as-you-go subscription lets you run them. Delete resources when you're done.
- **A notebook.** Seriously. System design is learned by drawing boxes and arrows by hand, over and over.

You do **not** need to know distributed systems theory. That's what Part III is for.

## Glossary: forty words you'll own

| Term | Plain-English meaning | Chapter |
|---|---|---|
| **Latency** | How long one request takes | [Numbers](#sd-numbers) |
| **Throughput / QPS** | How many requests per second a system handles | [Numbers](#sd-numbers) |
| **p99** | The latency 99% of requests beat; the slow tail | [Numbers](#sd-numbers) |
| **Back-of-the-envelope** | A quick estimate with round numbers to size a design | [Numbers](#sd-numbers) |
| **DNS** | The internet's phone book: names to IP addresses | [Ch 1](#sd-networking) |
| **TTL** | How long a cached answer (DNS or cache) stays valid | [Ch 1](#sd-networking) |
| **Anycast** | Many servers share one IP; the network routes you to the nearest | [Ch 1](#sd-networking) |
| **CDN** | Servers near users that cache content | [Ch 1](#sd-networking) |
| **WebSocket** | A long-lived two-way connection for real-time data | [Ch 1](#sd-networking) |
| **Load balancer** | Spreads requests across servers and skips unhealthy ones | [Ch 2](#sd-load-balancing) |
| **L4 vs L7** | Balancing on connections (TCP) vs on requests (HTTP) | [Ch 2](#sd-load-balancing) |
| **Reverse proxy** | A server that receives requests on behalf of other servers | [Ch 2](#sd-load-balancing) |
| **API gateway** | One front door for many APIs: auth, limits, routing | [Ch 2](#sd-load-balancing) |
| **BFF** | Backend for Frontend: a thin API per client type | [Ch 2](#sd-load-balancing) |
| **Vertical scaling** | A bigger machine | [Ch 3](#sd-scaling) |
| **Horizontal scaling** | More machines | [Ch 3](#sd-scaling) |
| **Stateless** | A server that keeps nothing between requests | [Ch 3](#sd-scaling) |
| **Sticky session** | Pinning a user to one server; usually a trap | [Ch 3](#sd-scaling) |
| **Replication** | Keeping copies of data on several machines | [Ch 4](#sd-replication-sharding) |
| **Replication lag** | How far behind a copy is | [Ch 4](#sd-replication-sharding) |
| **Sharding** | Splitting data across machines by a key | [Ch 4](#sd-replication-sharding) |
| **Hotspot** | One shard getting far more traffic than the rest | [Ch 4](#sd-replication-sharding) |
| **Consistent hashing** | Placing keys on a ring so adding a node moves few keys | [Ch 4](#sd-replication-sharding) |
| **B-tree** | The classic on-disk index: great reads, in-place updates | [Ch 5](#sd-storage-engines) |
| **LSM-tree** | Append-then-merge storage: great writes | [Ch 5](#sd-storage-engines) |
| **WAL** | Write-ahead log: write the intent before the change | [Ch 5](#sd-storage-engines) |
| **Bloom filter** | A tiny structure that says "definitely not" or "maybe" | [Ch 5](#sd-storage-engines) |
| **Cache-aside** | The app reads the cache first and fills it on a miss | [Ch 6](#sd-caching) |
| **Cache stampede** | Many requests miss at once and pile onto the database | [Ch 6](#sd-caching) |
| **CAP theorem** | During a network partition, choose consistency or availability | [Ch 7](#sd-consistency) |
| **PACELC** | CAP, plus: when there's no partition, choose latency or consistency | [Ch 7](#sd-consistency) |
| **Quorum** | Enough replicas agreeing; R + W > N | [Ch 7](#sd-consistency) |
| **Token bucket** | A rate limiter that allows bursts up to a budget | [Ch 8](#sd-resilience) |
| **Circuit breaker** | Stop calling a failing dependency for a while | [Ch 8](#sd-resilience) |
| **Bulkhead** | Isolate resources so one failure can't sink everything | [Ch 8](#sd-resilience) |
| **Snowflake ID** | A time-ordered 64-bit ID made without coordination | [Ch 9](#sd-coordination) |
| **Fencing token** | An increasing number that stops a stale lock holder | [Ch 9](#sd-coordination) |
| **Consensus (Raft / Paxos)** | How replicas agree on one value despite failures | [Ch 9](#sd-coordination) |
| **Inverted index** | Word → list of documents; how search engines work | [Ch 10](#sd-data-pipelines) |
| **RPO / RTO** | How much data you can lose / how long you can be down | [Ch 11](#sd-multi-region) |
| **CRDT** | A data type that merges concurrent edits without conflict | [Ch 11](#sd-multi-region) |
| **Fan-out** | Delivering one event to many recipients | [Case 3](#sd-case-news-feed) |

## Before you begin: three promises

1. **No box without a reason.** Every component in this section is introduced by a problem. If you can't say which problem a box solves, it shouldn't be in your design.
2. **No claim without a number.** "It'll be fast" isn't an answer. "It's a single Redis read, under a millisecond inside the region" is.
3. **No answer without a trade-off.** Every technique costs something: money, latency, consistency, complexity or people's time. You'll always say what.

Back to the whiteboard in Pune. It's 1:45 a.m. Ira has written one line at the top: **"What breaks first?"** Before you can answer that, you need to be able to do one thing fast: estimate. How many requests? How much data? How long does each step take?

That's the next page: [Numbers every engineer should know](#sd-numbers).

## Sources

- Martin Kleppmann, *Designing Data-Intensive Applications* (O'Reilly, 2017): the foundation for Parts II and III.
- Alex Xu, *System Design Interview: An Insider's Guide*, volumes 1 and 2: the interview framing and several classic case studies.
- Betsy Beyer, Chris Jones, Jennifer Petoff and Niall Richard Murphy (eds.), *Site Reliability Engineering* (Google, O'Reilly, 2016): availability, SLOs and error budgets.
- Jeff Dean, "Numbers Everyone Should Know" (talks, 2009–2010): the latency table on the next page.
- Melvin Conway, "How Do Committees Invent?" (1968): why architecture and organisation scale together.
- Microsoft Learn, *Azure Architecture Center*: reference architectures and the Well-Architected Framework.
- Microsoft Learn, *Azure Well-Architected Framework*: reliability, performance efficiency and cost optimisation pillars.
