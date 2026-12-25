---
title: Chapter 5 · Idempotency, retries and sagas
track: Services
date: 2026-12-01
summary: Networks fail, retries create duplicates, and one transaction cannot cover many services. This chapter shows how SwiftBite stopped charging customers twice. It uses idempotency keys, Polly, dead-letter queues, sagas and the transactional outbox on Azure.
---

A phone buzzes on a sofa. A few seconds later, it buzzes again. The two messages are exactly the same, and the person who reads them stops smiling. After this chapter, you can make a call safe to repeat, and you can undo a half-finished order across several services.

## Learning objectives

After reading this page, you'll be able to:

- Explain why a timeout does not mean failure
- Make actions safe to repeat with idempotency keys
- Retry calls carefully with backoff
- Use a saga to finish or undo work across services
- Publish events reliably with an outbox

## In short

Every network call can **fail, time out or succeed without you knowing it**.

- Retrying fixes many failures. But it creates **duplicates** (the same action done twice).
- The fix is to make operations **idempotent** (safe to repeat).
- Retry **carefully**. Use backoff (wait longer each time), jitter (random waits) and circuit breakers (stop calling a broken service for a while).
- Move messages that always fail to **dead-letter queues** (side queues).
- The monolith had one database transaction. Replace it with **sagas** (a chain of steps), **compensations** (undo steps) and the **transactional outbox** (save the event with the data).

On Azure, we use Service Bus, Durable Functions, Azure SQL or Cosmos DB, and Polly in .NET.

> **Related tracks:** [Observability and SRE: Ch 4 · SLIs, SLOs, SLAs and error budgets](#sre-slos); [Finance Domain: Ch 2 · Double-entry accounting and immutable ledger architecture](#fin-ledger).

## Words you need

| Word | Simple meaning |
|---|---|
| Timeout | We stopped waiting for an answer |
| Retry | Try the same call again |
| Idempotent | Safe to repeat. Doing it twice gives the same result as once. |
| Idempotency key | A unique ticket number for one action |
| Backoff and jitter | Wait longer each time, with a random part |
| Circuit breaker | A switch that stops calls to a broken service for a while |
| Bulkhead | A limit on how many calls one service can use at once |
| Broker | The system that holds and delivers messages, such as Service Bus |
| Dead-letter queue | A side queue for messages that cannot be processed |
| Saga | Steps in several services, each with its own undo step |
| Compensation | A new action that undoes an earlier one, such as a refund |
| Outbox | A table where events wait to be sent |
| Inbox | A table of messages already processed |
| Eventual consistency | Parts may disagree for a short time, then they agree |

## The crisis

**Thursday, 19:12. SwiftBite has 3 million users.**

Geeta is back. Last month her checkout failed. She is giving SwiftBite another chance. She orders dinner from **Spice Route Kitchen** again. The order is **ORD-7781**, her favourite basket, for 1,240 rupees.

This happens inside the system, in 3.2 seconds:

1. The Ordering service calls Payments: "Authorise 1,240 for ORD-7781."
2. Payments calls **PayFlow**, the outside payment company.
3. PayFlow charges Geeta's card. **Success.** It sends the response back...
4. ...but the response is lost. A busy network link between PayFlow and Azure drops the packets (small pieces of data). After 3 seconds, Payments' `HttpClient` **times out**.
5. Payments sees a timeout and does what the code says: **retry**. For PayFlow, this is a new request. So it charges Geeta's card **again**. This time the response arrives.
6. Payments returns success. The order goes through. Geeta gets her biryani.

But her banking app shows two charges of 1,240. She is on the sofa. Her phone buzzes twice, a few seconds apart, with two identical messages from her bank. She looks at them. Then she opens the SwiftBite app to find the support button.

The same 3.2 seconds as a sequence diagram:

```mermaid
sequenceDiagram
  participant ORD as Ordering
  participant PAY as Payments
  participant PF as PayFlow
  ORD->>PAY: Authorise 1,240 for ORD-7781
  PAY->>PF: Charge request
  PF->>PF: Charge Geeta's card
  PF--xPAY: Success, but the response is lost
  Note over PAY: Times out after 3 seconds
  PAY->>PF: Retry, a brand-new request
  PF->>PF: Charge Geeta's card again
  PF-->>PAY: Success
  PAY-->>ORD: Authorised
  Note over ORD,PF: One order, two charges of 1,240
```

> **Geeta (to support, 21:04):** "You charged me twice. Again. Last month I could not order. Now you take double. I am leaving."

On Friday morning, the finance team finds **1,812 duplicate charges**. They come from Thursday evening, when PayFlow was slow. Refunds take 5–7 days to arrive. The social media team spends the weekend saying sorry.

In the post-mortem (the review meeting after a failure), Amit is honest:

> **Amit:** "I wrote the retry policy. In the monolith we never retried payments. There was no network call in the middle of the transaction. When we moved Payments out, I added retries everywhere to be safe."
> **Meera:** "So the retry should have protected customers. Instead, it charged them twice."
> **Ritu:** "A timeout does not mean the call failed. It means *you don't know*. That is the whole problem."

> **Aha!** A timeout can mean **three** things:
> - the request never arrived,
> - it arrived and failed, or
> - it **arrived and succeeded, but the answer was lost**.
>
> Retrying is safe only if the receiver can say "I have already done this one."

## The concept in plain English

> [!IMPORTANT]
> When a call times out, you don't know the result. Design every retry with that in mind.

### The eight fallacies of distributed computing

In the 1990s, engineers at Sun Microsystems (L. Peter Deutsch and colleagues) made a list. It shows wrong beliefs that new developers have about distributed systems (software on many machines). All of them are **false**:

| # | The wrong belief | What really happens at SwiftBite |
|---|---|---|
| 1 | The network is reliable | Packets are lost. PayFlow responses disappear. |
| 2 | Latency (delay) is zero | Every hop (network step) adds milliseconds. Ten hops add up. |
| 3 | Bandwidth is infinite | Rider GPS data and big menus share the same limited network |
| 4 | The network is secure | An attacker can target every hop ([Chapter 10](#services-security)) |
| 5 | Topology (network layout) doesn't change | With autoscaling, instances start and stop every minute |
| 6 | There is one administrator | Azure, PayFlow, the SMS provider: many owners, each with their own change times |
| 7 | Transport cost is zero | Converting data, sending it out of Azure and gateway fees all cost real money |
| 8 | The network is all the same | Different protocols, SDKs, versions and clouds |

Every pattern in this chapter exists because one of these beliefs caused a real problem. For example, Geeta's evening went wrong because of number 1.

**In plain English:** inside one process (one running program), a method call always arrives, at once and for free. Across a network, this is not true. Code that expects it to be true fails in ways that look random.

> **Boundary check:** these points do not mean "avoid networks". Use them as a checklist for every call that crosses a network. A call inside one process does not need the tools in this chapter. An example is Ordering calling its own pricing code.

### The failure modes you must design for

| Failure mode | What it looks like | Danger |
|---|---|---|
| **Timeout** | No answer before the time limit | You don't know if the work happened |
| **Partial failure** | Step 1 and 2 succeeded, step 3 failed | Data is only half updated across services |
| **Transient (short-lived) error** | 503, 429, connection reset. It works a second later. | Safe to retry, *if* the operation is idempotent |
| **Permanent error** | 400, 404, validation failure | A retry only wastes time and money |
| **At-least-once delivery** | The broker delivers a message. The consumer (receiver) crashes before it finishes. The broker delivers it again. | The same message is processed twice |
| **Duplicates** | Client retries, user taps twice, gateway retries, broker sends again | Double charges, double orders, double emails |
| **Out-of-order delivery** | "Order cancelled" arrives before "Order placed" | Wrong final state |
| **Slow dependency** | Not down, only slow | Threads wait and pile up. The slowness spreads to the callers. |

> **Aha!** "Exactly-once delivery" across a network is, in practice, impossible. But you can build this:
>
> **at-least-once delivery + idempotent processing = effectively-once results**
>
> Remember this line well. The whole chapter is built on it.

**In plain English:** a remote call can end in more ways than "worked" or "failed". The dangerous one is "it worked, but nobody told you".

**The everyday example:** you pay a parking machine by card, and the screen freezes. Did it take the money? If you pay again, you may pay twice. If you leave, you may get a fine. Only a receipt number that you can check later can answer this. An idempotency key is that number.

> **Boundary check:** exactly-once processing **does** exist inside one system. Examples are a Service Bus transaction across entities in one namespace, or a database transaction. It stops where a second system with its own data begins, such as PayFlow. See [Exactly-once: the myth and the careful version](#messaging-delivery/h-exactly-once-the-myth-and-the-careful-version).

> **Mini-challenge:** Payments calls PayFlow and gets a `503` after 2.9 seconds. Can you be sure Geeta was not charged?
>
> <details><summary>Answer</summary>
>
> Usually, but not certainly. A `503` from PayFlow's own servers normally means "not processed". But a proxy (a server in between) may send a `503` after PayFlow did the work.
>
> Treat anything that is not a clear success or a clear business "no" as "unknown". Then either retry with the same idempotency key, or ask PayFlow about the reference before you try again.
>
> </details>

### Idempotency: the lift button

Press a lift's call button once, and the lift comes. Press it ten more times because you are impatient. The lift still comes **once**. That is idempotency: **doing it again has the same effect as doing it once**.

There are two kinds:

| Kind | How | Example |
|---|---|---|
| **Natural idempotency** | The operation is already safe to repeat | `PUT /orders/ORD-7781/address` with the full address; `DELETE /cart/items/42`; "set status to Delivered" |
| **Artificial idempotency** | A unique key makes an unsafe operation safe to repeat | `POST /payments` with `Idempotency-Key: 3f8a…`. The server remembers the key and the result. |

HTTP gives a hint. `GET`, `PUT` and `DELETE` are *defined* as idempotent. `POST` and `PATCH` are not. But "defined" is not the same as "built that way". A `PUT` that adds 1 to a counter is not idempotent, whatever the standard says.

Back to the lift: its button is safe to repeat only for a while. Press it after the lift has come and gone, and the lift comes again. Idempotency keys work the same way. They protect you for a period of time, not forever.

**A worked example: tipping the rider.** Sonu delivers ORD-7781 and Geeta adds a tip. Here are two designs. A retry calls each one twice:

| Request | After call 1 | After call 2 | Safe to retry? |
|---|---|---|---|
| `POST /orders/ORD-7781/tip` with "add 50" | Tip 50 | Tip 100 | No |
| `PUT /orders/ORD-7781/tip` with "tip is 50" | Tip 50 | Tip 50 | Yes |

We changed the **meaning** of the request from "change by" to "set to". This made it naturally idempotent. It needs no key table.

> **Boundary check:** "set to" is idempotent, but it is still unsafe when requests arrive **in a mixed order**. Geeta sets the tip to 50 and then to 80. The first request is retried after the second one. The tip ends at 50. When order matters, add a version number (an ETag or rowversion) to "set to" updates.

> **Watch out!** Extra actions caused by a write. Setting the status to `Delivered` twice leaves the same state. But if each call also sends "your order has arrived", the customer gets two messages. Send the message when the status **changes**, not on every call.

### How an idempotency key works

1. The **client** (the app) creates a unique key (a GUID) **once for each user action**. An example is when Geeta taps "Pay". It sends the key with every attempt: `Idempotency-Key: 3f8a2c1e-…`.
2. The **server** tries to save the key in an idempotency table. The table has a **unique constraint** (the database allows each key only once).
3. If the save works, this is the first attempt. Do the work, save the **response** with the key, and return it.
4. If the save fails because the key already exists:
   - If the saved record is **completed**, return the **saved response**. Do not do the work again.
   - If it is **in progress** (another attempt is running now), return `409 Conflict` or a `425`-style "try again shortly".
5. Keys **expire** (end) after a sensible time, for example 24 hours to 7 days. Then they are deleted.

Three small rules that people often miss:

- **Same key, different data = error.** A client sends key `3f8a…` with 1,240, and later with 1,500. Reject the second one (`422`). Store a hash (a short fingerprint) of the request body and compare.
- **The race condition.** Two attempts arrive at the *same millisecond* on two instances. Only the database's **unique constraint** can safely choose one. A code check ("if it exists, else insert") has a gap between the check and the insert.
- **Create the key where the user's action starts, not inside the retry loop.** A new key for each attempt is useless.

**In plain English:** the client gives each action a unique ticket number. The server keeps a list of tickets it has already served, with the answer it gave.

**The everyday example:** a theatre cloakroom. You give them your coat and get ticket 47. If you come back twice with ticket 47, you get the same coat, not a second coat. If someone brings ticket 47 with a different coat, the attendant knows something is wrong.

**A worked example: three attempts with one key** (Geeta's tap, key `3f8a…`):

| Time | Attempt | Table before | Server does | Client gets |
|---|---|---|---|---|
| 19:12:00.0 | 1 | Empty | Inserts `3f8a`, InProgress; starts checkout | Nothing yet: her phone loses signal |
| 19:12:01.5 | 2 (app retry) | `3f8a` InProgress | Unique key violation; status InProgress | `409`: try again shortly |
| 19:12:03.0 | 3 (app retry) | `3f8a` Completed, response stored | Unique key violation; hash matches; Completed | The stored `202`, header `Idempotent-Replay: true` |

One checkout ran. All three requests got answers that agree.

> **Boundary check:** a key protects only within its **scope** (where it applies) and its **lifetime**. If the app retries after the key has expired (24 hours here), the server treats it as new. So the expiry time must be much longer than any client keeps retrying. This includes requests that phones store while offline.

> **Watch out!** Should you save a failure? Say attempt 1 fails with a `500` and you save that response. Then every retry gets the same `500` forever. Save final business results (success, card declined). For unexpected errors, delete the key, so a retry can try again.

> **Mini-challenge:** to "be safe", a developer creates the idempotency key inside the app's retry helper, just before each send. What happens on Thursday evening?
>
> <details><summary>Answer</summary>
>
> Every retry has a new key. So the server sees three different actions and can run checkout three times. Create the key once for each user action (the tap on "Pay"). Every attempt of that action must use the same key.
>
> </details>

Here are the steps and rules together. This is how the server decides:

```mermaid
flowchart TB
  req["Request arrives<br/>with an Idempotency-Key"]
  ins{"Insert the key<br/>under a unique constraint"}
  work["First attempt<br/>do the work, store the response"]
  hash{"Same request hash<br/>as the stored one?"}
  st{"Stored record status?"}
  replay["Return the stored response<br/>no work redone"]
  busy["409 Conflict<br/>try again shortly"]
  bad["422<br/>key reused with a different payload"]
  req --> ins
  ins -->|"insert succeeds"| work
  ins -->|"key already exists"| hash
  hash -->|"no"| bad
  hash -->|"yes"| st
  st -->|"completed"| replay
  st -->|"in progress"| busy
```

> **Watch out!** The idempotency key must go **all the way down**. SwiftBite's Payments service can be perfectly idempotent, and Geeta can still pay twice. This happens if Payments does not send an idempotency key to **PayFlow**. Most payment providers accept one. Use it, and build it from fixed data, so it is always the same (for example, `ORD-7781:auth:1`).

### Idempotent consumers: the inbox

The broker sometimes delivers a message again. An **idempotent consumer** saves the ID of each message it has processed in a **processed-messages (inbox) table**. It does this **in the same database transaction** as the work.

If the message arrives again, the insert fails. The consumer then acknowledges (confirms) the message and does not repeat the work.

"The broker gave me the same message twice," Amit says. "Is it broken?"

"No," Ritu says. "The consumer crashed before it could confirm. So the broker plays safe and brings the message again."

"So the consumer keeps a list of what it has done, and skips the repeat."

"Yes. And it writes that list in the same transaction as the work."

**The everyday example:** a guest list at a wedding party. A guest comes back in from the car park. The usher sees the name is already ticked and does not give them a second table.

Service Bus also has **duplicate detection**. A sender sets a `MessageId`, and the queue or topic has duplicate detection turned on. Service Bus then drops any message with a `MessageId` it saw within a **time window that you set**.

The default is 10 minutes (check the current maximum). This is useful, but it does **not** replace idempotent consumers:

- It only catches duplicates **sent** to the broker within the window. It does not catch a second delivery **after** a consumer crashes.
- It only works if the sender sets a **meaningful** `MessageId` (not a new GUID for each send). For example, the ID of the outbox row stays the same on every send.
- Longer windows reduce throughput (messages per second).

> **Boundary check:** the inbox protects only work done **in the same database transaction** as the inbox row. Your code may also send an email or make an HTTP call. A failed transaction does not undo these, so they can still happen twice. Give them their own idempotency key, or send them through an outbox.

> **Watch out!** A message ID that changes. If the sender creates a new `MessageId` on every send, the inbox thinks each send is new. Build the ID from the business event, as the outbox does.

### Retries done right

Retries are like medicine. The right amount helps. Too much does great harm.

**In plain English:** retry only failures that will probably pass. Retry only operations that are safe to repeat. And retry only as often as the weak service can handle.

**What to retry:**

| Retry | Don't retry |
|---|---|
| Connection reset, short DNS (name lookup) problem | `400 Bad Request`, validation errors |
| `408 Request Timeout` (if idempotent) | `401` / `403` (fix the sign-in or permission instead) |
| `429 Too Many Requests` (wait as long as `Retry-After` says) | `404 Not Found` (usually) |
| `500`, `502`, `503`, `504` (if idempotent) | `409 Conflict` from business rules |
| Broker "server busy" exceptions | Non-idempotent operations without a key |

**How to retry:**

- **Exponential backoff:** wait 200 ms, then 400, 800, 1,600… The wait doubles each time, so a weak service gets time to recover.
- **Jitter:** add a random amount to each wait. Without it, a thousand clients that failed at the same moment all retry at the same moment. This is called a **thundering herd**.
- **A small limit:** 2–4 attempts for calls a user is waiting for. Users will not wait 30 seconds anyway.
- **A retry budget:** across a service, retries should be only a small part of the traffic (say, at most 10–20% extra). If everything is failing, retrying everything only doubles the load on a failing service.

**Retry storms** happen when every layer retries. The mobile app retries 3×. APIM retries 3×.

Ordering retries 3×. Payments retries 3×. One failing call becomes **3 × 3 × 3 × 3 = 81** calls to PayFlow.

A good rule: **retry at one layer only**. Usually this is the layer closest to the failing service. The other layers should fail fast.

**A worked example: the retry times for one call.** The base wait is 200 ms, with exponential backoff, full jitter and two retries (random values are illustrative):

| Attempt | Longest possible wait | Real wait (random, up to the longest) | Time passed so far |
|---|---|---|---|
| 1 | | 0 ms | Attempt times out at 1.0 s |
| 2 | 400 ms | 130 ms | 2.13 s after this attempt also times out |
| 3 | 800 ms | 610 ms | 3.74 s: last try |

Now a thousand clients that failed together spread their retries over a 400 ms window, then over an 800 ms window. They no longer arrive together.

> **Boundary check:** all attempts must fit inside the **total** time limit. Here, two retries of a 1-second attempt plus the waits take about 3.7 seconds. With a 4-second limit there is no room for a third. A third retry would only make the caller time out.

> **Watch out!** A very large `Retry-After`. PayFlow may say "retry after 120 seconds". A call that a user waits for should then fail now (or use a fallback, a backup answer). It should not wait. Follow long `Retry-After` values only in background work.

> **Mini-challenge:** APIM is set to retry `POST /checkout` once on `504`. The checkout API has the idempotency filter. Is this safe?
>
> <details><summary>Answer</summary>
>
> It is safe from duplicates. The retry has the same `Idempotency-Key`. So it gets the saved response again or gets a `409`.
>
> But it is still a second retry layer on top of the app's own retries. So it adds more load during an outage. Choose one layer for checkout (the app, which owns the key) and turn off the gateway retry.
>
> </details>

### Timeouts and deadlines

A call with no timeout may wait forever. There are two kinds of timeout:

- **Attempt timeout:** how long one try may take (for example 2 s).
- **Total timeout (deadline):** how long the whole operation may take, with retries included (for example 8 s).

**Deadline propagation** (passing the time limit down): say the user's request has 8 seconds in total, and Ordering has already used 5. Ordering should tell Payments "you have 3 seconds". Payments should not start a new 8-second limit.

In .NET you mostly do this with a `CancellationToken` that carries the deadline into every call. gRPC has built-in deadline headers.

**In plain English:** decide early how long you will wait. Tell every service below you how much time is left.

**The everyday example:** guests arrive at 8, and you finish shopping at 7:30. So you do not start a slow dish. You tell the kitchen "30 minutes" and choose a quick dish.

**A worked example: the 8-second checkout budget** (illustrative):

| Hop | Starts with | Uses | Passes down |
|---|---|---|---|
| Ordering | 8.0 s | 1.0 s on pricing and promotions | 7.0 s minus 0.5 s kept to send the reply: 6.5 s |
| Payments | 6.5 s | 0.2 s on Accounts | 6.3 s. Its PayFlow pipeline limits itself to 4 s anyway. |
| PayFlow call | 4.0 s | Up to 3 attempts | Nothing: it is the last hop |

> **Boundary check:** a deadline stops **your** waiting. It does not stop the remote work. When Payments stops at 6.5 seconds, PayFlow may still finish the charge. Deadlines limit delay. Only idempotency and reconciliation (comparing records later) control the side effects.

### Circuit breakers: the fuse box

Sometimes a service you depend on is clearly down. Calling it again and again makes things worse:

- your threads wait,
- your users wait, and
- the service cannot recover under the load.

A **circuit breaker** is like the fuse box in your house. When there is an electrical fault, the fuse cuts the power until it is safe.

```mermaid
flowchart TB
  C["Closed<br/>calls flow normally<br/>failures are counted"]
  O["Open<br/>calls fail fast<br/>no traffic to the dependency"]
  H["Half-open<br/>a few trial calls allowed"]
  C -->|"failure ratio over threshold<br/>within the sampling window"| O
  O -->|"break duration elapsed"| H
  H -->|"trial calls succeed"| C
  H -->|"a trial call fails"| O
```

While the breaker is **open**, you need a **fallback** (a backup answer). It can be a saved value, a default, a smaller service ("Promotions unavailable, you can still order at full price"), or a clear error.

**In plain English:** after many failures, stop calling the broken service for a while. Fail at once instead. Then test carefully to see if it works again.

A house fuse stays off until a person resets it. A circuit breaker resets itself. After the break time, it lets a few test calls through (half-open). If they succeed, it closes.

**A worked example: Payments → Accounts with the settings in Step 5** (failure ratio 0.2, minimum throughput 50 calls, 30-second window, 15-second break):

| Situation in the last 30 s | Breaker |
|---|---|
| 40 calls, 20 failed (50%) | Stays closed: fewer than 50 calls, not enough data |
| 300 calls, 45 failed (15%) | Stays closed: below the 20% limit |
| 300 calls, 90 failed (30%) | **Opens**: calls fail at once for 15 s, then a test call goes through |

> **Boundary check:** a breaker protects the **caller** and gives the other service time to recover. It does not make the operation succeed. Without a fallback, an open breaker only turns slow failures into fast ones. That is still much better for your threads. For tuning, see [Pattern: Circuit Breaker](#dp-resilience/h-pattern-circuit-breaker).

> **Watch out!** Each instance has its own breaker. With 12 Payments instances, each has its own view. Some breakers may be open while others still send traffic. This is normal. Do not expect one switch for all.

### Add jitter so circuit breakers don't probe together

Each copy of a service usually has its own circuit breaker. After the break time, a breaker lets a test call through to see whether the other side has recovered.

Now picture many copies of SwiftBite's Ordering service calling PayFlow. PayFlow fails, so all breakers open at about the same moment. With one fixed break time, they all test together too. If the tests pass, full traffic returns at once. A service that's only just back may fall over, and the cycle repeats.

Jitter means a random extra amount added to a wait. It spreads the tests over time, so PayFlow sees a few callers first. In Polly v8, a break duration generator can do this. The shape is below, so check the current docs.

```csharp
var options = new CircuitBreakerStrategyOptions<HttpResponseMessage>
{
    BreakDurationGenerator = _ => ValueTask.FromResult(
        TimeSpan.FromSeconds(20 + Random.Shared.Next(0, 20)))
};
```

Jitter softens the wave, but doesn't limit total traffic. The service being called still needs rate limits or load shedding.

To check it, chart breaker state changes from all copies, second by second. Before the change you see tall spikes. After it, the test calls are spread out.

### Bulkheads, fallbacks and load shedding

| Pattern | Everyday example | What it does | SwiftBite example |
|---|---|---|---|
| **Bulkhead** | Separate watertight rooms in a ship | Limits how many calls can go to one service at the same time. So one slow service cannot use all the threads. | At most 50 calls to Promotions at once, per instance |
| **Fallback** | A spare tyre | A simpler answer when the real one fails | If the ranking service is down, show the menu without "popular" labels |
| **Load shedding** | A guard at a full club | Rejects some work early (`503` with `Retry-After`) to protect the rest | During the cricket final, delay "recommendations" calls but always accept checkouts |
| **Rate limiting** | A turnstile (entry gate) | Limits how many requests each client can send | Done at the gateway, see [Chapter 7](#services-gateways) |

**In plain English:** give each service you depend on its own limited share of your resources. Then one bad service cannot use them all.

**A worked example: choosing the size of the Promotions bulkhead.** Promotions normally answers in 100 ms. So 50 calls at once per instance can handle about 500 calls a second. When Promotions slows to 2 seconds, the same 50 slots handle only 25 a second.

Call 26 is rejected at once, and checkout uses full price. Without the bulkhead, waiting calls would pile up with no limit. They would hold threads and connections that checkout needs.

> **Boundary check:** bulkheads and load shedding **reject** work to protect the rest. So someone gets a worse answer. Decide early which work you can drop (recommendations, labels) and which you cannot (checkout, payments).

### Keep the backup path busy with real traffic

A standby path is a second route you use when the first one fails, such as a second SMS or payment provider. A path that never carries traffic can break without anyone knowing.

Its password may expire, its limits may be tiny, or your code for it may no longer match. You'd find out on the worst day. So send it a small, steady share of real traffic. SwiftBite could send 5% of order texts through the second provider, as an illustration. Also check that it has room for the full load.

The switch needs care too. It often reacts only to errors. A provider can answer "accepted" and then deliver nothing. Watch an outcome that needs success at the far end, such as delivery receipts or codes that customers type in.

Switching can create duplicates, when the first provider sends late after all. Decide which messages may be sent twice. Check whether both providers depend on the same network underneath.

Prove it with a planned drill. Turn off the main path for a short time, and measure how long the switch takes. Count what was lost or doubled.

### Dead-letter queues: the hospital ward for messages

Some messages can never be processed. Examples are broken JSON, a link to a deleted restaurant, or a bug in the consumer. If the broker delivers them again and again forever, they block the queue and waste CPU. These are **poison messages**.

A **dead-letter queue (DLQ)** is a side queue. The broker moves messages there when it cannot deliver or process them. In Service Bus, every queue and subscription has its own DLQ. Messages go there when:

- they pass the **max delivery count** (each failed attempt adds 1),
- they **expire** (their time-to-live ends) and dead-lettering on expiry is turned on,
- a filter rule fails to run, or
- your code **moves them there on purpose** with a reason ("RestaurantNotFound").

A DLQ helps only if someone **looks at it**:

- send an alert when the number of messages in the DLQ grows (the KQL query is in [Chapter 4](#services-observability)),
- build tools to check, fix and **send messages again**, and
- save a reason on every message you move there yourself.

**In plain English:** a message that keeps failing is moved to one side. It stops blocking the others, and a person can look at it.

> **Boundary check:** a DLQ keeps a message. It does not fix it. A DLQ with no alert only loses data more slowly.

> **Watch out!** Dead-lettered messages do not expire. Service Bus does not apply time-to-live in the DLQ. So the messages stay until someone removes them. Plan for the space, and clean up after you send them again.

### Transactions: from ACID to sagas

In the monolith, checkout was one database transaction (a group of steps that all succeed or all fail):

```sql
BEGIN TRANSACTION;
  INSERT INTO Orders ...;
  INSERT INTO Payments ...;
  UPDATE RestaurantCapacity ...;
  INSERT INTO DeliveryJobs ...;
COMMIT;  -- all or nothing
```

**ACID** means:

- Atomic (all or nothing),
- Consistent (the rules stay true),
- Isolated (others do not see half-done work),
- Durable (once saved, it stays).

This is very nice. But it works only because everything is in **one database**.

Now Ordering, Payments, Catalog and Delivery each own their data ([Chapter 3](#services-data)). No single `COMMIT` can cover four databases and an outside payment provider.

**Why not two-phase commit (2PC)?** In 2PC, a coordinator (a leader) asks everyone to "prepare", and then to "commit". It exists, but microservices in the cloud avoid it because:

- Every member must support it. PayFlow, Service Bus and most cloud databases do not join such transactions with your services.
- It **locks resources** while it waits. So one slow member blocks everyone. For example, a slow Delivery database would keep rows in Payments locked.
- If the coordinator crashes at the wrong moment, members can be stuck, not knowing what to do.
- It ties services closely together while they run. We split them to avoid exactly this.

So we accept **eventual consistency** and use **sagas**.

**In plain English:** now the data is in several databases and an outside provider. There is no single "commit" button. You need another way to keep everything correct.

**The everyday example:** planning a wedding. The hall, the food company and the band each have their own contract. No single form books all three or none. If the hall cancels, you must call the food company and the band yourself. The band may keep the deposit.

### The Saga pattern

A **saga** is a chain of **local transactions**, one in each service. Each step saves its own work and then publishes an event or a reply. If a later step fails, the saga runs **compensating actions** to undo the effects of earlier steps.

> **Aha!** A compensation is **not a rollback**. You cannot un-send an email or remove a card charge. You *give a refund*, *send an apology* or *release the booking*. Compensations are new business actions that cancel the meaning of the old ones. They must be idempotent too.

This is SwiftBite's checkout saga:

| Step | Service | Local transaction | Compensation if a later step fails |
|---|---|---|---|
| 1 | Ordering | Create order in `Pending` | Mark order `Cancelled` |
| 2 | Payments | Authorise payment (hold the money, do not take it yet) | Cancel (void) the authorisation |
| 3 | Catalog / Partner | Restaurant confirms it can cook the order | Tell the restaurant to drop the order |
| 4 | Delivery | Assign a rider | Release the rider |
| 5 | Payments | Capture payment (take the money) | This is the last step. If it fails, retry. If it can never succeed, run the undo steps above and tell the customer. |

**In plain English:** a saga is a list of steps across services. Each step has a matching "undo" step. If a later step fails, the undo steps run in reverse order.

**A worked example: Spice Route says no.** At 19:12 on a Friday, ORD-7781 starts its saga. The restaurant rejects it at step 3, because the kitchen is closing:

| Time | Step | Order state | Geeta's card |
|---|---|---|---|
| 19:12:00 | 1. Order created | `Pending` | Untouched |
| 19:12:02 | 2. Payment authorised | `Pending` | 1,240 **held**, not taken |
| 19:13:10 | 3. Restaurant rejects | `Pending` | Held |
| 19:13:11 | Compensate 2: void the authorisation | `Pending` | Hold released |
| 19:13:12 | Compensate 1: cancel the order, notify Geeta | `Cancelled` | Never charged |

The good design choice is **authorise first, capture last**. The money step that cannot be undone comes at the end.

> **Boundary check:** sagas do not give **isolation** (hiding half-done work). Between 19:12 and 19:13, other parts of the system can see a `Pending` order with money on hold. Plan for this. Show "awaiting restaurant". Nothing should treat `Pending` as confirmed.

> **Watch out!** A compensation can also fail. The call to cancel the authorisation can time out. Compensations need retries, idempotency keys and, at the end, a queue for a person to handle. Never just "try once and hope".

> **Mini-challenge:** a developer wants to capture the payment at step 2, "so restaurants never cook unpaid orders". What changes if no rider can be found at step 4?
>
> <details><summary>Answer</summary>
>
> The undo step becomes a **refund** instead of a cancel. Refunds take days to reach the customer and cost fees. Her bank statement shows a charge and a refund. Authorise early and capture late. The hold already guarantees the money, with none of these problems.
>
> </details>

There are two ways to run a saga:

| | **Choreography** | **Orchestration** |
|---|---|---|
| **How** | Each service listens for events and decides what to do next | One central orchestrator (controller) tells each service what to do and keeps track of the state |
| **Everyday example** | A jazz band: everyone listens and answers | An orchestra with a conductor |
| **Pros** | No central part. Services depend little on each other. Easy for 2–3 steps. | You see the whole flow in one place. Easy to add steps, timeouts and compensations. Easier to debug. |
| **Cons** | The flow is spread across services. Services can start to depend on each other in a circle. Hard to see "where is this order?" | The orchestrator is one more service to build and run. There is a risk of putting business logic in the wrong place. |
| **Best for** | Short flows that rarely change | Long or complex flows with many ways to fail, like checkout |
| **Azure options** | Service Bus topics, Event Grid | Durable Functions, a workflow service on Container Apps, Logic Apps for flows that connect many systems |

```mermaid
flowchart TB
  S["Checkout saga orchestrator<br/>Durable Functions"]
  O1["1 Ordering<br/>create order Pending"]
  P1["2 Payments<br/>authorise"]
  R1["3 Restaurant<br/>confirm"]
  D1["4 Delivery<br/>assign rider"]
  P2["5 Payments<br/>capture"]
  OK["Order Confirmed"]
  CP["Compensate<br/>void auth, release rider,<br/>cancel order, notify customer"]
  S --> O1 --> P1 --> R1 --> D1 --> P2 --> OK
  P1 -->|"declined"| CP
  R1 -->|"restaurant rejects"| CP
  D1 -->|"no rider in 10 min"| CP
```

### The transactional outbox: the dual-write trap

This is a common bug. Ordering saves the order and then publishes `OrderPlaced`:

```csharp
await db.SaveChangesAsync();              // 1. commit to SQL
await sender.SendMessageAsync(evt);       // 2. publish to Service Bus
```

What if the program crashes between 1 and 2? The order exists, but nobody hears about it: no payment, no restaurant, no rider. If you swap the lines, you get the opposite bug: an event for an order that was never saved.

"How often does a program crash exactly between two lines?" Meera asks.

"Not often," Ritu says. "But then one family waits for a dinner that no kitchen knows about."

This is the **dual-write problem**. You cannot write to two different systems as one all-or-nothing step.

**The everyday example:** you plan to post a letter after you write in your diary. If the phone rings in between, you forget the letter. With the outbox, you write the letter on the diary page itself. A postman reads the diary every few seconds and posts anything not yet posted.

The **transactional outbox** fixes this:

1. In the **same database transaction** as the order, add the event to an `Outbox` table.
2. A separate **publisher** (a small background process) reads the unsent rows. It sends them to Service Bus and marks them as sent.
3. If the publisher crashes after sending but before marking, it sends again when it restarts. This is **at-least-once**. It is fine, because consumers are idempotent (the inbox). Also, the outbox row ID becomes the `MessageId`, so Service Bus duplicate detection catches most repeats.

The **inbox** is the same idea on the receiving side. Save the message ID in the same transaction as the work.

> **Aha!** Use an outbox when sending, an inbox when receiving, and idempotency keys on every request. Together they give you **effectively-once** business results, even though delivery is **at-least-once**.

> **Boundary check:** the outbox promises that the event is sent **at some point**, not **when**. If the publisher is stuck, orders save fine but nothing else happens. For example, Geeta's order is safe in the database, and Spice Route Kitchen never hears of it. Set an alert on the age of the oldest unsent row, not only on errors. Message order is also kept only per publisher: see [Ordering through the outbox](#messaging-outbox/h-ordering-through-the-outbox).

> **Watch out!** Events that nobody should see. If the transaction is rolled back, the outbox row is rolled back too. So there is no event for an order that never existed. That is the point. Do not "improve" speed by writing the outbox row in a separate transaction.

### Eventual consistency, explained to humans

"Eventually consistent" worries product managers. Explain it like this: **"for a few seconds, different parts of the system may disagree, and then they agree."** The key is to design what the **user sees** during those seconds:

| Moment | What Geeta sees | What's happening |
|---|---|---|
| Tap "Pay" | "Placing your order…" | Saga started; order `Pending` |
| 1–2 s | "Payment approved. Confirming with Spice Route Kitchen…" | Authorised; waiting for restaurant |
| 3–30 s | "Your order is confirmed! Finding a rider…" | Restaurant accepted |
| Within minutes | "Sonu is on the way" | Rider assigned |
| If anything fails | "Spice Route Kitchen couldn't take your order. You haven't been charged." | The undo steps ran. The authorisation was cancelled. |

Show honest and exact states. This is better than a loading circle that pretends everything is instant.

### Save first, add the extras later

Some features only decorate the main action, such as a link preview, a thumbnail or a suggestion. If the save waits for them, a slow helper can stop the save.

**The everyday analogy:** the post office takes your parcel now and sends the tracking text later. It doesn't hold the queue until the text goes out.

Ask of each step: "If this fails, should the user's action fail too?" If the answer is no, take it off the save path.

The drawing shows the order.

```mermaid
sequenceDiagram
  participant U as User
  participant A as API
  participant Q as Queue
  participant W as Worker
  U->>A: Post a review with a link
  A->>A: Save the review
  A->>Q: Ask for a preview
  A-->>U: Saved
  Q->>W: Take the job
  W->>W: Fetch the preview, with a time limit
  W->>A: Add it to the review
```

The review appears at once, without a preview. The preview arrives a moment later, or never, and that's fine. To avoid losing the job between the save and the queue, use an outbox (a table that holds messages to send).

The worker needs a short timeout and a limit on retries. The screen needs a sensible look for "no preview yet".

**When not to:** if the step is part of the truth, such as a payment check, it belongs on the main path.

**The mistake:** you wrap the call in `try` and keep it in the request. Errors are caught, but a slow helper still makes every user wait.

### After a timeout, should you send again?

A timeout means you don't know what happened. The other side may have done the work and only the reply was lost.

**The everyday analogy:** the phone cuts out while you give an order. Calling again may get you two dinners. Not calling may get you none.

First try to remove the choice:

- Send your own message ID, and use the provider's duplicate protection if it has any.
- Ask the provider for the status of that ID before you retry.
- Make the receiver safe, so a second copy changes nothing.

If you can do none of these, choose by message type, with the business owner.

| Message | Worse outcome | Choice |
|---|---|---|
| Fraud warning | Not arriving | Retry: twice is better than never |
| Advert | Arriving twice | Don't retry: never is better than twice |
| One-time code | A late or confusing code | Let the user ask again |

Write the message so a second copy does no harm. "Your order 812 is on its way" is safe twice. "We've added 5 points" makes people think they got 10.

Record each send with its ID and state: sent, failed or unknown. Keep "unknown" as its own state, and check it later.

**The mistake:** one retry rule for every message, set by the library's default.

## Monolith vs microservices

"In my first app, an order was there or it wasn't," Meera says. "There was nothing in between."

"Because everything was in one database," Ritu says. "Read the right column. That's all the work that one transaction did for you."

| Concern | Monolith | Microservices |
|---|---|---|
| **Network failures inside an operation** | Rare: calls stay inside one program | Every call can time out or fail |
| **All-or-nothing changes in many steps** | One ACID transaction | Saga of local transactions + compensations |
| **Duplicates** | Mostly a user clicking twice | Retries, repeated delivery and gateways create them everywhere |
| **Publishing events** | Often inside the program, in the same transaction | Dual-write problem. Needs the outbox. |
| **Consistency** | Strong and immediate | Eventual. The screen must show the in-between states. |
| **Retries** | Rarely needed | Essential, but dangerous without idempotency |
| **A slow part** | Slows the program. One profiler (speed tool) shows it. | Spreads to callers through waiting threads. Needs timeouts, breakers, bulkheads. |
| **Bad input** | An exception in one request | A message delivered again forever, unless it is dead-lettered |
| **"What state is this order in?"** | One row | Rows in several services, plus messages still moving. Orchestration helps. |

**In plain English:** the monolith got correct results almost free from one database transaction. Microservices must build this again on purpose, using keys, retries, sagas, outboxes and reconciliation.

> **Mini-challenge:** SwiftBite's monolith also called PayFlow over the network. Why did it never charge twice?
>
> <details><summary>Answer</summary>
>
> It never **retried** the PayFlow call. A timeout just failed the checkout and rolled back the transaction. So the worst case was a charge with no order, not two charges.
>
> When Payments was split out, "retries everywhere" came with it. Retries without idempotency keys turned a lost response into a second charge.
>
> </details>

## The Azure solution

Now you add these protections to checkout, one step at a time.

### The target architecture

Follow one tap from the top to PayFlow, and look for the places that remember what was already done:

```mermaid
flowchart TB
  APP["Mobile app<br/>Idempotency-Key per tap"]
  APIM["API Management"]
  subgraph Ordering["Ordering service"]
    OAPI["Checkout API<br/>idempotency filter"]
    ODB[("Azure SQL<br/>Orders, Idempotency, Outbox")]
    PUB["Outbox publisher"]
  end
  SB["Service Bus<br/>topics, duplicate detection, DLQs"]
  ORCH["Checkout saga<br/>Durable Functions"]
  subgraph Payments["Payments service"]
    PAPI["Payments API<br/>Polly resilience"]
    PDB[("Azure SQL<br/>Ledger, Inbox")]
  end
  PF["PayFlow<br/>idempotency key passed on"]
  REC["Reconciliation job<br/>Container Apps job"]
  APP --> APIM --> OAPI --> ODB
  ODB --> PUB --> SB --> ORCH
  ORCH --> PAPI --> PF
  PAPI --> PDB
  REC --> PDB
  REC --> PF
```

### Step 1: an idempotency table in Azure SQL

The most important line is the `PRIMARY KEY`. It lets only one of two equal requests win:

```sql
CREATE TABLE dbo.IdempotencyKeys
(
    [Key]           NVARCHAR(100)  NOT NULL,
    Scope           NVARCHAR(50)   NOT NULL,     -- e.g. 'checkout', 'refund'
    RequestHash     VARBINARY(32)  NOT NULL,     -- SHA-256 of the request body
    Status          TINYINT        NOT NULL,     -- 0 = InProgress, 1 = Completed
    ResponseStatus  INT            NULL,
    ResponseBody    NVARCHAR(MAX)  NULL,
    CreatedAtUtc    DATETIME2      NOT NULL DEFAULT SYSUTCDATETIME(),
    ExpiresAtUtc    DATETIME2      NOT NULL,
    CONSTRAINT PK_IdempotencyKeys PRIMARY KEY (Scope, [Key])   -- the unique constraint that settles races
);

CREATE INDEX IX_IdempotencyKeys_Expires ON dbo.IdempotencyKeys (ExpiresAtUtc);  -- for the purge job
```

### Step 2: an endpoint filter that enforces it

*Shape only — check names against the package version you install.*

```csharp
public sealed class IdempotencyFilter(IdempotencyStore store, string scope) : IEndpointFilter
{
    public async ValueTask<object?> InvokeAsync(EndpointFilterInvocationContext ctx, EndpointFilterDelegate next)
    {
        var http = ctx.HttpContext;
        if (!http.Request.Headers.TryGetValue("Idempotency-Key", out var keyValues) ||
            string.IsNullOrWhiteSpace(keyValues) || keyValues.ToString().Length > 100)
            return Results.Problem("Idempotency-Key header is required.", statusCode: 400);

        var key = keyValues.ToString();
        http.Request.EnableBuffering();
        var hash = await RequestHasher.Sha256Async(http.Request.Body);   // hash the body, then rewind
        http.Request.Body.Position = 0;

        var claim = await store.TryClaimAsync(scope, key, hash, ttl: TimeSpan.FromHours(24));

        switch (claim.Outcome)
        {
            case ClaimOutcome.Claimed:            // first attempt: do the work
                var result = await next(ctx);
                var (status, body) = await ResultSerializer.CaptureAsync(result, http);
                await store.CompleteAsync(scope, key, status, body);
                return result;

            case ClaimOutcome.AlreadyCompleted:   // replay: return the stored response
                http.Response.Headers["Idempotent-Replay"] = "true";
                return Results.Content(claim.ResponseBody!, "application/json",
                                       statusCode: claim.ResponseStatus!.Value);

            case ClaimOutcome.InProgress:         // a concurrent attempt is running
                return Results.Problem("A request with this key is still being processed.",
                                       statusCode: 409);

            case ClaimOutcome.PayloadMismatch:    // same key, different body
                return Results.Problem("Idempotency-Key was reused with a different request.",
                                       statusCode: 422);
        }
        throw new UnreachableException();
    }
}

// Program.cs
app.MapPost("/checkout", CheckoutHandler.Handle)
   .AddEndpointFilter(sp => new IdempotencyFilter(
        sp.GetRequiredService<IdempotencyStore>(), scope: "checkout"));
```

The store's `TryClaimAsync` relies on the **primary key** to win the race:

```csharp
public async Task<Claim> TryClaimAsync(string scope, string key, byte[] hash, TimeSpan ttl)
{
    try
    {
        await _db.Database.ExecuteSqlInterpolatedAsync($@"
            INSERT INTO dbo.IdempotencyKeys ([Key], Scope, RequestHash, Status, ExpiresAtUtc)
            VALUES ({key}, {scope}, {hash}, 0, {DateTime.UtcNow.Add(ttl)})");
        return Claim.Claimed();
    }
    catch (SqlException ex) when (ex.Number is 2627 or 2601)   // duplicate key
    {
        var existing = await _db.IdempotencyKeys.AsNoTracking()
            .SingleAsync(k => k.Scope == scope && k.Key == key);

        if (!existing.RequestHash.SequenceEqual(hash)) return Claim.PayloadMismatch();
        return existing.Status == 1
            ? Claim.AlreadyCompleted(existing.ResponseStatus, existing.ResponseBody)
            : Claim.InProgress();
    }
}
```

Two production details:

- **Stuck "in progress" rows.** If the instance crashes mid-request, the key stays `InProgress`. Add a `LockedUntilUtc` column; a later attempt may take over a key whose lock has expired.
- **Purge job.** A small scheduled job deletes rows past `ExpiresAtUtc` in batches.

### Step 3: the Cosmos DB variant

If the service stores data in Cosmos DB, use the **item id** to guarantee uniqueness. `CreateItemAsync` returns **409 Conflict** if an item with that id already exists in the logical partition. Set a **TTL** on the container (or item) so keys expire automatically.

```csharp
public async Task<bool> TryClaimAsync(string scope, string key, string hash)
{
    var doc = new { id = $"{scope}:{key}", pk = scope, hash, status = "InProgress", ttl = 86400 };
    try
    {
        await _container.CreateItemAsync(doc, new PartitionKey(scope));
        return true;                                   // first attempt
    }
    catch (CosmosException ex) when (ex.StatusCode == HttpStatusCode.Conflict)
    {
        return false;                                  // seen before: read it and decide
    }
}
```

> **Watch out!** With Cosmos DB, a key is unique only **within a logical partition** (a group of items with the same partition key). Choose a partition key so that all attempts with the same idempotency key go to the same partition. Here it is `scope`. For very high volume, use a hash of the key.

> **Boundary check:** using `scope` as the partition key puts every checkout key in one logical partition. A partition has a size limit and a speed limit (check the current docs). This is fine for small volumes. At SwiftBite's busiest time, partition by a hash of the key, so the load spreads out.

### Step 4: pass the key to PayFlow

```csharp
public async Task<AuthResult> AuthorizeAsync(string orderId, Money amount, int attemptNo, CancellationToken ct)
{
    using var req = new HttpRequestMessage(HttpMethod.Post, "/v1/authorizations")
    {
        Content = JsonContent.Create(new { reference = orderId, amount = amount.Minor, currency = amount.Currency })
    };
    // Deterministic per business intent: the same order and authorisation attempt => same key
    req.Headers.Add("Idempotency-Key", $"{orderId}:auth:{attemptNo}");
    var resp = await _payFlow.SendAsync(req, ct);
    // ...
}
```

`attemptNo` changes only when the **business** decides to try again (for example, Geeta picks a different card). It never changes on a network retry.

### Step 5: Polly v8 resilience with Microsoft.Extensions.Http.Resilience

The **standard resilience handler** puts a ready set of protections around an `HttpClient`. From outside to inside, the order is: **rate limiter → total request timeout → retry → circuit breaker → attempt timeout**.

Its default settings are sensible:

- a total timeout around 30 s,
- a few retries with exponential backoff and jitter,
- a circuit breaker that opens when too many calls fail, and
- a timeout for each attempt around 10 s.

Check the docs for the exact current values.

"One line of code, and we're safe," Amit says. "I'll take the defaults everywhere."

"For checkout too?" Ritu asks. "Would you look at a loading circle for 30 seconds?"

"After five, I'd order pizza."

So tune the values for each service you call.

Think of these layers as boxes inside boxes. Your call goes in through the outer box:

```mermaid
flowchart TB
  app["Your code calls the HttpClient"]
  subgraph RL["Rate limiter"]
    subgraph TT["Total request timeout"]
      subgraph RT["Retry with backoff and jitter"]
        subgraph CB["Circuit breaker"]
          subgraph AT["Attempt timeout"]
            dep["One attempt<br/>to the dependency"]
          end
        end
      end
    end
  end
  app --> RL
```

```csharp
// Payments -> Customer Accounts: a safe, idempotent GET. Standard pipeline, tuned.
builder.Services.AddHttpClient<AccountsClient>(c => c.BaseAddress = new("https://accounts.internal"))
    .AddStandardResilienceHandler(o =>
    {
        o.TotalRequestTimeout.Timeout   = TimeSpan.FromSeconds(4);   // user is waiting
        o.AttemptTimeout.Timeout        = TimeSpan.FromSeconds(1);
        o.Retry.MaxRetryAttempts        = 2;
        o.Retry.BackoffType             = DelayBackoffType.Exponential;
        o.Retry.UseJitter               = true;
        o.CircuitBreaker.SamplingDuration = TimeSpan.FromSeconds(30); // must be >= 2x attempt timeout
        o.CircuitBreaker.FailureRatio     = 0.2;
        o.CircuitBreaker.MinimumThroughput = 50;
        o.CircuitBreaker.BreakDuration    = TimeSpan.FromSeconds(15);
    });

// Payments -> PayFlow: a money-moving POST. Retry ONLY because we send an idempotency key,
// and only on clearly transient failures.
builder.Services.AddHttpClient<PayFlowClient>(c => c.BaseAddress = new("https://api.payflow.example"))
    .AddResilienceHandler("payflow", pipeline =>
    {
        pipeline.AddTimeout(TimeSpan.FromSeconds(10));                       // total
        pipeline.AddRetry(new HttpRetryStrategyOptions
        {
            MaxRetryAttempts = 2,
            BackoffType = DelayBackoffType.Exponential,
            UseJitter = true,
            Delay = TimeSpan.FromMilliseconds(500),
            ShouldHandle = args => ValueTask.FromResult(
                args.Outcome.Exception is HttpRequestException or TimeoutRejectedException ||
                args.Outcome.Result?.StatusCode is HttpStatusCode.ServiceUnavailable
                                               or HttpStatusCode.TooManyRequests
                                               or HttpStatusCode.BadGateway)
        });
        pipeline.AddCircuitBreaker(new HttpCircuitBreakerStrategyOptions
        {
            FailureRatio = 0.3, MinimumThroughput = 20,
            SamplingDuration = TimeSpan.FromSeconds(30),
            BreakDuration = TimeSpan.FromSeconds(30)
        });
        pipeline.AddTimeout(TimeSpan.FromSeconds(3));                        // per attempt
    });
```

For some clients you *cannot* be sure a repeat is safe. For example, an old partner service may not know idempotency keys. Then turn off retries for unsafe methods, or add no retry strategy at all. The retry options include a helper to skip `POST`, `PATCH` and similar (check your package version).

> **Watch out!** Do not stack retries. If APIM retries, the HttpClient retries and the SDK retries, you have built a retry storm. Choose **one** layer for each service you call, and turn the others off.

Polly and ASP.NET Core also give you bulkheads and load shedding:

- Polly's **rate limiter / concurrency limiter** strategy limits how many calls go to one service at the same time.
- ASP.NET Core's **rate limiting middleware** can reject extra incoming requests with `429` or `503` before they use resources.

> **Watch out!** The order of the `Add` calls is the order of the layers. In the PayFlow pipeline, the first `AddTimeout` is the outer one (total). The last is the inner one (per attempt). If you swap them, the "total" timeout applies to each attempt. Then retries can run for 30 seconds.

### Step 6: dead-letter queues on Service Bus

```csharp
await using var processor = client.CreateProcessor("order-placed", "notifications",
    new ServiceBusProcessorOptions { AutoCompleteMessages = false, MaxConcurrentCalls = 16 });

processor.ProcessMessageAsync += async args =>
{
    var msg = args.Message;
    try
    {
        var evt = msg.Body.ToObjectFromJson<OrderPlaced>();
        if (evt is null || string.IsNullOrEmpty(evt.OrderId))
        {
            // Permanent problem: retrying won't help. Dead-letter with a reason.
            await args.DeadLetterMessageAsync(msg, "InvalidPayload", "OrderId missing");
            return;
        }
        await _handler.HandleAsync(evt, msg.MessageId, args.CancellationToken); // idempotent (inbox)
        await args.CompleteMessageAsync(msg);
    }
    catch (TransientException)
    {
        // Let the lock expire / abandon: Service Bus redelivers and increments DeliveryCount.
        // After MaxDeliveryCount (configured on the queue/subscription) it dead-letters automatically.
        await args.AbandonMessageAsync(msg);
    }
};
processor.ProcessErrorAsync += args => { _logger.LogError(args.Exception, "Processor error"); return Task.CompletedTask; };
await processor.StartProcessingAsync();
```

"An alert for one single message?" Meera asks. "Isn't that too much?"

"One message can be one family's dinner," Ritu says.

DLQ operations checklist:

1. **Alert** when the DLQ has more than 0 messages for important subscriptions.
2. **Look at** the messages with Service Bus Explorer in the portal, or a small internal tool. The tool reads the `$DeadLetterQueue` sub-queues. It shows `DeadLetterReason`, `DeadLetterErrorDescription` and the original properties.
3. **Fix** the cause (deploy the bug fix, create the missing restaurant again).
4. **Replay** (send again): send the message back to the original entity. Keep its `MessageId`, so duplicate detection and the inbox still protect you.
5. **Never** replay automatically in a fast loop. A poison message will only fail again.

### Step 7: the checkout saga with Durable Functions

With Durable Functions you write the orchestrator as normal C# code. The framework saves the state (a checkpoint) after each step, so the saga survives restarts. It then replays the function in a deterministic way (same input, same result).

```csharp
// Isolated worker model - shape only
[Function(nameof(CheckoutSaga))]
public static async Task<CheckoutOutcome> CheckoutSaga([OrchestrationTrigger] TaskOrchestrationContext ctx)
{
    var order = ctx.GetInput<CheckoutStarted>()!;
    var retry = TaskOptions.FromRetryPolicy(new RetryPolicy(
        maxNumberOfAttempts: 3, firstRetryInterval: TimeSpan.FromSeconds(2), backoffCoefficient: 2));

    var compensations = new Stack<Func<Task>>();
    try
    {
        var auth = await ctx.CallActivityAsync<AuthResult>(nameof(AuthorizePayment), order, retry);
        if (!auth.Approved) return await Fail(ctx, order, "PaymentDeclined", compensations);
        compensations.Push(() => ctx.CallActivityAsync(nameof(VoidAuthorization), auth.AuthId, retry));

        // Wait for the restaurant's decision, with a deadline
        using var cts = new CancellationTokenSource();
        var deadline = ctx.CreateTimer(ctx.CurrentUtcDateTime.AddMinutes(5), cts.Token);
        var decision = ctx.WaitForExternalEvent<RestaurantDecision>("RestaurantDecision");
        var winner = await Task.WhenAny(decision, deadline);
        if (winner == decision) cts.Cancel();   // a pending timer keeps the orchestration "Running"
        if (winner == deadline || !decision.Result.Accepted)
            return await Fail(ctx, order, "RestaurantUnavailable", compensations);
        compensations.Push(() => ctx.CallActivityAsync(nameof(CancelRestaurantTicket), order.OrderId, retry));

        var rider = await ctx.CallActivityAsync<RiderAssignment>(nameof(AssignRider), order, retry);
        if (rider is null) return await Fail(ctx, order, "NoRider", compensations);
        compensations.Push(() => ctx.CallActivityAsync(nameof(ReleaseRider), rider.AssignmentId, retry));

        await ctx.CallActivityAsync(nameof(CapturePayment), auth.AuthId, retry);
        await ctx.CallActivityAsync(nameof(MarkOrderConfirmed), order.OrderId, retry);
        return CheckoutOutcome.Confirmed;
    }
    catch (TaskFailedException)
    {
        return await Fail(ctx, order, "UnexpectedFailure", compensations);
    }
}

static async Task<CheckoutOutcome> Fail(TaskOrchestrationContext ctx, CheckoutStarted order,
                                        string reason, Stack<Func<Task>> compensations)
{
    while (compensations.Count > 0) await compensations.Pop()();     // undo in reverse order
    await ctx.CallActivityAsync(nameof(MarkOrderCancelled), new { order.OrderId, reason });
    await ctx.CallActivityAsync(nameof(NotifyCustomer), new { order.OrderId, reason });
    return CheckoutOutcome.Cancelled(reason);
}
```

Orchestrator code has rules:

- It must be **deterministic**: use `ctx.CurrentUtcDateTime`, not `DateTime.UtcNow`. No direct input or output (I/O). No random numbers.
- All side effects happen in **activities** (the step functions).
- Every activity is **idempotent**, because the framework may run it more than once.

**Special cases:**

- **Cancel timers you no longer need.** An orchestration is not complete while a durable timer is still waiting. So the code cancels the 5-minute timer as soon as the restaurant answers, also when it says no.
- **Changing orchestrator code while sagas are running.** Replay runs the code again against the saved history. If a deploy changes the order of steps, running checkouts can fail to replay. Give orchestrations versions, or let the old ones finish before a breaking change.

"So every flow gets an orchestrator now?" Amit asks.

"How many steps has 'order placed, send a message'?" Ritu asks back.

"Two."

"Then let the services listen to each other. Checkout has five steps, and an undo for almost every one."

Other options, and how to choose:

| Option | Choose it when |
|---|---|
| **Durable Functions** | You are on Azure Functions. You want workflows written in code, with timers, waits for people and fan-out (many parallel steps). |
| **Your own orchestrator service** (state table + Service Bus, on Container Apps) | You want full control, hosting outside Functions, or one workflow engine shared by many teams |
| **Choreography with Service Bus topics** | The flow is short (2–3 steps) and rarely changes |
| **Logic Apps** | The flow mostly connects SaaS (online software) tools, and low-code is welcome |

> **Why Durable Functions for the checkout, and not Logic Apps?** Checkout has five steps and an undo for almost each one. In code, you can test every path. Logic Apps on the Consumption plan counts each action. At 100,000 orders a day, five steps are already 500,000 actions. **I'd change when** the flow joins foreign systems and runs rarely. Logic Apps has over 1,400 ready connectors. [Duel in detail](#why-functions/h-functions-or-logic-apps)

### Step 8: the transactional outbox with EF Core

```csharp
public sealed class OutboxMessage
{
    public Guid Id { get; init; } = Guid.NewGuid();      // becomes the Service Bus MessageId
    public required string Type { get; init; }           // "OrderPlaced"
    public required string Payload { get; init; }        // JSON
    public string? TraceParent { get; init; }            // keep the trace alive (Chapter 4)
    public DateTime OccurredAtUtc { get; init; } = DateTime.UtcNow;
    public DateTime? SentAtUtc { get; set; }
    public int Attempts { get; set; }
}

// In the checkout handler: ONE transaction for the order and its event
var order = Order.Place(cmd);
db.Orders.Add(order);
db.Outbox.Add(new OutboxMessage
{
    Type = nameof(OrderPlaced),
    Payload = JsonSerializer.Serialize(new OrderPlaced(order.Id, order.RestaurantId, order.Total)),
    TraceParent = Activity.Current?.Id
});
await db.SaveChangesAsync(ct);     // both rows commit, or neither does
```

The publisher, a `BackgroundService`:

```csharp
public sealed class OutboxPublisher(IServiceScopeFactory scopes, ServiceBusSender sender,
                                    ILogger<OutboxPublisher> log) : BackgroundService
{
    protected override async Task ExecuteAsync(CancellationToken ct)
    {
        while (!ct.IsCancellationRequested)
        {
            using var scope = scopes.CreateScope();
            var db = scope.ServiceProvider.GetRequiredService<OrderingDb>();

            // READPAST + UPDLOCK lets several publisher instances work without double-picking rows
            var batch = await db.Outbox
                .FromSqlRaw(@"SELECT TOP (50) * FROM dbo.Outbox WITH (UPDLOCK, READPAST, ROWLOCK)
                              WHERE SentAtUtc IS NULL ORDER BY OccurredAtUtc")
                .ToListAsync(ct);

            foreach (var m in batch)
            {
                var msg = new ServiceBusMessage(m.Payload)
                {
                    MessageId = m.Id.ToString(),        // duplicate detection key
                    Subject = m.Type,
                    ContentType = "application/json"
                };
                if (m.TraceParent is not null) msg.ApplicationProperties["Diagnostic-Id"] = m.TraceParent;

                try { await sender.SendMessageAsync(msg, ct); m.SentAtUtc = DateTime.UtcNow; }
                catch (Exception ex) { m.Attempts++; log.LogWarning(ex, "Outbox send failed {Id}", m.Id); }
            }
            await db.SaveChangesAsync(ct);
            if (batch.Count == 0) await Task.Delay(TimeSpan.FromMilliseconds(500), ct);
        }
    }
}
```

Note: the row locks only last inside a transaction. In production, put the select, send and update inside one transaction for each batch. Or use a lease column (`LockedUntilUtc`) instead of lock hints. Libraries such as MassTransit and NServiceBus already include an outbox and inbox, if you prefer not to build your own.

> **Watch out!** Sent, but not marked. `SaveChangesAsync` may fail after a successful send. Then the next loop sends the same rows again. This is the normal at-least-once case. The same `MessageId` and the consumers' inbox handle it.

**Cosmos DB version:** write the order document and an "event" document in the same logical partition, using a **transactional batch**. Then a **change feed** processor publishes new events to Service Bus (the change feed is a list of changes in the database).

An Azure Function with a Cosmos DB trigger also works. Here the change feed *is* your outbox reader.

### Step 9: the inbox on the consumer side

```sql
CREATE TABLE dbo.InboxMessages
(
    MessageId     NVARCHAR(100) NOT NULL,
    Consumer      NVARCHAR(100) NOT NULL,
    ProcessedAtUtc DATETIME2    NOT NULL DEFAULT SYSUTCDATETIME(),
    CONSTRAINT PK_Inbox PRIMARY KEY (Consumer, MessageId)
);
```

```csharp
public async Task HandleAsync(OrderPlaced evt, string messageId, CancellationToken ct)
{
    await using var tx = await _db.Database.BeginTransactionAsync(ct);
    try
    {
        _db.Inbox.Add(new InboxMessage { MessageId = messageId, Consumer = "payments.order-placed" });
        await _db.SaveChangesAsync(ct);                 // throws on duplicate key => already processed
    }
    catch (DbUpdateException ex) when (ex.IsUniqueViolation())
    {
        await tx.RollbackAsync(ct);
        return;                                          // duplicate: acknowledge and move on
    }

    await _ledger.RecordPendingAuthorizationAsync(evt, ct);   // the real work, same transaction
    await _db.SaveChangesAsync(ct);
    await tx.CommitAsync(ct);
}
```

### Step 10: reconciliation, the safety net

Even with all these patterns, real life still finds gaps:

- a bug at the payment provider,
- a manual refund made outside the system,
- a message lost by an operator's mistake.

**Reconciliation** compares two sources of records and fixes the differences. For example, PayFlow's report shows two charges for one order, and our ledger shows only one.

SwiftBite runs a **Container Apps job** every hour:

1. Download PayFlow's settlement report (its list of money moved) for the last 24 hours.
2. Compare it with the Payments ledger (our money records) by `reference` (order ID) and idempotency key.
3. **Two captures** for one order → automatic refund + message to the customer + an incident metric.
4. **Charge with no order** → refund and alert.
5. **Order with no charge** → mark it for a person to check.

> **Aha!** Reconciliation does not mean you failed. Banks have done it for centuries. In distributed systems it is the last safety check. It changes "we hope the data is correct" into "we check that the data is correct."

### Geeta's double charge, fixed end to end

Here is Thursday evening again with the new design:

1. Geeta taps **Pay**. The app creates `Idempotency-Key: 3f8a…` for this tap and sends checkout through APIM.
2. Ordering's idempotency filter **claims** (saves) the key. It creates ORD-7781 as `Pending` and writes `CheckoutStarted` to the **outbox**. It commits and returns `202 Accepted` with "Placing your order…".
3. The **outbox publisher** sends the event to Service Bus. The `MessageId` is the outbox row ID. The **saga** starts.
4. The saga's `AuthorizePayment` activity calls Payments. Payments calls PayFlow with `Idempotency-Key: ORD-7781:auth:1`.
5. PayFlow authorises. **The response is lost.** The attempt times out after 3 s.
6. Polly **retries**. This is safe because of the key. PayFlow knows `ORD-7781:auth:1` and returns the **first authorisation**. **No second charge.**
7. The saga continues: the restaurant confirms, Sonu gets the job, the money is captured, and the order is confirmed.
8. Geeta's phone lost signal in the lift, so the app retried the checkout call. Ordering saw `3f8a…` again and returned the **saved response**. **No second order.**
9. A consumer restarts, so Notifications gets the `OrderPlaced` event twice. The **inbox** drops the second one. **One "order confirmed" message.**
10. At 20:00, the **reconciliation job** confirms that PayFlow and the ledger agree.

Here is the same replay as a sequence diagram. Every duplicate is caught:

```mermaid
sequenceDiagram
  participant App as Geeta's app
  participant ORD as Ordering
  participant SAGA as Checkout saga
  participant PAY as Payments
  participant PF as PayFlow
  participant NOT as Notifications
  App->>ORD: Checkout, key 3f8a…
  ORD->>ORD: Claim key, outbox
  ORD-->>App: 202 Accepted
  ORD->>SAGA: Saga starts
  SAGA->>PAY: AuthorizePayment
  PAY->>PF: Key ORD-7781:auth:1
  PF--xPAY: Response lost
  PAY->>PF: Polly retry, same key
  PF-->>PAY: Original authorisation
  App->>ORD: App retry, same key
  ORD-->>App: Stored response
  SAGA->>SAGA: Confirm, assign, capture
  Note over PF,NOT: OrderPlaced reaches Notifications twice
  NOT->>NOT: Inbox drops one
```

Geeta sees one order, one charge and one message. She will never know how many things went wrong.

### Pros, cons and trade-offs

"That's ten patterns," Meera says. "Do we really need them all?"

"For money, nearly all," Ritu says. "For the 'popular' labels on a menu, a simple fallback is enough."

So start with the last column, and with the flow where a mistake hurts most.

| Pattern | Pros | Cons | Choose it when |
|---|---|---|---|
| **Idempotency keys** | Safe retries for any operation | Storage, expiry, body hashing, extra code | Any unsafe operation that a client may retry, above all with money |
| **Service Bus duplicate detection** | The broker removes repeated sends for free | Works only for a time window. Needs meaningful MessageIds. Does not stop repeated delivery to the consumer. | As an extra layer with the outbox |
| **Inbox (idempotent consumer)** | Protects against every repeated delivery | A table and a transaction for each message | Every consumer with side effects |
| **Standard resilience handler** | Sensible defaults in one line | Defaults may not suit a slow service or one that moves money | Idempotent HTTP calls between services |
| **Custom resilience pipeline** | Exact control for each service | More to set up and test | Outside providers, payments, slow services |
| **Circuit breaker** | Fails fast, lets services recover | Needs a fallback. A badly tuned breaker opens and closes again and again. | Any service that can be down for seconds or more |
| **Orchestrated saga** | One place to see and change the flow | One more part. It can grow into a service that does everything. | Flows like checkout, with many steps and compensations |
| **Choreographed saga** | Services depend very little on each other | The flow is hard to see. Loops can appear. | Short flows that rarely change |
| **Transactional outbox** | Solves dual writes reliably | A publisher process, a growing table, a small delay | Every service that changes data and publishes events |
| **Reconciliation** | Catches what everything else missed | Runs in batches, so it is late. Needs a trusted outside report. | Money, stock, anything that is audited |

## Production war stories

In each of these stories, everybody meant well. Look for the one check that was missing.

> **Production war story: the 81-call storm.** *(Illustrative.)* PayFlow was partly failing. The mobile app, APIM, Ordering and Payments each retried 3 times. PayFlow got up to 81 calls for one checkout. Its rate limiter blocked SwiftBite completely for 20 minutes. A partial failure became a full outage.
>
> **Lesson:** retry at only one layer, add jitter, and limit retries with a budget.

> **Production war story: the compensation that was not idempotent.** A saga's "refund" undo step ran twice after an orchestrator restart. The customer got double the money back. The refund call had no idempotency key, because "undo steps only run when something is already wrong".
>
> **Lesson:** undo steps are business operations too. They need the same idempotency rules.

> **Production war story: the DLQ that nobody watched.** A field was renamed. For three weeks, "delivery completed" events for one restaurant chain went to the DLQ. Riders did not get bonuses for those deliveries. Nobody noticed until riders complained.
>
> **Lesson:** alert on the DLQ size, and treat a dead letter as an incident, not just a line in a log.

## Interview corner

Ritu plays the interviewer. "A call timed out. What do you know?"

"That it failed," Amit says. "No, wait. That I don't know."

"Good. Next time, start with the second answer."

1. **What is idempotency, and how do you build it for a `POST /payments`?** An operation is idempotent when doing it many times has the same effect as doing it once.
   The client creates an `Idempotency-Key`. The server saves it with a unique constraint and the response. On a repeat, it returns the saved response. It rejects a reused key with different data. See the [junior and mid-level bank](#services-interview-junior).
2. **Why not use two-phase commit across microservices?** Some members (cloud brokers, outside providers) often cannot join it. It holds locks. If the coordinator fails, members are stuck without knowing what to do. Sagas with compensations are the normal cloud choice instead.
3. **Choreography or orchestration?** Choreography: services react to events, and nothing central controls them. It is great for short flows. Orchestration: a coordinator runs each step and its undo step. It is great for complex flows. See the [senior bank](#services-interview-senior).
4. **What problem does the transactional outbox solve?** The dual-write problem. You cannot save a database change and publish a message as one all-or-nothing step. So write the event to an outbox table in the same transaction. Publish it later. Accept at-least-once delivery, and make consumers idempotent.
5. **The message broker goes down in the middle of a saga. What happens?** With an outbox, events wait in the database until the broker is back. With Durable Functions, the saga continues from its last checkpoint. The [principal bank](#services-interview-principal) has the full case.

## Check your understanding

1. A call to PayFlow times out. What do you know about the charge?

<details><summary>Answer</summary>

You know nothing for sure. The request may never have arrived, or it failed, or it succeeded and the answer was lost. Retry only with the same idempotency key, or ask PayFlow about the reference.

</details>

2. Where must the app or server create the idempotency key for Geeta's tap, and why?

<details><summary>Answer</summary>

In the app, once for each tap on "Pay". Every retry of that tap uses the same key. A new key for each attempt makes each retry look like a new action.

</details>

3. Service Bus duplicate detection is on. Do you still need an inbox?

<details><summary>Answer</summary>

Yes. Duplicate detection catches repeated **sends** within its window. It does not stop the broker from delivering a message again after a consumer crashed in the middle of processing.

</details>

4. Four layers each retry 3 times. How many calls can one failing checkout make to PayFlow, and what's the fix?

<details><summary>Answer</summary>

Up to 81 (3 × 3 × 3 × 3). Retry at one layer, with jitter and a budget. The other layers should fail fast.

</details>

5. A five-step checkout has timeouts and compensations. Choreography or orchestration?

<details><summary>Answer</summary>

Orchestration. You see the state in one place, add deadlines and run undo steps in order. Choreography suits short flows that rarely change.

</details>

6. Ordering publishes `OrderPlaced` first and then saves the order. The save fails. What happens?

<details><summary>Answer</summary>

There is an event for an order that does not exist. Payments may authorise it, and a restaurant may start to cook. The outbox fixes both orders, because the event is part of the same transaction.

</details>

## Key takeaways

- **A timeout means "I don't know", not "it failed".** Design every retry around this.
- **At-least-once delivery + idempotent processing = effectively-once results.**
- **Idempotency keys:** create one for each user action. Protect it with a **unique constraint**. Compare it with a **hash of the data**. **Pass it down** to outside providers.
- **Retry only short-lived errors, at one layer, within a budget.** Use exponential backoff and jitter. Add timeouts at every step and circuit breakers around every service you call.
- **Dead-letter queues** need alerts, tools and a way to send messages again.
- **Replace ACID transactions with sagas:** local transactions plus idempotent **compensations**. Use an orchestrator for complex flows.
- **Outbox when sending, inbox when receiving.** And **reconcile** everything that involves money.
- **Design the screens for eventual consistency**, with honest in-between states.

## Next steps

- [Chapter 6 · Messaging and events](#services-messaging)
- [Chapter 4 · Observability and correlation IDs](#services-observability)
- [Chapter 3 · Who owns the data](#services-data)

## Sources

- L. Peter Deutsch and others, *The Eight Fallacies of Distributed Computing* (Sun Microsystems).
- Microsoft Learn, *Build resilient HTTP apps: key development patterns* (`Microsoft.Extensions.Http.Resilience`, standard resilience handler).
- Polly documentation, *Resilience strategies* (retry, circuit breaker, timeout, rate limiter): [pollydocs.org](https://www.pollydocs.org/).
- Microsoft Learn, *Service Bus dead-letter queues*, *Duplicate detection* and *Message sessions*.
- Microsoft Learn, *Durable Functions overview* and *Orchestrator function code constraints*.
- Azure Architecture Center, *Saga distributed transactions pattern*, *Retry pattern*, *Circuit Breaker pattern*, *Compensating Transaction pattern*, *Bulkhead pattern*.
- Microsoft Learn, *Transactional batch operations in Azure Cosmos DB* and *Change feed in Azure Cosmos DB*.
- Chris Richardson, *Microservices Patterns* and [microservices.io](https://microservices.io/) (Saga, Transactional Outbox, Idempotent Consumer).
- Hector Garcia-Molina and Kenneth Salem, *Sagas* (1987).
- Marc Brooker, *Timeouts, retries and backoff with jitter* (Amazon Builders' Library).
- Sam Newman, *Building Microservices*, 2nd edition (O'Reilly), chapters on resiliency and workflow.
