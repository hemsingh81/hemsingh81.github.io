---
title: Ch 7 · Service Bus and queues
track: Why This Service?
date: 2026-12-25
summary: When one order starts six jobs, who waits for whom? Queues and topics in Azure Service Bus, the settings that decide, sessions, dead letters and sale traffic, and why not a direct call, Storage queues, Kafka or RabbitMQ.
---

A customer taps "Pay". Now six things must happen, and some of them are slow. This page shows why a queue helps, which settings matter, and what you lose. You'll also learn when a simple call is the better answer.

## Learning objectives

After reading this page, you'll be able to:

- Say in one minute why you'd use a queue, and when you wouldn't
- Choose between a queue, a topic, sessions and a priority queue
- Set lock, delivery count and prefetch, and give a reason for each
- Defend Service Bus against Storage queues, Event Grid, Kafka and RabbitMQ
- Handle a crash, a duplicate, a growing queue and a broker that's down
- Design order processing for 1,000 and for 100,000 orders a minute

## In short

**The choice:** for business work that must not get lost, use **Azure Service Bus**. A queue gives one job to one worker. A topic gives a copy to each interested service.

**Not when:** the caller needs the answer now, or when you have a stream of millions of measurements. Then use a direct call, or Event Hubs.

Three rules carry most of the page. A message can come **twice**, so make the work safe to repeat. Order is only kept inside a **session**. And a queue doesn't make slow work faster. It only gives you time.

## The story

Friday, 19:05, the festival sale at Mango Basket. The order page shows a spinner. Then it shows an error.

Suresh, who is on call, reads the log. "The order was saved. The payment worked. But the invoice service needed 31 seconds, so the page gave up."

"So the customer has paid and sees an error?" asks Rohan.

"Yes. And now they tap again," says Suresh.

Kavita draws six boxes in a row: payment, stock, picking, delivery slot, invoice, message. "We call them one after the other. If one is slow, all are slow. If one is down, the order is down."

"Then let's call them at the same time," says Rohan.

"Better. But if the invoice service is down for ten minutes, who calls it again? Our web server? It restarts at each release."

Rohan thinks. "We need a place where the work can wait."

"Good. And which of the six must the customer really wait for?"

Rohan looks at the boxes. "The payment. Perhaps the stock. For the invoice, nobody waits."

"So we put the rest into a queue," says Kavita.

"But why not a simple table in our database? Or Kafka? Everybody talks about Kafka."

Kavita smiles. "Good. Why not?"

## What it is

**Azure Service Bus** is a **message broker**: a service that takes a message from one program and keeps it until another program has done the work. The sender doesn't need to know who works, or when.

Think of the order rail in a restaurant kitchen. The waiter hangs up a ticket and goes back to the guests. A cook takes the ticket, holds it while cooking, and throws it away when the plate is ready. If the cook gets ill, the ticket goes back on the rail.

The comparison stops at one point. In a kitchen, two cooks see each other. Two programs don't. So the same ticket can be cooked twice, and you must plan for it.

This picture shows the two shapes. A **queue** has one line of work. A **topic** has several **subscriptions**, and each gets its own copy.

```mermaid
flowchart TB
  O["Order service"] -->|"OrderPlaced"| T["Topic: orders"]
  T --> S1["Subscription: stock"]
  T --> S2["Subscription: invoice"]
  T --> S3["Subscription: message"]
  S1 --> W1["Stock workers"]
  S2 --> W2["Invoice workers"]
  S3 --> W3["Message workers"]
  O -->|"command"| Q["Queue: refunds"]
  Q --> W4["Refund workers<br/>each message to one of them"]
```

If the invoice workers are down, only their line grows. Stock and messages go on.

## Words you need

| Word | Simple meaning |
|---|---|
| Message | A small text with a job or a fact, plus properties such as an ID |
| Producer and consumer | The program that sends, and the program that works |
| Command and event | "Do this" for one receiver, and "this happened" for anybody |
| Competing consumers | Several workers on one queue. Each message goes to one of them |
| Peek-lock | Take a message, lock it, work, then say "done". The normal mode |
| Receive-and-delete | The message is deleted when it's handed over. Fast, but a crash loses it |
| Settlement | How a worker ends a message: complete, abandon, defer or dead-letter |
| Delivery count | How often a message has been handed out |
| Dead-letter queue (DLQ) | A side queue for messages that couldn't be processed |
| Poison message | A message that fails each time, for example with broken data |
| Session | All messages with the same session ID. One worker at a time gets them, in order |
| Idempotent | Doing it twice has the same result as doing it once |
| Outbox | A table for messages, written in the same transaction as the business data |
| Backlog | The messages that are waiting |

## The parts and settings

Limits are as of December 2026. They change, so check them before you decide.

| Setting | What it does | What I'd choose for Mango Basket and why |
|---|---|---|
| Tier | Basic has only queues. Standard has topics, sessions and duplicate detection, on shared machines. Premium has its own machines | Premium for orders: steady speed, private endpoint, copy in a second region. Standard for test |
| Messaging units | Premium size: 1, 2, 4, 8 or 16 | 1 on normal days, more before the sale, after a load test |
| Lock duration | How long a worker owns a message. Default 1 minute, maximum 5, can be renewed | 1 minute, with automatic renewal up to 5 |
| Max delivery count | After so many failed deliveries, the message goes to the DLQ. Default 10 | 10 for normal work, 5 for the invoice |
| Time to live | How long a message is still useful | 7 days for orders, 1 hour for "your rider is near" |
| Dead-letter on expiry | Expired messages go to the DLQ, not to nowhere. Off at first | On for all business messages |
| Duplicate detection | Drops a second message with the same `MessageId`. Window from 20 seconds to 7 days, default 10 minutes | On, 1 hour. It only catches double sending |
| Sessions | Order for each key | On only where order matters: changes of one order |
| Prefetch | Loads messages before the worker asks. Default 0 | 0 for slow work, about 100 for work of some milliseconds |
| Concurrent calls | Messages at the same time in one instance. In Functions 16 as default | As many as the database can take, from a load test |
| Filter on a subscription | Chooses which messages get a copy | Correlation filters, because they match on equality and are cheaper than SQL filters |
| Auto-forwarding | Moves messages from one queue or subscription to another queue or topic. Up to 4 hops | To collect messages of many topics in one queue. Each hop is billed as an operation |

Three of these need a closer look.

**Lock.** The lock isn't a guarantee. A lost connection or an update of Service Bus can end it early. Then another worker gets the message while the first one still works. So the database must refuse the second result.

**Prefetch.** A prefetched message is locked already while it waits in memory. Suppose one worker needs 10 seconds for a message and has loaded 20. After a minute, all locks of the waiting ones are over. They come again, and their delivery count grows. After some rounds, healthy messages are in the DLQ.

**Deferral.** A worker can put a message aside with "defer". Later it can be read only with its sequence number, so save that number. Use it when step 3 arrives before step 2.

## The screens you should know

These are the pages where you create a queue, set the lock and look into the dead letters.
<!-- shots:start -->

**Service Bus.** Create namespace form of Service Bus.

<img src="shots/servicebus-create-namespace.webp" width="1153" height="740" loading="lazy" alt="Service Bus: Create namespace form of Service Bus.">

- **Pricing tier**: topics need Standard, private network needs Premium.
- **Namespace name**: the address clients connect to.
- **Location**: a region with zones gives zone redundancy.

<p class="shot-by">Screen: Microsoft, <a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a>, <a href="https://github.com/MicrosoftDocs/azure-docs/blob/2b343c0d3a7f0d91e6e4794313f8c995ea1a18b2/articles/service-bus-messaging/includes/media/service-bus-create-namespace-portal/create-namespace.png">source</a>, 2026, made smaller. The portal changes over time.</p>

**Service Bus.** Create queue panel with delivery and lock settings.

<img src="shots/servicebus-create-queue.webp" width="1115" height="1040" loading="lazy" alt="Service Bus: Create queue panel with delivery and lock settings.">

- **Max delivery count**: after this many tries the message is dead-lettered.
- **Lock duration**: time one receiver has to finish a message.
- **Enable sessions**: keeps order for messages with the same session id.
- **Message time to live**: old messages expire after this time.

<p class="shot-by">Screen: Microsoft, <a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a>, <a href="https://github.com/MicrosoftDocs/azure-docs/blob/2b343c0d3a7f0d91e6e4794313f8c995ea1a18b2/articles/service-bus-messaging/includes/media/service-bus-create-queue-portal/create-queue.png">source</a>, 2026, made smaller. The portal changes over time.</p>

**Service Bus.** Create queue panel with duplicate detection turned on.

<img src="shots/servicebus-duplicate-detection.webp" width="435" height="893" loading="lazy" alt="Service Bus: Create queue panel with duplicate detection turned on.">

- **Enable duplicate detection**: drops a second message with the same id.
- **Duplicate detection window**: how long message ids are remembered.
- **Enable partitioning**: spreads the queue to raise throughput.

<p class="shot-by">Screen: Microsoft, <a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a>, <a href="https://github.com/MicrosoftDocs/azure-docs/blob/2b343c0d3a7f0d91e6e4794313f8c995ea1a18b2/articles/service-bus-messaging/media/enable-duplicate-detection/create-queue.png">source</a>, 2021, made smaller. The portal changes over time.</p>

**Service Bus.** Overview of a topic subscription with settings, counts and filters.

<img src="shots/servicebus-subscription-filter.webp" width="1217" height="752" loading="lazy" alt="Service Bus: Overview of a topic subscription with settings, counts and filters.">

- **Add filter**: subscription receives only the messages that match.
- **Dead-letter**: count of messages that could not be processed.
- **Message lock duration**: time to finish before another receiver gets it.

<p class="shot-by">Screen: Microsoft, <a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a>, <a href="https://github.com/MicrosoftDocs/azure-docs/blob/2b343c0d3a7f0d91e6e4794313f8c995ea1a18b2/articles/service-bus-messaging/media/service-bus-filter-examples/filters-section.png">source</a>, 2024, made smaller. The portal changes over time.</p>

**Service Bus.** Service Bus Explorer peeking messages in a queue.

<img src="shots/servicebus-explorer-peek.webp" width="1400" height="926" loading="lazy" alt="Service Bus: Service Bus Explorer peeking messages in a queue.">

- **Peek Mode**: reads messages without removing or locking them.
- **Dead-letter (0)**: tab where failed messages are inspected.
- **Delivery Count**: how many times a message was received.
- **Re-send selected messages**: send chosen messages again after a fix.

<p class="shot-by">Screen: Microsoft, <a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a>, <a href="https://github.com/MicrosoftDocs/azure-docs/blob/2b343c0d3a7f0d91e6e4794313f8c995ea1a18b2/articles/service-bus-messaging/media/service-bus-explorer/peek-message-from-queue.png">source</a>, 2026, made smaller. The portal changes over time.</p>

**Amazon SQS.** This form makes a queue that holds messages until a worker takes them.

<img src="shots/aws-sqs-create.svg" width="760" height="956" loading="lazy" alt="Amazon SQS: This form makes a queue that holds messages until a worker takes them.">

- **Visibility timeout**: hides a message while one worker handles it.
- **Dead-letter queue**: keeps failed messages for later checking.
- **Maximum receives**: tries allowed before a message moves away.
- **Receive message wait time**: long polling means fewer empty calls.

<p class="shot-by">Drawn for this page with the field names of the <a href="https://docs.aws.amazon.com/AWSSimpleQueueService/latest/SQSDeveloperGuide/creating-sqs-standard-queues.html">AWS documentation</a>. It is not a screenshot, and the real page looks a little different.</p>

**Amazon SNS.** These forms make a topic that sends one message to many subscribers.

<img src="shots/aws-sns-topic-subscription.svg" width="760" height="942" loading="lazy" alt="Amazon SNS: These forms make a topic that sends one message to many subscribers.">

- **Protocol**: where each copy goes, such as SQS or Lambda.
- **Subscription filter policy**: a subscriber gets only the messages it needs.
- **Redrive policy (dead-letter queue)**: keeps messages that could not be delivered.
- **Type**: FIFO keeps order and cannot change later.

<p class="shot-by">Drawn for this page with the field names of the <a href="https://docs.aws.amazon.com/sns/latest/dg/sns-create-topic.html">AWS documentation</a>. It is not a screenshot, and the real page looks a little different.</p>

<!-- shots:end -->

## From order to six jobs, step by step

The most frequent design question is: "An order is created. Payment, stock and notifications must work on their own. How?" Start with the question of Kavita: who must wait?

- **The customer waits** for the check of the cart and for "we have your order".
- **Everything else** starts from one event, `OrderPlaced`, on a topic.
- **Each service** has its own subscription. So it has its own speed, its own retries and its own DLQ.

Independent doesn't mean "without any order". Mango Basket doesn't want to pack rice that nobody pays for. So picking doesn't listen to `OrderPlaced`. It listens to `PaymentReceived`. One event starts the next step.

What happens inside the consumer decides about safety. This is the sequence with a crash in the worst moment:

```mermaid
sequenceDiagram
  participant B as Service Bus
  participant W1 as Worker 1
  participant DB as SQL Server
  participant W2 as Worker 2
  B->>W1: message A, locked for 1 minute
  W1->>DB: save result and message ID, commit
  Note over W1: crash before complete
  Note over B: lock ends, delivery count goes up
  B->>W2: message A again
  W2->>DB: message ID is known already
  W2->>B: complete, nothing done twice
```

The code for this is short. The important part is what isn't there: no `complete` before the commit.

```csharp
var processor = client.CreateProcessor("orders", "stock", new ServiceBusProcessorOptions
{
    AutoCompleteMessages = false,
    MaxConcurrentCalls = 10,
    MaxAutoLockRenewalDuration = TimeSpan.FromMinutes(5)
});

processor.ProcessMessageAsync += async args =>
{
    OrderPlaced order;
    try { order = args.Message.Body.ToObjectFromJson<OrderPlaced>()!; }
    catch (JsonException ex)      // will never work, so don't try 10 times
    {
        await args.DeadLetterMessageAsync(args.Message, "BadJson", ex.Message);
        return;
    }
    // one database transaction: save message ID (unique) and reserve the stock
    await stock.ReserveOnceAsync(args.Message.MessageId, order, args.CancellationToken);
    await args.CompleteMessageAsync(args.Message);
};
processor.ProcessErrorAsync += args => { log.LogError(args.Exception, "Bus"); return Task.CompletedTask; };
await processor.StartProcessingAsync();
```

If `ReserveOnceAsync` throws an error, the processor gives the message back, and it comes again.

**On the sending side** there is a second gap. The order is saved in SQL Server, and then the send fails, because Service Bus is down or the process dies. A retry in memory helps only while the process lives. So save the event in an **outbox** table, in the same transaction as the order. A relay sends it when Service Bus answers again. The customer notices nothing.

The SQL for both sides is in [situations 5 and 9 of the dashboard chapter](#why-scenarios). More depth is in [the outbox chapter](#messaging-outbox).

> **Mini-challenge:** the invoice must never be created before the payment, but today both services listen to `OrderPlaced`. What do you change?

<details><summary>Answer</summary>

The invoice service gets a subscription for `PaymentReceived`, and no longer for `OrderPlaced`. The payment service sends this event through its own outbox. Don't solve it with a waiting time such as "invoice starts after 30 seconds". On sale day, the payment can need longer.

</details>

## Patterns you'll be asked about

These patterns come up in nearly each interview. Learn the problem of each one, not only the name.

| Pattern | Problem | With Service Bus |
|---|---|---|
| Competing consumers | One worker is too slow | Several workers read one queue |
| Publish and subscribe | Many services need the same fact | Topic with one subscription for each service |
| Outbox | Data is saved, message is lost | Table and relay |
| Idempotent consumer | The message comes twice | Unique key on the message ID, in the same transaction |
| Ordered line for each key | Changes of one order must stay in order | Session ID = order number |
| Priority queue | Express orders wait behind normal ones | Service Bus has no priority inside a queue. Use two queues, and give the express queue its own workers |
| Scheduled delivery | "Cancel if not paid in 15 minutes" | Send now with a later enqueue time. You can cancel it by its sequence number |
| Claim check | The invoice PDF is larger than the message may be | File in Blob Storage, only its address in the message |
| Request and reply | You need an answer, but not on an open connection | `ReplyTo` and `ReplyToSessionId`, answer with `CorrelationId` |
| Dead letter and replay | Something failed for good | DLQ, alert, repair, slow replay |

Be careful with request and reply. If a user looks at a spinner until the answer comes, a direct call is simpler and faster.

## A sale: from 1,000 to 100,000 a minute

"How does Service Bus help with a traffic peak?" The short answer: the sender and the worker no longer need the same speed. This is called **load levelling**. Now show it with numbers.

Suppose 100,000 messages arrive each minute, for 10 minutes. Your workers can do 30,000 a minute.

- Growth: 100,000 − 30,000 = 70,000 a minute
- After 10 minutes: 700,000 messages wait
- After the peak, 1,000 a minute still arrive. So you empty 29,000 a minute
- Time to empty: 700,000 ÷ 29,000 ≈ 24 minutes

Is that good? For the invoice, yes. For "your payment worked", no. So the last messages of the peak decide: they wait about 23 minutes. If the business says "5 minutes", you need more speed or a separate queue for the urgent part.

And the broker itself has limits. 100,000 a minute are about 1,700 a second. Standard gives a namespace 1,000 credits a second. A small message costs one for sending, one for receiving and one for completing. So Standard ends near 330 small messages a second in a queue. A topic with three subscriptions needs 7 or 8 credits for each message, so it ends near 130.

For this sale, you need Premium, and a load test to find the number of messaging units.

### What happens when you go from 5 to 50 workers?

If the workers are the slow part, the queue empties up to ten times faster. Often they aren't. Then these things happen:

- **The database gets full.** 50 instances with 16 calls each are 800 parallel transactions.
- **Partners say no.** The payment gateway answers 429, too many requests.
- **Order gets worse.** Without sessions, more workers mean more overtaking.
- **Sessions limit you.** With 20 active sessions, only 20 workers have something to do.
- **Messages come back.** Work gets slower, locks end, delivery counts grow, and good messages land in the DLQ.

So scale in steps, 5, 10, 20. After each step ask: did the finished messages per second grow? If not, stop and look at the next slow part.

### The queue has 500,000 messages

First check that new ones aren't still coming faster than you work. Then calculate. 5 instances with 16 calls are 80 at the same time. If one takes 0.4 seconds, that's 200 a second. So 500,000 need 2,500 seconds, about 42 minutes.

To get faster, go in this order: make one message cheaper (batch the database writes, remove calls to others). Then add parallel work up to the limit of the database. Then ask if all messages are still useful. An offer that ended yesterday doesn't need to be sent.

### The full design for 100,000 orders a minute

This picture puts all parts together. Each number is a place where an interviewer can ask "and if this fails?"

```mermaid
flowchart TB
  U["Customers"] --> G["Front Door and API Management<br/>limits for each user"]
  G --> A["Order API<br/>stateless, scales out"]
  A -->|"one transaction"| D["SQL: order and outbox"]
  D --> R["Relay, sends batches"]
  R --> T["Premium topic: orders"]
  T --> E["Express subscription<br/>own workers"]
  T --> N["Normal subscriptions<br/>stock, picking, invoice"]
  E --> W["Workers with a maximum"]
  N --> W
  W --> I["Own database for each service<br/>unique message ID"]
  T -.-> L["Dead letters<br/>alert and replay"]
```

For 1,000 orders a minute (17 a second), you don't need the express line, and one database may be enough. Say that. The first limit at 100,000 is usually the order database, not Service Bus. So keep the first transaction tiny: one order, its lines, one outbox row. More steps are in [the design chapter](#why-architecture).

> **Mini-challenge:** the sale starts at 19:00 sharp. Autoscale needs some minutes to add workers. What do you do?

<details><summary>Answer</summary>

You know the time, so scale before. Raise the messaging units and the minimum number of workers at 18:30, and warm up the connections. Autoscale is for surprises. The queue covers the rest. And set the maximum number of workers first, so that the database survives the first minute.

</details>

## When saving the progress is the bottleneck

A workflow engine saves its progress again and again for each case, so that it can continue after a crash. Each save is a write to its store. So the limit of the engine is often the number of **writes**, not the number of orders.

Do the sum. A parcel company handles 6,000 parcels a minute, with 10 steps each (numbers for illustration). That's 60,000 state changes a minute, or 1,000 a second. One state change can be several writes: a history row, a message, a timer. With three writes each, the store gets 3,000 a second. If it can take only 2,000, parcels pile up, however many workers you add.

Measure before you buy. Count the writes for one order from start to end. Look for one **hot partition** (one part of the store that gets most of the work), for example one very busy warehouse.

Then choose, in this order:

1. **Save less often.** Steps with no effect outside, such as a calculation, can run again after a crash. They need no save of their own. Payments and messages to others do.
2. **Spread the load** with a better partition key.
3. **Add capacity** to the store, with spare room above the peak.
4. **Split** the orders over several engine instances, if one store can't grow enough.

Load test at the peak rate and watch the store: throttled requests, write delay and waiting orders. The number of waiting orders must stop growing.

## Do the sum before you tune a slow job

A job takes hours, and somebody wants more workers or a new product. First calculate the rate that the job really reaches. Then you know what kind of problem you have.

Rate is the number of items divided by the seconds. For illustration, a night job handles 1,800,000 messages in 9 hours. That is 1,800,000 ÷ 32,400, about 56 a second.

Now compare this with two other numbers.

- **What you need.** To finish in 2 hours, you need 1,800,000 ÷ 7,200 = 250 a second.
- **What one worker can do.** If one message takes 200 ms and a worker does them one by one, it does 5 a second.

So about 11 such workers reach 56 a second, and 250 a second needs 50 at once. That is only possible if the slowest part allows it. Ask which part that is: the database, a partner's rate limit, a lock or the queue service itself.

Then choose.

1. **Tune it,** if each item wastes time, for example one database call for each row.
2. **Split it,** if the items don't depend on each other. More workers or partitions can then share them.
3. **Move it,** if the work is really one large set of data. A batch job or a set-based query may fit better than one message for each row.

Some part often can't run side by side, such as a final total. It limits the gain, however many workers you add. Measure again after each step. A common mistake is to change the messaging product when the time is spent in the database.

## Why this one, and not that one

Here are all rivals in one view. After the table, each one gets its own answer.

| Rival | Best at | Order | Repeats and errors | Main limit | You pay for | Work for the team |
|---|---|---|---|---|---|---|
| **Service Bus** | Business work and commands | With sessions | Retries, DLQ, duplicate detection | 256 KB on Standard, up to 100 MB on Premium | Operations, or messaging units by the hour | Little |
| Direct call (HTTP, gRPC) | An answer now | The caller decides | You build retries | Both must be up | Compute only | Little |
| Table in SQL | A few jobs next to the data | You build it | You build it | Load on the database | Nothing extra | Your own code |
| Storage queue | Very simple, very long lines | No guarantee | Delivery count, but no DLQ | 64 KB for a message | Storage and operations | Little |
| Event Grid | "Something happened", sent to many | No | Retries up to 24 hours, optional dead letters to Blob | 1 MB for an event | Events | Very little |
| Event Hubs or Kafka | Streams, replay, many readers | In one partition | The reader keeps its place, you build a DLQ | Partitions limit parallel readers | Capacity by the hour | Event Hubs little, own Kafka a lot |
| RabbitMQ | Flexible routing, any cloud, own servers | In one queue, one consumer | Delivery limit, dead-letter exchange | Your servers | Servers and people | A lot |

### Service Bus or a direct call?

**Choose the direct call when the caller can't go on without the answer.** "Is this card valid?" and "What does this cost?" are questions. A queue makes them slower and harder.

Choose the queue when the work can finish later. These facts decide:

- **Availability multiplies.** Six services in a row, each up 99.9% of the time, give 0.999 × 0.999 × ... six times, about 99.4%. With a queue, a service that's down only gets a longer line.
- **Time adds up.** Six calls with 200 ms each are 1.2 seconds. Sending one message needs some milliseconds.

You pay with waiting: the invoice isn't there at once. The screen must say "is being created". And a queue is one more thing to watch.

**I'd change my mind when** the user needs the result on the same screen, or when there are only two services and both live in one application. Then a normal method call wins.

### Service Bus or a table in SQL Server?

**Choose the table when the jobs are few and the data is in the same database.** The job and the data are saved in one transaction, so you don't need an outbox. You already know how to back it up.

Service Bus wins when several services listen, or when the peak would hurt the database. A table means that each worker asks "anything new?" again and again, on the most expensive part of your system. Locks, retries, dead letters and alerts are your own code.

**I'd change my mind when** the application is one program with one database and some thousand jobs a day. Then Service Bus is an extra part without a reason.

### Service Bus or Storage queues?

**Choose Service Bus when a lost or doubled message costs money.** Storage queues are simpler, and that's their strength. The facts that decide:

- **Size:** 64 KB for one message in a Storage queue. Service Bus takes 256 KB on Standard and up to 100 MB on Premium.
- **Features:** Storage queues have no topics, no sessions, no duplicate detection and no automatic DLQ.
- **Length:** a Storage queue can grow to the size of the storage account. Microsoft suggests it when you need more than 80 GB of waiting messages.

In a Storage queue, a worker can keep a message hidden from others for up to 7 days. Service Bus locks for 5 minutes at most, and then you renew.

**I'd change my mind when** I have millions of simple, equal jobs, for example "make a small version of this photo". A repeat is harmless there, and nobody asks for the order.

### Service Bus or Event Grid?

**Choose Service Bus for work, Event Grid for news.** Event Grid pushes an event to your address, for example "a file has arrived". If your service is slow, Event Grid still sends. With Service Bus, the worker takes the next message when it's ready.

- Event Grid tries for up to 24 hours. After that, the event is dropped if you haven't set up dead-lettering. Service Bus keeps the message until its time to live ends.
- Event Grid has no order, no sessions and no transactions.

They're good together: Event Grid sees the new file and puts an event into a Service Bus queue. [The next chapter](#why-events) shows it.

**I'd change my mind when** the event comes from Azure itself (Blob Storage, for example), the reaction is small, and a repeat doesn't hurt.

### Service Bus or Kafka and Event Hubs?

**Choose Service Bus for jobs and Kafka for a history.** A queue deletes a message when the work is done. A log such as Kafka keeps it, and each reader remembers its own place. Three facts decide:

- **Replay.** With a log, a new service can read last week again. Service Bus can't do that.
- **One bad message.** In a queue it goes to the DLQ, and the others go on. In a partition, the reader must decide: stop, or skip and save it somewhere.
- **Parallel work.** In a normal consumer group, one partition has one reader. Eight partitions give eight parallel readers. In a queue, you simply add workers.

Kafka is learning the other style. "Queues for Kafka", also called share groups, is ready for production since version 4.2. It's young, so check your clients and tools first.

**I'd change my mind when** several teams need the same events again and again, or when the company already runs Kafka well. Running Kafka only for six order jobs is a lot of work for two platform engineers. More in [Kafka in depth](#messaging-kafka).

### Service Bus or RabbitMQ?

**On Azure, with a small team, choose Service Bus.** RabbitMQ is a very good open-source broker, with flexible routing and real priorities. But somebody must run it.

- A safe RabbitMQ queue is a **quorum queue**, with copies on several servers. The documentation starts with three. Patches, disks and upgrades are yours.
- Quorum queues have a delivery limit too: 20 as default since version 4.0.

**I'd change my mind when** the software must also run in a store without internet, or on another cloud. Then the same broker everywhere is worth the work. See [RabbitMQ](#messaging-rabbitmq).

### SignalR, Web PubSub or asking again and again?

A queue carries work between your services. It doesn't reach the customer's phone. For "your rider is near", the screen needs its own channel.

**The choice:** for the order status page, ask again every few seconds. For live rider positions and the support chat, push with Azure SignalR Service, because the team writes .NET.

There are three ways:

- **Polling:** the screen asks "anything new?" on a timer. It's plain HTTP, and every answer can be cached or logged as usual.
- **Azure SignalR Service:** a managed home for the open connections of ASP.NET Core SignalR. The SignalR client reconnects if you switch that on, and uses another transport when **WebSockets** (a two-way open line) don't work.
- **Azure Web PubSub:** a managed service for plain WebSockets, where clients subscribe to groups or topics. It fits any language and your own message format.

**The facts that decide:**

- **How late may the news be?** If 10 seconds is fine, polling is enough.
- **How many ask for nothing?** As an illustration, 30,000 open screens that ask every 5 seconds make 6,000 requests a second. Most answers say "no change".
- **What does the code use today?** With SignalR hubs, stay with SignalR Service. For plain WebSockets or a mixed set of languages, take Web PubSub.
- **May a message be lost?** A push to a closed phone is gone. So the screen reads the current state from the API after each reconnect.

The path of one update is: service, queue, worker, real-time service, screen. The database stays the truth, and the push only says that something changed.

**What you pay:** one more service, groups and permissions to manage, and code for reconnecting. When the app is closed, neither service helps. Then you need a phone notification or an SMS.

**I'd change my mind when** the status must change within a second for many people at once. Then push replaces polling for the status page too. And for a one-way stream to a browser from one API, **server-sent events** (the server keeps one response open and writes to it) may be all I need.

More in [real-time on Azure](#sd-networking/h-real-time-on-azure-web-pubsub-vs-signalr-service).

## The same job on AWS

On AWS you need two services, because the queue and the fan-out are separate.

| Azure Service Bus | AWS twin | The same | What's different |
|---|---|---|---|
| Queue | Amazon SQS, standard | At least once, workers pull | Nearly no limit for messages a second. No order |
| Queue with sessions | SQS FIFO with `MessageGroupId` | Order for each key | SQS removes duplicates in a fixed window of 5 minutes |
| Topic and subscriptions | Amazon SNS, with one SQS queue for each service | Everybody gets a copy, filters are possible | Two services. SNS sends, SQS keeps |
| Lock duration, 5 minutes at most, renewable | Visibility timeout, 30 seconds default, 12 hours at most | The message is hidden during the work | A long job needs no renewal |
| Dead-letter queue is built in | A second queue that you connect | A maximum number of receives | You create it yourself, and it's easy to forget |
| Message 256 KB or up to 100 MB | 1 MiB | Large files go to storage | SQS keeps messages for 4 days as default, 14 days at most |
| Scheduled for any time | Delay of 15 minutes at most | Later delivery | For more, use EventBridge Scheduler |

"SNS or SQS?" isn't a real choice. SNS tells many, SQS keeps the work for one. Usually you put SQS behind SNS, so that a service that's down loses nothing. More pairs are in [Azure and AWS](#why-aws).

## When it breaks

Each line has a first look, a first action and a repair that lasts.

| What happens | First look | First action | Lasting repair |
|---|---|---|---|
| The queue keeps growing | Incoming against completed messages, age of the oldest message, database load | Stop unimportant senders, or add workers if the database has room | Batches, a cheaper transaction, a separate queue for urgent work |
| The DLQ grows | `DeadLetterReason`, and what was released last | Roll back, if one release is the reason | Alert at the first message, a tested replay tool |
| The same work is done twice | Delivery count, lock lost errors | Shorten the work or renew the lock | Unique message ID in the database |
| Service Bus doesn't answer | Azure status, network, sign-in errors | Keep taking orders, the outbox grows | Outbox, zones, Premium with geo-replication |
| "Server busy" errors | Throttled requests | Let the SDK wait and retry, send batches | Premium, or more messaging units |
| One customer waits, others don't | Is this session held by a slow or failing message? | Move the bad message to the DLQ | Clear rule: does the session stop, or go on? |
| Nothing arrives, no error | Is the subscription filter correct? Is the queue disabled? | Send a test message | Filters in Bicep, a test message each minute |

**When the queue grows,** don't add workers at once. Ask four questions first. Do more messages arrive? Is one message slower than yesterday? Do messages fail and come again? Has the number of workers fallen? Each answer has another repair.

**When Service Bus is down,** two sides need a plan. The sender keeps events in the outbox, with a limit and an alert on its age. The consumer simply waits and connects again. What doesn't work is a list in memory, because the next restart empties it.

## Questions they really ask

### The basics

**What is Azure Service Bus, and why not call the service directly?**

<details><summary>Answer</summary>

It's a message broker. It keeps a message until a worker has finished it. With a direct call, both programs must be up at the same time, and the caller waits. With a queue, the order is accepted even when the invoice service is down. I still use a direct call when the user needs the answer now, for example for a price.

</details>

**Why not simply call the payment API from the order service?**
<details><summary>Answer</summary>

Because then an order only works when the payment service is up and fast. With a message in Service Bus, the order is saved at once. The payment service does its work when it can.

A direct call ties the two programs together. If payment is slow, the customer must wait. If it's down, the order fails. The queue keeps the message, repeats it after an error, and puts it aside after too many tries.

What I give up is the immediate answer. If the page must show "paid" at once, a direct call with a timeout and a fixed key is simpler. So the question that decides is: must somebody wait for this answer?

*Also asked as: "Suppose the order service needs to notify the payment service. Why no direct call?"*

</details>

**Queue or topic?**

<details><summary>Answer</summary>

A queue is for one job and one kind of worker. Each message is handled by one of them. A topic is for a fact that several services need. Each subscription gets its own copy, with its own DLQ. For "charge this card" I use a queue. For "order placed" I use a topic, and a new service can join later without a change of the sender.

</details>

**What are peek-lock and receive-and-delete?**

<details><summary>Answer</summary>

With peek-lock, the message stays in the queue and is locked for the worker. The worker says "complete" after the work. If the worker dies, the lock ends and the message comes again. With receive-and-delete, Service Bus deletes it at the moment of sending it out. That's faster, but a crash loses it. I'd use it only for data that I can lose, for example a live position.

</details>

**What does "settle a message" mean?**

<details><summary>Answer</summary>

The worker tells the broker how it ended. *Complete* means done, delete it. *Abandon* means give it back now. *Defer* means put it aside, I'll fetch it by its number. *Dead-letter* means it can't be processed. If the worker says nothing, the lock ends, and that's like abandon.

</details>

**What is message deferral in Service Bus?**
<details><summary>Answer</summary>

Deferral means that a worker puts a message aside, because it can't be processed yet. The message stays in the queue, but from then on it can only be received with its sequence number.

I use it when messages arrive in the wrong order, for example step 3 before step 2. The worker defers step 3 and saves its sequence number in the database. When step 2 is done, it asks for exactly this message.

The limit: Service Bus never brings a deferred message back by itself. If I lose the number, I must search the queue for the message. If I only want to wait some minutes, a scheduled message is simpler.

*Also asked as: "What is message deferral?" · "What does it mean to defer a message?"*

</details>

**What is the claim check pattern?**

<details><summary>Answer</summary>

The large file goes to Blob Storage, and the message only has its address. Messages stay small and cheap. The consumer reads the file with its own managed identity, so no secret link is in the message. And somebody must delete old files, for example with a lifecycle rule that's longer than the time to live of the messages.

</details>

### Failure and duplicates

**Can Service Bus deliver the same message more than once?**
<details><summary>Answer</summary>

Yes. In the normal mode, peek-lock, Service Bus promises at least once, not exactly once.

It happens when a worker did the job but couldn't say "complete". Perhaps it crashed, or the lock ended because the work took too long. Service Bus can't know that the work is done, so it gives the message to the next worker.

So the consumer must be idempotent: a second run changes nothing. I save the message ID in the same transaction as the result, with a unique key. Duplicate detection doesn't solve this. It only stops a sender that sends the same `MessageId` twice.

*Also asked as: "Can Azure Service Bus deliver the same message more than once?" · "Does Service Bus guarantee exactly-once delivery?"*

</details>

**A worker crashes in the middle. What happens to the message?**

<details><summary>Answer</summary>

Nothing is lost in peek-lock mode. The lock ends after one minute by default, if nobody renews it. Then the message is visible again and its delivery count is one higher. Another worker takes it. If the first worker had saved something already, the second one must notice that. That's why I save the message ID in the same transaction as the result.

*Also asked as: "What happens to a message if the Azure Service Bus consumer crashes while processing it?"*

</details>

**The database is updated, but the worker dies before "complete". Is the customer charged twice?**

<details><summary>Answer</summary>

Only if I built it badly. The message comes again. The worker first looks for the message ID in its own table. It's there, because it was committed with the result. So the worker does nothing and completes the message. For a call to a payment partner, I send a fixed key with each try, so the partner can see the repeat too.

</details>

**The database is updated, but the consumer crashes before it completes the Service Bus message. What happens next?**
<details><summary>Answer</summary>

The lock ends, and Service Bus delivers the same message again. The consumer sees in the database that the work is done, so it skips the work and only completes the message.

For this, the first run saves the message ID and the result in one transaction. The ID has a unique key, so a second run can't save it again.

A status can help too. If the order is already `Completed`, there's nothing left to do. But the check and the change must be one step, such as an update that works only while the status is `Open`. The limit: a call to a bank isn't in this transaction. So the bank gets the same key with each try.

*Also asked as: "What if a consumer updates the database successfully and then crashes before completing the message in Service Bus?" · "A consumer processes a message from Azure Service Bus and sets the status to Completed. After a crash, the message is delivered again. What do you do?"*

</details>

**How do you stop the same order from being processed twice?**

<details><summary>Answer</summary>

On three levels. The browser sends a key for each checkout, so two taps give one order. Service Bus drops a message that was sent twice with the same `MessageId`, inside the window. And the consumer has a unique key in its database. Only the last one is a full protection, because Service Bus itself delivers at least once.

</details>

**One message has bad data and fails each time. What do you do?**

<details><summary>Answer</summary>

That's a poison message. If I know that a retry can't help, for example with broken JSON, I dead-letter it at once with a reason. Otherwise it goes there after 10 deliveries. The other messages go on. An alert tells the team. We repair the data or the code, and send it again. The DLQ isn't a bin: nothing deletes its messages, so somebody must own it.

</details>

**What's the difference between a retry and a dead letter?**

<details><summary>Answer</summary>

A retry is for problems that go away: a timeout, a lock, a busy partner. A dead letter is for problems that stay: wrong data, a bug, an order that doesn't exist. An abandoned message comes back at once, so ten retries can be over in a second. For a real pause, I send a copy with a later time, complete the old one, and count the tries in a property.

</details>

**How do you handle retries with Service Bus?**
<details><summary>Answer</summary>

If a worker fails, Service Bus delivers the message again. After 10 tries by default, it goes to the dead-letter queue. I add pauses between the tries, and I make the consumer safe to repeat.

The pause is my own work, because an abandoned message comes back at once. So I send a copy with a later time, complete the old message, and count the tries in a property. Wrong data gets no retry at all. It goes to the dead-letter queue at once, with a reason.

The trap: retries multiply. 3 tries in my code and 10 deliveries are 30 calls to a partner that's already weak. So only one place does the retries.

*Also asked as: "What is your retry strategy for messages in Service Bus?"*

</details>

**SQL Server saved the order, but Service Bus isn't available. How do you save the event?**

<details><summary>Answer</summary>

The event is already safe, because I wrote it into the outbox table in the same transaction as the order. The relay tries to send, waits longer after each failure, and marks the row after success. If it crashes after sending, it sends twice, with the same `MessageId`. I alert on the age of the oldest unsent row.

*Also asked as: "What happens if the SQL Server update succeeds, but publishing the message to Service Bus fails?" · "Your application updates the database, and then it publishes to Service Bus. What if the database succeeds and the publishing fails?"*

</details>

**What is the outbox pattern, and why do I need it with Service Bus?**
<details><summary>Answer</summary>

With the outbox pattern, I save the business data and the message in one database transaction. A relay reads the message from this table later and sends it to Service Bus.

Without it, there's a gap. The order is saved, and then the program dies before it sends the message. The other services never hear about the order. One transaction over SQL Server and Service Bus isn't possible, so the table closes the gap.

The limit: the relay can crash after sending and send the same message again. So each consumer must accept duplicates. I also set an alert on the age of the oldest unsent row.

*Also asked as: "What is the outbox pattern?"*

</details>

**What should the application do when Azure Service Bus is temporarily unavailable?**
<details><summary>Answer</summary>

It should go on taking orders and save the events in an outbox table. A relay tries again with longer and longer pauses, and it sends the events when Service Bus answers.

The SDK repeats short failures by itself. For a longer failure, a circuit breaker stops the useless tries, so no request hangs. A list in memory isn't enough, because the next restart empties it. The consumers simply wait and connect again. Their messages are still in the queue.

The limit is the age of the outbox, so I set an alert on it. If a whole region fails, Premium can copy the messages to a second region. We decide when to switch.

*Also asked as: "What does your application do if Service Bus becomes unavailable for some minutes?"*

</details>

### Order and speed

**Does Service Bus keep the order? Customer 101 sends five messages, others send too.**

<details><summary>Answer</summary>

A plain queue hands messages out in order, but two workers can finish in another order. So I use sessions with the customer number as session ID. All five go to one worker at a time, one after the other. Customer 102 has another session and runs in parallel. A good session ID has many values. If I used the city, 11 cities would mean 11 parallel lines.

*Also asked as: "Does Azure Service Bus guarantee message ordering?"*

</details>

**What is prefetch, and when does it hurt?**

<details><summary>Answer</summary>

The client loads more messages than it asks for, so the next one is already in memory. That's good for work that takes some milliseconds. It hurts with slow work, because the locks of the waiting messages are running. Then they come twice. My rule is: the worker must finish everything it has loaded well before the lock ends.

</details>

**A Service Bus queue has 500,000 messages waiting. How do you process them faster?**
<details><summary>Answer</summary>

I make the work for one message cheaper, and then I add parallel workers up to the limit of the database. Before that, I check that new messages don't arrive faster than we finish them.

Cheaper means: write to the database in batches, and remove calls to other services. Parallel means more instances and more concurrent calls. For very short work, prefetch helps too. For example, 80 calls at the same time with 0.4 seconds each finish 200 a second. So 500,000 messages need about 42 minutes.

The limit is usually behind the workers, in the database or at a partner. If Service Bus itself answers "server busy", I use Premium or more messaging units.

*Also asked as: "How would you improve the processing speed when your queue has a long backlog?"*

</details>

**What happens if you scale a Service Bus consumer from 5 to 50 instances?**
<details><summary>Answer</summary>

The queue empties up to ten times faster, but only if the workers were the slow part. Often the database or a partner is the next limit, and then each message takes longer.

50 instances with 16 calls each are 800 parallel transactions. The database can run out of connections, or the payment partner answers 429. Then locks end, messages come again, and good ones can land in the dead-letter queue.

Order changes too. Without sessions, more messages overtake each other. With sessions, only as many workers are busy as there are active sessions. So I scale in steps, 5, 10, 20. If the finished messages per second don't grow, I stop.

*Also asked as: "What happens when you add many more consumers to a queue?"*

</details>

**Can Service Bus do transactions?**

<details><summary>Answer</summary>

Yes, but only inside Service Bus. I can complete one message and send two new ones, and all of it happens or nothing. One transaction holds up to 100 messages. It can't include SQL Server. For that border I need the outbox on one side and a unique message ID on the other.

</details>

**How do you make sure that urgent orders don't wait behind normal ones?**

<details><summary>Answer</summary>

Service Bus has no priority inside a queue. So I use two queues, or two subscriptions with a filter on a property "express". The important part is the workers: the express queue has its own. If the same workers read both, a long normal job still blocks the express order. And I watch the normal queue, so that it isn't forgotten on busy days.

</details>

### Security and operations

**How do you secure Service Bus, and why managed identity?**

<details><summary>Answer</summary>

Each service signs in with its managed identity, so there is no connection string that can leak. The order service gets the role Data Sender on one topic, the stock service gets Data Receiver on its subscription. Then I turn off the old access keys for the whole namespace. On Premium I add a private endpoint. And no card data goes into a message, only an ID.

*Also asked as: "How do you secure Azure Service Bus?"*

</details>

**What do you monitor?**

<details><summary>Answer</summary>

Active, dead-lettered and scheduled messages for each queue, plus throttled requests and server errors. On Premium also CPU and memory. Azure gives the number of messages, but the user feels the time. So the consumer reports how old a message was when the work ended. My alerts are: one message in the DLQ, age above the promise, and no completed messages while some are waiting.

*Also asked as: "How do you monitor Azure Service Bus?"*

</details>

**The queue depth in Service Bus keeps increasing. What do you investigate?**
<details><summary>Answer</summary>

I compare how many messages arrive with how many are completed each minute. Then I look at the consumers: do they run, are they slower than yesterday, or do they fail?

Four causes are usual. More messages arrive than before. One message takes longer, often because of the database or a partner. Messages fail and come again, which I see in the delivery count and in the dead-letter queue. Or fewer workers are running after a release.

Each cause has another repair, so I don't add workers at once. If the database is the slow part, more workers make it worse. The age of the oldest message tells me how urgent it is.

*Also asked as: "Your queue depth is increasing. What do you check?"*

</details>

**Which mistakes do architects make with Service Bus?**

<details><summary>Answer</summary>

These are the ones I look for first:

- No plan for duplicates, because "we switched on duplicate detection"
- Saving to the database and sending without an outbox
- A DLQ that nobody reads
- More workers than the database can take
- Large files in messages
- Sessions everywhere, or one session ID for everything
- A new client for each message, not one that's reused
- A queue in front of something that the user is waiting for

</details>

### The bigger choice

**Service Bus, Event Grid or Event Hubs?**

<details><summary>Answer</summary>

I ask what the message is. A job that somebody must do: Service Bus. News that something happened: Event Grid. A stream of measurements that I want to keep and read again: Event Hubs. In one shop I can have all three: a new photo is news, an order is a job, and the positions of the riders are a stream.

</details>

**How would you design payment processing with a queue?**

<details><summary>Answer</summary>

The API saves the payment as "Started", with a key, and an outbox row. The worker takes the command from a queue and calls the bank with the same key.

A timeout means "unknown", so the worker asks the bank for the status and doesn't guess. Then one transaction saves the result, the message ID and the event `PaymentReceived`. Sessions with the payment number stop two steps of one payment at the same time. After the last try, a person gets it.

</details>

**Would you use Kafka for this order system?**

<details><summary>Answer</summary>

Not for these jobs. I need retries for single messages, a DLQ and scheduled messages, and Service Bus has them ready. I'd add Event Hubs, which speaks the Kafka protocol, when analytics wants all events of the last month again. If the company already has a good Kafka team, I'd ask them first, because one platform less is worth something.

</details>

**A topic has five subscribers. Can only three of them get a certain message?**
<details><summary>Answer</summary>

Yes. Each subscription of a Service Bus topic can have a filter. The sender adds a property to the message, for example `country = IN`. Three subscriptions let it through, and two don't. For those two, no copy is made at all, so nothing waits there and nothing has to be deleted.

I prefer correlation filters, because they compare for equality and cost less work than SQL filters. In AWS, SNS does the same with a filter policy. The trap: if somebody renames the property, the filter matches nothing and there's no error. So I send a test message each minute.

</details>

## Say it in an interview

**1. "Why a queue here?"**

> "One order starts six jobs. The customer only needs two of them now: the order is saved, and the payment is running. The other four can happen in the next minute. If I call them directly, the slowest one decides how the page feels, and one service that's down stops the sale. So I save the order and an outbox row together, and the event goes to a topic. Each service has its own subscription and its own speed. What I pay for this is time and care: the invoice comes some seconds later, and each consumer must accept the same message twice."

**2. "Why Service Bus and not Kafka?"**

> "I look at what one message means. Here it's a job: reserve this stock, create this invoice. I want to finish it, retry it alone, and put it aside when it's broken. Service Bus gives me the lock, the delivery count and the dead-letter queue. Kafka gives me a history that many teams can read again, and very high speed. That's great for clicks and positions, and I'd use Event Hubs there. But for jobs I'd have to build the retry part myself. With fourteen developers and two platform engineers, I want less to run. If replay becomes important, I'd add a stream next to it."

**3. "Why Service Bus and not simply a Storage queue?"**

> "For small pictures I'd take the Storage queue. It's simple, and a repeat doesn't hurt. For orders I need more. Three services want the same event, so I need a topic. Changes of one order must stay in order, so I need sessions. And I want broken messages to go to a dead-letter queue by themselves. A Storage queue has none of these, and its messages end at 64 KB. I could build them, but then I own that code at three in the morning."

## Check your understanding

**1. The invoice worker needs 8 minutes for a large hotel order. What do you change?**

<details><summary>Answer</summary>

The lock is 5 minutes at most, so it must be renewed during the work. Raise `MaxAutoLockRenewalDuration` above 8 minutes. Better: split the work into smaller steps, so that a crash after 7 minutes doesn't start from zero. And the unique key stays, because a renewal can fail.

</details>

**2. A developer raises the max delivery count from 10 to 1,000, "so nothing goes to the DLQ". What happens?**

<details><summary>Answer</summary>

A poison message is now tried 1,000 times. It uses workers and fills the log, and nobody gets an alert. In a session, it also blocks all later messages of this customer. The number of failures doesn't get smaller, only the visibility.

</details>

**3. A new analytics team wants all orders of the last three months. Can they get them from the topic?**

<details><summary>Answer</summary>

No. A new subscription only gets messages from now on, and completed messages are gone. The team gets the old orders from the database once, and the new ones from a subscription. If several teams need history often, a stream with a long retention is the better tool.

</details>

**4. After a release, the active messages are at zero, but no invoices are created. Where do you look?**

<details><summary>Answer</summary>

At the subscription. Perhaps the filter doesn't match a renamed property, so no copies are made. Then look into the DLQ of this subscription, because failed messages leave the active count. And check that the worker completes a message only after the invoice is saved.

</details>

**5. The product team wants "undo" for 5 minutes after an order. How can the bus help?**

<details><summary>Answer</summary>

Send the picking command as a scheduled message, 5 minutes later, and save its sequence number. If the customer taps "undo", cancel the scheduled message. The picking worker also checks the order state before it starts, because the cancel can arrive one second too late.

</details>

## Key takeaways

- **A queue separates speeds.** It doesn't make the slow part faster.
- **Queue for one worker, topic for many services,** and each service has its own DLQ.
- **Expect each message twice.** Message ID and result go into one transaction.
- **Outbox on the sending side,** or a crash loses the event.
- **Sessions give order for each key,** and only one worker for each key.
- **The database decides how many workers make sense,** not the length of the queue.

## What next?

- Photos, positions and millions of events: [Event Grid, Event Hubs and Kafka](#why-events)
- The SQL for duplicates, order and replay: [the money dashboard](#why-scenarios)
- Where the workers run: [Functions](#why-functions) and [Container Apps](#why-container-apps)
- All settings in depth: [Service Bus in depth](#messaging-service-bus)

## Sources

- Microsoft Learn, [Service Bus quotas](https://learn.microsoft.com/en-us/azure/service-bus-messaging/service-bus-quotas): message sizes, transaction size, limits of each tier
- Microsoft Learn, [Service Bus Premium](https://learn.microsoft.com/en-us/azure/service-bus-messaging/service-bus-premium-messaging): messaging units, features of the tiers
- Microsoft Learn, [Throttling](https://learn.microsoft.com/en-us/azure/service-bus-messaging/service-bus-throttling): 1,000 credits a second on Standard, cost of each operation
- Microsoft Learn, [Message transfers, locks and settlement](https://learn.microsoft.com/en-us/azure/service-bus-messaging/message-transfers-locks-settlement): lock times, modes, settlement
- Microsoft Learn, [Dead-letter queues](https://learn.microsoft.com/en-us/azure/service-bus-messaging/service-bus-dead-letter-queues): delivery count, reasons, no automatic cleaning
- Microsoft Learn, [Duplicate detection](https://learn.microsoft.com/en-us/azure/service-bus-messaging/duplicate-detection): window and its limits
- Microsoft Learn, [Message sessions](https://learn.microsoft.com/en-us/azure/service-bus-messaging/message-sessions): order for each key, request and reply
- Microsoft Learn, [Message sequencing](https://learn.microsoft.com/en-us/azure/service-bus-messaging/message-sequencing): order of processing, scheduled messages and cancelling
- Microsoft Learn, [Message deferral](https://learn.microsoft.com/en-us/azure/service-bus-messaging/message-deferral): reading by sequence number
- Microsoft Learn, [Performance improvements](https://learn.microsoft.com/en-us/azure/service-bus-messaging/service-bus-performance-improvements): prefetch, reuse of clients
- Microsoft Learn, [Autoforwarding](https://learn.microsoft.com/en-us/azure/service-bus-messaging/service-bus-auto-forwarding): four hops, billing
- Microsoft Learn, [Topic filters](https://learn.microsoft.com/en-us/azure/service-bus-messaging/topic-filters): correlation and SQL filters
- Microsoft Learn, [Transactions](https://learn.microsoft.com/en-us/azure/service-bus-messaging/service-bus-transactions): only inside Service Bus
- Microsoft Learn, [Storage queues and Service Bus queues compared](https://learn.microsoft.com/en-us/azure/service-bus-messaging/service-bus-azure-and-service-bus-queues-compared-contrasted): 64 KB, 7 days, 80 GB, missing features
- Microsoft Learn, [Compare messaging services](https://learn.microsoft.com/en-us/azure/service-bus-messaging/compare-messaging-services): Event Grid, Event Hubs, Service Bus
- Microsoft Learn, [Event Grid delivery and retry](https://learn.microsoft.com/en-us/azure/event-grid/delivery-and-retry): 24 hours, dead-lettering
- Microsoft Learn, [Service Bus trigger for Functions](https://learn.microsoft.com/en-us/azure/azure-functions/functions-bindings-service-bus): 16 concurrent calls
- Microsoft Learn, [Managed identities for Service Bus](https://learn.microsoft.com/en-us/azure/service-bus-messaging/service-bus-managed-service-identity): roles, keys turned off
- Microsoft Learn, [Monitoring data for Service Bus](https://learn.microsoft.com/en-us/azure/service-bus-messaging/monitor-service-bus-reference): metric names
- Microsoft Learn, [Priority Queue pattern](https://learn.microsoft.com/en-us/azure/architecture/patterns/priority-queue): one or several queues
- AWS, [SQS message quotas](https://docs.aws.amazon.com/AWSSimpleQueueService/latest/SQSDeveloperGuide/quotas-messages.html): size, retention, visibility, delay
- AWS, [Exactly-once processing in FIFO queues](https://docs.aws.amazon.com/AWSSimpleQueueService/latest/SQSDeveloperGuide/FIFO-queues-exactly-once-processing.html): window of 5 minutes
- Apache Kafka, [Upgrading to 4.2](https://kafka.apache.org/42/getting-started/upgrade/): share groups ready for production
- RabbitMQ, [Quorum queues](https://www.rabbitmq.com/docs/quorum-queues): copies on several servers, delivery limit 20
- Microsoft Learn, [What is Azure SignalR Service?](https://learn.microsoft.com/en-us/azure/azure-signalr/signalr-overview): transports, groups, when to use it
- Microsoft Learn, [Web PubSub FAQ](https://learn.microsoft.com/en-us/azure/azure-web-pubsub/resource-faq): how to choose between SignalR Service and Web PubSub
