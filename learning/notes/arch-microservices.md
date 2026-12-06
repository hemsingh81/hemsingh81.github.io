---
title: Chapter 2 · Microservices architecture
track: Architecture Patterns on Azure
date: 2026-12-06
summary: Split MelaPass's monolith into catalogue-api, booking-api, payments-api, tickets-worker and notify-worker on Azure Container Apps, learn how to draw service boundaries, choose sync or async calls, give each service its own data, deploy each one on its own, and know when AKS becomes worth it.
---

## In short

**Microservices architecture** builds one product out of several small services. Each service does one business job, owns its own data, and can be changed, deployed and scaled without touching the others. Services talk over the network: sometimes with a direct HTTP call that waits for an answer, sometimes with a message dropped on a queue or topic. Between month 10 and month 14, MelaPass split its monolith into five services on **Azure Container Apps**: `catalogue-api`, `booking-api`, `payments-api`, `tickets-worker` and `notify-worker`. It fixed the month-9 problems, and it brought a new set of problems that the rest of this track helps you solve.

**You will learn:**

- What a microservice is, in plain words, and how it differs from a module in a monolith.
- How to draw **service boundaries** around business jobs, not technical layers.
- When services should call each other **synchronously** (wait for an answer) and when **asynchronously** (send a message and move on).
- Why each service must **own its data**, and what that costs you.
- How **independent deploys** work on Azure Container Apps, with revisions and traffic splitting.
- Why MelaPass chose Container Apps now and kept **AKS** as an option for later.
- The words that come with services: **scale out**, **stateless**, **blast radius**, **latency**, **throughput** and **managed identity**.

> 🔗 **Deep dive:** This chapter is the beginner's tour. For the full monolith-to-microservices journey with domain-driven design and event storming, see [Services Ch 2 · Breaking the monolith](#services-breaking-monolith).

## The MelaPass moment

**Month 10. Monday. A few weeks after the Diwali on the Common drop.**

The hotfix from [Chapter 1](#arch-monolith-layered) has held. The memory leak is gone. But nobody at MelaPass believes the problem is solved, because the post-incident review found five problems, not one: shared fate, background jobs fighting with fans, slow deploys, merge conflicts and scaling everything together.

Ujwala calls a meeting. She has two messages.

> **Ujwala:** "First, the good news. Organisers love us. We have twice as many events booked for next year. Second, the bad news. We can't have another Wednesday like that one. Fans don't come back after a failed drop. What do we do?"

Milind wants features to ship faster. Rajendra wants fewer 3 a.m. pages for things that don't matter. Ganesh wants his team to stop tripping over each other. Rupali, who builds the mobile app, wants the event page to stop timing out on phones.

Sudhir draws the month-9 monolith on the whiteboard, then draws walls through it.

> **Sudhir:** "We're going to split the app into a few services. Not fifty. Five, to start. Each one does one business job, has its own data, and runs in its own containers. If the ticket PDFs leak memory again, the PDFs stop. Checkout keeps going."
>
> **Pournima:** "Why five? Why not one service per feature, so everything is tiny?"
>
> **Sudhir:** "Because every service we add is another thing to deploy, monitor, secure and pay for, and every line between two services is a network call that can fail. We want services as small as they **need** to be, not as small as they **can** be."

### The plan: one service at a time

Sudhir is firm on one point: **no big-bang rewrite**. The team will take one piece out at a time, starting with the piece that hurt most, while the rest of the monolith keeps running.

```text
 Month 10    Month 11    Month 12    Month 13    Month 14
    |           |           |           |           |
    v           v           v           v           v
 tickets-    notify-     payments-   catalogue-  booking-
 worker      worker      api         api         api
 (PDFs)      (email)     (money)     (events)    (seats)

 Riskiest to fate-share first ......... busiest core last
```

Read the timeline left to right. **Ticket PDFs** come out first, because they caused the outage and nothing waits on them. **Email** is next, for the same reason. **Payments** comes out third, because it handles card data and benefits most from a small, locked-down service. **Catalogue** (events, venues, seat maps and prices) is fourth. **Booking** is last, because it is the heart of the business and touches everything; by month 14 the team has practised four extractions and knows what it's doing. Front Door routes each path to the new service as it goes live, so fans never notice the move. That "replace it piece by piece" approach is the **strangler fig** pattern, which [Chapter 9](#arch-change-scale-patterns) covers in full.

By month 14, the old App Service app is much smaller. It still serves the venue admin pages and the weekly reports, which are retired in year two. The gate-scanning API moves into `booking-api` with the orders, though one older model of scanner keeps calling the old address until [Chapter 9](#arch-change-scale-patterns) catches it.

```mermaid
flowchart LR
  subgraph before["Month 9: one App Service app"]
    mono["app-melapass-web-prod-uks<br/>catalogue, booking, payments,<br/>tickets, email, payouts"]
    db1["Azure SQL Database<br/>sqldb-melapass"]
    mono --> db1
  end
  subgraph after["Month 14: Azure Container Apps"]
    cat["catalogue-api"]
    book["booking-api"]
    pay["payments-api"]
    tix["tickets-worker"]
    ntf["notify-worker"]
    dbc["Azure SQL Database<br/>sqldb-catalogue"]
    dbb["Azure SQL Database<br/>sqldb-booking"]
    dbp["Azure SQL Database<br/>sqldb-payments"]
    sb["Service Bus<br/>sb-melapass-prod-uks"]
    cat --> dbc
    book --> dbb
    pay --> dbp
    book -->|"HTTP"| pay
    book -->|"OrderPlaced"| sb
    sb --> tix
    sb --> ntf
  end
  before -->|"five months, one service at a time"| after
```

The left side is month 9: one app, one database, everything sharing. The right side is month 14: five services, each with its own data, joined by HTTP calls and Service Bus messages. What remained of the monolith's database, mostly orders, became `sqldb-booking`. The seats themselves had already moved, in month 12, to an event-sourced ledger in Cosmos DB ([Chapter 3](#arch-event-driven)).

## The Simple Concept

### The analogy: from one restaurant to a food court

In Chapter 1, MelaPass was one curry house: one building, one kitchen, one store room. When the tandoor caught fire, the whole restaurant closed.

Now picture a **food court** in a shopping centre:

- There are several **stalls**: a dosa stall, a pizza stall, a noodle bar, a dessert counter.
- Each stall has its **own kitchen**, its **own fridge** and its **own staff**. The pizza chef never takes cheese from the dosa stall's fridge.
- Each stall **opens, closes and changes its menu on its own**. The noodle bar can add a new dish on Tuesday without asking anyone.
- If the dosa stall's griddle breaks, the dosa stall puts up a "back soon" sign. **Everyone else keeps serving.**
- Stalls work together through **shared things**: one seating area, one set of signs pointing to each stall, and a board where orders for delivery are posted.
- When the lunch rush hits the noodle bar, it can add two more cooks **without** the dessert counter hiring anyone.

That's microservices. Each stall is a service. The whole food court is the product.

### Mapping the analogy to software

| In the food court | In MelaPass | Why it matters |
|---|---|---|
| A stall | A **service**, such as `booking-api` | One business job, run by one team. |
| The stall's own kitchen | The service's own **process and containers** | A crash or leak stays inside one service. |
| The stall's own fridge | The service's own **database**, such as `sqldb-booking` | No other service reads or changes its data directly. |
| The stall's own menu and opening hours | The service's own **deploys and versions** | Ship a change to one service without redeploying the others. |
| Asking the next stall a question across the counter | A **synchronous call** (HTTP) | Fast and simple, but you wait, and you're stuck if they don't answer. |
| Pinning an order on the shared board | An **asynchronous message** on **Service Bus** | You post it and move on; the other stall picks it up when it's ready. |
| Adding cooks at the busy stall only | **Scaling one service** (more replicas) | Pay for extra capacity only where the load is. |
| The food court signs and entrance | **Azure Front Door** (and, from month 16, API Management) | One front door for fans, routing to the right stall. |
| The food court management office | The **Container Apps environment** `cae-melapass-prod-uks` | Shared building services: power, network, logging. |

> **In plain English:** Microservices means building one product out of small, separate apps that each do one job, keep their own data, and can be changed and scaled on their own.

### Service boundaries in plain words

The hardest part of microservices isn't Azure. It's deciding **where one service ends and the next begins**. A **boundary** is the line around a service: what it does, what data it owns, and what it doesn't do.

Sudhir gives the team five plain rules.

1. **Split by business job, not by technical layer.** "Sell seats" is a good service. "Database service" or "validation service" is not, because every feature would need to call it.
2. **Things that change together stay together.** Event prices and seat maps change together whenever an organiser edits an event, so both belong in `catalogue-api`.
3. **One sentence, no "and".** If you can't describe what a service does without "and", it may be two services. If two services can't do anything useful without each other, they may be one.
4. **One team can own it.** A service should be small enough for one team to understand completely, build, deploy and be on call for.
5. **It owns its data.** If a service needs another service's data, it asks through an API or listens for events. It never reads the other service's tables.

Here is how MelaPass's five services pass that test:

| Service | Its job in one sentence | Data it owns | Team |
|---|---|---|---|
| `catalogue-api` | Shows fans what events exist, where, when, and for how much. | Events, venues, seat maps, prices in `sqldb-catalogue` | Discover |
| `booking-api` | Holds and sells seats, and records orders. | Orders and payment references in `sqldb-booking`; seat holds as `SeatHeld` events in the `seat-events` ledger in Cosmos DB (from month 12) | Checkout |
| `payments-api` | Takes money from fans through the card payment partner, and gives it back for refunds. | Payment records in `sqldb-payments` | Checkout |
| `tickets-worker` | Turns a paid order into tickets with QR codes. | Ticket PDFs in the `tickets` blob container in `stmelapassproduks` | Fulfilment |
| `notify-worker` | Tells fans what happened, by email and push notification. | Message templates and a sent-log in its own blob container | Fulfilment |

The twelve developers became three teams of four: **Discover**, **Checkout** (led by Ganesh) and **Fulfilment** (where Pournima works). Rupali works with all three on the mobile app.

> **Aha!** Ganesh's modular monolith work in month 9 made this table easy. Each module already had a clear edge and its own tables. Extracting a module that already "keeps to itself" is a few weeks of work. Extracting one tangled into everything can take months. In the language of domain-driven design, each of these is a **bounded context**: an area of the business where words have one clear meaning. ("Ticket" in Fulfilment means a PDF with a QR code. In Catalogue, a "ticket type" means a price band.)

### Words you need before the flow

Ten words come up again and again once an app becomes several services. Each one gets a plain-English meaning and a MelaPass example.

| Word | Plain-English meaning | MelaPass example |
|---|---|---|
| **Scale out** | Run more copies of the same app side by side, instead of one bigger machine (that was **scale up**, in Chapter 1). Also called horizontal scaling. | During a drop, `tickets-worker` goes from 1 copy to 20, and back to 0 afterwards. |
| **Stateless** | A service that keeps nothing in its own memory between requests, so any copy can answer any request. | `booking-api` keeps seat holds in the seat ledger in Cosmos DB, not in memory, so it doesn't matter which copy a fan reaches. |
| **Blast radius** | How much else goes down when one thing fails. Smaller is better. | In month 9, a PDF leak's blast radius was all of MelaPass. Now it's `tickets-worker` only. |
| **Latency** | How long one request takes, start to finish. Every network hop adds some. | The event page answers in 120 ms; each extra service call adds a few milliseconds and a new way to fail. |
| **Throughput** | How many requests the system finishes per second or minute. | At 10:00 on drop day, checkout must finish thousands of orders a minute. |
| **Synchronous call** | The caller sends a request and **waits** for the answer, like a phone call. Usually HTTP. | `booking-api` calls `payments-api` and waits for "approved". |
| **Asynchronous message** | The sender drops a message in a queue or topic and **doesn't wait**, like posting a letter. Usually a broker such as Service Bus. | `booking-api` posts `OrderPlaced` and answers the fan at once. |
| **Eventual consistency** | Different parts of the system catch up with each other a little later, not instantly. When you pay in a shop, the receipt prints at once, but your banking app may show the payment a few seconds later. Both end up agreeing. | The order is saved now; the ticket PDF appears a few seconds later. |
| **Idempotent** | Doing something twice has the same effect as doing it once. Pressing a lift button five times still calls one lift. Services need this because networks sometimes deliver a message twice. | If `tickets-worker` gets the same `OrderPlaced` twice, it still issues one set of tickets. |
| **Managed identity** | An identity Azure gives your app, so it can sign in to other Azure services with no password or key in the code or config. | `booking-api` sends to Service Bus and reads `sqldb-booking` using its managed identity. Nothing to leak, nothing to rotate. |

> **Aha!** Scale out only works if the service is stateless. If `booking-api` kept seat holds in memory, a fan whose second request reached a different copy would lose their seats. Keep state in a database or cache, and copies become interchangeable, like identical checkout tills in a supermarket.

> **Watch out!** A microservice is not defined by **size** ("under 500 lines") or by **technology** ("runs in a container"). It's defined by **independence**: its own data, its own deploys, and its own failures. Five services that must be deployed together and share one database are not microservices. They're a **distributed monolith**, which has the costs of both styles and the benefits of neither.

> 🔗 **Deep dive:** [Design Patterns Ch 2 · Bounded contexts and context mapping](#dp-modular-monolith-ddd/h-pattern-bounded-contexts-and-context-mapping) explains how to find boundaries properly, and [Services Ch 2 · Sizing services](#services-breaking-monolith/h-sizing-services-as-small-as-needed-not-as-small-as-possible) explains how big each one should be.

## How It Works (The Flow)

Let's follow one purchase through the month-14 design. A fan wants two tickets for the **Riverside T20** semi-final. (The final comes later, in [Chapter 7](#arch-resilience), and it isn't a calm day.)

### The request, step by step

1. **The fan opens the event page.** The app sends `GET /events/381` to Azure Front Door, which routes `/events/*` to `catalogue-api`. `catalogue-api` reads the event, the seat map and the prices from its own database, `sqldb-catalogue`, and answers.
2. **The fan taps "Buy 2 tickets".** The app sends `POST /orders` to Front Door, which routes `/orders/*` to `booking-api`. `booking-api` checks the rules (six tickets per fan, seats still free) and **holds** the two seats for 10 minutes by appending `SeatHeld` events to the seat ledger, the Cosmos DB container `seat-events` ([Chapter 3](#arch-event-driven)). A hold is like putting a coat on a cinema seat: it's yours for now, but not yet paid for.
3. **`booking-api` calls `payments-api` synchronously.** It sends an HTTP request inside the Container Apps environment and **waits**. It includes an **idempotency key** (the order ID), so if the call is retried, the fan is never charged twice.
4. **`payments-api` talks to the card payment partner.** It takes the payment, records it in `sqldb-payments`, and answers "approved".
5. **`booking-api` confirms the order and publishes an event.** It marks the seats as sold, saves the order, and publishes an `OrderPlaced` message to the Service Bus topic `orders`. Then it answers the fan with `201 Created`. The fan's screen says "You're going!" **The fan doesn't wait for the PDF or the email.**
6. **`tickets-worker` makes the tickets, later.** It receives `OrderPlaced` from the `tickets` subscription, issues the tickets with their QR codes, and publishes `TicketIssued`. (Since month 13, an Azure Function draws the PDFs and saves them to Blob Storage; see [Chapter 4](#arch-serverless).)
7. **`notify-worker` tells the fan.** It receives `OrderPlaced` from the `email` subscription and sends the confirmation email, with a link to the tickets.

Steps 1 to 5 happen while the fan waits, usually in well under a second. Steps 6 and 7 happen a few seconds later, in the background. That's **eventual consistency** in action: for a few seconds, the order exists but the PDF doesn't yet.

### The picture

```text
  Fan's phone or browser (via Front Door)
    |                    |
    | (1) GET event      | (2) POST /orders
    v                    v
+---------------+   +-------------+ (3) HTTP +------------+
| catalogue-api |   | booking-api |--------->|payments-api|
+---------------+   +-------------+          +------------+
    |                 |        |              |        |
    v                 v        |           (4)|        v
 sqldb-catalogue  sqldb-booking|              v   sqldb-
                               |          card     payments
                               |          partner
                               | (5) OrderPlaced
                               v
                  +-----------------------+
                  | Service Bus: orders   |
                  +-----------------------+
                   (6) |              | (7)
               tickets |              | email
                       v              v
           +----------------+  +---------------+
           | tickets-worker |  | notify-worker |
           +----------------+  +---------------+
                   |
                   v
            Blob: ticket PDFs
```

Follow the numbers. The fan's app reads the event page from `catalogue-api` (1) and places the order with `booking-api` (2). Those are the only two services the fan ever talks to. `booking-api` makes one synchronous call to `payments-api` (3), which talks to the card payment partner (4). Once the money is taken, `booking-api` publishes `OrderPlaced` (5) to the `orders` topic and answers the fan straight away. Service Bus gives each subscriber its own copy: `tickets-worker` gets one through the `tickets` subscription (6) and `notify-worker` gets one through the `email` subscription (7). Notice that every service has its **own** database or storage, and no line crosses from one service into another service's data.

> **Aha!** Look at what's **not** in the fan's wait: PDF drawing and email. In month 9, those ran inside the checkout request and shared its memory. Now they run in separate services, after the fan already has an answer. That one change shrinks the **blast radius** of a PDF bug from "all of MelaPass" to "tickets arrive a bit late".

### Synchronous or asynchronous? Choosing how services talk

Every line between two services is either a **phone call** or a **letter**.

```text
 SYNCHRONOUS: a phone call
 booking-api ---- "charge 90 pounds?" ----> payments-api
 booking-api <--------- "approved" -------- payments-api
   booking-api waits on the line the whole time

 ASYNCHRONOUS: a letter in the post box
 booking-api --> [ orders topic ] --> tickets-worker
   booking-api posts it and moves on   (picked up later)
```

In the top half, `booking-api` asks a question and holds the line until `payments-api` answers. If `payments-api` is slow, `booking-api` is slow. If `payments-api` is down, `booking-api` can't finish. In the bottom half, `booking-api` drops a message in the `orders` topic and carries on. If `tickets-worker` is down for two minutes, the message simply waits in its subscription until it's back.

| Question | Use a synchronous call (HTTP) | Use an asynchronous message (Service Bus) |
|---|---|---|
| Does the caller need the answer **right now** to continue? | Yes: booking can't confirm seats without "payment approved" | No: the fan doesn't need the PDF before seeing "You're going!" |
| What if the other service is down? | The caller fails or must fall back | The message waits safely and is processed later |
| Latency for the user | Adds the other service's time to every request | Adds almost nothing; work happens in the background |
| How many receivers? | One | One (queue) or many (topic) |
| Complexity | Low: it's just HTTP | Higher: a broker, retries, duplicate messages, dead-letter queues |
| MelaPass examples | Fan to `catalogue-api`; `booking-api` to `payments-api` | `OrderPlaced` to `tickets-worker` and `notify-worker` |

**Sudhir's rule:** use a synchronous call only when the caller truly can't continue without the answer. Use a message for everything that can happen "a bit later". And never build a **long chain** of synchronous calls (A calls B calls C calls D), because the whole chain is only as fast as the slowest link and only as available as the weakest one.

> **Interview tip:** When asked "how should services communicate?", don't say "always async" or "always REST". Say "it depends on whether the caller needs the answer to continue", then give one example of each. That's the answer interviewers are looking for.

> 🔗 **Deep dive:** [Chapter 3](#arch-event-driven) covers events, topics and subscriptions properly. For phone calls versus letters in more depth, see [Services Ch 6 · Two ways to talk: the phone call and the letter](#services-messaging/h-two-ways-to-talk-the-phone-call-and-the-letter).

### Data per service: every stall keeps its own fridge

The rule that makes microservices independent is also the one teams break most often: **each service owns its data, and nobody else touches it**.

```text
+-------------+   +-------------+   +--------------+
| catalogue-  |   | booking-api |   | payments-api |
|    api      |   |             |   |              |
+------+------+   +------+------+   +------+-------+
       |                 |                 |
       v                 v                 v
+-------------+   +-------------+   +--------------+
| sqldb-      |   | sqldb-      |   | sqldb-       |
| catalogue   |   | booking     |   | payments     |
+-------------+   +-------------+   +--------------+

 booking-api may NOT read sqldb-payments directly.
 It must ask payments-api, or listen to its events.
```

Each service has a line to its own database and nowhere else. If `booking-api` wants to know whether an order was refunded, it can't run a SQL query against `sqldb-payments`. It either calls `payments-api` or keeps its own copy, updated from `RefundCompleted` events.

Why so strict? Because a shared database is a hidden **coupling**. If `booking-api` reads `payments-api`'s tables, the Payments team can't rename a column without breaking Checkout. Both services would have to be deployed together, and you're back to a monolith, only now with network calls. That's the **distributed monolith** from earlier.

What it costs you:

| You lose | What MelaPass does instead |
|---|---|
| One transaction across everything | Each service has its own transaction. Cross-service steps are coordinated with events, and later with a **saga** ([Chapter 8](#arch-data-workflow-patterns)). |
| Easy joins across all data | Services keep small copies of data they need, updated from events. Reports read from an analytics copy, not live databases. |
| One backup and one schema to manage | Infrastructure as code creates every database the same way, with the same backup and security settings. |

> **Watch out!** "Each service owns its data" doesn't mean "each service needs its own server". MelaPass's three Azure SQL databases share one logical server, `sql-melapass-prod-uks`, which is cheaper. What matters is that each service has its **own database and its own identity**, and no service has permission to read another service's database.

> 🔗 **Deep dive:** [Services Ch 3 · The shared-database trap](#services-data/h-the-shared-database-trap) explains the trap in detail, and [Services Ch 3 · Querying across services: three patterns](#services-data/h-querying-across-services-three-patterns) shows how to answer questions that span services.

### Independent deploys: change one stall's menu

The main reason MelaPass split up was speed of change. In month 9, a one-line fix waited five days for a full redeploy. Now each service has its own pipeline, its own container image and its own release.

```text
 git push: change in booking-api only
        |
        v
 +------------+   +-----------------+   +------------+
 | build and  |-->| push image to   |-->| new        |
 | test, 6min |   | the registry    |   | revision   |
 +------------+   +-----------------+   +------------+
                                              |
                   traffic: 90% old, 10% new  |
                                              v
      booking-api   rev 41 (90%)   rev 42 (10%)

      catalogue-api, payments-api, workers: untouched
```

A developer changes only `booking-api`. Its pipeline builds and tests just that service, in about six minutes rather than 45, and pushes a new container image to the registry. Azure Container Apps creates a new **revision**, which is an immutable snapshot of one version of a container app. The team sends 10% of traffic to the new revision, watches errors and response times in Application Insights, and then moves to 100%. If something looks wrong, they send all traffic back to revision 41 in seconds. No other service is rebuilt, redeployed or even touched.

> **In plain English:** Each service ships on its own schedule. A change to one service can't break the deploy of another, and rolling back means pointing traffic at the previous version.

The catch: services now call each other through **contracts** (the shape of an API or a message). A deploy can't break another service's deploy, but it **can** break another service's **calls** if the contract changes. So the team follows one rule: add fields freely, never remove or rename a field in the same release. Old and new versions must be able to run side by side.

### What goes wrong (two failure cases)

**Failure 1: a worker is down. Nothing bad happens.** Suppose `tickets-worker` is restarting during a deploy, or has crashed. Fans keep buying tickets, because checkout doesn't depend on it. `OrderPlaced` messages wait safely in the `tickets` subscription. When the worker comes back, it works through the backlog.

```mermaid
sequenceDiagram
  participant Fan as Fan app
  participant Book as booking-api
  participant Pay as payments-api
  participant Bus as Service Bus orders topic
  participant Tix as tickets-worker
  Fan->>Book: POST /orders
  Book->>Pay: Charge order 5512
  Pay-->>Book: Approved
  Book->>Bus: Publish OrderPlaced
  Book-->>Fan: 201 Created, you are going
  Note over Tix: tickets-worker is down for two minutes
  Note over Bus: OrderPlaced waits in the tickets subscription
  Tix->>Bus: Back up, receive the waiting messages
  Bus-->>Tix: OrderPlaced for order 5512
  Tix->>Tix: Make PDF and publish TicketIssued
```

The sequence shows the async link doing its job. The fan gets an answer before `tickets-worker` even knows the order exists. The message waits in the broker while the worker is down, then arrives when it returns. Compare that with month 9, where a PDF problem took checkout down with it.

**Failure 2: a synchronous dependency is slow. Things get bad fast.** Now suppose the card payment partner slows down, so `payments-api` takes 20 seconds to answer instead of 300 milliseconds. Every `booking-api` request now waits 20 seconds too. Each waiting request holds a connection and some memory. At a drop's **throughput**, thousands of requests pile up in a minute, and `booking-api` runs out of room, even though nothing in `booking-api` is broken. The slowness spreads backwards up the synchronous call. This is exactly what happens to MelaPass in month 18, and the fixes (timeouts, retries, circuit breakers and bulkheads) are the subject of [Chapter 7](#arch-resilience). The short version: **every synchronous call needs a timeout**, set from day one.

> **Try this yourself:** Draw your own app's services (or modules) as boxes. Draw every call between them as an arrow, solid for synchronous and dashed for asynchronous. Count the longest chain of solid arrows. If it's more than two, ask which of those calls could become a message.

## The Microsoft / Azure Stack

### Mapping each part to Azure

| Component in the flow | Azure service (MelaPass name) | Why this one | Alternative |
|---|---|---|---|
| Where the services run | **Azure Container Apps** environment `cae-melapass-prod-uks`, with five container apps | Runs containers without managing a cluster. Built-in HTTPS ingress, service discovery by app name, revisions, traffic splitting and event-driven scaling, including scale to zero for workers. | **Azure Kubernetes Service (AKS)** for full Kubernetes control (see below); App Service for containers if you only have one or two web apps. |
| Container images | **Azure Container Registry** (`crmelapassproduks`) | Private image store in the same region. Container apps pull images with their managed identity, so there's no registry password. | Any private registry, but ACR keeps it inside Azure and Microsoft Entra. |
| The front door for fans | **Azure Front Door** `afd-melapass` | One public entry point with TLS and WAF. Routes `/events/*` to `catalogue-api` and `/orders/*` to `booking-api`, and the rest to the old App Service during the move. | From month 16, **API Management** joins it as the gateway ([Chapter 6](#arch-gateway-bff)). |
| Each service's relational data | **Azure SQL Database**: `sqldb-catalogue`, `sqldb-booking`, `sqldb-payments` on server `sql-melapass-prod-uks` | The team already knows SQL and EF Core 10. One database per service keeps ownership clear. | Azure Database for PostgreSQL flexible server; **Azure Cosmos DB** where a service needs a document model (the seat ledger moves there in [Chapter 3](#arch-event-driven)). |
| Async messages between services | **Azure Service Bus** namespace `sb-melapass-prod-uks`, topic `orders`, subscriptions `tickets` and `email` (plus `loyalty` and `analytics`, added in month 12 in [Chapter 3](#arch-event-driven)) | Reliable business messages with retries, dead-letter queues and many subscribers per topic. | Azure Event Grid for lightweight notifications; Storage queues for very simple cases. |
| Ticket PDFs and templates | **Azure Blob Storage** in `stmelapassproduks` | Cheap, durable file storage, one container per owning service. | None needed. |
| Secrets for the card payment partner | **Azure Key Vault** `kv-melapass-prod-uks` | Only `payments-api`'s identity may read the payment secrets. | Container Apps secrets that reference Key Vault. |
| How services prove who they are | **Managed identity**, one per container app | No passwords in code or config. Each service gets only the permissions it needs. | Connection strings with keys (avoid). |
| Seeing across services | **Application Insights** `appi-melapass-prod-uks` and **Log Analytics** `log-melapass-prod-uks` | One trace per fan request, across every service hop, with OpenTelemetry. | Any OpenTelemetry backend. |

> **Aha!** Notice how much of this list is **new** compared with Chapter 1: a registry, a broker, three databases, five identities, cross-service tracing. That's the honest cost of microservices. You trade one big, simple thing for many small things plus the glue between them.

### The reference architecture

```mermaid
flowchart LR
  fans["Fans on web and mobile"]
  afd["Azure Front Door<br/>afd-melapass"]
  subgraph cae["Azure Container Apps environment cae-melapass-prod-uks"]
    cat["Azure Container Apps<br/>catalogue-api"]
    book["Azure Container Apps<br/>booking-api"]
    pay["Azure Container Apps<br/>payments-api, internal only"]
    tix["Azure Container Apps<br/>tickets-worker"]
    ntf["Azure Container Apps<br/>notify-worker"]
  end
  dbc["Azure SQL Database<br/>sqldb-catalogue"]
  dbb["Azure SQL Database<br/>sqldb-booking"]
  dbp["Azure SQL Database<br/>sqldb-payments"]
  sb["Service Bus<br/>sb-melapass-prod-uks, topic orders"]
  st["Storage Account<br/>stmelapassproduks"]
  acr["Azure Container Registry<br/>crmelapassproduks"]
  partner["Card payment partner"]
  fans --> afd
  afd -->|"/events"| cat
  afd -->|"/orders"| book
  cat --> dbc
  book --> dbb
  book -->|"HTTP, waits"| pay
  pay --> dbp
  pay --> partner
  book -->|"OrderPlaced"| sb
  sb -->|"tickets subscription"| tix
  sb -->|"email subscription"| ntf
  tix --> st
  acr -.->|"images"| cae
```

Fans reach MelaPass through Front Door, which sends event pages to `catalogue-api` and orders to `booking-api`. `payments-api` has **internal** ingress only, so nothing on the internet can call it; only other apps in the environment can. The two workers have no ingress at all: they only pull messages from Service Bus. Each service talks to its own data store. Every container app pulls its image from the registry with its managed identity. Key Vault and Application Insights are left off the picture to keep it readable, but every service uses them.

### Build it: two services and a worker on Container Apps

The shape of the Azure CLI commands the team runs from its pipeline. **Shape only — check the current docs** for exact flag names, especially the scale-rule flags.

```bash
RG=rg-melapass-prod-uks; ENV=cae-melapass-prod-uks; ACR=crmelapassproduks

# 1. One shared environment for all MelaPass services
az containerapp env create --name $ENV --resource-group $RG --location uksouth

# 2. booking-api: public ingress (Front Door routes to it), never fewer than 2 copies
az containerapp create --name booking-api --resource-group $RG --environment $ENV \
  --image $ACR.azurecr.io/booking-api:1.0.0 --target-port 8080 \
  --ingress external --min-replicas 2 --max-replicas 20 \
  --system-assigned --registry-server $ACR.azurecr.io --registry-identity system

# 3. payments-api: internal ingress, so only apps in this environment can call it
az containerapp create --name payments-api --resource-group $RG --environment $ENV \
  --image $ACR.azurecr.io/payments-api:1.0.0 --target-port 8080 \
  --ingress internal --min-replicas 2 --max-replicas 10 \
  --system-assigned --registry-server $ACR.azurecr.io --registry-identity system

# 4. tickets-worker: no ingress; scales from 0 to 30 on the Service Bus backlog
az containerapp create --name tickets-worker --resource-group $RG --environment $ENV \
  --image $ACR.azurecr.io/tickets-worker:1.0.0 --min-replicas 0 --max-replicas 30 \
  --system-assigned --registry-server $ACR.azurecr.io --registry-identity system \
  --scale-rule-name orders-backlog --scale-rule-type azure-servicebus \
  --scale-rule-metadata namespace=sb-melapass-prod-uks topicName=orders \
      subscriptionName=tickets messageCount=50
```

Step 4 is the one Rajendra loves. The scale rule (Container Apps uses KEDA under the hood for this) watches the `tickets` subscription. With no messages, the worker scales to zero and costs nothing. When a drop starts and messages pile up, it adds roughly one copy per 50 waiting messages, up to 30. After the build, the team grants each app's managed identity its roles: for example, "Azure Service Bus Data Sender" on the namespace for `booking-api`, and "Azure Service Bus Data Receiver" for the two workers.

### Build it: the code inside booking-api

This is the shape of `booking-api`'s purchase endpoint on .NET 10. It shows one synchronous call and one asynchronous message.

```csharp
// Program.cs in booking-api. No secrets anywhere: managed identity does the sign-in.
builder.Services.AddHttpClient<PaymentsClient>(c =>
        c.BaseAddress = new Uri("http://payments-api"))  // apps find each other by name
    .AddStandardResilienceHandler();                     // timeouts and retries (Chapter 7)

builder.Services.AddSingleton(_ => new ServiceBusClient(
    "sb-melapass-prod-uks.servicebus.windows.net", new DefaultAzureCredential()));

app.MapPost("/orders", async (PlaceOrder cmd, BookingService booking,
                              PaymentsClient payments, ServiceBusClient bus) =>
{
    var order = await booking.HoldSeatsAsync(cmd);                // 1. SeatHeld in seat-events
    var paid = await payments.ChargeAsync(order.Id, order.Total); // 2. sync call: we wait
    if (!paid.Approved)                                           // the hold simply expires
        return Results.Problem("Payment declined", statusCode: 402); // after 10 min (Chapter 8)
    await booking.ConfirmAsync(order.Id);                         // 3. seats sold

    await using var sender = bus.CreateSender("orders");          // 4. async: post and go
    await sender.SendMessageAsync(new ServiceBusMessage(
        BinaryData.FromObjectAsJson(new { order.Id, order.EventId }))
        { Subject = "OrderPlaced", MessageId = order.Id.ToString() });
    return Results.Created($"/orders/{order.Id}", new { order.Id });
});
```

Three things to notice. `http://payments-api` works because apps in the same Container Apps environment can reach each other by name. `AddStandardResilienceHandler()` from `Microsoft.Extensions.Http.Resilience` adds sensible timeouts and retries to that call (shape only — check the current docs for its defaults). And setting `MessageId` to the order ID helps Service Bus and the workers spot duplicates, which is the first step towards **idempotent** consumers.

> **Watch out!** Steps 3 and 4 are two separate writes: one to `sqldb-booking`, one to Service Bus. If the app crashes between them, the order is saved but no `OrderPlaced` is ever sent, so no tickets are issued. This is called the **dual-write problem**. MelaPass lives with it in month 14 and fixes it properly with the **transactional outbox** in [Chapter 8](#arch-data-workflow-patterns).

### Container Apps now, AKS later (maybe)

In month 10, Ganesh asks the question every team asks.

> **Ganesh:** "Shouldn't we just use Kubernetes? Everyone else does."
>
> **Sudhir:** "Container Apps runs on Kubernetes. We just don't have to run the Kubernetes. Think of it as renting a serviced apartment versus buying the building. With the apartment, someone else fixes the boiler. With the building, you can knock walls down, but you also fix the boiler at 3 a.m. We have five services and no platform team. We rent."

**Azure Kubernetes Service (AKS)** is Microsoft's managed Kubernetes. Azure runs the control plane; you get the full Kubernetes API and run your own node pools, ingress, upgrades and add-ons. It's the right home for many large platforms. It's just more than MelaPass needs in year one.

| | Azure Container Apps | Azure Kubernetes Service |
|---|---|---|
| **What you manage** | Your containers, scale rules and settings | Your containers, plus node pools, upgrades, ingress, add-ons and cluster security |
| **Kubernetes API access** | No (it's hidden) | Full |
| **Scale to zero** | Built in, per app | Possible with add-ons such as KEDA, but nodes still cost money unless you scale them too |
| **Skills needed** | Containers and Azure basics | Containers plus solid Kubernetes knowledge |
| **Best for** | A handful to a few dozen services, small teams, no platform team | Many services and teams, custom operators, fine-grained networking, a platform team |
| **Cost at low volume** | Cheap; workers can cost nothing when idle | You pay for idle capacity in the node pools |

MelaPass writes down the signals that would make AKS worth it **later**:

- The platform grows to dozens of services and several teams, and a **platform team** exists to run a cluster.
- The team needs something Container Apps doesn't offer, such as custom Kubernetes operators, a particular service mesh setup or node-level tuning.
- Compliance or networking rules need controls only a full cluster gives.

Even then, options like **AKS Automatic**, generally available since September 2025, take much of the cluster management off the team's plate. Because MelaPass's services are ordinary containers, moving them later is a change of hosting, not a rewrite.

> 🔗 **Deep dive:** [Kubernetes Ch 11 · AKS vs Azure Container Apps](#k8s-aks-vs-aca) compares the two across twelve dimensions, and [Azure Services Field Guide · Azure Container Apps](#azs-compute/h-azure-container-apps) covers production settings.

## Real-World Use Case

### The Monsoon Beats second leg, five months later

**The problem.** In month 14, the **Monsoon Beats** tour announces a second leg: six more cities, one on-sale time, 10:00 on a Saturday. Milind expects about 15,000 fans in the first ten minutes. Everyone remembers the month-9 Diwali on the Common drop. Ujwala asks the only question she cares about.

> **Ujwala:** "If the ticket PDFs break again, do fans still get to buy tickets?"

**The choice.** By now all five services are live on Container Apps. The team prepares the drop service by service, because now it **can**:

| Service | Plan for the drop | Why |
|---|---|---|
| `catalogue-api` | Minimum 4 replicas from 09:45 | Hot reads on the event page; warm copies avoid start-up delays |
| `booking-api` | Minimum 6 replicas, maximum 20 | The critical path; never scale it from cold |
| `payments-api` | Minimum 3 replicas, 5-second timeout from `booking-api` | Protect checkout if the card payment partner slows down |
| `tickets-worker` | Scale 0 to 30 on the `tickets` backlog | Bursty, can lag a few minutes without hurting anyone |
| `notify-worker` | Scale 0 to 10 on the `email` backlog | Same: a late email is fine, a failed checkout isn't |

**The outcome.** The drop opens at 10:00 (all numbers illustrative):

- Checkout's p95 latency (the time 95% of requests finish within) stays under 800 milliseconds for the whole drop.
- The `tickets` subscription peaks at about 9,000 waiting messages at 10:06. `tickets-worker` scales to 30 copies and clears the backlog by 10:13. Fans get their PDFs within about seven minutes at worst, and nobody notices.
- At 10:20, a bug in a new email template makes `notify-worker` fail on every message. The messages wait safely in the `email` subscription. Pournima redeploys the previous image, the worker catches up in three minutes, and **checkout is never affected**. In month 9, the same bug would have needed a full monolith redeploy during a drop.
- Across the month, the five services ship about 30 deploys a week between them, against roughly one a week in month 9.

Afterwards, Ganesh puts it in one line at the review.

> **Ganesh:** "The PDF stall's griddle broke again. The rest of the food court kept serving."

There's a cost side too, and Sudhir makes sure Ujwala hears it. The Azure bill went up, the team spent much of five months on the move rather than features, and debugging now means following a request across several services. Rajendra had to learn distributed tracing, and the first two months had more small incidents, not fewer. For MelaPass, with three teams and spiky drops, the trade was worth it. For a team of four, it wouldn't have been.

### The same pattern elsewhere

Most large food-delivery and ride-hailing apps are built this way: separate services for search, ordering, pricing, payments, dispatch and notifications, each owned by its own team and scaled to its own load. Most of them started as a single app and split only when their teams and traffic outgrew it.

## Trade-offs (Pros & Cons)

| Area | Pros | Cons |
|---|---|---|
| **Cost** | Scale only the busy parts. Workers can scale to zero when idle. | More pieces to pay for: registry, broker, several databases, more telemetry. Cheap at low volume only if you design for scale to zero. |
| **Complexity** | Each service is small and easy to understand on its own. | The **system** is far more complex: networks, contracts, versioning, distributed data and many deployments. |
| **Latency** | Slow work moves out of the user's request and into the background. | Every synchronous hop adds network latency and a new way to fail. Long call chains get slow and fragile. |
| **Data consistency** | Each service's data is small, focused and owned by one team. | No transaction across services. You must design for eventual consistency, duplicates and compensating steps. |
| **Team skills** | Teams own services end to end and move independently. | Teams need distributed-systems skills: messaging, idempotency, tracing, resilience. |
| **Operations** | Small **blast radius**: one service can fail without taking down the rest. Independent rollbacks. | Many things to monitor, secure, patch and trace. On-call needs good dashboards and distributed tracing from day one. |
| **Scaling** | Scale each service to its own load, from zero to many copies. | The shared pieces (databases, the broker, the card payment partner) can still become bottlenecks. |
| **Deploys** | Ship one service many times a day without a company-wide release. | Contract changes need care: old and new versions must work side by side. |

**Use it when:**

- Several teams need to ship independently and keep blocking each other in one codebase.
- Parts of the system have very different load patterns (MelaPass's PDF bursts versus its steady catalogue).
- A failure in a minor feature must not take down a critical one, and process isolation is the cleanest way to get that.
- You have clear business boundaries, ideally already proven as modules in a modular monolith.
- You can invest in automation: infrastructure as code, a pipeline per service, distributed tracing and alerting.

**Avoid it when:**

- You're building something new and don't yet know the boundaries.
- The team is small (roughly under 8 to 10 developers) and works closely together.
- Most changes need several services to change at once (your boundaries are probably wrong).
- You need strong, instant consistency across most of your data.
- You don't yet have the operational basics: automated deployments, centralised logs and tracing, on-call.

**Rule of thumb:** Split into microservices when team or scaling pain is real and you can name the boundaries; split as few services as you need, give each its own data, and make every synchronous call earn its place.

> 🔗 **Deep dive:** [Services Ch 2 · Step 6: know when NOT to use microservices](#services-breaking-monolith/h-step-6-know-when-not-to-use-microservices) and [Services Ch 2 · The distributed monolith: the worst of both worlds](#services-breaking-monolith/h-the-distributed-monolith-the-worst-of-both-worlds) go deeper on when not to split.

## Common mistakes

1. **Building a distributed monolith.** Services share a database or must be deployed together, so you pay for the network and get none of the independence. **Fix:** one database per service, and contracts that let each service deploy alone.
2. **Splitting by technical layer.** A "data service", a "validation service" and a "UI service" mean every feature touches every service. **Fix:** split by business job (catalogue, booking, payments), with layers **inside** each service.
3. **Too many, too small.** Fifty "nano-services" for a team of twelve means more time on plumbing than features. **Fix:** start with a few services along clear seams; split further only when a service genuinely gets in a team's way.
4. **Long chains of synchronous calls.** A calls B calls C calls D, so one slow service slows everything and one outage stops everything. **Fix:** keep synchronous calls for answers you need now, use messages for the rest, and keep chains short.
5. **No timeouts.** A call without a timeout can wait forever and drag its caller down with it. **Fix:** set a timeout on every outgoing call from day one, and add retries and circuit breakers ([Chapter 7](#arch-resilience)).
6. **Assuming messages arrive exactly once.** Networks retry, so the same message can arrive twice and a fan gets two sets of tickets. **Fix:** make consumers **idempotent**: record what you've already processed, keyed by message or order ID.
7. **No way to follow a request across services.** Logs in five places, with no shared ID, turn a 10-minute fix into a 3-hour hunt. **Fix:** OpenTelemetry in every service, sending to one Application Insights resource, so one trace covers the whole purchase.
8. **Big-bang rewrite.** Stopping features for a year to rebuild everything as services rarely ends well. **Fix:** extract one service at a time behind Front Door routing, starting with the piece that hurts most.

## Key takeaways

- A **microservice** is a small, independent service that does one business job, owns its data and deploys on its own.
- Draw **boundaries** around business jobs, keep things that change together together, and make sure one team can own each service.
- Use **synchronous** calls only when the caller needs the answer to continue; use **asynchronous** messages for everything that can happen a bit later.
- Every service **owns its data**. No service reads another service's database; it asks through an API or listens for events.
- **Independent deploys** with Container Apps revisions let one team ship many times a day without touching anyone else.
- Microservices shrink the **blast radius** of a failure, but they add network **latency**, eventual consistency and a lot of operational work.
- **Scale out** works only for **stateless** services; keep state in databases and caches, not in memory.
- **Managed identity** lets every service reach Azure SQL, Service Bus and Key Vault with no secrets in code.
- **Azure Container Apps** is a strong default for a handful of services and a small team. **AKS** is the option for later, when you need full Kubernetes control and have a team to run it.

## Check yourself

1. In one sentence, what makes a service a "microservice"? (Hint: it isn't size.)

<details><summary>Answer</summary>

Independence: it does one business job, owns its own data, and can be changed, deployed, scaled and can fail without the other services having to change or go down with it.

</details>

2. `booking-api` needs to know if a payment was approved before confirming seats. Should that be a synchronous call or an asynchronous message? What about sending the confirmation email?

<details><summary>Answer</summary>

Payment approval is synchronous, because booking can't continue without the answer. The confirmation email is asynchronous, because the fan doesn't need it before seeing "You're going!", and a slow email service must never block checkout.

</details>

3. Why can't `booking-api` just run a SQL query against `sqldb-payments` to check a refund?

<details><summary>Answer</summary>

Because it would couple the two services through the database. The Payments team couldn't change its tables without breaking Checkout, and the two would end up deployed together: a distributed monolith. `booking-api` should call `payments-api` or keep its own copy updated from `RefundCompleted` events.

</details>

4. During a drop, `tickets-worker` crashes for two minutes. What happens to fans who are buying tickets?

<details><summary>Answer</summary>

Nothing they'd notice. Checkout doesn't depend on `tickets-worker`. The `OrderPlaced` messages wait in the `tickets` subscription on Service Bus and are processed when the worker comes back, so tickets arrive a little later.

</details>

5. Give two signals that would make MelaPass move from Container Apps to AKS.

<details><summary>Answer</summary>

Any two of: dozens of services and several teams, with a platform team to run a cluster; a need for something only full Kubernetes offers, such as custom operators, a particular service mesh or node-level tuning; compliance or networking rules that need cluster-level control.

</details>

## Where to go deeper

- [Services Ch 2 · Breaking the monolith](#services-breaking-monolith): domain-driven design, event storming, and extracting services step by step.
- [Services Ch 3 · Who owns the data?](#services-data): database per service, polyglot persistence and querying across services.
- [Services Ch 6 · Messaging and events](#services-messaging): the four Azure messaging services and how to choose between them.
- [Services Ch 8 · Azure Container Apps: the serviced apartment](#services-compute/h-3-azure-container-apps-the-serviced-apartment): where services live, compared with App Service, Functions and AKS.
- [Services Ch 9 · Zero-downtime deployments](#services-deployments): blue-green, canary and feature flags in depth.
- [Services Ch 4 · Observability and correlation IDs](#services-observability): tracing one request across many services.
- [System Design Ch 3 · Scaling out and statelessness](#sd-scaling): why stateless services scale out, and how to keep them stateless.
- [Kubernetes Ch 11 · AKS vs Azure Container Apps](#k8s-aks-vs-aca): the full comparison, for when "later" arrives.
- [Security Ch 4 · Managed identities and Key Vault](#sec-managed-identity): how services prove who they are without secrets.
- [Chapter 3 · Event-driven architecture](#arch-event-driven): how one `OrderPlaced` event fans out to tickets, email, loyalty and analytics.

## Sources

- Azure Architecture Center, microservices architecture style: https://learn.microsoft.com/azure/architecture/guide/architecture-styles/microservices
- Azure Architecture Center, microservices architecture design: https://learn.microsoft.com/azure/architecture/microservices/
- Azure Architecture Center, using domain analysis to model microservices: https://learn.microsoft.com/azure/architecture/microservices/model/domain-analysis
- Azure Architecture Center, data considerations for microservices: https://learn.microsoft.com/azure/architecture/microservices/design/data-considerations
- Azure Architecture Center, designing interservice communication: https://learn.microsoft.com/azure/architecture/microservices/design/interservice-communication
- .NET microservices: architecture for containerized .NET applications: https://learn.microsoft.com/dotnet/architecture/microservices/
- Azure Container Apps overview: https://learn.microsoft.com/azure/container-apps/overview
- Communicate between container apps: https://learn.microsoft.com/azure/container-apps/connect-apps
- Revisions in Azure Container Apps: https://learn.microsoft.com/azure/container-apps/revisions
- Scaling in Azure Container Apps: https://learn.microsoft.com/azure/container-apps/scale-app
- Comparing Container Apps with other Azure container options: https://learn.microsoft.com/azure/container-apps/compare-options
- Azure Kubernetes Service overview: https://learn.microsoft.com/azure/aks/what-is-aks
- Azure Service Bus overview: https://learn.microsoft.com/azure/service-bus-messaging/service-bus-messaging-overview
- Build resilient HTTP apps with Microsoft.Extensions.Http.Resilience: https://learn.microsoft.com/dotnet/core/resilience/http-resilience
