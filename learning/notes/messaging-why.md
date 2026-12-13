---
title: Chapter 1 · Why messaging
track: Messaging
date: 2026-12-01
summary: How a slow email provider took QuickCart's checkout down, why synchronous call chains cascade, the difference between queues, topics and event streams, when not to use a broker, and the C# and Bicep to move work off the critical path with Azure Service Bus.
---

## In short

When one service *calls* another and waits, it borrows that service's bad day. A slow dependency holds your threads, connections and memory hostage until everything stops. Messaging fixes this by changing the conversation from "do this and tell me when you're done" to "here's what happened; get to it when you can". This chapter shows the cascade, the three shapes a broker can take (**queue**, **topic** and **event stream**), when you **shouldn't** use a broker at all, and the C# and Bicep that moved QuickCart's confirmation emails off the checkout path for good.

> **Related tracks:** [Azure Services Field Guide: Ch 5 · Messaging, events, APIs and workflows](#azs-integration).

## The production crisis

### Lunchtime, year one

**11:52.** A tech blogger links to QuickCart's headphones deal. Orders climb to forty a minute, a company record. Tarun Bhatia refreshes the dashboard every ten seconds and grins every time. Naina Oberoi orders pizza for the desk. It's the best Wednesday the company has ever had, for seventeen more minutes.

**12:05.** A large deals newsletter picks up the same link. Orders jump to **150 a minute**.

**12:09.** QuickCart's email provider has its own bad day. Its API, which normally answers in about 300 ms, starts taking **30 seconds** per request. Their status page still says "All systems operational".

**12:11.** Checkout's 95th-percentile response time goes from 1.2 seconds to **31 seconds**.

**12:12.** Customers stare at a spinner, then tap **Buy** again. The mobile app, trying to be helpful, retries failed requests up to three times on its own.

**12:13.** The logs fill with a line nobody at QuickCart has seen before:

```text
System.InvalidOperationException: Timeout expired.
The timeout period elapsed prior to obtaining a
connection from the pool. This may have occurred
because all pooled connections were in use and max
pool size was reached.
```

**12:14.** The homepage stops loading. So does search. So does the product page. None of those pages send email, but all of them need a database connection, and there are none left. The App Service health check, which runs a tiny database query, starts failing. The platform does exactly what it was told to do: it takes the "unhealthy" instances out of rotation and restarts them. The survivors get even more traffic.

**12:14 to 13:00.** QuickCart is down.

On the big screen, the order counter has frozen at 2,114. Naina reads the email provider's status page aloud ("all systems operational") and nobody laughs.

Tarun finds the cause at 12:31. He comments out one line, the call to the email provider, and pushes a hotfix. The site recovers at **13:00**.

### The damage

- About **46 minutes** of full outage, in the middle of the biggest sales day the company had ever had.
- Roughly **2,900 abandoned checkouts** (the analytics are fuzzy, because analytics was also down).
- Around **300 customers whose cards were charged** but who saw an error page, because PayGate answered before the email call hung. Pallavi Shah, the payments lead, spends the afternoon on refund calls.
- Zero failed card payments. Zero stock problems. **One slow confirmation email.**

### The post-mortem

Naina Oberoi puts one question on the whiteboard:

> "The email provider had an outage. So we had an outage. **Why are we sharing their outages?**"

You walk the team through the checkout code. It looked like this:

```csharp
// The checkout handler, as it was. Every line waits for the one before.
public async Task<IResult> PlaceOrder(CheckoutRequest req)
{
    await using var tx = await _db.Database.BeginTransactionAsync();   // a SQL connection is now held

    var order = Order.From(req);
    _db.Orders.Add(order);
    await _db.SaveChangesAsync();

    await _payGate.ChargeAsync(order);              // ~200 ms
    await _inventory.ReserveAsync(order);           // ~80 ms
    _email.SendConfirmation(order);                 // sync wrapper: .GetAwaiter().GetResult() inside!
    await _analytics.TrackAsync(order);             // ~50 ms

    await tx.CommitAsync();                         // ...and only now is the connection released
    return Results.Ok(order.Id);
}
```

Four things went wrong at once, and every one of them is common:

1. **The email call was inside the database transaction.** For as long as the email provider took to answer, the request held one of the 100 pooled SQL connections.
2. **The email client was "sync over async".** An old wrapper called `.GetAwaiter().GetResult()`, so each waiting request also blocked a thread-pool thread. .NET adds threads to the pool slowly, so new requests queued up behind blocked ones.
3. **Nobody had set a timeout.** `HttpClient`'s default timeout is **100 seconds**. The email call never failed fast; it just hung.
4. **Retries multiplied the load.** Customers tapping Buy again plus the app's three automatic retries meant one customer could create up to eight requests, all piling onto the same exhausted pool.

Tarun sighs. "So the fix is a timeout?"

"A timeout makes it fail *faster*," you say. "But think about what we'd be saying to the customer: *sorry, we couldn't take your money because we couldn't send you an email about taking your money.* The email doesn't belong in checkout at all. The customer needs to know three things right now: is the order placed, is the card charged, and is the item reserved. Everything else can happen a few seconds later, or a few minutes later, and nobody will notice."

"Everything else being...?"

"The confirmation email. Analytics. Loyalty points. The warehouse pick list. We stop **calling** those things. We start **telling** them."

That's this chapter.

## The core concept in plain English

### Why one slow service takes everything down

**In plain English:** while a request waits, it keeps hold of whatever it borrowed: a thread, a database connection, some memory. Those are shared and limited. Make every request wait thirty times longer and you need thirty times as many of them, and when they run out, requests that never touched the slow service queue up too.

**The everyday analogy:** a hospital A&E with twenty beds. Normally a patient has a blood test, gets the result in twenty minutes and goes home. One morning the lab takes six hours per result. Every bed now holds someone waiting for paper, and by ten o'clock a man with a broken wrist, who needs no blood test at all, is sitting in the ambulance bay. Where the analogy breaks: a hospital can see who is waiting for what. A thread pool can't; it just looks full.

> **Aha!** A slow dependency is far more dangerous than a dead one. A dead service fails in milliseconds and frees your resources. A slow one holds them hostage.

There's a simple law hiding here, called **Little's Law**:

> **Requests in flight = arrival rate × time each request takes**

On a normal lunchtime, QuickCart's checkout gets about **2.5 requests a second**, and each one holds a SQL connection for about **0.4 seconds**:

> 2.5 × 0.4 = **1 connection busy** on average. The pool of 100 is basically empty.

During the incident, each checkout held its connection for **30 seconds or more**, and retries tripled the arrivals:

> 7.5 × 30 = **225 connections wanted**. The pool has 100.

The maths doesn't care that only checkout was slow. The *pool* is shared, so the homepage, search and the health check all queue for connections that will never come. That's a **cascading failure**: a problem in one place spreads through a shared resource to places that had nothing to do with it.

```mermaid
flowchart TB
  C["Customers tap Buy<br/>plus app retries"] --> CK["Checkout API<br/>holds a SQL connection<br/>for the whole request"]
  CK --> P["PayGate<br/>200 ms"]
  CK --> I["Inventory<br/>80 ms"]
  CK --> E["Email provider<br/>30 s during its incident"]
  E -.->|"slow answer"| CK
  CK -.->|"100 of 100 pooled<br/>connections held"| POOL["Shared connection pool<br/>exhausted"]
  POOL --> H["Homepage, search and<br/>health checks wait too"]
  H --> R["Instances marked unhealthy<br/>and restarted"]
  R --> DOWN["Whole site down"]
```

> **Boundary check:** Little's Law is about averages over a steady period. It tells you how many connections you need on average, not how bad the worst second gets, and it doesn't see the second pool that drained at the same time: the thread pool, emptied by `.GetAwaiter().GetResult()`. Size with it, then check the tail with a load test.

**Edge cases and exceptions:**

- **The health check shares the victim's pool.** QuickCart's App Service health check ran a SQL query, so a full pool made healthy instances look dead and the platform replaced them, pushing their traffic onto the survivors. Make the probe that triggers restarts check the process itself, and report dependency health separately (on Kubernetes, that's the liveness versus readiness split).
- **A different pool runs out first.** Sync-over-async exhausts threads before connections, and a client per request exhausts outbound ports. The same law applies to every pool; find the smallest one.

> **Mini-challenge:** Suppose Tarun had fixed only item 3 on the post-mortem list: a 2-second timeout on the email call, still inside the transaction. Using Little's Law, does the site stay up at 7.5 requests a second? And what goes wrong for customers anyway?
>
> <details><summary>Answer</summary>
>
> 7.5 × 2 = 15 connections, well inside the pool of 100, so the site stays up. But every email call now **throws** after 2 seconds, inside the transaction, after PayGate has already charged the card. The exception rolls the order back. Customers are charged for orders that no longer exist. The timeout swaps an outage for a refund queue; the email has to leave checkout altogether.
>
> </details>

### Retries make it worse, not better

A retry feels like resilience. Under load, it's often the opposite. If the mobile app retries three times, a gateway retries three times, and the service retries three times, one customer tap can become **3 × 3 × 3 = 27** calls to a dependency that is already struggling. This is a **retry storm**, and it can turn a two-minute blip into a forty-minute outage. Retries belong in exactly one layer, with a budget and backoff. [Chapter 8](#messaging-failures) and [Services Chapter 5](#services-resilience) go deep on this.

**The everyday analogy:** a crowd at a stuck ticket barrier. Everyone pushes harder and swipes their card again, and the barrier, which only needed ten seconds to reset, now can't reset at all. Each push is reasonable; together they're the outage.

**At QuickCart, in numbers.** A customer who tapped **Buy** twice, each tap retried three times by the app, sent up to 8 requests. Only a minority had to do that for arrivals to roughly triple, to the 7.5 a second in the Little's Law sum above, all landing on a pool that was already full.

> **Boundary check:** retries are right for brief, transient faults on operations that are safe to repeat, in **one** layer, with backoff and a budget. A retried `POST /checkout` without an idempotency key isn't resilience; it's a second charge waiting to happen ([Chapter 2](#messaging-delivery)). The budget mechanics are in [Design Patterns · Ch 9 · Circuit breaker, bulkhead, timeout and retry — Pattern: Retry with exponential backoff and jitter](#dp-resilience/h-pattern-retry-with-exponential-backoff-and-jitter).

### The availability maths of call chains

There's a quieter cost too. If checkout synchronously needs four services, and each is up **99.9%** of the time, checkout can only be up when *all four* are:

> 0.999 × 0.999 × 0.999 × 0.999 ≈ **99.6%**

That sounds close. It isn't. 99.9% is about **9 hours** of downtime a year; 99.6% is about **35 hours**. And if one of them, say a third-party email provider, only manages 99.5%:

> 0.999³ × 0.995 ≈ **99.2%**, or about **70 hours** a year.

**The everyday analogy:** old Christmas lights wired in series. One bulb fails and the whole string goes dark, so a string of forty good bulbs is less reliable than any single bulb. Where the analogy breaks: a dead bulb is obvious. A dependency that is merely slow looks alive to every check while it drains your pools, which is worse than off.

> **Aha!** Every synchronous dependency you add makes you *less* available than your least available dependency. Every dependency you turn into a message stops counting against you, because the message waits patiently until the dependency comes back.

> **Boundary check:** the multiplication assumes failures are independent. Four services in one region, behind one DNS resolver or one network, tend to fail **together**, so the real figure can be better or far worse than the sum suggests. And a message doesn't remove a dependency for free: the **broker** is now on the path for the publish step, unless a failed publish can't fail the request (the `catch` in Step 4, or the outbox in [Chapter 3](#messaging-outbox)).

**The flip side: redundancy.** Two independent email providers, either of which will do, fail only when both do: 1 − (0.005 × 0.005) ≈ 99.997%. That's the maths behind fallbacks, and it only holds if the switch-over itself works.

> **Mini-challenge:** Checkout keeps PayGate and Inventory synchronous (99.9% each), moves email (99.5%) onto a queue, and sends `OrderPlaced` inside the request with a `throw` if the send fails. Has checkout's availability gone up?
>
> <details><summary>Answer</summary>
>
> Not as much as it should. Email no longer counts, but the broker's send now does, because a failed send fails the order. You've swapped one dependency for another. Make the send unable to fail the request (log and alert, as Step 4 does) or, properly, write the message to an outbox in the same transaction as the order ([Chapter 3](#messaging-outbox)). Then checkout depends only on the services the customer is actually waiting for.
>
> </details>

### Tell, don't wait: the restaurant ticket rail

**In plain English:** instead of asking another service to do something and waiting, you hand a note of what happened to a broker. Your job ends when the broker says "got it".

Picture a busy restaurant. When you order, the waiter doesn't walk into the kitchen, stand next to the chef, and wait twenty minutes for your risotto while every other table goes unserved. They write your order on a ticket, clip it to the **ticket rail**, and go back to the dining room.

- The **waiter** is the producer. Their job is done the moment the ticket is on the rail.
- The **ticket rail** is the broker. It holds tickets safely, in order, until the kitchen is ready.
- The **chefs** are consumers. They take tickets at their own pace. If one chef goes on break, the tickets wait. If it gets busy, you add a chef.

The waiter and the kitchen are now **decoupled** in three different ways:

| Decoupling | Meaning | Restaurant version | QuickCart version |
|---|---|---|---|
| **In time** | The consumer doesn't need to be running when the message is sent | Tickets wait if the chef is on break | Emails wait if the email provider is down |
| **In space** | The producer doesn't need to know who the consumers are or where they live | The waiter doesn't know which chef cooks it | Checkout doesn't know email, analytics or loyalty exist |
| **In rate** | Each side works at its own speed | Twenty orders arrive at once; the kitchen works through them | 150 orders a minute arrive; emails go out at 100 a minute and catch up later |

Where the analogy breaks: a waiter can see the rail. A producer can't see the broker's shelves, so it needs an explicit "got it" before it walks away, and you need a dashboard to see tickets piling up.

**Ishita's order QC-20417, before and after.** Same lunchtime, same slow email provider:

| Step | Before: call and wait | After: tell, don't wait |
|---|---|---|
| Save, charge, reserve | 0.4 s | 0.4 s |
| Confirmation email | 30 s, holding a SQL connection | A 10 ms publish; the email worker waits instead |
| Ishita sees "Order confirmed" | After 31 s, if at all | After about 0.5 s |
| Ishita's email arrives | Never: the request timed out | Within ten minutes, once the backlog drains |

> **Boundary check:** decoupling in time only works for work nobody is waiting on. The moment checkout needs an answer ("is it in stock?"), a message can't give it. And decoupling in space is never total: producer and consumer still share the **message contract**. Rename a field and you'll break a consumer you've never met ([Chapter 10](#messaging-schemas)).

### What a broker actually does

Strip away the marketing and a message broker does exactly three things:

1. **Accepts** a message from a producer and takes responsibility for it. Once the broker says "got it", the producer can move on.
2. **Holds** it, in memory, on disk or both, until someone is ready.
3. **Delivers** it to one or more consumers, and tracks who got what.

**The everyday analogy:** recorded delivery at the post office. The counter clerk takes your parcel and hands you a receipt (accepts). The sorting office keeps it safe overnight (holds). The postman gets a signature at the door (delivers and tracks). Without the receipt you'd have no idea whether the parcel ever left your hands.

> **Boundary check:** "accepts" only means something if the broker confirms it after the message is stored safely. That confirmation is a setting on some brokers, not a default. Service Bus replies to a send once it has stored the message. RabbitMQ only tells you if you turn on **publisher confirms**. Kafka's promise depends on `acks` and `min.insync.replicas`.

**Edge cases and exceptions:**

- **RabbitMQ without publisher confirms** is fire-and-forget: a broker restart can lose messages your code believes were sent. See [Messaging · Ch 6 · RabbitMQ — Durability is three switches, not one](#messaging-rabbitmq/h-durability-is-three-switches-not-one).
- **Kafka with `acks=1`** confirms once the leader has the record. If the leader dies before followers copy it, the record is gone. See [Messaging · Ch 5 · Kafka and Event Hubs — acks and min.insync.replicas: the durability contract](#messaging-kafka/h-acks-and-min-insync-replicas-the-durability-contract).

Everything else is detail. But the details are where the brokers differ, and almost all of the differences come from one question:

> **What happens to a message after it's read?**

| | After a consumer reads it |
|---|---|
| **Azure Service Bus** | It's locked while the consumer works, then **deleted** when the consumer confirms success. |
| **RabbitMQ** | The same: held until acknowledged, then deleted. (Its *stream* queues are the exception.) |
| **Kafka / Event Hubs** | **Nothing happens.** It stays. The consumer just moves its own bookmark forward. Many readers can read the same message, and it disappears only when the retention period ends. |

That one difference splits the world into two families. A **queue** is a list of *work to do*: once it's done, it's gone. A **log** is a record of *what happened*: it stays, and anyone can read it, now or later.

### The three shapes: queue, topic and event stream

Three shapes cover almost everything you'll build. Each has an everyday twin.

**1. The queue: the post office counter.** One line of people, several clerks. Each person is served by **exactly one** clerk, whoever is free next. In messaging this is **point-to-point** delivery with **competing consumers**: add more workers and the work spreads across them. Perfect for *jobs*: "send this email", "resize this image", "charge this card".

**2. The topic: the newspaper subscription.** The paper is printed once, and **every subscriber gets their own copy**. A new subscriber starts receiving copies from the day they sign up. In messaging this is **publish/subscribe**, or **fan-out**. Perfect for *notifications*: "an order was placed, whoever cares, go".

**3. The event stream: the ship's logbook.** Every event is written down once, in order, and **never torn out**. The captain reads it live; the auditor reads last month's pages; a new officer can start from page one. Each reader keeps their own bookmark. In messaging this is a **log**. Perfect for *history*: analytics, audit trails, rebuilding a read model, replaying last week after a bug.

```mermaid
flowchart TB
  subgraph QUEUE["Queue · each message to ONE worker"]
    P1["Producer"] --> Q1["Queue"]
    Q1 --> W1["Worker A"]
    Q1 --> W2["Worker B"]
  end
  subgraph TOPIC["Topic · every subscriber gets a COPY"]
    P2["Producer"] --> T1["Topic"]
    T1 --> S1["Email subscription"]
    T1 --> S2["Analytics subscription"]
  end
  subgraph STREAM["Stream · a log anyone can RE-READ"]
    P3["Producer"] --> L1["Log: 1 2 3 4 5 6"]
    L1 -->|"group A bookmark at 6"| G1["Live dashboard"]
    L1 -->|"group B bookmark at 2"| G2["Nightly batch"]
  end
```

| | Queue | Topic (pub/sub) | Event stream (log) |
|---|---|---|---|
| **Analogy** | Post office counter | Newspaper subscription | Ship's logbook |
| **Who gets a message?** | Exactly one worker | Every subscriber, one copy each | Every reader, whenever they like |
| **After it's processed** | Deleted | Deleted from that subscription | Kept until retention expires |
| **Can you replay last week?** | No | No | **Yes** |
| **Adding a new consumer** | Shares the existing work | Gets new messages from now on | Can start from the very beginning |
| **Typical use** | Jobs and commands | Notifying several services | Analytics, audit, rebuilding state |
| **Scale by** | Adding workers | Adding subscriptions and workers | Adding partitions and consumers |

**QuickCart's flows, sorted into shapes** (some arrive in later chapters):

| Flow | Shape | Why |
|---|---|---|
| "Send Ishita's confirmation email" | Queue (in practice, a subscription) | One job, done once by whichever worker is free |
| `OrderPlaced` to email, analytics and loyalty | Topic | Three teams each want their own copy |
| Product-page clicks for recommendations | Event stream | Analytics wants to replay last week after a bug ([Chapter 5](#messaging-kafka)) |
| Warehouse pick lists routed by region | Queue behind a router | One warehouse must handle each pick ([Chapter 6](#messaging-rabbitmq)) |

> **Boundary check:** the shapes blur in real products. A Service Bus subscription **is** a queue, and a Kafka consumer group spreads work like one (up to the partition count). Don't pick by the noun on the box; ask whether a message should be gone after it's read, or readable again. And a new subscriber starts from now: a topic can't give a new team yesterday's messages.

> **Watch out!** The word "topic" means different things in different products. A **Service Bus topic** is a fan-out point with durable, filterable subscriptions. A **Kafka topic** is a partitioned log; fan-out comes from separate *consumer groups*. **RabbitMQ** doesn't have topics at all: it has *exchanges* that copy messages into queues (one of its exchange types is called "topic", just to keep you on your toes). When someone says "topic" in a design review, ask which one they mean.

> **Mini-challenge:** Finance wants every `OrderPlaced` since launch for a tax audit. QuickCart has a Service Bus topic with email and analytics subscriptions. Which shape answers the request, and what should you tell finance?
>
> <details><summary>Answer</summary>
>
> Neither shape you have. Completed messages are deleted from every subscription, so the topic holds nothing older than the current backlog. The answer comes from the orders database (the source of truth) today, and from a log with long retention if this kind of request becomes routine. A topic notifies; it doesn't remember.
>
> </details>

### Commands, events and queries

Messages come in flavours, and mixing them up causes confusing designs. The name is a strong hint.

**The everyday analogy:** in a restaurant, "Table 4 wants the risotto" goes to the kitchen and exactly one chef must do it (a command). "Table 4 has left" is announced; the busser, the cashier and the host each do their own thing with it, or nothing (an event). "Is the risotto ready?" is asked face to face, and you wait for the answer (a query).

| | Command | Event | Query |
|---|---|---|---|
| **Says** | "Do this" | "This happened" | "Tell me this" |
| **Grammar** | Imperative: `ChargeCard`, `ShipParcel` | Past tense: `OrderPlaced`, `StockChanged` | Question: `GetOrderStatus` |
| **Receivers** | Exactly one service owns it | Zero, one or many; the sender doesn't care | One, and the sender waits for the answer |
| **Can it be refused?** | Yes, it might fail or be rejected | No, it's already true | n/a |
| **Natural home** | A **queue** | A **topic** or a **log** | A synchronous call (HTTP or gRPC) |

> **Aha!** Past-tense facts go to the log or topic. Imperative commands go to the queue. Questions that need an answer right now stay as synchronous calls. That one rule will save you from most messaging design arguments, and QuickCart eventually writes it on the wall ([Chapter 7](#messaging-choosing)).

> **Boundary check:** the grammar is a hint, not a guarantee. An "event" that exists so one specific service does one specific thing (`OrderPlacedSoSendEmail`) is a command in disguise, and it couples the producer to that consumer. And a command can legitimately be published by several senders; what matters is that exactly one service **owns** carrying it out.

### Load levelling: the queue as a shock absorber

Remember the lunch spike? Here's what the same twenty minutes look like with a queue between checkout and the email worker:

| Time | Orders arriving | Emails sent | Queue depth |
|---|---|---|---|
| 12:00 | 15 a minute | 15 a minute | 0 |
| 12:05–12:25 | **150 a minute** | 100 a minute (the worker's limit) | grows by 50 a minute, peaking at \~1,000 |
| 12:25 onward | 15 a minute | 100 a minute | drains by 85 a minute |
| \~12:37 | 15 a minute | 15 a minute | 0 again |

Customers got their emails up to about ten minutes late. Nobody complained. Nobody even noticed. And if the email provider had gone down completely for twenty minutes, the queue would simply have held the messages until it came back.

> **Aha!** A queue doesn't make the work go away. It turns an **outage** into a **delay**, and for anything the customer isn't waiting on, a delay is almost always fine.

This is called **queue-based load levelling**: the queue absorbs a spike so the downstream service only ever sees a steady flow it can handle.

> **Watch out!** The shock absorber has a size limit, and what happens when it's full depends on the broker. Kafka keeps everything until retention ends, so unread data **expires**. A RabbitMQ queue that grows past its memory limit **blocks every publisher in the cluster**. A Service Bus entity that reaches its size quota **rejects new sends**. A queue buys you time, not infinity. You still need to watch its depth ([Chapter 11](#messaging-operations)).

**The everyday analogy:** a reservoir above a town. A storm dumps a week's rain in an afternoon, the reservoir fills, and the river below keeps flowing at the same calm rate. The town never floods. Where the analogy breaks: a reservoir overflows visibly. A queue that fills up quietly makes its overflow someone else's problem, in a way that differs by broker, as the warning above shows.

> **Boundary check:** load levelling works for **spikes**, when average arrivals over the window stay below what consumers can handle. If consumers are slower than producers on average, the queue doesn't level anything; it grows until something gives. It also adds delay by design: at 1,000 deep and 100 a minute, the newest email waits about ten minutes.

**Edge cases and exceptions:**

- **Messages that expire in the queue.** A backlog older than the message's time to live turns delay into loss, or into dead letters if expiry dead-lettering is on. Set TTLs with your worst backlog in mind.
- **The delay itself breaks a promise.** "Your code is in your email" fails if that email is twenty minutes behind. Give time-sensitive messages their own queue and workers so they don't wait behind bulk mail.

> **Mini-challenge:** The lunch spike lasts two hours instead of twenty minutes: 150 orders a minute in, 100 emails a minute out. What's the peak queue depth, how late is the last email, and when is the queue empty again?
>
> <details><summary>Answer</summary>
>
> The queue grows by 50 a minute for 120 minutes: **6,000** messages at the peak. At 100 a minute, the newest message waits about **60 minutes**. Afterwards it drains at 85 a minute (100 out, 15 in), so 6,000 ÷ 85 ≈ **71 minutes** to empty. Still no outage, but support will hear about it; add a second worker if the provider can take it.
>
> </details>

### Push or pull?

One more mechanical difference, which matters later for tuning:

- **Push:** the broker sends messages to consumers as they arrive. Lower latency, but the broker must avoid flooding a slow consumer, which is what **prefetch** limits are for. RabbitMQ pushes; Service Bus's processor feels like push to your code.
- **Pull:** the consumer asks for messages when it's ready. Natural backpressure, because a busy consumer simply doesn't ask. Kafka pulls, which is why it needs a **poll interval** limit to spot a consumer that has stopped asking.

**The everyday analogy:** push is a waiter bringing plates to your table as the kitchen finishes them; pull is a buffet, where you fetch the next plate when you're ready. The waiter needs to know how many plates fit on your table (prefetch); the buffet must notice a diner who wandered off (the poll interval).

> **Boundary check:** push or pull is about **who controls the flow**, not about speed. Both need a limit on how much a consumer holds: too much and a slow consumer hoards work others could do. Under the hood, the Service Bus client grants the broker "credit" over AMQP for how many messages it may send; it only feels like push to your code.

### When NOT to use a broker

Here's the part most messaging tutorials skip. A broker isn't free. It's another system to run, another failure mode to learn, another network hop to debug, and another bill.

> **Aha!** The best broker is sometimes no broker. Ask **question zero** before the other five: *do we need one at all?*

| Situation | Better choice | Why |
|---|---|---|
| You need the answer **right now** to continue (a price, stock availability, an auth decision) | A synchronous call, with a timeout and a circuit breaker | A message can't give you an answer you're waiting on |
| **Low volume** (hundreds a second or fewer), **one consumer**, work already in the same database | A **database table** polled by a worker | Transactional with your data, debuggable with SQL, no new infrastructure |
| The work runs **on a schedule** ("rebuild the sitemap nightly") | A scheduler or a scheduled job | There's nothing to queue |
| Both sides live **in the same process** and always deploy together | An in-memory channel or background task | A broker adds a network hop for nothing |
| **Nobody will own** the broker operationally | Don't add it until someone will | An unowned broker is an outage waiting for a holiday weekend |
| "**We might need to scale later**" | Nothing yet | Design for a growth curve you can see, not a growth hope |

### The database table that's secretly a queue

A table with a "next time this can be picked up" column, polled by a worker, *is* a message queue. And with the right locking hints it's a perfectly good one. On Azure SQL:

```sql
-- Claim up to 10 emails without blocking other workers.
-- READPAST skips rows another worker has locked; UPDLOCK stops two workers claiming the same row.
WITH next AS (
    SELECT TOP (10) Id
    FROM dbo.OutgoingEmails WITH (ROWLOCK, UPDLOCK, READPAST)
    WHERE CompletedAtUtc IS NULL
      AND VisibleAtUtc <= SYSUTCDATETIME()
    ORDER BY Id
)
UPDATE e
SET VisibleAtUtc = DATEADD(MINUTE, 5, SYSUTCDATETIME()),   -- a 5-minute "lock"
    Attempts     = e.Attempts + 1
OUTPUT inserted.Id, inserted.OrderId, inserted.Payload
FROM dbo.OutgoingEmails AS e
JOIN next ON e.Id = next.Id;

-- When the email is sent:
-- UPDATE dbo.OutgoingEmails SET CompletedAtUtc = SYSUTCDATETIME() WHERE Id = @id;
```

On PostgreSQL the same trick is `SELECT ... FOR UPDATE SKIP LOCKED LIMIT 10`.

> **Aha!** Look closely at that `VisibleAtUtc` column. If a worker crashes, the row becomes visible again after five minutes and another worker picks it up. You've just reinvented a broker's **lock and redelivery**, which means you've also reinvented **at-least-once delivery** and its duplicates ([Chapter 2](#messaging-delivery)). The table doesn't escape the hard problems; it just makes them visible in SQL.

Each row goes through the same lifecycle a broker message does:

```mermaid
stateDiagram-v2
  [*] --> Visible: row inserted, VisibleAtUtc is now
  Visible --> Claimed: a worker claims it, VisibleAtUtc plus 5 minutes, Attempts plus 1
  Claimed --> Completed: email sent, CompletedAtUtc set
  Claimed --> Visible: the worker crashed, the 5 minutes run out
  Completed --> [*]
  note right of Claimed
    The same lock and redelivery as a broker,
    so the same at-least-once duplicates
  end note
```

**Use a table when** volume is low, there's one consumer, and the work is already in the same database. **Use a broker when** you need fan-out to consumers you haven't met yet, need to absorb spikes an order of magnitude above normal, need producer and consumer to fail independently, or the polling itself is becoming a load problem.

> **Boundary check:** the table queue's limits arrive gradually. Every idle worker polls, so polling load grows with the number of workers, not the number of messages. Completed rows pile up and need a cleanup job. There's no fan-out: a second consumer means a second table or a status per consumer. And the database is now carrying your messaging load alongside your orders.

**Edge cases and exceptions:**

- **Poison rows retry forever.** Nothing in that query stops a row that always fails. Add `AND Attempts < 10` to the claim and a status for rows that hit the limit: your own dead-letter queue.
- **The "lock" can expire mid-send.** If the email provider takes seven minutes, the row reappears after five and a second worker sends it again. Same cure as a broker: extend the visibility while you work, and record sends idempotently.

> **Try this yourself:** Look at your current system. Is there a background job that polls a table every few seconds? Count how many times it polls and finds nothing. If it's millions of empty polls a day, that's your sign a broker would help. If it's a few thousand, keep the table and be happy.

## How Service Bus, Kafka and RabbitMQ handle it

The crisis needs one thing: **get the email (and analytics) off the checkout path, durably, so a slow provider can only cause a delay.** All three brokers can do that. They just model it differently, and Azure adds three more services to the menu.

### How each one models the three shapes

| | Queue (one worker per message) | Topic / fan-out (a copy each) | Replayable stream |
|---|---|---|---|
| **Azure Service Bus** | **Queue**: PeekLock, competing consumers, built-in dead-lettering | **Topic + subscriptions**: each subscription is a durable, filterable copy | Not supported: completed messages are gone |
| **Apache Kafka** | Not its natural shape. One consumer group on a topic spreads work, but only up to the partition count. ("Share groups", a newer queue-like feature, are worth watching; check their maturity before production) | **Consumer groups**: each group reads the whole topic independently | **Native**: retention measured in days, weeks or forever |
| **RabbitMQ** | **Queue**: push delivery with prefetch, manual acks | **Exchanges** (fanout, topic, direct, headers) copy messages into several queues | **Stream queues** (a log inside RabbitMQ) |
| **Azure Storage Queues** | Simple, cheap queue. Small messages (64 KB), no topics, sessions or duplicate detection | — | — |
| **Azure Event Grid** | — (its namespace topics add pull delivery; check the feature set) | **Push-based event routing**: great for reacting to things like "a blob was created" | — |
| **Azure Event Hubs** | — | **Consumer groups**, like Kafka | **Native**, and it speaks the Kafka protocol |

### What happens when the consumer falls behind

This is the question that matters most for QuickCart's crisis, because "the email provider is slow" means "the consumer falls behind".

| | When consumers are slower than producers |
|---|---|
| **Service Bus** | Messages pile up in the queue or subscription. Producers carry on happily until the entity hits its **size quota**, then sends are rejected. Watch active message count. |
| **Kafka / Event Hubs** | **Lag** grows. The broker doesn't care; messages sit on disk. But if lag lasts longer than the **retention period**, the oldest unread messages are deleted, and you lose data you never read. |
| **RabbitMQ** | The queue grows in memory. Cross the **memory watermark** and the broker **blocks every publisher in the cluster**, so one slow consumer becomes everyone's outage (that's [Chapter 6](#messaging-rabbitmq)'s crisis). Use queue length limits to fail earlier and more locally. |

> **Mini-challenge:** The email provider is down for ten days (a genuinely bad vendor). Which broker setup loses confirmation emails first: Service Bus with a seven-day TTL and dead-lettering on expiry, Kafka with three-day retention, or RabbitMQ with no queue length limit?
>
> <details><summary>Answer</summary>
>
> Kafka first: after three days the oldest unread records are deleted, silently. Service Bus expires messages after seven days, but with dead-lettering on expiry they move to the DLQ, where you can replay them later. RabbitMQ doesn't lose them, but an unbounded queue grows until it trips a memory or disk alarm, and then every publisher in the cluster is blocked: a bigger outage than late emails. Only Service Bus fails recoverably.
>
> </details>

### Why, when, pros and cons for this job

| Option | Why you'd pick it for "email off the checkout path" | What you give up |
|---|---|---|
| **Azure Service Bus** | Fully managed; dead-letter queue, retries, duplicate detection and topics built in; Entra ID auth; nothing to patch | No replay; throughput is moderate (plenty for this job) |
| **Azure Storage Queues** | Cheapest and simplest; good with Azure Functions | No topics (so no fan-out to analytics), no duplicate detection, no sessions, small messages |
| **RabbitMQ** | Excellent routing and latency; great developer experience | You operate it: clusters, upgrades, memory alarms. No first-party managed option on Azure |
| **Kafka / Event Hubs** | Fan-out and replay; huge headroom | Overkill at this volume; consumers must manage offsets; no per-message retry or DLQ out of the box |
| **A database table** | It honestly would work at this volume | No fan-out to new consumers without code changes; polling load grows with the team |

> **Aha!** QuickCart's average traffic is about 20,000 orders a day. That's **0.23 orders a second**. Even the lunch spike is 2.5 a second. You do not need a system built for millions of messages a second to send 2.5 emails a second. Choose for the workload you have and the growth curve you can actually see.

### QuickCart's decision

You write it down as QuickCart's first **architecture decision record (ADR)**. The "we gave up" line is the most important one; if it's empty, you haven't finished deciding.

```text
ADR-001: Move non-essential checkout work onto
         Azure Service Bus

Status:   Accepted (launch year)
Context:  Checkout synchronously calls email and
          analytics. A 30 s email slowdown exhausted
          the SQL connection pool and took the whole
          site down for 46 min.
Decision: Checkout does only what the customer waits
          for (save, charge, reserve), then publishes
          OrderPlaced to a Service Bus topic. Email
          and analytics consume their own
          subscriptions.
Alternatives considered:
  - DB table + worker: would work today; rejected
    because a second consumer (analytics) already
    wants the same event, and more are coming.
  - Storage Queues: no topics, no duplicate
    detection.
  - RabbitMQ: we would have to operate it; team of
    three.
  - Kafka / Event Hubs: built for volumes we won't
    see for years.
We gave up: Replay (completed messages are gone),
          and the email is no longer guaranteed to
          arrive before the customer leaves the page.
Revisit when: Another team needs history/replay, or
          sustained traffic passes thousands of
          messages per second.
```

(Spoiler: [Chapter 5](#messaging-kafka) is exactly the day "another team needs replay" arrives.)

## The Azure and C# implementation

### Step 1: decide what leaves the critical path

Before any code, list every step of checkout and ask one question: **is the customer waiting for this?**

| Step | Customer waiting? | New home |
|---|---|---|
| Validate the cart | Yes | Stays in checkout |
| Save the order | Yes | Stays in checkout |
| Charge the card via PayGate | Yes, they need to know it worked | Stays, with a **timeout and circuit breaker** |
| Reserve stock | Yes, they need to know it's in stock | Stays, with a timeout |
| Send the confirmation email | **No** | `OrderPlaced` → email subscription |
| Track analytics | **No** | `OrderPlaced` → analytics subscription |
| Award loyalty points | **No** | Later: another subscription, with zero changes to checkout |

> **Watch out!** The steps that stay synchronous still need protection. Every remaining HTTP call gets an explicit timeout (never the 100-second default) and a circuit breaker. See [Services Chapter 5](#services-resilience) for the Polly setup. Messaging removes dependencies from the critical path; it doesn't excuse the ones you keep.

> **Boundary check:** "is the customer waiting?" is a business question. Some retailers confirm stock by email minutes later, at the price of an occasional "sorry, it's sold out" after payment. QuickCart kept stock synchronous because a refund costs more trust than a slower checkout.

### Step 2: the message contract

**The algorithm in plain English:**

1. A message describes **one fact**: an order was placed.
2. It carries everything the consumers need, so they don't have to call checkout back for details.
3. It has a **stable ID** derived from the business data, so a resend of the same fact can be recognised.
4. It carries a **correlation ID**, so every log line about this order can be found together.
5. It has a **schema version**, so it can change safely later ([Chapter 10](#messaging-schemas)).

```csharp
// Shape only: check names against the package version you install.
public sealed record OrderPlaced(
    string OrderId,          // "QC-20417"
    string CustomerId,
    string CustomerEmail,
    decimal Total,
    string Currency,
    IReadOnlyList<OrderLine> Lines,
    DateTimeOffset PlacedAtUtc);

public sealed record OrderLine(string Sku, string Name, int Quantity, decimal UnitPrice);
```

### Step 3: register the client, with no keys anywhere

**The algorithm in plain English:**

1. Create **one** `ServiceBusClient` per process and keep it for the app's lifetime. It owns the network connection; creating one per request opens a new connection every time and will eventually exhaust ports.
2. Authenticate with **Microsoft Entra ID**, not a connection string. A connection string is a password with no expiry sitting in your configuration.
3. Create **one sender** per destination and reuse it too.

```csharp
// Program.cs (Checkout API). Shape only.
using Azure.Identity;
using Azure.Messaging.ServiceBus;
using Microsoft.Extensions.Azure;

var builder = WebApplication.CreateBuilder(args);

builder.Services.AddAzureClients(clients =>
{
    // e.g. "sb-quickcart-prod.servicebus.windows.net": a name, not a secret
    clients.AddServiceBusClientWithNamespace(builder.Configuration["ServiceBus:Namespace"]);

    // Locally this uses your az/Visual Studio sign-in; in Azure, the app's managed identity.
    // In production many teams pin ManagedIdentityCredential to avoid probing other sources.
    clients.UseCredential(new DefaultAzureCredential());
});

// One long-lived sender for the order-placed topic.
builder.Services.AddSingleton(sp =>
    sp.GetRequiredService<ServiceBusClient>().CreateSender("order-placed"));

builder.Services.AddScoped<CheckoutService>();
var app = builder.Build();
```

### Step 4: publish from checkout

**The algorithm in plain English:**

1. Do only the work the customer is waiting for: validate, save, charge, reserve.
2. Commit the database transaction and **release the connection**. Nothing slow happens inside it.
3. Build the `OrderPlaced` message with a **deterministic `MessageId`** (`QC-20417:OrderPlaced`, not a random GUID), so the broker's duplicate detection can drop an accidental resend.
4. Send it. The client library already retries brief network glitches for you.
5. Answer the customer.
6. If the send still fails, **don't fail the customer's order**. It's placed and paid. Log it loudly and raise an alert.

```csharp
app.MapPost("/checkout", async (
    CheckoutRequest req,
    CheckoutService checkout,
    ServiceBusSender sender,
    ILogger<Program> log,
    CancellationToken ct) =>
{
    // 1–2. The critical path. The transaction is opened and committed inside PlaceOrderAsync,
    //      and it contains no calls to anything slow.
    var order = await checkout.PlaceOrderAsync(req, ct);

    // 3. Tell, don't wait.
    var evt = new OrderPlaced(order.Id, order.CustomerId, order.Email, order.Total,
                              order.Currency, order.Lines, DateTimeOffset.UtcNow);

    var message = new ServiceBusMessage(BinaryData.FromObjectAsJson(evt))
    {
        MessageId     = $"{order.Id}:OrderPlaced",   // deterministic: a resend is recognisable
        Subject       = nameof(OrderPlaced),          // cheap to filter on, no body parsing
        ContentType   = "application/json",
        CorrelationId = order.CorrelationId,          // ties logs together across services
    };
    message.ApplicationProperties["schemaVersion"] = 1;
    message.ApplicationProperties["region"] = order.Region;

    try
    {
        // 4. Built-in retries for transient faults. Not the request's token: the order is
        //    committed, so a customer closing the tab must not cancel the publish.
        await sender.SendMessageAsync(message, CancellationToken.None);
    }
    catch (ServiceBusException ex)
    {
        // 6. The order is real and paid. Don't punish the customer for our plumbing.
        log.LogCritical(ex, "OrderPlaced not published for {OrderId}", order.Id);
        // KNOWN GAP: the order is saved but nobody hears about it.
        // That's a "dual write", and Chapter 3 closes it properly with an outbox.
    }

    return Results.Ok(new { orderId = order.Id, status = "confirmed" });  // 5.
});
```

> **Watch out!** That `catch` block is an honest admission of a real problem. The database save and the publish are two separate writes, and either can fail without the other. Right now, a failed publish means a customer with no confirmation email and an order the warehouse never hears about. [Chapter 3](#messaging-outbox) is entirely about closing this gap with the **transactional outbox**. For now, you know it's there, and you alert on it.

**Edge cases and exceptions:**

- **The customer closes the tab.** The request's `CancellationToken` fires, and an `OperationCanceledException` is not a `ServiceBusException`, so passing that token to the send would lose the event with no critical log. That's why the publish above uses `CancellationToken.None` once the order is committed.
- **The send succeeds but the reply is lost.** The client retries and the broker gets the message twice. The deterministic `MessageId` plus duplicate detection drops the second copy, which is exactly why it isn't a random GUID.
- **A deploy kills the pod between commit and send.** No exception, no log, no event. Only an outbox closes this window ([Chapter 3](#messaging-outbox)).

### Step 5: the consumer worker

**The algorithm in plain English:**

1. Use **PeekLock**: the broker locks the message while you work and deletes it only when you say you're done. (The other mode, ReceiveAndDelete, deletes it the moment you receive it, so a crash loses it. [Chapter 2](#messaging-delivery) explains why that's almost never what you want.)
2. Turn **off** auto-complete, so every outcome is a deliberate choice.
3. Read the body. If it can't be parsed, it never will be: **dead-letter** it with a reason. Don't retry.
4. Check whether this order's email was **already sent** (messages can arrive twice; [Chapter 2](#messaging-delivery) explains why). If so, complete it and move on.
5. Send the email, record that it's sent, then **complete** the message.
6. If the email provider is down, **abandon** the message: give it back so it's redelivered later. After too many attempts, the broker dead-letters it for you.

```csharp
// ConfirmationEmailWorker.cs: hosted in a small worker service. Shape only.
public sealed class ConfirmationEmailWorker : BackgroundService
{
    private readonly ServiceBusProcessor _processor;
    private readonly IEmailSender _email;
    private readonly ISentEmailStore _sent;      // a tiny table: OrderId -> SentAtUtc
    private readonly ILogger<ConfirmationEmailWorker> _log;

    public ConfirmationEmailWorker(
        ServiceBusClient client, IEmailSender email, ISentEmailStore sent,
        ILogger<ConfirmationEmailWorker> log)
    {
        _email = email; _sent = sent; _log = log;

        // Topic "order-placed", subscription "email"
        _processor = client.CreateProcessor("order-placed", "email", new ServiceBusProcessorOptions
        {
            ReceiveMode          = ServiceBusReceiveMode.PeekLock,  // lock, then delete on success
            AutoCompleteMessages = false,                           // we settle every path ourselves
            MaxConcurrentCalls   = 8,                               // emails in flight per instance
            PrefetchCount        = 0,                               // don't hoard locked messages (Ch 4)
            MaxAutoLockRenewalDuration = TimeSpan.FromMinutes(5),   // keep the lock while we work
        });
    }

    protected override async Task ExecuteAsync(CancellationToken stoppingToken)
    {
        _processor.ProcessMessageAsync += HandleAsync;
        _processor.ProcessErrorAsync += args =>
        {
            _log.LogError(args.Exception, "Service Bus error ({Source}) on {Entity}",
                          args.ErrorSource, args.EntityPath);
            return Task.CompletedTask;
        };

        await _processor.StartProcessingAsync(stoppingToken);
        try { await Task.Delay(Timeout.Infinite, stoppingToken); }
        catch (OperationCanceledException) { /* shutting down */ }

        await _processor.StopProcessingAsync();   // finish in-flight messages before exiting
    }

    private async Task HandleAsync(ProcessMessageEventArgs args)
    {
        var msg = args.Message;
        using var _ = _log.BeginScope(new Dictionary<string, object?>
        {
            ["CorrelationId"] = msg.CorrelationId,
            ["MessageId"]     = msg.MessageId,
            ["DeliveryCount"] = msg.DeliveryCount,
        });

        // 3. Permanent failure: this body will never parse, however often we retry.
        OrderPlaced? evt;
        try { evt = msg.Body.ToObjectFromJson<OrderPlaced>() ?? throw new JsonException("empty body"); }
        catch (JsonException ex)
        {
            await args.DeadLetterMessageAsync(msg, "MalformedBody", ex.Message, args.CancellationToken);
            return;
        }

        // 4. Duplicate? Settle it and move on.
        if (await _sent.AlreadySentAsync(evt!.OrderId, args.CancellationToken))
        {
            await args.CompleteMessageAsync(msg, args.CancellationToken);
            return;
        }

        try
        {
            // 5. Do the work, remember it, then tell the broker we're done.
            await _email.SendOrderConfirmationAsync(evt, args.CancellationToken);
            await _sent.MarkSentAsync(evt.OrderId, args.CancellationToken);
            await args.CompleteMessageAsync(msg, args.CancellationToken);
        }
        catch (EmailProviderUnavailableException ex)
        {
            // 6. Transient: hand it back. After MaxDeliveryCount attempts it is dead-lettered.
            _log.LogWarning(ex, "Email provider unavailable for {OrderId}; abandoning", evt.OrderId);
            await args.AbandonMessageAsync(msg, cancellationToken: args.CancellationToken);
        }
    }

    public override async Task StopAsync(CancellationToken ct)
    {
        await base.StopAsync(ct);          // cancels ExecuteAsync and waits for StopProcessingAsync
        await _processor.DisposeAsync();   // only then release the connection
    }
}
```

Every path through that handler ends in a deliberate settlement:

```mermaid
flowchart TB
  R["Message from the email subscription<br/>PeekLock, locked for this worker"] --> P{"Body parses?"}
  P -->|"no, it never will"| DL["Dead-letter now<br/>reason MalformedBody"]
  P -->|"yes"| S{"Email already sent<br/>for this order?"}
  S -->|"yes, a duplicate"| C1["Complete"]
  S -->|"no"| E{"Email provider<br/>available?"}
  E -->|"yes"| C2["Send, mark sent,<br/>then complete"]
  E -->|"no"| A["Abandon<br/>redelivered almost at once"]
  A --> M{"MaxDeliveryCount<br/>reached?"}
  M -->|"no"| R
  M -->|"yes"| DLQ["The broker dead-letters it<br/>into the subscription's DLQ"]
```

> **Watch out!** `AbandonMessageAsync` makes the message available again **almost immediately**, with no backoff. If the email provider is down for twenty minutes, ten quick abandons will burn through `MaxDeliveryCount` in seconds and dead-letter perfectly good messages. That's fine for a first version, because you'll see them in the DLQ and can replay them. [Chapter 8](#messaging-failures) replaces this with proper backoff (scheduling a delayed retry) and a circuit breaker that pauses the processor while the provider is down.

**Edge cases and exceptions:**

- **Crash between sending and recording.** If the worker dies after `SendOrderConfirmationAsync` but before `MarkSentAsync`, the redelivered message sends a second email. Only the provider's own idempotency key can close that last gap ([Chapter 2](#messaging-delivery)).
- **A body of `null`.** `ToObjectFromJson` returns `null` for the JSON text `null` instead of throwing, and the message would loop until `MaxDeliveryCount`. That's why the parse step turns a `null` into a `JsonException` and dead-letters it.

> **Mini-challenge:** The email provider rejects one address as permanently invalid (`ishita@exmaple.com`, a typo). The worker treats every provider error as "unavailable" and abandons. What happens to that message, and what should the handler do instead?
>
> <details><summary>Answer</summary>
>
> It's redelivered almost at once, ten times in a few seconds, then dead-lettered by the broker with a generic "max delivery count exceeded" reason, after ten pointless calls to the provider. A bad address will never succeed, so it's a permanent failure: dead-letter it straight away with a reason like `InvalidRecipient`, and let support fix the address. Only genuinely transient errors should be abandoned.
>
> </details>

### Step 6: the fan-out moment, from queue to topic

Here's what actually happened at QuickCart, and it happens at a lot of companies.

The first version used a **queue** called `order-placed` with one consumer, the email worker. Two weeks later, the analytics team wanted the same events. Tarun, in a hurry, pointed a second worker at **the same queue**.

The next morning, customer support had a pile of tickets: "I never got my confirmation email." Exactly **half** of them were missing.

> **Aha!** A queue gives each message to **exactly one** consumer. Two different services reading one queue aren't sharing a stream of events; they're **competing** for it. Half the orders went to analytics, which tracked them and threw them away. The email worker never saw them.

The fix is the shape you met earlier: a **topic** with one **subscription per consuming service**. Each subscription gets its own durable copy of every message, and within a subscription, several instances of the same service still compete, which is exactly what you want for scaling.

```mermaid
flowchart TB
  CUS["Customer"] -->|"Buy"| CK["Checkout API<br/>save, charge, reserve"]
  CK -->|"answer in about 1 s"| CUS
  CK -->|"OrderPlaced"| T["Service Bus topic<br/>order-placed"]
  T --> SE["Subscription: email"]
  T --> SA["Subscription: analytics"]
  T -.->|"added later, no checkout change"| SL["Subscription: loyalty"]
  SE --> WE1["Email worker 1"]
  SE --> WE2["Email worker 2"]
  SA --> WA["Analytics worker"]
  WE1 --> EP["Email provider<br/>slow? messages wait"]
```

The producer code barely changes: `CreateSender("order-placed")` works the same whether `order-placed` is a queue or a topic. Each consumer names its own subscription: `CreateProcessor("order-placed", "email", ...)` and `CreateProcessor("order-placed", "analytics", ...)`.

> **Boundary check:** a new subscription receives only messages published **after** it exists. When loyalty is added in month three, it gets nothing from months one and two. If a new consumer needs history, backfill it from the database or a log; the topic can't help.

> **Watch out!** A subscription created without explicit rules gets a default rule (`$Default`) that matches **every** message. That's exactly right here, because both subscribers want every order. But when you later add a filtered subscription and forget to remove `$Default`, it quietly receives everything. That's one of [Chapter 4](#messaging-service-bus)'s crises.

### Step 7: the infrastructure in Bicep

**The algorithm in plain English:**

1. One Service Bus **namespace**, Standard tier (topics need Standard or above), with **shared-key auth switched off**, so Entra ID is the only way in.
2. One **topic**, `order-placed`, with **duplicate detection** on, so a resend with the same `MessageId` within ten minutes is dropped by the broker.
3. One **subscription per consuming service**, each with a sensible lock duration, a maximum delivery count, and dead-lettering on expiry.
4. **Least-privilege roles:** checkout's managed identity can only *send*; the workers' identity can only *receive*.

> **Boundary check:** the template scopes both roles to the **topic**, and gives email and analytics one shared identity. That's fine for a team of three, but it means the email worker could read analytics' subscription. Service Bus roles can be scoped down to a single entity, including a subscription, so split the identities when the teams split (check the current docs for scope support).

**Edge cases and exceptions:**

- **Duplicate detection is a create-time choice.** You can't switch `requiresDuplicateDetection` on for an existing topic or queue; you'd recreate the entity. Decide before the first deploy.

Here's what the template creates, and who may touch what:

```mermaid
flowchart TB
  CK["Checkout API on App Service<br/>its own managed identity"]
  subgraph NS["Namespace · Standard tier · shared keys switched off"]
    T["Service Bus topic order-placed<br/>duplicate detection 10 minutes<br/>messages live 7 days"]
    SE["Subscription email<br/>lock 1 minute, 10 deliveries max"]
    SA["Subscription analytics<br/>lock 1 minute, 10 deliveries max"]
    DE["Dead-letter queue<br/>of email"]
    DA["Dead-letter queue<br/>of analytics"]
  end
  WK["Email and analytics workers<br/>their own managed identity"]
  CK -->|"Data Sender role on the topic"| T
  T --> SE
  T --> SA
  SE -.->|"after 10 deliveries or on expiry"| DE
  SA -.->|"after 10 deliveries or on expiry"| DA
  SE -->|"Data Receiver role on the topic"| WK
  SA --> WK
```

```bicep
// order-messaging.bicep: shape only; check the latest API versions and role IDs.
param location string = resourceGroup().location
param namespaceName string
param checkoutPrincipalId string   // managed identity of the Checkout app
param workersPrincipalId string    // managed identity of the email/analytics workers

resource sb 'Microsoft.ServiceBus/namespaces@2022-10-01-preview' = {
  name: namespaceName
  location: location
  sku: { name: 'Standard', tier: 'Standard' }
  properties: {
    disableLocalAuth: true          // no SAS keys: Microsoft Entra ID only
    minimumTlsVersion: '1.2'
  }
}

resource orderPlaced 'Microsoft.ServiceBus/namespaces/topics@2022-10-01-preview' = {
  parent: sb
  name: 'order-placed'
  properties: {
    requiresDuplicateDetection: true
    duplicateDetectionHistoryTimeWindow: 'PT10M'
    defaultMessageTimeToLive: 'P7D'
  }
}

var subscriptionNames = [ 'email', 'analytics' ]

resource subs 'Microsoft.ServiceBus/namespaces/topics/subscriptions@2022-10-01-preview' = [for name in subscriptionNames: {
  parent: orderPlaced
  name: name
  properties: {
    lockDuration: 'PT1M'                      // how long a worker holds a message before it's redelivered
    maxDeliveryCount: 10                      // then it moves to this subscription's dead-letter queue
    deadLetteringOnMessageExpiration: true    // expired messages are parked, not silently dropped
  }
}]

// Built-in roles: Azure Service Bus Data Sender / Data Receiver
var dataSender   = subscriptionResourceId('Microsoft.Authorization/roleDefinitions', '69a216fc-b8fb-44d8-bc22-1f3c2cd27a39')
var dataReceiver = subscriptionResourceId('Microsoft.Authorization/roleDefinitions', '4f6d3b9b-027b-4f4c-9142-0e5a2a2247e0')

resource checkoutCanSend 'Microsoft.Authorization/roleAssignments@2022-04-01' = {
  name: guid(orderPlaced.id, checkoutPrincipalId, dataSender)
  scope: orderPlaced
  properties: {
    roleDefinitionId: dataSender
    principalId: checkoutPrincipalId
    principalType: 'ServicePrincipal'
  }
}

resource workersCanReceive 'Microsoft.Authorization/roleAssignments@2022-04-01' = {
  name: guid(orderPlaced.id, workersPrincipalId, dataReceiver)
  scope: orderPlaced
  properties: {
    roleDefinitionId: dataReceiver
    principalId: workersPrincipalId
    principalType: 'ServicePrincipal'
  }
}
```

The first, single-consumer version used a queue instead. It's the same idea with one resource swapped:

```bicep
resource emailQueue 'Microsoft.ServiceBus/namespaces/queues@2022-10-01-preview' = {
  parent: sb
  name: 'order-placed-email'
  properties: {
    lockDuration: 'PT1M'
    maxDeliveryCount: 10
    requiresDuplicateDetection: true
    duplicateDetectionHistoryTimeWindow: 'PT10M'
    deadLetteringOnMessageExpiration: true
  }
}
```

### Production guardrails

Before this goes live, tick every box:

- [ ] **Nothing slow inside a database transaction.** Commit first, then publish.
- [ ] **Every remaining synchronous call has an explicit timeout** (seconds, not the 100-second default) and a circuit breaker.
- [ ] **One `ServiceBusClient` per process**, registered as a singleton. Never one per request.
- [ ] **No connection strings.** Shared-key auth disabled on the namespace; managed identity plus `Data Sender` / `Data Receiver` roles, scoped as narrowly as you can.
- [ ] **Deterministic `MessageId`** on every message, with duplicate detection enabled on the entity.
- [ ] **`CorrelationId` set** on every message and logged in every consumer.
- [ ] **PeekLock with auto-complete off.** Every code path completes, abandons or dead-letters on purpose.
- [ ] **Permanent failures dead-letter immediately** (malformed body, unknown schema version). Only transient failures are retried.
- [ ] **One subscription per consuming service.** Never two different services on one queue.
- [ ] **Consumers are idempotent**: processing the same message twice has the same effect as once ([Chapter 2](#messaging-delivery)).
- [ ] **Alerts on** active message count growing, dead-letter count above zero, and failed publishes from checkout ([Chapter 11](#messaging-operations)).
- [ ] **Graceful shutdown:** `StopProcessingAsync` on shutdown, so deploys don't abandon half-finished work.

## Hands-on lab

### Lab A: watch a queue absorb a lunch rush (RabbitMQ, 15 minutes)

You'll see load levelling with your own eyes. Start RabbitMQ from the [lab kit](#messaging-story):

```bash
docker run -d --name rabbit -p 5672:5672 -p 15672:15672 rabbitmq:4-management
```

Create a console app (`dotnet new console`, `dotnet add package RabbitMQ.Client`) with a producer that sends **100 messages a second** and a consumer that can only handle **20 a second**:

```csharp
// Program.cs: run "dotnet run produce" in one terminal, "dotnet run consume" in another.
// Shape only: RabbitMQ.Client v7 async API.
using System.Text;
using RabbitMQ.Client;
using RabbitMQ.Client.Events;

var factory = new ConnectionFactory { HostName = "localhost" };
await using var conn = await factory.CreateConnectionAsync();
await using var ch = await conn.CreateChannelAsync();
await ch.QueueDeclareAsync("lab-orders", durable: true, exclusive: false, autoDelete: false);

if (args.FirstOrDefault() == "produce")
{
    for (var i = 1; i <= 2_000; i++)
    {
        var body = Encoding.UTF8.GetBytes($"QC-{i:00000}");
        await ch.BasicPublishAsync(exchange: string.Empty, routingKey: "lab-orders",
            mandatory: false, basicProperties: new BasicProperties { Persistent = true }, body: body);
        await Task.Delay(10);                       // ~100 a second
    }
    Console.WriteLine("Lunch rush over.");
}
else
{
    await ch.BasicQosAsync(prefetchSize: 0, prefetchCount: 10, global: false);
    var consumer = new AsyncEventingBasicConsumer(ch);
    consumer.ReceivedAsync += async (_, ea) =>
    {
        await Task.Delay(50);                       // pretend to send an email: ~20 a second
        Console.WriteLine($"Emailed {Encoding.UTF8.GetString(ea.Body.Span)}");
        await ch.BasicAckAsync(ea.DeliveryTag, multiple: false);
    };
    await ch.BasicConsumeAsync("lab-orders", autoAck: false, consumer);
    Console.ReadLine();
}
```

**What to do and what to watch** (in the management UI at `http://localhost:15672`, on the *Queues* tab):

1. Start the consumer, then the producer. Watch **Ready** messages climb. The producer is never slowed down by the slow consumer. That's decoupling in rate.
2. Stop the consumer completely for 30 seconds. The producer carries on, untroubled. That's decoupling in time.
3. Start **two** consumers. Watch the queue drain twice as fast. That's competing consumers.
4. Kill a consumer **while** it's processing (Ctrl+C mid-run). Watch the **Unacked** count drop and the **Ready** count bump up: the in-flight messages came back. That's at-least-once delivery, and it's [Chapter 2](#messaging-delivery)'s whole story.

### Lab B: the same thing on real Service Bus (20 minutes)

Using the dev namespace from the [lab kit](#messaging-story), create the `order-placed` topic and two subscriptions (or deploy the Bicep above). Run the email worker from Step 5 with `MaxConcurrentCalls = 1` and a `Task.Delay(500)` in the handler, then send 200 messages from a small console app.

In the Azure portal, open the namespace, then **Topics → order-placed → Subscriptions**. Watch:

- **Active message count** on `email` rising while the worker is slow, then falling. That's the shock absorber.
- The `analytics` subscription receiving **all 200** messages too, even with no worker running. They wait patiently. That's fan-out plus decoupling in time.
- **Service Bus Explorer** in the portal lets you *peek* at messages without locking them. Find the `CorrelationId` and `MessageId` you set.

> **Mini-challenge:** Send the same message twice with the same `MessageId` within ten minutes. How many arrive in the subscription? Now send it with `MessageId = Guid.NewGuid().ToString()` twice. Explain the difference to a colleague in one sentence.

## Production war stories

> **Production war story:** *The queue that became an archive.* A team couldn't decide what to do with "maybe later" messages, so they left them in a queue. Over eighteen months it grew to **40 million** messages. On RabbitMQ that meant memory pressure, paging to disk, and finally the memory alarm that **blocked every publisher in the cluster**, including services that had nothing to do with that queue. **Lesson:** a queue is a *working set*, not a store. If you need to keep messages, you want a log ([Chapter 5](#messaging-kafka)) or a database. Put length limits on every queue so the failure is local and loud.

> **Production war story:** *The broker for thirty messages a minute.* An internal admin workflow (one producer, one consumer, both in the same service and the same database) got its own broker "for scalability". The team spent more time on broker upgrades, credentials and DLQ alerts than on the feature itself. They replaced it with a table and a `READPAST` query in an afternoon. **Lesson:** always ask question zero. A broker you don't need is pure operational cost.

> **Production war story:** *Twenty-seven calls for one tap.* A mobile app retried three times, the API gateway retried three times, and the order service retried three times to its payment provider. A two-minute provider slowdown became **27×** the traffic, and the provider rate-limited the whole company for forty minutes. **Lesson:** retry in one layer only, with exponential backoff and a budget. Better still, put work that can wait onto a queue, where "retry" just means "the message waits a bit longer".

## Interview corner

**Q: What's the difference between a queue and a topic?**
A queue is point-to-point: each message goes to exactly one of the competing consumers, which makes it right for jobs. A topic is publish/subscribe: each subscription gets its own copy, which makes it right for notifying several services. Mention that "topic" means different things in Service Bus (fan-out with subscriptions), Kafka (a partitioned log with consumer groups) and RabbitMQ (an exchange type). Full answer in the [foundational bank](#messaging-interview-foundational).

**Q: When would you *not* use a message broker?**
When you need the answer right now (use a synchronous call), when volume is low with one consumer and the work lives in the same database (use a table with `READPAST` or `SKIP LOCKED`), for scheduled batch work, when both sides live in one process, or when nobody will own the broker. "We might need to scale later" isn't a reason.

**Q: What happens when a consumer is slower than the producer?**
The backlog grows, and the consequence depends on the broker. Kafka's lag grows and unread data can **expire** past retention. RabbitMQ's memory alarm can **block every publisher** cluster-wide. Service Bus **rejects sends** once the entity's size quota is reached. You fix it by scaling consumers (up to the partition count on Kafka), speeding up the handler, or applying backpressure. See the [production bank](#messaging-interview-production).

**Q: Why can one slow downstream service take down a whole site?**
Because waiting holds shared resources: connections, threads, memory. By Little's Law, requests in flight = arrival rate × latency, so a 75× jump in latency needs 75× the resources. When a shared pool runs out, unrelated requests fail too. Timeouts limit the damage; moving non-essential work onto messages removes it.

**Q: Command or event? `SendConfirmationEmail` vs `OrderPlaced`.**
`SendConfirmationEmail` is a command (imperative, one owner, can fail) and belongs on a queue. `OrderPlaced` is an event (past tense, already true, many possible listeners) and belongs on a topic or log. Publishing events rather than commands from checkout means new consumers can join without checkout changing at all.

## Check your understanding

1. Checkout's only change is moving the email call outside the database transaction, still synchronous. Does that fix the outage?

<details><summary>Answer</summary>

Partly. Connections are freed quickly, so the homepage survives. But checkout requests still wait 30 seconds and still pin threads (sync over async), so checkout itself is slow and can starve the thread pool. The email has to leave the request, not just the transaction.

</details>

2. Normal traffic: 2 requests a second, 0.5 seconds each. A dependency slows every request to 20 seconds. How many connections are now in use, and does a pool of 50 survive?

<details><summary>Answer</summary>

2 × 20 = 40 on average. It survives, barely; triple the arrivals with retries and you need 120.

</details>

3. Which shape: "rebuild the search index from every product change in the last month"?

<details><summary>Answer</summary>

An event stream (log). Only a log keeps processed messages so a reader can start from a month ago.

</details>

4. Two services read one Service Bus queue. What does each one see?

<details><summary>Answer</summary>

Roughly half the messages each, because a queue gives every message to exactly one consumer. Use a topic with one subscription per service.

</details>

5. Your queue grows by 10% every hour, all day, every day. Is load levelling working?

<details><summary>Answer</summary>

No. Load levelling smooths spikes when consumers keep up on average. Steady growth means consumers are too slow; scale them, speed them up, or shed work, before a size quota or TTL makes the decision for you.

</details>

6. A team of two, one producer, one consumer, 500 jobs a day, all in one Azure SQL database. Broker or table?

<details><summary>Answer</summary>

A table with `READPAST` (or `SKIP LOCKED` on PostgreSQL). It's transactional with the data and adds no infrastructure. Move to a broker when you need fan-out, big spikes or independent failure.

</details>

## Key takeaways

1. **A slow dependency is worse than a dead one.** It holds shared resources hostage; Little's Law tells you exactly how many.
2. **Every synchronous dependency lowers your availability.** Turn anything the customer isn't waiting for into a message.
3. **A broker accepts, holds and delivers.** The big split is what happens after a read: queues delete, logs keep.
4. **Three shapes:** queue (one worker per message), topic (a copy per subscriber), stream (a log anyone can re-read).
5. **Commands go to queues; events go to topics or logs; questions stay synchronous.**
6. **A queue turns an outage into a delay**, but it has a size, and each broker fails differently when it's full.
7. **Question zero: do you need a broker at all?** A table with `READPAST` or `SKIP LOCKED` is a legitimate queue at low volume.
8. **Never put two different services on one queue.** Use a topic with one subscription per service.
9. **Publishing right after a database save is a dual write.** It's a known gap here; [Chapter 3](#messaging-outbox) closes it.

Next: QuickCart's queue works beautifully for a year, until a network blip loses 1,100 orders and charges Ishita twice. On to [Chapter 2: Delivery, ordering and idempotency](#messaging-delivery).

## Sources

- Microsoft Learn: [Azure Service Bus messaging overview](https://learn.microsoft.com/azure/service-bus-messaging/service-bus-messaging-overview)
- Microsoft Learn: [Service Bus queues, topics and subscriptions](https://learn.microsoft.com/azure/service-bus-messaging/service-bus-queues-topics-subscriptions)
- Microsoft Learn: [Choose between Azure messaging services: Event Grid, Event Hubs and Service Bus](https://learn.microsoft.com/azure/service-bus-messaging/compare-messaging-services)
- Microsoft Learn: [Storage queues and Service Bus queues compared](https://learn.microsoft.com/azure/service-bus-messaging/service-bus-azure-and-service-bus-queues-compared-contrasted)
- Microsoft Learn: [Authenticate with Microsoft Entra ID to access Service Bus](https://learn.microsoft.com/azure/service-bus-messaging/service-bus-managed-service-identity)
- Microsoft Learn: [Azure SDK for .NET: dependency injection with Microsoft.Extensions.Azure](https://learn.microsoft.com/dotnet/azure/sdk/dependency-injection)
- Azure Architecture Center: [Queue-Based Load Leveling pattern](https://learn.microsoft.com/azure/architecture/patterns/queue-based-load-leveling) and [Competing Consumers pattern](https://learn.microsoft.com/azure/architecture/patterns/competing-consumers)
- RabbitMQ documentation: [.NET client guide](https://www.rabbitmq.com/client-libraries/dotnet-api-guide) and [Memory and disk alarms](https://www.rabbitmq.com/docs/alarms)
- Apache Kafka documentation: [Design: the consumer](https://kafka.apache.org/documentation/#theconsumer)
- Gregor Hohpe and Bobby Woolf, *Enterprise Integration Patterns* (Point-to-Point Channel, Publish-Subscribe Channel, Competing Consumers)
- Martin Kleppmann, *Designing Data-Intensive Applications*, chapter 11 (Stream Processing)
- Michael T. Nygard, *Release It!* (stability patterns: timeouts, circuit breakers, cascading failures)
