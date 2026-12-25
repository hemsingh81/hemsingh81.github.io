---
title: Chapter 9 · Strangler fig, queue-based load levelling and deployment stamps
track: Architecture Patterns on Azure
date: 2026-12-06
summary: Year two at MelaPass. The strangler fig retires the last of the monolith path by path behind API Management, a virtual waiting room levels the Diwali on the Common drop with a Service Bus queue and KEDA-scaled competing consumers, and a second deployment stamp opens in West Europe behind Front Door.
---

Monday, nine o'clock, rain on the window. Sunita is the first one in the office, and she writes three words on the whiteboard: OFF. WALL. EUROPE. Nobody asks what they mean, because nobody else is there yet. After this page, you can change and grow a system that people are using at this very moment, and say what each step costs.

## Learning objectives

After reading this page, you'll be able to:

- Explain how to retire an old app one route at a time.
- Describe how a queue protects a weak system from a sudden crowd.
- Explain what a deployment stamp is.
- Compare adding more copies of one part with adding a whole stamp.
- Choose when each pattern is worth its cost.

## In short

The patterns in this chapter are about **change** and **scale** (handling more load) over time. They are not about what happens inside one request.

- **Strangler fig**: you replace an old system piece by piece while it keeps running. You never risk the whole company on one big rewrite.
- **Queue-based load levelling**: you put a queue (a waiting line) between a crowd and a weak system. The crowd waits in order instead of breaking the system.
- **Competing consumers**: several workers take jobs from that line, at a speed the system can handle.
- **Deployment stamps**: you copy the whole platform into a second, separate unit. You can reach new places, and one failure can break less.

All three have the same idea: grow without a sudden breaking point.

## Words you need

| Word | Simple meaning |
|---|---|
| Monolith | One big application that does many jobs |
| Route | A URL path, such as `/vouchers/*` |
| Façade | A front door that sends each request to the right system |
| Canary | Send a small share of traffic to new code first |
| Roll back | Go back to the old version |
| Queue | A waiting line of messages |
| Consumer / worker | A program that takes messages from a queue and handles them |
| KEDA | A tool that adds or removes workers based on queue length |
| Replica | One running copy of a service |
| Idempotent | Safe to repeat. Doing it twice gives the same result as once. |
| Dead-letter queue | A side queue for messages that keep failing |
| Deployment stamp | A full, separate copy of the platform |
| Data residency | The rule about which country your data is stored in |
| RU | Request unit: how Azure Cosmos DB measures and bills work |

## The MelaPass moment

It is 09:00 on the first Monday of year two. It is raining. Before anyone else arrives, Sunita writes three words on the whiteboard: **OFF. WALL. EUROPE.** Then she calls the whole team in.

The last twelve months went well. The booking saga, the outbox and the caches from [Chapter 8](#arch-data-workflow-patterns) worked well in every drop (timed ticket sale). Now she has three jobs, and all of them are due in the same year.

**One: switch off the old monolith.**

- `app-melapass-web-prod-uks` is Amit's first version. It still runs on App Service.
- It serves the venue admin pages, gift vouchers, the old "my account" pages and the payout reports.
- About 22% of all requests still go to it.
- It runs on an old .NET version that is no longer supported.
- It has its own App Service plan, and MelaPass pays for it every hour.
- Only Amit remembers how some parts of it work.

"Amit built the thing that got us here," Sunita says. "Now I want to give him his evenings back."

**Two: the biggest drop MelaPass has ever sold.** **Diwali on the Common** is back, about a year after the crash in month 9.

- Mohan, the product manager, says the promoter expects 40,000 fans in the first minute after 10:00.
- Suresh runs operations. He has checked the last load test.
- `booking-api`, `sqldb-booking` and the card payment partner can safely take about **600 new booking sessions a minute** (illustrative).

"Forty thousand in a minute into something built for six hundred," he says. "That's not a spike. That's a wall."

**Three: Europe.** A group of European promoters wants MelaPass to sell its events, starting with the European part of **Monsoon Beats**.

- Their contract says booking and personal data for their fans must stay in EU datacentres.
- They also do not want their drops to be slow because a UK cricket final is selling at the same time.

Neha, the junior developer, says what everyone is thinking. "Can't we just make everything bigger? Bigger App Service, more replicas, bigger database?"

Arjun, the principal architect (most senior designer), smiles. "It depends, and here's on what. 'Bigger' fixes problems of size. These are problems of **change**, **shape** and **place**."

- A bigger monolith is still a monolith.
- A bigger front door still lets 40,000 people in at once.
- A bigger UK South is still in the UK.

Then he writes three patterns on the board.

Amit looks at the three words and laughs. "So: switch off my code, survive a crowd the size of a small town, and do it all again in another country. Before Christmas?"

"Not all at once," Arjun says. "In that order, because each one teaches us something the next one needs."

| Problem | Pattern | One-line idea |
|---|---|---|
| Retire the monolith without a risky rewrite | **Strangler fig** | Move paths away from the old system one by one, until nothing reaches it |
| 40,000 fans hitting a system built for 600 a minute | **Queue-based load levelling** with **competing consumers** | Fans join a queue. Workers let them in at a safe, steady speed. |
| EU fans, EU data, EU drops that must not disturb UK drops | **Deployment stamps** | Run a second, complete, separate copy of MelaPass in West Europe |

One quarter for each hard step, and the most careful one takes two:

```mermaid
timeline
  title MelaPass year two
  Quarter 1 : API Management starts routing monolith paths to new services
  Quarter 2 : The last monolith route moves and the old App Service goes quiet
  Quarter 3 : The virtual waiting room carries the Diwali on the Common drop
  Quarter 4 : A second deployment stamp opens in West Europe
```

> **In plain English:** scaling *up* means a bigger machine. Scaling *out* means more copies of one part. The three patterns in this chapter are about scaling **safely**. You replace parts while the system runs, you make peaks smooth, and you copy the whole system when one copy is not enough.

## Strangler fig

The **strangler fig** pattern replaces an old system piece by piece while it keeps running. You move one small job at a time.

> [!TIP]
> Keep each step small and easy to undo. Then a problem affects only one piece.

### Strangler fig: The Simple Concept

**In plain English:** do not replace an old system in one risky step. Put a switch in front of it. Move its jobs to new code one small piece at a time, while customers keep using it. When the old system has nothing left to do, turn it off.

The name comes from a plant in tropical forests, the strangler fig.

- Its seed lands high up in an old tree.
- It sends roots down around the trunk, a few at a time.
- Each year the roots get thicker and join together.
- One day the old tree inside has rotted away. The fig now stands alone, in the same shape.
- There was always a tree in that spot.

An everyday example: you repair your house while you live in it. You do not knock down the whole house and live in a tent for a year. You redo the kitchen, then the bathroom, then the bedrooms.

Each room is closed for a short time, then used again. In the end every room is new, and the house was never empty.

The **strangler fig pattern** does the same for software:

1. Put a **façade** (a front door that can route requests) in front of the old system. All traffic goes through it.
2. Pick one small piece of work, such as "gift vouchers". Build it new.
3. Change the façade so requests for that piece go to the new code. Everything else still goes to the old system.
4. Repeat, piece by piece. The old system gets smaller every time.
5. When nothing reaches the old system, switch it off.

| In the house repair | In MelaPass |
|---|---|
| The house | Everything MelaPass serves on the web |
| The old rooms | Routes still served by `app-melapass-web-prod-uks` |
| The front hall that leads to every room | Azure API Management `apim-melapass-prod-uks`, the façade |
| Redoing one room | Moving one route group (for example `/vouchers/*`) to a new service |
| The new rooms | `payments-api`, `web-bff`, `catalogue-api` and Azure Functions |
| Closing the room for a short time, then opening it | A canary: send a small share of traffic to the new code first |
| Knocking down the last old wall | Stopping and deleting the old App Service |

> **Aha!** The strangler fig is mostly about **risk**, not technology. Every step is small, can be undone, and is useful on its own. If the project stops halfway, you still have a working system. A half-finished big rewrite never gives you that.

A real fig keeps growing even if nobody looks after it. But a software move stops as soon as nobody owns the next piece. A half-moved system, with two codebases and two sets of bills, can stay like that for years. The pattern only works with a named owner, a list of the routes still left, and a date for each one.

### Strangler fig: How It Works (The Flow)

MelaPass already has the façade. Since [Chapter 6](#arch-gateway-bff), every request comes through Front Door and API Management. That makes the strangler fig much easier.

1. A fan or venue sends a request over HTTPS to **Azure Front Door** `afd-melapass`.
2. Front Door passes it to **API Management** `apim-melapass-prod-uks`.
3. API Management checks the path. Route groups that have moved go to their new homes:
   - `/vouchers/*` to `payments-api`
   - `/account/*` to `web-bff`
   - `/payouts/*` to the payout reports in Azure Functions
   - `/venues/*` to `catalogue-api`
4. A request that does not match a moved route goes to a catch-all API (`/*`). Its backend is the old App Service.
5. Week by week, more routes move. The monolith gets less traffic until it reaches zero.

```text
Fan or venue
    | (1) HTTPS
    v
+-------------------+
| Azure Front Door  |
+-------------------+
    | (2)
    v
+-------------------+   (3) route by path
| API Management    |   /vouchers/*  ------> payments-api
| the facade        |   /account/*   ------> web-bff
|                   |   /payouts/*   ------> Functions
|                   |   /venues/*    ------> catalogue-api
+-------------------+
    | (4) everything else: /*
    v
+----------------------------+
| App Service (the monolith) |
| app-melapass-web-prod-uks  |
+----------------------------+
    (5) its traffic shrinks route by route until it is zero
```

Read the diagram from top to bottom. Every request passes the same two doors. The only thing that changes over time is the routing table on the right of API Management. The monolith never knows it is being replaced. It just gets fewer calls.

This is what "fewer calls" looked like at MelaPass, measured in Application Insights:

```text
Share of all requests still served by the monolith
(one # = 1 percent of requests)

start    [######################] 22
week 3   [#################     ] 17  payouts moved
week 6   [##########            ] 10  vouchers moved
week 9   [####                  ]  4  account moved
week 11  [                      ]  0  venues moved
week 15  switched off after 30 quiet days
```

Each row is a short, safe step. The last row is the important one. The team did not switch off the monolith on the day its traffic reached zero. They waited 30 days to catch rare callers, such as month-end jobs.

**One piece in detail: the vouchers canary, day by day.** This is the second piece, as written in Suresh's notes (numbers illustrative). p95 time means 95 out of 100 requests are faster than this.

| Day | Share to `payments-api` | Error rate, old vs new | p95 time, old vs new | Decision |
|---|---|---|---|---|
| 1 | 10% | 0.20% vs 0.21% | 420 ms vs 180 ms | Wait, watch for a full day |
| 2 | 10% | 0.19% vs 1.9% | 410 ms vs 190 ms | **Roll back**: the new endpoint rejected vouchers with lower-case codes |
| 3 | 0% | Fix released, test added | | |
| 4 | 10% | 0.20% vs 0.18% | 415 ms vs 175 ms | Wait |
| 5 | 50% | 0.21% vs 0.17% | | Wait |
| 6 | 100% | | | Old code stays for two weeks, not changed |

The rollback on day 2 took 40 seconds. It was one policy change, with no deployment. That is the main point of the pattern. The bug reached 10% of voucher users for a few hours, not all of them for a day.

**Moving one piece, step by step.** For each route group, the team follows the same small recipe:

1. Build the new endpoint and its data. The new service may need data that the monolith owns. Then copy it across and keep both copies the same until the switch. Or, for a while, let the new service call the old one through a thin translation layer, called an **anti-corruption layer**. For example, the old app says "gift card" and the new one says "voucher", and the layer translates.
2. Add a backend in API Management for the new service.
3. **Canary**: send 10% of the traffic for that route to the new service. Compare errors and response times in Application Insights.
4. Go to 100%. Keep the old code in place for two weeks, not changed.
5. Delete the old code from the monolith.

**When something goes wrong:**

- **The new route is broken.** Change the backend in API Management back to the monolith. It takes seconds and needs no deployment. This is why the old code stays for two weeks after each move.
- **A hidden caller skips the façade.** Something calls `app-melapass-web-prod-uks.azurewebsites.net` directly, not through API Management. You switch off the monolith and that thing breaks. So before switching off:
  - Watch the App Service's own request logs for 30 days.
  - Lock the App Service with **access restrictions**, so it only accepts traffic from API Management.
  - Then anything that breaks, breaks early, while it is easy to undo.
- **Old and new data become different.** During the move, a voucher can be used in the old pages and the new API at the same time. For example, a fan spends a voucher on an old page, and a minute later the new API accepts it again. Choose one owner for each piece of data at each moment. Move the writing side in one clear step.

**Edge cases and exceptions:**

- **Zero requests does not mean zero work.** A monolith can do things nobody asks for: scheduled WebJobs, timers in the app, emails sent at midnight. For example, MelaPass's monolith still sent reminder emails for vouchers about to expire. Request graphs show nothing about that. Before switch-off, list every scheduled job and outgoing call, and move each one, like a route.
- **Sign-in shared by old and new.** Fans move between old pages and new ones in one visit. If the monolith set its own sign-in cookie, the new pages must accept the same identity. If not, fans must log in again in the middle. Move sign-in to the shared identity provider early, before the busy routes.
- **Links that the monolith writes.** Old pages may contain full links to `app-melapass-web-prod-uks.azurewebsites.net`. Every click on one skips the façade. Search the old code and templates for its own host name and replace it with the public one.
- **Sticky canaries need a stable key.** "Sticky" means one fan always goes to the same side. "Hash the fan's id" sounds simple, but .NET's `string.GetHashCode()` gives a different result in each process. So two gateway instances would put the same fan in different groups. Use a stable hash of the id, or set a cookie on the first visit and route on that. Check the current API Management docs for what policy expressions allow.

### Strangler fig: The Microsoft / Azure Stack

| Part in the flow | Azure service | Why this one | Other option |
|---|---|---|---|
| Global entry | **Azure Front Door** `afd-melapass` | TLS, WAF and caching at the edge (close to users). Not changed during the move. | — |
| The façade | **Azure API Management** `apim-melapass-prod-uks` | Routes by path, has backends, and has policies for canaries and header changes. In place since Chapter 6. | Front Door rules engine (route by path at the edge); Application Gateway path rules; a YARP reverse proxy on Container Apps |
| The old system | **Azure App Service** `app-melapass-web-prod-uks` | Keeps running as it is until switch-off | — |
| The new homes | **Azure Container Apps** (`payments-api`, `web-bff`, `catalogue-api`) and **Azure Functions** `func-melapass-tickets-prod-uks` | Services built in Chapters 2 and 4 | — |
| Shared data during the move | **Azure SQL Database** on `sql-melapass-prod-uks` | The monolith's tables move to their new owners one piece at a time | — |
| Knowing when it is safe | **Application Insights** `appi-melapass-prod-uks` and App Service logs in `log-melapass-prod-uks` | Request counts per route and per backend, over time | — |
| Locking the old door | App Service **access restrictions** | Only API Management may call the monolith | Private endpoint for the App Service |

```mermaid
flowchart TB
  user["Fans, venues and admins"] --> afd["Azure Front Door"]
  afd --> apim["Azure API Management<br/>the facade"]
  apim --> pay["payments-api<br/>vouchers"]
  apim --> bff["web-bff<br/>account pages"]
  apim --> cat["catalogue-api<br/>venue admin"]
  apim --> func["Azure Functions<br/>payout reports"]
  apim --> mono["Azure App Service<br/>the old monolith"]
  mono --> sql["Azure SQL Database"]
  pay --> sql2["Azure SQL Database<br/>payments data"]
  apim --> appi["Application Insights<br/>requests per route"]
```

**Build it: a canary for one route.** This is an API Management policy (a rule that runs on each request) on the Vouchers API. It sends about 10% of calls to the new `payments-api` backend and the rest to the monolith.

The backends (`payments-api` and `monolith-web`) are set up once in API Management. This shows the shape only. Check the current policy reference.

```xml
<policies>
  <inbound>
    <base />
    <choose>
      <!-- Canary: about 1 call in 10 goes to the new service. -->
      <when condition="@(new Random().Next(100) >= 90)">
        <set-backend-service backend-id="payments-api" />
      </when>
      <!-- Everyone else stays on the old monolith for now. -->
      <otherwise>
        <set-backend-service backend-id="monolith-web" />
      </otherwise>
    </choose>
  </inbound>
  <backend><base /></backend>
  <outbound><base /></outbound>
  <on-error><base /></on-error>
</policies>
```

When the canary looks healthy, you replace the `choose` block with one `set-backend-service` that points to `payments-api`. Rolling back is the same change in the other direction. In real use, make the canary "sticky" (for example, choose by a hash of the fan's id). Then one fan does not jump between old and new pages.

> **Interview tip:** if someone asks "how would you migrate a monolith?", start with "I wouldn't rewrite it. I'd put a façade in front and strangle it route by route." Then say how you know you are done. Show traffic per route and a quiet period, and lock the old door before you switch it off.

### Strangler fig: Moving the data

Moving a route is the easy half. The data behind it has to move too, while fans keep buying. If you copy the tables once and switch, you lose every change made after the copy.

**The everyday example:** a shop moves its order book to a new branch while customers still order. A clerk copies the old pages, then copies each new line all day, until both books match.

MelaPass moves the payment tables from the monolith's database to the new payments database in these steps.

1. **New code, old data.** The new service takes the requests, but still reads and writes the old database. Only one thing has changed, so it's easy to undo.
2. **Copy the history.** An ETL job (extract, transform and load) copies the existing rows to the new database.
3. **Keep up with changes.** Change data capture (CDC, reading new changes from the database log) copies every later insert, update and delete.
4. **Compare.** Count rows and add up money on both sides, every day. Fix the copy job until the differences stay at zero.
5. **Switch the owner.** Stop writes for a short moment, let CDC catch up, then point the new service at the new database. From now on, it is the source of truth.
6. **Remove the old tables later.** Wait through at least one full business cycle, such as a month-end payout run.

This drawing shows the middle stage, when the copy is still catching up.

```mermaid
flowchart LR
  P[New payments service] -->|reads and writes| OLD[(Monolith database)]
  M[Monolith] -->|reads and writes| OLD
  OLD -->|first copy, then CDC| NEW[(Payments database)]
  C[Daily compare job] --> OLD
  C --> NEW
```

**Plan the way back before you switch.** After the switch, new payments exist only in the new database. Going back means copying them to the old one. Build that reverse copy first, or agree that you can only fix forward.

**Use this when** the data has a clear owner and the old code can stop writing it on a known date. **Avoid it when** many parts of the monolith write the same tables. First put one module in charge of those tables, then move them.

**The common mistake** is a dual write: the application writes to both databases itself. One write can succeed while the other fails, and nobody notices. Let CDC or an [outbox](#messaging-outbox) carry the change instead.

### Strangler fig: Real-World Use Case

**The problem.** In month 14, Amit tried to plan a full rewrite of the pages still in the monolith. The estimate was five months with no releases. Mohan could not wait five months for new voucher features. The plan was dropped. Many months later, the monolith was still there, and still weak.

**The choice.** Arjun asked Suresh for one report. It listed every route group the monolith served, with requests per day and how risky it would be to break it. They sorted it "least risky first":

| Order | Route group | New home | Why this order |
|---|---|---|---|
| 1 | `/payouts/*` (reports for venues) | Azure Functions | Only reads data, used by 30 venue staff; safe to learn on |
| 2 | `/vouchers/*` | `payments-api` | Small, clear, and Mohan wanted new voucher features |
| 3 | `/account/*` | `web-bff` | Busy, but mostly reads |
| 4 | `/venues/*` (venue admin) | `catalogue-api` | Highest risk: venues need it on show days |

Neha took the first piece, working together with Amit. It took eight days, including the canary. By the fourth piece, a route group took about two weeks.

**The surprise.** Traffic to the monolith reached zero in week 11. During the 30-day quiet period, Suresh's alert went off. A few calls were still reaching the App Service directly.

- They came from an older model of gate scanner.
- It was still set up with the monolith's own address to look up tickets.
- Nobody had remembered it.

The team moved those scanners to the correct venue-scanner route in API Management. Then they switched on access restrictions. If they had switched off the monolith on day one, a gate would have stopped scanning on a show night.

**The result.** In week 15, the team stopped the App Service and its plan. They deleted them a month later. MelaPass no longer pays for that plan. The unsupported .NET version is gone. Amit no longer gets called about it. Sunita got what she wanted, and Amit got his evenings back.

**In other industries:** most banks and insurers replace their old core systems this way. They put a gateway in front of the mainframe (big old central computer) and move one product or one screen at a time, sometimes over several years.

#### Picking the next slice

Arjun's "least risky first" order was not a guess. For each route group, the team gave two scores:

- **Risk:** how much harm a bad move could do. Who uses it, on which days, and does it write money or tickets?
- **Value:** how much the move was worth. Features waiting for it, cost, and the unsupported .NET version.

When you put both scores on one chart, the order is almost clear by itself.

```mermaid
quadrantChart
  title Monolith route groups at MelaPass
  x-axis Low risk of a bad move --> High risk
  y-axis Low value of moving --> High value
  quadrant-1 Do carefully, later
  quadrant-2 Do first
  quadrant-3 Do early to learn
  quadrant-4 Question whether to move
  Payout reports: [0.2, 0.35]
  Vouchers: [0.3, 0.8]
  Account pages: [0.55, 0.55]
  Venue admin: [0.85, 0.7]
```

Payouts scored low on both. That made them the best first piece: a safe place to learn the recipe. Vouchers had low risk and high value, so they came next.

Venue admin was valuable but risky, so it went last, after the team had done the recipe three times. What about a route group with high risk and low value, such as an admin screen that is rarely used?

Maybe **retire** it instead of moving it. Ask if anyone still needs it.

**When is a piece really done?** MelaPass used four checks for each route group:

1. The façade sends 100% to the new home.
2. The old code for it has been deleted, not just skipped.
3. The data it writes has exactly one owner.
4. Its dashboards and alerts point at the new service.

A piece that passes three of the four is not done. It is the start of the "stuck at 80%" problem in the trade-offs table.

### Strangler fig: Trade-offs (Pros & Cons)

| Pros | Cons |
|---|---|
| Low risk: every step is small and can be undone in seconds | Slow in total: old and new systems run side by side for months |
| Gives value all the time; no "frozen" months | You pay for both systems during the move |
| The business keeps releasing features during the move | The façade becomes a critical single point; it must be highly available |
| The team learns the new platform slowly | Shared data is the hard part; it needs a clear owner at every step |
| Easy to stop halfway and still have a working system | Without discipline, moves get stuck at 80%, leaving two systems for ever |

Sunita stops at the second row. "So for months, I pay for the old app and for the new services?"

"Until the last piece has moved," says Arjun. "That's why every piece gets an owner and a date. A move without an end date is a cost, not a safety net."

"And if it gets stuck at 80%?"

"Then you pay twice for ever, and Amit's phone still rings."

> **Boundary check:** the strangler fig only works where you can **catch** calls in the middle. It does not help with clients that call the old system directly and cannot be changed. It does not help with a database that every system shares; that needs its own data move plan.

> **Mini-challenge:** during the vouchers canary, a venue manager reports: "I used voucher V-221, and the next page said it was still unused. I pressed refresh and it said used." Neither system's logs show anything broken. What is happening, and what two changes fix it?

<details><summary>Answer</summary>

The canary in the policy above picks old or new **for each request**, at random. The manager used the voucher on one system. The next page came from the other system. That one did not have the change yet, because the two were still copying the voucher table to each other.

- Fix one: make the canary **sticky**, so one user stays on one side for the whole canary (a stable hash of their id, or a cookie).
- Fix two: give vouchers **one owner** for writes and reads during the move. Then both sides read the same truth, as the "data becomes different" point says.

Sticky routing hides the problem. One owner removes the cause.

</details>

**Use it when:**

- An old system still works and earns money, but is hard to change or costly to run.
- You can put a façade in front of it (an API gateway, reverse proxy or routing layer).
- The business cannot accept a long freeze or a risky "big bang" switch (everything at once).
- The team has the skills to run both systems for a while, and the discipline to finish.

**Avoid it when:**

- The old system is small. You can rewrite it and switch over in a few weeks with low risk.
- You cannot catch the calls to the old system (for example, clients you do not control talk to it directly and cannot be moved).
- The old system is being shut down anyway, and nothing needs to replace it.
- Most of the work is in shared data that cannot be split route by route. Then plan the data move first.

**Rule of thumb:** never rewrite what you can strangle. Never switch off what you have not watched stay quiet for a month.

> 🔗 **Deep dive:** [Design Patterns: Strangler Fig](#dp-strangler-acl/h-pattern-strangler-fig) explains how it works and its limits. [Anti-Corruption Layer](#dp-strangler-acl/h-pattern-anti-corruption-layer) explains translating between old and new models. [Services: canary releases and traffic splitting](#services-deployments/h-strategy-4-canary-releases-and-traffic-splitting) goes deeper on safe rollouts.

### Two systems after a merger: keep one or build

After two companies join, you often have two of every system. There are three broad choices.

| Choice | Good when | The danger |
|---|---|---|
| Keep one and move the others into it | One system can do the job of both | The losing side feels unheard |
| Build a new one | Neither can grow to meet the need | Three systems run for years |
| Keep both, with a link | The businesses stay separate | Two prices, two truths, double cost |

Think of two households that move into one home. Keeping the better fridge takes a weekend. Designing a new kitchen means living with two old ones until it's ready.

Ask these questions first:

- **What value does the merger need, and by when?** One price list? One customer view?
- **Can either system carry the combined load and the extra countries?** Test it, don't guess.
- **Where is the data different?** IDs, products and rules are often the hardest part.
- **What can stay apart?** Not everything must be merged.

If you keep one, move in slices, for example one region at a time. Put a small **bridge** (translation code) between old and new, and give it an **end date**. Without one, the bridge becomes a third system.

**The mistake** is to promise "the best of both". That usually means copying every feature from both sides. For an example (for illustration): if MelaPass bought another ticket seller, it would keep one checkout, move one city first, and compare sales and refunds before moving the next.

## Queue-based load levelling

Sometimes much more work arrives than a part of your system can do. A **queue** (a waiting line) lets the work wait and be done at a steady speed.

> [!IMPORTANT]
> The queue doesn't make the work faster. Limit the number of workers to what the later parts can handle.

### Queue-based load levelling: The Simple Concept

**In plain English:** sometimes far more work arrives at once than one part of your system can handle. You do not make that part bigger. You put a waiting line in front of it. Everyone gets a place, and the part works through the line at a speed it can keep up.

Think of a popular bakery on a Saturday morning.

- At 8:00 the doors open and 200 people want bread.
- If everyone pushed to the counter at once, nobody would get served. The staff would panic, and someone would get hurt.
- So the bakery uses a ticket machine. You take a number and wait.
- Three staff behind the counter call "next!" when they are free.
- The crowd arrives all at once, but the counter works at a **steady speed**.
- When it gets busy, the bakery can open a fourth counter, but only as many as the ovens can supply.

That is **queue-based load levelling**. A **queue** sits between a sudden flood of work and the part of the system that can only do so much per minute. The flood fills the queue. The workers empty it at a safe speed. The queue takes the shock.

The workers behind the counter are the **competing consumers** pattern. Several copies of the same worker read from one queue. Each message goes to only one of them. They "compete" for the next message. This shares the work, and work continues if one worker stops.

| In the bakery | In MelaPass |
|---|---|
| The Saturday morning crowd | 40,000 fans arriving at 10:00 for Diwali on the Common |
| Taking a number ticket | Joining the virtual waiting room: one message per fan in the Service Bus queue `waiting-room` |
| The ticket screen ("now serving 1,201") | The waiting page, which shows each fan's place and expected wait |
| Staff calling "next!" | `waiting-room-worker` replicas taking the next message |
| Opening another counter | KEDA adding a replica when the queue is long |
| Only as many counters as the ovens allow | A **maximum** of 6 replicas, so booking never gets more than 600 fans a minute |
| Being served | Getting an admission pass and booking seats through the saga |

> **Aha!** The queue does not make the system faster. It helps the system **stay alive**. The work still takes the same time. The difference is that fans wait in order, with a clear place. They do not keep pressing refresh while the site crashes.

In a bakery, you can see the line and count the people in front of you. You would notice if 500 people with the same face walked in. Online, fans cannot see each other. They only trust the line if the page tells them the truth. Bots can also join with many accounts. The technology is the easy part. Trust and fairness are the real design work.

### Queue-based load levelling: How It Works (The Flow)

1. At 09:45 the event page changes to waiting-room mode. The page is static (fixed content) and cached by Front Door, so serving it 40,000 times costs almost nothing. At 10:00:00, the **Join** button turns on, and fans press it.
2. `web-bff` or `mobile-bff` checks that the fan is signed in and has not already joined this drop (one place per account). Then it sends one small message to the Service Bus queue `waiting-room`. It holds the fan id, the event id and the time they joined. Service Bus gives each message a **sequence number**, which becomes the fan's place in line.
3. Several replicas of `waiting-room-worker` (the competing consumers) read the queue. Each one takes the next message, lets that fan in, and marks the message complete. Each replica lets in at most 100 fans a minute.
4. "Letting in" means two things. The worker writes a short-term **admission pass** to Azure Managed Redis (valid for 10 minutes). It also updates the "now serving" sequence number. **KEDA** (Kubernetes Event-driven Autoscaling, built into Container Apps) watches the queue length. It adds replicas, up to a hard **maximum of 6**. Six replicas times 100 a minute is 600 a minute. That is the safe rate Suresh measured.
5. The fan's page checks its status every 20 seconds. When "now serving" passes their number, the page shows "It's your turn". The fan then books seats through the normal saga from [Chapter 8](#arch-data-workflow-patterns). API Management rejects any booking without a valid pass.

```text
40000 fans at 10:00
  | | | | |  (1) join
  v v v v v
+--------------+
| web-bff and  |
| mobile-bff   |
+--------------+
       | (2) one small message per fan
       v
+-----------------------------------------+
| Service Bus queue: waiting-room         |
| [40000] ... [1203] [1202] [1201]  -->   |
+-----------------------------------------+
       |              |              |
       | (3) competing consumers take the next fan
       v              v              v
  +----------+   +----------+   +----------+
  | worker 1 |   | worker 2 |   | worker 6 |
  +----------+   +----------+   +----------+
       |              |              |
       +--------------+--------------+
                      | (4) admission pass in Redis
                      v at most 600 fans a minute
            +--------------------+
            | booking-api and    |
            | the booking saga   |  (5) the fan books
            +--------------------+
```

Follow the numbers from top to bottom.

- Everything above the queue is cheap and fast. It only records "this fan wants to come in".
- Everything below the queue happens at a controlled speed.
- The six workers are the only gate. Their maximum count is the speed limit.

Sunita wanted to see it in numbers, so Arjun drew two charts:

```text
Arrivals per minute (one * = 2000 fans)
10:00  ********************  40000
10:01  ***                    6000
10:02  *                      2000

Admitted to booking per minute (the same scale)
10:00  .                       600
10:01  .                       600
10:02  .                       600
...    the queue absorbs the difference
```

The top chart is the wall of fans. The bottom chart is what `booking-api` really feels: a flat, easy line. The queue holds the difference.

**Working out the numbers on the waiting page.** Every number on the page comes from simple maths, so it can be honest. Take a fan at place 30,000, at 10:05, when "now serving" is 3,000 (illustrative).

| Question | Sum | Answer |
|---|---|---|
| How many fans are ahead? | 30,000 − 3,000 | 27,000 |
| How long is the wait? | 27,000 ÷ 600 a minute | about 45 minutes |
| How many orders can 12,000 tickets make? | 12,000 ÷ 2.5 tickets an order | about 4,800 |
| How many fans must be let in until sold out, if about 80% buy? | 4,800 ÷ 0.8 | about 6,000 |
| How long until sold out? | 6,000 ÷ 600 a minute | about 10 minutes |

So at 10:00 the fan at place 30,000 is told, kindly: "You're about 45 minutes away, and tickets are likely to sell out before then." The real drop sold out in 11 minutes, close to the sum.

This is **Little's Law**: waiting time equals queue length divided by the serving rate. The rate is the one number you control. [System Design: Little's Law](#sd-numbers/h-little-s-law-the-one-formula-you-ll-use-every-week) shows the same formula used to size thread pools and connection pools.

**Fairness, honestly.** A waiting room raises hard questions, and fans notice bad answers. MelaPass made these choices on purpose:

- **Early arrivals are mixed once.** Fans who load the page between 09:45 and 10:00 are put in random order at 10:00. A small job sends their messages in mixed order. If not, the fastest internet and the busiest bots would win. After 10:00, it is first come, first served.
- **"Roughly in order", not "exactly in order".** With several competing consumers, fan 1,201 might get in one second before fan 1,200. Exact order would need only one consumer or Service Bus sessions, and that would remove the parallel work. At 600 a minute, one second is fair enough. The team says this in the FAQ.
- **One place per account.** Opening ten tabs does not give you ten places. Refreshing does not lose your place, because the place belongs to the account, not the browser tab.
- **Tell people the truth early.** There are 12,000 tickets (illustrative). At about 2.5 tickets per order, with most admitted fans buying, that is roughly 5,000 orders. A fan at place 30,000 is very unlikely to get tickets. The page says so kindly, with the expected wait. It does not let them wait an hour to see "sold out".
- **Sold out means sold out, at once.** When the last seat is sold, a flag (on/off value) in Redis changes. Every waiting page shows "sold out" within 20 seconds, and the workers quickly clear the remaining messages.

**When something goes wrong:**

- **A worker crashes while letting a fan in.** Its message lock ends, and Service Bus gives the message to another worker. So letting in must be idempotent. For example, worker 3 stops just after it wrote the pass for fan 1,201. Worker 5 gets the same message and writes the same pass again, and nobody notices.
- **Admitted fans do not use their pass.** Some leave. The pass ends after 10 minutes, and the workers can let in a few extra fans to keep booking busy. Without this, part of the 600-a-minute budget is wasted on empty chairs.
- **Someone sets the maximum replicas too high.** KEDA will scale to 30 workers. The queue empties fast, 3,000 fans a minute hit `booking-api`, and it crashes. The waiting room now costs money and does nothing. The maximum is a business limit. It is written down and reviewed. It is not a setting to play with.
- **The queue itself is limited.** Service Bus limits how much each namespace and tier can handle. Load-test the join step at the expected peak, and check the current limits for your tier.

**Edge cases and exceptions:**

- **Fans who leave the line.** Many fans close the tab at place 20,000. Their messages stay in the queue. Give each message a **time-to-live** (how long it stays valid) that matches the drop. Have the worker skip fans whose page has not checked in for a few minutes, so a slot is not wasted.
- **A message that can never succeed.** If a fan account is deleted during the drop, letting them in fails every time. After the maximum number of tries, Service Bus moves the message to the **dead-letter queue**, so it cannot block the line. Set an alert on the dead-letter count, not on each failure.
- **Scaling down at the end.** When the queue is empty, KEDA removes replicas. A replica stopped in the middle must finish or release its message. The worker listens for the shutdown signal, stops taking new messages and finishes the one it has.
- **One fan, many accounts.** "One place per account" does not stop a ticket reseller with 300 accounts. These share that job: the WAF rate limit, sign-up checks (such as account age and a verified phone number), and an order limit per card at payment.

> **Boundary check:** a queue only smooths short **bursts**. If work arrives faster than you serve it for hours, not minutes, the line grows with no end and the wait becomes silly. Then you need more real capacity, not a longer queue. A queue also cannot help a caller who needs the answer **now**, such as a scanner at the gate.

#### What "competing" really means on Service Bus

"So the six workers fight over the fans?" Neha asked.

"They never see each other's fans," said Arjun. "Whoever takes a message, locks it."

Service Bus calls this **peek-lock**. When a worker receives a fan's message, it is locked to that worker for some time (MelaPass uses 30 seconds). The other workers cannot see it. Then one of three things happens:

| What the worker does | What Service Bus does | What it means for the fan |
|---|---|---|
| Lets the fan in and **completes** the message | Deletes the message | Let in as planned |
| Crashes, or takes longer than the lock | The lock ends and the message is visible again; another worker takes it | Let in a little later, maybe twice, which is why letting in is idempotent |
| Finds a permanent problem and **dead-letters** it | Moves it to the dead-letter queue | Not let in; the team checks it |

This is **at-least-once** delivery ([Messaging: at-least-once, ack after](#messaging-delivery/h-at-least-once-ack-after)): every message is handled at least once, and sometimes twice. Two settings matter for a waiting room.

- **Prefetch** lets a worker take a group of messages ahead of time. Keep it small. For example, if each worker takes 50 fans ahead, fan 1,251 can get in at the same moment as fan 1,201. Then the "roughly in order" promise gets weaker.
- The **lock duration** must be much longer than the time to let one fan in. If not, messages jump between workers.

Check the current Service Bus docs for the limits on both.

### Queue-based load levelling: The Microsoft / Azure Stack

| Part in the flow | Azure service | Why this one | Other option |
|---|---|---|---|
| Static waiting page | **Azure Front Door** `afd-melapass` with caching and a WAF rate-limit rule | Serves the page from the edge; slows bots before they reach Azure | Static Web Apps behind Front Door |
| Join endpoint | `web-bff` and `mobile-bff` on **Azure Container Apps**, behind **Azure API Management** | Checks sign-in and one place per account | — |
| The line | **Service Bus** queue `waiting-room` on `sb-melapass-prod-uks` | Does not lose messages, keeps order by sequence number, locks each message for one consumer, has time-to-live and dead-lettering | Azure Queue Storage (simpler and cheaper, fewer features); Event Hubs (built for streams, not one fan per message) |
| Competing consumers | `waiting-room-worker` on **Azure Container Apps** in `cae-melapass-prod-uks` | Several replicas share one queue; scale to zero between drops | Azure Functions with a Service Bus trigger, with a limit on scale-out |
| Scaling | **KEDA** Service Bus scale rule in Container Apps, min 0, max 6 | Adds workers when the queue is long, removes them when it is empty, never goes above the limit | — |
| Admission passes and "now serving" | **Azure Managed Redis** `redis-melapass-prod-uks` | Fast reads for 40,000 status checks every 20 seconds | Azure Cosmos DB |
| Checking the pass | **Azure API Management** `apim-melapass-prod-uks` policy | No pass, no booking | Check inside `booking-api` |
| "It's your turn" messages | `notify-worker` (email and push) | Fans can leave the page and still be told | — |
| Watching it | **Application Insights** and **Azure Monitor**: queue length, admissions per minute, booking error rate | Shows the queue taking the peak | — |

> **Why Service Bus for the line, and not Event Hubs?** Each fan in the waiting room is one job: let this person in, once. Service Bus locks a message for one worker and deletes it when it's done. Event Hubs is built for huge streams, and a reader only remembers a place in the stream. **I'd change when** many programs want to read the same clicks, or read last week again. [Duel in detail](#why-messaging/h-service-bus-or-kafka-and-event-hubs)

```mermaid
flowchart LR
  fans["40,000 fans"] --> afd["Azure Front Door<br/>static waiting page"]
  afd --> apim["Azure API Management"]
  apim --> bff["web-bff and mobile-bff<br/>Azure Container Apps"]
  bff --> q["Service Bus<br/>queue waiting-room"]
  q --> w["waiting-room-worker<br/>Azure Container Apps, max 6"]
  keda["KEDA scale rule<br/>queue length"] --> w
  w --> redis["Azure Managed Redis<br/>admission passes"]
  w --> notify["notify-worker<br/>your turn"]
  bff --> redis
  apim --> book["booking-api<br/>with a valid pass only"]
  book --> sql["Azure SQL Database<br/>sqldb-booking"]
```

**Build it: competing consumers with a hard limit.** This `az` CLI command creates the worker app with a KEDA Service Bus scale rule. It shows the shape only. Check the current Container Apps docs for the exact flag names, especially for using a managed identity in scale rules.

```bash
# The worker that admits fans from the waiting-room queue.
# min 0: costs nothing between drops.
# max 6: the speed limit. 6 replicas x 100 fans a minute = 600 a minute.
# messageCount 500: add a replica for roughly every 500 waiting messages.
az containerapp create \
  --name waiting-room-worker \
  --resource-group rg-melapass-prod-uks \
  --environment cae-melapass-prod-uks \
  --image <your-registry>/waiting-room-worker:1.0.0 \
  --user-assigned <worker-identity-resource-id> \
  --min-replicas 0 \
  --max-replicas 6 \
  --scale-rule-name waiting-room-length \
  --scale-rule-type azure-servicebus \
  --scale-rule-metadata "queueName=waiting-room" \
                        "namespace=sb-melapass-prod-uks" \
                        "messageCount=500" \
  --scale-rule-identity <worker-identity-resource-id>
```

Inside the worker, each replica uses a `ServiceBusProcessor`. It handles only a few calls at the same time and has a simple rate limiter. So one replica never lets in more than its share. The queue length tells KEDA how many replicas to run. The maximum stops it there.

> **Watch out!** KEDA scaling and load levelling want opposite things. KEDA wants to empty the queue fast. Load levelling wants to empty it slowly enough. The `--max-replicas` value is where you decide who wins. Write the reason next to it.

### Queue-based load levelling: Real-World Use Case

**The problem.** Six weeks before Diwali on the Common, Suresh ran a load test on a copy of the platform. He sent 40,000 fake fans in one minute, straight at `booking-api`.

- At about 2,500 fans a minute, response times went up.
- At 4,000, the card payment partner's test system started refusing calls.
- Then the circuit breaker (it stops calls to a failing service) from [Chapter 7](#arch-resilience) opened, and every fan saw an error.

"The breaker did its job," Suresh said. "It protected the partner. It just protected them from all of our customers."

Neha asked, "Can't we just scale `booking-api` to 100 replicas?" Arjun drew the bakery. "More staff at the counter doesn't help if there are only two ovens. Our ovens are the database and the card payment partner. We can't scale those to 40,000 a minute, and we don't need to. We need the crowd to wait in a line."

**The choice.** Mohan and Pooja designed the waiting experience first, before any code. What does the page say? How often does it update?

What happens if you close the app? Pooja made sure the mobile app could keep its place in the background and send a push notification when it is the fan's turn. Amit built `waiting-room-worker`.

Arjun insisted on the hard limit of 6 replicas. It is written in the runbook (instructions for operations) with Suresh's measurement next to it.

**The result.** On the day:

| Measure | Load test without a waiting room | Diwali on the Common, with a waiting room |
|---|---|---|
| Fans arriving in the first minute | 40,000 | 41,300 |
| Booking requests reaching `booking-api` per minute | 40,000 (and failing) | 600, flat |
| Booking error rate | Over 90% | 0.3% |
| Time to sell out 12,000 tickets | Never (site down) | 11 minutes |
| Fans told "sold out" within 20 seconds of the last ticket | — | All of them |
| Worker replicas | — | 0 before 10:00, 6 from 10:00:30, 0 again by 10:25 |

The complaints that did arrive were about fairness, not failure: "I was in the queue at 10:00:02 and still didn't get tickets." Mohan gave each person the same honest answer as the page. 41,300 people wanted 12,000 tickets. The mixing of early arrivals gave everyone who was ready at 10:00 the same chance.

**In other industries:** most big ticket, sneaker-release and government booking sites use a virtual waiting room like this. Online shops use the same queue-and-workers design on Black Friday, so the warehouse system gets a steady flow instead of a wall.

> **Mini-challenge:** Mohan wants the waiting room on for every drop "to be safe". This includes a small **summer fair**, with 3,000 tickets and about 2,000 fans spread over the first hour. Suresh's safe rate is still 600 new booking sessions a minute. Yes or no? What would you build instead of "always on"?

<details><summary>Answer</summary>

No to "always on". About 2,000 fans over an hour is roughly 35 a minute, far below 600. The queue would only add waiting and a status page, with no protection.

Build it as a **switch with a trigger** instead:

- While arrivals are below a limit (say half the safe rate, 300 a minute), the join step sends fans straight to booking.
- When arrivals go above the limit, the waiting room turns on by itself.

A surprise crowd is still caught, and a quiet drop feels instant.

</details>

### Queue-based load levelling: Trade-offs (Pros & Cons)

| Pros | Cons |
|---|---|
| Protects weak parts (databases, partners) from sudden peaks | Adds waiting time; users must accept "not now, soon" |
| A smooth, expected load is cheaper to size: you size for the average, not the peak | Does not work for requests that need an answer at once |
| Competing consumers work in parallel and continue if one worker dies | Order is only rough with several consumers |
| Scale to zero between peaks with KEDA | One more thing to build, test and watch (queue, workers, status page) |
| Failures become delays, not errors | Fairness and user experience need real design work, not just technology |

Mohan doesn't like the first con. "Waiting time? I've promised the fans a fast drop."

"40,000 people and a door for 600 a minute," says Pooja. "They'll wait, whatever we build. We only decide if they know how long."

**Use it when:**

- Work arrives in bursts that are much bigger than a later part can handle.
- The user (or the calling system) can accept a delay, especially if you say how long.
- A later part cannot scale, or is costly to scale: a database, a payment partner, an old system.
- You have a clear, measured safe rate to use as the limit.

**Avoid it when:**

- Every request needs an answer at once, and a delay is as bad as an error.
- The load is steady. Then a queue adds delay and cost for no benefit.
- You cannot explain the waiting experience to users honestly. A badly designed waiting room feels worse than a slow site.
- The real limit is the queue's own capacity, and you have not load-tested it.

**Rule of thumb:** when the crowd is bigger than the door, give everyone a number ticket. The maximum number of workers is the size of the door.

> 🔗 **Deep dive:** [System Design: the virtual waiting room and the lottery](#sd-case-flash-sale/h-deep-dive-2-the-virtual-waiting-room-and-the-lottery) goes deep on fairness and bots. [Messaging: KEDA, a thermostat that reads the queue](#messaging-dapr-keda/h-keda-a-thermostat-that-reads-the-queue) and [KEDA on Azure Container Apps](#messaging-dapr-keda/h-8-keda-on-azure-container-apps) explain the scaling side. [Services: queue-based load levelling, the restaurant ticket rail](#services-scale/h-queue-based-load-levelling-the-restaurant-ticket-rail) shows another example in detail.

## Deployment stamps

A **deployment stamp** is a full second copy of your platform. Each copy serves a different group of customers.

### Deployment stamps: The Simple Concept

**In plain English:** a stamp is a full second copy of your platform. It is built from the same recipe and serves a different group of customers. Each copy has its own everything. A problem in one cannot spread to the other. Each copy's data stays where that copy lives.

Think about a coffee chain that does well in one town. The first shop is full every morning. The owner has two choices.

- **Make the shop bigger:** more baristas, a second coffee machine, a longer counter. This helps for a while. But there is still one building, one storeroom, one back door, and one flood can close everything.
- **Open a second branch** in another town: same menu, same layout, same recipe book, but its own staff, storeroom and cash register. If the first branch floods, the second keeps serving. Customers go to the branch in their town.

A **deployment stamp** is the second branch. It is a complete, separate copy of your whole platform: compute, databases, queues, caches and storage. Each stamp serves its own share of customers.

You build every stamp from the **same template**, so they all have the same shape. A small **global layer** in front sends each request to the right stamp.

"Then I'll run six replicas of `booking-api`," says Neha, "and we have six stamps."

"You have six people behind one counter," says Arjun. "There's still one storeroom, and one flood closes everything."

So keep these two words apart:

- **Scaling out** means adding more copies of **one part**: more replicas of `booking-api`. The database, the queue and the region are still shared. That is the bigger shop.
- **Stamping** means adding another copy of **everything**. Stamps share nothing except the global front door and sign-in. That is the second branch.

| In the coffee chain | In MelaPass |
|---|---|
| A branch | A stamp: a whole MelaPass in one resource group, such as `rg-melapass-prod-weu` |
| The first shop | The UK South stamp, `rg-melapass-prod-uks` |
| The new branch in another town | The West Europe stamp |
| The recipe book and shop layout | One Bicep template, with a parameter file (settings file) per stamp |
| Head office signs that tell you which branch to visit | **Azure Front Door** `afd-melapass`, routing by path |
| Each branch's own storeroom | Each stamp's own Azure SQL, Cosmos DB, Redis, Service Bus and storage |
| A flood in one town | An outage or a bad deployment in one stamp |

**Data residency, in plain words.** Data residency means **where your data really lives**: in which country or region the disks sit. Some customers, contracts and laws say certain data must stay inside a certain area.

For MelaPass, the European promoter's contract says booking and personal data for fans of their events stays in EU datacentres. A stamp in West Europe makes this easy to keep. The databases, queues, logs and backups for EU events all live inside that stamp.

This is first a business and legal need. Ask your legal team what your contract really says; do not guess.

Mohan sees a second advantage. "And if the UK goes down, Europe takes over. Two for the price of two!"

"No," says Arjun. "The UK events aren't in Europe. That stamp has never heard of them."

> **Aha!** A stamp is not a backup. Two stamps serve **different** customers. If the West Europe stamp goes down, EU events stop selling, even if the UK stamp is fine. Stamps limit the **blast radius** (how much one failure breaks). Recovering a stamp needs a separate plan.

You can walk into any branch of a coffee chain and buy a coffee. But you cannot buy an EU event's tickets from the UK stamp. That stamp does not hold the event, and because of residency it must not. Customers are **assigned** to a stamp. They do not choose by walking in.

### Deployment stamps: How It Works (The Flow)

1. A fan opens an event link. EU events have links under `/eu/`, for example `/eu/events/monsoon-beats-tour`. The request goes over HTTPS to **Azure Front Door** `afd-melapass`, which is global.
2. Front Door checks the path. `/eu/*` goes to the West Europe stamp's origin group (set of backend servers). Everything else (`/*`) goes to the UK South stamp. Each origin is that stamp's own API Management gateway.
3. Inside the stamp, the request flows as it does today: API Management, the BFFs, `booking-api`, the saga, the outbox, Redis, Service Bus. Every resource it uses is in that stamp. The booking and the fan's personal data for an EU event are stored only in West Europe.
4. Both stamps are built from **one Bicep template**. The only differences are in a small parameter file: the stamp id (`uks` or `weu`), the region and the sizes.

```text
            Fans in the UK and Europe
                        | (1) HTTPS
                        v
            +-------------------------+
            | Azure Front Door        |
            | afd-melapass  global    |
            +-------------------------+
               |                   |
  (2) path /*  |                   | (2) path /eu/*
               v                   v
+---------------------+   +---------------------+
| Stamp UK South      |   | Stamp West Europe   |
| rg-melapass-        |   | rg-melapass-        |
|   prod-uks          |   |   prod-weu          |
|                     |   |                     |
| APIM   Container    |   | APIM   Container    |
| Apps   SQL  Cosmos  |   | Apps   SQL  Cosmos  |
| Redis  Service Bus  |   | Redis  Service Bus  |
| Storage  Functions  |   | Storage  Functions  |
+---------------------+   +---------------------+
 (3) UK events and         (3) EU events and
 their fan data            their fan data
          ^                          ^
          |                          |
          +------- same Bicep -------+
     (4) one template and one parameter file
         per stamp
```

Read the diagram from top to bottom. Front Door is the only shared part in the request path. Below it, the two boxes do not talk to each other at all. At the bottom, the same template builds both, which keeps them the same.

Count the databases in each half of this picture. That's the whole difference:

```text
Scale out: more copies of ONE part
  +-----+ +-----+ +-----+ +-----+
  | api | | api | | api | | api |  more replicas
  +-----+ +-----+ +-----+ +-----+
       \      |       |      /
        +---------------------+
        | one database        |    still one of
        | one queue  one cache|    everything else
        +---------------------+

Stamps: more copies of EVERYTHING
  +--------------------+  +--------------------+
  | api  db  queue     |  | api  db  queue     |
  | cache  storage     |  | cache  storage     |
  +--------------------+  +--------------------+
      stamp UKS               stamp WEU
  nothing shared except Front Door and sign-in
```

Scaling out multiplies one part and keeps everything else shared. Stamping multiplies the whole set.

**An example: "My tickets" across two stamps.** Sunita has a ticket for the Riverside T20 final (UK stamp). She also has one for the European part of Monsoon Beats (West Europe stamp). This is what happens when she opens "My tickets".

1. `web-bff` in the UK stamp receives the request with her sign-in token.
2. It asks the **event directory** which stamps hold orders for her fan id. The directory says `uks` and `weu`. It holds no order details, only that fact.
3. It calls its own stamp's `booking-api` for UK orders. It also calls the West Europe stamp's public "my orders" API, through Front Door, with her token.
4. It joins the two lists by date and returns them. The EU order details were read from West Europe and shown to her. They were never stored in the UK.
5. If West Europe is slow or down, she sees her UK tickets and a line: "Some tickets are temporarily unavailable." A part of the page is better than an error page.

This is the "keep the cross-stamp parts few and read-only" rule in practice: one read that asks both stamps, no writes across stamps, and no copies.

**What stays global?** As little as possible:

| Global part | Why it is global | Residency note |
|---|---|---|
| Azure Front Door `afd-melapass` | One address for fans, one WAF, one place to route | Do not cache pages with personal data at the edge |
| Fan sign-in (Microsoft Entra External ID) | Fans have one account, wherever the event is | You choose where the sign-in tenant keeps data when you create it; check that it matches your promises |
| A small event directory (which event is in which stamp) | So the home page can list UK and EU events together | Holds only event names and links, no fan data |

**When something goes wrong:**

- **The West Europe stamp has an outage.** UK sales continue as normal; that is the point. But EU sales stop. So each stamp is built zone-redundant (spread across datacentre zones) inside its region, with its own backup and recovery plan. A failover to another region must stay inside the EU, or it breaks the residency promise. Failing over to UK South would be quick and wrong.
- **A bad deployment.** With stamps you can deploy in **rings** (steps): first the smaller stamp, wait and watch, then the next. A bad change hurts one stamp, not all customers.
- **Stamps become different over time.** Someone fixes something in the portal in one stamp, at 2 a.m., and never adds it to the template. Three months later the stamps behave differently and nobody knows why. Deploy only from the template. Use **deployment stacks** with deny settings (for example `denyWriteAndDelete`) to block manual changes to stamp resources.
- **A fan buys tickets in both stamps.** A UK fan going to an EU concert has orders in both places. "My tickets" pages must ask both stamps. Keep the cross-stamp parts few and read-only.

**Edge cases and exceptions:**

- **Ids that do not say where they live.** A support agent with order number `104233` does not know which stamp to search. Put the stamp in the id (`weu-104233`). Then the agent's tools can send the question to the right place without a search.
- **Regional limits and features.** A template that works in UK South can fail in another region. The cause may be a vCPU quota (limit), a SKU (product size) not offered there, or a service not available yet. Check quotas and availability before you promise a date for a new stamp.
- **Reports across stamps.** Finance wants total sales for both. Copying raw orders into one central database would break residency. Each stamp publishes **total, non-personal** numbers (sales by event and day), and only those are added together.

#### How many stamps, and how big?

A stamp has a **capacity**. You should know it as a number, not a feeling. The slowest part inside it sets MelaPass's capacity. It is about 600 new booking sessions a minute, from Suresh's load test. The sizes of its database and Service Bus namespace also set it.

That number tells you when you need a new stamp.

| Reason for a new stamp | MelaPass's rule | Why |
|---|---|---|
| **Residency** | A contract or law needs data in a region we do not have | The only reason with a clear yes or no |
| **Capacity** | A stamp's normal peak goes above about 70% of its measured capacity (illustrative) | Leaves room for a surprise drop |
| **Blast radius** | One stamp holds more customers than the business will risk in one outage | A business decision, written down |
| **Noisy neighbour** | One promoter's drops often hurt others in the same stamp | Give the big customer its own stamp |

For example, 70% of 600 is 420. When a normal peak goes above 420 sessions a minute, the team starts to plan the next stamp.

"Ten small events want to join us," says Mohan. "Do they get their own stamp?"

"Who pays for its gateway, its database and its monitoring when nobody buys a ticket?" asks Sunita.

Every stamp has this fixed base cost. If it is much bigger than the stamp's sales, it is too early for that stamp. Sunita's monthly cost line per stamp shows it.

### Deployment stamps: The Microsoft / Azure Stack

| Part in the flow | Azure service | Why this one | Other option |
|---|---|---|---|
| Global routing | **Azure Front Door** `afd-melapass` with one origin group per stamp | Global entry at the edge (DNS sends users to the nearest point), routing by path, health probes, WAF | Traffic Manager (DNS-based, no path routing) |
| Stamp container | Resource group `rg-melapass-prod-weu` (and `rg-melapass-prod-uks`) | One unit to deploy, watch, pay for and delete | A subscription per stamp, for stronger separation |
| Stamp gateway | **Azure API Management**, one instance per stamp (`apim-melapass-prod-weu`) | The stamp is complete on its own | One APIM with regional gateways (check tier support and cost) |
| Stamp compute | **Azure Container Apps** environment `cae-melapass-prod-weu`, **Azure Functions** | Same apps, same images, different region | — |
| Stamp data | **Azure SQL Database** `sql-melapass-prod-weu`, **Azure Cosmos DB**, **Azure Managed Redis**, **Service Bus**, **Storage Account** | Everything that holds fan data is inside the stamp | — |
| Stamp logs | **Log Analytics** `log-melapass-prod-weu` | Logs often contain personal data, so they follow the residency rule too | One central workspace (only if your residency rules allow it) |
| Template | **Bicep**, one `main.bicep` and a `.bicepparam` file per stamp | Stamps keep the same shape | Terraform |
| Guard against changes | **Deployment stacks** with deny settings | Blocks manual changes to managed resources | Azure Policy |

> **Why Front Door, and not Traffic Manager?** EU events have `/eu/` in their address, so the router must read the path. Traffic Manager only answers a DNS question and never sees the path. After a failure, phones can also keep the old address for about three minutes. **I'd change when** the traffic isn't web traffic. Traffic Manager works with any protocol. [Duel in detail](#why-network/h-front-door-or-traffic-manager)

Storage copies also matter for residency. Geo-redundant storage (GRS) copies data to the region's **paired region**. West Europe's pair is North Europe, which is also in the EU. Always check the pair before you choose GRS for a stamp.

```mermaid
flowchart TB
  fans["Fans"] --> afd["Azure Front Door<br/>afd-melapass"]
  idp["Microsoft Entra External ID<br/>fan sign-in"]
  afd --> uks["Azure API Management<br/>stamp UK South"]
  afd --> weu["Azure API Management<br/>stamp West Europe"]
  subgraph stampuk["rg-melapass-prod-uks"]
    uks --> appsuk["Azure Container Apps"]
    appsuk --> sqluk["Azure SQL Database"]
    appsuk --> sbuk["Service Bus"]
  end
  subgraph stampeu["rg-melapass-prod-weu"]
    weu --> appseu["Azure Container Apps"]
    appseu --> sqleu["Azure SQL Database"]
    appseu --> sbeu["Service Bus"]
  end
  appsuk --> idp
  appseu --> idp
```

**Build it: one template, many stamps.** A Bicep sketch and the two commands to create the West Europe stamp. It shows the shape only. Check the current API versions and your own module paths.

```bicep
// main.bicep: ONE template for every stamp.
targetScope = 'resourceGroup'

@allowed([
  'uks'
  'weu'
])
param stampId string                       // the only real difference
param location string = resourceGroup().location

var suffix = 'melapass-prod-${stampId}'    // e.g. melapass-prod-weu

module apps 'modules/container-apps-env.bicep' = {
  name: 'apps'
  params: {
    name: 'cae-${suffix}'
    location: location
  }
}

module sql 'modules/sql.bicep' = {
  name: 'sql'
  params: {
    serverName: 'sql-${suffix}'
    databaseName: 'sqldb-booking'
    location: location
  }
}
// Redis, Service Bus, Cosmos DB, storage, Key Vault and APIM follow the
// same naming: redis-${suffix}, sb-${suffix}, kv-${suffix} and so on.
```

```bash
# Create the West Europe stamp from the same template.
az group create --name rg-melapass-prod-weu --location westeurope
az deployment group create --resource-group rg-melapass-prod-weu \
  --template-file main.bicep --parameters stampId=weu
```

To add a third stamp later, run the same two commands with a new id. That is the whole promise of the pattern: a new stamp is a deployment, not a project.

> **Try this yourself:** take any small app you have in Bicep. Make the region and a short id into parameters. Deploy it twice into two resource groups, and put Front Door in front with two path routes. In one afternoon you will learn more about what is "hard-coded to one place" than in a week of reading.

### Deployment stamps: Real-World Use Case

**The problem.** The group of European promoters brings 40 events for its first season, starting with the European part of **Monsoon Beats**. The contract has three needs:

- Fan and booking data for their events stays in the EU.
- Their drops must not slow down because of UK drops.
- MelaPass must be able to show where the data lives.

Neha tried the simple answer first. "We could add replicas in UK South and tag EU bookings." Arjun went through this table with her:

| Need | More replicas in UK South | A West Europe stamp |
|---|---|---|
| EU data stays in the EU | No: the database is in the UK | Yes: every data store is in West Europe |
| EU drops do not disturb UK drops | No: they share one database, one Service Bus namespace, one Redis | Yes: everything is separate |
| A bad deploy cannot hit everyone | No | Yes, with ring deployments |
| Cost | Lower | Higher: a second fixed base cost |
| Effort | Low | Medium, if the platform is already in a template |

**The choice.** Sunita was worried about cost. "So we pay for two of everything?" Arjun was honest with her: yes, for the fixed parts. The West Europe stamp starts with smaller sizes and scale-to-zero for workers and functions, and grows with EU sales.

The promoter's contract pays for the extra base cost. Sunita agreed on one condition: a monthly cost line per stamp. A resource group per stamp makes that easy.

MelaPass had deployed from Bicep since the split in [Chapter 2](#arch-microservices). So most of the work was finding the places where "UK South" was hard-coded. Amit found eleven: two connection strings, a storage URL in the claim-check code, a region name in a scale rule, and some dashboards.

Suresh built dashboards and alerts for each stamp. Pooja's app needed one change. The event directory now returns the stamp path with each event, so the app calls `/eu/...` for EU events.

**The result.**

| Measure | Result (illustrative) |
|---|---|
| Time to build the West Europe stamp | 3 weeks, mostly removing hard-coded UK names |
| First EU drop | 8,000 tickets sold in 9 minutes |
| A UK cricket drop on the same evening | Not affected: no shared database, queue or cache |
| A bad configuration change caught in ring 1 (West Europe first) | 1, fixed before it reached UK South |
| Proof of residency for the promoter's audit | A resource list of `rg-melapass-prod-weu`, all in West Europe, plus the backup pair |

**In other industries:** most large software-as-a-service companies run "cells" or "pods" this way. Each group of customers lives on one complete copy of the platform. So one customer's spike or one bad release cannot bring everyone down.

Payment and HR platforms that sell in several countries often run one stamp per legal region, for the same residency reasons.

### Deployment stamps: Trade-offs (Pros & Cons)

| Pros | Cons |
|---|---|
| Limits the blast radius: an outage or bad release hits only one stamp | Higher cost: every stamp pays its own fixed base cost, used or not |
| Data residency becomes simple: each stamp's data stays in its region | Features across stamps (one fan's orders in two stamps) are harder |
| Goes beyond the limits of one database, namespace or region | Needs a strong template and deployment pipeline, or stamps become different |
| Ring deployments: test a change on one stamp first | More to run: more dashboards, alerts, backups and on-call work |
| A new region is a repeatable deployment, not a project | Routing rules (which customer goes where) need careful design |

Suresh reads the fourth con twice. "Two of every dashboard and two of every alert. Does my phone ring twice as often?"

"Maybe," says Arjun. "But when it rings, only one half of the company is in trouble."

> **Boundary check:** stamps split customers. They do not split **one** customer's load. For example, if 40,000 fans want one UK event, the West Europe stamp can't take a single one of them. The waiting room still protects the UK stamp. Stamps also do not help if the limit is global (Front Door configuration, the shared sign-in tenant).

> **Mini-challenge:** a UK promoter announces a stadium show that may bring three times the crowd of Diwali on the Common. Amit suggests: "Put half the seats in the UK South stamp and half in West Europe, and split the fans between them." What goes wrong? What would you do instead?

<details><summary>Answer</summary>

The seats for one event would be in two databases. Every "is this seat free?" and every best-seat search would need both stamps to agree. That brings back the cross-stamp writes that stamps are designed to avoid. UK fans' data would also be stored in the EU stamp for no contract reason.

What to do instead:

- Keep the event in one stamp.
- Protect it with the waiting room. Its limit decides the load.
- If the stamp's own safe rate is too low, raise it with a load test and more capacity inside the stamp.

Stamps are for splitting **customers**, not for splitting **one event**.

</details>

**Use it when:**

- Customers or contracts need data kept in certain regions.
- One copy of the platform is reaching a hard limit (database size, namespace capacity, region capacity).
- You want to limit how many customers one failure or one bad release can hurt.
- Your platform is already deployed from templates, and your team can run more than one copy.

**Avoid it when:**

- You are small, and one region, scaled out, still has a lot of room. Scale out first; it is cheaper and simpler.
- What you really need is disaster recovery for the same customers. That is a multi-region failover or active-active design (both regions serve at once), not a stamp.
- All your customers share the data deeply, and it cannot be split by region or tenant (customer).
- You still create your infrastructure by hand in the portal. Fix that first.

**Rule of thumb:** scale out until a limit, a law or a blast radius says "no more". Then stamp, and build every stamp from the same template.

> 🔗 **Deep dive:** [Design Patterns: Deployment Stamps](#dp-geode-stamps/h-pattern-deployment-stamps) explains how it works and how stamps differ from geodes and active-active. [System Design: data residency and sovereignty](#sd-multi-region/h-data-residency-and-sovereignty) goes deeper on the rules. [System Design: Front Door origin group with health probes](#sd-multi-region/h-front-door-origin-group-with-health-probes) shows the routing configuration.

## Common mistakes

Number 2 nearly stopped a gate on a show night. Number 4 turns an expensive waiting room into decoration.

| # | The mistake | Why it hurts | The fix |
|---|---|---|---|
| 1 | Planning one big rewrite instead of a strangler fig | Months with no releases, a risky switch day, and a half-finished rewrite if plans change | Put a façade in front and move one route group at a time, lowest risk first |
| 2 | Switching off the old system the day its traffic reaches zero | Rare callers (month-end jobs, old devices, partners) break later, with no easy way back | Let only the façade reach the old system, watch it for 30 quiet days, then stop it, then delete it a month later |
| 3 | Moving routes but not saying who owns the data | Two systems write the same data and disagree | For each piece, name one owner of each piece of data at each step, and move the writing side in one clear step |
| 4 | Letting KEDA scale the queue consumers with no limit | The queue empties fast and the protected system gets the full peak anyway | Set the maximum replicas from a measured safe rate, and write the reason next to it |
| 5 | Building the waiting room's technology and forgetting the people in it | Fans refresh, open ten tabs, wait an hour for "sold out" and feel cheated | Design the waiting experience first: one place per account, honest estimates, early "unlikely" warnings, sold-out shown at once |
| 6 | Promising strict first come, first served with competing consumers | Order is only rough, so the promise breaks in small ways that fans notice | Promise "roughly in order", or use sessions and accept less parallel work |
| 7 | Treating a second stamp as disaster recovery | When the EU stamp fails, EU sales stop, and failing over to the UK breaks residency | Make each stamp zone-redundant and give it its own recovery plan inside the right area |
| 8 | Changing one stamp by hand | Stamps become different and behave differently under load | Deploy only from the template; use deployment stacks with deny settings to block manual changes |
| 9 | Thinking "zero requests" means "nothing left to move" | Scheduled jobs and outgoing emails in the old system stop silently at switch-off | List every timer, WebJob and outgoing call in the old system, and move each one like a route |
| 10 | Splitting one big event across two stamps for capacity | One set of seats in two databases means cross-stamp writes, risk of selling a seat twice and data in the wrong region | Keep each event in one stamp; protect a huge drop with the waiting room and capacity inside the stamp |

## Key takeaways

- The **strangler fig** retires an old system route by route behind a façade. Each step is small, can be undone and is useful on its own.
- At MelaPass, **API Management** is the façade. Moving a route is a backend change. Rolling back is the same change in reverse.
- Before you switch off an old system, **lock its door** so only the façade can reach it, and watch it for a quiet period. The gate scanners taught MelaPass why.
- **Queue-based load levelling** turns a wall of requests into a steady flow. The queue holds the difference.
- **Competing consumers** share one queue. With KEDA on Container Apps, they scale with the queue length, and the **maximum replica count is the protection**.
- A waiting room is a **product**, not just technology. Fairness, honesty and clear status matter as much as the queue.
- A **deployment stamp** is a complete, separate copy of the platform. Scaling out copies one part; stamping copies everything.
- Stamps give **data residency** and a smaller **blast radius**, but you pay a second fixed base cost and have more to run.
- A stamp is **not** disaster recovery. Each stamp needs its own recovery plan inside its residency area.
- All three patterns need the same base: a façade or global router in front, and infrastructure built from templates.

## Check yourself

**1. Neha asks: "Why not just rewrite all the monolith pages in one go? It's only four route groups." What do you tell her?**

<details><summary>Answer</summary>

A one-go rewrite means months with no releases for those features, and one risky switch day where everything changes at once. If the rewrite stops halfway, you have two half-systems. With the strangler fig, each route group moves on its own, behind API Management, with a canary and a rollback that takes seconds.

Every move gives value, and you can stop at any point with a working system. Four route groups took MelaPass 11 weeks, with releases all the way.
</details>

**2. The monolith's traffic has been zero for three days. Sunita wants to delete it today. What do you check first?**

<details><summary>Answer</summary>

Check if anything reaches it **directly**, not through the façade. Look at the App Service's own request logs, not just API Management's. Then switch on access restrictions so only API Management can call it.

Watch for a quiet period long enough to catch rare jobs (MelaPass used 30 days, to cover month-end). Stop it first, delete it later. This is how MelaPass found the old gate scanners before they broke on a show night.
</details>

**3. Suresh measured that booking can safely take 600 fans a minute. Each `waiting-room-worker` replica admits up to 100 fans a minute. What should the KEDA settings be, and why does the maximum matter more than the scale trigger?**

<details><summary>Answer</summary>

Minimum 0 replicas (no cost between drops), maximum 6 replicas (6 × 100 = 600 a minute). The trigger (for example, one replica per 500 waiting messages) only decides how fast you reach the maximum.

The maximum decides how much load reaches `booking-api`. With a maximum of 30, the queue would empty five times faster and booking would get 3,000 fans a minute. That is the failure the waiting room is there to stop.
</details>

**4. A fan complains: "I joined at 10:00:01 and someone who joined at 10:00:03 got in before me." Is that a bug?**

<details><summary>Answer</summary>

Probably not. With several competing consumers, messages are handled roughly in order, not exactly in order. One worker may be a moment faster than another, and a message can be tried again after a crash.

Also, everyone who arrived before 10:00 was mixed once at 10:00 for fairness. The waiting page and FAQ should honestly say "roughly in order". Exact order would need one consumer or Service Bus sessions, which would slow the whole line.
</details>

**5. The West Europe stamp has a regional outage. A developer suggests pointing the `/eu/*` route at the UK South stamp until it is fixed. What is wrong with that?**

<details><summary>Answer</summary>

Two things. First, the UK South stamp does not have the EU events' data. The stamps are separate, so it cannot sell those tickets anyway.

Second, even if it could, EU fans' booking and personal data would then be stored in the UK. That breaks the residency promise in the promoter's contract. Recovery for the EU stamp must happen inside the EU: zone redundancy in West Europe, and a recovery plan that stays in an EU region.
</details>

**6. Suresh raises the safe booking rate from 600 to 900 fans a minute after a database upgrade. Each `waiting-room-worker` still admits 100 a minute. What changes, and how long does a fan at place 18,000 now wait when "now serving" is 0?**

<details><summary>Answer</summary>

Only the limit changes. The maximum replicas go from 6 to 9 (9 × 100 = 900 a minute), with the new measurement written next to it in the runbook. The fan's wait is the number of people ahead divided by the rate: 18,000 ÷ 900 = about 20 minutes.

At 600 a minute it was 30 minutes. Nothing else in the waiting room needs to change. That is the point: the rate is one number, set from one measurement.

</details>

**7. Your company is three years old, runs in one region, uses about 30% of its database's capacity at peak, and has no residency requirements. The board asks for "a second stamp, for resilience". What do you recommend?**

<details><summary>Answer</summary>

Not a stamp. None of the reasons apply: no residency need and a lot of spare capacity. A stamp serves **different** customers, so it adds no safety for the current ones.

If the worry is a regional outage, that is disaster recovery. Do zone redundancy first. Then do a tested multi-region failover plan with an agreed RPO (how much data you may lose) and RTO (how fast you must recover). The business must agree them.

Look at stamps again when a contract, a capacity limit or a blast-radius rule asks for it.

</details>

## Where to go deeper

Choose the link that fits your own trouble: an old app, a crowd or a second region.

- [Design Patterns: Strangler fig, branch by abstraction and ACL](#dp-strangler-acl): the strict version of the pattern, with the anti-corruption layer and branch by abstraction.
- [Services: Deployments and releases](#services-deployments/h-strategy-4-canary-releases-and-traffic-splitting): canaries, traffic splitting and feature flags for the moves.
- [System Design: Flash-sale checkout](#sd-case-flash-sale): a full design of a drop, with the waiting room, the stock gate, bots and the thundering herd (everyone arriving at once).
- [Messaging: Dapr, KEDA and cloud-native consumers](#messaging-dapr-keda): KEDA scaling in depth, its real limits, and safe scale-down.
- [Messaging: load levelling, the queue as a shock absorber](#messaging-why/h-load-levelling-the-queue-as-a-shock-absorber): why queues exist at all.
- [Design Patterns: Geode, deployment stamps and active-active](#dp-geode-stamps): how stamps compare with geodes and multi-region active-active.
- [System Design: Multi-region and disaster recovery](#sd-multi-region): RPO, RTO, failover and data residency in depth.
- [Azure Services Field Guide: Azure Front Door, with WAF](#azs-networking/h-azure-front-door-with-waf): production settings for the global router.
- In this track, see [Chapter 6](#arch-gateway-bff) for API Management as the front door and [Chapter 7](#arch-resilience) for circuit breakers. See [Chapter 8](#arch-data-workflow-patterns) for the booking saga that the waiting room feeds. Use [the decision matrix](#arch-decision-matrix) to compare every pattern side by side.

## Next steps

- [Chapter 10 · AI integration reference architecture](#arch-ai-integration)
- [The decision matrix, every pattern side by side](#arch-decision-matrix)

## Sources

- Azure Architecture Center, Strangler Fig pattern: https://learn.microsoft.com/azure/architecture/patterns/strangler-fig
- Azure Architecture Center, Queue-Based Load Leveling pattern: https://learn.microsoft.com/azure/architecture/patterns/queue-based-load-leveling
- Azure Architecture Center, Competing Consumers pattern: https://learn.microsoft.com/azure/architecture/patterns/competing-consumers
- Azure Architecture Center, Deployment Stamps pattern: https://learn.microsoft.com/azure/architecture/patterns/deployment-stamp
- Azure API Management, set backend service policy: https://learn.microsoft.com/azure/api-management/set-backend-service-policy
- Azure API Management v2 tiers: https://learn.microsoft.com/azure/api-management/v2-service-tiers-overview
- Azure App Service access restrictions: https://learn.microsoft.com/azure/app-service/app-service-ip-restrictions
- Set scaling rules in Azure Container Apps: https://learn.microsoft.com/azure/container-apps/scale-app
- Service Bus quotas and limits: https://learn.microsoft.com/azure/service-bus-messaging/service-bus-quotas
- Azure Front Door overview: https://learn.microsoft.com/azure/frontdoor/front-door-overview
- Azure Front Door route matching: https://learn.microsoft.com/azure/frontdoor/front-door-route-matching
- Azure Managed Redis overview: https://learn.microsoft.com/azure/redis/overview
- Bicep deployment stacks: https://learn.microsoft.com/azure/azure-resource-manager/bicep/deployment-stacks
- Azure Storage redundancy: https://learn.microsoft.com/azure/storage/common/storage-redundancy
