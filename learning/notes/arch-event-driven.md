---
title: Chapter 3 · Event-driven architecture, pub/sub and event sourcing
track: Architecture Patterns on Azure
date: 2026-12-06
summary: How MelaPass stops booking-api from calling everyone, announces one OrderPlaced event through a Service Bus topic, and keeps its seat ledger as a story of SeatHeld, SeatReleased and SeatSold events in Cosmos DB, explained for beginners with analogies, ASCII flows, Azure reference architectures and honest trade-offs.
---

## In short

In [Chapter 2](#arch-microservices), MelaPass split into small services. That solved the "one bug takes down everything" problem, but it left a new one: the services still talked to each other by phone. One service called the next and waited, and the next called another and waited. When one of them was slow, everyone behind it was slow too.

This chapter is about a different way to talk: **announcing what happened** and letting whoever cares react in their own time. That is **event-driven architecture**. You will meet its most common shape, **publish/subscribe**, where one announcement reaches many listeners. Then you will meet its most powerful (and most demanding) cousin, **event sourcing**, where the announcements *are* the database.

By the end, MelaPass's checkout will answer fans in under a second during a festival drop, adding a new listener will need no change to the booking code, and the seat ledger will remember every hold, release and sale that ever happened.

**You will learn:**

- The difference between a **message**, a **command** and an **event**, and why the wording matters.
- What **producers**, **consumers** and **brokers** are, in plain English.
- When to use **Azure Service Bus**, **Azure Event Grid** or **Azure Event Hubs**, explained as registered post, a doorbell and a conveyor belt.
- How one `OrderPlaced` event fans out to tickets, email, loyalty points and analytics through the Service Bus topic `orders`.
- How to store the seat ledger as `SeatHeld`, `SeatReleased` and `SeatSold` events in the Cosmos DB container `seat-events`, and how replay, snapshots and the change feed work.
- What **eventual consistency** and **idempotent consumers** mean, with everyday examples, and why you cannot build events without them.

## The MelaPass moment

10:04, the morning the **Monsoon Beats** tour goes on sale. On the big screen in the ops corner, checkout's latency graph has turned from a flat line into a cliff face. Rajendra's phone buzzes, then buzzes again. The support inbox fills with one subject line, forty times a minute: "Did my order go through?" Nobody has touched checkout in weeks. The service gasping for breath is **loyalty points**, a small side project. So how did a side project stop thousands of people paying? Rewind a few weeks.

It is **month 12**, and MelaPass is part-way through the split in [Chapter 2](#arch-microservices). `tickets-worker`, `notify-worker` and, this month, `payments-api` run on Azure Container Apps, each owning its own data; `catalogue-api` follows in month 13 and `booking-api` in month 14. Checkout still runs inside the monolith, but Ganesh has already walled it off as a booking module with its own tables, so this chapter calls it `booking-api`, and its database `sqldb-booking`, from the start: the code is the same before and after the move. The team has already taken one step towards events: `booking-api` publishes `OrderPlaced` to the Service Bus topic `orders`, and `tickets-worker` and `notify-worker` each read their own copy.

Then, in month 11, Milind Dabholkar, the product manager, launched **loyalty points**, and the analytics team asked for a row per order. The launch date was close. The quickest path was two small direct calls from the monolith's checkout code, and Ganesh Mirajkar, the lead developer, added them in an afternoon. It was a reasonable shortcut at the time. So, once `payments-api` says the card payment went through, `booking-api` now does this before it replies to the fan:

1. Publish `OrderPlaced` to the `orders` topic, for tickets and email.
2. Call the loyalty service to add points, and **wait**.
3. Call the analytics endpoint to write a row, and **wait**.

Then the **Monsoon Beats** tour goes on sale.

At 10:00, the first London date opens. In the first ten minutes, 18,000 fans place orders (all numbers in this track are illustrative). At 10:04, the loyalty service's small database runs out of breath. A call that normally takes 120 milliseconds now takes 6 seconds. `booking-api` waits for it every single time. Checkout's slowest responses climb from under a second to 8 seconds. Fans see a spinner, assume it is broken and press **Pay** again. Support spends two days answering "did my order go through?".

Rajendra Vaidya, on call, writes in the incident channel: "The **loyalty** service was slow. Why did that make *checkout* slow?"

That is the right question.

The next morning, Milind adds to the pressure. "For the next Diwali on the Common drop, I want a text message to fans and a live feed to the venue. Can we add two more calls?"

Every new call means changing and redeploying `booking-api`, the most important service in the company, in the middle of a sales season.

Sudhir Karnik, the principal cloud architect, draws two pictures on the whiteboard. On the left, a waiter who personally walks to the kitchen, the bar, the till and the manager before coming back to your table. On the right, a waiter who pins your order on the kitchen rail and comes straight back.

"We stopped halfway," he says. "`booking-api` already **announces** that an order was placed. For tickets and email, that works. For loyalty and analytics, it **delivers** the news by hand and waits. Everyone who cares should pick it up from the topic."

Then a second problem lands the same week.

A fan held seat **F12** at that first **Monsoon Beats** London date, paid, and got an error. Ten minutes later, the seat was sold to someone else. The fan was charged and later refunded, and they are, fairly, furious. Support asks a simple question: "Who held F12, and when?"

Ganesh opens the seats table. It has one row: `F12 | Sold`. That is all it knows. Every hold, every release and every retry has been overwritten. The story is gone.

"It's a bank balance with no passbook," Sudhir says. "You can see what you have. You can't see how you got there."

Pournima Lele, the junior developer, asks the question everyone is thinking: "Why not just add logging?"

"Logging helps you debug," says Sudhir. "But a log is a diary someone *might* write. What we need is a ledger the system *must* write, and the only way to change a seat is to add a line to it."

So this chapter has three parts:

- **Event-driven architecture**: the general idea of announcing facts instead of making calls.
- **Publish/subscribe**: the full `OrderPlaced` fan-out that fixes the Monsoon Beats checkout.
- **Event sourcing**: the seat ledger that remembers every move of F12.

```mermaid
flowchart LR
  subgraph before["Month 11: half events, half calls"]
    B1["booking-api"] --> SB1["Service Bus<br/>topic orders"]
    SB1 --> T1["tickets"]
    SB1 --> E1["email"]
    B1 -- "call and wait" --> L1["loyalty"]
    B1 -- "call and wait" --> A1["analytics"]
  end
  subgraph after["Month 12: booking-api announces once"]
    B2["booking-api"] --> SB2["Service Bus<br/>topic orders"]
    SB2 --> T2["tickets"]
    SB2 --> E2["email"]
    SB2 --> L2["loyalty"]
    SB2 --> A2["analytics"]
  end
```

The left side is the Monsoon Beats checkout: tickets and email are already announced, but loyalty and analytics are called directly, and the slowest call decides how long the fan waits. The right side is where this chapter ends up: one announcement, and four listeners that each work at their own pace.

## Event-driven architecture

### Event-driven architecture: The Simple Concept

Think of a **busy restaurant kitchen**.

A waiter takes your order and writes it on a ticket. They do not walk the ticket to the grill chef, then wait, then walk to the salad station, then wait, then walk to the dessert station. They pin the ticket on the **rail** above the pass and go back to the dining room. Each station reads the rail and does its part. When the grill is busy, the grill falls behind for a minute, but the waiter keeps serving tables and the salad station keeps plating salads.

That is the whole idea of **event-driven architecture**: parts of a system tell each other **what happened**, through a shared place, instead of calling each other and waiting.

| In the kitchen | In software | At MelaPass |
|---|---|---|
| The order ticket | An **event** or **message** | `OrderPlaced` |
| The waiter who pins the ticket | The **producer** (or publisher) | `booking-api` |
| The rail above the pass | The **broker** | Azure Service Bus |
| The grill, salad and dessert stations | **Consumers** (or subscribers) | tickets, email, loyalty, analytics |
| "Table 12 ordered" | A **fact** about the past | "Order 7781 was placed" |
| "Grill, cook a steak" | A **command** to one station | "Issue ticket for order 7781" |

Where the analogy breaks: a kitchen ticket is read once, by a station that's open. In software, a station may be closed for an hour, or be handed the same ticket twice, so the broker must store tickets safely and every station must cope with repeats.

#### Messages, commands and events

These three words get mixed up all the time. Here is the plain-English version.

- A **message** is any envelope one program sends to another through a broker. It has a body (the data) and some labels on the outside (an ID, a type, a time). "Message" says nothing about *what kind* of thing is inside. Commands and events are both messages.
- A **command** is a request to **do something**. It is addressed to one handler, it is written as an instruction (`IssueTicket`, `SendEmail`), and the handler may say no. "Please issue the ticket for order 7781." If the ticket service cannot, the command failed.
- An **event** is a statement that **something already happened**. It is written in the past tense (`OrderPlaced`, `PaymentCaptured`, `SeatSold`). It is not addressed to anyone in particular. Nobody can refuse it, because it is history. "Order 7781 was placed at 10:00:03." Anyone who cares may react.

> **In plain English:** a command says "please do this"; an event says "this happened". A message is the envelope either one travels in.

The difference matters because it changes who depends on whom.

- When `booking-api` sends commands (`IssueTicket`, `SendEmail`, `AddPoints`), it has to know every service that needs to act. Add a new one and you change `booking-api`.
- When `booking-api` publishes one event (`OrderPlaced`), it knows nothing about who listens. Add a new listener and `booking-api` never changes.

> **Aha!** Name events in the past tense and commands in the imperative. If you find yourself writing an event called `SendWelcomeEmail`, it is really a command wearing an event's clothes, and only one service will ever want it.

Four messages from a drop day, sorted:

| Message | Kind | Why |
|---|---|---|
| `OrderPlaced` | Event | A fact; four teams care; nobody can refuse it |
| `IssueTicket` for order 7781 | Command | One owner, and it can fail |
| `PaymentDeclined` | Event | A fact, even though it's bad news |
| `RecalculateSeatMap` | Command | An instruction, however "eventy" it feels |

#### Producers, consumers and brokers

A **producer** creates events and hands them to the broker without waiting for anyone to process them (`booking-api`). A **consumer** receives events and does something useful, and can be slow or offline for a while without stopping the producer. A **broker** sits in the middle, keeps events safe and hands them out: the kitchen rail, or the post office sorting room. On Azure, the brokers are Service Bus, Event Grid and Event Hubs.

#### Three Azure brokers, three everyday objects

Azure has three main services for moving events and messages. Beginners often pick the wrong one because they all sound alike. Picture three everyday objects instead.

| Service | Everyday object | What it is for | MelaPass uses it for |
|---|---|---|---|
| **Azure Service Bus** | **Registered post** | Important business messages that must not be lost. Every message is tracked and signed for, retried if it fails and parked in a dead-letter queue if it keeps failing. Queues (one reader) and topics (many readers). | The `orders` topic, and later the `waiting-room` queue |
| **Azure Event Grid** | **A doorbell** | Short "something happened" notices, pushed to whoever subscribed. Great for reacting to things Azure itself does, like a file landing in storage. It rings; it does not carry the parcel. | A system topic on the storage account: "a new seat-map file was uploaded" |
| **Azure Event Hubs** | **A conveyor belt** | A fast, ordered stream of huge numbers of small facts that many readers can read at their own pace and **rewind**. Built for telemetry and clickstreams, not for jobs. | Clickstream from the web and mobile apps into `evhns-melapass-prod-uks` |

> 🔗 For a longer tour of the same three services with a fourth (Storage Queues), see [The four Azure messaging services at a glance](#services-messaging/h-the-four-azure-messaging-services-at-a-glance). This chapter stays at the beginner level.

> **Boundary check:** events decouple **time** (the producer doesn't wait) and **knowledge** (it doesn't know who listens). They don't decouple **data shape**: every consumer depends on the fields in `OrderPlaced`, and renaming one breaks listeners you can't see. Treat a public event like a public API.

**Edge cases and exceptions:**

- **An event that carries too little.** "Order 7781 placed", and nothing else, makes every consumer call `booking-api` back for details. At a drop that's four call-backs per order, and the coupling returns. Carry the IDs, counts and times consumers need.
- **An event that carries too much.** Card details or a fan's address in `OrderPlaced` reach every subscriber, including the analytics loader. Keep personal and payment data out, and let the few who need it ask the owner.
- **A broker chosen by habit.** Clicks on Service Bus or orders on Event Hubs both work on a slide. The first fails on volume, the second on per-message retries and dead-lettering.

### Event-driven architecture: How It Works (The Flow)

Here is a single ticket order at MelaPass after the change, step by step.

1. A fan presses **Pay** in the mobile app. The request reaches `booking-api`.
2. `booking-api` asks `payments-api` to take the payment. This one stays a direct call, because the fan must know right now whether the card worked.
3. The payment succeeds. `booking-api` saves the order in its own database, `sqldb-booking`.
4. `booking-api` publishes one event, `OrderPlaced`, to the Service Bus topic `orders`. Service Bus confirms it has stored the event safely.
5. `booking-api` replies to the fan: "Order confirmed. Your tickets are on their way." Total time: well under a second.
6. Service Bus hands a copy of `OrderPlaced` to each interested consumer: tickets, email, loyalty and analytics.
7. Each consumer does its job in its own time. When a consumer finishes, it tells Service Bus "done", and Service Bus deletes that copy.
8. Some consumers publish new events of their own. The ticket service, for example, publishes `TicketIssued` once the ticket exists. Others can react to that in turn.

```text
                 (2) take payment
 +------+  (1)  +-------------+  ---->  +--------------+
 | Fan  | ----> | booking-api |         | payments-api |
 | app  | <---- |             |  <----  +--------------+
 +------+  (5)  +-------------+
                  |        |
          (3) save|        | (4) publish OrderPlaced
                  v        v
         +-------------+  +------------------------+
         |sqldb-booking|  | Service Bus  "orders"  |
         +-------------+  +------------------------+
                            |     |      |       |
                        (6) v     v      v       v
                       tickets email loyalty analytics
                            |
                        (8) v
                     TicketIssued --> other listeners
```

Read it from the top. The fan waits only for steps (1) to (5): the request, the payment, the save, the publish and the reply. Everything below the Service Bus box, steps (6) to (8), happens after the fan already has their answer. A slow loyalty service or email partner can no longer hold up checkout, because checkout no longer waits for any listener.

#### One order, timed

The same flow with a stopwatch (illustrative numbers):

| Steps | What happens | Time from the tap |
|---|---|---|
| (1) to (2) | Request arrives; `payments-api` takes the card | 0 to 350 ms |
| (3) and (4) | Order saved; Service Bus confirms `OrderPlaced` is stored | about 390 ms |
| (5) | The fan sees "Order confirmed" | about 400 ms |
| (6) and (7) | Loyalty adds 120 points | about 0.5 s, or 7 minutes if loyalty is down |
| (6) to (8) | Ticket issued, `TicketIssued` published | about 2 s |
| (6) and (7) | Email delivered by the partner | seconds, or many minutes if throttled |

Before the change, the loyalty and analytics calls sat inside the fan's 400 ms. At 10:04, loyalty alone added 6 seconds. Now the loyalty row can say "7 minutes", and the fan's row still says 400 ms.

#### Eventual consistency, explained with a coffee shop

You pay for a coffee by card. The till says "approved" straight away. But your banking app might not show the payment for a few seconds, or even a few minutes. For that short time, the till and your bank disagree. Nobody panics, because you know they **will** agree soon.

That is **eventual consistency**: different parts of a system may be briefly out of step, but they catch up on their own, usually within seconds.

Where the analogy breaks: the bank always catches up, because the card network guarantees it. A broken consumer, or a message parked in a dead-letter queue, may never catch up without a human. "Eventually" needs an alarm.

> **In plain English:** eventual consistency means "correct soon", not "correct this instant".

At MelaPass, after step (5), the order exists, but for a few seconds the ticket may not, the email has not arrived and the loyalty points are not on the fan's account yet. That is fine, **as long as the app says so honestly**. Rupali Gadre, the mobile developer, changes the confirmation screen from "Here are your tickets" to "Order confirmed. Your tickets will appear here in a moment", with a small spinner that turns into the ticket when `TicketIssued` arrives.

> **Watch out!** Eventual consistency is a product decision, not just a technical one. Ask "what will the fan see during those seconds?" for every screen. If the answer is "a wrong number that looks final", fix the screen, not the broker.

#### How long is "eventually" at MelaPass?

Each listener has its own normal lag (illustrative numbers), and its own honest wording:

| Listener | Normal lag | What the fan sees meanwhile |
|---|---|---|
| Tickets | about 2 seconds | "Your tickets will appear here in a moment" |
| Loyalty | under a second | "Points on their way" |
| Email | a few seconds | Nothing; nobody expects email instantly |
| Analytics | up to a minute | Nothing; only staff see it |

Write a lag budget like this for every listener. It shows where one shared "older than five minutes" alert is too loose (tickets) and where it's too noisy (analytics).

#### When events go wrong

**Failure 1: a consumer is down.** The loyalty service crashes at 10:02 during a drop. With direct calls, every checkout would have failed or waited. With events, nothing happens to checkout at all. Service Bus keeps the `OrderPlaced` copies for loyalty safely in its subscription. When the loyalty service restarts at 10:09, it works through the backlog. Fans see their points a few minutes late. Nobody is woken up.

**Failure 2: a message that can never succeed.** One `OrderPlaced` has a corrupt loyalty member number. The loyalty consumer tries, fails, tries again. After a set number of attempts (Service Bus calls this the **max delivery count**), Service Bus moves the message to a **dead-letter queue**: a side shelf for messages that need a human. The other messages keep flowing. Rajendra gets an alert, fixes the member number and resubmits the message.

**Failure 3: the broker itself is unreachable.** If `booking-api` cannot publish `OrderPlaced` in step (4), it must not pretend all is well. The simplest beginner-safe answer is to fail the request and let the fan retry. The grown-up answer is the **transactional outbox**, which saves the order and the event in one database transaction and publishes later. That is in [Chapter 8](#arch-data-workflow-patterns).

**Failure 4: events in the wrong order.** Suppose a fan cancels a minute after buying, and `booking-api` publishes `OrderCancelled`. The loyalty handler's first try at `OrderPlaced` failed, so that message went back on the subscription, and `OrderCancelled` is handled first: there's nothing to remove. Then `OrderPlaced` is retried and adds 120 points for an order that no longer exists. The fix lives in the consumer: remember the latest state per order ID, and ignore a late `OrderPlaced` for an order already marked cancelled. When one order's messages must stay in sequence, Service Bus **sessions**, with the order ID as the session ID, do it for you.

> **Boundary check:** checkout no longer waits for **consumers**, but it still waits for **the broker**. Step (4) is a synchronous call to Service Bus, so a throttled or unreachable namespace is felt at checkout. Events move the dependency; they don't delete it.

**Edge cases and exceptions:**

- **Publish succeeds, the reply is lost.** The fan's signal drops after step (4). The order exists, the event is out, and the fan sees an error and presses **Pay** again. `booking-api` must recognise the repeat (an idempotency key on the request), or the fan is charged twice.
- **Save succeeds, publish fails.** The order is in `sqldb-booking`, but no ticket will ever be issued. That's the dual-write gap the outbox closes.
- **A side effect outside your database.** `notify-worker` hands the email to the partner, then crashes before completing. The redelivery sends a second email. Record what was sent, or pass the partner an idempotency key if it accepts one.

> **Mini-challenge:** Milind wants the confirmation screen to show the fan's **new loyalty balance**. "It's one number. Can't `booking-api` just include it?" Predict what happens at the next drop if you say yes, and suggest something better.

<details><summary>Answer</summary>

To include the balance, `booking-api` must wait for loyalty to add the points, which puts loyalty back inside the fan's wait. That's the Monsoon Beats London checkout again: when loyalty slows, checkout slows. Better: show "about 120 points on their way" from the order total and a published points rule, and let the loyalty screen show the confirmed balance once `PointsAdded` (or the loyalty handler's own update) lands.

</details>

### Event-driven architecture: The Microsoft / Azure Stack

| Component in the flow | Azure service | Why this one | Alternative |
|---|---|---|---|
| Producer (`booking-api`) | **Azure Container Apps** in `cae-melapass-prod-uks` | Already where MelaPass's services run since [Chapter 2](#arch-microservices) | Azure App Service, AKS |
| Business events and commands | **Azure Service Bus**, namespace `sb-melapass-prod-uks` | Tracked delivery, retries, dead-letter queues, topics for fan-out | Event Grid namespaces (Standard tier) for lighter pub/sub |
| "A file arrived" notices | **Azure Event Grid** system topic on `stmelapassproduks` | Azure raises blob events for free; you only subscribe | Polling the storage account (slow and wasteful) |
| Clickstream from apps | **Azure Event Hubs**, namespace `evhns-melapass-prod-uks` | Huge volumes, ordered per partition, replayable | Kafka you run yourself |
| Consumers | **Azure Container Apps** (`tickets-worker`, `notify-worker`) and later **Azure Functions** | Scale on queue length; can scale to zero when idle | AKS with KEDA |
| Monitoring | **Application Insights** `appi-melapass-prod-uks`, **Log Analytics** `log-melapass-prod-uks` | Follows one order across producer, broker and consumers | Any OpenTelemetry back end |
| Identity | **Managed identity** with **Microsoft Entra ID** | No connection strings or keys in code | Shared access signatures (avoid) |

A few facts worth knowing, from the Azure docs:

- **Service Bus** has three tiers: Basic, Standard and Premium. Basic has no topics, so it cannot do the fan-out in the next section. The maximum message size is 256 KB on Standard. On Premium it is 1 MB by default, and up to 100 MB per entity over AMQP.
- **Event Grid** has two tiers. **Basic** covers custom topics and system topics with push delivery. **Standard** adds namespaces, an MQTT broker and pull delivery.
- **Event Hubs** has four tiers: Basic, Standard, Premium and Dedicated.

#### Three new jobs, three brokers

A good test of the post, doorbell and conveyor-belt picture is a new request. Three that reached the team in month 13 (illustrative):

| New job | Broker | Why this one |
|---|---|---|
| Venue scanners report "gate 3: 412 scans a minute" every second | **Event Hubs** | A stream of small facts, read by several dashboards, worth rewinding after the show; no single reading matters |
| Support tooling asks for "refund order 7781" | **Service Bus queue** | A command with one owner that must not be lost, and must be dead-lettered if it can't succeed |
| An organiser uploads a new seat-map file | **Event Grid** system topic | Azure raises the event for free; the doorbell rings, and the file stays in storage |

If you can't say which promise you need (never lose it, tell me it happened, or keep a replayable stream), you aren't ready to pick a broker.

```mermaid
flowchart LR
  subgraph apps["Fans and venues"]
    WEB["Web and mobile apps"]
  end
  subgraph cae["cae-melapass-prod-uks"]
    BOOK["Azure Container Apps<br/>booking-api"]
    TIX["Azure Container Apps<br/>tickets-worker"]
    NOTE["Azure Container Apps<br/>notify-worker"]
    CAT["Azure Container Apps<br/>catalogue-api"]
  end
  SB["Service Bus<br/>sb-melapass-prod-uks"]
  ST["Storage Account<br/>stmelapassproduks"]
  EG["Azure Event Grid<br/>system topic"]
  EH["Event Hubs<br/>evhns-melapass-prod-uks"]
  AI["Application Insights<br/>appi-melapass-prod-uks"]
  WEB --> BOOK
  WEB -- "clickstream" --> EH
  BOOK -- "OrderPlaced" --> SB
  SB --> TIX
  SB --> NOTE
  ST -- "blob created" --> EG
  EG --> CAT
  BOOK --> AI
  TIX --> AI
```

The picture shows all three brokers doing their own jobs. Service Bus carries business events from `booking-api` to the workers. Event Grid rings the doorbell on `catalogue-api` when a venue uploads a new seat-map file to the storage account. Event Hubs takes the firehose of clicks from the apps. Application Insights watches all of it.

#### Build it: publish an event from booking-api

This C# snippet (on .NET 10, using the `Azure.Messaging.ServiceBus` and `Azure.Identity` packages) publishes `OrderPlaced` with no keys in code.

```csharp
// Program.cs in booking-api (minimal API, .NET 10)
using Azure.Identity;
using Azure.Messaging.ServiceBus;
using System.Text.Json;

var builder = WebApplication.CreateBuilder(args);

// One client for the whole app. Managed identity signs in; no secrets.
builder.Services.AddSingleton(new ServiceBusClient(
    "sb-melapass-prod-uks.servicebus.windows.net",
    new DefaultAzureCredential()));

var app = builder.Build();

app.MapPost("/orders/{orderId}/confirm", async (string orderId, ServiceBusClient sb) =>
{
    // ... payment already captured and order saved in sqldb-booking ...
    var evt = new { OrderId = orderId, EventId = "dotc-2027", Seats = 2, PlacedAt = DateTimeOffset.UtcNow };

    await using var sender = sb.CreateSender("orders");   // the topic
    await sender.SendMessageAsync(new ServiceBusMessage(JsonSerializer.Serialize(evt))
    {
        MessageId = $"OrderPlaced-{orderId}",   // same order, same ID: lets duplicates be spotted
        Subject = "OrderPlaced",                // the event type, used by filters
        ContentType = "application/json"
    });

    return Results.Accepted(value: new { orderId, status = "confirmed, tickets on the way" });
});

app.Run();
```

Three things to notice. The client uses `DefaultAzureCredential`, so in Azure it signs in with the container app's managed identity, and the identity needs the **Azure Service Bus Data Sender** role on the topic. The `MessageId` is built from the order ID, so a retry produces the same ID. And the API returns **202 Accepted** with honest wording, because the tickets are not ready yet. In a real service you would create the sender once and reuse it; it is created inline here to keep the snippet short.

> **Boundary check:** managed identity removes secrets, not permission mistakes. Assign **Azure Service Bus Data Sender** on the `orders` topic, not the whole namespace, or one bug can publish to any queue MelaPass owns.

**Edge cases and exceptions:**

- **Works on your laptop, fails in Azure.** Locally, `DefaultAzureCredential` signs in as **you**, and you may have rights the app's identity lacks. Test the role assignment in a real environment. Many teams use `ManagedIdentityCredential` directly in production, so start-up doesn't try several credential types in turn.
- **A message over the size limit** (256 KB on Standard) fails at send time, not at the consumer. Send a reference instead: the claim check in [Chapter 8](#arch-data-workflow-patterns).
- **Event Grid retries too.** A system-topic subscriber that's down gets the event again later, within Event Grid's retry window (check the current docs for its schedule), so `catalogue-api` must handle a repeated "seat map uploaded".

### Event-driven architecture: Real-World Use Case

**The live drop dashboard.**

Milind wants to see a drop as it happens: how many fans are on the event page, how many reach checkout, where they give up. Before month 12, the web app wrote a row to Azure SQL for every click. During the Monsoon Beats drop, that was 40,000 inserts a minute into the same database that takes orders. Ganesh found the clickstream table was the second-busiest thing in `sqldb-melapass`.

Pournima asks, "Why not just put the clicks on the `orders` topic too? We already have Service Bus."

Sudhir shakes his head. "You don't send every footstep by registered post. Clicks are a conveyor belt: millions of tiny items, in order, that you may want to watch again. That is Event Hubs."

The team makes three changes:

1. The web and mobile apps send click events (`page_viewed`, `seat_map_opened`, `checkout_started`) to Event Hubs in `evhns-melapass-prod-uks`, partitioned by session ID, so each fan's clicks stay in order while a drop's traffic spreads across every partition. (Partitioning by event would put a whole drop, thousands of clicks a second, on one partition and hit its throughput limit.)
2. A small consumer reads the stream, counts clicks per minute and writes the totals to a dashboard.
3. Because Event Hubs keeps events for a retention period, the analytics team can **rewind** the stream after a drop and re-run new reports over the same clicks.

**The outcome** (illustrative numbers): at the next big drop, the **Monsoon Beats** Birmingham date, about 25,000 fans arrive in the first minute. The clickstream peaks at about 3,000 events a second. Azure SQL's load from clicks drops to zero, and checkout's database time falls by roughly a third. Milind watches the funnel live and spots that fans on one phone model abandon at the seat map. Rupali fixes it before the next drop.

**Elsewhere in industry:** most ride-hailing apps use the same shape: the phone streams location pings into an event stream, while trip bookings, which must never be lost, travel through a reliable message queue. Two kinds of data, two kinds of broker.

> **Boundary check:** "rewind" has a horizon. Event Hubs keeps events only for its retention period, which depends on the tier (check the current docs). To replay last year's drops, turn on **Event Hubs Capture**, which writes the stream to storage as files.

**Edge cases and exceptions:**

- **One hot partition.** Partitioning by event keeps a drop's clicks in order, but sends them all to **one** partition, and a partition's throughput is capped (check the current docs for your tier). If one drop outgrows it, key by fan session instead: order per fan is what a funnel needs.
- **Counted twice.** Producers can resend after a timeout, so a dashboard may count a click twice. Fine for a funnel chart; never use it for billing.

### Event-driven architecture: Trade-offs (Pros & Cons)

| Pros | Cons |
|---|---|
| A slow or broken consumer no longer slows the producer | Data is briefly out of step (eventual consistency) |
| New listeners can be added without changing the producer | Harder to follow one request end to end without good tracing |
| Each consumer scales on its own, by its own backlog | Messages can arrive twice or out of order; consumers must cope |
| The broker absorbs spikes like a shock absorber | One more piece of infrastructure to run, secure and pay for |
| Teams work more independently | Testing is harder: "it worked" may mean "it will work in five seconds" |
| Failed work waits safely in dead-letter queues | Dead-letter queues need someone to watch and empty them |

**Use it when:**

- One action has several **follow-up jobs** that the user does not need to wait for (emails, points, reports).
- Parts of the system have very **different speeds** or **different peak times**, and you want a buffer between them.
- You expect to **add new reactions** later without touching the original service.
- You have **spiky traffic**, like a ticket drop, and want work to queue up instead of falling over.
- Your team is ready to learn about retries, duplicates and tracing (**team skills**).

**Avoid it when:**

- The user **needs the answer right now** to carry on, like "was my card accepted?" Use a direct call.
- The system is **small and simple**, with one team and one database. A function call in a monolith is cheaper and easier to debug.
- You **cannot accept** even a few seconds of out-of-step data on a screen, and cannot change the screen.
- Nobody will own **operations**: alerts, dead-letter queues and tracing. Events without operations become lost events.
- **Cost** matters more than decoupling at your scale: a broker is cheap at low volume, but it is never free, and Premium tiers mean paying for capacity whether you use it or not.

> **Boundary check:** the pros arrive only with the operations. A team that adds a broker but no tracing, no dead-letter alerts and no idempotent consumers keeps every con and loses most of the pros.

**Rule of thumb:** call directly when you need an answer; announce an event when you only need others to know.

> **Mini-challenge:** sort these four MelaPass interactions into "direct call" or "event": (a) checking a seat is free before holding it, (b) sending a receipt email, (c) updating the organiser's sales dashboard, (d) telling the fan their card was declined.

<details><summary>Answer</summary>

Direct calls: (a) and (d), because the fan can't carry on without the answer. Events: (b) and (c), because nobody is waiting, and a few seconds of delay is fine. Notice that (d) is also a perfect **event** for other listeners (`PaymentDeclined` for fraud checks), published **after** the fan has their answer.

</details>

> 🔗 **Deep dive:** [Messages, events and commands: three kinds of letters](#services-messaging/h-messages-events-and-commands-three-kinds-of-letters) for the vocabulary in more depth, [Three products, three promises](#messaging-choosing/h-three-products-three-promises) for how to choose between brokers, and [Azure Event Hubs](#azs-integration/h-azure-event-hubs) for production settings.

## Publish/subscribe

### Publish/subscribe: The Simple Concept

Think of a **magazine subscription**.

The magazine is printed once. The publisher does not phone each reader to read the articles aloud. It hands the issue to a distribution centre, and every subscriber gets **their own copy** in **their own letterbox**. One reader devours it on the day it arrives. Another leaves it on the doormat for a week. Neither affects the other. When a new reader signs up, the publisher does not change how it prints the magazine. The distribution centre just adds one more address.

Some readers only want part of it. A sports fan asks for "the sports pull-out only", and the distribution centre sends them just that.

That is **publish/subscribe**, or **pub/sub**: a publisher announces something once, and a broker delivers a separate copy to every subscriber who signed up for it.

Where the analogy breaks: a magazine arrives once, and a letterbox never overflows. Service Bus may deliver the same copy twice, and a subscription that nobody empties keeps growing until it hits its limits.

| In the magazine world | In software | At MelaPass |
|---|---|---|
| The publisher | **Publisher** (a producer) | `booking-api` |
| One issue of the magazine | One **event** | One `OrderPlaced` |
| The distribution centre | A **topic** on the broker | Service Bus topic `orders` |
| A subscriber's own letterbox | A **subscription** (its own private queue) | `tickets`, `email`, `loyalty`, `analytics` |
| The reader | A **subscriber** (a consumer) | `tickets-worker`, `notify-worker`, the loyalty handler, the analytics loader |
| "Sports pull-out only" | A **subscription filter** | "Only orders from loyalty members" |
| A new reader signs up | A new subscription | No change to `booking-api` |

> **In plain English:** pub/sub means "say it once, and everyone who signed up gets their own copy".

#### Queue or topic? The difference that confuses everyone

Service Bus has two shapes, and the difference is the whole point of this section.

- A **queue** is a single in-tray. Each message is read by **one** reader. If you run three copies of a worker on one queue, they **share** the work: each message goes to one of them. This is called **competing consumers**, and it is how you go faster.
- A **topic** is a distribution centre with several letterboxes (subscriptions). Each subscription gets **its own copy** of every message. Inside one subscription, readers compete again, exactly like a queue.

So at MelaPass, when 18,000 `OrderPlaced` events arrive in ten minutes:

- Each of the four subscriptions receives all 18,000 copies.
- Inside the `email` subscription, three copies (replicas) of `notify-worker` share those 18,000 emails between them. A fan gets one email, not three.

> **Aha!** A topic multiplies messages *across* subscriptions; replicas divide them *within* a subscription. If a fan gets three emails, you probably pointed three different subscriptions at the same worker, not three replicas at one subscription.

#### Counting the copies

One London drop, ten minutes, 18,000 orders (illustrative), with 40% of fans in the loyalty scheme:

| Subscription | Filter | Copies stored |
|---|---|---|
| `tickets`, `email`, `analytics` | Everything | 3 × 18,000 = 54,000 |
| `loyalty` | Members only | 7,200 |
| **Total** | | **61,200 copies of 18,000 events** |

At a few hundred bytes each, that's tens of MB: trivial. The lesson is the multiplier. Every new subscription adds a full copy of the stream, and the filter is what keeps `loyalty` from storing 10,800 messages it would only throw away.

> **Boundary check:** a topic copies each message into the subscriptions that exist **when it arrives**. A subscription created at 10:05 gets nothing from 10:00. Pub/sub has no memory of the past; a new listener that needs history must replay from the source (the order database or an event stream).

**Edge cases and exceptions:**

- **A filter on a property nobody sets.** Filters read application properties, not the body. If a new version of `booking-api` forgets `hasLoyaltyId`, the loyalty subscription silently receives nothing. Alert when a subscription's intake drops to zero during a drop.
- **Parallel replicas lose order.** Three `notify-worker` replicas send emails in parallel, so order 7782's email can beat 7781's. Fine for email. When one fan's messages must stay in order, use Service Bus **sessions** with the fan ID as the session ID.
- **Quotas.** A topic has limits on subscriptions and on filter rules (check the current docs). A "subscription per venue" design for thousands of venues can hit them; use one subscription and route inside the consumer.

### Publish/subscribe: How It Works (The Flow)

Here is the `OrderPlaced` fan-out, one step at a time.

1. `booking-api` publishes one `OrderPlaced` message to the topic `orders` on `sb-melapass-prod-uks`. It sets `MessageId` to `OrderPlaced-7781` and adds a label (an **application property**) `hasLoyaltyId = true` because this fan is a loyalty member.
2. Service Bus checks each subscription's **filter rule**. The `tickets`, `email` and `analytics` subscriptions accept everything. The `loyalty` subscription only accepts messages where `hasLoyaltyId = true`. This one matches.
3. Service Bus stores a copy in each matching subscription. That is four copies of one event.
4. Each consumer receives its copy with a **lock**: a short loan that says "this one is mine for now". While the lock is held, no other replica gets the same copy.
5. The consumer does its work: `tickets-worker` issues the ticket, `notify-worker` sends the email, the loyalty handler adds 120 points, the analytics loader writes a row.
6. The consumer **completes** the message. Service Bus deletes that subscription's copy. The other subscriptions are untouched.
7. If a consumer fails, it **abandons** the message, or simply lets the lock run out. Service Bus makes the copy available again and counts one more delivery attempt.
8. After too many attempts (the **max delivery count**), Service Bus moves that copy to the subscription's own **dead-letter queue**.

```text
                +------------------+
  booking-api --| (1) OrderPlaced  |
                +------------------+
                         |
                         v
 +-------------------------------------------------+
 | Service Bus topic "orders"   (2) filters        |
 |                                                 |
 | [tickets]  [email]   [loyalty]    [analytics]   |
 |   all       all      members only    all        |
 +-------------------------------------------------+
      |  (3)     |           |             |
      v          v           v             v
  tickets-   notify-     loyalty      analytics
  worker     worker x3   handler      loader
      |          |           |             |
      +---(5) do the work, (6) complete ---+
                 |
         (8) after N failed tries
                 v
       [email dead-letter queue]
```

The diagram shows one event entering at the top and four copies leaving at the bottom, one per subscription. `notify-worker` runs three replicas (`x3`) that share the email copies between them. Each subscription has its own dead-letter queue; only the email one is drawn, to keep the picture small.

#### Why messages can arrive twice

Service Bus promises **at-least-once** delivery. That means "you will get it, maybe more than once". Here is how a duplicate happens:

1. The loyalty handler receives `OrderPlaced-7781` and adds 120 points to the fan's account.
2. Just before it tells Service Bus "complete", its container restarts (a deploy, a crash, a scale-in).
3. Service Bus never heard "complete". The lock runs out. It delivers the same copy again.
4. The new replica adds 120 points **again**. The fan now has 240.

Nothing was broken. This is normal behaviour for every reliable broker. The fix is not in the broker; it is in the consumer.

#### Idempotent consumers, explained with a loyalty card

At a coffee shop, the cashier stamps your loyalty card. A careful cashier writes the **receipt number** next to each stamp. If you hand over the same receipt twice, they look at the card, see that receipt number already there, and do not stamp again.

A consumer that behaves like that careful cashier is **idempotent**: doing the same thing twice has the same result as doing it once.

Where the analogy breaks: the cashier has one card in one hand. Three replicas have no shared hand, so the "card" must be a database with a unique key, never a list kept in one replica's memory.

> **In plain English:** an idempotent consumer can safely receive the same message twice, because it remembers what it has already done.

There are two common ways to do it:

- **Use a natural key.** The loyalty handler writes the points entry with the order ID as its unique key. A second insert for order 7781 fails on the unique key, and the handler treats that as "already done".
- **Keep an inbox.** The consumer stores every `MessageId` it has processed in a small table, in the **same transaction** as its real work. Before doing anything, it checks the table.

Here is the natural-key version, in about 15 lines:

```csharp
// Loyalty handler: add points once per order, however many times the message arrives.
async Task HandleOrderPlaced(ServiceBusReceivedMessage msg, LoyaltyDb db)
{
    var order = msg.Body.ToObjectFromJson<OrderPlaced>();

    // The order ID is the primary key of the points entry, so a repeat cannot add twice.
    db.PointsEntries.Add(new PointsEntry(order.OrderId, order.LoyaltyId, Points: 120));

    try
    {
        await db.SaveChangesAsync();
    }
    catch (DbUpdateException ex) when (IsDuplicateKey(ex))
    {
        // Already processed. Do nothing, and let the message be completed.
    }
}
```

Service Bus also has a **duplicate detection** setting on the topic. It drops a second message with the same `MessageId` if it arrives within a time window. That helps when `booking-api` retries a send. It does **not** help with the restart story above, because that duplicate is a redelivery of the same copy, not a second send. Consumers still need to be idempotent.

> **Watch out!** "We turned on duplicate detection, so we are safe" is one of the most common beginner mistakes. Duplicate detection guards the front door. Idempotent consumers guard the back door. You need both.

#### When pub/sub goes wrong

**Failure 1: one subscriber is slow.** During the Monsoon Beats Birmingham drop, the email partner starts throttling MelaPass. This time, only the `email` subscription grows: it peaks at 22,000 waiting messages. The other three subscriptions stay near zero, and checkout does not notice at all. `notify-worker` scales out on the backlog and clears it in about 12 minutes once the partner recovers. Fans get their emails late, not never.

**Failure 2: a forgotten subscription.** Six weeks later, Rajendra spots that the namespace is filling up. Someone created a `test-sms` subscription on `orders` for a demo and never connected a consumer. Every `OrderPlaced` since then has been copied into it, and nothing ever reads it. The fix: delete it, give every subscription a **message time-to-live** and **dead-letter on expiry**, and alert when any subscription's count keeps rising.

> **Boundary check:** a natural key makes a **database write** idempotent, because the check and the write share one transaction. An effect outside your database (an email, a partner call) can't join that transaction. There's always a tiny window, so use the partner's idempotency key where one exists.

**Edge cases and exceptions:**

- **The lock runs out mid-work.** A handler that takes longer than the message lock loses it, and another replica starts the same message. Let the processor renew locks automatically (check the current docs for lock duration and renewal settings), and keep handlers short.
- **An outage looks like poison.** If the loyalty database is down, **every** message fails, reaches the max delivery count and lands in the dead-letter queue. The max delivery count is for bad messages, not outages. When a dependency is down, pause the processor or back off (a circuit breaker from [Chapter 7](#arch-resilience)).
- **Resubmitting to the topic.** Sending a fixed dead-lettered loyalty message back **to the topic** delivers it to all four subscriptions: a second ticket attempt, a second email. That's harmless only if every consumer is idempotent. Safer: let a repair tool process it for loyalty alone.

> **Mini-challenge:** spot the bug. A tidy-minded developer rewrites the loyalty handler like this:

```csharp
async Task HandleOrderPlaced(ServiceBusReceivedMessage msg, LoyaltyDb db, ILogger log)
{
    try
    {
        var order = msg.Body.ToObjectFromJson<OrderPlaced>();
        db.PointsEntries.Add(new PointsEntry(order.OrderId, order.LoyaltyId, Points: 120));
        await db.SaveChangesAsync();
    }
    catch (Exception ex)
    {
        log.LogError(ex, "Loyalty failed");   // log it and move on
    }
}
```

The loyalty database is down for five minutes during a drop. What happens to those fans' points?

<details><summary>Answer</summary>

They vanish. The handler swallows every exception and returns normally, so the processor **completes** each message: no retry, no dead-letter queue, just a log line nobody reads. Catch only the duplicate-key case (that really is "already done"), and let every other exception escape, so Service Bus abandons the message and delivers it again.

</details>

### Publish/subscribe: The Microsoft / Azure Stack

| Component in the flow | Azure service | Why this one | Alternative |
|---|---|---|---|
| Publisher | **Azure Container Apps** (`booking-api`) | Where the service already runs | Azure Functions with a Service Bus output binding |
| Topic | **Azure Service Bus** topic `orders` in `sb-melapass-prod-uks` | Durable copies per subscription, filters, dead-letter queues, duplicate detection | **Azure Event Grid** namespace topic (Standard tier) for lighter, high-fan-out notifications |
| Subscriptions | Service Bus subscriptions `tickets`, `email`, `loyalty`, `analytics` | Each one is its own queue with its own retry count and dead-letter queue | One queue per consumer, with the publisher sending four times (avoid) |
| Filters | Service Bus **SQL filter** on application properties | Lets loyalty skip non-members without code | Filter in the consumer (wastes a delivery) |
| Consumers | **Azure Container Apps** with KEDA scale rules on subscription length | Scale out on backlog, scale to zero when idle | Azure Functions with a Service Bus trigger ([Chapter 4](#arch-serverless)) |
| Identity | **Managed identity**, roles **Azure Service Bus Data Sender** and **Data Receiver** | No secrets; least privilege per app | Connection strings (avoid) |
| Watching | **Azure Monitor** metrics per subscription, alerts on dead-letter count | You cannot see inside a broker, so watch counts and age | A custom dashboard job |

**Which tier?** Topics need **Standard** or **Premium**; Basic has no topics. Standard shares capacity with other customers and is cheap at low volume. Premium gives MelaPass dedicated capacity, which matters when 40,000 fans arrive in a minute, plus network isolation features. MelaPass runs `sb-melapass-prod-uks` on **Premium**, and pays for that capacity even on a quiet Tuesday. That is the trade.

**Message size:** keep events small. Standard allows 256 KB per message; Premium allows 1 MB by default. An `OrderPlaced` should be a few hundred bytes: IDs, counts, a timestamp. Large files travel by the claim-check pattern in [Chapter 8](#arch-data-workflow-patterns).

```mermaid
flowchart LR
  BOOK["Azure Container Apps<br/>booking-api"]
  subgraph sbns["Service Bus sb-melapass-prod-uks, Premium"]
    TOP["Topic orders"]
    S1["Subscription tickets"]
    S2["Subscription email"]
    S3["Subscription loyalty<br/>filter: members only"]
    S4["Subscription analytics"]
    DLQ["Dead-letter queues<br/>one per subscription"]
  end
  TIX["Azure Container Apps<br/>tickets-worker"]
  NOTE["Azure Container Apps<br/>notify-worker"]
  LOY["Azure Container Apps<br/>loyalty handler"]
  ANA["Azure Container Apps<br/>analytics loader"]
  MON["Azure Monitor<br/>alerts on DLQ count"]
  BOOK -- "OrderPlaced" --> TOP
  TOP --> S1 --> TIX
  TOP --> S2 --> NOTE
  TOP --> S3 --> LOY
  TOP --> S4 --> ANA
  S2 -.-> DLQ
  DLQ --> MON
```

One topic, four subscriptions, four consumers. Each consumer runs in the Container Apps environment and scales on its own subscription's length. Azure Monitor watches the dead-letter queues so a stuck message gets a human quickly.

#### Build it: the topic and subscriptions with the Azure CLI

Shape only — check the current docs for exact flag names.

```bash
RG=rg-melapass-prod-uks
NS=sb-melapass-prod-uks

# 1. The topic. Duplicate detection drops repeated sends of the same MessageId.
az servicebus topic create -g $RG --namespace-name $NS --name orders \
  --enable-duplicate-detection true \
  --duplicate-detection-history-time-window PT10M

# 2. One subscription per listener. Each is its own queue with its own DLQ.
for SUB in tickets email loyalty analytics; do
  az servicebus topic subscription create -g $RG --namespace-name $NS \
    --topic-name orders --name $SUB \
    --max-delivery-count 10 \
    --default-message-time-to-live P7D \
    --dead-lettering-on-message-expiration true
done

# 3. Loyalty only wants members. Add a SQL filter, then remove the catch-all rule.
az servicebus topic subscription rule create -g $RG --namespace-name $NS \
  --topic-name orders --subscription-name loyalty --name members-only \
  --filter-sql-expression "hasLoyaltyId = 'true'"
az servicebus topic subscription rule delete -g $RG --namespace-name $NS \
  --topic-name orders --subscription-name loyalty --name '$Default'
```

Step 3 has a trap: every new subscription starts with a rule called `$Default` that accepts **everything**. If you add your filter and forget to delete `$Default`, the loyalty handler still gets every order. In production, MelaPass keeps this in Bicep, not in a script, so the topic can be rebuilt exactly.

> **Boundary check:** Premium gives dedicated, predictable capacity, not unlimited capacity. A namespace has a set number of messaging units, so scale them up before a big drop, or set up autoscale (check the current docs).

**Edge cases and exceptions:**

- **Duplicate detection is a creation-time choice.** It can only be set when the topic is created (check the current docs). Turning it on later means a new topic and a move.
- **A resend after the window** (`PT10M` here) counts as a new message. Duplicate detection narrows the gap; idempotent consumers close it.
- **The seven-day time-to-live.** A consumer that's down for eight days doesn't lose orders: with dead-lettering on expiry, they wait in the dead-letter queue. Expect your "above zero" alert to fire with thousands.

### Publish/subscribe: Real-World Use Case

**The `OrderPlaced` fan-out, before and after.**

After the Monsoon Beats incident, Sudhir sits down with Ganesh, Pournima and Rajendra. The plan fits on one sticky note:

- `booking-api` stops calling the loyalty service and the analytics endpoint.
- It keeps publishing one `OrderPlaced` to the topic `orders`, as it already does for tickets and email.
- Loyalty and analytics each get their own subscription and their own dead-letter queue, like tickets and email.
- Every consumer must be idempotent before it goes live.

Pournima asks, "What if a fan opens the app before the ticket exists?"

"Then the app tells the truth," says Sudhir. "'Order confirmed. Your tickets will appear here in a moment.' Rupali, can the app listen for `TicketIssued`?"

Rupali Gadre can: the app polls a small status endpoint every two seconds for up to a minute, which is simple and kind to phone batteries. Most fans see their ticket within five seconds.

Ganesh does most of the work in a week, and it is mostly deleting code: two HTTP clients, their retry settings and their timeout handling come out of `booking-api`. Rajendra adds alerts for "any dead-letter queue above zero" and "any subscription older than five minutes at its head".

**The outcome at the next big drop, the Monsoon Beats Birmingham date** (illustrative numbers):

| Measure | Monsoon Beats London (two direct calls) | Monsoon Beats Birmingham (full pub/sub) |
|---|---|---|
| Fans in the first minute | about 20,000 | about 25,000 |
| Slowest checkout responses (p95) | 8 seconds | 700 milliseconds |
| Effect of a slow listener on checkout | Checkout slowed to a crawl | None, even when the email partner throttled |
| Email backlog at its peak | n/a | 22,000, cleared in 12 minutes |
| Duplicate loyalty points | n/a | 0 (idempotent handler) |
| Code changes to add a new listener | Change and redeploy `booking-api` | Add a subscription |

Two weeks later, Milind asks for the live venue feed. The team builds it as a new subscription in the test namespace in an afternoon. `booking-api` is not touched.

Ujwala Sabnis, the CEO, has one question in the review: "Did anything get lost?" Rajendra shows her the dashboard: every `OrderPlaced` was completed by all four subscriptions, and the dead-letter queues hold three messages, all with bad loyalty numbers, all fixed and resubmitted by lunchtime.

**Elsewhere in industry:** most online shops do the same thing at checkout: one "order placed" announcement fans out to the warehouse, the email service, the recommendations engine and finance, so a slow recommendations engine can never stop people from paying.

> **Boundary check:** two-second polling suits a handful of fans per second. At a 40,000-fan drop, it's 20,000 status calls a second (illustrative), so the status endpoint must read from a cache or a read model, never from `sqldb-booking`. At that size, pushing the update to the app (for example with Azure SignalR Service) starts to pay.

**Edge cases and exceptions:**

- **The ticket never comes.** If `tickets-worker` dead-letters the message, the app's minute of polling ends with nothing. Show "still on its way; we'll email you", and make the dead-letter alert page someone.
- **Email before ticket.** The `email` subscription can finish first. Either the email links to the app rather than attaching the ticket, or the email listens for `TicketIssued` instead of `OrderPlaced`.

### Publish/subscribe: Trade-offs (Pros & Cons)

| Pros | Cons |
|---|---|
| The publisher never changes when listeners are added or removed | Nobody "owns" the full picture; you need a list of who subscribes to what |
| Each subscriber fails, retries and scales on its own | Every subscriber must be idempotent, which is extra work for each team |
| A slow subscriber only slows itself | Copies multiply: four subscriptions means four times the stored messages |
| Filters let each subscriber take only what it needs | Filters and the `$Default` rule are easy to get wrong |
| Dead-letter queues per subscription keep problems contained | Forgotten subscriptions quietly fill up the namespace |
| Natural fit for "one fact, many reactions" | No order guarantee across subscriptions; email may arrive before the ticket |

**Use it when:**

- **One event** needs **several independent reactions** (ticket, email, points, reports).
- The reactions belong to **different teams** or change at different speeds.
- You expect **more listeners** over time and do not want to redeploy the publisher each time.
- You can live with **a few seconds of delay** between the event and each reaction (**latency**).
- You have the **operations** basics: alerts on dead-letter queues and subscription age.

**Avoid it when:**

- Only **one** consumer will ever care. Use a plain **queue**; it is simpler and cheaper.
- The publisher must know whether each reaction **succeeded** before it carries on. That is a workflow or a saga ([Chapter 8](#arch-data-workflow-patterns)), not pub/sub.
- The reactions must happen in a **strict order** relative to each other (ticket first, then email). Chain them with events (`TicketIssued` triggers the email) instead of parallel subscriptions.
- Your team is not yet ready to write **idempotent** consumers (**team skills**). Duplicate effects will cost more than the decoupling saves.
- At very small scale, the **cost** and **complexity** of a Premium namespace and four subscriptions outweigh a single method call.

> **Boundary check:** pub/sub frees the publisher from knowing **who** listens, not from **how many**. Each subscription adds stored copies, a consumer to run and a dead-letter queue to watch. Ten subscriptions nobody owns are worse than one direct call somebody does.

**Rule of thumb:** one fact, many listeners, nobody waiting: use a topic. One job, one worker: use a queue.

> **Mini-challenge:** for Milind's live venue feed, Pournima suggests letting each venue's own system subscribe directly to the `orders` topic. "It's pub/sub, isn't it? That's the point." What do you answer?

<details><summary>Answer</summary>

Use pub/sub **inside** MelaPass, not across the boundary. Venues would need credentials to your namespace, would see every venue's orders unless you build a filter per venue, and would turn `OrderPlaced` into a public contract you can never change. Add one internal `venue-feed` subscription whose consumer pushes each venue only its own sales, through the partner API with its own keys and limits. And remember: it receives orders from the moment it's created, not before.

</details>

> 🔗 **Deep dive:** [Step 6: the fan-out moment, from queue to topic](#messaging-why/h-step-6-the-fan-out-moment-from-queue-to-topic) shows the same move in code, [Topics, subscriptions and the $Default trap](#messaging-service-bus/h-topics-subscriptions-and-the-default-trap) goes deeper on rules and filters, and [Idempotency: making repeats harmless](#messaging-delivery/h-idempotency-making-repeats-harmless) covers inbox tables and idempotency keys properly.

## Event sourcing

### Event sourcing: The Simple Concept

Think of an old-fashioned **bank passbook**.

Every time you pay in or take out money, the bank prints **a new line** in the book: the date, what happened and the amount. Nobody ever rubs out a line. If the bank makes a mistake, it does not erase the wrong line; it prints a **correcting line** underneath. Your balance is not stored anywhere special. It is simply what you get when you add up every line from the top.

Because every line is kept, you can answer questions the balance alone never could: "Why did my balance drop on the 3rd?" "What did I have on 1 March?"

That is **event sourcing**: instead of storing only the **current state** of something (the balance), you store **every event that changed it** (the lines), in order, forever. The current state is calculated by reading the events from the start.

Where the analogy breaks: a passbook has one writer, the bank clerk. A block's stream has thousands of fans racing to write the next line at once, which is why "the next line number" becomes the lock.

| In the passbook | In event sourcing | At MelaPass |
|---|---|---|
| One customer's passbook | An **event stream**: all events for one thing | All events for **Block F** at the first Monsoon Beats London date |
| One printed line | One **event**, never changed | `SeatHeld`, `SeatReleased`, `SeatSold` for one seat in the block |
| The line number | The **sequence number** (or version) of the stream | 1, 2, 3 ... |
| Adding up the lines | **Folding** (or "rehydrating") the events into current state | "F12 is held by fan 5512; F07 is sold" |
| A correcting line | A **compensating event** | `SeatReleased` after a refund |
| The summary page at the front | A **snapshot** | "At line 200, these seats in Block F were held or sold" |
| Reprinting a passbook from the bank's records | **Replay** | Rebuild a read model from the first event |
| The bank's "new transactions" feed to your budgeting app | The **change feed** | Cosmos DB change feed on `seat-events` |

> **In plain English:** event sourcing stores the story, not just the ending. The ending is worked out by reading the story.

Why one stream per **block** and not one per seat? Because the rules MelaPass cares about span a block: "at most six seats per fan", "how many seats are left in Block F". Keeping a block's story in one passbook means one read answers those questions. A block is still small enough that two fans rarely write at the very same moment.

Compare the two ways of storing seat F12:

| Old way: current state only | Event sourcing: the whole story |
|---|---|
| `F12 · Sold` | 18 · `SeatHeld` F12 by fan 3307 at 10:00:05 |
| | 20 · `SeatReleased` F12, hold expired, at 10:10:05 |
| | 21 · `SeatHeld` F12 by fan 4410 at 10:10:20 |
| | ... and so on, every move, in order |

The left column is what Ganesh found on the day of the F12 complaint. The right column is what Sudhir wanted.

```mermaid
stateDiagram-v2
  [*] --> Available
  Available --> Held: SeatHeld
  Held --> Available: SeatReleased
  Held --> Sold: SeatSold
  Sold --> Available: SeatReleased after refund
  Sold --> [*]
```

Each seat inside the block has only three states, and the only way to move between them is to append one of three events. `SeatReleased` does double duty: it ends an expired hold, and, after a refund ([Chapter 4](#arch-serverless) runs the refund workflow), it puts a sold seat back on sale.

> **Boundary check:** event sourcing makes history **permanent**, not **correct**. A wrong event (a `SeatSold` for the wrong fan) stays in the stream for ever. You fix it with a new, compensating event, and every read model must understand the fix.

**Edge cases and exceptions:**

- **Rules that cross streams.** "At most six seats per fan" is checked inside one block's stream. A fan holding four seats in Block F and four in Block G at the same moment passes both checks. Either check again at payment, or keep a small per-fan stream for the limit.
- **Events someone must remember to write.** A hold expires only when something appends `SeatReleased`. If the timer that writes it stops, holds never expire and seats look held for ever. Alert on holds older than the hold time.
- **Streams that never end.** A block's stream for a sold-out show is finished. Close it when the event is over, instead of folding it for ever.

### Event sourcing: How It Works (The Flow)

Here is what happens when fan 5512 taps seat F12.

1. `booking-api` reads the **stream** for Block F from the Cosmos DB container `seat-events`. The stream ID is `monsoon-beats-london-d1:block-F`, and it is also the **partition key**, so the whole stream lives together and reads in one quick query.
2. It **folds** the events in sequence order into a small table of seats. For F12: `SeatHeld` makes it Held, `SeatReleased` makes it Available again, and so on. The last event in the stream is number 23, and the last one about F12 is a `SeatReleased`, so F12 is Available.
3. It checks the rules: "you can only hold an Available seat" and "at most six seats per fan". Both pass.
4. It **appends** a new event, `SeatHeld` for F12 by fan 5512, as **number 24**. The event's ID is `monsoon-beats-london-d1:block-F:24`. The event also carries the block's new "seats free" count, which saves readers from counting.
5. If another fan's request wrote number 24 a moment earlier, for any seat in the block, Cosmos DB **rejects** this write, because two items in the same partition cannot share an ID. `booking-api` reads the new event, checks F12 again and either tries number 25 or tells fan 5512, "Sorry, someone has just picked that seat."
6. If the write succeeds, the hold is real. The fan has ten minutes to pay (an illustrative hold time).
7. The **change feed** on `seat-events` reports the new event, in order for that stream. A **projector** reads it and updates the views that screens read, such as the seat map. In [Chapter 5](#arch-cqrs), the event page gets its own read model built in exactly this way.
8. When payment succeeds, `booking-api` appends `SeatSold`. If the hold expires instead, it appends `SeatReleased`.

```text
  seat-events  (partition: monsoon-beats-london-d1:block-F)
 +-----+--------------+------+-----------+----------+
 | seq | event        | seat | fan       | time     |
 +-----+--------------+------+-----------+----------+
 | 18  | SeatHeld     | F12  | 3307      | 10:00:05 |
 | 19  | SeatHeld     | F07  | 2290      | 10:00:09 |
 | 20  | SeatReleased | F12  | (expired) | 10:10:05 |
 | 21  | SeatHeld     | F12  | 4410      | 10:10:20 |
 | 22  | SeatSold     | F07  | 2290      | 10:11:02 |
 | 23  | SeatReleased | F12  | 4410      | 10:12:30 |
 | 24  | SeatHeld     | F12  | 5512 (4)  | 10:13:05 |
 +-----+--------------+------+-----------+----------+
        |  (2) fold, top to bottom
        v
  F12: Held by 5512      F07: Sold      ...
        |
        |  (7) change feed, in order
        v
 +----------------------+     +--------------------+
 | projector            | --> | seat map view      |
 | (background service) |     | "F12: Held"        |
 +----------------------+     +--------------------+
```

The table at the top is the passbook for one block, with F12's lines mixed in among other seats. Step (2) folds it, line by line, into today's answer: F12 is held by fan 5512, F07 is sold. Step (4) is the new line 24. Step (7) is the change feed carrying each new line to the projector, which keeps a ready-made answer for screens, so nobody has to fold streams on every page view.

Here is the fold in code. It is just a loop:

```csharp
// Work out the current state of every seat in a block by replaying its events in order.
Dictionary<string, SeatState> Fold(IEnumerable<SeatEvent> events)
{
    var seats = new Dictionary<string, SeatState>();
    foreach (var e in events.OrderBy(e => e.Seq))
    {
        seats[e.Seat] = e.Type switch
        {
            "SeatHeld"     => SeatState.Held,
            "SeatReleased" => SeatState.Available,
            "SeatSold"     => SeatState.Sold,
            _              => seats.GetValueOrDefault(e.Seat)   // unknown types are ignored
        };
    }
    return seats;   // seats never mentioned are Available
}
```

#### Three words you will hear: replay, snapshot, change feed

**Replay** means reading events from the start to build something again. Because events are never changed, you can throw away any read model and rebuild it from history. You can also build **new** read models that nobody thought of on day one, from data you already have.

**A snapshot** is a saved "summary page": the folded state at a given sequence number. Next time, you start from the snapshot and only fold the events after it. Snapshots are an optimisation for **long** streams, and a block stream gets long during a drop: every hold, release and sale in a 400-seat block lands in the same passbook, and popular blocks pass 3,000 events in the first hour (illustrative). Folding 3,000 events on every tap is slow and uses throughput for nothing. So `booking-api` saves a snapshot document for each block every 200 events, in the same partition, and the projectors skip anything whose type is "Snapshot". A snapshot is only a shortcut: if it is lost, you fold from the start and save a new one.

#### A snapshot, worked through

A popular block at 10:45 on drop day (illustrative): 2,610 events, snapshots every 200.

| | Without snapshots | With snapshots |
|---|---|---|
| What `booking-api` reads | Events 1 to 2,610 | The snapshot at 2,600, then events 2,601 to 2,610 |
| Items read per tap | 2,610 | 11 |
| If the snapshot is corrupt | n/a | Ignore it, fold from 1, save a new one |

The snapshot changes the **cost** of a read, never its **answer**. That's why it's safe to throw away.

**The change feed** is Cosmos DB's ordered list of changes to a container. You read it with the **change feed processor** library or an **Azure Functions Cosmos DB trigger**, and it remembers where each reader got to (in a small **lease** container). Two facts from the docs:

- The default mode is **latest version**, which shows the latest version of each changed item. Events are written once and never changed, so for events that means every one of them. It is a natural fit.
- An **all versions and deletes** mode exists for the NoSQL API (check the current docs for its status and limits). It needs continuous backup and only shows changes within the backup window, so it is not a way to replay years of history.

The change feed keeps the order **within one partition key value**: all of Block F's events arrive in order. It does not promise an order **across** blocks, and you should not need one.

> **Aha!** Event sourcing and pub/sub are not the same thing. The seat events are **private** to booking: they are the booking service's own database. Other services still learn about the world through **public** events like `OrderPlaced` on the `orders` topic. Keep private events private, so booking can change them without breaking anyone.

#### When the event store goes wrong

**Failure 1: two fans, one seat, same millisecond.** Both read the stream at number 23 and both try to write number 24. Cosmos DB accepts the first and rejects the second with a **409 Conflict**. This is **optimistic concurrency**: no locks, just "only one person can write line 24". The loser re-reads, sees F12 is now held and gets an honest answer. No seat is ever sold twice. If the two fans wanted **different** seats in the block, the loser simply writes line 25 instead, a few milliseconds later.

**Failure 2: a bug in the projector.** In month 13, a bug makes the seat map show some sold seats as "Held". The events are fine; only the view is wrong. Ganesh fixes the projector, builds a **new** copy of the view by reading the change feed from the beginning with a fresh lease, waits for it to catch up and then switches the screens across. Nobody touches the events. That is replay doing its job.

**Failure 3: the projector falls behind.** During a drop, the view may trail the events by a second or two. A fan might see F12 as Available and then get "someone has just picked that seat". That is eventual consistency again, and the append rule in step 5 keeps it **safe** even when the screen is a little stale.

> **Boundary check:** optimistic concurrency queues every write in a block behind "the next line number". At a few writes a second per block, conflicts are rare and cheap. At hundreds of writes a second to one stream, retries would climb steeply, and the fix is **smaller streams**, not a bigger database.

**Edge cases and exceptions:**

- **Snapshots in the fold.** Snapshot documents live in the same partition as the events. Leave them out of the events you pass to `Fold` (they have no `Seat`), and start the fold from the latest snapshot's state instead.
- **Retrying a 409 blindly.** After a conflict, `booking-api` must re-read and re-check before writing line 25. Retrying the same `SeatHeld` without re-folding could hold a seat someone else has just taken.
- **Two projectors, one name.** Change feed processors that share a lease container **and** a processor name split the work between them. That's how you scale one view; it's a surprise if you meant two separate views. Give each view its own processor name.

> **Mini-challenge:** a developer changes `TryAppendAsync` to use `UpsertItemAsync` instead of `CreateItemAsync`, "so a retry never throws". Two fans race for line 24 of Block F. What happens?

<details><summary>Answer</summary>

Both writes succeed. An upsert **replaces** an item with the same ID, so the second fan's line 24 silently overwrites the first. The first fan was told "you hold F12", but the stream no longer says so, and if they wanted different seats, one hold has simply vanished. The 409 was the whole safety mechanism; keep `CreateItemAsync`.

</details>

### Event sourcing: The Microsoft / Azure Stack

| Component in the flow | Azure service | Why this one | Alternative |
|---|---|---|---|
| Event store | **Azure Cosmos DB for NoSQL**, account `cosmos-melapass-prod-uks`, container `seat-events`, partition key `/streamId` (one stream per event and block) | Fast appends, unique IDs per partition for optimistic concurrency, built-in change feed | Azure SQL table with a unique `(StreamId, Seq)` index; a dedicated event store database |
| Writer | **Azure Container Apps** (`booking-api`) | Owns the seat rules and the streams | None: keep one writer |
| Change feed reader | **Change feed processor** as a background service in `booking-api`, with a `leases` container | Ordered per block, remembers progress | **Azure Functions** Cosmos DB trigger (MelaPass moves its event-page projector there in [Chapter 5](#arch-cqrs)) |
| Read models | Month 12: the seat map views. Month 15: `event-page-view` in Cosmos DB with **Azure Managed Redis** `redis-melapass-prod-uks` | Screens read ready-made answers; nobody folds on a page view | Azure SQL tables as read models |
| Public events | **Azure Service Bus** topic `orders` | Other services never read `seat-events` directly | Event Grid namespace topic |
| Identity | **Managed identity** with a Cosmos DB data-plane role | No account keys in code | Account keys (avoid) |

A few Cosmos DB facts that matter here, from the docs:

- A **logical partition** (all items with one partition key value) can hold up to **20 GB** and gets effectively up to **10,000 RU/s**. A block stream, even with every event of a season, stays far below the size limit, and the busiest block's writes during a drop stay well below the throughput limit. That is one reason "one stream per block" is a good partition key.
- Cosmos DB has five consistency levels. The default, **Session**, means a client always reads its own writes, which is what `booking-api` needs when it appends and re-reads.

```mermaid
flowchart LR
  FAN["Web and mobile apps"]
  BOOK["Azure Container Apps<br/>booking-api"]
  subgraph cosmos["Azure Cosmos DB cosmos-melapass-prod-uks"]
    SE["Container seat-events<br/>partition key streamId"]
    LEASE["Container leases"]
  end
  PROJ["Change feed processor<br/>inside booking-api"]
  VIEWS["Seat map views<br/>read models"]
  SB["Service Bus<br/>topic orders"]
  NEXT["Chapter 5<br/>event-page-view and Azure Managed Redis"]
  FAN -- "hold or buy seat" --> BOOK
  BOOK -- "append SeatHeld" --> SE
  SE -- "change feed" --> PROJ
  PROJ --> LEASE
  PROJ --> VIEWS
  SE -. "same change feed, later" .-> NEXT
  BOOK -- "OrderPlaced" --> SB
```

`booking-api` is the only writer to `seat-events`. The change feed processor reads new events in order and keeps the seat map views up to date. The dotted line is the future: in [Chapter 5](#arch-cqrs), the same change feed feeds the event page's own read model. The public `OrderPlaced` event still goes out on Service Bus, so no other service ever reads the event store.

#### Build it: append a seat event safely

This C# snippet uses `Microsoft.Azure.Cosmos` on .NET 10. The trick is the item ID: stream plus sequence number. Two writers cannot both create number 24.

```csharp
using System.Net;
using Microsoft.Azure.Cosmos;

public record SeatEvent(string id, string streamId, string EventId, string Block, string Seat,
                        string Type, string FanId, int Free, long Seq, DateTimeOffset At);

// Try to add the next line to a block's passbook.
async Task<bool> TryAppendAsync(Container seatEvents, string eventId, string block,
    long lastSeq, string seat, string type, string fanId, int freeAfter)
{
    string streamId = $"{eventId}:block-{block}";   // the partition key: one block, one partition
    long next = lastSeq + 1;
    var evt = new SeatEvent($"{streamId}:{next}",   // unique within the partition
        streamId, eventId, block, seat, type, fanId, freeAfter, next, DateTimeOffset.UtcNow);

    try
    {
        await seatEvents.CreateItemAsync(evt, new PartitionKey(streamId));
        return true;                 // we wrote line N+1
    }
    catch (CosmosException ex) when (ex.StatusCode == HttpStatusCode.Conflict)
    {
        return false;                // someone else wrote line N+1 first: re-read, decide again
    }
}
```

`CreateItemAsync` only creates; it never overwrites. That is what makes the conflict detection work. The `Container` comes from a `CosmosClient` built once at start-up with `DefaultAzureCredential`.

> **Boundary check:** Session consistency gives read-your-own-writes within one client session. A **different** `booking-api` replica may read a stream that's a moment behind. That's safe here: a stale read leads to an attempt at an old line number, which gets a 409, never a double sale. Correctness comes from the unique ID, not from the read.

**Edge cases and exceptions:**

- **Two items, one decision.** To append an event and its snapshot together, use a **transactional batch**, which is atomic within one partition key value. It can't span two blocks.
- **The wrong partition key.** One stream per **festival** would put a whole drop's writes on one logical partition, against its throughput ceiling. One per **block** spreads them out.
- **Folding costs request units.** Every fold is a read of the stream. Snapshots keep long streams cheap, so watch RU use per hold during a drop.

### Event sourcing: Real-World Use Case

**The seat ledger, and the F12 question answered.**

Nobody can rebuild the history of F12 from before month 12: that story was overwritten for good. But two weeks after the switch, support forwards an almost identical complaint from a fan at the **Monsoon Beats** Birmingham date. This time Pournima answers it in five minutes. She reads the block's stream and finds, for the fan's seat:

- `SeatHeld` by the fan at 10:00:12.
- `SeatReleased`, reason "hold expired", at 10:10:12.
- `SeatHeld` by another fan at 10:10:20.
- The card payment partner's success message for the first fan arrived at 10:10:40, 28 seconds after the hold expired.

The bug is not in booking at all. The card payment partner sometimes takes longer than the hold. Sudhir and Ganesh change the rule: before releasing an expired hold, `booking-api` checks with `payments-api` whether a payment is still in flight. (The full hold-pay-issue flow becomes a saga in [Chapter 8](#arch-data-workflow-patterns).)

The ledger then pays off in ways nobody planned:

- **Milind's abandoned-seat map.** By replaying every `SeatHeld` that was followed by `SeatReleased`, the team builds a heat map of seats that fans pick and then give up on. Front-row seats on the Monsoon Beats tour are held and released an average of nine times each during a drop. Milind changes the seat map to show prices before fans tap. Abandoned holds fall by a quarter (illustrative).
- **Ujwala's dispute pack.** When a fan disputes a charge, support can now send a timeline of every move their seat made. Ujwala says it is the first time she has trusted a database answer without asking an engineer to "double-check".
- **Rajendra's rebuild.** When the projector bug from month 13 appears, the view is rebuilt from the events in about 40 minutes, with the old one still serving fans until the switch.

**What it cost:** Ganesh estimates the seat ledger took three times as long to build as the old seats table. The team also had to learn folding, optimistic concurrency, snapshots, event versioning and the change feed. Sudhir is clear in the review: "We did this for **seats** because seats are disputed, raced for and audited. We are **not** doing it for venue addresses or fan profiles."

**Edge cases and exceptions:**

- **The heat map counts test holds.** Load tests and staff checks write real events too. Mark them (a test flag or a reserved fan range) so replays can leave them out.
- **Replays read every version.** A new projector replaying from the first event must understand every shape `SeatHeld` has ever had, not just today's.

**Elsewhere in industry:** most banks and payment ledgers work this way under the hood: an append-only list of transactions, with balances calculated from it, because "show me how we got here" is a legal requirement, not a nice-to-have.

> **Boundary check:** replay answers questions about what you **recorded**. The ledger showed what `booking-api` did and when. The late payment came from the partner's own messages, not from the stream. Event sourcing explains your own decisions, not everyone else's.

### Event sourcing: Trade-offs (Pros & Cons)

| Pros | Cons |
|---|---|
| A complete, trustworthy history of every change | Much harder to learn and build than a plain table |
| Answers "how did we get here?" for disputes, audits and debugging | Current state must be calculated or kept in a separate read model |
| New read models can be built later by replay | Read models are eventually consistent with the events |
| Optimistic concurrency stops races without locks | Busy streams see more conflicts and retries during spikes |
| Fits naturally with the change feed and pub/sub | Event formats are forever: changing them needs versioning |
| Append-only writes are fast and simple for the database | Storage grows forever; long streams need snapshots; deleting personal data is harder |

**Use it when:**

- The **history is part of the business**: money, seats, stock, anything people dispute or auditors ask about.
- Many users **race** for the same thing and you need clear, lock-free rules.
- You expect to want **new views of old data** later (reports, heat maps, fraud checks).
- The team has the **skills** and the time to learn it properly, and someone owns the event formats.

**Avoid it when:**

- The data is **simple** and nobody asks how it changed: profiles, settings, venue addresses. A normal table is cheaper and easier.
- You need **simple reporting** straight from the database with plain SQL and no read models.
- You must **delete personal data** on request and have no plan for it (for example, keeping personal details outside the events, or encrypting them per fan so the key can be thrown away).
- The team is new to events and the **deadline** is close: the **complexity** and **operations** cost (projections, replays, snapshots, versioning) will land at the worst time.
- **Latency** for reads must be instant everywhere and you are not ready to build and run read models.

#### Changing an event's shape, worked through

In month 14 (illustrative), Milind wants to know whether holds come from the app or the web site, so new `SeatHeld` events gain a `Channel` field. Thousands of old ones don't have it, and never will: events are never edited.

| | `SeatHeld` version 1 | `SeatHeld` version 2 |
|---|---|---|
| Fields | Seat, fan, seats free | Seat, fan, seats free, **channel** |
| What readers see | Channel "unknown" | Channel as written |

Three rules make this safe. **Add** fields; never rename or remove them. Put a **version number** on each event. And have readers turn an old shape into the new one as they read (often called **upcasting**), so the rest of the code sees one shape.

> **Boundary check:** versioning lets you **add** meaning, not **change** it. If `SeatReleased` quietly starts meaning "released or refunded", old readers misread new events. A new meaning deserves a new event type.

**Edge cases and exceptions:**

- **Erasure, done properly.** Keep only the fan ID in events and personal details in a profile store you can delete from. Or encrypt personal fields with a per-fan key, and delete the key on request: the events stay, unreadable. Take legal advice on what counts as erased for you.
- **Growth across years.** One block's stream is small, but every block of every show adds up. Archive closed streams to cheaper storage once the dispute window has passed.
- **An older projector meets a newer event.** A projector deployed before version 2 must ignore fields it doesn't know, not crash on them. Test old readers against new events before you publish them.

**Rule of thumb:** event-source the few things people argue about; store everything else the normal way.

> 🔗 **Deep dive:** [Pattern: Event Sourcing](#dp-cqrs-event-sourcing/h-pattern-event-sourcing) gives the strict version with boundaries, [Event sourcing: storing the story, not just the ending](#services-data/h-event-sourcing-storing-the-story-not-just-the-ending) shows it inside a microservices data design, and [Q24 on snapshots and event versioning](#dp-interview-senior/h-q24-event-sourcing-when-do-you-need-snapshots-and-how-do-you-version-events) covers the interview angle.

## Common mistakes

1. **Sending commands dressed as events.** An "event" called `SendTicketEmail` has one real listener and an instruction in its name. **Fix:** name events in the past tense for facts (`OrderPlaced`), and send real commands to a **queue** with one owner.
2. **Assuming each message arrives exactly once.** Service Bus delivers at least once, so a restart can mean a repeat. **Fix:** make every consumer idempotent, with a natural key or an inbox table, before it goes live.
3. **Trusting duplicate detection to do the consumer's job.** It only drops repeated **sends** within a time window. **Fix:** keep it on, and still make consumers idempotent.
4. **Forgetting the `$Default` rule.** A subscription with a new filter still receives everything if the catch-all rule is left in place. **Fix:** remove `$Default` when you add a filter, and keep subscriptions in Bicep so the rules are reviewed.
5. **Nobody watching the dead-letter queues.** Messages park there quietly for weeks. **Fix:** alert on any dead-letter count above zero, and give each subscription an owner who empties it.
6. **Showing "final" answers during eventual consistency.** "Here are your tickets" before the ticket exists causes support calls. **Fix:** design the screen for the gap ("on their way"), and update it when `TicketIssued` arrives.
7. **Event-sourcing everything.** Profiles, venue addresses and settings gain nothing from a history of events and cost three times as much to build. **Fix:** event-source only data people race for, dispute or audit.
8. **Letting other services read your event store.** Once another team reads `seat-events` directly, you can never change the seat event formats. **Fix:** keep private events private and publish small public events, like `OrderPlaced`, on the `orders` topic.

## Key takeaways

- **Events say what happened; commands ask for something to be done.** A message is just the envelope.
- Event-driven architecture removes waiting: the producer announces and moves on, and **a slow consumer only slows itself**.
- **Service Bus is registered post** (business messages), **Event Grid is a doorbell** (notifications, especially from Azure resources), **Event Hubs is a conveyor belt** (huge, replayable streams).
- **Pub/sub** means one announcement and a separate copy per subscription. Replicas inside one subscription **share** the work.
- At MelaPass, one `OrderPlaced` on the topic `orders` fans out to the `tickets`, `email`, `loyalty` and `analytics` subscriptions, and checkout no longer cares how slow any listener is.
- **Eventual consistency** means "correct soon". Design the user's screen for the few seconds in between.
- **Idempotent consumers** are not optional: reliable brokers deliver at least once.
- **Event sourcing** stores the story (`SeatHeld`, `SeatReleased`, `SeatSold`) and calculates the ending. It gives history, safe races and replay, at the cost of real complexity.
- In Cosmos DB, a stream-plus-sequence-number item ID gives **optimistic concurrency**, **snapshots** keep busy streams quick to read, and the **change feed** keeps read models up to date in order for each stream.
- Use the simplest tool that works: a direct call when you need an answer, a queue for one worker, a topic for many listeners, event sourcing only where history matters.

## Check yourself

1. Milind wants a message that tells `notify-worker` to send a reminder email to one fan. Is that an event or a command, and should it go on a topic or a queue?

<details><summary>Answer</summary>

It is a **command**: it asks one service to do one thing, and that service may fail or refuse. Send it to a **queue** that `notify-worker` owns. A topic is for facts that several listeners may want.

</details>

2. `notify-worker` runs three replicas on the `email` subscription. Why does a fan get one email, not three?

<details><summary>Answer</summary>

Inside one subscription, replicas are **competing consumers**. Service Bus gives each message copy to one replica at a time, under a lock. Copies multiply **across** subscriptions, not across replicas of the same subscription.

</details>

3. The loyalty handler added points twice for one order, even though duplicate detection is on. How?

<details><summary>Answer</summary>

The handler probably processed the message and then restarted before **completing** it. The lock expired and Service Bus **redelivered** the same copy. Duplicate detection only drops repeated **sends** by the publisher. The fix is an idempotent handler, for example using the order ID as the unique key of the points entry.

</details>

4. Two fans try to hold seat F12 at the same instant. With the seat ledger in `seat-events`, what stops both from succeeding?

<details><summary>Answer</summary>

Both read Block F's stream at sequence number 23 and both try to create an item with ID `monsoon-beats-london-d1:block-F:24`. Item IDs must be unique within a partition, so Cosmos DB accepts the first and returns **409 Conflict** to the second. The second request re-reads the stream, sees the seat is held and tells the fan. That is **optimistic concurrency**.

</details>

5. A bug in the projector has filled the read model with wrong seat states. The events are correct. How do you fix it without downtime?

<details><summary>Answer</summary>

**Replay.** Fix the projector, build a **new** read model by reading the change feed from the beginning with a fresh lease, let it catch up while the old one keeps serving, then switch the screens across. The events never change, so they are the source you rebuild from.

</details>

6. Milind's new `venue-feed` subscription on `orders` is created at 11:00. Will its consumer see the orders placed at 10:00 that morning?

<details><summary>Answer</summary>

No. A topic copies each message only into the subscriptions that exist when the message arrives. To give the venue feed earlier orders, replay them from the source of truth (`sqldb-booking`), not from the topic.

</details>

## Where to go deeper

- [Messages, events and commands: three kinds of letters](#services-messaging/h-messages-events-and-commands-three-kinds-of-letters): the same vocabulary, with more examples from the Services track.
- [The four Azure messaging services at a glance](#services-messaging/h-the-four-azure-messaging-services-at-a-glance): Service Bus, Event Grid, Event Hubs and Storage Queues side by side.
- [Three products, three promises](#messaging-choosing/h-three-products-three-promises): how to choose a broker by what it promises, not by its feature list.
- [Topics, subscriptions and the $Default trap](#messaging-service-bus/h-topics-subscriptions-and-the-default-trap): filters, actions and rules in depth.
- [Idempotency: making repeats harmless](#messaging-delivery/h-idempotency-making-repeats-harmless): idempotency keys, inbox tables and where to store "already processed".
- [Eventual consistency, explained to humans](#services-resilience/h-eventual-consistency-explained-to-humans): more ways to explain the gap to product managers and fans.
- [Pattern: Event Sourcing](#dp-cqrs-event-sourcing/h-pattern-event-sourcing): the strict, boundary-focused version, with its Azure and C# implementation.
- [Azure Service Bus](#azs-integration/h-azure-service-bus): production configuration, tiers and checklists.
- Next in this track: [Chapter 4 · Serverless architecture](#arch-serverless), where ticket PDFs, refunds and venue payouts move to Azure Functions.

## Sources

- Event-driven architecture style (Azure Architecture Center): https://learn.microsoft.com/azure/architecture/guide/architecture-styles/event-driven
- Publisher-Subscriber pattern: https://learn.microsoft.com/azure/architecture/patterns/publisher-subscriber
- Event Sourcing pattern: https://learn.microsoft.com/azure/architecture/patterns/event-sourcing
- Compare Azure messaging services: https://learn.microsoft.com/azure/service-bus-messaging/compare-messaging-services
- Service Bus queues, topics and subscriptions: https://learn.microsoft.com/azure/service-bus-messaging/service-bus-queues-topics-subscriptions
- Service Bus quotas and message sizes: https://learn.microsoft.com/azure/service-bus-messaging/service-bus-quotas
- Service Bus topic filters and actions: https://learn.microsoft.com/azure/service-bus-messaging/topic-filters
- Service Bus duplicate detection: https://learn.microsoft.com/azure/service-bus-messaging/duplicate-detection
- Service Bus dead-letter queues: https://learn.microsoft.com/azure/service-bus-messaging/service-bus-dead-letter-queues
- Event Grid, choose the right tier: https://learn.microsoft.com/azure/event-grid/choose-right-tier
- Event Hubs tiers compared: https://learn.microsoft.com/azure/event-hubs/compare-tiers
- Cosmos DB change feed: https://learn.microsoft.com/azure/cosmos-db/change-feed
- Cosmos DB change feed modes: https://learn.microsoft.com/azure/cosmos-db/nosql/change-feed-modes
- Cosmos DB partitioning overview: https://learn.microsoft.com/azure/cosmos-db/partitioning-overview
- Cosmos DB consistency levels: https://learn.microsoft.com/azure/cosmos-db/consistency-levels

