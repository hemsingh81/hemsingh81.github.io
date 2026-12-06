---
title: Chapter 9 · Circuit breaker, bulkhead, timeout and retry with jitter
track: Design Patterns
date: 2026-12-02
summary: When ShipWise slows to 30 seconds and drags checkout down with it, NexusCommerce learns timeout, retry with backoff, jitter and a budget, circuit breaker and bulkhead (plus fallback and hedging), where each strategy belongs, the order they stack in a Polly v8 pipeline, and how to prove them with Azure Load Testing and Chaos Studio.
---

## In short

A slow dependency is more dangerous than a dead one. A dead one fails fast. A slow one quietly borrows your threads, connections and patience until you have none left. This chapter turns six small patterns (timeout, retry with backoff and jitter, circuit breaker, bulkhead, fallback and hedging) into one deliberately ordered pipeline around every remote call. It also shows, for each one, the exact point where it stops helping and starts hurting.

> **Related tracks:** [Observability and SRE: Ch 5 · Multi-window, multi-burn-rate alerting](#sre-burn-rate); [Observability and SRE: Ch 9 · Blameless postmortems and chaos engineering](#sre-postmortems-chaos).

## The architectural crisis

### Year 3, a Monday in the spring trade season

By year 3, NexusCommerce is no longer one process. Darshan Rane's Orders team runs checkout as its own service on Azure Container Apps. Sagas coordinate credit, payment and stock ([Chapter 3](#dp-saga)), and the API gateway fronts everything ([Chapter 7](#dp-gateway-bff)).

One part of checkout never changed, though. Before a buyer confirms an order, they want to see the **delivered** cost. So, for every supplier consignment in the basket, the Orders service asks **ShipWise** (the logistics API) for a freight quote: `POST /v2/rates`. Trisha's chain of hardware stores restocks 400 stores every Monday, and a typical basket of hers spans six suppliers. That's six rate calls per checkout.

On a normal day, the numbers are boring:

| Metric | Normal |
|---|---|
| ShipWise rates latency, p50 / p99 | 180 ms / 450 ms |
| Rate calls at Monday peak | about 180 per second |
| Orders API replicas | 12 |
| Calls in flight at any moment (180 × 0.45 s) | about 80 |

The quote code was written in year 1, inside the monolith, and moved into the Orders service unchanged during extraction:

```csharp
// ShippingQuoteAdapter.cs (written in year 1, moved unchanged in year 2)
public ShippingQuote GetQuote(Consignment consignment)      // sync, because IPricingRule was sync
{
    for (var attempt = 0; attempt < 3; attempt++)           // added last sprint after "ShipWise blips"
    {
        try
        {
            return _shipWise.GetRatesAsync(consignment)
                            .GetAwaiter().GetResult();       // blocks a thread-pool thread
        }
        catch (Exception)
        {
            // try again straight away
        }
    }
    throw new ShippingUnavailableException();
}
```

Three small decisions are hiding in those lines. The call blocks a thread while it waits (**sync over async**). The `HttpClient` underneath still has its default timeout of **100 seconds**. And any exception, including a timeout or a `429 Too Many Requests`, is retried twice, **immediately**.

### 10:02: ShipWise has a bad morning

**09:58.** ShipWise starts a database failover. Nobody at NexusCommerce knows yet.

**10:02.** ShipWise's p99 jumps from 450 ms to **30 seconds**. Many calls simply hang until ShipWise's own gateway gives up and returns `504` at the 30-second mark.

**10:03.** Every hanging call is holding a thread. The .NET thread pool notices it's starved and adds threads, but deliberately slowly, so it doesn't overreact to a short burst. Charu Bedi, the SRE lead, watches the counters on one replica: thread count climbing from 40 to 260, **thread-pool queue length at 11,000**.

**10:04.** `GET /orders/history` and `GET /catalogue/search` slow to 14 seconds. Neither touches ShipWise. They run on the same replicas, though, and they're waiting for threads too.

**10:05.** The Container Apps liveness probe calls `/healthz`, which only returns `200 OK`. It still times out, because the probe's request can't get a thread either. Container Apps decides the replicas are dead and **restarts them**. Every in-flight checkout on those replicas is lost, and the fresh replicas start cold, straight into the same storm.

**10:07.** The retry loop kicks in everywhere. Every timeout or error becomes two more immediate attempts, so ShipWise now receives about **540 calls per second** instead of 180. NexusCommerce's contract with ShipWise allows 300 per second, so ShipWise's rate limiter starts returning `429`. The loop retries those too.

**10:09.** Trisha phones Vaibhav Kulshreshtha, the CTO.

> "My team has been watching a spinner for twenty minutes. We have 400 stores to restock by Wednesday. Is it you or is it us?"

**10:25.** Darshan and Ritesh Dutta, the junior developer, find the loop.

"I added the retry last sprint," Ritesh says quietly. "ShipWise had a few blips, and retrying fixed them."

"Your instinct was right," Darshan says. "Blips are real, and retrying is how you survive them. The loop just had no brakes. No delay, no limit on total effort, and no idea which errors are worth retrying. We'll add the brakes together."

**10:41.** ShipWise's status page goes green. **NexusCommerce stays down.** Queued requests whose buyers gave up long ago are still being processed, the restarts keep replicas cold, and every slow call is still retried twice. The system has fallen into a state that sustains itself even after the trigger has gone.

**11:05.** Charu flips the feature flag `Checkout.ShippingQuotes.Mode` to `Deferred`. Checkout now shows "freight confirmed at dispatch" without calling ShipWise. She rolls the replicas, and checkout recovers.

**The bill:** 63 minutes of broken checkout, 2,140 abandoned baskets, and about 1,300 of Trisha's store orders delayed by a day. Himani Ranade, the CFO, wants one number for the board: "How much of that was ShipWise, and how much was us?" The honest answer is uncomfortable: ShipWise was slow for 39 minutes, and NexusCommerce turned that into 63 minutes of total outage.

```mermaid
timeline
    title Year 3, the Monday ShipWise slowed down
    09.58 : ShipWise begins a database failover
    10.02 : ShipWise p99 jumps to 30 seconds
    10.03 : Blocked threads pile up and the thread-pool queue reaches 11,000
    10.05 : Probes time out and Container Apps restarts healthy replicas
    10.07 : Immediate retries triple ShipWise traffic and 429s begin
    10.41 : ShipWise recovers but NexusCommerce stays down
    11.05 : Shipping quotes switched to deferred and checkout recovers
```

### How one slow dependency starved everything

The failure spread in a chain. Follow it once, because every pattern in this chapter cuts one link of it:

```mermaid
flowchart TB
    SW["ShipWise slows to 30 s"] --> WAIT["Each rate call waits up to 100 s<br/>no timeout of our own"]
    WAIT --> BLOCK["Sync-over-async blocks a thread<br/>for the whole wait"]
    BLOCK --> POOL["Thread pool starves<br/>queue reaches 11,000"]
    POOL --> OTHER["Search and order history slow down<br/>they share the same threads"]
    POOL --> PROBE["Liveness probe times out"]
    PROBE --> RESTART["Container Apps restarts replicas<br/>in-flight checkouts lost"]
    WAIT --> RETRY["Immediate retries x3"]
    RETRY --> LOAD["ShipWise sees 540 calls per second"]
    LOAD --> LIMIT["ShipWise rate-limits us with 429"]
    LIMIT --> RETRY
    LOAD --> SW
```

> **Aha!** Little's Law (calls in flight = arrival rate × time each call takes) explains the whole morning in one line. At 180 calls a second and 0.45 seconds each, about 80 calls are in flight. At 30 seconds each, that becomes **5,400**, and with three attempts per call, more than 16,000. Nothing in the code changed. Only the latency did.

> 🔗 **Deep dive:** Already covered in detail in [Services · Ch 11 · Scale, reliability and cost — Little's Law: the most useful equation you'll ever learn](#services-scale/h-little-s-law-the-most-useful-equation-you-ll-ever-learn).

### The whiteboard after the post-incident review

Vaibhav hates big-bang fixes, so he didn't ask for "a resilience platform". He wrote six questions on the whiteboard, one per failure mode, and asked the team to answer each with one small pattern:

| Question | Pattern |
|---|---|
| How long are we willing to wait? | **Timeout** |
| When is it worth trying again, and how much extra load may we add? | **Retry** with exponential backoff, jitter and a budget |
| When do we stop calling a dependency that's clearly sick? | **Circuit breaker** |
| How much of our capacity may one dependency or one tenant use? | **Bulkhead** |
| What do we show the buyer instead? | **Fallback** |
| What about the occasional very slow call when ShipWise is healthy? | **Hedging** |

```mermaid
mindmap
  root((Resilience around one call))
    Timeout
      Attempt timeout
      Total budget
      Deadline propagation
    Retry
      Backoff and jitter
      Retry budget
      Idempotency boundary
    Circuit breaker
      Closed open half-open
      Sampling window
      Per dependency
    Bulkhead
      Connection pools
      Concurrency limits
      Per-tenant lanes
    Fallback
      Honest degraded answer
    Hedging
      Second copy after p95
```

> **Boundary check:** none of these patterns makes ShipWise faster. They decide how much of NexusCommerce ShipWise is allowed to take down with it.

## Pattern: Timeout

### The core mechanics

**In plain English:** a timeout is a promise you make to yourself: "I will wait this long, and not a millisecond more. Then I'll free whatever I'm holding and decide what to do next."

**The everyday analogy:** you're at a bus stop. A sensible person decides up front: "If the number 42 isn't here in ten minutes, I'll take a taxi." Without that decision, you can stand there all afternoon, and everyone queuing behind you for the same shelter stands there too. The timeout is the ten minutes. The taxi is your fallback.

There are several different timeouts in one call path, and mixing them up causes most timeout bugs:

| Timeout | What it bounds | NexusCommerce example |
|---|---|---|
| **Connect timeout** | Opening a TCP and TLS connection | 1 second to reach ShipWise |
| **Attempt timeout** | One try, from send to the last byte of the response | 1.2 seconds per rate call |
| **Total timeout (deadline)** | All attempts, including backoff delays | 4 seconds for the whole quote |
| **Server request timeout** | How long our own endpoint works on a request | 8 seconds for `POST /checkout/quote` |
| **Infrastructure timeouts** | Gateways and load balancers in the path | Front Door, API Management, Container Apps ingress |

**The algorithm, in plain words:**

1. Measure the dependency's latency when it's healthy: p99 and p99.9, not the average.
2. Set the **attempt timeout** a little above the healthy p99.9. ShipWise's p99.9 is about 900 ms, so 1.2 seconds.
3. Set the **total budget** from what the caller can afford: the buyer's patience, minus the work your own service still has to do afterwards.
4. Make every outer timeout **larger** than the inner ones, with a margin, so the innermost layer gives up first.
5. Pass the **remaining** budget down the chain (deadline propagation), so no downstream call starts a fresh, longer clock.
6. Use **cooperative cancellation**: pass a `CancellationToken` everywhere, so giving up actually releases the thread, socket and memory.
7. When the timeout fires, treat the outcome as **unknown**, not as "failed". The remote side may still finish the work.

That last point decides whether a retry is safe, so it's worth a picture. Here is a correct set of nested budgets next to the inverted set NexusCommerce actually had:

```mermaid
flowchart LR
    subgraph GOOD["Nested budgets: inner gives up first"]
        B1["Browser 15 s"] --> G1["Azure API Management 9 s"]
        G1 --> S1["Checkout endpoint 8 s"]
        S1 --> T1["Quote total 4 s"]
        T1 --> A1["Each ShipWise attempt 1.2 s"]
    end
    subgraph BAD["Inverted budgets: zombie work"]
        B2["Browser gives up at 15 s"] --> G2["Gateway gives up at 30 s"]
        G2 --> S2["Endpoint has no limit"]
        S2 --> A2["HttpClient waits 100 s<br/>times 3 attempts"]
    end
```

In the inverted set, the buyer gave up at 15 seconds, but the server kept a thread busy for up to 300 seconds on their behalf. That's **zombie work**: effort spent on a request nobody is waiting for any more.

> 🔗 **Deep dive:** The basics of picking a timeout from the p99 and propagating deadlines are already covered in [System Design · Ch 8 · Rate limiting and fault tolerance — Timeouts and deadline propagation](#sd-resilience/h-timeouts-and-deadline-propagation) and [Services · Ch 5 · Idempotency, retries and sagas — Timeouts and deadlines](#services-resilience/h-timeouts-and-deadlines). This chapter focuses on where timeouts live and how they compose with the other patterns.

#### Why the timeout didn't save the thread pool

Here's the part that surprised Ritesh. Suppose NexusCommerce had set a 1.2-second timeout. Would the thread pool still have starved?

Partly, yes, because of the `.GetAwaiter().GetResult()`. A timeout in modern .NET, including every Polly v8 timeout, is **cooperative**: it cancels a `CancellationToken`, and the awaited operation stops when it sees the token. If the calling thread is **blocked** on `.GetResult()`, it stays blocked until the task completes or faults. With a timeout, that's 1.2 seconds instead of 100, so it helps a lot. But every waiting call still pins a whole thread, and under a spike the pool still runs dry.

> **Watch out!** Polly v8 only supports **cooperative** (optimistic) timeouts. If the code inside the pipeline ignores the cancellation token, the timeout strategy can't stop it. Async all the way down, with the token passed to every call, is a precondition for every pattern in this chapter.

### Pattern boundaries

| | Details |
|---|---|
| **When to use it** | Every network call. Every wait on a lock, semaphore or queue receive. Every call into a vendor SDK. Every inbound endpoint (a server-side request timeout). |
| **When NOT to use it** | Don't wrap work that is long by nature, like a 4-minute price-list build, in a short HTTP timeout and hope. Change the interaction style instead: [Chapter 10](#dp-claim-check-async) makes it asynchronous. Don't add a timeout to purely in-process CPU work as a substitute for fixing the algorithm. |
| **Hard boundaries** | A timeout stops **your** waiting, not the remote work. Too tight a timeout turns normal latency into failures, which then open breakers. An outer timeout shorter than the inner ones causes zombie work. A timeout on a non-idempotent write leaves you not knowing whether it happened. |

**Over-engineering traps:**

- **A different timeout on every call site**, tuned by gut feel. Put timeouts in the per-dependency pipeline and derive them from measured percentiles.
- **One global timeout** for every dependency. ShipWise rates (p99 450 ms) and TaxCalc batch validation (p99 6 s) can't share a number.
- **Timeouts with no cancellation.** The caller stops waiting, but the work and its resources carry on.

**Trade-offs and costs:**

- Tight timeouts mean faster failure, but more false failures when the dependency is slow but healthy.
- Loose timeouts mean fewer false failures, but each slow call holds resources longer. Little's Law makes that cost explicit.
- Timeouts need **maintenance**: when ShipWise's healthy p99 drifts from 450 ms to 900 ms after they add a feature, a 1.2-second attempt timeout starts failing 1% of good calls.

> **Boundary check:** a timeout tells you "I don't know", never "it didn't happen". Anything with side effects needs an idempotency key before you're allowed to retry after a timeout.

### Monolith vs distributed

| | Inside one process | Across the network |
|---|---|---|
| **What can hang** | Locks, database commands, a stuck background job | Every call: DNS, connect, TLS, a slow server, a half-open socket |
| **Typical timeouts** | SQL command timeout, lock wait timeout, `SemaphoreSlim.WaitAsync` with a timeout | Connect, attempt, total and server request timeouts, plus every proxy in the path |
| **What a timeout means** | Usually "the work didn't happen" (the transaction rolls back) | "Unknown": the remote side may have finished |
| **Who else has a clock** | Nobody | Browser, Front Door, API Management, ingress, sidecar, vendor gateway |

In the year-1 monolith, the shipping module was an in-process call with no network hop, and there was nothing to time out. The extraction in year 2 put a network between checkout and ShipWise's adapter, and the code didn't notice. Most timeout incidents start exactly like that: a call that used to be local and became remote.

### Azure and C# implementation

**The plan, in plain words:**

1. Make the quote path **async all the way**, passing the request's `CancellationToken` down.
2. Give every inbound endpoint a **server-side request timeout**, so a stuck request is cancelled even if a downstream layer misbehaves.
3. Give the ShipWise client its own **connect timeout**, and set the `HttpClient` timeout to infinite so the resilience pipeline owns time.
4. Let the resilience pipeline own the **total** and **attempt** timeouts (shown in full in the combined pipeline later in this chapter).
5. Line up the **infrastructure** timeouts so each outer layer is longer than the inner one.

First, the sync-over-async fix. Small, but nothing else works without it:

```csharp
// ShippingQuoteService.cs (step 1: async with a token; the Fallback section adds the rest)
public sealed class ShippingQuoteService(ShipWiseRatesClient rates)
{
    public Task<ShippingQuote> GetQuoteAsync(Consignment consignment, CancellationToken ct) =>
        rates.GetRatesAsync(consignment, ct);   // the token carries the request's deadline down
}
```

Then the inbound request timeout. ASP.NET Core's request timeouts middleware cancels `HttpContext.RequestAborted` when a policy's time is up, so every awaited call that received the token unwinds:

```csharp
// Program.cs (Orders API): inbound timeouts
builder.Services.AddRequestTimeouts(options =>
{
    options.DefaultPolicy = new RequestTimeoutPolicy { Timeout = TimeSpan.FromSeconds(10) };
    options.AddPolicy("checkout", TimeSpan.FromSeconds(8));
});

var app = builder.Build();
app.UseRequestTimeouts();

app.MapPost("/checkout/{basketId}/quote",
        async (Guid basketId, CheckoutQuotes quotes, CancellationToken ct) =>
            Results.Ok(await quotes.QuoteBasketAsync(basketId, ct)))
   .WithRequestTimeout("checkout");
```

> **Watch out!** The request timeouts middleware only signals cancellation. Code that ignores the token keeps running. It also doesn't apply while a debugger is attached, which confuses people testing locally. Check the docs for the current behaviour.

Next, the ShipWise client's transport settings. The connect timeout lives on the handler. The `HttpClient.Timeout` is set to infinite because the resilience pipeline (added later) owns the total and attempt timeouts. If you leave the default 100 seconds, it's harmless. If someone "tightens" it to 3 seconds, it silently cuts across your retries.

```csharp
// Program.cs (Orders API): ShipWise transport
builder.Services.AddHttpClient<ShipWiseRatesClient>(client =>
    {
        client.BaseAddress = new Uri(builder.Configuration["ShipWise:RatesBaseUrl"]!);
        client.Timeout = Timeout.InfiniteTimeSpan;          // the resilience pipeline owns time
    })
    .ConfigurePrimaryHttpMessageHandler(() => new SocketsHttpHandler
    {
        ConnectTimeout = TimeSpan.FromSeconds(1),           // fail fast if ShipWise is unreachable
        PooledConnectionLifetime = TimeSpan.FromMinutes(5), // pick up DNS changes during their failovers
    });
```

Finally, the infrastructure in the path. Every one of these has its own clock, and they must nest:

| Layer | Setting | NexusCommerce value |
|---|---|---|
| Buyer web app | `fetch` with an abort signal | 15 s, then "still working, retry?" |
| **Azure Front Door** | Origin response timeout (check the current default and range) | 30 s |
| **Azure API Management** | `forward-request` `timeout` attribute | 9 s for checkout operations |
| Orders API | Request timeout policy `checkout` | 8 s |
| ShipWise pipeline | Total timeout / attempt timeout | 4 s / 1.2 s |
| ShipWise handler | `ConnectTimeout` | 1 s |

The API Management policy for the checkout operations:

```xml
<!-- APIM policy, checkout operations: the gateway gives up just after the service would -->
<backend>
    <forward-request timeout="9" />
</backend>
```

> **Try this yourself:** list every component between a buyer's browser and ShipWise, and write down its timeout. If any outer number is smaller than an inner one, you've found a zombie-work bug. If you can't find a number at all, you've found a 100-second default.

## Pattern: Retry with exponential backoff and jitter

### The core mechanics

**In plain English:** many failures are **transient**: a dropped packet, a failover, a brief overload. Trying again a moment later often succeeds. Retry is the pattern of trying again on purpose: only for the right errors, after a growing, randomised delay, and only while you can afford the extra load.

**The everyday analogy:** a radio station opens its phone lines for a competition at 9:00. If everyone who gets a busy tone redials instantly, the lines stay jammed forever. If everyone waits a random few seconds, then a longer random wait after the next busy tone, and gives up after three tries, the calls spread out and the lines clear. The **growing** wait is exponential backoff. The **random** part is jitter. Giving up is the retry limit. And if the station could say "only one in ten callers may redial", that would be a **retry budget**.

The formula, full jitter and the basic "retry this, not that" table are already well covered on this site, so here they are in one sentence: wait a random time between zero and `min(cap, base × 2^attempt)`, retry only transient failures, and only operations that are idempotent or carry an idempotency key.

> 🔗 **Deep dive:** Already covered in detail in [System Design · Ch 8 · Rate limiting and fault tolerance — Retries done right: backoff, jitter and budgets](#sd-resilience/h-retries-done-right-backoff-jitter-and-budgets), with the retry-everything multiplication in [Services · Ch 5 · Idempotency, retries and sagas — Retries done right](#services-resilience/h-retries-done-right).

This chapter goes three levels deeper: **retry budgets** as an implementable mechanism, **idempotency boundaries** that decide where a retry may live, and **retry storms** as a failure mode that outlives its cause.

#### Deeper 1: retry budgets, made concrete

A retry **limit** ("at most 2 retries") bounds the damage per request. It doesn't bound the damage per **second**. When every request fails, a limit of 2 still triples your traffic, exactly as at 10:07.

A retry **budget** bounds the total: "retries may add at most 10% to our normal traffic to ShipWise". Two proven shapes exist:

| Shape | How it works | Where it comes from |
|---|---|---|
| **Token bucket** | Each original request deposits a fraction of a token (say 0.1). Each retry withdraws a whole token. No token, no retry. A small cap allows short bursts. | Twitter's Finagle `RetryBudget`; gRPC's retry throttling works on the same idea |
| **Ratio window** | Count requests and retries over the last 10 seconds. Allow a retry only while retries are under 10% of requests. | Common in service meshes and in the Google SRE book's guidance on retries |

When ShipWise is healthy, almost nothing fails, the bucket stays full, and occasional blips are retried as before. When ShipWise is sick, the bucket drains within seconds and retries stop. Your extra load is capped at about 10%, no matter how many requests fail.

> **Aha!** A retry limit protects the **user** from waiting forever. A retry budget protects the **dependency** from you. You need both, and only the budget would have stopped 10:07.

#### Deeper 2: idempotency boundaries decide where retries may live

A retry is only safe inside a boundary where **repeating the operation can't change the outcome**. That boundary is set by whoever owns the idempotency guarantee, so it's a design decision, not a library setting.

For ShipWise, the three operations fall into three different boxes:

| Operation | Side effect | Idempotent? | Where the retry may live |
|---|---|---|---|
| `POST /v2/rates` (freight quote) | None: it's a calculation | Yes, by nature (despite the `POST`) | The HTTP client pipeline, with a budget |
| `POST /v2/shipments` (book a pickup) | Books a truck and costs money | Only with ShipWise's `Idempotency-Key` header | The Service Bus consumer that books it, keyed on the order and consignment |
| `GET /v2/tracking/{id}` | None | Yes | The HTTP client pipeline, or not at all (it's refreshed every few minutes anyway) |

**The rule:** retry the **smallest unit you can prove is idempotent**, at the layer that **owns the key**. For booking a shipment, that's not the HTTP call in isolation. It's the "book shipment for consignment C of order O" step, whose idempotency key is derived from `O` and `C`. Retrying the HTTP call without the key could book two trucks. Retrying the whole saga step with the key is safe at any layer that passes the key along.

> 🔗 **Deep dive:** How an idempotency key works end to end is covered in [Services · Ch 5 · Idempotency, retries and sagas — How an idempotency key works](#services-resilience/h-how-an-idempotency-key-works), and the rules for choosing keys in [Messaging · Ch 2 · Delivery, ordering and idempotency — The rules for idempotency keys](#messaging-delivery/h-the-rules-for-idempotency-keys).

#### Deeper 3: retry storms outlive their cause

Here's what puzzled Himani: ShipWise recovered at 10:41, so why was checkout down until 11:05?

Because retries had pushed NexusCommerce into a **metastable failure**: a bad state that keeps itself going after the trigger is gone. Researchers (Bronson and colleagues, "Metastable Failures in Distributed Systems", HotOS 2021) describe the pattern: a trigger (ShipWise slows down) pushes the system into overload, and a **sustaining effect** (here, retries plus queued zombie work plus restarts) keeps it overloaded even after the trigger disappears. The fix is never "wait for the dependency". It's to remove the sustaining effect: stop retrying, shed the queue, or switch off the feature.

The two ways a failing call can play out:

```mermaid
sequenceDiagram
    participant B as Buyer
    participant O as Orders API
    participant S as ShipWise
    Note over O,S: Naive loop, three immediate attempts, 100 s timeout
    B->>O: Quote my basket
    O->>S: Attempt 1
    Note over S: Slow, 30 s, then 504
    O->>S: Attempt 2, immediately
    Note over S: Already overloaded, slower still
    O->>S: Attempt 3, immediately
    S-->>O: 429, our rate limit is spent
    O-->>B: Error after about 90 s
    Note over B: Buyer gave up at 15 s and pressed refresh
    B->>O: Quote my basket again
    Note over O,S: One buyer click became six ShipWise calls
```

And with a timeout, backoff, jitter and a budget:

```mermaid
sequenceDiagram
    participant B as Buyer
    participant O as Orders API
    participant R as Retry budget
    participant S as ShipWise
    B->>O: Quote my basket
    O->>S: Attempt 1, 1.2 s attempt timeout
    S--xO: Timeout
    O->>R: May I retry
    R-->>O: Yes, one token spent
    Note over O: Wait a random 0 to 400 ms
    O->>S: Attempt 2
    S--xO: Timeout
    O->>R: May I retry
    R-->>O: No, budget empty
    O-->>B: Estimated freight from the contract rate card, within 3 s
    Note over S: ShipWise sees at most about 1.1x normal traffic
```

> 🔗 **Deep dive:** The arithmetic of multiplying retries across layers is in [Messaging · Ch 8 · Poison messages, DLQs and sagas — Retry budgets: the multiplication nobody does](#messaging-failures/h-retry-budgets-the-multiplication-nobody-does) and [System Design · Ch 8 · Rate limiting and fault tolerance — How bad is a retry storm?](#sd-resilience/h-how-bad-is-a-retry-storm).

**The retry algorithm NexusCommerce adopted, in plain words:**

1. **Classify** the outcome: transient (timeout, connection failure, `408`, `429`, `502`, `503`, `504`) or permanent (other `4xx`, validation and business errors).
2. If it's permanent, **stop**. Return the error.
3. If the operation isn't inside an **idempotency boundary**, stop, even if the error looks transient.
4. Ask the **retry budget** for a token. If there isn't one, stop.
5. If the server sent **`Retry-After`**, wait at least that long. Otherwise wait a **full-jitter** exponential delay, capped.
6. If the remaining **total budget** can't fit the delay plus one more attempt, stop now rather than wasting the delay.
7. Try again, up to the **retry limit**, then stop.

Here's the same algorithm as a decision you can pin above your desk:

```mermaid
flowchart TB
    F["A call failed"] --> T{"Transient?"}
    T -->|"no: 400, 404, 409, validation"| STOP["Return the error"]
    T -->|"yes"| I{"Inside an idempotency boundary?"}
    I -->|"no key, side effects"| STOP
    I -->|"yes"| BUD{"Budget token available?"}
    BUD -->|"no"| STOP
    BUD -->|"yes"| TIME{"Enough total time left<br/>for a delay and an attempt?"}
    TIME -->|"no"| STOP
    TIME -->|"yes"| WAIT["Wait for Retry-After<br/>or full-jitter backoff"]
    WAIT --> AGAIN["Retry, up to the limit"]
```

### Pattern boundaries

| | Details |
|---|---|
| **When to use it** | Transient faults on idempotent or keyed operations: network blips, failovers, `429` and `503` with `Retry-After`. Calls where a short delay is acceptable to the user. Message consumers, where the broker's redelivery is the retry. |
| **When NOT to use it** | Permanent errors. Non-idempotent operations without a key. Overload you caused yourself (retrying makes it worse). User-facing calls with no time left in the budget. More than one layer of the same call path. |
| **Hard boundaries** | Retries multiply across layers. A retry can succeed **after** the user has given up (zombie work). Retries hide flakiness from dashboards unless you emit metrics on them. A retry against a different replica may read stale data. |

**Over-engineering traps:**

- **Retrying everything everywhere** "to be safe". Each layer feels responsible; together they build a storm.
- **Elaborate retry schedules** (7 attempts over 5 minutes) on a user-facing call. A buyer won't wait 5 minutes. Long schedules belong in message consumers ([Messaging · Ch 8 · Poison messages, DLQs and sagas — The three-tier retry pattern](#messaging-failures/h-the-three-tier-retry-pattern)).
- **Retrying inside a database transaction**, holding locks across the backoff.

**Trade-offs and costs:**

- Every retry adds latency to the unlucky request, even when it succeeds.
- Retries make success rates look better while the dependency gets worse. Always record **attempts**, not just outcomes.
- Budgets mean that during a real outage, some requests that **would** have succeeded on retry fail instead. That's the deal: a few extra failures in exchange for not knocking the dependency over.

> **Boundary check:** retries are for faults that go away by themselves. If the fault is overload, retries are the overload.

### Monolith vs distributed

| | Inside one process | Across the network |
|---|---|---|
| **What fails transiently** | A deadlock victim, a lock timeout, an optimistic-concurrency conflict | Packets, connections, failovers, throttling, rolling deployments |
| **Typical retry** | Re-run the unit of work in a new transaction (EF Core's execution strategy for transient SQL errors does this) | HTTP pipeline retry, SDK retry, broker redelivery |
| **Idempotency** | The transaction rolls back, so repeating is naturally safe | Must be designed: keys, unique constraints, inbox tables |
| **Storm risk** | Low: one process, one retry layer | High: every hop can retry, and the counts multiply |

```mermaid
flowchart LR
    subgraph MONO["Monolith: one retry layer"]
        UW["Unit of work"] --> TX["SQL transaction<br/>rolled back on conflict"]
        TX -.->|"retry the whole unit"| UW
    end
    subgraph DIST["Distributed: many places that could retry"]
        BR["Browser"] --> GW["Gateway"]
        GW --> SVC["Orders API"]
        SVC --> SDK["Vendor SDK"]
        SDK --> DEP["ShipWise"]
    end
```

The distributed side has four places that **could** retry. The design decision is choosing exactly one per call path, and turning the others off deliberately.

### Azure and C# implementation

**The plan, in plain words:**

1. Write a small, thread-safe **retry budget** (token bucket) per dependency, registered as a singleton.
2. Add a Polly v8 **retry strategy** that classifies outcomes, consults the budget, honours `Retry-After`, and uses exponential backoff with jitter.
3. Put the ShipWise **booking** call behind an idempotency key, and move it off the checkout path into a Service Bus consumer, so its retry lives with the broker.
4. Configure the retry settings of **Azure SDK clients** once, and never wrap them in a second Polly retry.
5. Emit a metric for every retry, so the dashboards show the effort, not just the outcome.

The budget:

```csharp
// Resilience/RetryBudget.cs
// A token bucket for retries: each original request earns a little credit, each retry spends a whole token.
public sealed class RetryBudget(double maxTokens = 20, double depositPerRequest = 0.1)
{
    private readonly Lock _gate = new();
    private double _tokens = maxTokens;

    public void RecordRequest()
    {
        lock (_gate) _tokens = Math.Min(maxTokens, _tokens + depositPerRequest);
    }

    public bool TryAcquireRetry()
    {
        lock (_gate)
        {
            if (_tokens < 1) return false;
            _tokens -= 1;
            return true;
        }
    }
}
```

With `depositPerRequest = 0.1`, steady-state retries can't exceed about 10% of requests, and `maxTokens = 20` lets a quiet replica absorb a short burst of blips. Each replica enforces the same ratio on its own traffic, so the whole fleet stays near 10% without any shared state.

The classification, written once and used by the retry, the breaker and the fallback:

```csharp
// Resilience/ShipWiseFaults.cs
public static class ShipWiseFaults
{
    public static bool IsTransient(Outcome<HttpResponseMessage> outcome) => outcome switch
    {
        { Exception: HttpRequestException or TimeoutRejectedException } => true,
        { Result.StatusCode: HttpStatusCode.RequestTimeout          // 408
                          or HttpStatusCode.TooManyRequests         // 429
                          or HttpStatusCode.BadGateway              // 502
                          or HttpStatusCode.ServiceUnavailable      // 503
                          or HttpStatusCode.GatewayTimeout } => true, // 504
        _ => false
    };

    // The breaker should count "ShipWise is sick", never "we sent a bad request".
    public static bool CountsAgainstBreaker(Outcome<HttpResponseMessage> outcome) =>
        IsTransient(outcome) || outcome.Result?.StatusCode == HttpStatusCode.InternalServerError;
}
```

The retry strategy, as it appears inside the ShipWise rates pipeline (the full pipeline comes later):

```csharp
// Resilience/ShipWiseRetry.cs
public static class ShipWiseRetry
{
    public static HttpRetryStrategyOptions Create(RetryBudget budget, ResilienceMetrics metrics) => new()
    {
        MaxRetryAttempts = 2,                          // the limit: protects the buyer
        BackoffType = DelayBackoffType.Exponential,
        UseJitter = true,                              // spreads retries out
        Delay = TimeSpan.FromMilliseconds(200),
        MaxDelay = TimeSpan.FromSeconds(1),
        ShouldRetryAfterHeader = true,                 // honour 429 and 503 Retry-After (check the docs)
        ShouldHandle = args =>
        {
            if (args.AttemptNumber == 0) budget.RecordRequest();    // every original request earns credit
            bool retry = ShipWiseFaults.IsTransient(args.Outcome) && budget.TryAcquireRetry();
            return ValueTask.FromResult(retry);                     // the budget: protects ShipWise
        },
        OnRetry = args =>
        {
            metrics.RecordRetry("shipwise-rates", args.AttemptNumber);
            return default;
        }
    };
}
```

> **Watch out!** Check the exact option names (`ShouldRetryAfterHeader`, `MaxDelay`, `AttemptNumber`) against the `Microsoft.Extensions.Http.Resilience` and Polly versions you install; they've moved between minor versions. Also check whether your version evaluates `ShouldHandle` after the final attempt. If it does, the budget is charged for a retry that never happens, which errs on the safe side.

Booking a shipment never retries at the HTTP layer during checkout. A Service Bus consumer books it after the order is confirmed, with a key that makes repeats harmless:

```csharp
// Shipping/BookShipmentHandler.cs (a Service Bus consumer in the Fulfilment service)
public async Task HandleAsync(BookShipment command, CancellationToken ct)
{
    using var request = new HttpRequestMessage(HttpMethod.Post, "/v2/shipments")
    {
        Content = JsonContent.Create(ShipWiseMapper.ToBooking(command))
    };
    // Same order and consignment, same key: ShipWise returns the original booking on a repeat.
    request.Headers.Add("Idempotency-Key", $"{command.OrderId}:{command.ConsignmentId}");

    using var response = await _bookings.SendAsync(request, ct);
    response.EnsureSuccessStatusCode();   // a failure here goes back to the broker: its redelivery is the retry
}
```

The booking client's pipeline has timeouts and a circuit breaker, but **no retry strategy**: the broker's redelivery, with a delay and a dead-letter queue, already plays that role.

> 🔗 **Deep dive:** How the broker plays the retry role, with delayed retry and dead-lettering, is in [Messaging · Ch 8 · Poison messages, DLQs and sagas — The three-tier retry pattern](#messaging-failures/h-the-three-tier-retry-pattern).

Azure SDK clients already retry. Configure them **once** and don't wrap them in Polly:

```csharp
// Program.cs: Azure SDK clients have their own retry; configure it, don't stack another on top
builder.Services.AddAzureClients(clients =>
{
    clients.AddServiceBusClientWithNamespace(builder.Configuration["ServiceBus:Namespace"]!)
           .ConfigureOptions(o =>
           {
               o.RetryOptions.Mode = ServiceBusRetryMode.Exponential;
               o.RetryOptions.MaxRetries = 3;
               o.RetryOptions.TryTimeout = TimeSpan.FromSeconds(30);
           });
    clients.UseCredential(new DefaultAzureCredential());
});
```

> **Mini-challenge:** the TaxCalc client in the Invoicing service is an Azure Function calling TaxCalc through an `HttpClient` with a standard resilience handler (2 retries). The Function is triggered by a Service Bus message with `MaxDeliveryCount = 10`. When TaxCalc is down, how many calls can one message cause, and what would you change?

<details><summary>Answer</summary>

Each delivery makes up to 3 calls (1 + 2 retries), and the message is delivered up to 10 times: up to **30 calls per message**, all arriving within the lock periods, with no real backoff between deliveries. Pick one layer. Either keep the HTTP retries small and make the broker side use a delayed retry (reschedule the message with a growing delay and a lower delivery count), or drop the HTTP retry entirely and let the broker's delayed redelivery be the only retry. Add a consumer circuit breaker that **pauses** the processor while TaxCalc is down, so messages wait in the queue instead of burning their delivery count.

</details>

> 🔗 **Deep dive:** The consumer breaker that pauses the processor is built in [Messaging · Ch 8 · Poison messages, DLQs and sagas — Circuit breakers for consumers: pause, don't burn](#messaging-failures/h-circuit-breakers-for-consumers-pause-don-t-burn).

## Pattern: Circuit Breaker

### The core mechanics

**In plain English:** a circuit breaker watches the calls to one dependency. When too many of them fail, it **stops making the calls** for a while and fails them instantly instead. Then, carefully, it lets a trial call through to see whether the dependency has recovered.

**The everyday analogy:** a motorway closure sign. When a bridge ahead is blocked, the highway authority doesn't let every car drive twenty kilometres to discover it. It puts a "road closed" sign at the junction, and drivers take the diversion immediately (fail fast, use the fallback). After a while, a patrol car drives up to check the bridge (half-open). If it's clear, the sign comes down (closed). If not, the sign stays up for another while (open again).

Why does failing fast help, when the call was going to fail anyway?

- **It protects you.** An open breaker returns in microseconds, so threads, connections and bulkhead slots aren't held for 30 seconds each.
- **It protects the dependency.** A sick ShipWise trying to fail over doesn't need 540 calls a second from you while it does.
- **It gives the user an answer** sooner, usually the fallback.

**The algorithm, in plain words** (Polly v8's failure-ratio breaker):

1. **Closed:** let calls through. Record each outcome that counts (failures as defined by you) in a **sampling window** of, say, 30 seconds.
2. If at least **minimum throughput** calls were seen in the window, and the **failure ratio** is above the threshold (say 50%), **open** the breaker.
3. **Open:** reject every call instantly with a `BrokenCircuitException` for the **break duration** (say 20 seconds).
4. When the break duration ends, go **half-open**: allow a trial call through.
5. If the trial succeeds, **close** the breaker and reset the window. If it fails, **open** again, possibly for longer.
6. **Isolated** (manual): an operator can force the breaker open, for example during ShipWise's announced maintenance, until they close it again.

```mermaid
stateDiagram-v2
    state "Closed, calls flow, outcomes sampled" as Closed
    state "Open, calls rejected instantly" as Open
    state "Half-open, one trial call" as HalfOpen
    state "Isolated, held open by an operator" as Isolated
    [*] --> Closed
    Closed --> Open: failure ratio over 50 percent with at least 20 calls in 30 s
    Open --> HalfOpen: break duration of 20 s ends
    HalfOpen --> Closed: trial call succeeds
    HalfOpen --> Open: trial call fails, break may grow
    Closed --> Isolated: operator isolates for maintenance
    Open --> Isolated: operator isolates
    Isolated --> Closed: operator closes
    note right of Open
        The fallback answers every call
        No threads wait on ShipWise
    end note
```

> 🔗 **Deep dive:** The basic three states and a tuning table are covered in [System Design · Ch 8 · Rate limiting and fault tolerance — Circuit breakers](#sd-resilience/h-circuit-breakers) and [Services · Ch 5 · Idempotency, retries and sagas — Circuit breakers: the fuse box](#services-resilience/h-circuit-breakers-the-fuse-box). Here we go into sampling windows, per-dependency scoping and the breakers that never close.

#### Sampling windows, and the maths of many replicas

A breaker doesn't see "ShipWise". It sees **the calls made by one replica** through **one pipeline instance**. That has a consequence that's easy to miss:

| Situation | Calls per replica per 30 s window | `MinimumThroughput = 20` |
|---|---|---|
| Monday peak, 12 replicas, 180 calls/s | about 450 | Breaker can open within seconds |
| Tuesday afternoon, 12 replicas, 30 calls/s | about 75 | Fine |
| Peak after scaling out to 40 replicas | about 135 | Fine |
| Saturday night, 4 replicas, 2 calls/s | about 15 | **Never opens**: below the minimum |

On Saturday night, the breaker can't open, because it never collects enough evidence. That's acceptable only because the **timeout** and the **bulkhead** still protect each replica. A breaker is the third line of defence, not the first.

Polly v8 keeps its health statistics in time buckets inside the sampling duration, so old outcomes roll out of the window smoothly. The standard handler also validates that the sampling duration is at least twice the attempt timeout, so a window can always contain complete attempts. Check the docs for the exact rule in your version.

> **Watch out!** Don't try to fix low per-replica traffic with a **distributed** breaker that shares state through Redis. You'd add a network dependency to the thing that protects you from network dependencies. Accept that quiet replicas rely on timeouts and bulkheads, or lower the minimum throughput for that dependency.

#### How wide should one breaker be?

A breaker should cover exactly one **failure domain**: a set of calls that tend to fail together. Too wide, and one broken endpoint cuts off healthy ones. Too narrow, and the breaker never sees enough calls.

```mermaid
flowchart TB
    subgraph ORD["Orders and Fulfilment services"]
        R["Rates pipeline<br/>breaker A"]
        BK["Bookings pipeline<br/>breaker B"]
        TR["Tracking pipeline<br/>breaker C"]
        SUP["Supplier stock APIs<br/>one breaker per supplier host"]
    end
    R --> SWR["ShipWise rates cluster"]
    BK --> SWB["ShipWise bookings cluster"]
    TR --> SWT["ShipWise tracking cache"]
    SUP --> S1["Prerna's paint stock API"]
    SUP --> S2["Tools distributor stock API"]
    SUP --> S3["Timber merchant stock API"]
```

- **Per dependency, at minimum.** ShipWise and TaxCalc never share a breaker.
- **Per endpoint group** when the vendor's endpoints fail independently. ShipWise rates and bookings run on different clusters, so one can be down while the other is fine.
- **Per host (authority)** when you call many instances of "the same" API. Larger suppliers expose their own stock APIs. One timber merchant's broken server mustn't open the breaker for Prerna's paint stock. `Microsoft.Extensions.Http.Resilience` can create a separate pipeline instance, and therefore a separate breaker, per authority (scheme, host and port).
- **Not per tenant**, usually. Buyers don't make ShipWise fail. The exception is when a dependency really is per tenant, like the supplier stock APIs above, where "tenant" and "host" are the same thing.

#### Breakers that never close (and never open)

These are the classic ways a breaker misbehaves:

| Symptom | Cause | Fix |
|---|---|---|
| **Never closes** after the dependency recovers | The trial call hits a cold path and exceeds the attempt timeout | Give the trial call a forgiving timeout, or judge a small batch of trials |
| **Never closes** | The breaker counts `400` responses from one buyer's malformed address, which fails forever | Only count failures that mean "the dependency is sick" |
| **Flaps** open and closed every 20 seconds | Break duration too short for the dependency's recovery time | Grow the break duration on repeated failures, with a cap |
| **Never opens** | Minimum throughput higher than per-replica traffic | Size it per replica, not for the fleet |
| **Opens for healthy endpoints** | One breaker shared across endpoints or hosts | Scope breakers to failure domains |

> **Production war story:** the classic "breaker that never closed", where a single slow trial call kept reopening the breaker for 40 minutes, is told in [System Design · Ch 8 · Rate limiting and fault tolerance — Production war stories](#sd-resilience/h-production-war-stories). NexusCommerce read it the week after the incident, and it's why every trial call now has its own, more forgiving timeout.

### Pattern boundaries

| | Details |
|---|---|
| **When to use it** | Any remote dependency with enough traffic to judge, where failing fast is better than waiting: vendor APIs (ShipWise, TaxCalc, PayRail), internal services, supplier stock APIs. Consumers of a queue whose downstream can go down (pause the processor). |
| **When NOT to use it** | Very low-traffic calls (the breaker can't gather evidence; rely on timeouts). Calls with no meaningful alternative **and** no cost to waiting, like a nightly batch that should just retry later. Around your own primary database, where "open" means "the whole service is down anyway": use timeouts and connection-pool limits instead. |
| **Hard boundaries** | Breaker state is per replica, not global. An open breaker with no fallback just produces **faster errors**. Breakers trip on partial outages and cut off the healthy part. Wrongly scoped breakers create outages that didn't exist. |

**Over-engineering traps:**

- **A breaker on every method call**, including in-process ones. A breaker needs a failure domain on the other side of a network.
- **Sharing breaker state across replicas** through a cache.
- **Wiring breaker state into health probes.** If the ShipWise breaker is open and your readiness probe reports "unhealthy", Container Apps pulls every replica out of rotation, and a ShipWise outage becomes a full NexusCommerce outage. Health endpoints should report **your** health. [Chapter 12](#dp-ops-security) covers health endpoint monitoring properly.

**Trade-offs and costs:**

- Breakers trade a little availability during recovery (some calls rejected that would have worked) for a lot of stability during failure.
- Tuning is real work, and it changes as traffic changes. Treat the settings as configuration, not constants.
- Every breaker needs an owner, a dashboard and an alert. A breaker that opens silently hides an outage.

> **Boundary check:** a circuit breaker decides **whether** to call. It never decides **what the user sees** when it doesn't. That's the fallback's job, and without one, a breaker only makes failure faster.

### Monolith vs distributed

| | Inside one process | Across the network |
|---|---|---|
| **Is a breaker useful?** | Rarely. In-process code doesn't "go down" separately, and a crash takes the process with it. | Yes, for every important remote dependency. |
| **Where it does appear** | Around a shared, slow resource such as a file share or a legacy COM component | Per dependency, per endpoint group, or per host |
| **Where the state lives** | One instance, so the breaker sees all traffic | One per replica, each with partial evidence |
| **What "open" protects** | The process's threads | Threads, connections, bulkhead slots, and the dependency itself |

The year-1 monolith called LedgerPro, the legacy ERP, through a SOAP client in the same process. Even there, Kailash Gupta wrapped it in a breaker, because LedgerPro was a remote system all along, just one the monolith reached directly. The lesson: the question isn't "monolith or microservices?" but "is there a network and a separate failure domain on the other side?"

### Azure and C# implementation

**The plan, in plain words:**

1. Add a **failure-ratio breaker** to each ShipWise pipeline, counting only failures that mean "ShipWise is sick".
2. Scope it: one pipeline per endpoint group, and **per authority** for supplier stock APIs.
3. Expose a **state provider** for dashboards and fallbacks, and a **manual control** so on-call can isolate ShipWise during announced maintenance.
4. Log and count every **transition** (opened, half-opened, closed) and alert on "open for more than 2 minutes".
5. Keep breaker state **out** of liveness and readiness probes.

```csharp
// Resilience/ShipWiseBreaker.cs
public static class ShipWiseBreaker
{
    public static HttpCircuitBreakerStrategyOptions Create(
        CircuitBreakerStateProvider state,
        CircuitBreakerManualControl manual,
        ILogger logger) => new()
    {
        FailureRatio = 0.5,                                  // half the sampled calls are failing
        MinimumThroughput = 20,                              // per replica, per 30 s window
        SamplingDuration = TimeSpan.FromSeconds(30),
        BreakDuration = TimeSpan.FromSeconds(20),
        ShouldHandle = args => ValueTask.FromResult(ShipWiseFaults.CountsAgainstBreaker(args.Outcome)),
        StateProvider = state,                               // read-only view of the current state
        ManualControl = manual,                              // isolate or close by hand
        OnOpened = args =>
        {
            logger.LogWarning("ShipWise breaker opened for {Duration}; manual: {IsManual}",
                args.BreakDuration, args.IsManual);
            return default;
        },
        OnClosed = args =>
        {
            logger.LogInformation("ShipWise breaker closed");
            return default;
        }
    };
}
```

Polly v8 also lets you compute the break duration per opening with `BreakDurationGenerator`, which NexusCommerce uses to grow the break from 20 seconds to a cap of 2 minutes on repeated failed trials. The arguments it receives have changed between versions, so check the docs before copying anyone's code, including this chapter's.

The manual switch, for on-call, behind an authorisation policy:

```csharp
// Program.cs (Orders API): operator controls for the ShipWise breaker
builder.Services.AddKeyedSingleton<CircuitBreakerStateProvider>("shipwise-rates");
builder.Services.AddKeyedSingleton<CircuitBreakerManualControl>("shipwise-rates");

app.MapPost("/ops/breakers/shipwise-rates/isolate",
        async ([FromKeyedServices("shipwise-rates")] CircuitBreakerManualControl control) =>
        {
            await control.IsolateAsync();   // every call now gets the fallback, ShipWise sees nothing
            return Results.NoContent();
        })
   .RequireAuthorization("sre-on-call");

app.MapPost("/ops/breakers/shipwise-rates/close",
        async ([FromKeyedServices("shipwise-rates")] CircuitBreakerManualControl control) =>
        {
            await control.CloseAsync();
            return Results.NoContent();
        })
   .RequireAuthorization("sre-on-call");
```

> **Watch out!** A manual control is per **process**. Isolating through one replica's endpoint isolates one replica. NexusCommerce drives the switch from a feature flag in **App Configuration**, which every replica watches, and the endpoint above is only for testing a single replica. [Chapter 12](#dp-ops-security) covers the external configuration store.

Supplier stock APIs get one breaker per host, from a single registration:

```csharp
// Program.cs (Inventory service): one pipeline instance, and so one breaker, per supplier host
builder.Services.AddHttpClient<SupplierStockClient>()
    .AddResilienceHandler("supplier-stock", pipeline =>
    {
        pipeline.AddTimeout(TimeSpan.FromSeconds(3));
        pipeline.AddCircuitBreaker(new HttpCircuitBreakerStrategyOptions
        {
            FailureRatio = 0.5,
            MinimumThroughput = 10,
            SamplingDuration = TimeSpan.FromSeconds(60),
            BreakDuration = TimeSpan.FromSeconds(60)
        });
        pipeline.AddTimeout(TimeSpan.FromSeconds(1));
    })
    .SelectPipelineByAuthority();   // a timber merchant's outage can't open Prerna's breaker (check the docs)
```

**Azure configuration that goes with it:**

- **Application Insights** receives breaker transitions as logs and Polly's metrics (wiring shown in the combined section). An Azure Monitor alert fires when `OnCircuitOpened` events for a pipeline exceed zero for 2 consecutive minutes.
- **App Configuration** holds the thresholds and the "isolate ShipWise" flag, so on-call can tune without a deployment.
- **Container Apps** health probes call a `/healthz/live` endpoint that checks only the process itself. ShipWise appears on a **dependency dashboard**, never in a probe.

> **Mini-challenge:** after the fix, the ShipWise rates breaker opens every Monday at 09:00 for about 20 seconds and then closes. ShipWise's own dashboards show nothing wrong. What's the most likely cause, and what would you check first?

<details><summary>Answer</summary>

At 09:00 Monday, traffic jumps and new replicas scale out. Two likely causes: **cold connections** (the first calls from new replicas pay for DNS, TCP and TLS setup, and some exceed the 1.2-second attempt timeout), or a **burst** that briefly exceeds ShipWise's contracted rate limit, returning `429`s that the breaker counts. Check the breaker's opening events against replica start times and against `429` counts. Fixes: pre-warm connections on startup, keep `PooledConnectionLifetime` reasonable, give new replicas a slightly more forgiving attempt timeout, and decide whether `429` should count toward the breaker or be handled by the retry with `Retry-After` alone.

</details>

## Pattern: Bulkhead

### The core mechanics

**In plain English:** a bulkhead gives each dependency, workload or tenant its **own limited share** of your resources, so one of them can only exhaust its own share. When the share is full, extra work is rejected **immediately**, instead of queuing until everything drowns.

**The everyday analogy:** a supermarket with separate tills. If one till's card reader dies and its queue grows to the door, the other tills keep serving. The **express lane** for ten items or fewer is a bulkhead too: a single customer with three overflowing trolleys can't block everyone buying a pint of milk. NexusCommerce has its own version of that trolley customer: Trisha's 400-store replenishment.

At 10:03, every request on a replica shared one thread pool, so ShipWise's slowness drained capacity from search and order history too. A bulkhead would have capped ShipWise's share: "at most 24 ShipWise rate calls in flight per replica. The 25th fails fast and gets the fallback."

**The kinds of bulkhead, from lightest to strongest:**

| Kind | What it isolates | NexusCommerce example |
|---|---|---|
| **Concurrency limit** | In-flight calls to one dependency | 24 ShipWise rate calls per replica, no queue |
| **Connection pool** | Sockets to one host | A separate `SocketsHttpHandler` per named client |
| **Thread-pool isolation** | Threads per dependency (Hystrix's classic model) | Rarely needed in async .NET: concurrency limits do the job without dedicated threads |
| **Partition isolation** | Queues, topics or database containers per workload | A separate Service Bus queue for bulk EDI orders |
| **Deployment isolation** | Whole processes and their scaling | Checkout and order history as separate container apps |
| **Per-tenant isolation** | A share of capacity per customer | Each buyer limited to a fair number of concurrent checkouts |
| **Stamp isolation** | Whole copies of the platform | Deployment stamps, in [Chapter 11](#dp-geode-stamps) |

**The algorithm, in plain words:**

1. List the things that can **exhaust** a shared resource: dependencies, workloads, tenants.
2. For each, decide the resource it may use: permits, connections, replicas, a queue.
3. **Size** each compartment from Little's Law: peak throughput × healthy p99 latency × headroom.
4. When a compartment is full, **reject immediately** (no queue, or a very short one) and use the fallback.
5. **Measure** rejections per compartment. Rejections when the dependency is healthy mean the compartment is too small.
6. Revisit sizes whenever traffic or latency changes.

**Sizing ShipWise's compartment:**

```text
Peak rate calls per replica     = 180 per second / 12 replicas = 15 per second
Healthy p99 latency             = 0.45 s
Calls in flight when healthy    = 15 x 0.45 = about 7
With 3x headroom for bursts     = about 21, round to 24 permits per replica

During the brownout (30 s)      = 15 x 30 = 450 would be in flight
With the bulkhead               = 24 in flight, the other 426 get the fallback in microseconds
```

```mermaid
flowchart TB
    IN["Incoming requests on one Orders replica"] --> RQ["Checkout quote"]
    IN --> HQ["Order history"]
    IN --> CQ["Catalogue search"]
    RQ --> BH{"ShipWise compartment<br/>24 permits, no queue"}
    BH -->|"permit granted"| SW["ShipWise rates"]
    BH -->|"full: reject now"| FB["Fallback quote<br/>contract rate card"]
    HQ --> DB["Azure SQL Database<br/>its own pool"]
    CQ --> RED["Azure Managed Redis<br/>its own pool"]
```

#### Per-tenant bulkheads

Not every noisy neighbour is a dependency. On Monday mornings, Trisha's procurement team submits **EDI bulk orders**: hundreds of store orders in one file, each with dozens of lines. Before year 3, those orders went through the same queue and workers as everyone else's, so a small buyer's single order could wait 20 minutes behind Trisha's batch.

Two bulkheads fix that, at two levels:

- **At the API:** each buyer gets a fair number of concurrent checkout requests, partitioned by buyer, with larger allowances for larger contract tiers. A buyer over their share gets `429` with `Retry-After`, while everyone else is unaffected.
- **In the pipeline:** bulk EDI orders go to their **own Service Bus queue**, processed by their **own** container app with its own scale limit, so they can never take more than their compartment of workers or database connections.

> 🔗 **Deep dive:** Per-key limiting algorithms (token bucket, sliding window) and where to apply them are covered in [System Design · Ch 8 · Rate limiting and fault tolerance — What to limit by](#sd-resilience/h-what-to-limit-by). A per-tenant bulkhead is the **concurrency** cousin of a per-tenant rate limit: it caps how much is in flight, not how much arrives per second.

### Pattern boundaries

| | Details |
|---|---|
| **When to use it** | A service calls several dependencies with different reliability. Mixed workloads with different priorities share a process. One tenant can generate far more work than others. Any shared resource (threads, connections, workers, database connections) that one consumer could drain. |
| **When NOT to use it** | Tiny services with one dependency, where splitting capacity just wastes it. As a substitute for timeouts: a compartment whose slots are each held for 30 seconds is still a jam, just a smaller one. As a substitute for capacity: if every compartment is full on a normal day, you need more capacity, not more compartments. |
| **Hard boundaries** | Compartments that are too small reject healthy traffic. Too many compartments leave capacity idle in one while another is full. A bulkhead upstream doesn't help if every compartment shares one database downstream. Queues inside a bulkhead just move the waiting somewhere else. |

**Over-engineering traps:**

- **A bulkhead per endpoint**, each with a hand-tuned number nobody remembers the reason for.
- **Generous queues** (`queueLimit: 1000`) "so nothing gets rejected". The queue becomes the place where requests wait 30 seconds before failing anyway.
- **Bulkheads with no metrics.** You can't tell "too small" from "working as intended" without counting rejections and comparing them to the dependency's health.

**Trade-offs and costs:**

- Isolation costs **utilisation**: spare permits in ShipWise's compartment can't help catalogue search.
- Deployment and partition bulkheads cost **operations**: more container apps, more queues, more dashboards.
- Per-tenant bulkheads need a **fairness policy** that product owners agree to. Lavanya decides who gets bigger compartments, not the SRE team.

> **Watch out!** `SocketsHttpHandler.MaxConnectionsPerServer` on its own is **not** a bulkhead. When the connections are all busy, extra requests wait in the handler's internal queue until a connection frees up or a timeout fires. That's a queue, not a wall. Put a concurrency limiter with no queue in front of it to fail fast.

> **Boundary check:** a bulkhead limits how much of **you** a problem can consume. It doesn't make the problem smaller, and a compartment sized for a quiet week will reject your busiest Monday.

### Monolith vs distributed

| | Inside one process | Across the network |
|---|---|---|
| **Compartments** | `SemaphoreSlim` per module, separate `Channel` queues, dedicated background workers | Per-client pools and limiters, separate queues, separate container apps, separate stamps |
| **What still leaks** | One thread pool, one GC heap, one CPU: a memory leak in one module still sinks the ship | Shared databases, shared brokers and shared quotas downstream |
| **Strongest option** | Separate hosted services with separate limits | Separate deployments with independent scaling |
| **Per-tenant** | Partitioned limiters keyed by tenant | Partitioned limiters, dedicated queues for big tenants, stamps |

In the year-1 monolith, the only real bulkhead available was a semaphore around each remote client. In year 3, NexusCommerce can split order history into its own container app, which gives it its own replicas, threads and connection pools. That's the strongest compartment short of a separate stamp, and it's why order history kept working in the next ShipWise brownout.

### Azure and C# implementation

**The plan, in plain words:**

1. Give each dependency its **own named or typed `HttpClient`**, and so its own connection pool.
2. Put a **concurrency limiter with no queue** in each dependency's pipeline, sized from Little's Law.
3. Add a **partitioned concurrency limiter** on inbound checkout requests, keyed by buyer.
4. Move **order history** into its own container app, and **bulk EDI orders** to their own queue and worker.
5. Count rejections per compartment in Application Insights, and alert when rejections rise while the dependency is healthy.

The outbound compartment, inside the ShipWise rates pipeline:

```csharp
// Inside AddResilienceHandler("shipwise-rates", ...) — full pipeline later in the chapter
pipeline.AddConcurrencyLimiter(permitLimit: 24, queueLimit: 0);   // the 25th call fails fast
```

When the limiter rejects a call, Polly throws a `RateLimiterRejectedException`. The fallback treats it exactly like an open breaker.

The inbound, per-buyer compartment uses ASP.NET Core's rate limiting middleware with a partitioned concurrency limiter:

```csharp
// Program.cs (Orders API): a fair share of concurrent checkouts per buyer
builder.Services.AddRateLimiter(options =>
{
    options.RejectionStatusCode = StatusCodes.Status429TooManyRequests;
    options.OnRejected = (context, _) =>
    {
        context.HttpContext.Response.Headers.RetryAfter = "2";
        return ValueTask.CompletedTask;
    };

    options.AddPolicy("checkout-per-buyer", http =>
    {
        string buyerId = http.User.FindFirst("buyer_id")?.Value ?? "anonymous";
        int permits = http.User.FindFirst("contract_tier")?.Value switch
        {
            "national" => 60,     // Trisha's tier: a bigger compartment, still a compartment
            "regional" => 25,
            _          => 10
        };
        return RateLimitPartition.GetConcurrencyLimiter(buyerId, _ => new ConcurrencyLimiterOptions
        {
            PermitLimit = permits,
            QueueLimit = 0
        });
    });
});

app.UseRateLimiter();
app.MapPost("/checkout/{basketId}/confirm", ConfirmCheckout).RequireRateLimiting("checkout-per-buyer");
```

The deployment and partition compartments are infrastructure. Order history moves to its own container app, and bulk EDI orders get a dedicated queue and a worker with a hard ceiling on replicas:

```bicep
// orders-apps.bicep (excerpt): two compartments that can't starve each other
resource ordersHistory 'Microsoft.App/containerApps@2024-03-01' = {
  name: 'orders-history'
  location: location
  properties: {
    environmentId: environmentId
    template: {
      containers: [ { name: 'api', image: historyImage } ]
      scale: {
        minReplicas: 2
        maxReplicas: 10
        rules: [ { name: 'http', http: { metadata: { concurrentRequests: '60' } } } ]
      }
    }
  }
}

resource ediBulkWorker 'Microsoft.App/containerApps@2024-03-01' = {
  name: 'orders-edi-bulk-worker'
  location: location
  properties: {
    environmentId: environmentId
    template: {
      containers: [ { name: 'worker', image: ediWorkerImage } ]
      scale: {
        minReplicas: 0
        maxReplicas: 4          // the compartment: bulk orders never get more than 4 workers
        rules: [ {
          name: 'edi-queue'
          custom: {
            type: 'azure-servicebus'
            metadata: { queueName: 'orders-edi-bulk', messageCount: '50', namespace: serviceBusNamespace }
            identity: 'system'
          }
        } ]
      }
    }
  }
}
```

> **Watch out!** Check the current Container Apps API version and the KEDA Service Bus scaler's metadata names (and how managed identity is wired for scale rules) before copying the Bicep. The shape is stable; the property names occasionally move.

> 🔗 **Deep dive:** How KEDA scales consumers from queue length, and where the real ceilings sit, is covered in [Messaging · Ch 9 · Dapr, KEDA and cloud-native consumers — KEDA: a thermostat that reads the queue](#messaging-dapr-keda/h-keda-a-thermostat-that-reads-the-queue).

## Pattern: Fallback

### The core mechanics

**In plain English:** a fallback is the answer you give when the real answer isn't available: a cached value, a default, a smaller feature, or a clear "not right now". It's decided **in advance**, by the people who own the business meaning, not invented by the code at 10:07.

**The everyday analogy:** a restaurant whose card machine is down. The good ones have a plan ("cash, or we'll take your number and charge you tomorrow") and tell you before you order. The bad ones discover the problem at the till and make something up.

**The algorithm, in plain words:**

1. For each dependency call, ask the domain expert: "When this is unavailable, what is **true enough** to show, and what must we never pretend?"
2. Write the fallback where the **business meaning** lives (the domain service), not in the HTTP layer.
3. Trigger it on the "can't get a real answer" outcomes: open breaker, full bulkhead, timeout, exhausted retries.
4. **Label** degraded answers in the response, so the UI and downstream code can tell them apart.
5. Record every fallback as a metric, and test it in game days.

```mermaid
flowchart LR
    Q["Quote request"] --> P{"ShipWise pipeline"}
    P -->|"live answer"| LIVE["Live freight quote"]
    P -->|"breaker open, bulkhead full,<br/>timeout or retries spent"| FB{"Fallback"}
    FB --> RC["Contract rate card estimate<br/>labelled as an estimate"]
    RC --> UI["Buyer sees: estimated freight,<br/>confirmed at dispatch"]
```

For freight quotes, Lavanya Kamath's rule is precise: "Use the **contract rate card** for the buyer's tier and the consignment's weight band, label it as an estimate, and if the confirmed freight at dispatch is higher, we absorb the difference up to an agreed cap." Himani agreed the cap. That's a fallback with an owner.

### Pattern boundaries

| | Details |
|---|---|
| **When to use it** | Read-mostly features with a meaningful degraded answer: freight estimates, recommendations, stock badges, "frequently bought together". Any feature where "something reasonable now" beats "the exact answer in 30 seconds". |
| **When NOT to use it** | Money movement and credit decisions. PayRail failing means "payment not taken", never "assume it worked". Anything where a wrong answer is worse than no answer. |
| **Hard boundaries** | A fallback **that lies** is worse than an error: a stale price presented as current, a default credit limit presented as real. Untested fallbacks fail exactly when needed. Fallbacks that call another fragile dependency just move the outage. |

> **Boundary check:** a fallback must be honest about being a fallback. If the buyer, the invoice or the next service can't tell a degraded answer from a real one, you haven't built a fallback, you've built a bug.

### Monolith vs distributed

| | Inside one process | Across the network |
|---|---|---|
| **Typical trigger** | An exception from a module | Open breaker, full bulkhead, timeout, retries spent |
| **Typical source** | Precomputed defaults, in-memory cache | A local cache, Azure Managed Redis, configuration, a static rate card |
| **Main risk** | Swallowing real bugs as "fallback" | Fallback depending on another remote call that's also down |

### Azure and C# implementation

**The plan:** a domain-level fallback around the HTTP pipeline, using Polly v8's fallback strategy so it composes with the rest; the rate card cached in memory and refreshed from **App Configuration** (it changes a few times a year), so the fallback has **no** remote dependency at the moment it's needed; and a feature flag that forces the fallback for game days.

```csharp
// Shipping/ShippingQuoteService.cs: the fallback lives where the business meaning lives
public sealed class ShippingQuoteService(
    ShipWiseRatesClient rates,
    ContractRateCards rateCards,              // in-memory, refreshed from App Configuration
    ResiliencePipelineProvider<string> pipelines)
{
    private static readonly ResiliencePropertyKey<Consignment> ConsignmentKey = new("consignment");

    public async Task<ShippingQuote> GetQuoteAsync(Consignment consignment, CancellationToken ct)
    {
        ResiliencePipeline<ShippingQuote> pipeline = pipelines.GetPipeline<ShippingQuote>("shipping-quote");
        ResilienceContext context = ResilienceContextPool.Shared.Get(ct);
        context.Properties.Set(ConsignmentKey, consignment);
        try
        {
            return await pipeline.ExecuteAsync(
                static async (ctx, state) => await state.GetRatesAsync(
                    ctx.Properties.GetValue(ConsignmentKey, null!), ctx.CancellationToken),
                context, rates);
        }
        finally
        {
            ResilienceContextPool.Shared.Return(context);
        }
    }
}

// Program.cs: the quote-level pipeline, registered once
builder.Services.AddResiliencePipeline<string, ShippingQuote>("shipping-quote", (pipeline, ctx) =>
{
    var rateCards = ctx.ServiceProvider.GetRequiredService<ContractRateCards>();
    pipeline.AddFallback(new FallbackStrategyOptions<ShippingQuote>
    {
        ShouldHandle = new PredicateBuilder<ShippingQuote>()
            .Handle<BrokenCircuitException>()          // breaker open or isolated
            .Handle<RateLimiterRejectedException>()    // bulkhead full
            .Handle<TimeoutRejectedException>()        // total budget spent
            .Handle<HttpRequestException>(),           // retries exhausted
        FallbackAction = args =>
        {
            Consignment c = args.Context.Properties.GetValue(ConsignmentKey, null!);
            ShippingQuote estimate = rateCards.Estimate(c) with { IsEstimate = true, Source = "contract-rate-card" };
            return Outcome.FromResultAsValueTask(estimate);
        }
    });
});
```

> **Watch out!** `ConsignmentKey` must be the same key instance in both places; in real code, put it in a small shared static class. The point of the pattern is the placement: the fallback wraps the domain call and returns a **labelled** `ShippingQuote`, rather than an HTTP handler fabricating a `200 OK` that every caller would mistake for ShipWise's answer.

> 🔗 **Deep dive:** Choosing degraded modes feature by feature is covered in [System Design · Ch 8 · Rate limiting and fault tolerance — Graceful degradation and fallbacks](#sd-resilience/h-graceful-degradation-and-fallbacks) and [Services · Ch 11 · Scale, reliability and cost — 9. Graceful degradation: bend, don't break](#services-scale/h-9-graceful-degradation-bend-don-t-break).

## Pattern: Hedging

### The core mechanics

**In plain English:** when a call is taking longer than it usually does, send a **second copy** to another replica or region, and use whichever answer arrives first. It fights the **slow tail** (the 1% of calls that hit a bad moment), not outages.

**The everyday analogy:** you're waiting for a lift that's taking far longer than usual. You also press the button for the lift on the other side of the lobby, and take whichever arrives first.

**The algorithm, in plain words:**

1. Send the request to the primary endpoint.
2. If no answer arrives by about the healthy **p95** latency, send a hedged copy to a second endpoint.
3. Use the first successful answer. **Cancel** the other.
4. Cap hedged attempts at one, and count them against the **retry budget**, so hedging can't double your load during an incident.

```mermaid
sequenceDiagram
    participant O as Orders API
    participant W as ShipWise west
    participant N as ShipWise north
    O->>W: Rates request
    Note over O: No answer after 600 ms, the healthy p95
    O->>N: Same request, hedged copy
    N-->>O: Quote in 210 ms
    O->>W: Cancel
    Note over O,N: About 5 percent of calls ever send a second copy
```

> 🔗 **Deep dive:** The tail-latency maths behind hedging ("The Tail at Scale") is covered in [System Design · Ch 8 · Rate limiting and fault tolerance — Hedged requests: taming tail latency](#sd-resilience/h-hedged-requests-taming-tail-latency).

### Pattern boundaries

| | Details |
|---|---|
| **When to use it** | Idempotent reads against replicated backends where p99 matters: freight quotes against ShipWise's two regions, catalogue reads against replicas. |
| **When NOT to use it** | Writes, bookings and payments (hedging a shipment booking books two trucks). A dependency that's **overloaded**, where a second copy adds to the problem. Single-endpoint dependencies, where the hedge hits the same sick server. |
| **Hard boundaries** | Hedging always adds load. It needs real cancellation to free the losing attempt. It replaces retry for the same call: never stack both. |

> **Boundary check:** hedging is for a healthy dependency's slow tail. During an incident it's just a retry that doesn't wait, so let the budget and the breaker switch it off.

### Monolith vs distributed

Inside one process there's nothing to hedge against: there's one copy of the code. Hedging only exists across a network with **more than one** independent replica, and it's only worth the extra load where those replicas fail independently.

### Azure and C# implementation

`Microsoft.Extensions.Http.Resilience` has a standard hedging handler that routes hedged attempts to other endpoints and gives each endpoint its own breaker. NexusCommerce uses it only for the quote client, with one extra attempt:

```csharp
// Program.cs (Orders API): hedged rates across ShipWise's two regions (shape only: check the docs)
builder.Services.AddHttpClient<ShipWiseRatesHedgedClient>()
    .AddStandardHedgingHandler(routing =>
        routing.ConfigureOrderedGroups(groups =>
        {
            groups.Groups.Add(new UriEndpointGroup
            {
                Endpoints = { new WeightedUriEndpoint { Uri = new("https://west.rates.shipwise.example") } }
            });
            groups.Groups.Add(new UriEndpointGroup
            {
                Endpoints = { new WeightedUriEndpoint { Uri = new("https://north.rates.shipwise.example") } }
            });
        }))
    .Configure(options =>
    {
        options.Hedging.MaxHedgedAttempts = 1;                   // never more than one extra copy
        options.Hedging.Delay = TimeSpan.FromMilliseconds(600);  // about ShipWise's healthy p95
        options.TotalRequestTimeout.Timeout = TimeSpan.FromSeconds(4);
    });
```

The routing API, the option names and the per-endpoint pipeline order have changed between versions, so treat the code as a shape and check the docs. And keep the two clients separate: the hedged client for quotes, an unhedged client for anything with side effects.

## How these patterns combine

Each pattern on its own fixes one link of the 10:03 chain. Together they form a pipeline, and the **order** of that pipeline matters as much as the patterns themselves.

### The order inside one pipeline: Polly's rule

Polly v8 has one simple rule: **strategies run in the order you add them, and the first one you add is the outermost.** The outermost strategy sees the call first and the result last. Each strategy wraps everything added after it.

NexusCommerce's ShipWise rates pipeline, outermost first:

```mermaid
flowchart TB
    CALL["ShippingQuoteService asks for a quote"]
    subgraph FBK["1 · Fallback, in the domain pipeline"]
        subgraph TOT["2 · Total timeout, 4 s"]
            subgraph LIM["3 · Concurrency limiter, 24 permits, no queue"]
                subgraph RET["4 · Retry, 2 attempts, jitter, 10 percent budget"]
                    subgraph BRK["5 · Circuit breaker, 50 percent over 30 s"]
                        subgraph ATT["6 · Attempt timeout, 1.2 s"]
                            SEND["One HTTP attempt to ShipWise"]
                        end
                    end
                end
            end
        end
    end
    CALL --> FBK
```

Why each strategy sits where it does:

| Position | Strategy | Why here |
|---|---|---|
| 1, outermost | **Fallback** | It must catch every way the inner layers can give up: open breaker, full bulkhead, total timeout, retries spent. It lives in the domain pipeline, because only the domain knows what an honest substitute is. |
| 2 | **Total timeout** | Caps the whole operation, including backoff delays, so the buyer's budget is never exceeded. |
| 3 | **Concurrency limiter** (bulkhead) | One permit per **logical** call, held across its retries, so the compartment counts buyers' requests rather than attempts. A rejection skips the retry entirely: retrying into a full compartment is pointless. |
| 4 | **Retry** | Wraps the breaker and the attempt timeout, so each attempt is judged by the breaker and bounded by its own timeout. |
| 5 | **Circuit breaker** | Sees **every attempt**, including retried ones, so it gathers evidence quickly. When open, it throws instantly, and the retry's classifier treats that as "don't retry". |
| 6, innermost | **Attempt timeout** | Bounds each try. Its `TimeoutRejectedException` counts as a failure for the breaker and as a transient error for the retry. |

What goes wrong in the wrong order:

| Mistake | What actually happens |
|---|---|
| Only one timeout, added **first** | It's a total timeout. A single attempt can hang until it fires, so you rarely get a second attempt. |
| Breaker **outside** the retry | The breaker sees one outcome per logical call, after retries have papered over failures. It opens late, after ShipWise has already absorbed every retry. |
| Retry **outside** a limiter that has a queue, with rejections classed as transient | Every rejection is retried into the same full compartment, and the queue fills with retries. |
| Fallback **inside** the retry | The retry never sees a failure, so it never retries. The breaker never sees one either, so it never opens. Everything "works", and ShipWise is hammered. |
| Total timeout **inside** the retry | It becomes a per-attempt timeout. Nothing bounds the whole operation. |

> **Aha!** The standard resilience handler's order (rate limiter, total timeout, retry, circuit breaker, attempt timeout) follows exactly the same logic. NexusCommerce's custom pipeline only moves the limiter inside the total timeout and adds a domain-level fallback on top. When you're unsure, start from the standard order and justify every deviation.

> 🔗 **Deep dive:** The standard handler, its default order and the boxes-inside-boxes picture are covered in [Services · Ch 5 · Idempotency, retries and sagas — Step 5: Polly v8 resilience with Microsoft.Extensions.Http.Resilience](#services-resilience/h-step-5-polly-v8-resilience-with-microsoft-extensions-http-resilience), and a worked pipeline for a payment provider in [System Design · Ch 8 · Rate limiting and fault tolerance — Calls to PaySetu: the resilience pipeline](#sd-resilience/h-calls-to-paysetu-the-resilience-pipeline).

### The whole ShipWise pipeline in one place

Here's every piece from this chapter, assembled. Option names are as of `Microsoft.Extensions.Http.Resilience` 10.x and Polly v8; check the docs for your versions.

```csharp
// Program.cs (Orders API): the complete ShipWise rates client
builder.Services.AddKeyedSingleton("shipwise-rates", new RetryBudget(maxTokens: 20, depositPerRequest: 0.1));
builder.Services.AddKeyedSingleton<CircuitBreakerStateProvider>("shipwise-rates");
builder.Services.AddKeyedSingleton<CircuitBreakerManualControl>("shipwise-rates");
builder.Services.AddSingleton<ResilienceMetrics>();

builder.Services.AddHttpClient<ShipWiseRatesClient>(client =>
    {
        client.BaseAddress = new Uri(builder.Configuration["ShipWise:RatesBaseUrl"]!);
        client.Timeout = Timeout.InfiniteTimeSpan;                 // the pipeline owns time
    })
    .ConfigurePrimaryHttpMessageHandler(() => new SocketsHttpHandler
    {
        ConnectTimeout = TimeSpan.FromSeconds(1),
        PooledConnectionLifetime = TimeSpan.FromMinutes(5),
        MaxConnectionsPerServer = 32                               // its own pool, a little above the permits
    })
    .RemoveAllResilienceHandlers()                                 // drop any defaults added for all clients
    .AddResilienceHandler("shipwise-rates", static (pipeline, context) =>
    {
        IServiceProvider sp = context.ServiceProvider;
        var budget  = sp.GetRequiredKeyedService<RetryBudget>("shipwise-rates");
        var state   = sp.GetRequiredKeyedService<CircuitBreakerStateProvider>("shipwise-rates");
        var manual  = sp.GetRequiredKeyedService<CircuitBreakerManualControl>("shipwise-rates");
        var metrics = sp.GetRequiredService<ResilienceMetrics>();
        var logger  = sp.GetRequiredService<ILoggerFactory>().CreateLogger("ShipWise");

        pipeline
            .AddTimeout(TimeSpan.FromSeconds(4))                                   // 2 · total
            .AddConcurrencyLimiter(permitLimit: 24, queueLimit: 0)                 // 3 · bulkhead
            .AddRetry(ShipWiseRetry.Create(budget, metrics))                       // 4 · retry
            .AddCircuitBreaker(ShipWiseBreaker.Create(state, manual, logger))      // 5 · breaker
            .AddTimeout(TimeSpan.FromMilliseconds(1200));                          // 6 · attempt
    });
```

Position 1, the fallback, is the `shipping-quote` domain pipeline from the Fallback section, wrapped around this client.

> **Watch out!** `RemoveAllResilienceHandlers()` exists for exactly the trap in the third war story below: a shared "service defaults" project that adds a standard handler to **every** `HttpClient`. Check that the method exists in your package version. If it doesn't, don't add defaults globally.

**Non-HTTP calls** get the same patterns through a raw `ResiliencePipelineBuilder`, registered by name. Kailash's LedgerPro SOAP client isn't an `HttpClient` pipeline, so it gets its own:

```csharp
// Program.cs (Invoicing service): LedgerPro through a WCF client, protected by a named pipeline
builder.Services.AddResiliencePipeline("ledgerpro-soap", pipeline =>
{
    pipeline
        .AddTimeout(TimeSpan.FromSeconds(20))                     // total: LedgerPro is slow even when healthy
        .AddConcurrencyLimiter(permitLimit: 4, queueLimit: 0)     // LedgerPro falls over above 4 parallel calls
        .AddRetry(new RetryStrategyOptions
        {
            MaxRetryAttempts = 1,
            BackoffType = DelayBackoffType.Exponential,
            UseJitter = true,
            Delay = TimeSpan.FromSeconds(2),
            ShouldHandle = new PredicateBuilder()
                .Handle<TimeoutRejectedException>()
                .Handle<CommunicationException>()                 // WCF transport failures only
        })
        .AddCircuitBreaker(new CircuitBreakerStrategyOptions
        {
            FailureRatio = 0.5,
            MinimumThroughput = 6,
            SamplingDuration = TimeSpan.FromMinutes(2),
            BreakDuration = TimeSpan.FromMinutes(1)
        })
        .AddTimeout(TimeSpan.FromSeconds(8));                     // attempt
});

// Usage: resolve by name, pass the token
public sealed class LedgerProInvoices(ResiliencePipelineProvider<string> pipelines, LedgerProSoapClient soap)
{
    private readonly ResiliencePipeline _pipeline = pipelines.GetPipeline("ledgerpro-soap");

    public ValueTask<string> PostInvoiceAsync(InvoiceDocument doc, CancellationToken ct) =>
        _pipeline.ExecuteAsync(async token => await soap.PostInvoiceAsync(doc.ToLedgerPro(), token), ct);
}
```

> **Watch out!** LedgerPro's `PostInvoice` is only safe to retry because Kailash's anti-corruption layer sends LedgerPro's own duplicate-check reference with every document ([Chapter 6](#dp-strangler-acl)). Without it, that one retry could post an invoice twice.

### Where each strategy lives: client, server, gateway or mesh

The same strategy means different things at different layers. Choose deliberately:

| Strategy | Client (the caller's code) | Server (the callee) | Gateway (Front Door, API Management) | Mesh or sidecar (Dapr, Envoy) |
|---|---|---|---|---|
| **Timeout** | Always: attempt and total | Request timeouts that cancel work | Longer than the service's own | Per route, only if the client doesn't set one |
| **Retry** | Usually here: one layer, budgeted | Never retries for its callers | Avoid; at most connection failures on safe `GET`s | Here **or** in the client, never both |
| **Circuit breaker** | Per dependency, endpoint group or host | Not applicable: use load shedding | API Management backends can carry breaker rules (check the docs) | Outlier detection ejects bad hosts |
| **Bulkhead** | Per-client pools and limiters | Inbound concurrency limits, per-tenant partitions, separate deployments | Rate limits and quotas per key | Connection-pool limits per upstream |
| **Fallback** | The domain service | Degraded responses, load shedding | Cached responses for safe reads | Rarely: it doesn't know the business meaning |
| **Hedging** | Client with multi-endpoint routing | Not applicable | Not applicable | Some meshes support it (check yours) |

```mermaid
flowchart LR
    BUY["Buyer web app<br/>timeout, no blind retry"] --> FD["Azure Front Door<br/>origin timeout"]
    FD --> APIM["Azure API Management<br/>timeout, rate limit per buyer"]
    APIM --> ORD["Orders API on Container Apps<br/>request timeout, per-buyer bulkhead"]
    ORD --> PIPE["ShipWise pipeline<br/>timeouts, bulkhead, the one retry, breaker"]
    PIPE --> SW["ShipWise"]
    ORD -.->|"internal calls only"| DAPR["Dapr sidecar<br/>its retries, Polly's turned off"]
```

> 🔗 **Deep dive:** Where rate limits belong across edge, gateway and service is covered in [System Design · Ch 8 · Rate limiting and fault tolerance — Where to limit: three layers](#sd-resilience/h-where-to-limit-three-layers). Sidecars and their resiliency policies are [Chapter 8](#dp-sidecar-ambassador) of this track.

### Double retries: the multiplication audit

After the incident, Charu ran an audit of every layer that **could** retry, for each call path. It found more than the loop:

| Layer | Before | After |
|---|---|---|
| Buyer web app | Retried failed `GET`s twice | No automatic retries on `POST`; honours `Retry-After` on `GET` |
| API Management | `retry` policy, count 2, on 5xx for `GET` operations | Removed: the gateway passes errors through |
| Orders API, ShipWise rates | Immediate loop, 3 attempts | 2 retries with jitter, inside a 10% budget |
| Orders API, internal calls via Dapr | Dapr resiliency retries **and** a Polly retry | Dapr's policy only |
| ShipWise vendor SDK | Its own 3 retries, on by default | SDK replaced with a typed `HttpClient` |

For order history, a `GET` that never touched ShipWise, the "before" path allowed 3 (web app) × 3 (gateway) × 3 (Dapr and Polly together) = **27 attempts per click** during an internal outage. After: at most 3, inside a budget.

> **Aha!** The multiplication is invisible from any single layer. Each team configured "a sensible 2 or 3 retries". Only a **path-level** audit (every hop from the buyer to the deepest dependency) reveals the product. Repeat it whenever a layer is added: a gateway, a sidecar, a new SDK.

### Proving it: metrics, Azure Load Testing and Chaos Studio

A resilience pipeline you haven't watched fail is a hypothesis. NexusCommerce proves it in three steps.

**1. Metrics into Application Insights.** Polly emits metrics through `System.Diagnostics.Metrics`, and the Azure Monitor OpenTelemetry distro ships them to Application Insights:

```csharp
// Program.cs: resilience telemetry to Application Insights
builder.Services.AddOpenTelemetry()
    .UseAzureMonitor()                                        // Azure.Monitor.OpenTelemetry.AspNetCore
    .WithMetrics(metrics => metrics
        .AddMeter("Polly")                                    // Polly's meter name: check the docs
        .AddMeter("NexusCommerce.Resilience"));               // our own gauges and counters

// Resilience/ResilienceMetrics.cs: a breaker-state gauge on top of Polly's event counters
public sealed class ResilienceMetrics
{
    private static readonly Meter Meter = new("NexusCommerce.Resilience");
    private readonly Counter<long> _retries = Meter.CreateCounter<long>("nexus.retries");

    public ResilienceMetrics([FromKeyedServices("shipwise-rates")] CircuitBreakerStateProvider shipWise) =>
        Meter.CreateObservableGauge("nexus.breaker.open", () => new Measurement<int>(
            shipWise.CircuitState == CircuitState.Closed ? 0 : 1,
            new KeyValuePair<string, object?>("pipeline", "shipwise-rates")));

    public void RecordRetry(string pipeline, int attempt) =>
        _retries.Add(1, new KeyValuePair<string, object?>("pipeline", pipeline),
                        new KeyValuePair<string, object?>("attempt", attempt));
}
```

A query Charu pins to the on-call dashboard (table and dimension names depend on how your workspace ingests OpenTelemetry metrics, so check yours):

```text
customMetrics
| where name == "resilience.polly.strategy.events"
| extend evt = tostring(customDimensions["event.name"]), pipe = tostring(customDimensions["pipeline.name"])
| where evt in ("OnRetry", "OnCircuitOpened", "OnTimeout", "OnRateLimiterRejected")
| summarize events = sum(valueSum) by bin(timestamp, 1m), pipe, evt
| render timechart
```

**2. Load that looks like a Monday.** Azure Load Testing replays the Monday-morning checkout mix against staging, where ShipWise is replaced by a small **ShipWise simulator** container whose latency and error rate can be dialled up. The test fails the build if the pipeline doesn't hold:

```yaml
# load-tests/checkout-brownout.yaml (Azure Load Testing test configuration: check the schema docs)
version: v0.1
testId: checkout-shipwise-brownout
displayName: Checkout during a ShipWise brownout
testPlan: checkout-brownout.jmx
engineInstances: 4
failureCriteria:
  - p95(response_time_ms) > 3000      # buyers get an answer, live or estimated, within 3 s
  - percentage(error) > 1             # estimates are successes, errors are not
```

**3. Faults on purpose.** During the load test, faults are injected at two levels:

- **Inside the app**, Polly's chaos strategies inject latency and faults into the ShipWise pipeline in staging. They're added **last**, so they sit innermost and the real strategies have to handle them:

```csharp
// Program.cs (staging only): chaos strategies go innermost, behind a flag
bool injectChaos = builder.Environment.IsStaging();

// ...inside AddResilienceHandler("shipwise-rates", (pipeline, context) => { ... }), after the attempt timeout:
if (injectChaos)
{
    var flags = context.ServiceProvider.GetRequiredService<IChaosFlags>();
    pipeline.AddChaosLatency(new ChaosLatencyStrategyOptions
    {
        Latency = TimeSpan.FromSeconds(30),            // the Monday brownout, on demand
        InjectionRate = 0.5,
        EnabledGenerator = _ => ValueTask.FromResult(flags.IsOn("shipwise-latency"))
    });
}
```

- **In the infrastructure**, **Azure Chaos Studio** runs experiments against resources it supports, for example blocking egress from the Orders subnet to the simulator with a network security group rule fault, or rebooting the Azure Managed Redis cache that backs other fallbacks. Check Chaos Studio's fault library for what's supported for each resource type; it grows over time.

```mermaid
flowchart LR
    LT["Azure Load Testing<br/>Monday checkout mix"] --> ORD["Orders API<br/>Container Apps, staging"]
    ORD --> SIM["ShipWise simulator<br/>latency and errors on demand"]
    CS["Azure Chaos Studio<br/>block egress, reboot cache"] -.->|"infrastructure faults"| ORD
    CHX["Polly chaos strategies<br/>behind a flag"] -.->|"latency inside the pipeline"| ORD
    ORD --> AI["Application Insights<br/>retries, breaker state, rejections"]
    AI --> GATE{"Pass criteria met?"}
    GATE -->|"yes"| SHIP["Release"]
    GATE -->|"no"| FIX["Tune and rerun"]
```

The pass criteria, agreed with Darshan and Lavanya:

1. Checkout p95 stays under 3 seconds, with estimates counted as successes.
2. Calls reaching the simulator stay under **1.1×** the baseline while it's slow.
3. The breaker opens within 30 seconds of the brownout and closes within 60 seconds of recovery.
4. Order history and catalogue search p95 **don't move** (the bulkheads work).
5. No replica restarts (the probes don't depend on ShipWise).

> 🔗 **Deep dive:** Setting up Azure Load Testing and Chaos Studio experiments in general is covered in [Services · Ch 11 · Scale, reliability and cost — 7. Load testing with Azure Load Testing](#services-scale/h-7-load-testing-with-azure-load-testing) and [8. Chaos engineering with Azure Chaos Studio](#services-scale/h-8-chaos-engineering-with-azure-chaos-studio).

### Where to start, if you can only do one thing this week

```mermaid
quadrantChart
    title Effort vs protection for the ShipWise call path
    x-axis Low effort --> High effort
    y-axis Little protection --> Big protection
    quadrant-1 Worth planning
    quadrant-2 Do these first
    quadrant-3 Nice to have
    quadrant-4 Probably skip
    Timeouts and async: [0.15, 0.9]
    Bulkhead per dependency: [0.3, 0.75]
    Retry with budget: [0.4, 0.7]
    Circuit breaker: [0.45, 0.62]
    Honest fallback: [0.5, 0.58]
    Per-tenant bulkhead: [0.65, 0.6]
    Hedging: [0.7, 0.3]
    Shared breaker state: [0.85, 0.15]
```

Timeouts first, always. They're cheap, and nothing else works without them.

### With the patterns from earlier chapters

```mermaid
flowchart TB
    GW["Ch 7 · Gateway<br/>timeouts and per-buyer limits at the edge"] --> SVC["Ch 9 · Resilience pipeline<br/>around every remote call"]
    SC["Ch 8 · Sidecar<br/>one retry layer: Dapr or Polly"] --> SVC
    SVC --> SAGA["Ch 3 · Saga steps<br/>step timeouts, keyed retries, compensation"]
    SVC --> ASYNC["Ch 10 · Async request-reply<br/>when the work is longer than any timeout"]
    SVC --> STAMP["Ch 11 · Deployment stamps<br/>the biggest bulkhead of all"]
    SVC --> OPS["Ch 12 · Health endpoints and external config<br/>probes without dependencies, thresholds as config"]
```

- **With sagas ([Chapter 3](#dp-saga)):** each saga step gets a timeout and a keyed retry. When a step's breaker is open, the orchestrator waits with a durable timer instead of failing the whole saga. Booking ShipWise moved **out** of checkout and into a saga step after payment, which is the strongest resilience move of all: not calling the fragile thing on the critical path.
- **With the gateway ([Chapter 7](#dp-gateway-bff)):** the gateway owns per-buyer rate limits and a timeout just longer than the service's, and it does **not** retry.
- **With sidecars ([Chapter 8](#dp-sidecar-ambassador)):** Dapr's resiliency policies and Polly do the same job. Pick one per call path.
- **With asynchronous request-reply ([Chapter 10](#dp-claim-check-async)):** when the work itself takes minutes, no timeout tuning will help. Change the interaction style.
- **With deployment stamps ([Chapter 11](#dp-geode-stamps)):** a stamp is a bulkhead the size of a whole platform.
- **With health endpoints and external configuration ([Chapter 12](#dp-ops-security)):** probes report your own health, not your dependencies', and thresholds live in configuration so they can change without a deployment.

## Production guardrails

- [ ] Every remote call is **async all the way**, with a `CancellationToken` passed to the bottom. No `.Result`, `.Wait()` or `.GetAwaiter().GetResult()` on request paths.
- [ ] Every dependency has its **own** typed or named `HttpClient`, its own connection pool, and its own resilience pipeline.
- [ ] Each pipeline has an **attempt timeout** derived from the healthy p99.9 and a **total timeout** derived from the caller's budget. Outer timeouts are always longer than inner ones, all the way to the browser.
- [ ] Retries happen at **one** layer per call path, only for transient errors, only inside an **idempotency boundary**, with exponential backoff, jitter, `Retry-After` support, a limit **and a budget**.
- [ ] Azure SDK clients' built-in retries are configured once and **never** wrapped in another retry.
- [ ] Each failure domain (dependency, endpoint group, or host) has its own **circuit breaker**, counting only "the dependency is sick" outcomes.
- [ ] Each dependency has a **bulkhead**: a concurrency limiter with no queue, sized from Little's Law at peak, with rejections counted.
- [ ] Inbound work has **per-tenant** compartments where one tenant can dominate.
- [ ] Every fallback has a **business owner**, is **labelled** in responses, has no remote dependency of its own, and is exercised in game days.
- [ ] Hedging, if used, is only on idempotent reads, capped at one extra attempt, and counted against the retry budget.
- [ ] Liveness and readiness probes **don't** depend on external dependencies or breaker state.
- [ ] Retries, breaker transitions, rejections and fallbacks are visible in **Application Insights**, with alerts on "breaker open for 2 minutes" and "rejections while the breaker is closed".
- [ ] A **path-level retry audit** is repeated whenever a gateway, sidecar or SDK is added.
- [ ] A load test with injected faults runs before every release of a service that touches checkout.

## War stories

> **Production war story: the bulkhead sized on a quiet week.** Two months after the fix, the ShipWise compartment was trimmed from 24 to 8 permits per replica by someone tidying configuration, based on August traffic. On the first day of the autumn trade show, rate-call volume doubled. ShipWise was perfectly healthy, yet **14% of quotes** came back as estimates, because the compartment was full. Lavanya spotted it first: "Why are so many quotes estimates today?" **Fix:** sizes are now computed from Little's Law at the **peak** of the last 90 days, with 3× headroom. An alert fires when bulkhead rejections exceed 1% while the breaker is closed, which almost always means "compartment too small", not "ShipWise sick".

> **Production war story: the fallback that lied.** Before Lavanya's rate-card rule existed, a well-meaning change added a cache fallback: "if ShipWise fails, reuse the last quote we got for the same route", keyed by origin and destination postcode. The key ignored **weight band**. For four days of intermittent ShipWise trouble, pallets of paint were quoted at the freight price of a single parcel. About 1,900 orders were under-charged for freight, and because the quotes looked like live ShipWise answers, nobody noticed until the invoice reconciliation. Himani's question at the review was short: "Why did the system tell buyers something it didn't know?" **Fix:** fallbacks come from the contract rate card, by weight band, are labelled as estimates, and have a dashboard of their own.

> **Production war story: two pipelines, one client.** When NexusCommerce adopted a shared "service defaults" project, it added the standard resilience handler to every `HttpClient` through `ConfigureHttpClientDefaults`. The ShipWise client then added its own custom handler on top. Two pipelines, stacked: up to 3 × 3 = 9 attempts per quote, two breakers with different thresholds, and a 30-second default total timeout outside the carefully chosen 4-second one. The brownout load test caught it before production: the simulator saw 2.6× baseline traffic instead of 1.1×. **Fix:** remove inherited handlers before adding a custom one, and a startup check that logs every client's resilience handlers so a stack is visible at a glance.

## Interview corner

1. **Why is a slow dependency often worse than a dead one?** A dead dependency fails fast, so callers release resources immediately. A slow one holds threads, connections and memory for the whole wait, and by Little's Law the number of in-flight calls grows with latency until shared resources run out and unrelated features fail too. Timeouts and bulkheads cap that. More in the [junior and mid-level bank](#dp-interview-junior).
2. **In what order do you put timeout, retry, circuit breaker and bulkhead in a Polly v8 pipeline, and why?** The first strategy added is the outermost. Fallback (domain), total timeout, concurrency limiter, retry, circuit breaker, attempt timeout. The breaker inside the retry sees every attempt; the attempt timeout inside the breaker counts as a failure; the total timeout outside the retry bounds the whole operation; the limiter outside the retry counts logical calls and doesn't retry rejections. See the [senior bank](#dp-interview-senior).
3. **How do you stop retries multiplying across layers?** Audit the whole path, choose one retry layer per call path (usually closest to the dependency, or the broker for async work), turn the others off explicitly (gateway policies, SDK defaults, sidecars, inherited handlers), and add a retry budget so even the one layer can't add more than about 10% load.
4. **Should circuit-breaker state be shared across replicas?** Usually not. Per-replica breakers with per-replica thresholds are simpler and have no extra dependency. Sharing state through a cache couples your protection to another network call. Low-traffic replicas rely on timeouts and bulkheads instead. The trade-offs are in the [principal bank](#dp-interview-principal).
5. **Design resilience for a vendor API on the checkout path that rate-limits you and sometimes takes 30 seconds.** Get it off the critical path where possible (book later, in a saga step). For what must stay synchronous: async code, a per-dependency client, attempt and total timeouts, a no-queue bulkhead sized from Little's Law, a budgeted retry honouring `Retry-After`, a per-endpoint breaker, and an honest, business-owned fallback. Prove it with a brownout load test and fault injection.

## Key takeaways

- **A slow dependency is the dangerous one.** Little's Law turns latency into resource exhaustion, so cap waiting before anything else.
- **Timeouts nest:** inner gives up first, outer layers are longer, deadlines propagate, and a timeout means "unknown", not "failed".
- **Async all the way.** Cooperative timeouts can't rescue a thread blocked on `.GetResult()`.
- **A retry limit protects the user; a retry budget protects the dependency.** Retry at one layer, inside an idempotency boundary, with jitter and `Retry-After`.
- **Circuit breakers cover one failure domain** and live per replica. They decide whether to call, never what to show.
- **Bulkheads fail fast at a known size.** Size them from Little's Law at peak, and watch rejections while the dependency is healthy.
- **Fallbacks must be honest**: owned by the business, labelled, and free of remote dependencies.
- **Hedge only idempotent reads**, capped, and only while the dependency is healthy.
- **Order matters:** fallback, total timeout, bulkhead, retry, breaker, attempt timeout. Justify every deviation.
- **Prove it:** load tests with injected brownouts, pass criteria agreed with the business, and dashboards that show effort, not just outcomes.

## Sources

- Microsoft Azure Architecture Center, *Cloud design patterns*: [learn.microsoft.com/azure/architecture/patterns](https://learn.microsoft.com/azure/architecture/patterns/), including the *Retry*, *Circuit Breaker* and *Bulkhead* pattern pages.
- Microsoft Learn, *Build resilient HTTP apps: key development patterns* (`Microsoft.Extensions.Http.Resilience`, the standard resilience and hedging handlers): [learn.microsoft.com/dotnet/core/resilience](https://learn.microsoft.com/dotnet/core/resilience/).
- Polly documentation (resilience pipelines, strategies, telemetry, chaos strategies): [pollydocs.org](https://www.pollydocs.org/).
- Microsoft Learn, *Request timeouts middleware in ASP.NET Core* and *Rate limiting middleware in ASP.NET Core*: [learn.microsoft.com/aspnet/core](https://learn.microsoft.com/aspnet/core/).
- Michael Nygard, *Release It! Design and Deploy Production-Ready Software* (2nd edition), Pragmatic Bookshelf: the origin of the circuit breaker and bulkhead as software stability patterns.
- Marc Brooker, *Exponential Backoff and Jitter*, AWS Architecture Blog: [aws.amazon.com/blogs/architecture](https://aws.amazon.com/blogs/architecture/exponential-backoff-and-jitter/).
- Google, *Site Reliability Engineering*, chapters "Handling Overload" and "Addressing Cascading Failures": [sre.google/sre-book](https://sre.google/sre-book/table-of-contents/).
- Nathan Bronson, Abutalib Aghayev, Aleksey Charapko and Timothy Zhu, *Metastable Failures in Distributed Systems*, HotOS 2021.
- Jeffrey Dean and Luiz André Barroso, *The Tail at Scale*, Communications of the ACM, 2013.
- gRPC documentation, *Retry* (retry throttling): [grpc.io/docs/guides/retry](https://grpc.io/docs/guides/retry/).
- Microsoft Learn, *Azure Load Testing* and *Azure Chaos Studio* documentation: [learn.microsoft.com/azure/load-testing](https://learn.microsoft.com/azure/load-testing/) and [learn.microsoft.com/azure/chaos-studio](https://learn.microsoft.com/azure/chaos-studio/).
- Microsoft Learn, *Azure Monitor OpenTelemetry distro* for .NET: [learn.microsoft.com/azure/azure-monitor/app/opentelemetry-enable](https://learn.microsoft.com/azure/azure-monitor/app/opentelemetry-enable).
- Dapr documentation, *Resiliency overview*: [docs.dapr.io](https://docs.dapr.io/).
