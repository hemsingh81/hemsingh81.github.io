---
title: The SwiftBite story
track: Services
date: 2026-12-01
summary: The premise, the cast, the growth timeline and the map of every chapter in a story-driven masterclass on service-based architecture on Microsoft Azure.
---

## In short

This section teaches service-based architecture on Microsoft Azure: monoliths, modular monoliths, microservices and everything that makes them work in production. It does it through **one story**. You join **SwiftBite**, a food-delivery startup, on launch day as its founding architect, and you stay until it serves **10 million users**. Every chapter starts with a real production crisis, then explains the idea in plain English, compares the monolith and microservices answers, and ends with the exact Azure solution.

> **Related tracks:** [Kubernetes and AKS: The CloudCart story and cross-link map](#k8s-story); [Observability and SRE: The PulsePay story and cross-link map](#sre-story); [Azure Services Field Guide: The HorizonCloud story and Azure service map](#azs-story).

## Launch day

It's 6:42 p.m. on a Thursday in Lakeview, and the office smells of cold pizza and fresh paint.

Maya Rao, co-founder and CTO of SwiftBite, is standing behind Dev Sharma's chair, watching a single number on a dashboard. It says **3**.

"Three orders," Maya says. "Three real people, in this city, just paid us to bring them dinner."

Dev grins. "One of them is my mum."

"Two of them are real people, then."

You're the newest hire. You started this morning with the title **founding architect**, which sounds grand until you notice the "architecture" is a single ASP.NET Core application, one Azure App Service, one Azure SQL database and a storage account full of blurry photos of butter chicken.

Maya turns to you. "So, architect. What do we build next? Microservices? Kubernetes? Event sourcing? I read a blog post."

This is the first decision in your new job, and it's a trap. You can see the blog posts she's read. They were written by companies with 2,000 engineers and 200 million users. SwiftBite has four engineers and three orders.

"None of those," you say. "We keep the monolith. We make it clean. And we watch for the moment it stops being enough."

Maya raises an eyebrow. "How will we know?"

"It'll tell us," you say. "Loudly. Probably on a Friday night."

You don't know it yet, but over the next few years you'll be right about that more often than you'd like. This section is the story of those Friday nights, and of what you build after each one.

## Why a story?

Most architecture tutorials start with the answer: "Here are 14 microservices patterns. Memorise them." That's backwards. Patterns only make sense when you've felt the pain they cure.

> **Aha!** Every pattern in distributed systems is a **scar**. Idempotency keys exist because someone was charged twice. Correlation IDs exist because someone spent a night reading logs from twelve services. Circuit breakers exist because one slow service took down everything that called it. Learn the scar first, and the pattern explains itself.

So every chapter here follows the same loop:

1. **The crisis.** SwiftBite grows, and something breaks in production. You'll see the timeline, the numbers and the people in the room.
2. **The concept in plain English.** The theory and mechanics, with everyday analogies and no jargon left unexplained.
3. **Monolith vs microservices.** How this exact problem looks in a monolith, how it changes (and often gets worse) in a distributed system, and how each world solves it.
4. **The Azure solution.** The exact Azure services, an architecture diagram, C#/.NET code, configuration and Bicep, plus the pros, cons and trade-offs.

Then come **production war stories** (extra incidents with their lessons), an **interview corner** (quick questions you'll be asked about this topic) and **key takeaways**.

By the end, you won't just know what a saga or an API gateway is. You'll know **why SwiftBite needed one, what it cost, and what it would have cost not to have it**. That's the difference between a developer who has read about microservices and an architect who can defend a design in a room full of sceptics.

## Meet the cast

| Who | Role | When they join | What they care about |
|---|---|---|---|
| **Maya Rao** | Co-founder and CTO | Day one | Shipping fast, staying alive, not wasting money. She wrote the first monolith herself and is fond of it. |
| **Dev Sharma** | Engineer #1, .NET developer; later leads the Ordering team | Day one | Clean code, fast builds, not being paged at 2 a.m. |
| **You** | Founding architect | Launch day | Making decisions that are right for *now* and still reversible *later*. |
| **Lakshmi Iyer** | Head of Engineering | Chapter 2, when the team hits 40 | Team autonomy, delivery speed, people not stepping on each other. |
| **Sanjana Kulkarni** | SRE and platform lead | Chapter 4 | Observability, reliability, error budgets, sleep. |
| **Omkar Hegde** | Security engineer | Chapter 10 | Zero trust, least privilege, never seeing a secret in a Git repo again. |
| **Karthik** | Engineer on the Delivery team | Chapter 8 | Kubernetes. He'd run everything on AKS if you let him. |
| **Varun** | Summer intern on the Delivery team | Chapter 10 | Learning fast, and learning the hard way why secrets don't belong in Git. |

And the people SwiftBite exists for:

| Who | Role in the story |
|---|---|
| **Ananya** | A loyal customer whose order **ORD-7781** gets into more trouble than any order should. |
| **Rohit** | Another customer, whose order must never be visible to Ananya (Chapter 10). |
| **Spice Route Kitchen** | A popular partner restaurant whose menu, orders and earnings report show up in many chapters. |
| **Raghav** | A rider whose phone sends GPS pings every few seconds while he's out delivering. |
| **PayFlow** | SwiftBite's (made-up) payment provider. Mostly reliable. Mostly. |

## The growth timeline

SwiftBite grows fast. Each stage brings a new crisis, and each crisis teaches a new part of the craft.

| Stage | Users | Team | Architecture at the time | The crisis | Chapter |
|---|---|---|---|---|---|
| Launch | 100 → 50k | 4 engineers | One ASP.NET Core monolith on App Service, Azure SQL, Blob Storage | Friday dinner rush: a restaurant earnings report locks the Orders table; the whole site is down for 25 minutes | [Chapter 1](#services-monolith) |
| Year 1 | 500k | 40 engineers, 6 teams | A big monolith everyone is afraid to touch | Merge conflicts, a 50-minute build, and a Promotions bug that takes down checkout | [Chapter 2](#services-breaking-monolith) |
| Year 2 | 1M | 8 teams | First services extracted, but all share one database | Promotions renames a column and Ordering breaks; menu reads are about 90% of database load | [Chapter 3](#services-data) |
| Year 2 | 2M | Platform team forms | A dozen services | Ananya's checkout fails, 12 services log errors, and nobody can tell which logs belong together | [Chapter 4](#services-observability) |
| Year 3 | 3M | | Services calling a payment provider | PayFlow times out, the client retries, and Ananya is charged twice for ORD-7781 | [Chapter 5](#services-resilience) |
| Year 3 | 4M | | A long chain of synchronous calls | A Notifications outage blocks checkout, because everything waits for everything | [Chapter 6](#services-messaging) |
| Year 3 | 5M | Partner API team | Mobile app calls nine services directly | A scraper hammers the menu API, every service re-implements auth, and a partner API is about to launch | [Chapter 7](#services-gateways) |
| Year 4 | 6M | | A hosting zoo | Some App Service, some Functions, someone wants Kubernetes for everything; the bill and the on-call load climb | [Chapter 8](#services-compute) |
| Year 4 | 7M | | Many teams deploying weekly | A Friday deploy breaks Android payments for 40 minutes; rollback takes 30 more | [Chapter 9](#services-deployments) |
| Year 4 | 8M | Security engineer joins | Dozens of resources, many secrets | A SQL connection string lands in a public GitHub repo, and a storage account of rider documents is found public | [Chapter 10](#services-security) |
| Year 5 | 10M | | A platform serving a whole region | Cricket-final night: traffic hits 15 times normal, then an Azure region has an outage | [Chapter 11](#services-scale) |

The same growth as a timeline, with each stage's crises stacked under it:

```mermaid
timeline
  title SwiftBite's growth, one crisis at a time
  Launch · 50k : A report query locks the Orders table on a Friday night
  Year 1 · 500k : 40 engineers, a 50-minute build, and a Promotions bug takes down checkout
  Year 2 · 1M–2M : A renamed column breaks Ordering : Twelve services log errors nobody can join up
  Year 3 · 3M–5M : Ananya is charged twice for ORD-7781 : A Notifications outage blocks checkout : A scraper hammers the menu API
  Year 4 · 6M–8M : A hosting zoo and a growing bill : A Friday deploy breaks Android payments : A leaked connection string and a public storage account
  Year 5 · 10M : Cricket-final traffic at 15 times normal, then a regional outage
```

> **Watch out!** Notice what's **not** on this timeline: "Year 1: rewrite everything as microservices." SwiftBite only splits things when a specific, measurable pain demands it. That restraint is the most important lesson in the whole section.

## How the architecture evolves

Here's SwiftBite's architecture at five moments in its life. Each step is a response to a crisis, never a fashion choice.

```mermaid
flowchart TB
  subgraph S1["Stage 1 · Launch"]
    M1["One monolith<br/>SwiftBite.Web<br/>one Azure SQL database"]
  end
  subgraph S2["Stage 2 · Year 1"]
    M2["Modular monolith<br/>clear modules: Catalog, Ordering,<br/>Payments, Delivery, Promotions"]
  end
  subgraph S3["Stage 3 · Year 2"]
    M3["Monolith core<br/>plus extracted Notifications<br/>and Delivery tracking services"]
  end
  subgraph S4["Stage 4 · Year 3"]
    M4["Services behind an API gateway<br/>talking through events<br/>each with its own data"]
  end
  subgraph S5["Stage 5 · Year 5"]
    M5["Multi-region platform<br/>active-active, observable,<br/>zero-trust, deployed safely"]
  end
  M1 -- "Friday locks, deploy fear" --> M2
  M2 -- "Strangler Fig, one service at a time" --> M3
  M3 -- "shared database pain, cascading failures" --> M4
  M4 -- "10 million users, regional outage" --> M5
```

> **Aha!** Look at Stage 2. Before SwiftBite extracts a single service, it becomes a **modular monolith**. That's the step most teams skip, and it's the one that makes every later step cheap. If you can't draw clean boundaries inside one codebase, you'll draw messy boundaries across a network, and network boundaries are far more expensive to fix.

## A preview of the destination

Here's where SwiftBite ends up at 10 million users. Don't worry if half of these boxes are unfamiliar. Every one of them is introduced by a crisis in a later chapter, and by then you'll know exactly why it's there.

```mermaid
flowchart TB
  subgraph EDGE["Edge"]
    FD["Azure Front Door + WAF<br/>global routing, TLS, bot protection"]
  end
  subgraph GW["Gateway and BFFs"]
    APIM["Azure API Management<br/>auth, rate limits, versions"]
    BFF["Mobile BFF · Web BFF · Partner API"]
  end
  subgraph SVC["Services on Container Apps and AKS"]
    CAT["Catalog"]
    ORD["Ordering"]
    PAY["Payments"]
    DEL["Delivery"]
    NOT["Notifications on Functions"]
  end
  subgraph MSG["Messaging"]
    SB["Service Bus<br/>commands and business events"]
    EH["Event Hubs<br/>rider GPS stream"]
  end
  subgraph DATA["Data, one store per service"]
    SQL["Azure SQL<br/>Ordering, Payments"]
    COS["Cosmos DB<br/>Catalog read model, Delivery"]
    RED["Azure Managed Redis<br/>cache"]
  end
  subgraph OBS["Observability"]
    AI["Application Insights<br/>OpenTelemetry traces"]
  end
  FD --> APIM --> BFF
  BFF --> CAT
  BFF --> ORD
  ORD --> PAY
  ORD --> SB
  SB --> DEL
  SB --> NOT
  EH --> DEL
  CAT --> COS
  CAT --> RED
  ORD --> SQL
  PAY --> SQL
  DEL --> COS
  SVC -.-> AI
```

Two things to notice:

- **Not everything is a microservice.** Notifications runs on Azure Functions because it's event-driven and bursty. The Partner Portal stays on App Service for most of the story. The right compute depends on the workload ([Chapter 8](#services-compute)).
- **Not everything talks directly.** Ordering doesn't call Delivery and Notifications and wait. It publishes an event and moves on. That one change is what stops a Notifications outage from blocking checkout ([Chapter 6](#services-messaging)).

## The master table of contents

| # | Page | The crisis | What you'll own by the end |
|---|---|---|---|
| — | [The SwiftBite story](#services-story) | — | The premise, cast, timeline and map (you are here) |
| 1 | [The humble monolith](#services-monolith) | A report query locks the Orders table during the Friday rush | Why a monolith is the right start; building it well on App Service and Azure SQL; the tipping-point scorecard for when it becomes a big ball of mud |
| 2 | [Breaking the monolith](#services-breaking-monolith) | 40 engineers, a 50-minute build, and a Promotions bug that kills checkout | Modular monolith vs SOA vs microservices; Domain-Driven Design, bounded contexts, context maps; the Strangler Fig pattern; the hidden costs of microservices and when *not* to use them |
| 3 | [Who owns the data](#services-data) | One shared database: a renamed column breaks Ordering | Database per service, the shared-database anti-pattern, CQRS and read models, caching, polyglot persistence, keeping data in sync with events |
| 4 | [Observability and correlation IDs](#services-observability) | A failed checkout, 12 services, logs nobody can join up | Correlation IDs, W3C trace context, distributed tracing with OpenTelemetry, Application Insights, Log Analytics and KQL, alerts that matter |
| 5 | [Idempotency, retries and sagas](#services-resilience) | A timeout and a retry charge Ananya twice | Idempotency keys, retries with exponential backoff and jitter, circuit breakers, dead-letter queues, ACID vs sagas, eventual consistency, the outbox pattern, Polly |
| 6 | [Messaging and events](#services-messaging) | A Notifications outage blocks checkout | Sync vs async, REST vs gRPC, queues vs pub/sub, event-driven design, Service Bus vs Event Grid vs Event Hubs, event schemas and versioning |
| 7 | [Gateways, APIs and service discovery](#services-gateways) | A chatty mobile app, a scraper and nine copies of auth code | API gateway, Backend for Frontend, rate limiting, authentication, API versioning, service discovery; API Management and Front Door |
| 8 | [Where do services live](#services-compute) | A hosting zoo and a growing bill | App Service vs Functions vs Container Apps vs AKS: why, when, strengths and weaknesses, and SwiftBite's final placement |
| 9 | [Zero-downtime deployments](#services-deployments) | A Friday deploy breaks Android payments for 40 minutes | Recreate, rolling, blue-green, canary, feature flags, real rollback scenarios, Bicep and Terraform, GitHub Actions and Azure DevOps |
| 10 | [Security, secrets and governance](#services-security) | A leaked connection string and a public storage account | Managed identities, Key Vault, VNet integration, private endpoints, zero-trust networking, Azure Policy and landing zones |
| 11 | [Scale, reliability and cost](#services-scale) | Cricket-final traffic at 15x, then a regional outage | Autoscaling, caching, load levelling, multi-region active-active, SLOs and error budgets, load testing, chaos testing, cost per order |
| I | [Interview bank · Junior and mid-level](#services-interview-junior) | — | Fundamentals questions with model answers and follow-ups |
| II | [Interview bank · Senior](#services-interview-senior) | — | Design and trade-off questions with follow-ups |
| III | [Interview bank · Principal and architect](#services-interview-principal) | — | Strategy, scenario and system-design rounds with follow-ups |

## How every chapter works

Every chapter page has the same shape, so you always know where you are:

| Section | What it gives you | Why it's there |
|---|---|---|
| **In short** | The whole chapter in a few lines | So you can decide whether to read it now |
| **The crisis** | A vivid incident: timestamps, numbers, dialogue, the moment it went wrong | Pain first. You remember the patterns that rescued you |
| **The concept in plain English** | The theory, the mechanics and everyday analogies | So you understand *why* it works, not just *what* to type |
| **Monolith vs microservices** | How the problem looks in each world, side by side | Because the right answer depends on which world you live in |
| **The Azure solution** | Services, diagram, C# code, Bicep, pros and cons | So you can build it on Monday |
| **Production war stories** | Two or three extra incidents and their lessons | Real systems fail in more than one way |
| **Interview corner** | Quick questions on this topic, linking to the interview bank | So you can explain it out loud, under pressure |
| **Key takeaways** | Five to eight points to remember | Your revision notes |

Throughout, you'll see these callouts:

> **Aha!** A moment where the idea clicks.

> **Production war story:** A short incident from the field and what it taught.

> **Watch out!** A trap that catches experienced teams.

> **Try this yourself:** A small exercise you can do in your own Azure subscription or codebase.

> **Mini-challenge:** A design question to think through before reading on.

The war stories in this section are **illustrative**: they're the kinds of incidents that happen on real systems, told through SwiftBite. The Azure services, features and code patterns are real; check names and versions against Microsoft Learn, because Azure moves fast.

## Choose your reading path

| You are | Read in this order | Why |
|---|---|---|
| **A developer** moving into distributed systems | 1 → 2 → 4 → 5 → 6 → 9 | The patterns you'll write code for every week: boundaries, tracing, idempotency, messaging, safe releases |
| **A tech lead** whose monolith is starting to hurt | 1 → 2 → 3 → 8 → 9 → 4 | When and how to split, where to host it, and how to ship it without fear |
| **An architect** designing a platform | Everything in order, then the Principal interview bank | The full journey, then the questions you'll be challenged with |
| **Preparing for an interview in two weeks** | See the plan below | |

If you're not sure which row is you, start from what you need this month:

```mermaid
flowchart TB
  q{"What do you need<br/>from this section?"}
  dev["Developer path<br/>Chapters 1, 2, 4, 5, 6, 9"]
  lead["Tech lead path<br/>Chapters 1, 2, 3, 8, 9, 4"]
  arch["Architect path<br/>all eleven chapters in order,<br/>then the Principal interview bank"]
  intv["Interview path<br/>the two-week plan below"]
  q -->|"patterns I'll write code for"| dev
  q -->|"when and how to split my monolith"| lead
  q -->|"a whole platform design"| arch
  q -->|"an interview in two weeks"| intv
```

**The two-week interview plan:**

| Day | Read | Practise |
|---|---|---|
| 1 | This page, Chapter 1 | Explain "why monolith first" out loud in 60 seconds |
| 2 | Chapter 2 | Draw SwiftBite's bounded contexts from memory |
| 3 | Chapter 3 | Explain database per service and CQRS with one example |
| 4 | Chapter 4 | Explain how a correlation ID flows through three services |
| 5 | Chapter 5 | Walk through the double-charge fix end to end |
| 6 | Chapter 6 | Compare Service Bus, Event Grid and Event Hubs in a table |
| 7 | Junior and mid-level interview bank | Answer every question out loud, then check |
| 8 | Chapter 7 | Sketch gateway + BFFs + auth on a whiteboard |
| 9 | Chapter 8 | Defend a compute choice for three different services |
| 10 | Chapter 9 | Explain blue-green vs canary with a rollback story |
| 11 | Chapter 10 | Explain managed identity to a non-technical manager |
| 12 | Chapter 11 | Design multi-region for checkout; state your SLO |
| 13 | Senior interview bank | Time yourself: 3 minutes per answer |
| 14 | Principal interview bank | Do one full system-design round with a friend |

Seen as a plan, each week is a run of chapters that ends with an interview-bank checkpoint:

```mermaid
gantt
  title The two-week interview plan
  dateFormat YYYY-MM-DD
  axisFormat Day %d
  section Week 1
  Story page and Chapter 1 :w1, 2026-01-01, 1d
  Chapter 2 bounded contexts :w2, after w1, 1d
  Chapter 3 data and CQRS :w3, after w2, 1d
  Chapter 4 correlation IDs :w4, after w3, 1d
  Chapter 5 the double-charge fix :w5, after w4, 1d
  Chapter 6 messaging services :w6, after w5, 1d
  Junior and mid-level bank :crit, w7, after w6, 1d
  section Week 2
  Chapter 7 gateway and BFFs :w8, after w7, 1d
  Chapter 8 compute choices :w9, after w8, 1d
  Chapter 9 blue-green vs canary :w10, after w9, 1d
  Chapter 10 managed identity :w11, after w10, 1d
  Chapter 11 multi-region and SLOs :w12, after w11, 1d
  Senior bank :crit, w13, after w12, 1d
  Principal bank :crit, w14, after w13, 1d
```

## What you need before you start

- **Comfort with C# and ASP.NET Core.** Code samples use modern .NET (8 or later). Python appears only where it fits better.
- **A basic idea of HTTP APIs and SQL.** If you've built a CRUD web app, you're ready.
- **An Azure subscription** if you want to try things yourself. A free or pay-as-you-go subscription is enough for every "Try this yourself" exercise; delete resource groups when you're done.
- **No prior microservices experience.** That's the point.

## Glossary: thirty words you'll own

| Term | One-line meaning | Taught in |
|---|---|---|
| **Monolith** | One application, deployed as one unit, usually with one database | [Ch 1](#services-monolith) |
| **Big ball of mud** | A system with no clear internal structure, where everything depends on everything | [Ch 1](#services-monolith) |
| **Scale up / scale out** | A bigger machine vs more copies of the same machine | [Ch 1](#services-monolith) |
| **Read replica** | A read-only copy of a database for reports and heavy reads | [Ch 1](#services-monolith) |
| **Modular monolith** | One deployable app with strict internal module boundaries | [Ch 2](#services-breaking-monolith) |
| **SOA** | Service-oriented architecture: larger shared services, often joined by an enterprise bus | [Ch 2](#services-breaking-monolith) |
| **Microservice** | A small, independently deployable service that owns one business capability and its data | [Ch 2](#services-breaking-monolith) |
| **Bounded context** | The boundary inside which a word (like "order") has one exact meaning | [Ch 2](#services-breaking-monolith) |
| **Strangler Fig** | Replacing a legacy system piece by piece behind a routing layer | [Ch 2](#services-breaking-monolith) |
| **Database per service** | Each service owns its data; others reach it only through the service's API or events | [Ch 3](#services-data) |
| **CQRS** | Separate models for writing data and for reading it | [Ch 3](#services-data) |
| **Polyglot persistence** | Using different database types for different services' needs | [Ch 3](#services-data) |
| **Correlation ID** | An ID that travels with a request so every log line about it can be joined | [Ch 4](#services-observability) |
| **Distributed trace** | The full tree of calls (spans) that one request made across services | [Ch 4](#services-observability) |
| **OpenTelemetry** | The open standard for collecting traces, metrics and logs | [Ch 4](#services-observability) |
| **Idempotency** | Doing the same operation twice has the same effect as doing it once | [Ch 5](#services-resilience) |
| **Exponential backoff** | Waiting longer after each failed retry, with random jitter | [Ch 5](#services-resilience) |
| **Circuit breaker** | Stopping calls to a failing dependency for a while so it can recover | [Ch 5](#services-resilience) |
| **Dead-letter queue** | Where messages go when they can't be processed after several tries | [Ch 5](#services-resilience) |
| **Saga** | A sequence of local transactions with compensating steps instead of one big transaction | [Ch 5](#services-resilience) |
| **Outbox pattern** | Saving an event in the same database transaction as the data change, then publishing it reliably | [Ch 5](#services-resilience) |
| **Eventual consistency** | Data in different places agrees *eventually*, not instantly | [Ch 5](#services-resilience) |
| **Pub/sub** | Publishers send events to a topic; any number of subscribers receive them | [Ch 6](#services-messaging) |
| **Event-driven architecture** | Services react to things that happened instead of calling each other and waiting | [Ch 6](#services-messaging) |
| **API gateway** | One front door for clients that handles routing, auth, limits and versions | [Ch 7](#services-gateways) |
| **Backend for Frontend (BFF)** | A thin backend shaped for one client, such as the mobile app | [Ch 7](#services-gateways) |
| **Service discovery** | How a service finds the network address of another service | [Ch 7](#services-gateways) |
| **Blue-green / canary** | Switching all traffic to a new copy at once vs shifting a small share first | [Ch 9](#services-deployments) |
| **Feature flag** | A switch that turns code paths on or off without redeploying | [Ch 9](#services-deployments) |
| **Managed identity** | An Azure-managed identity for your app, so it needs no passwords | [Ch 10](#services-security) |
| **Private endpoint** | A private IP address in your VNet for an Azure service, so traffic never crosses the public internet | [Ch 10](#services-security) |
| **SLO and error budget** | A reliability target, and the amount of failure you're allowed before you stop shipping features | [Ch 11](#services-scale) |

## A promise before you begin

You'll notice this section rarely says "always" or "never". Real architecture is a set of trade-offs, made by real people, under real pressure, with incomplete information. SwiftBite makes mistakes. Some decisions turn out to be wrong and get reversed. That's not a flaw in the story; it's the most realistic part of it.

The goal is not to make you memorise the "right" architecture. It's to give you the instincts to find the right architecture **for your situation**, and the words to explain why.

Back to launch day. Three orders on the dashboard, one monolith in production, and a Friday night coming. Let's go and build it properly.

**Next:** [Chapter 1 · The humble monolith](#services-monolith)

## Sources

- Martin Fowler, "MonolithFirst" and "StranglerFigApplication" (martinfowler.com).
- Sam Newman, *Building Microservices* (2nd edition, O'Reilly) and *Monolith to Microservices* (O'Reilly).
- Eric Evans, *Domain-Driven Design: Tackling Complexity in the Heart of Software* (Addison-Wesley).
- Chris Richardson, microservices.io: pattern language for microservices.
- Microsoft Azure Architecture Center: "Microservices architecture style" and "Design a microservices architecture" (learn.microsoft.com/azure/architecture/microservices).
- Microsoft Azure Well-Architected Framework (learn.microsoft.com/azure/well-architected).
- Betsy Beyer et al., *Site Reliability Engineering* (Google, O'Reilly): SLOs and error budgets.
