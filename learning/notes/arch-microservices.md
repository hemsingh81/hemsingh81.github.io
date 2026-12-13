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

Thursday, 16:40, a week after the drop. Pournima's fix is one letter long: the confirmation email says "Diwali on the Commons".

Ganesh glances at the release calendar and winces. "Next window is Tuesday. Forty-five-minute build, full regression, and we restart checkout to fix a typo in an email."

Behind them, Rajendra's phone buzzes. The nightly payout job has started early and the event page has gone slow again. Twelve people, one app, one release queue, one process that every bad day shares.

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

**In plain English:** you take the app apart in slices. Each slice moves into its own service while the old app keeps serving everything you haven't moved yet, so fans never see a "closed for rebuilding" sign.

**The everyday analogy:** renovating a house while you live in it. You start with the bathroom that leaks, you keep cooking in the old kitchen until the new one works, and you never knock every wall down on the same weekend. Where the analogy breaks: rooms don't phone each other. Moved services do, over the network, so every slice you move adds a call that can fail.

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

#### One extraction, week by week

Here's how the first slice, ticket PDFs, actually came out in month 10 (weeks illustrative):

| Week | What changes | Who draws the PDF? | How you'd undo it |
|---|---|---|---|
| 1 | PDF code copied into a new container app, `tickets-worker`, reading a queue nobody writes to yet | The monolith | Delete the new app |
| 2 | After saving a paid order, the monolith posts a small message ("order 4127 is paid") instead of drawing the PDF, but only for one quiet theatre event, behind a feature flag. | The worker for that event; the monolith for the rest | Flip the flag off |
| 3 | PDFs from both paths compared; flag turned up to every event | The worker | Flip the flag off |
| 4 | PDF code deleted from the monolith | The worker only | Redeploy last week's monolith |

If the leak comes back, it can only crash `tickets-worker`, and PDFs simply wait in the queue. Every week had a one-step way back, which made the next extraction feel routine rather than brave.

> **Boundary check:** slicing works when there's a **seam** you can route by: a URL path, a message, a scheduled job. It doesn't work for code that everything calls in-process, such as pricing rules shared by catalogue and booking; that needs a clean module boundary first ([Chapter 1](#arch-monolith-layered)). During the move you also run, and monitor, two systems.

**Edge cases and exceptions:**

- **Both paths fire for one order.** If the flag is checked in two places, the monolith and the worker can both draw the PDF. Check the flag once, when the message is sent, and make the worker skip any order it has already issued.
- **The data stays behind.** Moving code is the easy half. If the new service still reads the monolith's tables, you've moved the work but not the ownership; plan the data move as its own step.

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

Where the analogy breaks: in a food court you can see the dosa cook nod when you ask a question across the counter. Between services, a question can vanish, arrive twice or get an answer after you've stopped listening, and you often can't tell which. Most of this track is about living with that.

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

#### Worked example: where do promo codes live?

In month 14, Milind wants promo codes: `MONSOON10` takes 10% off for the first 500 fans. Which service owns it? The team runs Sudhir's rules over each part.

| Part of the feature | What it changes with | Which rule decides | Owner |
|---|---|---|---|
| Defining a code: discount, dates, limit of 500 | Event prices, edited by the organiser | Rule 2: changes together | `catalogue-api` |
| Counting redemptions, so use 501 is refused | Every order, contested like seats | Rule 3: one promise, one service | `booking-api` |
| Recording which code an order used | The order | Rule 5: owns its data | `booking-api` |

So the code's **definition** lives in Catalogue, and its **use** lives in Booking. Catalogue publishes "code created" and "code changed" events, and Booking keeps the small copy it needs to check a code at checkout. A separate `promo-api` was dropped: it would have added a synchronous call to every checkout.

> **Boundary check:** the five rules are heuristics, not a proof. You'll get one or two wrong, and moving a boundary later means moving data between databases: weeks, not minutes. Proving boundaries first as modules in a monolith is far cheaper.

**Edge cases and exceptions:**

- **The same word, two meanings.** Catalogue's "event" has a description, a seat map and prices. Booking's "event" is an `EventId` plus a few facts copied at purchase time. That's correct, not duplication: each context keeps only what it needs.
- **The "and" that isn't two jobs.** "Holds **and** sells seats" sounds like two services, but both protect one promise: no seat is sold twice. Split them and that promise needs a network call in the middle. Rule 3 bends when one invariant needs both halves.

> **Mini-challenge:** Pournima suggests splitting `booking-api` into `holds-api` (the 10-minute seat holds) and `orders-api` (paid orders), "so each is smaller". Using the five rules, would you agree? What would break on drop day?

<details><summary>Answer</summary>

No. Holds and orders change together and protect one promise: a seat is held, then sold, never both to two fans. Split them and every confirmation needs a network call to check the hold, during the busiest ten minutes of the year; if it fails, the order is stuck between "paid" and "seat confirmed". Keep one service, with holds and orders as tidy modules **inside** it.

</details>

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

**The everyday analogy:** buying a suit that needs taking in. You pay at the till and walk out with a receipt today; the tailor does the alterations in the back room and texts you when it's ready. The till never waits for the tailor. Where the analogy breaks: a tailor remembers your face; a worker remembers nothing, so the message must wait in the broker until the work is done.

A rough budget for a calm afternoon (illustrative): of the fan's 365 ms or so, about 300 ms is one hop, the card payment partner. Everything MelaPass owns adds up to about 65 ms. So a faster database would barely help, a second partner call on this path would double the wait, and the first timeout belongs on the payment call.

> **Boundary check:** steps 1 to 5 look like one action to the fan, but they're five separate writes and calls with no transaction around them. A crash between any two leaves the system half-done, and nothing in this design tidies it up yet. Chapter 8's saga and outbox exist precisely for that gap.

**Edge cases and exceptions:**

- **The fan double-taps "Buy".** Two `POST /orders` arrive 200 ms apart and could hold four seats. The app sends a request ID it generated once per tap of the button; `booking-api` treats a second request with the same ID as the first.
- **The payment call times out.** `booking-api` doesn't know whether the fan was charged. It must not release the seats and must not charge again with a new key. It asks again **with the same order ID**, and `payments-api` returns the original result ([Fintech · Capture with an idempotency key and an unknown outcome](#fin-payments/h-2-capture-with-an-idempotency-key-and-an-unknown-outcome)).
- **The hold expires mid-payment.** If the partner takes 11 minutes on a bad day, the 10-minute hold has lapsed and the seats may be resold. `booking-api` must check the hold is still valid when it confirms, and refund if it isn't.

> **Mini-challenge:** during a drop, `booking-api` gets "approved" from `payments-api`, then its copy is killed by a scale-in before step 5 runs. What does the fan see, where is their money, and what happens to their seats ten minutes later?

<details><summary>Answer</summary>

The fan sees an error or a spinner that never finishes. Their money **has** been taken, but no order is confirmed and no `OrderPlaced` is published. Ten minutes later the hold expires and the seats can be resold: money without seats, the worst outcome in ticketing. A retry with the same order ID gets the original "approved" (no second charge) and can confirm; without one, only a reconciliation job hunting for approved payments with no order will find it. Chapter 8's saga replaces that safety net.

</details>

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

"Only as available as the weakest one" is actually generous. Availabilities in a synchronous chain **multiply**. Suppose each service is up 99.9% of the time (illustrative):

| Synchronous chain | Availability of the whole | Downtime a year, roughly |
|---|---|---|
| `booking-api` alone | 99.9% | 9 hours |
| `booking-api` → `payments-api` | 99.8% | 17.5 hours |
| Four services in a row | about 99.6% | 35 hours |
| Same four, but two of them reached by a message | about 99.8% for the fan's request | 17.5 hours, plus some late emails |

Each synchronous hop takes uptime from the fan; each hop turned into a message turns its outages into **delay** instead. ([Services · The availability maths of a call chain](#services-messaging/h-the-availability-maths-of-a-call-chain) has the full working.)

> **Boundary check:** async doesn't make work disappear. It moves failure to later, out of sight, so you need backlog alerts, dead-letter handling and a way to tell the fan when a promise wasn't kept. And it's no use when someone is waiting for a decision: you can't post "is my card approved?" as a letter.

**Edge cases and exceptions:**

- **Fire-and-forget in memory isn't async.** `Task.Run(() => SendEmail())` inside `booking-api` doesn't wait, but it's lost the moment the copy restarts. Asynchronous means a durable broker holds the work.
- **Order isn't guaranteed by default.** `OrderPlaced` and a quick `OrderCancelled` can be processed in the wrong order by two worker copies. Use Service Bus **sessions** keyed by order ID when order matters, or have consumers check a version number.

> **Mini-challenge:** Rupali wants the "You're going!" screen to show the ticket QR code straight away, so fans can screenshot it. Ganesh suggests `booking-api` calls `tickets-worker` synchronously before answering. What does that do to checkout on drop day, and what would you build instead?

<details><summary>Answer</summary>

It puts PDF and QR generation, the part that caused the month-9 outage, back inside the fan's wait. Checkout's latency becomes payment time plus ticket time, and a sick `tickets-worker` now fails checkout. Instead, keep the message. Show "You're going! Tickets in a few seconds", and update the screen when `TicketIssued` arrives, by a push notification or a short poll of the order's status.

</details>

> **Interview tip:** When asked "how should services communicate?", don't say "always async" or "always REST". Say "it depends on whether the caller needs the answer to continue", then give one example of each. That's the answer interviewers are looking for.

> 🔗 **Deep dive:** [Chapter 3](#arch-event-driven) covers events, topics and subscriptions properly. For phone calls versus letters in more depth, see [Services Ch 6 · Two ways to talk: the phone call and the letter](#services-messaging/h-two-ways-to-talk-the-phone-call-and-the-letter).

### Data per service: every stall keeps its own fridge

The rule that makes microservices independent is also the one teams break most often: **each service owns its data, and nobody else touches it**.

**In plain English:** a service's database is private, like its code. Other services may ask the owner, or hear news from it, but never reach in and read or change the rows themselves.

**The everyday analogy:** the pizza chef wants to know if the dosa stall has paneer left. He asks the dosa cook. He doesn't open their fridge, because the cook may have promised that paneer to an order already, and only the cook knows. Where the analogy breaks: a real fridge has a door you can see someone open. A database doesn't, so in software the "door" is permissions: each service's identity can reach its own database and nothing else.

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

#### Worked example: a refund reaches "My orders"

A fan cancels two Holi Colour Run tickets. Here's how the news travels without anyone touching anyone else's tables:

1. `booking-api` checks the event's refund rules and calls `payments-api`: "refund order 6031".
2. `payments-api` refunds through the card payment partner and records it in `sqldb-payments`, the **source of truth** for money.
3. `payments-api` publishes `RefundCompleted` for order 6031.
4. `booking-api` receives it, marks order 6031 `Refunded` in **its own** `sqldb-booking`, and releases the seats.
5. "My orders" reads from `booking-api` and shows "Refunded".

For about a second, between steps 2 and 4, the two databases disagree. Both are right about what they know, and that second is the price of never coupling their schemas.

> **Boundary check:** database per service buys independent change, not free data. Every local copy is a little stale and must cope with missed, late and duplicated events. Cross-service questions ("revenue per event, after refunds") need a purpose-built copy. And a shared server means one noisy database can still slow its neighbours.

**Edge cases and exceptions:**

- **No foreign keys across services.** `sqldb-booking` stores an `EventId`, but it can't enforce that the event exists in `sqldb-catalogue`. If an organiser deletes an event, orders point at nothing. Catalogue should cancel, not delete, and publish `EventCancelled` so Booking can act.
- **Copy the price, don't look it up.** An order must store the price the fan **paid**, copied at purchase time. Looking it up from `catalogue-api` later shows today's price.
- **A missed event never heals itself.** If a `RefundCompleted` is dead-lettered and forgotten, the order says "paid" for ever. A nightly check comparing both sides catches it.

> **Mini-challenge:** an organiser wants a live portal tile: "tickets sold, gross revenue and refunds for my event, right now". The data sits in three databases. Ganesh suggests the portal reads `sqldb-booking` and `sqldb-payments` directly and joins the results in its own code, "since they're on the same server anyway". What's wrong with that, and what would you build?

<details><summary>Answer</summary>

It recreates the shared-database coupling: the Checkout and Payments teams could no longer change their tables without breaking the portal, and the portal's queries hit two live production databases, competing with checkout during a drop. Instead, build a small read model for the portal (CQRS, [Chapter 5](#arch-cqrs)), fed by `OrderPlaced` and `RefundCompleted`, holding exactly the counts the tile needs. It's a few seconds behind, which an organiser watching sales won't notice.

</details>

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

**The everyday analogy:** a contract is a railway timetable. The operator can add an 08:40 whenever it likes, but it can't quietly cancel the 08:15 that commuters plan around; it announces, runs both, then withdraws the old one. Where the analogy breaks: code that calls you reads no notices, so you need telemetry or contract tests to know who still uses the old field.

#### Worked example: renaming a field without breaking anyone

Checkout wants to rename `total` in `OrderPlaced` to `totalPence`, because a refund bug came from someone reading pounds as pence. Three releases, about a week apart (illustrative):

| Release | `booking-api` publishes | Consumers read | Safe because |
|---|---|---|---|
| 1. Expand | Both `total` and `totalPence` | `total`, as before | Nothing removed; old readers are untouched |
| 2. Migrate | Both | `tickets-worker` and `notify-worker` switch to `totalPence`, one at a time | Each consumer deploys alone, and either field works |
| 3. Contract | `totalPence` only | `totalPence` | Every consumer has moved, **and** no old-format message still waits in any subscription or dead-letter queue |

Teams forget that last condition: a dead-lettered message from release 1 can be replayed weeks later. The same expand-and-contract dance applies to database columns; see [Database migrations · Expand and contract: the four phases](#db-schema-migrations/h-expand-and-contract-the-four-phases).

> **Boundary check:** independent **deploys** aren't independent **features**. A feature spanning `catalogue-api` and `booking-api` still needs coordination, usually both shipped dark behind one feature flag. And percentage traffic splitting only steers HTTP ingress; workers that pull from a queue don't get "10% of traffic".

**Edge cases and exceptions:**

- **Two revisions, one database.** During a 90/10 split, revisions 41 and 42 share `sqldb-booking`. A schema change must work for both, so it follows the same expand-and-contract steps as the message.
- **Workers with two active revisions compete.** Both revisions of `tickets-worker` pull from the same subscription, so the new one sees a share of messages decided by replica counts, not by a percentage you set.

> **Mini-challenge:** the Checkout team notices that `booking-api` no longer uses `EventId` in `OrderPlaced`, so they remove it. Their tests pass, the canary looks clean, they go to 100%. Twenty minutes later, Pournima's dead-letter alert fires. What happened, and which rule was broken?

<details><summary>Answer</summary>

`tickets-worker` uses `EventId` to print the event name and venue on each PDF. Every new `OrderPlaced` now fails in the worker, is retried until it hits the subscription's maximum delivery count, and lands in the dead-letter queue. The canary looked clean because the break was downstream. The broken rule: a field is removed only once every consumer has stopped reading it. A consumer-driven contract test in the pipeline would have caught it.

</details>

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

#### The arithmetic of a pile-up

Little's Law says the number of requests in flight equals the arrival rate times how long each one takes (illustrative numbers):

| | Arrivals | Time per request | Requests in flight inside `booking-api` |
|---|---|---|---|
| Normal drop | 50 orders a second | 0.4 s | 20 |
| Partner slow, no timeout | 50 orders a second | 20 s | 1,000, and climbing as fans retry |
| Partner slow, 3-second timeout | 50 orders a second | at most 3 s | at most 150, then a clear error |

Only the waiting changed, and waiting is what fills memory and the connection pool. ([Services · Little's Law](#services-scale/h-little-s-law-the-most-useful-equation-you-ll-ever-learn) works through more examples.)

> **Boundary check:** an asynchronous link protects the caller, not the work. If `tickets-worker` is down for six hours, checkout is fine but six hours of fans have no PDFs: a debt you pay later. Async isolates failures; it doesn't remove them.

**Edge cases and exceptions:**

- **The poison message.** One malformed `OrderPlaced` fails every time. Service Bus retries it up to the subscription's maximum delivery count, then moves it to the **dead-letter queue**. Alert on that queue, or nobody looks.
- **"Up" isn't "working".** A worker whose emails are silently rejected has an empty backlog and a full complaints inbox. Monitor outcomes, not just backlog.

> **Mini-challenge:** during a drop, which hurts `booking-api` more: `payments-api` being completely **down** (connections refused at once), or `payments-api` being **slow** (answers in 20 seconds)? Why?

<details><summary>Answer</summary>

Slow hurts more. A refused connection fails in milliseconds and frees the request at once. A slow answer holds every request open for 20 seconds, so they pile up until `booking-api` runs out of memory or connections and fails **every** request, even ones that never needed payments. A timeout turns slow failure into fast failure.

</details>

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

> **Boundary check:** scale to zero isn't free. The scaler polls the backlog rather than reacting instantly, and a new copy must start before it works, so the reaction takes seconds to tens of seconds. Fine for PDFs; never fine for `booking-api`.

**Edge cases and exceptions:**

- **The scaler needs its own permission.** The scale rule reads the message count separately from your code, so it needs its own credentials (check the current docs for managed identity support). One that can't read the count quietly never scales.
- **`messageCount` is per copy, not a trigger.** "50" means "aim for about 50 waiting messages per copy". If one PDF takes 2 seconds, 50 messages is 100 seconds of queue per copy; tune the number to how long fans will tolerate waiting.

> **Mini-challenge:** to save money, Milind asks why `booking-api` can't scale to zero overnight like the workers. Rajendra says no. Give two reasons.

<details><summary>Answer</summary>

First, cold start: the first fan after a quiet spell waits for a copy to start, on the path of every purchase. Second, resilience: with one copy or none, any restart or platform update takes checkout down until a new copy is ready. Two warm copies let one be replaced while the other serves.

</details>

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

> **Boundary check:** this endpoint is right for the happy path and for retries that carry the same order ID. It isn't atomic, and it relies entirely on `payments-api` honouring the idempotency key.

**Edge cases and exceptions:**

- **The resilience handler may retry a `POST`.** By default the standard handler's retry can apply to any HTTP method, including the charge (check the current docs for its defaults; there's an option to switch retries off for unsafe methods). Here that's safe **only** because the order ID travels as an idempotency key. On any `POST` without one, turn retries off for that client.
- **A declined card leaves seats held.** After a `402` the seats stay blocked for up to 10 minutes of a drop. Release the hold straight away.
- **A new sender per request.** `ServiceBusSender` is meant to be created once and reused. One per order works, but adds set-up cost at the busiest moment; register one at start-up instead.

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

> **Boundary check:** Container Apps hides the Kubernetes API, so anything that needs it (custom resources and operators, per-node agents, your own admission rules) simply isn't available. You accept those limits in exchange for not running a cluster. If you hit one in year one, that's a real signal; if you only might hit one in year three, it isn't. And note the fine print on "not a rewrite": the images move unchanged, but scale rules, ingress settings and traffic splits are Container Apps settings that must be rewritten as Kubernetes manifests. Budget days, not minutes.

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

> **Mini-challenge:** at 10:20, the email bug was contained because `tickets-worker` and `notify-worker` each had **their own subscription** on the `orders` topic. Suppose instead someone had wired both workers to read from **one shared queue**. What would fans have seen that morning, even before the email bug?

<details><summary>Answer</summary>

On one queue, the two workers are **competing consumers**: each message goes to whichever worker grabs it first. Roughly half the orders would have produced tickets but no email, and the other half an email but no tickets, because each `OrderPlaced` was handled by only one of them. A topic gives each subscription **its own copy**. Queue: one job shared by many workers. Topic: one fact told to many services.

</details>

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

> **Boundary check:** "under 8 to 10 developers" is a rough guide, not a law. A small team can still justify one separate service for a hard reason (very different security needs or load) and keep the rest in one app. The real question is "which **parts** earn their own process?"

> **Mini-challenge:** in year two, Ujwala funds a side product: a simple booking site for school plays, built by a team of four, with no idea yet how schools will use it. Pournima, fresh from the migration, proposes five services on day one "so we don't have to split it later". What would you advise?

<details><summary>Answer</summary>

Start with a modular monolith on App Service: one deployable, one database, clear modules for catalogue, booking and payments ([Chapter 1](#arch-monolith-layered)). The team is small, the boundaries are guesses, and every service would add a pipeline, an identity, a database and network failure modes before a single school has signed up. If one part later earns its own process, the modules make it a few weeks of work, exactly as MelaPass found.

</details>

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
