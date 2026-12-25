---
title: Chapter 7 · Cloud resilience patterns
track: Architecture Patterns on Azure
date: 2026-12-06
summary: The card payment company becomes slow during a big ticket sale and checkout gets stuck, so MelaPass learns retry, timeout, circuit breaker, bulkhead, sidecar and ambassador, how they fit together, and how to build them on Azure Container Apps with .NET 10, Polly v8 and Dapr.
---

The partner's status page is green. No server has crashed, and there's no error anywhere. And hardly any fan can buy a ticket. After this page, you know how a system can stop like this without breaking. You can decide how long your code waits, when it tries again, and what still works when one part is sick.

## Learning objectives

After reading this page, you'll be able to:

- Explain why a slow service can be worse than a dead one.
- Choose a safe timeout and retry for a network call.
- Describe how a circuit breaker opens and closes.
- Choose how to keep one failure in its own area with bulkheads.
- Compare a sidecar with an ambassador.

## In short

Every service you call will be slow or broken some day. Resilience patterns (habits that help a system survive failures) are small, simple rules. They stop one bad dependency (a service you rely on) from freezing your whole system:

- Stop waiting after a set time (**timeout**).
- Try again carefully (**retry**).
- Stop calling something that is clearly broken (**circuit breaker**).
- Keep each failure in its own separate area (**bulkhead**).

Two more patterns are **sidecar** and **ambassador**. They move this extra connection work out of your code into a helper that runs next to it.

In this chapter, MelaPass has a bad morning in month 18. After that, it adds all six patterns. It uses `Microsoft.Extensions.Http.Resilience` on .NET 10, Dapr on Azure Container Apps, and a small proxy (a go-between program) in front of an old venue system.

## Words you need

| Word | Simple meaning |
|---|---|
| Dependency | Another service that your service needs |
| Transient fault | A short problem that often fixes itself |
| Timeout | The longest time you will wait for an answer |
| Retry | Try the same call again |
| Backoff and jitter | Wait longer each time, plus a small random extra |
| Idempotency key | A unique label that stops an action happening twice |
| Circuit breaker | A switch that stops calls to a broken service for a while |
| Bulkhead | A separate limit for each kind of work |
| Replica | One running copy of your app |
| Health probe | A check the platform makes to see if your app is OK |
| Fallback | The backup answer when the normal one is not possible |
| Sidecar | A helper program that runs next to your app |
| Ambassador | A helper that handles all calls to one outside system |
| p99 | 99 out of 100 calls are faster than this time |

## The MelaPass moment

Saturday, 10:04. Suresh is at his kitchen table with the on-call laptop, a cold paratha and two browser tabs. The left tab is MelaPass's dashboard.

In ninety seconds, the checkout line has gone from green to amber to red. The right tab is the status page of the card payment partner. It says, in green letters, **"All systems operational."**

His phone lights up. Mohan has sent a message: "Fans are saying the site is frozen. Even the seat map. Is it us?"

Suresh looks at the two tabs and cannot answer. Nothing in MelaPass has crashed. Nothing is showing errors. Everything is just... waiting.

It is month 18. MelaPass now runs as services on Azure Container Apps in `cae-melapass-prod-uks`:

- `catalogue-api`, `booking-api`, `payments-api`;
- `tickets-worker`, `notify-worker`;
- the two BFFs (backends made for one kind of screen) behind `apim-melapass-prod-uks` from [Chapter 6](#arch-gateway-bff).

Mohan has sold the biggest drop of the year: tickets for the **Riverside T20** final. They go on sale at 10:00 on a Saturday.

At 10:00 the fans arrive. About 25,000 people reach checkout in the first five minutes (illustrative). For the first ninety seconds, everything is green.

At 10:02 the card payment partner starts to have problems. It is having its own busy morning. Calls normally answer in about 300 milliseconds. Now they take 20 to 30 seconds. Some never answer at all.

Here is what happened inside MelaPass, step by step:

1. `payments-api` calls the partner with a plain `HttpClient`. Its default timeout is 100 seconds. So every slow call just waits.
2. Each waiting call holds a connection, some memory and a place in the server's request queue. New checkouts keep arriving, so waiting calls pile up.
3. `booking-api` calls `payments-api` and also waits. Its own places fill up with checkouts that are stuck on payments.
4. `booking-api` also does seat holds and "my bookings". Those requests now wait behind the stuck checkouts. So even fans who are *not* paying see loading spinners.
5. Fans press "Pay" again. Every click is a new request, which makes the pile bigger.
6. Container Apps adds more replicas (running copies) because many requests are open. This is called scaling out. The new copies fill up with stuck calls too. This added more places to wait, not more payment capacity.

```mermaid
sequenceDiagram
    participant Fan
    participant Booking as booking-api
    participant Payments as payments-api
    participant Partner as Card payment partner
    Fan->>Booking: Pay for 2 tickets
    Booking->>Payments: Capture payment
    Payments->>Partner: Capture request
    Note over Partner: Slow, 20 to 30 seconds per call
    Fan->>Booking: Presses Pay again
    Booking->>Payments: Another capture
    Payments->>Partner: Another request
    Note over Booking,Payments: Request slots fill up, seat holds queue behind payments
    Partner-->>Payments: Answers after 28 seconds
    Payments-->>Booking: Too late, fan has left
```

Suresh was on call. He watched the dashboards in `appi-melapass-prod-uks` turn red, starting at the payments box and spreading outward. The partner recovered at 10:25. MelaPass needed another ten minutes to finish the waiting work. In total, checkout was stuck for about 23 minutes. Roughly 4,000 baskets were abandoned (illustrative).

At the review on Monday, Sunita asked the simple question: "The partner was slow. Why did *our* whole site stop?"

Amit answered honestly. "We wrote `payments-api` thinking the partner always answers quickly. That was fine at 200 checkouts an hour. It is not fine at 5,000 a minute."

Arjun drew a kitchen on the whiteboard. One cook waits at the back door for a delivery that is not coming. All the other cooks wait with him.

"Our code was not *wrong*," he said. "It trusted too much. We will teach it four things. Stop waiting. Retry politely. Give up fast when something is clearly broken. Keep each problem in its own room."

Neha asked the question everyone was thinking: "Why not just add a bigger server?"

"Because our server is not the bottleneck (the slowest part that limits everything)," Arjun said. "The partner is. Imagine a bigger kitchen with more cooks, all waiting at the same back door. Nobody cooks there either."

> **In plain English:** a slow dependency is often worse than a dead one. A dead one fails fast. A slow one quietly uses up all your resources while it makes you wait.

> **Mini-challenge:** look again at step 6. Container Apps made three times as many `payments-api` replicas during the drop. Did that help the fans, hurt them, or make no difference? And what did it do to the partner?

<details><summary>Answer</summary>

It hurt. Each new replica filled up with stuck calls, just like the old ones. So fans saw no improvement.

Even worse, three times as many replicas meant up to three times as many calls waiting on the partner at once. That added load to a partner that already had problems. Scaling out helps when **your** code is the bottleneck.

When someone else is the bottleneck, more replicas just means more people waiting at their door.

</details>

## How the patterns stack together

You almost never use only one pattern. You wrap several around each call, one inside another, like the layers of an onion.

Think of sending a parcel with a courier:

- **Timeout**: "If this delivery try takes longer than 2 minutes, give up on it."
- **Retry**: "If a try fails for a short-term reason, try again. Wait a bit longer each time."
- **Circuit breaker**: "If most deliveries to that address have failed lately, stop sending anything there for a while."
- **Bulkhead**: "Only five couriers may be on that route at once. So the other routes still have couriers."

```text
+------------------------------------------------+
| Bulkhead: max 150 calls in flight              |
|  +------------------------------------------+  |
|  | Circuit breaker: open = fail fast        |  |
|  |  +------------------------------------+  |  |
|  |  | Retry: 2 more tries + jitter       |  |  |
|  |  |  +------------------------------+  |  |  |
|  |  |  | Timeout: 2 s per attempt     |  |  |  |
|  |  |  |  +------------------------+  |  |  |  |
|  |  |  |  | One call to partner    |  |  |  |  |
|  |  |  |  +------------------------+  |  |  |  |
|  |  |  +------------------------------+  |  |  |
|  |  +------------------------------------+  |  |
|  +------------------------------------------+  |
+------------------------------------------------+
```

Read it from the inside to the outside:

- One call to the partner gets its own **timeout**. So a single try can never hang (wait for ever).
- The **retry** wraps that. So a try that timed out or failed briefly can be tried again.
- The **circuit breaker** sits outside the retry. When it is open, nothing goes out at all, not even a first try.
- The **bulkhead** is the outer wall. It limits how many of these calls can be in progress (in flight) at once. So payments can never take every connection.

Two more pieces complete the picture:

- An **overall time budget** (the total time allowed). MelaPass allows 6 seconds for a card capture (taking the money), including retries (illustrative).
- A **fallback**, the friendly answer the fan sees when every layer says no. This is graceful degradation, explained next.

#### One fan click, three kinds of morning

Here is the same "Pay" tap going through the layers on different days. All numbers are illustrative, with the settings from this chapter.

| The partner is... | What happens inside `payments-api` | Which layer acted | What the fan sees, and when |
|---|---|---|---|
| Healthy | One try, answered in 300 ms | None needed | "You're going!" in under a second |
| Having a short problem | Try 1 gets a `503` (service busy). Wait about 200 ms. Try 2 succeeds | Retry | "You're going!" in about a second. The fan never knows |
| Slow for minutes | Tries time out at 2 s. After enough failures the breaker opens. Later calls fail in microseconds | Timeout, then breaker | "Seats held, payment is slow, try again shortly" within 6 s at most. Under a second once the breaker is open |
| Slow, and 5,000 fans are paying | Same as above, but the 201st waiting capture is turned away at once | Bulkhead | The same friendly message, immediately |

None of the patterns makes the partner faster. They decide **how** MelaPass fails. It fails quickly and politely, keeps the seats held, and does not break the event page too.

> **Boundary check:** these layers protect **your** resources and your fans' patience. They cannot create payment capacity that the partner does not have. They also do not make an action safe to repeat. That still needs an idempotency key. For the deeper rules on the order of these layers, see [Design Patterns · How these patterns combine](#dp-resilience/h-how-these-patterns-combine).

> **Mini-challenge:** a new developer puts a 2-second timeout **around** the retry, not on each try. The partner takes 1.9 s on the first try and then returns `503`. What happens to the retries?

<details><summary>Answer</summary>

They never get a chance. The first try used 1.9 of the 2 seconds. The retry waits about 200 ms.

So the outer 2-second timeout ends everything before try 2 even starts. The fan gets a timeout, although a second try might have worked. That is why the timeout for one try goes **innermost** (each try gets its own 2 s).

A separate, longer total budget (6 s) goes outside the retry.

</details>

> **Watch out!** The .NET standard resilience handler puts the layers in this order, from outside to inside. They are rate limiter (the bulkhead), **total** timeout, retry, circuit breaker, **attempt** timeout. So its breaker sits just *inside* the retry and counts every try. The result for the fan is the same. When the breaker opens, the retry stops and the call fails fast. What matters is a timeout for one try on the inside and a total budget on the outside. Check the current docs.

> 🔗 **Deep dive:** [The order inside one pipeline: Polly's rule](#dp-resilience/h-the-order-inside-one-pipeline-polly-s-rule) · [Double retries: the multiplication audit](#dp-resilience/h-double-retries-the-multiplication-audit) · [Polly v8 resilience with Microsoft.Extensions.Http.Resilience](#services-resilience/h-step-5-polly-v8-resilience-with-microsoft-extensions-http-resilience)

## Health endpoints and graceful degradation

A **health endpoint** is how the platform asks your app, "are you OK?". **Graceful degradation** means the rest still works, with fewer features, when one part is sick.

Two small ideas support every pattern in this chapter.

### Health endpoints: three different questions

A **health endpoint** is a web address in your app. The platform uses it to ask "are you OK?". Azure Container Apps calls these checks **health probes** and has three kinds. Each asks a different question. Each has a different result:

| Probe | The question | What happens if it fails | What it should check |
|---|---|---|---|
| **Startup** | "Have you finished starting?" | The other probes wait. | Settings loaded, app warmed up. |
| **Liveness** | "Are you stuck?" | The platform **restarts** the container. | Only the program itself: can it answer at all? |
| **Readiness** | "Can you take traffic right now?" | The platform **stops sending** requests to this replica until it recovers. | Things this replica needs that waiting can fix, such as its own warm cache. |

It is easy to fall into a trap here. Suresh had added a check of the card payment partner to the **liveness** probe of `payments-api`, "to be thorough". When the partner slowed down, every replica failed the liveness check. So Container Apps restarted all of them, in the middle of the drop.

> **Aha!** A liveness probe should never check something *outside* your container. If the partner is down, restarting your app does not fix the partner. It only adds many restarts on top of the problem.

The rule that MelaPass now follows:

- **Liveness**: "is the program answering?" Nothing else.
- **Readiness**: "can this replica do useful work?" Never check a dependency that all replicas share, or they all become "not ready" together.
- **Dependency health** (is the partner slow?): use dashboards, alerts and circuit breakers, never probes.

**An everyday example:** a nurse asks a patient two different questions. "Can you hear me?" decides whether to call the emergency team (liveness). "Are you ready for visitors?" decides whether to let people in (readiness).

If the hospital's lifts are broken, the nurse does not call the emergency team for every patient. A nurse thinks before calling anybody. The platform asks thousands of times a day and doesn't think about it. So a badly chosen question causes action at once, everywhere, every time.

> **Boundary check:** a probe looks at one replica from the inside. It can say "this copy is alive and ready". It cannot say "fans can buy tickets". For that you need checks from outside, such as tests that run a fake purchase, and alerts on real error rates.

**Edge cases and exceptions:**

- **Every replica not ready at once.** Suppose readiness checks something all replicas share (the database, Redis). Then they all become "not ready" together, and the platform has nowhere to send traffic. Fans get errors from the platform instead of a reduced page from your app.
- **A liveness probe that is too impatient.** At 10:00 on drop day a replica is busy. A probe with a one-second timeout may not get an answer. Then the platform restarts a healthy replica, at the worst moment. Give liveness long timeouts, and require several failures before acting.
- **Slow starts.** Suppose a replica needs 40 seconds to warm up, and the liveness probe starts after 10. Then it is restarted for ever. The startup probe solves this.

### Graceful degradation: decide what "half working" looks like

**Graceful degradation** means this: when one part of the system is sick, the rest keeps working with fewer features. Everything does not fail together. Think of a restaurant whose card machine breaks. It does not close. It puts up a sign: "cash only for the next hour".

You must decide the fallback for each feature before anything goes wrong. Mohan and Arjun wrote this table together:

| Feature | When its dependency is sick | The fan sees |
|---|---|---|
| Event page | Cosmos DB read model (a ready-made copy for reading) is slow | The saved copy from `redis-melapass-prod-uks`, up to a minute old |
| Seat hold | Seat ledger (the record of seats, `seat-events` in Cosmos DB) is slow | "Busy, trying again" with automatic retry in the app |
| Card payment | Partner is slow or breaker is open | "Your seats are held for 10 minutes. Payment is slow, try again in a moment." |
| Loyalty points | The loyalty service that reads the messages is behind | Points appear later. Checkout does not wait for them |
| Ticket email | Email company is limiting how fast we send | Ticket is in the app now. The email follows when the queue is cleared |

```text
            +----------------+
  fan ----> |   web-bff      |
            +----------------+
               |         |
        (fast) |         | (slow or open breaker)
               v         v
   +------------+     +---------------------------+
   | full page  |     | degraded page             |
   | live data  |     | cached data + clear note  |
   +------------+     +---------------------------+
```

The BFF chooses between a full answer and a reduced one. If the dependency answers in time, the fan gets live data. If the dependency is slow or its breaker is open, the BFF returns saved data with a clear message. The fan does not see an endless spinner or an error page.

> **In plain English:** a reduced page that loads in half a second is better than a perfect page that never loads.

> **Boundary check:** not everything may be reduced. A saved event page that says "12 seats left" when there are 9 is fine, because the seat hold checks again. A saved "payment confirmed" is never fine. For each feature, decide whether an old answer is a small problem or a broken promise. Only the first kind gets a saved fallback.

**Edge cases and exceptions:**

- **A fallback that calls the same sick thing.** Suppose the reduced event page still asks Cosmos DB for one small field. Then it is just as stuck as the full page. A fallback must not use the failing dependency at all.
- **An empty cache.** The fallback is the Redis copy. But if Redis was emptied an hour ago, there is nothing to use. Plan a second fallback: a plain "busy, please refresh" page that needs nothing at all.
- **Fallbacks nobody tests.** Code that runs only during outages slowly stops working, and nobody notices. Turn fallbacks on deliberately in a load test before every big drop.

> **Mini-challenge:** during a slow period, Mohan suggests showing fans the saved **price** of each seat band from Redis. It may be up to a minute old. Is that safe? What one rule would make it safe?

<details><summary>Answer</summary>

It is safe **if** `booking-api` checks the price again when the fan holds seats, and shows it to them before they pay. A minute-old price on a browsing page is a small problem if checkout catches it.

It would be a broken promise if the fan were charged the saved price without a new check. The same is true if they were charged a price different from the one on their payment screen.

The rule: **browse from the cache, decide from the source.**

</details>

> 🔗 **Deep dive:** [Pattern: Health Endpoint Monitoring](#dp-ops-security/h-pattern-health-endpoint-monitoring) · [Why a liveness probe that checks the database kills the whole cluster](#k8s-pod-lifecycle/h-why-a-liveness-probe-that-checks-the-database-kills-the-whole-cluster) · [Health checks, liveness vs readiness](#services-observability/h-step-9-health-checks-liveness-vs-readiness)

## Retry

**Retry** means trying again after a short wait. It only helps with short problems that are likely to pass.

> [!WARNING]
> Never retry a payment without an **idempotency key** (a unique label). The fan could pay twice.

### Retry: The Simple Concept

You ring a friend and the line is busy. You do not give up for ever. You also do not press redial a hundred times a second.

You wait a little and try again. If it is still busy, you wait a bit longer. If the phone company says "this number does not exist", you stop at once, because trying again will not help.

That is the **retry** pattern. When a call fails for a reason that is probably **temporary** (short-term), wait a moment and try again. When it fails for a **permanent** reason, stop and report the failure.

A busy tone tells you for sure that your friend never heard you. A software timeout does not. Your request may have arrived and been done, and only the answer got lost. That is why retrying anything that changes something needs the extra care described below.

A **transient fault** is a short failure that often fixes itself in seconds. Examples: a dropped connection, a server that is busy for a moment, a "try again later" reply. A **permanent fault** will fail the same way every time: a bad request, a declined card, a missing record.

| Phone call | Software |
|---|---|
| Line is busy | Transient fault: HTTP 503 (busy), 429 (too many requests), 408 (request timeout), a timeout, a broken connection |
| "Number does not exist" | Permanent fault: HTTP 400, 401, 404, "card declined" |
| Wait a bit, then redial | Retry after a **delay** |
| Wait longer each time | **Exponential backoff**: 0.2 s, then 0.4 s, then 0.8 s |
| Everyone in the office does not redial at the same second | **Jitter**: a small random extra wait |
| Give up after three tries | **Maximum attempts** |

Two words need a simple explanation.

**Jitter** is a little randomness added to each wait. Without it, 5,000 calls that failed at the same moment all retry at the same moment. These waves knock the recovering service down again. With jitter, the retries spread out.

**Idempotent** means "doing it twice has the same effect as doing it once". It is like pressing a lift button five times and still getting one lift. Reading a seat map is idempotent.

Charging a card is **not**. If you retry a charge after a timeout, the first try may have worked, and the fan pays twice.

The fix is an **idempotency key**: a unique label such as `capture-ORD-58213` sent with the request. The partner remembers the keys it has seen. For a repeat, it returns the first result. Every retry carries the **same** key.

> **In plain English:** retry only short-term problems. Wait longer each time, with a bit of randomness. Never retry a money call without an idempotency key.

### Retry: How It Works (The Flow)

Here is a card capture (taking the money) from `payments-api` with retry turned on:

1. `booking-api` asks `payments-api` to capture £84 for order `ORD-58213`.
2. `payments-api` builds the request once. It adds the header `Idempotency-Key: capture-ORD-58213`.
3. **Attempt 1** (the first try) goes to the partner. It fails with HTTP 503 ("busy").
4. The retry code checks: is 503 transient? Yes. It waits about 200 ms plus a random bit of jitter.
5. **Attempt 2** goes out with the same key. It times out.
6. A timeout is transient too. The code waits about 400 ms plus jitter.
7. **Attempt 3** goes out with the same key. The partner answers 200 OK, "captured".
8. Suppose attempt 2 had really succeeded on the partner's side before timing out. Then the partner sees the key again on attempt 3 and returns the first result. The fan is charged once.

```text
payments-api                        card partner
     |                                    |
     | (1) POST capture  key=K            |
     | ---------------------------------> |
     | <------------ 503 busy ----------- |
     |  wait 0.2 s + jitter               |
     | (2) POST capture  key=K            |
     | ---------------------------------> |
     |       ... no answer: timeout       |
     |  wait 0.4 s + jitter               |
     | (3) POST capture  key=K            |
     | ---------------------------------> |
     | <------- 200 captured ------------ |
     |                                    |
  K = capture-ORD-58213 on every try
```

There are three tries: "busy", then no reply in time, then success. The waits get longer each time. The key `K` stays the same, and that makes the retry safe.

**What goes wrong without care:**

- **Retrying a permanent fault.** The partner says "card declined" (HTTP 402). Retrying three times just wastes time. The card company may also think it is fraud. The fix: retry only the faults on a known transient list.
- **Retry storms (too many retries at once).** `web-bff` tries 3 times, `booking-api` tries 3 times, and `payments-api` tries 3 times. One fan click becomes 3 × 3 × 3 = **27** calls to a partner that already has problems. The fix: retry in **one** layer only, usually the one closest to the failing service. Also keep a total time budget.

> **Boundary check:** retries only help with **short** problems. The three tries above wait well under a second in total. A fault that lasts two minutes is longer than every retry. If the fault is too much load, retries add more load. Retry means "try again in a moment", never "keep trying until it works". For more detail, including retry budgets that limit the extra load, see [Design Patterns · Pattern: Retry with exponential backoff and jitter](#dp-resilience/h-pattern-retry-with-exponential-backoff-and-jitter).

**Edge cases and exceptions:**

- **The partner says when.** A `429` or `503` often has a `Retry-After` header (how long to wait). Waiting at least that long is polite, and more likely to work than your own guess.
- **A `429` is about you.** "Too many requests" means MelaPass is over the partner's limit. Retrying at once uses more of the same limit. The cure is fewer calls, not more.
- **No time left.** Suppose 5.5 of the 6 seconds are gone. A retry needs a 0.4-second wait plus a 2-second try, so it cannot finish. Stop early and give the fan an answer.

### Retry: The Microsoft / Azure Stack

| Component | Azure service or library | Why this one | Alternative |
|---|---|---|---|
| Retry logic for HTTP calls | `Microsoft.Extensions.Http.Resilience` (the standard resilience handler on Polly v8) | One line adds retry, timeouts and breaker to an `HttpClient`, with good default settings | Your own Polly pipeline with `AddResilienceHandler` |
| The service that retries | `payments-api` on **Azure Container Apps** | It is closest to the failing service, so only this layer retries | Dapr service invocation retries, explained in Sidecar below |
| Idempotency key store | A table of keys and results in **Azure SQL Database** (`sqldb-booking`) | MelaPass already has it. A unique index makes duplicates impossible | Cosmos DB with the key as the id |
| Azure SDK calls (Service Bus, Cosmos DB, Key Vault) | The retry options built into each Azure SDK | The SDKs already retry transient faults. Set them up, do not add another retry around them | None needed |

```mermaid
flowchart LR
  bff["web-bff<br/>no retries for payments"]
  subgraph cae["Azure Container Apps environment cae-melapass-prod-uks"]
    booking["booking-api<br/>no retries for capture"]
    payments["payments-api<br/>standard resilience handler"]
  end
  partner["Card payment partner<br/>external API"]
  sql["Azure SQL Database<br/>idempotency keys"]
  appi["Application Insights"]
  bff --> booking
  booking --> payments
  payments -->|"retry with backoff, jitter and the same key"| partner
  payments --> sql
  payments -.-> appi
```

Only `payments-api` retries the partner call. The services above it do not. So there is exactly one place where retries can multiply.

"And if `web-bff` also tries again, just to be safe?" you ask.

"Then it isn't safe," Amit says. "`web-bff` doesn't know if a call may be repeated. `payments-api` knows it, because it writes the key."

**Build it:** add the partner client with the standard resilience handler, adjust the retry, and send the same idempotency key on every try. The option names below match recent versions. Check the current docs.

```csharp
// Program.cs in payments-api (.NET 10)
using Polly;

builder.Services.AddHttpClient<CardPartnerClient>(c =>
        c.BaseAddress = new Uri(builder.Configuration["CardPartner:BaseUrl"]!))
    .AddStandardResilienceHandler(o =>
    {
        o.Retry.MaxRetryAttempts = 2;                        // 1 try + 2 retries
        o.Retry.BackoffType = DelayBackoffType.Exponential;  // 0.2 s, 0.4 s ...
        o.Retry.Delay = TimeSpan.FromMilliseconds(200);
        o.Retry.UseJitter = true;                            // spread retries out
        // Default predicate retries only transient faults: 5xx, 408, 429,
        // network errors and timeouts. A 402 "card declined" is not retried.
    });

public sealed class CardPartnerClient(HttpClient http)
{
    public async Task<HttpResponseMessage> CaptureAsync(Order order, CancellationToken ct)
    {
        using var req = new HttpRequestMessage(HttpMethod.Post, "/v1/captures")
        {
            Content = JsonContent.Create(new { order.Id, order.AmountPence })
        };
        // Built once from the order id, so every retry sends the SAME key.
        req.Headers.Add("Idempotency-Key", $"capture-{order.Id}");
        return await http.SendAsync(req, ct);
    }
}
```

> **Watch out!** By default, the standard handler retries every HTTP method, including POST. That is safe here only because the partner accepts idempotency keys. For a POST to a service that does not, turn retries off for unsafe methods with `o.Retry.DisableForUnsafeHttpMethods()` (check the current docs). Or first make the receiving side idempotent.

### Retry: Real-World Use Case

After the review, Amit and Neha built the capture call again.

"Can we just set retries to ten?" Neha asked.

"Ten retries means ten times the load on a partner that already cannot cope," Arjun said. "Retries are for *short problems*. For outages we have the circuit breaker."

They chose two retries with exponential backoff, starting at 200 ms, with jitter on. They added it **only** in `payments-api`. They removed the retries that `web-bff` and `booking-api` had on the checkout path. So one fan click could now cause at most three partner calls, not twenty-seven.

Amit also added an `IdempotencyKeys` table in `sqldb-booking` with a unique index. The code checks it before every partner call.

The test came in a quieter week. During a small theatre drop, the partner returned 503 replies for two minutes. Before the change, that would have meant a couple of hundred failed checkouts.

After the change, about 9 in 10 of the affected captures succeeded on the first or second retry, and the fans never knew (illustrative). The reconciliation job (a job that compares records and fixes differences) found **zero** double charges.

Pooja found that the mobile app sent "Pay" again after 5 seconds. She changed it to show "still working..." and to use the same order id on any repeat tap.

> **Mini-challenge:** in the theatre drop, retries saved about 9 in 10 affected captures. Why not the other 1 in 10? And suppose Pooja had not fixed the app, so each automatic re-send after 5 seconds had a **new** order id. What could go wrong, even with the idempotency key on the server?

<details><summary>Answer</summary>

The problem lasted two minutes. All three tries happen within a few seconds at most (the 6-second total budget). Captures that arrived in the worst part failed all three tries, because the fault lasted longer than the retries. Those fans got the "busy, seats held" message instead.

About the app: the idempotency key is `capture-{order id}`. So a **new** order id means a **new** key. The partner would treat the re-send as a new payment, and a fan could be charged twice. The key protects you only if every repeat of the same action has the same key, starting from the phone.

</details>

**Elsewhere in the industry:** most food delivery and ride booking apps retry the "place order" call with an idempotency key made on the phone. So a bad mobile connection never creates two orders.

### Retry: Trade-offs (Pros & Cons)

| Pros | Cons |
|---|---|
| Hides short problems from users, often completely | Adds load to a service that may already have problems |
| Very cheap: a few lines of settings | Can multiply across layers (3 × 3 × 3 = 27) if each layer retries |
| Built into the Azure SDKs and the .NET resilience handler | Unsafe for calls that are not idempotent, unless you add idempotency keys |
| Works well with jitter, even with a lot of traffic | Adds delay: each retry and wait makes the fan wait longer |
| Easy to see in Application Insights | Hidden retries can hide a service that is slowly getting worse |

**Use it when:**

- the failure is probably short-term: 503, 429, 408, timeouts, dropped connections;
- the action is idempotent, or you send an idempotency key;
- you can retry at one layer, inside a total time budget.

**Avoid it when:**

- the error is permanent: invalid input, "not found", "card declined";
- the service is clearly down (let the circuit breaker handle that);
- the call changes something and the receiver has no idempotency support.

Cost: nothing to add, but every retry is one more call during an incident. Team skills: the hard part is agreeing which layer does the retry.

**Rule of thumb:** retry short-term faults a few times, with backoff and jitter, in one layer only. Never retry a money call without an idempotency key.

> **Boundary check:** the retry count limits the harm **per request**, not per second. When every request is failing, "2 retries" still means three times the traffic to the partner. For example, 100 captures a second become up to 300 calls a second. That is fine for a few seconds. For anything longer, the circuit breaker must take over.

> 🔗 **Deep dive:** [Retries done right](#services-resilience/h-retries-done-right) · [How an idempotency key works](#services-resilience/h-how-an-idempotency-key-works) · [Retry budgets: the multiplication nobody does](#messaging-failures/h-retry-budgets-the-multiplication-nobody-does)

## Timeout

A **timeout** is the longest you're willing to wait for an answer. Every call over the network needs one.

### Timeout: The Simple Concept

You book a taxi that says "5 minutes". After 20 minutes it is still not there. So you cancel and book another way. Your evening has a deadline, so your patience has a limit.

When you cancel a taxi, the driver turns round. When your code stops waiting, the other side usually does not know and carries on. To tell it, you must pass the cancel signal down. Even then, a remote partner may finish the job anyway.

A **timeout** is that limit for a call: "if there is no answer within 2 seconds, stop waiting". It sounds too simple to be a pattern. But it is the one that would have saved MelaPass on the Riverside T20 morning. A waiting call holds resources that other fans need.

| Waiting for a taxi | Software |
|---|---|
| "I will wait at most 10 minutes for this car" | **Attempt timeout**: the limit on one try |
| "I must be at the theatre by 19:30" | **Total timeout** or **deadline**: the limit on the whole job, retries included |
| Cancelling the booking so the driver knows | **Cancellation**: telling the other side to stop work |
| You still do not know if the driver set off | **Unknown outcome**: a timeout does not tell you whether the work happened |

There are two different timeouts and you need both:

- **Attempt timeout**: how long one try may take. MelaPass uses 2 seconds for a card capture (illustrative).
- **Total timeout**: how long the whole job may take, including retries and waits. MelaPass uses 6 seconds (illustrative).

> **In plain English:** every network call needs a stopwatch. The stopwatch must be shorter than the patience of the person waiting.

### Timeout: How It Works (The Flow)

A fan pays. Each step in the chain (a hop) has its own time budget. Each budget is a little smaller than the one above it:

1. The mobile app gives up after 10 seconds and shows a friendly message.
2. `apim-melapass-prod-uks` passes the call on, with a backend timeout of 9 seconds.
3. `mobile-bff` calls `booking-api` with an 8-second limit.
4. `booking-api` calls `payments-api` with a 7-second limit.
5. `payments-api` calls the partner with a 2-second **attempt** timeout inside a 6-second **total** timeout.
6. If the partner is slow, attempt 1 is cancelled at 2 seconds and retried. The whole capture gives up at 6 seconds.
7. `payments-api` returns "payment pending" to `booking-api` in time. So `booking-api` still has a second to answer the fan.

```text
 time budget shrinks as you go deeper (seconds)

 mobile app      [==========] 10
 API Management  [=========]   9
 mobile-bff      [========]    8
 booking-api     [=======]     7
 payments-api    [======]      6  total
   one attempt   [==]          2  per try
```

Each bar is shorter than the one above it. So the inner call always gives up first, and the outer caller still has time to give a sensible answer. If an outer timeout were shorter, it would give up while the inner work was still running, and that work would be wasted.

**What goes wrong:**

- **No timeout at all.** This is what MelaPass had. `HttpClient` waits 100 seconds by default, far longer than any fan waits. Calls piled up for minutes.
- **The unknown result.** The capture timed out after 2 seconds. Did the partner charge the card or not? You do not know. A timeout means "I stopped waiting", not "it did not happen". MelaPass marks the payment **pending**. A few seconds later it asks the partner for the status, using the same idempotency key. A reconciliation job cleans up anything left over.

> **Watch out!** Never treat a timeout on a money call as "failed, so release the seats". Treat it as "unknown, so check". If you release seats after a capture that really succeeded, a fan who paid has no ticket.

> **Boundary check:** a timeout stops **your** waiting, not the other side's work. In .NET, it frees your resources only if the code really listens to the `CancellationToken` (the cancel signal). Code that ignores the signal, or blocks with `.Result`, keeps holding its thread (worker) after the timeout has "fired". [Design Patterns · Pattern: Timeout](#dp-resilience/h-pattern-timeout) tells the longer story of a timeout that did not save a thread pool.

**Edge cases and exceptions:**

- **An outer limit shorter than an inner one.** Suppose someone sets `booking-api` to 12 seconds, behind the 9 of API Management. The gateway gives up first. `booking-api` keeps working on an answer nobody will receive. Always check the whole chain, not one hop.
- **Databases have time limits too.** SQL commands have their own timeout (30 seconds by default in SqlClient), far longer than a fan waits. Set it for each query so it fits inside the request's budget.
- **Normal slowness, not failure.** Suppose the partner's p99 (99 in 100 calls are faster than this) rises from 1.2 to 1.9 seconds after one of their releases. Then a 2-second timeout starts to fail healthy calls. Check timeouts against new p99 data every few months.

### Timeout: The Microsoft / Azure Stack

| Component | Azure service or library | Why this one | Alternative |
|---|---|---|---|
| Timeout for one try and for the total, in code | Standard resilience handler (`AttemptTimeout`, `TotalRequestTimeout`) | Two clear settings. It cancels the request properly | Polly `AddTimeout` in your own pipeline |
| Passing the deadline down | `CancellationToken` in ASP.NET Core minimal APIs | When the fan disconnects, work stops all the way down | Pass a deadline header between services |
| Gateway timeout | **Azure API Management** backend timeout (`forward-request` policy) | Stops one slow backend from holding gateway capacity | Front Door origin response timeout |
| Edge timeout | **Azure Front Door** (`afd-melapass`) origin response timeout | The outermost limit before the fan sees an error | None |
| Payment status check | `payments-api` plus a timer job | Sorts out captures with an "unknown result" | Durable Functions timer, see [Chapter 4](#arch-serverless) |
| Watching slow calls | **Application Insights** dependency duration | Shows p95 and p99 for each dependency | Azure Monitor metrics |

```mermaid
flowchart LR
  app["Mobile app<br/>10 s"]
  afd["Azure Front Door"]
  apim["Azure API Management<br/>9 s backend timeout"]
  subgraph cae["Azure Container Apps"]
    bff["mobile-bff<br/>8 s"]
    booking["booking-api<br/>7 s"]
    payments["payments-api<br/>6 s total, 2 s per try"]
  end
  partner["Card payment partner"]
  appi["Application Insights"]
  app --> afd --> apim --> bff --> booking --> payments --> partner
  payments -.-> appi
```

**Build it:** set both timeouts on the partner client, and pass the request's `CancellationToken` all the way down. This shows the shape only. Check the current docs for exact option names.

```csharp
// Program.cs in payments-api
using Polly.Timeout;

builder.Services.AddHttpClient<CardPartnerClient>(/* base address as before */)
    .AddStandardResilienceHandler(o =>
    {
        o.AttemptTimeout.Timeout = TimeSpan.FromSeconds(2);      // one try
        o.TotalRequestTimeout.Timeout = TimeSpan.FromSeconds(6); // all tries + waits
        // The breaker's sampling window must be at least twice the attempt timeout.
        o.CircuitBreaker.SamplingDuration = TimeSpan.FromSeconds(30);
    });

// The endpoint passes the fan's CancellationToken down. If the caller gives up,
// so does the partner call.
app.MapPost("/captures", async (Order order, CardPartnerClient partner,
                                 PaymentStore store, CancellationToken ct) =>
{
    try
    {
        var res = await partner.CaptureAsync(order, ct);
        return Results.Ok(await store.RecordAsync(order, res, ct));
    }
    catch (TimeoutRejectedException)
    {
        // Outcome unknown: do NOT release seats. Mark pending and check later.
        await store.MarkPendingAsync(order.Id, CancellationToken.None);
        return Results.Accepted($"/captures/{order.Id}");
    }
});
```

The `202 Accepted` reply tells `booking-api` "I do not know yet, ask me here". That is honest and safe.

### Timeout: Real-World Use Case

Suresh checked all the timeouts himself. He searched every service for `new HttpClient` and `AddHttpClient`. He listed each call with its timeout. Out of 31 outgoing HTTP calls, 26 used the 100-second default (illustrative).

"Who decided a fan will wait 100 seconds?" Mohan asked. "Nobody," said Amit. "That is the problem with default settings."

They set budgets from the fan inwards: 10, 9, 8, 7 and 6 seconds, with 2 seconds for each partner try. Reads such as the seat map got about 800 ms, because a saved seat map is a good fallback.

Neha asked, "Why 2 seconds for the partner? It normally takes 300 milliseconds."

"We looked at the p99 latency (delay) over a month of normal traffic," Arjun said. "That is the time that 99 in 100 calls stay under. It was about 1.2 seconds. Two seconds leaves room for a busy day. It also stops one stuck call from holding a place for long."

At the **Monsoon Beats** drop, the partner had a 40-second problem. Slow captures were stopped at 6 seconds, so `payments-api` never filled up. About 300 captures ended as "pending". The status check solved all but four within a minute. Reconciliation handled the rest (illustrative).

**Elsewhere in the industry:** online banks and airline booking sites set strict timeouts at each hop. For unknown results, they show "we are confirming your payment" pages and do not guess.

> **Mini-challenge:** a few fans complain about "payment is slow" messages. Mohan asks to double every timeout "so fewer fans see errors". The mobile app goes to 20 s, the partner try to 4 s and the total to 12 s. Little's Law says: calls in progress = calls arriving per second × seconds each one waits. What happens to `payments-api` during the next partner problem at 100 captures a second?

<details><summary>Answer</summary>

With a 6-second total, a stuck capture holds a place for at most 6 seconds:

- 100 × 6 = about 600 captures in progress across MelaPass.
- With 12 seconds it is about 1,200.

That is twice the memory, connections and bulkhead places, for the same partner that is not answering anyway. Fans do not see fewer errors. They see the same errors **later**, after looking at a spinner twice as long, and the bulkhead fills sooner.

A few fans who would have succeeded between second 6 and second 12 are saved, but everyone else waits longer. It is better to keep the timeouts and improve the "payment is slow" message.

</details>

### Timeout: Trade-offs (Pros & Cons)

| Pros | Cons |
|---|---|
| Stops one slow service from holding all your resources | A timeout that is too short fails calls that would have succeeded |
| Gives the fan a fast, honest answer | Creates "unknown result" cases that you must handle |
| Almost free to add | Budgets for all hops must be planned together, or they conflict |
| Makes retry and circuit breaker work properly | Needs real delay data (p99) to choose well |
| Smaller budgets at each step make failures predictable | Cancelled work may still finish on the other side |

**Use it when:**

- you make any network call at all: HTTP, database, cache, message system;
- a person is waiting, or you do not control the other service;
- you want retries and circuit breakers to behave in a predictable way.

**Avoid it when:**

- you want to set one very big timeout "to be safe": that is the same as no timeout;
- the work is a long batch job, such as nightly payments to organisers: use a background job instead;
- you cannot handle the unknown result yet: build the status check first.

Cost: none. Complexity: low in code, medium to plan across hops. Delay: the worst case is much lower. Operations: one p99 dashboard for each dependency. Team skills: everyone must pass `CancellationToken` down.

**Rule of thumb:** every call gets a timeout shorter than its caller's, based on real p99 data. A timeout on a money call means "unknown", never "failed".

> **Boundary check:** a timeout does not reduce the number of failures. It makes each failure cheap and quick. For example, a stuck capture now holds its place for 6 seconds, not for 100. If you set it below the normal p99 of a healthy service, you **create** failures. Then 1 in 100 good calls is cut off, and those count towards opening the breaker.

> 🔗 **Deep dive:** [Pattern: Timeout](#dp-resilience/h-pattern-timeout) · [Timeouts and deadlines](#services-resilience/h-timeouts-and-deadlines)

## Circuit breaker

A **circuit breaker** stops calling a service that keeps failing. After a pause, it checks again with a small test.

### Circuit breaker: The Simple Concept

Every home has a fuse box. A broken kettle starts to take too much power. The fuse switches off and cuts the circuit.

That is annoying, but it stops the wires from getting too hot and starting a fire. Later you switch it back on. If the kettle is still broken, it switches off again at once. If it has been fixed, the power stays on.

A **circuit breaker** in software works the same way. It sits in front of a call to another service and watches the results. When too many calls fail, it **trips** (switches off) and stops sending calls for a while.

Callers get an instant "no" instead of waiting for something that is clearly broken. After a pause, it lets a few test calls through. If they succeed, normal traffic starts again. If not, it trips again.

| Fuse box | Software |
|---|---|
| Power flowing normally | **Closed**: calls go through, and the breaker counts failures |
| Fuse tripped, no power | **Open**: calls fail at once without reaching the dependency |
| Flipping the switch to test | **Half-open**: a few trial calls are allowed through |
| "Too much current" | **Failure threshold**: for example 30 in 100 calls failing within 30 seconds |
| How long before you try the switch | **Break duration**: for example 15 seconds |

Failing on purpose protects both sides. Your service stops holding resources for calls that would fail anyway. The other service gets room to recover, instead of being hit by many retries.

A house has one fuse box, so everyone agrees whether the power is on. But MelaPass has one breaker **in each replica**. Four replicas can disagree for a few seconds: one has tripped, while the others are still sending calls. For example, one fan reads "busy" at once, and the next fan still waits for the partner.

> **In plain English:** when something is clearly broken, stop asking it for a while. Check back later with one small question.

### Circuit breaker: How It Works (The Flow)

Here is the breaker in front of the card payment partner during a bad minute:

1. **Closed.** Captures go through as normal. The breaker records each result for the last 30 seconds.
2. The partner slows down. Tries start to time out. In that 30-second window, 40 of the last 100 captures fail.
3. That is over the threshold (limit) of 30%. There were also at least 50 calls, so it is not just bad luck in a quiet minute. The breaker **opens**.
4. **Open.** For the next 15 seconds, every capture fails in microseconds with a "circuit open" error. `payments-api` quickly answers "payment busy, seats held".
5. After 15 seconds the breaker becomes **half-open** and lets one test capture through.
6. If the test succeeds, the breaker **closes** and normal traffic starts again.
7. If the test fails, the breaker opens again for another 15 seconds.

```mermaid
stateDiagram-v2
    [*] --> Closed
    Closed --> Closed: call succeeds or failures below threshold
    Closed --> Open: failure ratio over threshold in sampling window
    Open --> HalfOpen: break duration has passed
    HalfOpen --> Closed: trial call succeeds
    HalfOpen --> Open: trial call fails
    note right of Open
        Calls fail at once.
        The partner gets time to recover.
    end note
```

The breaker starts **closed**. It moves to **open** when failures pass the limit. It waits for the break time. Then it tries a single call in **half-open** to decide which way to go.

Here is the same process, seen from the calls:

```text
 payments-api       circuit breaker        card partner
      |                   |                     |
      |  capture          |  CLOSED             |
      | ----------------> | ------------------> |
      |                   | <-- timeouts ------ |
      |                   |  40 of 100 fail     |
      |                   |  -> OPEN for 15 s   |
      |  capture          |                     |
      | ----------------> |                     |
      | <-- fail fast --- |  (nothing sent)     |
      |                   |                     |
      |      ... 15 s later: HALF-OPEN ...      |
      |  capture          |                     |
      | ----------------> | --- one trial ----> |
      |                   | <------ 200 ok ---- |
      |                   |  -> CLOSED          |
```

While closed, calls reach the partner and failures are counted. After the limit is passed, the next capture fails at once without any call going out. After the break, one test call succeeds and closes the breaker.

**What goes wrong:**

- **One breaker for everything.** Suppose `payments-api` used one breaker for captures and for the partner's "list saved cards" endpoint (address). A failure in one would block the other. Use one breaker for each dependency, and sometimes one for each endpoint.
- **A breaker with no fallback.** An open breaker turns a slow failure into a fast failure. That is better, but the fan still needs a useful answer. Give every breaker a fallback: saved data, an action queued for later, or a clear message.

> **Boundary check:** a breaker can open only if it sees enough calls. With a minimum of 50 calls in 30 seconds, it does nothing on a quiet night. It also decides from **past** results. So the first few dozen fans of every bad period still wait the full timeout before it trips. It makes an outage less harmful. It never prevents it.

**Edge cases and exceptions:**

- **Counting the wrong failures.** A declined card (`402`) is a correct answer, not a sick partner. If the breaker counted declines, many fraud tries could trip it and block honest fans. By default, the standard handler counts only transient faults. Keep it that way.
- **The single test call.** In half-open, one unlucky slow test opens the breaker again for another 15 seconds, even if the partner has mostly recovered. That is the price of being careful. The other choice, letting everyone back at once, can knock a recovering partner down again.
- **A breaker shared by unrelated work.** Suppose one breaker guarded the whole partner, and only the saved-cards endpoint was failing. Then captures would be blocked too. Small breakers, one for each endpoint that can fail on its own, prevent this.

### Circuit breaker: The Microsoft / Azure Stack

| Component | Azure service or library | Why this one | Alternative |
|---|---|---|---|
| Breaker on outgoing HTTP calls | Standard resilience handler (`CircuitBreaker` options, Polly v8) | Built-in breaker based on the failure ratio, one for each named client | Dapr resiliency policy on service invocation |
| Breaker for message readers | Dapr resiliency on pub/sub (publish and subscribe), or pausing the Service Bus processor | Stops a worker from pushing many messages into the dead-letter queue (where failed messages go) | Your own code that stops the processor |
| Fallback answer for the fan | `web-bff` and `mobile-bff` on Azure Container Apps | The BFF knows what each screen can show instead | API Management policy that returns a saved answer |
| Seat hold during the pause | The `SeatHeld` event in the **Azure Cosmos DB** seat ledger `seat-events`, which ends after 10 minutes | The fan keeps the seats while the partner recovers | Redis key with a time limit |
| Breaker state alerts | **Application Insights** and **Azure Monitor** alerts | Alert Suresh when a breaker stays open for minutes | Log Analytics query alert |

```mermaid
flowchart LR
  fan["Fan on mobile"]
  apim["Azure API Management"]
  subgraph cae["Azure Container Apps"]
    bff["mobile-bff<br/>fallback message"]
    booking["booking-api"]
    payments["payments-api<br/>circuit breaker per dependency"]
  end
  sql["Azure Cosmos DB<br/>seat-events, SeatHeld"]
  partner["Card payment partner"]
  appi["Application Insights"]
  monitor["Azure Monitor<br/>breaker open alert"]
  fan --> apim --> bff --> booking --> payments
  booking --> sql
  payments --> partner
  payments -.-> appi
  appi -.-> monitor
```

The breaker is in `payments-api`, right in front of the partner. When it opens, `payments-api` answers at once. `booking-api` keeps the `SeatHeld` hold in the seat ledger. `mobile-bff` turns the answer into a friendly message.

**Build it:** adjust the breaker in the standard handler, and catch the "circuit open" error to return a fast, honest answer. Check the current docs for exact names and default values.

```csharp
// Program.cs in payments-api
using Polly.CircuitBreaker;

builder.Services.AddHttpClient<CardPartnerClient>(/* as before */)
    .AddStandardResilienceHandler(o =>
    {
        o.CircuitBreaker.FailureRatio = 0.3;            // trip at 30% failures...
        o.CircuitBreaker.MinimumThroughput = 50;        // ...over at least 50 calls
        o.CircuitBreaker.SamplingDuration = TimeSpan.FromSeconds(30);
        o.CircuitBreaker.BreakDuration = TimeSpan.FromSeconds(15); // then half-open
    });

app.MapPost("/captures", async (Order order, CardPartnerClient partner,
                                 HttpContext http, CancellationToken ct) =>
{
    try
    {
        var res = await partner.CaptureAsync(order, ct);
        return Results.Ok(res);
    }
    catch (BrokenCircuitException)
    {
        // Breaker is open: answer in microseconds instead of waiting.
        http.Response.Headers.RetryAfter = "15";
        return Results.Problem("Payment partner busy. Seats stay held.",
                               statusCode: StatusCodes.Status503ServiceUnavailable);
    }
});
```

`Retry-After: 15` tells the BFF and the app when to try again. So they do not keep hitting the endpoint.

### Circuit breaker: Real-World Use Case

Amit added the breaker in front of the partner first. Pooja changed the mobile app to handle the new "busy" answer.

Neha asked: "If the breaker opens, the fan cannot pay. Isn't that the same as being down?"

"For the fan, no," Arjun said. "Down means a 30-second spinner and lost seats. An open breaker means a message in half a second: your seats are held, try again shortly. One is a broken shop. The other is a shop with a queue."

They made three decisions:

1. **One breaker for each dependency.** Capture and saved-cards got separate named clients, so separate breakers.
2. **Hold, do not release.** On "busy", `booking-api` keeps the `SeatHeld` hold for 10 minutes. The app shows a countdown and a "Try again" button that follows `Retry-After`.
3. **Alert when it stays open long.** Open for 15 seconds is the breaker doing its job. Open for 5 minutes means the partner is down, so Suresh is called.

A few months later, at the year-two **Diwali on the Common** drop, about 41,000 fans arrived in the first minute. (This drop had the virtual waiting room in [Chapter 9](#arch-change-scale-patterns).) The partner had two bad periods.

The breaker opened four times for 15 to 45 seconds. `payments-api` answered "busy" in under 5 ms, and its replicas never filled up. About 92% of fans who saw "busy" paid within 3 minutes (illustrative).

**Elsewhere in the industry:** streaming services often put a breaker around the "recommendations" service. When it opens, they show a general top-ten list, so the home page always loads.

> **Mini-challenge:** it is 03:00 on a Tuesday. The partner is completely down for an hour. MelaPass has 2 replicas of `payments-api`. About 20 captures a minute arrive (late-night buyers of cricket tickets), so about 5 per replica in any 30-second window. The breaker trips at 30% failures **over at least 50 calls in 30 seconds**. Does it ever open? What do those fans see, and what would you change?

<details><summary>Answer</summary>

It never opens. Each replica sees about 5 calls per window, far below the minimum of 50. So the breaker never has enough proof. Every fan waits the full 6-second budget and gets "payment is slow".

This is not a disaster at this low volume, because timeouts still protect the replicas. But fans wait for no reason, and no breaker alert calls anyone. Two fixes:

- Alert on the **failure ratio** of captures (which is 100% here), not only on the breaker state.
- If you want the breaker to help at night too, lower the minimum number of calls. Accept that it may then trip on bad luck at quiet times.

</details>

### Circuit breaker: Trade-offs (Pros & Cons)

| Pros | Cons |
|---|---|
| Turns slow failures into fast ones, which frees resources | Fans get an error or fallback while it is open, even for calls that might have worked |
| Gives the struggling service room to recover | Limits must be adjusted using real traffic, or the breaker opens and closes too often |
| Stops retry storms where they start | Each replica keeps its own state: 4 replicas means 4 breakers that may disagree |
| Clear signal for alerts and dashboards | Needs a fallback design for every place it can open |
| Cheap: built into the .NET resilience handler and Dapr | Can hide a real outage if nobody gets an alert when it stays open for long |

**Use it when:**

- you call a remote service that can be slow or down for seconds or minutes;
- many callers share it, so work can pile up;
- you have timeouts and a sensible fallback, even if it is only a clear message.

**Avoid it when:**

- the call stays inside your own program (nothing remote to protect);
- there is no fallback at all, and failing fast is no better than failing slowly for the user;
- traffic is so low that percentage limits jump around for no real reason.

Cost: none in Azure. Complexity: medium, because of the fallbacks. Delay: much better during failures. Operations: one alert on "open too long". Team skills: developers and product people must agree what fans see.

**Rule of thumb:** put one breaker in front of each remote dependency, always behind a timeout. Decide the fallback before you need it.

> **Boundary check:** a breaker protects you from a service that is failing **for everyone**. It cannot tell the difference between "the partner is down" and "our network path to the partner is broken". It also does not help when the problem is inside your own service. For the finer points, see [Design Patterns · Pattern: Circuit Breaker](#dp-resilience/h-pattern-circuit-breaker). They include time windows across many replicas, how much one breaker should cover, and breakers that never close.

> 🔗 **Deep dive:** [Pattern: Circuit Breaker](#dp-resilience/h-pattern-circuit-breaker) · [Circuit breakers: the fuse box](#services-resilience/h-circuit-breakers-the-fuse-box) · [Circuit breakers for consumers: pause, don't burn](#messaging-failures/h-circuit-breakers-for-consumers-pause-don-t-burn)

## Bulkhead

A **bulkhead** gives each kind of work its own limited set of resources. If one kind of work goes wrong, it can't use up everything.

### Bulkhead: The Simple Concept

A large ship is divided into watertight rooms. The walls between them are called **bulkheads**. If the ship gets a hole, water fills one room. The doors are closed and the ship stays up. Without these walls, one hole fills the whole ship.

In software, a **bulkhead** gives each kind of work its own limited set (pool) of resources. So when one kind of work goes wrong, it cannot use up everything. The "resources" may be connections, threads (workers), request places, replicas or memory.

A food court works the same way. If the pizza oven breaks, the pizza queue grows, but you can still buy noodles.

Engineers build a ship's rooms once, and nobody needs to resize them. But software limits are numbers that someone chose. A wrong number fails both ways. Too big, and it protects nothing. Too small, and it turns away good work on a busy but normal day.

| Ship or food court | Software |
|---|---|
| Watertight compartment | A separate pool: its own connections, limit on calls at once, or replicas |
| Door between compartments | A hard limit, such as "at most 150 partner calls at once" |
| One flooded compartment | One dependency that is slow or broken |
| The rest of the ship stays dry | Seat holds, refunds and the event page keep working |
| Separate stall staff | Separate container apps or replica sets per workload |

> **In plain English:** give each kind of work its own box of resources. When one box overflows, the others stay dry.

### Bulkhead: How It Works (The Flow)

During the Riverside T20 drop, there were no separate areas. Every kind of request shared the same pools. So one slow partner filled everything. Here is the same day with bulkheads:

1. A fan's capture request reaches `payments-api`. It enters the **capture** compartment (area). This allows at most 150 partner calls at once per replica, with a waiting line of 50.
2. A refund request from the refund workflow (series of steps) uses the **refunds** compartment: at most 20 calls, with its own connection pool.
3. The partner slows. The capture compartment fills to 150 and its line fills to 50.
4. The 201st capture is **rejected at once** with "busy". It does not join the pile.
5. Refunds still have their own 20 places, so refunds keep moving.
6. In `booking-api`, seat holds go to the seat ledger in Cosmos DB through a different client and pool from the call to `payments-api`. So seat holds keep working too.
7. In `web-bff`, the event page calls `catalogue-api` through its own client and limit. So the event page stays fast.

```text
                 payments-api replica
 +----------------------------------------------------+
 |  capture compartment        refunds compartment    |
 |  +----------------------+   +------------------+   |
 |  | max 150 in flight    |   | max 20 in flight |   |
 |  | queue 50             |   | queue 0          |   |
 |  | own HTTP pool        |   | own HTTP pool    |   |
 |  +----------------------+   +------------------+   |
 |      |  FULL: reject 201st        |  still OK      |
 +------|----------------------------|----------------+
        v                            v
   +----------------------------------------+
   |          card payment partner          |
   +----------------------------------------+
```

One `payments-api` replica has two compartments. Each has its own limit and its own connection pool. When the partner slows, the capture compartment fills and rejects extra work at once. The refunds compartment continues as normal.

#### Where "150" came from

Limits should come from simple maths, not from guessing. Here is how the team chose the size of the capture compartment (illustrative numbers):

1. **What the partner allows.** MelaPass's agreement lets it have about 600 captures in progress at once.
2. **How many replicas.** `payments-api` runs at most 4 replicas. So each replica's share is 600 ÷ 4 = **150**.
3. **What 150 can carry on a good day.** Little's Law: calls in progress = calls arriving per second × seconds per call. At 300 ms a capture, 150 places carry 150 ÷ 0.3 = **500 captures a second** per replica. That is far more than even a big drop needs.
4. **What 150 does on a bad day.** At 6 seconds a capture (the total timeout), the same 150 places carry only 25 a second per replica. Everything above that is turned away at once with "busy, seats held".
5. **The queue of 50.** A capture that waits in the queue must still fit inside the fan's time budget. So the queue is short. A long queue is just a slower way to say no.

The same number does two jobs. On a good day, it is never reached. On a bad day, it keeps the replica, and the partner, from being overloaded.

Bulkheads also exist at bigger levels:

- a separate container app for each service;
- refund batches on `func-melapass-tickets-prod-uks` ([Chapter 4](#arch-serverless));
- one Service Bus subscription for each reader of messages ([Chapter 3](#arch-event-driven));
- later, a second region ([Chapter 9](#arch-change-scale-patterns)).

**What goes wrong:**

- **The compartment is too big.** A limit of 10,000 is not a bulkhead. It limits nothing in practice. Set each limit from what the other service can really handle.
- **Rejected work with no message.** Rejecting the 201st capture is right. But the fan must see the same "busy, seats held" answer as with an open breaker, not a raw error.

> **Boundary check:** a bulkhead keeps a problem inside one compartment. It does not solve the problem. The capture compartment still fails during a partner outage. What the bulkhead gives you is that seat holds, refunds and the event page **do not** fail.

**Edge cases and exceptions:**

- **Limits per replica multiply when you scale.** The limit of 150 is for each replica. Suppose someone raises the maximum from 4 replicas to 8. MelaPass can then send 1,200 captures at once to a partner that agreed to 600. Change the replica limit and the limit per replica together, just like with the ambassador later in this chapter.
- **One pool still shared underneath.** Two named clients get two connection pools. But both may call through the same overloaded gateway, or share one database connection pool. Then the compartments meet again further down. Follow the call all the way to the bottom.
- **The important thing in the small box.** Suppose gate scans and analytics (usage reports) share a compartment. A sudden rise in analytics can then block scans at the entry gates. Group work by how important it is, not by which code calls it.

### Bulkhead: The Microsoft / Azure Stack

"One slow partner, and we build six walls?" Mohan asks.

"Each wall saves somebody else," Arjun says. "One saves the refunds. Another one saves the scanners at the gate."

| Component | Azure service or library | Why this one | Alternative |
|---|---|---|---|
| Limit on calls at once, per dependency | Standard resilience handler rate limiter (by default it limits calls at once) | Built into the same pipeline as retry and breaker | Polly `AddConcurrencyLimiter` in your own pipeline |
| Separate connection pools | One named or typed `HttpClient` for each dependency | Each gets its own handler and pool | Separate `SocketsHttpHandler` with `MaxConnectionsPerServer` |
| Separate compute (machines that run code) | **Azure Container Apps**: one app per service, with minimum and maximum replicas | A crash or a sudden scale-up in one app does not affect the others | Dedicated workload profiles for heavy apps |
| Separate background work | **Azure Functions** Flex Consumption for refunds and payments to organisers | Uneven batch work never competes with checkout | A separate container app job |
| Separate readers | **Service Bus** subscriptions, one per subscriber | Each subscriber reads at its own speed | Separate queues |
| Limits at the front door | **Azure API Management** rate limits per client | Venue scanners cannot push fans out, and fans cannot push scanners out | Front Door rate limit rules |

```mermaid
flowchart TB
  apim["Azure API Management<br/>limits per client"]
  subgraph cae["Azure Container Apps environment"]
    web["web-bff<br/>one client per backend"]
    catalogue["catalogue-api"]
    booking["booking-api<br/>separate SQL and payments pools"]
    payments["payments-api<br/>capture 150, refunds 20"]
  end
  func["Azure Functions<br/>refund batches"]
  sql["Azure SQL Database"]
  sb["Service Bus<br/>one subscription per consumer"]
  partner["Card payment partner"]
  apim --> web
  web --> catalogue
  web --> booking
  booking --> sql
  booking --> payments
  payments --> partner
  func --> payments
  booking --> sb
```

Each box is a compartment at a different level:

- API Management limits each client.
- Each service has its own container app.
- Each app has separate pools inside it.
- Refunds run on Functions.
- Each message reader has its own Service Bus subscription.

**Build it:** create two named clients for the same partner, each with its own limit on calls at once and its own pool. Check the current docs for the exact rate limiter option names.

```csharp
// Program.cs in payments-api
string partnerUrl = builder.Configuration["CardPartner:BaseUrl"]!;

// Compartment 1: captures. Fans are waiting, so a short queue.
builder.Services.AddHttpClient("partner-capture", c => c.BaseAddress = new(partnerUrl))
    .AddStandardResilienceHandler(o =>
    {
        o.RateLimiter.DefaultRateLimiterOptions.PermitLimit = 150; // in flight
        o.RateLimiter.DefaultRateLimiterOptions.QueueLimit = 50;   // waiting line
    });

// Compartment 2: refunds. Small, separate, never starved by captures.
builder.Services.AddHttpClient("partner-refunds", c => c.BaseAddress = new(partnerUrl))
    .AddStandardResilienceHandler(o =>
    {
        o.RateLimiter.DefaultRateLimiterOptions.PermitLimit = 20;
        o.RateLimiter.DefaultRateLimiterOptions.QueueLimit = 0;    // reject, retry later
    });

// When a compartment is full, Polly throws RateLimiterRejectedException.
// Map it to the same "busy, seats held" answer as an open breaker.
```

Each named client has its own chain of handlers, so it also gets its own connection pool. If captures pile up, they cannot use the connections that refunds need.

### Bulkhead: Real-World Use Case

The worst part of the Riverside T20 morning was that fans who were only *looking* at seats saw spinners too. "Slow payments are the partner's fault," Mohan said. "A slow event page is our fault."

Arjun and Amit followed the chain. `web-bff` used one shared `HttpClient` for every backend. When calls to `booking-api` piled up, they used most of the connections. So calls to `catalogue-api` for the event page waited behind them. Inside `booking-api`, the same happened between seat holds and payment calls.

They added bulkheads at three levels:

1. **In code.** `web-bff` got one named client for each backend. `booking-api` separated its payments client from everything else. `payments-api` got the capture and refunds compartments.
2. **In compute.** `payments-api` got a maximum replica count that matched what the partner could take. So scaling out could not overload the partner.
3. **At the front.** API Management got separate rate limits for venue scanners and for fans. So venue gates on a match night could always scan tickets, even while another drop was selling.

Neha asked: "If we reject the 201st capture, aren't we turning fans away?"

"Yes, but quickly, with their seats held," Arjun said. "Without the limit, we turned *everyone* away slowly."

At the next big drop, the partner had problems again. Captures hit their limit for about 90 seconds, and around 1,100 fans saw "busy, seats held" (illustrative). Meanwhile, the event page stayed under 200 ms at the 95th percentile (95 in 100 loads were faster).

Refunds kept moving, and gate scanning was not affected at all.

**Elsewhere in the industry:** most online shops run checkout on different machines from product search. So a sudden rise in searches, caused by a popular post, cannot stop people paying.

> **Mini-challenge:** during the same problem, the refund workflow sends 30 refund calls at once. The refunds compartment allows 20 at once with a queue of **0**, so 10 are rejected immediately. Is that a bug? Would you raise the queue to 50 "so nothing is rejected"?

<details><summary>Answer</summary>

It is not a bug. Refunds run in the background through Durable Functions, which simply tries the rejected ones again a little later. No fan is looking at a spinner.

A queue of 50 would let refunds wait for places while holding memory and time. It would also hide the pressure instead of showing it. For background work, rejecting fast and retrying later is exactly right.

Captures have a queue of 50 only because a fan **is** waiting, and a short wait may be better than an instant "busy".

</details>

### Bulkhead: Trade-offs (Pros & Cons)

Sunita looks at the refunds compartment. "Ten free places! And next door, we send fans away?"

"Yes, that's the price," Arjun says. "If the two can share their places, they can also share their trouble."

| Pros | Cons |
|---|---|
| One sick service cannot break everything | Free space in one compartment cannot help another |
| Keeps cheap, important work (event page, gate scans) running | More things to size and adjust |
| Rejections are fast and predictable | Fans can be rejected while there is free capacity elsewhere |
| Works at every level: code, app, function, region | Separate machines cost more than shared ones |
| Makes you plan capacity clearly | Needs good measurements to choose limits |

**Use it when:**

- one service calls several others, and some are much less reliable than others;
- some work matters more than other work (checkout compared with analytics, gate scans compared with browsing);
- another service has a known capacity, such as a partner's rate limit.

**Avoid it when:**

- you are very small: one service, one dependency, little traffic;
- you would divide capacity so much that no compartment can handle a normal busy moment.

Cost: bulkheads in code are free. Separate compute means you pay for unused capacity in each compartment. Complexity: medium. Delay: everything outside the sick compartment is protected. Operations and team skills: each limit needs a dashboard, an owner and someone who thinks about capacity.

**Rule of thumb:** give every remote dependency its own client and limit. Give every critical kind of work its own compute. Then a problem stays in one compartment.

> **Boundary check:** bulkheads give up some efficiency to get more safety. If each compartment is sized for its own worst day, the total is bigger than one shared pool would need. That extra capacity is the price of keeping things separate.

> 🔗 **Deep dive:** [Pattern: Bulkhead](#dp-resilience/h-pattern-bulkhead) · [Bulkheads, fallbacks and load shedding](#services-resilience/h-bulkheads-fallbacks-and-load-shedding)

## Sidecar

A **sidecar** is a helper program that runs next to your app. It does the connection work, so your code can focus on business work.

### Sidecar: The Simple Concept

Picture a motorcycle with a **sidecar** (a small seat on wheels) fixed to its side. It goes everywhere the motorcycle goes. It carries the map and the tools, so the rider can think only about riding.

The **sidecar pattern** puts a helper program right next to your app, deployed together with it. On Azure Container Apps, that means a second container in the same **replica** (one running copy of your app).

The helper does a job that is not part of your business rules: retries, talking to a message system, getting secrets, sending logs, or handling certificates. Your app talks to it over `localhost` (the same machine), which is fast and needs no network setup.

"Retries and secrets?" Neha asks. "I have a library for that."

"A library lives inside your program and speaks its language," Arjun says. "A sidecar is a second program. It works next to any app, in any language."

| Motorcycle and sidecar | Software |
|---|---|
| The rider | Your app container, for example `notify-worker` |
| The sidecar | A helper container in the same replica, for example the Dapr sidecar |
| Bolted together, go everywhere together | Same replica: start, stop and scale together |
| Passing a note across | A call to `localhost`, without going over the network |
| Same sidecar fits many bikes | The same helper works next to apps in any language |

**Dapr** (the Distributed Application Runtime) is a free, open-source sidecar. It gives your app a simple local API for common jobs between services. Container Apps runs it for you: turn it on for an app and it appears next to your container. The parts that matter here (Dapr calls them **building blocks**) are:

- **Service invocation**: call another app by name. The sidecar handles retries, timeouts and mutual TLS (both sides prove who they are, and the traffic is encrypted).
- **Pub/sub** (publish and subscribe): send and receive messages through one API, while the sidecar talks to Service Bus.
- **Secrets**: read secrets through one API, while the sidecar talks to Key Vault.
- **Resiliency policies**: retries, timeouts and circuit breakers written as settings, not code.

You do not have to use Dapr to use this pattern. A **plain sidecar container** is just your own extra container in the same app. Examples are a program that sends logs, or the ambassador in the next section.

Container Apps allows several containers per app. It also has **init containers**, which run once before the app starts. Check the current docs for the limits.

> **In plain English:** a sidecar is a helper that lives next to your app and does the connection work, so your code only does the business work.

A real sidecar has its own wheel. But a software sidecar shares the replica's CPU and memory with your app. So a greedy helper slows your app down. For example, the helper is busy with its logs, and the ticket emails go out late. And if the helper stops, your app cannot reach anything that it used the helper for.

### Sidecar: How It Works (The Flow)

Here is how `notify-worker` sends a "your tickets are ready" email after it moved to Dapr:

1. `booking-api` publishes (sends) `OrderPlaced` to the `orders` topic (a named channel) on `sb-melapass-prod-uks`, as in [Chapter 3](#arch-event-driven).
2. The Dapr sidecar next to `notify-worker` owns the subscription. It receives the message from Service Bus.
3. The sidecar calls `notify-worker` on `localhost` with a plain HTTP POST that carries the event.
4. `notify-worker` asks its own sidecar for the email company's API key, using the **secrets** building block. The sidecar gets it from `kv-melapass-prod-uks` using the app's managed identity (an Azure login for the app, with no password).
5. `notify-worker` sends the email and answers "success". The sidecar marks the message as complete on Service Bus.
6. If the email company fails, `notify-worker` answers "retry". The sidecar applies the **resiliency policy**: wait longer, retry, and trip a breaker if the company keeps failing. So messages wait safely in Service Bus and do not quickly end up in the dead-letter queue.

```text
          one replica of notify-worker
 +------------------------------------------------+
 |  +--------------+  localhost  +--------------+ |
 |  | notify-worker| <---------> |  Dapr        | |
 |  | your code    |  (3) (4)    |  sidecar     | |
 |  +--------------+             +--------------+ |
 +------------------------------------|-----|-----+
                                  (2) |     | (4)
                                      v     v
                      +-------------------+ +------------+
                      | Service Bus       | | Key Vault  |
                      | topic orders      | | secrets    |
                      +-------------------+ +------------+
```

The app and the Dapr sidecar share one replica and talk over `localhost`. The sidecar, not the app, talks to Service Bus (step 2) and Key Vault (step 4). Your code never sees a Service Bus connection, a Key Vault client or a retry loop.

**What goes wrong:**

- **The app starts before the sidecar is ready.** The first publish fails because nothing is listening on the Dapr port yet. At start-up, wait for the sidecar's health endpoint, or let the Dapr client wait for it.
- **Double retries.** Suppose `notify-worker` uses Polly retries *and* Dapr retries on the same call. Then one failure becomes many tries. Choose one owner for each call. MelaPass rule: Dapr does the retries for Dapr calls. Polly does the retries for direct HTTP calls, such as to the card partner.

> **Boundary check:** a sidecar moves connection work out of your code. It does not make your code correct. If `notify-worker` sends the same email twice when a message is delivered again, the sidecar will happily send it twice. Making your handlers safe to repeat (idempotent) is still your job.

**Edge cases and exceptions:**

- **Stopping in the wrong order.** A replica is removed during scale-in (reducing copies). The app may still be working on a message while the sidecar is already stopping. Then the "complete" never reaches Service Bus, and the message is delivered again later. That is safe only if the handler is idempotent.
- **The sidecar's own budget.** The sidecar's CPU and memory come out of the replica's share. A replica sized only for the app may become slow after you turn the sidecar on. Check the sizes again.
- **Updates you did not plan.** On Container Apps, the platform manages the Dapr version. A new version can change default settings. Read the release notes and watch the sidecar's measurements after each platform update.

### Sidecar: The Microsoft / Azure Stack

| Component | Azure service | Why this one | Alternative |
|---|---|---|---|
| Running the app and sidecar | **Azure Container Apps** with Dapr turned on | Dapr is built in: there is no control system to install or update | AKS with the Dapr extension |
| Message system behind Dapr | **Service Bus** `sb-melapass-prod-uks` through a Dapr component (a settings file) | Same message system as before. The app no longer needs its library | Event Hubs or Redis through a different component |
| Secret store behind Dapr | **Key Vault** `kv-melapass-prod-uks` through a Dapr component | Managed identity, with no secrets in code or settings | Container Apps secrets with Key Vault references |
| Resiliency policy | Dapr resiliency (on Container Apps, Dapr component resiliency policies) | Retries, timeouts and breakers as settings | Polly in each app |
| Plain sidecar containers | Extra containers in the same container app | Any helper you build, such as the ambassador | Init containers for one-time setup |
| Monitoring data | **Application Insights** through OpenTelemetry | Traces (records of each request) from sidecar and app in one place | Log Analytics |

> **Why Container Apps for the sidecars, and not AKS?** MelaPass wants Dapr beside `payments-api`, nothing more exotic. Container Apps has it built in, so Suresh has no extra control system to update. AKS gives full access to the Kubernetes API, and every upgrade comes with it. **I'd change when** the team needs its own operators or a program on every node. Container Apps doesn't allow those. [Duel in detail](#why-container-apps/h-container-apps-or-aks)

```mermaid
flowchart LR
  subgraph cae["Azure Container Apps environment cae-melapass-prod-uks"]
    subgraph notify["notify-worker replica"]
      app["notify-worker container"]
      dapr["Dapr sidecar"]
    end
    subgraph tickets["tickets-worker replica"]
      app2["tickets-worker container"]
      dapr2["Dapr sidecar"]
    end
  end
  sb["Service Bus<br/>topic orders"]
  kv["Key Vault"]
  appi["Application Insights"]
  app <--> dapr
  app2 <--> dapr2
  dapr --> sb
  dapr2 --> sb
  dapr --> kv
  dapr2 --> kv
  dapr -.-> appi
```

Each worker replica has its own Dapr sidecar. The sidecars own the Service Bus subscriptions and read secrets from Key Vault. The app code only talks to `localhost`.

**Build it:** declare a pub/sub component on the environment, then turn Dapr on for one app. This shows the shape only. Check the current `az containerapp` docs.

```bash
# 1. A Dapr pub/sub component on the environment, using managed identity.
cat > pubsub.yaml <<'EOF'
componentType: pubsub.azure.servicebus.topics
version: v1
metadata:
  - name: namespaceName
    value: sb-melapass-prod-uks.servicebus.windows.net
  - name: azureClientId           # the worker's user-assigned identity
    value: <client-id-of-the-identity>
scopes:                           # only these apps may load it
  - notify-worker
  - tickets-worker
EOF

az containerapp env dapr-component set \
  --name cae-melapass-prod-uks --resource-group rg-melapass-prod-uks \
  --dapr-component-name pubsub --yaml pubsub.yaml

# 2. Turn on the Dapr sidecar for notify-worker.
az containerapp dapr enable \
  --name notify-worker --resource-group rg-melapass-prod-uks \
  --dapr-app-id notify-worker --dapr-app-port 8080
```

You add a resiliency policy the same way, as settings on the component or the app. On Container Apps, check the current docs for "Dapr component resiliency" and "service discovery resiliency". Parts of these have been in preview (not yet fully released).

### Sidecar: Real-World Use Case

The Riverside T20 drop had a second, quieter problem. The email company returned "429 Too Many Requests". `notify-worker` gave up after three tries. About 6,000 "your tickets" messages went to the dead-letter queue (illustrative). Suresh spent Sunday sending them again.

Arjun suggested Dapr for the two workers (background programs), `notify-worker` and `tickets-worker`.

"Why not just fix the retry loop?" Neha asked.

"We could," Arjun said. "But next quarter Pooja wants a small Node.js worker for push notifications. Each worker would need its own Service Bus code, retry loop, breaker and Key Vault client. With a sidecar, they all share the same tested setup."

Amit moved `notify-worker` first. About 200 lines of Service Bus code became one subscription endpoint. The email key came from the secrets building block. A resiliency policy added backoff and a circuit breaker.

At the next drop, the email company limited the speed again. The breaker opened, the sidecar paused for 30 seconds at a time, and messages waited in Service Bus instead of going to the dead-letter queue. Every email arrived, the last ones about 8 minutes late (illustrative).

Suresh added one thing: an alert on the sidecar's resiliency measurements. "Dapr retries are silent. If it is retrying all day, I want to know."

Over the next months, every app got a Dapr sidecar, mostly for pub/sub and secrets. On `payments-api`, however, the partner call kept its carefully adjusted Polly pipeline. The sidecar got no retry policy for it. Retries in both places would have doubled them: one owner for each call.

> **Mini-challenge:** months later, a developer moves the call from `booking-api` to `payments-api` over to Dapr service invocation. "To be safe", the developer adds a Dapr resiliency policy of 3 attempts. Inside `payments-api`, the partner call still has Polly's 3 attempts (1 try plus 2 retries). The partner times out on every try. How many partner calls can one fan's "Pay" now cause, and which retry should be removed?

<details><summary>Answer</summary>

Each of Dapr's 3 attempts reaches `payments-api`, which makes up to 3 partner tries. That is up to 3 × 3 = **9** partner calls, three times the agreed maximum. It also breaks the time budget: three 6-second captures do not fit inside the 7 seconds of `booking-api`.

Remove the Dapr retry on that call (you may keep a Dapr timeout). The retry belongs in `payments-api`. It is the one layer that knows the capture is safe to repeat, and it owns the idempotency key.

</details>

**Elsewhere in the industry:** many teams that use several programming languages use a sidecar, a service mesh proxy (a network helper beside each service) or Dapr. So every service gets the same mutual TLS, retries and monitoring, and each team does not have to write them.

### Sidecar: Trade-offs (Pros & Cons)

| Pros | Cons |
|---|---|
| The connection code is written once and used by every app | One more program in each replica: more memory and CPU |
| Works with any language | One more step, even if it is only `localhost` |
| Change Service Bus to another message system by changing settings | You lose special features that Dapr does not offer |
| Retries and breakers as settings, the same in every app | Silent retries, unless you watch the sidecar's measurements |
| No library or secret handling in app code | The team must learn how Dapr works and debug two programs |

**Use it when:**

- several services, maybe in different languages, need the same connection work;
- you run on Azure Container Apps, where Dapr is built in and managed for you;
- you want a helper (log sender, proxy) that starts and stops with the app.

**Avoid it when:**

- you have one or two services in one language: a shared library is simpler;
- you need advanced message features, such as Service Bus sessions set up your own way;
- every millisecond matters on a very busy path.

Cost: each sidecar uses some of the replica's CPU and memory. Complexity: medium. Delay: a small local step. Operations: Container Apps manages Dapr versions, and you own the components and policies. Team skills: Dapr ideas, and someone who can fix it at 3 a.m.

**Rule of thumb:** use a sidecar when the same connection work repeats across services. Choose one owner for retries on every call.

> **Boundary check:** a sidecar is worth it when the **same** connection work repeats across several services or languages. For one service in one language, a well-tested library does the same job with one program less. Then the sidecar's main benefit, "write it once for everyone", helps nobody.

> 🔗 **Deep dive:** [Pattern: Sidecar](#dp-sidecar-ambassador/h-pattern-sidecar) · [Dapr on Azure Container Apps](#messaging-dapr-keda/h-6-dapr-on-azure-container-apps) · [Resiliency as configuration, and the metric that makes it visible](#messaging-dapr-keda/h-4-resiliency-as-configuration-and-the-metric-that-makes-it-visible)

## Ambassador

An **ambassador** is a special sidecar. It handles all your app's calls to one outside system.

### Ambassador: The Simple Concept

A country sends an **ambassador** (official representative) to another country. The leaders at home do not need to learn the local language, customs and paperwork. They talk to the ambassador in their own language. The ambassador handles the translation, the rules and the polite repeat requests, and keeps a record of every meeting.

The **ambassador pattern** is a special kind of sidecar. It is a helper next to your app that handles all its **outgoing** calls to one particular remote system. Your app talks to the ambassador on `localhost` in a simple, modern way.

The ambassador adds what that remote system needs. This includes login details, retries, a limit on calls at once and logging. Sometimes it also changes JSON to an older data format.

| An ambassador abroad | Software |
|---|---|
| The home government | Your app, for example `tickets-worker` |
| The ambassador | A go-between (proxy) container for outgoing calls, in the same replica |
| The foreign government | The remote system, here the old venue box-office system |
| Speaking the local language | Translating, adding auth headers, using the old protocol |
| "Please, may we ask again tomorrow?" | Retries with backoff, only for safe calls |
| Not overwhelming the host | A limit on calls at once that matches what the old system can take |
| The embassy's records | Structured logs and traces of every call |

A sidecar can do anything for the app. An ambassador does one thing: it speaks for the app **to one outside system**.

> **In plain English:** an ambassador is a polite, well-trained go-between that does all the talking to one difficult system for you.

A country has one ambassador in each foreign capital. But MelaPass has one ambassador **in each replica**. So four replicas means four ambassadors that do not talk to each other. Any limit they must follow together has to be divided between them by you.

### Ambassador: How It Works (The Flow)

A few older partner venues still run their own **box-office system** (ticket counter system). It is an old server, many years old, that sells tickets at the venue counter. MelaPass must tell it about every seat sold online, or the counter could sell the same seat again.

The box office has a slow XML API (an older data format) and a fixed API key. It can handle only about 12 sessions (open connections) at once (illustrative). Nobody at MelaPass can change it.

Here is what happens when `tickets-worker` sends a sold seat:

1. `tickets-worker` handles an `OrderPlaced` message (from its `tickets` subscription) for a venue that uses the old box office.
2. It sends a simple JSON `POST http://localhost:5080/seats/sold` to the **ambassador** container in the same replica.
3. The ambassador checks its limit: at most 3 sessions per replica. With a maximum of 4 replicas, that is never more than 12 sessions in total.
4. It reads the API key, which Container Apps loads from `kv-melapass-prod-uks` as a secret, and adds it to the call.
5. It changes the JSON into the XML that the box office expects, and sends it.
6. If the box office answers "busy" or times out, the ambassador retries with backoff. This is safe because "mark seat sold" is idempotent on the box office side (it uses the MelaPass seat id as the key).
7. It records the call, the tries and the time taken in `appi-melapass-prod-uks`. Then it returns a clean JSON answer to `tickets-worker`.

```text
        one replica of tickets-worker
 +----------------------------------------------+
 | +---------------+ (2) JSON  +--------------+ |
 | | tickets-worker| --------> | ambassador   | |
 | | your code     | <-------- | max 3 calls  | |
 | +---------------+  localhost| retry  auth  | |
 |                             | log    XML   | |
 |                             +--------------+ |
 +----------------------------------|-----------+
                                    | (5) XML + key
                                    v
                     +-----------------------------+
                     |  old venue box-office       |
                     |  max 12 sessions in total   |
                     +-----------------------------+
```

`tickets-worker` sends simple JSON to `localhost` (step 2). The ambassador, in the same replica, applies the session limit, adds the key, changes the data to XML and calls the box office (step 5). All the difficult parts of the old system are in one place.

**What goes wrong:**

- **The session limit is forgotten when scaling.** Suppose someone raises `tickets-worker` to 10 replicas. Ten ambassadors with 3 sessions each make 30 sessions, and the box office stops working. You must change the maximum replica count and the limit per ambassador together.
- **Retrying a call that is not idempotent.** "Mark seat sold" is safe to repeat. A call like "print a paper ticket" might not be. The ambassador must retry only the calls known to be safe.

> **Boundary check:** an ambassador protects the old system only from callers that go **through** it. The venue's own counter screens may also use some of those 12 sessions. Then MelaPass's real share is smaller. For example, if the counter needs 4, only 8 are left. Only the venue can tell you the real number. An ambassador also cannot make a slow system fast. It can only make sure MelaPass waits politely and never adds to the pile.

**Edge cases and exceptions:**

- **Retries on top of repeat delivery.** The ambassador retries twice. If it still fails, Service Bus delivers `OrderPlaced` again to `tickets-worker`, which calls the ambassador again. One sale can become many box-office calls. Keep the ambassador's retries few, and let repeat delivery be the slow, outer retry.
- **The ambassador is down, but the app is not.** If the proxy container crashes, `tickets-worker` still runs but cannot reach the box office. Make the worker treat "ambassador cannot be reached" as a short-term fault. Then messages wait in Service Bus and do not go to the dead-letter queue.
- **Translation bugs hide in the middle.** The XML code may damage a seat id. The box office then accepts it as a different seat. Record what was sent, not only that something was sent. Suresh's later search by seat id shows why.

### Ambassador: The Microsoft / Azure Stack

| Component | Azure service | Why this one | Alternative |
|---|---|---|---|
| The calling app | `tickets-worker` on **Azure Container Apps** | It already exists and reads `OrderPlaced` from the `tickets` subscription | `booking-api` for live seat checks |
| The ambassador | A second container in the same container app | It runs and scales with the caller, and is reached on `localhost` | A small separate container app shared by several callers |
| The proxy software | A small ASP.NET Core app using YARP and the standard resilience handler, or Envoy | The team knows .NET. YARP is Microsoft's reverse proxy (go-between) library | Dapr service invocation to an HTTP endpoint |
| The API key | **Key Vault** `kv-melapass-prod-uks`, used as a Container Apps secret | Managed identity, and you can change the key without deploying again | Dapr secrets building block |
| Logs and traces | **Application Insights** `appi-melapass-prod-uks` | One trace from the event to the box-office call | Log Analytics |

```mermaid
flowchart LR
  sb["Service Bus<br/>topic orders"]
  subgraph cae["Azure Container Apps environment"]
    subgraph tw["tickets-worker replica"]
      worker["tickets-worker container"]
      amb["boxoffice-ambassador container"]
    end
  end
  kv["Key Vault<br/>box-office API key"]
  appi["Application Insights"]
  box["Old venue box-office system<br/>XML API, 12 sessions"]
  sb --> worker
  worker --> amb
  kv --> amb
  amb --> box
  amb -.-> appi
```

The ambassador is a second container next to `tickets-worker`. It gets the key from Key Vault through a Container Apps secret, calls the old box office, and sends its logs and traces to Application Insights.

**Build it:** one container app, two containers, one Key Vault secret. This is Bicep (Azure's language for describing resources). It shows the shape only. Check the current API version.

```bicep
resource ticketsWorker 'Microsoft.App/containerApps@2024-03-01' = {
  name: 'tickets-worker'
  location: location
  identity: { type: 'UserAssigned', userAssignedIdentities: { '${workerId.id}': {} } }
  properties: {
    environmentId: cae.id
    configuration: {
      secrets: [ {               // pulled from Key Vault: no secret in code
        name: 'boxoffice-key'
        keyVaultUrl: 'https://kv-melapass-prod-uks.vault.azure.net/secrets/boxoffice-key'
        identity: workerId.id
      } ]
    }
    template: {
      containers: [
        {
          name: 'tickets-worker'           // the app
          image: workerImage
          env: [ { name: 'BoxOffice__BaseUrl', value: 'http://localhost:5080' } ]
        }
        {
          name: 'boxoffice-ambassador'     // the proxy, same replica
          image: ambassadorImage
          env: [ { name: 'BOXOFFICE_KEY', secretRef: 'boxoffice-key' }, { name: 'MAX_SESSIONS', value: '3' } ]
        }
      ]
      scale: { minReplicas: 1, maxReplicas: 4 }   // 4 x 3 = 12 sessions at most
    }
  }
}
```

The comment on the last line is the most important one in the file.

"I only want to change one number," Suresh says. "More replicas for a busy night."

"Then you must change two," Amit says. "4 replicas with 3 sessions each make 12. The box office can't take more."

### Ambassador: Real-World Use Case

Before month 18, the box-office code lived inside `tickets-worker`. It had an XML builder, a hand-written retry loop, the API key in an app setting, and almost no logging. When a venue reported a seat sold twice, nobody could tell what MelaPass had sent, or when.

"Can we ask the venues to upgrade?" Neha asked. "They have been asked for four years," Arjun said. "We plan for the world we have."

Amit built `boxoffice-ambassador` as a small ASP.NET Core app with YARP and the standard resilience handler. It has:

- a 3-session limit;
- a 5-second timeout for one try;
- two retries, only for the idempotent "seat sold" call;
- the key from Key Vault;
- one structured log line per call, with the order and seat ids.

`tickets-worker` lost about 400 lines of XML and retry code.

Two months later, one venue moved its box office behind a new firewall (network guard) that needed a client certificate. Amit changed only the ambassador. `tickets-worker` did not change at all.

Later, `booking-api` needed live seat checks from the same box office. It got its own copy of the ambassador image, and Suresh divided the 12 sessions again between the two apps.

Then a venue phoned again about a seat sold twice. Suresh searched Application Insights by seat id. Within a minute he showed that MelaPass had sent the sale 40 minutes before the counter sold the same seat. The venue fixed its counter process (illustrative).

> **Mini-challenge:** when `booking-api` got its own copy of the ambassador image, Suresh had to divide the 12 sessions again. But `booking-api` scales up to 20 replicas during a drop ([Chapter 2](#arch-microservices)). Can an ambassador in each replica work for it? If not, how would you deploy that copy of the image?

<details><summary>Answer</summary>

Not in each replica. Even 1 session each gives 20 sessions at full scale, and you cannot divide one session into parts. Instead, deploy the image as its own small container app with a **fixed** number of replicas.

For example, 2 replicas × 3 sessions = 6. Every `booking-api` replica calls it. That is the "separate container app shared by several callers" choice in the table above.

Then reduce `tickets-worker` to 6 as well (for example 3 replicas × 2 sessions). Write "total 12" next to every one of those settings. If the box office is slow, the check from `booking-api` should time out quickly. It should then use MelaPass's own seat ledger, and not leave a fan looking at a spinner.

</details>

**Elsewhere in the industry:** banks and airlines often put an ambassador-style proxy in front of very old main systems. Modern apps call clean JSON APIs, while the proxy speaks the old protocol and protects the old system's limits.

### Ambassador: Trade-offs (Pros & Cons)

| Pros | Cons |
|---|---|
| All the difficult parts of one remote system are in one place | One more container to build, version and run |
| Login, retries, limits and logging without changing app code | One more step adds a little delay |
| Protects a weak system with a strict limit on calls at once | The session limit must be kept in line with scaling |
| Change or upgrade the remote system by changing only the ambassador | Can slowly grow into a small integration platform if you are not careful |
| Works for callers in any language | Ambassadors in different replicas cannot share data, such as one global limit |

**Use it when:**

- you call an old or difficult system that you cannot change;
- several needs (login, retries, limits, logging, translation) apply to one remote system;
- you must protect a weak system from your scale-outs.

**Avoid it when:**

- the remote system has a good modern SDK, and a resilience handler is enough;
- the extra step matters on a very busy path;
- you need one shared limit across many callers. Then use a shared proxy or API Management in front of the system, not an ambassador in each replica.

"Shall we also send an ambassador to the card partner?" Neha asks.

"No, our Polly pipeline is enough there," Arjun says. "You open an embassy where nobody speaks your language."

Cost: a small container per replica. Complexity: low to medium. Delay: a local step. Operations: one place to watch and fix calls to the old system. Team skills: basic knowledge of reverse proxies.

**Rule of thumb:** when one outside system needs special handling, give it an ambassador. Tie the ambassador's limit to your replica count.

> **Boundary check:** an ambassador is right for **one** difficult system and a few callers. Once three or four apps each have a copy and keep dividing the same 12 sessions again, this design causes trouble. Then move to one shared proxy (its own small container app, or API Management) that holds the single limit for everyone.

> 🔗 **Deep dive:** [Pattern: Ambassador](#dp-sidecar-ambassador/h-pattern-ambassador) · [The session budget: an ambassador's most important number](#dp-sidecar-ambassador/h-the-session-budget-an-ambassador-s-most-important-number) · [How these patterns combine](#dp-sidecar-ambassador/h-how-these-patterns-combine)

## Putting the six together at MelaPass

Here is where each pattern ended up after month 18. Read the last column first: each pattern protects something else.

| Pattern | Where it lives | Key setting (illustrative) | What it protects |
|---|---|---|---|
| Timeout | Every outgoing call, with smaller budgets from the app to the partner | 2 s per capture try, 6 s total | Request places and connections |
| Retry | `payments-api` only, for the partner. Azure SDK defaults elsewhere | 2 retries, exponential from 200 ms, jitter on, idempotency key | Fans from short problems |
| Circuit breaker | `payments-api`, one for each partner endpoint | Trip at 30% of at least 50 calls in 30 s, break 15 s | The partner and MelaPass from each other |
| Bulkhead | Named clients, separate apps, Functions for refunds, API Management limits | Capture 150 + queue 50, refunds 20 per replica | Seat holds, event page and gate scans |
| Sidecar | Dapr on `notify-worker` and `tickets-worker` | Resiliency policy on Service Bus pub/sub | Ticket emails from ending in the dead-letter queue |
| Ambassador | `boxoffice-ambassador` next to `tickets-worker` | 3 sessions per replica, max 4 replicas | The old venue box-office system |

#### The Riverside T20 morning, replayed with all six

At the review, Arjun's favourite exercise was this: run the bad morning again, minute by minute, with the new settings (illustrative):

| Time | What the partner does | What MelaPass does now | What fans see |
|---|---|---|---|
| 10:00 | Healthy | Nothing special. No layer needs to act | Fast checkout |
| 10:02 | Slows to 20 to 30 s | Each capture try is stopped at 2 s. Up to two retries, then "pending" or "busy" at 6 s | A few seconds' wait, then "seats held, try again shortly" |
| 10:02:30 | Still slow | The breaker on each replica sees 30% failures over 50 calls and opens | "Busy" in under a second, seats held |
| 10:03 | Still slow | Bulkheads keep captures in their own area. Seat holds, the event page and refunds use their own pools | Browsing and seat holds stay fast |
| 10:03 onwards | Still slow | Half-open tests every 15 s fail. Liveness stays green because it checks only the program. No restarts | A countdown on the held seats and a "Try again" button |
| 10:25 | Recovers | A half-open test succeeds, and the breakers close one replica at a time | Payments work again. Most held fans pay within minutes |
| 10:25 onwards | Healthy | No pile of stuck calls to clear | Normal checkout immediately |

The partner had exactly the same bad morning. The difference is that MelaPass no longer had a bad morning too. There were no 23 minutes of frozen checkout, and no extra ten minutes to clear the pile.

> **War story:** at the review after the year-two Diwali on the Common drop, Suresh showed two graphs side by side: the Riverside T20 morning and Diwali. On both days the partner was slow. On the first, every service went red. On the second, only one line moved: the breaker on the partner, opening and closing. "That is what resilience looks like on a dashboard," Arjun said. "Boring."

> **Try this yourself:** call a fake "partner" endpoint that sleeps 0 to 5 seconds at random and returns 503 one time in five. Add `AddStandardResilienceHandler()`. Change one setting at a time and watch what happens.

## Common mistakes

Begin with number 1. At MelaPass, 26 of 31 outgoing calls had it.

1. **No timeout, or the 100-second default.** One slow service holds all your resources. **Fix:** set a timeout for one try and a total timeout on every client, shorter than the caller's.
2. **Retrying at every layer.** Three layers with three tries each turn one click into 27 calls. **Fix:** retry in one layer only, closest to the failing service, and remove the others.
3. **Retrying permanent errors, or money calls without a key.** "Card declined" is retried, or a capture is repeated and the fan pays twice. **Fix:** retry only short-term faults, and always send an idempotency key on calls that change something.
4. **Treating a timeout as a failure.** Seats are released after a capture that really succeeded. **Fix:** a timeout means "unknown". Mark it pending, check the status, and reconcile.
5. **A circuit breaker with no fallback.** The breaker opens and fans see a raw error. **Fix:** design the fallback first: a saved page, a queued action, or a clear "seats held, try again" message.
6. **Checking other services in the liveness probe.** The partner slows down and the platform restarts every replica. **Fix:** liveness checks only the program. The health of other services goes on dashboards and into circuit breakers.
7. **One shared pool for everything.** One slow service uses every connection, and the event page stops. **Fix:** one named client and limit for each service, and separate compute for critical work.
8. **Scaling out an ambassador without its limit.** Ten replicas times three sessions is too much for a system that takes twelve. **Fix:** change the maximum replica count and the limit per replica together, and write the total next to both.

## Key takeaways

- A slow dependency is often more dangerous than a dead one, because it quietly holds your resources.
- **Timeout** first: every network call needs a limit shorter than its caller's patience.
- **Retry** only short-term faults, with exponential backoff and jitter, in one layer. Never retry a money call without an idempotency key.
- A **circuit breaker** moves between closed, open and half-open. It turns slow failures into fast ones and gives the other service room to recover.
- **Bulkheads** give each dependency and kind of work its own pool, so one problem stays in one compartment.
- Put them in layers like an onion. Timeout for one try is innermost. Retry and breaker go around it, then a total timeout, and a limit on calls at once at the outside.
- **Liveness** probes check only the program. The health of other services belongs in dashboards and breakers, not in probes that restart things.
- Decide **graceful degradation** for each feature early: what does the fan see when this part is sick?
- **Sidecars** such as Dapr on Azure Container Apps move retries, pub/sub and secrets out of app code. Choose one owner for retries on each call.
- An **ambassador** wraps one difficult outside system with login, retries, limits and logging. Its limit must be tied to your replica count.

## Check yourself

1. The card payment partner returns HTTP 402 "card declined". Should `payments-api` retry? Why?

<details><summary>Answer</summary>

No. A declined card is a **permanent** fault: it will fail the same way every time. Retrying wastes time, adds load and may look like suspicious activity. Retry only short-term faults such as 503, 429, 408, timeouts and dropped connections.

</details>

2. A capture call times out after 2 seconds. Can `booking-api` release the seats?

<details><summary>Answer</summary>

No. A timeout means "I stopped waiting", not "it did not happen". The partner may have charged the card. Mark the payment **pending**. Check its status using the same idempotency key, and keep the seats held until you know. A reconciliation job catches anything left over.

</details>

3. Name the three states of a circuit breaker and what happens to calls in each.

<details><summary>Answer</summary>

**Closed:** calls go through and failures are counted. **Open:** calls fail at once without reaching the dependency. **Half-open:** after the break time, a few test calls go through. Success closes the breaker, and failure opens it again.

</details>

4. `web-bff`, `booking-api` and `payments-api` each retry 3 times. In the worst case, how many calls reach the partner for one fan click, and what is the fix?

<details><summary>Answer</summary>

Each layer makes up to 3 tries, so 3 × 3 × 3 = **27** calls. The fix is to retry in one layer only, usually the one closest to the partner (`payments-api`). Also keep a total time budget, so retries cannot continue for ever.

</details>

5. `tickets-worker` has an ambassador capped at 4 sessions per replica, and its maximum replica count is 5. The old box office takes 12 sessions. What is wrong, and how do you fix it?

<details><summary>Answer</summary>

At full scale there can be 5 × 4 = **20** sessions, more than the box office can take. Either lower the limit to 2 per replica (5 × 2 = 10), or lower the maximum replicas to 3 (3 × 4 = 12).

Change the two numbers together, and write the total next to both.

</details>

## Where to go deeper

These links are optional. They give exact limits, tests and more examples.

- [Circuit breaker, bulkhead, timeout and retry](#dp-resilience): the strict Design Patterns version of four of these patterns. It also covers fallback and [hedging](#dp-resilience/h-pattern-hedging) (sending a second try before the first one ends), with exact limits for each pattern.
- [Proving it: metrics, Azure Load Testing and Chaos Studio](#dp-resilience/h-proving-it-metrics-azure-load-testing-and-chaos-studio): how to show that your resilience settings really work before a real drop.
- [Sidecar, ambassador and consolidation](#dp-sidecar-ambassador): both helper patterns in detail, including when to join containers together again.
- [Idempotency, retries and sagas](#services-resilience): idempotency tables, endpoint filters and the full checkout saga (a chain of steps with undo actions) for another story's payments.
- [Poison messages, DLQs and sagas](#messaging-failures): the same patterns for message readers, where "retry" means delivering again.
- [Dapr, KEDA and cloud-native consumers](#messaging-dapr-keda): Dapr components, resiliency policies and scaling on Container Apps and AKS.
- [Composite and dependency SLOs](#sre-slos/h-composite-and-dependency-slos): how a partner's reliability limits yours, in numbers. An SLO is a target for how reliable a service should be.
- [Azure Chaos Studio: how it works](#sre-postmortems-chaos/h-azure-chaos-studio-how-it-works): adding delay and faults on purpose to test all of this.
- [Azure Container Apps](#azs-compute/h-azure-container-apps): live-system settings for the platform that every MelaPass service runs on.
- In this track: the seat hold and payment become a proper saga with undo steps in [Chapter 8](#arch-data-workflow-patterns). The virtual waiting room that smooths ticket drops is in [Chapter 9](#arch-change-scale-patterns). Every pattern is compared side by side in [the decision matrix](#arch-decision-matrix).

## Next steps

- [Chapter 8 · Saga, outbox, cache-aside and claim check](#arch-data-workflow-patterns)
- [Chapter 6 · API gateway and backend-for-frontend](#arch-gateway-bff)

## Sources

- Retry pattern, Azure Architecture Center: https://learn.microsoft.com/azure/architecture/patterns/retry
- Circuit Breaker pattern, Azure Architecture Center: https://learn.microsoft.com/azure/architecture/patterns/circuit-breaker
- Bulkhead pattern, Azure Architecture Center: https://learn.microsoft.com/azure/architecture/patterns/bulkhead
- Sidecar pattern, Azure Architecture Center: https://learn.microsoft.com/azure/architecture/patterns/sidecar
- Ambassador pattern, Azure Architecture Center: https://learn.microsoft.com/azure/architecture/patterns/ambassador
- Health Endpoint Monitoring pattern, Azure Architecture Center: https://learn.microsoft.com/azure/architecture/patterns/health-endpoint-monitoring
- Recommendations for handling transient faults, Azure Well-Architected Framework: https://learn.microsoft.com/azure/well-architected/reliability/handle-transient-faults
- Build resilient HTTP apps (Microsoft.Extensions.Http.Resilience), .NET docs: https://learn.microsoft.com/dotnet/core/resilience/http-resilience
- Introduction to resilient app development, .NET docs: https://learn.microsoft.com/dotnet/core/resilience/
- Polly documentation: https://www.pollydocs.org/
- Health probes in Azure Container Apps: https://learn.microsoft.com/azure/container-apps/health-probes
- Containers in Azure Container Apps (sidecar and init containers): https://learn.microsoft.com/azure/container-apps/containers
- Manage secrets in Azure Container Apps (Key Vault references): https://learn.microsoft.com/azure/container-apps/manage-secrets
- Dapr integration with Azure Container Apps: https://learn.microsoft.com/azure/container-apps/dapr-overview
- Dapr component resiliency in Azure Container Apps: https://learn.microsoft.com/azure/container-apps/dapr-component-resiliency
- Service discovery resiliency in Azure Container Apps: https://learn.microsoft.com/azure/container-apps/service-discovery-resiliency
- Dapr resiliency overview: https://docs.dapr.io/operations/resiliency/resiliency-overview/
- YARP documentation: https://learn.microsoft.com/aspnet/core/fundamentals/servers/yarp/yarp-overview
