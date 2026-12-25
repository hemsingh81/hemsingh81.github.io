---
title: Chapter 3 · Event-driven architecture, pub/sub and event sourcing
track: Architecture Patterns on Azure
date: 2026-12-06
summary: How MelaPass stops booking-api from calling everyone, announces one OrderPlaced event through a Service Bus topic, and stores its seat ledger as a history of SeatHeld, SeatReleased and SeatSold events in Cosmos DB. Explained for beginners with examples, text diagrams, Azure reference designs and honest trade-offs.
---

It sells no tickets, and nobody needs it to buy one. One morning it gets a little slow, and thousands of fans can't pay. What is it? After this page, you can let a service announce what happened, send one message to many listeners, and keep a history that nobody can write over.

## Learning objectives

After reading this page, you'll be able to:

- Explain the difference between a message, a command and an event.
- Choose between Service Bus, Event Grid and Event Hubs.
- Explain how one event reaches many listeners with a topic.
- Describe how event sourcing stores every change.
- Choose when to call directly and when to announce an event.

## In short

In [Chapter 2](#arch-microservices), MelaPass split into small services. That solved one problem: one bug no longer took down everything. But a new problem stayed.

The services still talked to each other by direct calls. One service called the next and waited. That one called another and waited.

When one was slow, everyone behind it was slow too.

This chapter is about a different way to talk. A service **announces what happened**, and whoever cares reacts in their own time.

- This is **event-driven architecture**.
- Its most common form is **publish/subscribe**, where one announcement reaches many listeners.
- Its most powerful (and hardest) form is **event sourcing**, where the announcements *are* the database.

By the end:

- MelaPass's checkout will answer fans in under a second during a festival drop (a big ticket sale).
- Adding a new listener will need no change to the booking code.
- The seat ledger (record book) will remember every hold, release and sale that ever happened.

## Words you need

| Word | Simple meaning |
|---|---|
| Event | A fact: something that already happened |
| Command | A request to do something |
| Message | The envelope that carries an event or a command |
| Producer | The app that sends the message |
| Consumer | The app that receives the message and does the work |
| Broker | The server in the middle that stores and delivers messages |
| Queue | A line of messages where each one goes to one reader |
| Topic | A message place where each subscriber gets its own copy |
| Subscription | One subscriber's own queue of copies from a topic |
| Dead-letter queue | A side place for messages that keep failing |
| Idempotent | Safe to repeat. Doing it twice gives the same result. |
| Eventual consistency | Parts of the system match a little later, not at once |
| Stream | All the events about one thing, in order |
| Replay | Reading old events again from the start |
| Snapshot | A saved summary of the state at one point |

## The MelaPass moment

It is 10:04, the morning the **Monsoon Beats** tour goes on sale. A big screen in the operations corner shows checkout's latency (waiting time). The flat line has suddenly shot up. Suresh's phone buzzes, then buzzes again. The support inbox gets the same subject line forty times a minute: "Did my order go through?"

Nobody has touched checkout for weeks. The service that is in trouble is **loyalty points**, a small side project. So how did a side project stop thousands of people from paying? Let's go back a few weeks.

It is **month 12**, and MelaPass is part of the way through the split in [Chapter 2](#arch-microservices).

- `tickets-worker`, `notify-worker` and, this month, `payments-api` run on Azure Container Apps. Each owns its own data.
- `catalogue-api` follows in month 13 and `booking-api` in month 14.
- Checkout still runs inside the monolith (one big app). But Amit has already separated it as a booking module with its own tables.
- So this chapter calls it `booking-api`, and its database `sqldb-booking`, from the start. The code is the same before and after the move.

The team has already taken one step towards events. `booking-api` publishes `OrderPlaced` to the Service Bus topic `orders`. `tickets-worker` and `notify-worker` each read their own copy.

Then, in month 11, Mohan, the product manager, launched **loyalty points**. The analytics team also asked for one data row per order. The launch date was close.

The fastest way was two small direct calls from the monolith's checkout code. Amit, the lead developer, added them in one afternoon. It was a reasonable shortcut at the time.

So now, after `payments-api` says the card payment worked, `booking-api` does this before it replies to the fan:

1. Publish `OrderPlaced` to the `orders` topic, for tickets and email.
2. Call the loyalty service to add points, and **wait**.
3. Call the analytics endpoint to write a row, and **wait**.

Then the **Monsoon Beats** tour goes on sale.

At 10:00, the first London date opens. In the first ten minutes, 18,000 fans place orders (all numbers in this track are illustrative). At 10:04, the loyalty service's small database is overloaded.

- A call that normally takes 120 milliseconds now takes 6 seconds.
- `booking-api` waits for it every time.
- Checkout's slowest responses go from under a second to 8 seconds.
- Fans see a loading spinner, think it is broken and press **Pay** again.
- Support spends two days answering "did my order go through?".

Suresh, who is on call, writes in the incident channel: "The **loyalty** service was slow. Why did that make *checkout* slow?"

That is the right question.

The next morning, Mohan adds more pressure. "For the next Diwali on the Common drop, I want a text message to fans and a live feed to the venue. Can we add two more calls?"

Every new call means changing and redeploying `booking-api`. It is the most important service in the company, and this is the middle of a sales season.

Arjun, the principal cloud architect, draws two pictures on the whiteboard:

- On the left, a waiter walks to the kitchen, the bar, the till and the manager before coming back to your table.
- On the right, a waiter pins your order on the kitchen rail and comes straight back.

"We stopped halfway," he says. "`booking-api` already **announces** that an order was placed. For tickets and email, that works. For loyalty and analytics, it **delivers** the news by hand and waits. Everyone who cares should take it from the topic."

Then a second problem arrives in the same week.

A fan held seat **F12** at that first **Monsoon Beats** London date, paid, and got an error. Ten minutes later, the seat was sold to someone else. The fan was charged and later got a refund. They are very angry, and that is fair.

Support asks a simple question: "Who held F12, and when?"

Amit opens the seats table. It has one row: `F12 | Sold`. That is all it knows. Every hold, release and retry was written over. The history is gone.

"It's a bank balance with no passbook," Arjun says. "You can see what you have. You can't see how you got there."

Neha, the junior developer, asks what everyone is thinking: "Why not just add logging?"

"Logging helps you debug," says Arjun. "But a log is a diary someone *might* write. We need a ledger that the system *must* write. And the only way to change a seat is to add a line to it."

So this chapter has three parts:

- **Event-driven architecture**: the general idea of announcing facts instead of making calls.
- **Publish/subscribe**: the full `OrderPlaced` fan-out (one message to many) that fixes the Monsoon Beats checkout.
- **Event sourcing**: the seat ledger that remembers every change to F12.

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

The left side is the Monsoon Beats checkout. Tickets and email are already announced. Loyalty and analytics are called directly, and the slowest call decides how long the fan waits.

The right side is where this chapter ends: one announcement, and four listeners that each work at their own speed.

## Event-driven architecture

In this design, parts of a system tell each other **what happened**. They use a shared place in the middle, called a **broker**. Nobody stands and waits for the others.

> [!IMPORTANT]
> Messages can arrive twice or out of order. Every consumer (receiver) must be able to handle that safely.

### Event-driven architecture: The Simple Concept

Think of a **busy restaurant kitchen**.

A waiter takes your order and writes it on a ticket. They do not take the ticket to the grill chef and wait, then to the salad station and wait, then to the dessert station.

They pin the ticket on the **rail** above the kitchen counter and go back to the dining room. Each station reads the rail and does its part.

When the grill is busy, the grill gets behind for a minute. But the waiter keeps serving tables, and the salad station keeps making salads.

That is the whole idea of **event-driven architecture**.

| In the kitchen | In software | At MelaPass |
|---|---|---|
| The order ticket | An **event** or **message** | `OrderPlaced` |
| The waiter who pins the ticket | The **producer** (or publisher) | `booking-api` |
| The rail above the counter | The **broker** | Azure Service Bus |
| The grill, salad and dessert stations | **Consumers** (or subscribers) | tickets, email, loyalty, analytics |
| "Table 12 ordered" | A **fact** about the past | "Order 7781 was placed" |
| "Grill, cook a steak" | A **command** to one station | "Issue ticket for order 7781" |

In a kitchen, a ticket is read once, by a station that is open. But a software station may be closed for an hour, or get the same ticket twice. So the broker must store tickets safely, and every station must handle repeats.

#### Messages, commands and events

People often mix up these three words. Here is the simple version.

- A **message** is any envelope that one program sends to another through a broker. It has a body (the data) and some labels outside (an ID, a type, a time). "Message" says nothing about *what kind* of thing is inside. Commands and events are both messages.
- A **command** is a request to **do something**. It goes to one handler. It is written as an instruction (`IssueTicket`, `SendEmail`). The handler may say no. Example: "Please issue the ticket for order 7781." If the ticket service cannot do it, the command failed.
- An **event** says that **something already happened**. It is written in the past tense (`OrderPlaced`, `PaymentCaptured`, `SeatSold`). It is not sent to anyone in particular. Nobody can refuse it, because it is history. Example: "Order 7781 was placed at 10:00:03." Anyone who cares may react.

> **In plain English:** a command says "please do this". An event says "this happened". A message is the envelope that carries either one.

"So `OrderPlaced` tells `tickets-worker` to make a ticket," says Neha.

"No, it only says what happened," says Arjun. "`tickets-worker` decides what to do with it. And `booking-api` doesn't even know who listens."

That changes who depends on whom.

- When `booking-api` sends commands (`IssueTicket`, `SendEmail`, `AddPoints`), it must know every service that needs to act. To add a new one, you change `booking-api`.
- When `booking-api` publishes one event (`OrderPlaced`), it knows nothing about who listens. To add a new listener, you never change `booking-api`.

> **Aha!** Name events in the past tense. Name commands as orders. If you write an event called `SendWelcomeEmail`, it is really a command with an event's name. Only one service will ever want it.

Here are four messages from a drop day, sorted:

| Message | Kind | Why |
|---|---|---|
| `OrderPlaced` | Event | A fact. Four teams care. Nobody can refuse it. |
| `IssueTicket` for order 7781 | Command | One owner, and it can fail |
| `PaymentDeclined` | Event | A fact, even though it is bad news |
| `RecalculateSeatMap` | Command | An instruction, even if it sounds like an event |

#### Producers, consumers and brokers

- A **producer** creates events and gives them to the broker. It does not wait for anyone to process them. Here it is `booking-api`.
- A **consumer** receives events and does something useful. It can be slow or offline for a while without stopping the producer.
- A **broker** sits in the middle. It keeps events safe and hands them out, like the kitchen rail or a post office sorting room.

On Azure, the brokers are Service Bus, Event Grid and Event Hubs.

#### Three Azure brokers, three everyday objects

Azure has three main services for moving events and messages. Beginners often pick the wrong one because they sound alike. Think of three everyday objects instead.

| Service | Everyday object | What it is for | MelaPass uses it for |
|---|---|---|---|
| **Azure Service Bus** | **Registered post** | Important business messages that must not be lost. Every message is tracked and confirmed. It is tried again if it fails, and moved to a dead-letter queue if it keeps failing. Has queues (one reader) and topics (many readers). | The `orders` topic, and later the `waiting-room` queue |
| **Azure Event Grid** | **A doorbell** | Short "something happened" notices, pushed to whoever subscribed. Very good for reacting to things Azure does itself, such as a file arriving in storage. It rings. It does not carry the parcel. | A system topic on the storage account: "a new seat-map file was uploaded" |
| **Azure Event Hubs** | **A conveyor belt** | A fast, ordered stream of a huge number of small facts. Many readers can read at their own speed and **rewind** (go back). Built for telemetry (usage data) and clickstreams (click data), not for jobs. | Clickstream from the web and mobile apps into `evhns-melapass-prod-uks` |

> 🔗 For a longer tour of the same three services and a fourth (Storage Queues), see [The four Azure messaging services at a glance](#services-messaging/h-the-four-azure-messaging-services-at-a-glance). This chapter stays at beginner level.

> **Boundary check:** events separate two things. **Time**: the producer does not wait. **Knowledge**: it does not know who listens. They do not separate **data shape**. Every consumer depends on the fields in `OrderPlaced`. If you rename one, you break listeners you can't see. Treat a public event like a public API.

**Edge cases and exceptions:**

- **An event with too little in it.** If it only says "Order 7781 placed", every consumer must call `booking-api` back for details. At a drop, that is four call-backs per order, and the tie between services is back. Include the IDs, counts and times that consumers need.
- **An event with too much in it.** Card details or a fan's address in `OrderPlaced` reach every subscriber, including the analytics loader. Keep personal and payment data out. Let the few who need it ask the owner.
- **A broker chosen by habit.** Clicks on Service Bus, or orders on Event Hubs, both look fine on a slide. The first fails because of volume. The second fails because it has no retry or dead-letter for each message.

### Event-driven architecture: How It Works (The Flow)

One ticket order after the change. Count the steps for which the fan has to wait.

1. A fan presses **Pay** in the mobile app. The request reaches `booking-api`.
2. `booking-api` asks `payments-api` to take the payment. This stays a direct call, because the fan must know now if the card worked.
3. The payment succeeds. `booking-api` saves the order in its own database, `sqldb-booking`.
4. `booking-api` publishes one event, `OrderPlaced`, to the Service Bus topic `orders`. Service Bus confirms that it has stored the event safely.
5. `booking-api` replies to the fan: "Order confirmed. Your tickets are on their way." Total time: well under a second.
6. Service Bus gives a copy of `OrderPlaced` to each interested consumer: tickets, email, loyalty and analytics.
7. Each consumer does its job in its own time. When it finishes, it tells Service Bus "done", and Service Bus deletes that copy.
8. Some consumers publish new events of their own. For example, the ticket service publishes `TicketIssued` once the ticket exists. Others can react to that.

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

Read it from the top. The fan waits only for steps (1) to (5): the request, the payment, the save, the publish and the reply.

Everything below the Service Bus box, steps (6) to (8), happens after the fan already has an answer. A slow loyalty service or email partner can no longer hold up checkout, because checkout does not wait for any listener.

#### One order, timed

The same flow with times (illustrative numbers):

| Steps | What happens | Time from the tap |
|---|---|---|
| (1) to (2) | Request arrives. `payments-api` takes the card payment. | 0 to 350 ms |
| (3) and (4) | Order saved. Service Bus confirms `OrderPlaced` is stored. | about 390 ms |
| (5) | The fan sees "Order confirmed" | about 400 ms |
| (6) and (7) | Loyalty adds 120 points | about 0.5 s, or 7 minutes if loyalty is down |
| (6) to (8) | Ticket issued, `TicketIssued` published | about 2 s |
| (6) and (7) | Email delivered by the partner | seconds, or many minutes if throttled (slowed by the partner) |

Before the change, the loyalty and analytics calls were inside the fan's 400 ms. At 10:04, loyalty alone added 6 seconds. Now the loyalty row can say "7 minutes", and the fan's row still says 400 ms.

#### Eventual consistency, explained with a coffee shop

You pay for a coffee by card. The till says "approved" at once. But your banking app might not show the payment for a few seconds, or even a few minutes. For that short time, the till and your bank disagree. Nobody worries, because you know they **will** agree soon.

That is **eventual consistency**: different parts of a system may not match for a short time. They catch up on their own, usually within seconds.

Your bank always catches up, because the card network guarantees it. But a broken consumer, or a message stuck in a dead-letter queue, may never catch up without a person. "Eventually" needs an alert.

> **In plain English:** eventual consistency means "correct soon", not "correct right now".

At MelaPass, after step (5), the order exists. But for a few seconds the ticket may not exist, the email has not arrived, and the loyalty points are not on the fan's account yet. That is fine, **as long as the app says so honestly**.

Pooja, the mobile developer, changes the confirmation screen. It said "Here are your tickets". Now it says "Order confirmed. Your tickets will appear here in a moment", with a small spinner that turns into the ticket when `TicketIssued` arrives.

> **Watch out!** Eventual consistency is a product decision, not only a technical one. For every screen, ask "what will the fan see during those seconds?" If the answer is "a wrong number that looks final", fix the screen, not the broker.

#### How long is "eventually" at MelaPass?

Each listener has its own normal lag (delay), and its own honest message (illustrative numbers):

| Listener | Normal lag | What the fan sees meanwhile |
|---|---|---|
| Tickets | about 2 seconds | "Your tickets will appear here in a moment" |
| Loyalty | under a second | "Points on their way" |
| Email | a few seconds | Nothing. Nobody expects email at once. |
| Analytics | up to a minute | Nothing. Only staff see it. |

Write a lag budget like this for every listener. It shows that one shared "older than five minutes" alert is too loose for tickets, and too noisy for analytics.

#### When events go wrong

**Failure 1: a consumer is down.** The loyalty service crashes at 10:02 during a drop. With direct calls, every checkout would fail or wait. With events, nothing happens to checkout.

Service Bus keeps the `OrderPlaced` copies for loyalty safely in its subscription. When the loyalty service restarts at 10:09, it works through the backlog (waiting messages). Fans see their points a few minutes late. Nobody is woken up.

**Failure 2: a message that can never succeed.** One `OrderPlaced` has a broken loyalty member number. The loyalty consumer tries, fails and tries again. There is a set number of tries (Service Bus calls this the **max delivery count**). After that, Service Bus moves the message to a **dead-letter queue**: a side place for messages that need a person.

The other messages keep flowing. Suresh gets an alert, fixes the member number and sends the message again.

**Failure 3: the broker itself cannot be reached.** If `booking-api` cannot publish `OrderPlaced` in step (4), it must not act as if all is well. The simplest safe answer for a beginner is to fail the request and let the fan try again.

The advanced answer is the **transactional outbox**. It saves the order and the event in one database transaction, and publishes later. That is in [Chapter 8](#arch-data-workflow-patterns).

**Failure 4: events in the wrong order.** Suppose a fan cancels a minute after buying, and `booking-api` publishes `OrderCancelled`.

1. The loyalty handler's first try at `OrderPlaced` failed, so that message went back on the subscription.
2. `OrderCancelled` is handled first. There is nothing to remove yet.
3. Then `OrderPlaced` is tried again. It adds 120 points for an order that no longer exists.

The fix is in the consumer. It remembers the latest state for each order ID. It ignores a late `OrderPlaced` for an order already marked cancelled. When one order's messages must stay in order, Service Bus **sessions**, with the order ID as the session ID, do it for you.

> **Boundary check:** checkout no longer waits for **consumers**, but it still waits for **the broker**. Step (4) is a synchronous (wait for reply) call to Service Bus. So if the namespace is slowed or cannot be reached, checkout feels it. Events move the dependency. They don't remove it.

**Edge cases and exceptions:**

- **Publish works, but the reply is lost.** The fan's phone signal drops after step (4). The order exists and the event is sent, but the fan sees an error and presses **Pay** again. `booking-api` must recognise the repeat (with an idempotency key on the request). If not, the fan is charged twice.
- **Save works, publish fails.** The order is in `sqldb-booking`, but no ticket will ever be issued. This is the dual-write (two separate writes) gap that the outbox closes.
- **An action outside your database.** `notify-worker` gives the email to the partner, then crashes before completing the message. The message is delivered again, and a second email is sent. Record what was sent, or give the partner an idempotency key if it accepts one.

> **Mini-challenge:** Mohan wants the confirmation screen to show the fan's **new loyalty balance**. "It's one number. Can't `booking-api` just include it?" Say what happens at the next drop if you agree, and suggest something better.

<details><summary>Answer</summary>

To include the balance, `booking-api` must wait for loyalty to add the points. That puts loyalty back inside the fan's wait. It is the Monsoon Beats London checkout again: when loyalty slows, checkout slows.

Better: show "about 120 points on their way", worked out from the order total and a published points rule. Let the loyalty screen show the confirmed balance after `PointsAdded` (or the loyalty handler's own update) arrives.

</details>

### Event-driven architecture: The Microsoft / Azure Stack

| Component in the flow | Azure service | Why this one | Alternative |
|---|---|---|---|
| Producer (`booking-api`) | **Azure Container Apps** in `cae-melapass-prod-uks` | MelaPass's services have run here since [Chapter 2](#arch-microservices) | Azure App Service, AKS |
| Business events and commands | **Azure Service Bus**, namespace `sb-melapass-prod-uks` | Tracked delivery, retries, dead-letter queues, topics to send to many | Event Grid namespaces (Standard tier) for lighter pub/sub |
| "A file arrived" notices | **Azure Event Grid** system topic on `stmelapassproduks` | Azure raises blob (file) events for free. You only subscribe. | Checking the storage account again and again (slow and wasteful) |
| Clickstream from apps | **Azure Event Hubs**, namespace `evhns-melapass-prod-uks` | Huge volumes, ordered within each partition (part of the stream), can be replayed | Kafka that you run yourself |
| Consumers | **Azure Container Apps** (`tickets-worker`, `notify-worker`) and later **Azure Functions** | Add copies based on queue length. Can scale to zero when idle. | AKS with KEDA |
| Monitoring | **Application Insights** `appi-melapass-prod-uks`, **Log Analytics** `log-melapass-prod-uks` | Follows one order across producer, broker and consumers | Any OpenTelemetry back end |
| Identity | **Managed identity** with **Microsoft Entra ID** | No connection strings or keys in code | Shared access signatures (avoid) |

A few facts from the Azure docs:

- **Service Bus** has three tiers (price levels): Basic, Standard and Premium. Basic has no topics, so it cannot do the fan-out in the next section. The maximum message size is 256 KB on Standard. On Premium it is 1 MB by default, and up to 100 MB per entity over AMQP.
- **Event Grid** has two tiers. **Basic** covers custom topics and system topics with push delivery. **Standard** adds namespaces, an MQTT broker and pull delivery.
- **Event Hubs** has four tiers: Basic, Standard, Premium and Dedicated.

#### Three new jobs, three brokers

A good test of the post, doorbell and conveyor-belt idea is a new request. Three of these reached the team in month 13 (illustrative):

| New job | Broker | Why this one |
|---|---|---|
| Venue scanners report "gate 3: 412 scans a minute" every second | **Event Hubs** | A stream of small facts, read by several dashboards, worth replaying after the show. No single reading matters. |
| Support tools ask for "refund order 7781" | **Service Bus queue** | A command with one owner. It must not be lost, and must be dead-lettered if it can't succeed. |
| An organiser uploads a new seat-map file | **Event Grid** system topic | Azure raises the event for free. The doorbell rings, and the file stays in storage. |

Ask which promise you need: never lose it, tell me it happened, or keep a stream I can replay. If you can't say, you are not ready to pick a broker.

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

Follow one order, one new file and one click. Each of them takes a different broker:

- Service Bus carries business events from `booking-api` to the workers.
- Event Grid rings the doorbell on `catalogue-api` when a venue uploads a new seat-map file to the storage account.
- Event Hubs takes the very large flow of clicks from the apps.
- Application Insights watches all of it.

#### Build it: publish an event from booking-api

This C# code (on .NET 10, using the `Azure.Messaging.ServiceBus` and `Azure.Identity` packages) publishes `OrderPlaced` with no keys in the code.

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

Notice three things:

- The client uses `DefaultAzureCredential`. So in Azure it signs in with the container app's managed identity. That identity needs the **Azure Service Bus Data Sender** role on the topic.
- The `MessageId` is built from the order ID. So a retry creates the same ID.
- The API returns **202 Accepted** with honest wording, because the tickets are not ready yet.

In a real service, you would create the sender once and reuse it. Here it is created inside the request to keep the code short.

> **Boundary check:** managed identity removes secrets, not permission mistakes. Give **Azure Service Bus Data Sender** on the `orders` topic, not on the whole namespace. If not, one bug can publish to any queue MelaPass owns.

**Edge cases and exceptions:**

- **Works on your laptop, fails in Azure.** On your laptop, `DefaultAzureCredential` signs in as **you**, and you may have rights that the app's identity does not. Test the role assignment in a real environment. Many teams use `ManagedIdentityCredential` directly in production, so start-up does not try several credential types one after another.
- **A message over the size limit** (256 KB on Standard) fails when you send it, not at the consumer. Send a reference (a link to the data) instead: the claim check pattern in [Chapter 8](#arch-data-workflow-patterns).
- **Event Grid retries too.** A system-topic subscriber may be down. Then it gets the event again later, within Event Grid's retry window (check the current docs for its schedule). So `catalogue-api` must handle a repeated "seat map uploaded".

### Event-driven architecture: Real-World Use Case

**The live drop dashboard.**

Mohan wants to watch a drop while it happens: how many fans are on the event page, how many reach checkout, and where they give up.

Before month 12, the web app wrote a row to Azure SQL for every click. During the Monsoon Beats drop, that was 40,000 inserts a minute into the same database that takes orders. Amit found that the clickstream table was the second-busiest thing in `sqldb-melapass`.

Neha asks, "Why not just put the clicks on the `orders` topic too? We already have Service Bus."

Arjun shakes his head. "You don't send every footstep by registered post. Clicks are a conveyor belt: millions of tiny items, in order, that you may want to watch again. That is Event Hubs."

The team makes three changes:

1. The web and mobile apps send click events (`page_viewed`, `seat_map_opened`, `checkout_started`) to Event Hubs in `evhns-melapass-prod-uks`. The partition key is the session ID. So each fan's clicks stay in order, and a drop's traffic spreads across all partitions. (If they partitioned by event, a whole drop, thousands of clicks a second, would go to one partition and hit its speed limit.)
2. A small consumer reads the stream, counts clicks per minute and writes the totals to a dashboard.
3. Event Hubs keeps events for a set time (retention period). So the analytics team can **rewind** the stream after a drop and run new reports on the same clicks.

**The outcome** (illustrative numbers): at the next big drop, the **Monsoon Beats** Birmingham date, about 25,000 fans arrive in the first minute.

- The clickstream reaches about 3,000 events a second.
- Azure SQL's load from clicks drops to zero.
- Checkout's database time falls by roughly a third.
- Mohan watches the funnel (the steps from page to payment) live. He sees that fans on one phone model leave at the seat map. Pooja fixes it before the next drop.

> **Why Event Hubs for the clicks, and not Service Bus?** A drop brings about 3,000 small events a second, and several teams want to read them. One Event Hubs unit takes 1,000 events a second, and each reader keeps its own place. A Service Bus queue settles every message alone, which is right for orders and too much work for clicks. **I'd change when** each event is a job that must not fail. [Duel in detail](#why-events/h-event-hubs-or-service-bus)

**Elsewhere in industry:** most ride-booking apps do the same. The phone streams location updates into an event stream. Trip bookings, which must never be lost, go through a reliable message queue. Two kinds of data, two kinds of broker.

> **Boundary check:** "rewind" has a limit. Event Hubs keeps events only for its retention period, which depends on the tier (check the current docs). To replay last year's drops, turn on **Event Hubs Capture**, which writes the stream to storage as files.

**Edge cases and exceptions:**

- **One hot partition.** Partitioning by event keeps a drop's clicks in order, but sends them all to **one** partition. A partition's speed has a limit (check the current docs for your tier). If one drop grows past it, use the fan session as the key instead. Order for each fan is what a funnel needs.
- **Counted twice.** Producers can send again after a timeout, so a dashboard may count a click twice. That is fine for a funnel chart. Never use it for billing.

### Event-driven architecture: Trade-offs (Pros & Cons)

| Pros | Cons |
|---|---|
| A slow or broken consumer no longer slows the producer | Data does not match for a short time (eventual consistency) |
| New listeners can be added without changing the producer | Harder to follow one request from start to end without good tracing |
| Each consumer scales on its own, based on its own backlog | Messages can arrive twice or out of order. Consumers must handle it. |
| The broker takes in sudden peaks and lets consumers work steadily | One more piece of infrastructure to run, secure and pay for |
| Teams work more independently | Testing is harder: "it worked" may mean "it will work in five seconds" |
| Failed work waits safely in dead-letter queues | Someone must watch and empty the dead-letter queues |

**Use it when:**

- One action has several **follow-up jobs** that the user does not need to wait for (emails, points, reports).
- Parts of the system have very **different speeds** or **different busy times**, and you want a buffer (waiting space) between them. For example, checkout answers in 400 ms, and the email partner may need many minutes.
- You expect to **add new reactions** later without touching the first service. For example, Mohan's text messages and the live feed for the venue.
- You have **sudden traffic peaks**, like a ticket drop, and want work to wait in line instead of failing.
- Your team is ready to learn about retries, duplicates and tracing (**team skills**).

**Avoid it when:**

- The user **needs the answer right now** to continue, like "was my card accepted?" Use a direct call.
- The system is **small and simple**, with one team and one database. A function call in a monolith is cheaper and easier to debug.
- You **cannot accept** even a few seconds of mismatched data on a screen, and you cannot change the screen.
- Nobody will own **operations**: alerts, dead-letter queues and tracing. Events without operations become lost events.
- **Cost** matters more than separation at your size. A broker is cheap at low volume, but never free. Premium tiers mean you pay for capacity even if you don't use it.

"Can we have the left column without the right one?" asks Sunita.

"It's the other way round," says Arjun. "A team adds a broker, but no tracing, no dead-letter alerts and no idempotent consumers. Then it keeps the whole right column and loses most of the left."

**Rule of thumb:** call directly when you need an answer. Announce an event when others only need to know.

> **Mini-challenge:** sort these four MelaPass actions into "direct call" or "event". (a) Checking a seat is free before holding it. (b) Sending a receipt email. (c) Updating the organiser's sales dashboard. (d) Telling the fan their card was declined.

<details><summary>Answer</summary>

Direct calls: (a) and (d), because the fan can't continue without the answer.

Events: (b) and (c), because nobody is waiting, and a few seconds of delay is fine.

Note that (d) is also a good **event** for other listeners (`PaymentDeclined` for fraud checks). Publish it **after** the fan has their answer.

</details>

> 🔗 **Deep dive:** [Messages, events and commands: three kinds of letters](#services-messaging/h-messages-events-and-commands-three-kinds-of-letters) explains the words in more detail. [Three products, three promises](#messaging-choosing/h-three-products-three-promises) explains how to choose a broker. [Azure Event Hubs](#azs-integration/h-azure-event-hubs) covers production settings.

## Publish/subscribe

One announcement reaches many listeners, and each gets its own copy. You add a new listener without changing the sender.

### Publish/subscribe: The Simple Concept

Think of a **magazine subscription**.

The magazine is printed once. The publisher does not phone each reader to read it aloud. It gives the issue to a delivery centre. Every subscriber gets **their own copy** in **their own letterbox**.

One reader reads it the same day. Another leaves it on the floor for a week. Neither affects the other. When a new reader signs up, the publisher does not change how it prints. The delivery centre just adds one more address.

Some readers only want one part. A sports fan asks for "the sports section only", and the delivery centre sends just that.

That is **publish/subscribe**, or **pub/sub**. A publisher announces something once. A broker delivers a separate copy to every subscriber who signed up for it.

But a magazine arrives once, and Service Bus may deliver the same copy twice. And a subscription that nobody empties keeps growing until it reaches its limits.

| In the magazine world | In software | At MelaPass |
|---|---|---|
| The publisher | **Publisher** (a producer) | `booking-api` |
| One issue of the magazine | One **event** | One `OrderPlaced` |
| The delivery centre | A **topic** on the broker | Service Bus topic `orders` |
| A subscriber's own letterbox | A **subscription** (its own private queue) | `tickets`, `email`, `loyalty`, `analytics` |
| The reader | A **subscriber** (a consumer) | `tickets-worker`, `notify-worker`, the loyalty handler, the analytics loader |
| "Sports section only" | A **subscription filter** | "Only orders from loyalty members" |
| A new reader signs up | A new subscription | No change to `booking-api` |

> **In plain English:** pub/sub means "say it once, and everyone who signed up gets their own copy".

#### Queue or topic? The difference that confuses everyone

Service Bus has two forms. To choose, ask one question: does anybody else need this message too?

- A **queue** is one inbox. Each message is read by **one** reader. If you run three copies of a worker on one queue, they **share** the work. Each message goes to one of them. This is called **competing consumers**, and it is how you go faster.
- A **topic** is a delivery centre with several letterboxes (subscriptions). Each subscription gets **its own copy** of every message. Inside one subscription, readers compete again, just like a queue.

So at MelaPass, when 18,000 `OrderPlaced` events arrive in ten minutes:

- Each of the four subscriptions receives all 18,000 copies.
- Inside the `email` subscription, three copies (replicas) of `notify-worker` share those 18,000 emails. A fan gets one email, not three.

> **Aha!** A topic multiplies messages *across* subscriptions. Replicas divide them *inside* one subscription. If a fan gets three emails, you probably connected three different subscriptions to the same worker, instead of three replicas to one subscription.

#### Counting the copies

One London drop, ten minutes, 18,000 orders (illustrative), with 40% of fans in the loyalty scheme:

| Subscription | Filter | Copies stored |
|---|---|---|
| `tickets`, `email`, `analytics` | Everything | 3 × 18,000 = 54,000 |
| `loyalty` | Members only | 7,200 |
| **Total** | | **61,200 copies of 18,000 events** |

Each copy is a few hundred bytes, so the total is tens of MB. That is very small. The lesson is the multiplier. Every new subscription adds a full copy of the stream. For example, a listener for text messages would add another 18,000 copies. The filter stops `loyalty` from storing 10,800 messages that it would only throw away.

> **Boundary check:** a topic copies each message into the subscriptions that exist **when it arrives**. A subscription created at 10:05 gets nothing from 10:00. Pub/sub does not remember the past. A new listener that needs history must replay from the source (the order database or an event stream).

**Edge cases and exceptions:**

- **A filter on a property nobody sets.** Filters read application properties (labels on the message), not the body. If a new version of `booking-api` forgets `hasLoyaltyId`, the loyalty subscription receives nothing, with no error. Alert when a subscription's incoming count drops to zero during a drop.
- **Replicas working side by side lose order.** Three `notify-worker` replicas send emails at the same time. So order 7782's email can arrive before 7781's. That is fine for email. When one fan's messages must stay in order, use Service Bus **sessions** with the fan ID as the session ID.
- **Quotas (limits).** A topic has limits on subscriptions and on filter rules (check the current docs). A "one subscription per venue" design for thousands of venues can hit them. Use one subscription and sort inside the consumer.

### Publish/subscribe: How It Works (The Flow)

Here is how one `OrderPlaced` reaches everyone, one step at a time.

1. `booking-api` publishes one `OrderPlaced` message to the topic `orders` on `sb-melapass-prod-uks`. It sets `MessageId` to `OrderPlaced-7781`. It adds a label (an **application property**) `hasLoyaltyId = true`, because this fan is a loyalty member.
2. Service Bus checks each subscription's **filter rule**. The `tickets`, `email` and `analytics` subscriptions accept everything. The `loyalty` subscription only accepts messages where `hasLoyaltyId = true`. This one matches.
3. Service Bus stores a copy in each matching subscription. That is four copies of one event.
4. Each consumer receives its copy with a **lock**. A lock is a short loan that says "this one is mine for now". While it is held, no other replica gets the same copy.
5. The consumer does its work: `tickets-worker` issues the ticket, `notify-worker` sends the email, the loyalty handler adds 120 points, and the analytics loader writes a row.
6. The consumer **completes** the message. Service Bus deletes that subscription's copy. The other subscriptions are not affected.
7. If a consumer fails, it **abandons** (gives back) the message, or just lets the lock end. Service Bus makes the copy available again and counts one more delivery try.
8. After too many tries (the **max delivery count**), Service Bus moves that copy to the subscription's own **dead-letter queue**.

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

One event goes in at the top, and four copies come out at the bottom, one per subscription. `notify-worker` runs three replicas (`x3`) that share the email copies. Each subscription has its own dead-letter queue. Only the email one is drawn, to keep the picture small.

#### Why messages can arrive twice

Service Bus promises **at-least-once** delivery. That means "you will get it, maybe more than once". Here is how a duplicate happens:

1. The loyalty handler receives `OrderPlaced-7781` and adds 120 points to the fan's account.
2. Just before it tells Service Bus "complete", its container restarts (a deploy, a crash, or a scale-in that removes copies).
3. Service Bus never heard "complete". The lock ends. It delivers the same copy again.
4. The new replica adds 120 points **again**. The fan now has 240.

"240 points for one order," says Suresh. "So what is broken?"

"Nothing," says Arjun. "This is normal for every reliable broker. We don't repair the broker. We repair the consumer."

#### Idempotent consumers, explained with a loyalty card

At a coffee shop, the cashier stamps your loyalty card. A careful cashier writes the **receipt number** next to each stamp. If you give the same receipt twice, they look at the card, see that number, and do not stamp again.

A consumer that acts like that careful cashier is **idempotent**: doing the same thing twice has the same result as doing it once.

But the cashier has one card in one hand, and three replicas don't share a hand. So the "card" must be a database with a unique key (a value that cannot repeat). It can never be a list kept in one replica's memory.

> **In plain English:** an idempotent consumer can safely receive the same message twice, because it remembers what it has already done.

There are two common ways to do it:

- **Use a natural key** (a value the data already has). The loyalty handler writes the points entry with the order ID as its unique key. A second insert for order 7781 fails on the unique key. The handler treats that as "already done".
- **Keep an inbox.** The consumer stores every `MessageId` it has processed in a small table, in the **same transaction** as its real work. Before it does anything, it checks the table.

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

Service Bus also has a **duplicate detection** setting on the topic. It drops a second message with the same `MessageId` if it arrives within a set time. That helps when `booking-api` sends the same message again.

It does **not** help with the restart story above. That duplicate is the same copy delivered again, not a second send. Consumers still need to be idempotent.

> **Watch out!** "We turned on duplicate detection, so we are safe" is one of the most common beginner mistakes. Duplicate detection protects the sending side. Idempotent consumers protect the receiving side. You need both.

#### When pub/sub goes wrong

**Failure 1: one subscriber is slow.** During the Monsoon Beats Birmingham drop, the email partner starts throttling (limiting) MelaPass. Only the `email` subscription grows. It reaches 22,000 waiting messages.

The other three subscriptions stay near zero, and checkout does not notice at all. `notify-worker` adds copies based on the backlog and clears it in about 12 minutes once the partner recovers. Fans get their emails late, not never.

**Failure 2: a forgotten subscription.** Six weeks later, Suresh sees that the namespace is filling up. Someone created a `test-sms` subscription on `orders` for a demo and never connected a consumer. Every `OrderPlaced` since then has been copied into it, and nothing reads it.

The fix:

- delete it;
- give every subscription a **message time-to-live** (how long a message may stay) and **dead-letter on expiry**;
- alert when any subscription's count keeps rising.

> **Boundary check:** a natural key makes a **database write** idempotent, because the check and the write share one transaction. An action outside your database (an email, a partner call) can't join that transaction. There is always a small gap. So use the partner's idempotency key where one exists.

**Edge cases and exceptions:**

- **The lock ends during the work.** A handler that takes longer than the message lock loses the lock, and another replica starts the same message. Let the processor renew locks automatically (check the current docs for lock duration and renewal settings). Keep handlers short.
- **An outage looks like a bad message.** If the loyalty database is down, **every** message fails, reaches the max delivery count and goes to the dead-letter queue. The max delivery count is for bad messages, not outages. When something you depend on is down, pause the processor or wait longer between tries (a circuit breaker from [Chapter 7](#arch-resilience)).
- **Sending again to the topic.** Suppose you fix a dead-lettered loyalty message and send it back **to the topic**. It goes to all four subscriptions: a second ticket try and a second email. That is harmless only if every consumer is idempotent. Safer: let a repair tool process it for loyalty only.

> **Mini-challenge:** find the bug. A developer who likes clean code rewrites the loyalty handler like this:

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

The points are lost. The handler catches every exception and returns as normal. So the processor **completes** each message: no retry, no dead-letter queue, only a log line that nobody reads.

Catch only the duplicate-key case (that really is "already done"). Let every other exception go up, so Service Bus abandons the message and delivers it again.

</details>

### Publish/subscribe: The Microsoft / Azure Stack

| Component in the flow | Azure service | Why this one | Alternative |
|---|---|---|---|
| Publisher | **Azure Container Apps** (`booking-api`) | The service already runs there | Azure Functions with a Service Bus output binding (connector) |
| Topic | **Azure Service Bus** topic `orders` in `sb-melapass-prod-uks` | Safe saved copies per subscription, filters, dead-letter queues, duplicate detection | **Azure Event Grid** namespace topic (Standard tier) for lighter notifications to many receivers |
| Subscriptions | Service Bus subscriptions `tickets`, `email`, `loyalty`, `analytics` | Each one is its own queue with its own retry count and dead-letter queue | One queue per consumer, with the publisher sending four times (avoid) |
| Filters | Service Bus **SQL filter** on application properties | Lets loyalty skip non-members without code | Filter in the consumer (wastes a delivery) |
| Consumers | **Azure Container Apps** with KEDA scale rules on subscription length | Add copies when there is a backlog, scale to zero when idle | Azure Functions with a Service Bus trigger ([Chapter 4](#arch-serverless)) |
| Identity | **Managed identity**, roles **Azure Service Bus Data Sender** and **Data Receiver** | No secrets. Each app gets only the rights it needs. | Connection strings (avoid) |
| Watching | **Azure Monitor** metrics per subscription, alerts on dead-letter count | You cannot see inside a broker, so watch counts and message age | A custom dashboard job |

**Which tier?** Topics need **Standard** or **Premium**. Basic has no topics.

- Standard shares capacity with other customers and is cheap at low volume.
- Premium gives MelaPass its own capacity, which matters when 40,000 fans arrive in a minute. It also has network isolation features.

MelaPass runs `sb-melapass-prod-uks` on **Premium**.

"So we also pay on a quiet Tuesday, when nobody buys a ticket?" asks Sunita.

"Yes, that's the trade-off," says Arjun. "We pay every day for the one minute when everybody comes."

**Message size:** keep events small. Standard allows 256 KB per message. Premium allows 1 MB by default. An `OrderPlaced` should be a few hundred bytes: IDs, counts and a timestamp. Large files travel by the claim-check pattern in [Chapter 8](#arch-data-workflow-patterns).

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

There is one topic, but there are four letterboxes, and each has its own reader. Each consumer runs in the Container Apps environment and scales based on its own subscription's length. Azure Monitor watches the dead-letter queues, so a person sees a stuck message quickly.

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

Step 3 has a trap.

"I've added the filter," says Neha. "Why does the loyalty handler still get every order?"

"Every new subscription starts with a rule called `$Default`, and that one accepts **everything**," says Amit. "Your filter stands next to it. You must also delete `$Default`."

In production, MelaPass keeps this in Bicep (Azure's setup-as-code language), not in a script, so the topic can be built again exactly.

> **Boundary check:** Premium gives your own, predictable capacity, not unlimited capacity. A namespace has a set number of messaging units (capacity blocks). So increase them before a big drop, or set up autoscale (check the current docs).

**Edge cases and exceptions:**

- **You choose duplicate detection when you create the topic.** It can only be set then (check the current docs). To turn it on later, you need a new topic and a move.
- **A second send after the window** (`PT10M` here) counts as a new message. Duplicate detection makes the gap smaller. Idempotent consumers close it.
- **The seven-day time-to-live.** A consumer that is down for eight days does not lose orders. With dead-lettering on expiry, they wait in the dead-letter queue. Expect your "above zero" alert to show thousands.

### Publish/subscribe: Real-World Use Case

**The `OrderPlaced` fan-out, before and after.**

After the Monsoon Beats incident, Arjun sits down with Amit, Neha and Suresh. The plan fits on one sticky note:

- `booking-api` stops calling the loyalty service and the analytics endpoint.
- It keeps publishing one `OrderPlaced` to the topic `orders`, as it already does for tickets and email.
- Loyalty and analytics each get their own subscription and their own dead-letter queue, like tickets and email.
- Every consumer must be idempotent before it goes live.

Neha asks, "What if a fan opens the app before the ticket exists?"

"Then the app tells the truth," says Arjun. "'Order confirmed. Your tickets will appear here in a moment.' Pooja, can the app listen for `TicketIssued`?"

Pooja can. The app asks a small status endpoint every two seconds for up to a minute (this is called polling). It is simple and easy on phone batteries. Most fans see their ticket within five seconds.

Amit does most of the work in a week, and it is mostly deleting code. Two HTTP clients, their retry settings and their timeout handling come out of `booking-api`. Suresh adds alerts for "any dead-letter queue above zero" and "any subscription whose oldest message is older than five minutes".

**The outcome at the next big drop, the Monsoon Beats Birmingham date** (illustrative numbers):

| Measure | Monsoon Beats London (two direct calls) | Monsoon Beats Birmingham (full pub/sub) |
|---|---|---|
| Fans in the first minute | about 20,000 | about 25,000 |
| Slowest checkout responses (p95) | 8 seconds | 700 milliseconds |
| Effect of a slow listener on checkout | Checkout became very slow | None, even when the email partner throttled |
| Email backlog at its highest | n/a | 22,000, cleared in 12 minutes |
| Duplicate loyalty points | n/a | 0 (idempotent handler) |
| Code changes to add a new listener | Change and redeploy `booking-api` | Add a subscription |

Two weeks later, Mohan asks for the live venue feed. The team builds it as a new subscription in the test namespace in one afternoon. `booking-api` is not touched.

Sunita, the CEO, has one question at the review: "Did anything get lost?" Suresh shows her the dashboard. All four subscriptions completed every `OrderPlaced`. The dead-letter queues hold three messages, all with bad loyalty numbers. All were fixed and sent again by lunchtime.

**Elsewhere in industry:** most online shops do the same at checkout. One "order placed" announcement goes to the warehouse, the email service, the product suggestion system and finance. So a slow suggestion system can never stop people from paying.

> **Boundary check:** polling every two seconds is fine for a few fans per second. At a 40,000-fan drop, it is 20,000 status calls a second (illustrative). So the status endpoint must read from a cache or a read model (a copy made for reading), never from `sqldb-booking`. At that size, pushing the update to the app (for example with Azure SignalR Service) starts to be worth it.

**Edge cases and exceptions:**

- **The ticket never comes.** If `tickets-worker` dead-letters the message, the app's minute of polling ends with nothing. Show "still on its way; we'll email you", and make the dead-letter alert page (call) someone.
- **Email before ticket.** The `email` subscription can finish first. Either the email links to the app instead of attaching the ticket, or the email listens for `TicketIssued` instead of `OrderPlaced`.

### Publish/subscribe: Trade-offs (Pros & Cons)

| Pros | Cons |
|---|---|
| The publisher never changes when listeners are added or removed | Nobody "owns" the full picture. You need a list of who subscribes to what. |
| Each subscriber fails, retries and scales on its own | Every subscriber must be idempotent, which is extra work for each team |
| A slow subscriber only slows itself | Copies multiply: four subscriptions means four times the stored messages |
| Filters let each subscriber take only what it needs | Filters and the `$Default` rule are easy to get wrong |
| A dead-letter queue per subscription keeps problems in one place | Forgotten subscriptions slowly fill up the namespace without warning |
| A natural fit for "one fact, many reactions" | No order guarantee across subscriptions. Email may arrive before the ticket. |

**Use it when:**

- **One event** needs **several independent reactions** (ticket, email, points, reports).
- The reactions belong to **different teams** or change at different speeds.
- You expect **more listeners** over time and don't want to redeploy the publisher each time.
- You can accept **a few seconds of delay** between the event and each reaction (**latency**).
- You have the **operations** basics: alerts on dead-letter queues and subscription age.

**Avoid it when:**

- Only **one** consumer will ever care. Use a simple **queue**. It is simpler and cheaper.
- The publisher must know if each reaction **succeeded** before it continues. That is a workflow or a saga ([Chapter 8](#arch-data-workflow-patterns)), not pub/sub.
- The reactions must happen in a **fixed order** (ticket first, then email). Chain them with events (`TicketIssued` starts the email) instead of side-by-side subscriptions.
- Your team is not yet ready to write **idempotent** consumers (**team skills**). Repeated actions will cost more than the separation saves.
- At very small size, the **cost** and **complexity** of a Premium namespace and four subscriptions are too much compared with one method call.

"A new listener needs no change in `booking-api`?" says Mohan. "Then I have ten more ideas!"

"And who looks after the ten?" asks Suresh. "Each one adds stored copies, a consumer to run and a dead-letter queue to watch."

So the publisher doesn't need to know **who** listens, but you must still care about **how many**. Ten subscriptions that nobody owns are worse than one direct call that somebody owns.

**Rule of thumb:** one fact, many listeners, nobody waiting: use a topic. One job, one worker: use a queue.

> **Mini-challenge:** for Mohan's live venue feed, Neha suggests letting each venue's own system subscribe directly to the `orders` topic. "It's pub/sub, isn't it? That's the point." What do you answer?

<details><summary>Answer</summary>

Use pub/sub **inside** MelaPass, not across the company boundary.

- Venues would need sign-in details for your namespace.
- They would see every venue's orders, unless you build a filter for each venue.
- `OrderPlaced` would become a public contract (promised shape) that you can never change.

Add one internal `venue-feed` subscription. Its consumer sends each venue only its own sales, through the partner API with its own keys and limits. And remember: it gets orders from the moment it is created, not before.

</details>

> 🔗 **Deep dive:** [Step 6: the fan-out moment, from queue to topic](#messaging-why/h-step-6-the-fan-out-moment-from-queue-to-topic) shows the same move in code. [Topics, subscriptions and the $Default trap](#messaging-service-bus/h-topics-subscriptions-and-the-default-trap) explains rules and filters in more detail. [Idempotency: making repeats harmless](#messaging-delivery/h-idempotency-making-repeats-harmless) covers inbox tables and idempotency keys properly.

## Event sourcing

Most systems keep only the latest state. **Event sourcing** keeps every change that led to it, in order. It's powerful, but it's also the hardest idea in this chapter.

> [!CAUTION]
> Stored events last for ever, even wrong ones. You fix a mistake by adding a new event, not by editing an old one.

### Event sourcing: The Simple Concept

Think of an old-style **bank passbook**.

Every time you pay in or take out money, the bank prints **a new line** in the book: the date, what happened and the amount. Nobody ever removes a line. If the bank makes a mistake, it does not erase the wrong line. It prints a **correcting line** below it.

Your balance is not stored in a special place. You get it by adding up every line from the top.

Every line is kept. So you can answer questions that the balance alone cannot: "Why did my balance go down on the 3rd?" "What did I have on 1 March?"

That is **event sourcing**. You don't store only the **current state** of something (the balance). You store **every event that changed it** (the lines), in order, for ever. You work out the current state by reading the events from the start.

But a passbook has one writer, the bank clerk. A seat block's stream has thousands of fans trying to write the next line at the same time. That is why "the next line number" becomes the lock.

| In the passbook | In event sourcing | At MelaPass |
|---|---|---|
| One customer's passbook | An **event stream**: all events for one thing | All events for **Block F** at the first Monsoon Beats London date |
| One printed line | One **event**, never changed | `SeatHeld`, `SeatReleased`, `SeatSold` for one seat in the block |
| The line number | The **sequence number** (or version) of the stream | 1, 2, 3 ... |
| Adding up the lines | **Folding** (or "rehydrating"): turning events into the current state | "F12 is held by fan 5512; F07 is sold" |
| A correcting line | A **compensating event** | `SeatReleased` after a refund |
| The summary page at the front | A **snapshot** | "At line 200, these seats in Block F were held or sold" |
| Printing a passbook again from the bank's records | **Replay** | Build a read model again from the first event |
| The bank's "new transactions" feed to your budgeting app | The **change feed** | Cosmos DB change feed on `seat-events` |

> **In plain English:** event sourcing stores the whole story, not only the ending. You work out the ending by reading the story.

Why one stream per **block** and not one per seat? Because MelaPass's important rules cover a block: "at most six seats per fan" and "how many seats are left in Block F". With one passbook per block, one read answers those questions.

A block is still small enough that two fans rarely write at exactly the same moment.

Compare the two ways of storing seat F12:

| Old way: current state only | Event sourcing: the whole story |
|---|---|
| `F12 · Sold` | 18 · `SeatHeld` F12 by fan 3307 at 10:00:05 |
| | 20 · `SeatReleased` F12, hold expired, at 10:10:05 |
| | 21 · `SeatHeld` F12 by fan 4410 at 10:10:20 |
| | ... and so on, every change, in order |

The left column is what Amit found on the day of the F12 complaint. The right column is what Arjun wanted.

```mermaid
stateDiagram-v2
  [*] --> Available
  Available --> Held: SeatHeld
  Held --> Available: SeatReleased
  Held --> Sold: SeatSold
  Sold --> Available: SeatReleased after refund
  Sold --> [*]
```

Each seat in the block has only three states. The only way to move between them is to add one of three events. `SeatReleased` has two jobs. It ends an expired hold. And after a refund ([Chapter 4](#arch-serverless) runs the refund workflow), it puts a sold seat back on sale.

> **Boundary check:** event sourcing makes history **permanent**, not **correct**. A wrong event (a `SeatSold` for the wrong fan) stays in the stream for ever. You fix it with a new, compensating event, and every read model must understand the fix.

**Edge cases and exceptions:**

- **Rules that cross streams.** "At most six seats per fan" is checked inside one block's stream. A fan holding four seats in Block F and four in Block G at the same moment passes both checks. Check again at payment, or keep a small stream per fan for the limit.
- **Events that someone must remember to write.** A hold ends only when something adds `SeatReleased`. If the timer that writes it stops, holds never end and seats look held for ever. Alert on holds older than the hold time.
- **Streams that never end.** A block's stream for a sold-out show is finished. Close it when the event is over, instead of folding it for ever.

### Event sourcing: How It Works (The Flow)

Here is what happens when fan 5512 taps seat F12.

1. `booking-api` reads the **stream** for Block F from the Cosmos DB container `seat-events`. The stream ID is `monsoon-beats-london-d1:block-F`. It is also the **partition key** (the value that keeps related items together). So the whole stream is stored together and reads in one quick query.
2. It **folds** the events in sequence order into a small table of seats. For F12: `SeatHeld` makes it Held, `SeatReleased` makes it Available again, and so on. The last event in the stream is number 23. The last one about F12 is a `SeatReleased`, so F12 is Available.
3. It checks the rules: "you can only hold an Available seat" and "at most six seats per fan". Both pass.
4. It **appends** (adds to the end) a new event, `SeatHeld` for F12 by fan 5512, as **number 24**. The event's ID is `monsoon-beats-london-d1:block-F:24`. The event also carries the block's new "seats free" count, so readers don't need to count.
5. Another fan's request may have written number 24 a moment earlier, for any seat in the block. Then Cosmos DB **rejects** this write, because two items in the same partition cannot share an ID. `booking-api` reads the new event, checks F12 again, and either tries number 25 or tells fan 5512, "Sorry, someone has just picked that seat."
6. If the write works, the hold is real. The fan has ten minutes to pay (an illustrative hold time).
7. The **change feed** on `seat-events` reports the new event, in order for that stream. A **projector** (a program that builds views) reads it and updates the views that screens read, such as the seat map. In [Chapter 5](#arch-cqrs), the event page gets its own read model built in the same way.
8. When payment succeeds, `booking-api` appends `SeatSold`. If the hold ends first, it appends `SeatReleased`.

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

The table at the top is the passbook for one block, with F12's lines mixed with other seats.

- Step (2) folds it, line by line, into today's answer: F12 is held by fan 5512, F07 is sold.
- Step (4) is the new line 24.
- Step (7) is the change feed taking each new line to the projector. The projector keeps a ready answer for screens, so nobody has to fold streams on every page view.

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

**Replay** means reading events from the start to build something again. Events are never changed. So you can delete any read model and build it again from history. You can also build **new** read models that nobody thought of on day one, from data you already have.

**A snapshot** is a saved "summary page": the folded state at a certain sequence number. Next time, you start from the snapshot and only fold the events after it.

Snapshots make **long** streams faster. A block stream gets long during a drop, because every hold, release and sale in a 400-seat block goes in the same passbook. Popular blocks pass 3,000 events in the first hour (illustrative). Folding 3,000 events on every tap is slow and wastes throughput (database capacity).

So `booking-api` saves a snapshot document for each block every 200 events, in the same partition. The projectors skip anything whose type is "Snapshot". A snapshot is only a shortcut. If it is lost, you fold from the start and save a new one.

#### A snapshot, worked through

A popular block at 10:45 on drop day (illustrative): 2,610 events, with a snapshot every 200.

| | Without snapshots | With snapshots |
|---|---|---|
| What `booking-api` reads | Events 1 to 2,610 | The snapshot at 2,600, then events 2,601 to 2,610 |
| Items read per tap | 2,610 | 11 |
| If the snapshot is damaged | n/a | Ignore it, fold from 1, save a new one |

"And if somebody deletes the snapshot, are the seats gone?" asks Neha.

"No, only the shortcut is gone," says Amit. "We fold from line 1 and save a new one." The snapshot changes the **cost** of a read, never its **answer**.

**The change feed** is Cosmos DB's ordered list of changes to a container. You read it with the **change feed processor** library or an **Azure Functions Cosmos DB trigger**. It remembers how far each reader has got (in a small **lease** container). Two facts from the docs:

- The default mode is **latest version**, which shows the latest version of each changed item. Events are written once and never changed. So for events, that means every one of them. It fits well.
- An **all versions and deletes** mode exists for the NoSQL API (check the current docs for its status and limits). It needs continuous backup and only shows changes within the backup window. So it is not a way to replay years of history.

The change feed keeps the order **within one partition key value**: all of Block F's events arrive in order. It does not promise an order **across** blocks, and you should not need one. For example, a sale in Block G may arrive before an earlier sale in Block F.

> **Aha!** Event sourcing and pub/sub are not the same thing. The seat events are **private** to booking: they are the booking service's own database. Other services still learn what happened through **public** events like `OrderPlaced` on the `orders` topic. Keep private events private, so booking can change them without breaking anyone.

#### When the event store goes wrong

**Failure 1: two fans, one seat, the same millisecond.** Both read the stream at number 23, and both try to write number 24. Cosmos DB accepts the first and rejects the second with a **409 Conflict**.

This is **optimistic concurrency**: there are no locks. The rule is just "only one person can write line 24". The loser reads again, sees that F12 is now held, and gets an honest answer.

No seat is ever sold twice. If the two fans wanted **different** seats in the block, the loser simply writes line 25, a few milliseconds later.

**Failure 2: a bug in the projector.** In month 13, a bug makes the seat map show some sold seats as "Held". The events are fine. Only the view is wrong.

Amit fixes the projector. He builds a **new** copy of the view by reading the change feed from the beginning with a new lease. He waits for it to catch up, then moves the screens to it.

Nobody touches the events. That is replay doing its job.

**Failure 3: the projector falls behind.** During a drop, the view may be a second or two behind the events. A fan might see F12 as Available and then get "someone has just picked that seat".

This is eventual consistency again. The append rule in step 5 keeps it **safe**, even when the screen is a little old.

> **Boundary check:** with optimistic concurrency, every write in a block waits for "the next line number". At a few writes a second per block, conflicts are rare and cheap. At hundreds of writes a second to one stream, retries would rise fast. The fix is **smaller streams**, not a bigger database.

**Edge cases and exceptions:**

- **Snapshots in the fold.** Snapshot documents are in the same partition as the events. Do not pass them to `Fold` (they have no `Seat`). Start the fold from the latest snapshot's state instead.
- **Retrying a 409 without checking.** After a conflict, `booking-api` must read again and check again before it writes line 25. If it sends the same `SeatHeld` without folding again, it could hold a seat that someone else just took.
- **Two projectors, one name.** Change feed processors that share a lease container **and** a processor name split the work between them. That is how you scale one view. It is a surprise if you meant two separate views. Give each view its own processor name.

> **Mini-challenge:** a developer changes `TryAppendAsync` to use `UpsertItemAsync` (insert or replace) instead of `CreateItemAsync`, "so a retry never throws". Two fans compete for line 24 of Block F. What happens?

<details><summary>Answer</summary>

Both writes succeed. An upsert **replaces** an item with the same ID. So the second fan's line 24 silently writes over the first.

The first fan was told "you hold F12", but the stream no longer says so. And if they wanted different seats, one hold has simply disappeared. The 409 was the whole safety system. Keep `CreateItemAsync`.

</details>

### Event sourcing: The Microsoft / Azure Stack

| Component in the flow | Azure service | Why this one | Alternative |
|---|---|---|---|
| Event store | **Azure Cosmos DB for NoSQL**, account `cosmos-melapass-prod-uks`, container `seat-events`, partition key `/streamId` (one stream per event and block) | Fast appends, unique IDs within a partition for optimistic concurrency, built-in change feed | Azure SQL table with a unique `(StreamId, Seq)` index. A special event store database. |
| Writer | **Azure Container Apps** (`booking-api`) | Owns the seat rules and the streams | None: keep one writer |
| Change feed reader | **Change feed processor** as a background service in `booking-api`, with a `leases` container | Ordered per block, remembers progress | **Azure Functions** Cosmos DB trigger (MelaPass moves its event-page projector there in [Chapter 5](#arch-cqrs)) |
| Read models | Month 12: the seat map views. Month 15: `event-page-view` in Cosmos DB with **Azure Managed Redis** `redis-melapass-prod-uks` | Screens read ready answers. Nobody folds on a page view. | Azure SQL tables as read models |
| Public events | **Azure Service Bus** topic `orders` | Other services never read `seat-events` directly | Event Grid namespace topic |
| Identity | **Managed identity** with a Cosmos DB data-plane (data access) role | No account keys in code | Account keys (avoid) |

> **Why Cosmos DB for the seat ledger, and not Azure SQL?** All events of one block share one partition key, so a write needs only that block. The change feed then tells the seat map about it. A SQL table with a unique number per stream works too, but you'd build the feed yourself. **I'd change when** one transaction must cover the seat, the order and the invoice. In Cosmos DB, it ends at one key value. [Duel in detail](#why-cosmos/h-cosmos-db-or-azure-sql)

A few Cosmos DB facts from the docs that matter here:

- A **logical partition** is all items with one partition key value. It can hold up to **20 GB** and gets effectively up to **10,000 RU/s** (request units per second, Cosmos DB's measure of work). A block stream stays far below the size limit, even with every event of a season. The busiest block's writes during a drop stay well below the speed limit. That is one reason "one stream per block" is a good partition key.
- Cosmos DB has five consistency levels. The default, **Session**, means a client always reads its own writes. `booking-api` needs this when it appends and reads again.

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

- `booking-api` is the only writer to `seat-events`.
- The change feed processor reads new events in order and keeps the seat map views up to date.
- The dotted line is the future: in [Chapter 5](#arch-cqrs), the same change feed also feeds the event page's own read model.
- The public `OrderPlaced` event still goes out on Service Bus, so no other service ever reads the event store.

#### Build it: append a seat event safely

This C# code uses `Microsoft.Azure.Cosmos` on .NET 10. The trick is the item ID: stream plus sequence number. Two writers cannot both create number 24.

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

`CreateItemAsync` only creates. It never writes over an existing item. That is why the conflict check works. The `Container` comes from a `CosmosClient` built once at start-up with `DefaultAzureCredential`.

> **Boundary check:** Session consistency means you read your own writes within one client session. A **different** `booking-api` replica may read a stream that is a moment behind. That is safe here. An old read leads to a try at an old line number, which gets a 409, never a double sale. The unique ID keeps it correct, not the read.

**Edge cases and exceptions:**

- **Two items, one decision.** To add an event and its snapshot together, use a **transactional batch**, which is atomic (all or nothing) within one partition key value. It can't cover two blocks.
- **The wrong partition key.** One stream per **festival** would put a whole drop's writes on one logical partition, against its speed limit. One per **block** spreads them out.
- **Folding costs request units.** Every fold is a read of the stream. Snapshots keep long streams cheap. So watch the RU use per hold during a drop.

### Event sourcing: Real-World Use Case

**The seat ledger, and the F12 question answered.**

Nobody can rebuild the history of F12 from before month 12. That history was written over and is gone.

But two weeks after the switch, support sends on a very similar complaint from a fan at the **Monsoon Beats** Birmingham date. This time, Neha answers it in five minutes. She reads the block's stream and finds, for the fan's seat:

- `SeatHeld` by the fan at 10:00:12.
- `SeatReleased`, reason "hold expired", at 10:10:12.
- `SeatHeld` by another fan at 10:10:20.
- The card payment partner's success message for the first fan arrived at 10:10:40, 28 seconds after the hold expired.

The bug is not in booking at all. The card payment partner sometimes takes longer than the hold. Arjun and Amit change the rule. Before releasing an expired hold, `booking-api` checks with `payments-api` if a payment is still in progress. (The full hold-pay-issue flow becomes a saga in [Chapter 8](#arch-data-workflow-patterns).)

Then the ledger helps in ways nobody planned:

- **Mohan's map of dropped seats.** The team replays every `SeatHeld` that was followed by `SeatReleased`. This builds a heat map (colour map) of seats that fans pick and then give up. Front-row seats on the Monsoon Beats tour are held and released an average of nine times each during a drop. Mohan changes the seat map to show prices before fans tap. Dropped holds fall by a quarter (illustrative).
- **Sunita's dispute pack.** When a fan disputes a charge, support can now send a timeline of every change to their seat. Sunita says it is the first time she has trusted a database answer without asking an engineer to "double-check".
- **Suresh's rebuild.** When the projector bug from month 13 appears, the view is built again from the events in about 40 minutes. The old view keeps serving fans until the switch.

**What it cost:** Amit estimates that the seat ledger took three times as long to build as the old seats table. The team also had to learn folding, optimistic concurrency, snapshots, event versioning and the change feed.

Arjun is clear at the review: "We did this for **seats** because seats are disputed, competed for and audited. We are **not** doing it for venue addresses or fan profiles."

**Edge cases and exceptions:**

- **The heat map counts test holds.** Load tests and staff checks write real events too. Mark them (a test flag or a set range of fan numbers) so replays can leave them out.
- **Replays read every version.** A new projector that replays from the first event must understand every shape `SeatHeld` has ever had, not only today's.

**Elsewhere in industry:** most banks and payment ledgers work this way inside. They keep a list of transactions that is only added to, and work out balances from it. "Show me how we got here" is a legal requirement, not an extra.

> **Boundary check:** replay answers questions about what you **recorded**. The ledger showed what `booking-api` did and when. The late payment came from the partner's own messages, not from the stream. Event sourcing explains your own decisions, not everyone else's.

### Event sourcing: Trade-offs (Pros & Cons)

| Pros | Cons |
|---|---|
| A complete history you can trust of every change | Much harder to learn and build than a simple table |
| Answers "how did we get here?" for disputes, audits and debugging | You must calculate the current state, or keep it in a separate read model |
| New read models can be built later by replay | Read models are eventually consistent with the events |
| Optimistic concurrency stops races (two writes competing) without locks | Busy streams see more conflicts and retries during peaks |
| Fits naturally with the change feed and pub/sub | Event formats last for ever. Changing them needs versioning. |
| Append-only writes are fast and simple for the database | Storage grows for ever. Long streams need snapshots. Deleting personal data is harder. |

**Use it when:**

- The **history is part of the business**: money, seats, stock, anything that people dispute or auditors ask about.
- Many users **compete** for the same thing, and you need clear rules without locks.
- You expect to want **new views of old data** later (reports, heat maps, fraud checks). For example, nobody planned Mohan's map of dropped seats, but its data was already there.
- The team has the **skills** and time to learn it properly, and someone owns the event formats.

**Avoid it when:**

- The data is **simple** and nobody asks how it changed: profiles, settings, venue addresses. For example, no fan has ever disputed a street name. A normal table is cheaper and easier.
- You need **simple reporting** straight from the database with plain SQL and no read models.
- You must **delete personal data** on request and have no plan for it. (A plan could be: keep personal details outside the events, or encrypt them per fan so you can throw away the key.)
- The team is new to events and the **deadline** is close. The **complexity** and **operations** cost (projections, replays, snapshots, versioning) will come at the worst time.
- Read **latency** must be instant everywhere, and you are not ready to build and run read models.

#### Changing an event's shape, worked through

In month 14 (illustrative), Mohan wants to know if holds come from the app or the web site. So new `SeatHeld` events get a `Channel` field. Thousands of old events don't have it, and never will, because events are never edited.

| | `SeatHeld` version 1 | `SeatHeld` version 2 |
|---|---|---|
| Fields | Seat, fan, seats free | Seat, fan, seats free, **channel** |
| What readers see | Channel "unknown" | Channel as written |

Three rules make this safe:

1. **Add** fields. Never rename or remove them.
2. Put a **version number** on each event.
3. When readers read an old shape, they turn it into the new one (often called **upcasting**). So the rest of the code sees only one shape.

> **Boundary check:** versioning lets you **add** meaning, not **change** it. Suppose `SeatReleased` quietly starts to mean "released or refunded". Then old readers misread new events. A new meaning needs a new event type.

**Edge cases and exceptions:**

- **Deleting personal data, done properly.** Keep only the fan ID in events. Keep personal details in a profile store that you can delete from. Or encrypt personal fields with a key for each fan, and delete the key on request: the events stay, but nobody can read them. Get legal advice on what counts as erased for you.
- **Growth over years.** One block's stream is small, but every block of every show adds up. Move closed streams to cheaper storage after the time for disputes has passed.
- **An older projector meets a newer event.** A projector deployed before version 2 must ignore fields it doesn't know, not crash on them. Test old readers against new events before you publish them.

**Rule of thumb:** use event sourcing for the few things people argue about. Store everything else the normal way.

> 🔗 **Deep dive:** [Pattern: Event Sourcing](#dp-cqrs-event-sourcing/h-pattern-event-sourcing) gives the strict version with boundaries. [Event sourcing: storing the story, not just the ending](#services-data/h-event-sourcing-storing-the-story-not-just-the-ending) shows it inside a microservices data design. [Q24 on snapshots and event versioning](#dp-interview-senior/h-q24-event-sourcing-when-do-you-need-snapshots-and-how-do-you-version-events) covers the interview side.

## Finding an event that got lost

In an event-driven flow, each service sees only its own step. Something can vanish between two of them, and no error appears anywhere.

Think of a parcel that never arrived. You don't ask everyone "did you lose it?". You follow the tracking number and find the last place that scanned it.

First help the person who is affected, and count how many others are in the same state. Then follow **one ID**, such as the booking ID, through each handover.

| Where to look | How an event disappears |
|---|---|
| Sender | The data was saved, but the event was never sent |
| Broker | A subscription filter didn't match, or the message's lifetime ended |
| Listener | It completed the message before the work was done, or swallowed an error |

A useful habit is to log the ID, the event type and the outcome at every "sent", "received" and "done". Then the gap shows itself. On Service Bus, also check the dead-letter queue (where failed messages are kept). An expired message goes there only if you turned that on.

**Stop it happening again.** Save the event with the data by using the [outbox](#arch-data-workflow-patterns). Complete a message only after the work. And add a **reconciliation** check: a job that compares the two sides and alerts you.

```text
every few minutes:
  find bookings that are paid, older than 5 minutes, and have no seat
  alert, or send the event again (the receiver must ignore repeats)
```

The times are for illustration. The check also catches causes you haven't thought of yet.

## Common mistakes

Number 5 is the quiet one. Nothing breaks, no phone rings, and the messages wait for weeks.

1. **Sending commands that look like events.** An "event" called `SendTicketEmail` has one real listener and an instruction in its name. **Fix:** name facts in the past tense (`OrderPlaced`). Send real commands to a **queue** with one owner.
2. **Believing each message arrives exactly once.** Service Bus delivers at least once, so a restart can mean a repeat. **Fix:** make every consumer idempotent, with a natural key or an inbox table, before it goes live.
3. **Expecting duplicate detection to do the consumer's job.** It only drops repeated **sends** within a set time. **Fix:** keep it on, and still make consumers idempotent.
4. **Forgetting the `$Default` rule.** A subscription with a new filter still gets everything if the accept-all rule is left in place. **Fix:** remove `$Default` when you add a filter. Keep subscriptions in Bicep so people review the rules.
5. **Nobody watching the dead-letter queues.** Messages wait there silently for weeks. **Fix:** alert on any dead-letter count above zero, and give each subscription an owner who empties it.
6. **Showing "final" answers during eventual consistency.** "Here are your tickets" before the ticket exists causes support calls. **Fix:** design the screen for the gap ("on their way"), and update it when `TicketIssued` arrives.
7. **Event-sourcing everything.** Profiles, venue addresses and settings gain nothing from a history of events, and cost three times as much to build. **Fix:** use event sourcing only for data people compete for, dispute or audit.
8. **Letting other services read your event store.** Once another team reads `seat-events` directly, you can never change the seat event formats. **Fix:** keep private events private. Publish small public events, like `OrderPlaced`, on the `orders` topic.

## Key takeaways

- **Events say what happened. Commands ask for something to be done.** A message is just the envelope.
- Event-driven architecture removes waiting. The producer announces and continues, and **a slow consumer only slows itself**.
- **Service Bus is registered post** (business messages). **Event Grid is a doorbell** (notifications, especially from Azure resources). **Event Hubs is a conveyor belt** (huge streams that can be replayed).
- **Pub/sub** means one announcement and a separate copy per subscription. Replicas inside one subscription **share** the work.
- At MelaPass, one `OrderPlaced` on the topic `orders` goes to the `tickets`, `email`, `loyalty` and `analytics` subscriptions. Checkout no longer cares how slow any listener is.
- **Eventual consistency** means "correct soon". Design the user's screen for the few seconds in between.
- **Idempotent consumers** are a must, because reliable brokers deliver at least once.
- **Event sourcing** stores the story (`SeatHeld`, `SeatReleased`, `SeatSold`) and works out the ending. It gives history, safe competing writes and replay, but it adds real complexity.
- In Cosmos DB, an item ID made of stream plus sequence number gives **optimistic concurrency**. **Snapshots** keep busy streams quick to read. The **change feed** keeps read models up to date, in order for each stream.
- Use the simplest tool that works. Use a direct call when you need an answer, a queue for one worker and a topic for many listeners. Use event sourcing only where history matters.

## Check yourself

1. Mohan wants a message that tells `notify-worker` to send a reminder email to one fan. Is that an event or a command? Should it go on a topic or a queue?

<details><summary>Answer</summary>

It is a **command**: it asks one service to do one thing, and that service may fail or refuse. Send it to a **queue** that `notify-worker` owns. A topic is for facts that several listeners may want.

</details>

2. `notify-worker` runs three replicas on the `email` subscription. Why does a fan get one email, not three?

<details><summary>Answer</summary>

Inside one subscription, replicas are **competing consumers**. Service Bus gives each message copy to one replica at a time, under a lock. Copies multiply **across** subscriptions, not across replicas of the same subscription.

</details>

3. The loyalty handler added points twice for one order, even though duplicate detection is on. How?

<details><summary>Answer</summary>

The handler probably processed the message and then restarted before **completing** it. The lock ended and Service Bus **delivered the same copy again**. Duplicate detection only drops repeated **sends** by the publisher. The fix is an idempotent handler, for example using the order ID as the unique key of the points entry.

</details>

4. Two fans try to hold seat F12 at the same moment. With the seat ledger in `seat-events`, what stops both from succeeding?

<details><summary>Answer</summary>

Both read Block F's stream at sequence number 23, and both try to create an item with ID `monsoon-beats-london-d1:block-F:24`. Item IDs must be unique within a partition. So Cosmos DB accepts the first and returns **409 Conflict** to the second.

The second request reads the stream again, sees that the seat is held and tells the fan. That is **optimistic concurrency**.

</details>

5. A bug in the projector has filled the read model with wrong seat states. The events are correct. How do you fix it without downtime?

<details><summary>Answer</summary>

**Replay.** Fix the projector. Build a **new** read model by reading the change feed from the beginning with a new lease. Let it catch up while the old one keeps serving. Then move the screens to it. The events never change, so you build again from them.

</details>

6. Mohan's new `venue-feed` subscription on `orders` is created at 11:00. Will its consumer see the orders placed at 10:00 that morning?

<details><summary>Answer</summary>

No. A topic copies each message only into the subscriptions that exist when the message arrives. To give the venue feed earlier orders, replay them from the source of truth (`sqldb-booking`), not from the topic.

</details>

## Where to go deeper

These links are optional. Use them when you want more detail on brokers and messaging.

- [Messages, events and commands: three kinds of letters](#services-messaging/h-messages-events-and-commands-three-kinds-of-letters): the same words, with more examples from the Services track.
- [The four Azure messaging services at a glance](#services-messaging/h-the-four-azure-messaging-services-at-a-glance): Service Bus, Event Grid, Event Hubs and Storage Queues side by side.
- [Three products, three promises](#messaging-choosing/h-three-products-three-promises): how to choose a broker by what it promises, not by its list of features.
- [Topics, subscriptions and the $Default trap](#messaging-service-bus/h-topics-subscriptions-and-the-default-trap): filters, actions and rules in detail.
- [Idempotency: making repeats harmless](#messaging-delivery/h-idempotency-making-repeats-harmless): idempotency keys, inbox tables and where to store "already processed".
- [Eventual consistency, explained to humans](#services-resilience/h-eventual-consistency-explained-to-humans): more ways to explain the gap to product managers and fans.
- [Pattern: Event Sourcing](#dp-cqrs-event-sourcing/h-pattern-event-sourcing): the strict version that focuses on boundaries, with its Azure and C# code.
- [Azure Service Bus](#azs-integration/h-azure-service-bus): production settings, tiers and checklists.
- Next in this track: [Chapter 4 · Serverless architecture](#arch-serverless), where ticket PDFs, refunds and venue payouts move to Azure Functions.

## Next steps

- [Chapter 4 · Serverless architecture](#arch-serverless)
- [Chapter 5 · CQRS, separating reads from writes](#arch-cqrs)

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
