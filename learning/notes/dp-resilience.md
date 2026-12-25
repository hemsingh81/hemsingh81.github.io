---
title: Chapter 9 · Circuit breaker, bulkhead, timeout and retry with jitter
track: Design Patterns
date: 2026-12-02
summary: ShipWise slows to 30 seconds and drags checkout down with it. NexusCommerce learns timeout, retry with backoff, jitter and a budget, circuit breaker and bulkhead (plus fallback and hedging). It learns where each one belongs, the order they stack in a Polly v8 pipeline, and how to prove them with Azure Load Testing and Chaos Studio.
---

The delivery company is healthy again, and its status page is green. Our checkout is still down, and nobody in the room can say why. After this chapter, you can put six small patterns around every call to another system. You decide how long you wait, when you try again, and when you stop asking.

## Learning objectives

After reading this page, you'll be able to:

- Explain why a slow dependency is so dangerous
- Set timeouts that fit inside each other
- Retry safely with backoff, jitter and limits
- Choose between a circuit breaker, a bulkhead, a fallback and hedging
- Put the patterns in the right order and test them

## In short

A slow dependency (a system you call) is more dangerous than a dead one. A dead one fails fast. A slow one quietly takes your threads, connections and patience until you have none left.

This chapter turns six small patterns into one pipeline around every remote call, in a chosen order. The patterns are timeout, retry with backoff and jitter, circuit breaker, bulkhead, fallback and hedging. It also shows where each pattern stops helping and starts hurting.

> **Related tracks:** [Observability and SRE: Ch 5 · Multi-window, multi-burn-rate alerting](#sre-burn-rate); [Observability and SRE: Ch 9 · Blameless postmortems and chaos engineering](#sre-postmortems-chaos).

## Words you need

| Word | Simple meaning |
|---|---|
| Dependency | Another system that your code calls |
| Latency | How long a call takes |
| p99 | 99 out of 100 calls are faster than this |
| Thread | A worker in the program that runs code |
| Timeout | The longest time you will wait |
| Retry | Try the same call again |
| Backoff | Wait longer before each new try |
| Jitter | A random part added to the wait |
| Circuit breaker | Stop calling a sick system for a while |
| Bulkhead | A limit so one problem cannot use everything |
| Fallback | A backup answer when the real one is not available |
| Hedging | Send a second copy of a slow call |
| Idempotent | Safe to repeat, with the same result |
| Replica | One running copy of a service |

## The architectural crisis

One delivery company gets slow. Count how many parts of our shop stop, although they never call it.

### Year 3, a Monday in the spring trade season

By year 3, NexusCommerce is no longer one process. Amit's Orders team runs checkout as its own service on Azure Container Apps. Sagas (chains of steps with undo steps) handle credit, payment and stock together ([Chapter 3](#dp-saga)). The API gateway stands in front of everything ([Chapter 7](#dp-gateway-bff)).

But one part of checkout never changed. Before a buyer confirms an order, they want to see the **delivered** cost. So the Orders service asks **ShipWise** (the delivery company's API) for a freight price, `POST /v2/rates`, for every supplier parcel group in the basket.

Mary's chain of hardware stores refills 400 stores every Monday. A typical basket of hers has six suppliers. That is six price calls per checkout. Mary calls the result "the truck number", and she confirms nothing without it.

On a normal day, the numbers are dull:

| Metric | Normal |
|---|---|
| ShipWise rates latency, p50 / p99 | 180 ms / 450 ms |
| Rate calls at Monday peak | about 180 per second |
| Orders API replicas | 12 |
| Calls in flight at any moment (180 × 0.45 s) | about 80 |

The price code was written in year 1, inside the monolith. It was moved to the Orders service without changes:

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

Those lines hide three small decisions. The call blocks a thread while it waits (**sync over async**). The `HttpClient` below still has its default time limit of **100 seconds**. And any error, including a time-out or `429 Too Many Requests`, is retried twice, **at once**.

### 10:02: ShipWise has a bad morning

**09:58.** ShipWise starts a database failover (a switch to a backup server). Nobody at NexusCommerce knows yet.

**10:02.** ShipWise's p99 jumps from 450 ms to **30 seconds**. Many calls just hang until ShipWise's own gateway gives up and returns `504` at 30 seconds.

**10:03.** Every hanging call holds a thread. The .NET thread pool sees that it has no free threads and adds more. It does this slowly on purpose, so it does not react too much to a short burst.

Kiran, the SRE lead, watches the counters on one replica. The thread count rises from 40 to 260, and the **thread pool queue length reaches 11,000**.

**10:04.** `GET /orders/history` and `GET /catalogue/search` slow to 14 seconds. Neither one calls ShipWise. But they run on the same replicas, so they also wait for threads.

**10:05.** The Container Apps liveness probe (a health check that asks "are you alive?") calls `/healthz`, which only returns `200 OK`. It still times out, because the probe request cannot get a thread either. Container Apps decides the replicas are dead and **restarts them**.

Every checkout in progress on them is lost. The new replicas start cold, straight into the same storm.

**10:07.** The retry loop starts everywhere. Every time-out or error becomes two more tries at once. So ShipWise now gets about **540 calls per second** instead of 180. NexusCommerce's contract with ShipWise allows 300 per second, so ShipWise's rate limiter starts to return `429`. The loop retries those too.

**10:09.** Mary phones Vikram, the CTO.

> "My team has watched a loading circle for twenty minutes. We have 400 stores to refill by Wednesday. Is the problem yours or ours?"

**10:25.** Amit and Rohan, the junior developer, find the loop.

"I added the retry last sprint," Rohan says quietly. "ShipWise had a few short failures, and retrying fixed them."

"Your idea was right," Amit says. "Short failures are real, and retrying is how you get through them. The loop just had no brakes. No delay, no limit on total effort, and no idea which errors are worth a retry. We will add the brakes together."

**10:41.** ShipWise's status page turns green. **NexusCommerce stays down.** It still processes queued requests whose buyers gave up long ago. The restarts keep replicas cold, and every slow call is still retried twice. The system is now in a bad state that keeps itself going, even after the first cause has gone.

**11:05.** Kiran turns the feature flag `Checkout.ShippingQuotes.Mode` to `Deferred`. Checkout now shows "freight confirmed at dispatch" and does not call ShipWise. She restarts the replicas one group at a time, and checkout recovers.

**The cost:** 63 minutes of broken checkout, 2,140 baskets left behind, and about 1,300 of Mary's store orders one day late. Seema, the CFO, wants one number for the board: "How much of that was ShipWise, and how much was us?" The honest answer is not comfortable.

ShipWise was slow for 39 minutes, and NexusCommerce turned that into 63 minutes of total outage.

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

The failure spread like a chain. Follow it once, because each pattern in this chapter cuts one link:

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

Divya points at order history. "But this page has nothing to do with trucks."

"It has the same threads," Kiran says. "That's enough."

> **Aha!** Little's Law (calls in progress = calls arriving per second × time each call takes) explains the whole morning in one line.
>
> At 180 calls a second and 0.45 seconds each, about 80 calls are in progress. At 30 seconds each, that becomes **5,400**. With three tries per call, it is more than 16,000. Nothing in the code changed. Only the time taken changed.

> 🔗 **Deep dive:** Already covered in detail in [Services · Ch 11 · Scale, reliability and cost — Little's Law: the most useful equation you'll ever learn](#services-scale/h-little-s-law-the-most-useful-equation-you-ll-ever-learn).

### The whiteboard after the post-incident review

Vikram hates huge fixes, so he did not ask for "a resilience platform" (resilience means staying working when parts fail). He wrote six questions on the whiteboard, one for each way of failing. He asked the team to answer each with one small pattern:

| Question | Pattern |
|---|---|
| How long are we willing to wait? | **Timeout** |
| When is it worth trying again, and how much extra load may we add? | **Retry** with exponential backoff, jitter and a budget |
| When do we stop calling a dependency that is clearly sick? | **Circuit breaker** |
| How much of our capacity may one dependency or one customer use? | **Bulkhead** |
| What do we show the buyer instead? | **Fallback** |
| What about the rare very slow call when ShipWise is healthy? | **Hedging** |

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

> **Boundary check:** none of these patterns makes ShipWise faster. They decide how much of NexusCommerce ShipWise may take down with it.

## Pattern: Timeout

A **timeout** is the longest time you are willing to wait. Set it first, because every other pattern depends on it.

> [!IMPORTANT]
> A timeout means "unknown", not "failed". The other system may still have done the work.

### The core mechanics

**In plain English:** a timeout is a promise to yourself: "I will wait this long, and not a millisecond more. Then I will free what I am holding and decide what to do next."

**An everyday example:** you are at a bus stop. A sensible person decides at the start: "If bus 42 is not here in ten minutes, I will take a taxi." Without that decision, you may stand there all afternoon. Everyone waiting behind you stands there too.

The timeout is the ten minutes. The taxi is your fallback.

One call path has several different timeouts. Mixing them up causes most timeout bugs:

| Timeout | What it bounds | NexusCommerce example |
|---|---|---|
| **Connect timeout** | Opening a TCP and TLS connection | 1 second to reach ShipWise |
| **Attempt timeout** | One try, from sending to the last byte of the reply | 1.2 seconds per price call |
| **Total timeout (deadline)** | All tries, including the waits between them | 4 seconds for the whole quote |
| **Server request timeout** | How long our own endpoint works on a request | 8 seconds for `POST /checkout/quote` |
| **Infrastructure timeouts** | Gateways and load balancers on the way | Front Door, API Management, Container Apps ingress |

**The steps, in plain words:**

1. Measure how long the dependency takes when it is healthy: p99 and p99.9, not the average.
2. Set the **attempt timeout** a little above the healthy p99.9. ShipWise's p99.9 is about 900 ms, so use 1.2 seconds.
3. Set the **total budget** from what the caller can afford: how long the buyer will wait, minus the work your own service must still do afterwards.
4. Make every outer timeout **longer** than the inner ones, with some margin, so the innermost layer gives up first.
5. Pass the **time left** down the chain (deadline propagation), so no later call starts a new, longer clock.
6. Use **cooperative cancellation**: pass a `CancellationToken` (a "please stop" signal) everywhere, so giving up really frees the thread, connection and memory.
7. When the timeout fires, treat the result as **unknown**, not as "failed". The other side may still finish the work.

The last point decides whether a retry is safe, so it is worth a picture. Here is a correct set of nested budgets next to the upside-down set NexusCommerce really had:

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

In the upside-down set, the buyer gave up at 15 seconds, but the server kept a thread busy for up to 300 seconds for them. This is **zombie work**: effort on a request that nobody is waiting for.

> 🔗 **Deep dive:** To learn how to choose a timeout from the p99 and pass deadlines on, see [System Design · Ch 8 · Rate limiting and fault tolerance — Timeouts and deadline propagation](#sd-resilience/h-timeouts-and-deadline-propagation). Also see [Services · Ch 5 · Idempotency, retries and sagas — Timeouts and deadlines](#services-resilience/h-timeouts-and-deadlines). This chapter looks at where timeouts live and how they work with the other patterns.

#### Why the timeout didn't save the thread pool

This part surprised Rohan. Suppose NexusCommerce had set a 1.2-second timeout. Would the thread pool still have run out?

Partly yes, because of `.GetAwaiter().GetResult()`. A timeout in modern .NET, including every Polly v8 (a .NET resilience library) timeout, is **cooperative**. It cancels a `CancellationToken`, and the awaited work stops when it sees the token.

If the calling thread is **blocked** on `.GetResult()`, it stays blocked until the task finishes or fails. With a timeout, that is 1.2 seconds instead of 100, which helps a lot. But every waiting call still holds a whole thread, and in a traffic spike the pool still runs out.

> **Watch out!** Polly v8 supports only **cooperative** (optimistic) timeouts. If the code inside the pipeline ignores the cancellation token, the timeout cannot stop it. Every pattern in this chapter needs async code all the way down, with the token passed to every call.

### Pattern boundaries

| | Details |
|---|---|
| **When to use it** | Every network call. Every wait on a lock, semaphore or queue. Every call into a vendor's SDK. Every incoming endpoint (a server request timeout). |
| **When NOT to use it** | Do not put a short HTTP timeout on work that is long by nature, like a 4-minute price list build, and hope. Change the way you talk to it: [Chapter 10](#dp-claim-check-async) makes it asynchronous. Do not add a timeout to CPU work inside the process instead of fixing the method. |
| **Hard boundaries** | A timeout stops **your** waiting, not the remote work. A timeout that is too tight turns normal delay into failures, and these then open breakers. An outer timeout shorter than the inner ones causes zombie work. A timeout on a write that is unsafe to repeat leaves you not knowing if it happened. |

**Ways to over-build it:**

- **A different timeout at every call**, chosen by feeling. Put timeouts in the pipeline for each dependency and take them from measured percentiles.
- **One timeout for every dependency.** ShipWise prices (p99 450 ms) and TaxCalc batch checks (p99 6 s) cannot share one number.
- **Timeouts with no cancellation.** The caller stops waiting, but the work and its resources carry on.

**Trade-offs and costs:**

- Tight timeouts mean faster failure, but more false failures when the dependency is slow but healthy. For example, a limit of 300 ms would lose good prices on every normal Monday.
- Loose timeouts mean fewer false failures, but each slow call holds resources longer. Little's Law shows the cost.
- Timeouts need **care over time**. Suppose ShipWise adds a feature and its healthy p99 moves from 450 ms to 900 ms. Then a 1.2-second attempt timeout starts to fail 1% of good calls.

"A timeout means it didn't work," Rohan says. "So I send it again."

"You ordered a truck and heard nothing," Amit answers. "How many trucks come tomorrow?"

"One," Rohan says, and then, slowly: "Or two."

> **Boundary check:** a timeout tells you "I do not know", never "it did not happen". Anything with side effects needs an idempotency key before you may retry after a timeout.

### Monolith vs distributed

| | Inside one process | Across the network |
|---|---|---|
| **What can hang** | Locks, database commands, a stuck background job | Every call: DNS, connect, TLS, a slow server, a half-open connection |
| **Usual timeouts** | SQL command timeout, lock wait timeout, `SemaphoreSlim.WaitAsync` with a timeout | Connect, attempt, total and server request timeouts, plus every proxy on the way |
| **What a timeout means** | Usually "the work did not happen" (the transaction is rolled back) | "Unknown": the other side may have finished |
| **Who else has a clock** | Nobody | Browser, Front Door, API Management, ingress, sidecar, vendor gateway |

In the year-1 monolith, the shipping module was a call inside the process. There was no network step and nothing to time out. The split in year 2 put a network between checkout and ShipWise's adapter, and the code did not notice.

Most timeout incidents start like that: a call that used to be local becomes remote.

### Azure and C# implementation

**The plan, in plain words:**

1. Make the price path **async all the way**, passing the request's `CancellationToken` down.
2. Give every incoming endpoint a **server request timeout**, so a stuck request is cancelled even if a later layer behaves badly.
3. Give the ShipWise client its own **connect timeout**, and set the `HttpClient` timeout to infinite so that the resilience pipeline controls time.
4. Let the resilience pipeline control the **total** and **attempt** timeouts (shown in full in the combined pipeline later).
5. Line up the **infrastructure** timeouts so each outer layer is longer than the inner one.

First, fix the sync over async. It is small, but nothing else works without it:

```csharp
// ShippingQuoteService.cs (step 1: async with a token; the Fallback section adds the rest)
public sealed class ShippingQuoteService(ShipWiseRatesClient rates)
{
    public Task<ShippingQuote> GetQuoteAsync(Consignment consignment, CancellationToken ct) =>
        rates.GetRatesAsync(consignment, ct);   // the token carries the request's deadline down
}
```

Then the timeout for incoming requests. The request timeouts middleware of ASP.NET Core cancels `HttpContext.RequestAborted` when a policy's time is up. Then every awaited call that got the token stops:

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

> **Watch out!** The request timeouts middleware only sends a cancel signal. Code that ignores the token keeps running. It also does not work while a debugger is attached, which confuses people who test on their own machine. Check the docs for the current behaviour.

Next, the connection settings of the ShipWise client. The connect timeout is set on the handler. `HttpClient.Timeout` is set to infinite, because the resilience pipeline (added later) controls the total and attempt timeouts.

If you leave the default 100 seconds, it does no harm. If someone "tightens" it to 3 seconds, it cuts across your retries without any message.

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

Last, the infrastructure on the way. Each part has its own clock, and they must fit inside each other:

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

> **Try this yourself:** list every part between a buyer's browser and ShipWise, and write down its timeout. If an outer number is smaller than an inner one, you have found a zombie-work bug. If you cannot find a number at all, you have found a 100-second default.

## Pattern: Retry with exponential backoff and jitter

A retry tries a failed call again. **Backoff** means waiting longer each time. **Jitter** adds a random amount, so clients don't all retry together.

> [!CAUTION]
> Retry at one layer only, and only calls that are safe to repeat.

### The core mechanics

**In plain English:** many failures are **transient** (they pass by themselves): a lost packet, a failover, a short overload. Trying again a moment later often works. Do it only for the right errors, after a growing, random delay, and only while you can afford the extra load.

**An everyday example:** a radio station opens its phone lines for a contest at 9:00. If everyone who hears a busy tone calls again at once, the lines stay blocked for ever. Suppose everyone waits a random few seconds, then waits longer (and random) after the next busy tone, and gives up after three tries. Then the calls spread out and the lines clear.

The **growing** wait is exponential backoff. The **random** part is jitter. Giving up is the retry limit. If the station could say "only one in ten callers may call again", that would be a **retry budget**.

This site already covers the formula, full jitter and the basic "retry this, not that" table well. So here they are in short. Wait a random time between zero and `min(cap, base × 2^attempt)`. Retry only transient failures. Retry only operations that are idempotent or carry an idempotency key.

> 🔗 **Deep dive:** For a detailed guide, see [System Design · Ch 8 · Rate limiting and fault tolerance — Retries done right: backoff, jitter and budgets](#sd-resilience/h-retries-done-right-backoff-jitter-and-budgets). To see how retrying everywhere multiplies, read [Services · Ch 5 · Idempotency, retries and sagas — Retries done right](#services-resilience/h-retries-done-right).

This chapter goes three levels deeper.

#### Deeper 1: retry budgets, made concrete

A retry **limit** ("at most 2 retries") limits the damage per request. It does not limit the damage per **second**. When every request fails, a limit of 2 still gives three times your traffic, exactly as at 10:07.

A retry **budget** limits the total: "retries may add at most 10% to our normal traffic to ShipWise". There are two proven shapes:

| Shape | How it works | Where it comes from |
|---|---|---|
| **Token bucket** | Each new request puts part of a token (say 0.1) in the bucket. Each retry takes out one whole token. No token, no retry. A small maximum allows short bursts. | `RetryBudget` in Twitter's Finagle. Retry throttling in gRPC works on the same idea |
| **Ratio window** | Count requests and retries over the last 10 seconds. Allow a retry only while retries are under 10% of requests. | Common in service meshes and in the retry advice of the Google SRE book |

When ShipWise is healthy, almost nothing fails, the bucket stays full, and rare short failures are retried as before. When ShipWise is sick, the bucket empties in seconds and retries stop. Your extra load is at most about 10%, however many requests fail. For example, at 180 calls a second, retries add about 18 calls, not 360.

> **Aha!** A retry limit protects the **user** from waiting for ever. A retry budget protects the **dependency** from you. You need both, and only the budget would have stopped 10:07.

#### Deeper 2: idempotency boundaries decide where retries may live

A retry is safe only inside a boundary where **doing the operation again cannot change the result**. The owner of the idempotency promise sets that boundary. So it is a design decision, not a library setting.

For ShipWise, the three operations are of three different kinds:

| Operation | Side effect | Idempotent? | Where the retry may live |
|---|---|---|---|
| `POST /v2/rates` (freight price) | None: it is a calculation | Yes, by nature (even though it is a `POST`) | The HTTP client pipeline, with a budget |
| `POST /v2/shipments` (book a pickup) | Books a truck and costs money | Only with ShipWise's `Idempotency-Key` header | The Service Bus consumer that books it, keyed on the order and parcel group |
| `GET /v2/tracking/{id}` | None | Yes | The HTTP client pipeline, or not at all (it is refreshed every few minutes anyway) |

**The rule:** retry the **smallest unit that you can prove is idempotent**, at the layer that **owns the key**. For booking a shipment, that is not the HTTP call alone. It is the step "book shipment for parcel group C of order O", whose idempotency key is built from `O` and `C`. Retrying the HTTP call without the key could book two trucks. Retrying the whole saga step with the key is safe at any layer that passes the key on.

> 🔗 **Deep dive:** To learn how an idempotency key works from start to end, see [Services · Ch 5 · Idempotency, retries and sagas — How an idempotency key works](#services-resilience/h-how-an-idempotency-key-works). For the rules for choosing keys, see [Messaging · Ch 2 · Delivery, ordering and idempotency — The rules for idempotency keys](#messaging-delivery/h-the-rules-for-idempotency-keys).

#### Deeper 3: retry storms outlive their cause

This puzzled Seema: ShipWise recovered at 10:41, so why was checkout down until 11:05?

Retries had pushed NexusCommerce into a **metastable failure**: a bad state that keeps itself going after the first cause has gone. Researchers (Bronson and others, "Metastable Failures in Distributed Systems", HotOS 2021) describe the pattern.

A trigger (ShipWise slows down) pushes the system into overload. A **sustaining effect** (here, retries plus queued zombie work plus restarts) keeps it overloaded even after the trigger is gone. For example, at 10:50 the program still asked for truck prices for buyers who had closed the page long ago.

The fix is never "wait for the dependency". The fix is to remove the sustaining effect: stop retrying, throw away the queue, or switch off the feature.

The two ways a failing call can go:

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

> 🔗 **Deep dive:** For the maths of retries multiplying across layers, see [Messaging · Ch 8 · Poison messages, DLQs and sagas — Retry budgets: the multiplication nobody does](#messaging-failures/h-retry-budgets-the-multiplication-nobody-does). Also see [System Design · Ch 8 · Rate limiting and fault tolerance — How bad is a retry storm?](#sd-resilience/h-how-bad-is-a-retry-storm).

**The retry steps NexusCommerce chose, in plain words:**

1. **Sort** the result: transient (timeout, connection failure, `408`, `429`, `502`, `503`, `504`) or permanent (other `4xx`, input and business errors).
2. If it is permanent, **stop**. Return the error.
3. If the operation is not inside an **idempotency boundary**, stop, even if the error looks transient.
4. Ask the **retry budget** for a token. If there is none, stop.
5. If the server sent **`Retry-After`**, wait at least that long. If not, wait a **full-jitter** exponential delay (random, growing), with a maximum.
6. If the **total budget** left cannot fit the delay plus one more try, stop now and do not waste the delay.
7. Try again, up to the **retry limit**, then stop.

Here are the same steps as a decision chart that you can put above your desk:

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
| **When to use it** | Transient faults on operations that are idempotent or keyed: short network failures, failovers, `429` and `503` with `Retry-After`. Calls where a short delay is fine for the user. Message consumers, where the broker (message server) delivering again is the retry. |
| **When NOT to use it** | Permanent errors. Operations unsafe to repeat and without a key. Overload that you caused yourself (retrying makes it worse). Calls for a waiting user with no time left in the budget. More than one layer of the same call path. |
| **Hard boundaries** | Retries multiply across layers. A retry can succeed **after** the user has given up (zombie work). Retries hide unreliability from dashboards unless you record them. A retry on a different replica may read old data. |

**Ways to over-build it:**

- **Retrying everything everywhere** "to be safe". Each layer feels responsible, and together they make a storm.
- **Long, complex retry plans** (7 tries over 5 minutes) on a call a user waits for. A buyer will not wait 5 minutes. Long plans belong in message consumers ([Messaging · Ch 8 · Poison messages, DLQs and sagas — The three-tier retry pattern](#messaging-failures/h-the-three-tier-retry-pattern)).
- **Retrying inside a database transaction**, holding locks during the waits.

**Trade-offs and costs:**

- Every retry adds delay to the unlucky request, even when it succeeds.
- Retries make success rates look better while the dependency gets worse. Always record **tries**, not only results.
- With budgets, during a real outage, some requests that **would** have worked on a retry will fail. That is the trade: a few extra failures in return for not knocking the dependency over.

"So we give up on orders that could have worked?" Divya asks.

"On a few," Kiran says. "Last time, we saved nobody and lost 2,140 baskets."

> **Boundary check:** retries are for faults that go away by themselves. If the fault is overload, the retries are the overload.

### Monolith vs distributed

| | Inside one process | Across the network |
|---|---|---|
| **What fails for a moment** | A deadlock victim, a lock timeout, an optimistic-concurrency conflict | Packets, connections, failovers, throttling, rolling deployments |
| **Usual retry** | Run the unit of work again in a new transaction (EF Core's execution strategy does this for transient SQL errors) | Retry in the HTTP pipeline, SDK retry, broker delivering again |
| **Idempotency** | The transaction is rolled back, so repeating is safe by itself | Must be designed: keys, unique rules, inbox tables |
| **Storm risk** | Low: one process, one retry layer | High: every step can retry, and the counts multiply |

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

The distributed side has four places that **could** retry. The design decision is to choose exactly one for each call path, and to turn the others off on purpose.

### Azure and C# implementation

**The plan, in plain words:**

1. Write a small **retry budget** (token bucket) for each dependency that is safe with many threads, registered as a single shared object.
2. Add a Polly v8 **retry strategy** that sorts results, asks the budget, obeys `Retry-After`, and uses exponential backoff with jitter.
3. Protect the ShipWise **booking** call with an idempotency key. Move it off the checkout path into a Service Bus consumer, so its retry lives with the broker.
4. Set the retry settings of **Azure SDK clients** once, and never wrap them in a second Polly retry.
5. Record a metric (a counted number) for every retry, so dashboards show the effort, not only the result.

> **Why Service Bus for the booking, and not a direct call?** A buyer must see the order, not the pickup of the parcel. So the booking can wait while ShipWise has a bad morning. Service Bus keeps the message, tries 10 times by default, and then puts it into the dead-letter queue. The shipping price stays a direct call, because the page needs that answer. **I'd change when** the buyer must see the pickup time before paying. [Duel in detail](#why-messaging/h-service-bus-or-a-direct-call)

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

With `depositPerRequest = 0.1`, normal retries cannot be more than about 10% of requests. `maxTokens = 20` lets a quiet replica take a short burst of failures. Each replica applies the same ratio to its own traffic. So all replicas together stay near 10% with no shared state.

The sorting of results, written once and used by the retry, the breaker and the fallback:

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

The retry strategy, as it appears inside the ShipWise price pipeline (the full pipeline comes later):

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

> **Watch out!** Check the exact option names (`ShouldRetryAfterHeader`, `MaxDelay`, `AttemptNumber`) against the versions of `Microsoft.Extensions.Http.Resilience` and Polly that you install. They have changed between minor versions. Also check whether your version runs `ShouldHandle` after the last try. If it does, the budget pays for a retry that never happens, which errs on the safe side.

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

The booking client's pipeline has timeouts and a circuit breaker, but **no retry strategy**. The broker delivering again, with a delay and a dead-letter queue (for messages that keep failing), already does that job.

> 🔗 **Deep dive:** The broker can do the retry job, with delayed retry and dead-lettering. To see how, read [Messaging · Ch 8 · Poison messages, DLQs and sagas — The three-tier retry pattern](#messaging-failures/h-the-three-tier-retry-pattern).

Azure SDK clients already retry. Set them up **once** and do not wrap them in Polly:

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

> **Mini-challenge:** the TaxCalc client in the Invoicing service is an Azure Function that calls TaxCalc through an `HttpClient` with a standard resilience handler (2 retries). A Service Bus message starts the Function, with `MaxDeliveryCount = 10`. When TaxCalc is down, how many calls can one message cause, and what would you change?

<details><summary>Answer</summary>

Each delivery makes up to 3 calls (1 + 2 retries), and the message is delivered up to 10 times. That is up to **30 calls per message**, all within the lock periods, with no real wait between deliveries.

Choose one layer. Either keep the HTTP retries small and make the broker side use a delayed retry (schedule the message again with a growing delay and a lower delivery count). Or remove the HTTP retry completely and let the broker's delayed delivery be the only retry.

Also add a consumer circuit breaker that **pauses** the processor while TaxCalc is down. Then messages wait in the queue and do not use up their delivery count.

</details>

> 🔗 **Deep dive:** To see how the consumer breaker that pauses the processor is built, read [Messaging · Ch 8 · Poison messages, DLQs and sagas — Circuit breakers for consumers: pause, don't burn](#messaging-failures/h-circuit-breakers-for-consumers-pause-don-t-burn).

## Pattern: Circuit Breaker

A circuit breaker stops calls to a dependency that keeps failing. It gives that system time to recover.

**Think of it like this:** the fuse box in a house cuts the power before the wires get too hot.

### The core mechanics

**In plain English:** a circuit breaker watches the calls to one dependency. When too many of them fail, it **stops making the calls** for a while and fails them at once. Then it carefully lets one test call through, to see if the dependency has recovered.

**An everyday example:** a road closed sign. When a bridge ahead is blocked, the road authority does not let every car drive twenty kilometres to find out. It puts a sign at the junction, and drivers take the other route at once (fail fast, use the fallback).

After a while, a patrol car goes to check the bridge (half-open). If it is clear, the sign is removed (closed). If not, the sign stays for another while (open again).

Why does failing fast help, if the call would fail anyway?

- **It protects you.** An open breaker returns in microseconds. So threads, connections and bulkhead slots are not held for 30 seconds each.
- **It protects the dependency.** A sick ShipWise that is trying to fail over does not need 540 calls a second from you.
- **It gives the user an answer** sooner, usually the fallback.

**The steps, in plain words** (Polly v8's breaker based on failure ratio):

1. **Closed:** let calls through. Record each result that counts (failures as you define them) in a **sampling window** of, say, 30 seconds.
2. If the window saw at least the **minimum throughput** of calls, and the **failure ratio** is over the limit (say 50%), **open** the breaker.
3. **Open:** reject every call at once with a `BrokenCircuitException` for the **break duration** (say 20 seconds).
4. When the break ends, go **half-open**: allow one test call through.
5. If the test succeeds, **close** the breaker and reset the window. If it fails, **open** again, maybe for longer.
6. **Isolated** (by hand): a person can force the breaker open, for example during ShipWise's announced maintenance, until they close it again.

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

> 🔗 **Deep dive:** For the basic three states and a tuning table, see [System Design · Ch 8 · Rate limiting and fault tolerance — Circuit breakers](#sd-resilience/h-circuit-breakers). Also see [Services · Ch 5 · Idempotency, retries and sagas — Circuit breakers: the fuse box](#services-resilience/h-circuit-breakers-the-fuse-box). Here we look at sampling windows, the scope for each dependency, and breakers that never close.

#### Sampling windows, and the maths of many replicas

A breaker does not see "ShipWise". It sees **the calls of one replica** through **one pipeline object**. This has a result that is easy to miss:

| Situation | Calls per replica per 30 s window | `MinimumThroughput = 20` |
|---|---|---|
| Monday peak, 12 replicas, 180 calls/s | about 450 | Breaker can open within seconds |
| Tuesday afternoon, 12 replicas, 30 calls/s | about 75 | Fine |
| Peak after scaling out to 40 replicas | about 135 | Fine |
| Saturday night, 4 replicas, 2 calls/s | about 15 | **Never opens**: below the minimum |

On Saturday night, the breaker cannot open, because it never gets enough evidence. That is acceptable only because the **timeout** and the **bulkhead** still protect each replica. A breaker is the third line of defence, not the first.

Polly v8 keeps its health numbers in small time groups inside the sampling duration, so old results leave the window smoothly. The standard handler also checks that the sampling duration is at least twice the attempt timeout, so a window can always hold complete tries. Check the docs for the exact rule in your version.

> **Watch out!** Do not try to fix low traffic per replica with a **shared** breaker that keeps its state in Redis. You would add a network dependency to the thing that protects you from network dependencies. Accept that quiet replicas rely on timeouts and bulkheads, or lower the minimum throughput for that dependency.

#### How wide should one breaker be?

A breaker should cover exactly one **failure domain**: a set of calls that usually fail together. If it is too wide, one broken endpoint cuts off healthy ones. If it is too narrow, the breaker never sees enough calls.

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
    SUP --> S1["Geeta's paint stock API"]
    SUP --> S2["Tools distributor stock API"]
    SUP --> S3["Timber merchant stock API"]
```

- **At least one per dependency.** ShipWise and TaxCalc never share a breaker.
- **One per group of endpoints** when the vendor's endpoints fail separately. ShipWise prices and bookings run on different server groups, so one can be down while the other is fine.
- **One per host** when you call many copies of "the same" API. Larger suppliers offer their own stock APIs. One wood supplier's broken server must not open the breaker for Geeta's paint stock. `Microsoft.Extensions.Http.Resilience` can create a separate pipeline, and so a separate breaker, per authority (protocol, host and port).
- **Not per customer**, usually. Buyers do not make ShipWise fail. The exception is when a dependency really is per customer, like the supplier stock APIs above, where "customer" and "host" are the same thing.

#### Breakers that never close (and never open)

These are the classic ways a breaker behaves badly:

| Symptom | Cause | Fix |
|---|---|---|
| **Never closes** after the dependency recovers | The test call takes a cold path (nothing warmed up) and goes over the attempt timeout | Give the test call a more generous timeout, or judge a small group of test calls |
| **Never closes** | The breaker counts `400` replies from one buyer's bad address, which fails for ever | Count only failures that mean "the dependency is sick" |
| **Flaps** open and closed every 20 seconds | The break is too short for the dependency to recover | Make the break longer after repeated failures, with a maximum |
| **Never opens** | Minimum throughput is higher than the traffic per replica | Set it per replica, not for all replicas |
| **Opens for healthy endpoints** | One breaker shared by endpoints or hosts | Give each failure domain its own breaker |

> **Production war story:** this is the classic "breaker that never closed". One slow test call kept opening the breaker again for 40 minutes. For the story, see [System Design · Ch 8 · Rate limiting and fault tolerance — Production war stories](#sd-resilience/h-production-war-stories).
>
> NexusCommerce read it the week after the incident. So every test call now has its own, more generous timeout.

### Pattern boundaries

| | Details |
|---|---|
| **When to use it** | Any remote dependency with enough traffic to judge, where failing fast is better than waiting: vendor APIs (ShipWise, TaxCalc, PayRail), internal services, supplier stock APIs. Queue consumers whose next system can go down (pause the processor). |
| **When NOT to use it** | Calls with very little traffic (the breaker cannot get evidence, so rely on timeouts). Calls with no useful alternative **and** no cost of waiting, like a night batch that should just retry later. Around your own main database, where "open" means "the whole service is down anyway": use timeouts and connection pool limits instead. |
| **Hard boundaries** | Breaker state is per replica, not shared. An open breaker with no fallback only gives **faster errors**. Breakers trip on partial outages and cut off the healthy part. Breakers with the wrong scope create outages that did not exist. |

**Ways to over-build it:**

- **A breaker on every method call**, even calls inside the process. A breaker needs a failure domain on the other side of a network.
- **Sharing breaker state between replicas** through a cache.
- **Connecting breaker state to health probes.** Suppose the ShipWise breaker is open and your readiness probe says "unhealthy". Then Container Apps takes every replica out of service, and a ShipWise outage becomes a full NexusCommerce outage. Health endpoints should report **your** health. [Chapter 12](#dp-ops-security) covers health endpoint monitoring properly.

**Trade-offs and costs:**

- Breakers give up a little availability during recovery (some calls that would have worked are rejected) for much more stability during failure.
- Tuning is real work, and it changes as traffic changes. Treat the settings as configuration, not fixed values.
- Every breaker needs an owner, a dashboard and an alert. A breaker that opens without any signal hides an outage. For example, every freight price is an estimate for a week, and nobody asks why.

> **Boundary check:** a circuit breaker decides **whether** to call. It never decides **what the user sees** when it does not. That is the job of the fallback. Without one, a breaker only makes failure faster.

### Monolith vs distributed

| | Inside one process | Across the network |
|---|---|---|
| **Is a breaker useful?** | Rarely. Code inside a process does not "go down" separately, and a crash takes the whole process. | Yes, for every important remote dependency. |
| **Where it does appear** | Around a shared, slow resource such as a file share or an old COM component | Per dependency, per endpoint group, or per host |
| **Where the state lives** | One object, so the breaker sees all traffic | One per replica, each with part of the evidence |
| **What "open" protects** | The process's threads | Threads, connections, bulkhead slots, and the dependency itself |

The year-1 monolith called LedgerPro, the old accounting system, through a SOAP client in the same process. Even there, Vivek put a breaker around it, because LedgerPro was always a remote system. The monolith just reached it directly.

The lesson: the question is not "monolith or microservices?". It is "is there a network and a separate failure domain on the other side?"

### Azure and C# implementation

**The plan, in plain words:**

1. Add a **failure ratio breaker** to each ShipWise pipeline that counts only failures that mean "ShipWise is sick".
2. Set its scope: one pipeline per endpoint group, and **one per authority** for supplier stock APIs.
3. Offer a **state provider** for dashboards and fallbacks, and a **manual control** so the on-call person can isolate ShipWise during announced maintenance.
4. Log and count every **change of state** (opened, half-opened, closed), and alert on "open for more than 2 minutes".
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

Polly v8 also lets you calculate the break duration at each opening with `BreakDurationGenerator`. NexusCommerce uses it to grow the break from 20 seconds to at most 2 minutes after repeated failed tests. The values it receives have changed between versions. So check the docs before you copy anyone's code, including this chapter's.

The manual switch, for the on-call person, protected by a permission policy:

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

> **Watch out!** A manual control works per **process**. Isolating through one replica's endpoint isolates one replica. NexusCommerce drives the switch from a feature flag in **App Configuration**, which every replica watches. The endpoint above is only for testing one replica. [Chapter 12](#dp-ops-security) covers the external configuration store.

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
    .SelectPipelineByAuthority();   // a timber merchant's outage can't open Geeta's breaker (check the docs)
```

**Azure settings that go with it:**

- **Application Insights** gets breaker changes as logs, and Polly's metrics (how to connect them is in the combined section). An Azure Monitor alert fires when `OnCircuitOpened` events for a pipeline are above zero for 2 minutes in a row.
- **App Configuration** holds the limits and the "isolate ShipWise" flag, so the on-call person can tune without a deployment.
- **Container Apps** health probes call a `/healthz/live` endpoint that checks only the process itself. ShipWise is shown on a **dependency dashboard**, never in a probe.

> **Mini-challenge:** after the fix, the ShipWise price breaker opens every Monday at 09:00 for about 20 seconds and then closes. ShipWise's own dashboards show nothing wrong. What is the most likely cause, and what would you check first?

<details><summary>Answer</summary>

At 09:00 on Monday, traffic jumps and new replicas start. There are two likely causes. **Cold connections:** the first calls from new replicas pay for DNS, TCP and TLS set-up, and some go over the 1.2-second attempt timeout.

Or there may be a **burst** that for a moment goes over ShipWise's agreed rate limit. It returns `429`s that the breaker counts. Compare the times the breaker opened with replica start times and with `429` counts.

Fixes: open connections before they are needed at start-up. Keep `PooledConnectionLifetime` reasonable. Give new replicas a slightly longer attempt timeout. Decide whether `429` should count for the breaker, or be handled only by the retry with `Retry-After`.

</details>

## Pattern: Bulkhead

A **bulkhead** limits how many resources one dependency can use. If it goes slow, the rest of the app keeps working.

### The core mechanics

**In plain English:** a bulkhead gives each dependency, workload or customer its **own limited share** of your resources. So one of them can only use up its own share. When the share is full, extra work is rejected **at once**, and does not queue until everything drowns.

**An everyday example:** a supermarket with separate tills. If the card reader at one till dies and its queue reaches the door, the other tills keep serving. The **express lane** for ten items or fewer is also a bulkhead: one customer with three full trolleys cannot block everyone who is buying milk.

NexusCommerce has its own trolley customer: Mary's refill order for 400 stores.

At 10:03, every request on a replica used one thread pool. So ShipWise's slowness took capacity from search and order history too. A bulkhead would have limited ShipWise's share: "at most 24 ShipWise price calls in progress per replica. The 25th fails at once and gets the fallback."

**The kinds of bulkhead, from lightest to strongest:**

| Kind | What it isolates | NexusCommerce example |
|---|---|---|
| **Concurrency limit** | Calls in progress to one dependency | 24 ShipWise price calls per replica, no queue |
| **Connection pool** | Network connections to one host | A separate `SocketsHttpHandler` per named client |
| **Thread pool separation** | Threads per dependency (the classic Hystrix model) | Rarely needed in async .NET: concurrency limits do the job without their own threads |
| **Partition separation** | Queues, topics or database containers per workload | A separate Service Bus queue for bulk EDI orders |
| **Deployment separation** | Whole processes and their scaling | Checkout and order history as separate container apps |
| **Per-customer separation** | A share of capacity per customer | Each buyer limited to a fair number of checkouts at once |
| **Stamp separation** | Whole copies of the platform | Deployment stamps, in [Chapter 11](#dp-geode-stamps) |

**The steps, in plain words:**

1. List the things that can **use up** a shared resource: dependencies, workloads, customers.
2. For each, decide what it may use: permits (slots), connections, replicas, a queue.
3. **Size** each compartment with Little's Law: peak requests per second × healthy p99 time × some spare.
4. When a compartment is full, **reject at once** (no queue, or a very short one) and use the fallback.
5. **Measure** rejections for each compartment. Rejections while the dependency is healthy mean the compartment is too small.
6. Check the sizes again whenever traffic or speed changes.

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

Not every noisy neighbour (someone who takes too much of a shared thing) is a dependency. On Monday mornings, Mary's buying team sends **EDI bulk orders** (orders sent as electronic files): hundreds of store orders in one file, each with dozens of lines.

Before year 3, those orders used the same queue and workers as everyone else's. So a small buyer's single order could wait 20 minutes behind Mary's batch.

Two bulkheads fix this, at two levels:

- **At the API:** each buyer gets a fair number of checkout requests at once, split by buyer, with more for larger contract levels. A buyer over their share gets `429` with `Retry-After`, and everyone else is not affected.
- **In the pipeline:** bulk EDI orders go to their **own Service Bus queue**, processed by their **own** container app with its own scale limit. So they can never use more than their share of workers or database connections.

"You want to tell our biggest buyer to wait?" Divya asks.

"For a moment, yes," Kiran says. "Geeta has one order. Why should it stand behind Mary's 400?"

> 🔗 **Deep dive:** For limiting methods per key (token bucket, sliding window) and where to use them, see [System Design · Ch 8 · Rate limiting and fault tolerance — What to limit by](#sd-resilience/h-what-to-limit-by). A per-customer bulkhead is the **concurrency** version of a per-customer rate limit. It limits how much is in progress, not how much arrives per second.

### Pattern boundaries

| | Details |
|---|---|
| **When to use it** | A service calls several dependencies with different reliability. Workloads with different importance share a process. One customer can create far more work than others. Any shared resource (threads, connections, workers, database connections) that one user of it could use up. |
| **When NOT to use it** | Tiny services with one dependency, where splitting capacity only wastes it. Instead of timeouts: a compartment whose slots are each held for 30 seconds is still a jam, just a smaller one. Instead of capacity: if every compartment is full on a normal day, you need more capacity, not more compartments. |
| **Hard boundaries** | Compartments that are too small reject healthy traffic. Too many compartments leave one idle while another is full. A bulkhead early in the path does not help if every compartment shares one database later. A queue inside a bulkhead only moves the waiting somewhere else. |

**Ways to over-build it:**

- **A bulkhead per endpoint**, each with a hand-tuned number whose reason nobody remembers.
- **Long queues** (`queueLimit: 1000`) "so nothing is rejected". Then requests wait 30 seconds in the queue and fail anyway.
- **Bulkheads with no metrics.** You cannot tell "too small" from "working as planned" unless you count rejections and compare them with the dependency's health.

**Trade-offs and costs:**

- Separation costs **use of capacity**: free slots in ShipWise's compartment cannot help catalogue search.
- Deployment and partition bulkheads cost **running work**: more container apps, more queues, more dashboards.
- Per-customer bulkheads need a **fairness rule** that product owners agree to. Divya decides who gets bigger compartments, not the SRE team.

> **Watch out!** `SocketsHttpHandler.MaxConnectionsPerServer` alone is **not** a bulkhead. When all connections are busy, extra requests wait in the handler's internal queue until a connection is free or a timeout fires. That is a queue, not a wall. Put a concurrency limiter with no queue in front of it so it fails fast.

> **Boundary check:** a bulkhead limits how much of **you** a problem can use. It does not make the problem smaller. And a compartment sized for a quiet week will reject your busiest Monday.

### Monolith vs distributed

| | Inside one process | Across the network |
|---|---|---|
| **Compartments** | `SemaphoreSlim` per module, separate `Channel` queues, own background workers | Pools and limiters per client, separate queues, separate container apps, separate stamps |
| **What still leaks** | One thread pool, one memory heap, one CPU: a memory leak in one module still sinks everything | Shared databases, message servers and limits further down |
| **Strongest option** | Separate hosted services with separate limits | Separate deployments that scale on their own |
| **Per customer** | Limiters split by customer | Limiters split by customer, own queues for large customers, stamps |

In the year-1 monolith, the only real bulkhead was a semaphore (a counter of free slots) around each remote client. In year 3, NexusCommerce can move order history into its own container app. It then has its own replicas, threads and connection pools.

That is the strongest compartment short of a separate stamp. So order history kept working during the next ShipWise slowdown.

### Azure and C# implementation

**The plan, in plain words:**

1. Give each dependency its **own named or typed `HttpClient`**, and so its own connection pool.
2. Put a **concurrency limiter with no queue** in each dependency's pipeline, sized with Little's Law.
3. Add a **partitioned concurrency limiter** (split by key) on incoming checkout requests, keyed by buyer.
4. Move **order history** to its own container app, and **bulk EDI orders** to their own queue and worker.
5. Count rejections per compartment in Application Insights, and alert when rejections rise while the dependency is healthy.

The outgoing compartment, inside the ShipWise price pipeline:

```csharp
// Inside AddResilienceHandler("shipwise-rates", ...) — full pipeline later in the chapter
pipeline.AddConcurrencyLimiter(permitLimit: 24, queueLimit: 0);   // the 25th call fails fast
```

When the limiter rejects a call, Polly throws a `RateLimiterRejectedException`. The fallback treats it exactly like an open breaker.

The incoming compartment per buyer uses the rate limiting middleware of ASP.NET Core with a partitioned concurrency limiter:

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
            "national" => 60,     // Mary's tier: a bigger compartment, still a compartment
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

The deployment and partition compartments are infrastructure. Order history moves to its own container app. Bulk EDI orders get their own queue and a worker with a fixed maximum of replicas:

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

> **Watch out!** Before you copy the Bicep, check the current Container Apps API version. Also check the metadata names of the KEDA Service Bus scaler, and how managed identity is set up for scale rules. The shape stays the same. The property names change from time to time.

> 🔗 **Deep dive:** To learn how KEDA scales consumers from queue length, and where the real limits are, see [Messaging · Ch 9 · Dapr, KEDA and cloud-native consumers — KEDA: a thermostat that reads the queue](#messaging-dapr-keda/h-keda-a-thermostat-that-reads-the-queue).

## Pattern: Fallback

A fallback is what you show or do when the call fails. It must be honest, so users know what they are seeing.

### The core mechanics

**In plain English:** a fallback is the answer you give when the real answer is not available. It may be a cached value, a default, a smaller feature, or a clear "not right now". The people who own the business meaning decide it **in advance**. The code does not invent it at 10:07.

**An everyday example:** a restaurant whose card machine is broken. Good ones have a plan ("cash, or we take your number and charge you tomorrow") and tell you before you order. Bad ones find the problem when you pay and make something up.

**The steps, in plain words:**

1. For each dependency call, ask the business expert: "When this is not available, what is **true enough** to show, and what must we never pretend?"
2. Write the fallback where the **business meaning** lives (the domain service), not in the HTTP layer.
3. Start it on the "cannot get a real answer" results: open breaker, full bulkhead, timeout, no retries left.
4. **Label** reduced answers in the response, so the screen and later code can tell them apart.
5. Record every fallback as a metric, and test it in game days (planned failure practice).

```mermaid
flowchart LR
    Q["Quote request"] --> P{"ShipWise pipeline"}
    P -->|"live answer"| LIVE["Live freight quote"]
    P -->|"breaker open, bulkhead full,<br/>timeout or retries spent"| FB{"Fallback"}
    FB --> RC["Contract rate card estimate<br/>labelled as an estimate"]
    RC --> UI["Buyer sees: estimated freight,<br/>confirmed at dispatch"]
```

For freight prices, Divya's rule is exact: "Use the **contract rate card** (agreed price list) for the buyer's level and the weight group of the parcels. Label it as an estimate. If the confirmed freight at dispatch is higher, we pay the difference up to an agreed maximum." Seema agreed the maximum. That is a fallback with an owner.

### Pattern boundaries

| | Details |
|---|---|
| **When to use it** | Features that mostly read and have a useful reduced answer: freight estimates, suggestions, stock labels, "often bought together". Any feature where "something reasonable now" is better than "the exact answer in 30 seconds". |
| **When NOT to use it** | Moving money and credit decisions. If PayRail fails, it means "payment not taken", never "assume it worked". Anything where a wrong answer is worse than no answer. |
| **Hard boundaries** | A fallback **that lies** is worse than an error: an old price shown as current, a default credit limit shown as real. Fallbacks that were never tested fail exactly when needed. A fallback that calls another weak dependency only moves the outage. |

"Can't we just show zero for freight?" Rohan asks.

"Then the buyer is happy today," Seema says, "and phones me when the invoice comes."

> **Boundary check:** a fallback must be honest that it is a fallback. If the buyer, the invoice or the next service cannot tell a reduced answer from a real one, you have not built a fallback. You have built a bug.

### Monolith vs distributed

| | Inside one process | Across the network |
|---|---|---|
| **Usual trigger** | An error from a module | Open breaker, full bulkhead, timeout, retries used up |
| **Usual source** | Values calculated before, memory cache | A local cache, Azure Managed Redis, configuration, a fixed rate card |
| **Main risk** | Hiding real bugs as "fallback" | The fallback depends on another remote call that is also down |

### Azure and C# implementation

**The plan:** add a fallback at business level around the HTTP pipeline. Use Polly v8's fallback strategy so that it fits with the rest. Cache the rate card in memory and refresh it from **App Configuration** (it changes a few times a year). So the fallback needs **no** remote dependency at the moment it is used. A feature flag forces the fallback for game days.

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

> **Watch out!** `ConsignmentKey` must be the same key object in both places. In real code, put it in a small shared static class. What matters is the place: the fallback wraps the business call and returns a **labelled** `ShippingQuote`. An HTTP handler should not invent a `200 OK` that every caller would take for ShipWise's answer.

> 🔗 **Deep dive:** To learn how to choose reduced modes feature by feature, see [System Design · Ch 8 · Rate limiting and fault tolerance — Graceful degradation and fallbacks](#sd-resilience/h-graceful-degradation-and-fallbacks). Also see [Services · Ch 11 · Scale, reliability and cost — 9. Graceful degradation: bend, don't break](#services-scale/h-9-graceful-degradation-bend-don-t-break).

## Pattern: Hedging

Hedging sends a second copy of a slow request and uses the first answer. Use it only for reads that are safe to repeat.

### The core mechanics

**In plain English:** when a call takes longer than usual, send a **second copy** to another replica or region, and use the answer that arrives first. It fights the **slow tail** (the 1% of calls that hit a bad moment), not outages.

**An everyday example:** you wait for a lift that takes much longer than usual. You also press the button for the lift on the other side of the hall, and take the one that arrives first.

**The steps, in plain words:**

1. Send the request to the main endpoint.
2. If no answer arrives by about the healthy **p95** time, send a copy to a second endpoint.
3. Use the first successful answer. **Cancel** the other.
4. Allow only one extra try, and count it against the **retry budget**, so hedging cannot double your load during an incident.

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

> 🔗 **Deep dive:** For the maths of slow tails behind hedging ("The Tail at Scale"), see [System Design · Ch 8 · Rate limiting and fault tolerance — Hedged requests: taming tail latency](#sd-resilience/h-hedged-requests-taming-tail-latency).

### Pattern boundaries

| | Details |
|---|---|
| **When to use it** | Reads that are safe to repeat, against copied back ends, where p99 matters: freight prices from ShipWise's two regions, catalogue reads from replicas. |
| **When NOT to use it** | Writes, bookings and payments (hedging a shipment booking books two trucks). A dependency that is **overloaded**, where a second copy makes it worse. Dependencies with one endpoint, where the copy hits the same sick server. |
| **Hard boundaries** | Hedging always adds load. It needs real cancellation to free the losing try. It replaces retry for the same call: never use both. |

> **Boundary check:** hedging is for the slow tail of a healthy dependency. During an incident it is just a retry that does not wait, so let the budget and the breaker switch it off.

### Monolith vs distributed

Inside one process there is nothing to hedge against, because there is one copy of the code. Hedging exists only across a network with **more than one** independent replica. It is worth the extra load only where those replicas fail separately.

### Azure and C# implementation

`Microsoft.Extensions.Http.Resilience` has a standard hedging handler. It sends the extra tries to other endpoints and gives each endpoint its own breaker. NexusCommerce uses it only for the price client, with one extra try:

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

The routing API, the option names and the pipeline order per endpoint have changed between versions. So treat the code as a shape and check the docs. And keep the two clients separate: the hedged client for prices, and a client without hedging for anything with side effects.

## How these patterns combine

Each pattern alone fixes one link of the 10:03 chain. Together they form a pipeline.

"Does it matter which one comes first?" Rohan asks. It does. With one wrong **order**, every dashboard is green, and ShipWise still gets all the calls.

### The order inside one pipeline: Polly's rule

Polly v8 has one simple rule: **strategies run in the order you add them, and the first one you add is the outermost.** The outermost strategy sees the call first and the result last. Each strategy wraps everything added after it.

NexusCommerce's ShipWise price pipeline, outermost first:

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
| 1, outermost | **Fallback** | It must catch every way the inner layers can give up: open breaker, full bulkhead, total timeout, retries used up. It lives in the business pipeline, because only the business code knows what an honest replacement is. |
| 2 | **Total timeout** | Limits the whole operation, including the waits, so the buyer's budget is never passed. |
| 3 | **Concurrency limiter** (bulkhead) | One slot per **logical** call, kept during its retries, so the compartment counts buyers' requests and not tries. A rejection skips the retry completely: retrying into a full compartment is useless. |
| 4 | **Retry** | Wraps the breaker and the attempt timeout, so each try is judged by the breaker and limited by its own timeout. |
| 5 | **Circuit breaker** | Sees **every try**, including retries, so it gets evidence quickly. When open, it throws at once, and the retry's sorting treats that as "do not retry". |
| 6, innermost | **Attempt timeout** | Limits each try. Its `TimeoutRejectedException` counts as a failure for the breaker and as a transient error for the retry. |

What goes wrong with the wrong order:

| Mistake | What actually happens |
|---|---|
| Only one timeout, added **first** | It is a total timeout. One try can hang until it fires, so you rarely get a second try. |
| Breaker **outside** the retry | The breaker sees one result per logical call, after retries have hidden failures. It opens late, after ShipWise has already taken every retry. |
| Retry **outside** a limiter that has a queue, with rejections counted as transient | Every rejection is retried into the same full compartment, and the queue fills with retries. |
| Fallback **inside** the retry | The retry never sees a failure, so it never retries. The breaker never sees one either, so it never opens. All seems to "work", and ShipWise is hammered. |
| Total timeout **inside** the retry | It becomes a timeout per try. Nothing limits the whole operation. |

> **Aha!** The order in the standard resilience handler (rate limiter, total timeout, retry, circuit breaker, attempt timeout) follows the same thinking. NexusCommerce's own pipeline only moves the limiter inside the total timeout and adds a business-level fallback on top. When you are not sure, start from the standard order and give a reason for every change.

> 🔗 **Deep dive:** For the standard handler, its default order and the picture of boxes inside boxes, see [Services · Ch 5 · Idempotency, retries and sagas — Step 5: Polly v8 resilience with Microsoft.Extensions.Http.Resilience](#services-resilience/h-step-5-polly-v8-resilience-with-microsoft-extensions-http-resilience). For a worked pipeline for a payment company, see [System Design · Ch 8 · Rate limiting and fault tolerance — Calls to PaySetu: the resilience pipeline](#sd-resilience/h-calls-to-paysetu-the-resilience-pipeline).

### The whole ShipWise pipeline in one place

Here is every part from this chapter, put together. The option names are as of `Microsoft.Extensions.Http.Resilience` 10.x and Polly v8. Check the docs for your versions.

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

Position 1, the fallback, is the `shipping-quote` business pipeline from the Fallback section, wrapped around this client.

> **Watch out!** `RemoveAllResilienceHandlers()` exists for exactly the trap in the third war story below: a shared "service defaults" project that adds a standard handler to **every** `HttpClient`. Check that the method exists in your package version. If it does not, do not add defaults to all clients.

**Calls that are not HTTP** get the same patterns through a raw `ResiliencePipelineBuilder`, registered by name. Vivek's LedgerPro SOAP client is not an `HttpClient` pipeline, so it gets its own:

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

> **Watch out!** LedgerPro's `PostInvoice` is safe to retry only because Vivek's anti-corruption layer (translation layer) sends LedgerPro's own duplicate-check reference with every document ([Chapter 6](#dp-strangler-acl)). Without it, that one retry could post an invoice twice.

### Where each strategy lives: client, server, gateway or mesh

"I'll add a retry in the gateway too," Vivek says. "Two are safer than one."

"Two layers with three tries each are nine calls," Kiran answers. So read the row "Retry" first, and choose one place on purpose:

| Strategy | Client (the caller's code) | Server (the callee) | Gateway (Front Door, API Management) | Mesh or sidecar (Dapr, Envoy) |
|---|---|---|---|---|
| **Timeout** | Always: per try and total | Request timeouts that cancel work | Longer than the service's own | Per route, only if the client does not set one |
| **Retry** | Usually here: one layer, with a budget | Never retries for its callers | Avoid. At most connection failures on safe `GET`s | Here **or** in the client, never both |
| **Circuit breaker** | Per dependency, endpoint group or host | Does not apply: use load shedding (refusing extra work) | API Management backends can hold breaker rules (check the docs) | Outlier detection removes bad hosts |
| **Bulkhead** | Pools and limiters per client | Limits on incoming requests, split by customer, separate deployments | Rate limits and quotas per key | Connection pool limits per upstream |
| **Fallback** | The business service | Reduced responses, load shedding | Cached responses for safe reads | Rarely: it does not know the business meaning |
| **Hedging** | Client with routing to several endpoints | Does not apply | Does not apply | Some meshes support it (check yours) |

```mermaid
flowchart LR
    BUY["Buyer web app<br/>timeout, no blind retry"] --> FD["Azure Front Door<br/>origin timeout"]
    FD --> APIM["Azure API Management<br/>timeout, rate limit per buyer"]
    APIM --> ORD["Orders API on Container Apps<br/>request timeout, per-buyer bulkhead"]
    ORD --> PIPE["ShipWise pipeline<br/>timeouts, bulkhead, the one retry, breaker"]
    PIPE --> SW["ShipWise"]
    ORD -.->|"internal calls only"| DAPR["Dapr sidecar<br/>its retries, Polly's turned off"]
```

> 🔗 **Deep dive:** To learn where rate limits belong across edge, gateway and service, see [System Design · Ch 8 · Rate limiting and fault tolerance — Where to limit: three layers](#sd-resilience/h-where-to-limit-three-layers). For sidecars and their resiliency rules, see [Chapter 8](#dp-sidecar-ambassador) of this track.

### Double retries: the multiplication audit

After the incident, Kiran checked every layer that **could** retry, on each call path. She found more than the loop:

| Layer | Before | After |
|---|---|---|
| Buyer web app | Retried failed `GET`s twice | No automatic retries on `POST`. Obeys `Retry-After` on `GET` |
| API Management | `retry` rule, count 2, on 5xx for `GET` operations | Removed: the gateway passes errors through |
| Orders API, ShipWise prices | Loop with no wait, 3 tries | 2 retries with jitter, inside a 10% budget |
| Orders API, internal calls through Dapr | Dapr resiliency retries **and** a Polly retry | Dapr's rule only |
| ShipWise vendor SDK | Its own 3 retries, on by default | SDK replaced with a typed `HttpClient` |

Order history is a `GET` that never touched ShipWise. On the "before" path it allowed 3 (web app) × 3 (gateway) × 3 (Dapr and Polly together) = **27 tries per click** during an internal outage. After the change, at most 3, inside a budget.

> **Aha!** You cannot see the multiplication from any one layer. Each team set "a sensible 2 or 3 retries". Only a check of the **whole path** (every step from the buyer to the deepest dependency) shows the product. Do it again whenever you add a layer: a gateway, a sidecar, a new SDK.

### Proving it: metrics, Azure Load Testing and Chaos Studio

A resilience pipeline that you have never watched fail is only a guess. NexusCommerce proves it in three steps.

**1. Metrics into Application Insights.** Polly sends metrics through `System.Diagnostics.Metrics`, and the Azure Monitor OpenTelemetry package sends them to Application Insights:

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

A query that Kiran pins to the on-call dashboard (table and field names depend on how your workspace takes in OpenTelemetry metrics, so check yours):

```text
customMetrics
| where name == "resilience.polly.strategy.events"
| extend evt = tostring(customDimensions["event.name"]), pipe = tostring(customDimensions["pipeline.name"])
| where evt in ("OnRetry", "OnCircuitOpened", "OnTimeout", "OnRateLimiterRejected")
| summarize events = sum(valueSum) by bin(timestamp, 1m), pipe, evt
| render timechart
```

**2. Load that looks like a Monday.** Azure Load Testing replays the Monday morning checkout mix against staging (the test copy). There, ShipWise is replaced by a small **ShipWise simulator** container whose delay and error rate can be turned up. The test fails the build if the pipeline does not hold:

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

**3. Faults on purpose.** During the load test, faults are added at two levels:

- **Inside the app**, Polly's chaos strategies add delay and faults into the ShipWise pipeline in staging. They are added **last**, so they sit innermost and the real strategies must handle them:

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

- **In the infrastructure**, **Azure Chaos Studio** runs experiments against the resources it supports. For example, a network security group rule fault can block outgoing traffic from the Orders subnet to the simulator. It can also restart the Azure Managed Redis cache behind other fallbacks. Check Chaos Studio's fault list for what each resource type supports. The list grows over time.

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

The pass rules, agreed with Amit and Divya:

1. Checkout p95 stays under 3 seconds, and estimates count as success.
2. Calls reaching the simulator stay under **1.1×** the normal level while it is slow.
3. The breaker opens within 30 seconds of the slowdown and closes within 60 seconds of recovery.
4. The p95 of order history and catalogue search **does not move** (the bulkheads work).
5. No replica restarts (the probes do not depend on ShipWise).

Vikram reads rule 4 twice. "Why do you test two pages that never call ShipWise?"

"Because they were dead too," Kiran says.

> 🔗 **Deep dive:** To learn how to set up Azure Load Testing and Chaos Studio experiments in general, see [Services · Ch 11 · Scale, reliability and cost — 7. Load testing with Azure Load Testing](#services-scale/h-7-load-testing-with-azure-load-testing) and [8. Chaos engineering with Azure Chaos Studio](#services-scale/h-8-chaos-engineering-with-azure-chaos-studio).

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

Timeouts first, always. They are cheap, and nothing else works without them.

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

- **With sagas ([Chapter 3](#dp-saga)):** each saga step gets a timeout and a retry with a key. When a step's breaker is open, the orchestrator (saga controller) waits with a durable timer and does not fail the whole saga. Booking with ShipWise moved **out** of checkout into a saga step after payment. For example, Mary's order is confirmed first, and the truck is booked a little later. That is the strongest resilience move of all: do not call the weak system on the critical path.
- **With the gateway ([Chapter 7](#dp-gateway-bff)):** the gateway owns the rate limits per buyer and a timeout just longer than the service's, and it does **not** retry.
- **With sidecars ([Chapter 8](#dp-sidecar-ambassador)):** Dapr's resiliency rules and Polly do the same job. Choose one for each call path.
- **With asynchronous request-reply ([Chapter 10](#dp-claim-check-async)):** when the work itself takes minutes, no timeout tuning will help. Change the way you talk to it.
- **With deployment stamps ([Chapter 11](#dp-geode-stamps)):** a stamp is a bulkhead as big as a whole platform.
- **With health endpoints and external configuration ([Chapter 12](#dp-ops-security)):** probes report your own health, not your dependencies'. Limits live in configuration, so you can change them without a deployment.

## Production guardrails

Check this list before you trust your settings.

- [ ] Every remote call is **async all the way**, with a `CancellationToken` passed to the bottom. No `.Result`, `.Wait()` or `.GetAwaiter().GetResult()` on request paths.
- [ ] Every dependency has its **own** typed or named `HttpClient`, its own connection pool, and its own resilience pipeline.
- [ ] Each pipeline has an **attempt timeout** based on the healthy p99.9 and a **total timeout** based on the caller's budget. Outer timeouts are always longer than inner ones, all the way to the browser.
- [ ] Retries happen at **one** layer per call path, only for transient errors, only inside an **idempotency boundary**. Use exponential backoff, jitter, `Retry-After` support, a limit **and a budget**.
- [ ] The built-in retries of Azure SDK clients are set once and **never** wrapped in another retry.
- [ ] Each failure domain (dependency, endpoint group, or host) has its own **circuit breaker**, counting only "the dependency is sick" results.
- [ ] Each dependency has a **bulkhead**: a concurrency limiter with no queue, sized with Little's Law at peak, with rejections counted.
- [ ] Incoming work has **per-customer** compartments where one customer can take over.
- [ ] Every fallback has a **business owner**, is **labelled** in responses, has no remote dependency of its own, and is tested in game days.
- [ ] Hedging, if used, is only on reads that are safe to repeat, limited to one extra try, and counted against the retry budget.
- [ ] Liveness and readiness probes **do not** depend on outside dependencies or breaker state.
- [ ] You can see retries, breaker changes, rejections and fallbacks in **Application Insights**. There are alerts on "breaker open for 2 minutes" and "rejections while the breaker is closed".
- [ ] A **retry check of the whole path** is repeated whenever a gateway, sidecar or SDK is added.
- [ ] A load test with added faults runs before every release of a service that touches checkout.

## War stories

Three people wanted to make the settings better. Guess after each first paragraph what went wrong.

> **Production war story: the bulkhead sized on a quiet week.** Two months after the fix, someone tidied the settings. They cut the ShipWise compartment from 24 to 8 slots per replica, based on August traffic.
>
> On the first day of the autumn trade show, the number of price calls doubled. ShipWise was perfectly healthy. But **14% of quotes** came back as estimates, because the compartment was full. Divya saw it first: "Why are so many quotes estimates today?"
>
> **Fix:** sizes are now calculated with Little's Law at the **peak** of the last 90 days, with 3× spare. An alert fires when bulkhead rejections are over 1% while the breaker is closed. That almost always means "compartment too small", not "ShipWise sick".

> **Production war story: the fallback that lied.** Before Divya's rate card rule, someone made a well-meant change: a cache fallback. "If ShipWise fails, use again the last quote we got for the same route". The key was the starting and ending postcode. The key ignored the **weight group**.
>
> ShipWise had on-and-off trouble for four days. During that time, pallets of paint were priced like one small parcel. About 1,900 orders were charged too little for freight. The quotes looked like live ShipWise answers. So nobody noticed until the invoices were checked.
>
> Seema's question at the review was short: "Why did the system tell buyers something it did not know?" **Fix:** fallbacks come from the contract rate card, by weight group. They are labelled as estimates and have their own dashboard.

> **Production war story: two pipelines, one client.** NexusCommerce started using a shared "service defaults" project. It added the standard resilience handler to every `HttpClient` through `ConfigureHttpClientDefaults`. Then the ShipWise client added its own handler on top.
>
> So there were two pipelines, one on the other. There were up to 3 × 3 = 9 tries per quote and two breakers with different limits. A 30-second default total timeout sat outside the carefully chosen 4-second one. The slowdown load test found it before production. The simulator saw 2.6× normal traffic, not 1.1×.
>
> **Fix:** remove inherited handlers before adding your own. Add a check at start-up that logs every client's resilience handlers, so a stack of them is easy to see.

## Interview corner

Practise these interview questions aloud, then compare your answers.

1. **Why is a slow dependency often worse than a dead one?** A dead dependency fails fast, so callers free their resources at once. A slow one holds threads, connections and memory for the whole wait. By Little's Law, the number of calls in progress grows with the delay, until shared resources run out and other features fail too. Timeouts and bulkheads limit that. There is more in the [junior and mid-level bank](#dp-interview-junior).
2. **In what order do you put timeout, retry, circuit breaker and bulkhead in a Polly v8 pipeline, and why?** The first strategy added is the outermost. The order is: fallback (business), total timeout, concurrency limiter, retry, circuit breaker, attempt timeout. The breaker inside the retry sees every try. The attempt timeout inside the breaker counts as a failure. The total timeout outside the retry limits the whole operation. The limiter outside the retry counts logical calls and does not retry rejections. See the [senior bank](#dp-interview-senior).
3. **How do you stop retries multiplying across layers?** Check the whole path. Choose one retry layer for each call path (usually the closest to the dependency, or the broker for async work). Turn the others off clearly (gateway rules, SDK defaults, sidecars, inherited handlers). Add a retry budget, so even that one layer cannot add more than about 10% load.
4. **Should circuit breaker state be shared across replicas?** Usually not. A breaker per replica with limits per replica is simpler and has no extra dependency. Sharing state through a cache makes your protection depend on one more network call. Replicas with little traffic rely on timeouts and bulkheads instead. The trade-offs are in the [principal bank](#dp-interview-principal).
5. **Design resilience for a vendor API on the checkout path that limits your rate and sometimes takes 30 seconds.** Move it off the critical path where possible (book later, in a saga step). Some work must stay in the request. For that, use async code, its own client, and attempt and total timeouts. Add a bulkhead with no queue, sized with Little's Law. Add a budgeted retry that obeys `Retry-After`, and a breaker per endpoint. Add an honest fallback that the business owns. Prove it with a slowdown load test and added faults.

## Key takeaways

- **The slow dependency is the dangerous one.** Little's Law turns delay into used-up resources, so limit waiting before anything else.
- **Timeouts fit inside each other:** the inner one gives up first, outer layers are longer, deadlines are passed on, and a timeout means "unknown", not "failed".
- **Async all the way.** Cooperative timeouts cannot save a thread that is blocked on `.GetResult()`.
- **A retry limit protects the user. A retry budget protects the dependency.** Retry at one layer, inside an idempotency boundary, with jitter and `Retry-After`.
- **A circuit breaker covers one failure domain** and lives per replica. It decides whether to call, never what to show.
- **Bulkheads fail fast at a known size.** Size them with Little's Law at peak, and watch rejections while the dependency is healthy.
- **Fallbacks must be honest**: owned by the business, labelled, and without remote dependencies.
- **Hedge only reads that are safe to repeat**, with a limit, and only while the dependency is healthy.
- **Order matters:** fallback, total timeout, bulkhead, retry, breaker, attempt timeout. Give a reason for every change.
- **Prove it:** load tests with added slowdowns, pass rules agreed with the business, and dashboards that show effort, not only results.

## Check your knowledge

**1. In what order do the patterns go, from outside to inside?**

<details><summary>Show answer</summary>

Fallback, total timeout, bulkhead, retry, breaker, then attempt timeout.

</details>

**2. What is the difference between a retry limit and a retry budget?**

<details><summary>Show answer</summary>

A retry limit protects the user's request. A retry budget protects the dependency from too much extra traffic.

</details>

**3. When is hedging safe to use?**

<details><summary>Show answer</summary>

Only for reads that are safe to repeat, with a limit, and only while the dependency is healthy.

</details>

## Next steps

- [Claim check, asynchronous request-reply and valet key](#dp-claim-check-async)
- [Sidecar, ambassador and compute resource consolidation](#dp-sidecar-ambassador)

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
