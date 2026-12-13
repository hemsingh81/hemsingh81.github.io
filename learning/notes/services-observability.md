---
title: Chapter 4 · Observability and correlation IDs
track: Services
date: 2026-12-01
summary: When one checkout touches twelve services, you need one ID that ties every log, metric and trace together; this chapter builds that with W3C Trace Context, OpenTelemetry, Application Insights and Log Analytics.
---

## In short

In a monolith, one failed request leaves one stack trace in one log file. In microservices, it leaves a dozen half-stories scattered across a dozen log streams. **Observability** is how you put the story back together: every request gets a **trace ID** at the front door, every service passes it along, and every log line, metric and span carries it. On Azure, that means **OpenTelemetry** in your code, **Application Insights** for traces and maps, **Log Analytics** for KQL queries, and **Azure Monitor** for alerts.

> **Related tracks:** [Observability and SRE: Ch 2 · OpenTelemetry end to end: SDKs, the Collector and sampling](#sre-otel); [Observability and SRE: Ch 3 · Tracing across async boundaries](#sre-async-tracing); [Observability and SRE: Ch 7 · KQL for production forensics](#sre-kql).

## The crisis

**Saturday, 20:47. SwiftBite has 2 million users.**

It's the busiest half-hour of the week. In a flat across town, **Ananya** taps "Place order" on a family dinner from **Spice Route Kitchen**: two biryanis, a paneer tikka, three mango lassis. Order **ORD-7781**.

The spinner spins. And spins. Then:

> *"Something went wrong. Please try again."*

She tries again. Same message. She gives up and orders pizza from a competitor. Her phone buzzes a minute later: a voucher from the competitor, "for first-time customers". It's working.

She isn't alone. Over the next 18 minutes, roughly **4% of checkouts fail**. Support tickets pile up. Maya pings the engineering channel:

> **Maya:** Checkout failures spiking. Who's looking?
> **Dev:** Ordering logs show a 500 from Payments.
> **Payments team:** Our logs show a timeout calling Customer Accounts.
> **Accounts team:** We're fine. Some 401s from Promotions, but that's normal.
> **Promotions team:** We logged errors calling Catalog.
> **Catalog team:** Our errors are all from cache misses. Not us.

By 21:10, **twelve services have logged errors**. Each team has screenshots. Each team is fairly sure it's someone else. Nobody can answer the only question that matters:

> **"Which of these errors belong to Ananya's checkout?"**

Every service logs its own timestamp, its own request ID and its own idea of what "the request" is. The clocks differ by a few hundred milliseconds. Ordering calls the order `ORD-7781`; Payments calls it `pay_8f3c…`; Promotions only sees a customer ID. Correlating them by hand means lining up timestamps across twelve dashboards while the incident burns.

At 21:31, someone notices a Promotions deploy went out at 20:44. They roll it back. Checkout recovers. **Root cause: unknown.** Was it Promotions? A coincidence? Nobody can prove it.

On Monday morning, Maya brings in **Sanjana Kulkarni**, SwiftBite's new SRE and platform lead. Sanjana listens to the story, then asks one question:

> **Sanjana:** "If I give you Ananya's order number, can you show me every hop her checkout made, in order, with timings, in under a minute?"
> **Dev:** "...No."
> **Sanjana:** "Then that's what we're building this week."

> **Aha!** The problem wasn't a lack of logs. SwiftBite had *millions* of log lines. The problem was that the logs had **no shared thread** running through them. More logging doesn't fix that. A shared ID does.

## The concept in plain English

### Monitoring vs observability

**Monitoring** answers questions you thought of in advance: "Is CPU above 80%?" "Is the error rate above 1%?" It's a dashboard of known-unknowns.

**Observability** lets you answer questions you *didn't* think of in advance: "Why did checkouts fail only for Android users in Lakeview North who used a promo code?" You can only answer that if your telemetry is rich enough and **connected** enough to slice any way you like.

> **Aha!** Think of monitoring as the warning lights on a car dashboard. Observability is the mechanic's diagnostic computer that can replay exactly what every part did during the journey.

**In plain English:** monitoring tells you **that** something is wrong; observability lets you find out **why**, even when "why" is a question nobody predicted.

Where the analogy breaks: a car's diagnostic computer records everything. Software telemetry records only what you instrumented, and you pay per gigabyte for it, so "observable" is a design decision, not a product you switch on.

**A worked example: Saturday's question.** Monitoring could say "checkout errors are up". That's all it could say. The questions that mattered came next, and each needs telemetry with the right dimensions attached:

| Question | Needs |
|---|---|
| Is it all checkouts, or some? | Each failed request tagged with platform, city and promo use |
| Which hop failed first? | A trace linking all twelve services' spans |
| Did a deploy cause it? | Each span tagged with the service version |

That Saturday, SwiftBite's logs had none of those links. That's why the outage was monitored perfectly and understood not at all.

> **Boundary check:** observability doesn't replace monitoring. You still need a few predefined alerts to tell you to look; observability makes the looking fast. It also can't explain what you never recorded: a service without spans is a black hole in every trace.

**Edge cases and exceptions:**

- **High-cardinality dimensions.** Slicing by `CustomerId` is easy in traces and logs, but as a **metric** dimension it creates millions of time series and a huge bill. Keep high-cardinality values on spans and logs, low-cardinality ones (platform, region, version) on metrics.
- **Third-party black boxes.** PayFlow's internals are invisible. The best you get is your own dependency span around the call, plus PayFlow's request ID logged on it for their support team.

### The pillars: logs, metrics, traces (and friends)

| Signal | What it is | Analogy | Great for | Weak at |
|---|---|---|---|---|
| **Logs** | Timestamped text or structured events written by code | A diary | Detail: "why did *this* fail?" | Seeing the big picture; expensive at volume |
| **Metrics** | Numbers aggregated over time (counts, rates, percentiles) | A heart-rate monitor | Trends, alerts, dashboards | Explaining *one* request |
| **Traces** | The path of one request across services, as a tree of timed **spans** | A parcel's tracking history | "Where did the time go?" "Which hop failed?" | Long-term trends (usually sampled) |
| **Events** | Business or deployment happenings ("deploy started", "order placed") | Notes on a calendar | Correlating incidents with changes | Fine-grained detail |
| **Profiles** | CPU/memory snapshots of code while running | An X-ray | "Which method burns CPU?" | Cross-service questions |

The magic isn't in any one pillar. It's in **linking** them: a spike on a metric chart → click → the traces from that minute → click → the logs from the failing span. That link is the **trace ID**.

**In plain English:** each signal answers a different kind of question, and an incident needs all of them joined up: metrics to notice, traces to locate, logs to explain.

**A worked example: one failed checkout, three ways.** Ananya's ORD-7781 at 20:47 shows up as:

- **Metric:** the "failed checkouts per minute" line ticks from 2 to 31. You know *something* is wrong.
- **Trace:** her trace shows Payments waiting 3 seconds on Accounts. You know *where*.
- **Log:** the Accounts span's log lines show a slow `PaymentProfiles` query. You know *why*.

> **Boundary check:** the pillars are views of the same events, not separate truths. If the metric says 4% failures and sampled traces show 1%, you're probably comparing a raw count with a sampled one, not seeing two different outages.

**Edge cases and exceptions:**

- **Logs as metrics.** Counting log lines to build a dashboard works until someone changes the log message or the level. Emit a real metric for anything you alert on.
- **Profiles need a trigger.** Continuous profiling costs CPU. Sample profiles, or capture them on demand during an incident.

### Correlation ID, trace ID, span ID, request ID: untangling the words

People use these words loosely, and interviewers love to test whether you know the difference.

| Term | Scope | Who creates it | Example | Purpose |
|---|---|---|---|---|
| **Request ID** | One HTTP request into *one* service | That service or its web server | `0HN4K…:00000003` | Local debugging inside one service |
| **Correlation ID** | One business operation across *all* services | The first entry point (gateway or client) | `x-correlation-id: 9b1c…` | The "shared thread". Older, informal convention |
| **Trace ID** | One end-to-end request tree (W3C standard) | The first instrumented component | `4bf92f3577b34da6a3ce929d0e0e4736` | The standardised correlation ID; ties all spans together |
| **Span ID** | One unit of work inside a trace (one hop, one DB call) | Each component, per operation | `00f067aa0ba902b7` | Builds the parent-child tree |
| **Parent span ID** | The span that caused this one | Taken from the incoming header | — | Lets tools draw the tree |
| **Business ID** | A domain identifier | Your domain | `ORD-7781` | How humans search ("find Ananya's order") |

> **Aha!** In modern systems, **the W3C trace ID *is* your correlation ID**. You don't need to invent a separate `x-correlation-id` unless an old system or partner demands one. What you *do* need is to put the **business ID** (`ORD-7781`) on your spans as an attribute, so humans can search by order number and land on the trace.

**In plain English:** the **trace ID** ties one request's journey together, **span IDs** label each step, and the **business ID** is what a human actually knows. You need all three, linked.

**The everyday analogy:** sending a parcel. Your order number (business ID) is what you quote on the phone. The courier's tracking number (trace ID) follows the parcel through every depot. Each depot scan (span) records where it was and which depot it came from.

> **Boundary check:** a trace ID identifies **one request tree**, not one business operation. If Ananya presses "Place order" twice, that's two traces for one order. Searching by `swiftbite.order_id` finds both; searching by trace ID finds one.

**Edge cases and exceptions:**

- **Retries inside one trace.** An HTTP retry is a new span in the **same** trace, so one trace can show three attempts. That's a feature: you see the retries.
- **Long workflows.** An order that waits 40 minutes for a rider spans many requests and messages. Don't force it into one giant trace; use span links and the business ID to join the pieces.

### W3C Trace Context: the passport stamp

Imagine every request carries a **passport**. At the border (the first service), it gets a passport number. At every country it visits, it gets a new stamp that also records which country it came from. At the end, you can reconstruct the whole journey from the stamps.

**In plain English:** W3C Trace Context is the agreed format for passing "which request is this, and which step called me?" from service to service, so tools from different vendors can join the same trace.

Where the analogy breaks: a real passport is checked at every border. A `traceparent` header is just text that anyone can send, including someone on the internet. Who you let **start** a trace is a security decision (see Step 5).

The passport is a standard HTTP header called **`traceparent`**, defined by the W3C Trace Context specification:

```text
traceparent:
00-4bf92f3577b34da6a3ce929d0e0e4736-00f067aa0ba902b7-01
|  |                                |                |
|  trace ID: 32 hex chars, the      parent span ID   flags
|  same for the whole journey       (16 hex chars)   01 =
version                                              sampled
```

Two companion headers:

- **`tracestate`**: vendor-specific extra info (for example, a sampling decision from a particular tool). You pass it along unchanged.
- **`baggage`**: key-value pairs *you* choose to carry across hops, e.g. `baggage: tenant=lakeview,channel=android`. Useful, but every hop pays to carry it, and every hop can read it.

> **Watch out!** Never put personal data or secrets in `baggage`. It travels to every downstream service and often into third-party calls. "channel=android" is fine. "email=ananya@…" is a privacy incident.

> **Boundary check:** the format guarantees services **can** read each other's context, not that they **do**. A hop that doesn't propagate silently starts a new trace, and nothing errors.

**Edge cases and exceptions:**

- **A malformed header.** A `traceparent` with the wrong length, or an all-zero trace ID, is invalid; compliant libraries ignore it and start a fresh trace. A buggy client can therefore orphan its own requests without any error.
- **Baggage size.** Proxies and servers cap total header size. Keep baggage to a few short keys, or requests fail with `431` at some hop you don't own. See [Baggage: useful, and a privacy hazard](#sre-otel/h-baggage-useful-and-a-privacy-hazard).

### Watch Ananya's checkout carry its passport

Here's the journey of ORD-7781 after Sanjana's fix. Watch the trace ID stay the same while the parent span ID changes at every hop.

| Hop | Service | Incoming `traceparent` | New span created |
|---|---|---|---|
| 1 | Front Door → APIM | *(none, mobile app sends nothing)* | APIM starts trace `4bf9…4736`, span `a1` |
| 2 | APIM → Ordering | `00-4bf9…4736-a1…-01` | Ordering span `b2`, parent `a1` |
| 3 | Ordering → Customer Accounts | `00-4bf9…4736-b2…-01` | Accounts span `c3`, parent `b2` |
| 4 | Ordering → Promotions | `00-4bf9…4736-b2…-01` | Promotions span `d4`, parent `b2` |
| 5 | Promotions → Catalog | `00-4bf9…4736-d4…-01` | Catalog span `e5`, parent `d4` |
| 6 | Ordering → Payments | `00-4bf9…4736-b2…-01` | Payments span `f6`, parent `b2` |
| 7 | Payments → PayFlow (external) | `00-4bf9…4736-f6…-01` | Dependency span `g7` |
| 8 | Ordering → Service Bus `order-placed` | message property `Diagnostic-Id` / `traceparent` | Producer span `h8` |
| 9 | Notifications consumes message | read from message properties | Consumer span `i9`, linked to `h8` |

Every log line written during any of those hops carries trace ID `4bf92f3577b34da6a3ce929d0e0e4736`. One query, one answer.

> **Mini-challenge:** Promotions calls Catalog with a hand-built `new HttpClient()` and no instrumentation. What does the tree above look like now?
>
> <details><summary>Answer</summary>
>
> Hop 5 loses its header, so Catalog starts a **new** trace with span `e5` as a root. Ananya's trace ends at `d4`, and a separate one-span trace appears for Catalog. Nothing fails, which is why it goes unnoticed until the day Catalog is the cause. Use `IHttpClientFactory` (or any instrumented `HttpClient`) everywhere.
>
> </details>

Drawn as a tree, the same spans show who caused what, and every box shares that one trace ID:

```mermaid
flowchart TB
  subgraph TR["Trace 4bf9…4736"]
    direction TB
    a1["a1 · APIM<br/>starts the trace"]
    b2["b2 · Ordering"]
    c3["c3 · Customer Accounts"]
    d4["d4 · Promotions"]
    e5["e5 · Catalog"]
    f6["f6 · Payments"]
    g7["g7 · PayFlow call<br/>dependency span"]
    h8["h8 · publish order-placed<br/>producer span"]
    i9["i9 · Notifications<br/>consumer span"]
  end
  a1 --> b2
  b2 --> c3
  b2 --> d4
  d4 --> e5
  b2 --> f6
  f6 --> g7
  b2 --> h8
  h8 -.->|"span link through message properties"| i9
```

### Propagation: the hard part

Creating a trace ID is easy. **Passing it along everywhere** is where systems break. Context must travel over every kind of hop:

**The everyday analogy:** a relay race. Running fast is easy; the race is won or lost at the baton changes. Every hop type below is a baton change, and each one needs its own technique.

| Hop type | How context travels | Who does it in .NET |
|---|---|---|
| **HTTP** | `traceparent` / `tracestate` headers | `HttpClient` instrumentation does it automatically |
| **gRPC** | Same headers, as gRPC metadata | gRPC client instrumentation |
| **Service Bus** | Message application properties (`Diagnostic-Id`, newer SDKs also `traceparent`) | The Azure SDK adds them when tracing is on |
| **Event Hubs** | Event properties (`Diagnostic-Id`) | The Azure SDK, per event |
| **Event Grid** | CloudEvents `traceparent` extension attribute | Azure SDK / your publisher |
| **Background job** | You must capture and restore it yourself | Your code |
| **Database** | Usually not propagated; recorded as a *dependency span* | SQL client instrumentation |

> **Boundary check:** automatic instrumentation covers the common paths (HTTP, gRPC, the Azure SDKs). Everything you build yourself (a table of work items, a custom socket, a cron job) is a hop the library can't see, and you must carry the context by hand.

### What breaks propagation (the usual suspects)

1. **Fire-and-forget tasks.** `_ = Task.Run(() => SendEmail())` may run after the request's context is gone, or start an orphan trace.
2. **Background workers.** A `BackgroundService` polling a table has no incoming request; unless you store the trace context with the work item, the link is lost.
3. **Custom HTTP clients.** A hand-rolled `new HttpClient()` without instrumentation, or a third-party SDK that builds its own sockets, silently drops headers.
4. **Gateways and proxies that strip headers.** An old reverse proxy configured to forward "only known headers".
5. **Message batching.** One consumer processing 50 messages has 50 parents. Use **span links** instead of a single parent.
6. **Mixed standards.** One service speaks W3C, another an older proprietary header. Pick **W3C everywhere** and configure gateways to use it.

> **Try this yourself:** In any .NET service, log `Activity.Current?.TraceId` at the start of a request and inside a `Task.Run`. Then log it in a `BackgroundService` loop. You'll see exactly where context lives and where it dies.

> **Mini-challenge:** spot the bug. After checkout returns, Ordering runs `_ = Task.Run(() => _loyalty.AddPointsAsync(orderId));`. Points occasionally go missing, and the loyalty spans never appear under the checkout trace. Why both?
>
> <details><summary>Answer</summary>
>
> The task outlives the request. Sometimes it runs after the scoped services it uses are disposed, so it fails, and nobody observes the exception because nobody awaits the task. And because it isn't part of the request pipeline, its spans may attach to an ended parent or start their own trace. The fix for both is a queue: publish "points earned" and let a consumer handle it, with context in the message properties.
>
> </details>

### Sampling: you can't keep everything

At 2 million users, SwiftBite produces tens of millions of spans per hour. Keeping all of them is expensive and mostly useless (successful requests look alike). **Sampling** keeps a representative subset.

**In plain English:** keep enough traces to see patterns, and make sure the rare, interesting ones survive.

**The everyday analogy:** an exit poll. You don't ask every voter, just a careful sample, and you can predict the result. But an exit poll is useless for finding the one voter who had a problem at the booth, and that's often exactly what an incident needs.

| Strategy | How it works | Pros | Cons |
|---|---|---|---|
| **Head sampling, fixed rate** | Decide at the start: keep 10% of traces | Simple, cheap, whole traces stay together | Might drop the one rare failure you needed |
| **Head sampling, rate-limited** | Keep at most N traces per second | Predictable cost under spikes | Rate varies with traffic; rare paths under-represented |
| **Tail sampling** | Decide *after* the trace completes: keep all errors and slow traces, a few % of the rest | Keeps what matters | Needs a collector that buffers whole traces; more infrastructure |
| **No sampling for errors/logs, sampling for traces** | Keep all error logs; sample success traces | Good compromise | Must ensure the flag is consistent across services |

The `sampled` flag (`-01` at the end of `traceparent`) is the agreement: if the first service decides "sample this", every downstream service honours it, so you never get half a trace.

**A worked example: what 10% head sampling keeps** (illustrative numbers). On Saturday evening SwiftBite handles 600,000 checkouts an hour, and 4% fail:

| | All traffic | Kept at 10% head sampling | Kept by tail sampling (all errors, 2% of the rest) |
|---|---|---|---|
| Successful checkouts | 576,000 | About 57,600 | About 11,500 |
| Failed checkouts | 24,000 | About 2,400 | 24,000 |

On a bad night, 2,400 failure traces is plenty. On a normal night, with 0.05% failures, head sampling keeps about 30 an hour, and a failure that hits one restaurant might keep none. That's the case for tail sampling ([Head sampling vs tail sampling](#sre-otel/h-head-sampling-vs-tail-sampling)).

Here's where each kind of sampling makes its decision:

```mermaid
flowchart LR
  subgraph HEAD["Head sampling · decide at the start"]
    direction LR
    h1{"First service<br/>keep this trace?"}
    h2["Sampled flag travels<br/>in traceparent"]
    h3["Every downstream service<br/>honours the same decision"]
    h4["Whole trace dropped<br/>even if it fails later"]
    h1 -->|"yes"| h2 --> h3
    h1 -->|"no"| h4
  end
  subgraph TAIL["Tail sampling · decide at the end"]
    direction LR
    t1["Services send<br/>every span"]
    t2["Collector buffers<br/>the whole trace"]
    t3{"Error or slow?"}
    t4["Keep all of it"]
    t5["Keep a few percent"]
    t1 --> t2 --> t3
    t3 -->|"yes"| t4
    t3 -->|"no"| t5
  end
```

> **Watch out!** Metrics should be computed from **unsampled** data (or corrected for sampling). Otherwise a 10% sample rate makes your request count look ten times smaller. The Azure Monitor tooling records the sample rate so counts are scaled back up, but your own custom counters need care.

**Edge cases and exceptions:**

- **Mixed sampling rates.** If Ordering samples 25% and Payments 100%, Payments still honours the incoming sampled flag for Ordering's traces, but its own root traces are all kept. Agree one policy per trace root, or totals become hard to reason about.
- **Logs follow the trace decision.** Depending on distro version and settings, logs written inside an unsampled trace may be dropped with it (check the current docs). If you need every error log, make sure errors aren't sampled away.

> **Mini-challenge:** Sanjana proposes 1% head sampling to cut the bill by 96%. Support complains they can't find ORD-7781's trace. What would you change?
>
> <details><summary>Answer</summary>
>
> At 1%, a given order's trace almost certainly wasn't kept. Either move to tail sampling (keep all errors and slow traces, a little of the rest) or keep head sampling higher on the checkout path and lower on noisy, uniform paths such as menu reads. Cost savings that make incidents unsolvable are false savings.
>
> </details>

### Structured logging: logs that machines can query

Compare:

```text
// Unstructured
Payment failed for order ORD-7781 after 3012ms

// Structured (message template + properties)
"Payment failed for order {OrderId} after {ElapsedMs}ms"
   OrderId = "ORD-7781", ElapsedMs = 3012,
   TraceId = "4bf9...4736", SpanId = "f6..."
```

The structured version lets you query `where OrderId == "ORD-7781"` or `summarize avg(ElapsedMs)` without regex. In .NET, `ILogger` message templates produce structured logs for free, and **log scopes** attach properties to every line in a block.

**In plain English:** write logs as labelled fields, not sentences, so a machine can filter and count them.

**The everyday analogy:** a diary versus a spreadsheet. "Had a slow lunch at Spice Route on Tuesday" is pleasant to read. A row with columns Restaurant, Day and WaitMinutes is what lets you ask "which restaurant is slowest on Tuesdays?"

Rules SwiftBite adopted:

1. **Message templates, never string interpolation** in log calls (`$"..."` destroys the structure).
2. **Trace and span IDs on every line** (automatic with OpenTelemetry logging).
3. **Business IDs as properties** (`OrderId`, `RestaurantId`), never raw personal data.
4. **No PII or secrets.** No names, emails, phone numbers, addresses, card numbers, tokens or connection strings. Log `CustomerId`, not `CustomerEmail`.
5. **One event per meaningful thing**, not a line per loop iteration.

> **Boundary check:** structure makes logs queryable, not cheap. A structured log line per menu item per request is still millions of lines. Volume is controlled by what you choose to log, and at what level.

**Edge cases and exceptions:**

- **Destructuring objects.** `{@Basket}` serialises the whole object, personal data included (see the war story below). Log the IDs and counts you need.
- **Renamed properties.** Renaming `OrderId` to `OrderID` silently breaks every saved query and alert. Treat property names as a contract.

## Monolith vs microservices

| Concern | Monolith | Microservices |
|---|---|---|
| **Where logs live** | One app, one log stream | One stream per service, per instance |
| **Following a request** | One thread, one stack trace | A tree of spans across processes and networks |
| **Correlation** | Thread ID or request ID is enough | Needs a propagated trace ID (W3C `traceparent`) |
| **Clock problems** | One clock | Many clocks; timestamps disagree by milliseconds |
| **Root-cause analysis** | Read the stack trace | Find the *first* failing span in the trace tree |
| **Failures that hide** | Exceptions bubble up visibly | Timeouts, retries and fallbacks mask the real fault |
| **Async work** | In-process, same context | Across queues; context must ride in message properties |
| **Tooling needed** | A log viewer and an APM agent | Tracing standard, collector or exporter, central store, query language |
| **Cost** | Modest | Grows with services × instances × requests; needs sampling and retention policies |
| **Skill needed** | Reading logs | Reading traces, writing queries, designing SLOs |

> **Aha!** In the monolith, "Payments timed out calling Accounts" would have been a line in the *same* stack trace as "Checkout failed". In microservices, it's a span in another process, two hops away. The trace tree is the new stack trace.

**In plain English:** in one process, the call stack already tells you who called whom. Across services that knowledge is gone, so you must rebuild it on purpose with propagated IDs.

**The everyday analogy:** finding a fault in a single house's wiring versus a whole street's. In the house, you follow one cable. On the street, every house has its own fuse box and its own clock, and you need the electricity company's map to know which supply feeds which.

> **Boundary check:** tracing doesn't make microservices as easy to debug as the monolith; it makes them **possible** to debug. You still need people who can read a trace and write a query, and you pay for every span you keep.

> **Mini-challenge:** in the monolith, SwiftBite never needed a correlation ID. Was the monolith "observable"?
>
> <details><summary>Answer</summary>
>
> For most questions, yes: one process, one request ID and one stack trace already link everything. But it still needed metrics with the right dimensions to answer "only Android users in Lakeview North?" Observability is about being able to ask new questions, and that depends on the data you record, not only on the architecture.
>
> </details>

## The Azure solution

### The target architecture

```mermaid
flowchart TB
  subgraph Edge["Edge"]
    APP["Mobile and web apps"]
    FD["Azure Front Door<br/>adds X-Azure-Ref"]
    APIM["API Management<br/>starts or continues the trace"]
  end
  subgraph Services["SwiftBite services with OpenTelemetry"]
    ORD["Ordering"]
    PAY["Payments"]
    ACC["Customer Accounts"]
    PRO["Promotions"]
    NOT["Notifications"]
  end
  SB["Service Bus<br/>trace context in message properties"]
  subgraph Observe["Azure Monitor"]
    AI["Application Insights<br/>traces, map, failures"]
    LA["Log Analytics workspace<br/>KQL"]
    AL["Alerts and action groups"]
    WB["Workbooks or Managed Grafana"]
  end
  APP --> FD --> APIM --> ORD
  ORD --> ACC
  ORD --> PRO
  ORD --> PAY
  ORD --> SB --> NOT
  ORD -.-> AI
  PAY -.-> AI
  ACC -.-> AI
  PRO -.-> AI
  NOT -.-> AI
  AI --> LA --> AL
  LA --> WB
```

Key decisions Sanjana made:

1. **One workspace-based Application Insights resource per environment** (dev, test, prod), shared by all services. Each service is distinguished by its **cloud role name**. One resource means one Application Map and one query surface. (Separate resources per service make cross-service queries painful.)
2. **OpenTelemetry everywhere**, using the **Azure Monitor OpenTelemetry Distro**. Vendor-neutral code, Azure as the backend.
3. **W3C Trace Context** as the only propagation format, including in APIM.
4. **Business IDs as span attributes** (`swiftbite.order_id`), so support can search by order number.
5. **Sampling, retention and table plans** set deliberately, with a monthly telemetry budget.

**In plain English:** every service sends standard telemetry to one place per environment, tagged with its own name, so one map and one query can see the whole system.

**The everyday analogy:** one air-traffic control tower for the whole airport, rather than each airline watching its own planes. Each plane still has its own call sign: the cloud role name.

> **Boundary check:** one shared resource per environment works up to dozens of services and a handful of teams. With strict access separation (a team that must not see another team's logs), or ingestion that threatens shared limits, split by team and query across workspaces instead.

**Edge cases and exceptions:**

- **Missing role names.** Forget `serviceName` and every service appears as the same node on the Application Map. Make it part of the shared service-defaults code.
- **Dev data in prod.** A developer's laptop with the production connection string pollutes prod dashboards. Keep connection strings per environment, and never in source.

### Step 1: OpenTelemetry in every service

*Shape only — check names against the package version you install.*

```csharp
// Program.cs (Ordering service)
// Packages: Azure.Monitor.OpenTelemetry.AspNetCore
using Azure.Monitor.OpenTelemetry.AspNetCore;
using OpenTelemetry.Resources;

var builder = WebApplication.CreateBuilder(args);

builder.Services.AddOpenTelemetry()
    .ConfigureResource(r => r.AddService(
        serviceName: "ordering",            // becomes the cloud role name
        serviceVersion: "2.14.0"))
    .WithTracing(t => t.AddSource(OrderingTelemetry.SourceName)) // our custom spans
    .UseAzureMonitor(o =>
    {
        // Connection string from configuration (APPLICATIONINSIGHTS_CONNECTION_STRING)
        // Credential lets the exporter use Entra ID instead of the instrumentation key alone
        o.Credential = new Azure.Identity.DefaultAzureCredential();
        o.SamplingRatio = 0.25f;  // keep 25% of traces; see the sampling section
    });

var app = builder.Build();
```

What `UseAzureMonitor()` gives you out of the box:

- Incoming ASP.NET Core requests as **request** telemetry.
- Outgoing `HttpClient` and SQL calls as **dependency** telemetry, with `traceparent` injected into outgoing HTTP automatically.
- `ILogger` logs exported as **traces** (Application Insights' name for log lines), stamped with trace and span IDs.
- Standard metrics (request rate, duration, failures) and live metrics.

> **Boundary check:** the distro instruments common libraries automatically, and nothing more. Your own `ActivitySource`, your queue consumers and any library without instrumentation need code (Steps 2 and 4).

**Edge cases and exceptions:**

- **Sampling ratio per service.** `SamplingRatio = 0.25f` is a per-service setting. Set it from configuration so you can raise it during an incident without a deploy.
- **Entra-only ingestion.** With `Credential` set, you can turn off local (key-based) authentication on the Application Insights resource, so a leaked connection string can't be used to send fake telemetry. Grant the app identity the role the docs specify for publishing metrics.

> **Watch out!** Application Insights uses "trace" in two ways: the `traces` table holds **log lines**, while a distributed **trace** is the tree of requests and dependencies sharing an `operation_Id`. When someone says "check the traces", ask which one they mean.

### Step 2: custom spans for business steps

Automatic instrumentation sees HTTP and SQL. It doesn't know that "apply promotion" or "price basket" are meaningful steps. Add them with `ActivitySource`, .NET's built-in tracing API that OpenTelemetry listens to.

**In plain English:** add a named span around each business step, so the trace reads like the business process, not just a list of HTTP calls.

```csharp
public static class OrderingTelemetry
{
    public const string SourceName = "SwiftBite.Ordering";
    public static readonly ActivitySource Source = new(SourceName);
}

public async Task<CheckoutResult> CheckoutAsync(CheckoutCommand cmd, CancellationToken ct)
{
    using var activity = OrderingTelemetry.Source.StartActivity("checkout");
    activity?.SetTag("swiftbite.order_id", cmd.OrderId);        // searchable business ID
    activity?.SetTag("swiftbite.restaurant_id", cmd.RestaurantId);
    activity?.SetTag("swiftbite.item_count", cmd.Items.Count);
    // never: customer name, email, address, card data

    try
    {
        var price = await _pricing.PriceAsync(cmd, ct);          // HTTP span created automatically
        using (var promoSpan = OrderingTelemetry.Source.StartActivity("apply-promotions"))
        {
            promoSpan?.SetTag("swiftbite.promo_code_present", cmd.PromoCode is not null);
            price = await _promotions.ApplyAsync(price, cmd.PromoCode, ct);
        }
        var payment = await _payments.AuthorizeAsync(cmd.OrderId, price, ct);
        activity?.SetTag("swiftbite.payment_status", payment.Status.ToString());
        return CheckoutResult.Ok(payment);
    }
    catch (Exception ex)
    {
        activity?.SetStatus(ActivityStatusCode.Error, ex.GetType().Name);
        activity?.AddException(ex);   // newer .NET; older: record via OpenTelemetry extension methods
        throw;
    }
}
```

**Edge cases and exceptions:**

- **`activity` can be null.** `StartActivity` returns null when nobody listens or the trace isn't sampled. That's why every call uses `?.`; don't drop it.
- **Spans in hot loops.** A span per basket item turns one checkout into 40 spans. Put one span around the loop and record the count as an attribute.

### Step 3: structured logs with scopes

```csharp
public async Task HandleAsync(CheckoutCommand cmd, CancellationToken ct)
{
    // Every log line inside this scope gets OrderId attached automatically
    using (_logger.BeginScope(new Dictionary<string, object>
    {
        ["OrderId"] = cmd.OrderId,
        ["RestaurantId"] = cmd.RestaurantId
    }))
    {
        _logger.LogInformation("Checkout started with {ItemCount} items", cmd.Items.Count);
        // ...
        _logger.LogWarning("Promotions slow: {ElapsedMs} ms", elapsed.TotalMilliseconds);
    }
}
```

For high-volume paths, use the **source-generated** logging pattern (`[LoggerMessage]`) to avoid allocations:

```csharp
public static partial class Log
{
    [LoggerMessage(EventId = 4101, Level = LogLevel.Warning,
        Message = "Payment authorization failed for {OrderId} with {Reason}")]
    public static partial void PaymentAuthFailed(ILogger logger, string orderId, string reason);
}
```

Turn on scopes for the exporter so they become custom dimensions (`IncludeScopes` in the OpenTelemetry logging options, depending on version).

### Step 4: propagate context through Service Bus

When Ordering publishes `order-placed`, the Azure SDK for Service Bus adds the current trace context to the message's **application properties** (`Diagnostic-Id`, and in newer versions W3C-style properties) when tracing is enabled. On the consuming side, the SDK's processor starts a consumer span that **links** to the producer span. The Azure Monitor distro collects Azure SDK activity for you; if you wire OpenTelemetry yourself, add the Azure SDK sources (`AddSource("Azure.*")`) and check whether your SDK version still needs the experimental switch for its activity sources.

Here's how the trace crosses the queue, and how it breaks:

```mermaid
sequenceDiagram
  participant ORD as Ordering
  participant SB as Service Bus
  participant NOT as Notifications
  participant AI as Application Insights
  ORD->>SB: order-placed with Diagnostic-Id
  ORD->>AI: Producer span h8
  SB->>NOT: Message and its properties
  alt SDK processor or manual restore
    NOT->>AI: Span i9 linked to h8
  else Custom loop ignores properties
    NOT->>AI: New trace, link lost
  end
```

If you consume messages in your own loop (or via an older library), restore context manually:

```csharp
// Consumer (Notifications) - manual restore when not using the SDK processor
var parent = message.ApplicationProperties.TryGetValue("Diagnostic-Id", out var id)
    ? id?.ToString() : null;

ActivityContext.TryParse(parent, traceState: null, out var parentContext);

using var activity = NotificationsTelemetry.Source.StartActivity(
    "process order-placed",
    ActivityKind.Consumer,
    parentContext);            // continues Ananya's trace
activity?.SetTag("messaging.message_id", message.MessageId);
activity?.SetTag("swiftbite.order_id", message.ApplicationProperties["OrderId"]);
```

For **background workers** that pick up work from a table (like the outbox in [Chapter 5](#services-resilience)), store the `traceparent` string *with the work item* when it's created, and restore it the same way when the worker processes it. And for **fire-and-forget**, the honest fix is: don't. Put the work on a queue, where context travels with the message.

> **Boundary check:** a consumer span is **linked** to the producer, not always its child, because one message can be processed minutes later or many times. Tools show linked spans differently from children; when a trace "stops" at the queue, check the links before assuming propagation broke.

### Step 5: correlation at the gateway

The trace should start at the **first component you control**, not deep inside Ordering.

- **Azure Front Door** adds an `X-Azure-Ref` header to every request. It isn't a W3C trace ID, but log it: Microsoft support uses it to find a request inside Front Door, and it helps you match edge logs to your traces.
- **API Management** can log to Application Insights and use the **W3C** correlation protocol, so it either continues an incoming `traceparent` or starts one. Many teams also return a friendly ID to the client:

```xml
<!-- APIM policy (inbound / outbound) - shape only -->
<inbound>
  <base />
  <!-- Keep the caller's correlation ID if present, otherwise use APIM's request ID -->
  <set-header name="x-correlation-id" exists-action="skip">
    <value>@(context.RequestId.ToString())</value>
  </set-header>
</inbound>
<outbound>
  <base />
  <!-- Return it so support can ask customers for it -->
  <set-header name="x-correlation-id" exists-action="override">
    <value>@(context.Request.Headers.GetValueOrDefault("x-correlation-id", ""))</value>
  </set-header>
</outbound>
```

SwiftBite's mobile app now shows a short reference on error screens ("Reference: 4bf92f35") taken from the response. Support types it into a search box, which runs a KQL query on the trace ID. **Ananya's next bad experience will take seconds to investigate, not hours.**

**Edge cases and exceptions:**

- **Untrusted callers can choose your trace ID.** A `traceparent` sent from the internet is just text. Continuing it lets a caller join your traces or force sampling. Many teams start a fresh trace at the edge for anonymous traffic and keep the incoming value only as an attribute; trusted partners can be allowed to continue theirs.
- **The short reference collides.** "4bf92f35" is the first 8 hex characters of the trace ID: about 4 billion values, so collisions are rare, but support should always search within a time window.

### Step 6: Application Insights features you'll actually use

| Feature | What it shows | When SwiftBite uses it |
|---|---|---|
| **Application Map** | Services as nodes, calls as edges, with error rates and latency on each edge | First look in any incident: "which edge is red?" |
| **End-to-end transaction details** | The whole trace as a Gantt chart: every request, dependency, log and exception | Deep-dive into one failing checkout |
| **Failures** | Failed requests and dependencies grouped by operation, result code and exception type | "What changed in the last hour?" |
| **Performance** | Durations and percentiles per operation, with drill-down into slow samples | p95 regressions after a deploy |
| **Live Metrics** | Near-real-time request rate, failures, CPU from each instance | Watching a deploy or an incident in progress |
| **Availability tests** | Synthetic probes from several regions hitting your endpoints | "Is checkout reachable from outside?" before users complain |
| **Smart detection / anomaly alerts** | Automatic alerts on unusual failure rates or slowdowns | Early warning for patterns nobody set a rule for |
| **Transaction search** | Find any telemetry by property, e.g. `swiftbite.order_id = ORD-7781` | Support's "find this order" button |

### Step 7: KQL queries for the war room

Application Insights data lives in a Log Analytics workspace. The queries below use the classic Application Insights table names (`requests`, `dependencies`, `traces`, `exceptions`, with `operation_Id` and `cloud_RoleName`). In the workspace view, the same data appears as `AppRequests`, `AppDependencies`, `AppTraces` and `AppExceptions`, with columns such as `OperationId` and `AppRoleName`.

**1. Everything that happened in one checkout (by trace ID)**

```kusto
let op = "4bf92f3577b34da6a3ce929d0e0e4736";
union requests, dependencies, traces, exceptions
| where operation_Id == op
| project timestamp, itemType, cloud_RoleName, name, resultCode, duration, success,
          message, problemId = tostring(problemId)
| order by timestamp asc
```

**2. Find the trace from a business ID**

```kusto
union requests, dependencies
| where timestamp > ago(24h)
| where tostring(customDimensions["swiftbite.order_id"]) == "ORD-7781"
| distinct operation_Id
```

**3. Error rate per service, last hour, in 5-minute bins**

```kusto
requests
| where timestamp > ago(1h)
| summarize total = count(), failed = countif(success == false)
    by cloud_RoleName, bin(timestamp, 5m)
| extend errorRate = round(100.0 * failed / total, 2)
| order by timestamp asc
```

**4. p50, p95 and p99 latency per operation**

```kusto
requests
| where timestamp > ago(1h)
| summarize p50 = percentile(duration, 50), p95 = percentile(duration, 95),
            p99 = percentile(duration, 99), calls = count()
    by cloud_RoleName, name
| order by p95 desc
```

**5. Which dependency is failing, and for whom?**

```kusto
dependencies
| where timestamp > ago(30m) and success == false
| summarize failures = count() by caller = cloud_RoleName, target, type, resultCode
| order by failures desc
```

**6. The first failing span in each failed checkout (the likely root cause)**

```kusto
let failedOps = requests
    | where timestamp > ago(1h) and name has "checkout" and success == false
    | distinct operation_Id;
union requests, dependencies
| where operation_Id in (failedOps) and success == false
| summarize arg_min(timestamp, cloud_RoleName, name, target, resultCode) by operation_Id
| summarize firstFailures = count() by cloud_RoleName, name, target, resultCode
| order by firstFailures desc
```

**7. Errors before and after a deploy**

```kusto
requests
| where timestamp between (datetime(2026-11-28 20:30) .. datetime(2026-11-28 21:00))
| summarize failed = countif(success == false), total = count()
    by cloud_RoleName, application_Version, bin(timestamp, 1m)
```

**8. Dead-letter growth on Service Bus** (requires the namespace's diagnostic settings to send metrics to the workspace)

```kusto
AzureMetrics
| where ResourceProvider == "MICROSOFT.SERVICEBUS"
| where MetricName == "DeadletteredMessages"
| summarize deadLettered = max(Maximum) by Resource, bin(TimeGenerated, 5m)
| order by TimeGenerated asc
```

> **Try this yourself:** Run query 6 against any distributed app you have. It's the single most useful query in a microservices incident: it skips the noisy "downstream errors" and points at where failure *started*.

**Edge cases and exceptions:**

- **Sampled counts.** With sampling on, each stored row stands for `itemCount` original items. Use `sum(itemCount)` instead of `count()` when you need real totals; ratios such as error rate are unaffected if sampling is uniform.
- **Ingestion delay.** Telemetry usually takes a few minutes to become queryable. A query over "the last 2 minutes" during an incident can look reassuringly empty.
- **Clock skew.** Timestamps come from each service's clock. Query 6's "first failure by timestamp" can be wrong by a few milliseconds across hosts; the parent-child tree is the more reliable order.

### Step 8: metrics and alerts that wake the right person

Logs and traces help you debug. **Metrics and alerts** tell you there's something to debug.

**In plain English:** alert on what customers feel, at a speed that matches how fast the damage is happening.

**The everyday analogy:** a smoke alarm, not a thermometer. A thermometer reading 28 °C in the kitchen isn't an emergency; smoke is. "CPU at 85%" is a thermometer. "Checkouts failing" is smoke.

Three lenses, each with a job:

| Method | For | Signals | SwiftBite example |
|---|---|---|---|
| **RED** | Request-driven services | **R**ate, **E**rrors, **D**uration | Ordering: checkouts per minute, failed checkouts, p95 checkout time |
| **USE** | Resources (CPU, DB, queues) | **U**tilisation, **S**aturation, **E**rrors | Azure SQL: DTU/vCore %, waits, deadlocks; Service Bus: active and dead-lettered messages |
| **Golden signals** (Google SRE) | Any user-facing system | Latency, traffic, errors, saturation | The top row of every SwiftBite dashboard |

**Alert on symptoms, not causes.** "Checkout success rate below 99% for 5 minutes" is a page-worthy symptom. "CPU at 85% on one instance" is usually not: autoscale handles it.

Better still, alert on **SLO burn rate** (the full SLO story is in [Chapter 11](#services-scale)):

- SLO: 99.5% of checkouts succeed over 30 days → error budget is 0.5%.
- **Fast burn**: errors consuming the budget 14× faster than sustainable for 5 minutes → **page now**.
- **Slow burn**: 2× faster for 6 hours → **ticket for tomorrow**.

**A worked example: what a burn rate means in days.** The budget is 0.5% of a month's checkouts. A burn rate of 1× spends it in exactly 30 days. At 14×, it's gone in about 2 days (30 ÷ 14), so someone must act tonight. At 2×, it lasts 15 days, so a ticket is fine.

> **Boundary check:** a single short window is twitchy: five bad minutes can page someone for a blip that's already over. The standard pattern pairs a long window with a short one and pages only when both burn fast. See [The multi-window, multi-burn-rate table](#sre-cheatsheet/h-the-multi-window-multi-burn-rate-table-99-9-slo-30-days).

> **Mini-challenge:** at 03:00 on a Tuesday, SwiftBite gets 40 checkouts an hour and 2 fail. The fast-burn alert fires. Is checkout broken?
>
> <details><summary>Answer</summary>
>
> Maybe not. 2 of 40 is a 5% error rate, a burn rate of 10×, but it's two customers. Low traffic makes rates jumpy. Add a minimum request count to the alert condition, or alert on the number of failed checkouts at night, so a couple of unlucky orders don't wake anybody.
>
> </details>

On Azure:

- **Log search alerts** run a KQL query on a schedule (good for SLO math).
- **Metric alerts** fire on platform or custom metrics with low latency.
- **Action groups** decide who hears about it: email, SMS, push, a webhook to Teams or PagerDuty-style tools, an Azure Function to auto-remediate.
- **Workbooks** for interactive dashboards inside Azure; **Azure Managed Grafana** if your teams already speak Grafana and want one dashboard over Azure Monitor plus other sources.

### Step 9: health checks, liveness vs readiness

Health endpoints are telemetry too: they tell the *platform* what's going on.

| Probe | Question it answers | If it fails | What to check |
|---|---|---|---|
| **Liveness** | "Is this process stuck?" | Restart the instance | Only the process itself. **Never** dependencies |
| **Readiness** | "Can this instance take traffic right now?" | Take it out of the load balancer | Critical dependencies (DB reachable, cache warmed) |
| **Startup** | "Has it finished booting?" | Wait longer before other probes | Slow initialisation |

As states, a database blip should only ever move an instance to "not ready", never to "restarting":

```mermaid
stateDiagram-v2
  state "Ready · in the load balancer" as Ready
  state "Not ready · out of the load balancer" as NotReady
  [*] --> Starting
  Starting --> Ready: startup and readiness probes pass
  Ready --> NotReady: readiness fails, database unreachable
  NotReady --> Ready: readiness passes again
  Ready --> Restarting: liveness fails, process stuck
  NotReady --> Restarting: liveness fails, process stuck
  Restarting --> Starting
```

```csharp
builder.Services.AddHealthChecks()
    .AddCheck("self", () => HealthCheckResult.Healthy(), tags: ["live"])
    .AddSqlServer(builder.Configuration.GetConnectionString("Orders")!, tags: ["ready"]); // via a health-check package

app.MapHealthChecks("/health/live",  new() { Predicate = r => r.Tags.Contains("live") });
app.MapHealthChecks("/health/ready", new() { Predicate = r => r.Tags.Contains("ready") });
```

Container Apps and AKS support liveness, readiness and startup probes directly; App Service has a **Health check** feature that removes unhealthy instances.

> **Boundary check:** readiness that checks a **shared** dependency can still take every instance out at once when that dependency blips. Check what this instance needs to serve, keep the timeout short, and let the platform's limits on removing instances do the rest.

> **Production war story:** A team put the database check in the **liveness** probe. One night Azure SQL had a short failover. Every instance failed liveness, the platform restarted **all** of them at once, they came back cold, hammered the recovered database, and failed again. A 20-second blip became a 12-minute outage. Liveness checks only the process. Always.

### Step 10: Aspire dashboard for local development

You shouldn't need Azure to see a trace. **Aspire** (formerly ".NET Aspire") gives you an app host that starts all your services locally, wires up OpenTelemetry through a shared "service defaults" project, and opens a **dashboard** showing logs, traces and metrics across services. A developer can run checkout on a laptop and see the same span tree they'll see in Application Insights. Names and packages change between Aspire releases, so check the current docs, but the idea is stable: **observability starts on day one, in dev, not after the first outage.**

### Step 11: keeping the telemetry bill boring

Observability can quietly become one of the biggest lines on your Azure bill. Sanjana's rules:

| Lever | What it does | Trade-off |
|---|---|---|
| **Sampling** (fixed-rate or rate-limited) | Keeps a fraction of traces | Rare events may be missed; keep errors where you can |
| **Log levels per environment** | `Information` in prod, `Debug` only when switched on | Less detail by default |
| **Drop noisy telemetry** | Filter health-probe requests and chatty dependencies | Must be careful not to hide real problems |
| **Retention per table** | Keep request/trace data 30 days, audit logs longer | Old incidents harder to investigate |
| **Table plans** | Log Analytics offers cheaper plans (such as Basic and Auxiliary) for high-volume, rarely queried logs, with query limits | Slower or limited queries; check current plan names and features |
| **Daily cap** | Hard ceiling on ingestion | When hit, you go blind; use as a safety net, not a strategy |
| **Archive / export** | Long-term storage in cheaper tiers or storage accounts | Restore takes time |

> **Watch out!** Don't "save money" by turning off telemetry in the one service that's quiet. The quiet service is the one you'll be debugging at 2 a.m., and its missing spans will break every trace that passes through it.

**Edge cases and exceptions:**

- **The daily cap hits at peak.** Caps reset daily, and the day's ingestion runs out at the busiest time, which is when you need it. Set an alert well below the cap, as described in [Wednesday 03:06: the page with no data](#sre-otel/h-wednesday-03-06-the-page-with-no-data).
- **Health probes as telemetry.** Probes every few seconds from every instance can outnumber real requests on quiet services. Filter them at the source.

### Step 12: the debugging walkthrough, solving Ananya's checkout

Three weeks later, at **2 million users**, it happens again: a Saturday spike in checkout failures. This time Sanjana's setup is live. Here's the whole investigation, minute by minute.

**20:52: the alert.** The SLO fast-burn alert fires: checkout success rate is 93.0%: 7% of checkouts failing against a 0.5% error budget is a 14× burn. The on-call engineer (Dev) gets a push notification linking to a workbook.

**20:53: Application Map.** One edge glows red: **Payments → Customer Accounts**, with about 6% failures and p95 jumping from 80 ms to 2.9 s. Every other edge is green-ish. Promotions → Catalog shows some failures, but they're cache misses that recover.

**20:54: Failures blade.** Filtering on Payments' dependencies: the failures are **timeouts** after 3 seconds calling `GET /accounts/{id}/payment-profile`.

**20:55: one failing trace.** Dev opens a sample failed checkout in the end-to-end view. The Gantt chart shows:

```text
Span                                  ms time       result
APIM POST /checkout                3,412 ########## FAIL 500
 +- Ordering checkout              3,380 ########## FAIL
    +- Accounts /customers/{id}       42 #          ok
    +- Promotions apply-promos       118 #          ok
    |  +- Catalog /menu-items         31 #          ok, miss
    +- Payments authorize          3,150 #########  FAIL
       +- Accounts /pay-profile    3,001 #########  TIMEOUT
```

The Promotions and Catalog errors that confused everyone last time are **not on the failure path**. They're noise.

**20:57: why is Accounts slow only for payment profiles?** Dev runs query 5 scoped to Customer Accounts' own dependencies:

```kusto
dependencies
| where timestamp > ago(30m) and cloud_RoleName == "customer-accounts"
| summarize p95 = percentile(duration, 95), failures = countif(success == false) by target, name
| order by p95 desc
```

Result: a SQL query on the `PaymentProfiles` table went from 15 ms to 2.8 s.

**20:59: what changed?** Query 7 with `application_Version` shows Customer Accounts version **3.8.0** rolled out at 20:41. The release notes mention "added `LastUsedAt` update on read". Every payment-profile **read** now does a **write**, taking row locks on a hot table during peak.

**21:01: mitigate.** Dev rolls Customer Accounts back to 3.7.2 (the zero-downtime rollback techniques are in [Chapter 9](#services-deployments)). By 21:04 the Payments → Accounts edge is green and checkout success is back above 99.7%.

**Total time from alert to mitigation: 12 minutes.** Last time: 44 minutes, with the wrong team rolling back the wrong service and no proven root cause.

The twelve minutes at a glance, counted from the alert at 20:52:

```mermaid
timeline
  title Alert to mitigation in 12 minutes
  Minute 0 : SLO fast-burn alert, checkout success at 93.0 percent
  Minutes 1 to 3 : Application Map shows Payments to Accounts in red : Failures blade shows 3-second timeouts : One trace shows the first failing span
  Minutes 5 to 7 : A PaymentProfiles query is at 2.8 seconds : Accounts 3.8.0 added a write on every read
  Minutes 9 to 12 : Roll Accounts back to 3.7.2 : Edge green, checkout success above 99.7 percent
```

**Monday: the follow-ups.**

1. Accounts moves `LastUsedAt` updates to an async event (pattern in [Chapter 6](#services-messaging)).
2. Payments gets a proper timeout and circuit breaker around Accounts ([Chapter 5](#services-resilience)).
3. The deploy pipeline adds an automatic check: compare p95 and error rate for 10 minutes after each release, roll back on regression ([Chapter 9](#services-deployments)).

> **Aha!** Notice what *didn't* happen: nobody argued about whose fault it was. The trace showed the first failing span, the version history showed the change, and the fix was obvious. **Good observability turns blame into data.**

### Pros, cons and trade-offs

| Choice | Pros | Cons | Choose it when |
|---|---|---|---|
| **OpenTelemetry + Azure Monitor Distro** | Vendor-neutral code; one-line setup; Azure-native experience | Some advanced features arrive later than in proprietary SDKs; versions move fast | Default for new .NET services on Azure |
| **Classic Application Insights SDK** | Mature, familiar to many teams | Microsoft's direction is OpenTelemetry; mixing both is confusing | Only for legacy apps you aren't touching |
| **One shared App Insights resource per environment** | One Application Map, simple cross-service queries | Access control is coarser; one noisy service affects shared quotas | Most teams up to dozens of services |
| **Resource per service or team** | Fine-grained access and cost tracking | Cross-service queries need workspace-level queries | Very large organisations with strict separation |
| **Head sampling** | Simple, cheap | May lose rare failures | High-volume, uniform traffic |
| **Tail sampling (via a collector)** | Keeps all errors and slow traces | Extra infrastructure (an OpenTelemetry Collector deployment) | When rare failures matter and volume is high |
| **Workbooks** | Built into Azure, no extra service | Less flexible than dedicated dashboard tools | Azure-only teams |
| **Azure Managed Grafana** | Familiar Grafana UX, multiple data sources | Another resource to manage and pay for | Teams already standardised on Grafana |

## Production war stories

> **Production war story: the trace that ended at a queue.** A delivery-assignment bug only showed up in Notifications. Every trace stopped at Ordering's "publish order-placed" span. Cause: Notifications used a custom consumer loop that ignored message properties, so every message started a brand-new trace. The fix was three lines restoring the parent context. **Lesson:** test trace propagation across *every* transport, not just HTTP.

> **Production war story: the 40,000-euro log line.** *(Illustrative.)* A developer added `LogInformation("Basket: {@Basket}", basket)` to debug a pricing issue, serialising the whole basket, including menu descriptions, on every request. Ingestion jumped tenfold overnight. Worse, baskets contained delivery notes like "door code 4471". **Lesson:** review log statements like code, alert on ingestion volume per table, and never log whole objects.

> **Production war story: the dashboard everyone trusted.** A team's dashboard showed "0 errors" for a week. The service was failing constantly, but the exception was caught and logged at `Information` level, and the request returned 200 with an error body. **Lesson:** failures must be *marked* as failures (status codes, span status), or every tool will tell you everything is fine.

## Interview corner

1. **What's the difference between a correlation ID and a trace ID?** A correlation ID is the general idea of one ID shared across services for one operation. A W3C trace ID is the standardised form of it, carried in `traceparent`, with span IDs building the parent-child tree. More in the [junior and mid-level bank](#services-interview-junior).
2. **How does trace context cross a message queue?** In message properties (for Service Bus, `Diagnostic-Id` / W3C-style properties). The consumer creates a span that continues or links to the producer's context. Batches use span links.
3. **Why shouldn't liveness probes check the database?** Because a dependency blip would restart every instance at once and turn a short outage into a long one. Readiness checks dependencies; liveness checks only the process.
4. **Head vs tail sampling?** Head decides at the start (cheap, may miss rare errors); tail decides after the trace completes (keeps errors and slow traces, needs a collector). See the [senior bank](#services-interview-senior).
5. **You have 12 services logging errors during an incident. Where do you start?** Find the *first* failing span in failed traces, not the loudest service. Then correlate with recent changes. The [principal bank](#services-interview-principal) has the full scenario.

## Check your understanding

1. What's the difference between a trace ID and `swiftbite.order_id`?

<details><summary>Answer</summary>

The trace ID ties one request tree together and is generated per request. The order ID is a business identifier humans know; it can span several traces (retries, async steps). Put the order ID on spans so one search finds all of them.

</details>

2. A service uses a custom consumer loop for Service Bus that ignores message properties. What happens to traces?

<details><summary>Answer</summary>

Every message starts a brand-new trace, so traces stop at the producer's publish span. Restore the context from the message properties, or use the SDK's processor.

</details>

3. You sample 10% of traces and your custom counter of checkouts reads 60,000 an hour. How many checkouts were there?

<details><summary>Answer</summary>

It depends where the counter runs. If it counts sampled telemetry, about 600,000. Count real totals from unsampled metrics, or use `sum(itemCount)` in queries.

</details>

4. Why does the liveness probe check only the process?

<details><summary>Answer</summary>

Because a failing liveness probe restarts the instance. If it checked the database, a short database failover would restart every instance at once and turn a blip into an outage.

</details>

5. Head or tail sampling for a payment service where 1 in 10,000 requests fails in an interesting way?

<details><summary>Answer</summary>

Tail sampling, or at least "keep all errors". Head sampling decides before the failure happens and would drop most of the rare ones.

</details>

6. Twelve services log errors during an incident. Where do you look first?

<details><summary>Answer</summary>

At the first failing span in the failed traces (query 6), then at recent deploys for that service. The loudest service is usually a victim, not the cause.

</details>

## Key takeaways

- **Logs without a shared ID are just noise at scale.** The W3C trace ID is your correlation ID; propagate it everywhere.
- **Propagation breaks at queues, background jobs, fire-and-forget tasks and custom clients.** Test every transport.
- **Put business IDs on spans** (not personal data) so humans can search by order number.
- **OpenTelemetry + the Azure Monitor Distro** is the default for .NET on Azure; **Application Map** and the **end-to-end transaction view** are your first two clicks in an incident.
- **Find the first failing span**, not the loudest service.
- **Alert on symptoms and SLO burn rate**, not on every CPU blip.
- **Liveness checks the process; readiness checks dependencies.**
- **Budget your telemetry**: sampling, retention, table plans and log reviews.

## Sources

- W3C, *Trace Context* recommendation: [w3.org/TR/trace-context](https://www.w3.org/TR/trace-context/) and *Baggage* specification.
- OpenTelemetry documentation: [opentelemetry.io/docs](https://opentelemetry.io/docs/) (concepts: traces, spans, context propagation, sampling).
- Microsoft Learn, *Enable Azure Monitor OpenTelemetry for .NET applications* and *Configure Azure Monitor OpenTelemetry* (sampling, credentials).
- Microsoft Learn, *Application Map*, *Transaction diagnostics*, *Live Metrics*, *Availability tests* in Application Insights.
- Microsoft Learn, *Distributed tracing and correlation through Service Bus messaging*.
- Microsoft Learn, *Log Analytics table plans* and *Kusto Query Language (KQL) overview*.
- Microsoft Learn, *Health checks in ASP.NET Core*; *Health probes in Azure Container Apps*.
- Microsoft Learn, *Aspire overview* and *Aspire dashboard*.
- Beyer, Jones, Petoff and Murphy (eds.), *Site Reliability Engineering* (Google), chapters on monitoring distributed systems and the four golden signals.
- Tom Wilkie, *The RED Method*; Brendan Gregg, *The USE Method*.
- Charity Majors, Liz Fong-Jones and George Miranda, *Observability Engineering* (O'Reilly).
