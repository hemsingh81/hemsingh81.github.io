---
title: Chapter 6 · Messaging and events
track: Services
date: 2026-12-01
summary: A failed push notification stopped SwiftBite from taking orders. This chapter compares synchronous and asynchronous calls, explains pub/sub, and shows how Azure Service Bus, Event Grid and Event Hubs turn a weak chain of calls into a calm event-driven system.
---

Sunday, 12:40. Amit has a biryani in front of him, and his phone lies still beside the plate. It's the last quiet minute of his day. After this chapter, you know why it ended. You can also decide what a customer must wait for, and send the rest as messages on Azure.

## Learning objectives

After reading this page, you'll be able to:

- Compare synchronous and asynchronous calls
- Tell commands and events apart
- Choose between Service Bus, Event Grid and Event Hubs
- Handle messages that are repeated or cannot be processed

## In short

When services call each other synchronously (and wait for the answer):

- the whole chain works only if **every link** works, and
- everyone waits for the slowest one.

Messaging breaks the chain. A service records what happened as an **event** (a fact). It gives the event to a broker (a system that delivers messages) and carries on.

On Azure:

- **Service Bus** carries business messages that you must not lose.
- **Event Grid** sends "something happened" notices.
- **Event Hubs** takes in very fast streams, such as rider GPS signals.

The skill is to know which talk needs an answer **now** and which can happen **later**.

> **Related tracks:** [Azure Services Field Guide: Ch 5 · Messaging, events, APIs and workflows](#azs-integration); [Observability and SRE: Ch 3 · Tracing across async boundaries](#sre-async-tracing).

## Words you need

| Word | Simple meaning |
|---|---|
| Synchronous | The caller waits for the answer |
| Asynchronous | The caller sends a message and carries on |
| Broker | A system that holds and delivers messages |
| Event | A fact: something that happened |
| Command | A request to one owner to do something |
| Query | A question that wants an answer |
| Queue | A line of messages, each handled by one worker |
| Topic | A place to publish events that many can read |
| Subscription | One reader's own copy of a topic |
| Consumer | The code that receives and handles messages |
| Availability | The share of time a system works |
| Coupling | How much one part depends on another |
| Latency | How long something takes |

## The crisis

**Sunday, 12:40. SwiftBite has 4 million users, and it's the lunch rush.**

Amit now leads the Ordering team. He is halfway through a biryani when his phone buzzes. It buzzes again, and then it does not stop.

> **ALERT: Checkout success rate 41% (threshold 98%)**

He opens the dashboard on his phone. The Ordering service is up. CPU and memory are fine. But `POST /orders` used to take 300 ms, and now it takes **28 seconds**. Most requests are timing out.

By 12:52, Ritu has the distributed trace (the record of one request across services) on her laptop. She is the SRE lead who joined in Chapter 4. The correlation IDs (one shared ID per request) from [Chapter 4](#services-observability) make the picture clear in a few minutes:

```text
POST /orders                       28,104 ms  FAILED
 |- Catalog: GET /prices               42 ms  ok
 |- Payments: POST /authorise         310 ms  ok
 |- Ordering: INSERT order             18 ms  ok
 |- Delivery: POST                    120 ms  ok
 |    /dispatch-requests
 `- Notifications: POST            27,600 ms  TIMEOUT
      /order-confirmed
```

The push notification company that SwiftBite uses has a problem in one region. The Notifications service is waiting for it. Ordering is waiting for Notifications. Every waiting request holds a thread and a database connection. The Ordering instances run out of both. New orders cannot even start.

Here is the same chain as a sequence diagram. Every caller is stuck behind the slowest one:

```mermaid
sequenceDiagram
  participant ORD as Ordering
  participant CAT as Catalog
  participant PAY as Payments
  participant DEL as Delivery
  participant NOT as Notifications
  Note over ORD: POST /orders arrives
  ORD->>CAT: GET /prices
  CAT-->>ORD: 42 ms
  ORD->>PAY: POST /authorise
  PAY-->>ORD: 310 ms
  ORD->>DEL: POST /dispatch-requests
  DEL-->>ORD: 120 ms
  ORD->>NOT: POST /order-confirmed
  Note over NOT: Push provider hangs
  Note over ORD,CAT: Thread and DB connection held
  NOT--xORD: Timeout at 27,600 ms
  Note over ORD,CAT: POST /orders fails after 28 s
```

Meera, the CTO, joins the call at 12:58. She asks the question that everyone is thinking:

> "Help me understand. A message that says *'your food is being prepared'* failed to send. **Why does that stop people from buying food?**"

Nobody has a good answer. At 13:17, an emergency config change turns Notifications off. By then SwiftBite has lost **37 minutes of lunch-time checkouts**, about 18,000 failed attempts. Some customers paid but saw an error. The support team needs two days to clear the queue.

The next morning, in the post-incident review, the team names the root cause: **temporal coupling** (all parts must work at the same time). Ordering could succeed only if Catalog, Payments, Delivery *and* Notifications were all healthy **at the same moment**. Four services had to work together so that one customer could eat.

Meera draws a line on the whiteboard:

> "On the left: things the customer must wait for. On the right: things that can happen a second later. Everything on the right becomes a message."

This chapter is about that line.

## The concept in plain English

Services can talk in two ways, and you use both of them every week.

### Two ways to talk: the phone call and the letter

> **Aha!** Synchronous communication is a **phone call**. Asynchronous communication is a **letter in a post box**.

- **A phone call (synchronous):** you dial and wait. The other person must answer *now*. You can do nothing else until they answer. If they are busy, you are stuck holding the phone.
- **A letter (asynchronous):** you write it, put it in the post box, and carry on with your day. The post office promises to deliver it. The reader reads it when ready. If they are on holiday, the letter waits in their box.

Neither is "better". You phone the chemist to ask if your medicine is in stock, because you need the answer before you drive there. You send a thank-you card by post, because nobody needs to wait by the phone for it.

**In plain English:** synchronous means "I cannot carry on until you answer". Asynchronous means "I wrote it down somewhere safe, and you will get to it". The first is simpler. The second stops one service's bad day from becoming everyone's bad day.

But when you post a letter, your part is finished. A message is not "done" until a consumer processes it. It can arrive twice, late or in the wrong order. The post office never delivers your card twice. Service Bus sometimes will.

**Worked example: Sunday, split by Meera's line.** Geeta places ORD-7781.

- Prices, payment and saving the order stay as phone calls. She must know **now** if she has bought lunch.
- "Your food is being prepared" becomes a letter.

If the push company hangs, her order still succeeds in under a second. The notification arrives when Notifications works again.

> **Boundary check:** making a call asynchronous does not make the work optional, and it does not remove failure. It **moves** the failure. Before, "checkout fails now". After, "a backlog (waiting pile) grows somewhere". You get more time and more isolation. But now you need an alert on the backlog.

| | Synchronous (REST, gRPC) | Asynchronous (queues, topics, streams) |
|---|---|---|
| **Time** | Both sides must be up at the same moment | Sender and receiver can be up at different times |
| **Latency (delay)** | The caller waits for the full answer | The caller waits only for the broker to accept the message |
| **Availability** | Multiplies: the weakest link decides | Separated: a slow consumer only delays its own work |
| **Answer** | You get a result at once | You get "accepted". The result comes later, if at all. |
| **Complexity** | Easy to write and understand | More parts: broker, retries, duplicates, message order |
| **Debugging** | One call stack for each request | Work happens over time. Needs tracing and correlation IDs. |
| **Consistency** | Easier to show the user a correct result at once | Eventual consistency: data catches up a little later |
| **Best for** | Questions and decisions that the user waits for | Side effects, notifications, fan-out (many receivers), slow or uneven work |

### The availability maths of a call chain

This number ends every "just call the other service" argument.

Think of five services in a synchronous chain. **Each one** is up 99.9% of the time. That sounds great. But a request succeeds only if *all five* are up at the same moment:

```text
0.999 x 0.999 x 0.999 x 0.999 x 0.999 = 0.995 -> 99.5%
```

| Chain length | Each service at 99.9% | Combined availability | Roughly down per 30-day month |
|---|---|---|---|
| 1 service | 99.9% | 99.9% | about 43 minutes |
| 3 services | 99.9% | 99.7% | about 2.2 hours |
| 5 services | 99.9% | 99.5% | about 3.6 hours |
| 10 services | 99.9% | 99.0% | about 7.2 hours |

"But each one is at 99.9%," says Amit. "That's good!"

"It's good five times in a row," says Ritu. "That's another number."

> **Aha!** Every synchronous step that you add **multiplies** your chance of failure. Five "highly available" services in a chain give a system that is down five times as often as one of them. Messaging cuts the chain. If Notifications is down, checkout is not affected at all.

Availability is not the only cost. **Delay adds up** along the chain, and **the slowest call sets the speed**. When one service has a bad day, the callers have a bad day too. This happened on Sunday at 12:40.

**The everyday example:** old Christmas lights wired in one line. One broken bulb turns off the whole string. The longer the string, the more likely one bulb is broken. Messaging is like wiring each bulb separately.

> **Boundary check:** this multiplication assumes that failures are **independent** (not linked). Services that share one database, one region or one DNS resolver fail together. So the real number can be better, or much worse. Messaging also adds its own dependency: the broker. If Service Bus is unreachable, publishing still fails. This is one reason the outbox writes to Ordering's own database first.

**Special cases:**

- **Parallel calls still multiply.** Calling Catalog and Promotions at the same time saves time, but not availability. You still need both.
- **Retries and fallbacks raise the availability of each step.** A call with a sensible retry and a saved backup answer can be much better than its raw uptime. That is the job of [Chapter 5](#services-resilience). It works best on short chains.

> **Mini-challenge:** after the redesign, checkout needs only Catalog, Payments and Ordering's database. Notifications, Delivery and Promotions are behind a topic. Each part is 99.9%. What is checkout's availability now? What happened to Notifications' 99.9%?
>
> <details><summary>Answer</summary>
>
> About 99.7% (three links). Notifications' availability no longer counts against checkout at all. It now only changes how **late** the confirmations arrive. This one number shows the whole point of the chapter.
>
> </details>

### When synchronous is still the right call

Messaging is not the answer to everything. Keep synchronous calls when:

- **The user waits for the answer to decide something.** "Is this dish still available, and what does it cost?" You must answer now, before payment.
- **It is a question, not an action.** Reading data fits request/response well.
- **The answer changes the next step in the same request.** If payment authorisation fails, you show an error *now*.
- **The call is short, inside your system and well protected** with timeouts, retries and a circuit breaker (all from [Chapter 5](#services-resilience)).

> **Mini-challenge:** sync or async? (a) Checking a promo code before payment. (b) Telling Spice Route Kitchen's tablet about a new order. (c) Updating Geeta's loyalty points. (d) Asking Payments to refund a cancelled order.
>
> <details><summary>Answer</summary>
>
> (a) **Sync**: the price depends on it. (b) **Async** event, with an alert if the kitchen has not confirmed within a few minutes. (c) **Async**: nobody waits for points. (d) **Async command** to Payments, idempotent and tracked. The customer sees "refund on its way" and does not wait for PayFlow.
>
> </details>

#### REST or gRPC?

Both are synchronous. They differ in data format and in how they travel.

| | REST over HTTP/JSON | gRPC over HTTP/2 + Protocol Buffers |
|---|---|---|
| **Contract** | OpenAPI (often written after the code) | `.proto` file, written first, code is generated from it |
| **Data** | Text JSON: easy to read, larger | Binary protobuf: small, fast to read by machine |
| **Transport** | HTTP/1.1 or HTTP/2 | HTTP/2 required (many calls on one connection, streaming) |
| **Streaming** | Limited (SSE, WebSockets added on) | Built in: from server, from client and both ways |
| **Browser support** | Built in | Needs gRPC-Web or a proxy that translates |
| **Best for** | Public and partner APIs, browser clients, many tools | Calls between your own services with very little time to spare |
| **Watch out** | Many small calls, weak typing, easy to break without noticing | Harder to read by eye. Some gateways and load balancers need HTTP/2 all the way. |

SwiftBite uses **REST at the edge** (mobile, web, partners). It uses **gRPC inside** for one busy path: Ordering asks Catalog for live prices during checkout.

**The everyday example:** REST is a letter in plain English that anyone can read. gRPC is a form in a shared short code. It is fast to fill in and process, but only if both sides have the same code book (the `.proto` file).

**Special cases:**

- **HTTP/2 connections stay.** gRPC reuses one long connection. A Kubernetes Service shares out **connections**, not requests. So it sends all of Ordering's calls to one Catalog pod. For example, with five pods, four have nothing to do. Use client-side load balancing, a service mesh, or a proxy that shares out each request.
- **Ingress (the entry point) must support HTTP/2.** On Container Apps, set the ingress transport for gRPC (check the current setting name). If not, calls fail and look like network errors.
- **Use deadlines, not just timeouts.** Set a gRPC deadline from the time the caller has left. Then Catalog stops working on prices that nobody is waiting for.

```proto
// catalog/protos/menu_pricing.proto
syntax = "proto3";
option csharp_namespace = "SwiftBite.Catalog.Grpc";

service MenuPricing {
  rpc GetPrices (PriceRequest) returns (PriceReply);
}

message PriceRequest {
  string restaurant_id = 1;
  repeated string item_ids = 2;
}

message ItemPrice {
  string item_id = 1;
  int64 price_minor = 2;   // amounts in the smallest currency unit, never floats
  string currency = 3;
  bool available = 4;
}

message PriceReply {
  repeated ItemPrice items = 1;
}
```

```csharp
// Catalog service (server side) — shape only, check names against the package version you install
builder.Services.AddGrpc();
var app = builder.Build();
app.MapGrpcService<MenuPricingService>();

// Ordering service (client side): typed gRPC client with the standard resilience pipeline from Chapter 5
builder.Services
    .AddGrpcClient<MenuPricing.MenuPricingClient>(o => o.Address = new Uri("https://catalog"))
    .AddStandardResilienceHandler();
```

> **Watch out!** Protobuf field numbers are the contract. **Never reuse or change a field number.** Add new fields with new numbers. Mark removed ones `reserved`. Changing a number is like renaming a database column. Everything built with the old contract reads the wrong data, with no error.

### Messages, events and commands: three kinds of letters

Not all messages are the same. Mixing them up causes most messaging problems.

| | **Command** | **Event** | **Query** |
|---|---|---|---|
| **Meaning** | "Please do this." | "This happened." | "Tell me this." |
| **Grammar** | An order: `DispatchRider` | Past tense: `OrderPlaced` | A question: `GetOrderStatus` |
| **Who receives it** | Exactly one handler that owns the action | Zero, one or many subscribers. The sender does not care. | One service that answers |
| **Can it be refused?** | Yes, the receiver may say no | No, it is a fact. It already happened. | N/A |
| **Coupling** | The sender knows who should act | The sender does not know who listens | The caller knows who answers |
| **Typical transport** | Queue | Topic / event broker / stream | Synchronous call |
| **SwiftBite example** | `SendSmsCommand` to Notifications | `OrderPlaced` from Ordering | `GetPrices` to Catalog |

> **Aha!** If you cannot name your message in the **past tense**, it is not an event. It is a command that only looks like an event. Take `SendConfirmationEmail` published to a topic "for whoever wants it". This is a design warning sign. There is really one intended receiver, and the sender secretly depends on it.

**Message** is the general word. It is the envelope that travels, with a body and extra data (ID, type, correlation ID, times).

**In plain English:** a command asks one owner to act, and the owner can refuse. An event reports a fact to anyone who is interested, and nobody can argue with it. A query only wants an answer.

**Special cases:**

- **An event that nobody handles is fine. A command that nobody handles is a bug.** If `DispatchRider` waits in a queue with no consumer, an order is never delivered. Set a much stricter alert on the age of command queues than on event backlogs.
- **A sender that secretly waits.** Say Ordering publishes `OrderPlaced` and then keeps asking Delivery until a rider is assigned. That is a synchronous call with extra steps. Make the waiting clear (request-reply or an orchestrated saga), or remove it.

> **Mini-challenge:** name the type of each: `RiderAssigned`, `CancelOrder`, `RefundPayment`, `MenuItemSoldOut`, `GetDeliveryEta`.
>
> <details><summary>Answer</summary>
>
> Events: `RiderAssigned`, `MenuItemSoldOut` (facts in the past tense). Commands: `CancelOrder`, `RefundPayment` (requests that one owner may refuse; Payments should reject a refund for an order already refunded). Query: `GetDeliveryEta`. A name like "sold out" is still an event, even if it sounds like an order to hide the dish.
>
> </details>

### Messaging patterns you'll use every week

#### Point-to-point queue

One sender and one logical receiver. The queue holds work until someone takes it. Think of the **order rail in a restaurant kitchen**: the waiter clips the order to the rail, and the next free cook takes it.

#### Competing consumers

Several instances of the *same* receiver read from one queue. Each message goes to exactly one of them. More cooks on the same rail means orders are cooked faster. This is how you scale a consumer out: add instances, and the broker shares the work.

**Special cases:**

- **Competing consumers lose order.** Message 2 can finish before message 1 on another instance. If order matters for one key, use sessions (below).
- **More consumers can be worse.** Twenty instances all hitting one Azure SQL database only move the slow point there. Limit the number of messages in progress to what the slowest dependency can handle.

#### Publish/subscribe

One sender publishes to a **topic**. Every **subscription** gets its own copy. It is like a **newsletter**: the publisher sends one issue, and every subscriber gets it in their own inbox. A new subscriber needs **no change to the publisher**. This pattern would have saved Sunday lunch.

> **Boundary check:** a subscription receives only messages published **after** it was created. The Analytics team that subscribes on Wednesday gets nothing from Monday. A new consumer that needs old data needs a stream that keeps history (Event Hubs) or a one-time backfill (copy of old data), not a topic.

Here are competing consumers and publish/subscribe side by side:

```mermaid
flowchart LR
  subgraph QUEUE["Queue · competing consumers"]
    s1["Sender"] --> q["Queue"]
    q -->|"message 1"| w1["Consumer instance 1"]
    q -->|"message 2"| w2["Consumer instance 2"]
    q -->|"message 3"| w3["Consumer instance 3"]
  end
  subgraph TOPIC["Topic · publish and subscribe"]
    p1["Ordering"] -->|"OrderPlaced"| t["order-events topic"]
    t -->|"own copy"| sd["delivery subscription"]
    t -->|"own copy"| sn["notifications subscription"]
    t -->|"own copy"| sp["promotions subscription"]
  end
```

#### Request-reply over messaging

Sometimes you need an answer, but not *right now*, or the work takes minutes. The sender puts a `ReplyTo` address and a `CorrelationId` on the request. The receiver sends the result back to that address later.

It is like **posting a form and getting a reply letter** with your reference number on it. On HTTP, the matching pattern is *Asynchronous Request-Reply*: return `202 Accepted` with a status URL that the client can check.

If a reply letter never comes, you notice after two weeks. If a reply message never comes, nothing tells you. So set a timeout and decide what "no answer" means (retry, send it to a person, or fail the request).

#### Three flavours of event

Martin Fowler pointed out that "event-driven" means at least three different things. Choose on purpose.

| Flavour | What the event carries | Receiver does | Pros | Cons |
|---|---|---|---|---|
| **Event notification** | Only "this happened" + an ID: `OrderPlaced { orderId }` | Asks the sender for details if it needs them | Very small events. The sender stays the source of truth. | Extra calls back. The receiver needs the sender to be up. |
| **Event-carried state transfer** | The data that receivers need: items, address, totals | Keeps its own copy. No call back. | Receivers work alone, even if the sender is down | Bigger events. Copied data. The schema (data shape) must be managed well. |
| **Event sourcing** | Every change as an event. The **log is the database** | Builds the state again by replaying the events | Full history, see past states, rebuild read models | Hard to learn. Queries and versions are hard. |

SwiftBite uses **event-carried state transfer** for `OrderPlaced`. Delivery needs the address and items, and should not call Ordering in the middle of a lunch rush. It uses simple **notification** events for less important signals like `MenuImageUploaded`.

It does **not** use full event sourcing, except in Payments' ledger. There an add-only history is exactly what auditors want.

**Special cases:**

- **Old local copies.** Delivery's copy of the address is only as new as the last event. If Geeta changes her address after ordering, Ordering must publish `DeliveryAddressChanged`. If not, Delivery drives to the old address.
- **Personal data everywhere.** Every subscriber now stores names and addresses. Send only what consumers need. Include their data stores in your rules for keeping and deleting data.
- **Too many calls back.** With small notifications, ten subscribers each call Ordering for details. This multiplies Ordering's read load by ten during the lunch rush.

Here is what Delivery does with each of the first two types when an order is placed:

```mermaid
sequenceDiagram
  participant ORD as Ordering
  participant TOP as order-events topic
  participant DEL as Delivery
  alt Event notification
    ORD->>TOP: OrderPlaced with the order ID only
    TOP->>DEL: OrderPlaced
    DEL->>ORD: Call back for the address and items
    ORD-->>DEL: Details, but only if Ordering is up
  else Event-carried state transfer
    ORD->>TOP: OrderPlaced with items, address and totals
    TOP->>DEL: OrderPlaced
    DEL->>DEL: Keep a local copy, no callback needed
  end
```

#### Choreography vs orchestration (a quick recap)

[Chapter 5](#services-resilience) introduced sagas. The messaging style decides who is in charge:

- **Choreography:** each service reacts to events and publishes its own. Like **dancers who know the music**: no leader, everyone listens. Great for simple flows. With many steps it is hard to see the whole picture.
- **Orchestration:** one coordinator sends commands and keeps the state. Like an **orchestra with a conductor**. Complex flows are easier to see, change and monitor. The cost is one central part.

A simple rule: **use choreography for notifications and side effects. Use orchestration for business processes with steps that must be undone** (payment, refund, giving a job to another rider). For example, "send the text message" can be a dance. "Give Geeta her money back and free the rider" needs a conductor.

> **Boundary check:** in choreography, no single place knows that an order is stuck. If `RiderAssigned` never arrives, nobody notices unless someone watches for a **missing** event. When the flow matters, add a timeout (a scheduled message: "check this order in 10 minutes") or an orchestrator.

## Monolith vs microservices

A method call in one app behaves differently from a message between services.

In the first SwiftBite monolith from [Chapter 1](#services-monolith), "sending a confirmation" was a method call:

```csharp
// The monolith: in-process, same transaction, same memory
await _orders.SaveAsync(order);
await _notifications.SendOrderConfirmedAsync(order);   // just a method call
```

It was fast and simple, and it failed the same way the whole app failed: all together. As the code grew, the team used **in-process domain events** (events inside one program, for example with a mediator). So modules did not call each other directly. It is the same publish/subscribe idea, inside one process.

| Concern | In a monolith | In a distributed system |
|---|---|---|
| **How modules talk** | Method calls or events inside the program | Network calls or messages through a broker |
| **Failure** | All or nothing: if the program is up, every module is up | Partial: one service can be down while others are up |
| **Transactions** | One database transaction covers the order *and* the notification record | No shared transaction. Needs outbox, idempotency and eventual consistency. |
| **Speed** | Nanoseconds | Milliseconds, plus steps through the broker |
| **Message order** | Code runs in the order you wrote it | Messages may arrive late, twice or in the wrong order |
| **Adding a new reaction** | Change and deploy the whole monolith again | Add a new subscription. The publisher does not change. |
| **Seeing what happened** | One stack trace | A trace across programs and time ([Chapter 4](#services-observability)) |
| **Back-pressure (too much work coming in)** | Everything shares the thread pool and DB pool | A queue holds sudden peaks. Consumers work at their own speed. |

> **Aha!** The monolith had temporal coupling too, but you never noticed, because everything lived and died together. Splitting into services **turns hidden links into visible failures**. Messaging removes the link instead of only moving it onto the network.

> **Mini-challenge:** in the modular monolith, Ordering raises an in-process `OrderPlaced` event after saving, and a handler sends the confirmation. The program crashes between the save and the handler. What does the customer get, and how is the distributed version better?
>
> <details><summary>Answer</summary>
>
> A saved order and no confirmation, ever. In-process events live in memory and are lost when the program stops. The distributed design writes an outbox row in the same transaction as the order. So the event survives the crash and is published when the publisher next runs. The broker version is slower, but **durable** (it survives crashes).
>
> </details>

### The broken way people "fix" it

When teams first split a monolith, they often turn every method call into an HTTP call. The result is a **distributed monolith**: all the costs of many services, and none of the independence. SwiftBite's Sunday problem is a typical sign of this.

More retries do not fix it. Retries to a dead service only make the line of waiting threads longer. The fix is to **change how the services talk**.

## The Azure solution

Meera's line is still only a line on a whiteboard. Now it needs a post office.

> [!TIP]
> Ask what the customer must wait for. Keep that synchronous, and send the rest as messages.

### The four Azure messaging services at a glance

Azure has four main choices, and they solve different problems. Choosing the wrong one is the most common messaging mistake on Azure.

> **Aha!** Ask one question first: **"Am I sending business data that I must never lose, a notice that something happened, or a huge stream of measurements?"**
>
> The three answers point to **Service Bus**, **Event Grid** and **Event Hubs**. Storage Queues are the cheap choice for simple background jobs.

| | **Service Bus** | **Event Grid** | **Event Hubs** | **Storage Queues** |
|---|---|---|---|---|
| **Everyday example** | Tracked registered post | A doorbell that rings for everyone who asked | A moving belt that you can rewind | A simple paper tray |
| **Model** | Queues; topics with subscriptions | Pushes events to handlers; pull through namespace topics | A stream in partitions (parts) where new data is added at the end | Simple queue |
| **Made for** | Important business messages and commands | Reacting to changes, mostly Azure and app events | Measurements and streams at very high speed | Cheap, simple background work |
| **Delivery** | Consumers pull; peek-lock | Pushes to webhooks, Functions, queues; or pull | Consumers read at their own position (offset) | Pull, with a timeout that hides the message |
| **Order** | First in, first out, per **session** | Not promised | In order **inside one partition** | Not promised, but tries |
| **Duplicates** | Duplicate detection window; at-least-once | At-least-once | At-least-once; you save your position (checkpoints) | At-least-once |
| **Dead-lettering** | Built-in DLQ per queue and subscription | Sends dead letters to a storage container | No DLQ: your code handles bad events | Your code handles bad messages |
| **Transactions** | Yes, within one namespace | No | No | No |
| **Replay** | No (once completed, it is gone) | No | Yes, within the keeping time, by moving back the position | No |
| **Filters / routing** | SQL and correlation filters on subscriptions | Filters on event type, subject, advanced fields | Consumer groups each read the full stream | None |
| **Protocols** | AMQP, HTTP; JMS on Premium | HTTP push, CloudEvents, MQTT (namespaces) | AMQP, **Kafka protocol** | HTTP |
| **SwiftBite uses it for** | `OrderPlaced`, payment commands, dispatch commands | Menu image uploaded, Key Vault and resource events | Rider GPS pings, clickstream | Nightly invoice PDF generation |

### How to choose: the decision tree

```mermaid
flowchart TB
  Q1{"What are you sending?"}
  Q1 -->|"Telemetry or a high-volume stream"| EH["Event Hubs<br/>partitions, replay, Kafka endpoint"]
  Q1 -->|"A signal that something changed"| Q2{"Is it an Azure resource event<br/>or a lightweight app event?"}
  Q2 -->|"Yes"| EG["Event Grid<br/>push to Functions, webhooks, queues"]
  Q2 -->|"No, it carries business data"| Q3
  Q1 -->|"Business data or a command"| Q3{"Must it never be lost and need<br/>ordering, DLQ or transactions?"}
  Q3 -->|"Yes"| SB["Service Bus<br/>queues, topics, sessions, DLQ"]
  Q3 -->|"No, simple background job"| SQ["Storage Queues<br/>cheap and simple"]
  EG -.->|"Need durable buffering<br/>behind the push?"| SB
```

These services work well together. A common pattern: **Event Grid** sees that a file was uploaded and puts the event into a **Service Bus** queue. A consumer then processes it with retries, a DLQ and back-pressure.

> **Mini-challenge:** pick a service for each:
> (a) every tap in the app, for the data team, about 20,000 events a second (illustrative); (b) `PaymentCaptured`, which Payments, Ordering and the ledger all care about;
> (c) "a Key Vault secret expires in 30 days"; (d) a nightly "rebuild search index" job.
>
> <details><summary>Answer</summary>
>
> (a) **Event Hubs**: high volume and replay. (b) **Service Bus topic**: important to the business, several subscribers, DLQ. (c) **Event Grid** system topic: Azure publishes it for free. (d) **Storage Queue** (or a scheduled job): simple, cheap, one consumer.
>
> </details>

### Service Bus: the registered post

Service Bus is the main part of SwiftBite's business messaging. These are the features you will really use.

**Queues and topics**
- A **queue** is one-to-one: competing consumers each take different messages.
- A **topic** is publish/subscribe: each **subscription** works like its own queue and gets a copy.
- **Subscription filters** decide which copies a subscription gets:
  - **Correlation filters** match exact properties (`Subject = 'OrderPlaced'`). They are fast. Use them by default.
  - **SQL filters** allow conditions (`city = 'Lakeview' AND total > 5000`). They can do more but cost more to run.
  - **SQL actions** can change message properties when the copy is made.

**Peek-lock and settlement**
A consumer receives a message and holds a **lock** on it. Then it settles (finishes) the message in one of four ways:

| Settlement | Meaning | When |
|---|---|---|
| `Complete` | "Done, delete it." | Success |
| `Abandon` | "I could not do it now, put it back." The delivery count goes up. | Short-lived failure |
| `DeadLetter` | "This will never work, set it aside." | Bad data, a broken business rule |
| `Defer` | "Not yet. I will ask for it by its sequence number later." | A message that came too early and you want to handle later |

If the consumer crashes, the lock expires and the message comes back. After `MaxDeliveryCount` attempts (default 10), Service Bus moves it to the **dead-letter queue** by itself.

Here is the life of one message with peek-lock:

```mermaid
stateDiagram-v2
  state "Active in the queue" as Active
  state "Locked by one consumer" as Locked
  state "Completed and deleted" as Completed
  state "Dead-letter queue" as DeadLettered
  [*] --> Active: sent
  Active --> Locked: received under peek-lock
  Locked --> Completed: Complete
  Locked --> Active: Abandon, or the lock expires, delivery count goes up
  Locked --> DeadLettered: DeadLetter with a reason
  Active --> DeadLettered: delivery count passes MaxDeliveryCount
  Locked --> Deferred: Defer
  Deferred --> Locked: received later by sequence number
  Completed --> [*]
```

**Sessions: order where it matters**
Messages with the same `SessionId` go **in order to one consumer at a time**. SwiftBite sets `SessionId = orderId`. So `OrderPlaced`, `OrderPaid` and `OrderCancelled` for one order are never processed in the wrong order. At the same time, thousands of *different* orders are processed in parallel.

**Duplicate detection**
With duplicate detection on, Service Bus drops a message if it has seen the same `MessageId` within a time window that you set. Give `MessageId` a meaningful value (the event ID), not a new random GUID for each send. If not, the feature does nothing.

**Scheduled messages and TTL**
- `ScheduledEnqueueTime` delivers a message in the future: "If no rider has accepted in 3 minutes, raise it to a person."
- `TimeToLive` removes messages that are no longer useful. A "rider is 2 minutes away" alert is useless an hour later.

**Transactions**
Within one namespace, you can receive, send and complete as one all-or-nothing step. For example, take a message from one queue and send the next message to another queue.

**Standard vs Premium**

| | Standard | Premium |
|---|---|---|
| **Resources** | Shared with other customers | Your own capacity (messaging units) |
| **Performance** | Changes when other customers are busy | Steady speed and delay |
| **Message size** | Small messages | Much larger messages (check current limits) |
| **Networking** | Public endpoint, IP filtering | Private endpoints, VNet integration |
| **Resilience extras** | — | Availability zones, geo-replication and disaster-recovery options (check current features) |
| **Best for** | Dev, test, low-volume production | Business-critical production traffic |

SwiftBite runs **Premium** in production (private endpoints are non-negotiable after [Chapter 10](#services-security)) and **Standard** in dev and test.

> **Watch out!** Do not put large data in messages. Use the **Claim Check pattern**: save the big thing (a scanned invoice, a 5 MB menu file) in Blob Storage and send only a link to it.

**Worked example: ORD-7781 reaches Delivery.**

1. The publisher sends `OrderPlaced` with `MessageId` = the event ID and `SessionId` = `ORD-7781`.
2. The `delivery` subscription's correlation filter matches `Subject = 'OrderPlaced'`, so it gets a copy.
3. A Delivery instance takes the session `ORD-7781`, locks the message, creates a dispatch request and completes it.
4. Five seconds later, `OrderPaid` arrives in the same session. It goes to the same instance, strictly after the first one.
5. At the same time, 31 other sessions are processed in parallel.

> **Boundary check:** duplicate detection catches the **publisher** sending the same `MessageId` twice. It does nothing when the broker **delivers a message again** to your consumer after a lock expires. Making the consumer idempotent is still your job.

**Special cases:**

- **A topic with no matching subscription drops the message.** Publishing succeeds and the message goes nowhere. Create subscriptions before you start publishing (and one that takes everything for audit, if you need it).
- **Handlers that run longer than the lock.** If processing takes longer than the lock, another consumer also gets the message. Keep handlers short, or use automatic lock renewal (as the consumer below does) within its limits. For more on order per key: [Per-order ordering with Service Bus sessions](#messaging-delivery/h-4-per-order-ordering-with-service-bus-sessions).
- **Prefetch with slow handlers.** Prefetched (read early) messages are already locked. If they wait too long in memory, the locks expire and they come back as duplicates. Keep prefetch small for slow work.

> **Mini-challenge:** Ritu turns on duplicate detection for the `order-events` topic and says the SMS storm (see the war stories) "can't happen again". Is she right?
>
> <details><summary>Answer</summary>
>
> No. The many texts came from **delivery again** after locks expired while pods were stopped. They did not come from the publisher sending twice. Duplicate detection never sees these repeats. Only an idempotent consumer, with the inbox table, stops the extra texts.
>
> </details>

### Event Grid: the doorbell

Event Grid is a **push** service for reacting to things that happened. You do not ask it again and again. It calls you.

- **System topics:** Azure services publish their own events, such as "Blob created in `menu-images`", "Key Vault secret close to its end date" or "resource deleted". The publisher side needs no code.
- **Custom topics:** your app publishes its own small events.
- **Event handlers:** Azure Functions, webhooks, Service Bus queues/topics, Event Hubs, Storage Queues.
- **CloudEvents:** Event Grid supports the CNCF **CloudEvents 1.0** format. It is a shared envelope that does not belong to one company (`id`, `source`, `type`, `subject`, `time`, `data`). Use it for new designs.
- **Retries and dead-lettering:** failed pushes are tried again with longer waits. Events that cannot be delivered can go to a storage container.
- **Namespace topics:** this is the newer Event Grid namespace model. It adds **pull delivery** (consumers take events at their own speed). It also adds an **MQTT broker** for devices, such as rider phones or sensors in delivery bags.

SwiftBite's first use of Event Grid fits it well. A restaurant uploads a menu photo to Blob Storage. A **system topic** sends an event, and a Function creates small preview images (thumbnails).

A real doorbell rings once and waits. Event Grid keeps ringing when delivery fails (with longer waits), and can ring twice for one visitor. So handlers must be idempotent and must confirm quickly.

> **Boundary check:** Event Grid delivers events. It is not a place to store them for long. It retries for a limited time, then dead-letters or drops them. If the handler may be down for hours, push into a Service Bus queue and let the queue hold the waiting work.

> **Why Service Bus for `OrderPlaced`, and not Event Grid?** A lost doorbell ring is a missing thumbnail. A lost order is a hungry customer. Event Grid tries for 24 hours at most, and it has no lock and no sessions. Service Bus keeps the order until a worker says "done", and puts a broken one aside. **I'd change when** the event is small news from Azure itself, such as the menu photo. [Duel in detail](#why-events/h-event-grid-or-service-bus)

**Special cases:**

- **Webhook endpoints must prove they want events.** Event Grid checks a new webhook subscription with a handshake (a first test exchange). A handler that does not answer never receives anything.
- **Events can arrive out of order.** "Blob deleted" can arrive before "blob created" for the same file. Check the current state before you act.

> **Mini-challenge:** the thumbnail Function writes each thumbnail into the same `menu-images` container. On the first day, the Function bill goes up every minute. Why?
>
> <details><summary>Answer</summary>
>
> Every thumbnail is a new blob. That sends another `BlobCreated` event, which makes a thumbnail of the thumbnail, and so on. Write thumbnails to a different container, or filter the subscription by the start of the file path, so only the first uploads start the Function.
>
> </details>

### Event Hubs: the conveyor belt

Event Hubs is built for **volume**. Every active rider's phone sends a GPS signal every few seconds. With 6,000 riders on a busy evening, that is thousands of small events per second, all day and night. You do not want each signal to be a "registered letter". You want a moving belt.

- **Partitions:** the stream is split into lanes that keep order. Events with the same **partition key** (SwiftBite uses `riderId`) go to the same partition, in order.
- **Consumer groups:** each group reads the *whole* stream on its own and keeps its own position. The live map, the ETA (arrival time) model and the fraud checker each read every signal without disturbing each other.
- **Checkpointing:** a consumer saves its position (offset) in Blob Storage, with the .NET `EventProcessorClient`. After a restart, it continues from the last saved position (checkpoint). This is at-least-once: it reads the events since that point again.
- **Retention and replay:** events are kept for a set time. So a new consumer can start from the beginning, and a consumer with a bug can go back and process again.
- **Kafka endpoint:** existing Kafka clients can talk to Event Hubs without running Kafka (on tiers that support it).
- **Capture:** saves the stream to Blob Storage or Data Lake files for analysis, with no code.

> **Watch out!** **Hot partitions** (one partition gets most of the work). Say you partition by `city` and 95% of your riders are in Lakeview. Then one partition does 95% of the work and the others do nothing. Choose a partition key with many values that are spread evenly.

**Worked example: the size of the rider stream.**

- 6,000 riders send a signal every 5 seconds. That is about 1,200 events a second, each a few hundred bytes (illustrative).
- With `riderId` as the key and, say, 16 partitions, each partition gets about 75 events a second.
- The live map can run up to 16 readers at once, one per partition.

The number of partitions limits how many readers can work in parallel. For example, a 17th reader of the live map would have nothing to read. So choose it for next year's riders, not for this month.

> **Boundary check:** Event Hubs has no retry or dead-letter queue for single events. One event that crashes the reader blocks its partition until your code skips it. Your code must catch, log and set aside bad events. Do not let them stop the belt.

**Special cases:**

- **It is hard to change the number of partitions.** You cannot reduce it. Increasing it depends on the tier (check the current docs). Adding partitions also changes which partition a key goes to.
- **Lag (how far behind a reader is) is the number that matters.** A slow reader shows old positions long before anything fails. Set an alert on consumer lag for each partition.

### Storage Queues: the in-tray

Storage Queues are simple, cheap, reliable and scalable. They have no topics, sessions, transactions or built-in DLQ (the Functions trigger adds a poison queue for you). They are very good for "create tonight's restaurant invoice PDFs". If you start building message order, duplicate removal and dead-lettering on top of Storage Queues, you needed Service Bus.

### SwiftBite's event-driven checkout redesign

Meera's line on the whiteboard becomes the new design.

- **Left of the line** (the customer waits): price check, payment authorisation, saving the order.
- **Right of the line** (can happen a second later): everything else.

```mermaid
flowchart TB
  APP["Customer app"] -->|"POST /orders"| ORD["Ordering service"]
  ORD -->|"gRPC: live prices"| CAT["Catalog"]
  ORD -->|"HTTPS: authorise payment"| PAY["Payments"]
  ORD -->|"save order + outbox row<br/>in one transaction"| ODB[("Ordering DB<br/>Azure SQL")]
  ODB -->|"outbox relay"| TOPIC["Service Bus topic<br/>order-events"]
  TOPIC -->|"subscription: delivery"| DEL["Delivery"]
  TOPIC -->|"subscription: notifications"| NOT["Notifications"]
  TOPIC -->|"subscription: promotions"| PRO["Promotions"]
  TOPIC -->|"subscription: analytics"| ANA["Analytics"]
  RIDER["Rider phones"] -->|"GPS pings"| EH["Event Hubs<br/>rider-locations"]
  EH -->|"consumer group: live-map"| MAP["Live map + ETA"]
  BLOB["Blob: menu-images"] -->|"Event Grid system topic"| FN["Function: make thumbnails"]
```

What changed:

1. **Ordering's critical path (the steps the customer waits for) went from five calls to two** (prices and payment). Both have timeouts and circuit breakers.
2. The order is saved with an **outbox row** in the same SQL transaction ([Chapter 5](#services-resilience)). So the event is never lost, and never sent for an order that was not saved.
3. A publisher sends `OrderPlaced` to the `order-events` **topic**. Delivery, Notifications, Promotions and Analytics each have their own **subscription**.
4. If Notifications is down, its subscription only **fills up**. Orders keep coming in. When Notifications is back, it works through the waiting messages, and customers get their message a bit late.
5. Rider GPS runs on **Event Hubs**, fully separate from order traffic.
6. Menu images use an **Event Grid system topic**, with no custom publisher code at all.

> **Aha!** Three months later, the push company failed again during a lunch rush. This time, the only signs were a growing queue on the `notifications` subscription and an alert in Ritu's channel. **Checkout success rate: 99.7%.** Nobody's lunch was disturbed, including Amit's.

**Special cases:**

- **Not every subscriber can wait equally long.** A Notifications backlog means late texts. A Delivery backlog means food getting cold with no rider. Give each subscription its own alert on the age of waiting messages: minutes for Delivery, much longer for Analytics.
- **The outbox publisher is now critical for side effects.** If it stops, orders are saved but no other service hears about them. Set an alert on the age of the oldest unsent outbox row.

> **Mini-challenge:** the push company fails again, this time for two hours. When it is back, Notifications sends all the waiting messages. Geeta gets "your food is being prepared" an hour after she has eaten. What should the design do about this?
>
> <details><summary>Answer</summary>
>
> Give time-sensitive messages a `TimeToLive`, or let the consumer check the current state of the order. Then old notifications are dropped, or replaced with something still true, like "delivered". Late is fine for an email receipt. It is wrong for "being prepared".
>
> </details>

### The code

All code below shows **the shape only. Check names against the package version you install.** It uses `Azure.Messaging.ServiceBus`, `Azure.Messaging.EventHubs`, `Microsoft.Extensions.Azure` and `Azure.Identity`. It uses **managed identity** (Azure gives the app its own identity) instead of connection strings ([Chapter 10](#services-security)).

#### 1. Register clients once

```csharp
// Program.cs (any service)
using Azure.Identity;
using Microsoft.Extensions.Azure;

builder.Services.AddAzureClients(clients =>
{
    clients.AddServiceBusClientWithNamespace("swiftbite-prod-bus.servicebus.windows.net");
    clients.UseCredential(new DefaultAzureCredential());   // managed identity in Azure, your login locally
});
```

#### 2. Publish `OrderPlaced` to a Service Bus topic

```csharp
public sealed record OrderPlacedV1(
    Guid EventId,
    string OrderId,
    string CustomerId,
    string RestaurantId,
    IReadOnlyList<OrderLine> Lines,
    long TotalMinor,
    string Currency,
    DeliveryAddress Address,
    DateTimeOffset OccurredAt);

public sealed class OrderEventPublisher(ServiceBusClient client) : IAsyncDisposable
{
    private readonly ServiceBusSender _sender = client.CreateSender("order-events");

    public async Task PublishAsync(OrderPlacedV1 evt, CancellationToken ct)
    {
        var message = new ServiceBusMessage(BinaryData.FromObjectAsJson(evt))
        {
            MessageId     = evt.EventId.ToString(),   // stable ID → duplicate detection works
            SessionId     = evt.OrderId,              // per-order ordering for session-aware subscribers
            Subject       = "OrderPlaced",            // correlation filters match on this
            ContentType   = "application/json",
            CorrelationId = Activity.Current?.TraceId.ToString()   // ties into Chapter 4 tracing
        };
        message.ApplicationProperties["eventType"]    = "OrderPlaced";
        message.ApplicationProperties["eventVersion"] = 1;
        message.ApplicationProperties["city"]         = evt.Address.City;

        await _sender.SendMessageAsync(message, ct);
    }

    public ValueTask DisposeAsync() => _sender.DisposeAsync();
}
```

> **Watch out!** In the real system the **outbox publisher** calls this method. The HTTP handler does not call it directly. If you publish right after `SaveChanges()`, you get two bugs: "saved but never published" and "published but rolled back". [Chapter 5](#services-resilience) fixes these.

#### 3. A session-aware consumer with DLQ handling

```csharp
public sealed class DeliveryOrderConsumer(
    ServiceBusClient client,
    IServiceScopeFactory scopes,
    ILogger<DeliveryOrderConsumer> log) : BackgroundService
{
    private ServiceBusSessionProcessor? _processor;

    protected override async Task ExecuteAsync(CancellationToken stoppingToken)
    {
        _processor = client.CreateSessionProcessor("order-events", "delivery",
            new ServiceBusSessionProcessorOptions
            {
                AutoCompleteMessages        = false,            // we settle explicitly
                MaxConcurrentSessions       = 32,               // 32 orders in parallel...
                MaxConcurrentCallsPerSession = 1,               // ...but strictly in order within one order
                MaxAutoLockRenewalDuration  = TimeSpan.FromMinutes(5)
            });

        _processor.ProcessMessageAsync += HandleAsync;
        _processor.ProcessErrorAsync   += args =>
        {
            log.LogError(args.Exception, "Service Bus error on {Entity} ({Source})",
                args.EntityPath, args.ErrorSource);
            return Task.CompletedTask;
        };

        await _processor.StartProcessingAsync(stoppingToken);
        try { await Task.Delay(Timeout.Infinite, stoppingToken); }
        catch (OperationCanceledException) { /* shutting down */ }
        await _processor.StopProcessingAsync();
    }

    private async Task HandleAsync(ProcessSessionMessageEventArgs args)
    {
        var msg = args.Message;
        using var scope = scopes.CreateScope();
        var handler = scope.ServiceProvider.GetRequiredService<OrderPlacedHandler>();

        try
        {
            if ((int)msg.ApplicationProperties["eventVersion"] > 1)
            {
                // Tolerant reader: we only understand v1 fields, and v2 is additive, so v1 parsing still works.
                log.LogInformation("Reading newer event version with v1 reader");
            }

            var evt = msg.Body.ToObjectFromJson<OrderPlacedV1>();

            // Idempotent: the handler records msg.MessageId in an "inbox" table in the same
            // transaction as its own changes, and skips messages it has already processed.
            await handler.HandleAsync(evt, msg.MessageId, args.CancellationToken);

            await args.CompleteMessageAsync(msg);
        }
        catch (JsonException ex)
        {
            // Will never succeed on retry: dead-letter immediately with a clear reason.
            await args.DeadLetterMessageAsync(msg, "MalformedPayload", ex.Message);
        }
        catch (BusinessRuleException ex)
        {
            await args.DeadLetterMessageAsync(msg, "BusinessRuleViolation", ex.Message);
        }
        catch (Exception ex) when (IsTransient(ex))
        {
            // Put it back; delivery count increases; after MaxDeliveryCount it moves to the DLQ.
            await args.AbandonMessageAsync(msg);
        }
    }

    private static bool IsTransient(Exception ex) =>
        ex is TimeoutException or HttpRequestException or SqlException { IsTransient: true };
}
```

Two good habits from this code:

- **Dead-letter quickly for errors that can never succeed** (bad JSON, a broken business rule). Trying them ten times only wastes time. In a session, it also **blocks every later message for that order**.
- **Abandon for short-lived errors** and let the delivery count do its job.

> **Try this yourself:** In the Azure portal, open a Service Bus subscription and look at **Dead-letter message count**. Then use **Service Bus Explorer** to look at a dead-lettered message and read its `DeadLetterReason` and `DeadLetterErrorDescription`. Set an Azure Monitor alert on that number. **If nobody watches a DLQ, messages disappear into it and nobody knows.**

#### 4. An Event Grid–triggered Azure Function

```csharp
// Isolated worker model — shape only
using Azure.Messaging;
using Microsoft.Azure.Functions.Worker;

public sealed class MenuImageUploaded(ThumbnailService thumbnails, ILogger<MenuImageUploaded> log)
{
    [Function(nameof(MenuImageUploaded))]
    public async Task Run([EventGridTrigger] CloudEvent cloudEvent, CancellationToken ct)
    {
        // cloudEvent.Type is e.g. "Microsoft.Storage.BlobCreated"; Subject contains the blob path
        if (cloudEvent.Type != "Microsoft.Storage.BlobCreated") return;

        log.LogInformation("New menu image {Subject}", cloudEvent.Subject);
        await thumbnails.CreateAsync(cloudEvent.Subject!, ct);   // must be idempotent: events can repeat
    }
}
```

#### 5. An Event Hubs processor for rider GPS

```csharp
// Producer (Delivery's rider-gateway service): batch pings, partitioned by rider
await using var producer = new EventHubProducerClient(
    "swiftbite-prod-stream.servicebus.windows.net", "rider-locations", new DefaultAzureCredential());

using EventDataBatch batch = await producer.CreateBatchAsync(
    new CreateBatchOptions { PartitionKey = ping.RiderId });   // same rider → same partition → in order
batch.TryAdd(new EventData(BinaryData.FromObjectAsJson(ping)));
await producer.SendAsync(batch);

// Consumer (live map): its own consumer group, checkpoints in Blob Storage
var checkpoints = new BlobContainerClient(
    new Uri("https://swiftbitechk.blob.core.windows.net/gps-checkpoints"), new DefaultAzureCredential());

var processor = new EventProcessorClient(
    checkpoints, "live-map",
    "swiftbite-prod-stream.servicebus.windows.net", "rider-locations",
    new DefaultAzureCredential());

// Partitions are processed concurrently, so count per partition (one counter for all would race,
// and a quiet partition could go a long time without a checkpoint)
var sinceCheckpoint = new ConcurrentDictionary<string, int>();
processor.ProcessEventAsync += async args =>
{
    var ping = args.Data.EventBody.ToObjectFromJson<RiderPing>();
    await liveMap.UpdateAsync(ping);                       // last-write-wins per rider: replays are harmless

    var partition = args.Partition.PartitionId;
    if (sinceCheckpoint.AddOrUpdate(partition, 1, (_, n) => n + 1) >= 100)   // checkpoint in batches
    {
        await args.UpdateCheckpointAsync();                // checkpoints this partition only
        sinceCheckpoint[partition] = 0;
    }
};
processor.ProcessErrorAsync += args => { /* log and alert */ return Task.CompletedTask; };

await processor.StartProcessingAsync();
```

> **Aha!** GPS signals are naturally **idempotent**. "Rider R is at position P at time T" can be applied twice with no harm. So at-least-once delivery with checkpoints in batches is fine here. Payments need more: Service Bus sessions, duplicate detection and an inbox table.

### Should you use a messaging library?

The plain Azure SDKs are fine for a few consumers. With dozens of consumers, libraries remove a lot of repeated setup code: retries, outbox, inbox, sagas, data conversion and test tools.

| Option | What it gives you | Watch out |
|---|---|---|
| **Raw Azure SDKs** | Full control, no extra library, every broker feature | You write retries, outbox, inbox and team rules yourself |
| **MassTransit** | Many high-level tools, sagas, outbox, many transports including Service Bus | The licence changed for newer major versions: **check current licence** |
| **NServiceBus** | Old and proven, made for large companies, sagas, outbox, good tools | Paid licence |
| **Wolverine** | Modern .NET messaging and mediator, outbox, Service Bus transport | Smaller community: **check current licence and support** |
| **Dapr pub/sub** | A helper process (sidecar) that works with any language. Change brokers by config. Built into Container Apps. | Only offers features that all brokers share. One more runtime to learn. |

"Can each team take the one it likes?" asks Amit.

"Then I learn five ways to find a lost message," says Ritu. "And I learn them at night."

"**Choose one for the whole company**, not one for each team," you say. "For our first six services, the plain SDKs and our own small outbox library are enough. When we have more than 15, we move to one library."

### Designing events that age well

Events are **public contracts** (promises to other teams). Once three teams subscribe to `OrderPlaced`, changing it is like changing a public API. But you cannot see who is calling. For example, Analytics may read a field that Ordering thinks nobody needs.

**Naming**
- Use past tense and business words: `OrderPlaced`, `RiderAssigned`, `PaymentCaptured`. Not `OrderTableUpdated`.
- Name the **business fact**, not the technical cause.

**Envelope**
Every SwiftBite event has the same extra data (CloudEvents style):

| Field | Example | Why |
|---|---|---|
| `id` | `5f1c…` | Removing duplicates and idempotency |
| `type` | `swiftbite.ordering.OrderPlaced` | Routing and filtering |
| `source` | `/services/ordering` | Who produced it |
| `subject` | `orders/ORD-7781` | What it's about |
| `time` | `2026-…T12:40:03Z` | When it happened (not when it was sent) |
| `dataversion` | `1` | Schema version |
| `traceparent` | `00-4bf9…-01` | Distributed tracing ([Chapter 4](#services-observability)) |

**Schema versioning**
- Within one version, **only add** (new optional fields). Consumers ignore fields they do not know. This is the **tolerant reader** pattern.
- **Never** rename or remove a field, or change its meaning or type, in the same version.
- For a breaking change, publish **`OrderPlacedV2` next to V1** for a while. Remove V1 when every subscriber has moved.
- Keep a **schema registry** (a shared store of data shapes). Event Hubs includes a **Schema Registry** (Avro and JSON Schema) for stream data. For Service Bus, many teams keep JSON Schemas in a shared contracts repository and check them in CI (the automatic build).

**Contracts and ownership**
- The **publisher owns** the event schema.
- Consumers write **consumer-driven contract tests** ("I need `address.postcode` to be there"). Then the publisher's build fails before a breaking change goes out.

**The everyday example:** an event schema is a printed form that other offices file away. You can add a new optional box at the bottom. You cannot move or rename boxes, because other offices have built their filing around them.

**Special cases:**

- **New list values break strict readers.** Adding `"Scheduled"` to `orderType` looks like only an addition. But it crashes a consumer whose `switch` throws an error on unknown values. Tell consumers to handle "unknown", and announce new values.
- **Event time and processing time are different.** `time` is when it happened. A backlog processed an hour later must not write "delivered at" with the processing time.

> **Mini-challenge:** Ordering wants to change `TotalMinor` from "total before delivery fee" to "total including delivery fee". The type stays `long`. Is this additive or breaking?
>
> <details><summary>Answer</summary>
>
> Breaking, and the worst kind. Same name, same type, new meaning, so no schema check sees it. Promotions would calculate discounts on the wrong amount, with no error. Add a new field (`TotalWithDeliveryMinor`) and keep the meaning of the old one.
>
> </details>

### Ordering and the exactly-once myth

> **Watch out!** **"Exactly-once delivery" does not exist across a network.** Brokers deliver **at least once** (you may see duplicates) or **at most once** (you may lose messages). What you *can* build is **exactly-once processing**: at-least-once delivery plus an **idempotent consumer**.

"Then let's buy the broker that delivers exactly once," says Meera.

"Nobody can sell us that," says Ritu. "If the answer 'I've got it' is lost on the way, somebody has to send again."

Duplicates happen in very ordinary ways:
- the consumer did the work but crashed before `Complete`;
- the lock expired during a long pause for memory clean-up (GC);
- the publisher did not get the broker's "received" reply in time and sent again;
- an Event Hubs consumer restarted from its last checkpoint.

How to be idempotent (more in [Chapter 5](#services-resilience)):
- **Inbox table:** save processed message IDs in the same transaction as your changes.
- **Natural idempotency:** "set status to Dispatched" is safe twice. "Add 1 to count" is not.
- **Version checks:** ignore an update that is older than what you already have.

About message order:
- Service Bus keeps first in, first out **per session**. Event Hubs keeps order **per partition**. **Nothing keeps one order for everything at large scale**, and you rarely need it.
- Build handlers that can cope when "`OrderCancelled` arrived before `OrderPlaced`": wait, set aside or compare records.

**The everyday example:** a lift button. Press it five times and five lifts do not come. The lift system treats "call the lift to floor 3" as one request, however often you press. An idempotent consumer is like a lift button. A non-idempotent one is like a vending machine.

**Worked example: one duplicate, two results.** Notifications gets `OrderPlaced` for ORD-7781 and sends the SMS. The pod is stopped before `Complete`. Forty seconds later the lock expires, and another instance gets the same message.

| | Without an inbox | With an inbox |
|---|---|---|
| Second delivery | Sends a second SMS | Finds the `MessageId` already saved, skips, completes |
| What Geeta sees | Two texts | One text |

> **Boundary check:** an inbox table makes **your** database changes idempotent. It cannot protect an outside action if you save the ID **after** calling the SMS company and then crash in between. For outside calls, send an idempotency key that the provider respects. If you cannot, accept a rare duplicate and say so. More in [The inbox: the outbox's twin](#messaging-outbox/h-the-inbox-the-outbox-s-twin).

### Poison messages, back-pressure and load levelling

- **Poison message:** a message that crashes the consumer every time. Find it (delivery count), **dead-letter it**, send an alert, and give someone a tool to fix it and send it again. For example, an order with no `currency` fails on the tenth try exactly as it did on the first.
- **Back-pressure:** consumers must take only what they can handle (`MaxConcurrentCalls`, prefetch limits). A consumer that takes 5,000 messages and then crashes only causes 5,000 repeat deliveries.
- **Queue-based load levelling:** at 19:00 on Friday, orders jump to 6x. The queue **takes in the peak**. Consumers work at a steady speed and add instances with **KEDA** (a tool that scales on queue length) on Container Apps ([Chapter 8](#services-compute)). The database behind them never feels the peak.

**The everyday example:** a restaurant's order rail on a Friday night. Waiters clip orders much faster than the kitchen cooks them. The rail gets long, the kitchen cooks at its best steady speed, and nobody panics. The rail is the queue.

**Worked example: will the backlog clear?** These numbers are illustrative.

- Orders arrive at 600 a minute in the 19:00–20:00 peak, and 100 a minute after it.
- The consumers can handle 400 a minute.
- The backlog grows by 200 a minute for an hour, to 12,000.
- Then it shrinks by 300 a minute and is clear about 40 minutes after the peak.

"12,000 messages are waiting," says Amit. "Is that bad?"

"It depends on who reads them," says Ritu. "Analytics can read them at midnight. But if Delivery hears about a dinner half an hour late, the food is cold."

> **Boundary check:** load levelling works only when consumers can keep up **on average**. If messages arrive faster than they are handled all evening, the queue does not level the load. It only stores a growing problem until messages expire or the namespace is full. Watch the age of the backlog, not only its length.

```mermaid
flowchart TB
  BURST["Friday 19:00<br/>6x order spike"] --> Q["Service Bus queue<br/>absorbs the burst"]
  Q --> C1["Consumer instance 1"]
  Q --> C2["Consumer instance 2"]
  Q --> C3["Consumer instance N<br/>added by KEDA on queue length"]
  C1 --> DB[("Database<br/>steady, safe load")]
  C2 --> DB
  C3 --> DB
```

### Raising an alarm when an expected event never arrives

Event-driven code reacts to messages that arrive. It does nothing about a message that never comes, so nothing fails and no alarm sounds.

Suppose SwiftBite expects "order picked up" after "order ready". If a rider's app dies, the order just sits there. There's no error, because no code ran.

Make the expectation a piece of data. When a step happens, save what should happen next and by when. For example: order 512, next event "picked up", due by 19:40. The next event closes that record and may open another.

A scheduled job then looks for open records past their time. A Service Bus scheduled message or a durable timer can do the same job. Before raising an alarm, check the current state, because the event may have arrived late.

Set deadlines from real timings, and use shorter ones for urgent orders. Group related alarms: if one restaurant's tablet is offline, send one alert, not eighty. Give each alert an owner who can act.

Test it by holding back one event in a test environment. The alarm should appear just after the deadline. Watch the share of false alarms, and adjust the limits.

### Testing asynchronous systems

Async systems fail in the gaps between services, so test the gaps. For example, all of Delivery's own tests can pass while it waits for a field that Ordering no longer sends.

| Test type | What it proves | Tools |
|---|---|---|
| **Unit tests of handlers** | The handler does the right thing for an event, and is idempotent (call it twice!) | xUnit/NUnit, fake objects in memory |
| **Contract tests** | Publisher and subscriber agree on the schema | JSON Schema checks in CI, Pact-style consumer-driven contracts |
| **Integration tests with a real broker** | Settlement, sessions, DLQ and retries work as expected | Testcontainers; the **Service Bus emulator** and **Event Hubs emulator** (local copies) for local runs (check current status and missing features); Azurite for storage; or a real dev namespace |
| **End-to-end tests** | A business flow finishes across services | Checks that repeat until a timeout ("at some point the order is Dispatched"), never `Thread.Sleep(5000)` |
| **Chaos and failure tests** | The system still works when a consumer is down | Stop a consumer, place orders, start it again, check that the backlog empties ([Chapter 11](#services-scale)) |

Here is the chaos test from the last row, step by step:

```mermaid
sequenceDiagram
  participant T as Test
  participant ORD as Ordering
  participant TOP as order-events topic
  participant NOT as Notifications consumer
  T->>NOT: Stop the consumer
  loop A batch of test orders
    T->>ORD: POST /orders
    ORD-->>T: Order saved
    ORD->>TOP: OrderPlaced via outbox
  end
  Note over TOP: Backlog grows, checkout still works
  T->>NOT: Restart the consumer
  NOT->>TOP: Drain the backlog
  loop Poll with a timeout, no fixed sleep
    T->>NOT: All confirmations sent?
  end
  NOT-->>T: Yes, backlog empty
```

> **Mini-challenge:** write a test that sends the same `OrderPlaced` message **twice** to the Delivery handler and checks that only **one** dispatch request exists. If this test is hard to write, your handler is not idempotent yet.

### Pros, cons and trade-offs

"So with messages, nobody waits any more," says Meera. "Why don't we send everything that way?"

"Because a call is easy to follow," says Ritu. "With messages, I look for one order in four services. That's the price."

"Then we pay it only where waiting hurts," says Meera.

That's why the last column is the one to read first.

| Choice | Pros | Cons | Use when |
|---|---|---|---|
| **Synchronous REST** | Simple, answer at once, easy to debug | Temporal coupling, failures spread, delay adds up | A user is waiting; questions; short internal calls with resilience |
| **Synchronous gRPC** | Fast, typed contracts, streaming | Harder to debug and to open to the public; needs HTTP/2 all the way | Busy internal paths |
| **Service Bus queue** | Reliable, DLQ, back-pressure, competing consumers | A broker to run and watch; at-least-once | Commands and background work you must not lose |
| **Service Bus topic** | Many receivers with no publisher changes; filters; sessions | Teams must manage schemas carefully | Business events with several subscribers |
| **Event Grid** | Push, almost no code for Azure events, cheap per event | No message order; little storage; the handler must be reachable | Reacting to resource events and small app events |
| **Event Hubs** | Very high volume, replay, works with Kafka | No settlement or DLQ per message; partition planning matters | Measurements, clickstream, GPS, logs |
| **Storage Queues** | Cheapest, simplest | Few features | Simple background jobs |

## Production war stories

None of these three needed a big outage. Each one began with something small.

> **Production war story: the poison message that froze one order.** *(Illustrative.)* A Promotions bug published an `OrderPlaced` with no `currency`. The Delivery consumer threw `NullReferenceException`, waited a few minutes, abandoned the message and got it back. Ten times. The subscription used **sessions**. So every later message for that order (`OrderPaid`, then `OrderCancelled`) waited behind it for nearly an hour, and the customer's refund was late.
>
> **Lesson:** sort your exceptions into types. Validation and data errors go to the DLQ on the first try. Retry only short-lived errors. And alert on the DLQ size.

> **Production war story: the six-hour SMS storm.** *(Illustrative.)* The Notifications consumer sent the SMS and *then* called `Complete`. During a deployment, pods were stopped between these two steps. Locks expired and messages were delivered again. Some customers got four "Your order is on its way" texts.
>
> **Lesson:** at-least-once delivery means **every consumer must be idempotent**. Notifications now saves `messageId` in an inbox table and checks it before sending.

> **Production war story: the hot partition.** *(Illustrative.)* The first rider-tracking design split Event Hubs by `city`. On launch night in Lakeview, one partition took almost all the traffic. Its consumer fell four minutes behind, and the live map showed riders jumping from place to place.
>
> **Lesson:** partition keys need many values that are spread evenly. Changing to `riderId` spread the load across all partitions within a day.

## Interview corner

Answer aloud, and begin with the customer: what must they wait for? The product names come after that.

1. **"Why not just make every call between services synchronous with retries?"**
   Availability multiplies along a chain, delay adds up, and retries to a dead service make things worse. Use sync for questions that the user waits on. Use messaging for side effects and fan-out. *(More in [Interview bank · Junior and mid-level](#services-interview-junior).)*
2. **"Service Bus, Event Grid or Event Hubs?"**
   Business messages that must not be lost, with message order, DLQ and transactions → Service Bus. Notices to react to, above all Azure resource events → Event Grid. High-volume streams with replay → Event Hubs.
3. **"How do you guarantee a message is processed exactly once?"**
   You cannot promise exactly-once delivery. You combine at-least-once delivery with idempotent consumers (inbox table, natural idempotency, version checks). On the publishing side, use the outbox pattern. *(Harder follow-ups in [Interview bank · Senior](#services-interview-senior).)*
4. **"How do you evolve an event schema used by five teams?"**
   Within one version, only add things. Use tolerant readers and contract tests in CI. For a breaking change, publish a V2 event next to V1 and give teams time to move. *(Strategy questions in [Interview bank · Principal and architect](#services-interview-principal).)*
5. **"What's a hot partition, and how do you avoid it?"**
   One partition gets most of the traffic because the keys are uneven. Choose keys with many values that are spread evenly, and watch the lag of each partition.

## Check your understanding

1. Five services in a synchronous chain are each 99.9% available. What is the availability of the chain, roughly?

<details><summary>Answer</summary>

About 99.5%, which is around 3.6 hours of downtime a month.

</details>

2. What happens to a message published to a Service Bus topic that has no matching subscription?

<details><summary>Answer</summary>

It is dropped. Create subscriptions before you publish.

</details>

3. Duplicate detection is on. Can your consumer still see the same message twice?

<details><summary>Answer</summary>

Yes. A repeat delivery after a crash or an expired lock is not a publisher duplicate. Consumers must be idempotent.

</details>

4. A Delivery handler gets bad JSON. Abandon or dead-letter?

<details><summary>Answer</summary>

Dead-letter it at once. It can never succeed, and in a session it blocks every later message for that order.

</details>

5. A new analytics team needs last month's rider signals. Service Bus or Event Hubs?

<details><summary>Answer</summary>

Event Hubs, if the data is still within the keeping time (or captured to storage). A new consumer group can read from the start. Service Bus deletes messages once they are completed.

</details>

6. Which partition key spreads rider signals evenly: `city` or `riderId`?

<details><summary>Answer</summary>

`riderId`. It has many values spread evenly, and each rider's signals stay in order.

</details>

## Key takeaways

- **Synchronous calls tie your availability together.** Five services at 99.9% each give about 99.5% together.
- Draw Meera's line: **what must the user wait for?** Keep that synchronous. Make everything else a message.
- Know the difference between **commands** (do this, one receiver), **events** (this happened, many receivers) and **queries** (tell me).
- **Service Bus** for business messages, **Event Grid** for notices to react to, **Event Hubs** for streams, **Storage Queues** for simple jobs.
- Delivery is **at least once**. Make every consumer **idempotent**, and publish through an **outbox**.
- Order exists only **per session** (Service Bus) or **per partition** (Event Hubs). Design for wrong-order and duplicate messages.
- Treat events as **public contracts**: past-tense names, only additions within a version, tolerant readers, contract tests.
- **Dead-letter quickly** for errors that will not pass, and **alert on every DLQ**.
- Queues give you **load levelling** for free: sudden peaks become waiting lines, not outages.

## Next steps

- [Chapter 7 · Gateways, APIs and service discovery](#services-gateways)
- [Chapter 5 · Idempotency, retries and sagas](#services-resilience)
- [Chapter 4 · Observability and correlation IDs](#services-observability)

## Sources

- Microsoft Learn: [Compare Azure messaging services](https://learn.microsoft.com/en-us/azure/service-bus-messaging/compare-messaging-services) (Event Grid, Event Hubs, Service Bus).
- Microsoft Learn: Azure Service Bus documentation — queues, topics and subscriptions; message sessions; dead-letter queues; duplicate detection; transactions; Premium messaging.
- Microsoft Learn: Azure Event Grid documentation — system topics, CloudEvents schema, namespace topics with pull delivery and MQTT.
- Microsoft Learn: Azure Event Hubs documentation — partitions, consumer groups, checkpointing with `EventProcessorClient`, Kafka endpoint, Capture, Schema Registry.
- Microsoft Learn: Azure Functions Event Grid trigger (isolated worker model).
- Azure Architecture Center: Publisher-Subscriber, Competing Consumers, Queue-Based Load Leveling, Asynchronous Request-Reply, Claim-Check and Saga patterns.
- Microsoft Learn: gRPC services with ASP.NET Core; gRPC client factory integration in .NET.
- CloudEvents specification 1.0 (CNCF).
- Martin Fowler, "What do you mean by 'Event-Driven'?" (2017).
- Gregor Hohpe and Bobby Woolf, *Enterprise Integration Patterns*.
- Sam Newman, *Building Microservices* (2nd edition), chapters on communication styles.
- Chris Richardson, microservices.io: Messaging, Transactional Outbox, Idempotent Consumer patterns.
