---
title: Chapter 8 · Poison messages, DLQs and sagas
track: Messaging
date: 2026-12-01
summary: How to stop one bad message from eating a CPU, wedging a partition or half-finishing a checkout, with error classification, backoff, consumer circuit breakers, dead-letter triage and replay, and choreography vs orchestration sagas on Service Bus, Kafka, RabbitMQ and Durable Functions.
---

## In short

Every messaging system eventually receives a message it can never process. If you **retry it forever**, it eats a CPU or blocks everything behind it. If you **drop it**, you lose an order. The answer is a pipeline: **classify** the failure, **retry transient ones with a delay**, **park permanent ones in a dead-letter queue**, and give a human a safe way to **replay**. When one business action spans several services and fails halfway, you need a **saga**: a plan for undoing the steps that already happened.

> **Related tracks:** [Observability and SRE: Ch 8 · Calm incident command and on-call](#sre-incident-command); [Observability and SRE: Ch 5 · Multi-window, multi-burn-rate alerting](#sre-burn-rate).

## The production crisis

### 18:42, Black Friday, year 3: the warehouse consumer that would not die

QuickCart's first Black Friday at full scale is going beautifully. Orders are flowing at nine times a normal Friday. Naina has a cake in the war room. Chetan Mehta, three weeks into the job as SRE lead, is quietly pleased: every dashboard is green. Someone has written "100K events/s or bust" on the whiteboard in green marker. The orders-per-second line on the big screen climbs in a smooth, satisfying hill. Nobody is looking at the disk graphs, because on a night like this, why would you?

Then one dashboard turns red: **disk usage on the NorthStar warehouse cluster**, the RabbitMQ estate QuickCart inherited when it bought NorthStar Logistics.

Chetan opens the pod list. One `pick-list-worker` pod is at **100% CPU**. Its throughput is **zero**. Its log is growing at **200 MB a minute**, and every line is the same:

```
fail: PickListWorker[0] Failed to process message 7f3c... System.Text.Json.JsonException:
      The JSON value could not be converted to System.Int32. Path: $.quantity
```

A warehouse scanner in Rotterdam had sent `"quantity": "two"`. The worker caught the exception and called `BasicNack(requeue: true)`, the line someone had written years ago to "make sure we never lose a pick". RabbitMQ obediently put the message **back at the head of the queue** and delivered it again. Instantly. Thousands of times a second. Forever.

Nineteen other pick lists sat behind it. In Rotterdam, forklifts stood still.

"It's one message," Chetan says, mostly to himself, scrolling a log that has already reached four gigabytes. "One message with the word *two* in it."

> **Production war story:** this is the classic requeue poison loop. The fix took four minutes: purge one message in the management UI. Finding it took forty, because the alert that fired was "disk full", not "a consumer is stuck".

### 19:15: partition 17 stops moving

Meghna Joshi, the streaming engineer, is watching the Kafka inventory pipeline. Total consumer lag looks fine. Then she splits it by partition, and her stomach drops: **partition 17's lag is climbing in a straight line**. The other 119 partitions are near zero.

The consumer log shows one exception every 200 milliseconds: a `NullReferenceException` on `evt.Warehouse.RegionCode`. An upstream deploy had started publishing `StockAdjusted` events without a `Warehouse` block for drop-shipped items. The consumer retried in a loop. It never gave up, never moved past the record, and never committed. Everything else keyed to partition 17, about one product in 120, stopped updating stock. The site happily kept selling those items.

### 20:03: Harish pays for a laptop that does not exist

Meanwhile, in Hamburg, a customer called Harish buys the last discounted laptop: order **QC-58817**.

The checkout flow is choreographed with events:

1. Checkout publishes `OrderPlaced`.
2. Payments hears it and **captures** €1,249 from Harish's card through PayGate. It publishes `PaymentCaptured`.
3. Inventory hears `PaymentCaptured` and tries to reserve stock. **Nothing is left.** Two other customers got the last two units in the same second, because the stock count was stale (partition 17, remember).
4. Inventory publishes `StockReservationFailed`.

And then... nothing. Nobody was subscribed to `StockReservationFailed`. Harish's money is taken. His order page says "Processing". It will say "Processing" until he calls support on Monday.

Here's the whole chain, ending in the event that went nowhere:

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

By midnight there are **2,914 orders like Harish's**.

### The morning after

At 09:00 on Saturday, Naina gathers everyone.

"Three different failures," she says, "and one root cause. We treated failure as something that wouldn't happen. A bad message, a bad record, a step that fails halfway. These aren't edge cases at our size. They're **scheduled events**."

She turns to you. "I want a design where a bad message costs us one message, not a CPU, a partition or a customer's trust. By Monday."

Let's build it.

## The core concept in plain English

### What makes a message "poison"

Picture the baggage carousel at an airport. Most bags go round once and get collected. Now imagine a suitcase with a broken label: no flight, no name. It goes round. And round. And round. If the carousel's rule is "keep circulating until someone collects it", that suitcase circulates forever, and if the belt is narrow, it blocks the bags behind it.

A **poison message** is that suitcase: a message that fails **every time**, no matter how often you retry. It is poison not because it is malicious, but because your consumer can never digest it.

**In plain English:** a poison message is one your code can never finish, however many times it tries. The danger isn't the one message. It's what your retry logic does with it.

Messages become poison for four broad reasons:

| Cause | QuickCart example | Will a retry ever fix it? |
|---|---|---|
| **Bad shape** | `"quantity": "two"`, missing required field, unknown event type | Never |
| **Bad data** | An order for a product ID that was deleted; a negative price | Never, without a human |
| **A bug in the consumer** | The null `Warehouse` block that the code didn't expect | Only after a code fix and a replay |
| **A dependency is down** | PayGate returns 503; the database is failing over | **Yes**, once the dependency recovers |

The first three are **permanent** failures. The fourth is **transient**. The single most important skill in this chapter is telling them apart.

**One poison message, three brokers.** Here's the Rotterdam `"quantity": "two"` pick list, sent to each broker with a consumer that simply throws and gives the message back:

| Broker and setting | What happens to the message | What happens to everything else |
|---|---|---|
| RabbitMQ classic queue, `requeue: true` | Redelivered instantly, forever | The other 19 pick lists wait; one CPU at 100% |
| Service Bus queue, `Abandon`, `MaxDeliveryCount` 5 | Five deliveries in a few milliseconds, then the DLQ with `MaxDeliveryCountExceeded` | Barely notices |
| Kafka, catch-and-loop without committing | Retried forever by the same consumer | Every later record in that partition waits |

The broker's defaults decide whether a poison message is a footnote or an outage.

> **Boundary check:** "poison" describes a message **in relation to a consumer version**. The null-`Warehouse` event was poison to the old inventory code and perfectly digestible after the fix. That's why you park poison messages instead of deleting them: tomorrow's code may cure them.

**Edge cases and exceptions:**

- **Poison for one subscriber only.** A topic message can be fine for Payments and poison for Analytics. Dead-letter it on the failing subscription only; never "fix" it by changing what the producer sends to everyone.
- **Poison by size.** A message near the broker's size limit can make a consumer run out of memory before your `try` block even starts. The pod restarts, the message comes back, the pod dies again. Watch for restart loops, not just exceptions.

### Transient vs permanent: the classification table

> **Aha!** The rule fits on a sticky note: **retry transient failures, dead-letter permanent ones, and never confuse the two.**

| Failure | Kind | What to do | Why |
|---|---|---|---|
| Network timeout, connection reset | Transient | Retry with backoff | The next attempt probably succeeds |
| Database deadlock or failover in progress | Transient | Retry with backoff | Seconds later it is gone |
| HTTP 503 Service Unavailable | Transient | Retry with backoff | The service is temporarily overloaded |
| HTTP 429 Too Many Requests | Transient | Retry, and honour `Retry-After` | The provider told you exactly when |
| Broker throttling, server busy | Transient | Retry with longer backoff | Your own broker needs breathing room |
| Malformed JSON, schema mismatch | **Permanent** | Dead-letter **immediately** | It will never parse |
| Unknown message type | **Permanent** | Dead-letter immediately | No handler exists |
| Business rejection: declined card, product discontinued | **Permanent** | Dead-letter, or handle as a business outcome | Retrying a declined card annoys PayGate and delays the real answer |
| HTTP 400, 404, 422 from a downstream API | **Permanent** | Dead-letter immediately | The request is wrong, not the timing |
| HTTP 401, 403 | **Configuration** | Stop and alert, do not burn retries | A credential expired; every message will fail until someone fixes it |
| Unexpected exception you have never seen | **Unknown** | Retry a few times, then dead-letter | Treat as transient with a strict limit |

That "configuration" row is the subtle one. If a managed identity loses its role assignment, **every** message fails, and a naive consumer dead-letters your entire backlog in minutes. A configuration failure is a reason to **pause the consumer**, not to burn through messages. We'll build that below.

**In plain English:** before you decide *how* to retry, decide *whether* to. Ask one question of every error: "would the same message succeed if I tried again in a minute, without anyone changing anything?"

**The everyday analogy:** a hospital triage nurse. A patient who fainted in the heat gets water and a chair and is checked again in ten minutes (transient: wait and retry). A patient with a broken leg gets sent to fracture clinic, because waiting won't mend it (permanent: route to a specialist). And if every patient arriving says the lifts are broken, the nurse doesn't treat them one by one; she calls facilities (configuration: stop and escalate). Where the analogy breaks: your classifier can't ask questions; it sees only an exception type and a status code.

**Black Friday night, classified.** Five real failures from QuickCart's night, and the verdict each one gets:

| What the consumer saw | Classified as | What happened next |
|---|---|---|
| `JsonException` on `$.quantity` (Rotterdam) | Permanent | Dead-lettered on the first delivery, with the reason |
| PayGate `503` for 40 seconds | Transient | Tier 1 retries, then a scheduled retry 10 s later, which succeeded |
| `403` from Key Vault after a role was removed | Configuration | Consumer paused, on-call paged, zero messages lost |
| `NullReferenceException` on `Warehouse.RegionCode` | Unknown | Three retries, then the DLQ; replayed after the code fix |

> **Boundary check:** a classifier is a set of educated guesses written down once. It doesn't know about failures you haven't met yet, which is why **Unknown** exists and why it gets a strict retry limit. Review the table after every incident; it's a living document, not a one-off.

**Edge cases and exceptions:**

- **The `404` that isn't permanent.** A consumer reading an order from a replica a second after it was created may get "not found". Treat `404` on a just-created entity as transient for a short window, or read from the primary.
- **`409 Conflict` means "it already happened" as often as "you're wrong".** For an idempotent create, a conflict on the same key is success. Check before you dead-letter.
- **Wrapped exceptions.** `AggregateException`, `TaskFailedException` and SDK wrappers hide the real cause. Unwrap to the innermost exception before classifying, or everything becomes Unknown.

### Why "just retry" turns into an infinite loop

The Rotterdam worker did something that sounds responsible: "if anything goes wrong, put it back so we don't lose it." Here's what actually happens, step by step:

1. The broker hands message M to the worker.
2. The worker fails and says "put it back" (`requeue: true`).
3. RabbitMQ puts M back **at the head** of the queue, not the tail.
4. The worker is free again and asks for the next message. The next message is **M**.
5. Go to step 2. There is no delay anywhere in this loop.

There is no counter, no delay and no exit. The loop runs as fast as the CPU allows, and every lap writes a log line.

Drawn as states, the loop has no way out:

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

The cure has two parts: **count the attempts** (so there's an exit) and **wait between them** (so the loop doesn't spin). Every broker gives you some way to do both.

**The everyday analogy:** a revolving door with a pushchair jammed in it. Each time the door turns, it delivers the pushchair back to the same spot, and nobody behind can get through. "Put it back so we don't lose it" sounds careful; in a revolving door it means "jam the door for ever".

**The arithmetic of the Rotterdam loop.** If each lap (deliver, deserialise, throw, nack, log) takes about 0.2 ms (illustrative), one message is attempted around 5,000 times a second. At roughly 700 bytes per log line with a stack trace, that's about 3.5 MB a second, or over 200 MB a minute, which matches what Chetan saw. The disk alert fired long before anyone looked at the queue, because the loop's loudest symptom was its logging.

> **Boundary check:** counting and waiting stop the spin; they don't cure the message. A loop with a limit of 5 and no delay still burns its five attempts in milliseconds, which is fine for a malformed message and useless against a two-minute outage. You need both the counter **and** the delay, plus somewhere to park the message at the end.

**Edge cases and exceptions:**

- **Quorum queues have a backstop now.** Recent RabbitMQ versions give quorum queues a default delivery limit (20 in RabbitMQ 4.x; check your version). Classic queues still have none, and the inherited NorthStar queue was classic.
- **Several consumers don't help.** With five workers on the queue, the poison message rotates between them. You now have five CPUs at 100% and the same zero throughput.

### Retry strategies, from naive to grown-up

| Strategy | How it works | Good for | Watch out |
|---|---|---|---|
| **Immediate retry** | Try again straight away, in the same handler | Tiny blips: a dropped connection | Useless against a 2-minute outage; spins if unbounded |
| **Exponential backoff** | Wait 200 ms, 400 ms, 800 ms... between attempts | Short outages, overloaded services | Must stay inside the lock or poll deadline |
| **Backoff with jitter** | Add randomness to each wait | Many consumers retrying at once | None; always add jitter |
| **Delayed retry** | Put the message somewhere it reappears later: seconds, minutes | Outages longer than a lock duration | Needs broker support or extra topology |
| **Dead-letter** | Stop retrying; park the message for a human | Permanent failures, exhausted retries | Useless without an alert and an owner |

> **Aha!** Jitter matters more than people think. Suppose PayGate goes down for 30 seconds while 2,000 handlers are mid-flight. Without jitter, all 2,000 retry at exactly 200 ms, then exactly 400 ms, then exactly 800 ms: three synchronised stampedes against a service that's trying to get back on its feet. With **full jitter**, each handler waits a random time between zero and the backoff cap, and the load spreads into a gentle ramp.

The formula QuickCart uses:

```
delay(attempt) = random(0, min(cap, base × 2^attempt))
```

With `base = 200 ms` and `cap = 10 s`, attempt 1 waits up to 400 ms, attempt 4 up to 3.2 s, and nothing ever waits longer than 10 s in-process.

**The everyday analogy:** phoning your GP surgery at 08:00 for a same-day appointment. If the whole town redials the instant they hear the engaged tone, the lines stay jammed until 09:30. If each caller waits a random minute or two, then a bit longer after the next engaged tone, the calls spread out and everyone gets through sooner.

**Worked example: 2,000 handlers and a 30-second PayGate outage** (illustrative numbers):

| | Without jitter | With full jitter |
|---|---|---|
| Retries in the first second after PayGate returns | Up to 2,000 in the same few milliseconds | Spread across the window, a few hundred per 100 ms |
| PayGate's first minute back | Three spikes at 200, 400 and 800 ms marks, each one a fresh overload | A ramp it can absorb |
| Typical outcome | PayGate falls over again; a second outage | Backlog cleared in seconds |

> **Boundary check:** in-process backoff holds something while it waits: a Service Bus lock, a Kafka partition, a RabbitMQ prefetch slot. Keep the whole in-process schedule to seconds. Anything longer belongs in a delayed retry, where the message waits in the broker and your consumer holds nothing.

**Edge cases and exceptions:**

- **`Retry-After` beats your formula.** If PayGate says "retry after 30 seconds", waiting 400 ms just earns another `429`. Use the larger of the two, and if it's longer than your in-process cap, move to a delayed retry.
- **Kafka backoff blocks a partition.** A consumer sleeping between attempts isn't reading the other records in that partition, and if the sleep pushes the poll loop past `max.poll.interval.ms` (5 minutes by default) the group evicts it and a rebalance starts.

### The three-tier retry pattern

This pattern works on every broker. Each tier catches a different kind of trouble:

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

- **Tier 1, in-process**, catches blips. Keep its total time well under the message lock (Service Bus) or `max.poll.interval.ms` (Kafka), or the broker assumes you died and hands the message to someone else.
- **Tier 2, delayed**, catches "the database is failing over for two minutes". The message leaves your consumer and comes back later, so you're not holding a lock while you wait.
- **Tier 3, dead-letter**, catches everything that's still failing after, say, 30 minutes of trying. A human decides.

**In plain English:** try quickly a couple of times, then step away and try later, then hand it to a person. Each tier waits longer and costs less to hold.

**The everyday analogy:** a boiler engineer. First they jiggle the pressure valve and reset it (tier 1, a minute on the spot). If that fails, they order the part and come back on Thursday (tier 2, the job waits off-site, not in your kitchen). If the part doesn't fix it, it goes to the manufacturer's specialist team (tier 3, a human with more context).

**Worked example: a payment command during a two-minute Azure SQL failover.** `CapturePayment` for an order arrives at 21:00:00, as the database starts failing over:

| Time | Tier | What happens |
|---|---|---|
| 21:00:00 to 21:00:01 | Tier 1 | Three attempts, each `SqlException` 40613 (transient). Tier 1 gives up after about a second |
| 21:00:01.1 | Tier 2 | A copy scheduled for up to 10 s later; original completed |
| 21:00:08 | Tier 2 | Attempt 4: still failing over. Next copy scheduled for up to 1 minute later |
| 21:01:05 | Tier 2 | Attempt 5: still failing. Next copy scheduled for up to 5 minutes later |
| 21:03:40 | Tier 2 | Attempt 6: the database is back. Payment captured, idempotency key recorded |

No human, no DLQ, and the consumer never held a lock for more than a second.

> **Boundary check:** tier 2 sends a **new** message, so it trades away ordering and needs idempotency. A delayed copy of "capture payment" can overtake a later "cancel order" unless the handler checks the order's state first. The total of all tier-2 delays must also stay well inside the message's time to live, or the copy expires before its last attempt.

**Edge cases and exceptions:**

- **Tier 1 longer than the lock.** Three attempts with a 10-second per-attempt timeout can take 30 seconds plus backoff. Against a 60-second lock that's fine; against a 30-second lock, the message is redelivered to another worker mid-retry.
- **Tier 3 is still a tier.** "Dead-letter after 30 minutes" assumes someone looks. Without an alert and an owner, it's a slower way to lose orders.

### Retry budgets: the multiplication nobody does

Here's a calculation that ruins Black Fridays. Checkout calls Payments. Payments calls PayGate. Each layer has "3 retries" configured:

```
Checkout:   1 + 3 retries = 4 attempts
  × Payments: 4 attempts each = 16
    × PayGate client: 4 attempts each = 64 calls to PayGate
```

One customer click becomes **64 calls** to a payment provider that's already struggling. Multiply by 3,000 checkouts a second and you've built a denial-of-service attack against your own supplier.

A **retry budget** caps this. Two common forms:

- **Retry only at one layer.** If the message broker is already retrying (tier 2), the HTTP client inside the handler should retry very little.
- **Cap retries as a share of traffic.** For example, "retries may be at most 10% of requests in any 10-second window". When the budget is spent, fail fast.

**In plain English:** a retry limit protects one request from waiting for ever. A retry budget protects the **dependency** from the sum of everyone's retries.

**The everyday analogy:** a chain of command where every manager says "if they don't answer, ask three more times". The junior asks the team lead four times, the team lead asks the director four times for each of those, and the director's phone rings sixty-four times about one question.

**Worked example: the budget in numbers** (illustrative). At 3,000 checkouts a second with PayGate returning `503` for half of them:

| Policy | Extra calls to PayGate per second | What PayGate sees |
|---|---|---|
| 3 retries at every layer | Tens of thousands | A self-inflicted denial of service |
| 3 retries at the PayGate client only | Up to 4,500 | 2.5× normal traffic, during an incident |
| 10% retry budget | At most 300 | 1.1× normal traffic |

The trade: requests the budget refuses go to tier 2 and succeed a minute later. A short delay for some customers beats a long outage for all of them.

> **Boundary check:** a budget limits load; it doesn't diagnose anything. Per-pod budgets still add up to 10% in total, but nobody notices a budget running dry unless you emit a metric when it does.

**Edge cases and exceptions:**

- **Broker redelivery is a retry layer too.** `MaxDeliveryCount` 5 around an HTTP client with 3 retries is 20 calls per message. Count the broker in your multiplication.
- **The Azure SDKs retry too.** Wrap an SDK call in your own Polly retry and you've added a layer without writing a loop.

### Circuit breakers for consumers: pause, don't burn

A circuit breaker is the fuse box in your house. When a short circuit makes the current spike, the fuse trips and cuts power **before** the wiring catches fire. You fix the fault, then reset the switch.

For an HTTP API, a tripped breaker makes calls fail fast. For a **message consumer**, failing fast is not enough, because each failed delivery still counts. If PayGate is down for ten minutes and your consumer keeps receiving messages, failing them and abandoning them, every message burns through its `MaxDeliveryCount` and lands in the dead-letter queue. Ten minutes of outage becomes **40,000 dead-lettered payments**.

> **Aha!** When a dependency is down, the right move for a consumer is to **stop receiving**. The messages are perfectly safe sitting in the broker. That's what the broker is for.

The consumer version of a circuit breaker:

1. **Closed** (normal): receive and process.
2. **Open** (dependency is failing): **pause the receiver**. Messages wait in the queue, delivery counts untouched.
3. **Half-open** (after a break, say 60 s): resume, let a few messages through as a probe.
4. Probes succeed → back to closed. Probes fail → open again, maybe with a longer break.

Where the fuse-box analogy breaks: a house fuse waits for a person. A consumer breaker resets **itself** by letting a few probes through, so the break length matters: too short hammers a sick dependency, too long wastes time.

The same four rules as a state machine:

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

**Worked example: PayGate down from 21:10 to 21:20, before and after** (illustrative volumes):

| | No breaker | Breaker that pauses the receiver |
|---|---|---|
| 21:10 to 21:11 | Every message fails five times in seconds | 20 failures in 30 s open the breaker; receiver stops |
| 21:11 to 21:20 | About 40,000 payment commands dead-lettered | Queue depth grows; nothing dead-lettered; probes every 60 s fail quietly |
| 21:20 | PayGate is back; DLQ full | First probe succeeds; breaker closes; receiver resumes |

> **Boundary check:** pausing the receiver pauses **everything** that receiver does. If one consumer handles payment captures (PayGate) and refund notifications (email), a PayGate outage now delays refund emails too. Give each fragile dependency its own queue or subscription, so a breaker can pause exactly one kind of work.

**Edge cases and exceptions:**

- **The autoscaler fights the breaker.** KEDA sees queue depth climbing while the receiver is paused and adds replicas. Each new replica starts with a closed breaker and fires a burst of calls at PayGate. Cap the maximum replicas, or share the breaker's state.
- **Messages with a short time to live.** A paused queue still ages its messages. If `defaultMessageTimeToLive` is shorter than a likely outage, messages expire while you wait. Keep `deadLetteringOnMessageExpiration` on so they're evidence, not gone.

> **Mini-challenge:** a teammate proposes a simpler fix: "when PayGate fails, just `Thread.Sleep(60_000)` inside the handler before abandoning." Why is this worse than pausing the processor?
>
> <details><summary>Answer</summary>
>
> The sleeping handler holds its lock for a minute, so with a 60-second lock another worker gets the same message while the first sleeps. Every in-flight message ties up a slot the same way, and delivery counts still rise. Pausing the processor stops receiving cleanly and leaves messages untouched in the broker.
>
> </details>

### Dead-letter queues: the lost-property office

A dead-letter queue (DLQ) is the airport's lost-property office. The suitcase with the broken label is taken off the carousel and put in a room. The carousel keeps moving. Later, someone examines the suitcase, finds the owner, and sends it on its way.

That last sentence is the part teams forget. A DLQ only works if:

- **Someone knows a bag arrived**: an alert on DLQ depth **greater than zero**. Not 100. Zero is the correct steady state.
- **The bag has a label explaining why it's there**: a dead-letter reason and error description.
- **There's a named owner** for each DLQ. "The platform team" is not a name.
- **There's a tested way to send it back**: a replay path that preserves the message's identity, so downstream idempotency still recognises it.
- **The fault is fixed before replay.** Replaying into an unfixed consumer just refills the DLQ and wastes an hour.

> **Watch out!** A DLQ nobody watches is a slow-motion data-loss machine. The messages aren't lost, technically. They're just sitting where nobody will ever look until a customer asks why their order never shipped. Chapter 11 tells that story in full.

**In plain English:** a dead-letter queue is a side shelf for messages that can't be processed now, so the main line keeps moving and nothing is thrown away.

Where the lost-property analogy breaks: lost property is tidied away after a few months. On Service Bus, messages in a dead-letter queue have no automatic clean-up; they stay until something receives them (check the current docs for how they count against the entity's size). A DLQ that's never drained slowly fills the space your live messages need.

**Worked example: one dead letter, read properly.** At 21:14 the on-call engineer opens the triage page and samples one message from `payment-commands/$DeadLetterQueue`:

| Field | Value | What it tells you |
|---|---|---|
| `DeadLetterReason` | `RetriesExhausted` | Our own code gave up, not the broker |
| `DeadLetterErrorDescription` | `HttpRequestException: 503 Service Unavailable` | A dependency was down, so this is replayable |
| `qc-idempotency-key` | `QC-61204:capture` (illustrative) | Replay is safe: a repeat capture will be recognised |
| Enqueued time | 21:12 | It has been waiting 2 minutes |

The decision: once PayGate is confirmed healthy, replay the whole `RetriesExhausted` group.

> **Boundary check:** a DLQ preserves messages; it doesn't preserve **meaning over time**. A "capture payment" replayed three days later may hit an authorisation that has already expired, or an order the customer has since cancelled. Replay must re-check current state, and some dead letters should be resolved by a human action instead of a replay.

**Edge cases and exceptions:**

- **Every subscription has its own DLQ.** A Service Bus topic with five subscriptions has five dead-letter queues. Alert on each, or one team's failures hide behind another team's green dashboard.
- **Transfer dead letters.** Messages that fail during auto-forwarding or inside a transaction can land in a separate transfer DLQ. Monitor it too.

### The wedged partition: skip, park or stop the line?

Kafka adds a twist. A partition is a **strictly ordered log**, and a consumer moves through it with a single bookmark (the offset). It can't "set aside" one record and continue the way a queue consumer can. If record 4,812 fails forever and you never commit past it, **every record after it in that partition waits**. That's what happened to partition 17.

You have three choices, and the right one depends on whether ordering matters for that data:

| Choice | How it works | Use when | Cost |
|---|---|---|---|
| **Park and skip** | Copy the bad record to a DLQ topic, commit past it, carry on | Records are independent: analytics, notifications, most events | Later records for the same key may be processed before the parked one is fixed |
| **Park the key** | Park the bad record **and every later record with the same key** until it's resolved | Per-key ordering matters: stock levels, account balances | Extra state: a "blocked keys" list |
| **Stop the line** | Pause the partition and page a human | Ordering is sacred and wrong data is worse than late data: a financial ledger | One bad record halts 1/N of your traffic |

For QuickCart's stock events, "park and skip" is dangerous. If `StockAdjusted(-1)` is parked and `StockAdjusted(+50)` behind it is processed, the count is wrong until someone replays. "Park the key" keeps each product's events in order while letting the other products flow.

**In plain English:** in Kafka, one stuck record blocks its whole partition, so you must decide in advance whether to step over it, set it and its relatives aside, or stop and call for help.

**The everyday analogy:** a single-lane road with a broken-down lorry. You can tow it into a lay-by and wave everyone on (park and skip). You can pull over every lorry from the **same haulier**, because their loads must arrive in order, and let all other traffic pass (park the key). Or you can close the road until the mechanic arrives (stop the line). Where the analogy breaks: the "haulier" is the record key, and careless keys make unrelated records get parked together.

Here's the choice as a flow you can run in a design review:

```mermaid
flowchart TB
  A["A record fails permanently"] --> B{"Does order matter<br/>for this data?"}
  B -->|"no, records are independent"| S["Park and skip<br/>DLQ topic, commit, move on"]
  B -->|"yes, per key"| C{"Is wrong data worse<br/>than late data?"}
  C -->|"no, late is fine"| K["Park the key<br/>block the key, route its later records to retry"]
  C -->|"yes, money or a ledger"| L["Stop the line<br/>pause the partition, page a human"]
```

> **Boundary check:** "park the key" keeps order only if **every** consumer path checks the blocked-keys ledger, including the retry consumers and the replay tool. One path that forgets the check quietly brings back the reordering you designed away.

**Edge cases and exceptions:**

- **A hot key gets parked.** If the blocked key is a whale (a best-selling product), parking it freezes your most important data. Alert on blocked keys by business value, not just by count.
- **Keys blocked for ever.** A block nobody lifts holds that key's records indefinitely. Give every block an owner and an age alert.

> **Mini-challenge:** choose a strategy for each Kafka topic: (a) `clickstream.v1`, page-view events for analytics; (b) `stock.v1`, stock adjustments per product; (c) `ledger.v1`, journal entries feeding finance.
>
> <details><summary>Answer</summary>
>
> (a) Park and skip: views are independent and a late one is harmless. (b) Park the key: per-product order matters, but one frozen product beats 1 in 120 frozen. (c) Stop the line: a ledger applied out of order is wrong in a way that's hard to detect, and finance would rather be late than wrong.
>
> </details>

### Sagas: when one business action spans many services

Back to Harish. In the old monolith, "take payment and reserve stock" was one database transaction. If stock reservation failed, the database rolled back the payment row automatically. **ACID** did the hard work.

Now Payments and Inventory are separate services with separate databases, connected by messages. There's no shared transaction to roll back. (Two-phase commit across services and brokers is fragile and mostly unsupported; [Chapter 3](#messaging-outbox) explains why.)

A **saga** is the replacement. Think of booking a holiday yourself:

1. Book the flight.
2. Book the hotel.
3. Book the hire car.

If the hire car is unavailable, you don't "roll back" the flight. Time doesn't run backwards. Instead you **cancel** the flight and **cancel** the hotel. Those cancellations are new actions that undo the effect of earlier ones. They're called **compensating actions**.

A saga is a sequence of local steps, each with a compensation, plus a rule for what happens when a step fails.

Four ideas make sagas work in practice:

**1. Order the steps by how hard they are to undo.** Chris Richardson's vocabulary is useful here:

| Step type | Meaning | QuickCart example |
|---|---|---|
| **Compensatable** | Can be undone by a compensating action | Reserve stock (undo: release stock); authorise a card (undo: void the authorisation) |
| **Pivot** | The point of no return; once it succeeds, the saga must complete | Capture the payment |
| **Retriable** | Comes after the pivot; guaranteed to succeed eventually if retried | Confirm the order, send the email, publish to analytics |

QuickCart's original flow captured payment **first**, the hardest thing to undo, and checked stock **second**. The redesign flips it: reserve stock, **authorise** (not capture) the card, wait for the warehouse to confirm, and only then capture. A failure before the pivot costs a stock release and a voided authorisation, which the customer never even sees.

**2. Semantic locks.** Without a shared transaction, other operations can see a saga's half-finished state. If Harish presses "Cancel order" while the saga is running, what happens? The answer is a **semantic lock**: the order sits in a `Pending` state, and other operations respect it (cancel requests wait or are queued until the saga finishes).

**3. Timeouts.** Some steps wait for something external: the warehouse confirming a pick. A saga must never wait forever. Every wait gets a deadline and a "what if it expires" path.

**4. A state store.** Someone has to remember "order QC-58817 is at step 3 of 5". That memory must survive crashes, restarts and deploys.

Where the holiday analogy breaks: compensations leave traces. A voided authorisation still shows briefly in Harish's banking app. A compensation restores the **business** position, not the world as it was.

**Harish's order, replayed with the redesign.** Same laptop, same €1,249, same stale stock count:

| Step | Old choreographed flow | Redesigned saga |
|---|---|---|
| 1 | Capture €1,249 | Reserve stock: **fails**, nothing left |
| 2 | Reserve stock: fails | Nothing to compensate; order marked failed |
| 3 | `StockReservationFailed` into the void | Harish told "sold out" within seconds |
| Customer impact | €1,249 taken; order "Processing" until Monday | No money moved; a sold-out message and a waiting-list offer |

The redesign didn't make the stock count accurate. It made the **failure** cheap.

> **Boundary check:** a saga gives you atomicity "in the end" and durability, but **not isolation**. Between steps, other requests can see and act on half-finished state: a stock report counts a reservation that's about to be released. Semantic locks reduce the damage; they don't give you a database transaction back.

**Edge cases and exceptions:**

- **Steps you can't undo.** An email, an SMS, a call to a partner who has no cancel API. Put them after the pivot, or make the compensation a follow-up action ("sorry, please ignore") and accept it.
- **The compensation arrives first.** A `VoidAuthorization` can reach PayGate before a slow `AuthorizePayment` completes. PayGate voids nothing, then the authorisation succeeds. Make compensations record a "voided" tombstone that the late step respects.

### Choreography vs orchestration

There are two ways to coordinate a saga. Think of a dance troupe versus an orchestra.

**Choreography** is the dance troupe. There's no conductor. Each dancer knows: "when she spins, I step left". Each service listens for events and reacts by doing its part and publishing its own event.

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

**Orchestration** is the orchestra. A conductor, the **orchestrator**, holds the score. It tells each service what to do, waits for the answer, and decides the next step, including the compensations.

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
| **Who knows the whole flow?** | Nobody, it's spread across services | The orchestrator |
| **Coupling** | Loose: services only know events | Services know the orchestrator's commands |
| **Adding a step** | Easy to bolt on a listener; easy to forget a compensation | Change one place |
| **Seeing where order QC-58817 is stuck** | Correlate events across services | Query the orchestrator's state |
| **Risk** | Missing listeners (the Harish bug), cyclic event chains | The orchestrator becomes a bottleneck or a "god service" |
| **Best for** | 2 to 3 steps, simple flows, events many teams care about | 4+ steps, compensations, timeouts, money |

> **Aha!** The Harish bug is the classic choreography failure: a `StockReservationFailed` event published into the void. In choreography, **a compensation that nobody subscribed to is a compensation that doesn't exist**, and no compiler will tell you.

QuickCart's rule after Black Friday: **anything involving money is orchestrated**. Notifications, analytics and loyalty points stay choreographed, because they're retriable steps that many teams consume.

Where the dance-and-orchestra analogy breaks: an orchestra's conductor can't crash mid-symphony and resume from bar 212. A software orchestrator can, because it checkpoints its progress. That's exactly why orchestration engines insist on deterministic code: resuming means replaying the score.

**Worked example: adding a fraud check to checkout.** Pallavi wants a fraud check between authorisation and capture:

| | Choreography | Orchestration |
|---|---|---|
| Code changes | Fraud subscribes to `PaymentAuthorized`; Warehouse now listens to `FraudCleared` instead; Payments listens to `FraudRejected` to void | One new activity call in the orchestrator, one new compensation |
| Teams involved | Fraud, Warehouse, Payments | Checkout, plus Fraud for its API |
| Risk | Someone forgets the `FraudRejected` listener: Harish again | The orchestrator team becomes a bottleneck for changes |

> **Boundary check:** orchestration centralises the **flow**, not the **logic**. If the orchestrator starts deciding fraud rules or stock policy, it's a god service. Keep it to sequencing, timeouts and compensations; the business rules stay in the services.

**Edge cases and exceptions:**

- **Hybrid is normal.** QuickCart orchestrates checkout and lets the orchestrator publish `OrderConfirmed`, which loyalty, email and analytics consume by choreography. Orchestrate the core, choreograph the edges.
- **Event loops between services.** A reacts to B and B reacts to A, so one bad message ping-pongs. Causation IDs in traces expose it.

> **Mini-challenge:** the loyalty team wants points awarded on purchase and removed on refund. Should loyalty become a step in the checkout orchestrator?
>
> <details><summary>Answer</summary>
>
> No. Points are a retriable reaction to facts (`OrderConfirmed`, `OrderRefunded`), not a step that can block or undo a purchase. If loyalty is down, checkout should still succeed. Keep it choreographed, idempotent on the order ID, and consuming events the orchestrator already publishes.
>
> </details>

## How Service Bus, Kafka and RabbitMQ handle it

The three brokers give you very different amounts of help. Here's the honest comparison.

### Counting attempts and stopping the loop

| | Azure Service Bus | Apache Kafka | RabbitMQ |
|---|---|---|---|
| **Who counts attempts?** | The broker: `DeliveryCount` on every message | **You**, in your code or headers | The broker on quorum queues: `x-delivery-limit` and a delivery count |
| **Automatic stop** | `MaxDeliveryCount` (default 10; QuickCart uses 5), then automatic dead-lettering | None. If your code loops, it loops forever | Quorum queues dead-letter or drop after the delivery limit; classic queues have no limit |
| **The infinite-loop risk** | Low, the broker always stops eventually | **High**: a wedged partition | **High** with `requeue: true` on classic queues |

### Delayed retry

| | Azure Service Bus | Apache Kafka | RabbitMQ |
|---|---|---|---|
| **Native delay** | **Scheduled messages**: re-send a copy with `ScheduledEnqueueTime` | None | None in core. Plugin exists (check its support status) |
| **The usual trick** | Complete the original + schedule a copy; or hold the lock and back off in-process | **Retry topics** per delay tier: `orders.retry.1m`, `orders.retry.10m` | **TTL queues**: a queue with a message TTL and no consumer, dead-lettering back to the work queue |
| **What `Abandon` does** | Returns the message **immediately**, no delay; increments `DeliveryCount` | n/a | `nack` with requeue returns it immediately to the head |
| **Ordering impact** | Scheduled copies break strict order unless you use sessions carefully | Retry topics **break per-key ordering** unless you park the key | TTL loops break order |

> **Watch out!** On Service Bus, "abandon and let `MaxDeliveryCount` do the counting" gives you five attempts **in a few milliseconds**. That's tier 1, not tier 2. It's great for blips and useless for a two-minute database failover. For real delays you need scheduled messages.

### Dead-lettering

| | Azure Service Bus | Apache Kafka | RabbitMQ |
|---|---|---|---|
| **Mechanism** | Built in: every queue and subscription has a `$DeadLetterQueue` sub-queue | **Nothing.** You create a normal topic and the discipline around it | A **dead-letter exchange** (DLX) you configure per queue |
| **Why it's there** | `DeadLetterReason` and `DeadLetterErrorDescription` set by the broker or by you | Whatever headers you add | The **`x-death` header**: original queue, exchange, routing key, reason, count, time. The richest audit trail of the three |
| **Automatic reasons** | Max delivery count exceeded, TTL expired, filter evaluation exception, header size | None | Rejected, expired, delivery limit, max length |
| **Replay** | Receive from the DLQ, resend to the entity | Re-produce from the DLQ topic (keep the original key!) | Republish to the original exchange and routing key from `x-death` |
| **Effort to build** | Almost none: a drain job | 2–3 weeks: DLQ topic, headers, retry topics, triage tool | Some: DLX, parking queue, retry queues |

> **Mini-challenge:** a Kafka DLQ topic is created with the cluster default retention of 7 days. Black Friday's dead letters are triaged the following Monday, ten days later. What's left to replay?
>
> <details><summary>Answer</summary>
>
> Nothing: the records aged out after 7 days, because a Kafka DLQ is an ordinary topic. Give DLQ topics long retention and alert on the age of the oldest unhandled record.
>
> </details>

### Sagas

| | Azure Service Bus | Apache Kafka | RabbitMQ |
|---|---|---|---|
| **Per-order ordering** | **Sessions** with `SessionId = orderId` | Partition key = `orderId` | Single active consumer, or the consistent-hash exchange plugin |
| **Saga state** | **Session state**: a small blob the broker stores per session, so a restarted worker resumes mid-saga | External store: a database, or Kafka Streams state stores | External store |
| **Timeouts** | **Scheduled messages**: "remind me in 15 minutes" is one call | None native: a scheduler service or retry-topic trick | TTL trick or plugin |
| **Atomic "complete + send next command"** | **Transactions**: complete the received message and send the next one atomically | Kafka transactions for read-process-write within Kafka | No cross-queue transactions |
| **Verdict** | The best native fit for orchestrated sagas | Great for choreography at huge scale; you build the orchestration plumbing | Workable; most teams add an orchestration library |

> **Aha!** In practice, serious sagas on Azure usually run on an **orchestration engine** that sits above the broker (Durable Functions, Dapr Workflow, or a library like MassTransit), and the broker carries the commands and events. Service Bus sessions are a perfectly good engine for simple flows, and they're the one broker feature that looks like it was designed for sagas.

> **Boundary check:** Service Bus transactions make "complete this message and send the next command" atomic **inside one namespace**. They don't include your database, PayGate or a second namespace. The saga still needs idempotent steps.

### The verdict for QuickCart

| Workload | Poison strategy | Saga strategy |
|---|---|---|
| Checkout and payments (Service Bus) | Classify → tier 1 in-process → tier 2 scheduled re-send → DLQ; consumer circuit breaker on PayGate | **Orchestrated** with Durable Functions; commands over Service Bus |
| Inventory and clickstream (Kafka) | Bounded in-process retry → retry topics → DLQ topic; **park the key** for stock events | Choreographed events, no money involved |
| Warehouse (NorthStar RabbitMQ) | `requeue: false` everywhere; TTL retry tiers; DLX to a parking queue; `x-delivery-limit` as a backstop | Pick confirmation reported back to the checkout orchestrator as an event |

## The Azure and C# implementation

### Azure architecture at a glance

Here's how retries, dead-lettering, replay and the checkout saga fit together on Azure. Every box with an icon is a real Azure service, shown with Microsoft's official architecture icon. Click **Enlarge** to see it full screen.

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

> All code here is **shape only: check names against the package version you install** (`Azure.Messaging.ServiceBus`, `Confluent.Kafka`, `RabbitMQ.Client` 7.x, `Polly` 8.x, `Microsoft.Azure.Functions.Worker.Extensions.DurableTask`).

### 1. Classify once, use everywhere

**The algorithm in plain English:**

1. Every consumer, on every broker, sends its exceptions through one classifier.
2. The classifier answers one of four things: **Transient**, **Permanent**, **Configuration** or **Unknown**.
3. Transient and Unknown get retried, Unknown with a stricter limit.
4. Permanent goes straight to the DLQ, with the reason.
5. Configuration **pauses the consumer** and pages someone. It does not burn the backlog.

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

> **Try this yourself:** grep your consumers for `catch (Exception)`. Every one of those is a classification decision someone avoided making. Route them all through one classifier and you'll find bugs in an afternoon.

### 2. Service Bus: settle deliberately, with real delayed retry

**The algorithm in plain English:**

1. Receive in **PeekLock** with `AutoCompleteMessages = false`, so you make every settlement decision yourself.
2. Run the handler inside a short **tier 1** pipeline: up to 3 attempts with jittered backoff, finishing well inside the lock duration.
3. If it still fails, classify the exception:
   - **Permanent** → dead-letter with a reason.
   - **Configuration** → abandon the message (it goes back safely) and trip the pause (section 3).
   - **Transient or Unknown** → **tier 2**: send a copy scheduled for later, then complete the original. Read the attempt number from an application property; after the last tier, dead-letter it.
4. Give the scheduled copy a **new MessageId** if the queue has duplicate detection turned on, and carry the business idempotency key in the message so the handler still recognises repeats.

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

> **Watch out!** Two traps hide in delayed retries on Service Bus.
> 1. **Duplicate detection eats retries.** If `requiresDuplicateDetection` is on and you re-send with the **same** MessageId inside the detection window, the broker accepts the send and then silently drops the message. Your retry vanishes. Use a new MessageId and carry the business key separately, as above.
> 2. **Send + complete isn't atomic.** If you need it to be, Service Bus supports transactions for "complete this message and send that one" within a namespace. It's worth it for payment commands; for most handlers, idempotency is cheaper.

### 3. A consumer circuit breaker that pauses the processor

**The algorithm in plain English:**

1. Wrap calls to the fragile dependency (PayGate) in a Polly circuit breaker.
2. When the breaker **opens**, don't keep receiving and failing. Signal a supervisor to **stop the processor**.
3. The supervisor stops receiving, waits out the break, then **restarts** the processor. The breaker is now half-open, so the first few messages act as probes.
4. Never stop the processor from **inside** a message handler: `StopProcessingAsync` waits for in-flight handlers to finish, including the one calling it. That's a deadlock.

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

> **Aha!** Ten minutes of PayGate outage used to mean 40,000 dead-lettered payments and a long night of replays. With the pause, it means a queue that grows for ten minutes and then drains. No DLQ, no replay, no human.

On Kafka, the same idea uses `consumer.Pause(assignment)` and `consumer.Resume(assignment)`. You **must keep calling `Consume`** while paused; it returns nothing, but it keeps you in the group. On RabbitMQ, cancel the consumer with `BasicCancelAsync` and re-subscribe after the break.

### 4. The Service Bus DLQ drain and replay job

**The algorithm in plain English:**

1. Open a receiver on `<entity>/$DeadLetterQueue` in PeekLock mode. Look before you act.
2. Group messages by `DeadLetterReason`. Each reason has a policy:
   - **Fixed transient** (the outage is over, or the bug is deployed): replay.
   - **Permanently broken**: archive the original bytes to Blob Storage, then complete.
   - **Unknown**: leave it and alert a human.
3. Replay **with a rate limit**. 12,000 messages replayed at full speed are their own Black Friday.
4. Replay a copy that keeps the **business idempotency key** (and a new MessageId if duplicate detection is on), plus a replay counter. If a message has already been replayed twice, never auto-replay it again.
5. Complete the DLQ copy **only after** the replay send succeeds.
6. Emit metrics: DLQ depth, **age of the oldest message**, replayed and archived counts.

Here's where each dead-lettered message can end up:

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

> **Watch out!** Notice the job never replays on a timer "just in case". **Never auto-replay blindly.** The job runs on demand after someone has confirmed the cause is fixed, or on a schedule only for reasons you've proved are self-healing (like `MaxDeliveryCountExceeded` caused by a known dependency outage that has since closed).

**A DLQ triage view.** QuickCart's on-call engineers got tired of reading raw messages, so Chetan's team built a small internal page fed by the drain job's dry-run mode:

| Entity | Reason | Count | Oldest | Owner | Actions |
|---|---|---|---|---|---|
| payment-commands | RetriesExhausted | 1,204 | 42 min | Payments (Pallavi) | Replay group · Archive group · Sample 5 |
| order-events/inventory | FilterEvaluationExceptionOccurred | 310 | 6 min | Platform (Chetan) | Fix filter first · Replay group |
| invoice-requests | JsonException | 3 | 2 days | Checkout (Tarun) | Archive · Open ticket |

Grouping by reason turns "12,000 scary messages" into "three problems, each with an owner".

### 5. Kafka: retry topics, a DLQ topic and "park the key"

**The algorithm in plain English:**

1. The main consumer tries each record with a short in-process retry.
2. On transient failure, produce the record to the **first retry topic** (`stock.v1.retry-1m`) with headers: attempt number, "not before" time, original topic, partition and offset, and the reason. Then commit past it.
3. On permanent failure, produce it to the **DLQ topic** (`stock.v1.dlq`), keeping the **original key and original bytes**, plus reason headers. Commit past it.
4. A retry consumer per tier reads its topic. If a record's "not before" time is in the future, it **pauses that partition**, seeks back to the record, and resumes when the time arrives. It keeps polling the whole time.
5. For data where per-key order matters (stock), keep a **blocked-keys ledger**. When a key's record goes to retry or DLQ, block the key. Every later record with that key goes straight to the same retry path, so it stays behind its predecessor. Unblock when the parked record is resolved.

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

The retry-tier consumer's key move is "pause, don't sleep":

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

> **Watch out!** **Retry topics break per-key ordering** on their own. Record 10 for product P-88 goes to the retry topic; record 11 for P-88 succeeds on the main topic; then record 10 is applied **after** it. For stock counts that's corruption. The blocked-keys ledger is what makes retry topics safe for ordered data. If you can't afford the ledger, use "stop the line" for that topic instead.

**Meghna's emergency procedure** for a wedged partition, from the night of partition 17:

1. Find the offset: the consumer logs `TopicPartitionOffset` with every failure.
2. Capture the record: `kafka-console-consumer.sh --partition 17 --offset 4812 --max-messages 1` into a file.
3. Produce that exact record to the DLQ topic with a reason header.
4. **Stop the consumers** in that group. Offset resets need an empty group.
5. `kafka-consumer-groups.sh --reset-offsets --to-offset 4813 --topic stock.v1:17 --group inventory --execute`.
6. Start the consumers and watch lag drain.

Then, the next day, ship the code above so that procedure is never needed again.

**Edge case:** the DLQ producer fails. If producing to `stock.v1.dlq` fails and you commit anyway, the record is gone. Commit only after the DLQ produce is acknowledged with `acks=all`.

### 6. RabbitMQ: TTL retry tiers, a DLX and `x-death`

**The algorithm in plain English:**

1. Declare the work queue as a **quorum queue** with a dead-letter exchange and an `x-delivery-limit` as the broker's backstop.
2. Declare one **retry queue per delay tier** (10 s, 1 min, 10 min). Each has a fixed TTL and **no consumer**. When the TTL expires, RabbitMQ dead-letters the message straight back to the work queue.
3. On transient failure, the consumer **publishes a copy** to the right retry tier with a retry-count header, waits for the publisher confirm, then **acks** the original.
4. On permanent failure or exhausted retries, `nack` with **`requeue: false`**, so the DLX routes it to a parking queue.
5. Triage the parking queue by reading `x-death`: it records the original queue, exchange, routing key, reason and count.

Here's the whole topology, including the way back from each retry queue:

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

And the decision inside the consumer:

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

> **Watch out!** Three RabbitMQ details bite people:
> 1. **Per-message TTL only expires at the head of the queue.** A 10-minute message in front of a 10-second message holds it back. That's why each delay gets **its own queue** with a per-queue TTL.
> 2. **Quorum-queue dead-lettering is at-most-once by default.** If a broker node fails at the wrong moment while dead-lettering, the message can be lost. `x-dead-letter-strategy: at-least-once` (which requires `x-overflow: reject-publish`) closes that gap.
> 3. **`x-death` is broker-managed, and its exact shape has shifted between versions.** Read it defensively for triage, and keep your **own** retry counter for decisions, as above.

### 7. The checkout saga with Durable Functions

QuickCart rebuilt checkout as an **orchestrated** saga on Durable Functions. The orchestrator is ordinary C# whose progress is checkpointed automatically: if the host restarts, it replays history and carries on from the last completed step. Commands and events still travel over Service Bus.

**The algorithm in plain English:**

1. `OrderPlaced` arrives on Service Bus. A starter function begins an orchestration whose **instance ID is the order ID**, so a duplicate `OrderPlaced` can't start a second saga.
2. **Reserve stock.** Push the compensation "release stock" onto a stack.
3. **Authorise** the card (not capture). Push "void authorisation".
4. **Wait for the warehouse** to confirm the pick, with a **15-minute timeout**.
5. **Capture** the payment. This is the **pivot**: after it, only retriable steps remain.
6. Confirm the order and publish `OrderConfirmed` (retriable).
7. If any step **before the pivot** fails or times out, pop and run every compensation in reverse order, then mark the order failed and tell the customer.
8. Compensations are idempotent and retried. If a compensation still fails, park it on a **compensation-failed** queue for a human. That's money, so it never disappears silently.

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

> **Aha!** Look at the shape of that code. **The whole saga is readable in one screen**: the order of steps, every compensation, the timeout and the pivot. In the old choreographed design, the same knowledge was smeared across four services, and the missing `StockReservationFailed` listener was invisible. That's the real argument for orchestration.

Things to know about the orchestrator:

- **It must be deterministic.** It's replayed from history after every await, so no `DateTime.UtcNow` (use `ctx.CurrentUtcDateTime`), no `Guid.NewGuid()`, no direct I/O. Activities do the real work.
- **Activities run at least once.** `CapturePayment` can run twice after a crash. Every activity needs an idempotency key, for PayGate the order ID plus the step name.
- **The semantic lock** is the order's `Pending` status, set when the saga starts. The "cancel order" API checks it and either queues the request or raises a `CancelRequested` external event the saga handles.
- **Storage backends.** Durable Functions persists state through a storage provider (Azure Storage by default; MSSQL and the newer Durable Task Scheduler are alternatives, so check current status and pick for your throughput). Link the saga's instance ID into your traces so support can look up "where is QC-58817?" in seconds.

For the broader Services view of sagas, idempotency and the outbox, see [Services Chapter 5](#services-resilience). Here we've focused on what's specific to messaging.

> **Boundary check:** the 15-minute warehouse timeout is a business decision in technical clothing. Too short cancels orders from slow warehouses; too long risks the authorisation expiring before capture (hold periods vary by card scheme and provider). Agree the number with Pallavi.

**Edge case:** the pick result arrives after the timeout. The saga has already voided and released. The late `PickResult` raises an event on an instance that has finished; log it and alert, because a warehouse may now be packing an order nobody will pay for.

### 8. Other orchestration options on Azure

| Option | How state is kept | Timers | Best for | Watch out |
|---|---|---|---|---|
| **Durable Functions** | Durable storage provider, event-sourced history | Durable timers | Azure-native teams; complex flows with timeouts | Determinism rules; replay cost for very long histories |
| **Service Bus sessions** | Session state blob per `SessionId` | Scheduled messages | Simple, linear flows; no extra service to run | State size is small; no visual history; you write the state machine |
| **Dapr Workflow** | A Dapr state store | Durable timers | Teams already on Dapr; polyglot (see [Chapter 9](#messaging-dapr-keda)) | Check its maturity for your Dapr version |
| **MassTransit state machines** | Saga repository: EF Core, Cosmos DB, Redis | Scheduled messages through the broker | .NET shops wanting library-level sagas | **v9 moved to a commercial licence: check current terms** |
| **NServiceBus sagas** | Persistence of your choice | Timeouts | .NET shops wanting commercial support | Commercial licence |
| **Hand-rolled** | Your own table | Your own scheduler | Almost never | You'll rebuild half of the above, badly |

The Service Bus session pattern deserves a mention because it needs nothing but the broker. Each order's commands go to a session-enabled queue with `SessionId = orderId`. One worker at a time owns the session, reads the saga's progress from **session state**, advances it, writes it back, and completes the message. If the worker crashes, the next worker reads the same state and resumes. It's elegant for three or four linear steps, and it starts to creak when you need timeouts, branching and compensations, which is exactly when an orchestration engine earns its keep.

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

> **Try this yourself:** run `az servicebus queue show --resource-group <rg> --namespace-name <ns> --name payment-commands --query countDetails` and look at `deadLetterMessageCount`. If it's not zero right now, you have homework.

### Production guardrails

- [ ] Every consumer routes exceptions through **one classifier**: transient, permanent, configuration, unknown.
- [ ] **No `requeue: true`** on RabbitMQ without a retry ceiling. Search the codebase for it.
- [ ] **No unbounded retry loops** on Kafka. Every loop has a maximum and an exit to a DLQ topic.
- [ ] Tier 1 retries finish **well inside** the lock duration or `max.poll.interval.ms`.
- [ ] Tier 2 delayed retry exists for each critical consumer, and backoff has **jitter**.
- [ ] Retries happen at **one layer**, or there's an explicit retry budget.
- [ ] Consumers **pause** on dependency outages and configuration failures instead of burning deliveries.
- [ ] Every DLQ has an **alert at depth > 0**, an **oldest-message-age** metric, a **named owner** and a **runbook**.
- [ ] DLQ messages carry a **reason**. Kafka DLQ records keep the **original key and original bytes**.
- [ ] Replay is **rate-limited**, preserves the **business idempotency key**, counts replays, and runs only **after the fix**.
- [ ] On Service Bus, delayed retries and replays use a **new MessageId** if duplicate detection is on.
- [ ] Ordered Kafka data uses **park the key** or **stop the line**, never blind skip.
- [ ] Anything involving money is an **orchestrated saga** with compensations, timeouts and a pivot as late as possible.
- [ ] Compensations are **idempotent**, retried, and parked for a human if they still fail.

## Hands-on lab

Inject a poison message into each broker and watch how each one behaves. Allow about an hour.

**RabbitMQ: build the loop, then break it.**

```bash
docker run -d --name rabbit -p 5672:5672 -p 15672:15672 rabbitmq:4-management
```

1. In the management UI (`http://localhost:15672`, guest/guest), create a **classic** queue `lab.poison`.
2. Run a tiny consumer that throws on any message and calls `BasicNack(requeue: true)`. Publish one message with the body `not json`.
3. Watch: one CPU core goes to 100%, the queue's "redelivered" rate climbs into the thousands per second, and the log explodes. **That's the requeue loop, live.**
4. Now create a **quorum** queue `lab.safe` with `x-dead-letter-exchange` pointing at a fanout exchange bound to `lab.parked`, and `x-delivery-limit: 3`. Switch the consumer to `requeue: false`.
5. Publish the same bad message. It lands in `lab.parked` once. Click "Get messages" on the parked queue and read the `x-death` header: queue, reason, count, time.

**Kafka: wedge a partition.**

```bash
docker run -d --name kafka -p 9092:9092 apache/kafka:latest
docker exec -it kafka /opt/kafka/bin/kafka-topics.sh --bootstrap-server localhost:9092 \
  --create --topic lab.stock --partitions 3
```

1. Run a consumer in group `lab-inventory` that retries forever on `JsonException` and never commits past a failure.
2. Produce 30 good records with keys `p1` to `p30`, then one bad record with key `p7`, then 30 more good records.
3. Run `kafka-consumer-groups.sh --bootstrap-server localhost:9092 --describe --group lab-inventory` every 30 seconds. One partition's lag stays stuck; the other two drain. **That's partition 17, in miniature.**
4. Add the bounded retry and a DLQ topic, restart, and watch the stuck partition drain while `lab.stock.dlq` receives exactly one record with your reason header.

**Service Bus: watch the broker count for you.** Use a dev namespace, or the Service Bus emulator (check its current status and feature support).

1. Create a queue with `maxDeliveryCount: 3`. Send one message with body `not json`.
2. Run a consumer that abandons on any exception. Log `DeliveryCount` each time: 1, 2, 3, and then it's gone.
3. Receive from `lab-queue/$deadletterqueue` and print `DeadLetterReason`: `MaxDeliveryCountExceeded`.
4. Now change the consumer to dead-letter `JsonException` **immediately** with your own reason, and compare. One delivery instead of three, and a reason that tells you what actually happened.

> **Mini-challenge:** add the `ConsumerPause` from section 3 to your Service Bus lab consumer, point the handler at an HTTP endpoint you can switch off, and switch it off for two minutes. Confirm that **zero** messages reach the DLQ and the queue simply drains when the endpoint comes back.

## Production war stories

### The filter that dead-lettered everything

A Service Bus subscription for EU inventory used a SQL filter on `[customer-tier]`. A producer team "tidied up" the property name to `[customerTier]`. The filter threw on every single message, and with `deadLetteringOnFilterEvaluationExceptions` enabled, every message went to the subscription's DLQ with reason `FilterEvaluationExceptionOccurred`.

The DLQ-depth alert, added after an earlier incident, fired within minutes. The fix was one line in the filter and a replay. **The lesson:** property names used in filters are a **contract**. QuickCart now keeps them in a shared constants package, and keeps `deadLetteringOnFilterEvaluationExceptions` switched on, because a visible failure beats silent misrouting every time.

### The compensation that failed

During a PayGate incident, the checkout saga correctly decided to void 340 authorisations. PayGate's void endpoint was **also** down. The compensation activity retried four times, failed, and, in the first version of the code, the exception escaped and the orchestration simply ended up Failed. 340 customers had money on hold with nobody watching.

**The lesson:** compensations are just more steps that can fail. They need their own retries, their own idempotency, and their own parking place. That's where the `ParkFailedCompensation` activity and its queue came from, along with an alert on its depth.

### The replay that caused a second outage

After fixing a deserialisation bug, an engineer replayed **48,000** dead-lettered messages in one tight loop. The consumer, now healthy, scaled out to handle the surge and opened enough database connections to hit Azure SQL's session limit. Checkout, which shared the database, started failing.

**The lesson:** a replay is a traffic spike you schedule yourself. Rate-limit it, as the replay job does with its token bucket, and replay large groups in batches while watching the downstream dashboards.

## Interview corner

**What is a poison message, and how do you stop it hurting you?**
A message that fails every time. Classify failures: dead-letter permanent ones immediately, retry transient ones with backoff, and stop after a limit. Never requeue to the head without a ceiling. More in the [foundational interview bank](#messaging-interview-foundational).

**Why is "Abandon and let `MaxDeliveryCount` handle it" not a full retry strategy on Service Bus?**
Abandon returns the message immediately, so five attempts happen in milliseconds. That covers blips, not a two-minute outage. Real delays need scheduled messages, and a consumer circuit breaker should pause receiving when a dependency is down.

**Kafka has no DLQ. What do you build?**
A DLQ topic that keeps the original key and original bytes, with reason and origin headers; retry topics per delay tier; and for ordered data, a blocked-keys ledger so retries don't reorder a key's events. See the [production interview bank](#messaging-interview-production).

**Choreography or orchestration for checkout?**
Orchestration, because it involves money, compensations and timeouts, and the whole flow should be visible in one place. Choreography suits simple, retriable reactions that many teams consume. The [principal interview bank](#messaging-interview-principal) has a full saga design question.

**What's a pivot transaction?**
The step after which the saga can no longer be compensated, so it must complete. Put it as late as possible: reserve and authorise first, capture last.

## Check your understanding

1. A consumer receives a message, throws `JsonException`, and abandons it on a Service Bus queue with `MaxDeliveryCount` 10. How long until it reaches the DLQ, and what's the better design?

<details><summary>Answer</summary>

Ten deliveries in well under a second, then the DLQ with `MaxDeliveryCountExceeded`. Better: classify it as permanent and dead-letter it on the first delivery with your own reason.

</details>

2. PayGate is down for 15 minutes. Which single change stops thousands of payment commands from reaching the DLQ?

<details><summary>Answer</summary>

A consumer circuit breaker that **pauses the receiver** when it opens. Messages wait in the broker with their delivery counts untouched, then drain when PayGate recovers.

</details>

3. Why do Kafka retry topics need a blocked-keys ledger for stock events but not for page views?

<details><summary>Answer</summary>

A retried record goes to another topic, so later records for the same key can be processed before it. For stock counts that reorders adjustments and corrupts the total. Page views are independent, so their order doesn't matter.

</details>

4. Checkout, Payments and the PayGate client each retry 3 times. How many PayGate calls can one click cause, and what's the fix?

<details><summary>Answer</summary>

4 × 4 × 4 = 64. Retry at one layer, and add a retry budget so retries are capped as a share of normal traffic.

</details>

5. In the checkout saga, why authorise first and capture last?

<details><summary>Answer</summary>

Capture is the pivot: the hardest step to undo. Doing it last means every failure before it is compensated by a void and a stock release, which the customer barely notices, instead of a refund.

</details>

6. You fixed a deserialisation bug and have 48,000 dead letters. What three things must your replay do?

<details><summary>Answer</summary>

Run only after the fix; keep the business idempotency key (with a new `MessageId` if duplicate detection is on); and rate-limit, so the replay isn't the next outage.

</details>

## Key takeaways

- **Poison messages are scheduled events, not edge cases.** Design for them on day one.
- **Classify every failure**: transient, permanent, configuration, unknown. Retry the first, dead-letter the second, pause on the third.
- **Three tiers**: short in-process retry, delayed retry outside the lock, then a dead-letter queue.
- **Always add jitter, and count your retries across layers.**
- **When a dependency is down, stop receiving.** The broker is the safest place for a message to wait.
- **A DLQ needs an alert at depth > 0, an owner, a reason on every message and a tested, rate-limited replay path.**
- **Kafka gives you nothing for free here**: DLQ topics, retry topics and key-level parking are yours to build.
- **Sagas replace transactions with compensations.** Order steps so the pivot comes last, and orchestrate anything involving money.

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
