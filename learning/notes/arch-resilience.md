---
title: Chapter 7 · Cloud resilience patterns
track: Architecture Patterns on Azure
date: 2026-12-06
summary: When the card payment partner slows down during the Riverside T20 final drop and checkout stalls, MelaPass learns retry, timeout, circuit breaker, bulkhead, sidecar and ambassador, how they stack, and how to build them on Azure Container Apps with .NET 10, Polly v8 and Dapr.
---

## In short

Every service you call will be slow or broken some day. Resilience patterns are small, boring habits that stop one bad dependency from freezing your whole system: give up on time (**timeout**), try again carefully (**retry**), stop calling something that is clearly broken (**circuit breaker**) and keep failures in their own compartment (**bulkhead**). Two more patterns, **sidecar** and **ambassador**, move that plumbing out of your code into a helper that runs next to it. In this chapter MelaPass adds all six after a bad morning in month 18, using `Microsoft.Extensions.Http.Resilience` on .NET 10, Dapr on Azure Container Apps, and a small proxy in front of an old venue system.

**You will learn:**

- why one slow partner can stall a whole checkout, even when your own code is fine;
- how timeout, retry and circuit breaker fit inside each other, and why the order matters;
- the difference between liveness and readiness health checks, and what "graceful degradation" looks like for a fan;
- how to retry safely with exponential backoff, jitter and idempotency keys;
- how a circuit breaker moves between closed, open and half-open;
- how bulkheads keep refunds, seat holds and the event page alive while payments struggle;
- what Dapr sidecars on Azure Container Apps give you for free, and what they cost;
- how an ambassador lets a fragile old system join a modern platform without touching its code.

## The MelaPass moment

Month 18. MelaPass now runs as services on Azure Container Apps in `cae-melapass-prod-uks`: `catalogue-api`, `booking-api`, `payments-api`, `tickets-worker`, `notify-worker`, and the two BFFs behind `apim-melapass-prod-uks` from [Chapter 6](#arch-gateway-bff). Milind has sold the biggest drop of the year: tickets for the **Riverside T20** final, on sale at 10:00 on a Saturday.

At 10:00 the fans arrive. About 25,000 people reach checkout in the first five minutes (illustrative). For the first ninety seconds everything is green.

At 10:02 the card payment partner starts to struggle. It is having its own busy morning. Calls that normally answer in about 300 milliseconds now take 20 to 30 seconds. Some never answer at all.

Here is what happened inside MelaPass, step by step:

1. `payments-api` calls the partner with a plain `HttpClient`. Its default timeout is 100 seconds, so every slow call simply waits.
2. Each waiting call holds a connection, some memory and a slot in the server's request queue. New checkouts keep arriving, so waiting calls pile up.
3. `booking-api` calls `payments-api` and also waits. Its own slots fill up with checkouts that are stuck on payments.
4. `booking-api` also does seat holds and "my bookings". Those requests now queue behind the stuck checkouts, so even fans who are *not* paying see spinners.
5. Fans press "Pay" again. Every click is a fresh request, which makes the pile bigger.
6. Container Apps scales out on HTTP concurrency, so more replicas start. They fill up with stuck calls too. Scaling out added more waiting rooms, not more payment capacity.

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

Rajendra was on call and watched the dashboards in `appi-melapass-prod-uks` turn red from the payments box outward. The partner recovered at 10:25. MelaPass took another ten minutes to drain. In total, checkout was stuck for about 23 minutes and roughly 4,000 baskets were abandoned (illustrative).

At the review on Monday, Ujwala asked the obvious question: "The partner was slow. Why did *our* whole site stop?"

Ganesh did not hide. "We wrote `payments-api` assuming the partner always answers quickly. That was fine at 200 checkouts an hour. It is not fine at 5,000 a minute."

Sudhir drew a kitchen on the whiteboard: one cook waiting at the back door for a delivery that is not coming, and every other cook waiting with him. "Our code was not *wrong*," he said. "It was too trusting. We will teach it to stop waiting, retry politely, give up fast when something is clearly broken, and keep each problem in its own room."

Pournima asked the question everyone was thinking: "Why not just add a bigger server?"

"Because the bottleneck is not our server," Sudhir said. "It is the partner. A bigger kitchen with more cooks waiting at the same back door is still a kitchen where nobody cooks."

> **In plain English:** a slow dependency is often worse than a dead one. A dead one fails fast. A slow one quietly eats every resource you have while it makes you wait.

## How the patterns stack together

You almost never use just one pattern. You wrap them around each call, like layers of an onion.

Think of sending a parcel with a courier:

- **Timeout**: "If this delivery attempt takes longer than 2 minutes, give up on it."
- **Retry**: "If an attempt fails for a temporary reason, try again, a bit later each time."
- **Circuit breaker**: "If most deliveries to that address have failed lately, stop sending anything there for a while."
- **Bulkhead**: "Only five couriers may be out on that route at once, so the other routes still have couriers."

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

Read it from the inside out. One call to the partner gets its own **timeout**, so a single attempt can never hang. The **retry** wraps that, so a timed-out or briefly failing attempt can be tried again. The **circuit breaker** sits outside the retry: when it is open, nothing goes out at all, not even a first try. The **bulkhead** is the outer wall: it caps how many of these calls can be in flight at once, so payments can never take every connection in the building.

Two more pieces complete the picture: an **overall time budget** (MelaPass allows 6 seconds for a card capture, retries included, illustrative) and a **fallback**, the friendly answer the fan sees when every layer says no. That is graceful degradation, covered next.

> **Watch out!** The .NET standard resilience handler nests them, from outside in, as: rate limiter (the bulkhead), **total** timeout, retry, circuit breaker, **attempt** timeout. So its breaker sits just *inside* the retry and counts every attempt. The effect for the fan is the same: when the breaker opens, the retry stops and the call fails fast. What matters is an attempt timeout innermost and a total budget outside. Check the current docs.

> 🔗 **Deep dive:** [The order inside one pipeline: Polly's rule](#dp-resilience/h-the-order-inside-one-pipeline-polly-s-rule) · [Double retries: the multiplication audit](#dp-resilience/h-double-retries-the-multiplication-audit) · [Polly v8 resilience with Microsoft.Extensions.Http.Resilience](#services-resilience/h-step-5-polly-v8-resilience-with-microsoft-extensions-http-resilience)

## Health endpoints and graceful degradation

Two small ideas sit under every pattern in this chapter.

### Health endpoints: three different questions

A **health endpoint** is a URL your app exposes so the platform can ask "are you OK?". Azure Container Apps calls them **health probes** and supports three kinds. Each asks a different question, and each has a different consequence:

| Probe | The question | What happens if it fails | What it should check |
|---|---|---|---|
| **Startup** | "Have you finished starting?" | The other probes wait. | Config loaded, app warmed up. |
| **Liveness** | "Are you stuck?" | The platform **restarts** the container. | Only the process itself: can it answer at all? |
| **Readiness** | "Can you take traffic right now?" | The platform **stops sending** requests to this replica until it recovers. | Things this replica needs that it can fix by waiting, such as its own warm cache. |

The trap is easy to fall into. Rajendra had added a check of the card payment partner to the **liveness** probe of `payments-api`, "to be thorough". When the partner slowed down, every replica failed liveness and Container Apps restarted them all, mid-drop.

> **Aha!** A liveness probe should never check something *outside* your container. If the partner is down, restarting your app does not fix the partner. It only adds a restart storm on top.

The rule MelaPass adopted:

- **Liveness**: "is the process responding?" Nothing else.
- **Readiness**: "can this replica do useful work?" Never check a dependency that all replicas share, or they all go "not ready" together.
- **Dependency health** (is the partner slow?): dashboards, alerts and circuit breakers, never probes.

### Graceful degradation: decide what "half working" looks like

**Graceful degradation** means that when part of the system is sick, the rest keeps going with reduced features, instead of everything failing together. Think of a restaurant whose card machine breaks: it does not close; it puts up a sign saying "cash only for the next hour".

You must decide the fallback for each feature in advance. Milind and Sudhir wrote this table together:

| Feature | When its dependency is sick | The fan sees |
|---|---|---|
| Event page | Cosmos DB read model slow | The cached copy from `redis-melapass-prod-uks`, up to a minute old |
| Seat hold | Seat ledger (`seat-events` in Cosmos DB) slow | "Busy, trying again" with automatic retry in the app |
| Card payment | Partner slow or breaker open | "Your seats are held for 10 minutes. Payment is slow, try again in a moment." |
| Loyalty points | Loyalty subscriber lagging | Points appear later; checkout does not wait for them |
| Ticket email | Email provider throttling | Ticket is in the app now; the email follows when the queue drains |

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

The BFF chooses between a full response and a degraded one. If the dependency answers in time, the fan gets live data. If the dependency is slow or its breaker is open, the BFF returns cached data with a clear message, instead of a spinner or an error page.

> **In plain English:** a degraded page that loads in half a second is better than a perfect page that never loads.

> 🔗 **Deep dive:** [Pattern: Health Endpoint Monitoring](#dp-ops-security/h-pattern-health-endpoint-monitoring) · [Why a liveness probe that checks the database kills the whole cluster](#k8s-pod-lifecycle/h-why-a-liveness-probe-that-checks-the-database-kills-the-whole-cluster) · [Health checks, liveness vs readiness](#services-observability/h-step-9-health-checks-liveness-vs-readiness)

## Retry

### Retry: The Simple Concept

You ring a friend and the line is busy. You do not give up forever, and you do not hit redial a hundred times a second. You wait a little, try again, and if it is still busy you wait a bit longer. If the phone company tells you "this number does not exist", you stop at once, because trying again will not help.

That is the **retry** pattern. When a call fails for a reason that is probably **temporary**, wait a moment and try again. When it fails for a reason that is **permanent**, stop and report the failure.

A **transient fault** is a temporary failure that often fixes itself in seconds: a dropped connection, a server that is briefly overloaded, a "try again later" reply. A **permanent fault** will fail the same way every time: a bad request, a declined card, a missing record.

| Phone call | Software |
|---|---|
| Line is busy | Transient fault: HTTP 503, 429, 408, a timeout, a reset connection |
| "Number does not exist" | Permanent fault: HTTP 400, 401, 404, "card declined" |
| Wait a bit, then redial | Retry after a **delay** |
| Wait longer each time | **Exponential backoff**: 0.2 s, then 0.4 s, then 0.8 s |
| Everyone in the office does not redial at the same second | **Jitter**: a small random extra wait |
| Give up after three tries | **Maximum attempts** |

Two words need a plain explanation.

**Jitter** is a little randomness added to each wait. Without it, 5,000 calls that failed at the same moment all retry at the same moment, in waves that knock the recovering service over again. With jitter, they spread out.

**Idempotent** means "doing it twice has the same effect as doing it once", like pressing a lift button five times and still getting one lift. Reading a seat map is idempotent. Charging a card is **not**: if you retry a charge after a timeout, the first attempt may have worked, and the fan pays twice. The fix is an **idempotency key**, a unique label such as `capture-ORD-58213` sent with the request. The partner remembers keys it has seen and returns the first result for a repeat. Every retry carries the **same** key.

> **In plain English:** only retry what is temporary, wait longer each time with a bit of randomness, and never retry a money call without an idempotency key.

### Retry: How It Works (The Flow)

Here is a card capture from `payments-api` with retry in place:

1. `booking-api` asks `payments-api` to capture £84 for order `ORD-58213`.
2. `payments-api` builds the request once and adds the header `Idempotency-Key: capture-ORD-58213`.
3. **Attempt 1** goes to the partner. It fails with HTTP 503 ("busy").
4. The retry strategy checks: is 503 transient? Yes. It waits about 200 ms plus a random bit of jitter.
5. **Attempt 2** goes out with the same key. It times out.
6. Timeout is transient too. The strategy waits about 400 ms plus jitter.
7. **Attempt 3** goes out with the same key. The partner answers 200 OK, "captured".
8. If attempt 2 had in fact succeeded on the partner's side before timing out, the partner sees the key again on attempt 3 and returns the original result. The fan is charged once.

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

Three attempts: "busy", no reply in time, then success. The waits grow each time, and the key `K` stays the same, which is what makes the retry safe.

**What goes wrong without care:**

- **Retrying a permanent fault.** The partner says "card declined" (HTTP 402). Retrying it three times just wastes time and may look like fraud to the card scheme. The fix: retry only on a known transient list.
- **Retry storms.** `web-bff` retries 3 times, `booking-api` retries 3 times, `payments-api` retries 3 times. One fan click becomes 3 × 3 × 3 = **27** calls to a partner that is already struggling. The fix: retry at **one** layer per hop, usually the one closest to the failing dependency, and keep a total time budget.

### Retry: The Microsoft / Azure Stack

| Component | Azure service or library | Why this one | Alternative |
|---|---|---|---|
| Retry logic for HTTP calls | `Microsoft.Extensions.Http.Resilience` (the standard resilience handler on Polly v8) | One line adds retry, timeouts and breaker to an `HttpClient`, with sensible defaults | Hand-written Polly pipeline with `AddResilienceHandler` |
| The service that retries | `payments-api` on **Azure Container Apps** | Closest to the failing dependency, so it is the one layer that retries | Dapr service invocation retries, covered in Sidecar below |
| Idempotency key store | **Azure SQL Database** (`sqldb-booking`) table of keys and results | MelaPass already has it; a unique index makes duplicates impossible | Cosmos DB with the key as the id |
| Azure SDK calls (Service Bus, Cosmos DB, Key Vault) | Built-in retry options in each Azure SDK client | The SDKs already retry transient faults; configure them, do not wrap them again | None needed |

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

Only `payments-api` retries the partner call. The callers above it do not, so there is exactly one place where retries can multiply, and it is the place that knows whether the operation is safe to repeat.

**Build it:** register the partner client with the standard resilience handler, tune the retry, and send the same idempotency key on every attempt. The option names below match recent versions; check the current docs.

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

> **Watch out!** The standard handler retries every HTTP method by default, POST included. That is only safe here because the partner honours idempotency keys. For a POST to a service that does not, turn retries off for unsafe methods with `o.Retry.DisableForUnsafeHttpMethods()` (check the current docs) or make the receiving side idempotent first.

### Retry: Real-World Use Case

After the review, Ganesh and Pournima rebuilt the capture call.

"Can we just set retries to ten?" Pournima asked.

"Ten retries means ten times the load on a partner that is already drowning," Sudhir said. "Retries are for *blips*. For outages we have the circuit breaker."

They chose two retries with exponential backoff starting at 200 ms and jitter on, applied **only** in `payments-api`. They removed the retries that `web-bff` and `booking-api` had on the checkout path, so a fan click could now cause at most three partner calls, not twenty-seven.

Ganesh also added an `IdempotencyKeys` table in `sqldb-booking` with a unique index, checked before every partner call.

The test came in a quieter week: the **Holi Colour Run** drop, when the partner had a two-minute blip of 503 replies. Before the change, that blip would have meant a couple of hundred failed checkouts. After it, about 9 in 10 of the affected captures succeeded on the first or second retry, and the fans never knew (illustrative). The reconciliation job found **zero** double charges.

Rupali found that the mobile app re-sent "Pay" after 5 seconds. She changed it to show "still working..." and to reuse the same order id on any repeat tap.

**Elsewhere in the industry:** most food-delivery and ride-hailing apps retry the "place order" call with an idempotency key generated on the phone, so a flaky mobile connection never creates two orders.

### Retry: Trade-offs (Pros & Cons)

| Pros | Cons |
|---|---|
| Hides short blips from users, often completely | Adds load to a dependency that may already be struggling |
| Very cheap: a few lines of configuration | Can multiply across layers (3 × 3 × 3 = 27) if each layer retries |
| Built into the Azure SDKs and the .NET resilience handler | Unsafe for non-idempotent calls unless you add idempotency keys |
| Works well with jitter even at high volume | Adds latency: each retry and wait makes the fan wait longer |
| Easy to see in Application Insights | Silent retries can hide a slowly worsening dependency |

**Use it when:**

- the failure is likely transient: 503, 429, 408, timeouts, dropped connections;
- the operation is idempotent, or you send an idempotency key;
- you can retry at one layer, inside a total time budget.

**Avoid it when:**

- the error is permanent: validation errors, "not found", "card declined";
- the dependency is clearly down (let the circuit breaker handle that);
- the call has side effects and the receiver has no idempotency support.

Cost: nothing to add, but every retry is another call during an incident. Team skills: the hard part is agreeing which layer owns the retry.

**Rule of thumb:** retry transient faults a few times, with backoff and jitter, at one layer only, and never retry money without an idempotency key.

> 🔗 **Deep dive:** [Retries done right](#services-resilience/h-retries-done-right) · [How an idempotency key works](#services-resilience/h-how-an-idempotency-key-works) · [Retry budgets: the multiplication nobody does](#messaging-failures/h-retry-budgets-the-multiplication-nobody-does)

## Timeout

### Timeout: The Simple Concept

You book a taxi that says "5 minutes". After 20 minutes it is still not there, so you cancel and book another way. Your evening has a deadline, so your patience has a limit.

A **timeout** is that limit for a call: "if this does not answer within 2 seconds, stop waiting". It sounds too simple to be a pattern, but it is the one that would have saved MelaPass on the Riverside T20 morning, because a waiting call holds resources that other fans need.

| Waiting for a taxi | Software |
|---|---|
| "I will wait at most 10 minutes for this car" | **Attempt timeout**: the limit on one try |
| "I must be at the theatre by 19:30" | **Total timeout** or **deadline**: the limit on the whole job, retries included |
| Cancelling the booking so the driver knows | **Cancellation**: telling the other side to stop work |
| You still do not know if the driver set off | **Unknown outcome**: a timeout does not tell you whether the work happened |

There are two different timeouts and you need both:

- **Attempt timeout**: how long one try may take. MelaPass uses 2 seconds for a card capture (illustrative).
- **Total timeout**: how long the whole thing may take, including retries and waits. MelaPass uses 6 seconds (illustrative).

> **In plain English:** every network call needs a stopwatch, and the stopwatch must be shorter than the patience of the person waiting.

### Timeout: How It Works (The Flow)

A fan pays. Each hop has its own time budget, and each budget is a little smaller than the one above it:

1. The mobile app gives up after 10 seconds and shows a friendly message.
2. `apim-melapass-prod-uks` forwards the call with a backend timeout of 9 seconds.
3. `mobile-bff` calls `booking-api` with an 8-second limit.
4. `booking-api` calls `payments-api` with a 7-second limit.
5. `payments-api` calls the partner with a 2-second **attempt** timeout inside a 6-second **total** timeout.
6. If the partner is slow, attempt 1 is cancelled at 2 seconds, retried, and the whole capture gives up at 6 seconds.
7. `payments-api` returns "payment pending" to `booking-api` in time, so `booking-api` still has a second to answer the fan.

```text
 time budget shrinks as you go deeper (seconds)

 mobile app      [==========] 10
 API Management  [=========]   9
 mobile-bff      [========]    8
 booking-api     [=======]     7
 payments-api    [======]      6  total
   one attempt   [==]          2  per try
```

Each bar is shorter than the one above it, so the inner call always gives up first and the outer caller still has time to answer sensibly. If an outer timeout were shorter, it would give up while inner work was still running, wasting it.

**What goes wrong:**

- **No timeout at all.** This is what MelaPass had. `HttpClient` has a default of 100 seconds, far longer than any fan waits. Calls piled up for minutes.
- **The unknown outcome.** The capture timed out after 2 seconds. Did the partner charge the card or not? You do not know. A timeout means "I stopped waiting", not "it did not happen". MelaPass handles this by marking the payment **pending**, checking its status with the partner a few seconds later using the same idempotency key, and letting a reconciliation job tidy up anything left over.

> **Watch out!** Never treat a timeout on a money call as "failed, so release the seats". Treat it as "unknown, so check". Releasing seats after a capture that in fact succeeded means a fan who paid has no ticket.

### Timeout: The Microsoft / Azure Stack

| Component | Azure service or library | Why this one | Alternative |
|---|---|---|---|
| Per-attempt and total timeout in code | Standard resilience handler (`AttemptTimeout`, `TotalRequestTimeout`) | Two clear settings; cancels the request properly | Polly `AddTimeout` in a custom pipeline |
| Passing the deadline down | `CancellationToken` in ASP.NET Core minimal APIs | When the fan disconnects, work stops all the way down | Pass a deadline header between services |
| Gateway timeout | **Azure API Management** backend timeout (`forward-request` policy) | Stops one slow backend holding gateway capacity | Front Door origin response timeout |
| Edge timeout | **Azure Front Door** (`afd-melapass`) origin response timeout | The outermost limit before the fan sees an error | None |
| Payment status check | `payments-api` plus a timer job | Resolves "unknown outcome" captures | Durable Functions timer, see [Chapter 4](#arch-serverless) |
| Watching slow calls | **Application Insights** dependency duration | Shows p95 and p99 per dependency | Azure Monitor metrics |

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

**Build it:** set both timeouts on the partner client, and pass the request's `CancellationToken` all the way down. Shape only; check the current docs for exact option names.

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

The `202 Accepted` tells `booking-api` "I do not know yet, ask me here", which is honest and safe.

### Timeout: Real-World Use Case

Rajendra did the timeout audit himself. He searched every service for `new HttpClient` and `AddHttpClient` and listed each call with its timeout. Out of 31 outgoing HTTP calls, 26 used the 100-second default (illustrative).

"Who decided a fan will wait 100 seconds?" Milind asked. "Nobody," said Ganesh. "That is the problem with defaults."

They set budgets from the fan inwards: 10, 9, 8, 7 and 6 seconds, with 2 seconds per partner attempt. Reads such as the seat map got about 800 ms, because a cached seat map is a fine fallback.

Pournima asked, "Why 2 seconds for the partner? It normally takes 300 milliseconds."

"We looked at the p99 latency, the time that 99 in 100 calls beat, over a month of normal traffic," Sudhir said. "It was about 1.2 seconds. Two seconds gives headroom for a busy day without letting one stuck call hold a slot for long."

At the **Monsoon Beats** drop the partner had a 40-second wobble. Slow captures were cut off at 6 seconds, so `payments-api` never filled up. About 300 captures ended as "pending"; the status check resolved all but four within a minute, and reconciliation handled the rest (illustrative).

**Elsewhere in the industry:** online banks and airline booking sites set strict per-hop timeouts and show "we are confirming your payment" pages for unknown outcomes, rather than guessing.

### Timeout: Trade-offs (Pros & Cons)

| Pros | Cons |
|---|---|
| Stops one slow dependency from holding all your resources | A timeout too short fails calls that would have succeeded |
| Gives the fan a fast, honest answer | Creates "unknown outcome" cases you must handle |
| Almost free to add | Budgets across hops must be planned together, or they fight |
| Makes retry and circuit breaker work properly | Needs real latency data (p99) to choose well |
| Shrinking budgets make failures predictable | Cancelled work may still finish on the other side |

**Use it when:**

- you make any network call at all: HTTP, database, cache, message broker;
- a person is waiting, or the dependency is outside your control;
- you want retries and circuit breakers to behave predictably.

**Avoid it when:**

- you are tempted to set one huge timeout "to be safe": that is the same as none;
- the work is a long batch job, such as nightly payouts: use a background job instead;
- you cannot handle the unknown outcome yet: build the status check first.

Cost: none. Complexity: low in code, medium to plan across hops. Latency: much lower worst case. Operations: one p99 dashboard per dependency. Team skills: everyone must pass `CancellationToken` down.

**Rule of thumb:** every call gets a timeout shorter than its caller's, set from real p99 data, and a timeout on a money call means "unknown", never "failed".

> 🔗 **Deep dive:** [Pattern: Timeout](#dp-resilience/h-pattern-timeout) · [Timeouts and deadlines](#services-resilience/h-timeouts-and-deadlines)

## Circuit breaker

### Circuit breaker: The Simple Concept

Every home has a fuse box. When a faulty kettle starts drawing too much power, the fuse trips and cuts the circuit. That feels annoying, but it stops the wires from overheating and setting the house on fire. Later you flip the switch back. If the kettle is still faulty, it trips again straight away. If it has been fixed, the power stays on.

A **circuit breaker** in software works the same way. It sits in front of a call to a dependency and watches the results. When too many calls fail, it **trips** and stops sending calls for a while. Callers get an instant "no" instead of waiting on something that is clearly broken. After a pause it lets a few test calls through. If they succeed, normal traffic resumes. If not, it trips again.

| Fuse box | Software |
|---|---|
| Power flowing normally | **Closed**: calls go through, the breaker counts failures |
| Fuse tripped, no power | **Open**: calls fail at once without reaching the dependency |
| Flipping the switch to test | **Half-open**: a few trial calls are allowed through |
| "Too much current" | **Failure threshold**: for example 30 in 100 calls failing within 30 seconds |
| How long before you try the switch | **Break duration**: for example 15 seconds |

Failing on purpose protects both sides: your service stops holding resources for calls that will fail anyway, and the dependency gets room to recover instead of being hammered by retries.

> **In plain English:** when something is clearly broken, stop asking it for a while, and check back later with one small question.

### Circuit breaker: How It Works (The Flow)

Here is the breaker in front of the card payment partner during a bad minute:

1. **Closed.** Captures flow through as normal. The breaker records each result in a rolling 30-second window.
2. The partner slows down. Attempts start timing out. Within the window, 40 of the last 100 captures fail.
3. That is over the threshold (30%), and there were at least 50 calls, so it is not just bad luck on a quiet minute. The breaker **opens**.
4. **Open.** For the next 15 seconds, every capture fails in microseconds with a "circuit open" error. `payments-api` returns a fast "payment busy, seats held" answer.
5. After 15 seconds the breaker goes **half-open** and lets one trial capture through.
6. If the trial succeeds, the breaker **closes** and normal traffic resumes.
7. If the trial fails, the breaker opens again for another 15 seconds.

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

The state diagram shows the three states. The breaker starts **closed**, moves to **open** when failures cross the threshold, waits out the break, then tries a single call in **half-open** to decide which way to go.

The same flow, drawn as the calls see it:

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

While closed, calls reach the partner and failures are counted. Once the threshold is crossed, the next capture fails instantly without any call going out. After the break, one trial call succeeds and closes the breaker.

**What goes wrong:**

- **One breaker for everything.** If `payments-api` used a single breaker for captures and for the partner's "list saved cards" endpoint, a failure in one would block the other. Use one breaker per dependency, and sometimes per endpoint.
- **A breaker with no fallback.** An open breaker turns a slow failure into a fast failure. That is better, but the fan still needs a useful answer. Pair every breaker with a fallback: cached data, a queued action, or a clear message.

### Circuit breaker: The Microsoft / Azure Stack

| Component | Azure service or library | Why this one | Alternative |
|---|---|---|---|
| Breaker on outgoing HTTP calls | Standard resilience handler (`CircuitBreaker` options, Polly v8) | Ratio-based breaker built in, one per named client | Dapr resiliency policy on service invocation |
| Breaker for message consumers | Dapr resiliency on pub/sub, or pausing the Service Bus processor | Stops a worker from burning through messages into the dead-letter queue | Custom code that stops the processor |
| Fallback answer for the fan | `web-bff` and `mobile-bff` on Azure Container Apps | The BFF knows what each screen can show instead | API Management policy returning a cached response |
| Seat hold during the pause | The `SeatHeld` event in the **Azure Cosmos DB** seat ledger `seat-events`, with a 10-minute expiry | The fan keeps the seats while the partner recovers | Redis key with a time to live |
| Breaker state alerts | **Application Insights** and **Azure Monitor** alerts | Page Rajendra when a breaker stays open for minutes | Log Analytics query alert |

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

The breaker lives in `payments-api`, right in front of the partner. When it opens, `payments-api` answers at once, `booking-api` keeps the `SeatHeld` hold in the seat ledger, and `mobile-bff` turns the answer into a friendly message.

**Build it:** tune the breaker in the standard handler, and catch the "circuit open" error to return a fast, honest answer. Check the current docs for exact names and defaults.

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

`Retry-After: 15` tells the BFF and the app when it is worth trying again, so they do not hammer the endpoint.

### Circuit breaker: Real-World Use Case

Ganesh put the breaker in front of the partner first, and Rupali changed the mobile app to handle the new "busy" answer.

Pournima asked: "If the breaker opens, the fan cannot pay. Isn't that the same as being down?"

"From the fan's chair, no," Sudhir said. "Down is a 30-second spinner and lost seats. An open breaker is a message in half a second: your seats are held, try again shortly. One is a broken shop. The other is a shop with a queue."

They made three decisions:

1. **One breaker per dependency.** Capture and saved-cards got separate named clients, so separate breakers.
2. **Hold, do not release.** On "busy", `booking-api` keeps the `SeatHeld` hold for 10 minutes, and the app shows a countdown and a "Try again" button that respects `Retry-After`.
3. **Alert on long opens.** Open for 15 seconds is the breaker doing its job. Open for 5 minutes means the partner is down, so Rajendra gets paged.

At the year-two **Diwali on the Common** drop, a few months later (the one with the virtual waiting room in [Chapter 9](#arch-change-scale-patterns)), about 41,000 fans arrived in the first minute and the partner had two bad spells. The breaker opened four times for 15 to 45 seconds. `payments-api` answered "busy" in under 5 ms, its replicas never filled up, and about 92% of fans who saw "busy" paid within 3 minutes (illustrative).

**Elsewhere in the industry:** streaming services commonly put a breaker around the "recommendations" service and show a generic top-ten list when it opens, so the home page always loads.

### Circuit breaker: Trade-offs (Pros & Cons)

| Pros | Cons |
|---|---|
| Turns slow failures into fast ones, freeing resources | Fans get an error or fallback during the open period, even for calls that might have worked |
| Gives the struggling dependency room to recover | Thresholds need tuning with real traffic, or the breaker flaps |
| Stops retry storms at the source | State is per replica: 6 replicas means 6 breakers that may disagree |
| Clear signal for alerts and dashboards | Needs a fallback design for every place it can open |
| Cheap: built into the .NET resilience handler and Dapr | Can hide a real outage if nobody alerts on long open periods |

**Use it when:**

- you call a remote dependency that can be slow or down for seconds or minutes;
- many callers share it, so a pile-up is possible;
- you have timeouts and a sensible fallback, even if it is only a clear message.

**Avoid it when:**

- the call is in-process (nothing remote to protect);
- there is no fallback at all and fail fast is no better than fail slow for the user;
- traffic is so low that ratio-based thresholds become noisy.

Cost: none in Azure. Complexity: medium, because of the fallbacks. Latency: much better during failures. Operations: one alert on "open too long". Team skills: developers and product must agree what fans see.

**Rule of thumb:** put one breaker in front of each remote dependency, always behind a timeout, and decide the fallback before you need it.

> 🔗 **Deep dive:** [Pattern: Circuit Breaker](#dp-resilience/h-pattern-circuit-breaker) · [Circuit breakers: the fuse box](#services-resilience/h-circuit-breakers-the-fuse-box) · [Circuit breakers for consumers: pause, don't burn](#messaging-failures/h-circuit-breakers-for-consumers-pause-don-t-burn)

## Bulkhead

### Bulkhead: The Simple Concept

A large ship is split into watertight compartments called **bulkheads**. If the hull is holed, water fills one compartment, the doors are shut, and the ship stays afloat. Without bulkheads, one hole floods the whole ship.

In software, a **bulkhead** gives each kind of work its own limited pool of resources, so one kind of work that goes wrong cannot use up everything. The "resources" might be connections, threads, request slots, replicas or memory.

A food court works the same way: if the pizza oven breaks, the pizza queue grows, but you can still buy noodles.

| Ship or food court | Software |
|---|---|
| Watertight compartment | A separate pool: its own connections, concurrency limit or replicas |
| Door between compartments | A hard limit, such as "at most 150 partner calls at once" |
| One flooded compartment | One dependency that is slow or broken |
| The rest of the ship stays dry | Seat holds, refunds and the event page keep working |
| Separate stall staff | Separate container apps or replica sets per workload |

> **In plain English:** give each kind of work its own box of resources, so that when one box overflows, the others stay dry.

### Bulkhead: How It Works (The Flow)

During the Riverside T20 drop, there were no compartments. Every kind of request shared the same pools, so one slow partner flooded everything. Here is the same day with bulkheads:

1. A fan's capture request reaches `payments-api`. It enters the **capture** compartment, which allows at most 150 partner calls in flight per replica, with a waiting line of 50.
2. A refund request from the refund workflow uses the **refunds** compartment: at most 20 calls, its own connection pool.
3. The partner slows. The capture compartment fills to 150 and its line fills to 50.
4. The 201st capture is **rejected at once** with "busy", instead of joining a pile.
5. Refunds still have their own 20 slots, so refunds keep moving.
6. In `booking-api`, seat holds go to the seat ledger in Cosmos DB through a different client and pool from the call to `payments-api`, so seat holds keep working too.
7. In `web-bff`, the event page calls `catalogue-api` through its own client and limit, so the event page stays fast.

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

Inside one `payments-api` replica there are two compartments, each with its own limit and its own connection pool. When the partner slows, the capture compartment fills and starts rejecting extra work at once, while the refunds compartment carries on unaffected.

Bulkheads also exist at larger levels: separate container apps per service, refund batches on `func-melapass-tickets-prod-uks` ([Chapter 4](#arch-serverless)), one Service Bus subscription per consumer ([Chapter 3](#arch-event-driven)), and later a second region ([Chapter 9](#arch-change-scale-patterns)).

**What goes wrong:**

- **The compartment is too big.** A limit of 10,000 is not a bulkhead; it is a suggestion. Size each limit from what the dependency can actually handle.
- **Rejected work with no message.** Rejecting the 201st capture is right, but the fan must see the same "busy, seats held" answer as an open breaker, not a raw error.

### Bulkhead: The Microsoft / Azure Stack

| Component | Azure service or library | Why this one | Alternative |
|---|---|---|---|
| Concurrency limit per dependency | Standard resilience handler rate limiter (a concurrency limiter by default) | Built into the same pipeline as retry and breaker | Polly `AddConcurrencyLimiter` in a custom pipeline |
| Separate connection pools | One named or typed `HttpClient` per dependency | Each gets its own handler and pool | Separate `SocketsHttpHandler` with `MaxConnectionsPerServer` |
| Separate compute | **Azure Container Apps**: one app per service, with min and max replicas | A crash or scale storm in one app does not touch the others | Dedicated workload profiles for heavy apps |
| Separate background work | **Azure Functions** Flex Consumption for refunds and payouts | Spiky batch work never competes with checkout | A separate container app job |
| Separate consumers | **Service Bus** subscriptions per subscriber | Each subscriber reads at its own pace | Separate queues |
| Limits at the front door | **Azure API Management** rate limits per client | Venue scanners cannot crowd out fans, and the reverse | Front Door rate-limit rules |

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

Each box is a compartment at a different level: API Management limits per client, separate container apps per service, separate pools inside each app, refunds on Functions, and a Service Bus subscription per consumer.

**Build it:** two named clients for the same partner, each with its own concurrency limit and pool. Check the current docs for the exact rate limiter option names.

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

Each named client has its own handler chain, so it also gets its own connection pool. A pile-up on captures cannot use the connections that refunds need.

### Bulkhead: Real-World Use Case

The worst part of the Riverside T20 morning was that fans only *looking* at seats saw spinners too. "Payments being slow is the partner's fault," Milind said. "The event page being slow is ours."

Sudhir and Ganesh traced the chain. `web-bff` used one shared `HttpClient` for every backend. When calls to `booking-api` piled up, they used most of the connections, so calls to `catalogue-api` for the event page queued behind them. Inside `booking-api`, the same thing happened between seat holds and payment calls.

They added bulkheads at three levels:

1. **In code.** `web-bff` got one named client per backend. `booking-api` split its payments client from everything else. `payments-api` got the capture and refunds compartments.
2. **In compute.** `payments-api` got a maximum replica count matched to what the partner could take, so scaling out could not overload it.
3. **At the edge.** API Management got separate rate limits for venue scanners and for fans, so venue gates on a match night could always scan tickets, even while another drop was selling.

Pournima asked: "If we reject the 201st capture, aren't we turning fans away?"

"Quickly, with their seats held," Sudhir said. "Without the limit, we turned *everyone* away slowly."

At the next big drop, the partner wobbled again. Captures hit their limit for about 90 seconds and around 1,100 fans saw "busy, seats held" (illustrative). Meanwhile the event page stayed under 200 ms at the 95th percentile, refunds kept flowing, and gate scanning was never touched.

**Elsewhere in the industry:** most online shops run their checkout on separate compute from their product search, so a search spike from a viral post cannot stop people paying.

### Bulkhead: Trade-offs (Pros & Cons)

| Pros | Cons |
|---|---|
| One sick dependency cannot sink everything | Spare capacity in one compartment cannot help another |
| Keeps cheap, important work (event page, gate scans) alive | More things to size and tune |
| Rejections are fast and predictable | Fans can be rejected while overall capacity is free |
| Works at every level: code, app, function, region | Separate compute costs more than shared compute |
| Makes capacity planning explicit | Needs good metrics to pick limits |

**Use it when:**

- one service calls several dependencies with very different reliability;
- some work matters more than other work (checkout vs analytics, gate scans vs browsing);
- a dependency has a known capacity, such as a partner rate limit.

**Avoid it when:**

- you are tiny: one service, one dependency, low traffic;
- you would split capacity so finely that no compartment can absorb a normal spike.

Cost: in-code bulkheads are free; separate compute means paying for idle capacity in each compartment. Complexity: medium. Latency: protects everything outside the sick compartment. Operations and team skills: each limit needs a dashboard, an owner and someone who thinks about capacity.

**Rule of thumb:** give every remote dependency its own client and limit, and give every critical workload its own compute, so a flood stays in one compartment.

> 🔗 **Deep dive:** [Pattern: Bulkhead](#dp-resilience/h-pattern-bulkhead) · [Bulkheads, fallbacks and load shedding](#services-resilience/h-bulkheads-fallbacks-and-load-shedding)

## Sidecar

### Sidecar: The Simple Concept

Picture a motorcycle with a **sidecar** bolted to its side. It goes everywhere the motorcycle goes and carries the map and the toolbox, so the rider can concentrate on riding.

The **sidecar pattern** puts a helper process right next to your app, in the same unit of deployment. On Azure Container Apps that means a second container in the same **replica** (one running copy of your app). The helper does a job that has nothing to do with your business logic: retries, talking to a message broker, fetching secrets, shipping logs, or handling certificates. Your app talks to it over `localhost`, which is fast and needs no network setup.

| Motorcycle and sidecar | Software |
|---|---|
| The rider | Your app container, for example `notify-worker` |
| The sidecar | A helper container in the same replica, for example the Dapr sidecar |
| Bolted together, go everywhere together | Same replica: start, stop and scale together |
| Passing a note across | A call to `localhost`, no network hop |
| Same sidecar fits many bikes | The same helper works next to apps in any language |

**Dapr** (the Distributed Application Runtime) is an open-source sidecar that gives your app a simple local API for common distributed-system jobs. Container Apps runs it for you: switch it on per app and it appears next to your container. The **building blocks** that matter here:

- **Service invocation**: call another app by name, with retries, timeouts and mutual TLS handled by the sidecar.
- **Pub/sub**: publish and subscribe to messages through one API, while the sidecar talks to Service Bus.
- **Secrets**: read secrets through one API, while the sidecar talks to Key Vault.
- **Resiliency policies**: retries, timeouts and circuit breakers written as configuration, not code.

You do not have to use Dapr to use the pattern. A **plain sidecar container** is just your own extra container in the same app, such as a log shipper or the ambassador in the next section. Container Apps supports several containers per app, plus **init containers** that run once before the app starts. Check the current docs for the limits.

> **In plain English:** a sidecar is a helper that lives next to your app and does the plumbing, so your code only does the business.

### Sidecar: How It Works (The Flow)

Here is how `notify-worker` sends a "your tickets are ready" email after it moved to Dapr:

1. `booking-api` publishes `OrderPlaced` to the `orders` topic on `sb-melapass-prod-uks`, as in [Chapter 3](#arch-event-driven).
2. The Dapr sidecar next to `notify-worker` holds the subscription. It receives the message from Service Bus.
3. The sidecar calls `notify-worker` on `localhost` with a plain HTTP POST, carrying the event.
4. `notify-worker` asks its own sidecar for the email provider's API key from the **secrets** building block. The sidecar fetches it from `kv-melapass-prod-uks` using the app's managed identity.
5. `notify-worker` sends the email and answers "success". The sidecar completes the message on Service Bus.
6. If the email provider fails, `notify-worker` answers "retry". The sidecar applies the **resiliency policy**: back off, retry, and trip a breaker if the provider keeps failing, so messages wait safely in Service Bus instead of burning through to the dead-letter queue.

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

- **The app starts before the sidecar is ready.** The first publish fails because nothing is listening on the Dapr port yet. Wait for the sidecar's health endpoint at start-up, or let the Dapr client wait for it.
- **Double retries.** If `notify-worker` uses Polly retries *and* Dapr retries on the same call, one failure becomes many attempts. Pick one owner per call. MelaPass rule: Dapr owns retries for Dapr calls, Polly owns retries for direct HTTP calls such as the card partner.

### Sidecar: The Microsoft / Azure Stack

| Component | Azure service | Why this one | Alternative |
|---|---|---|---|
| Hosting the app and sidecar | **Azure Container Apps** with Dapr enabled | Dapr is built in: no control plane to install or upgrade | AKS with the Dapr extension |
| Pub/sub broker behind Dapr | **Service Bus** `sb-melapass-prod-uks` via a Dapr component | Same broker as before; the app no longer needs the SDK | Event Hubs or Redis via a different component |
| Secret store behind Dapr | **Key Vault** `kv-melapass-prod-uks` via a Dapr component | Managed identity, no secrets in code or config | Container Apps secrets with Key Vault references |
| Resiliency policy | Dapr resiliency (on Container Apps, Dapr component resiliency policies) | Retries, timeouts and breakers as config | Polly in each app |
| Plain sidecar containers | Extra containers in the same container app | Any helper you build, such as the ambassador | Init containers for one-off set-up |
| Telemetry | **Application Insights** via OpenTelemetry | Sidecar and app traces in one place | Log Analytics |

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

Each worker replica has its own Dapr sidecar. The sidecars hold the Service Bus subscriptions and read secrets from Key Vault. The app code only talks to `localhost`.

**Build it:** declare a pub/sub component on the environment, then switch Dapr on for one app. Shape only; check the current `az containerapp` docs.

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

A resiliency policy is added the same way, as configuration on the component or the app. On Container Apps, check the current docs for "Dapr component resiliency" and "service discovery resiliency"; parts of these have been in preview.

### Sidecar: Real-World Use Case

The Riverside T20 drop had a second, quieter problem. The email provider returned "429 Too Many Requests", `notify-worker` gave up after three tries, and about 6,000 "your tickets" messages went to the dead-letter queue (illustrative). Rajendra spent Sunday replaying them.

Sudhir suggested Dapr for the two workers, `notify-worker` and `tickets-worker`.

"Why not just fix the retry loop?" Pournima asked.

"We could," Sudhir said. "But Rupali wants a small Node.js worker for push notifications next quarter. Each worker would need its own Service Bus code, retry loop, breaker and Key Vault client. With a sidecar, they all share the same tested plumbing."

Ganesh moved `notify-worker` first. About 200 lines of Service Bus code became one subscription endpoint, the email key came from the secrets building block, and a resiliency policy added backoff and a circuit breaker.

At the next drop the email provider throttled again. The breaker opened, the sidecar paused for 30 seconds at a time, and messages waited in Service Bus instead of dead-lettering. Every email arrived, the last ones about 8 minutes late (illustrative).

Rajendra added one thing: an alert on the sidecar's resiliency metrics. "Dapr retries are silent. If it is retrying all day, I want to know."

Over the following months every app got a Dapr sidecar, mostly for pub/sub and secrets. On `payments-api`, though, the partner call kept its carefully tuned Polly pipeline, and the sidecar was given no retry policy for it. Retries on both would have doubled them: one owner per call.

**Elsewhere in the industry:** many teams that run services in several languages use a sidecar, a service mesh proxy or Dapr, so every service gets the same mutual TLS, retries and telemetry without each team writing it.

### Sidecar: Trade-offs (Pros & Cons)

| Pros | Cons |
|---|---|
| Plumbing is written once and reused by every app | One more process per replica: more memory and CPU |
| Works with any language | One more hop, even if it is only `localhost` |
| Swap Service Bus for another broker by changing config | You give up broker-specific features Dapr does not expose |
| Retries and breakers as config, the same in every app | Silent retries unless you watch the sidecar's metrics |
| No SDK or secrets handling in app code | Team must learn Dapr's model and debug two processes |

**Use it when:**

- several services, maybe in different languages, need the same plumbing;
- you run on Azure Container Apps, where Dapr is built in and managed;
- you want a helper (log shipper, proxy) that lives and dies with the app.

**Avoid it when:**

- you have one or two services in one language: a shared library is simpler;
- you need deep broker features such as Service Bus sessions tuned your way;
- every millisecond matters on a hot path.

Cost: each sidecar uses some of the replica's CPU and memory. Complexity: medium. Latency: a small local hop. Operations: Container Apps manages Dapr versions; you own components and policies. Team skills: Dapr concepts, and someone who can debug it at 3 a.m.

**Rule of thumb:** use a sidecar when the same plumbing repeats across services, and choose one owner for retries on every call.

> 🔗 **Deep dive:** [Pattern: Sidecar](#dp-sidecar-ambassador/h-pattern-sidecar) · [Dapr on Azure Container Apps](#messaging-dapr-keda/h-6-dapr-on-azure-container-apps) · [Resiliency as configuration, and the metric that makes it visible](#messaging-dapr-keda/h-4-resiliency-as-configuration-and-the-metric-that-makes-it-visible)

## Ambassador

### Ambassador: The Simple Concept

When a country sends an **ambassador** abroad, its leaders do not need to learn the local language, customs and paperwork. They talk to the ambassador in their own language. The ambassador handles the translation, the protocol and the polite repeat requests, and keeps a record of every meeting.

The **ambassador pattern** is a special sidecar: a helper that sits next to your app and handles all its **outgoing** calls to one particular remote system. Your app talks to the ambassador on `localhost` in a simple, modern way. The ambassador adds what that remote system needs: authentication, retries, a concurrency limit, logging, and sometimes translation from JSON to an older format.

| An ambassador abroad | Software |
|---|---|
| The home government | Your app, for example `tickets-worker` |
| The ambassador | An outbound proxy container in the same replica |
| The foreign government | The remote system, here the old venue box-office system |
| Speaking the local language | Translating, adding auth headers, using the old protocol |
| "Please, may we ask again tomorrow?" | Retries with backoff, only for safe calls |
| Not overwhelming the host | A concurrency cap that matches what the old system can take |
| The embassy's records | Structured logs and traces of every call |

A sidecar can do anything for the app. An ambassador does one thing: it represents the app **to one outside system**.

> **In plain English:** an ambassador is a polite, well-trained proxy that does all the talking to one difficult system on your behalf.

### Ambassador: How It Works (The Flow)

A few older partner venues still run their own **box-office system**: an old server, many years old, that sells tickets at the venue counter. MelaPass must tell it about every seat sold online, or the counter could sell the same seat twice. The box office has a slow XML API, a fixed API key, and it can only handle about 12 sessions at once (illustrative). Nobody at MelaPass can change it.

Here is the flow when `tickets-worker` pushes a sold seat:

1. `tickets-worker` handles an `OrderPlaced` message (from its `tickets` subscription) for a venue that uses the old box office.
2. It sends a simple JSON `POST http://localhost:5080/seats/sold` to the **ambassador** container in the same replica.
3. The ambassador checks its concurrency cap: at most 3 sessions per replica. With a maximum of 4 replicas, that is never more than 12 sessions in total.
4. It reads the API key, which Container Apps loads from `kv-melapass-prod-uks` as a secret, and adds it to the call.
5. It translates the JSON into the XML the box office expects and sends it.
6. If the box office answers "busy" or times out, the ambassador retries with backoff, because "mark seat sold" is idempotent on the box office side (it uses the MelaPass seat id as the key).
7. It logs the call, the attempts and the duration to `appi-melapass-prod-uks`, and returns a clean JSON answer to `tickets-worker`.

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

`tickets-worker` sends simple JSON to `localhost` (step 2). The ambassador, in the same replica, enforces the session cap, adds the key, translates to XML and calls the box office (step 5). All the awkward parts of the old system live in one place.

**What goes wrong:**

- **The session budget is forgotten when scaling.** If someone raises `tickets-worker` to 10 replicas, ten ambassadors with 3 sessions each make 30 sessions, and the box office falls over. The maximum replica count and the per-ambassador cap must be changed together.
- **Retrying a call that is not idempotent.** "Mark seat sold" is safe to repeat. A call like "issue a paper ticket" might not be. The ambassador must retry only the calls known to be safe.

### Ambassador: The Microsoft / Azure Stack

| Component | Azure service | Why this one | Alternative |
|---|---|---|---|
| The calling app | `tickets-worker` on **Azure Container Apps** | Already exists; consumes `OrderPlaced` from the `tickets` subscription | `booking-api` for live availability checks |
| The ambassador | A second container in the same container app | Lives and scales with the caller; reached on `localhost` | A small separate container app shared by several callers |
| The proxy software | A small ASP.NET Core app using YARP and the standard resilience handler, or Envoy | The team knows .NET; YARP is Microsoft's reverse proxy library | Dapr service invocation to an HTTP endpoint |
| The API key | **Key Vault** `kv-melapass-prod-uks`, referenced as a Container Apps secret | Managed identity, rotation without redeploys | Dapr secrets building block |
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

**Build it:** one container app, two containers, one Key Vault secret. Bicep, shape only; check the current API version.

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

The comment on the last line is the most important one in the file: the replica limit and the session cap are one number split in two.

### Ambassador: Real-World Use Case

Before month 18, the box-office code lived inside `tickets-worker`: an XML builder, a hand-written retry loop, the API key in an app setting, and almost no logging. When a venue reported a double-sold seat, nobody could tell what MelaPass had sent, or when.

"Can we ask the venues to upgrade?" Pournima asked. "They have been asked for four years," Sudhir said. "We plan for the world we have."

Ganesh built `boxoffice-ambassador` as a small ASP.NET Core app with YARP and the standard resilience handler: a 3-session limit, a 5-second attempt timeout, two retries for the idempotent "seat sold" call only, the key from Key Vault, and one structured log line per call with the order and seat ids. `tickets-worker` lost about 400 lines of XML and retry code.

Two months later, one of the venues moved its box office behind a new firewall that needed a client certificate. Ganesh changed only the ambassador. `tickets-worker` did not change at all.

Later, `booking-api` needed live availability checks from the same box office. It got its own copy of the ambassador image, and Rajendra re-split the 12 sessions between the two apps.

And when a venue phoned again about a double-sold seat, Rajendra searched Application Insights by seat id and showed, within a minute, that MelaPass had sent the sale 40 minutes before the counter sold the same seat. The venue fixed its counter process (illustrative).

**Elsewhere in the industry:** banks and airlines often put an ambassador-style proxy in front of decades-old core systems, so modern apps call clean JSON APIs while the proxy speaks the old protocol and protects the old system's limits.

### Ambassador: Trade-offs (Pros & Cons)

| Pros | Cons |
|---|---|
| All the awkward parts of one remote system live in one place | One more container to build, version and run |
| Auth, retries, limits and logging without touching app code | Another hop adds a little latency |
| Protects a fragile system with a strict concurrency cap | The session budget must be kept in step with scaling |
| Swap or upgrade the remote system by changing only the ambassador | Can grow into a "mini integration platform" if you are not careful |
| Works for any caller language | A per-replica ambassador cannot share state, such as one global limit, across replicas |

**Use it when:**

- you call an old or awkward system you cannot change;
- several concerns (auth, retries, limits, logging, translation) apply to one remote system;
- you must protect a fragile system from your scale-outs.

**Avoid it when:**

- the remote system has a good modern SDK, and a resilience handler is enough;
- the extra hop matters on a very hot path;
- you need a single shared limit across many callers. Use a shared proxy or API Management in front of the system instead of a per-replica ambassador.

Cost: a small container per replica. Complexity: low to medium. Latency: a local hop. Operations: one place to watch and fix calls to the old system. Team skills: basic reverse proxy knowledge.

**Rule of thumb:** when one outside system needs special handling, give it an ambassador, and tie the ambassador's limit to your replica count.

> 🔗 **Deep dive:** [Pattern: Ambassador](#dp-sidecar-ambassador/h-pattern-ambassador) · [The session budget: an ambassador's most important number](#dp-sidecar-ambassador/h-the-session-budget-an-ambassador-s-most-important-number) · [How these patterns combine](#dp-sidecar-ambassador/h-how-these-patterns-combine)

## Putting the six together at MelaPass

Here is where each pattern ended up after month 18, in one view:

| Pattern | Where it lives | Key setting (illustrative) | What it protects |
|---|---|---|---|
| Timeout | Every outgoing call; shrinking budgets from app to partner | 2 s per capture attempt, 6 s total | Request slots and connections |
| Retry | `payments-api` only, for the partner; Azure SDK defaults elsewhere | 2 retries, exponential from 200 ms, jitter on, idempotency key | Fans from short blips |
| Circuit breaker | `payments-api`, one per partner endpoint | Trip at 30% of at least 50 calls in 30 s, break 15 s | The partner and MelaPass from each other |
| Bulkhead | Named clients, separate apps, Functions for refunds, API Management limits | Capture 150 + queue 50, refunds 20 per replica | Seat holds, event page and gate scans |
| Sidecar | Dapr on `notify-worker` and `tickets-worker` | Resiliency policy on Service Bus pub/sub | Ticket emails from the dead-letter queue |
| Ambassador | `boxoffice-ambassador` next to `tickets-worker` | 3 sessions per replica, max 4 replicas | The old venue box-office system |

> **War story:** at the review after the year-two Diwali on the Common drop, Rajendra put up two graphs side by side: the Riverside T20 morning and Diwali. Both had a partner slowdown. On the first, every service went red. On the second, only one line moved: the breaker on the partner, opening and closing. "That is what resilience looks like on a dashboard," Sudhir said. "Boring."

> **Try this yourself:** call a fake "partner" endpoint that sleeps 0 to 5 seconds at random and returns 503 one time in five. Add `AddStandardResilienceHandler()`, change one setting at a time and watch what happens.

## Common mistakes

1. **No timeout, or the 100-second default.** One slow dependency holds all your resources. **Fix:** set an attempt timeout and a total timeout on every client, shorter than the caller's.
2. **Retrying at every layer.** Three layers with three retries each turn one click into 27 calls. **Fix:** retry at one layer per hop, closest to the dependency, and remove the others.
3. **Retrying permanent errors or money calls without a key.** "Card declined" is retried, or a capture is repeated and the fan pays twice. **Fix:** retry only transient faults, and always send an idempotency key on calls with side effects.
4. **Treating a timeout as a failure.** Seats are released after a capture that actually succeeded. **Fix:** a timeout means "unknown". Mark it pending, check the status, and reconcile.
5. **A circuit breaker with no fallback.** The breaker opens and fans see a raw error. **Fix:** design the fallback first: a cached page, a queued action, or a clear "seats held, try again" message.
6. **Checking dependencies in the liveness probe.** The partner slows down and the platform restarts every replica. **Fix:** liveness checks only the process; dependency health goes on dashboards and into circuit breakers.
7. **One shared pool for everything.** A slow dependency uses every connection and the event page stalls. **Fix:** one named client and limit per dependency, and separate compute for critical work.
8. **Scaling out an ambassador without its budget.** Ten replicas times three sessions overwhelm a system that takes twelve. **Fix:** change the maximum replica count and the per-replica cap together, and write the sum next to both.

## Key takeaways

- A slow dependency is often more dangerous than a dead one, because it quietly holds your resources.
- **Timeout** first: every network call needs a limit shorter than its caller's patience.
- **Retry** only transient faults, with exponential backoff and jitter, at one layer, and never retry money without an idempotency key.
- A **circuit breaker** moves between closed, open and half-open, turning slow failures into fast ones and giving the dependency room to recover.
- **Bulkheads** give each dependency and workload its own pool, so one flood stays in one compartment.
- Stack them as an onion: attempt timeout innermost, retry and breaker around it, a total timeout outside, and a concurrency limit at the edge.
- **Liveness** probes check only the process; dependency health belongs in dashboards and breakers, not in probes that restart things.
- Decide **graceful degradation** per feature in advance: what does the fan see when this part is sick?
- **Sidecars** such as Dapr on Azure Container Apps move retries, pub/sub and secrets out of app code; pick one owner for retries on each call.
- An **ambassador** wraps one awkward outside system with auth, retries, limits and logging, and its limit must be tied to your replica count.

## Check yourself

1. The card payment partner returns HTTP 402 "card declined". Should `payments-api` retry? Why?

<details><summary>Answer</summary>

No. A declined card is a **permanent** fault: it will fail the same way every time. Retrying wastes time, adds load and may look like suspicious activity. Retry only transient faults such as 503, 429, 408, timeouts and dropped connections.

</details>

2. A capture call times out after 2 seconds. Can `booking-api` release the seats?

<details><summary>Answer</summary>

No. A timeout means "I stopped waiting", not "it did not happen". The partner may have charged the card. Mark the payment **pending**, check its status using the same idempotency key, and keep the seats held until you know. A reconciliation job catches anything left over.

</details>

3. Name the three states of a circuit breaker and what happens to calls in each.

<details><summary>Answer</summary>

**Closed:** calls go through and failures are counted. **Open:** calls fail at once without reaching the dependency. **Half-open:** after the break duration, a few trial calls go through; success closes the breaker, failure opens it again.

</details>

4. `web-bff`, `booking-api` and `payments-api` each retry 3 times. In the worst case, how many calls reach the partner for one fan click, and what is the fix?

<details><summary>Answer</summary>

Each layer makes up to 3 attempts, so 3 × 3 × 3 = **27** calls. The fix is to retry at one layer only, usually the one closest to the partner (`payments-api`), and to keep a total time budget so retries cannot run on.

</details>

5. `tickets-worker` has an ambassador capped at 4 sessions per replica, and its maximum replica count is 5. The old box office takes 12 sessions. What is wrong, and how do you fix it?

<details><summary>Answer</summary>

At full scale there can be 5 × 4 = **20** sessions, more than the box office can take. Either lower the cap to 2 per replica (5 × 2 = 10) or lower the maximum replicas to 3 (3 × 4 = 12). Change the two numbers together, and write the total next to both.

</details>

## Where to go deeper

- [Circuit breaker, bulkhead, timeout and retry](#dp-resilience): the strict Design Patterns version of four of these patterns, plus fallback and [hedging](#dp-resilience/h-pattern-hedging), with exact pattern boundaries.
- [Proving it: metrics, Azure Load Testing and Chaos Studio](#dp-resilience/h-proving-it-metrics-azure-load-testing-and-chaos-studio): how to show your resilience settings actually work before a real drop.
- [Sidecar, ambassador and consolidation](#dp-sidecar-ambassador): both helper patterns in depth, including when to merge containers back together.
- [Idempotency, retries and sagas](#services-resilience): idempotency tables, endpoint filters and the full checkout saga on another story's payments.
- [Poison messages, DLQs and sagas](#messaging-failures): the same patterns for message consumers, where "retry" means redelivery.
- [Dapr, KEDA and cloud-native consumers](#messaging-dapr-keda): Dapr components, resiliency policies and scaling on Container Apps and AKS.
- [Composite and dependency SLOs](#sre-slos/h-composite-and-dependency-slos): how a partner's reliability limits yours, in numbers.
- [Azure Chaos Studio: how it works](#sre-postmortems-chaos/h-azure-chaos-studio-how-it-works): injecting latency and faults on purpose to test all of this.
- [Azure Container Apps](#azs-compute/h-azure-container-apps): production settings for the platform every MelaPass service runs on.
- In this track: the seat hold and payment become a proper saga with compensations in [Chapter 8](#arch-data-workflow-patterns), and the virtual waiting room that smooths ticket drops is in [Chapter 9](#arch-change-scale-patterns). Every pattern is compared side by side in [the decision matrix](#arch-decision-matrix).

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
