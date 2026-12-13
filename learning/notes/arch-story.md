---
title: The MelaPass story and the pattern map
track: Architecture Patterns on Azure
date: 2026-12-06
summary: The start of a beginner-friendly tour of architecture patterns on Azure, with the MelaPass ticketing story, the cast, the growth timeline, every pattern with an everyday analogy and how each chapter works.
---

## In short

This track teaches the core software architecture patterns in plain English, one everyday analogy at a time, and shows you how to build each one on Microsoft Azure. It does it through **one story**. You join **MelaPass**, a small UK ticketing start-up, just as its first app starts to creak. Over the next year and a bit, it grows from one web app and one database into a platform that survives 40,000 fans arriving in the same minute. Every chapter starts with a real problem at MelaPass, explains the pattern that fixes it, and builds it with real Azure services. This page is your map.

**You will learn:**

- why ticket drops make MelaPass a perfect teacher for architecture;
- who the cast are and what each of them cares about;
- the order in which the patterns arrive, and why that order matters;
- one everyday analogy for each of the 22 patterns in the track;
- what the finished year-two platform looks like on Azure;
- how every chapter is laid out, and which path through the track suits you.

> **Related tracks:** [Design Patterns: The NexusCommerce story and cross-link map](#dp-story); [Services: The SwiftBite story](#services-story); [Azure Services Field Guide: The HorizonCloud story and Azure service map](#azs-story).

## 09:58 on drop day

It's 09:58 on a Wednesday, your third day at MelaPass, and nobody in the office is talking.

Every screen shows the same countdown. At 10:00, tickets for **Diwali on the Common**, the biggest festival MelaPass has ever sold, go on sale. Milind Dabholkar, the product manager, stands behind Ganesh Mirajkar's desk with his arms folded tight.

"How many are waiting?" asks Ujwala Sabnis, the founder.

Ganesh refreshes a page. "About 38,000 on the event page right now."

On a normal Tuesday, MelaPass sees a few hundred people an hour. In the next sixty seconds it will see around **40,000**.

Ganesh built MelaPass in six weeks: one ASP.NET Core application on **Azure App Service**, talking to one **Azure SQL Database**. It was the right call. It got MelaPass to market and paid for every salary in this room. But that was eight months ago, and the app has grown in every direction since.

10:00. The countdown hits zero.

For two minutes, it holds. The event page is slow but alive. Then Rajendra Vaidya, who carries the on-call phone, says quietly, "Memory's climbing."

The ticket-PDF code, the part that draws a ticket with a QR code, has a small memory leak. On a quiet day it never matters. Today, thousands of PDFs are being drawn at once. Memory fills and the app restarts. Because the PDF code lives in the same process as everything else, **checkout restarts with it**. Fans halfway through paying see an error page.

"Can't we just add a bigger server?" asks Pournima Lele, the junior developer, from the next desk.

It's the question everybody asks first. But a bigger box only gives the leak more room to fill. The crash comes later; it still comes.

MelaPass sells the festival out in the end, slowly, painfully, and with a lot of angry posts from fans who were thrown out of checkout.

That afternoon, Sudhir Karnik, the principal cloud architect, pulls you into a meeting room with a whiteboard.

"Ganesh didn't do anything wrong," he says. "The app does exactly what it was designed to do six weeks after launch. The question is what it needs to do now. And my answer to almost every question you'll ask me this year is: **it depends, and here's on what**."

He draws a small box on the board and writes "the monolith" inside it.

"Over the next year we'll pull this apart, one problem at a time. Every time something hurts, we'll find the pattern that fixes that hurt. Not before."

That is this track: the year and a bit after that morning.

> **Aha!** Every architecture pattern is a fix for a pain somebody felt. Circuit breakers exist because one slow partner froze a whole app. Learn the pain first, and the pattern explains itself.

**All names, companies and numbers in this track are invented.** The Azure services, features and code patterns are real; check names and versions against Microsoft Learn, because Azure moves fast.

## Meet the cast

You'll meet the same people in every chapter. Each one sees the architecture through their own job.

| Who | Role | What they care about | What they'll ask you |
|---|---|---|---|
| **Ujwala Sabnis** | Founder and CEO | Sales, fans and cost | "Will this sell more tickets, and what will it cost us?" |
| **Sudhir Karnik** | Principal cloud architect, your mentor | Trade-offs, explained with analogies | "It depends. Here's on what." |
| **Ganesh Mirajkar** | Lead developer | The codebase he built in six weeks, and the team that now works in it | "Can we change this without breaking checkout?" |
| **Pournima Lele** | Junior developer | Understanding why, not just what | "Why not just add a bigger server?" |
| **Rajendra Vaidya** | Operations and on-call engineer | Sleep. Every outage reaches his phone at 3 a.m. | "How will I know it's broken, and how do I fix it?" |
| **Milind Dabholkar** | Product manager | Ticket drops, deadlines and new features | "Can we have it before the next drop?" |
| **Rupali Gadre** | Mobile app developer | Fast, small responses for phones on patchy signal | "Why is the app downloading 200 KB to show a price?" |
| **You** | A developer who has just joined MelaPass | Learning to design systems, not just write code | Whatever Pournima didn't ask first |

> **Watch out!** Ganesh is not the villain of this story. The first version of almost every successful product is a monolith, and it should be. The design let one leak take down checkout; judge a design by the moment it was made in.

## Meet MelaPass

**What it sells.** MelaPass sells tickets for festivals, concerts, cricket matches and theatre in the UK. Its biggest events are **Diwali on the Common**, the **Monsoon Beats** concert tour, the **Riverside T20** cricket final and the **Holi Colour Run**. Prices are in pounds (£).

**Who uses it.** Three kinds of people, with three very different needs:

| Who | Uses | What they need |
|---|---|---|
| **Fans** | The website and the mobile app | Find an event, pick a seat, pay, get a ticket. Fast, even when everybody else is doing the same thing |
| **Venues** | Handheld scanners at the gate | Check a ticket's QR code in under a second, even on a weak signal, and never let the same ticket in twice |
| **Organisers** | A web portal | Set up events and seat maps, watch sales live, get paid on time |

Behind the scenes, MelaPass talks to **the card payment partner**, which takes the money, and to one **old venue box-office system** that a few venues still use to sell tickets on the door.

**The ticket-drop problem.** Most of the time, MelaPass is a quiet shop. Then a popular event goes on sale at 10:00, and for ten minutes it's the busiest shop in the country.

```text
Fans arriving per minute (illustrative)

Tuesday 14:00  |#                            a few
Drop day 09:59 |######                       9000
Drop day 10:00 |############################ 40000
Drop day 10:10 |####                         6000
```

The chart shows why ticketing is such a good teacher. On a normal afternoon, MelaPass needs almost nothing. At 10:00 on drop day, it needs a hundred times more for a few minutes, and every request is fighting over the same few thousand seats. That shape creates four problems that drive this whole track:

1. **Spiky load.** You can't keep 100 times the servers running all year just for ten minutes. The platform has to grow fast and shrink again.
2. **Hot reads.** Tens of thousands of people refresh the same event page. Most of them are only reading.
3. **Contested writes.** Two fans must never get the same seat. Every booking has to be exactly right.
4. **Slow partners.** The card payment partner and the venue systems have their own limits. When they slow down, MelaPass must not fall over with them.

> **Interview tip:** "design a ticketing system" is really a question about these four problems. Name them in your first minute.

## The growth timeline

Each pattern arrives on the day a problem forces it, and not before. Here is the whole journey, from Ganesh's first six weeks to a second region in year two.

```mermaid
timeline
  title How MelaPass grows
  Month 0 to 2 : Layered monolith on App Service : One Azure SQL Database
  Month 9 : Twelve developers in one codebase : A PDF memory leak takes checkout down
  Month 10 to 14 : Five services on Container Apps : Each service owns its data
  Month 12 : OrderPlaced fans out through a Service Bus topic : The seat ledger becomes event-sourced
  Month 13 : Spiky jobs move to Azure Functions : Durable Functions runs refunds
  Month 15 : CQRS read model in Cosmos DB : Azure Managed Redis in front
  Month 16 : API Management as the front door : A web BFF and a mobile BFF
  Month 18 : Retry, timeout, circuit breaker and bulkhead : Dapr sidecars and an ambassador
  Month 19 to 20 : Booking saga and transactional outbox : Cache-aside and claim check
  Year two : Strangler fig retires the monolith : Virtual waiting room : A second stamp in West Europe
```

The same journey as a table, with the chapter that tells each part of it:

| When | What happens | Chapter |
|---|---|---|
| Month 0–2 | Ganesh builds the MVP as a layered monolith: ASP.NET Core on **Azure App Service**, one **Azure SQL Database**. Six weeks to launch. | [Ch 1 · Monolithic and layered](#arch-monolith-layered) |
| Month 9 | 12 developers in one codebase. A memory leak in ticket-PDF generation takes checkout down during a drop. One-line changes need a full redeploy. | [Ch 1](#arch-monolith-layered) → [Ch 2](#arch-microservices) |
| Month 10–14 | Split into services on **Azure Container Apps**: `catalogue-api`, `booking-api`, `payments-api`, `tickets-worker`, `notify-worker`. Each service owns its data. AKS is noted as an option for later, not used. | [Ch 2 · Microservices](#arch-microservices) |
| Month 12 | One `OrderPlaced` event fans out to tickets, email, loyalty points and analytics through a **Service Bus** topic. The seat ledger becomes event-sourced. | [Ch 3 · Event-driven, pub/sub and event sourcing](#arch-event-driven) |
| Month 13 | Spiky and scheduled jobs move to **Azure Functions** (Flex Consumption): ticket PDFs, refund batches, nightly payouts to venues. **Durable Functions** runs the refund workflow. | [Ch 4 · Serverless](#arch-serverless) |
| Month 15 | The event page gets 50,000 views a minute during a drop. Reads are split from writes: CQRS with a read model in **Cosmos DB** and **Azure Managed Redis**. | [Ch 5 · CQRS](#arch-cqrs) |
| Month 16 | Web, mobile and venue scanners all need different shapes of data. **Azure API Management** becomes the front door, with a mobile BFF and a web BFF. | [Ch 6 · API gateway and BFF](#arch-gateway-bff) |
| Month 18 | The card payment partner slows down during the Riverside T20 final drop, and threads pile up. Retry, timeout, circuit breaker and bulkhead go in. **Dapr** sidecars on Container Apps; an ambassador for the old venue box-office system. | [Ch 7 · Cloud resilience patterns](#arch-resilience) |
| Month 19–20 | Booking becomes a saga (hold seat → take payment → issue ticket, with compensations). Transactional outbox. Cache-aside. Claim check for large seat-map files. | [Ch 8 · Saga, outbox, cache-aside and claim check](#arch-data-workflow-patterns) |
| Year two | The last monolith pieces are retired with the strangler fig. A virtual waiting room uses queue-based load levelling with competing consumers. A second **deployment stamp** opens in West Europe for EU fans. | [Ch 9 · Strangler fig, load levelling and stamps](#arch-change-scale-patterns) |
| Year three | An AI help assistant for fans and AI-written event descriptions for organisers arrive, behind an **API Management** AI gateway, an orchestration service, grounding and safety layers. | [Ch 10 · AI integration reference architecture](#arch-ai-integration) |

> **In plain English:** architecture is a series of small bets, each made when you have enough evidence. It is not one big drawing made on day one. In month 0 to 2, a monolith was the cheapest way to find out whether anyone wanted the product.

## The pattern map

The whole track on one table. Each pattern has one **everyday analogy**, and its chapter uses the same one. The third column is the MelaPass pain the pattern removes.

| Pattern | Everyday analogy | The problem it solves at MelaPass | Chapter |
|---|---|---|---|
| **Monolith and layered (N-tier)** | A busy curry house: one building where front of house, kitchen and store room are the layers | Launch in six weeks with a tiny team, one app and one database | [Ch 1](#arch-monolith-layered) |
| **Microservices** | A food court of independent stalls | One leaky feature took checkout down, and 12 developers queued to deploy one app | [Ch 2](#arch-microservices) |
| **Event-driven architecture (EDA)** | A waiter pinning the order on the kitchen rail instead of walking it to every station | Checkout still called loyalty and analytics directly, so when the loyalty database slowed during a drop, checkout slowed with it | [Ch 3](#arch-event-driven) |
| **Publish/subscribe (pub/sub)** | A magazine subscription | One `OrderPlaced` event must reach four teams without checkout knowing who they are | [Ch 3](#arch-event-driven) |
| **Event sourcing** | A bank passbook | "Who held seat F12, and when?" had no answer, because the seat table only kept the latest state | [Ch 3](#arch-event-driven) |
| **Serverless** | Motion-sensor lights that are on only while someone is there | Ticket PDFs, refund batches and nightly payouts ran on servers that sat idle most of the day | [Ch 4](#arch-serverless) |
| **CQRS** | A curry house's order window vs its specials board | 50,000 event-page views a minute slowed down the database that bookings needed | [Ch 5](#arch-cqrs) |
| **API gateway** | The main gate of a festival ground | Every client called every service directly, and each service did its own keys and limits | [Ch 6](#arch-gateway-bff) |
| **Backend for frontend (BFF)** | A personal assistant for each director | The phone app downloaded big web-shaped responses on patchy signal | [Ch 6](#arch-gateway-bff) |
| **Retry** | Redialling a busy phone line after a short wait | A tiny network blip failed a payment that would have worked a second later | [Ch 7](#arch-resilience) |
| **Timeout** | Cancelling a taxi that is 20 minutes late for a 5-minute promise | Calls to a slow payment partner waited forever and held threads hostage | [Ch 7](#arch-resilience) |
| **Circuit breaker** | The fuse box in your house | Keeping on calling a partner that was clearly down made everything worse for everybody | [Ch 7](#arch-resilience) |
| **Bulkhead** | Watertight compartments in a ship | Slow payments used up every thread, so even the event page stopped loading | [Ch 7](#arch-resilience) |
| **Sidecar** | A motorcycle sidecar carrying the tools | Every service had copied the same retry, messaging and secrets code, slightly differently | [Ch 7](#arch-resilience) |
| **Ambassador** | An ambassador abroad who handles the language and paperwork for you | The old venue box-office system needed special, fragile handling from several services | [Ch 7](#arch-resilience) |
| **Saga** | Booking a holiday with flight, hotel and car, and cancelling the others if one fails | Hold seat, take payment, issue ticket: three services, no single transaction, and no clean undo | [Ch 8](#arch-data-workflow-patterns) |
| **Transactional outbox** | A village post office's outgoing tray that the van empties | A booking saved but its `OrderPlaced` event got lost, so a fan paid and got no ticket | [Ch 8](#arch-data-workflow-patterns) |
| **Cache-aside** | A chef's pots of the most-used sauces, kept by the stove | Venue and seat details were read from the database thousands of times a minute, unchanged | [Ch 8](#arch-data-workflow-patterns) |
| **Claim check** | A cloakroom ticket | Seat-map files were too big to send through the message broker | [Ch 8](#arch-data-workflow-patterns) |
| **Strangler fig** | Renovating a house one room at a time while living in it | The last pieces of the monolith had to go without a risky "big bang" rewrite | [Ch 9](#arch-change-scale-patterns) |
| **Queue-based load levelling with competing consumers** | A bakery's take-a-number ticket machine | 40,000 fans in one minute is more than booking can safely handle at once | [Ch 9](#arch-change-scale-patterns) |
| **Deployment stamps** | A coffee chain opening an identical shop in a new town | EU fans were far from UK South, and one deployment was one big blast radius | [Ch 9](#arch-change-scale-patterns) |

The same 22 patterns, grouped by the question each family answers:

```mermaid
mindmap
  root((MelaPass patterns))
    How is the app shaped
      Layered monolith
      Microservices
      Serverless
    How do parts talk
      Event-driven
      Pub/sub
      API gateway
      Backend for frontend
    How is data kept right
      Event sourcing
      CQRS
      Saga
      Transactional outbox
      Cache-aside
      Claim check
    How does it stay up
      Retry
      Timeout
      Circuit breaker
      Bulkhead
      Sidecar
      Ambassador
    How does it change and grow
      Strangler fig
      Queue-based load levelling
      Deployment stamps
```

> **Interview tip:** four pairs that sound alike come up again and again: event-driven vs pub/sub (a style vs one way to deliver), retry vs circuit breaker (try again vs stop trying), sidecar vs ambassador (a general helper vs a helper for outgoing calls) and CQRS vs event sourcing (split reads from writes vs store history as events).

> **Watch out!** A pattern map is not a shopping list. MelaPass earns each of the 22 over a year and a bit. A start-up that adopts them all on day one spends its money on plumbing instead of selling tickets.

## The final architecture at a glance

Here is where the story ends: the MelaPass platform in year two. Don't worry if half the boxes mean nothing yet. By the end of the track, you'll know which chapter put each one there.

```text
  Fans: web + app                 Venue scanners
        |                               |
        v (1)                           v (1)
+--------------------------------------------------+
| Front Door: one global entry  UK South + EU      |
+--------------------------------------------------+
                         | (2)
                         v
+--------------------------------------------------+
| API Management: keys  limits  routing            |
+--------------------------------------------------+
     | (3)                | (3)                | (3)
     v                    v                    |
+---------+         +------------+             |
| web-bff |         | mobile-bff |             |
+---------+         +------------+             |
     |                    |                    |
     v                    v                    v
+--------------------------------------------------+
| Container Apps    (every app has a Dapr sidecar) |
|  catalogue-api    booking-api    payments-api    |
+--------------------------------------------------+
     | (4)                | (5)                | (6)
     v                    v                    v
+----------+     +---------------+    +------------+
| Redis +  |     | Azure SQL     |    | card       |
| Cosmos   |     | bookings +    |    | payment    |
| DB views |     | outbox        |    | partner    |
+----------+     +---------------+    +------------+
                         | (7)
                         v
          +----------------------------------+
          | Service Bus: orders topic        |
          |   + waiting-room queue           |
          +----------------------------------+
              |            |             |
              v            v             v
       tickets-worker  notify-worker  Azure Functions
```

Walking through it, one fan buying one ticket during a drop:

1. **The edge.** The request reaches **Azure Front Door**, the global entry point, which sends UK fans to the UK South stamp and EU fans to the West Europe stamp. Scanners come in the same way.
2. **The front door.** **API Management** checks the caller's key, applies rate limits and routes the request.
3. **The personal assistants.** Web traffic goes to `web-bff` and app traffic to `mobile-bff`, each shaping responses for its own screen. Scanners go straight to the API they need.
4. **Reads.** The event page comes from the CQRS read model: **Azure Managed Redis** in front of a **Cosmos DB** view, so page views never touch the booking database.
5. **Writes.** During a drop, fans first join the `waiting-room` queue, and a few `waiting-room-worker` replicas admit them at a steady pace. Once admitted, `booking-api` holds the seat with a `SeatHeld` event in the `seat-events` ledger and saves the order as pending in **Azure SQL Database**. Once payment succeeds (step 6), it confirms the order and saves an outbox row in the same transaction.
6. **The risky call.** `payments-api` calls the card payment partner with a timeout, a retry, a circuit breaker and its own bulkhead (the .NET standard resilience handler, so retries have one owner).
7. **The fan-out.** The outbox publishes `OrderPlaced` to the `orders` topic on **Service Bus**. Tickets, email, loyalty and analytics each receive their own copy. **Azure Functions** draw the ticket PDF, and **Durable Functions** run any refund.

If the card partner goes down at step 6, the breaker trips and the fan gets a fast "busy", the bulkhead keeps the rest of booking working, the seat stays held for ten minutes, the saga releases it if payment never comes, and the event page at step 4 keeps loading. That sentence uses five patterns. By the end of this track, it will sound obvious.

The same platform, drawn with the exact Azure product names and resource names used in every chapter:

```mermaid
flowchart TB
  fans["Fans on web and mobile"]
  scan["Venue scanners"]
  afd["Azure Front Door<br/>afd-melapass"]
  apim["API Management<br/>apim-melapass-prod-uks"]
  subgraph cae["Container Apps environment cae-melapass-prod-uks"]
    bff["Azure Container Apps<br/>web-bff and mobile-bff"]
    apis["Azure Container Apps<br/>catalogue-api, booking-api, payments-api"]
    workers["Azure Container Apps<br/>tickets-worker, notify-worker"]
  end
  redis["Azure Managed Redis<br/>redis-melapass-prod-uks"]
  cosmos["Azure Cosmos DB<br/>seat-events and event-page-view"]
  sql["Azure SQL Database<br/>sqldb-booking"]
  sb["Service Bus<br/>topic orders, queue waiting-room"]
  func["Azure Functions<br/>func-melapass-tickets-prod-uks"]
  st["Storage Account<br/>stmelapassproduks"]
  weu["West Europe stamp<br/>rg-melapass-prod-weu"]
  fans --> afd
  scan --> afd
  afd -->|"UK fans"| apim
  afd -->|"EU fans"| weu
  apim --> bff
  apim --> apis
  bff --> apis
  apis -->|"reads"| redis
  apis -->|"reads and events"| cosmos
  apis -->|"bookings and outbox"| sql
  sql -->|"outbox relay"| sb
  sb --> workers
  sb --> func
  func -->|"PDFs and seat maps"| st
```

The UK South stamp lives in `rg-melapass-prod-uks`. Left off the drawing to keep it readable: **Key Vault** (`kv-melapass-prod-uks`), **Application Insights** (`appi-melapass-prod-uks`), **Log Analytics** (`log-melapass-prod-uks`) and **Event Hubs** for clickstream (`evhns-melapass-prod-uks`). The West Europe stamp is an identical copy.

> **In plain English:** fans come in through one door, reads and writes take different roads, slow partners are fenced off, and the slow jobs happen after the fan has already got their answer.

## How every chapter works

Every pattern in this track is taught with the same five parts, in the same order, so you always know where you are.

| Part | What it gives you, in one line |
|---|---|
| **The Simple Concept** | The pattern in plain English, opened with an everyday analogy, then a small table that maps each part of the analogy to a part of the software. |
| **How It Works (The Flow)** | A numbered, step-by-step walk of one request through MelaPass, with a plain-text ASCII diagram and what happens when a step fails. |
| **The Microsoft / Azure Stack** | Every component mapped to an Azure service (with why, and the alternative), a Mermaid reference architecture and a short, commented build snippet. |
| **Real-World Use Case** | One MelaPass feature built this way, told as a short story with illustrative numbers, plus one common industry example. |
| **Trade-offs (Pros & Cons)** | A pros and cons table, "Use it when" and "Avoid it when" lists covering cost, complexity, latency, skills and operations, and a one-line rule of thumb. |

In a chapter about **one** pattern (Chapters 1, 2, 4 and 5), those five parts are the chapter's main headings. In a chapter about **several** patterns (Chapters 3, 6, 7, 8 and 9), each pattern gets its own heading and its five parts sit under it, labelled with the pattern's name, such as "Retry: The Simple Concept".

Around the five parts, every chapter opens with **In short** and **The MelaPass moment** (the story beat that forces the pattern), and closes with **Common mistakes**, **Key takeaways**, five **Check yourself** questions with hidden answers, **Where to go deeper** and **Sources**.

Look out for the callouts: **Aha!** (the idea clicks), **In plain English** (a hard idea in one line), **Watch out!** (a common trap), **Try this yourself** (a small exercise), **Interview tip**, **War story** and 🔗 **Deep dive** (a link to a deeper track).

## Choose your reading path

Read in order if you can; the story builds. If you can't, pick the row that sounds like you.

| You are | Read in this order | Why |
|---|---|---|
| **A complete beginner** to system design | This page → 1 → 2 → 3 → 4 → 5 → 6 → 7 → 8 → 9 → the [decision matrix](#arch-decision-matrix) | The story builds on itself. Every chapter assumes only the ones before it |
| **Building on Azure now** and need an answer this week | This page → the [decision matrix](#arch-decision-matrix) → the chapter for your problem → its "Microsoft / Azure Stack" part | The matrix points you at the right pattern; the Azure part gives you the services and a starter snippet |
| **Preparing for interviews** | This page → 2 → 3 → 5 → 7 → 8 → 9 → the [decision matrix](#arch-decision-matrix) | These are the patterns interviewers ask about most. Practise each chapter's "Check yourself" out loud |
| **Already know the basics** and want the Azure view | Skim this page's pattern map → 4 → 6 → 7 → 9 → then the deeper tracks below | Serverless, gateways, resilience and stamps are where the Azure detail matters most |

Not sure which row is you? Ask yourself what you need this month:

```mermaid
flowchart TB
  q{"What do you need<br/>from this track?"}
  b["Beginner path<br/>every chapter in order"]
  a["Building now<br/>decision matrix, then one chapter"]
  i["Interview path<br/>Chapters 2, 3, 5, 7, 8, 9"]
  k["Azure view<br/>Chapters 4, 6, 7, 9"]
  q -->|"the whole picture, from zero"| b
  q -->|"a design decision this week"| a
  q -->|"an interview soon"| i
  q -->|"how Azure does it"| k
```

## What you need before you start

- **You can build a web API.** If you've written a small API that talks to a database, you're ready. Code samples use C# on .NET 10, the current long-term support release, and they're short and commented.
- **A basic idea of HTTP and SQL.** Requests, responses, status codes, tables and a `SELECT`.
- **No distributed-systems experience.** Every term is explained the first time it appears, and in the glossary below.
- **An Azure subscription, if you want to try things.** Most services here are cheap at low volume, but some charge for capacity even when idle, so delete each resource group when you're done.

## Glossary

Thirty words you'll meet in this track, each linked to the chapter that teaches it.

| Term | One-line meaning | Taught in |
|---|---|---|
| **Layer** | A slice of code with one job, such as screens, business rules or data access, inside one app | [Ch 1](#arch-monolith-layered) |
| **Tier** | A layer that runs on its own machine or service, such as the web app on App Service and the database on Azure SQL | [Ch 1](#arch-monolith-layered) |
| **Coupling** | How much one part breaks when another part changes. Low is good | [Ch 1](#arch-monolith-layered) |
| **Cohesion** | How well the code inside one part belongs together. High is good | [Ch 1](#arch-monolith-layered) |
| **Scale up** | Give one machine more CPU and memory: a bigger server | [Ch 1](#arch-monolith-layered) |
| **Scale out** | Run more copies of the same app side by side: more servers | [Ch 2](#arch-microservices) |
| **Stateless** | A service that keeps nothing in its own memory between requests, so any copy can answer any request | [Ch 2](#arch-microservices) |
| **Blast radius** | How much else goes down when one thing fails | [Ch 2](#arch-microservices) |
| **Latency** | How long one request takes, start to finish | [Ch 2](#arch-microservices) |
| **Throughput** | How many requests the system finishes per second or minute | [Ch 2](#arch-microservices) |
| **Managed identity** | An identity Azure gives your app, so it can reach other services with no password in the code | [Ch 2](#arch-microservices) |
| **Event** | A message saying something already happened, such as `OrderPlaced`. Named in the past tense | [Ch 3](#arch-event-driven) |
| **Command** | A message asking for something to happen, such as "issue this ticket". It can be refused | [Ch 3](#arch-event-driven) |
| **Message broker** | The post office between services: it accepts messages and delivers them later, even if the receiver was busy. Service Bus is one | [Ch 3](#arch-event-driven) |
| **Queue** | A line of messages where each message is handled by exactly one receiver | [Ch 3](#arch-event-driven) |
| **Topic** | A channel where each message is copied to every subscriber | [Ch 3](#arch-event-driven) |
| **Subscription** | One subscriber's own copy of a topic's messages, such as the `email` subscription on `orders` | [Ch 3](#arch-event-driven) |
| **Eventual consistency** | Copies of data agree a little later, not instantly. Like a bank transfer that shows on your app a minute after it left the other account | [Ch 3](#arch-event-driven) |
| **Cold start** | The short delay when a serverless platform starts a fresh copy of your code for the first request | [Ch 4](#arch-serverless) |
| **Read model** | A copy of data shaped for one screen, kept fast to read and updated from the writes | [Ch 5](#arch-cqrs) |
| **Partition** | One slice of a big data set or message stream, so the work can be spread across machines | [Ch 5](#arch-cqrs) |
| **Rate limit** | A cap on how many requests a caller may make in a period, to protect the system | [Ch 6](#arch-gateway-bff) |
| **Transient fault** | A brief failure that fixes itself, like a dropped connection, so trying again a moment later usually works | [Ch 7](#arch-resilience) |
| **Exponential backoff** | Waiting longer after each failed retry, with a little randomness, so callers don't all retry at once | [Ch 7](#arch-resilience) |
| **Idempotent** | Doing the same thing twice has the same effect as doing it once. Pressing a lift button five times still calls one lift | [Ch 7](#arch-resilience) |
| **Compensating action** | The undo step for something already done, such as refunding a payment when the ticket can't be issued | [Ch 8](#arch-data-workflow-patterns) |
| **Dead-letter queue** | Where a message goes after it has failed too many times, so a person can look at it | [Ch 8](#arch-data-workflow-patterns) |
| **Back-pressure** | A busy part telling callers to slow down, instead of silently drowning | [Ch 9](#arch-change-scale-patterns) |
| **Competing consumers** | Several copies of a worker pulling from the same queue, each taking the next message | [Ch 9](#arch-change-scale-patterns) |
| **Deployment stamp** | One complete, identical copy of the platform, serving one region or group of customers | [Ch 9](#arch-change-scale-patterns) |

## How this track connects to the rest of the Lab

This track is the friendly front door. For more depth, the sibling tracks below pick each topic up.

| Track | Start here | What it adds | Go there when |
|---|---|---|---|
| **Design Patterns** | [The NexusCommerce story and cross-link map](#dp-story) | The strict, boundary-focused version of most patterns here, from hexagonal code to sagas and stamps, with a [pattern selection matrix](#dp-selection-matrix/h-the-selection-matrix) | You know what a pattern is and want its exact rules and edge cases |
| **Services** | [The SwiftBite story](#services-story) | The full monolith-to-microservices journey, including the [modular monolith middle path](#services-breaking-monolith/h-the-middle-path-the-modular-monolith) | You're about to split a real monolith |
| **Messaging** | [The QuickCart story](#messaging-story) | Brokers in depth: delivery guarantees, ordering, the outbox and [choosing a broker](#messaging-choosing/h-the-five-questions-in-order) | Events and queues are now central to your design |
| **Azure Services Field Guide** | [The HorizonCloud story and Azure service map](#azs-story) | Production configuration for each Azure service, and a chooser for [Container Apps or AKS](#azs-chooser/h-containers-container-apps-or-aks) | You've picked a pattern and need to configure the services well |
| **Observability and SRE** | [The PulsePay story and cross-link map](#sre-story) | Logs, traces, SLOs, alerts and incident response | Your distributed system works and you need to know when it doesn't |
| **System Design** | [The PulseStream story](#sd-story) | Scaling fundamentals and interview-style designs, including [scaling up vs out](#sd-scaling/h-vertical-vs-horizontal-scaling-a-bigger-truck-or-more-trucks) and a [flash-sale checkout](#sd-case-flash-sale) close to a ticket drop | You're preparing for a system-design interview |
| **Kubernetes and AKS** | [The CloudCart story and cross-link map](#k8s-story) | Running containers on AKS, the option MelaPass notes for later | You outgrow Container Apps |
| **Security and Identity** | [The VaultPay story and cross-link map](#sec-story) | Identity, secrets and zero-trust networking | You're securing the platform these patterns build |
| **Databases in Depth** | [The ShopScale story and cross-link map](#db-story) | Indexing, partitioning, replication and Cosmos DB modelling | Your read model or event store needs tuning |

> 🔗 **Deep dive:** for the same journey told as a strict pattern catalogue, read [the cross-link map in the Design Patterns track](#dp-story/h-the-cross-link-map); for the people-and-process side of splitting a monolith, read [Breaking the monolith](#services-breaking-monolith).

## A promise before you begin

This track rarely says "always" or "never". Sudhir's "it depends, and here's on what" isn't a dodge; it's the job. Every pattern makes one thing better and something else worse, and the skill is knowing which trade you're making.

Back to the whiteboard: one box that says "the monolith", and 40,000 fans who'll be back for the next drop. Let's start where Ganesh started, with one kitchen that does everything.

**Next:** [Chapter 1 · Monolithic and layered (N-tier) architecture](#arch-monolith-layered)

## Sources

- Microsoft Learn, Azure Architecture Center, "Architecture styles": https://learn.microsoft.com/en-us/azure/architecture/guide/architecture-styles/
- Microsoft Learn, "N-tier architecture style": https://learn.microsoft.com/en-us/azure/architecture/guide/architecture-styles/n-tier
- Microsoft Learn, "Microservices architecture style": https://learn.microsoft.com/en-us/azure/architecture/guide/architecture-styles/microservices
- Microsoft Learn, "Event-driven architecture style": https://learn.microsoft.com/en-us/azure/architecture/guide/architecture-styles/event-driven
- Microsoft Learn, "Cloud design patterns": https://learn.microsoft.com/en-us/azure/architecture/patterns/
- Microsoft Learn, "CQRS pattern": https://learn.microsoft.com/en-us/azure/architecture/patterns/cqrs
- Microsoft Learn, "Circuit Breaker pattern": https://learn.microsoft.com/en-us/azure/architecture/patterns/circuit-breaker
- Microsoft Learn, "Strangler Fig pattern": https://learn.microsoft.com/en-us/azure/architecture/patterns/strangler-fig
- Microsoft Learn, "Queue-Based Load Leveling pattern": https://learn.microsoft.com/en-us/azure/architecture/patterns/queue-based-load-leveling
- Microsoft Learn, "Deployment Stamps pattern": https://learn.microsoft.com/en-us/azure/architecture/patterns/deployment-stamp
- Microsoft Learn, "Azure Container Apps overview": https://learn.microsoft.com/en-us/azure/container-apps/overview
- Microsoft Learn, "Azure Functions Flex Consumption plan hosting": https://learn.microsoft.com/en-us/azure/azure-functions/flex-consumption-plan
- Microsoft Learn, "Azure Well-Architected Framework": https://learn.microsoft.com/en-us/azure/well-architected/
- Martin Fowler, "MonolithFirst": https://martinfowler.com/bliki/MonolithFirst.html
