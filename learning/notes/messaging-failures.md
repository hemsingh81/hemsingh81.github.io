---
title: Chapter 8 · Poison messages, DLQs and sagas
track: Messaging
date: 2026-12-01
summary: How to stop one bad message from eating a CPU, wedging a partition or half-finishing a checkout, with error classification, backoff, consumer circuit breakers, dead-letter triage and replay, and choreography vs orchestration sagas on Service Bus, Kafka, RabbitMQ and Durable Functions.
---

A scanner sends one short word: "two", where the number 2 should be. Every person can read it. The program can't, and a whole warehouse stops. After this page, you can keep one bad message away from the good ones, and undo a business action that failed halfway.

## Learning objectives

After reading this page, you'll be able to:

- Compare transient and permanent failures
- Choose a retry strategy that doesn't make things worse
- Use a dead-letter queue with a safe way to replay
- Explain how a saga undoes earlier steps

## In short

A messaging system will sooner or later get a message it can never process.

- If you **retry it forever**, it uses up a CPU or blocks everything behind it.
- If you **drop it**, you lose an order.

The answer is a set of steps:

1. **Classify** the failure (decide what kind it is).
2. **Retry transient (short-lived) failures with a delay**.
3. **Put permanent failures in a dead-letter queue** (a side queue for messages that failed).
4. Give a person a safe way to **replay** (send them again).

One business action can span several services and fail halfway. Then you need a **saga**: a plan to undo the steps that already happened.

> **Related tracks:** [Observability and SRE: Ch 8 · Calm incident command and on-call](#sre-incident-command); [Observability and SRE: Ch 5 · Multi-window, multi-burn-rate alerting](#sre-burn-rate).

## Words you need

| Word | Simple meaning |
|---|---|
| Poison message | A message that fails every time you try it |
| Retry | Try again |
| Backoff | Wait longer before each new try |
| Jitter | A random change to the wait time |
| Dead-letter queue (DLQ) | A side queue that keeps failed messages |
| Replay | Send a failed message again |
| Saga | A chain of steps, each with a way to undo it |
| Compensation | A new action that undoes an earlier step |
| Circuit breaker | A switch that stops calls to a broken service for a while |
| Broker | The server that stores and delivers messages |
| Consumer | The code that reads and handles messages |
| Lock | A short time when only one consumer owns a message |
| Commit (Kafka) | Save how far the consumer has read |
| Idempotent | Safe to repeat. Twice gives the same result as once. |

## The production crisis

The evening starts with a cake.

### 18:42, Black Friday, year 3: the warehouse consumer that would not die

It is QuickCart's first Black Friday at full size, and it is going very well. Orders arrive at nine times the rate of a normal Friday. Meera has a cake in the war room (the incident room).

Suresh started as SRE lead (leads the people who keep the site running) three weeks ago. He is quietly pleased, because every dashboard is green. Someone has written "100K events/s or bust" on the whiteboard in green marker.

The orders-per-second line on the big screen rises smoothly. Nobody is looking at the disk graphs, because the night seems to be going so well.

Then one dashboard turns red. It shows **disk usage on the NorthStar warehouse cluster**. This is the RabbitMQ setup that QuickCart got when it bought NorthStar Logistics.

Suresh opens the pod (running copy of a service) list. One `pick-list-worker` pod is at **100% CPU**. It finishes **zero** work. Its log grows by **200 MB a minute**, and every line is the same:

```
fail: PickListWorker[0] Failed to process message 7f3c... System.Text.Json.JsonException:
      The JSON value could not be converted to System.Int32. Path: $.quantity
```

A warehouse scanner in Rotterdam sent `"quantity": "two"`. The worker caught the error and called `BasicNack(requeue: true)`. Someone wrote that line years ago to "make sure we never lose a pick".

RabbitMQ did what it was told. It put the message **back at the head of the queue** and delivered it again. This happened at once, thousands of times a second, with no end.

Nineteen other pick lists waited behind it. In Rotterdam, the forklifts stopped.

The log is already four gigabytes. Suresh scrolls it and says, mostly to himself, "It's one message. One message with the word *two* in it."

> **Production war story:** this is the classic requeue poison loop (the same bad message comes back again and again). The fix took four minutes: delete one message in the management UI. Finding it took forty minutes. The alert said "disk full", not "a consumer is stuck".

### 19:15: partition 17 stops moving

Nisha, the streaming engineer, is watching the Kafka inventory pipeline. Total consumer lag (messages waiting to be read) looks fine. Then she looks at each partition separately, and gets a shock. **The lag on partition 17 is rising in a straight line**. The other 119 partitions are near zero.

The consumer log shows one error every 200 milliseconds: a `NullReferenceException` on `evt.Warehouse.RegionCode`. Another team had deployed a change. It began to publish `StockAdjusted` events with no `Warehouse` block for drop-shipped items (sent straight from the supplier).

The consumer retried in a loop. It never gave up, never moved past the record, and never committed. All other products on partition 17 stopped getting stock updates.

That is about one product in 120. The site kept selling those items.

### 20:03: Sonu pays for a laptop that does not exist

At the same time, a customer called Sonu in Hamburg buys the last discounted laptop. It is order **QC-58817**.

The checkout flow uses choreography (each service reacts to events, with no central boss):

1. Checkout publishes `OrderPlaced`.
2. Payments receives it and **captures** (takes) €1,249 from Sonu's card through PayGate. It publishes `PaymentCaptured`.
3. Inventory receives `PaymentCaptured` and tries to reserve stock. **Nothing is left.** Two other customers got the last two units in the same second. The stock count was old (remember partition 17).
4. Inventory publishes `StockReservationFailed`.

And then nothing happens. No service was listening for `StockReservationFailed`. Sonu's money is gone. His order page says "Processing". It will say "Processing" until he calls support on Monday.

Here is the whole chain. It ends with the event that nobody received:

```mermaid
sequenceDiagram
  participant CO as Checkout
  participant PA as Payments
  participant PG as PayGate
  participant IN as Inventory
  participant NB as Nobody subscribed
  CO->>PA: OrderPlaced for QC-58817
  PA->>PG: Capture 1,249 euros
  PG-->>PA: Captured
  PA->>IN: PaymentCaptured
  Note over IN: Stale stock count, nothing left
  IN-)NB: StockReservationFailed
  Note over CO: Order page still says Processing
```

By midnight there are **2,914 orders like Sonu's**.

### The morning after

At 09:00 on Saturday, Meera gathers everyone.

"Three different failures," she says, "and one root cause. We acted as if failure would not happen. A bad message, a bad record, a step that fails halfway. At our size these are not rare cases. They are **sure to happen**."

She turns to you. "I want a design where a bad message costs us one message. It must not cost a CPU, a partition or a customer's trust. By Monday."

Let's build it.

## The core concept in plain English

A **poison message** is one that fails every time you try it. A **saga** is a plan that undoes earlier steps when a later one fails.

> [!IMPORTANT]
> When a dependency is down, stop receiving. Messages are safer waiting in the broker.

### What makes a message "poison"

Think of the baggage belt at an airport. Most bags go round once and someone takes them. Now think of a suitcase with a broken label, with no flight and no name.

It keeps going round. The belt rule is "keep going until someone takes it". So that suitcase goes round forever.

If the belt is narrow, it blocks the bags behind it.

A **poison message** is like that suitcase. It fails **every time**, however often you retry. Nobody made it to do harm. Your consumer just cannot process it.

**In plain English:** a poison message is one your code can never finish. The real danger is not the one message. It is what your retry code does with it.

Messages become poison for four main reasons:

| Cause | QuickCart example | Will a retry ever fix it? |
|---|---|---|
| **Bad shape** | `"quantity": "two"`, missing required field, unknown event type | Never |
| **Bad data** | An order for a product ID that was deleted; a negative price | Never, without a human |
| **A bug in the consumer** | The null `Warehouse` block that the code didn't expect | Only after a code fix and a replay |
| **A dependency is down** | PayGate returns 503; the database is failing over | **Yes**, once the dependency recovers |

The first three are **permanent** failures. The fourth is **transient** (it goes away by itself). Telling them apart is the most important skill in this chapter.

**One poison message, three brokers.** Take the Rotterdam `"quantity": "two"` pick list. Send it to each broker. The consumer just throws an error and gives the message back:

| Broker and setting | What happens to the message | What happens to everything else |
|---|---|---|
| RabbitMQ classic queue, `requeue: true` | Delivered again at once, forever | The other 19 pick lists wait. One CPU at 100% |
| Service Bus queue, `Abandon`, `MaxDeliveryCount` 5 | Five deliveries in a few milliseconds. Then it goes to the DLQ with `MaxDeliveryCountExceeded` | Hardly notices |
| Kafka, catch-and-loop without committing | The same consumer retries it forever | Every later record in that partition waits |

The broker's default settings decide if a poison message is a small note or an outage.

> **Boundary check:** "poison" is always **about one version of the consumer**. The event with no `Warehouse` block was poison to the old inventory code. After the fix, it worked fine. So you keep poison messages instead of deleting them. Tomorrow's code may handle them.

**Edge cases and exceptions:**

- **Poison for one subscriber only.** A topic message can be fine for Payments and poison for Analytics. Dead-letter it on the failing subscription only. Never "fix" it by changing what the producer sends to everyone.
- **Poison by size.** A message near the broker's size limit can make a consumer run out of memory before your `try` block even starts. The pod restarts, the message comes back, and the pod dies again. Watch for restart loops, not only errors.

### Transient vs permanent: the classification table

> **Aha!** The rule fits on a small sticky note: **retry transient failures, dead-letter permanent ones, and never mix them up.**

| Failure | Kind | What to do | Why |
|---|---|---|---|
| Network timeout, connection reset | Transient | Retry with backoff | The next attempt probably succeeds |
| Database deadlock or failover in progress | Transient | Retry with backoff | Seconds later it is gone |
| HTTP 503 Service Unavailable | Transient | Retry with backoff | The service is temporarily overloaded |
| HTTP 429 Too Many Requests | Transient | Retry, and honour `Retry-After` | The provider told you exactly when |
| Broker throttling (slowing you down), server busy | Transient | Retry with longer backoff | Your own broker needs time to recover |
| Malformed JSON, schema mismatch | **Permanent** | Dead-letter **immediately** | It will never parse |
| Unknown message type | **Permanent** | Dead-letter immediately | No handler exists |
| Business rejection: declined card, product discontinued | **Permanent** | Dead-letter, or treat as a normal business result | Retrying a declined card upsets PayGate and delays the real answer |
| HTTP 400, 404, 422 from a downstream API | **Permanent** | Dead-letter immediately | The request is wrong, not the timing |
| HTTP 401, 403 | **Configuration** | Stop and alert. Do not waste retries | A password or key expired. Every message will fail until someone fixes it |
| An error you have never seen | **Unknown** | Retry a few times, then dead-letter | Treat it as transient, with a strict limit |

Suresh stops at one row. "A `401` will fail every time. So that's permanent, and it goes to the dead-letter queue?"

"The message is fine. Our login isn't," you say. "Now **every** message fails, and a simple consumer dead-letters the whole backlog (waiting messages) in minutes. So **pause the consumer**, and keep the messages."

This happens, for example, when a managed identity (an Azure login for a service) loses its permission. We build the pause below.

**In plain English:** before you decide *how* to retry, decide *if* you should. Ask this about every error: "Would the same message work if I tried again in a minute, and nobody changed anything?" For example, a `503` from PayGate may be gone in a minute. The word "two" will still be the word "two".

**The everyday example:** a hospital nurse who sorts patients.

- A patient fainted in the heat. They get water and a chair, and a check in ten minutes (transient: wait and retry).
- A patient has a broken leg. Waiting will not mend it, so they go to the fracture clinic (permanent: send to an expert).
- Every patient who arrives says the lifts are broken. The nurse does not treat them one by one. She calls the building team (configuration: stop and tell someone).

But a nurse can ask questions. Your classifier sees only an error type and a status code.

**Black Friday night, classified.** Here are four real failures from that night, and what the new classifier does with each one:

| What the consumer saw | Classified as | What happened next |
|---|---|---|
| `JsonException` on `$.quantity` (Rotterdam) | Permanent | Dead-lettered on the first delivery, with the reason |
| PayGate `503` for 40 seconds | Transient | Tier 1 retries, then a planned retry 10 s later, which worked |
| `403` from Key Vault after a role was removed | Configuration | Consumer paused, on-call engineer paged, zero messages lost |
| `NullReferenceException` on `Warehouse.RegionCode` | Unknown | Three retries, then the DLQ. Replayed after the code fix |

> **Boundary check:** a classifier is a set of good guesses, written down once. It does not know about failures you have not seen yet. That is why **Unknown** exists, with a strict retry limit. Check the table after every incident. Keep updating it.

**Edge cases and exceptions:**

- **The `404` that is not permanent.** A consumer reads an order from a replica (a read copy) one second after it was created. It may get "not found". For a short time, treat `404` on a brand-new record as transient. Or read from the primary (main database).
- **`409 Conflict` often means "it already happened", not "you are wrong".** For an idempotent create, a conflict on the same key is success. Check before you dead-letter.
- **Wrapped errors.** `AggregateException`, `TaskFailedException` and SDK wrappers hide the real cause. Open them to the innermost error before you classify. If not, everything becomes Unknown.

### Why "just retry" turns into an infinite loop

The Rotterdam worker did something that sounds sensible: "If anything goes wrong, put it back so we don't lose it." Here is what really happens, step by step:

1. The broker gives message M to the worker.
2. The worker fails and says "put it back" (`requeue: true`).
3. RabbitMQ puts M back **at the head** (front) of the queue, not the tail (end).
4. The worker is free again and asks for the next message. The next message is **M**.
5. Go to step 2. There is no delay anywhere in this loop.

There is no counter, no delay and no exit. The loop runs as fast as the CPU allows. Every round writes a log line.

As a state diagram, the loop has no way out:

```mermaid
stateDiagram-v2
  state "Head of the queue" as Head
  state "Delivered to the worker" as Delivered
  state "Handler throws" as Failed
  [*] --> Head: scanner sends quantity two
  Head --> Delivered: broker hands M over instantly
  Delivered --> Failed: JsonException on quantity
  Failed --> Head: BasicNack with requeue true, no delay
```

The cure has two parts. **Count the tries**, so there is an exit. **Wait between tries**, so the loop does not spin. For example, with a limit of 5, the Rotterdam message leaves after its fifth try. Then the nineteen pick lists behind it can move.

**The everyday example:** a revolving door with a pushchair stuck in it. Each turn brings the pushchair back to the same place, and nobody behind can get through. "Put it back so we don't lose it" sounds careful. Here it means "block the door for ever".

**The maths of the Rotterdam loop** (illustrative):

- One round (deliver, read the JSON, throw, nack, log) takes about 0.2 ms.
- So one message is tried about 5,000 times a second.
- One log line with a stack trace is about 700 bytes.
- That is about 3.5 MB a second, or over 200 MB a minute.

This matches what Suresh saw. The disk alert fired long before anyone looked at the queue, because the logging was the most visible sign.

> **Boundary check:** counting and waiting stop the spin. They do not fix the message. A limit of 5 with no delay uses up all five tries in milliseconds. That is fine for a broken message. It is useless against a two-minute outage. You need the counter **and** the delay, plus a place to put the message at the end.

**Edge cases and exceptions:**

- **Quorum queues now have a safety limit.** These are RabbitMQ's copied, safer queue type. Recent RabbitMQ versions give them a default delivery limit (20 in RabbitMQ 4.x; check your version). Classic queues still have none. The old NorthStar queue was classic.
- **More consumers do not help.** With five workers, the poison message moves between them. You now have five CPUs at 100% and still zero work done.

### Retry strategies, from naive to grown-up

| Strategy | How it works | Good for | Watch out |
|---|---|---|---|
| **Immediate retry** | Try again at once, in the same handler | Very short problems: a dropped connection | Useless against a 2-minute outage. Spins if there is no limit |
| **Exponential backoff** | Wait 200 ms, 400 ms, 800 ms... between tries | Short outages, overloaded services | Must finish before the lock or poll deadline |
| **Backoff with jitter** | Add some randomness to each wait | Many consumers retrying at once | No real downside. Always add jitter |
| **Delayed retry** | Put the message where it comes back later: seconds or minutes | Outages longer than a lock | Needs broker support or extra queues or topics |
| **Dead-letter** | Stop retrying. Keep the message for a person | Permanent failures, no retries left | Useless without an alert and an owner |

> **Aha!** Jitter matters more than people think. Say PayGate is down for 30 seconds while 2,000 handlers are busy. Without jitter, all 2,000 retry at exactly 200 ms, then at 400 ms, then at 800 ms. That is three big waves against a service that is trying to recover. With **full jitter**, each handler waits a random time between zero and the backoff limit. The load then spreads out smoothly.

The formula QuickCart uses:

```
delay(attempt) = random(0, min(cap, base × 2^attempt))
```

Here `base = 200 ms` and `cap = 10 s`. Attempt 1 waits up to 400 ms. Attempt 4 waits up to 3.2 s. No wait inside the process is ever longer than 10 s.

**The everyday example:** phoning your doctor at 08:00 for a same-day visit. If the whole town calls again the moment they hear "busy", the lines stay full until 09:30. If each person waits a random minute or two, and longer after the next "busy", the calls spread out. Everyone gets through sooner.

**Worked example: 2,000 handlers and a 30-second PayGate outage** (illustrative numbers):

| | Without jitter | With full jitter |
|---|---|---|
| Retries in the first second after PayGate returns | Up to 2,000 in the same few milliseconds | Spread over the time window, a few hundred per 100 ms |
| PayGate's first minute back | Three spikes at 200, 400 and 800 ms. Each one overloads it again | A slow rise it can handle |
| Usual result | PayGate fails again: a second outage | Backlog cleared in seconds |

> **Boundary check:** while you back off inside the process, you still hold something. It can be a Service Bus lock, a Kafka partition or a RabbitMQ prefetch slot (a place for one unfinished message). Keep all in-process waits to seconds. For anything longer, use a delayed retry. Then the message waits in the broker and your consumer holds nothing.

**Edge cases and exceptions:**

- **`Retry-After` wins over your formula.** If PayGate says "retry after 30 seconds", waiting 400 ms just gets another `429`. Use the longer wait. If it is longer than your in-process limit, use a delayed retry.
- **Kafka backoff blocks a partition.** A consumer that sleeps between tries does not read the other records in that partition. The sleep may push the poll loop past `max.poll.interval.ms` (5 minutes by default). Then the group removes the consumer and a rebalance (partitions are shared out again) starts.

### The three-tier retry pattern

This pattern works on every broker. Each tier (level) catches a different kind of trouble:

```mermaid
flowchart TB
  M["Message arrives"] --> C{"Classify the failure"}
  C -->|"permanent"| D["Dead-letter now<br/>with a reason"]
  C -->|"transient"| T1["Tier 1 · in-process retry<br/>3 attempts, 200 ms to 800 ms, jitter"]
  T1 -->|"still failing"| T2["Tier 2 · delayed retry<br/>10 s, 1 min, 5 min, 20 min"]
  T2 -->|"still failing"| D
  T1 -->|"success"| OK["Complete or commit"]
  T2 -->|"success"| OK
  D --> H["Human triage<br/>fix, then replay"]
```

- **Tier 1, in-process**, catches very short problems. Keep its total time well under the message lock (Service Bus) or `max.poll.interval.ms` (Kafka). If not, the broker thinks you died and gives the message to someone else.
- **Tier 2, delayed**, catches "the database is failing over (switching to a spare) for two minutes". The message leaves your consumer and comes back later. So you hold no lock while you wait.
- **Tier 3, dead-letter**, catches everything that still fails after, say, 30 minutes of trying. A person decides.

**In plain English:** try quickly a couple of times. Then step away and try later. Then give it to a person. Each tier waits longer and costs less to hold.

**The everyday example:** a boiler repair person.

- First they reset the pressure valve on the spot (tier 1, takes a minute).
- If that fails, they order a part and come back on Thursday (tier 2, the job waits elsewhere, not in your kitchen).
- If the part does not fix it, the maker's expert team takes over (tier 3, a person who knows more).

**Worked example: a payment command during a two-minute Azure SQL failover.** A `CapturePayment` command for an order arrives at 21:00:00, just as the database starts to fail over:

| Time | Tier | What happens |
|---|---|---|
| 21:00:00 to 21:00:01 | Tier 1 | Three tries. Each gets `SqlException` 40613 (transient). Tier 1 gives up after about a second |
| 21:00:01.1 | Tier 2 | A copy is planned for up to 10 s later. The original is completed |
| 21:00:08 | Tier 2 | Attempt 4: still failing over. Next copy planned for up to 1 minute later |
| 21:01:05 | Tier 2 | Attempt 5: still failing. Next copy planned for up to 5 minutes later |
| 21:03:40 | Tier 2 | Attempt 6: the database is back. Payment captured. The idempotency key is saved |

No person was needed and nothing went to the DLQ. The consumer never held a lock for more than a second.

> **Boundary check:** tier 2 sends a **new** message. So you lose ordering, and you need idempotency. A delayed "capture payment" copy can arrive after a later "cancel order". The handler must check the order's state first. Also, all tier-2 delays together must stay well inside the message's time to live (TTL, how long it stays valid). If not, the copy expires before its last try.

**Edge cases and exceptions:**

- **Tier 1 longer than the lock.** Three tries with a 10-second timeout each can take 30 seconds plus backoff. With a 60-second lock that is fine. With a 30-second lock, another worker gets the message while you are still retrying.
- **Tier 3 is still a tier.** "Dead-letter after 30 minutes" only works if someone looks. Without an alert and an owner, you just lose orders more slowly.

### Retry budgets: the multiplication nobody does

Checkout calls Payments, and Payments calls PayGate. Amit reads the settings aloud. "Checkout: 3 retries. Payments: 3 retries. The PayGate client: 3 retries. That looks careful."

Anjali has strong opinions about the word "retry". She takes a pen. "And how many calls does PayGate get for one click?"

```
Checkout:   1 + 3 retries = 4 attempts
  × Payments: 4 attempts each = 16
    × PayGate client: 4 attempts each = 64 calls to PayGate
```

One customer click becomes **64 calls** to a payment provider that is already in trouble. Multiply by 3,000 checkouts a second. You have now built a denial-of-service attack (flooding a service until it fails) on your own supplier.

A **retry budget** puts a limit on this. There are two common forms:

- **Retry at one layer only.** If the message broker already retries (tier 2), the HTTP client inside the handler should retry very little.
- **Limit retries as a share of traffic.** For example, "retries may be at most 10% of requests in any 10-second window". When the budget is used up, fail at once.

**In plain English:** a retry limit stops one request from waiting for ever. A retry budget protects the **dependency** (the service you call) from everyone's retries added together.

**The everyday example:** an office where every level says "if they don't answer, ask three more times". The junior asks the team lead four times. For each of those, the team lead asks the director four times, and each of those starts four more calls. The director's phone rings sixty-four times about one question.

**Worked example: the budget in numbers** (illustrative). There are 3,000 checkouts a second. PayGate returns `503` for half of them:

| Policy | Extra calls to PayGate per second | What PayGate sees |
|---|---|---|
| 3 retries at every layer | Tens of thousands | A denial-of-service attack that we caused |
| 3 retries at the PayGate client only | Up to 4,500 | 2.5× normal traffic, during an incident |
| 10% retry budget | At most 300 | 1.1× normal traffic |

The cost: requests that the budget refuses go to tier 2 and succeed a minute later. For example, one customer gets the confirmation a minute later, but the shop stays open for everybody.

> **Boundary check:** a budget limits load. It does not find the problem. Budgets per pod still add up to 10% in total. But nobody will know a budget ran out unless you send a metric (a measured number) when it does.

**Edge cases and exceptions:**

- **The broker also retries.** `MaxDeliveryCount` 5 around an HTTP client with 3 retries is 20 calls per message. Count the broker in your multiplication.
- **The Azure SDKs retry too.** You may wrap an SDK call in your own Polly retry (Polly is a .NET retry library). Then you added a layer without writing a loop.

### Circuit breakers for consumers: pause, don't burn

A circuit breaker is like the fuse box at home. A short circuit makes the current jump. The fuse cuts the power **before** the wires catch fire. You fix the fault and switch it on again.

For an HTTP API, an open breaker makes calls fail at once. For a **message consumer**, that is not enough, because each failed delivery still counts. Say PayGate is down for ten minutes.

Your consumer keeps receiving, failing and abandoning (giving back) messages. Every message uses up its `MaxDeliveryCount` and goes to the dead-letter queue. A ten-minute outage becomes **40,000 dead-lettered payments**.

> **Aha!** When a dependency is down, a consumer should **stop receiving**. The messages are safe in the broker. That is what the broker is for.

The circuit breaker for a consumer works like this:

1. **Closed** (normal): receive and process.
2. **Open** (the dependency is failing): **pause the receiver**. Messages wait in the queue, and delivery counts do not change.
3. **Half-open** (after a break, say 60 s): start again and let a few messages through as a test.
4. If the tests work, go back to closed. If they fail, open again, maybe with a longer break.

But a home fuse waits for a person. A consumer breaker resets **itself** by testing with a few messages. So the break length matters. Too short, and you hit a sick service again and again. Too long, and you waste time.

The same four rules as a state diagram:

```mermaid
stateDiagram-v2
  state "Closed, receive and process" as Closed
  state "Open, receiver paused" as Open
  state "Half-open, a few probes" as HalfOpen
  [*] --> Closed
  Closed --> Open: PayGate keeps failing
  Open --> HalfOpen: break ends, say 60 s
  HalfOpen --> Closed: probes succeed
  HalfOpen --> Open: probes fail, maybe a longer break
  note right of Open
    Messages wait in the broker
    with delivery counts untouched
  end note
```

**Worked example: PayGate is down from 21:10 to 21:20, without and with a breaker** (illustrative volumes):

| | No breaker | Breaker that pauses the receiver |
|---|---|---|
| 21:10 to 21:11 | Every message fails five times in seconds | 20 failures in 30 s open the breaker. The receiver stops |
| 21:11 to 21:20 | About 40,000 payment commands dead-lettered | The queue grows. Nothing is dead-lettered. A test every 60 s fails quietly |
| 21:20 | PayGate is back. The DLQ is full | The first test works. The breaker closes. The receiver starts again |

> **Boundary check:** pausing the receiver pauses **everything** it does. Say one consumer handles payment captures (PayGate) and refund emails. A PayGate outage now delays the refund emails too. Give each weak dependency its own queue or subscription. Then a breaker can pause just one kind of work.

**Edge cases and exceptions:**

- **The autoscaler works against the breaker.** KEDA (a tool that adds consumers when queues grow) sees the queue grow during the pause and adds replicas (copies). Each new replica starts with a closed breaker and sends a burst of calls to PayGate. Limit the maximum replicas, or share the breaker state.
- **Messages with a short time to live.** Messages still get older in a paused queue. If `defaultMessageTimeToLive` is shorter than a likely outage, messages expire while you wait. Keep `deadLetteringOnMessageExpiration` on, so you keep them as evidence.

> **Mini-challenge:** a teammate suggests an easier fix: "When PayGate fails, just call `Thread.Sleep(60_000)` in the handler, then abandon." Why is this worse than pausing the processor?
>
> <details><summary>Answer</summary>
>
> The sleeping handler holds its lock for a minute. With a 60-second lock, another worker gets the same message while the first one sleeps. Every message being processed blocks a slot in the same way, and delivery counts still go up. Pausing the processor stops receiving cleanly. Messages stay untouched in the broker.
>
> </details>

### Dead-letter queues: the lost-property office

A dead-letter queue (DLQ) is like the lost-property office at an airport. Staff take the suitcase with the broken label off the belt and put it in a room. The belt keeps moving. Later, someone checks the suitcase, finds the owner and sends it on.

Teams often forget that last part. A DLQ only works if:

- **Someone knows a message arrived.** Set an alert on DLQ depth **greater than zero**. Not 100. The normal, healthy number is zero.
- **The message has a label that says why it is there**: a dead-letter reason and error description.
- **A named person owns** each DLQ. "The platform team" is not a name.
- **There is a tested way to send it back.** The replay must keep the message's identity, so later idempotency checks still recognise it.
- **You fix the fault before replay.** If you replay into a broken consumer, the DLQ just fills again and you waste an hour.

> **Watch out!** A DLQ that nobody watches slowly loses data. The messages are not deleted. But nobody will look at them until a customer asks why the order never arrived. Chapter 11 tells that story in full.

**In plain English:** a dead-letter queue is a side shelf for messages you cannot process now. The main line keeps moving, and nothing is thrown away. For example, the Rotterdam pick list waits there with its reason, and the forklifts drive on.

But an airport clears out its lost property after some months. On Service Bus, dead-lettered messages are not cleaned up automatically.

They stay until something receives them (check the current docs for how they count against the entity's size). If you never empty the DLQ, it slowly fills the space your live messages need.

**Worked example: reading one dead letter properly.** At 21:14 the on-call engineer opens the triage (sorting problems) page. They look at one message from `payment-commands/$DeadLetterQueue`:

| Field | Value | What it tells you |
|---|---|---|
| `DeadLetterReason` | `RetriesExhausted` | Our own code gave up, not the broker |
| `DeadLetterErrorDescription` | `HttpRequestException: 503 Service Unavailable` | A dependency was down, so it is safe to replay |
| `qc-idempotency-key` | `QC-61204:capture` (illustrative) | Replay is safe: a second capture will be recognised |
| Enqueued time | 21:12 | It has waited 2 minutes |

The decision: when PayGate is confirmed healthy, replay the whole `RetriesExhausted` group.

> **Boundary check:** a DLQ keeps messages. It does not keep their **meaning over time**. A "capture payment" replayed three days later may find that the authorisation (the hold on the card) has expired. Or the customer may have cancelled the order. Replay must check the current state again. Some dead letters need a person to act, not a replay.

**Edge cases and exceptions:**

- **Every subscription has its own DLQ.** A Service Bus topic with five subscriptions has five dead-letter queues. Set an alert on each one. If not, one team's failures hide behind another team's green dashboard.
- **Transfer dead letters.** Messages that fail during auto-forwarding or inside a transaction can go to a separate transfer DLQ. Watch that one too.

### The wedged partition: skip, park or stop the line?

Kafka adds a problem. A partition is a **log in strict order**. A consumer moves through it with one bookmark (the offset).

Unlike a queue consumer, it cannot "put one record aside" and go on. Say record 4,812 fails forever and you never commit past it. Then **every record after it in that partition waits**. This is what happened to partition 17.

You have three choices. The right one depends on whether order matters for that data:

| Choice | How it works | Use when | Cost |
|---|---|---|---|
| **Park and skip** | Copy the bad record to a DLQ topic, commit past it, carry on | Records do not depend on each other: analytics, notifications, most events | Later records for the same key may be processed before the parked one is fixed |
| **Park the key** | Park the bad record **and every later record with the same key** until someone solves it | Order per key matters: stock levels, account balances | Extra data to keep: a list of blocked keys |
| **Stop the line** | Pause the partition and page a person | Order is essential and wrong data is worse than late data: a financial ledger (money record book) | One bad record stops 1/N of your traffic |

For QuickCart's stock events, "park and skip" is dangerous. Say `StockAdjusted(-1)` is parked and the `StockAdjusted(+50)` behind it is processed. The count is wrong until someone replays. "Park the key" keeps each product's events in order. Other products keep moving.

**In plain English:** in Kafka, one stuck record blocks its whole partition. So decide early what to do: skip it, put it and its related records aside, or stop and ask for help.

**The everyday example:** a one-lane road with a broken-down lorry.

- Tow it to the side and let everyone pass (park and skip).
- Pull over every lorry from the **same transport company**, because their loads must arrive in order. Let other traffic pass (park the key).
- Close the road until the mechanic arrives (stop the line).

In Kafka, the "transport company" is the record key. A badly chosen key makes unrelated records get parked together.

Here is the choice as a flow you can use in a design review:

```mermaid
flowchart TB
  A["A record fails permanently"] --> B{"Does order matter<br/>for this data?"}
  B -->|"no, records are independent"| S["Park and skip<br/>DLQ topic, commit, move on"]
  B -->|"yes, per key"| C{"Is wrong data worse<br/>than late data?"}
  C -->|"no, late is fine"| K["Park the key<br/>block the key, route its later records to retry"]
  C -->|"yes, money or a ledger"| L["Stop the line<br/>pause the partition, page a human"]
```

> **Boundary check:** "park the key" keeps order only if **every** consumer path checks the list of blocked keys. This includes the retry consumers and the replay tool. If one path forgets the check, the wrong order comes back without anyone noticing.

**Edge cases and exceptions:**

- **A very busy key gets parked.** Say the blocked key is a best-selling product. Parking it freezes your most important data. Set alerts on blocked keys by business value, not only by count.
- **Keys blocked for ever.** If nobody removes a block, that key's records wait with no end. Give every block an owner and an alert on its age.

> **Mini-challenge:** choose a way for each Kafka topic:
> (a) `clickstream.v1`, page-view events for analytics;
> (b) `stock.v1`, stock changes per product;
> (c) `ledger.v1`, accounting entries that go to finance.
>
> <details><summary>Answer</summary>
>
> (a) Park and skip. Views do not depend on each other, and a late one does no harm. (b) Park the key. Order per product matters, but freezing one product is better than freezing 1 in 120. (c) Stop the line. A ledger applied in the wrong order is wrong, and it is hard to notice. Finance prefers late data to wrong data.
>
> </details>

### Sagas: when one business action spans many services

Back to Sonu. In the old monolith (one big application), "take payment and reserve stock" was one database transaction. If the reservation failed, the database undid the payment row by itself. **ACID** (the database's all-or-nothing safety rules) did the hard work.

Now Payments and Inventory are separate services with separate databases, joined by messages. There is no shared transaction to undo. (Two-phase commit, a way to commit across systems, is fragile across services and brokers, and mostly not supported. [Chapter 3](#messaging-outbox) explains why.)

A **saga** replaces it. Think of booking a holiday yourself:

1. Book the flight.
2. Book the hotel.
3. Book the hire car.

If there is no hire car, you cannot "undo" the flight booking. Time does not go backwards. Instead, you **cancel** the flight and **cancel** the hotel. Each cancellation is a new action that removes the effect of an earlier one. These are called **compensating actions**.

A saga is a list of local steps. Each step has a compensation, and there is a rule for what happens when a step fails.

Four ideas make sagas work in real life:

**1. Order the steps by how hard they are to undo.** Chris Richardson's names are useful here:

| Step type | Meaning | QuickCart example |
|---|---|---|
| **Compensatable** | A compensating action can undo it | Reserve stock (undo: release stock). Authorise a card (hold the money) (undo: void the hold) |
| **Pivot** | The point of no return. After it works, the saga must finish | Capture the payment |
| **Retriable** | Comes after the pivot. It will surely work in the end if you retry | Confirm the order, send the email, publish to analytics |

QuickCart's first flow captured payment **first**, which is the hardest step to undo. It checked stock **second**. The new design turns this round:

1. Reserve stock.
2. **Authorise** the card (do not capture yet).
3. Wait for the warehouse to confirm.
4. Only then capture.

A failure before the pivot costs only a stock release and a cancelled hold. The customer never even sees it.

**2. Semantic locks (a "busy" flag in your own data).** There is no shared transaction, so others can see a saga's half-finished state. What if Sonu presses "Cancel order" while the saga runs?

The answer is a semantic lock. The order is marked `Pending`, and other actions respect that. A cancel request waits, or goes in a queue, until the saga finishes.

**3. Timeouts.** Some steps wait for something outside, such as the warehouse confirming a pick. A saga must never wait forever. For example, QuickCart gives the warehouse 15 minutes. After that, it cancels the hold on the card and releases the stock.

**4. A state store.** Something must remember "order QC-58817 is at step 3 of 5". This memory must survive crashes, restarts and deploys.

But compensations leave traces. A cancelled hold still shows for a while in Sonu's banking app. A compensation puts the **business** position right. It does not remove the past.

**Sonu's order, again with the new design.** Same laptop, same €1,249, same old stock count:

| Step | Old choreographed flow | Redesigned saga |
|---|---|---|
| 1 | Capture €1,249 | Reserve stock: **fails**, nothing left |
| 2 | Reserve stock: fails | Nothing to undo. The order is marked failed |
| 3 | `StockReservationFailed` goes nowhere | Sonu is told "sold out" within seconds |
| Effect on the customer | €1,249 taken. Order shows "Processing" until Monday | No money moved. A sold-out message and a place on a waiting list |

The new design did not make the stock count correct. It made the **failure** cheap.

> **Boundary check:** a saga gives you all-or-nothing "in the end", and it survives crashes. It does **not give isolation** (hiding unfinished work from others). Between steps, other requests can see and act on half-finished data. For example, a stock report counts a reservation that is about to be released. Semantic locks reduce the harm. They do not give you a database transaction back.

**Edge cases and exceptions:**

- **Steps you cannot undo.** An email, an SMS, or a call to a partner with no cancel API. Put them after the pivot. Or make the compensation a follow-up action ("sorry, please ignore") and accept it.
- **The compensation arrives first.** A `VoidAuthorization` can reach PayGate before a slow `AuthorizePayment` finishes. PayGate voids nothing, and then the authorisation succeeds. Make the compensation save a "voided" marker (a tombstone) that the late step obeys.

### Choreography vs orchestration

There are two ways to run a saga. Think of a dance group and an orchestra.

**Choreography** is the dance group. There is no leader. Each dancer knows: "When she spins, I step left." Each service listens for events, does its part and publishes its own event.

```mermaid
sequenceDiagram
  participant C as Checkout
  participant I as Inventory
  participant P as Payments
  participant W as Warehouse
  C->>I: OrderPlaced
  I->>P: StockReserved
  P->>W: PaymentAuthorized
  W-->>P: PickFailed
  P-->>I: AuthorizationVoided
  I-->>C: StockReleased
  Note over C: Order marked Failed
```

**Orchestration** is the orchestra. A leader, the **orchestrator**, has the full plan. It tells each service what to do and waits for the answer. Then it decides the next step, including compensations.

```mermaid
sequenceDiagram
  participant O as Checkout orchestrator
  participant I as Inventory
  participant P as Payments
  participant W as Warehouse
  O->>I: ReserveStock
  I-->>O: Reserved
  O->>P: AuthorizePayment
  P-->>O: Authorized
  O->>W: ConfirmPick
  W-->>O: PickFailed
  O->>P: VoidAuthorization
  O->>I: ReleaseStock
  Note over O: Order marked Failed
```

| | Choreography | Orchestration |
|---|---|---|
| **Who knows the whole flow?** | Nobody. It is spread across services | The orchestrator |
| **Coupling** (how tied together) | Loose: services only know events | Services know the orchestrator's commands |
| **Adding a step** | Easy to add a listener. Easy to forget a compensation | Change one place |
| **Seeing where order QC-58817 is stuck** | Match up events across services | Ask the orchestrator for its state |
| **Risk** | Missing listeners (the Sonu bug), events that loop | The orchestrator becomes a slow point, or a "god service" (does too much) |
| **Best for** | 2 to 3 steps, simple flows, events many teams want | 4+ steps, compensations, timeouts, money |

Amit doesn't like the row "Risk". "So everybody waits for my team when they need a new step?"

"Yes, that's the price," you say. "Without a leader, the price was 2,914 orders that nobody finished."

> **Aha!** The Sonu bug is the typical choreography failure. A `StockReservationFailed` event was published and nobody listened. In choreography, **a compensation that nobody subscribed to does not exist**. No compiler will warn you.

QuickCart's rule after Black Friday: **an orchestrator runs anything that involves money**. Notifications, analytics and loyalty points stay choreographed. They are retriable steps that many teams use.

But a human conductor cannot fall ill in the middle and restart from bar 212. A software orchestrator can, because it saves its progress (checkpoints). That is why orchestration engines require deterministic code (same input gives the same steps). To resume, they run the plan again from the start.

**Worked example: adding a fraud check to checkout.** Anjali wants a fraud check between authorise and capture:

| | Choreography | Orchestration |
|---|---|---|
| Code changes | Fraud subscribes to `PaymentAuthorized`. Warehouse now listens to `FraudCleared` instead. Payments listens to `FraudRejected` and voids | One new activity call in the orchestrator, and one new compensation |
| Teams involved | Fraud, Warehouse, Payments | Checkout, plus Fraud for its API |
| Risk | Someone forgets the `FraudRejected` listener: the Sonu problem again | The orchestrator team becomes a slow point for changes |

> **Boundary check:** orchestration puts the **flow** in one place, not the **rules**. If the orchestrator starts to decide fraud rules or stock policy, it is a god service. Keep it to step order, timeouts and compensations. Business rules stay in the services.

**Edge cases and exceptions:**

- **A mix is normal.** QuickCart orchestrates checkout. The orchestrator publishes `OrderConfirmed`, and loyalty, email and analytics react by choreography. Orchestrate the core, choreograph the outer parts.
- **Event loops between services.** A reacts to B and B reacts to A, so one bad message goes back and forth. Causation IDs (which message caused this one) in traces show it.

> **Mini-challenge:** the loyalty team wants to give points on a purchase and remove them on a refund. Should loyalty be a step in the checkout orchestrator?
>
> <details><summary>Answer</summary>
>
> No. Points are a retriable reaction to facts (`OrderConfirmed`, `OrderRefunded`). They are not a step that can block or undo a purchase. If loyalty is down, checkout should still work. Keep it choreographed and idempotent on the order ID. It reads events the orchestrator already publishes.
>
> </details>

## How Service Bus, Kafka and RabbitMQ handle it

The three brokers give very different amounts of help. Service Bus counts the tries for you. On Kafka, you count them yourself.

### Counting attempts and stopping the loop

| | Azure Service Bus | Apache Kafka | RabbitMQ |
|---|---|---|---|
| **Who counts tries?** | The broker: `DeliveryCount` on every message | **You**, in your code or headers | The broker, on quorum queues: `x-delivery-limit` and a delivery count |
| **Automatic stop** | `MaxDeliveryCount` (default 10. QuickCart uses 5), then automatic dead-lettering | None. If your code loops, it loops forever | Quorum queues dead-letter or drop after the delivery limit. Classic queues have no limit |
| **The endless-loop risk** | Low. The broker always stops in the end | **High**: a stuck partition | **High** with `requeue: true` on classic queues |

### Delayed retry

| | Azure Service Bus | Apache Kafka | RabbitMQ |
|---|---|---|---|
| **Built-in delay** | **Scheduled messages**: send a copy again with `ScheduledEnqueueTime` | None | None in the core. A plugin exists (check its support status) |
| **The usual method** | Complete the original and schedule a copy. Or hold the lock and back off in-process | **Retry topics**, one per delay: `orders.retry.1m`, `orders.retry.10m` | **TTL queues**: a queue with a message TTL and no consumer. Expired messages dead-letter back to the work queue |
| **What `Abandon` does** | Returns the message **at once**, with no delay. Adds 1 to `DeliveryCount` | n/a | `nack` with requeue returns it at once to the head |
| **Effect on order** | Scheduled copies break strict order unless you use sessions carefully | Retry topics **break order per key** unless you park the key | TTL loops break order |

> **Watch out!** On Service Bus, "abandon and let `MaxDeliveryCount` count" gives five tries **in a few milliseconds**. That is tier 1, not tier 2. It is great for very short problems. It is useless for a two-minute database failover. For real delays you need scheduled messages.

### Dead-lettering

| | Azure Service Bus | Apache Kafka | RabbitMQ |
|---|---|---|---|
| **How it works** | Built in: every queue and subscription has a `$DeadLetterQueue` sub-queue | **Nothing built in.** You create a normal topic and your own rules around it | A **dead-letter exchange** (DLX, where dead messages are routed) that you set up per queue |
| **Why the message is there** | `DeadLetterReason` and `DeadLetterErrorDescription`, set by the broker or by you | Whatever headers you add | The **`x-death` header**: original queue, exchange, routing key, reason, count, time. The most detailed history of the three |
| **Automatic reasons** | Max delivery count exceeded, TTL expired, filter evaluation error, header size | None | Rejected, expired, delivery limit, max length |
| **Replay** | Receive from the DLQ, send again to the queue or topic | Produce again from the DLQ topic (keep the original key!) | Publish again to the original exchange and routing key from `x-death` |
| **Work to build** | Almost none: a drain job (a job that empties the DLQ) | 2–3 weeks: DLQ topic, headers, retry topics, triage tool | Some: DLX, parking queue, retry queues |

Nisha reads the middle column. "Nothing built in. So partition 17 had no side queue at all?"

"No," you say. "On Kafka, a DLQ exists only when somebody has built it. The topic, the headers, the retry topics, and a tool to look inside."

> **Mini-challenge:** someone creates a Kafka DLQ topic with the cluster's default retention (how long data is kept) of 7 days. The team looks at Black Friday's dead letters the next Monday, ten days later. What is left to replay?
>
> <details><summary>Answer</summary>
>
> Nothing. The records were deleted after 7 days, because a Kafka DLQ is a normal topic. Give DLQ topics long retention. Set an alert on the age of the oldest unhandled record.
>
> </details>

### Sagas

| | Azure Service Bus | Apache Kafka | RabbitMQ |
|---|---|---|---|
| **Order per QuickCart order** | **Sessions** (grouped messages handled in order) with `SessionId = orderId` | Partition key = `orderId` | Single active consumer, or the consistent-hash exchange plugin |
| **Saga state** | **Session state**: a small piece of data the broker keeps per session, so a restarted worker continues mid-saga | An outside store: a database, or Kafka Streams state stores | An outside store |
| **Timeouts** | **Scheduled messages**: "remind me in 15 minutes" is one call | None built in: a scheduler service or a retry-topic method | TTL method or plugin |
| **"Complete + send next command" as one step** | **Transactions**: complete the received message and send the next one together, or neither | Kafka transactions for read-process-write inside Kafka | No transactions across queues |
| **Verdict** | The best built-in fit for orchestrated sagas | Great for choreography at very large scale. You build the orchestration yourself | It works. Most teams add an orchestration library |

> **Aha!** On Azure, serious sagas usually run on an **orchestration engine** above the broker (Durable Functions, Dapr Workflow, or a library like MassTransit). The broker carries the commands and events. Service Bus sessions work well as an engine for simple flows. They are the one broker feature that seems made for sagas.

> **Boundary check:** Service Bus transactions make "complete this message and send the next command" one step **inside one namespace** (your Service Bus account space). They do not include your database, PayGate or a second namespace. The saga still needs idempotent steps.

### The verdict for QuickCart

| Workload | Poison strategy | Saga strategy |
|---|---|---|
| Checkout and payments (Service Bus) | Classify → tier 1 in-process → tier 2 scheduled re-send → DLQ. Consumer circuit breaker on PayGate | **Orchestrated** with Durable Functions. Commands go over Service Bus |
| Inventory and clickstream (Kafka) | Limited in-process retry → retry topics → DLQ topic. **Park the key** for stock events | Choreographed events, no money involved |
| Warehouse (NorthStar RabbitMQ) | `requeue: false` everywhere. TTL retry tiers. DLX to a parking queue. `x-delivery-limit` as a safety net | The warehouse sends pick confirmation back to the checkout orchestrator as an event |

Arjun, NorthStar's last platform engineer, reads the last row twice. "`requeue: false` everywhere? Then the next bad pick list is gone."

"It goes to the parking queue," Suresh says. "One pick list waits there for you. The other nineteen go on."

## The Azure and C# implementation

You classify errors, settle messages, pause consumers, replay safely and build a checkout saga.

> [!WARNING]
> Replay dead-letter messages at a limited speed. A fast replay can cause a second outage.

### Azure architecture at a glance

Follow one message from the consumer. It can come back later, go to the side, or start a checkout saga. Every box with an icon is a real Azure service, shown with Microsoft's official architecture icon. Click **Enlarge** to see it full screen.

```mermaid
flowchart TB
  T["Service Bus<br/>topic: orders"] --> C["Consumer<br/>Container Apps"]
  C -->|"transient error"| R["Scheduled retry<br/>Service Bus scheduled message"]
  R --> T
  C -->|"permanent error"| DLQ["Service Bus<br/>dead-letter queue"]
  DLQ --> TRI["Triage and replay job<br/>Azure Functions"]
  TRI -->|"rate-limited replay"| T
  C -->|"multi-step checkout"| ORC["Checkout saga<br/>Durable Functions"]
  ORC --> INV["Inventory<br/>Azure SQL"]
  ORC --> ST["Saga state<br/>Cosmos DB"]
  DLQ -.-> MON["Azure Monitor<br/>alert when the DLQ is above zero"]
```

> All code here is **the general shape only: check names against the package version you install** (`Azure.Messaging.ServiceBus`, `Confluent.Kafka`, `RabbitMQ.Client` 7.x, `Polly` 8.x, `Microsoft.Azure.Functions.Worker.Extensions.DurableTask`).

### 1. Classify once, use everywhere

**The steps in plain English:**

1. Every consumer, on every broker, sends its errors through one classifier.
2. The classifier gives one of four answers: **Transient**, **Permanent**, **Configuration** or **Unknown**.
3. Transient and Unknown are retried. Unknown has a stricter limit.
4. Permanent goes straight to the DLQ, with the reason.
5. Configuration **pauses the consumer** and pages (calls) someone. It does not use up the waiting messages.

```csharp
public enum FailureKind { Transient, Permanent, Configuration, Unknown }

public static class FailureClassifier
{
    public static FailureKind Classify(Exception ex) => ex switch
    {
        // It will never parse. Retrying is five wasted deliveries.
        JsonException or FormatException                   => FailureKind.Permanent,
        UnknownMessageTypeException                         => FailureKind.Permanent,
        PaymentDeclinedException or ProductDiscontinuedException
                                                            => FailureKind.Permanent,

        // The downstream told us the request itself is wrong.
        HttpRequestException { StatusCode: HttpStatusCode.BadRequest
                                        or HttpStatusCode.NotFound
                                        or HttpStatusCode.UnprocessableEntity }
                                                            => FailureKind.Permanent,

        // Every message will fail until a human fixes a credential or a role.
        HttpRequestException { StatusCode: HttpStatusCode.Unauthorized
                                        or HttpStatusCode.Forbidden }
                                                            => FailureKind.Configuration,
        Azure.RequestFailedException { Status: 401 or 403 } => FailureKind.Configuration,
        AuthenticationFailedException                       => FailureKind.Configuration,

        // Timing problems: the next attempt will probably work.
        TimeoutException or TaskCanceledException           => FailureKind.Transient,
        HttpRequestException { StatusCode: HttpStatusCode.TooManyRequests
                                        or HttpStatusCode.ServiceUnavailable
                                        or HttpStatusCode.BadGateway
                                        or HttpStatusCode.GatewayTimeout }
                                                            => FailureKind.Transient,
        HttpRequestException { StatusCode: null }          => FailureKind.Transient, // connection-level
        SqlException sql when SqlTransientCodes.Contains(sql.Number)
                                                            => FailureKind.Transient,
        BrokenCircuitException                              => FailureKind.Transient,

        _                                                   => FailureKind.Unknown,
    };

    // Deadlock, failover in progress, service busy. Extend from your own incidents.
    private static readonly HashSet<int> SqlTransientCodes = [1205, 40197, 40501, 40613, 49918, 49919, 49920];
}
```

> **Try this yourself:** search your consumers for `catch (Exception)`. Each one is a classification decision that someone did not make. Send them all through one classifier, and you will find bugs in one afternoon.

### 2. Service Bus: settle deliberately, with real delayed retry

**The steps in plain English** (to settle a message means to tell the broker what to do with it):

1. Receive in **PeekLock** (lock the message, delete it only when you say so) with `AutoCompleteMessages = false`. Then you make every decision yourself.
2. Run the handler inside a short **tier 1** pipeline: up to 3 tries with jittered backoff, all well inside the lock time.
3. If it still fails, classify the error:
   - **Permanent** → dead-letter with a reason.
   - **Configuration** → abandon the message (it goes back safely) and pause the consumer (section 3).
   - **Transient or Unknown** → **tier 2**: send a copy scheduled for later, then complete the original. Read the try number from an application property. After the last tier, dead-letter it.
4. If the queue has duplicate detection (the broker drops repeated IDs) turned on, give the copy a **new MessageId**. Put the business idempotency key in the message, so the handler still knows it is a repeat.

```csharp
public sealed class PaymentCommandHandler(
    ServiceBusClient client,
    IPaymentService payments,
    IIdempotencyStore idempotency,
    ConsumerPause pause,
    ILogger<PaymentCommandHandler> log)
{
    private const string Queue = "payment-commands";

    // Tier 2 delays. Four steps covers about half an hour of trouble.
    private static readonly TimeSpan[] DelayedRetries =
        [TimeSpan.FromSeconds(10), TimeSpan.FromMinutes(1), TimeSpan.FromMinutes(5), TimeSpan.FromMinutes(20)];

    private readonly ServiceBusSender _sender = client.CreateSender(Queue);

    // Tier 1: short, jittered, finishes far inside a 60-second lock.
    private readonly ResiliencePipeline _tier1 = new ResiliencePipelineBuilder()
        .AddRetry(new RetryStrategyOptions
        {
            MaxRetryAttempts = 2,                    // 3 attempts in total
            Delay = TimeSpan.FromMilliseconds(200),
            BackoffType = DelayBackoffType.Exponential,
            UseJitter = true,
            ShouldHandle = new PredicateBuilder().Handle<Exception>(
                ex => FailureClassifier.Classify(ex) is FailureKind.Transient),
        })
        .AddTimeout(TimeSpan.FromSeconds(10))       // per attempt
        .Build();

    public async Task HandleAsync(ProcessMessageEventArgs args)
    {
        var msg = args.Message;
        var ct = args.CancellationToken;

        // The BUSINESS key: survives copies, replays and new MessageIds.
        var businessKey = msg.ApplicationProperties.TryGetValue("qc-idempotency-key", out var k)
            ? (string)k : msg.MessageId;

        try
        {
            if (await idempotency.AlreadyProcessedAsync(businessKey, ct))
            {
                await args.CompleteMessageAsync(msg, ct);
                return;
            }

            var command = msg.Body.ToObjectFromJson<CapturePayment>()
                          ?? throw new JsonException("Empty body");

            await _tier1.ExecuteAsync(async token =>
            {
                await payments.CaptureAsync(command, token);
                await idempotency.MarkProcessedAsync(businessKey, token);
            }, ct);

            await args.CompleteMessageAsync(msg, ct);
        }
        catch (Exception ex)
        {
            switch (FailureClassifier.Classify(ex))
            {
                case FailureKind.Permanent:
                    log.LogWarning(ex, "Permanent failure on {Key}; dead-lettering", businessKey);
                    await args.DeadLetterMessageAsync(msg,
                        deadLetterReason: ex.GetType().Name,
                        deadLetterErrorDescription: Truncate(ex.Message, 1024),
                        cancellationToken: ct);
                    break;

                case FailureKind.Configuration:
                    // Do NOT burn the backlog. Put it back and stop receiving.
                    log.LogCritical(ex, "Configuration failure; pausing {Queue}", Queue);
                    await args.AbandonMessageAsync(msg, cancellationToken: ct);
                    pause.Request(TimeSpan.FromMinutes(5), reason: "configuration");
                    break;

                default:
                    await ScheduleDelayedRetryAsync(args, businessKey, ex, ct);
                    break;
            }
        }
    }

    private async Task ScheduleDelayedRetryAsync(
        ProcessMessageEventArgs args, string businessKey, Exception ex, CancellationToken ct)
    {
        var msg = args.Message;
        var attempt = msg.ApplicationProperties.TryGetValue("qc-retry-attempt", out var a)
            ? Convert.ToInt32(a) : 0;

        if (attempt >= DelayedRetries.Length)
        {
            await args.DeadLetterMessageAsync(msg,
                deadLetterReason: "RetriesExhausted",
                deadLetterErrorDescription: $"{ex.GetType().Name}: {Truncate(ex.Message, 900)}",
                cancellationToken: ct);
            return;
        }

        var delay = FullJitter(DelayedRetries[attempt]);

        // The copy constructor keeps body, subject, correlation id and properties.
        var copy = new ServiceBusMessage(msg)
        {
            // New id, so duplicate detection does not silently swallow the retry.
            MessageId = $"{businessKey}:retry:{attempt + 1}",
            ScheduledEnqueueTime = DateTimeOffset.UtcNow + delay,
        };
        copy.ApplicationProperties["qc-retry-attempt"] = attempt + 1;
        copy.ApplicationProperties["qc-idempotency-key"] = businessKey;
        copy.ApplicationProperties["qc-last-error"] = Truncate(ex.GetType().Name, 128);

        // Send first, then complete. If the complete fails, the worst case is a
        // duplicate, which the idempotency check above absorbs.
        await _sender.SendMessageAsync(copy, ct);
        await args.CompleteMessageAsync(msg, ct);

        log.LogInformation("Retry {Attempt} for {Key} scheduled in {Delay}", attempt + 1, businessKey, delay);
    }

    private static TimeSpan FullJitter(TimeSpan cap) =>
        TimeSpan.FromMilliseconds(Random.Shared.NextDouble() * cap.TotalMilliseconds);

    private static string Truncate(string s, int max) => s.Length <= max ? s : s[..max];
}
```

> **Watch out!** Delayed retries on Service Bus have two hidden traps.
> 1. **Duplicate detection removes retries.** Say `requiresDuplicateDetection` is on and you send again with the **same** MessageId inside the detection window. The broker accepts the send and then drops the message without telling you. Your retry is gone. Use a new MessageId and carry the business key separately, as above.
> 2. **Send + complete is not one step.** If you need that, Service Bus supports transactions for "complete this message and send that one" inside a namespace. It is worth it for payment commands. For most handlers, idempotency is cheaper.

### 3. A consumer circuit breaker that pauses the processor

**The steps in plain English:**

1. Put calls to the weak dependency (PayGate) inside a Polly circuit breaker.
2. When the breaker **opens**, do not keep receiving and failing. Tell a supervisor (a separate controlling task) to **stop the processor**.
3. The supervisor stops receiving, waits for the break to end, then **starts** the processor again. The breaker is now half-open, so the first few messages are tests.
4. Never stop the processor from **inside** a message handler. `StopProcessingAsync` waits for running handlers to finish, including the one that called it. That is a deadlock (both wait for ever).

```csharp
// The breaker around PayGate. Shared by all handlers in the process.
public static class PayGatePipeline
{
    public static ResiliencePipeline Build(ConsumerPause pause) => new ResiliencePipelineBuilder()
        .AddCircuitBreaker(new CircuitBreakerStrategyOptions
        {
            FailureRatio = 0.5,                        // half the calls failing...
            MinimumThroughput = 20,                    // ...over at least 20 calls...
            SamplingDuration = TimeSpan.FromSeconds(30),
            BreakDuration = TimeSpan.FromSeconds(60),  // ...stop for a minute.
            ShouldHandle = new PredicateBuilder().Handle<Exception>(
                ex => FailureClassifier.Classify(ex) is FailureKind.Transient),
            OnOpened = args =>
            {
                pause.Request(args.BreakDuration, reason: "paygate-circuit-open");
                return default;
            },
        })
        .AddTimeout(TimeSpan.FromSeconds(5))
        .Build();
}

// Stops and restarts the processor OUTSIDE the handler, so nothing deadlocks.
public sealed class ConsumerPause(ServiceBusProcessor processor, ILogger<ConsumerPause> log) : BackgroundService
{
    private readonly Channel<(TimeSpan Duration, string Reason)> _requests =
        Channel.CreateBounded<(TimeSpan, string)>(new BoundedChannelOptions(1)
        {
            FullMode = BoundedChannelFullMode.DropWrite,   // one pause at a time is enough
        });

    public void Request(TimeSpan duration, string reason) => _requests.Writer.TryWrite((duration, reason));

    protected override async Task ExecuteAsync(CancellationToken ct)
    {
        await foreach (var (duration, reason) in _requests.Reader.ReadAllAsync(ct))
        {
            log.LogWarning("Pausing {Entity} for {Duration} ({Reason})", processor.EntityPath, duration, reason);

            await processor.StopProcessingAsync(ct);   // in-flight handlers finish first
            await Task.Delay(duration, ct);            // messages wait safely in the broker
            await processor.StartProcessingAsync(ct);  // half-open: the next calls are probes

            log.LogInformation("Resumed {Entity}", processor.EntityPath);
        }
    }
}
```

> **Aha!** Before, ten minutes of PayGate outage meant 40,000 dead-lettered payments and a long night of replays. With the pause, the queue grows for ten minutes and then empties. No DLQ, no replay, no person needed.

On Kafka, the same idea uses `consumer.Pause(assignment)` and `consumer.Resume(assignment)`. You **must keep calling `Consume`** while paused. It returns nothing, but it keeps you in the group. On RabbitMQ, cancel the consumer with `BasicCancelAsync` and subscribe again after the break.

### 4. The Service Bus DLQ drain and replay job

**The steps in plain English:**

1. Open a receiver on `<entity>/$DeadLetterQueue` in PeekLock mode. Look before you act.
2. Group messages by `DeadLetterReason`. Each reason has a rule:
   - **Transient and now fixed** (the outage is over, or the bug fix is deployed): replay.
   - **Broken for good**: save the original bytes to Blob Storage (file storage), then complete.
   - **Unknown**: leave it and tell a person.
3. Replay **with a speed limit**. 12,000 messages replayed at full speed are a new Black Friday.
4. Replay a copy that keeps the **business idempotency key** (and a new MessageId if duplicate detection is on), plus a replay counter. If a message was already replayed twice, never replay it automatically again.
5. Complete the DLQ copy **only after** the replay send works.
6. Send metrics: DLQ depth, **age of the oldest message**, and counts of replayed and archived messages.

This shows where each dead-lettered message can end up:

```mermaid
stateDiagram-v2
  state "Grouped by reason" as Triaged
  state "Left for a human" as Human
  [*] --> DeadLettered
  DeadLettered --> Triaged: drain job reads in PeekLock
  Triaged --> Replayed: replayable reason, fewer than 2 replays
  Triaged --> Archived: permanently broken reason
  Triaged --> Human: unknown reason, or replayed twice already
  Human --> DeadLettered: abandoned and logged
  Replayed --> [*]: rate-limited copy sent, then DLQ copy completed
  Archived --> [*]: bytes saved to Blob Storage, then completed
```

```csharp
public sealed class DeadLetterReplayJob(
    ServiceBusClient client,
    BlobContainerClient archive,
    ILogger<DeadLetterReplayJob> log)
{
    private static readonly HashSet<string> ReplayableReasons =
        ["MaxDeliveryCountExceeded", "RetriesExhausted", "TimeoutException", "HttpRequestException"];

    private static readonly HashSet<string> ArchiveReasons =
        ["JsonException", "UnknownMessageTypeException", "PaymentDeclinedException"];

    public async Task<ReplayReport> RunAsync(string entity, int max, CancellationToken ct)
    {
        await using var receiver = client.CreateReceiver(
            ServiceBusReceiver.FormatDeadLetterPath(entity),
            new ServiceBusReceiverOptions { ReceiveMode = ServiceBusReceiveMode.PeekLock });
        await using var sender = client.CreateSender(entity);

        // At most 50 replays a second: gentle on the consumer we just fixed.
        using var limiter = new TokenBucketRateLimiter(new TokenBucketRateLimiterOptions
        {
            TokenLimit = 50, TokensPerPeriod = 50, ReplenishmentPeriod = TimeSpan.FromSeconds(1),
            QueueLimit = 1000, QueueProcessingOrder = QueueProcessingOrder.OldestFirst,
        });

        var report = new ReplayReport();
        foreach (var dead in await receiver.ReceiveMessagesAsync(max, TimeSpan.FromSeconds(5), ct))
        {
            var reason = dead.DeadLetterReason ?? "Unknown";
            report.Observe(reason, dead.EnqueuedTime);

            var replays = dead.ApplicationProperties.TryGetValue("qc-replay-count", out var r)
                ? Convert.ToInt32(r) : 0;

            if (ReplayableReasons.Contains(reason) && replays < 2)
            {
                using var lease = await limiter.AcquireAsync(1, ct);

                var copy = new ServiceBusMessage(dead)
                {
                    MessageId = $"{dead.MessageId}:replay:{replays + 1}",
                };
                copy.ApplicationProperties["qc-replay-count"] = replays + 1;
                copy.ApplicationProperties["qc-replayed-at"] = DateTimeOffset.UtcNow.ToString("O");
                copy.ApplicationProperties["qc-original-reason"] = reason;
                copy.ApplicationProperties.Remove("qc-retry-attempt");   // fresh retry budget

                await sender.SendMessageAsync(copy, ct);
                await receiver.CompleteMessageAsync(dead, ct);      // only after the send
                report.Replayed++;
            }
            else if (ArchiveReasons.Contains(reason))
            {
                await archive.UploadBlobAsync(
                    $"{entity}/{DateTime.UtcNow:yyyy/MM/dd}/{dead.MessageId}.json",
                    dead.Body, ct);
                await receiver.CompleteMessageAsync(dead, ct);
                report.Archived++;
            }
            else
            {
                await receiver.AbandonMessageAsync(dead, cancellationToken: ct);
                report.LeftForHumans++;
                log.LogWarning("DLQ {Entity}: {Reason} on {Id} needs a human", entity, reason, dead.MessageId);
            }
        }
        return report;   // emit depth, oldest age, replayed, archived as metrics
    }
}
```

> **Watch out!** The job never replays on a timer "just in case". **Never replay automatically without checking.** A person runs the job after someone confirms the cause is fixed. It runs on a schedule only for reasons you have proved fix themselves. One example is `MaxDeliveryCountExceeded` from a known dependency outage that has since ended.

**A DLQ triage view.** QuickCart's on-call engineers got tired of reading raw messages. So Suresh's team built a small internal page. It gets its data from the drain job's dry-run mode (it reads but changes nothing):

| Entity | Reason | Count | Oldest | Owner | Actions |
|---|---|---|---|---|---|
| payment-commands | RetriesExhausted | 1,204 | 42 min | Payments (Anjali) | Replay group · Archive group · Sample 5 |
| order-events/inventory | FilterEvaluationExceptionOccurred | 310 | 6 min | Platform (Suresh) | Fix filter first · Replay group |
| invoice-requests | JsonException | 3 | 2 days | Checkout (Amit) | Archive · Open ticket |

Grouping by reason turns "12,000 frightening messages" into "three problems, each with an owner".

### 5. Kafka: retry topics, a DLQ topic and "park the key"

**The steps in plain English:**

1. The main consumer tries each record with a short in-process retry.
2. On a transient failure, write the record to the **first retry topic** (`stock.v1.retry-1m`). Add headers: try number, "not before" time, original topic, partition and offset, and the reason. Then commit past it.
3. On a permanent failure, write it to the **DLQ topic** (`stock.v1.dlq`). Keep the **original key and original bytes**, and add reason headers. Commit past it.
4. A retry consumer for each tier reads its topic. If a record's "not before" time is in the future, it **pauses that partition** and moves back to the record. It continues when the time comes. It keeps polling (asking for data) the whole time.
5. Where order per key matters (stock), keep a **list of blocked keys**. When a key's record goes to retry or DLQ, block the key. Every later record with that key goes the same retry way, so it stays behind the earlier one. Unblock when the parked record is solved.

```csharp
public sealed class StockEventConsumer(
    IConsumer<string, byte[]> consumer,
    IProducer<string, byte[]> producer,
    IBlockedKeys blockedKeys,
    IStockService stock,
    ILogger<StockEventConsumer> log) : BackgroundService
{
    private const string Topic = "stock.v1";
    private const string FirstRetry = "stock.v1.retry-1m";
    private const string Dlq = "stock.v1.dlq";

    protected override async Task ExecuteAsync(CancellationToken ct)
    {
        consumer.Subscribe(Topic);
        while (!ct.IsCancellationRequested)
        {
            var record = consumer.Consume(TimeSpan.FromMilliseconds(500));
            if (record is null) continue;

            // Step 5: a blocked key's later records queue up behind the parked one.
            if (await blockedKeys.IsBlockedAsync(record.Message.Key, ct))
            {
                await ForwardAsync(record, FirstRetry, "key-blocked", attempt: 0, ct);
                consumer.StoreOffset(record);
                continue;
            }

            try
            {
                await RetryInProcessAsync(() => stock.ApplyAsync(record.Message.Value, ct), ct);
            }
            catch (Exception ex) when (FailureClassifier.Classify(ex) is FailureKind.Permanent)
            {
                await blockedKeys.BlockAsync(record.Message.Key, ct);
                await ForwardAsync(record, Dlq, ex.GetType().Name, attempt: 0, ct);
            }
            catch (Exception ex)
            {
                await blockedKeys.BlockAsync(record.Message.Key, ct);
                await ForwardAsync(record, FirstRetry, ex.GetType().Name, attempt: 1, ct);
            }

            // EnableAutoOffsetStore = false + store after handling: commit never runs ahead of work.
            consumer.StoreOffset(record);
        }
    }

    private async Task ForwardAsync(ConsumeResult<string, byte[]> r, string topic, string reason, int attempt, CancellationToken ct)
    {
        var headers = new Headers();
        foreach (var h in r.Message.Headers) headers.Add(h);
        headers.Add("qc-reason", Encoding.UTF8.GetBytes(reason));
        headers.Add("qc-attempt", BitConverter.GetBytes(attempt));
        headers.Add("qc-not-before", Encoding.UTF8.GetBytes(DateTimeOffset.UtcNow.AddMinutes(1).ToString("O")));
        headers.Add("qc-origin", Encoding.UTF8.GetBytes(r.TopicPartitionOffset.ToString()));

        // Original key (so replay keeps order) and ORIGINAL bytes (never re-serialised).
        await producer.ProduceAsync(topic, new Message<string, byte[]>
        {
            Key = r.Message.Key, Value = r.Message.Value, Headers = headers,
        }, ct);
    }

    private static async Task RetryInProcessAsync(Func<Task> work, CancellationToken ct)
    {
        for (var attempt = 1; ; attempt++)
        {
            try { await work(); return; }
            catch (Exception ex) when (attempt < 3 && FailureClassifier.Classify(ex) is FailureKind.Transient)
            {
                // Keep the total far below max.poll.interval.ms.
                await Task.Delay(TimeSpan.FromMilliseconds(Random.Shared.Next(0, 200 << attempt)), ct);
            }
        }
    }
}
```

The main idea of the retry-tier consumer is "pause, don't sleep":

```csharp
// Inside the retry consumer's loop, for a record whose time hasn't come yet:
var notBefore = DateTimeOffset.Parse(Header(record, "qc-not-before"));
if (notBefore > DateTimeOffset.UtcNow)
{
    consumer.Pause([record.TopicPartition]);
    consumer.Seek(record.TopicPartitionOffset);      // re-read this record later
    _resumeAt[record.TopicPartition] = notBefore;    // a timer calls Resume when due
    continue;                                        // keep polling: Consume returns null for paused partitions
}
```

> **Watch out!** **Retry topics alone break order per key.** Record 10 for product P-88 goes to the retry topic. Record 11 for P-88 works on the main topic. Then record 10 is applied **after** it. For stock counts, this makes the data wrong. The list of blocked keys makes retry topics safe for ordered data. If you cannot afford that list, use "stop the line" for that topic instead.

**Nisha's emergency steps** for a stuck partition, from the night of partition 17:

1. Find the offset. The consumer logs `TopicPartitionOffset` with every failure.
2. Save the record into a file: `kafka-console-consumer.sh --partition 17 --offset 4812 --max-messages 1`.
3. Write that exact record to the DLQ topic with a reason header.
4. **Stop the consumers** in that group. You can only reset offsets when the group is empty.
5. `kafka-consumer-groups.sh --reset-offsets --to-offset 4813 --topic stock.v1:17 --group inventory --execute`.
6. Start the consumers and watch the lag go down.

The next day, deploy the code above, so these steps are never needed again.

**Edge case:** writing to the DLQ fails. If the write to `stock.v1.dlq` fails and you commit anyway, the record is lost. Commit only after the DLQ write is confirmed with `acks=all` (all copies saved).

### 6. RabbitMQ: TTL retry tiers, a DLX and `x-death`

**The steps in plain English:**

1. Create the work queue as a **quorum queue** with a dead-letter exchange and an `x-delivery-limit` as the broker's safety net.
2. Create one **retry queue for each delay** (10 s, 1 min, 10 min). Each has a fixed TTL and **no consumer**. When the TTL ends, RabbitMQ dead-letters the message straight back to the work queue.
3. On a transient failure, the consumer **publishes a copy** to the right retry tier with a retry-count header. It waits for the publisher confirm (the broker says "saved"), then **acks** (confirms) the original.
4. On a permanent failure or no retries left, `nack` (reject) with **`requeue: false`**. The DLX then sends it to a parking queue.
5. Check the parking queue by reading `x-death`. It records the original queue, exchange, routing key, reason and count.

Here is the whole layout, including the way back from each retry queue:

```mermaid
flowchart LR
  pub["Publisher"] --> wx["warehouse<br/>topic exchange"]
  wx --> work["pick-lists<br/>quorum queue"]
  work --> cons["Pick-list worker"]
  cons -->|"transient, publish copy then ack"| rx["warehouse.retry<br/>direct exchange"]
  rx --> r10["pick-lists.retry.10s"]
  rx --> r1m["pick-lists.retry.1m"]
  rx --> r10m["pick-lists.retry.10m"]
  r10 -.->|"TTL expires"| work
  r1m -.->|"TTL expires"| work
  r10m -.->|"TTL expires"| work
  cons -->|"permanent, nack with requeue false"| dlx["warehouse.dlx<br/>fanout exchange"]
  work -.->|"delivery limit 5 reached"| dlx
  dlx --> park["pick-lists.parked"]
```

```csharp
public static class WarehouseTopology
{
    public static async Task DeclareAsync(IChannel ch, CancellationToken ct)
    {
        await ch.ExchangeDeclareAsync("warehouse", ExchangeType.Topic, durable: true, cancellationToken: ct);
        await ch.ExchangeDeclareAsync("warehouse.dlx", ExchangeType.Fanout, durable: true, cancellationToken: ct);
        await ch.ExchangeDeclareAsync("warehouse.retry", ExchangeType.Direct, durable: true, cancellationToken: ct);

        // Step 1: the work queue.
        await ch.QueueDeclareAsync("pick-lists", durable: true, exclusive: false, autoDelete: false,
            arguments: new Dictionary<string, object?>
            {
                ["x-queue-type"] = "quorum",
                ["x-dead-letter-exchange"] = "warehouse.dlx",
                ["x-delivery-limit"] = 5,                    // backstop if code forgets
                ["x-dead-letter-strategy"] = "at-least-once", // don't lose messages while dead-lettering
                ["x-overflow"] = "reject-publish",           // required by at-least-once dead-lettering
            }, cancellationToken: ct);
        await ch.QueueBindAsync("pick-lists", "warehouse", "pick.#", cancellationToken: ct);

        // Step 2: one queue per delay. Per-QUEUE TTL, not per-message TTL.
        foreach (var (tier, ttlMs) in new[] { ("10s", 10_000), ("1m", 60_000), ("10m", 600_000) })
        {
            var name = $"pick-lists.retry.{tier}";
            await ch.QueueDeclareAsync(name, durable: true, exclusive: false, autoDelete: false,
                arguments: new Dictionary<string, object?>
                {
                    ["x-queue-type"] = "quorum",
                    ["x-message-ttl"] = ttlMs,
                    ["x-dead-letter-exchange"] = "",               // the default exchange...
                    ["x-dead-letter-routing-key"] = "pick-lists",  // ...straight back to work
                }, cancellationToken: ct);
            await ch.QueueBindAsync(name, "warehouse.retry", tier, cancellationToken: ct);
        }

        // Step 4: where the truly broken ones rest.
        await ch.QueueDeclareAsync("pick-lists.parked", durable: true, exclusive: false, autoDelete: false,
            arguments: new Dictionary<string, object?> { ["x-queue-type"] = "quorum" }, cancellationToken: ct);
        await ch.QueueBindAsync("pick-lists.parked", "warehouse.dlx", "", cancellationToken: ct);
    }
}
```

This is the decision inside the consumer:

```csharp
catch (Exception ex)
{
    var kind = FailureClassifier.Classify(ex);
    var retries = ReadRetryCount(ea.BasicProperties);   // our own header, not x-death

    if (kind is FailureKind.Transient or FailureKind.Unknown && retries < 3)
    {
        var tier = retries switch { 0 => "10s", 1 => "1m", _ => "10m" };
        await RepublishAsync(channel, ea, exchange: "warehouse.retry", routingKey: tier,
                             retryCount: retries + 1, ct);     // waits for the publisher confirm
        await channel.BasicAckAsync(ea.DeliveryTag, multiple: false, ct);   // only now
    }
    else
    {
        // Permanent, or out of retries. requeue: false is the entire point.
        await channel.BasicNackAsync(ea.DeliveryTag, multiple: false, requeue: false, ct);
    }
}
```

> **Watch out!** Three RabbitMQ details often cause trouble:
> 1. **Per-message TTL only expires at the head of the queue.** A 10-minute message in front of a 10-second message holds it back. So each delay gets **its own queue** with a TTL for the whole queue.
> 2. **By default, quorum queues dead-letter "at most once".** If a broker node fails at the wrong moment, the message can be lost. `x-dead-letter-strategy: at-least-once` (needs `x-overflow: reject-publish`) closes this gap.
> 3. **The broker manages `x-death`, and its exact shape has changed between versions.** Read it carefully when you check messages. Keep your **own** retry counter for decisions, as above.

### 7. The checkout saga with Durable Functions

QuickCart rebuilt checkout as an **orchestrated** saga on Durable Functions (Azure Functions that remember their progress). The orchestrator is normal C#. Its progress is saved automatically. If the host restarts, it replays the history and continues from the last finished step. Commands and events still go over Service Bus.

**The steps in plain English:**

1. `OrderPlaced` arrives on Service Bus. A starter function begins an orchestration. Its **instance ID is the order ID**, so a duplicate `OrderPlaced` cannot start a second saga.
2. **Reserve stock.** Put the compensation "release stock" on a stack (last in, first out list).
3. **Authorise** the card (do not capture). Add "void authorisation".
4. **Wait for the warehouse** to confirm the pick, with a **15-minute timeout**.
5. **Capture** the payment. This is the **pivot**. After it, only retriable steps remain.
6. Confirm the order and publish `OrderConfirmed` (retriable).
7. If any step **before the pivot** fails or times out, run all compensations in reverse order. Then mark the order failed and tell the customer.
8. Compensations are idempotent and retried. If one still fails, put it on a **compensation-failed** queue for a person. It is money, so it must never disappear without anyone knowing.

The same saga as states, with the pivot and the compensation path:

```mermaid
stateDiagram-v2
  state "Reserve stock" as Reserving
  state "Authorise the card" as Authorising
  state "Wait for the warehouse" as AwaitingPick
  state "Capture payment, the pivot" as Capturing
  state "Confirm the order" as Confirming
  state "Run compensations in reverse" as Compensating
  state "Order marked failed" as Failed
  [*] --> Reserving: OrderPlaced starts one saga per order
  Reserving --> Authorising: stock reserved
  Authorising --> AwaitingPick: authorised, not captured
  AwaitingPick --> Capturing: pick confirmed
  Capturing --> Confirming: payment captured
  Confirming --> [*]: OrderConfirmed published
  Reserving --> Failed: reservation fails, nothing to undo
  Authorising --> Compensating: authorisation fails
  AwaitingPick --> Compensating: pick failed or 15-minute timeout
  Capturing --> Compensating: capture fails
  Compensating --> Failed: void, then release, failures parked
  Failed --> [*]: customer told
```

```csharp
public static class CheckoutSaga
{
    private static readonly TaskOptions Retry = TaskOptions.FromRetryPolicy(new RetryPolicy(
        maxNumberOfAttempts: 4,
        firstRetryInterval: TimeSpan.FromSeconds(2),
        backoffCoefficient: 2.0));

    // Step 1: idempotent start. One order, one saga, however many times the event arrives.
    [Function(nameof(StartCheckout))]
    public static async Task StartCheckout(
        [ServiceBusTrigger("checkout-requests", Connection = "ServiceBus")] OrderPlaced evt,
        [DurableClient] DurableTaskClient client)
    {
        var instanceId = $"checkout-{evt.OrderId}";
        if (await client.GetInstanceAsync(instanceId) is null)
        {
            await client.ScheduleNewOrchestrationInstanceAsync(
                nameof(RunCheckout), evt, new StartOrchestrationOptions { InstanceId = instanceId });
        }
    }

    [Function(nameof(RunCheckout))]
    public static async Task<CheckoutOutcome> RunCheckout(
        [OrchestrationTrigger] TaskOrchestrationContext ctx)
    {
        var order = ctx.GetInput<OrderPlaced>()!;
        var log = ctx.CreateReplaySafeLogger(nameof(RunCheckout));
        var compensations = new Stack<Func<Task>>();

        try
        {
            // Step 2.
            await ctx.CallActivityAsync(nameof(Activities.ReserveStock), order, Retry);
            compensations.Push(() => ctx.CallActivityAsync(nameof(Activities.ReleaseStock), order, Retry));

            // Step 3: authorise, don't capture yet.
            var auth = await ctx.CallActivityAsync<PaymentAuthorization>(
                nameof(Activities.AuthorizePayment), order, Retry);
            compensations.Push(() => ctx.CallActivityAsync(nameof(Activities.VoidAuthorization), auth, Retry));

            // Step 4: wait for the warehouse, but never forever.
            using var cts = new CancellationTokenSource();
            var pickConfirmed = ctx.WaitForExternalEvent<PickResult>("PickResult", cts.Token);
            var deadline = ctx.CreateTimer(ctx.CurrentUtcDateTime.AddMinutes(15), cts.Token);

            if (await Task.WhenAny(pickConfirmed, deadline) == deadline)
                throw new SagaTimeoutException("Warehouse did not confirm within 15 minutes");

            cts.Cancel();   // stop the timer
            if (!pickConfirmed.Result.Succeeded)
                throw new PickFailedException(pickConfirmed.Result.Reason);

            // Step 5: the pivot. From here on, we only move forward.
            await ctx.CallActivityAsync(nameof(Activities.CapturePayment), auth, Retry);
        }
        catch (Exception ex) when (ex is TaskFailedException or SagaTimeoutException or PickFailedException)
        {
            // Step 7: undo in reverse order.
            log.LogWarning("Checkout {OrderId} failed before capture: {Reason}", order.OrderId, ex.Message);

            while (compensations.Count > 0)
            {
                var compensate = compensations.Pop();
                try { await compensate(); }
                catch (TaskFailedException cex)
                {
                    // Step 8: money must never vanish silently.
                    await ctx.CallActivityAsync(nameof(Activities.ParkFailedCompensation),
                        new FailedCompensation(order.OrderId, cex.Message));
                }
            }

            await ctx.CallActivityAsync(nameof(Activities.MarkOrderFailed), order.OrderId, Retry);
            return CheckoutOutcome.Compensated(order.OrderId, ex.Message);
        }

        // Step 6: retriable steps after the pivot. Retries until they succeed.
        await ctx.CallActivityAsync(nameof(Activities.ConfirmOrder), order.OrderId, Retry);
        return CheckoutOutcome.Completed(order.OrderId);
    }

    // The warehouse's reply arrives as a Service Bus event and is forwarded into the saga.
    [Function(nameof(OnPickResult))]
    public static Task OnPickResult(
        [ServiceBusTrigger("warehouse-events", "checkout-saga", Connection = "ServiceBus")] PickResult result,
        [DurableClient] DurableTaskClient client)
        => client.RaiseEventAsync($"checkout-{result.OrderId}", "PickResult", result);
}
```

> **Aha!** Look at how that code is built. **You can read the whole saga on one screen**: the order of steps, every compensation, the timeout and the pivot. In the old choreographed design, this knowledge was spread over four services. Nobody could see that the `StockReservationFailed` listener was missing. That is the real reason to use orchestration.

Things to know about the orchestrator:

- **It must be deterministic.** It runs again from history after every await. So no `DateTime.UtcNow` (use `ctx.CurrentUtcDateTime`), no `Guid.NewGuid()`, and no direct I/O (file or network calls). Activities (the step functions) do the real work.
- **Activities run at least once.** `CapturePayment` can run twice after a crash. Every activity needs an idempotency key. For PayGate, use the order ID plus the step name.
- **The semantic lock** is the order's `Pending` status, set when the saga starts. The "cancel order" API checks it. Then it queues the request, or raises a `CancelRequested` external event that the saga handles.
- **Storage.** Durable Functions saves state through a storage provider. Azure Storage is the default. MSSQL and the newer Durable Task Scheduler are other choices, so check their current status and pick by your load. Put the saga's instance ID in your traces (request tracking). Then support can find "where is QC-58817?" in seconds.

For the wider view of sagas, idempotency and the outbox (saving outgoing messages in your database first), see [Services Chapter 5](#services-resilience). Here we cover only what is special to messaging.

> **Boundary check:** the 15-minute warehouse timeout is really a business decision. Too short, and you cancel orders from slow warehouses. Too long, and the card hold may expire before capture (hold times differ by card scheme and provider). Agree the number with Anjali.

**Edge case:** the pick result arrives after the timeout. The saga has already voided and released. The late `PickResult` raises an event on a saga that has finished. Log it and send an alert, because a warehouse may now be packing an order that nobody will pay for.

### 8. Other orchestration options on Azure

Read the last column first. Every option has a price.

| Option | How state is kept | Timers | Best for | Watch out |
|---|---|---|---|---|
| **Durable Functions** | Durable storage provider, history of events | Durable timers | Azure teams. Complex flows with timeouts | Determinism rules. Replay gets costly for very long histories |
| **Service Bus sessions** | Session state blob (small data block) per `SessionId` | Scheduled messages | Simple, straight flows. No extra service to run | State size is small. No visual history. You write the state machine |
| **Dapr Workflow** | A Dapr state store | Durable timers | Teams already on Dapr. Many languages (see [Chapter 9](#messaging-dapr-keda)) | Check how mature it is for your Dapr version |
| **MassTransit state machines** | Saga repository: EF Core, Cosmos DB, Redis | Scheduled messages through the broker | .NET teams that want sagas in a library | **v9 moved to a commercial licence: check current terms** |
| **NServiceBus sagas** | Storage of your choice | Timeouts | .NET teams that want paid support | Commercial licence |
| **Hand-rolled** (write your own) | Your own table | Your own scheduler | Almost never | You will rebuild half of the above, badly |

> **Why Durable Functions, and not Logic Apps, for checkout?** Logic Apps on Consumption counts each action. With 200,000 orders a day and five actions each, that's a million counted actions a day. Undo steps and timeouts are also easier to test in C#. Logic Apps is strong when a flow joins foreign systems, with over 1,400 connectors. **I'd change when** a person must approve something in a rare flow, such as 50 large refunds a day. [Duel in detail](#why-functions/h-functions-or-logic-apps)

"Can't the broker do it alone?" Amit asks. "Each of these is one more thing to run."

"For a short chain, it can," you say. "Service Bus sessions need nothing else."

1. Each order's commands go to a session-enabled queue with `SessionId = orderId`.
2. One worker at a time owns the session.
3. It reads the saga's progress from **session state** and moves it forward.
4. It writes the state back and completes the message.

If the worker crashes, the next worker reads the same state and continues. This is neat for three or four straight steps. It gets hard when you need timeouts, branches and compensations. That is when an orchestration engine is worth having.

### 9. Azure configuration: make the safe settings the default

```bicep
// Shape only: check the API version against current Microsoft.ServiceBus docs.
resource paymentCommands 'Microsoft.ServiceBus/namespaces/queues@2024-01-01' = {
  parent: serviceBus
  name: 'payment-commands'
  properties: {
    lockDuration: 'PT1M'
    maxDeliveryCount: 5                      // tier 1 counting, then the DLQ
    deadLetteringOnMessageExpiration: true   // expired messages are evidence, not garbage
    defaultMessageTimeToLive: 'P14D'
    requiresDuplicateDetection: true
    duplicateDetectionHistoryTimeWindow: 'PT10M'
  }
}

resource inventorySub 'Microsoft.ServiceBus/namespaces/topics/subscriptions@2024-01-01' = {
  parent: orderEvents
  name: 'inventory'
  properties: {
    maxDeliveryCount: 5
    deadLetteringOnMessageExpiration: true
    deadLetteringOnFilterEvaluationExceptions: true   // turn silent misrouting into a visible failure
  }
}

// DLQ depth > 0 pages the owner. Zero is the steady state.
resource dlqAlert 'Microsoft.Insights/metricAlerts@2018-03-01' = {
  name: 'sb-dead-letters-above-zero'
  location: 'global'
  properties: {
    severity: 2
    enabled: true
    scopes: [ serviceBus.id ]
    evaluationFrequency: 'PT5M'
    windowSize: 'PT5M'
    criteria: {
      'odata.type': 'Microsoft.Azure.Monitor.SingleResourceMultipleMetricCriteria'
      allOf: [
        {
          name: 'dlq'
          metricName: 'DeadletteredMessages'
          operator: 'GreaterThan'
          threshold: 0
          timeAggregation: 'Maximum'
          criterionType: 'StaticThresholdCriterion'
          dimensions: [ { name: 'EntityName', operator: 'Include', values: [ '*' ] } ]
        }
      ]
    }
    actions: [ { actionGroupId: payOnCall.id } ]
  }
}
```

> **Try this yourself:** run `az servicebus queue show --resource-group <rg> --namespace-name <ns> --name payment-commands --query countDetails` and look at `deadLetterMessageCount`. If it is not zero now, you have work to do.

### Production guardrails

"Fourteen boxes," Meera says. "Which one do you check first?"

"The DLQ alert and its owner," Suresh says. "If nobody sees a dead letter, nobody sends the order."

"Good. And next year, the cake comes after the list."

- [ ] Every consumer sends errors through **one classifier**: transient, permanent, configuration, unknown.
- [ ] **No `requeue: true`** on RabbitMQ without a retry limit. Search the code for it.
- [ ] **No endless retry loops** on Kafka. Every loop has a maximum and a way out to a DLQ topic.
- [ ] Tier 1 retries finish **well inside** the lock time or `max.poll.interval.ms`.
- [ ] Every important consumer has a tier 2 delayed retry, and backoff has **jitter**.
- [ ] Retries happen at **one layer**, or there is a clear retry budget.
- [ ] Consumers **pause** on dependency outages and configuration failures, instead of using up deliveries.
- [ ] Every DLQ has an **alert at depth > 0**, an **oldest-message-age** metric, a **named owner** and a **runbook** (written steps to fix it).
- [ ] DLQ messages carry a **reason**. Kafka DLQ records keep the **original key and original bytes**.
- [ ] Replay is **rate-limited**, keeps the **business idempotency key**, counts replays, and runs only **after the fix**.
- [ ] On Service Bus, delayed retries and replays use a **new MessageId** if duplicate detection is on.
- [ ] Ordered Kafka data uses **park the key** or **stop the line**, never skip without thinking.
- [ ] Anything with money is an **orchestrated saga** with compensations, timeouts and a pivot as late as possible.
- [ ] Compensations are **idempotent**, retried, and given to a person if they still fail.

## Hands-on lab

Put a poison message into each broker and watch what each one does. Allow about an hour.

**RabbitMQ: build the loop, then break it.**

```bash
docker run -d --name rabbit -p 5672:5672 -p 15672:15672 rabbitmq:4-management
```

1. In the management UI (`http://localhost:15672`, guest/guest), create a **classic** queue `lab.poison`.
2. Run a small consumer that throws on any message and calls `BasicNack(requeue: true)`. Publish one message with the body `not json`.
3. Watch: one CPU core goes to 100%, the queue's "redelivered" rate reaches thousands per second, and the log grows very fast. **That is the requeue loop, live.**
4. Now create a **quorum** queue `lab.safe`. Set `x-dead-letter-exchange` to a fanout exchange bound to `lab.parked`, and set `x-delivery-limit: 3`. Change the consumer to `requeue: false`.
5. Publish the same bad message. It lands in `lab.parked` once. Click "Get messages" on the parked queue and read the `x-death` header: queue, reason, count, time.

**Kafka: get a partition stuck.**

```bash
docker run -d --name kafka -p 9092:9092 apache/kafka:latest
docker exec -it kafka /opt/kafka/bin/kafka-topics.sh --bootstrap-server localhost:9092 \
  --create --topic lab.stock --partitions 3
```

1. Run a consumer in group `lab-inventory` that retries forever on `JsonException` and never commits past a failure.
2. Send 30 good records with keys `p1` to `p30`, then one bad record with key `p7`, then 30 more good records.
3. Run `kafka-consumer-groups.sh --bootstrap-server localhost:9092 --describe --group lab-inventory` every 30 seconds. One partition's lag stays stuck. The other two empty. **That is partition 17, on a small scale.**
4. Add the limited retry and a DLQ topic, then restart. Watch the stuck partition empty while `lab.stock.dlq` gets exactly one record with your reason header.

**Service Bus: watch the broker count for you.** Use a dev namespace, or the Service Bus emulator (a local copy; check its current status and features).

1. Create a queue with `maxDeliveryCount: 3`. Send one message with body `not json`.
2. Run a consumer that abandons on any error. Log `DeliveryCount` each time: 1, 2, 3, and then it is gone.
3. Receive from `lab-queue/$deadletterqueue` and print `DeadLetterReason`: `MaxDeliveryCountExceeded`.
4. Now change the consumer to dead-letter `JsonException` **at once** with your own reason, and compare. One delivery instead of three, and a reason that tells you what really happened.

> **Mini-challenge:** add the `ConsumerPause` from section 3 to your Service Bus lab consumer. Point the handler at an HTTP endpoint you can switch off, and switch it off for two minutes. Check that **zero** messages reach the DLQ and the queue just empties when the endpoint returns.

## Production war stories

Three more incidents. Each one began with something that looked right: a cleaner name, a correct decision, a finished fix.

### The filter that dead-lettered everything

A Service Bus subscription for EU inventory used a SQL filter on `[customer-tier]`. A producer team "cleaned up" the property name to `[customerTier]`. The filter then failed on every message. `deadLetteringOnFilterEvaluationExceptions` was on, so every message went to the subscription's DLQ with reason `FilterEvaluationExceptionOccurred`.

The DLQ-depth alert, added after an earlier incident, fired within minutes. The fix was one line in the filter and a replay. **The lesson:** property names used in filters are a **contract** (an agreement others depend on).

QuickCart now keeps them in a shared constants package. It also keeps `deadLetteringOnFilterEvaluationExceptions` on, because a failure you can see is better than wrong routing you cannot see.

### The compensation that failed

During a PayGate incident, the checkout saga correctly decided to void 340 authorisations. PayGate's void endpoint was **also** down. The compensation activity retried four times and failed.

In the first version of the code, the error was not caught, and the orchestration just ended as Failed. 340 customers had money on hold and nobody was watching.

**The lesson:** compensations are just more steps that can fail. They need their own retries, their own idempotency and their own parking place. So the team added the `ParkFailedCompensation` activity, its queue, and an alert on its depth.

### The replay that caused a second outage

After fixing a bug in reading messages, an engineer replayed **48,000** dead-lettered messages in one fast loop. The consumer was healthy now. It added copies to handle the load and opened so many database connections that it hit Azure SQL's session limit. Checkout, which used the same database, started to fail.

**The lesson:** a replay is a traffic spike that you start yourself. Limit its speed, as the replay job does with its token bucket (a simple rate limiter). Replay large groups in batches and watch the dashboards of the services behind.

## Interview corner

Use this section to practise. Read each question, try your own answer, then compare.

**What is a poison message, and how do you stop it hurting you?**
A message that fails every time. Classify failures. Dead-letter permanent ones at once. Retry transient ones with backoff, and stop after a limit. Never put a message back at the head without a limit. More in the [foundational interview bank](#messaging-interview-foundational).

**Why is "Abandon and let `MaxDeliveryCount` handle it" not a full retry strategy on Service Bus?**
Abandon returns the message at once, so five tries happen in milliseconds. That covers very short problems, not a two-minute outage. Real delays need scheduled messages. A consumer circuit breaker should also pause receiving when a dependency is down.

**Kafka has no DLQ. What do you build?**
A DLQ topic that keeps the original key and original bytes, with headers for the reason and origin. Retry topics, one per delay. For ordered data, a list of blocked keys, so retries do not change the order of a key's events. See the [production interview bank](#messaging-interview-production).

**Choreography or orchestration for checkout?**
Orchestration, because it involves money, compensations and timeouts, and the whole flow should be visible in one place. Choreography suits simple, retriable reactions that many teams use. The [principal interview bank](#messaging-interview-principal) has a full saga design question.

**What's a pivot transaction?**
The step after which the saga can no longer be undone, so it must finish. Put it as late as possible: reserve and authorise first, capture last.

## Check your understanding

1. A consumer receives a message, throws `JsonException`, and abandons it on a Service Bus queue with `MaxDeliveryCount` 10. How long until it reaches the DLQ, and what is the better design?

<details><summary>Answer</summary>

Ten deliveries in much less than a second, then the DLQ with `MaxDeliveryCountExceeded`. Better: classify it as permanent and dead-letter it on the first delivery with your own reason.

</details>

2. PayGate is down for 15 minutes. Which one change stops thousands of payment commands from reaching the DLQ?

<details><summary>Answer</summary>

A consumer circuit breaker that **pauses the receiver** when it opens. Messages wait in the broker with delivery counts unchanged. They are processed when PayGate recovers.

</details>

3. Why do Kafka retry topics need a blocked-keys ledger for stock events but not for page views?

<details><summary>Answer</summary>

A retried record goes to another topic, so later records for the same key can be processed before it. For stock counts, this changes the order of changes and makes the total wrong. Page views do not depend on each other, so their order does not matter.

</details>

4. Checkout, Payments and the PayGate client each retry 3 times. How many PayGate calls can one click cause, and what is the fix?

<details><summary>Answer</summary>

4 × 4 × 4 = 64. Retry at one layer. Add a retry budget, so retries are limited to a share of normal traffic.

</details>

5. In the checkout saga, why authorise first and capture last?

<details><summary>Answer</summary>

Capture is the pivot, the hardest step to undo. If you do it last, every earlier failure is fixed by a void and a stock release. The customer hardly notices, and no refund is needed.

</details>

6. You fixed a deserialisation bug and have 48,000 dead letters. What three things must your replay do?

<details><summary>Answer</summary>

Run only after the fix. Keep the business idempotency key (with a new `MessageId` if duplicate detection is on). Limit the speed, so the replay does not cause the next outage.

</details>

## Key takeaways

- **Poison messages are sure to happen.** Design for them on day one.
- **Classify every failure**: transient, permanent, configuration, unknown. Retry transient ones, dead-letter permanent ones, and pause on configuration ones.
- **Three tiers**: short in-process retry, delayed retry without a lock, then a dead-letter queue.
- **Always add jitter, and count retries across all layers.**
- **When a dependency is down, stop receiving.** The broker is the safest place for a message to wait.
- **A DLQ needs an alert at depth > 0, an owner, a reason on every message and a tested, speed-limited replay path.**
- **Kafka gives you nothing ready-made here.** You must build DLQ topics, retry topics and parking by key.
- **Sagas replace transactions with compensations.** Put the pivot last, and orchestrate anything with money.

## Next steps

- [Chapter 9 · Dapr, KEDA and cloud-native consumers](#messaging-dapr-keda)
- [Chapter 11 · Operations and 3 AM war stories](#messaging-operations)
- [Chapter 2 · Delivery, ordering and idempotency](#messaging-delivery)

## Sources

- Microsoft Learn: [Service Bus dead-letter queues](https://learn.microsoft.com/azure/service-bus-messaging/service-bus-dead-letter-queues), [Message transfers, locks and settlement](https://learn.microsoft.com/azure/service-bus-messaging/message-transfers-locks-settlement), [Scheduled messages](https://learn.microsoft.com/azure/service-bus-messaging/message-sequencing), [Duplicate detection](https://learn.microsoft.com/azure/service-bus-messaging/duplicate-detection), [Transactions](https://learn.microsoft.com/azure/service-bus-messaging/service-bus-transactions)
- Microsoft Learn: [Durable Functions overview](https://learn.microsoft.com/azure/azure-functions/durable/durable-functions-overview), [Orchestrator code constraints](https://learn.microsoft.com/azure/azure-functions/durable/durable-functions-code-constraints), [Durable timers](https://learn.microsoft.com/azure/azure-functions/durable/durable-functions-timers)
- Azure Architecture Center: [Saga distributed transactions pattern](https://learn.microsoft.com/azure/architecture/reference-architectures/saga/saga), [Compensating Transaction pattern](https://learn.microsoft.com/azure/architecture/patterns/compensating-transaction), [Circuit Breaker pattern](https://learn.microsoft.com/azure/architecture/patterns/circuit-breaker), [Retry pattern](https://learn.microsoft.com/azure/architecture/patterns/retry)
- RabbitMQ docs: [Dead letter exchanges](https://www.rabbitmq.com/docs/dlx), [Quorum queues: poison message handling](https://www.rabbitmq.com/docs/quorum-queues), [Time-to-live](https://www.rabbitmq.com/docs/ttl)
- Confluent: [Error handling patterns for Apache Kafka applications](https://www.confluent.io/blog/error-handling-patterns-in-kafka/)
- Polly: [Circuit breaker strategy](https://www.pollydocs.org/strategies/circuit-breaker.html)
- AWS Architecture Blog, Marc Brooker: [Exponential backoff and jitter](https://aws.amazon.com/blogs/architecture/exponential-backoff-and-jitter/)
- Chris Richardson, microservices.io: [Saga pattern](https://microservices.io/patterns/data/saga.html), *Microservices Patterns* (compensatable, pivot and retriable transactions; countermeasures such as semantic locks)
- Hector Garcia-Molina and Kenneth Salem, *Sagas* (1987)
- Gregor Hohpe and Bobby Woolf, *Enterprise Integration Patterns*: Dead Letter Channel, Invalid Message Channel
