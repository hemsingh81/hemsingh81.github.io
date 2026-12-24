---
title: The SwiftBite story
track: Services
date: 2026-12-01
summary: The story setup, the people, the growth timeline and the map of every chapter. A course on service-based architecture on Microsoft Azure, told as a story.
---

Three orders. That's the whole launch day of SwiftBite so far. It sounds like a failure, but nobody in the office looks sad. You start work there today as the architect. After this page, you know the people, the road from 3 orders to 10 million users, and the chapter that you should open first.

## Learning objectives

After reading this page, you'll be able to:

- Describe the SwiftBite story and its people
- Follow how the architecture changes as the company grows
- Explain why each pattern starts from a real problem
- Choose a reading path for your role

## In short

This section teaches service-based architecture on Microsoft Azure. It covers monoliths, modular monoliths, microservices and what makes them work in production.

It does this through **one story**:

- You join **SwiftBite**, a food-delivery startup, on launch day. You are its founding architect.
- You stay until it serves **10 million users**.
- Every chapter starts with a real production crisis.
- Then it explains the idea in plain English.
- It compares the monolith answer and the microservices answer.
- It ends with the exact Azure solution.

## Words you need

| Word | Simple meaning |
|---|---|
| Architecture | The big parts of a system and how they connect |
| Monolith | One application that you deploy (release) as one piece |
| Modular monolith | One application with clear walls between its parts |
| Microservice | A small service that you can deploy on its own, and that owns its data |
| Production | The live system that real users use |
| Crisis | A serious problem in the live system |
| Deploy | Put new code on the live servers |
| Outage | A time when the system does not work |
| Event | A message that says "this thing happened" |
| Azure | Microsoft's cloud platform |
| Trade-off | You get one good thing and give up another |
| On-call | The person who must answer alerts, even at night |

> **Related tracks:** [Kubernetes and AKS: The CloudCart story and cross-link map](#k8s-story);
> [Observability and SRE: The PulsePay story and cross-link map](#sre-story);
> [Azure Services Field Guide: The HorizonCloud story and Azure service map](#azs-story).

## Launch day

It is 6:42 p.m. on a Thursday in Lakeview. The office smells of cold pizza and fresh paint.

Meera is the co-founder and CTO (head of technology) of SwiftBite. She stands behind Amit's chair. She is watching one number on a dashboard (a screen with live numbers). It says **3**.

"Three orders," Meera says. "Three real people in this city just paid us to bring them dinner."

Amit smiles. "One of them is my mum."

"Then two of them are real customers."

You are the newest person in the team. You started this morning with the title **founding architect**. It sounds very important. Then you see what the "architecture" is:

- one ASP.NET Core application;
- one Azure App Service (Azure's web hosting);
- one Azure SQL database;
- a storage account full of unclear photos of butter chicken.

Meera turns to you. "So, architect. What do we build next? Microservices? Kubernetes? Event sourcing? I read a blog post."

This is your first decision in the new job, and it is a trap. You know the blog posts she has read. Companies with 2,000 engineers and 200 million users wrote them. SwiftBite has four engineers and three orders.

"None of those," you say. "We keep the monolith. We make it clean. And we watch for the time when it is not enough any more."

Meera looks doubtful. "How will we know?"

"The system will tell us," you say. "Very loudly. Probably on a Friday night."

You do not know it yet. Over the next few years you will be right about this very often. This section is the story of those Friday nights, and of what you build after each one.

## Why a story?

Most architecture lessons start with the answer: "Here are 14 microservices patterns. Memorise them." That is the wrong order. A pattern (a known way to solve a problem) makes sense only after you feel the problem it solves.

> **Aha!** Every pattern in distributed systems (systems spread over many machines) comes from a past failure:
>
> - Idempotency keys (a unique code that makes repeats safe) exist because someone paid twice.
> - Correlation IDs (one ID that follows a request) exist because someone spent a night reading logs from twelve services.
> - Circuit breakers (they stop calls to a broken service) exist because one slow service broke everything that called it.
>
> Learn the failure first. Then the pattern is easy to understand.

So every chapter follows the same four steps:

1. **The crisis.** SwiftBite grows, and something breaks in production. You see the timeline, the numbers and the people in the room.
2. **The concept in plain English.** The theory and how it works. It uses everyday examples and explains every technical word.
3. **Monolith vs microservices.** How this problem looks in a monolith. How it changes in a distributed system, where it often gets worse. How each side solves it.
4. **The Azure solution.** The exact Azure services, a diagram, C#/.NET code, settings and Bicep (Azure's language for creating resources). Also the good points, bad points and trade-offs.

After that come:

- **production war stories** (extra real-life problems and their lessons);
- an **interview corner** (short questions you may get in an interview);
- **key takeaways** (the main points).

At the end, you will know more than what a saga or an API gateway is. You will know:

- **why SwiftBite needed it**;
- **what it cost**;
- **what it would have cost not to have it**.

Some developers have only read about microservices. An architect can defend a design in a room of people who doubt it. That is the difference.

## Meet the cast

On launch day, you ask the two others what they want from an architect.

"Clean code," says Amit. "And no calls at 2 a.m."

"Something that we can release this week," says Meera. "And please, a small bill."

You write down all of it. For example, a second copy of the app helps Amit sleep, but it makes Meera's bill bigger. Read the last column of this table: that's what each person will argue about.

| Who | Role | When they join | What they care about |
|---|---|---|---|
| **Meera** | Co-founder and CTO | Day one | Releasing fast, keeping the company alive, not wasting money. She wrote the first monolith herself and likes it. |
| **Amit** | Engineer #1, .NET developer; later leads the Ordering team | Day one | Clean code, fast builds, no alert calls at 2 a.m. |
| **You** | Founding architect | Launch day | Making decisions that are right for *now*, and that you can still change *later*. |
| **Anita** | Head of Engineering | Chapter 2, when the team reaches 40 | Teams that can decide for themselves, fast delivery, people not blocking each other. |
| **Ritu** | SRE (site reliability engineer: keeps the system running) and platform lead | Chapter 4 | Observability (seeing what the system is doing), reliability, error budgets (how much failure is allowed), sleep. |
| **Sanjay** | Security engineer | Chapter 10 | Zero trust (check every request), least privilege (give only the access that is needed), never seeing a secret in a Git repo again. |
| **Vivek** | Engineer on the Delivery team | Chapter 8 | Kubernetes. If you allow it, he will run everything on AKS (Azure Kubernetes Service). |
| **Rohan** | Summer intern on the Delivery team | Chapter 10 | Learning fast, and learning from a painful mistake why secrets must not go into Git. |

And these are the people SwiftBite works for:

| Who | Role in the story |
|---|---|
| **Geeta** | A regular customer. Her order **ORD-7781** has far more problems than any order should. |
| **Raju** | Another customer. Geeta must never be able to see his order (Chapter 10). |
| **Spice Route Kitchen** | A popular partner restaurant. Its menu, orders and earnings report appear in many chapters. |
| **Sonu** | A delivery rider. His phone sends GPS positions every few seconds while he is delivering. |
| **PayFlow** | SwiftBite's payment company (not a real one). It works most of the time, but not always. |

## The growth timeline

SwiftBite grows fast. Each stage brings a new crisis, and each crisis teaches something new.

| Stage | Users | Team | Architecture at the time | The crisis | Chapter |
|---|---|---|---|---|---|
| Launch | 100 → 50k | 4 engineers | One ASP.NET Core monolith on App Service, Azure SQL, Blob Storage (Azure's file storage) | Friday dinner rush: a restaurant earnings report locks the Orders table. The whole site is down for 25 minutes | [Chapter 1](#services-monolith) |
| Year 1 | 500k | 40 engineers, 6 teams | A big monolith that everyone is afraid to change | Merge conflicts, a 50-minute build, and a Promotions bug that stops checkout | [Chapter 2](#services-breaking-monolith) |
| Year 2 | 1M | 8 teams | The first services are moved out, but all share one database | Promotions renames a column and Ordering breaks. Menu reads are about 90% of the database load | [Chapter 3](#services-data) |
| Year 2 | 2M | A platform team forms | A dozen services | Geeta's checkout fails. 12 services log errors, and nobody can tell which logs belong together | [Chapter 4](#services-observability) |
| Year 3 | 3M | | Services call a payment company | PayFlow does not answer in time. The app tries again, and Geeta pays twice for ORD-7781 | [Chapter 5](#services-resilience) |
| Year 3 | 4M | | A long chain of calls where each one waits for the next | Notifications goes down and blocks checkout, because everything waits for everything | [Chapter 6](#services-messaging) |
| Year 3 | 5M | Partner API team | The mobile app calls nine services directly | A scraper (a program that copies data) sends huge numbers of requests to the menu API. Every service has its own login code. A partner API is about to start | [Chapter 7](#services-gateways) |
| Year 4 | 6M | | Many different kinds of hosting | Some App Service, some Functions, and someone wants Kubernetes for everything. The bill and the on-call work both grow | [Chapter 8](#services-compute) |
| Year 4 | 7M | | Many teams deploy every week | A Friday deploy breaks Android payments for 40 minutes. Going back to the old version takes 30 more | [Chapter 9](#services-deployments) |
| Year 4 | 8M | A security engineer joins | Dozens of resources, many secrets | A SQL connection string (the database address and password) appears in a public GitHub repo. A storage account with rider documents is open to the public | [Chapter 10](#services-security) |
| Year 5 | 10M | | A platform that serves a whole region | Night of the cricket final: traffic is 15 times normal. Then an Azure region has an outage | [Chapter 11](#services-scale) |

Compare two columns: users and team. For example, from launch to year 1 the users grow from 50,000 to 500,000. The team also becomes ten times bigger, from 4 engineers to 40. The second number causes most of the trouble in Chapter 2.

Here is the same growth as a timeline, with each stage's crises under it:

```mermaid
timeline
  title SwiftBite's growth, one crisis at a time
  Launch · 50k : A report query locks the Orders table on a Friday night
  Year 1 · 500k : 40 engineers, a 50-minute build, and a Promotions bug takes down checkout
  Year 2 · 1M–2M : A renamed column breaks Ordering : Twelve services log errors nobody can join up
  Year 3 · 3M–5M : Geeta is charged twice for ORD-7781 : A Notifications outage blocks checkout : A scraper hammers the menu API
  Year 4 · 6M–8M : A hosting zoo and a growing bill : A Friday deploy breaks Android payments : A leaked connection string and a public storage account
  Year 5 · 10M : Cricket-final traffic at 15 times normal, then a regional outage
```

> **Watch out!** See what is **not** on this timeline: "Year 1: rewrite everything as microservices." SwiftBite splits something only when a clear, measured problem needs it. This self-control is the most important lesson in the whole section.

## How the architecture evolves

Here is SwiftBite's architecture at five moments. Each step answers a crisis. No step happens because something is fashionable.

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

> **Aha!** Look at Stage 2. SwiftBite becomes a **modular monolith** before it moves out any service. Most teams skip this step, but it makes every later step cheap. You may fail to draw clean walls inside one codebase. Then you will draw bad walls across a network, and those cost much more to fix.

## A preview of the destination

Here is SwiftBite at 10 million users. Half of these boxes may be new to you. That is fine. A later chapter introduces each one through a crisis, and then you will know why it is there.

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

Imagine that you show this picture to Meera on launch day.

"Good. Let's build it now," she says. "Then it's done."

"Which box helps our three customers tonight?" you ask.

She looks at it for a long time. "I can't find the dinner," she says.

She's right, and that's why the picture has to wait. When you look at it again in Chapter 11, notice two things:

- **Not everything is a microservice.** Notifications runs on Azure Functions (code that runs only when something happens). Its work arrives as events, in sudden bursts. The Partner Portal stays on App Service for most of the story. The right hosting depends on the kind of work ([Chapter 8](#services-compute)).
- **Not everything talks directly.** Ordering does not call Delivery and Notifications and then wait. It publishes an event and continues. This one change stops a Notifications outage from blocking checkout ([Chapter 6](#services-messaging)).

## The master table of contents

Read the column with the crisis first. If one of these evenings sounds like your own job, start there. For example, if your team is afraid of every Friday release, open Chapter 9.

| # | Page | The crisis | What you'll own by the end |
|---|---|---|---|
| — | [The SwiftBite story](#services-story) | — | The setup, people, timeline and map (you are here) |
| 1 | [The humble monolith](#services-monolith) | A report query locks the Orders table during the Friday rush | Why a monolith is the right start; how to build it well on App Service and Azure SQL; a scorecard that shows when it has become a big ball of mud |
| 2 | [Breaking the monolith](#services-breaking-monolith) | 40 engineers, a 50-minute build, and a Promotions bug that stops checkout | Modular monolith vs SOA vs microservices; Domain-Driven Design, bounded contexts, context maps; the Strangler Fig pattern; the hidden costs of microservices and when *not* to use them |
| 3 | [Who owns the data](#services-data) | One shared database: a renamed column breaks Ordering | Database per service, why a shared database is a bad pattern, CQRS and read models, caching, using different database types, keeping data in step with events |
| 4 | [Observability and correlation IDs](#services-observability) | A failed checkout, 12 services, logs that nobody can connect | Correlation IDs, W3C trace context, distributed tracing with OpenTelemetry, Application Insights, Log Analytics and KQL, useful alerts |
| 5 | [Idempotency, retries and sagas](#services-resilience) | A timeout and a retry charge Geeta twice | Idempotency keys, retries with exponential backoff and jitter, circuit breakers, dead-letter queues, ACID vs sagas, eventual consistency, the outbox pattern, Polly |
| 6 | [Messaging and events](#services-messaging) | A Notifications outage blocks checkout | Sync vs async, REST vs gRPC, queues vs pub/sub, event-driven design, Service Bus vs Event Grid vs Event Hubs, event schemas and versioning |
| 7 | [Gateways, APIs and service discovery](#services-gateways) | A mobile app that makes too many calls, a scraper and nine copies of login code | API gateway, Backend for Frontend, rate limiting, authentication, API versioning, service discovery; API Management and Front Door |
| 8 | [Where do services live](#services-compute) | Many kinds of hosting and a growing bill | App Service vs Functions vs Container Apps vs AKS: why, when, good and weak points, and where SwiftBite puts each service in the end |
| 9 | [Zero-downtime deployments](#services-deployments) | A Friday deploy breaks Android payments for 40 minutes | Recreate, rolling, blue-green, canary, feature flags, real examples of going back, Bicep and Terraform, GitHub Actions and Azure DevOps |
| 10 | [Security, secrets and governance](#services-security) | A leaked connection string and a public storage account | Managed identities, Key Vault, VNet integration, private endpoints, zero-trust networking, Azure Policy and landing zones |
| 11 | [Scale, reliability and cost](#services-scale) | Cricket-final traffic at 15x, then a regional outage | Autoscaling, caching, load levelling, multi-region active-active, SLOs and error budgets, load testing, chaos testing, cost per order |
| I | [Interview bank · Junior and mid-level](#services-interview-junior) | — | Fundamentals questions with model answers and follow-ups |
| II | [Interview bank · Senior](#services-interview-senior) | — | Design and trade-off questions with follow-ups |
| III | [Interview bank · Principal and architect](#services-interview-principal) | — | Strategy, scenario and system-design rounds with follow-ups |

## How every chapter works

Every chapter page has the same shape, so you always know where you are:

| Section | What it gives you | Why it's there |
|---|---|---|
| **In short** | The whole chapter in a few lines | So you can decide if you want to read it now |
| **The crisis** | A real-feeling problem: times, numbers, talk, the moment it went wrong | You feel the problem first. Then you remember the pattern that solved it |
| **The concept in plain English** | The theory, how it works and everyday examples | So you understand *why* it works, not only *what* to type |
| **Monolith vs microservices** | The problem on each side, one next to the other | Because the right answer depends on which side you are on |
| **The Azure solution** | Services, diagram, C# code, Bicep, good and bad points | So you can build it on Monday |
| **Production war stories** | Two or three more problems and their lessons | Real systems fail in more than one way |
| **Interview corner** | Short questions on this topic, with links to the interview bank | So you can explain it aloud, under pressure |
| **Key takeaways** | Five to eight points to remember | Your revision notes |

Why does the crisis come before the theory? Amit likes it that way. "When something breaks, I first want to know what happened," he says. "Then you can tell me the name for it."

"And where's the price?" asks Meera.

It's in the fourth and fifth rows: what each side costs, and what you give up.

You will also see these boxes:

> **Aha!** A moment when the idea becomes clear.

> **Production war story:** A short real-life problem and its lesson.

> **Watch out!** A trap that catches even experienced teams.

> **Try this yourself:** A small exercise for your own Azure subscription or code.

> **Mini-challenge:** A design question to think about before you read on.

The war stories in this section are **illustrative**. These kinds of problems happen on real systems, but here they are told through SwiftBite. The Azure services, features and code patterns are real. Check names and versions against Microsoft Learn, because Azure changes fast.

## Choose your reading path

You don't have to read everything. Find your row and follow the numbers.

| You are | Read in this order | Why |
|---|---|---|
| **A developer** moving into distributed systems | 1 → 2 → 4 → 5 → 6 → 9 | The patterns you write code for every week: boundaries, tracing, idempotency, messaging, safe releases |
| **A tech lead** whose monolith is starting to cause pain | 1 → 2 → 3 → 8 → 9 → 4 | When and how to split, where to host it, and how to release it without fear |
| **An architect** designing a platform | Everything in order, then the Principal interview bank | The full journey, then the hard questions you will get |
| **Preparing for an interview in two weeks** | See the plan below | |

If you are not sure which row is you, start from what you need this month:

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
| 1 | This page, Chapter 1 | Explain aloud "why monolith first" in 60 seconds |
| 2 | Chapter 2 | Draw SwiftBite's bounded contexts from memory |
| 3 | Chapter 3 | Explain database per service and CQRS with one example |
| 4 | Chapter 4 | Explain how a correlation ID moves through three services |
| 5 | Chapter 5 | Explain the double-charge fix from start to end |
| 6 | Chapter 6 | Compare Service Bus, Event Grid and Event Hubs in a table |
| 7 | Junior and mid-level interview bank | Answer every question out loud, then check |
| 8 | Chapter 7 | Draw gateway + BFFs + auth on a whiteboard |
| 9 | Chapter 8 | Defend a hosting choice for three different services |
| 10 | Chapter 9 | Explain blue-green vs canary with a story about going back |
| 11 | Chapter 10 | Explain managed identity to a manager who is not technical |
| 12 | Chapter 11 | Design multi-region for checkout; say your SLO (reliability target) |
| 13 | Senior interview bank | Time yourself: 3 minutes for each answer |
| 14 | Principal interview bank | Do one full system-design round with a friend |

Here is the same plan as a chart. Each week is a set of chapters that ends with an interview-bank check:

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

The list is short, and the last point is the best one.

- **You are comfortable with C# and ASP.NET Core.** Code samples use modern .NET (8 or later). Python appears only where it fits better.
- **You know the basics of HTTP APIs and SQL.** If you have built a simple web app that saves and reads data, you are ready.
- **An Azure subscription**, if you want to try things yourself. A free or pay-as-you-go subscription is enough for every "Try this yourself" exercise. Delete resource groups when you finish.
- **You do not need any microservices experience.** That is the point.

## Glossary: thirty words you'll own

"Dead-letter queue," Amit reads aloud. "That sounds like a crime film."

"It's a shelf for messages that nobody could process," you say. "We don't throw them away. Somebody looks at them later."

Don't learn this list by heart. Come back when a word stops you. For example, "bounded context" looks difficult. But for Geeta, an "order" is her dinner, and for Sonu it's a trip through the city. One word, two meanings: that's where the boundary is.

| Term | One-line meaning | Taught in |
|---|---|---|
| **Monolith** | One application, deployed as one unit, usually with one database | [Ch 1](#services-monolith) |
| **Big ball of mud** | A system with no clear structure inside, where everything depends on everything | [Ch 1](#services-monolith) |
| **Scale up / scale out** | A bigger machine vs more copies of the same machine | [Ch 1](#services-monolith) |
| **Read replica** | A read-only copy of a database for reports and heavy reads | [Ch 1](#services-monolith) |
| **Modular monolith** | One deployable app with strict internal module boundaries | [Ch 2](#services-breaking-monolith) |
| **SOA** | Service-oriented architecture: larger shared services, often joined by an enterprise bus | [Ch 2](#services-breaking-monolith) |
| **Microservice** | A small, independently deployable service that owns one business capability and its data | [Ch 2](#services-breaking-monolith) |
| **Bounded context** | The boundary inside which a word (like "order") has one exact meaning | [Ch 2](#services-breaking-monolith) |
| **Strangler Fig** | Replacing an old system piece by piece, with a router in front of it | [Ch 2](#services-breaking-monolith) |
| **Database per service** | Each service owns its data; others reach it only through the service's API or events | [Ch 3](#services-data) |
| **CQRS** | Separate models for writing data and for reading it | [Ch 3](#services-data) |
| **Polyglot persistence** | Using different database types for different services' needs | [Ch 3](#services-data) |
| **Correlation ID** | An ID that travels with a request so every log line about it can be joined | [Ch 4](#services-observability) |
| **Distributed trace** | The full tree of calls (spans) that one request made across services | [Ch 4](#services-observability) |
| **OpenTelemetry** | The open standard for collecting traces, metrics and logs | [Ch 4](#services-observability) |
| **Idempotency** | Doing the same operation twice has the same effect as doing it once | [Ch 5](#services-resilience) |
| **Exponential backoff** | Waiting longer after each failed retry, with a small random extra wait (jitter) | [Ch 5](#services-resilience) |
| **Circuit breaker** | Stopping calls to a failing dependency for a while so it can recover | [Ch 5](#services-resilience) |
| **Dead-letter queue** | Where messages go when they can't be processed after several tries | [Ch 5](#services-resilience) |
| **Saga** | A set of small transactions, each with an undo step, in place of one big transaction | [Ch 5](#services-resilience) |
| **Outbox pattern** | Saving an event in the same database transaction as the data change, then publishing it reliably | [Ch 5](#services-resilience) |
| **Eventual consistency** | Data in different places agrees *eventually*, not instantly | [Ch 5](#services-resilience) |
| **Pub/sub** | Publishers send events to a topic; any number of subscribers receive them | [Ch 6](#services-messaging) |
| **Event-driven architecture** | Services react to things that happened instead of calling each other and waiting | [Ch 6](#services-messaging) |
| **API gateway** | One front door for clients that handles routing, auth, limits and versions | [Ch 7](#services-gateways) |
| **Backend for Frontend (BFF)** | A thin backend shaped for one client, such as the mobile app | [Ch 7](#services-gateways) |
| **Service discovery** | How a service finds the network address of another service | [Ch 7](#services-gateways) |
| **Blue-green / canary** | Moving all traffic to a new copy at once vs moving a small share first | [Ch 9](#services-deployments) |
| **Feature flag** | A switch that turns code paths on or off without redeploying | [Ch 9](#services-deployments) |
| **Managed identity** | An Azure-managed identity for your app, so it needs no passwords | [Ch 10](#services-security) |
| **Private endpoint** | A private IP address in your VNet for an Azure service, so traffic never crosses the public internet | [Ch 10](#services-security) |
| **SLO and error budget** | A reliability target, and how much failure is allowed before you stop releasing features | [Ch 11](#services-scale) |

## A promise before you begin

This section rarely says "always" or "never". Real architecture is a set of trade-offs. Real people make them, under pressure, without all the facts. SwiftBite makes mistakes. Some decisions are wrong, and the team changes them later. This is the most realistic part of the story.

"So one app is right?" Meera asks at the end of launch day.

"It's right for four engineers," you say. "Ask me again when we have forty."

"That's not a real answer."

"It's the honest one." For example, one shared release is no problem for four people at one table. For six teams, it's a queue.

The goal is not to make you memorise the "right" architecture. The goal is to help you find the right architecture **for your situation**, and to explain why.

Back to launch day. There are three orders on the dashboard, one monolith in production, and a Friday night coming. Let us build it properly.

**Next:** [Chapter 1 · The humble monolith](#services-monolith)

## Summary

- The course follows SwiftBite, a food delivery company, as it grows.
- Each new problem introduces a new pattern.
- SwiftBite starts with a monolith and then makes it modular before splitting it.
- Not every part becomes a microservice.
- Real architecture is a set of trade-offs.

## Next steps

- [Chapter 1 · The humble monolith](#services-monolith)
- [Chapter 2 · Breaking the monolith](#services-breaking-monolith)

## Check your knowledge

**1. Why does the course tell a story instead of listing patterns?**

<details><summary>Show answer</summary>

A pattern makes sense only after you feel the problem it solves. So each chapter starts with a problem.

</details>

**2. What does SwiftBite do before it moves out any service?**

<details><summary>Show answer</summary>

It becomes a modular monolith. It draws clean walls inside one codebase, where mistakes are cheaper to fix.

</details>

**3. Is every part of the final system a microservice?**

<details><summary>Show answer</summary>

No. Notifications runs on Azure Functions, and the Partner Portal stays on App Service for most of the story. Hosting depends on the kind of work.

</details>

## Sources

- Martin Fowler, "MonolithFirst" and "StranglerFigApplication" (martinfowler.com).
- Sam Newman, *Building Microservices* (2nd edition, O'Reilly) and *Monolith to Microservices* (O'Reilly).
- Eric Evans, *Domain-Driven Design: Tackling Complexity in the Heart of Software* (Addison-Wesley).
- Chris Richardson, microservices.io: pattern language for microservices.
- Microsoft Azure Architecture Center: "Microservices architecture style" and "Design a microservices architecture" (learn.microsoft.com/azure/architecture/microservices).
- Microsoft Azure Well-Architected Framework (learn.microsoft.com/azure/well-architected).
- Betsy Beyer et al., *Site Reliability Engineering* (Google, O'Reilly): SLOs and error budgets.
