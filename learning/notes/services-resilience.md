---
title: Chapter 5 · Idempotency, retries and sagas
track: Services
date: 2026-12-01
summary: Networks fail, retries duplicate and distributed transactions don't exist, so this chapter shows how SwiftBite stopped double-charging customers with idempotency keys, Polly resilience, dead-letter queues, sagas and the transactional outbox on Azure.
---

## In short

Every network call can **fail, time out or succeed without you knowing it succeeded**. Retrying makes failures go away but creates **duplicates**. The cure is to make operations **idempotent** (safe to repeat), to retry **carefully** (backoff, jitter, circuit breakers), to park poison messages in **dead-letter queues**, and to replace the monolith's single database transaction with **sagas**, **compensations** and the **transactional outbox**. On Azure: Service Bus, Durable Functions, Azure SQL or Cosmos DB, and Polly in .NET.

> **Related tracks:** [Observability and SRE: Ch 4 · SLIs, SLOs, SLAs and error budgets](#sre-slos); [Finance Domain: Ch 2 · Double-entry accounting and immutable ledger architecture](#fin-ledger).

## The crisis

**Thursday, 19:12. SwiftBite has 3 million users.**

Ananya is back. She's given SwiftBite another chance after last month's checkout failures. She orders dinner from **Spice Route Kitchen** again: **ORD-7781**, a reorder of her favourite basket, 1,240 rupees.

Here's what happens inside, in 3.2 seconds:

1. The Ordering service calls Payments: "Authorise 1,240 for ORD-7781."
2. Payments calls **PayFlow**, the external payment provider.
3. PayFlow charges Ananya's card. **Success.** It sends back the response...
4. ...which gets stuck. A congested network hop somewhere between PayFlow and Azure drops the packets. After 3 seconds, Payments' `HttpClient` **times out**.
5. Payments sees a timeout and does what the code says: **retry**. PayFlow, seeing a brand-new request, charges Ananya's card **again**. This time the response arrives.
6. Payments returns success. The order goes through. Ananya gets her biryani.

And two charges of 1,240 on her banking app. She's on the sofa when her phone buzzes twice, a second apart: two identical notifications from her bank. She stares at them, then opens the SwiftBite app to find the support button.

The same 3.2 seconds as a sequence:

```mermaid
sequenceDiagram
  participant ORD as Ordering
  participant PAY as Payments
  participant PF as PayFlow
  ORD->>PAY: Authorise 1,240 for ORD-7781
  PAY->>PF: Charge request
  PF->>PF: Charge Ananya's card
  PF--xPAY: Success, but the response is lost
  Note over PAY: Times out after 3 seconds
  PAY->>PF: Retry, a brand-new request
  PF->>PF: Charge Ananya's card again
  PF-->>PAY: Success
  PAY-->>ORD: Authorised
  Note over ORD,PF: One order, two charges of 1,240
```

> **Ananya (to support, 21:04):** "You charged me twice. Again. Last month you wouldn't let me order, now you're taking double. I'm done."

On Friday morning, finance finds **1,812 duplicate charges** from Thursday evening's PayFlow slowdown. Refunds take 5–7 days to land. The social media team spends the weekend apologising.

In the post-mortem, Dev is honest:

> **Dev:** "The retry policy was mine. In the monolith we never retried payments, because we never had a network hop in the middle of the transaction. When we split Payments out, I added retries everywhere to be safe."
> **Maya:** "So the retry that was meant to protect customers is what charged them twice."
> **Sanjana:** "A timeout doesn't mean the call failed. It means *you don't know*. That's the whole problem."

> **Aha!** A timeout has **three** possible meanings: the request never arrived, it arrived and failed, or it **arrived and succeeded but the answer got lost**. Retrying is only safe if the receiver can recognise "I've already done this one."

## The concept in plain English

### The eight fallacies of distributed computing

In the 1990s, engineers at Sun Microsystems (L. Peter Deutsch and colleagues) listed assumptions that developers new to distributed systems make, and that are all **false**:

| # | The fallacy | What actually happens at SwiftBite |
|---|---|---|
| 1 | The network is reliable | Packets drop; PayFlow responses vanish |
| 2 | Latency is zero | Every hop adds milliseconds; ten hops add up |
| 3 | Bandwidth is infinite | Rider GPS streams and big menu payloads compete |
| 4 | The network is secure | Every hop is an attack surface ([Chapter 10](#services-security)) |
| 5 | Topology doesn't change | Instances come and go every minute with autoscaling |
| 6 | There is one administrator | Azure, PayFlow, the SMS provider: many owners, many change windows |
| 7 | Transport cost is zero | Serialisation, egress and gateway fees are real money |
| 8 | The network is homogeneous | Different protocols, SDKs, versions and clouds |

Every pattern in this chapter exists because one of these assumptions bit someone.

**In plain English:** inside one process, a method call always arrives, instantly and free. Across a network, none of that is true, and code written as if it were breaks in ways that look random.

> **Boundary check:** the fallacies aren't a reason to avoid networks; they're a checklist for every call that crosses one. A call that stays inside one process (Ordering calling its own pricing code) doesn't need any of this chapter's machinery.

### The failure modes you must design for

| Failure mode | What it looks like | Danger |
|---|---|---|
| **Timeout** | No answer within the deadline | You don't know if the work happened |
| **Partial failure** | Step 1 and 2 succeeded, step 3 failed | Data is half-updated across services |
| **Transient error** | 503, 429, connection reset; works a second later | Fine to retry, *if* the operation is idempotent |
| **Permanent error** | 400, 404, validation failure | Retrying just wastes time and money |
| **At-least-once delivery** | The broker delivers a message, the consumer crashes before completing it, the broker delivers it again | The same message is processed twice |
| **Duplicates** | Client retries, user double-taps, gateway retries, broker redelivers | Double charges, double orders, double emails |
| **Out-of-order delivery** | "Order cancelled" arrives before "Order placed" | Wrong final state |
| **Slow dependency** | Not down, just slow | Threads pile up; slowness spreads upstream |

> **Aha!** "Exactly-once delivery" is (practically) impossible across a network. What you can build is **at-least-once delivery + idempotent processing = effectively-once results**. Burn that equation into your memory; it's the foundation of the whole chapter.

**In plain English:** a remote call can end in more ways than "worked" or "failed", and the dangerous one is "worked, but you weren't told".

**The everyday analogy:** you pay a parking machine by card, and the screen freezes. Did it take the money? You can pay again and risk paying twice, or walk away and risk a fine. Only a receipt number you could look up later would settle it; that's what an idempotency key is.

> **Boundary check:** exactly-once processing **does** exist inside one system's boundary: a Service Bus transaction across entities in one namespace, or a database transaction. It ends where a second system with its own state begins, such as PayFlow. See [Exactly-once: the myth and the careful version](#messaging-delivery/h-exactly-once-the-myth-and-the-careful-version).

> **Mini-challenge:** Payments calls PayFlow and gets a `503` after 2.9 seconds. Is it safe to assume Ananya wasn't charged?
>
> <details><summary>Answer</summary>
>
> Usually, but not certainly. A `503` from PayFlow's own servers normally means "not processed", but a `503` from a proxy in front of PayFlow may come after PayFlow did the work. Treat anything other than a clear success or a clear business rejection as "unknown": retry with the same idempotency key, or query PayFlow by reference before trying again.
>
> </details>

### Idempotency: the lift button

Press a lift's call button once: the lift comes. Press it ten more times out of impatience: the lift still comes **once**. That's idempotency: **doing it again has the same effect as doing it once**.

Two kinds:

| Kind | How | Example |
|---|---|---|
| **Natural idempotency** | The operation is idempotent by its nature | `PUT /orders/ORD-7781/address` with the full address; `DELETE /cart/items/42`; "set status to Delivered" |
| **Artificial idempotency** | You make a non-idempotent operation idempotent with a unique key | `POST /payments` with `Idempotency-Key: 3f8a…`; the server remembers the key and the result |

HTTP gives a hint: `GET`, `PUT` and `DELETE` are *defined* as idempotent; `POST` and `PATCH` are not. But "defined" isn't "implemented". A `PUT` that increments a counter is not idempotent no matter what the spec says.

**In plain English:** an idempotent operation can be repeated safely because the second time changes nothing.

Where the analogy breaks: the lift button is idempotent only for a while. Press it again after the lift has come and gone, and it comes again. Idempotency keys behave the same way: they protect a window, not forever.

**A worked example: tipping the rider.** Raghav delivers ORD-7781 and Ananya adds a tip. Two designs, each called twice because of a retry:

| Request | After call 1 | After call 2 | Safe to retry? |
|---|---|---|---|
| `POST /orders/ORD-7781/tip` with "add 50" | Tip 50 | Tip 100 | No |
| `PUT /orders/ORD-7781/tip` with "tip is 50" | Tip 50 | Tip 50 | Yes |

Changing the **meaning** of the request from "change by" to "set to" made it naturally idempotent, with no key table at all.

> **Boundary check:** "set to" is idempotent on its own but not safe against **interleaving**. If Ananya sets the tip to 50 and then 80, and the first request is retried after the second, the tip ends at 50. Pair set-style updates with a version number (an ETag or rowversion) when order matters.

> **Watch out!** Side effects of an idempotent write. Setting status to `Delivered` twice leaves the same state, but if each call also sends "your order has arrived", the customer gets two messages. Trigger side effects on the **change**, not on the call.

### How an idempotency key works

1. The **client** generates a unique key (a GUID) **once per user intent**, for example when Ananya taps "Pay", and sends it with every attempt: `Idempotency-Key: 3f8a2c1e-…`.
2. The **server** tries to record the key in an idempotency table with a **unique constraint**.
3. If the insert succeeds: this is the first attempt. Do the work, store the **response** against the key, return it.
4. If the insert fails because the key exists:
   - If the stored record is **completed**, return the **stored response**. Don't redo the work.
   - If it's **in progress** (another attempt is running right now), return `409 Conflict` or `425`-style "try again shortly".
5. Keys **expire** after a sensible window (say 24 hours to 7 days), after which they're purged.

Three subtle rules people miss:

- **Same key, different payload = error.** If a client sends key `3f8a…` with 1,240 and later with 1,500, reject it (`422`). Store a hash of the request body and compare.
- **The race condition.** Two attempts arrive at the *same millisecond* on two instances. Only the database's **unique constraint** settles this reliably. An "if exists then insert" check in code has a gap between the check and the insert.
- **Generate the key at the edge of the intent, not inside the retry loop.** A key generated per attempt is useless.

**In plain English:** the client gives each intention a unique ticket number, and the server keeps a list of tickets it has already served, with the answer it gave.

**The everyday analogy:** a theatre cloakroom. You hand in your coat and get ticket 47. If you come back twice with ticket 47, you get the same coat, not a second one. If someone arrives with ticket 47 and a different coat, the attendant knows something is wrong.

**A worked example: three attempts with one key** (Ananya's tap, key `3f8a…`):

| Time | Attempt | Table before | Server does | Client gets |
|---|---|---|---|---|
| 19:12:00.0 | 1 | Empty | Inserts `3f8a`, InProgress; starts checkout | Nothing yet: her phone loses signal |
| 19:12:01.5 | 2 (app retry) | `3f8a` InProgress | Unique key violation; status InProgress | `409`: try again shortly |
| 19:12:03.0 | 3 (app retry) | `3f8a` Completed, response stored | Unique key violation; hash matches; Completed | The stored `202`, header `Idempotent-Replay: true` |

One checkout ran. Three requests got consistent answers.

> **Boundary check:** a key protects only within its **scope** and **lifetime**. If the app retries after the key has expired (24 hours here), the server treats it as new. The expiry must comfortably exceed the longest time any client might keep retrying, including offline queues on phones.

> **Watch out!** Should a failure be stored? If attempt 1 fails with a `500` and you store that response, every retry replays the `500` forever. Store final business outcomes (success, card declined); for unexpected errors, release the key so a retry can try again.

> **Mini-challenge:** to "be safe", a developer generates the idempotency key inside the app's retry helper, just before each send. What happens on Thursday evening?
>
> <details><summary>Answer</summary>
>
> Every retry carries a fresh key, so the server sees three different intentions and can run checkout three times. The key must be created once per user intent (the tap on "Pay") and reused by every attempt of that intent.
>
> </details>

Put the steps and the subtle rules together, and the server's decision looks like this:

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

> **Watch out!** The idempotency key must flow **all the way down**. SwiftBite's Payments service can be perfectly idempotent and Ananya can still be double-charged if Payments doesn't pass an idempotency key to **PayFlow**. Most payment providers accept one; use it, and derive it deterministically (for example, `ORD-7781:auth:1`).

### Idempotent consumers: the inbox

Messages get redelivered. An **idempotent consumer** records each message ID it has processed in a **processed-messages (inbox) table**, **in the same database transaction** as the work itself. If the message arrives again, the insert fails, and the consumer acknowledges the message without redoing the work.

**In plain English:** the consumer keeps a register of every message it has handled, written in the same transaction as the work, so a repeat is spotted and skipped.

**The everyday analogy:** the guest list at a wedding reception. When a guest comes back in from the car park, the usher finds the name already ticked and doesn't seat them at a second table.

Service Bus also offers **duplicate detection**: if a sender sets `MessageId` and the queue or topic has duplicate detection enabled, Service Bus drops messages with a `MessageId` it has already seen within a **configurable time window** (default 10 minutes; check the current maximum). It's useful, but it's **not** a substitute for idempotent consumers:

- It only catches duplicates **sent** to the broker within the window, not redeliveries **after** a consumer crash.
- It only works if the sender sets a **meaningful** `MessageId` (not a fresh GUID per send attempt).
- Longer windows cost throughput.

> **Boundary check:** the inbox protects only work done **in the same database transaction** as the inbox row. An email sent, or an HTTP call made, inside the handler isn't rolled back if the transaction fails, so it can still happen twice. Give those side effects their own idempotency key, or move them behind an outbox.

> **Watch out!** A message ID that isn't stable. If the sender creates a new `MessageId` on every send attempt, the inbox sees each attempt as new. Derive the ID from the business event, as the outbox does.

### Retries done right

Retries are medicine: the right dose cures, too much kills.

**In plain English:** try again only for failures that are likely to clear up, only for operations that are safe to repeat, and only as often as the struggling service can bear.

**What to retry:**

| Retry | Don't retry |
|---|---|
| Connection reset, DNS blip | `400 Bad Request`, validation errors |
| `408 Request Timeout` (if idempotent) | `401` / `403` (fix auth instead) |
| `429 Too Many Requests` (honour `Retry-After`) | `404 Not Found` (usually) |
| `500`, `502`, `503`, `504` (if idempotent) | `409 Conflict` from business rules |
| Broker "server busy" exceptions | Non-idempotent operations without a key |

**How to retry:**

- **Exponential backoff:** wait 200 ms, then 400, 800, 1,600… so a struggling service gets breathing room.
- **Jitter:** add randomness to each wait. Without it, a thousand clients that failed at the same moment all retry at the same moment, a **thundering herd**.
- **A small cap:** 2–4 attempts for user-facing calls. Users won't wait 30 seconds anyway.
- **A retry budget:** across a service, retries should be a small percentage of traffic (say, at most 10–20% extra). If everything is failing, retrying everything just doubles the load on a dying dependency.

**Retry storms** happen when every layer retries: the mobile app retries 3×, APIM retries 3×, Ordering retries 3×, Payments retries 3×. One failing call becomes **3 × 3 × 3 × 3 = 81** calls to PayFlow. Rule of thumb: **retry at one layer only**, usually the one closest to the failing dependency, and make the others fail fast.

**A worked example: one call's retry schedule** with a 200 ms base, exponential backoff, full jitter and two retries (random values illustrative):

| Attempt | Backoff ceiling | Actual wait (random up to the ceiling) | Elapsed so far |
|---|---|---|---|
| 1 | | 0 ms | Attempt times out at 1.0 s |
| 2 | 400 ms | 130 ms | 2.13 s after this attempt also times out |
| 3 | 800 ms | 610 ms | 3.74 s: last try |

A thousand clients that failed at the same moment now spread their retries across a 400 ms window, then an 800 ms one, instead of arriving together.

> **Boundary check:** the schedule must fit inside the **total** deadline. Two retries of a 1-second attempt plus backoff takes about 3.7 seconds here; with a 4-second deadline there's no room for a third, and adding one would only time out the caller.

> **Watch out!** A huge `Retry-After`. If PayFlow says "retry after 120 seconds", a user-facing call should fail now (or fall back) rather than wait. Honour long `Retry-After` values in background work only.

> **Mini-challenge:** APIM is configured to retry `POST /checkout` once on `504`. The checkout API has the idempotency filter. Safe?
>
> <details><summary>Answer</summary>
>
> Safe from duplicates: the retry carries the same `Idempotency-Key`, so it either replays the stored response or gets a `409`. But it's still a second retry layer on top of the app's own, so it multiplies load during an outage. Pick one layer for checkout (the app, which owns the key) and switch the gateway retry off.
>
> </details>

### Timeouts and deadlines

A call without a timeout is a promise to wait forever. Two kinds of timeout:

- **Attempt timeout:** how long one try may take (e.g. 2 s).
- **Total timeout (deadline):** how long the whole operation, including retries, may take (e.g. 8 s).

**Deadline propagation:** if the user-facing request has 8 seconds in total and Ordering has already used 5, it should tell Payments "you have 3 seconds", not let Payments start a fresh 8-second budget. In .NET this is mostly done with a `CancellationToken` that carries the deadline down every call; gRPC has built-in deadline headers.

**In plain English:** decide in advance how long you'll wait, and tell everyone downstream how much of that time is left.

**The everyday analogy:** guests arrive at 8 and the shopping took till 7:30, so you don't start a slow-roast; you tell the kitchen "30 minutes" and pick a stir-fry.

**A worked example: the 8-second checkout budget** (illustrative):

| Hop | Starts with | Uses | Passes down |
|---|---|---|---|
| Ordering | 8.0 s | 1.0 s on pricing and promotions | 7.0 s minus a 0.5 s margin to reply: 6.5 s |
| Payments | 6.5 s | 0.2 s on Accounts | 6.3 s; its PayFlow pipeline caps itself at 4 s anyway |
| PayFlow call | 4.0 s | Up to 3 attempts | Nothing: it's the last hop |

> **Boundary check:** a deadline stops **your** waiting, not the remote work. When Payments gives up at 6.5 seconds, PayFlow may still finish the charge. Deadlines bound latency; only idempotency and reconciliation bound the side effects.

### Circuit breakers: the fuse box

When a dependency is clearly down, calling it again and again just makes things worse: your threads wait, your users wait, and the dependency can't recover under the load. A **circuit breaker** is like the fuse box in your house: when something shorts, it trips, and nothing flows until it's safe.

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

While **open**, you need a **fallback**: a cached value, a default, a degraded experience ("Promotions unavailable, you can still order at full price"), or a clear error.

**In plain English:** after enough failures, stop calling a broken dependency for a while, fail instantly instead, and test gently whether it has recovered.

Where the analogy breaks: a household fuse stays off until someone resets it by hand. A circuit breaker resets itself: after the break duration it lets a few trial calls through (half-open) and closes if they succeed.

**A worked example: Payments → Accounts with the settings in Step 5** (failure ratio 0.2, minimum throughput 50, 30-second window, 15-second break):

| Situation in the last 30 s | Breaker |
|---|---|
| 40 calls, 20 failed (50%) | Stays closed: under 50 calls, too little evidence |
| 300 calls, 45 failed (15%) | Stays closed: under the 20% ratio |
| 300 calls, 90 failed (30%) | **Opens**: calls fail instantly for 15 s, then a trial call goes through |

> **Boundary check:** a breaker protects the **caller** and gives the dependency room to recover; it doesn't make the operation succeed. Without a fallback, an open breaker just turns slow failures into fast ones. That's still a big improvement for your threads; tuning is covered in [Pattern: Circuit Breaker](#dp-resilience/h-pattern-circuit-breaker).

> **Watch out!** Breakers are per instance. With 12 Payments instances, each has its own breaker and its own view. Some may be open while others still send traffic. That's normal; don't expect one global switch.

### Bulkheads, fallbacks and load shedding

| Pattern | Analogy | What it does | SwiftBite example |
|---|---|---|---|
| **Bulkhead** | Watertight compartments in a ship | Limits how many concurrent calls go to one dependency, so one slow dependency can't use up all threads | Max 50 concurrent calls to Promotions per instance |
| **Fallback** | A spare tyre | A degraded answer when the real one fails | Show menu without "popular" badges if the ranking service is down |
| **Load shedding** | A club bouncer at capacity | Reject some work early (`503` with `Retry-After`) to protect the rest | During the cricket final, delay "recommendations" calls but always accept checkouts |
| **Rate limiting** | A turnstile | Caps request rate per client | Covered at the gateway in [Chapter 7](#services-gateways) |

**In plain English:** give each dependency its own limited share of your resources, so one bad dependency can't spend all of them.

**A worked example: sizing the Promotions bulkhead.** Promotions normally answers in 100 ms, so 50 concurrent calls per instance handle about 500 calls a second. When Promotions slows to 2 seconds, the same 50 slots handle only 25 a second; call 26 is rejected at once and checkout falls back to full price. Without the bulkhead, those waiting calls would pile up without limit, holding threads and connections that checkout needs.

> **Boundary check:** bulkheads and load shedding **reject** work to protect the rest; someone gets a worse answer. Decide in advance which work is sheddable (recommendations, badges) and which isn't (checkout, payments).

### Dead-letter queues: the hospital ward for messages

Some messages can never be processed: malformed JSON, a reference to a deleted restaurant, a bug in the consumer. If the broker keeps redelivering them forever, they block the queue and burn CPU. These are **poison messages**.

A **dead-letter queue (DLQ)** is a side queue where the broker moves messages that can't be delivered or processed. In Service Bus, every queue and subscription has a built-in DLQ. Messages land there when:

- they exceed the **max delivery count** (each failed processing attempt increments it),
- they **expire** (time-to-live) and dead-lettering on expiry is enabled,
- a filter evaluation fails, or
- your code **explicitly dead-letters** them with a reason ("RestaurantNotFound").

A DLQ is only useful if someone **looks at it**: alert on DLQ depth (the KQL query is in [Chapter 4](#services-observability)), build tooling to inspect, fix and **replay** messages, and record a reason on every message you dead-letter yourself.

**In plain English:** a message that keeps failing is moved aside, so it stops blocking the others and a human can look at it.

> **Boundary check:** dead-lettering preserves a message; it doesn't fix it. A DLQ with no alert is just a slower way of losing data.

> **Watch out!** Dead letters don't expire. Service Bus doesn't apply time-to-live to messages in the DLQ, so they stay until someone removes them. Budget the space and clean up after replays.

### Transactions: from ACID to sagas

In the monolith, checkout was one database transaction:

```sql
BEGIN TRANSACTION;
  INSERT INTO Orders ...;
  INSERT INTO Payments ...;
  UPDATE RestaurantCapacity ...;
  INSERT INTO DeliveryJobs ...;
COMMIT;  -- all or nothing
```

**ACID**: Atomic (all or nothing), Consistent (rules hold), Isolated (others don't see half-done work), Durable (once committed, it stays). Beautiful. And it only works because everything is in **one database**.

Now Ordering, Payments, Catalog and Delivery each own their data ([Chapter 3](#services-data)). There's no single `COMMIT` across four databases and an external payment provider.

**Why not two-phase commit (2PC)?** 2PC (a coordinator asks everyone to "prepare", then "commit") does exist, but in microservices on the cloud it's avoided because:

- Every participant must support it; PayFlow, Service Bus and most cloud databases don't join distributed transactions with your services.
- It **locks resources** while waiting, so one slow participant blocks everyone.
- If the coordinator dies at the wrong moment, participants can be stuck in doubt.
- It couples services tightly at runtime, the thing we split them to avoid.

Instead we accept **eventual consistency** and use **sagas**.

**In plain English:** once data lives in several databases and an external provider, there's no single "commit" button any more. You need a different way to keep the whole thing correct.

**The everyday analogy:** planning a wedding. The venue, caterer and band each have their own contract. There's no single form that books all three or none. If the venue cancels, you phone the caterer and the band yourself, and the band may keep the deposit.

### The Saga pattern

A **saga** is a sequence of **local transactions**, one per service. Each step commits on its own and publishes an event or reply. If a later step fails, the saga runs **compensating actions** to undo the earlier steps' effects.

> **Aha!** A compensation is **not a rollback**. You can't un-send an email or un-charge a card. You *issue a refund*, *send an apology*, *release the reservation*. Compensations are new business actions that semantically undo the old ones, and they must be idempotent too.

SwiftBite's checkout saga:

| Step | Service | Local transaction | Compensation if a later step fails |
|---|---|---|---|
| 1 | Ordering | Create order in `Pending` | Mark order `Cancelled` |
| 2 | Payments | Authorise payment (hold, don't capture) | Void the authorisation |
| 3 | Catalog / Partner | Restaurant confirms it can cook it | Tell restaurant to drop the ticket |
| 4 | Delivery | Assign a rider | Release the rider |
| 5 | Payments | Capture payment | (Last step: if it fails, retry; if permanently failed, run the compensations above and notify the customer) |

**In plain English:** a saga is a checklist of steps across services, where each step has a matching "undo" step, and a failure later in the list triggers the undos in reverse.

**A worked example: Spice Route says no.** At 19:12 on a Friday, ORD-7781 starts its saga and the restaurant rejects it at step 3 (the kitchen is closing):

| Time | Step | Order state | Ananya's card |
|---|---|---|---|
| 19:12:00 | 1. Order created | `Pending` | Untouched |
| 19:12:02 | 2. Payment authorised | `Pending` | 1,240 **held**, not taken |
| 19:13:10 | 3. Restaurant rejects | `Pending` | Held |
| 19:13:11 | Compensate 2: void the authorisation | `Pending` | Hold released |
| 19:13:12 | Compensate 1: cancel the order, notify Ananya | `Cancelled` | Never charged |

The design choice that makes this pleasant is **authorise first, capture last**: the irreversible money step is the final one.

> **Boundary check:** sagas give up **isolation**. Between 19:12 and 19:13 other parts of the system can see a `Pending` order with a held payment. Design for it: show "awaiting restaurant", and don't let anything treat `Pending` as confirmed.

> **Watch out!** A compensation that fails. Voiding the authorisation can itself time out. Compensations need retries, idempotency keys and, finally, a human queue; never "best effort".

> **Mini-challenge:** a developer proposes capturing payment at step 2 "so restaurants never cook unpaid orders". What does that change when a rider can't be found at step 4?
>
> <details><summary>Answer</summary>
>
> The compensation becomes a **refund** instead of a void. Refunds take days to reach the customer, cost fees and show up on her statement as a charge and a refund. Authorise early, capture late: the hold already guarantees the money, without any of that.
>
> </details>

Two ways to run a saga:

| | **Choreography** | **Orchestration** |
|---|---|---|
| **How** | Each service listens for events and decides what to do next | A central orchestrator tells each service what to do and tracks the state |
| **Analogy** | Jazz band: everyone listens and responds | Orchestra with a conductor |
| **Pros** | No central component; loose coupling; easy for 2–3 steps | The whole flow is visible in one place; easy to add steps, timeouts and compensations; easier to debug |
| **Cons** | The flow is scattered across services; cyclic dependencies creep in; hard to see "where is this order?" | The orchestrator is another service to build and run; risk of putting business logic in the wrong place |
| **Best for** | Short, stable flows | Long or complex flows with many failure paths, like checkout |
| **Azure options** | Service Bus topics, Event Grid | Durable Functions, a workflow service on Container Apps, Logic Apps for integration-heavy flows |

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

Here's a classic bug. Ordering saves the order and then publishes `OrderPlaced`:

```csharp
await db.SaveChangesAsync();              // 1. commit to SQL
await sender.SendMessageAsync(evt);       // 2. publish to Service Bus
```

What if the process crashes between 1 and 2? The order exists but nobody hears about it: no payment, no restaurant, no rider. Swap the order and you get the opposite bug: an event for an order that was never saved. This is the **dual-write problem**: you can't atomically write to two different systems.

**The everyday analogy:** you promise to post a letter after you've updated your diary. If the phone rings in between, the letter never goes. The outbox is writing the letter on the diary page itself; a postman who reads the diary every few seconds posts anything unposted.

The **transactional outbox** fixes it:

1. In the **same database transaction** as the order, insert the event into an `Outbox` table.
2. A separate **publisher** reads unsent outbox rows, sends them to Service Bus, and marks them sent.
3. If the publisher crashes after sending but before marking, it sends again on restart: **at-least-once**. That's fine, because consumers are idempotent (the inbox) and the outbox row ID becomes the `MessageId`, so Service Bus duplicate detection catches most repeats.

The **inbox** is the mirror image on the consumer side: record the message ID in the same transaction as the work.

> **Aha!** Outbox on the way out, inbox on the way in, idempotency keys on every request. Together they give you **effectively-once** business outcomes on top of an **at-least-once** world.

> **Boundary check:** the outbox guarantees the event is **eventually** sent, not **when**. A stuck publisher means orders save fine and nothing downstream happens. Alert on the age of the oldest unsent row, not just on errors. Ordering is per publisher too: see [Ordering through the outbox](#messaging-outbox/h-ordering-through-the-outbox).

> **Watch out!** Events nobody should see. If the transaction rolls back, the outbox row rolls back too, so no event for an order that never existed. That's the point; don't "optimise" by writing the outbox row in a separate transaction.

### Eventual consistency, explained to humans

"Eventually consistent" sounds scary to product managers. Translate it: **"for a few seconds, different parts of the system may disagree, and then they agree."** The trick is to design the **user experience** for those seconds:

| Moment | What Ananya sees | What's happening |
|---|---|---|
| Tap "Pay" | "Placing your order…" | Saga started; order `Pending` |
| 1–2 s | "Payment approved. Confirming with Spice Route Kitchen…" | Authorised; waiting for restaurant |
| 3–30 s | "Your order is confirmed! Finding a rider…" | Restaurant accepted |
| Within minutes | "Raghav is on the way" | Rider assigned |
| If anything fails | "Spice Route Kitchen couldn't take your order. You haven't been charged." | Compensations ran; authorisation voided |

Honest, specific states beat a spinner that pretends everything is instant.

## Monolith vs microservices

| Concern | Monolith | Microservices |
|---|---|---|
| **Network failures inside an operation** | Rare: in-process calls | Every call can time out or fail |
| **Atomic multi-step changes** | One ACID transaction | Saga of local transactions + compensations |
| **Duplicates** | Mostly a UI double-click problem | Retries, redeliveries and gateways create them everywhere |
| **Publishing events** | Often in-process, same transaction | Dual-write problem; needs the outbox |
| **Consistency** | Strong and immediate | Eventual; UX must show intermediate states |
| **Retries** | Rarely needed | Essential, but dangerous without idempotency |
| **A slow component** | Slows the process, visible in one profiler | Spreads upstream through waiting threads; needs timeouts, breakers, bulkheads |
| **Poison input** | An exception in a request | A message redelivered forever unless dead-lettered |
| **Debugging "what state is this order in?"** | One row | Several services' rows plus messages in flight; orchestration helps |

**In plain English:** the monolith got correctness almost for free from one database transaction. Microservices must rebuild it on purpose from keys, retries, sagas, outboxes and reconciliation.

> **Mini-challenge:** why did SwiftBite's monolith never double-charge, even though it also called PayFlow over the network?
>
> <details><summary>Answer</summary>
>
> It never **retried** the PayFlow call. A timeout simply failed the checkout and rolled the transaction back, so the worst case was a charge with no order, not two charges. Splitting Payments out came with "retries everywhere", and retries without idempotency keys are what turned a lost response into a second charge.
>
> </details>

## The Azure solution

### The target architecture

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

If the service stores data in Cosmos DB, use the **item id** as the uniqueness guarantee: `CreateItemAsync` returns **409 Conflict** if an item with that id already exists in the logical partition. Set a **TTL** on the container (or item) so keys expire automatically.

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

> **Watch out!** With Cosmos DB, uniqueness is guaranteed **within a logical partition**. Choose a partition key so that all attempts with the same idempotency key land in the same partition (here, `scope`; for very high volume, a hash of the key).

> **Boundary check:** using `scope` as the partition key puts every checkout key in one logical partition, which has a size limit and a throughput ceiling (check the current docs). It's fine for modest volumes; at SwiftBite's peak, partition by a hash of the key so load spreads out.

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

`attemptNo` only changes when the **business** decides to try again (e.g. Ananya picks a different card), never on a network retry.

### Step 5: Polly v8 resilience with Microsoft.Extensions.Http.Resilience

The **standard resilience handler** wires a sensible pipeline around an `HttpClient`, outermost to innermost: **rate limiter → total request timeout → retry → circuit breaker → attempt timeout**. Its defaults are reasonable (a total timeout around 30 s, a few retries with exponential backoff and jitter, a circuit breaker that trips on a failure ratio, a per-attempt timeout around 10 s); check the docs for the exact current values, and tune them for each dependency.

Picture those layers as boxes inside boxes, with your call going in through the outermost one:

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

For clients where you *can't* guarantee idempotency, disable retries for unsafe methods (the retry options include a helper to skip `POST`, `PATCH` and similar; check your package version) or don't add a retry strategy at all.

> **Watch out!** Don't stack retries. If APIM retries, the HttpClient retries and the SDK retries, you've built a retry storm. Decide **one** layer per dependency, and turn the others off.

Bulkheads and load shedding are in the same toolbox: Polly's **rate limiter / concurrency limiter** strategy caps concurrent calls to one dependency, and ASP.NET Core's **rate limiting middleware** can reject excess incoming requests with `429` or `503` before they consume resources.

> **Watch out!** The order of `Add` calls is the order of the pipeline. In the PayFlow pipeline, the first `AddTimeout` is the outermost (total) and the last is the innermost (per attempt). Swap them and the "total" timeout applies to each attempt, so retries can run for 30 seconds.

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

DLQ operations checklist:

1. **Alert** when DLQ depth > 0 for critical subscriptions.
2. **Inspect** with Service Bus Explorer in the portal, or a small internal tool that reads `$DeadLetterQueue` sub-queues, shows `DeadLetterReason` and `DeadLetterErrorDescription`, and the original properties.
3. **Fix** the cause (deploy the bug fix, recreate the missing restaurant).
4. **Replay**: resend the message to the original entity (keeping its `MessageId` so duplicate detection and the inbox still protect you).
5. **Never** auto-replay in a tight loop; a poison message will just die again.

### Step 7: the checkout saga with Durable Functions

Durable Functions lets you write the orchestrator as ordinary C# code; the framework checkpoints state after each step, so it survives restarts, and replays the function deterministically.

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

Rules for orchestrator code: it must be **deterministic** (use `ctx.CurrentUtcDateTime`, not `DateTime.UtcNow`; no direct I/O; no random numbers); all side effects happen in **activities**, and every activity is **idempotent** because the framework may run it more than once.

**Edge cases and exceptions:**

- **Cancel timers you no longer need.** An orchestration isn't marked complete while a durable timer is still pending. That's why the code cancels the 5-minute timer as soon as the restaurant answers, including when it says no.
- **Changing orchestrator code with sagas in flight.** Replay re-runs the code against recorded history. Reorder the steps in a deploy and in-flight checkouts can fail to replay. Version orchestrations, or drain them before a breaking change.

Alternatives, with a "how to choose":

| Option | Choose it when |
|---|---|
| **Durable Functions** | You're on Azure Functions, want code-first workflows with timers, human waits and fan-out |
| **Your own orchestrator service** (state table + Service Bus, on Container Apps) | You want full control, non-Functions hosting, or a workflow engine shared across teams |
| **Choreography with Service Bus topics** | The flow is short (2–3 steps) and stable |
| **Logic Apps** | The flow is mostly integration with SaaS connectors and low-code is welcome |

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

Note the row locks only hold inside a transaction; in production wrap the select-send-update in an explicit transaction per batch, or use a lease column (`LockedUntilUtc`) instead of lock hints. Libraries such as MassTransit and NServiceBus ship outbox and inbox implementations if you'd rather not build your own.

> **Watch out!** Sent, but not marked. If `SaveChangesAsync` fails after a successful send, the next loop sends the same rows again. That's the expected at-least-once case: the stable `MessageId` and the consumers' inbox absorb it.

**Cosmos DB variant:** write the order document and an "event" document in the same logical partition using a **transactional batch**, then let a **change feed** processor (or an Azure Function with a Cosmos DB trigger) publish new events to Service Bus. The change feed *is* your outbox reader.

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

Even with every pattern above, the real world finds gaps: a provider-side bug, a manual refund outside the system, a message lost to an operator's mistake. **Reconciliation** compares two sources of truth and fixes the differences.

SwiftBite runs a **Container Apps job** every hour:

1. Download PayFlow's settlement report for the last 24 hours.
2. Compare against the Payments ledger by `reference` (order ID) and idempotency key.
3. **Duplicate capture** for one order → automatic refund + customer notification + an incident metric.
4. **Charge with no order** → refund and alert.
5. **Order with no charge** → flag for review.

> **Aha!** Reconciliation isn't an admission of failure; banks have done it for centuries. In distributed systems it's the last line of defence that turns "we hope it's consistent" into "we check that it's consistent."

### Ananya's double charge, fixed end to end

Replay Thursday evening with the new design:

1. Ananya taps **Pay**. The app generates `Idempotency-Key: 3f8a…` for this tap and sends checkout through APIM.
2. Ordering's idempotency filter **claims** the key, creates ORD-7781 as `Pending`, writes `CheckoutStarted` to the **outbox**, commits, returns `202 Accepted` with "Placing your order…".
3. The **outbox publisher** sends the event to Service Bus with `MessageId` = the outbox row ID. The **saga** starts.
4. The saga's `AuthorizePayment` activity calls Payments, which calls PayFlow with `Idempotency-Key: ORD-7781:auth:1`.
5. PayFlow authorises. **The response gets lost.** The attempt times out after 3 s.
6. Polly **retries** (this call is safe because of the key). PayFlow recognises `ORD-7781:auth:1` and returns the **original authorisation**. **No second charge.**
7. The saga continues: restaurant confirms, Raghav is assigned, payment is captured, the order is confirmed.
8. Meanwhile, Ananya's phone lost signal in the lift and the app retried the checkout call. Ordering saw `3f8a…` again and returned the **stored response**. **No second order.**
9. The `OrderPlaced` event is delivered twice to Notifications because of a consumer restart. The **inbox** drops the duplicate. **One "order confirmed" message.**
10. At 20:00, the **reconciliation job** confirms PayFlow and the ledger agree.

The replay as a sequence, with every duplicate caught:

```mermaid
sequenceDiagram
  participant App as Ananya's app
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

Ananya sees one order, one charge, one notification. She'll never know how many things went wrong.

### Pros, cons and trade-offs

| Pattern | Pros | Cons | Choose it when |
|---|---|---|---|
| **Idempotency keys** | Safe retries for any operation | Storage, expiry, payload hashing, extra code | Any non-idempotent operation that a client may retry, especially money |
| **Service Bus duplicate detection** | Free dedup at the broker for repeated sends | Time-limited window; needs meaningful MessageIds; doesn't stop consumer-side redelivery | As an extra layer with the outbox |
| **Inbox (idempotent consumer)** | Protects against every redelivery | A table and a transaction per message | Every consumer with side effects |
| **Standard resilience handler** | Sensible defaults in one line | Defaults may not fit a slow or money-moving dependency | Idempotent HTTP calls between services |
| **Custom resilience pipeline** | Precise control per dependency | More to configure and test | External providers, payments, slow dependencies |
| **Circuit breaker** | Fails fast, lets dependencies recover | Needs a fallback; mis-tuned breakers flap | Any dependency that can be down for seconds or more |
| **Orchestrated saga** | One place to see and change the flow | Another component; can become a "god service" | Checkout-style flows with many steps and compensations |
| **Choreographed saga** | Very loose coupling | Flow hard to see; cycles creep in | Short, stable flows |
| **Transactional outbox** | Solves dual writes reliably | Publisher process, table growth, slight delay | Every service that changes state and publishes events |
| **Reconciliation** | Catches what everything else missed | Batch delay; needs a trustworthy external report | Money, inventory, anything audited |

## Production war stories

> **Production war story: the 81-call storm.** *(Illustrative.)* During a PayFlow brownout, the mobile app, APIM, Ordering and Payments each retried 3 times. PayFlow received up to 81 calls per checkout, and its rate limiter blocked SwiftBite entirely for 20 minutes, turning a brownout into an outage. **Lesson:** retry at exactly one layer, add jitter, and cap retries with a budget.

> **Production war story: the compensation that wasn't idempotent.** A saga's "refund" compensation ran twice after an orchestrator restart, refunding a customer double. The refund call had no idempotency key because "compensations only run when something's already gone wrong". **Lesson:** compensations are business operations too; they need the same idempotency discipline.

> **Production war story: the DLQ nobody watched.** For three weeks, rider "delivery completed" events for one restaurant chain were dead-lettered because of a renamed field. Riders weren't paid bonuses for those deliveries. Nobody noticed until riders complained. **Lesson:** alert on DLQ depth, and treat a dead letter as an incident, not a log line.

## Interview corner

1. **What is idempotency, and how do you implement it for a `POST /payments`?** An operation that has the same effect however many times it's applied. Use a client-generated `Idempotency-Key`, store it with a unique constraint and the response, return the stored response on repeats, reject reused keys with different payloads. See the [junior and mid-level bank](#services-interview-junior).
2. **Why not use two-phase commit across microservices?** Participants (cloud brokers, external providers) often can't take part, it holds locks, and coordinator failure leaves participants in doubt. Sagas with compensations are the cloud-native alternative.
3. **Choreography vs orchestration?** Choreography: services react to events, no central brain, great for short flows. Orchestration: a coordinator drives each step and its compensations, great for complex flows. Details in the [senior bank](#services-interview-senior).
4. **What problem does the transactional outbox solve?** The dual-write problem: you can't atomically commit a database change and publish a message. Write the event to an outbox table in the same transaction, publish it afterwards, accept at-least-once delivery, and make consumers idempotent.
5. **The message broker goes down mid-saga. What happens?** With an outbox, events wait in the database until the broker recovers; with Durable Functions, the orchestration resumes from its last checkpoint. The [principal bank](#services-interview-principal) has the full scenario.

## Check your understanding

1. A call to PayFlow times out. What do you know about the charge?

<details><summary>Answer</summary>

Nothing for certain: it may never have arrived, failed, or succeeded with the answer lost. Retry only with the same idempotency key, or ask PayFlow by reference.

</details>

2. Where must the idempotency key for Ananya's tap be generated, and why?

<details><summary>Answer</summary>

In the app, once per tap on "Pay", and reused by every retry of that tap. A key generated per attempt makes each retry look like a new intent.

</details>

3. Service Bus duplicate detection is on. Do you still need an inbox?

<details><summary>Answer</summary>

Yes. Duplicate detection catches repeated **sends** within its window; it doesn't stop the broker redelivering a message after a consumer crashed mid-processing.

</details>

4. Four layers each retry 3 times. How many calls can one failing checkout make to PayFlow, and what's the fix?

<details><summary>Answer</summary>

Up to 81 (3 × 3 × 3 × 3). Retry at one layer, with jitter and a budget; make the others fail fast.

</details>

5. Choreography or orchestration for a five-step checkout with timeouts and compensations?

<details><summary>Answer</summary>

Orchestration: one place to see the state, add deadlines and run compensations in order. Choreography suits short, stable flows.

</details>

6. What happens if Ordering publishes `OrderPlaced` first and then saves the order, and the save fails?

<details><summary>Answer</summary>

An event for an order that doesn't exist: Payments may authorise and a restaurant may start cooking. The outbox fixes both orderings by making the event part of the same transaction.

</details>

## Key takeaways

- **A timeout means "I don't know", not "it failed".** Design every retry around that.
- **At-least-once delivery + idempotent processing = effectively-once results.**
- **Idempotency keys** must be generated once per user intent, protected by a **unique constraint**, compared against a **payload hash**, and **passed down** to external providers.
- **Retry only transient errors, with exponential backoff and jitter, at one layer, within a budget.** Add timeouts at every hop and circuit breakers around every dependency.
- **Dead-letter queues** need alerts, tooling and a replay process.
- **Replace ACID transactions with sagas**: local transactions plus idempotent **compensations**; orchestrate complex flows.
- **Outbox out, inbox in.** And **reconcile** anything involving money.
- **Design the UX for eventual consistency** with honest intermediate states.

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
