---
title: Chapter 1 · Why messaging
track: Messaging
date: 2026-12-01
summary: How a slow email provider took QuickCart's checkout down, why synchronous call chains cascade, the difference between queues, topics and event streams, when not to use a broker, and the C# and Bicep to move work off the critical path with Azure Service Bus.
---

A riddle from an online shop: no card was declined, and nothing was sold out. Still, for 46 minutes, nobody could buy anything. What was missing? After this page, you can answer with one small multiplication. You can also choose between a queue, a topic and an event stream, and say when you need none of them.

## Learning objectives

After reading this page, you'll be able to:

- Explain how a slow dependency causes a cascade of failures
- Choose between a queue, a topic and an event stream
- Compare commands, events and queries
- Decide when you don't need a broker at all

## In short

One service *calls* another and waits. Then, when the other service has a bad day, you have one too. A slow dependency (a service you rely on) keeps your threads, connections and memory busy until everything stops.

Messaging changes what you say. You no longer say "do this and tell me when you are done". You say "this happened. Deal with it when you can".

This chapter shows:

- how one slow service brings down everything (a cascade);
- the three shapes a broker can take (**queue**, **topic** and **event stream**);
- when you **should not** use a broker at all;
- the C# and Bicep that moved QuickCart's confirmation emails out of checkout for good.

> **Related tracks:** [Azure Services Field Guide: Ch 5 · Messaging, events, APIs and workflows](#azs-integration).

## Words you need

| Word | Simple meaning |
|---|---|
| Synchronous | The caller waits for the answer before going on |
| Broker | A server that receives messages, keeps them safe and passes them on |
| Producer | The program that sends a message |
| Consumer | The program that receives a message and acts on it |
| Queue | A waiting list of jobs. One worker takes each job |
| Topic | A named place you send to. Every subscriber gets a copy |
| Event stream (log) | A record you only add to. Readers can read it again |
| Connection pool | A fixed set of database connections that all requests share |
| Cascading failure | One slow part makes other parts fail too |
| Timeout | The longest time you wait before giving up |
| Retry storm | Many retries that pile more load on a struggling service |
| Backlog | Work that is waiting and not yet done |
| Publish | Send a message to a broker |

## The production crisis

Read the times on the left slowly. Most of the damage happens in five minutes.

### Lunchtime, year one

**11:52.** A tech blogger links to QuickCart's headphones deal. Orders rise to forty a minute, a company record. Amit refreshes the dashboard every ten seconds and smiles every time. Meera orders pizza for the team. It is the best Wednesday the company has ever had, for seventeen more minutes.

**12:05.** A large deals newsletter picks up the same link. Orders jump to **150 a minute**.

**12:09.** QuickCart's email provider has a bad day of its own. Its API normally answers in about 300 ms. Now it takes **30 seconds** per request. Their status page still says "All systems operational".

**12:11.** Checkout's 95th-percentile response time (95 out of 100 requests are faster) goes from 1.2 seconds to **31 seconds**.

**12:12.** Customers watch a loading circle, then tap **Buy** again. The mobile app tries to help. It retries failed requests up to three times by itself.

**12:13.** The logs fill with a line that nobody at QuickCart has seen before:

```text
System.InvalidOperationException: Timeout expired.
The timeout period elapsed prior to obtaining a
connection from the pool. This may have occurred
because all pooled connections were in use and max
pool size was reached.
```

**12:14.** The homepage stops loading. So do search and the product page. These pages do not send email. But they all need a database connection, and none are left.

The App Service health check runs a tiny database query, and it starts failing. The platform does what it was told to do. It removes the "unhealthy" copies of the app and restarts them. The remaining copies get even more traffic.

**12:14 to 13:00.** QuickCart is down.

On the big screen, the order counter has stopped at 2,114. Meera reads the email provider's status page aloud ("all systems operational"). Nobody laughs. The pizza arrives, and nobody opens the box.

Amit finds the cause at 12:31. He comments out one line, the call to the email provider, and releases an urgent fix. The site recovers at **13:00**.

### The damage

- About **46 minutes** of complete outage, in the middle of the biggest sales day the company had ever had.
- Roughly **2,900 abandoned checkouts** (the numbers are not exact, because analytics was also down).
- Around **300 customers whose cards were charged** but who saw an error page, because PayGate answered before the email call got stuck. Anjali, who looks after payments, spends the afternoon on refund calls.
- Zero failed card payments. Zero stock problems. **One slow confirmation email.**

### The post-mortem

Meera puts one question on the whiteboard:

> "The email provider had an outage. So we had an outage. **Why are we sharing their outages?**"

You take the team through the checkout code. It looked like this:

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

Four things went wrong at the same time. All of them are common:

1. **The email call was inside the database transaction.** The request held one of the 100 shared SQL connections for as long as the email provider took to answer.
2. **The email client was "sync over async".** An old wrapper called `.GetAwaiter().GetResult()` (it waits and blocks). So each waiting request also blocked a thread. .NET adds new threads slowly, so new requests waited behind blocked ones.
3. **Nobody had set a timeout.** By default, `HttpClient` waits **100 seconds**. The email call never failed quickly. It just hung.
4. **Retries multiplied the load.** Customers tapped Buy again, and the app retried three times by itself. So one customer could create up to eight requests, all waiting for the same empty pool.

Amit sighs. "So the fix is a timeout?"

"A timeout makes it fail *faster*," you say. "But think what we would tell the customer: *sorry, we could not take your money. We could not send you an email about taking it.* The email does not belong in checkout at all. Right now the customer needs to know three things: is the order placed, is the card charged, and is the item reserved. Everything else can happen a few seconds or minutes later, and nobody will notice."

"Everything else being...?"

"The confirmation email. Analytics. Loyalty points. The warehouse pick list (items to collect). We stop **calling** those things. We start **telling** them."

## The core concept in plain English

A **broker** is a server that accepts, holds and delivers messages.

> [!IMPORTANT]
> Ask first whether you need a broker. At low volume, a database table can be a good queue.

### Why one slow service takes everything down

**In plain English:** while a request waits, it keeps what it borrowed: a thread, a database connection and some memory. These are shared and limited. If every request waits thirty times longer, you need thirty times as many of them. When they run out, requests that never used the slow service must wait too.

**The everyday example:** a hospital emergency room with twenty beds. Normally a patient has a blood test, gets the result in twenty minutes and goes home. One morning the lab takes six hours per result.

Now every bed holds someone waiting for a result. By ten o'clock, a man with a broken wrist is waiting outside. He needs no blood test at all.

But a hospital can see who is waiting for what. A thread pool cannot. It just looks full.

> **Aha!** A slow dependency is much more dangerous than a dead one. A dead service fails in milliseconds and frees your resources. A slow one keeps them busy.

There is a simple rule here, called **Little's Law**:

> **Requests in flight = arrival rate × time each request takes**

For example, two pizzas go into an oven every minute, and each one stays for five minutes. Then ten pizzas are in the oven, and it must have room for ten.

On a normal lunchtime, QuickCart's checkout gets about **2.5 requests a second**. Each one holds a SQL connection for about **0.4 seconds**:

> 2.5 × 0.4 = **1 connection busy** on average. The pool of 100 is basically empty.

During the incident, each checkout held its connection for **30 seconds or more**. Retries also made three times as many requests arrive:

> 7.5 × 30 = **225 connections wanted**. The pool has 100.

"But the homepage doesn't send any email," says Meera.

"No. But it needs a connection, and checkout is holding all 100," you say. "The *pool* is the shared set of connections. The homepage, search and the health check all wait for the same one."

"So one page was slow, and everybody had to wait with it."

"Exactly."

This is a **cascading failure**. A problem in one place spreads through a shared resource to places that had nothing to do with it.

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

> **Boundary check** (where this rule stops being true): Little's Law is about averages over a steady period. It tells you how many connections you need on average. It does not tell you how bad the worst second gets. It also does not show the second pool that emptied at the same time: the thread pool, used up by `.GetAwaiter().GetResult()`. Use the law to choose sizes. Then check the worst cases with a load test.

**Edge cases and exceptions:**

- **The health check uses the same pool.** QuickCart's App Service health check ran a SQL query. So a full pool made healthy copies look dead. The platform replaced them and sent their traffic to the others. Make the check that causes restarts look only at the app process itself. Report the health of dependencies separately (on Kubernetes, that is the liveness versus readiness split).
- **A different pool runs out first.** Sync-over-async uses up threads before connections. A new client for every request uses up outgoing network ports. The same law applies to every pool. Find the smallest one.

> **Mini-challenge:** Suppose Amit had fixed only item 3 on the post-mortem list: a 2-second timeout on the email call, still inside the transaction. Using Little's Law, does the site stay up at 7.5 requests a second? And what still goes wrong for customers?
>
> <details><summary>Answer</summary>
>
> 7.5 × 2 = 15 connections. That is well inside the pool of 100, so the site stays up. But now every email call **throws** an error after 2 seconds. This happens inside the transaction, after PayGate has already charged the card. The error rolls the order back (cancels it in the database). Customers pay for orders that no longer exist. The timeout turns an outage into a list of refunds. The email must leave checkout completely.
>
> </details>

### Retries make it worse, not better

"The app only wanted to help," says Amit. "It tried again. That's what a retry is."

"It's my least favourite word," says Anjali. "Under heavy load, a retry often makes things worse. Say the app tries three times. The gateway behind it does too, and so does the service. Now multiply."

One customer tap can become **3 × 3 × 3 = 27** calls to a service that is already struggling. This is a **retry storm**. It can turn a two-minute problem into a forty-minute outage.

Retry in only one layer, with a budget (a limit) and backoff (waiting longer each time). [Chapter 8](#messaging-failures) and [Services Chapter 5](#services-resilience) explain this in depth.

**The everyday example:** a crowd at a stuck ticket gate. Everyone pushes harder and swipes their card again. The gate needed only ten seconds to reset, but now it cannot reset at all. Each push is reasonable. All of them together cause the outage.

**At QuickCart, in numbers.** A customer tapped **Buy** twice, and the app retried each tap three times. That sent up to 8 requests. Only some customers had to do this for arrivals to roughly triple, to 7.5 a second in the Little's Law sum above. All of them hit a pool that was already full.

> **Boundary check:** retries are right for short, temporary faults, on actions that are safe to repeat. Do them in **one** layer, with backoff and a budget. Retrying `POST /checkout` without an idempotency key (an ID that spots repeats) does not make you stronger. It can charge the customer a second time ([Chapter 2](#messaging-delivery)). The details of retry budgets are in [Design Patterns · Ch 9 · Circuit breaker, bulkhead, timeout and retry — Pattern: Retry with exponential backoff and jitter](#dp-resilience/h-pattern-retry-with-exponential-backoff-and-jitter).

### The availability maths of call chains

There is also a hidden cost. Say checkout must call four services and wait for each. Each is up **99.9%** of the time. Checkout works only when *all four* are up:

> 0.999 × 0.999 × 0.999 × 0.999 ≈ **99.6%**

"99.6? That's nearly the same," says Amit.

"99.9% means about **9 hours** of downtime a year," you say. "99.6% means about **35 hours**."

"And on all 35 of them, the customer sees *our* name," says Meera.

Now say one of them, for example an outside email provider, is up only 99.5%:

> 0.999³ × 0.995 ≈ **99.2%**, or about **70 hours** a year.

**The everyday example:** old party lights connected in one line. One bulb fails and the whole line goes dark. So forty good bulbs in a line are less reliable than any one bulb.

But you can see a dead bulb. A service that is only slow looks alive to every check, while it uses up your pools. That is worse than being off.

> **Aha!** Every dependency you wait for makes you *less* available than your weakest one. Every dependency you turn into a message no longer counts against you. The message simply waits until the service comes back.

> **Boundary check:** this multiplication assumes the failures are independent (not linked). Four services in one region, behind one DNS server or one network, often fail **together**. So the real figure can be better, or much worse, than the sum says. Also, a message does not remove a dependency for free. Publishing now needs the **broker**. The only exception is when a failed publish cannot fail the request (the `catch` in Step 4, or the outbox in [Chapter 3](#messaging-outbox)).

**The other side: having a spare.** Take two separate email providers, where either one is enough. Both must fail for email to fail: 1 − (0.005 × 0.005) ≈ 99.997%. This is why backups work. But it is only true if the switch to the backup also works.

> **Mini-challenge:** Checkout still waits for PayGate and Inventory (99.9% each). It moves email (99.5%) onto a queue. It sends `OrderPlaced` inside the request and uses `throw` (raise an error) if the send fails. Has checkout's availability gone up?
>
> <details><summary>Answer</summary>
>
> Not as much as it should. Email no longer counts. But sending to the broker now counts, because a failed send fails the order. You have swapped one dependency for another. Make sure a failed send cannot fail the request: log it and raise an alert, as Step 4 does. Or, the proper way, write the message to an outbox in the same transaction as the order ([Chapter 3](#messaging-outbox)). Then checkout depends only on the services the customer is really waiting for.
>
> </details>

### Tell, don't wait: the restaurant ticket rail

**In plain English:** you do not ask another service to do something and then wait. Instead, you give a note of what happened to a broker. Your job ends when the broker says "got it".

Picture a busy restaurant. You order. The waiter does not walk into the kitchen and stand next to the chef for twenty minutes while other tables get no service.

The waiter writes your order on a ticket and puts it on the **ticket rail** (a bar that holds paper orders). Then the waiter goes back to the tables.

- The **waiter** is the producer. Their job is done when the ticket is on the rail.
- The **ticket rail** is the broker. It keeps tickets safe, in order, until the kitchen is ready.
- The **chefs** are consumers. They take tickets at their own speed. If one chef takes a break, the tickets wait. If it gets busy, you add a chef.

The waiter and the kitchen are now **decoupled** (they do not depend on each other) in three ways:

| Decoupling | Meaning | Restaurant version | QuickCart version |
|---|---|---|---|
| **In time** | The consumer does not need to be running when the message is sent | Tickets wait if the chef is on break | Emails wait if the email provider is down |
| **In space** | The producer does not need to know who the consumers are or where they are | The waiter does not know which chef cooks it | Checkout does not know that email, analytics or loyalty exist |
| **In rate** | Each side works at its own speed | Twenty orders arrive at once. The kitchen works through them | 150 orders a minute arrive. Emails go out at 100 a minute and catch up later |

But a waiter can see the rail. A producer cannot see inside the broker. So it needs a clear "got it" before it moves on. And you need a dashboard to see tickets piling up.

The middle row is the one that saves work later. For example, loyalty points arrive in month three, and nobody has to open the checkout code.

**Geeta's order QC-20417, before and after.** Same lunchtime, same slow email provider:

| Step | Before: call and wait | After: tell, don't wait |
|---|---|---|
| Save, charge, reserve | 0.4 s | 0.4 s |
| Confirmation email | 30 s, while holding a SQL connection | A 10 ms publish. The email worker does the waiting instead |
| Geeta sees "Order confirmed" | After 31 s, if at all | After about 0.5 s |
| Geeta's email arrives | Never: the request timed out | Within ten minutes, when the waiting work is done |

> **Boundary check:** decoupling in time only works for work that nobody is waiting for. If checkout needs an answer now ("is it in stock?"), a message cannot give it. Decoupling in space is also never complete. Producer and consumer still share the **message contract** (the agreed shape of the message). Rename a field and you will break a consumer you have never met ([Chapter 10](#messaging-schemas)).

### What a broker actually does

Ignore the sales talk. A message broker does exactly three things:

1. **Accepts** a message from a producer and becomes responsible for it. Once the broker says "got it", the producer can move on.
2. **Holds** it, in memory, on disk or both, until someone is ready.
3. **Delivers** it to one or more consumers, and records who got what.

**The everyday example:** registered post. The clerk at the counter takes your parcel and gives you a receipt (accepts). The sorting office keeps it safe overnight (holds). The postman gets a signature at the door (delivers and records). Without the receipt, you would not know if the parcel was ever sent.

> **Boundary check:** "accepts" only means something if the broker confirms it after the message is stored safely. On some brokers you must turn this confirmation on. Service Bus replies to a send after it has stored the message. RabbitMQ only tells you if you turn on **publisher confirms**. Kafka's promise depends on `acks` and `min.insync.replicas`.

**Edge cases and exceptions:**

- **RabbitMQ without publisher confirms** sends and does not check. If the broker restarts, you can lose messages that your code thinks were sent. See [Messaging · Ch 6 · RabbitMQ — Durability is three switches, not one](#messaging-rabbitmq/h-durability-is-three-switches-not-one).
- **Kafka with `acks=1`** confirms when the leader (the main copy) has the record. If the leader dies before the followers (other copies) copy it, the record is lost. See [Messaging · Ch 5 · Kafka and Event Hubs — acks and min.insync.replicas: the durability contract](#messaging-kafka/h-acks-and-min-insync-replicas-the-durability-contract).

"Accept, hold, deliver," says Amit. "Then they're all the same."

"Until somebody has read the message," you say. "Ask each of them this one question:"

> **What happens to a message after it's read?**

| | After a consumer reads it |
|---|---|
| **Azure Service Bus** | It is locked while the consumer works. It is **deleted** when the consumer confirms success. |
| **RabbitMQ** | The same: kept until acknowledged (confirmed), then deleted. (Its *stream* queues are the exception.) |
| **Kafka / Event Hubs** | **Nothing happens.** It stays. The consumer just moves its own bookmark forward. Many readers can read the same message. It goes away only when the retention period (how long data is kept) ends. |

This one difference creates two families. A **queue** is a list of *work to do*. When the work is done, it is gone. A **log** is a record of *what happened*. It stays, and anyone can read it, now or later. For example, "send Geeta's email" is work, and nobody needs that note when the email is out. "Geeta placed an order" is history, and finance may ask for it next year.

### The three shapes: queue, topic and event stream

Three shapes cover almost everything you will build. Each has an everyday example.

**1. The queue: the post office counter.** There is one line of people and several clerks. **Exactly one** clerk serves each person, whoever is free next.

In messaging this is **point-to-point** delivery with **competing consumers** (workers that share one queue). Add more workers and the work spreads across them. It is ideal for *jobs*: "send this email", "resize this image", "charge this card".

**2. The topic: the newspaper subscription.** The paper is printed once, and **every subscriber gets their own copy**. A new subscriber gets copies from the day they sign up. In messaging this is **publish/subscribe**, also called **fan-out** (one message, many copies). It is ideal for *notifications*: "an order was placed, anyone who cares, act".

**3. The event stream: the ship's logbook.** Every event is written once, in order, and **no page is ever removed**. The captain reads it live.

The auditor reads last month's pages. A new officer can start from page one. Each reader keeps their own bookmark.

In messaging this is a **log**. It is ideal for *history*: analytics and audit trails (records for checking). It also helps to rebuild a read model (a copy of data made for reading) or to replay last week after a bug.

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
| **Example** | Post office counter | Newspaper subscription | Ship's logbook |
| **Who gets a message?** | Exactly one worker | Every subscriber, one copy each | Every reader, whenever they like |
| **After it is processed** | Deleted | Deleted from that subscription | Kept until retention ends |
| **Can you replay last week?** | No | No | **Yes** |
| **Adding a new consumer** | Shares the existing work | Gets new messages from now on | Can start from the very beginning |
| **Typical use** | Jobs and commands | Telling several services | Analytics, audit, rebuilding state |
| **Scale by** | Adding workers | Adding subscriptions and workers | Adding partitions and consumers |

**QuickCart's flows, sorted by shape** (some appear in later chapters):

| Flow | Shape | Why |
|---|---|---|
| "Send Geeta's confirmation email" | Queue (in practice, a subscription) | One job, done once by whichever worker is free |
| `OrderPlaced` to email, analytics and loyalty | Topic | Three teams each want their own copy |
| Product-page clicks for recommendations | Event stream | Analytics wants to replay last week after a bug ([Chapter 5](#messaging-kafka)) |
| Warehouse pick lists sent by region | Queue behind a router | One warehouse must handle each pick ([Chapter 6](#messaging-rabbitmq)) |

> **Boundary check:** in real products, the shapes overlap. A Service Bus subscription **is** a queue. A Kafka consumer group shares work like a queue does (up to the number of partitions). Do not choose by the product's word for it. Ask: should a message be gone after it is read, or can it be read again? Also, a new subscriber starts from now. A topic cannot give a new team yesterday's messages.

> **Watch out!** The word "topic" means different things in different products. A **Service Bus topic** sends copies to saved subscriptions that can filter. A **Kafka topic** is a log split into partitions. Copies come from separate *consumer groups*. **RabbitMQ** has no topics like these. It has *exchanges* that copy messages into queues. Confusingly, one of its exchange types is called "topic". When someone says "topic" in a design review, ask which one they mean.

> **Mini-challenge:** Finance wants every `OrderPlaced` since launch for a tax audit. QuickCart has a Service Bus topic with email and analytics subscriptions. Which shape can answer this, and what should you tell finance?
>
> <details><summary>Answer</summary>
>
> Neither of the shapes you have. Completed messages are deleted from every subscription, so the topic holds nothing older than the waiting messages. Today the answer comes from the orders database (the source of truth). If this kind of request becomes common, use a log that keeps data for a long time. A topic tells people. It does not remember.
>
> </details>

### Commands, events and queries

There are different kinds of message. If you mix them up, your design gets confusing. The name is a strong hint.

**The everyday example:** in a restaurant, "Table 4 wants the risotto" goes to the kitchen, and exactly one chef must cook it (a command). "Table 4 has left" is announced. The cleaner, the cashier and the host each do their own task with it, or nothing (an event).

"Is the risotto ready?" is asked face to face, and you wait for the answer (a query).

| | Command | Event | Query |
|---|---|---|---|
| **Says** | "Do this" | "This happened" | "Tell me this" |
| **Grammar** | Order form: `ChargeCard`, `ShipParcel` | Past tense: `OrderPlaced`, `StockChanged` | Question: `GetOrderStatus` |
| **Receivers** | Exactly one service owns it | Zero, one or many. The sender does not care | One, and the sender waits for the answer |
| **Can it be refused?** | Yes, it might fail or be rejected | No, it is already true | n/a |
| **Best place** | A **queue** | A **topic** or a **log** | A synchronous call (HTTP or gRPC) |

> **Aha!** Past-tense facts go to the log or topic. Commands go to the queue. Questions that need an answer right now stay as synchronous calls. This one rule will save you from most arguments about messaging design. QuickCart later writes it on the wall ([Chapter 7](#messaging-choosing)).

> **Boundary check:** the grammar is a hint, not a promise. Say an "event" exists only so that one service does one thing (`OrderPlacedSoSendEmail`). It is really a command with another name, and it ties the producer to that consumer. Also, several senders may send the same command. What matters is that exactly one service **owns** doing it.

### Load levelling: the queue as a shock absorber

Remember the lunch rush? Here are the same twenty minutes with a queue between checkout and the email worker:

| Time | Orders arriving | Emails sent | Queue depth |
|---|---|---|---|
| 12:00 | 15 a minute | 15 a minute | 0 |
| 12:05–12:25 | **150 a minute** | 100 a minute (the worker's limit) | grows by 50 a minute, up to \~1,000 at most |
| 12:25 onward | 15 a minute | 100 a minute | shrinks by 85 a minute |
| \~12:37 | 15 a minute | 15 a minute | 0 again |

Customers got their emails up to about ten minutes late. Nobody complained. Nobody even noticed. If the email provider had stopped completely for twenty minutes, the queue would have held the messages until it came back.

> **Aha!** A queue does not remove the work. It turns an **outage** into a **delay**. For anything the customer is not waiting for, a delay is almost always fine.

This is called **queue-based load levelling**. The queue takes the sudden rush, so the service behind it only sees a steady flow that it can handle.

> **Watch out!** The queue has a size limit, and what happens when it is full depends on the broker. Kafka keeps everything until retention ends, so unread data **expires**. A RabbitMQ queue that passes its memory limit **blocks every publisher in the cluster**. A Service Bus entity (a queue or topic) that reaches its size limit **rejects new sends**. A queue gives you time, but not endless time. You still need to watch its depth ([Chapter 11](#messaging-operations)).

**The everyday example:** a water reservoir above a town. A storm drops a week of rain in one afternoon. The reservoir fills, and the river below keeps flowing at the same calm speed.

The town never floods. But everybody can see a reservoir overflow. A queue can fill up quietly and cause trouble somewhere else, in a different way for each broker, as the warning above shows.

> **Boundary check:** load levelling works for **short rushes**, where the average number arriving stays below what consumers can handle. If consumers are slower than producers on average, the queue levels nothing. It grows until something breaks. It also adds delay on purpose: with 1,000 waiting and 100 a minute, the newest email waits about ten minutes.

**Edge cases and exceptions:**

- **Messages that expire in the queue.** A message can wait longer than its time to live. Then the delay becomes data loss, or the message becomes a dead letter (moved to the dead-letter queue) if that setting is on. Choose TTLs with your worst backlog in mind.
- **The delay itself breaks a promise.** "Your code is in your email" fails if that email is twenty minutes late. Give urgent messages their own queue and workers, so they do not wait behind bulk mail.

> **Mini-challenge:** The lunch rush lasts two hours instead of twenty minutes: 150 orders a minute in, 100 emails a minute out. What is the largest queue depth, how late is the last email, and when is the queue empty again?
>
> <details><summary>Answer</summary>
>
> The queue grows by 50 a minute for 120 minutes: **6,000** messages at most. At 100 a minute, the newest message waits about **60 minutes**. After that it shrinks by 85 a minute (100 out, 15 in), so 6,000 ÷ 85 ≈ **71 minutes** to empty. There is still no outage, but the support team will hear about it. Add a second worker if the provider can handle it.
>
> </details>

### Shielding a slow old system from a rush

**In plain English:** some old systems can take only a fixed number of requests a second. If more arrive, they slow down or fail. So don't let the rush reach them directly.

**The everyday example:** a small post counter serves one person a minute. A ticket machine at the door lets the crowd wait safely.

Put a queue in front, and let one controlled sender feed the old system:

1. **Measure its real limit,** and stay a little below it.
2. **Set the rate in one shared place.** If each of ten workers has its own limit, adding workers raises the total.
3. **Keep the old system out of the busy path.** For a sale, copy a share of the stock into a fast store beforehand. Customers reserve from that share.
4. **Record the reservations in the old system** later, at its safe rate.
5. **Reconcile** (compare both records and fix differences), and release reservations that were never paid.

This shows the flow.

```mermaid
flowchart LR
  C["Shoppers"] --> R["Reserved stock store"]
  R --> Q["Queue"]
  Q --> S["Rate-limited sender"]
  S --> E["Old system"]
```

Sending faster than the system accepts doesn't finish sooner. It causes timeouts and retries, which add load. With numbers for illustration, 90,000 messages at 50 a second take 30 minutes. Tell people that time.

**When not to use this:** if the caller needs the old system's answer at once, a queue can't hide the delay.

**The mistake people make:** they protect the front of the site and forget the drain. The queue empties at full speed into the old system and stops it.

### Asking again and again is also work

**In plain English:** when something is busy, many callers ask "is it free yet?" in a tight loop. Every "no" still costs processor time and network traffic. This is called **spinning**.

**The everyday example:** ten children ask "is dinner ready?" every five seconds. The cook now answers questions instead of cooking.

The pattern is common with a shared lock. More waiters make more requests, which slow the holder, so the wait grows and they ask even more. All requests for one lock key land on the same server, so adding servers doesn't help.

Choose one of these, best first:

1. **Remove the wait.** Make the change in one atomic step (one that can't be interrupted), so no lock is needed.
2. **Be told.** Put the work in a queue, or wake waiters with a notification. Keep a time limit too, in case the message is lost.
3. **Wait longer between tries.** Double the pause each time, up to a maximum, and add a random amount so callers don't move together.
4. **Give up.** Set a total time budget and return a clear "busy, try later".

The next list shows rising pauses, with times for illustration: 20 ms, 40 ms, 80 ms, 160 ms, then stop.

**When quick retries are fine:** a very short wait with few callers costs little.

**The mistake people make:** they shorten the pause to make waiters react faster. That adds load exactly where the system is already stuck.

### Push or pull?

"If the email worker is slow," asks Amit, "does the broker wait for it, or does it keep throwing messages?"

"That depends on who asks first," you say:

- **Push:** the broker sends messages to consumers as they arrive. The delay is lower, but the broker must not flood a slow consumer. **Prefetch** limits do this job. RabbitMQ pushes. Service Bus's processor feels like push to your code.
- **Pull:** the consumer asks for messages when it is ready. This slows things down naturally (backpressure), because a busy consumer does not ask. Kafka uses pull. That is why it needs a **poll interval** limit, to notice a consumer that has stopped asking.

**The everyday example:** push is a waiter who brings plates to your table as the kitchen finishes them. Pull is a buffet, where you get the next plate when you are ready. The waiter needs to know how many plates fit on your table (prefetch).

The buffet must notice a guest who has walked away (the poll interval).

> **Boundary check:** push or pull is about **who controls the flow**, not about speed. Both need a limit on how much a consumer holds. If the limit is too high, a slow consumer keeps work that others could do. Inside, the Service Bus client gives the broker "credit" (over AMQP, the messaging protocol) for how many messages it may send. It only feels like push to your code.

### When NOT to use a broker

Most messaging courses skip this part. A broker is not free. It is one more system to run, one more way to fail, one more network step to debug and one more bill.

> **Aha!** Sometimes the best broker is no broker. Ask **question zero** before the other five: *do we need one at all?*

For example, QuickCart resizes the photos of a few new products every evening. That needs a small job on a timer. A broker would sit there all day and wait.

| Situation | Better choice | Why |
|---|---|---|
| You need the answer **right now** to continue (a price, stock, a permission check) | A synchronous call, with a timeout and a circuit breaker (stops calling a failing service for a while) | A message cannot give you an answer you are waiting for |
| **Low volume** (hundreds a second or fewer), **one consumer**, work already in the same database | A **database table** that a worker checks often | Same transaction as your data, you can debug it with SQL, no new systems |
| The work runs **on a schedule** ("rebuild the sitemap nightly") | A scheduler or a scheduled job | There is nothing to queue |
| Both sides live **in the same process** and are always released together | An in-memory channel or background task | A broker adds a network step for no gain |
| **Nobody will own** and run the broker | Do not add it until someone will | A broker with no owner will fail at a bad time, like a holiday weekend |
| "**We might need to scale later**" | Nothing yet | Design for growth you can see, not growth you hope for |

### The database table that's secretly a queue

Take a table with a column for "next time this can be picked up", and a worker that polls it (checks it again and again). That *is* a message queue. With the right locking hints, it is a very good one. On Azure SQL:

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

On PostgreSQL, the same method is `SELECT ... FOR UPDATE SKIP LOCKED LIMIT 10`.

> **Aha!** Look closely at the `VisibleAtUtc` column. If a worker crashes, the row can be seen again after five minutes, and another worker takes it. You have just built a broker's **lock and redelivery** again. So you have also built **at-least-once delivery** again, with its duplicates ([Chapter 2](#messaging-delivery)). The table does not avoid the hard problems. It only shows them in SQL.

Each row goes through the same life stages as a broker message:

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

**Use a table when** volume is low, there is one consumer, and the work is already in the same database. **Use a broker when** any of these is true:

- you need to send copies to consumers you do not know yet;
- you need to absorb rushes about ten times above normal;
- producer and consumer must be able to fail separately;
- the polling itself is becoming a load problem.

> **Boundary check:** you reach the table queue's limits slowly. Every idle worker polls, so polling load grows with the number of workers, not the number of messages. Finished rows pile up and need a cleanup job. There is no fan-out: a second consumer means a second table or a status for each consumer. And the database now carries your messaging load as well as your orders.

**Edge cases and exceptions:**

- **Bad rows are retried for ever.** Nothing in that query stops a row that always fails. Add `AND Attempts < 10` to the claim, and a status for rows that reach the limit. That is your own dead-letter queue.
- **The "lock" can end in the middle of a send.** Say the email provider takes seven minutes. The row appears again after five, and a second worker sends it again. The fix is the same as with a broker. Extend the hidden time while you work, and record sends so that repeats are safe.

> **Try this yourself:** Look at your current system. Is there a background job that polls a table every few seconds? Count how often it polls and finds nothing. If that is millions of empty polls a day, a broker would probably help. If it is a few thousand, keep the table and be happy.

## How Service Bus, Kafka and RabbitMQ handle it

The crisis needs one thing. **Take the email (and analytics) out of checkout safely, so that a slow provider can only cause a delay.** All three brokers can do that. They just do it in different ways, and Azure offers three more services.

### How each one models the three shapes

| | Queue (one worker per message) | Topic / fan-out (a copy each) | Replayable stream |
|---|---|---|---|
| **Azure Service Bus** | **Queue**: PeekLock, competing consumers, built-in dead-lettering | **Topic + subscriptions**: each subscription is a saved copy that can filter | Not supported: completed messages are gone |
| **Apache Kafka** | Not its natural shape. One consumer group on a topic shares the work, but only up to the number of partitions. ("Share groups", a newer queue-like feature, are worth watching. Check how ready they are before production) | **Consumer groups**: each group reads the whole topic on its own | **Built in**: data kept for days, weeks or for ever |
| **RabbitMQ** | **Queue**: push delivery with prefetch, manual acks | **Exchanges** (fanout, topic, direct, headers) copy messages into several queues | **Stream queues** (a log inside RabbitMQ) |
| **Azure Storage Queues** | Simple, cheap queue. Small messages (64 KB), no topics, sessions or duplicate detection | — | — |
| **Azure Event Grid** | — (its namespace topics add pull delivery; check the feature set) | **Push-based event routing**: very good for reacting to things like "a blob (file) was created" | — |
| **Azure Event Hubs** | — | **Consumer groups**, like Kafka | **Built in**, and it speaks the Kafka protocol |

### What happens when the consumer falls behind

This question matters most for QuickCart's crisis. "The email provider is slow" means "the consumer falls behind".

| | When consumers are slower than producers |
|---|---|
| **Service Bus** | Messages pile up in the queue or subscription. Producers continue normally until the entity reaches its **size limit**. Then sends are rejected. Watch the active message count. |
| **Kafka / Event Hubs** | **Lag** (how far behind the reader is) grows. The broker does not care, because messages stay on disk. But if the lag lasts longer than the **retention period**, the oldest unread messages are deleted. You lose data you never read. |
| **RabbitMQ** | The queue grows in memory. If it passes the **memory watermark** (the memory limit), the broker **blocks every publisher in the cluster**. So one slow consumer causes an outage for everyone (that is [Chapter 6](#messaging-rabbitmq)'s crisis). Set queue length limits, so it fails earlier and in a smaller area. |

> **Mini-challenge:** The email provider is down for ten days (a really bad vendor). Which setup loses confirmation emails first? The choices are: Service Bus with a seven-day TTL and dead-lettering on expiry, Kafka with three-day retention, or RabbitMQ with no queue length limit.
>
> <details><summary>Answer</summary>
>
> Kafka first: after three days the oldest unread records are deleted, with no warning. Service Bus expires messages after seven days. But with dead-lettering on expiry, they move to the DLQ, and you can replay them later. RabbitMQ does not lose them. But a queue with no limit grows until it sets off a memory or disk alarm. Then every publisher in the cluster is blocked. That is a bigger outage than late emails. Only Service Bus fails in a way you can recover from.
>
> </details>

### Why, when, pros and cons for this job

| Option | Why you would pick it to take email out of checkout | What you give up |
|---|---|---|
| **Azure Service Bus** | Fully managed. Dead-letter queue, retries, duplicate detection and topics are built in. Sign-in with Entra ID. Nothing to patch | No replay. Medium throughput (much more than enough for this job) |
| **Azure Storage Queues** | Cheapest and simplest. Works well with Azure Functions | No topics (so no copies for analytics), no duplicate detection, no sessions, small messages |
| **RabbitMQ** | Excellent routing and speed. Pleasant for developers | You run it yourself: clusters, upgrades, memory alarms. Azure has no managed version of its own |
| **Kafka / Event Hubs** | Copies for many readers and replay. A lot of spare capacity | Too big for this volume. Consumers must track their position. No retry per message or DLQ built in |
| **A database table** | Honestly, it would work at this volume | A new consumer needs code changes. Polling load grows with the team |

"The last row says that a table would work," says Meera. "So why do we pay for a broker?"

"Because analytics wants the same orders," you say. "With a table, every new reader means new code."

"And why not Kafka?" asks Amit. "Then we're ready for everything."

"We have about 20,000 orders a day. That's **0.23 a second**, and 2.5 in the lunch rush. Kafka is built for millions."

> **Aha!** Choose for the work you have now and the growth you can really see.

### QuickCart's decision

You write it down as QuickCart's first **architecture decision record (ADR)** (a short note of a design choice and why). The "we gave up" line is the most important one. If it is empty, you have not finished deciding.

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

(A hint about later: [Chapter 5](#messaging-kafka) is exactly the day when "another team needs replay".)

## The Azure and C# implementation

You move the confirmation email out of checkout, step by step, in C# and Bicep.

> [!NOTE]
> Publishing right after a database save is a known gap here. Chapter 3 closes it.

### Step 1: decide what leaves the critical path

Before any code, list every step of checkout. For each one, ask: **is the customer waiting for this?** (The steps the customer waits for are the "critical path".)

| Step | Customer waiting? | New home |
|---|---|---|
| Check the cart | Yes | Stays in checkout |
| Save the order | Yes | Stays in checkout |
| Charge the card via PayGate | Yes, they need to know it worked | Stays, with a **timeout and circuit breaker** |
| Reserve stock | Yes, they need to know it is in stock | Stays, with a timeout |
| Send the confirmation email | **No** | `OrderPlaced` → email subscription |
| Track analytics | **No** | `OrderPlaced` → analytics subscription |
| Give loyalty points | **No** | Later: another subscription, with no changes to checkout |

> **Watch out!** The steps that still wait also need protection. Give every remaining HTTP call a clear timeout (never the 100-second default) and a circuit breaker. See [Services Chapter 5](#services-resilience) for the Polly (a .NET resilience library) setup. Messaging removes some dependencies from checkout. You must still protect the ones you keep.

> **Boundary check:** "is the customer waiting?" is a business question. Some shops confirm stock by email a few minutes later. The price is that sometimes they must say "sorry, it is sold out" after payment. QuickCart kept the stock check inside checkout, because a refund loses more trust than a slower checkout.

### Step 2: the message contract

**The steps in plain English:**

1. A message describes **one fact**: an order was placed.
2. It carries everything the consumers need, so they do not have to call checkout back for details.
3. It has a **stable ID** (one that does not change) made from the business data. So a second send of the same fact can be recognised.
4. It carries a **correlation ID**, so you can find every log line about this order together.
5. It has a **schema version** (version of the message shape), so it can change safely later ([Chapter 10](#messaging-schemas)).

In the code, look for the email address. For example, the worker can write to Geeta without asking checkout anything.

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

**The steps in plain English:**

1. Create **one** `ServiceBusClient` per process (running app) and keep it as long as the app runs. It holds the network connection. A new one per request opens a new connection each time, and in the end you run out of ports.
2. Sign in with **Microsoft Entra ID**, not a connection string. A connection string is a password that never expires, stored in your settings.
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

**The steps in plain English:**

1. Do only the work the customer is waiting for: check, save, charge, reserve.
2. Commit the database transaction and **release the connection**. Nothing slow happens inside it.
3. Build the `OrderPlaced` message with a **deterministic `MessageId`** (the same input always gives the same ID: `QC-20417:OrderPlaced`, not a random GUID). Then the broker's duplicate detection can drop an accidental second send.
4. Send it. The client library already retries short network problems for you.
5. Answer the customer.
6. If the send still fails, **do not fail the customer's order**. It is placed and paid. Log it clearly and raise an alert.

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

> **Watch out!** That `catch` block admits a real problem openly. Saving to the database and publishing are two separate writes, and either can fail without the other. Today, a failed publish means the customer gets no confirmation email and the warehouse never hears about the order. [Chapter 3](#messaging-outbox) is all about closing this gap with the **transactional outbox**. For now, you know it is there, and you raise an alert for it.

**Edge cases and exceptions:**

- **The customer closes the tab.** The request's `CancellationToken` (a stop signal) fires. An `OperationCanceledException` is not a `ServiceBusException`. So if you passed that token to the send, you could lose the event with no critical log. That is why the publish above uses `CancellationToken.None` after the order is committed.
- **The send works but the reply is lost.** The client retries, and the broker gets the message twice. The deterministic `MessageId` plus duplicate detection drops the second copy. This is exactly why it is not a random GUID.
- **A release stops the app copy (pod) between commit and send.** There is no error, no log and no event. Only an outbox closes this gap ([Chapter 3](#messaging-outbox)).

### Step 5: the consumer worker

**The steps in plain English:**

1. Use **PeekLock**: the broker locks the message while you work and deletes it only when you say you are done. (The other mode, ReceiveAndDelete, deletes it as soon as you receive it, so a crash loses it. [Chapter 2](#messaging-delivery) explains why you almost never want that.)
2. Turn auto-complete **off**, so you choose every result yourself.
3. Read the body (the content). If it cannot be read now, it never will be. **Dead-letter** it with a reason. Do not retry.
4. Check whether the email for this order was **already sent** (messages can arrive twice; [Chapter 2](#messaging-delivery) explains why). If it was, complete the message and move on.
5. Send the email, record that it was sent, then **complete** the message.
6. If the email provider is down, **abandon** the message: give it back so it is delivered again later. After too many attempts, the broker dead-letters it for you.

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

Every path through that handler ends with a clear decision about the message:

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

> **Watch out!** `AbandonMessageAsync` makes the message available again **almost immediately**, with no waiting time. If the email provider is down for twenty minutes, ten quick abandons use up `MaxDeliveryCount` in seconds. Then perfectly good messages are dead-lettered. That is acceptable for a first version, because you will see them in the DLQ and can replay them. [Chapter 8](#messaging-failures) replaces this with proper backoff (a delayed retry) and a circuit breaker that pauses the processor while the provider is down.

**Edge cases and exceptions:**

- **A crash between sending and recording.** The worker may stop after `SendOrderConfirmationAsync` but before `MarkSentAsync`. Then the message is delivered again and a second email is sent. Only the email provider's own idempotency key can close that last gap ([Chapter 2](#messaging-delivery)).
- **A body of `null`.** For the JSON text `null`, `ToObjectFromJson` returns `null` and does not raise an error. The message would then loop until `MaxDeliveryCount`. That is why the reading step turns a `null` into a `JsonException` and dead-letters it.

> **Mini-challenge:** The email provider rejects one address as invalid for ever (`geeta@exmaple.com`, a typing mistake). The worker treats every provider error as "unavailable" and abandons. What happens to that message, and what should the handler do instead?
>
> <details><summary>Answer</summary>
>
> It is delivered again almost at once, ten times in a few seconds. Then the broker dead-letters it with a general "max delivery count exceeded" reason, after ten useless calls to the provider. A bad address will never work, so it is a permanent failure. Dead-letter it straight away with a reason like `InvalidRecipient`, and let the support team fix the address. Only abandon errors that are really temporary.
>
> </details>

### Step 6: the fan-out moment, from queue to topic

This is what really happened at QuickCart. It happens at many companies.

The first version used a **queue** called `order-placed` with one consumer, the email worker. Two weeks later, the analytics team wanted the same events. Amit was in a hurry. He connected a second worker to **the same queue**.

The next morning, customer support had many tickets: "I never got my confirmation email." Exactly **half** of the emails were missing.

> **Aha!** A queue gives each message to **exactly one** consumer. Two different services reading one queue do not share the events. They **compete** for them. Half the orders went to analytics, which counted them and threw them away. The email worker never saw them.

The fix is a shape you saw earlier: a **topic** with one **subscription per consuming service**. Each subscription gets its own saved copy of every message. Inside one subscription, several copies of the same service still compete. That is exactly what you want when you scale.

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

The producer code hardly changes. `CreateSender("order-placed")` works the same for a queue or a topic. Each consumer names its own subscription: `CreateProcessor("order-placed", "email", ...)` and `CreateProcessor("order-placed", "analytics", ...)`.

> **Boundary check:** a new subscription only receives messages published **after** it is created. When loyalty is added in month three, it gets nothing from months one and two. If a new consumer needs old data, copy it in from the database or a log (backfill). The topic cannot help.

> **Watch out!** A subscription with no rules of its own gets a default rule (`$Default`) that matches **every** message. That is exactly right here, because both subscribers want every order. But later you may add a subscription with a filter and forget to remove `$Default`. Then it receives everything without any warning. This is one of [Chapter 4](#messaging-service-bus)'s crises.

### Step 7: the infrastructure in Bicep

**The steps in plain English:**

1. One Service Bus **namespace** (your own Service Bus space), Standard tier (topics need Standard or higher). Turn **shared-key sign-in off**, so Entra ID is the only way in.
2. One **topic**, `order-placed`, with **duplicate detection** on. The broker then drops a second send with the same `MessageId` within ten minutes.
3. One **subscription per consuming service**, each with a sensible lock time, a maximum delivery count and dead-lettering on expiry.
4. **Least-privilege roles** (only the rights needed): checkout's managed identity can only *send*. The workers' identity can only *receive*.

> **Boundary check:** the template gives both roles on the whole **topic**, and email and analytics share one identity. That is fine for a team of three. But it means the email worker could read analytics' subscription. Service Bus roles can be limited to one entity, including one subscription. So give them separate identities when the teams separate (check the current docs for what scopes are supported).

**Edge cases and exceptions:**

- **You choose duplicate detection when you create it.** You cannot turn `requiresDuplicateDetection` on for a topic or queue that already exists. You would have to create it again. Decide before the first release.

This is what the template creates, and who can use what:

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

The first version, with one consumer, used a queue instead. It is the same idea with one resource changed:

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

"Twelve boxes?" says Amit. "For one email?"

"Which one would have kept our homepage alive on that Wednesday?" you ask.

He reads. "The first one."

"Then start there." Before this goes live, check every box:

- [ ] **Nothing slow inside a database transaction.** Commit first, then publish.
- [ ] **Every remaining synchronous call has a clear timeout** (seconds, not the 100-second default) and a circuit breaker.
- [ ] **One `ServiceBusClient` per process**, registered as a singleton (one shared object). Never one per request.
- [ ] **No connection strings.** Shared-key sign-in turned off on the namespace. Managed identity plus `Data Sender` / `Data Receiver` roles, with as small a scope as you can.
- [ ] **Deterministic `MessageId`** on every message, with duplicate detection turned on for the entity.
- [ ] **`CorrelationId` set** on every message and written to the log by every consumer.
- [ ] **PeekLock with auto-complete off.** Every code path completes, abandons or dead-letters on purpose.
- [ ] **Permanent failures are dead-lettered at once** (broken body, unknown schema version). Only temporary failures are retried.
- [ ] **One subscription per consuming service.** Never two different services on one queue.
- [ ] **Consumers are idempotent**: handling the same message twice has the same effect as once ([Chapter 2](#messaging-delivery)).
- [ ] **Alerts on** a growing active message count, a dead-letter count above zero, and failed publishes from checkout ([Chapter 11](#messaging-operations)).
- [ ] **Clean shutdown:** call `StopProcessingAsync` on shutdown, so releases do not leave work half done.

## Hands-on lab

In Lab A, you make the lunch rush yourself. This time, nobody loses an order.

### Lab A: watch a queue absorb a lunch rush (RabbitMQ, 15 minutes)

You will see load levelling with your own eyes. Start RabbitMQ from the [lab kit](#messaging-story):

```bash
docker run -d --name rabbit -p 5672:5672 -p 15672:15672 rabbitmq:4-management
```

Create a console app (`dotnet new console`, `dotnet add package RabbitMQ.Client`). It needs a producer that sends **100 messages a second** and a consumer that can only handle **20 a second**:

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

**What to do and what to watch** (in the management screen at `http://localhost:15672`, on the *Queues* tab):

1. Start the consumer, then the producer. Watch the **Ready** (waiting) messages go up. The slow consumer never slows the producer down. That is decoupling in rate.
2. Stop the consumer completely for 30 seconds. The producer continues with no problem. That is decoupling in time.
3. Start **two** consumers. Watch the queue empty twice as fast. That is competing consumers.
4. Stop a consumer **while** it is working (Ctrl+C in the middle). Watch the **Unacked** (not yet confirmed) count fall and the **Ready** count rise: the messages in progress came back. That is at-least-once delivery, and it is the whole story of [Chapter 2](#messaging-delivery).

### Lab B: the same thing on real Service Bus (20 minutes)

Use the dev namespace from the [lab kit](#messaging-story). Create the `order-placed` topic and two subscriptions (or deploy the Bicep above). Run the email worker from Step 5 with `MaxConcurrentCalls = 1` and a `Task.Delay(500)` in the handler. Then send 200 messages from a small console app.

In the Azure portal, open the namespace, then **Topics → order-placed → Subscriptions**. Watch:

- **Active message count** on `email` going up while the worker is slow, then going down. That is the shock absorber.
- The `analytics` subscription also getting **all 200** messages, even with no worker running. They simply wait. That is fan-out plus decoupling in time.
- **Service Bus Explorer** in the portal lets you *peek* at messages (look without locking them). Find the `CorrelationId` and `MessageId` you set.

> **Mini-challenge:** Send the same message twice with the same `MessageId` within ten minutes. How many arrive in the subscription? Now send it twice with `MessageId = Guid.NewGuid().ToString()`. Explain the difference to a colleague in one sentence.

## Production war stories

All three teams had a good reason for what they did. That's why these stories are worth ten minutes.

> **Production war story:** *The queue that became a storage place.* A team could not decide what to do with "maybe later" messages, so they left them in a queue. In eighteen months it grew to **40 million** messages. On RabbitMQ, that meant memory pressure, and writing to disk. Finally the memory alarm **blocked every publisher in the cluster**. This included services with no link to that queue. **Lesson:** a queue holds *work in progress*. It is not storage. If you need to keep messages, use a log ([Chapter 5](#messaging-kafka)) or a database. Put a length limit on every queue, so a failure stays small and is easy to see.

> **Production war story:** *The broker for thirty messages a minute.* A small internal admin process had one producer and one consumer. Both were in the same service and database. It got its own broker "for scalability". The team spent more time on broker upgrades, passwords and DLQ alerts than on the feature itself. In one afternoon they replaced it with a table and a `READPAST` query. **Lesson:** always ask question zero. A broker you do not need is only extra work and cost.

> **Production war story:** *Twenty-seven calls for one tap.* A mobile app retried three times. The API gateway retried three times. The order service retried its payment provider three times. A two-minute slowdown at the provider became **27×** the traffic, and the provider limited the whole company's requests for forty minutes. **Lesson:** retry in one layer only, with exponential backoff (each wait much longer) and a budget. Even better, put work that can wait onto a queue, where "retry" just means "the message waits a bit longer".

## Interview corner

Cover the answer, say your own one aloud, then compare.

**Q: What's the difference between a queue and a topic?**
A queue is point-to-point: each message goes to exactly one of the competing consumers. That makes it right for jobs. A topic is publish/subscribe: each subscription gets its own copy. That makes it right for telling several services. Also say that "topic" means different things in Service Bus (copies to subscriptions), Kafka (a partitioned log with consumer groups) and RabbitMQ (an exchange type). The full answer is in the [foundational bank](#messaging-interview-foundational).

**Q: When would you *not* use a message broker?**
Do not use one:

- when you need the answer right now (use a synchronous call);
- when volume is low, with one consumer, and the work is in the same database (use a table with `READPAST` or `SKIP LOCKED`);
- for scheduled batch work;
- when both sides live in one process;
- when nobody will own the broker.

"We might need to scale later" is not a reason.

**Q: What happens when a consumer is slower than the producer?**
Waiting work (the backlog) grows. What happens next depends on the broker:

- Kafka's lag grows, and unread data can **expire** when retention ends.
- RabbitMQ's memory alarm can **block every publisher** in the cluster.
- Service Bus **rejects sends** when the entity reaches its size limit.

To fix it, add consumers (on Kafka, only up to the number of partitions), make the handler faster, or apply backpressure (slow the senders). See the [production bank](#messaging-interview-production).

**Q: Why can one slow downstream service take down a whole site?**
Waiting keeps shared resources busy: connections, threads and memory. By Little's Law, requests in flight = arrival rate × latency (time per request). So if latency jumps 75×, you need 75× the resources. When a shared pool runs out, requests that have nothing to do with the problem fail too. Timeouts limit the damage. Moving work that is not urgent onto messages removes it.

**Q: Command or event? `SendConfirmationEmail` vs `OrderPlaced`.**
`SendConfirmationEmail` is a command (an order, with one owner, and it can fail). It belongs on a queue. `OrderPlaced` is an event (past tense, already true, maybe many listeners). It belongs on a topic or log. If checkout publishes events and not commands, new consumers can join with no change to checkout.

## Check your understanding

1. The only change to checkout is moving the email call outside the database transaction. It still waits for the email. Does that fix the outage?

<details><summary>Answer</summary>

Partly. Connections are freed quickly, so the homepage keeps working. But checkout requests still wait 30 seconds and still block threads (sync over async). So checkout itself is slow and can use up the thread pool. The email must leave the request, not only the transaction.

</details>

2. Normal traffic is 2 requests a second, 0.5 seconds each. A dependency slows every request to 20 seconds. How many connections are now in use, and does a pool of 50 survive?

<details><summary>Answer</summary>

2 × 20 = 40 on average. It survives, but only just. If retries triple the arrivals, you need 120.

</details>

3. Which shape: "rebuild the search index from every product change in the last month"?

<details><summary>Answer</summary>

An event stream (log). Only a log keeps processed messages so a reader can start from a month ago.

</details>

4. Two services read one Service Bus queue. What does each one see?

<details><summary>Answer</summary>

About half the messages each, because a queue gives every message to exactly one consumer. Use a topic with one subscription per service.

</details>

5. Your queue grows by 10% every hour, all day, every day. Is load levelling working?

<details><summary>Answer</summary>

No. Load levelling smooths short rushes when consumers keep up on average. Steady growth means the consumers are too slow. Add more, make them faster, or drop some work, before a size limit or TTL decides for you.

</details>

6. A team of two, one producer, one consumer, 500 jobs a day, all in one Azure SQL database. Broker or table?

<details><summary>Answer</summary>

A table with `READPAST` (or `SKIP LOCKED` on PostgreSQL). It is in the same transaction as the data and adds no new systems. Move to a broker when you need fan-out, you have big rushes, or the parts must fail separately.

</details>

## Key takeaways

1. **A slow dependency is worse than a dead one.** It keeps shared resources busy. Little's Law tells you exactly how many.
2. **Every dependency you wait for lowers your availability.** Turn anything the customer is not waiting for into a message.
3. **A broker accepts, holds and delivers.** The big difference is what happens after a read: queues delete, logs keep.
4. **Three shapes:** queue (one worker per message), topic (a copy per subscriber), stream (a log anyone can read again).
5. **Commands go to queues. Events go to topics or logs. Questions stay synchronous.**
6. **A queue turns an outage into a delay.** But it has a size limit, and each broker fails in a different way when it is full.
7. **Question zero: do you need a broker at all?** A table with `READPAST` or `SKIP LOCKED` is a proper queue at low volume.
8. **Never put two different services on one queue.** Use a topic with one subscription per service.
9. **Publishing just after a database save is a dual write.** It is a known gap here. [Chapter 3](#messaging-outbox) closes it.

Next: QuickCart's queue works very well for a year. Then a short network failure loses 1,100 orders and charges Geeta twice. Go to [Chapter 2: Delivery, ordering and idempotency](#messaging-delivery).

## Next steps

- [Chapter 2 · Delivery, ordering and idempotency](#messaging-delivery)
- [Chapter 3 · The dual-write trap and the outbox](#messaging-outbox)
- [Chapter 7 · Choosing a broker](#messaging-choosing)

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
