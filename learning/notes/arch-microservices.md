---
title: Chapter 2 · Microservices architecture
track: Architecture Patterns on Azure
date: 2026-12-06
summary: Split MelaPass's one big app into catalogue-api, booking-api, payments-api, tickets-worker and notify-worker on Azure Container Apps. Learn how to draw service boundaries, choose sync or async calls, give each service its own data, deploy each one on its own, and know when AKS is worth it.
---

It is Thursday, 16:40. Neha finds one wrong letter in the ticket email, takes it out and asks, "Can it go live today?" Amit opens the release calendar. After this page, you can split one big app into small services, decide where each one ends, and say what the split costs.

## Learning objectives

After reading this page, you'll be able to:

- Explain what a microservice is and how it differs from a module.
- Choose service boundaries around business jobs.
- Choose between waiting for an answer and sending a message.
- Explain why each service must own its data.
- Find the common mistakes that turn services into one tangled system.

## In short

**Microservices architecture** means you build one product from several small services.

- Each service does one business job.
- Each service owns its own data.
- You can change, deploy and scale one service without touching the others.

Services talk over the network. Sometimes one makes a direct HTTP call and waits for an answer. Sometimes it puts a message on a queue or topic (a shared place for messages).

Between month 10 and month 14, MelaPass split its monolith (one big app) into five services on **Azure Container Apps**: `catalogue-api`, `booking-api`, `payments-api`, `tickets-worker` and `notify-worker`. This fixed the month-9 problems. It also brought new problems. The rest of this track helps you solve them.

> 🔗 **Deep dive:** This chapter is the beginner's tour. For the full journey from monolith to microservices, with domain-driven design and event storming, see [Services Ch 2 · Breaking the monolith](#services-breaking-monolith).

## Words you need

| Word | Simple meaning |
|---|---|
| Monolith | One big app that does everything |
| Service | A small app that does one business job |
| Deploy | Put a new version of code live |
| Container | A package with your app and everything it needs to run |
| Boundary | The line that says what a service does and owns |
| HTTP call | One app asks another over the network and gets a reply |
| Queue | A waiting line of messages for workers |
| Topic | A message place where each subscriber gets its own copy |
| Subscription | One subscriber's own copy of the messages in a topic |
| Worker | An app that does background jobs from messages |
| Replica | One running copy of an app |
| Revision | A saved version of a container app |
| Timeout | The longest time you wait before you give up |
| Dead-letter queue | A place for messages that keep failing |

## The MelaPass moment

It is Thursday, 16:40, a week after the drop (a big ticket sale). Neha's fix changes only one letter: the confirmation email says "Diwali on the Commons".

Amit checks the release calendar and is not happy. "Next window is Tuesday. Forty-five-minute build, full regression (testing everything again), and we restart checkout to fix a typo in an email."

Behind them, Suresh's phone buzzes. The nightly payout job has started early, and the event page is slow again. There are twelve people, one app, one release queue and one process. Every bad day affects all of them.

**Month 10. Monday. A few weeks after the Diwali on the Common drop.**

The urgent fix from [Chapter 1](#arch-monolith-layered) is still working. The memory leak (memory that is never freed) is gone. But nobody at MelaPass thinks the problem is solved. The review after the incident found five problems, not one:

- everything fails together;
- background jobs compete with fans;
- deploys are slow;
- there are merge conflicts;
- everything must scale together.

Sunita calls a meeting. She has two messages.

> **Sunita:** "First, the good news. Organisers love us. We have twice as many events booked for next year. Second, the bad news. We can't have another Wednesday like that one. Fans don't come back after a failed drop. What do we do?"

- Mohan wants to release features faster.
- Suresh wants fewer 3 a.m. alerts for things that don't matter.
- Amit wants his team to stop getting in each other's way.
- Pooja, who builds the mobile app, wants the event page to stop timing out on phones.

Arjun draws the month-9 monolith on the whiteboard. Then he draws walls through it.

> **Arjun:** "We're going to split the app into a few services. Not fifty. Five, to start. Each one does one business job, has its own data, and runs in its own containers. If the ticket PDFs leak memory again, the PDFs stop. Checkout keeps going."
>
> **Neha:** "Why five? Why not one service per feature, so everything is tiny?"
>
> **Arjun:** "Because every service we add is one more thing to deploy, monitor, secure and pay for. And every line between two services is a network call that can fail. We want services as small as they **need** to be, not as small as they **can** be."

### The plan: one service at a time

Arjun is very clear on one point: **no big-bang rewrite** (rewriting everything at once). The team will take out one piece at a time. They start with the piece that caused the most pain. The rest of the monolith keeps running.

**In plain English:** you take the app apart in slices. Each slice moves into its own service. The old app keeps serving everything you have not moved yet. So fans never see a "closed for rebuilding" sign.

**The everyday analogy:** you repair a house while you live in it.

- You start with the bathroom that leaks.
- You keep cooking in the old kitchen until the new one works.
- You never break all the walls in one weekend.

But a new bathroom never has to phone the kitchen. A moved service does, over the network. So every slice you move adds a call that can fail.

```text
 Month 10    Month 11    Month 12    Month 13    Month 14
    |           |           |           |           |
    v           v           v           v           v
 tickets-    notify-     payments-   catalogue-  booking-
 worker      worker      api         api         api
 (PDFs)      (email)     (money)     (events)    (seats)

 Riskiest to keep together: first ..... busiest part: last
```

Read the timeline from left to right.

1. **Ticket PDFs** come out first. They caused the outage, and nothing waits for them.
2. **Email** is next, for the same reason.
3. **Payments** is third. It handles card data, so a small, locked-down service helps it most.
4. **Catalogue** (events, venues, seat maps and prices) is fourth.
5. **Booking** is last. It is the centre of the business and touches everything. By month 14 the team has done four extractions and knows how to do it.

Front Door (the single entry point) sends each path to the new service when it goes live. So fans never notice the move. This "replace it piece by piece" method is the **strangler fig** pattern. [Chapter 9](#arch-change-scale-patterns) explains it fully.

By month 14, the old App Service app is much smaller. It still serves the venue admin pages and the weekly reports. These are removed in year two. The gate-scanning API moves into `booking-api` with the orders. One older type of scanner keeps calling the old address until [Chapter 9](#arch-change-scale-patterns) finds it.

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

The left side is month 9: one app and one database, shared by everything. The right side is month 14: five services, each with its own data, joined by HTTP calls and Service Bus messages.

What was left in the monolith's database, mostly orders, became `sqldb-booking`. The seats had already moved in month 12. They moved to an event-sourced ledger (a list of every change) in Cosmos DB ([Chapter 3](#arch-event-driven)).

#### One extraction, week by week

This is how the first slice, ticket PDFs, moved out in month 10 (weeks illustrative):

| Week | What changes | Who draws the PDF? | How you'd undo it |
|---|---|---|---|
| 1 | PDF code is copied into a new container app, `tickets-worker`. It reads a queue that nobody writes to yet. | The monolith | Delete the new app |
| 2 | After saving a paid order, the monolith no longer draws the PDF. It posts a small message ("order 4127 is paid"). This is only for one quiet theatre event, behind a feature flag (an on/off switch). | The worker for that event. The monolith for the rest. | Turn the flag off |
| 3 | PDFs from both paths are compared. The flag is turned on for every event. | The worker | Turn the flag off |
| 4 | PDF code is deleted from the monolith | The worker only | Redeploy last week's monolith |

If the leak comes back, it can only crash `tickets-worker`. The PDFs simply wait in the queue. Every week had a one-step way back. So the next extraction felt normal, not risky.

> **Boundary check:** slicing works when there is a **seam** (a clear point where you can redirect work): a URL path, a message or a scheduled job. It does not work for code that everything calls inside the same process. An example is pricing rules used by both catalogue and booking. That code needs a clean module boundary first ([Chapter 1](#arch-monolith-layered)). During the move, you also run and monitor two systems.

**Edge cases and exceptions:**

- **Both paths run for one order.** If you check the flag in two places, the monolith and the worker can both draw the PDF. Check the flag once, when the message is sent. Make the worker skip any order it has already handled.
- **The data stays behind.** Moving code is the easy half. If the new service still reads the monolith's tables, you moved the work but not the ownership. Plan the data move as a separate step.

## The Simple Concept

Microservices means one product built from several small services. Each service does one business job and can be changed on its own.

> [!IMPORTANT]
> Each service owns its data. No other service reads or changes its database directly.

### The analogy: from one restaurant to a food court

In Chapter 1, MelaPass was one curry house: one building, one kitchen and one store room. When the tandoor (clay oven) caught fire, the whole restaurant closed.

Now think of a **food court** in a shopping centre:

- There are several **stalls**: a dosa stall, a pizza stall, a noodle bar and a dessert counter.
- Each stall has its **own kitchen**, its **own fridge** and its **own staff**. The pizza chef never takes cheese from the dosa stall's fridge.
- Each stall **opens, closes and changes its menu on its own**. The noodle bar can add a new dish on Tuesday without asking anyone.
- If the dosa stall's griddle (hot plate) breaks, that stall puts up a "back soon" sign. **Everyone else keeps serving.**
- Stalls work together through **shared things**: one seating area, one set of signs to each stall, and a board where delivery orders are posted.
- At lunch time, the busy noodle bar can add two more cooks. The dessert counter does **not** need to hire anyone.

That is microservices. Each stall is a service. The whole food court is the product.

"So it's easy," says Neha. "The noodle bar asks, the dosa cook nods, done."

"In a food court, you can see the nod," says Arjun. "Between services, your question can get lost or arrive twice. Or the answer comes after you stopped waiting. And often you can't tell which happened."

Most of this track is about living with that.

### Mapping the analogy to software

| In the food court | In MelaPass | Why it matters |
|---|---|---|
| A stall | A **service**, such as `booking-api` | One business job, run by one team. |
| The stall's own kitchen | The service's own **process and containers** | A crash or leak stays inside one service. |
| The stall's own fridge | The service's own **database**, such as `sqldb-booking` | No other service reads or changes its data directly. |
| The stall's own menu and opening hours | The service's own **deploys and versions** | Release a change to one service without redeploying the others. |
| Asking the next stall a question across the counter | A **synchronous call** (HTTP) | Fast and simple. But you wait, and you're stuck if they don't answer. |
| Pinning an order on the shared board | An **asynchronous message** on **Service Bus** | You post it and continue. The other stall takes it when it is ready. |
| Adding cooks only at the busy stall | **Scaling one service** (more replicas) | Pay for extra capacity only where the load is. |
| The food court signs and entrance | **Azure Front Door** (and, from month 16, API Management) | One front door for fans. It sends each request to the right stall. |
| The food court management office | The **Container Apps environment** `cae-melapass-prod-uks` | Shared building services: power, network and logging. |

"Which row will hurt us most?" asks Amit.

"The fridge," says Arjun. "On Monday, everybody agrees with it. On Friday, somebody needs just one number from another team's database."

### Service boundaries in plain words

The hardest part of microservices is not Azure. It is deciding **where one service ends and the next begins**. A **boundary** is the line around a service: what it does, what data it owns, and what it does not do.

Arjun gives the team five simple rules.

1. **Split by business job, not by technical layer.** "Sell seats" is a good service. "Database service" or "validation service" is not, because every feature would need to call it.
2. **Things that change together stay together.** When an organiser edits an event, prices and seat maps change together. So both belong in `catalogue-api`.
3. **One sentence, no "and".** Describe what the service does. If you need "and", it may be two services. If two services can do nothing useful without each other, they may be one.
4. **One team can own it.** A service should be small enough for one team to fully understand, build, deploy and be on call for. For example, when `tickets-worker` stops, Fulfilment gets the call, not Checkout.
5. **It owns its data.** If a service needs another service's data, it asks through an API or listens for events. It never reads the other service's tables.

Here is how MelaPass's five services pass that test:

| Service | Its job in one sentence | Data it owns | Team |
|---|---|---|---|
| `catalogue-api` | Shows fans what events exist, where, when, and for how much. | Events, venues, seat maps, prices in `sqldb-catalogue` | Discover |
| `booking-api` | Holds and sells seats, and records orders. | Orders and payment references in `sqldb-booking`. Seat holds are `SeatHeld` events in the `seat-events` ledger in Cosmos DB (from month 12). | Checkout |
| `payments-api` | Takes money from fans through the card payment partner, and gives it back for refunds. | Payment records in `sqldb-payments` | Checkout |
| `tickets-worker` | Turns a paid order into tickets with QR codes. | Ticket PDFs in the `tickets` blob (file) container in `stmelapassproduks` | Fulfilment |
| `notify-worker` | Tells fans what happened, by email and push notification. | Message templates and a sent-log in its own blob container | Fulfilment |

The twelve developers became three teams of four: **Discover**, **Checkout** (led by Amit) and **Fulfilment** (where Neha works). Pooja works with all three on the mobile app.

#### Worked example: where do promo codes live?

In month 14, Mohan wants promo (discount) codes: `MONSOON10` takes 10% off for the first 500 fans. Which service owns it? The team applies Arjun's rules to each part.

| Part of the feature | What it changes with | Which rule decides | Owner |
|---|---|---|---|
| Defining a code: discount, dates, limit of 500 | Event prices, edited by the organiser | Rule 2: changes together | `catalogue-api` |
| Counting uses, so use 501 is refused | Every order. Many buyers compete for it, like seats. | Rule 3: one promise, one service | `booking-api` |
| Recording which code an order used | The order | Rule 5: owns its data | `booking-api` |

So the code's **definition** lives in Catalogue, and its **use** lives in Booking. Catalogue publishes "code created" and "code changed" events. Booking keeps the small copy it needs to check a code at checkout.

The team dropped the idea of a separate `promo-api`. It would have added a synchronous call to every checkout.

> **Boundary check:** the five rules are guides, not a proof. You will get one or two wrong. Moving a boundary later means moving data between databases. That takes weeks, not minutes. It is far cheaper to test boundaries first as modules in a monolith.

**Edge cases and exceptions:**

- **The same word, two meanings.** Catalogue's "event" has a description, a seat map and prices. Booking's "event" is an `EventId` plus a few facts copied at the time of purchase. This is correct, not duplication. Each area keeps only what it needs.
- **The "and" that isn't two jobs.** "Holds **and** sells seats" sounds like two services. But both protect one promise: no seat is sold twice. If you split them, that promise needs a network call in the middle. Rule 3 can bend when one invariant (a rule that must always be true) needs both halves.

> **Mini-challenge:** Neha suggests splitting `booking-api` into `holds-api` (the 10-minute seat holds) and `orders-api` (paid orders), "so each is smaller". Using the five rules, would you agree? What would break on drop day?

<details><summary>Answer</summary>

No. Holds and orders change together. They protect one promise: a seat is held, then sold, and never both to two fans.

If you split them, every confirmation needs a network call to check the hold. This happens during the busiest ten minutes of the year. If the call fails, the order is stuck between "paid" and "seat confirmed".

Keep one service, with holds and orders as clean modules **inside** it.

</details>

> **Aha!** Amit's modular monolith (one app with clear modules) work in month 9 made this table easy. Each module already had a clear edge and its own tables. Taking out a module that already "keeps to itself" takes a few weeks. Taking out one that is mixed into everything can take months.
>
> In domain-driven design, each of these is a **bounded context**: an area of the business where words have one clear meaning. ("Ticket" in Fulfilment means a PDF with a QR code. In Catalogue, a "ticket type" means a price band.)

### Words you need before the flow

Ten words appear again and again when an app becomes several services. Each has a simple meaning and a MelaPass example.

| Word | Plain-English meaning | MelaPass example |
|---|---|---|
| **Scale out** | Run more copies of the same app side by side, instead of using one bigger machine (that was **scale up**, in Chapter 1). Also called horizontal scaling. | During a drop, `tickets-worker` goes from 1 copy to 20, and back to 0 afterwards. |
| **Stateless** | A service that keeps nothing in its own memory between requests. So any copy can answer any request. | `booking-api` keeps seat holds in the seat ledger in Cosmos DB, not in memory. So it doesn't matter which copy a fan reaches. |
| **Blast radius** | How much else stops working when one thing fails. Smaller is better. | In month 9, a PDF leak affected all of MelaPass. Now it affects `tickets-worker` only. |
| **Latency** | How long one request takes, from start to finish. Every network hop (step) adds some. | The event page answers in 120 ms. Each extra service call adds a few milliseconds and a new way to fail. |
| **Throughput** | How many requests the system finishes per second or minute. | At 10:00 on drop day, checkout must finish thousands of orders a minute. |
| **Synchronous call** | The caller sends a request and **waits** for the answer, like a phone call. Usually HTTP. | `booking-api` calls `payments-api` and waits for "approved". |
| **Asynchronous message** | The sender puts a message in a queue or topic and **doesn't wait**, like posting a letter. Usually through a broker (a message server) such as Service Bus. | `booking-api` posts `OrderPlaced` and answers the fan at once. |
| **Eventual consistency** | Different parts of the system catch up a little later, not at once. When you pay in a shop, the receipt prints at once. Your banking app may show the payment a few seconds later. In the end, both agree. | The order is saved now. The ticket PDF appears a few seconds later. |
| **Idempotent** | Doing something twice has the same effect as doing it once. If you press a lift button five times, one lift still comes. Services need this because networks sometimes deliver a message twice. | If `tickets-worker` gets the same `OrderPlaced` twice, it still creates one set of tickets. |
| **Managed identity** | An identity that Azure gives your app. The app uses it to sign in to other Azure services, with no password or key in the code or config. | `booking-api` sends to Service Bus and reads `sqldb-booking` with its managed identity. There is no secret to leak or change. |

> **Aha!** Scale out only works if the service is stateless. Suppose `booking-api` kept seat holds in memory. A fan's second request might reach a different copy, and the fan would lose their seats. Keep state (saved data) in a database or cache. Then all copies are the same, like the tills in a supermarket.

> **Watch out!** **Size** does not define a microservice ("under 500 lines"). **Technology** does not define it either ("runs in a container"). **Independence** defines it: its own data, its own deploys and its own failures.
>
> Five services that must be deployed together and share one database are not microservices. They are a **distributed monolith**. It has the costs of both styles and the benefits of neither.

> 🔗 **Deep dive:** [Design Patterns Ch 2 · Bounded contexts and context mapping](#dp-modular-monolith-ddd/h-pattern-bounded-contexts-and-context-mapping) explains how to find boundaries properly. [Services Ch 2 · Sizing services](#services-breaking-monolith/h-sizing-services-as-small-as-needed-not-as-small-as-possible) explains how big each one should be.

## How It Works (The Flow)

Let's follow one purchase through the month-14 design. Watch which calls wait for an answer and which only send a message. A fan wants two tickets for the **Riverside T20** semi-final. (The final comes later, in [Chapter 7](#arch-resilience), and it is not a calm day.)

### The request, step by step

1. **The fan opens the event page.** The app sends `GET /events/381` to Azure Front Door. Front Door sends `/events/*` to `catalogue-api`. `catalogue-api` reads the event, seat map and prices from its own database, `sqldb-catalogue`, and answers.
2. **The fan taps "Buy 2 tickets".** The app sends `POST /orders` to Front Door, which sends `/orders/*` to `booking-api`.
   - `booking-api` checks the rules (six tickets per fan, seats still free).
   - It **holds** the two seats for 10 minutes. It does this by adding `SeatHeld` events to the seat ledger, the Cosmos DB container `seat-events` ([Chapter 3](#arch-event-driven)).
   - A hold is like putting your coat on a cinema seat. It is yours for now, but not paid for.
3. **`booking-api` calls `payments-api` synchronously.** It sends an HTTP request inside the Container Apps environment and **waits**. It includes an **idempotency key** (the order ID). So if the call is tried again, the fan is never charged twice.
4. **`payments-api` talks to the card payment partner.** It takes the payment, records it in `sqldb-payments`, and answers "approved".
5. **`booking-api` confirms the order and publishes an event.** It marks the seats as sold and saves the order. It publishes an `OrderPlaced` message to the Service Bus topic `orders`. Then it answers the fan with `201 Created`. The fan's screen says "You're going!" **The fan does not wait for the PDF or the email.**
6. **`tickets-worker` makes the tickets, later.** It gets `OrderPlaced` from the `tickets` subscription. It creates the tickets with their QR codes and publishes `TicketIssued`. (Since month 13, an Azure Function draws the PDFs and saves them to Blob Storage. See [Chapter 4](#arch-serverless).)
7. **`notify-worker` tells the fan.** It gets `OrderPlaced` from the `email` subscription and sends the confirmation email, with a link to the tickets.

Steps 1 to 5 happen while the fan waits, usually in well under a second. Steps 6 and 7 happen a few seconds later, in the background. This is **eventual consistency**: for a few seconds, the order exists but the PDF does not.

**The everyday analogy:** you buy a suit that needs to be altered. You pay and leave with a receipt today. The tailor does the work in the back room and sends you a text when it is ready. The till never waits for the tailor.

But a tailor remembers your face. A worker remembers nothing, so the message must wait in the broker until the work is done.

Here is a rough time budget for a calm afternoon (illustrative):

- The fan waits about 365 ms in total.
- About 300 ms of that is one hop: the card payment partner.
- Everything MelaPass owns adds up to about 65 ms.

"Then let's buy a faster database!" says Neha.

"All our own parts together take 65 ms," says Amit. "The card partner alone takes 300. A faster database would hardly help."

A second partner call on this path would double the wait. And the first timeout belongs on the payment call.

> **Boundary check:** to the fan, steps 1 to 5 look like one action. In fact they are five separate writes and calls, with no transaction (all succeed or all fail) around them. A crash between any two leaves the system half-done. Nothing in this design cleans it up yet. Chapter 8's saga and outbox exist for exactly this gap.

**Edge cases and exceptions:**

- **The fan taps "Buy" twice.** Two `POST /orders` requests arrive 200 ms apart and could hold four seats. The app creates one request ID for each tap of the button. `booking-api` treats a second request with the same ID as the first one.
- **The payment call times out.** `booking-api` does not know if the fan was charged. It must not release the seats. It must not charge again with a new key. It asks again **with the same order ID**, and `payments-api` returns the first result ([Fintech · Capture with an idempotency key and an unknown outcome](#fin-payments/h-2-capture-with-an-idempotency-key-and-an-unknown-outcome)).
- **The hold ends during payment.** On a bad day the partner may take 11 minutes. The 10-minute hold has ended, and the seats may be sold again. When `booking-api` confirms, it must check that the hold is still valid. If not, it must refund.

> **Mini-challenge:** during a drop, `booking-api` gets "approved" from `payments-api`. Then its copy is shut down by a scale-in (removing copies) before step 5 runs. What does the fan see? Where is their money? What happens to their seats ten minutes later?

<details><summary>Answer</summary>

The fan sees an error, or a loading spinner that never stops. Their money **has** been taken. But no order is confirmed and no `OrderPlaced` is published.

Ten minutes later, the hold ends and the seats can be sold again. So the fan paid but has no seats. This is the worst result in ticketing.

A retry with the same order ID gets the first "approved" again (no second charge), and can then confirm. Without a retry, only a reconciliation job (one that compares records) will find it. It looks for approved payments with no order. Chapter 8's saga replaces that safety net.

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

Follow the numbers:

- The fan's app reads the event page from `catalogue-api` (1).
- It places the order with `booking-api` (2). These are the only two services the fan ever talks to.
- `booking-api` makes one synchronous call to `payments-api` (3).
- `payments-api` talks to the card payment partner (4).
- After the money is taken, `booking-api` publishes `OrderPlaced` (5) to the `orders` topic and answers the fan at once.
- Service Bus gives each subscriber its own copy. `tickets-worker` gets one through the `tickets` subscription (6).
- `notify-worker` gets one through the `email` subscription (7).

Notice that every service has its **own** database or storage. No line goes from one service into another service's data.

> **Aha!** Look at what is **not** in the fan's wait: drawing the PDF and sending email. In month 9, those ran inside the checkout request and shared its memory. Now they run in separate services, after the fan already has an answer. This one change makes the **blast radius** of a PDF bug much smaller. It was "all of MelaPass". Now it is "tickets arrive a bit late".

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

In the top half, `booking-api` asks a question and waits until `payments-api` answers.

- If `payments-api` is slow, `booking-api` is slow.
- If `payments-api` is down, `booking-api` can't finish.

In the bottom half, `booking-api` puts a message in the `orders` topic and continues. If `tickets-worker` is down for two minutes, the message waits in its subscription until the worker is back.

| Question | Use a synchronous call (HTTP) | Use an asynchronous message (Service Bus) |
|---|---|---|
| Does the caller need the answer **right now** to continue? | Yes: booking can't confirm seats without "payment approved" | No: the fan doesn't need the PDF before seeing "You're going!" |
| What if the other service is down? | The caller fails, or must use a backup plan | The message waits safely and is handled later |
| Latency for the user | Adds the other service's time to every request | Adds almost nothing. Work happens in the background. |
| How many receivers? | One | One (queue) or many (topic) |
| Complexity | Low: it's just HTTP | Higher: a broker, retries, duplicate messages, dead-letter queues |
| MelaPass examples | Fan to `catalogue-api`. `booking-api` to `payments-api`. | `OrderPlaced` to `tickets-worker` and `notify-worker` |

**Arjun's rule:** use a synchronous call only when the caller really cannot continue without the answer. Use a message for everything that can happen "a bit later".

Also, never build a **long chain** of synchronous calls (A calls B calls C calls D). The whole chain is only as fast as the slowest service. And it is only as available (up and working) as the weakest one.

In fact, it is worse than "as available as the weakest one". In a synchronous chain, you **multiply** the availabilities. Suppose each service is up 99.9% of the time (illustrative):

| Synchronous chain | Availability of the whole | Downtime a year, roughly |
|---|---|---|
| `booking-api` alone | 99.9% | 9 hours |
| `booking-api` → `payments-api` | 99.8% | 17.5 hours |
| Four services in a row | about 99.6% | 35 hours |
| Same four, but two of them reached by a message | about 99.8% for the fan's request | 17.5 hours, plus some late emails |

Each synchronous hop takes some uptime away from the fan. Each hop you turn into a message turns its outages into **delay** instead. ([Services · The availability maths of a call chain](#services-messaging/h-the-availability-maths-of-a-call-chain) shows the full working.)

> **Boundary check:** async does not remove work. It moves failure to later, where you can't see it. So you need alerts for a growing backlog (waiting messages), dead-letter handling, and a way to tell the fan when a promise was not kept. Also, async is no use when someone is waiting for a decision. You can't send "is my card approved?" as a letter.

**Edge cases and exceptions:**

- **Fire-and-forget in memory is not async.** `Task.Run(() => SendEmail())` inside `booking-api` does not wait. But the work is lost when the copy restarts. Asynchronous means a durable broker (one that saves to disk) holds the work.
- **Order is not guaranteed by default.** Two worker copies can process `OrderPlaced` and a quick `OrderCancelled` in the wrong order. When order matters, use Service Bus **sessions** keyed by order ID. Or have consumers (message readers) check a version number.

> **Mini-challenge:** Pooja wants the "You're going!" screen to show the ticket QR code at once, so fans can screenshot it. Amit suggests that `booking-api` calls `tickets-worker` synchronously before answering. What does that do to checkout on drop day? What would you build instead?

<details><summary>Answer</summary>

It puts PDF and QR creation back inside the fan's wait. That is the part that caused the month-9 outage. Checkout time becomes payment time plus ticket time. And if `tickets-worker` is unhealthy, checkout now fails too.

Instead, keep the message. Show "You're going! Tickets in a few seconds". Update the screen when `TicketIssued` arrives. Use a push notification, or check the order's status every few moments for a short time.

</details>

> **Interview tip:** You may be asked "how should services communicate?" Don't say "always async" or "always REST". Say "it depends on whether the caller needs the answer to continue". Then give one example of each. That is the answer interviewers want.

> 🔗 **Deep dive:** [Chapter 3](#arch-event-driven) covers events, topics and subscriptions properly. For more on phone calls and letters, see [Services Ch 6 · Two ways to talk: the phone call and the letter](#services-messaging/h-two-ways-to-talk-the-phone-call-and-the-letter).

### Data per service: every stall keeps its own fridge

One rule makes microservices independent. It is also the rule teams break most often: **each service owns its data, and nobody else touches it**.

**In plain English:** a service's database is private, like its code. Other services may ask the owner, or get news from it. They never go in and read or change the rows themselves.

**The everyday analogy:** the pizza chef wants to know if the dosa stall has paneer left. He asks the dosa cook. He does not open their fridge. The cook may have promised that paneer to an order already, and only the cook knows.

With a real fridge, you can see someone open the door. You can't see that with a database. So in software, the "door" is permissions. Each service's identity can reach its own database and nothing else.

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

Each service has a line to its own database and nowhere else. `booking-api` may want to know if an order was refunded. It cannot run a SQL query on `sqldb-payments`. It must call `payments-api`, or keep its own copy, updated from `RefundCompleted` events.

Why so strict? A shared database is a hidden **coupling** (a tie that makes two things depend on each other).

- If `booking-api` reads `payments-api`'s tables, the Payments team can't rename a column without breaking Checkout.
- Both services would have to be deployed together.
- Then you are back to a monolith, but now with network calls. That is the **distributed monolith** from above.

What it costs you:

| You lose | What MelaPass does instead |
|---|---|
| One transaction across everything | Each service has its own transaction. Steps across services are joined with events, and later with a **saga** (a chain of steps with undo actions, [Chapter 8](#arch-data-workflow-patterns)). |
| Easy joins across all data | Services keep small copies of the data they need, updated from events. Reports read from an analytics copy, not live databases. |
| One backup and one schema (table design) to manage | Infrastructure as code (setup written as files) creates every database the same way, with the same backup and security settings. |

> **Watch out!** "Each service owns its data" does not mean "each service needs its own server". MelaPass's three Azure SQL databases share one logical server, `sql-melapass-prod-uks`, which is cheaper. What matters is that each service has its **own database and its own identity**. No service has permission to read another service's database.

#### Worked example: a refund reaches "My orders"

A fan cancels two Holi Colour Run tickets. This is how the news travels, and nobody touches another service's tables:

1. `booking-api` checks the event's refund rules and calls `payments-api`: "refund order 6031".
2. `payments-api` refunds through the card payment partner and records it in `sqldb-payments`. This is the **source of truth** (the official record) for money.
3. `payments-api` publishes `RefundCompleted` for order 6031.
4. `booking-api` receives it. It marks order 6031 `Refunded` in **its own** `sqldb-booking`, and releases the seats.
5. "My orders" reads from `booking-api` and shows "Refunded".

For about a second, between steps 2 and 4, the two databases disagree. Both are correct about what they know. That second is the price of never tying their table designs together.

> **Boundary check:** one database per service lets you change services independently. It does not give you free data.
>
> - Every local copy is a little old.
> - It must cope with missed, late and repeated events.
> - Questions across services ("revenue per event, after refunds") need a copy built for that purpose.
> - On a shared server, one busy database can still slow the others.

**Edge cases and exceptions:**

- **No foreign keys across services.** A foreign key is a database rule that a linked row must exist. `sqldb-booking` stores an `EventId`, but it can't force that event to exist in `sqldb-catalogue`. If an organiser deletes an event, orders point at nothing. Catalogue should cancel, not delete. It should publish `EventCancelled` so Booking can act.
- **Copy the price, don't look it up.** An order must store the price the fan **paid**, copied at the time of purchase. If you look it up from `catalogue-api` later, you get today's price.
- **A missed event never fixes itself.** A `RefundCompleted` may be dead-lettered and forgotten. Then the order says "paid" for ever. A nightly check that compares both sides will catch it.

> **Mini-challenge:** an organiser wants a live box on their web page: "tickets sold, gross revenue and refunds for my event, right now". The data is in three databases. Amit suggests that the portal reads `sqldb-booking` and `sqldb-payments` directly and joins the results in its own code, "since they're on the same server anyway". What is wrong with that? What would you build?

<details><summary>Answer</summary>

It brings back the shared-database coupling. The Checkout and Payments teams could no longer change their tables without breaking the portal. And the portal's queries hit two live production databases, competing with checkout during a drop.

Instead, build a small read model (a copy made only for reading) for the portal. This is CQRS, [Chapter 5](#arch-cqrs). Feed it with `OrderPlaced` and `RefundCompleted`, and keep exactly the counts the box needs. It is a few seconds behind. An organiser watching sales won't notice.

</details>

> 🔗 **Deep dive:** [Services Ch 3 · The shared-database trap](#services-data/h-the-shared-database-trap) explains the trap in detail. [Services Ch 3 · Querying across services: three patterns](#services-data/h-querying-across-services-three-patterns) shows how to answer questions that need several services.

### Independent deploys: change one stall's menu

The main reason MelaPass split up was to change things faster. In month 9, a one-line fix waited five days for a full redeploy. Now each service has its own pipeline (automated build and release steps), its own container image and its own release.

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

A developer changes only `booking-api`.

1. Its pipeline builds and tests just that service, in about six minutes instead of 45.
2. It pushes a new container image to the registry (the image store).
3. Azure Container Apps creates a new **revision**: a fixed copy of one version of a container app. It never changes.
4. The team sends 10% of traffic to the new revision.
5. They watch errors and response times in Application Insights, and then move to 100%.

If something looks wrong, they send all traffic back to revision 41 in seconds. No other service is rebuilt, redeployed or even touched.

> **In plain English:** Each service releases on its own schedule. A change to one service can't break the deploy of another. To roll back, you send traffic to the earlier version.

The catch: services now call each other through **contracts** (the shape of an API or a message). A deploy can't break another service's deploy. But it **can** break another service's **calls** if the contract changes. For example, a new field in `OrderPlaced` hurts nobody. A renamed one can stop `tickets-worker`.

So the team follows one rule. Add fields freely. Never remove or rename a field in the same release. Old and new versions must be able to run side by side.

**The everyday analogy:** a contract is like a train timetable. The company can add an 08:40 train at any time. It can't quietly cancel the 08:15 that people plan around. It must announce it, run both, and then remove the old one.

But code that calls you doesn't read notices. So you need telemetry (usage data from the app) or contract tests to know who still uses the old field.

#### Worked example: renaming a field without breaking anyone

Checkout wants to rename `total` in `OrderPlaced` to `totalPence`. A refund bug happened because someone read pounds as pence. It takes three releases, about a week apart (illustrative):

| Release | `booking-api` publishes | Consumers read | Safe because |
|---|---|---|---|
| 1. Expand | Both `total` and `totalPence` | `total`, as before | Nothing is removed. Old readers are not affected. |
| 2. Migrate | Both | `tickets-worker` and `notify-worker` change to `totalPence`, one at a time | Each consumer deploys alone, and either field works |
| 3. Contract | `totalPence` only | `totalPence` | Every consumer has moved, **and** no old-format message is still waiting in any subscription or dead-letter queue |

Teams often forget that last condition. A dead-lettered message from release 1 can be sent again weeks later. Database columns need the same expand-and-contract steps. See [Database migrations · Expand and contract: the four phases](#db-schema-migrations/h-expand-and-contract-the-four-phases).

> **Boundary check:** independent **deploys** are not independent **features**. A feature that uses both `catalogue-api` and `booking-api` still needs teamwork. Usually both release it hidden behind one feature flag. Also, splitting traffic by percentage only works for HTTP requests coming in. Workers that take messages from a queue don't get "10% of traffic".

**Edge cases and exceptions:**

- **Two revisions, one database.** During a 90/10 split, revisions 41 and 42 share `sqldb-booking`. A change to the table design must work for both. So it follows the same expand-and-contract steps as the message.
- **Workers with two active revisions compete.** Both revisions of `tickets-worker` take messages from the same subscription. So the new one gets a share that depends on the number of copies, not on a percentage you set.

> **Mini-challenge:** the Checkout team sees that `booking-api` no longer uses `EventId` in `OrderPlaced`, so they remove it. Their tests pass. The canary (a small test release) looks fine, so they go to 100%. Twenty minutes later, Neha's dead-letter alert fires. What happened, and which rule was broken?

<details><summary>Answer</summary>

`tickets-worker` uses `EventId` to print the event name and venue on each PDF. Now every new `OrderPlaced` fails in the worker. It is tried again until it reaches the subscription's maximum delivery count. Then it goes to the dead-letter queue.

The canary looked fine because the break was further along, in another service. The broken rule: remove a field only after every consumer has stopped reading it. A consumer-driven contract test (the reader's needs, tested in the pipeline) would have caught it.

</details>

### What goes wrong (two failure cases)

**Failure 1: a worker is down. Nothing bad happens.** Suppose `tickets-worker` is restarting during a deploy, or has crashed. Fans keep buying tickets, because checkout does not depend on it. `OrderPlaced` messages wait safely in the `tickets` subscription. When the worker comes back, it works through the backlog.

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

Suresh reads it twice. "The worker is down for two minutes, and my phone stays quiet?"

"The message waits in the broker and arrives when the worker returns," says Arjun. "And the fan already has an answer. Checkout doesn't even know that the worker was away."

In month 9, a PDF problem took checkout down with it.

**Failure 2: a synchronous dependency is slow. Things get bad fast.** Now suppose the card payment partner slows down. `payments-api` takes 20 seconds to answer instead of 300 milliseconds.

- Every `booking-api` request now waits 20 seconds too.
- Each waiting request holds a connection and some memory.
- At a drop's **throughput**, thousands of requests pile up in a minute.
- `booking-api` runs out of room, even though nothing inside it is broken.

"Then we start more copies of `booking-api`," says Neha.

"Then more copies wait," says Arjun. "The slow part isn't inside our service."

The slowness spreads backwards along the synchronous call. This is exactly what happens to MelaPass in month 18. The fixes are the subject of [Chapter 7](#arch-resilience): timeouts, retries, circuit breakers (stop calling a failing service) and bulkheads (separate limits so one problem can't use everything).

The short version: **every synchronous call needs a timeout**, set from day one.

#### The arithmetic of a pile-up

Little's Law says: requests in progress = arrival rate × time each one takes (illustrative numbers):

| | Arrivals | Time per request | Requests in progress inside `booking-api` |
|---|---|---|---|
| Normal drop | 50 orders a second | 0.4 s | 20 |
| Partner slow, no timeout | 50 orders a second | 20 s | 1,000, and rising as fans retry |
| Partner slow, 3-second timeout | 50 orders a second | at most 3 s | at most 150, then a clear error |

Only the waiting time changed. For example, 50 fans a second press "Buy" in the first row and in the second. But in the second, 1,000 of them stand in line at once. Waiting is what fills the memory and the connection pool (the set of reusable connections). ([Services · Little's Law](#services-scale/h-little-s-law-the-most-useful-equation-you-ll-ever-learn) has more examples.)

> **Boundary check:** an asynchronous link protects the caller, not the work. If `tickets-worker` is down for six hours, checkout is fine. But six hours of fans have no PDFs. You pay that debt later. Async keeps failures apart. It does not remove them.

**Edge cases and exceptions:**

- **The poison message.** This is a broken message that always fails. Say one `OrderPlaced` has bad data. Service Bus tries it again up to the subscription's maximum delivery count. Then it moves it to the **dead-letter queue**. Set an alert on that queue, or nobody will look.
- **"Up" is not "working".** A worker's emails may be rejected without any error. It has an empty backlog, but many complaints arrive. Monitor results, not only the backlog.

> **Mini-challenge:** during a drop, which hurts `booking-api` more: `payments-api` being completely **down** (connections refused at once), or `payments-api` being **slow** (answers in 20 seconds)? Why?

<details><summary>Answer</summary>

Slow hurts more. A refused connection fails in milliseconds, and the request is free at once. A slow answer holds every request open for 20 seconds.

Requests pile up until `booking-api` runs out of memory or connections. Then it fails **every** request, even ones that never needed payments. A timeout turns a slow failure into a fast failure.

</details>

> **Try this yourself:** Draw your own app's services (or modules) as boxes. Draw every call between them as an arrow: solid for synchronous, dashed for asynchronous. Count the longest chain of solid arrows. If it is more than two, ask which of those calls could become a message.

## The Microsoft / Azure Stack

MelaPass runs its services on **Azure Container Apps**, so the team doesn't have to manage a cluster (group of servers).

### Mapping each part to Azure

| Component in the flow | Azure service (MelaPass name) | Why this one | Alternative |
|---|---|---|---|
| Where the services run | **Azure Container Apps** environment `cae-melapass-prod-uks`, with five container apps | Runs containers without you managing a cluster (group of servers). Has built-in HTTPS ingress (incoming traffic), finding apps by name, revisions, traffic splitting and scaling on events, including down to zero for workers. | **Azure Kubernetes Service (AKS)** for full Kubernetes control (see below). App Service for containers if you only have one or two web apps. |
| Container images | **Azure Container Registry** (`crmelapassproduks`) | A private image store in the same region. Container apps pull images with their managed identity, so there is no registry password. | Any private registry. ACR keeps it inside Azure and Microsoft Entra. |
| The front door for fans | **Azure Front Door** `afd-melapass` | One public entry point with TLS (encryption) and WAF (web firewall). Sends `/events/*` to `catalogue-api`, `/orders/*` to `booking-api`, and the rest to the old App Service during the move. | From month 16, **API Management** joins it as the gateway ([Chapter 6](#arch-gateway-bff)). |
| Each service's relational (table) data | **Azure SQL Database**: `sqldb-catalogue`, `sqldb-booking`, `sqldb-payments` on server `sql-melapass-prod-uks` | The team already knows SQL and EF Core 10. One database per service keeps ownership clear. | Azure Database for PostgreSQL flexible server. **Azure Cosmos DB** where a service needs a document model (the seat ledger moves there in [Chapter 3](#arch-event-driven)). |
| Async messages between services | **Azure Service Bus** namespace `sb-melapass-prod-uks`, topic `orders`, subscriptions `tickets` and `email` (plus `loyalty` and `analytics`, added in month 12 in [Chapter 3](#arch-event-driven)) | Reliable business messages with retries, dead-letter queues and many subscribers per topic. | Azure Event Grid for light notifications. Storage queues for very simple cases. |
| Ticket PDFs and templates | **Azure Blob Storage** in `stmelapassproduks` | Cheap, safe file storage, one container per owning service. | None needed. |
| Secrets for the card payment partner | **Azure Key Vault** `kv-melapass-prod-uks` | Only `payments-api`'s identity may read the payment secrets. | Container Apps secrets that point to Key Vault. |
| How services prove who they are | **Managed identity**, one per container app | No passwords in code or config. Each service gets only the permissions it needs. | Connection strings with keys (avoid). |
| Seeing across services | **Application Insights** `appi-melapass-prod-uks` and **Log Analytics** `log-melapass-prod-uks` | One trace (the path of one request) per fan request, across every service, with OpenTelemetry. | Any OpenTelemetry backend. |

Sunita reads the list slowly. "How much of this is new?"

"A registry, a broker, three databases, five identities, and tracing across services," says Arjun. "That's the honest cost. We swap one big, simple thing for many small things, plus the connections between them."

> **Why Service Bus for `OrderPlaced`, and not Event Grid?** Each order must become a ticket, even when `tickets-worker` is down for an hour. Service Bus keeps the message until the worker takes it, at the worker's own speed. Event Grid pushes at its own speed and gives up after 24 hours. **I'd change when** the news is small and a lost one doesn't matter. "A new event picture is there" is such a case. [Duel in detail](#why-messaging/h-service-bus-or-event-grid)

### The reference architecture

Pooja looks for a shortcut. "Can't the mobile app call `payments-api` directly?"

"Try to find a line from Front Door to it," says Amit.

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

- Fans reach MelaPass through Front Door. It sends event pages to `catalogue-api` and orders to `booking-api`.
- `payments-api` has **internal** ingress only. Nothing on the internet can call it. Only other apps in the environment can.
- The two workers have no ingress at all. They only take messages from Service Bus.
- Each service talks to its own data store.
- Every container app pulls its image from the registry with its managed identity.

Key Vault and Application Insights are not shown, to keep the picture easy to read. But every service uses them.

### Build it: two services and a worker on Container Apps

These are the kind of Azure CLI commands the team runs from its pipeline. **Shape only — check the current docs** for exact flag names, especially the scale-rule flags.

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

Step 4 is the one Suresh loves. The scale rule watches the `tickets` subscription. (Container Apps uses KEDA, an event-based scaling tool, inside for this.)

- With no messages, the worker scales to zero and costs nothing.
- When a drop starts and messages pile up, it adds about one copy per 50 waiting messages, up to 30.

After the build, the team gives each app's managed identity its roles. For example, `booking-api` gets "Azure Service Bus Data Sender" on the namespace. The two workers get "Azure Service Bus Data Receiver".

> **Boundary check:** scale to zero is not free. The scaler checks the backlog from time to time, so it does not react at once. A new copy must also start before it can work. So the reaction takes seconds to tens of seconds. That is fine for PDFs. It is never fine for `booking-api`.

**Edge cases and exceptions:**

- **The scaler needs its own permission.** The scale rule reads the message count separately from your code. So it needs its own credentials (check the current docs for managed identity support). If it can't read the count, it silently never scales.
- **`messageCount` is per copy, not a trigger.** "50" means "aim for about 50 waiting messages per copy". If one PDF takes 2 seconds, 50 messages is 100 seconds of work per copy. Set the number based on how long fans will accept waiting.

> **Mini-challenge:** to save money, Mohan asks why `booking-api` can't scale to zero at night like the workers. Suresh says no. Give two reasons.

<details><summary>Answer</summary>

First, cold start (the time to start a new copy). The first fan after a quiet time waits for a copy to start, and this is on the path of every purchase.

Second, resilience (ability to survive problems). With one copy or none, any restart or platform update stops checkout until a new copy is ready. With two running copies, one can be replaced while the other serves.

</details>

### Build it: the code inside booking-api

This is the shape of `booking-api`'s purchase endpoint on .NET 10. Look for the one line that waits for `payments-api`, and the one that only posts a message.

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

Notice three things:

- `http://payments-api` works because apps in the same Container Apps environment can reach each other by name.
- `AddStandardResilienceHandler()` from `Microsoft.Extensions.Http.Resilience` adds sensible timeouts and retries to that call (shape only — check the current docs for its defaults).
- Setting `MessageId` to the order ID helps Service Bus and the workers find duplicates. This is the first step towards **idempotent** consumers.

> **Watch out!** Steps 3 and 4 are two separate writes: one to `sqldb-booking` and one to Service Bus. If the app crashes between them, the order is saved but no `OrderPlaced` is ever sent. So no tickets are created. This is called the **dual-write problem**. MelaPass lives with it in month 14. It fixes it properly with the **transactional outbox** (save the message in the same transaction, send it later) in [Chapter 8](#arch-data-workflow-patterns).

> **Boundary check:** this endpoint is right when everything works, and for retries with the same order ID. It is not atomic (all or nothing). And it depends completely on `payments-api` respecting the idempotency key.

**Edge cases and exceptions:**

- **The resilience handler may retry a `POST`.** By default, the standard handler's retry can apply to any HTTP method, including the charge. (Check the current docs for its defaults. There is an option to switch retries off for unsafe methods.) Here it is safe **only** because the order ID goes as an idempotency key. For any `POST` without one, turn retries off for that client.
- **A declined card leaves seats held.** After a `402` error, the seats stay blocked for up to 10 minutes of a drop. Release the hold at once.
- **A new sender per request.** `ServiceBusSender` should be created once and reused. One per order works, but adds set-up cost at the busiest moment. Register one at start-up instead.

### Container Apps now, AKS later (maybe)

In month 10, Amit asks the question every team asks.

> **Amit:** "Shouldn't we just use Kubernetes? Everyone else does."
>
> **Arjun:** "Container Apps runs on Kubernetes. We just don't have to run the Kubernetes. Think of renting a serviced apartment or buying the whole building. In the apartment, someone else fixes the boiler. In the building, you can break down walls, but you also fix the boiler at 3 a.m. We have five services and no platform team. We rent."

**Azure Kubernetes Service (AKS)** is Microsoft's managed Kubernetes. Azure runs the control plane (the part that manages the cluster). You get the full Kubernetes API. You run your own node pools (groups of servers), ingress, upgrades and add-ons.

It is the right home for many large platforms. It is just more than MelaPass needs in year one.

| | Azure Container Apps | Azure Kubernetes Service |
|---|---|---|
| **What you manage** | Your containers, scale rules and settings | Your containers, plus node pools, upgrades, ingress, add-ons and cluster security |
| **Kubernetes API access** | No (it's hidden) | Full |
| **Scale to zero** | Built in, per app | Possible with add-ons such as KEDA. But nodes (servers) still cost money unless you scale them too. |
| **Skills needed** | Containers and Azure basics | Containers plus strong Kubernetes knowledge |
| **Best for** | A few to a few dozen services, small teams, no platform team | Many services and teams, custom operators, detailed network control, a platform team |
| **Cost at low volume** | Cheap. Workers can cost nothing when idle. | You pay for unused capacity in the node pools |

MelaPass writes down the signs that would make AKS worth it **later**:

- The platform grows to dozens of services and several teams, and there is a **platform team** to run a cluster.
- The team needs something Container Apps does not have. Examples: custom Kubernetes operators, a certain service mesh (a layer that manages service-to-service traffic) setup, or tuning at server level.
- Compliance (legal rules) or network rules need controls that only a full cluster gives.

Even then, options like **AKS Automatic**, generally available since September 2025, remove much of the cluster management work from the team. MelaPass's services are normal containers. So moving them later means changing where they run, not rewriting them.

> **Boundary check:** Container Apps hides the Kubernetes API. So anything that needs it is not available: custom resources and operators, agents on each server, or your own admission rules. You accept these limits so you don't have to run a cluster.
>
> If you hit one in year one, that is a real sign. If you only might hit one in year three, it is not.
>
> Also note the detail behind "not rewriting". The images move unchanged. But scale rules, ingress settings and traffic splits are Container Apps settings. You must rewrite them as Kubernetes manifests (config files). Plan for days, not minutes.

> 🔗 **Deep dive:** [Kubernetes Ch 11 · AKS vs Azure Container Apps](#k8s-aks-vs-aca) compares the two on twelve points. [Azure Services Field Guide · Azure Container Apps](#azs-compute/h-azure-container-apps) covers production settings.

## Real-World Use Case

Walls on a whiteboard are easy to draw. Now 15,000 fans test them.

### The Monsoon Beats second leg, five months later

**The problem.** In month 14, the **Monsoon Beats** tour announces a second part: six more cities, all on sale at 10:00 on a Saturday. Mohan expects about 15,000 fans in the first ten minutes. Everyone remembers the month-9 Diwali on the Common drop. Sunita asks the only question she cares about.

> **Sunita:** "If the ticket PDFs break again, do fans still get to buy tickets?"

**The choice.** All five services are now live on Container Apps. So the team can prepare for the drop one service at a time:

| Service | Plan for the drop | Why |
|---|---|---|
| `catalogue-api` | Minimum 4 replicas from 09:45 | The event page is read a lot. Running copies avoid start-up delays. |
| `booking-api` | Minimum 6 replicas, maximum 20 | This is the most important path. Never scale it from cold. |
| `payments-api` | Minimum 3 replicas, 5-second timeout from `booking-api` | Protect checkout if the card payment partner slows down |
| `tickets-worker` | Scale 0 to 30 on the `tickets` backlog | Load comes in bursts. It can be a few minutes late without hurting anyone. |
| `notify-worker` | Scale 0 to 10 on the `email` backlog | Same: a late email is fine, a failed checkout is not |

**The outcome.** The drop opens at 10:00 (all numbers illustrative):

- Checkout's p95 latency (the time within which 95% of requests finish) stays under 800 milliseconds for the whole drop.
- The `tickets` subscription reaches its highest point, about 9,000 waiting messages, at 10:06. `tickets-worker` scales to 30 copies and clears the backlog by 10:13. Fans get their PDFs within about seven minutes at worst, and nobody notices.
- At 10:20, a bug in a new email template makes `notify-worker` fail on every message. The messages wait safely in the `email` subscription. Neha redeploys the earlier image. The worker catches up in three minutes, and **checkout is never affected**. In month 9, the same bug would have needed a full monolith redeploy during a drop.
- Across the month, the five services release about 30 deploys a week in total. In month 9 it was roughly one a week.

Later, Amit says it in one line at the review.

> **Amit:** "The email stall's oven broke. The rest of the food court kept serving."

There is also a cost, and Arjun makes sure Sunita hears it:

- The Azure bill went up.
- The team spent much of five months on the move, not on features.
- Debugging now means following one request across several services.
- Suresh had to learn distributed tracing (following a request across services).
- The first two months had more small incidents, not fewer.

For MelaPass, with three teams and sudden traffic peaks, it was worth it. For a team of four, it would not have been.

> **Mini-challenge:** at 10:20, the email bug stayed in one place because `tickets-worker` and `notify-worker` each had **their own subscription** on the `orders` topic. Now suppose someone had set both workers to read from **one shared queue**. What would fans have seen that morning, even before the email bug?

<details><summary>Answer</summary>

On one queue, the two workers are **competing consumers**: each message goes to whichever worker takes it first. About half the orders would get tickets but no email. The other half would get an email but no tickets. This is because only one worker handled each `OrderPlaced`.

A topic gives each subscription **its own copy**. A queue is one job shared by many workers. A topic is one fact told to many services.

</details>

### The same pattern elsewhere

Most large food-delivery and ride-booking apps are built this way. They have separate services for search, ordering, pricing, payments, sending drivers and notifications. Each is owned by its own team and scaled for its own load.

Most of them started as one app. They split only when their teams and traffic became too big for it.

## Trade-offs (Pros & Cons)

Smaller services give you freedom, but the whole system gets harder to run.

"Release many times a day?" says Mohan. "I like this table."

"You're reading the left column," says Suresh. "The right one rings at my house."

> [!CAUTION]
> Don't rewrite everything at once. Take out one service at a time, starting with the piece that causes the most pain.

| Area | Pros | Cons |
|---|---|---|
| **Cost** | Scale only the busy parts. Workers can scale to zero when idle. | More things to pay for: registry, broker, several databases, more telemetry. Cheap at low volume only if you design for scale to zero. |
| **Complexity** | Each service is small and easy to understand on its own. | The **system** is far more complex: networks, contracts, versions, data spread out and many deployments. |
| **Latency** | Slow work moves out of the user's request and into the background. | Every synchronous hop adds network delay and a new way to fail. Long call chains become slow and easy to break. |
| **Data consistency** | Each service's data is small, focused and owned by one team. | No transaction across services. You must design for eventual consistency, duplicates and compensating (undo) steps. |
| **Team skills** | Teams own services fully and work independently. | Teams need distributed-systems skills: messaging, idempotency, tracing, resilience. |
| **Operations** | Small **blast radius**: one service can fail without stopping the rest. Each can be rolled back alone. | Many things to monitor, secure, patch and trace. On-call staff need good dashboards and distributed tracing from day one. |
| **Scaling** | Scale each service for its own load, from zero to many copies. | The shared parts (databases, the broker, the card payment partner) can still become the limit. |
| **Deploys** | Release one service many times a day without a company-wide release. | Contract changes need care: old and new versions must work side by side. |

**Use it when:**

- Several teams need to release independently and keep blocking each other in one codebase. For example, a typo in an email waits for the next checkout release.
- Parts of the system have very different load patterns (MelaPass's PDF peaks and its steady catalogue).
- A failure in a small feature must not stop an important one, and separate processes are the cleanest way to get that.
- You have clear business boundaries, ideally already proven as modules in a modular monolith.
- You can invest in automation: infrastructure as code, a pipeline per service, distributed tracing and alerting.

**Avoid it when:**

- You are building something new and don't know the boundaries yet.
- The team is small (roughly under 8 to 10 developers) and works closely together.
- Most changes need several services to change at once (your boundaries are probably wrong).
- You need strong, instant consistency (everyone sees the same data at once) for most of your data.
- You don't have the basics yet: automated deployments, central logs and tracing, on-call.

**Rule of thumb:** Split into microservices when the team or scaling problem is real and you can name the boundaries. Make as few services as you need. Give each its own data. Every synchronous call must have a good reason.

> **Boundary check:** "under 8 to 10 developers" is a rough guide, not a law. A small team can still have one separate service for a strong reason (very different security needs or load) and keep the rest in one app. The real question is "which **parts** deserve their own process?"

> **Mini-challenge:** in year two, Sunita pays for a side product: a simple booking site for school plays. A team of four will build it, with no idea yet how schools will use it. Neha, who just finished the move, suggests five services on day one "so we don't have to split it later". What would you advise?

<details><summary>Answer</summary>

Start with a modular monolith on App Service: one deployable app, one database, and clear modules for catalogue, booking and payments ([Chapter 1](#arch-monolith-layered)).

The team is small and the boundaries are guesses. Every service would add a pipeline, an identity, a database and ways for the network to fail, before even one school has signed up. If one part later needs its own process, the modules make it a few weeks of work, just as MelaPass found.

</details>

> 🔗 **Deep dive:** to learn more about when not to split, see [Services Ch 2 · Step 6: know when NOT to use microservices](#services-breaking-monolith/h-step-6-know-when-not-to-use-microservices). Also see [Services Ch 2 · The distributed monolith: the worst of both worlds](#services-breaking-monolith/h-the-distributed-monolith-the-worst-of-both-worlds).

## Common mistakes

Begin with the first one. It looks like microservices from outside, and it's the most expensive of all.

1. **Building a distributed monolith.** Services share a database or must be deployed together. You pay for the network and get no independence. **Fix:** one database per service, and contracts that let each service deploy alone.
2. **Splitting by technical layer.** With a "data service", a "validation service" and a "UI service", every feature touches every service. **Fix:** split by business job (catalogue, booking, payments), with layers **inside** each service.
3. **Too many, too small.** Fifty "nano-services" for a team of twelve means more time on setup work than on features. **Fix:** start with a few services along clear seams. Split more only when a service really gets in a team's way.
4. **Long chains of synchronous calls.** A calls B calls C calls D. One slow service slows everything, and one outage stops everything. For example, the four services in a row above lose about 35 hours a year. **Fix:** use synchronous calls only for answers you need now. Use messages for the rest, and keep chains short.
5. **No timeouts.** A call without a timeout can wait for ever and pull its caller down too. **Fix:** set a timeout on every outgoing call from day one, and add retries and circuit breakers ([Chapter 7](#arch-resilience)).
6. **Believing messages arrive exactly once.** Networks retry. So the same message can arrive twice, and a fan gets two sets of tickets. **Fix:** make consumers **idempotent**. Record what you have already processed, using the message or order ID.
7. **No way to follow a request across services.** Logs are in five places with no shared ID. A 10-minute fix becomes a 3-hour search. **Fix:** use OpenTelemetry in every service. Send it all to one Application Insights resource, so one trace covers the whole purchase.
8. **Big-bang rewrite.** Stopping features for a year to rebuild everything as services rarely ends well. **Fix:** take out one service at a time behind Front Door routing, starting with the piece that causes the most pain.

## Key takeaways

- A **microservice** is a small, independent service that does one business job, owns its data and deploys on its own.
- Draw **boundaries** around business jobs. Keep things that change together in one place. Make sure one team can own each service.
- Use **synchronous** calls only when the caller needs the answer to continue. Use **asynchronous** messages for everything that can happen a bit later.
- Every service **owns its data**. No service reads another service's database. It asks through an API or listens for events.
- **Independent deploys** with Container Apps revisions let one team release many times a day without touching anyone else.
- Microservices make the **blast radius** of a failure smaller. But they add network **latency**, eventual consistency and a lot of operations work.
- **Scale out** works only for **stateless** services. Keep state in databases and caches, not in memory.
- **Managed identity** lets every service reach Azure SQL, Service Bus and Key Vault with no secrets in code.
- **Azure Container Apps** is a good default for a few services and a small team. **AKS** is the option for later, when you need full Kubernetes control and have a team to run it.

## Check yourself

1. In one sentence, what makes a service a "microservice"? (Hint: it isn't size.)

<details><summary>Answer</summary>

Independence: it does one business job and owns its own data. It can be changed, deployed, scaled, and can fail, without the other services having to change or go down with it.

</details>

2. `booking-api` needs to know if a payment was approved before confirming seats. Should that be a synchronous call or an asynchronous message? What about sending the confirmation email?

<details><summary>Answer</summary>

Payment approval is synchronous, because booking can't continue without the answer. The confirmation email is asynchronous, because the fan doesn't need it before seeing "You're going!". A slow email service must never block checkout.

</details>

3. Why can't `booking-api` just run a SQL query against `sqldb-payments` to check a refund?

<details><summary>Answer</summary>

It would tie the two services together through the database. The Payments team couldn't change its tables without breaking Checkout. The two would end up deployed together: a distributed monolith. `booking-api` should call `payments-api`, or keep its own copy updated from `RefundCompleted` events.

</details>

4. During a drop, `tickets-worker` crashes for two minutes. What happens to fans who are buying tickets?

<details><summary>Answer</summary>

Nothing they would notice. Checkout does not depend on `tickets-worker`. The `OrderPlaced` messages wait in the `tickets` subscription on Service Bus. They are processed when the worker comes back, so tickets arrive a little later.

</details>

5. Give two signals that would make MelaPass move from Container Apps to AKS.

<details><summary>Answer</summary>

Any two of these:

- dozens of services and several teams, with a platform team to run a cluster;
- a need for something only full Kubernetes offers, such as custom operators, a certain service mesh or tuning at server level;
- compliance or network rules that need control at cluster level.

</details>

## Where to go deeper

These links are optional. They go further into splitting, data, messaging and hosting.

- [Services Ch 2 · Breaking the monolith](#services-breaking-monolith): domain-driven design, event storming, and taking out services step by step.
- [Services Ch 3 · Who owns the data?](#services-data): database per service, using different database types, and querying across services.
- [Services Ch 6 · Messaging and events](#services-messaging): the four Azure messaging services and how to choose between them.
- [Services Ch 8 · Azure Container Apps: the serviced apartment](#services-compute/h-3-azure-container-apps-the-serviced-apartment): where services run, compared with App Service, Functions and AKS.
- [Services Ch 9 · Zero-downtime deployments](#services-deployments): blue-green, canary and feature flags in detail.
- [Services Ch 4 · Observability and correlation IDs](#services-observability): tracing one request across many services.
- [System Design Ch 3 · Scaling out and statelessness](#sd-scaling): why stateless services scale out, and how to keep them stateless.
- [Kubernetes Ch 11 · AKS vs Azure Container Apps](#k8s-aks-vs-aca): the full comparison, for when "later" arrives.
- [Security Ch 4 · Managed identities and Key Vault](#sec-managed-identity): how services prove who they are without secrets.
- [Chapter 3 · Event-driven architecture](#arch-event-driven): how one `OrderPlaced` event goes to tickets, email, loyalty and analytics.

## Next steps

- [Chapter 3 · Event-driven architecture](#arch-event-driven)
- [Chapter 1 · Monolithic and layered architecture](#arch-monolith-layered)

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
