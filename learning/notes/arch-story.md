---
title: The MelaPass story and the pattern map
track: Architecture Patterns on Azure
date: 2026-12-06
summary: The start of a beginner-friendly tour of architecture patterns on Azure, with the MelaPass ticketing story, the cast, the growth timeline, every pattern with an everyday analogy and how each chapter works.
---

Think of a small shop with one door. On most days, that door is wide enough. Then, one morning at ten o'clock, the people of a whole stadium stand outside, and they all want to come in now. Here you meet the ticket company that lives with such mornings, and you learn to find the chapter that helps with your own problem.

## Learning objectives

After reading this page, you'll be able to:

- Describe the problem MelaPass faces when tickets go on sale.
- Identify the people in the story and what each one cares about.
- Explain why each pattern appears only when a problem needs it.
- Find the chapter that matches your problem.
- Choose a reading path that fits you.

## In short

This track teaches the main software architecture patterns in plain English. Each pattern has one everyday analogy (comparison). You also learn how to build each one on Microsoft Azure.

The track uses **one story**. You join **MelaPass**, a small UK company that sells tickets. Its first app is just starting to have problems.

In about two years, it grows. It starts as one web app and one database. It ends as a platform that can handle 40,000 fans arriving in the same minute.

Every chapter does three things:

- starts with a real problem at MelaPass;
- explains the pattern that fixes it;
- builds it with real Azure services.

This page is your map.

> **Related tracks:** [Design Patterns: The NexusCommerce story and cross-link map](#dp-story); [Services: The SwiftBite story](#services-story); [Azure Services Field Guide: The HorizonCloud story and Azure service map](#azs-story).

## Words you need

| Word | Simple meaning |
|---|---|
| Architecture | How the main parts of a system are arranged and how they talk |
| Pattern | A known way to solve a common problem |
| Ticket drop | The moment when tickets go on sale, and many people arrive together |
| Monolith | One app that does everything and is deployed as one piece |
| Deploy | Put a new version of the app live |
| Service | A small app that does one job |
| Load | How much work the system has to do |
| Request | One call from a browser or app to the server |
| Memory leak | The app keeps using more memory and never gives it back |
| Outage | A time when the system does not work |
| Queue | A line of messages or people waiting their turn |
| On-call | The person who must fix problems, even at night |

## 09:58 on drop day

It is 09:58 on a Wednesday. It is your third day at MelaPass. Nobody in the office is talking.

Every screen shows the same countdown. At 10:00, tickets go on sale for **Diwali on the Common**. It is the biggest festival MelaPass has ever sold. Mohan, the product manager, stands behind Amit's desk. His arms are folded tight.

"How many are waiting?" asks Sunita, the founder.

Amit refreshes a page. "About 38,000 on the event page right now."

On a normal Tuesday, MelaPass sees a few hundred people an hour. In the next sixty seconds it will see around **40,000**.

Amit built MelaPass in six weeks. It is one ASP.NET Core application on **Azure App Service**. It talks to one **Azure SQL Database**.

This was the right choice. It got MelaPass to market, and it paid every salary in this room. But that was eight months ago. Since then, the app has grown in every direction.

10:00. The countdown reaches zero.

For two minutes, the app keeps working. The event page is slow but still loads. Then Suresh, who carries the on-call phone, says quietly, "Memory's climbing."

One part of the code makes the ticket PDF, with a QR code on it. There is a small memory leak in it. On a quiet day, nobody notices. Today, the app is making thousands of PDFs at the same time. The memory fills up, and the app restarts.

The PDF code runs in the same process (running program) as everything else. So **checkout restarts too**. Fans who are in the middle of paying see an error page.

"Can't we just add a bigger server?" asks Neha, the junior developer, from the next desk.

Everybody asks this question first. But a bigger server only gives the leak more memory to fill. The crash happens later, but it still happens.

In the end, MelaPass sells all the festival tickets. It is slow and painful. Many fans were thrown out of checkout, and they post angry messages.

That afternoon, Arjun, the principal (very senior) cloud architect, takes you into a meeting room with a whiteboard.

"Amit didn't do anything wrong," he says. "The app does exactly what it was designed to do six weeks after launch. The question is what it needs to do now. And my answer to almost every question you'll ask me this year is: **it depends, and here's on what**."

He draws a small box on the board and writes "the monolith" inside it.

"Over the next year we'll split this into parts, one problem at a time. Every time something hurts, we'll find the pattern that fixes that problem. Not before."

That is what this track is about: the year and a bit after that morning.

> **Aha!** Every architecture pattern fixes a problem that somebody really had. For example, circuit breakers exist because one slow partner stopped a whole app. Learn the problem first. Then the pattern is easy to understand.

**All names, companies and numbers in this track are invented.** The Azure services, features and code patterns are real. Azure changes fast, so check names and versions against Microsoft Learn.

## Meet the cast

You will meet the same people in every chapter. Each one looks at the architecture from their own job.

| Who | Role | What they care about | What they'll ask you |
|---|---|---|---|
| **Sunita** | Founder and CEO | Sales, fans and cost | "Will this sell more tickets, and what will it cost us?" |
| **Arjun** | Principal cloud architect, your mentor (guide) | Trade-offs (what you gain and what you lose), explained with analogies | "It depends. Here's on what." |
| **Amit** | Lead developer | The code he built in six weeks, and the team that now works on it | "Can we change this without breaking checkout?" |
| **Neha** | Junior developer | Understanding why, not just what | "Why not just add a bigger server?" |
| **Suresh** | Operations and on-call engineer | Sleep. Every outage rings his phone at 3 a.m. | "How will I know it's broken, and how do I fix it?" |
| **Mohan** | Product manager | Ticket drops, deadlines and new features | "Can we have it before the next drop?" |
| **Pooja** | Mobile app developer | Fast, small responses for phones with a weak, unsteady signal | "Why is the app downloading 200 KB to show a price?" |
| **You** | A developer who has just joined MelaPass | Learning to design systems, not just write code | Whatever Neha didn't ask first |

> **Watch out!** Amit is not the bad person in this story. The first version of almost every successful product is a monolith, and it should be. His design let one leak stop checkout. But judge a design by the time when it was made.

## Meet MelaPass

Fans, venues and organisers all use MelaPass, and each group needs something else from it. Those needs shape every design choice later.

**What it sells.** MelaPass sells tickets in the UK for festivals, concerts, cricket matches and theatre. Its biggest events are **Diwali on the Common**, the **Monsoon Beats** concert tour, the **Riverside T20** cricket final and the **Holi Colour Run**. Prices are in pounds (£).

**Who uses it.** Three kinds of people, with three very different needs:

| Who | Uses | What they need |
|---|---|---|
| **Fans** | The website and the mobile app | Find an event, pick a seat, pay, get a ticket. It must be fast, even when everybody else is doing the same |
| **Venues** (event places) | Handheld scanners at the gate | Check a ticket's QR code in under a second, even on a weak signal. Never let the same ticket in twice |
| **Organisers** | A web portal (website for staff) | Set up events and seat maps, watch sales live, get paid on time |

In the background, MelaPass talks to two other systems:

- **the card payment partner**, which takes the money;
- one **old venue box-office system**, which a few venues still use to sell tickets at the door.

**The ticket-drop problem.** Most of the time, MelaPass is a quiet shop. Then a popular event goes on sale at 10:00. For ten minutes, it is the busiest shop in the country.

```text
Fans arriving per minute (illustrative)

Tuesday 14:00  |#                            a few
Drop day 09:59 |######                       9000
Drop day 10:00 |############################ 40000
Drop day 10:10 |####                         6000
```

On a normal afternoon, MelaPass needs almost nothing. At 10:00 on drop day, it needs thousands of times more for a few minutes. Every request is also competing for the same few thousand seats. This creates four problems, and they drive the whole track:

1. **Spiky load** (sudden, short, very high traffic). You cannot run 100 times the servers all year just for ten minutes. The platform must grow fast and then shrink again.
2. **Hot reads.** Tens of thousands of people refresh the same event page. Most of them are only reading. For example, a fan opens the Diwali page ten times and buys once.
3. **Contested writes** (many people trying to change the same data). Two fans must never get the same seat. Every booking must be exactly right.
4. **Slow partners.** The card payment partner and the venue systems have their own limits. When they slow down, MelaPass must not fail with them. For example, a slow card payment must not stop other fans from reading the event page.

> **Interview tip:** "design a ticketing system" is really a question about these four problems. Name them in your first minute.

## The growth timeline

In month 2, MelaPass is one app with one database. In year two, it runs in two regions. Nobody drew that picture on day one.

> [!IMPORTANT]
> Don't try to use every pattern from the start. In this story, each one has to earn its place by solving a problem.

Here is the whole journey, from Amit's first six weeks to a second region in year two.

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

In year two, Neha finds a photo of Arjun's whiteboard from month 9. There is one box on it, and nothing else.

> **Neha:** "You knew that we'd need queues and a second region. Why didn't you draw them?"
>
> **Arjun:** "I didn't know. I only knew that something would hurt next. A second region in month 9? For whom? We had no EU fans."
>
> **Mohan:** "And I'd have asked for all of it before the next drop."

Here is the same journey as a table. In the middle column, look for the thing that hurt. It's the reason for the chapter on the right.

| When | What happens | Chapter |
|---|---|---|
| Month 0–2 | Amit builds the MVP (first small working product) as a layered monolith: ASP.NET Core on **Azure App Service**, one **Azure SQL Database**. Six weeks to launch. | [Ch 1 · Monolithic and layered](#arch-monolith-layered) |
| Month 9 | 12 developers work in one codebase. During a drop, a memory leak in the ticket-PDF code takes checkout down. A one-line change needs the whole app deployed again. | [Ch 1](#arch-monolith-layered) → [Ch 2](#arch-microservices) |
| Month 10–14 | The app is split into services on **Azure Container Apps**: `catalogue-api`, `booking-api`, `payments-api`, `tickets-worker`, `notify-worker`. Each service owns its data. AKS is noted as a later option, but not used. | [Ch 2 · Microservices](#arch-microservices) |
| Month 12 | One `OrderPlaced` event goes to tickets, email, loyalty points and analytics through a **Service Bus** topic. The seat ledger (seat record book) becomes event-sourced. | [Ch 3 · Event-driven, pub/sub and event sourcing](#arch-event-driven) |
| Month 13 | Jobs that are sudden or run on a timetable move to **Azure Functions** (Flex Consumption): ticket PDFs, refund batches, nightly payments to venues. **Durable Functions** runs the refund workflow (series of steps). | [Ch 4 · Serverless](#arch-serverless) |
| Month 15 | The event page gets 50,000 views a minute during a drop. Reads are separated from writes: CQRS with a read model in **Cosmos DB** and **Azure Managed Redis**. | [Ch 5 · CQRS](#arch-cqrs) |
| Month 16 | Web, mobile and venue scanners all need data in different shapes. **Azure API Management** becomes the front door, with a mobile BFF and a web BFF. | [Ch 6 · API gateway and BFF](#arch-gateway-bff) |
| Month 18 | The card payment partner slows down during the Riverside T20 final drop, and waiting threads build up. Retry, timeout, circuit breaker and bulkhead are added. **Dapr** sidecars run on Container Apps, and an ambassador handles the old venue box-office system. | [Ch 7 · Cloud resilience patterns](#arch-resilience) |
| Month 19–20 | Booking becomes a saga (hold seat → take payment → issue ticket, with undo steps). Transactional outbox. Cache-aside. Claim check for large seat-map files. | [Ch 8 · Saga, outbox, cache-aside and claim check](#arch-data-workflow-patterns) |
| Year two | The last parts of the monolith are removed with the strangler fig. A virtual waiting room uses queue-based load levelling with competing consumers. A second **deployment stamp** opens in West Europe for EU fans. | [Ch 9 · Strangler fig, load levelling and stamps](#arch-change-scale-patterns) |
| Year three | An AI help assistant for fans and AI-written event descriptions for organisers arrive. They sit behind an **API Management** AI gateway, an orchestration (coordinating) service, grounding and safety layers. | [Ch 10 · AI integration reference architecture](#arch-ai-integration) |

> **In plain English:** architecture is a series of small decisions. You make each one when you have enough evidence. It is not one big drawing made on day one. For example, the refund workflow came in month 13, after refunds had stopped halfway. In months 0 to 2, a monolith was the cheapest way to find out if anyone wanted the product.

> **Why Service Bus, and not a direct call to each service?** One `OrderPlaced` goes to tickets, email, loyalty points and analytics. With direct calls, checkout waits for all four, and one sleeping service stops a sale. The topic stores a copy for each of them, and checkout goes on. **I'd change when** the caller needs the answer now. "Is this seat free?" stays a direct call. [Duel in detail](#why-messaging/h-service-bus-or-a-direct-call)

## The pattern map

A **pattern** is a known way to solve a common problem. You don't need to learn the 22 names now.

Read the third column first. It's the MelaPass problem that the pattern removes. Each pattern also has one **everyday analogy**, and its chapter uses the same one.

| Pattern | Everyday analogy | The problem it solves at MelaPass | Chapter |
|---|---|---|---|
| **Monolith and layered (N-tier)** | A busy curry house: one building where the dining area, kitchen and store room are the layers | Launch in six weeks with a very small team, one app and one database | [Ch 1](#arch-monolith-layered) |
| **Microservices** | A food court with independent stalls | One leaking feature took checkout down, and 12 developers waited in line to deploy one app | [Ch 2](#arch-microservices) |
| **Event-driven architecture (EDA)** | A waiter pins the order on the kitchen rail instead of walking it to every cook | Checkout still called loyalty and analytics directly. So when the loyalty database slowed during a drop, checkout slowed too | [Ch 3](#arch-event-driven) |
| **Publish/subscribe (pub/sub)** | A magazine subscription | One `OrderPlaced` event must reach four teams, and checkout must not need to know who they are | [Ch 3](#arch-event-driven) |
| **Event sourcing** | A bank passbook | Nobody could answer "Who held seat F12, and when?", because the seat table only kept the latest state | [Ch 3](#arch-event-driven) |
| **Serverless** | Motion-sensor lights that are on only while someone is there | Ticket PDFs, refund batches and nightly venue payments ran on servers that did nothing most of the day | [Ch 4](#arch-serverless) |
| **CQRS** | A curry house's order window and its separate specials board | 50,000 event-page views a minute slowed the database that bookings needed | [Ch 5](#arch-cqrs) |
| **API gateway** | The main gate of a festival ground | Every client called every service directly, and each service managed its own keys and limits | [Ch 6](#arch-gateway-bff) |
| **Backend for frontend (BFF)** | A personal assistant for each director | The phone app downloaded big responses made for the web, on a weak signal | [Ch 6](#arch-gateway-bff) |
| **Retry** | Calling a busy phone number again after a short wait | A very short network problem failed a payment that would have worked a second later | [Ch 7](#arch-resilience) |
| **Timeout** | Cancelling a taxi that is 20 minutes late when it promised 5 minutes | Calls to a slow payment partner waited for ever and kept threads busy | [Ch 7](#arch-resilience) |
| **Circuit breaker** | The fuse box in your house | We kept calling a partner that was clearly down, and this made things worse for everybody | [Ch 7](#arch-resilience) |
| **Bulkhead** | Watertight rooms in a ship | Slow payments used all the threads, so even the event page stopped loading | [Ch 7](#arch-resilience) |
| **Sidecar** | A motorcycle sidecar that carries the tools | Every service had copied the same retry, messaging and secrets code, each a little differently | [Ch 7](#arch-resilience) |
| **Ambassador** | A helper in a foreign country who handles the language and paperwork for you | The old venue box-office system needed special, easily broken code in several services | [Ch 7](#arch-resilience) |
| **Saga** | Booking a holiday with flight, hotel and car, and cancelling the others if one fails | Hold seat, take payment, issue ticket: three services, no single transaction, and no simple undo | [Ch 8](#arch-data-workflow-patterns) |
| **Transactional outbox** | The outgoing mail tray at a village post office, which the van empties | A booking was saved but its `OrderPlaced` event was lost, so a fan paid and got no ticket | [Ch 8](#arch-data-workflow-patterns) |
| **Cache-aside** | A chef keeps pots of the most-used sauces next to the stove | Venue and seat details were read from the database thousands of times a minute, though they had not changed | [Ch 8](#arch-data-workflow-patterns) |
| **Claim check** | A cloakroom ticket | Seat-map files were too big to send through the message broker (message delivery service) | [Ch 8](#arch-data-workflow-patterns) |
| **Strangler fig** | Repairing a house one room at a time while you live in it | The last parts of the monolith had to go, without a risky "rewrite everything at once" | [Ch 9](#arch-change-scale-patterns) |
| **Queue-based load levelling with competing consumers** | A take-a-number ticket machine at a bakery | 40,000 fans in one minute is more than booking can safely handle at once | [Ch 9](#arch-change-scale-patterns) |
| **Deployment stamps** | A coffee chain opens an identical shop in a new town | EU fans were far from UK South, and with one deployment, one failure could hit everyone | [Ch 9](#arch-change-scale-patterns) |

Here are the same 22 patterns, grouped by the question each group answers:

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

> **Interview tip:** four pairs that sound alike come up again and again:
>
> - event-driven and pub/sub (a style, and one way to deliver);
> - retry and circuit breaker (try again, and stop trying);
> - sidecar and ambassador (a general helper, and a helper for outgoing calls);
> - CQRS and event sourcing (split reads from writes, and store history as events).

> **Watch out!** A pattern map is not a shopping list. MelaPass needs each of the 22 only after a year and a bit. A start-up that uses them all on day one spends its money on technical setup instead of selling tickets.

## The final architecture at a glance

This is where the story ends: the MelaPass platform in year two. Do not worry if half the boxes mean nothing to you yet. By the end of the track, you will know which chapter added each one.

Sunita sees this drawing on Arjun's screen.

> **Sunita:** "So many boxes. Which one sells the ticket?"
>
> **Arjun:** "None of them alone. Follow one fan from the top to the bottom. Every box on the way does one small job."
>
> **Neha:** "I count seven steps, for one ticket! Amit's first app did it alone."
>
> **Suresh:** "Yes. And when one part stopped, everything stopped. Now I want the other parts to go on working."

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

Here is what happens when one fan buys one ticket during a drop:

1. **The edge** (first point of entry). The request reaches **Azure Front Door**, the global entry point. It sends UK fans to the UK South stamp and EU fans to the West Europe stamp. Scanners come in the same way.
2. **The front door.** **API Management** checks the caller's key, applies rate limits and sends the request to the right place.
3. **The personal assistants.** Web traffic goes to `web-bff` and app traffic goes to `mobile-bff`. Each one shapes responses for its own screen. Scanners go straight to the API they need.
4. **Reads.** The event page comes from the CQRS read model: **Azure Managed Redis** in front of a **Cosmos DB** view. So page views never touch the booking database.
5. **Writes.** During a drop, this happens in order:
   - Fans first join the `waiting-room` queue.
   - A few `waiting-room-worker` replicas (copies) let them in at a steady speed.
   - Then `booking-api` holds the seat with a `SeatHeld` event in the `seat-events` ledger.
   - It saves the order as pending in **Azure SQL Database**.
   - When payment succeeds (step 6), it confirms the order and saves an outbox row in the same transaction.
6. **The risky call.** `payments-api` calls the card payment partner with a timeout, a retry, a circuit breaker and its own bulkhead. It uses the .NET standard resilience handler, so only one place controls retries.
7. **The fan-out** (one message going to many). The outbox publishes `OrderPlaced` to the `orders` topic on **Service Bus**. Tickets, email, loyalty and analytics each get their own copy. **Azure Functions** make the ticket PDF, and **Durable Functions** run any refund.

Now suppose the card partner goes down at step 6:

- the breaker trips (switches off), and the fan quickly gets a "busy" message;
- the bulkhead keeps the rest of booking working;
- the seat stays held for ten minutes;
- the saga releases the seat if payment never comes;
- the event page at step 4 keeps loading.

> **Mohan:** "The fan only sees 'busy'? That's a lost sale!"
>
> **Suresh:** "In month 9, checkout stopped for everybody. Now one fan waits a moment, and their seat waits too. The others don't notice anything."

That uses five patterns. By the end of this track, it will sound obvious.

Here is the same platform, drawn with the exact Azure product names and resource names used in every chapter:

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

The UK South stamp is in `rg-melapass-prod-uks`. To keep the drawing easy to read, these are not shown:

- **Key Vault** (`kv-melapass-prod-uks`);
- **Application Insights** (`appi-melapass-prod-uks`);
- **Log Analytics** (`log-melapass-prod-uks`);
- **Event Hubs** for clickstream (record of clicks) (`evhns-melapass-prod-uks`).

The West Europe stamp is an identical copy.

The long names help at night. For example, an alert with `sqldb-booking` in it tells Suresh at once that bookings are in trouble, not the event page.

> **In plain English:** all fans come in through one door. Reads and writes take different paths. Slow partners are kept separate. Slow jobs run after the fan already has an answer.

## How every chapter works

Every pattern in this track is taught in the same five parts, in the same order. So you always know where you are.

> [!TIP]
> If a chapter feels hard, read only the simple concept first. Then come back for the details.

The first part needs no code at all, and the last one names the price:

| Part | What it gives you, in one line |
|---|---|
| **The Simple Concept** | The pattern in plain English. It starts with an everyday analogy, then a small table that matches each part of the analogy to a part of the software. |
| **How It Works (The Flow)** | One request through MelaPass, step by step with numbers. It has a plain-text ASCII diagram and shows what happens when a step fails. |
| **The Microsoft / Azure Stack** | Each part matched to an Azure service (with why, and the other choice), a Mermaid reference architecture and a short code example with comments. |
| **Real-World Use Case** | One MelaPass feature built this way, told as a short story with illustrative numbers, plus one common industry example. |
| **Trade-offs (Pros & Cons)** | A table of good and bad points, and "Use it when" and "Avoid it when" lists. They cover cost, complexity, latency (delay), skills and operations. It ends with a one-line simple rule. |

Some chapters are about **one** pattern (Chapters 1, 2, 4 and 5). There, the five parts are the main headings of the chapter.

Other chapters are about **several** patterns (Chapters 3, 6, 7, 8 and 9). There, each pattern has its own heading. Its five parts sit under it and carry the pattern's name, such as "Retry: The Simple Concept".

Every chapter also has these:

- at the start: **In short** and **The MelaPass moment** (the event in the story that forces the pattern);
- at the end: **Common mistakes**, **Key takeaways**, five **Check yourself** questions with hidden answers, **Where to go deeper** and **Sources**.

Look out for these boxes:

- **Aha!** (the idea becomes clear)
- **In plain English** (a hard idea in one line)
- **Watch out!** (a common mistake)
- **Try this yourself** (a small exercise)
- **Interview tip**
- **War story** (a real-life problem story)
- 🔗 **Deep dive** (a link to a more detailed track)

## Choose your reading path

Read in order if you can, because the story builds step by step. If you cannot, pick the row that sounds like you.

| You are | Read in this order | Why |
|---|---|---|
| **A complete beginner** to system design | This page → 1 → 2 → 3 → 4 → 5 → 6 → 7 → 8 → 9 → the [decision matrix](#arch-decision-matrix) | The story builds on itself. Each chapter only needs the ones before it |
| **Building on Azure now** and need an answer this week | This page → the [decision matrix](#arch-decision-matrix) → the chapter for your problem → its "Microsoft / Azure Stack" part | The matrix shows you the right pattern. The Azure part gives you the services and some starting code |
| **Preparing for interviews** | This page → 2 → 3 → 5 → 7 → 8 → 9 → the [decision matrix](#arch-decision-matrix) | Interviewers ask about these patterns most. Say each chapter's "Check yourself" answers out loud |
| **Already know the basics** and want the Azure view | Look quickly at this page's pattern map → 4 → 6 → 7 → 9 → then the other tracks below | Azure details matter most for serverless, gateways, resilience (surviving failures) and stamps |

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

> **Neha:** "I've never built a system with more than one server. Is this too early for me?"
>
> **Arjun:** "Can you write a small API that reads a table? Then you're ready."

You need less than you may think:

- **You can build a web API.** If you have written a small API that talks to a database, you are ready. Code examples use C# on .NET 10, the current long-term support release. They are short and have comments.
- **A basic idea of HTTP and SQL.** Requests, responses, status codes, tables and a `SELECT`. For example, you know what a `404` means.
- **No distributed-systems experience** (systems spread across many machines). Every term is explained the first time it appears, and in the glossary below.
- **An Azure subscription, if you want to try things.** Most services here are cheap at low use. But some charge you even when they are doing nothing. So delete each resource group when you are done.

## Glossary

Don't learn this list. Come back when you meet a word that you don't know.

Here are thirty words you will meet in this track. Each one links to the chapter that teaches it.

| Term | One-line meaning | Taught in |
|---|---|---|
| **Layer** | A part of the code with one job, such as screens, business rules or data access, inside one app | [Ch 1](#arch-monolith-layered) |
| **Tier** | A layer that runs on its own machine or service, such as the web app on App Service and the database on Azure SQL | [Ch 1](#arch-monolith-layered) |
| **Coupling** | How much one part breaks when another part changes. Low is good | [Ch 1](#arch-monolith-layered) |
| **Cohesion** | How well the code inside one part belongs together. High is good | [Ch 1](#arch-monolith-layered) |
| **Scale up** | Give one machine more CPU and memory: a bigger server | [Ch 1](#arch-monolith-layered) |
| **Scale out** | Run more copies of the same app next to each other: more servers | [Ch 2](#arch-microservices) |
| **Stateless** | A service that keeps nothing in its own memory between requests, so any copy can answer any request | [Ch 2](#arch-microservices) |
| **Blast radius** | How much else stops working when one thing fails | [Ch 2](#arch-microservices) |
| **Latency** | How long one request takes, from start to finish | [Ch 2](#arch-microservices) |
| **Throughput** | How many requests the system finishes each second or minute | [Ch 2](#arch-microservices) |
| **Managed identity** | An identity that Azure gives your app, so it can reach other services with no password in the code | [Ch 2](#arch-microservices) |
| **Event** | A message saying something already happened, such as `OrderPlaced`. The name is in the past tense | [Ch 3](#arch-event-driven) |
| **Command** | A message asking for something to happen, such as "issue this ticket". It can be refused | [Ch 3](#arch-event-driven) |
| **Message broker** | The post office between services. It accepts messages and delivers them later, even if the receiver was busy. Service Bus is one | [Ch 3](#arch-event-driven) |
| **Queue** | A line of messages where exactly one receiver handles each message | [Ch 3](#arch-event-driven) |
| **Topic** | A channel that copies each message to every subscriber | [Ch 3](#arch-event-driven) |
| **Subscription** | One subscriber's own copy of a topic's messages, such as the `email` subscription on `orders` | [Ch 3](#arch-event-driven) |
| **Eventual consistency** | Copies of data match a little later, not at once. For example, a bank transfer shows on your app a minute after it left the other account | [Ch 3](#arch-event-driven) |
| **Cold start** | The short delay when a serverless platform starts a new copy of your code for the first request | [Ch 4](#arch-serverless) |
| **Read model** | A copy of data made for one screen. It is fast to read and is updated from the writes | [Ch 5](#arch-cqrs) |
| **Partition** | One part of a big set of data or messages, so that many machines can share the work | [Ch 5](#arch-cqrs) |
| **Rate limit** | A maximum number of requests a caller may make in a period of time, to protect the system | [Ch 6](#arch-gateway-bff) |
| **Transient fault** | A short failure that fixes itself, like a dropped connection. Trying again a moment later usually works | [Ch 7](#arch-resilience) |
| **Exponential backoff** | Waiting longer after each failed retry, with a little randomness, so callers do not all retry at once | [Ch 7](#arch-resilience) |
| **Idempotent** | Doing something twice has the same result as doing it once. Pressing a lift button five times still calls one lift | [Ch 7](#arch-resilience) |
| **Compensating action** | The undo step for something already done, such as refunding a payment when the ticket cannot be issued | [Ch 8](#arch-data-workflow-patterns) |
| **Dead-letter queue** | Where a message goes after it has failed too many times, so a person can look at it | [Ch 8](#arch-data-workflow-patterns) |
| **Back-pressure** | A busy part tells callers to slow down, instead of failing without saying anything | [Ch 9](#arch-change-scale-patterns) |
| **Competing consumers** | Several copies of a worker read from the same queue, and each takes the next message | [Ch 9](#arch-change-scale-patterns) |
| **Deployment stamp** | One complete, identical copy of the platform, serving one region or group of customers | [Ch 9](#arch-change-scale-patterns) |

## How this track connects to the rest of the Lab

> **Neha:** "When I've finished this track, do I know everything about Service Bus?"
>
> **Arjun:** "No. You know **when** you need it. How to run it well is another track."
>
> **Suresh:** "And how to hear that it's broken is one more. I'd start there."

So this track is the easy first step. For more detail, use the other tracks below. For example, Suresh would open **Observability and SRE** first.

| Track | Start here | What it adds | Go there when |
|---|---|---|---|
| **Design Patterns** | [The NexusCommerce story and cross-link map](#dp-story) | A strict version of most patterns here, focused on boundaries between parts. It goes from hexagonal code to sagas and stamps, with a [pattern selection matrix](#dp-selection-matrix/h-the-selection-matrix) | You know what a pattern is and want its exact rules and unusual cases |
| **Services** | [The SwiftBite story](#services-story) | The full journey from monolith to microservices, including the [modular monolith middle path](#services-breaking-monolith/h-the-middle-path-the-modular-monolith) | You are about to split a real monolith |
| **Messaging** | [The QuickCart story](#messaging-story) | Brokers in detail: delivery guarantees, ordering, the outbox and [choosing a broker](#messaging-choosing/h-the-five-questions-in-order) | Events and queues are now central to your design |
| **Azure Services Field Guide** | [The HorizonCloud story and Azure service map](#azs-story) | Production settings for each Azure service, and help to choose [Container Apps or AKS](#azs-chooser/h-containers-container-apps-or-aks) | You have picked a pattern and need to set up the services well |
| **Observability and SRE** | [The PulsePay story and cross-link map](#sre-story) | Logs, traces, SLOs (service targets), alerts and handling incidents | Your distributed system works and you need to know when it does not |
| **System Design** | [The PulseStream story](#sd-story) | Scaling basics and interview-style designs, including [scaling up vs out](#sd-scaling/h-vertical-vs-horizontal-scaling-a-bigger-truck-or-more-trucks) and a [flash-sale checkout](#sd-case-flash-sale) that is close to a ticket drop | You are preparing for a system-design interview |
| **Kubernetes and AKS** | [The CloudCart story and cross-link map](#k8s-story) | Running containers on AKS, the option MelaPass keeps for later | Container Apps is no longer enough for you |
| **Security and Identity** | [The VaultPay story and cross-link map](#sec-story) | Identity, secrets and zero-trust (trust nothing by default) networking | You are securing the platform that these patterns build |
| **Databases in Depth** | [The ShopScale story and cross-link map](#db-story) | Indexing, partitioning, replication (copying data) and Cosmos DB data design | Your read model or event store needs tuning |

> 🔗 **Deep dive:** the Design Patterns track tells the same journey as a strict list of patterns. Read [the cross-link map in the Design Patterns track](#dp-story/h-the-cross-link-map). For the people and process side of splitting a monolith, read [Breaking the monolith](#services-breaking-monolith).

## A promise before you begin

This track rarely says "always" or "never". Arjun says "it depends, and here's on what". He is not avoiding the question. That is the job. Every pattern makes one thing better and something else worse. For example, a cache makes the event page fast, but the page can be a little old. The skill is knowing what you gain and what you lose.

Go back to the whiteboard. There is one box that says "the monolith". There are 40,000 fans who will come back for the next drop. Let us start where Amit started, with one kitchen that does everything.

**Next:** [Chapter 1 · Monolithic and layered (N-tier) architecture](#arch-monolith-layered)

## Check your knowledge

**1. How many fans will MelaPass see in the first minute of the Diwali sale, compared with a normal day?**

<details><summary>Show answer</summary>

Around 40,000 fans in sixty seconds. On a normal Tuesday, MelaPass sees only a few hundred people an hour.

</details>

**2. What did Amit build first, and was it a mistake?**

<details><summary>Show answer</summary>

He built one ASP.NET Core app on Azure App Service with one Azure SQL Database, in six weeks. It was the right choice, because it got MelaPass to market.

</details>

**3. When does a new pattern appear in the story?**

<details><summary>Show answer</summary>

Only when a problem forces it, and not before. For example, the month 9 memory leak starts the move towards services.

</details>

## Summary

- MelaPass is a UK company that sells tickets, and its busiest moment is the ticket drop.
- It starts as a layered monolith: one app and one database. That was the right first choice.
- Each pattern is added only when a real problem forces it.
- Every pattern has one everyday analogy, and is taught in the same five parts.
- There is no "always" or "never". Every pattern makes one thing better and something else worse.

## Next steps

- [Chapter 1 · Monolithic and layered (N-tier) architecture](#arch-monolith-layered)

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
