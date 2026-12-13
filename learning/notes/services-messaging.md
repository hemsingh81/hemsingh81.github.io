---
title: Chapter 6 · Messaging and events
track: Services
date: 2026-12-01
summary: Why a failed push notification stopped SwiftBite taking orders, and how synchronous vs asynchronous communication, pub/sub and Azure Service Bus, Event Grid and Event Hubs turn a fragile call chain into a calm event-driven system.
---

## In short

When services call each other synchronously, they are only as available as the **weakest link in the chain**, and they all wait for the slowest one. Messaging breaks that chain: a service records what happened as an **event**, drops it on a broker, and moves on. On Azure, **Service Bus** carries business messages you can't lose, **Event Grid** pushes "something happened" notifications, and **Event Hubs** swallows high-speed streams like rider GPS pings. The skill is knowing which conversation needs an answer **now** and which can happen **later**.

> **Related tracks:** [Azure Services Field Guide: Ch 5 · Messaging, events, APIs and workflows](#azs-integration); [Observability and SRE: Ch 3 · Tracing across async boundaries](#sre-async-tracing).

## The crisis

**Sunday, 12:40. SwiftBite has 4 million users, and it's the lunch rush.**

Dev Sharma, now the Ordering team lead, is halfway through a biryani when his phone buzzes. Then buzzes again. Then doesn't stop.

> **ALERT: Checkout success rate 41% (threshold 98%)**

He opens the dashboard on his phone. The Ordering service is up. CPU is fine. Memory is fine. But response times on `POST /orders` have climbed from 300 ms to **28 seconds**, and most requests are timing out.

By 12:52, Sanjana Kulkarni (the SRE lead who joined back in Chapter 4) has the distributed trace up on her laptop. Thanks to the correlation IDs from [Chapter 4](#services-observability), the picture is clear within minutes:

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

The push-notification provider SwiftBite uses has a regional problem. The Notifications service is waiting on it. Ordering is waiting on Notifications. Every waiting request holds a thread and a database connection. The Ordering instances run out of both. New orders can't even start.

The same chain as a sequence, with every caller stuck behind the slowest one:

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

Maya Rao, the CTO, joins the call at 12:58 and asks the question everyone is thinking:

> "Help me understand. A message that says *'your food is being prepared'* failed to send. **Why does that stop people from buying food?**"

Nobody has a good answer. By the time Notifications is switched off with an emergency config change at 13:17, SwiftBite has lost **37 minutes of lunch-rush checkouts**: roughly 18,000 failed attempts. Some customers paid but saw an error, and a support queue builds that takes two days to clear.

In the post-incident review the next morning, the root cause gets a name: **temporal coupling**. Ordering could only succeed if Catalog, Payments, Delivery *and* Notifications were all healthy **at the same moment**. Four services had to be alive together for one customer to eat.

Maya draws a line on the whiteboard:

> "Things the customer must wait for: on the left. Things that can happen a second later: on the right. Everything on the right becomes a message."

That line is this chapter.

## The concept in plain English

### Two ways to talk: the phone call and the letter

> **Aha!** Synchronous communication is a **phone call**. Asynchronous communication is a **letter in a post box**.

- **A phone call (synchronous):** you dial, you wait, the other person must pick up *right now*, and you can't do anything else until they answer. If they're busy, you're stuck holding the phone.
- **A letter (asynchronous):** you write it, drop it in the post box, and get on with your day. The post office guarantees delivery. The recipient reads it when they're ready. If they're on holiday, the letter waits in their box.

Neither is "better". You phone the pharmacy to ask if your medicine is in stock, because you need the answer before you drive there. You send a thank-you card by post, because nobody needs to stand by the phone for it.

**In plain English:** synchronous means "I can't carry on until you answer". Asynchronous means "I've written it down somewhere safe; you'll get to it". The first is simpler; the second keeps one person's bad day from becoming everyone's.

Where the analogy breaks: a letter really is gone once posted. A message isn't "done" until a consumer processes it, and it can arrive twice, late or out of order. The post office never delivers your thank-you card twice; Service Bus sometimes will.

**Worked example: Sunday, split down Maya's line.** Ananya places ORD-7781. Prices, payment and saving the order stay phone calls, because she must know **now** whether she has bought lunch. "Your food is being prepared" becomes a letter. If the push provider hangs, her order still succeeds in under a second, and the notification arrives when Notifications recovers.

> **Boundary check:** making a call asynchronous doesn't make the work optional or the failure disappear. It **moves** the failure: from "checkout errors now" to "a backlog grows somewhere". You've bought time and isolation, and you now owe a backlog alert.

| | Synchronous (REST, gRPC) | Asynchronous (queues, topics, streams) |
|---|---|---|
| **Coupling in time** | Both sides must be up at the same moment | Sender and receiver can be up at different times |
| **Latency** | Caller waits for the full answer | Caller waits only for the broker to accept the message |
| **Availability** | Multiplies: weakest link wins | Isolated: a slow consumer only delays its own work |
| **Answer** | You get a result immediately | You get "accepted"; the result arrives later, if at all |
| **Complexity** | Simple to write and reason about | Extra moving parts: broker, retries, duplicates, ordering |
| **Debugging** | One call stack per request | Work spreads over time; needs tracing and correlation IDs |
| **Consistency** | Easier to show the user an immediate, consistent result | Eventual consistency: data catches up a moment later |
| **Best for** | Queries and decisions the user is waiting on | Side effects, notifications, fan-out, slow or bursty work |

### The availability maths of a call chain

Here's the number that silences every "just call the other service" debate.

Imagine five services in a synchronous chain, and **each one** is up 99.9% of the time. That sounds great. But a request only succeeds if *all five* are up at the same moment:

```text
0.999 x 0.999 x 0.999 x 0.999 x 0.999 = 0.995 -> 99.5%
```

| Chain length | Each service at 99.9% | Combined availability | Roughly down per 30-day month |
|---|---|---|---|
| 1 service | 99.9% | 99.9% | about 43 minutes |
| 3 services | 99.9% | 99.7% | about 2.2 hours |
| 5 services | 99.9% | 99.5% | about 3.6 hours |
| 10 services | 99.9% | 99.0% | about 7.2 hours |

> **Aha!** Every synchronous hop you add **multiplies** your failure chance. Five "highly available" services in a chain give you a system that's down five times as often as any one of them. Messaging cuts the chain: Notifications being down no longer counts against checkout at all.

And availability isn't the only cost. **Latency adds up** along the chain, and **the slowest call sets the pace**. One service with a bad day spreads that bad day upstream, exactly as it did on Sunday at 12:40.

**The everyday analogy:** old Christmas lights wired in series. One dead bulb and the whole string goes dark, and the longer the string, the more likely one bulb is dead. Messaging rewires the string in parallel.

> **Boundary check:** the multiplication assumes failures are **independent**. Services sharing one database, one region or one DNS resolver fail together, so the real number can be better or much worse. And messaging adds a dependency of its own: the broker. Service Bus being unreachable still stops the publish, which is one reason the outbox writes to Ordering's own database first.

**Edge cases and exceptions:**

- **Parallel calls still multiply.** Calling Catalog and Promotions at the same time saves latency, not availability: you still need both.
- **Retries and fallbacks raise per-hop availability.** A call with a sensible retry and a cached fallback may be far better than its raw uptime. That's [Chapter 5](#services-resilience)'s job, and it works best on short chains.

> **Mini-challenge:** after the redesign, checkout needs Catalog, Payments, Ordering's database and nothing else. Notifications, Delivery and Promotions are behind a topic. If each piece is 99.9%, roughly what's checkout's availability, and what happened to Notifications' 99.9%?
>
> <details><summary>Answer</summary>
>
> About 99.7% (three links). Notifications' availability no longer counts against checkout at all; it now affects only how **late** confirmations arrive. That's the whole argument of the chapter in one number.
>
> </details>

### When synchronous is still the right call

Messaging is not a religion. Keep synchronous calls when:

- **The user is waiting for the answer to decide something.** "Is this dish still available, and what does it cost?" must be answered now, before payment.
- **It's a query, not a side effect.** Reading data is a natural fit for request/response.
- **The answer changes what happens next in the same request.** If payment authorisation fails, you show an error *now*.
- **The interaction is short, internal and well protected** with timeouts, retries and a circuit breaker (all from [Chapter 5](#services-resilience)).

> **Mini-challenge:** sync or async? (a) Checking a promo code before payment. (b) Telling Spice Route Kitchen's tablet about a new order. (c) Updating Ananya's loyalty points. (d) Asking Payments to refund a cancelled order.
>
> <details><summary>Answer</summary>
>
> (a) **Sync**: the price depends on it. (b) **Async** event, with an alert if the kitchen hasn't acknowledged within a few minutes. (c) **Async**: nobody waits for points. (d) **Async command** to Payments, idempotent and tracked: the customer is told "refund on its way", not made to wait on PayFlow.
>
> </details>

#### REST or gRPC?

Both are synchronous. They differ in format and transport.

| | REST over HTTP/JSON | gRPC over HTTP/2 + Protocol Buffers |
|---|---|---|
| **Contract** | OpenAPI (often written after the code) | `.proto` file, contract-first, code generated |
| **Payload** | Text JSON: readable, larger | Binary protobuf: compact, fast to parse |
| **Transport** | HTTP/1.1 or HTTP/2 | HTTP/2 required (multiplexing, streaming) |
| **Streaming** | Limited (SSE, WebSockets bolted on) | Built-in: server, client and bidirectional streaming |
| **Browser support** | Native | Needs gRPC-Web or a translating proxy |
| **Best for** | Public and partner APIs, browser clients, broad tooling | Internal service-to-service calls with tight latency budgets |
| **Watch out** | Chatty, loosely typed, easy to break silently | Harder to debug by eye; some gateways and load balancers need HTTP/2 end to end |

SwiftBite uses **REST at the edge** (mobile, web, partners) and **gRPC internally** for one hot path: Ordering asking Catalog for live prices during checkout.

**The everyday analogy:** REST is a letter in plain English that anyone can read; gRPC is a form in a shared shorthand that's fast to fill in and process, but only if both sides have the same codebook (the `.proto` file).

**Edge cases and exceptions:**

- **HTTP/2 connections stick.** gRPC reuses one long-lived connection, so a Kubernetes Service that balances **connections** sends all of Ordering's calls to one Catalog pod. Use client-side load balancing, a mesh, or a proxy that balances per request.
- **Ingress has to speak HTTP/2.** On Container Apps, set the ingress transport for gRPC (check the current setting name); otherwise calls fail in ways that look like network errors.
- **Deadlines, not just timeouts.** Set a gRPC deadline from the caller's remaining budget so Catalog stops working on prices nobody is waiting for.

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

> **Watch out!** Protobuf field numbers are the contract. **Never reuse or renumber a field.** Add new fields with new numbers; mark removed ones `reserved`. Renumbering is the gRPC version of renaming a database column: everything that was compiled against the old contract quietly reads the wrong data.

### Messages, events and commands: three kinds of letters

Not all letters are the same, and mixing them up causes most messaging mess.

| | **Command** | **Event** | **Query** |
|---|---|---|---|
| **Meaning** | "Please do this." | "This happened." | "Tell me this." |
| **Tense** | Imperative: `DispatchRider` | Past tense: `OrderPlaced` | Question: `GetOrderStatus` |
| **Who receives it** | Exactly one handler that owns the action | Zero, one or many subscribers; the sender doesn't care | One responder |
| **Can it be refused?** | Yes, the receiver may reject it | No, it's a fact; it already happened | N/A |
| **Coupling** | Sender knows who should act | Sender doesn't know who listens | Caller knows who answers |
| **Typical transport** | Queue | Topic / event broker / stream | Synchronous call |
| **SwiftBite example** | `SendSmsCommand` to Notifications | `OrderPlaced` from Ordering | `GetPrices` to Catalog |

> **Aha!** If you can't name your message in the **past tense**, it's not an event, it's a command wearing an event costume. `SendConfirmationEmail` published to a topic "for whoever wants it" is a design smell: there's really one intended receiver, and the sender secretly depends on it.

**Message** is the umbrella word: the envelope on the wire, with a body plus metadata (ID, type, correlation ID, timestamps).

**In plain English:** a command asks one owner to act and can be refused; an event reports a fact to anyone interested and can't be argued with; a query just wants an answer.

**Edge cases and exceptions:**

- **An event nobody handles is fine; a command nobody handles is a bug.** If `DispatchRider` sits in a queue with no consumer, an order goes undelivered. Alert on command queue age much more tightly than on event backlogs.
- **The sender who secretly waits.** If Ordering publishes `OrderPlaced` and then polls Delivery until a rider is assigned, it's a synchronous call with extra steps. Make the waiting explicit (request-reply or an orchestrated saga), or remove it.

> **Mini-challenge:** classify each: `RiderAssigned`, `CancelOrder`, `RefundPayment`, `MenuItemSoldOut`, `GetDeliveryEta`.
>
> <details><summary>Answer</summary>
>
> Events: `RiderAssigned`, `MenuItemSoldOut` (past-tense facts). Commands: `CancelOrder`, `RefundPayment` (requests one owner may refuse; Payments should reject a refund for an already-refunded order). Query: `GetDeliveryEta`. Note that a past-tense name like "sold out" is still an event even if it sounds like an instruction to hide the dish.
>
> </details>

### Messaging patterns you'll use every week

#### Point-to-point queue

One sender, one logical receiver. The queue holds work until someone takes it. Think of a **ticket rail in a restaurant kitchen**: the waiter clips the order on the rail, and the next free cook takes it.

#### Competing consumers

Several instances of the *same* receiver read from one queue, and each message goes to exactly one of them. More cooks on the same rail means orders get cooked faster. This is how you scale a consumer horizontally: add instances, and the broker spreads the work.

**Edge cases and exceptions:**

- **Competing consumers lose order.** Message 2 can finish before message 1 on a different instance. If order matters for one key, use sessions (below).
- **More consumers can be worse.** Twenty instances hammering one Azure SQL database just move the bottleneck. Cap concurrency at what the slowest dependency can take.

#### Publish/subscribe

One sender publishes to a **topic**; every **subscription** gets its own copy. It's a **newsletter**: the publisher sends one issue, and every subscriber gets it in their own inbox. Adding a new subscriber needs **no change to the publisher**. This is the pattern that would have saved Sunday lunch.

> **Boundary check:** a subscription only receives messages published **after** it exists. The Analytics team that subscribes on Wednesday gets nothing from Monday. If a new consumer needs history, that's a job for a stream with retention (Event Hubs) or a one-off backfill, not a topic.

Competing consumers and publish/subscribe side by side:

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

Sometimes you need an answer, but not *right now*, or the work takes minutes. The sender puts a `ReplyTo` address and a `CorrelationId` on the request; the receiver sends the result back to that address later. Think of **posting a form and getting a reply letter** with your reference number on it. On HTTP, the matching pattern is *Asynchronous Request-Reply*: return `202 Accepted` with a status URL the client can poll.

Where the analogy breaks: a reply letter that never comes is obvious after a fortnight. A reply message that never comes is silent unless you set a timeout and decide what "no answer" means (retry, escalate or fail the request).

#### Three flavours of event

Martin Fowler famously pointed out that "event-driven" means at least three different things. Choose deliberately.

| Flavour | What the event carries | Receiver does | Pros | Cons |
|---|---|---|---|---|
| **Event notification** | Just "this happened" + an ID: `OrderPlaced { orderId }` | Calls back to the sender for details if needed | Tiny events, sender stays the source of truth | Callback traffic; receiver is coupled to the sender being up |
| **Event-carried state transfer** | The data the receivers need: items, address, totals | Keeps its own local copy; no callback | Receivers fully independent, even if the sender is down | Bigger events; data duplicated; schema discipline matters |
| **Event sourcing** | Every change as an event; the **log is the database** | Rebuilds state by replaying events | Complete audit trail, time travel, rebuild read models | Steep learning curve; querying and versioning are hard |

SwiftBite uses **event-carried state transfer** for `OrderPlaced` (Delivery needs the address and items without calling back to Ordering in the middle of a lunch rush) and plain **notification** events for low-value signals like `MenuImageUploaded`. It does **not** use full event sourcing except in Payments' ledger, where an append-only history is exactly what the auditors want.

**Edge cases and exceptions:**

- **Stale local copies.** With event-carried state, Delivery's copy of the address is as old as the last event. If Ananya changes her address after ordering, Ordering must publish `DeliveryAddressChanged`, or Delivery drives to the old one.
- **Personal data everywhere.** Every subscriber now stores names and addresses. Carry only what consumers need, and include their stores in your data-retention and deletion processes.
- **Callback storms.** With thin notifications, ten subscribers each calling Ordering back for details multiply Ordering's read load by ten during the lunch rush.

Here's what Delivery does with each of the first two flavours when an order is placed:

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

[Chapter 5](#services-resilience) introduced sagas. The messaging style decides who's in charge:

- **Choreography:** each service reacts to events and emits its own. Like **dancers who know the music**: no conductor, everyone listens. Great for simple flows; hard to see the whole dance once there are many steps.
- **Orchestration:** one coordinator sends commands and tracks state. Like an **orchestra with a conductor**. Easier to see, change and monitor complex flows, at the cost of a central component.

Rule of thumb: **choreograph notifications and side effects; orchestrate business processes with steps that must be compensated** (payment, refund, rider reassignment).

> **Boundary check:** choreography has no single place that knows an order is stuck. If `RiderAssigned` never arrives, nobody notices unless someone watches for the **absence** of an event. Add a timeout (a scheduled message: "check this order in 10 minutes") or an orchestrator once the flow matters.

## Monolith vs microservices

In the original SwiftBite monolith from [Chapter 1](#services-monolith), "sending a confirmation" was a method call:

```csharp
// The monolith: in-process, same transaction, same memory
await _orders.SaveAsync(order);
await _notifications.SendOrderConfirmedAsync(order);   // just a method call
```

It was fast and simple, and it failed in the same way the whole app failed: all together. When the codebase got bigger, the team used **in-process domain events** (for example with a mediator) so modules didn't call each other directly. That's the same publish/subscribe idea, just inside one process.

| Concern | In a monolith | In a distributed system |
|---|---|---|
| **How modules talk** | Method calls or in-process events | Network calls or messages through a broker |
| **Failure** | All-or-nothing: if the process is up, every module is up | Partial: one service can be down while others are up |
| **Transactions** | One database transaction covers the order *and* the notification record | No shared transaction; need outbox, idempotency and eventual consistency |
| **Speed** | Nanoseconds | Milliseconds, plus broker hops |
| **Ordering** | Code runs in the order you wrote it | Messages may arrive late, twice or out of order |
| **Adding a new reaction** | Edit and redeploy the monolith | Add a new subscription; the publisher doesn't change |
| **Observability** | One stack trace | Trace across processes and time ([Chapter 4](#services-observability)) |
| **Back-pressure** | Thread pool and DB pool shared by everything | A queue absorbs bursts; consumers drain at their own pace |

> **Aha!** The monolith had temporal coupling too, but you never noticed, because everything lived and died together. Splitting into services **turns hidden coupling into visible failures**. Messaging is how you remove the coupling instead of just moving it onto the network.

> **Mini-challenge:** in the modular monolith, Ordering raises an in-process `OrderPlaced` domain event after saving, and a handler sends the confirmation. The process crashes between the save and the handler. What does the customer get, and how is the distributed version better?
>
> <details><summary>Answer</summary>
>
> A saved order and no confirmation, ever: in-process events live in memory and die with the process. The distributed design writes an outbox row in the same transaction as the order, so the event survives the crash and is published when the relay next runs. The broker version is slower but **durable**.
>
> </details>

### The broken way people "fix" it

When teams first split a monolith, they often turn every method call into an HTTP call: a **distributed monolith**. All the costs of distribution, none of the independence. SwiftBite's Sunday incident is the textbook symptom. The fix isn't more retries (retries against a dead service just make the queue of waiting threads longer). The fix is **changing the shape of the conversation**.

## The Azure solution

### The four Azure messaging services at a glance

Azure has four main options, and they solve different problems. Picking the wrong one is the most common messaging mistake on Azure.

> **Aha!** Ask one question first: **"Am I sending business data I must never lose, a notification that something happened, or a firehose of telemetry?"** Those three answers map to **Service Bus**, **Event Grid** and **Event Hubs**. Storage Queues are the budget option for simple background jobs.

| | **Service Bus** | **Event Grid** | **Event Hubs** | **Storage Queues** |
|---|---|---|---|---|
| **Analogy** | Registered post with tracking | A doorbell that rings everyone who asked | A conveyor belt you can rewind | A simple in-tray |
| **Model** | Queues; topics with subscriptions | Push events to handlers; pull via namespace topics | Partitioned, append-only stream | Simple queue |
| **Designed for** | High-value business messages and commands | Reacting to state changes, mostly Azure and app events | Telemetry and streams at very high throughput | Cheap, simple background work |
| **Delivery** | Pull (consumers receive); peek-lock | Push to webhooks, Functions, queues; or pull | Consumers read at their own offset | Pull with visibility timeout |
| **Ordering** | FIFO per **session** | Not guaranteed | Ordered **within a partition** | Best effort |
| **Duplicates** | Duplicate detection window; at-least-once | At-least-once | At-least-once; you track checkpoints | At-least-once |
| **Dead-lettering** | Built-in DLQ per queue and subscription | Dead-letter to a storage container | No DLQ: you handle bad events in code | Poison handling is your code |
| **Transactions** | Yes, within one namespace | No | No | No |
| **Replay** | No (once completed, it's gone) | No | Yes, within retention, by resetting offsets | No |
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

These services combine well. A common pattern: **Event Grid** notices a blob was uploaded and pushes the event into a **Service Bus** queue, so a consumer can process it with retries, DLQ and back-pressure.

> **Mini-challenge:** pick a service for each: (a) every tap in the app, for the data team, about 20,000 events a second (illustrative); (b) `PaymentCaptured`, which Payments, Ordering and the ledger all care about; (c) "a Key Vault secret expires in 30 days"; (d) a nightly "rebuild search index" job.
>
> <details><summary>Answer</summary>
>
> (a) **Event Hubs**: volume and replay. (b) **Service Bus topic**: business-critical, several subscribers, DLQ. (c) **Event Grid** system topic: Azure publishes it for free. (d) **Storage Queue** (or a scheduled job): simple, cheap, one consumer.
>
> </details>

### Service Bus: the registered post

Service Bus is the backbone of SwiftBite's business messaging. Here are the features you'll actually use.

**Queues and topics**
- A **queue** is point-to-point: competing consumers each take different messages.
- A **topic** is publish/subscribe: each **subscription** behaves like its own queue and receives a copy.
- **Subscription filters** decide which copies a subscription gets:
  - **Correlation filters** match on properties (`Subject = 'OrderPlaced'`). They're fast and should be your default.
  - **SQL filters** allow expressions (`city = 'Lakeview' AND total > 5000`). They're flexible but cost more to evaluate.
  - **SQL actions** can modify message properties as the copy is made.

**Peek-lock and settlement**
A consumer receives a message under a **lock**. It then settles it one of four ways:

| Settlement | Meaning | When |
|---|---|---|
| `Complete` | "Done, delete it." | Success |
| `Abandon` | "Couldn't do it now, put it back." Delivery count goes up | Transient failure |
| `DeadLetter` | "This will never work, park it." | Bad data, business rule violation |
| `Defer` | "Not yet; I'll ask for it by sequence number later." | Out-of-order arrival you want to handle later |

If the consumer crashes, the lock expires and the message comes back. After `MaxDeliveryCount` attempts (default 10), Service Bus moves it to the **dead-letter queue** automatically.

One message's life under peek-lock:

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

**Sessions: ordering where it matters**
Messages with the same `SessionId` are delivered **in order to one consumer at a time**. SwiftBite sets `SessionId = orderId`, so `OrderPlaced`, `OrderPaid` and `OrderCancelled` for the same order are never processed out of order, while thousands of *different* orders are processed in parallel.

**Duplicate detection**
With duplicate detection on, Service Bus drops a message whose `MessageId` it has already seen within a configured window. Set `MessageId` to something meaningful (the event ID), not a random GUID per send attempt, or the feature does nothing.

**Scheduled messages and TTL**
- `ScheduledEnqueueTime` delivers a message in the future: "If no rider has accepted in 3 minutes, escalate."
- `TimeToLive` expires messages that are no longer useful: a "rider is 2 minutes away" push is pointless an hour later.

**Transactions**
Within one namespace, you can receive, send and complete in one atomic operation: take a message from one queue and send its follow-up to another, all or nothing.

**Standard vs Premium**

| | Standard | Premium |
|---|---|---|
| **Resources** | Shared, multi-tenant | Dedicated capacity (messaging units) |
| **Performance** | Variable under noisy neighbours | Predictable throughput and latency |
| **Message size** | Small messages | Much larger messages (check current limits) |
| **Networking** | Public endpoint, IP filtering | Private endpoints, VNet integration |
| **Resilience extras** | — | Availability zones, geo-replication and disaster-recovery options (check current features) |
| **Best for** | Dev, test, low-volume production | Business-critical production traffic |

SwiftBite runs **Premium** in production (private endpoints are non-negotiable after [Chapter 10](#services-security)) and **Standard** in dev and test.

> **Watch out!** Large payloads don't belong in messages. Use the **Claim Check pattern**: store the big thing (a scanned invoice, a 5 MB menu file) in Blob Storage and send only a reference.

**Worked example: ORD-7781 reaches Delivery.** The relay sends `OrderPlaced` with `MessageId` = the event ID and `SessionId` = `ORD-7781`. The `delivery` subscription's correlation filter matches `Subject = 'OrderPlaced'`, so it gets a copy. A Delivery instance accepts the session `ORD-7781`, locks the message, creates a dispatch request and completes it. Five seconds later `OrderPaid` arrives in the same session and goes to the same instance, strictly after the first. Meanwhile 31 other sessions are being processed in parallel.

> **Boundary check:** duplicate detection catches the **publisher** sending the same `MessageId` twice. It does nothing about the broker **redelivering** a message to your consumer after a lock expires. Consumer idempotency is still your job.

**Edge cases and exceptions:**

- **A topic with no matching subscription drops the message.** Publish succeeds and the message goes nowhere. Create subscriptions (and a catch-all for audit if you need one) before you start publishing.
- **Handlers longer than the lock.** If processing outlasts the lock, another consumer gets the message too. Keep handlers short, or rely on auto lock renewal (as the consumer below does) within its limits. Per-order ordering in depth: [Per-order ordering with Service Bus sessions](#messaging-delivery/h-4-per-order-ordering-with-service-bus-sessions).
- **Prefetch plus slow handlers.** Prefetched messages are already locked; if they wait too long in memory, the locks expire and they come back as duplicates. Keep prefetch small for slow work.

> **Mini-challenge:** Sanjana turns on duplicate detection for the `order-events` topic and says the SMS storm (see the war stories) "can't happen again". Is she right?
>
> <details><summary>Answer</summary>
>
> No. The storm came from **redelivery** after locks expired while pods were killed, not from the publisher sending twice. Duplicate detection never sees redeliveries. Only an idempotent consumer, with the inbox table, stops the extra texts.
>
> </details>

### Event Grid: the doorbell

Event Grid is a **push** service for reacting to things that happened. You don't poll it; it calls you.

- **System topics:** Azure services publish their own events. "Blob created in `menu-images`", "Key Vault secret near expiry", "resource deleted". No code needed on the publisher side.
- **Custom topics:** your app publishes its own lightweight events.
- **Event handlers:** Azure Functions, webhooks, Service Bus queues/topics, Event Hubs, Storage Queues.
- **CloudEvents:** Event Grid supports the CNCF **CloudEvents 1.0** schema, a vendor-neutral envelope (`id`, `source`, `type`, `subject`, `time`, `data`). Prefer it for new designs.
- **Retries and dead-lettering:** failed pushes are retried with backoff; undeliverable events can be dead-lettered to a storage container.
- **Namespace topics:** the newer Event Grid namespace model adds **pull delivery** (consumers fetch events at their own pace) and an **MQTT broker** for device scenarios such as rider phones or delivery-bag sensors.

SwiftBite's first Event Grid use is perfect for it: when a restaurant uploads a menu photo to Blob Storage, a **system topic** fires, and a Function creates thumbnails.

Where the analogy breaks: a doorbell rings once and waits. Event Grid keeps ringing on failure (with backoff) and can ring twice for one visitor, so handlers must be idempotent and quick to acknowledge.

> **Boundary check:** Event Grid is a delivery service, not a buffer you can lean on. It retries for a limited time, then dead-letters or drops. If the handler may be down for hours, push into a Service Bus queue and let the queue hold the backlog.

**Edge cases and exceptions:**

- **Webhook endpoints must prove they want events.** Event Grid validates a new webhook subscription with a handshake; a handler that doesn't answer it never receives anything.
- **Events can arrive out of order.** A "blob deleted" can overtake "blob created" for the same file. Check the current state before acting.

> **Mini-challenge:** the thumbnail Function writes each thumbnail into the same `menu-images` container. On the first day, the Function bill climbs every minute. Why?
>
> <details><summary>Answer</summary>
>
> Every thumbnail is a new blob, which fires another `BlobCreated` event, which makes a thumbnail of the thumbnail, and so on. Write thumbnails to a different container, or filter the subscription by subject prefix so only original uploads trigger the Function.
>
> </details>

### Event Hubs: the conveyor belt

Event Hubs is built for **volume**. Every active rider's phone sends a GPS ping every few seconds. At 6,000 riders on a busy evening, that's thousands of tiny events per second, around the clock, forever. You don't want each ping to be a "registered letter". You want a conveyor belt.

- **Partitions:** the stream is split into ordered lanes. Events with the same **partition key** (SwiftBite uses `riderId`) land in the same partition, in order.
- **Consumer groups:** each group is an independent reader of the *whole* stream with its own position. The live map, the ETA model and the fraud detector each read every ping without stepping on each other.
- **Checkpointing:** a consumer records its offset (in Blob Storage, with the .NET `EventProcessorClient`). After a restart, it continues from the last checkpoint. That's at-least-once: events since the last checkpoint are read again.
- **Retention and replay:** events stay for a retention period, so a new consumer can start from the beginning, and a buggy consumer can rewind and reprocess.
- **Kafka endpoint:** existing Kafka clients can talk to Event Hubs without running Kafka (on tiers that support it).
- **Capture:** automatically writes the stream to Blob Storage or Data Lake files for analytics, with no code.

> **Watch out!** **Hot partitions.** If you partition by `city` and 95% of your riders are in Lakeview, one partition does 95% of the work and the rest sit idle. Choose a partition key with many, evenly spread values.

**Worked example: sizing the rider stream.** 6,000 riders pinging every 5 seconds is about 1,200 events a second, each a few hundred bytes (illustrative). Partitioned by `riderId` across, say, 16 partitions, each partition carries about 75 events a second, and the live map can run up to 16 readers in parallel, one per partition. Partitions are the ceiling on reader parallelism, so choose the count for next year's riders, not this month's.

> **Boundary check:** Event Hubs has no per-event retry or dead-letter queue. One event that crashes the reader blocks its partition until your code skips it. Catch, log and park bad events yourself; don't let them stop the belt.

**Edge cases and exceptions:**

- **Partition count is hard to change.** You can't reduce it, and increasing it depends on the tier (check the current docs); adding partitions also changes which partition a key maps to.
- **Lag is the metric that matters.** A reader falling behind shows stale positions long before anything errors. Alert on consumer lag per partition.

### Storage Queues: the in-tray

Simple, cheap, durable and scalable. No topics, sessions, transactions or built-in DLQ (the Functions trigger adds a poison queue for you). Perfect for "generate tonight's restaurant invoice PDFs". If you find yourself building ordering, dedup and dead-lettering on top of Storage Queues, you wanted Service Bus.

### SwiftBite's event-driven checkout redesign

Maya's whiteboard line becomes the new design. **Left of the line** (the customer waits): price check, payment authorisation, saving the order. **Right of the line** (can happen a second later): everything else.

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

1. **Ordering's critical path shrank from five calls to two** (prices and payment), both protected with timeouts and circuit breakers.
2. The order is saved together with an **outbox row** in the same SQL transaction ([Chapter 5](#services-resilience)), so the event is never lost and never sent for an order that wasn't saved.
3. A relay publishes `OrderPlaced` to the `order-events` **topic**. Delivery, Notifications, Promotions and Analytics each have their own **subscription**.
4. If Notifications is down, its subscription simply **fills up**. Orders keep flowing. When Notifications recovers, it drains the backlog, and customers get their (slightly late) message.
5. Rider GPS runs on **Event Hubs**, completely separate from order traffic.
6. Menu images use an **Event Grid system topic**: no custom publisher code at all.

> **Aha!** On the next lunch rush where the push provider failed (it happened again three months later), the only symptom was a growing queue on the `notifications` subscription and an alert in Sanjana's channel. **Checkout success rate: 99.7%.** Nobody's lunch was interrupted, including Dev's.

**Edge cases and exceptions:**

- **Not every subscriber is equally relaxed.** A Notifications backlog means late texts; a Delivery backlog means food going cold with no rider. Give each subscription its own backlog-age alert: minutes for Delivery, much longer for Analytics.
- **The outbox relay is now on the critical path for side effects.** If it stops, orders are saved but nothing downstream hears. Alert on the age of the oldest unsent outbox row.

> **Mini-challenge:** the push provider fails again, for two hours this time. Notifications drains its backlog when it recovers, and Ananya gets "your food is being prepared" an hour after she has eaten. What should the design do about that?
>
> <details><summary>Answer</summary>
>
> Give time-sensitive messages a `TimeToLive` (or have the consumer check the order's current state) so stale notifications are dropped or replaced with something still true, like "delivered". Late is fine for an email receipt; it's wrong for "being prepared".
>
> </details>

### The code

All code below is **shape only — check names against the package version you install**. It uses `Azure.Messaging.ServiceBus`, `Azure.Messaging.EventHubs`, `Microsoft.Extensions.Azure` and `Azure.Identity`, with **managed identity** instead of connection strings ([Chapter 10](#services-security)).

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

> **Watch out!** In the real system this method is called by the **outbox relay**, not directly from the HTTP handler. Publishing straight after `SaveChanges()` creates the "saved but never published" and "published but rolled back" bugs that [Chapter 5](#services-resilience) fixes.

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

Two habits worth stealing from that code:

- **Dead-letter fast for errors that will never succeed** (bad JSON, broken business rule). Retrying them ten times just wastes time and, in a session, **blocks every later message for that order**.
- **Abandon for transient errors** and let the delivery count do its job.

> **Try this yourself:** In the Azure portal, open a Service Bus subscription and look at **Dead-letter message count**. Then use **Service Bus Explorer** to peek a dead-lettered message and read its `DeadLetterReason` and `DeadLetterErrorDescription`. Set an Azure Monitor alert on that metric: **a DLQ nobody watches is a black hole**.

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

> **Aha!** GPS pings are naturally **idempotent**: "rider R is at position P at time T" can be applied twice without harm. That's why a stream with at-least-once delivery and batched checkpoints is fine here, while payments need Service Bus sessions, duplicate detection and an inbox table.

### Should you use a messaging library?

The raw Azure SDKs are fine for a handful of consumers. Once you have dozens, libraries remove a lot of plumbing: retries, outbox, inbox, sagas, serialisation and test harnesses.

| Option | What it gives you | Watch out |
|---|---|---|
| **Raw Azure SDKs** | Full control, no extra dependency, every broker feature | You write retries, outbox, inbox and conventions yourself |
| **MassTransit** | Rich abstractions, sagas, outbox, many transports including Service Bus | Licensing changed for newer major versions: **check current licence** |
| **NServiceBus** | Mature, enterprise-grade, sagas, outbox, strong tooling | Commercial licence |
| **Wolverine** | Modern .NET messaging and mediator, outbox, Service Bus transport | Smaller community: **check current licence and support** |
| **Dapr pub/sub** | Language-neutral sidecar; swap brokers via config; built into Container Apps | Lowest-common-denominator features; another runtime to understand |

SwiftBite stays on the raw SDKs plus a small in-house outbox library for its first six services, then standardises on one library once the team grows past 15 services. Whatever you choose, **pick one per company**, not one per team.

### Designing events that age well

Events are **public contracts**. Once three teams subscribe to `OrderPlaced`, changing it is like changing a public API, except you can't see who's calling.

**Naming**
- Past tense, business language: `OrderPlaced`, `RiderAssigned`, `PaymentCaptured`. Not `OrderTableUpdated`.
- Name the **business fact**, not the technical cause.

**Envelope**
Every SwiftBite event carries the same metadata (CloudEvents-style):

| Field | Example | Why |
|---|---|---|
| `id` | `5f1c…` | Deduplication and idempotency |
| `type` | `swiftbite.ordering.OrderPlaced` | Routing and filtering |
| `source` | `/services/ordering` | Who produced it |
| `subject` | `orders/ORD-7781` | What it's about |
| `time` | `2026-…T12:40:03Z` | When it happened (not when it was sent) |
| `dataversion` | `1` | Schema version |
| `traceparent` | `00-4bf9…-01` | Distributed tracing ([Chapter 4](#services-observability)) |

**Schema versioning**
- **Additive changes only** (new optional fields) within a version. Consumers ignore fields they don't know: the **tolerant reader** pattern.
- **Never** rename, remove or change the meaning or type of a field in place.
- For a breaking change, publish **`OrderPlacedV2` alongside V1** for a migration period, then retire V1 once every subscriber has moved.
- Keep a **schema registry**. Event Hubs includes a **Schema Registry** (Avro and JSON Schema) for streaming payloads; for Service Bus, many teams keep JSON Schemas in a shared contracts repository and check them in CI.

**Contracts and ownership**
- The **publisher owns** the event schema.
- Consumers write **consumer-driven contract tests** ("I rely on `address.postcode` being present"), so the publisher's CI fails before a breaking change ships.

**The everyday analogy:** an event schema is a printed form that other offices file away. You can add a new optional box at the bottom; you can't move or relabel boxes, because the other offices have already built their filing around them.

**Edge cases and exceptions:**

- **New enum values break strict readers.** Adding `"Scheduled"` to `orderType` is additive on paper but crashes a consumer with a `switch` that throws on unknown values. Tell consumers to handle "unknown", and announce new values.
- **Event time vs processing time.** `time` is when it happened. A backlog drained an hour later must not stamp "delivered at" with the processing time.

> **Mini-challenge:** Ordering wants to change `TotalMinor` from "total before delivery fee" to "total including delivery fee". The type stays `long`. Additive or breaking?
>
> <details><summary>Answer</summary>
>
> Breaking, and the worst kind: same name, same type, new meaning, so no schema check notices. Promotions would silently compute discounts on the wrong amount. Add a new field (`TotalWithDeliveryMinor`) and leave the old one's meaning alone.
>
> </details>

### Ordering and the exactly-once myth

> **Watch out!** **"Exactly-once delivery" doesn't exist across a network.** Brokers deliver **at least once** (you may see duplicates) or **at most once** (you may lose messages). What you *can* build is **exactly-once processing**: at-least-once delivery plus an **idempotent consumer**.

The ways duplicates happen are boringly common:
- the consumer finished the work but crashed before `Complete`;
- the lock expired during a long GC pause;
- the publisher timed out waiting for the broker's acknowledgement and sent again;
- an Event Hubs consumer restarted from its last checkpoint.

How to be idempotent (more in [Chapter 5](#services-resilience)):
- **Inbox table:** store processed message IDs in the same transaction as your changes.
- **Natural idempotency:** "set status to Dispatched" is safe twice; "add 1 to count" is not.
- **Version checks:** ignore an update older than what you already have.

And ordering:
- Service Bus gives FIFO **per session**; Event Hubs gives order **per partition**. **Nothing gives global order at scale**, and you rarely need it.
- Design handlers to cope with "`OrderCancelled` arrived before `OrderPlaced`": defer, park or reconcile.

**The everyday analogy:** a lift button. Pressing it five times doesn't bring five lifts, because the lift system treats "call the lift to floor 3" as one request however often you press. An idempotent consumer is a lift button; a non-idempotent one is a vending machine.

**Worked example: one duplicate, two outcomes.** Notifications receives `OrderPlaced` for ORD-7781, sends the SMS, and the pod is killed before `Complete`. Forty seconds later the lock expires and another instance receives the same message.

| | Without an inbox | With an inbox |
|---|---|---|
| Second delivery | Sends a second SMS | Finds the `MessageId` already recorded, skips, completes |
| What Ananya sees | Two texts | One text |

> **Boundary check:** an inbox table makes **your** database changes idempotent. It can't make an external side effect idempotent if you record the ID **after** calling the SMS provider and crash in between. For external calls, pass an idempotency key the provider honours, or accept a rare duplicate and say so. More in [The inbox: the outbox's twin](#messaging-outbox/h-the-inbox-the-outbox-s-twin).

### Poison messages, back-pressure and load levelling

- **Poison message:** a message that crashes the consumer every time. Detect it (delivery count), **dead-letter it**, alert on it, and give someone a tool to fix and resubmit it.
- **Back-pressure:** consumers must pull only what they can handle (`MaxConcurrentCalls`, prefetch limits). A consumer that grabs 5,000 messages and then falls over just causes 5,000 redeliveries.
- **Queue-based load levelling:** at 19:00 on Friday, orders spike 6x. The queue **absorbs the spike**, and consumers process at a steady rate, scaling out with **KEDA** on Container Apps based on queue length ([Chapter 8](#services-compute)). The database behind them never sees the spike.

**The everyday analogy:** a restaurant's ticket rail on a Friday night. The waiters can clip orders far faster than the kitchen cooks them; the rail gets long, the kitchen cooks at its steady best, and nobody throws pans. The rail is the queue.

**Worked example: will the backlog clear?** Illustratively, orders arrive at 600 a minute for the 19:00–20:00 peak and 100 a minute afterwards, and the consumers can do 400 a minute. The backlog grows by 200 a minute for an hour, to 12,000, then shrinks by 300 a minute, clearing about 40 minutes after the peak. Whether that's acceptable depends on the subscriber: fine for Analytics, not for Delivery.

> **Boundary check:** load levelling only works when consumers can keep up **on average**. If arrivals exceed capacity all evening, the queue doesn't level the load; it just stores a growing disaster until messages expire or the namespace fills. Watch backlog age, not just length.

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

### Testing asynchronous systems

Async systems fail in the gaps between services, so test the gaps.

| Test type | What it proves | Tools |
|---|---|---|
| **Unit tests of handlers** | The handler does the right thing with a given event, and is idempotent (call it twice!) | xUnit/NUnit, in-memory fakes |
| **Contract tests** | Publisher and subscriber agree on the schema | JSON Schema checks in CI, Pact-style consumer-driven contracts |
| **Integration tests with a real broker** | Settlement, sessions, DLQ and retries behave as expected | Testcontainers; the **Service Bus emulator** and **Event Hubs emulator** for local runs (check current status and feature gaps); Azurite for storage; or a real dev namespace |
| **End-to-end tests** | A business flow completes across services | Polling assertions with timeouts ("eventually the order is Dispatched"), never `Thread.Sleep(5000)` |
| **Chaos and failure tests** | The system survives a consumer being down | Stop a consumer, place orders, restart it, check the backlog drains ([Chapter 11](#services-scale)) |

The chaos test from the last row, step by step:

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

> **Mini-challenge:** Write a test that sends the same `OrderPlaced` message **twice** to the Delivery handler and asserts that only **one** dispatch request exists. If that test is hard to write, your handler isn't idempotent yet.

### Pros, cons and trade-offs

| Choice | Pros | Cons | Use when |
|---|---|---|---|
| **Synchronous REST** | Simple, immediate answer, easy debugging | Temporal coupling, cascading failures, latency adds up | User is waiting; queries; short internal calls with resilience |
| **Synchronous gRPC** | Fast, typed contracts, streaming | Harder to debug and expose publicly; needs HTTP/2 end to end | Hot internal paths |
| **Service Bus queue** | Durable, DLQ, back-pressure, competing consumers | Broker to run and monitor; at-least-once | Commands and background work you can't lose |
| **Service Bus topic** | Fan-out without publisher changes; filters; sessions | Schema discipline across teams | Business events with several subscribers |
| **Event Grid** | Push, near-zero code for Azure events, cheap per event | No ordering; limited buffering; handler must be reachable | Reacting to resource and lightweight app events |
| **Event Hubs** | Huge throughput, replay, Kafka compatibility | No per-message settlement or DLQ; partition planning matters | Telemetry, clickstream, GPS, logs |
| **Storage Queues** | Cheapest, simplest | Few features | Simple background jobs |

## Production war stories

> **Production war story: the poison message that froze one order.** *(Illustrative.)* A Promotions bug published an `OrderPlaced` with a missing `currency`. The Delivery consumer threw `NullReferenceException`, abandoned the message, and got it back. Ten times. Because the subscription used **sessions**, every later message for that order (`OrderPaid`, then `OrderCancelled`) waited behind it for nearly an hour, and the customer's refund was delayed. **Lesson:** classify exceptions. Validation and data errors go straight to the DLQ on the first attempt; only transient errors are retried. And alert on DLQ depth.

> **Production war story: the six-hour SMS storm.** *(Illustrative.)* The Notifications consumer sent the SMS, *then* called `Complete`. During a deployment, pods were killed between those two steps, locks expired, and messages were redelivered. Some customers received four "Your order is on its way" texts. **Lesson:** at-least-once delivery means **every consumer must be idempotent**. Notifications now records `messageId` in an inbox table and checks it before sending.

> **Production war story: the hot partition.** *(Illustrative.)* The first rider-tracking design partitioned Event Hubs by `city`. On launch night in Lakeview, one partition took almost all the traffic, its consumer lagged by four minutes, and the live map showed riders "teleporting". **Lesson:** partition keys need many evenly spread values. Switching to `riderId` spread the load across all partitions within a day.

## Interview corner

1. **"Why not just make every call between services synchronous with retries?"**
   Because availability multiplies along a chain, latency adds up, and retries against a dead dependency make things worse. Use sync for queries the user waits on; use messaging for side effects and fan-out. *(More in [Interview bank · Junior and mid-level](#services-interview-junior).)*
2. **"Service Bus, Event Grid or Event Hubs?"**
   Business messages that must not be lost, with ordering, DLQ and transactions → Service Bus. Reactive notifications, especially Azure resource events → Event Grid. High-volume streams with replay → Event Hubs.
3. **"How do you guarantee a message is processed exactly once?"**
   You can't guarantee exactly-once delivery. You combine at-least-once delivery with idempotent consumers (inbox table, natural idempotency, version checks), and use the outbox pattern on the publishing side. *(Deeper follow-ups in [Interview bank · Senior](#services-interview-senior).)*
4. **"How do you evolve an event schema used by five teams?"**
   Additive changes only within a version, tolerant readers, contract tests in CI, and a parallel V2 event with a migration window for breaking changes. *(Strategy questions in [Interview bank · Principal and architect](#services-interview-principal).)*
5. **"What's a hot partition, and how do you avoid it?"**
   One partition getting most of the traffic because the key is skewed. Pick high-cardinality, evenly distributed keys and monitor per-partition lag.

## Check your understanding

1. Five services in a synchronous chain are each 99.9% available. Roughly what is the chain's availability?

<details><summary>Answer</summary>

About 99.5%, around 3.6 hours of downtime a month.

</details>

2. What happens to a message published to a Service Bus topic that has no matching subscription?

<details><summary>Answer</summary>

It's dropped. Create subscriptions before publishing.

</details>

3. Duplicate detection is on. Can your consumer still see the same message twice?

<details><summary>Answer</summary>

Yes: redelivery after a crash or lock expiry isn't a publisher duplicate. Consumers must be idempotent.

</details>

4. A Delivery handler gets bad JSON. Abandon or dead-letter?

<details><summary>Answer</summary>

Dead-letter immediately: it will never succeed, and in a session it blocks every later message for that order.

</details>

5. A new analytics team needs last month's rider pings. Service Bus or Event Hubs?

<details><summary>Answer</summary>

Event Hubs, if the data is still within retention (or captured to storage): a new consumer group can read from the start. Service Bus deletes messages once completed.

</details>

6. Which partition key spreads rider pings evenly: `city` or `riderId`?

<details><summary>Answer</summary>

`riderId`: many evenly spread values, and each rider's pings stay in order.

</details>

## Key takeaways

- **Synchronous calls chain your availability together.** Five services at 99.9% each give roughly 99.5% combined.
- Draw Maya's line: **what must the user wait for?** Keep that synchronous; make everything else a message.
- Know the difference between **commands** (do this, one receiver), **events** (this happened, many receivers) and **queries** (tell me).
- **Service Bus** for business messages, **Event Grid** for reactive notifications, **Event Hubs** for streams, **Storage Queues** for simple jobs.
- Delivery is **at least once**. Make every consumer **idempotent**, and publish through an **outbox**.
- Ordering exists only **per session** (Service Bus) or **per partition** (Event Hubs). Design for out-of-order and duplicate messages.
- Treat events as **public contracts**: past-tense names, additive versioning, tolerant readers, contract tests.
- **Dead-letter fast** for non-transient errors, and **alert on every DLQ**.
- Queues give you **load levelling** for free: spikes become backlogs, not outages.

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
