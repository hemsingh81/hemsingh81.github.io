---
title: Chapter 4 · Observability and correlation IDs
track: Services
date: 2026-12-01
summary: When one checkout uses twelve services, you need one ID that connects every log, metric and trace. This chapter builds it with W3C Trace Context, OpenTelemetry, Application Insights and Log Analytics.
---

"Why did my order fail?" It's a fair question, and the customer even knows the order number. A dozen services have something to say about that evening. Not one of them can answer. After this chapter, you can follow one request through all services, and find the step that failed first.

## Learning objectives

After reading this page, you'll be able to:

- Explain logs, metrics and traces
- Pass one trace ID through services and queues
- Instrument services with OpenTelemetry
- Find the cause of one failed checkout in Application Insights

## In short

In a monolith, one failed request leaves one stack trace (the list of calls at an error) in one log file. In microservices, it leaves small parts of the story in a dozen different logs. **Observability** (seeing what the system does from its output) helps you put the story together again:

- every request gets a **trace ID** (one ID for the whole request) at the front door;
- every service passes it on;
- every log line, metric and span (one step in the request) carries it.

On Azure this means **OpenTelemetry** in your code, **Application Insights** for traces and maps, **Log Analytics** for KQL queries, and **Azure Monitor** for alerts.

> **Related tracks:** [Observability and SRE: Ch 2 · OpenTelemetry end to end: SDKs, the Collector and sampling](#sre-otel);
> [Observability and SRE: Ch 3 · Tracing across async boundaries](#sre-async-tracing);
> [Observability and SRE: Ch 7 · KQL for production forensics](#sre-kql).

## Words you need

| Word | Simple meaning |
|---|---|
| Telemetry | Data that the system sends about itself: logs, metrics, traces |
| Log | A line that the code writes about something that happened |
| Metric | A number measured over time, such as errors per minute |
| Trace | The path of one request through all services |
| Span | One timed step inside a trace |
| Propagation | Passing the ID from one service to the next |
| Sampling | Keeping only a part of the traces |
| Attribute | A named value attached to a span or log |
| p95 | 95 out of 100 requests are faster than this time |
| SLO | Service level objective: the reliability target |
| Error budget | How much failure the target allows |
| KQL | The query language of Azure logs |
| Probe | A check that the platform runs to see if an instance is healthy |

## The crisis

**Saturday, 20:47. SwiftBite has 2 million users.**

It is the busiest half-hour of the week. In a flat across town, **Geeta** taps "Place order" on a family dinner from **Spice Route Kitchen**: two biryanis, a paneer tikka and three mango lassis. It is order **ORD-7781**.

The loading symbol turns. And turns. Then:

> *"Something went wrong. Please try again."*

She tries again and gets the same message. She gives up and orders pizza from another company. A minute later her phone shows a discount code from that company, "for first-time customers". Their plan is working.

She is not alone. In the next 18 minutes, about **4% of checkouts fail**. Support tickets grow. Meera writes in the engineering channel:

> **Meera:** Many checkouts are failing. Who is looking?
> **Amit:** Ordering logs show a 500 from Payments.
> **Payments team:** Our logs show a timeout calling Customer Accounts.
> **Accounts team:** We're fine. Some 401s from Promotions, but that's normal.
> **Promotions team:** We logged errors calling Catalog.
> **Catalog team:** Our errors are all from cache misses. Not us.

By 21:10, **twelve services have logged errors**. Each team has screenshots. Each team is almost sure that the problem is in another team. Nobody can answer the only important question:

> **"Which of these errors belong to Geeta's checkout?"**

Every service records its own time, its own request ID and its own idea of what "the request" is. The clocks differ by a few hundred milliseconds. Ordering calls the order `ORD-7781`.

Payments calls it `pay_8f3c…`. Promotions sees only a customer ID. To connect these by hand, you must match times across twelve dashboards while the problem continues.

At 21:31, someone notices that a Promotions release went out at 20:44. They roll it back (return to the old version). Checkout recovers. **Root cause (the real reason): unknown.** Was it Promotions? Was it only chance? Nobody can prove it.

On Monday morning, Meera brings in **Ritu**, SwiftBite's new SRE (site reliability engineer) and platform lead. Ritu listens to the story and then asks one question:

> **Ritu:** "Here is Geeta's order number. Can you show me every step her checkout made, in order, with timings? Can you do it in under a minute?"
> **Amit:** "...No."
> **Ritu:** "Then that's what we're building this week."

> **Aha!** The problem was not too few logs. SwiftBite had *millions* of log lines. The problem was that **nothing connected** the logs. Writing more logs does not fix that. A shared ID does.

## The concept in plain English

### Monitoring vs observability

**Monitoring** answers questions that you thought of before: "Is CPU above 80%?" "Is the error rate above 1%?" It is a dashboard for problems you already expect.

**Observability** lets you answer questions that you did *not* think of before. For example: "Why did checkouts fail only for Android users in Lakeview North who used a promo code?" Your telemetry must have enough detail and be **connected**. Then you can group it in any way.

> **Aha!** Monitoring is like the warning lights in a car. Observability is like the mechanic's computer, which can replay what every part did during the trip.

**In plain English:** monitoring tells you **that** something is wrong. Observability lets you find out **why**, even when nobody expected the question.

A car computer records everything. Software records only what you told it to record (instrumented), and you pay for every gigabyte. So observability is something you design. It is not a product that you just switch on.

**A worked example: Saturday's question.** Monitoring could only say "checkout errors are up". The important questions came next, and each needs telemetry with the right extra fields:

| Question | Needs |
|---|---|
| Is it all checkouts, or only some? | Each failed request marked with platform, city and promo use |
| Which step failed first? | A trace that connects the spans of all twelve services |
| Did a release cause it? | Each span marked with the service version |

That Saturday, SwiftBite's logs had none of these links. So monitoring saw the outage perfectly, but nobody understood it.

> **Boundary check:** observability does not replace monitoring. You still need a few fixed alerts that tell you to look. Observability makes the looking fast. It also cannot explain what you never recorded: a service without spans is a blank area in every trace.

**Edge cases and exceptions:**

- **Fields with very many different values (high cardinality).** Grouping by `CustomerId` is easy in traces and logs. As a **metric** field, it creates millions of data series and a very large bill. For example, 2 million customers can become 2 million series for one single number. Keep fields with many values on spans and logs. Put fields with few values (platform, region, version) on metrics.
- **Outside systems that you cannot see into.** You cannot see inside PayFlow. The best you can do is your own dependency span around the call, and log PayFlow's request ID on it for their support team.

### The pillars: logs, metrics, traces (and friends)

| Signal | What it is | Analogy | Great for | Weak at |
|---|---|---|---|---|
| **Logs** | Text or structured records with a time, written by code | A diary | Detail: "why did *this* fail?" | Seeing the whole picture; expensive in large amounts |
| **Metrics** | Numbers grouped over time (counts, rates, percentiles) | A heart-rate monitor | Trends, alerts, dashboards | Explaining *one* request |
| **Traces** | The path of one request across services, as a tree of timed **spans** | The tracking history of a parcel | "Where did the time go?" "Which step failed?" | Long-term trends (usually only a sample is kept) |
| **Events** | Things that happen in the business or releases ("deploy started", "order placed") | Notes on a calendar | Connecting problems with changes | Fine detail |
| **Profiles** | Pictures of CPU and memory use by the code while it runs | An X-ray | "Which method uses the CPU?" | Questions across services |

No single pillar is enough. The power is in **linking** them. See a jump on a metric chart, click to the traces of that minute, then click to the logs of the failing span. The link is the **trace ID**.

**In plain English:** each signal answers a different type of question, and a problem needs all of them together. Metrics help you notice, traces help you find the place, and logs explain.

**A worked example: one failed checkout, seen three ways.** This is how Geeta's ORD-7781 at 20:47 would look if all three had been in place:

- **Metric:** the line "failed checkouts per minute" jumps from 2 to 40. You know *something* is wrong.
- **Trace:** her trace shows that Payments waited 3 seconds for Accounts. You know *where*.
- **Log:** the log lines of the Accounts span show a slow `PaymentProfiles` query. You know *why*.

> **Boundary check:** the pillars show the same events in different ways. They are not separate truths. If the metric says 4% failed but the sampled traces show 1%, you are probably comparing a full count with a sampled count. It is not two different outages.

**Edge cases and exceptions:**

- **Using logs as metrics.** Counting log lines for a dashboard works until someone changes the log message or level. Create a real metric for anything that has an alert.
- **Profiles need a reason to start.** Profiling all the time costs CPU. Take samples, or take a profile when you need it during a problem.

### Correlation ID, trace ID, span ID, request ID: untangling the words

People use these words without care, and interviewers like to check if you know the difference.

| Term | Scope | Who creates it | Example | Purpose |
|---|---|---|---|---|
| **Request ID** | One HTTP request into *one* service | That service or its web server | `0HN4K…:00000003` | Debugging inside one service |
| **Correlation ID** | One business action across *all* services | The first entry point (gateway or client) | `x-correlation-id: 9b1c…` | The one shared ID. An older, informal habit |
| **Trace ID** | One request tree from start to end (W3C standard) | The first instrumented part | `4bf92f3577b34da6a3ce929d0e0e4736` | The standard correlation ID; connects all spans |
| **Span ID** | One unit of work inside a trace (one step, one database call) | Each part, for each operation | `00f067aa0ba902b7` | Builds the parent-child tree |
| **Parent span ID** | The span that caused this one | Read from the incoming header | — | Lets tools draw the tree |
| **Business ID** | An ID from the business | Your business system | `ORD-7781` | How people search ("find Geeta's order") |

> **Aha!** In modern systems, **the W3C trace ID *is* your correlation ID**. You do not need a separate `x-correlation-id`, unless an old system or a partner asks for it. What you *do* need is the **business ID** (`ORD-7781`) on your spans as an attribute. Then people can search by order number and find the trace.

**In plain English:** the **trace ID** connects the path of one request. **Span IDs** name each step. The **business ID** is what a person actually knows. You need all three, linked.

**The everyday example:** sending a parcel. You give your order number (business ID) on the phone. The delivery company's tracking number (trace ID) follows the parcel through every warehouse. Each scan (span) records where it was and which warehouse it came from.

> **Boundary check:** a trace ID identifies **one request tree**, not one business action. If Geeta presses "Place order" twice, there are two traces for one order. A search by `swiftbite.order_id` finds both. A search by trace ID finds one.

**Edge cases and exceptions:**

- **Retries inside one trace.** An HTTP retry is a new span in the **same** trace, so one trace can show three tries. That is helpful: you can see the retries.
- **Long processes.** An order that waits 40 minutes for a rider uses many requests and messages. Do not force it into one very large trace. Use span links (pointers from one trace to another) and the business ID to join the pieces.

### W3C Trace Context: the passport stamp

Think that every request carries a **passport**. At the first service (the border), it gets a passport number. In every country it visits, it gets a new stamp that also says which country it came from. At the end, you can build the whole trip from the stamps.

**In plain English:** W3C Trace Context is the agreed format for passing "which request is this, and which step called me?" from service to service. Then tools from different companies can join the same trace.

A real passport is checked at every border. A `traceparent` header is only text, and anyone can send it, even a stranger on the internet. Who you allow to **start** a trace is a security decision (see Step 5).

The passport is a standard HTTP header (an extra field on the request) called **`traceparent`**. The W3C Trace Context specification defines it:

```text
traceparent:
00-4bf92f3577b34da6a3ce929d0e0e4736-00f067aa0ba902b7-01
|  |                                |                |
|  trace ID: 32 hex chars, the      parent span ID   flags
|  same for the whole journey       (16 hex chars)   01 =
version                                              sampled
```

Two more headers go with it:
- **`tracestate`**: extra information for a specific tool (for example, that tool's sampling decision). You pass it on unchanged.
- **`baggage`**: key and value pairs that *you* choose to carry between services, for example `baggage: tenant=lakeview,channel=android`. It is useful, but every step pays to carry it, and every step can read it.

> **Watch out!** Never put personal data or secrets in `baggage`. It goes to every later service, and often to outside companies. "channel=android" is fine. "email=geeta@…" is a privacy incident.

> **Boundary check:** the format means services **can** read each other's context. It does not mean they **do**. A step that does not pass it on starts a new trace, and no error appears. For example, an old proxy removes the header, and the next service stands alone in its own trace.

**Edge cases and exceptions:**

- **A badly formed header.** A `traceparent` with the wrong length, or a trace ID with only zeros, is not valid. Libraries that follow the standard ignore it and start a new trace. So a buggy client can disconnect its own requests without any error.
- **Baggage size.** Proxies and servers limit the total header size. Keep baggage to a few short keys. Otherwise requests fail with `431` (headers too large) at some step you do not own. See [Baggage: useful, and a privacy hazard](#sre-otel/h-baggage-useful-and-a-privacy-hazard).

### Watch Geeta's checkout carry its passport

Here is the path of ORD-7781 after Ritu's fix. See how the trace ID stays the same, but the parent span ID changes at every step.

| Hop | Service | Incoming `traceparent` | New span created |
|---|---|---|---|
| 1 | Front Door → APIM | *(none; the mobile app sends nothing)* | APIM starts trace `4bf9…4736`, span `a1` |
| 2 | APIM → Ordering | `00-4bf9…4736-a1…-01` | Ordering span `b2`, parent `a1` |
| 3 | Ordering → Customer Accounts | `00-4bf9…4736-b2…-01` | Accounts span `c3`, parent `b2` |
| 4 | Ordering → Promotions | `00-4bf9…4736-b2…-01` | Promotions span `d4`, parent `b2` |
| 5 | Promotions → Catalog | `00-4bf9…4736-d4…-01` | Catalog span `e5`, parent `d4` |
| 6 | Ordering → Payments | `00-4bf9…4736-b2…-01` | Payments span `f6`, parent `b2` |
| 7 | Payments → PayFlow (outside system) | `00-4bf9…4736-f6…-01` | Dependency span `g7` |
| 8 | Ordering → Service Bus `order-placed` | message property `Diagnostic-Id` / `traceparent` | Producer (sender) span `h8` |
| 9 | Notifications reads the message | read from message properties | Consumer (reader) span `i9`, linked to `h8` |

Amit reads down the third column. "Why does the middle part change all the time? Is that a mistake?"

"No," Ritu says. "The trace ID says which trip it is. The span ID in the header says who sent you."

Every log line written during any of these steps has trace ID `4bf92f3577b34da6a3ce929d0e0e4736`. One query gives one answer.

> **Mini-challenge:** Promotions calls Catalog with a `new HttpClient()` made by hand, with no instrumentation. What does the tree above look like now?
>
> <details><summary>Answer</summary>
>
> Step 5 loses its header, so Catalog starts a **new** trace, with span `e5` as its first span. Geeta's trace ends at `d4`, and a separate trace with one span appears for Catalog. Nothing fails, so nobody notices until the day Catalog is the cause. Use `IHttpClientFactory` (or any instrumented `HttpClient`) everywhere.
>
> </details>

Drawn as a tree, the same spans show who caused what. Every box has that one trace ID:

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

It is easy to create a trace ID. Systems break when they have to **pass it on everywhere**. The context must travel over every type of step:

**The everyday example:** a relay race (runners pass a stick to each other). Running fast is easy. The race is won or lost when the stick changes hands. Each type of step below is one such change, and each needs its own method.

| Hop type | How context travels | Who does it in .NET |
|---|---|---|
| **HTTP** | `traceparent` / `tracestate` headers | `HttpClient` instrumentation does it automatically |
| **gRPC** | The same headers, as gRPC metadata (extra call data) | gRPC client instrumentation |
| **Service Bus** | Message application properties (`Diagnostic-Id`; newer SDKs also use `traceparent`) | The Azure SDK adds them when tracing is on |
| **Event Hubs** | Event properties (`Diagnostic-Id`) | The Azure SDK, for each event |
| **Event Grid** | CloudEvents `traceparent` extension field | Azure SDK / your publisher |
| **Background job** | You must save it and restore it yourself | Your code |
| **Database** | Usually not passed on; recorded as a *dependency span* | SQL client instrumentation |

Amit is pleased. "Look at the first row. `HttpClient` does it for us. So we're finished?"

"Look at the row with the background job," Ritu says. "Who does it there?"

"We do. Oh."

> **Boundary check:** automatic instrumentation covers the common paths (HTTP, gRPC, the Azure SDKs). Anything you build yourself is a step that the library cannot see, for example a table of work items, a custom network connection or a timed job. There you must carry the context yourself.

### What breaks propagation (the usual suspects)

1. **Start-and-forget tasks.** `_ = Task.Run(() => SendEmail())` may run after the request's context is gone, or start a trace with no parent.
2. **Background workers.** A `BackgroundService` that checks a table has no incoming request. If you do not save the trace context with the work item, the link is lost.
3. **Custom HTTP clients.** A hand-made `new HttpClient()` without instrumentation, or an outside SDK with its own network code, drops headers without any error.
4. **Gateways and proxies that remove headers.** For example, an old reverse proxy set to pass on "only known headers".
5. **Messages in batches.** One reader that handles 50 messages has 50 parents. Use **span links**, not one parent.
6. **Mixed standards.** One service uses W3C, another uses an older private header. Choose **W3C everywhere** and set up gateways to use it.

> **Try this yourself:** In any .NET service, log `Activity.Current?.TraceId` at the start of a request and inside a `Task.Run`. Then log it in a `BackgroundService` loop. You will see exactly where the context exists and where it is lost.

> **Mini-challenge:** find the bug. After checkout returns, Ordering runs `_ = Task.Run(() => _loyalty.AddPointsAsync(orderId));`. Sometimes points are missing, and the loyalty spans never appear under the checkout trace. Why do both happen?
>
> <details><summary>Answer</summary>
>
> The task lives longer than the request. Sometimes it runs after the services that it uses are already disposed (closed). Then it fails, and nobody sees the error, because nobody waits for the task. It is also not part of the request flow. So its spans may attach to a parent that has ended, or start their own trace. The fix for both is a queue: publish "points earned" and let a reader handle it, with the context in the message properties.
>
> </details>

### Sampling: you can't keep everything

With 2 million users, SwiftBite creates tens of millions of spans an hour. Keeping all of them is expensive and mostly useless, because successful requests all look similar. **Sampling** keeps a part that represents the whole.

**In plain English:** keep enough traces to see patterns, and make sure that the rare, interesting ones are kept.

**The everyday example:** a survey of voters after they vote. You do not ask every voter, only a careful sample, and you can predict the result. But the survey cannot help you find the one voter who had a problem.

"So we keep 10% and save the rest of the money," Meera says. "Does it matter which 10%?"

"Ask Geeta," Ritu says. "If her order is in the other 90%, support finds nothing."

So the real question is **when** you decide what to keep:

| Strategy | How it works | Pros | Cons |
|---|---|---|---|
| **Head sampling, fixed rate** | Decide at the start: keep 10% of traces | Simple, cheap, whole traces stay together | May drop the one rare failure you needed |
| **Head sampling, rate-limited** | Keep at most N traces per second | Cost stays predictable when traffic jumps | The rate changes with traffic; rare paths are under-represented |
| **Tail sampling** | Decide *after* the trace ends: keep all errors and slow traces, and a few % of the rest | Keeps what matters | Needs a collector (a server that receives telemetry) that holds whole traces; more infrastructure |
| **No sampling for errors and logs, sampling for traces** | Keep all error logs; sample successful traces | A good middle way | All services must treat the flag in the same way |

The `sampled` flag (`-01` at the end of `traceparent`) is the agreement. If the first service decides "keep this", every later service does the same. So you never get half a trace. For example, if APIM keeps Geeta's checkout, Payments keeps its part too.

**A worked example: what 10% head sampling keeps** (illustrative numbers). On Saturday evening SwiftBite has 60,000 checkouts an hour, and 4% fail:

| | All traffic | Kept at 10% head sampling | Kept by tail sampling (all errors, 2% of the rest) |
|---|---|---|---|
| Successful checkouts | 57,600 | About 5,760 | About 1,150 |
| Failed checkouts | 2,400 | About 240 | 2,400 |

On a bad night, 240 failure traces are plenty. On a normal night, with 0.2% failures, head sampling keeps about 12 an hour. A failure that affects only one restaurant may keep none. This is why you use tail sampling ([Head sampling vs tail sampling](#sre-otel/h-head-sampling-vs-tail-sampling)).

This is where each type of sampling makes its decision:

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

> **Watch out!** Calculate metrics from **unsampled** data (or correct them for sampling). Otherwise, with a 10% sample, your request count looks ten times smaller. The Azure Monitor tools record the sample rate and scale the counts back up. Your own custom counters need care.

**Edge cases and exceptions:**

- **Different sampling rates.** Suppose Ordering keeps 25% and Payments keeps 100%. Payments still follows the incoming flag for Ordering's traces, but keeps all the traces that it starts itself. Agree one rule for each trace starting point, or totals become hard to understand.
- **Logs follow the trace decision.** With some distro versions and settings, logs inside a trace that is not sampled may be dropped too (check the current docs). If you need every error log, make sure errors are not removed by sampling.

> **Mini-challenge:** Ritu suggests 1% head sampling to reduce the bill by 96%. Support says they cannot find the trace for ORD-7781. What would you change?
>
> <details><summary>Answer</summary>
>
> At 1%, the trace of one given order was almost certainly not kept. You can use tail sampling (keep all errors and slow traces, and a little of the rest). Or keep head sampling higher on the checkout path and lower on very busy paths that look the same, such as menu reads. Saving money in a way that makes problems impossible to solve is not real saving.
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

With the structured version you can query `where OrderId == "ORD-7781"` or `summarize avg(ElapsedMs)` without regex (text pattern matching). In .NET, `ILogger` message templates give structured logs for free. **Log scopes** add fields to every line in a block of code.

**In plain English:** write logs as named fields, not as sentences, so a computer can filter and count them.

**The everyday example:** a diary compared with a spreadsheet. "Had a slow lunch at Spice Route on Tuesday" is nice to read. But a row with columns Restaurant, Day and WaitMinutes lets you ask "which restaurant is slowest on Tuesdays?"

SwiftBite's rules:

1. **Message templates, never string interpolation** in log calls (`$"..."` destroys the structure).
2. **Trace and span IDs on every line** (automatic with OpenTelemetry logging).
3. **Business IDs as fields** (`OrderId`, `RestaurantId`), never raw personal data.
4. **No personal data (PII) or secrets.** No names, emails, phone numbers, addresses, card numbers, tokens or connection strings. Log `CustomerId`, not `CustomerEmail`.
5. **One log event for each meaningful thing**, not one line for each loop step. For example, write one line for a basket with its item count, not one line for each biryani.

> **Boundary check:** structure makes logs easy to query, not cheap. One structured log line per menu item per request is still millions of lines. You control the amount by what you choose to log, and at which level.

**Edge cases and exceptions:**

- **Logging whole objects.** `{@Basket}` writes the whole object, including personal data (see the war story below). Log the IDs and counts that you need.
- **Renamed fields.** Changing `OrderId` to `OrderID` breaks every saved query and alert, without any error. Treat field names as a contract.

## Monolith vs microservices

"In the old app, I opened one file and read the answer," Meera says.

"You had one process and one clock," Ritu says. "Now it's many processes, and their clocks don't agree."

Read the table from the top. Each row is something that the old app did for free.

| Concern | Monolith | Microservices |
|---|---|---|
| **Where logs are** | One app, one log | One log per service, per instance |
| **Following a request** | One thread, one stack trace | A tree of spans across processes and networks |
| **Connecting lines** | A thread ID or request ID is enough | Needs a trace ID that is passed on (W3C `traceparent`) |
| **Clock problems** | One clock | Many clocks; times differ by milliseconds |
| **Finding the root cause** | Read the stack trace | Find the *first* failing span in the trace tree |
| **Hidden failures** | Errors rise up and can be seen | Timeouts, retries and fallbacks hide the real fault |
| **Background work** | In the same process, same context | Across queues; context must travel in message properties |
| **Tools needed** | A log viewer and an APM (monitoring) agent | A tracing standard, a collector or exporter, a central store, a query language |
| **Cost** | Small | Grows with services × instances × requests; needs sampling and rules for how long to keep data |
| **Skill needed** | Reading logs | Reading traces, writing queries, setting SLOs |

> **Aha!** In the monolith, "Payments timed out calling Accounts" would be a line in the *same* stack trace as "Checkout failed". In microservices, it is a span in another process, two steps away. The trace tree is the new stack trace.

**The everyday example:** finding an electrical fault in one house, or in a whole street. In the house, you follow one cable. In the street, every house has its own fuse box and its own clock. You need the power company's map to know which line feeds which house.

> **Boundary check:** tracing does not make microservices as easy to debug as a monolith. It makes debugging **possible**. You still need people who can read a trace and write a query, and you pay for every span that you keep.

> **Mini-challenge:** in the monolith, SwiftBite never needed a correlation ID. Was the monolith "observable"?
>
> <details><summary>Answer</summary>
>
> For most questions, yes. One process, one request ID and one stack trace already connected everything. But it still needed metrics with the right fields to answer "only Android users in Lakeview North?" Observability means you can ask new questions. That depends on the data you record, not only on the architecture.
>
> </details>

## The Azure solution

Now you build tracing step by step and use it to solve the failed order.

> [!WARNING]
> Queues and background jobs can lose the trace ID. Test every path that carries a message.

### The target architecture

"Can't every team keep its own logs?" Amit asks. "Each team knows its own service best."

"That's what we had on Saturday," Ritu says. "Twelve dashboards, and nobody could see one order."

So in this picture, all the services send to one place:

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

The main decisions Ritu made:

1. **One Application Insights resource (based on a workspace) for each environment** (dev, test, prod), shared by all services. Each service has its own **cloud role name**. One resource means one Application Map and one place to query. (A separate resource for each service makes queries across services painful.)
2. **OpenTelemetry everywhere**, using the **Azure Monitor OpenTelemetry Distro** (Microsoft's ready-made package). The code does not depend on one vendor, and Azure stores the data.
3. **W3C Trace Context** as the only format for passing context, including in APIM.
4. **Business IDs as span attributes** (`swiftbite.order_id`), so support can search by order number.
5. **Sampling, retention (how long data is kept) and table plans** chosen on purpose, with a monthly telemetry budget.

> **Why Application Insights, and not Prometheus with Grafana?** The task was one checkout through twelve services. Prometheus collects numbers. It has no traces and no log texts, so it can say "errors went up", but not where one order stopped. Application Insights has the map, the failures and the trace together. **I'd change when** the services run in several clouds. OpenTelemetry in the code keeps that way open. [Duel in detail](#why-monitor/h-application-insights-or-prometheus-with-grafana)

**In plain English:** every service sends standard telemetry to one place for each environment, marked with its own name. So one map and one query can see the whole system.

**The everyday example:** one control tower for the whole airport, not each airline watching only its own planes. Each plane still has its own call sign: the cloud role name.

> **Boundary check:** one shared resource per environment works for up to dozens of services and a few teams. Sometimes a team must not see another team's logs, or the amount of data nears the shared limits. For example, Payments may have to keep its logs to itself. Then split by team and query across workspaces.

**Edge cases and exceptions:**

- **Missing role names.** If you forget `serviceName`, every service appears as the same box on the Application Map. Put it in the shared service default code.
- **Development data in production.** A developer's laptop with the production connection string puts wrong data on production dashboards. Keep a separate connection string for each environment, and never in source code.

### Step 1: OpenTelemetry in every service

*This shows only the shape. Check the names against the package version you install.*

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

What `UseAzureMonitor()` gives you with no extra work:

- Incoming ASP.NET Core requests as **request** telemetry.
- Outgoing `HttpClient` and SQL calls as **dependency** telemetry, with `traceparent` added to outgoing HTTP automatically.
- `ILogger` logs sent as **traces** (Application Insights' name for log lines), marked with trace and span IDs.
- Standard metrics (request rate, duration, failures) and live metrics.

> **Boundary check:** the distro instruments common libraries automatically, and nothing else. Your own `ActivitySource`, your queue readers and any library without instrumentation need code (Steps 2 and 4).

**Edge cases and exceptions:**

- **Sampling ratio for each service.** `SamplingRatio = 0.25f` is a setting for one service. Read it from configuration, so you can raise it during a problem without a deploy.
- **Sending data with Entra only.** When `Credential` is set, you can turn off key-based sign-in on the Application Insights resource. Then a leaked connection string cannot be used to send false telemetry. Give the app's identity the role that the docs name for publishing metrics.

> **Watch out!** Application Insights uses the word "trace" in two ways. The `traces` table holds **log lines**. A distributed **trace** is the tree of requests and dependencies with the same `operation_Id`. When someone says "check the traces", ask which one they mean.

### Step 2: custom spans for business steps

Automatic instrumentation sees HTTP and SQL. It does not know that "apply promotion" or "price basket" are important steps. Add them with `ActivitySource`, .NET's built-in tracing API that OpenTelemetry listens to.

**In plain English:** add a named span around each business step. Then the trace reads like the business process, not only like a list of HTTP calls. For example, you see that "apply promotion" was slow, and not only that some call was slow.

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

- **`activity` can be null.** `StartActivity` returns null when nobody listens or the trace is not sampled. That is why every call uses `?.`. Do not remove it.
- **Spans inside busy loops.** One span per basket item turns one checkout into 40 spans. Put one span around the loop and record the count as an attribute.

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

For very busy paths, use the **source-generated** logging pattern (`[LoggerMessage]`, where code is created at build time). It avoids extra memory use:

```csharp
public static partial class Log
{
    [LoggerMessage(EventId = 4101, Level = LogLevel.Warning,
        Message = "Payment authorization failed for {OrderId} with {Reason}")]
    public static partial void PaymentAuthFailed(ILogger logger, string orderId, string reason);
}
```

Turn on scopes for the exporter (the part that sends data), so they become custom fields (`IncludeScopes` in the OpenTelemetry logging options, depending on the version).

### Step 4: propagate context through Service Bus

Ordering publishes `order-placed`. When tracing is on, the Azure SDK for Service Bus adds the current trace context to the message. It goes in the **application properties** (extra fields on the message). The property is `Diagnostic-Id`, and newer versions also add W3C-style properties.

On the reading side, the SDK's processor starts a consumer span that **links** to the producer span. The Azure Monitor distro collects Azure SDK activity for you. If you set up OpenTelemetry yourself, add the Azure SDK sources (`AddSource("Azure.*")`).

Also check if your SDK version still needs the experimental switch for its activity sources.

Here is how the trace passes through the queue, and how it breaks:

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

If you read messages in your own loop (or with an older library), restore the context yourself:

```csharp
// Consumer (Notifications) - manual restore when not using the SDK processor
var parent = message.ApplicationProperties.TryGetValue("Diagnostic-Id", out var id)
    ? id?.ToString() : null;

ActivityContext.TryParse(parent, traceState: null, out var parentContext);

using var activity = NotificationsTelemetry.Source.StartActivity(
    "process order-placed",
    ActivityKind.Consumer,
    parentContext);            // continues Geeta's trace
activity?.SetTag("messaging.message_id", message.MessageId);
activity?.SetTag("swiftbite.order_id", message.ApplicationProperties["OrderId"]);
```

**Background workers** take work from a table (like the outbox in [Chapter 5](#services-resilience)). Save the `traceparent` text *with the work item* when you create it. Restore it in the same way when the worker handles it.

For **start-and-forget** tasks, the honest fix is: do not use them. Put the work on a queue, where the context travels with the message.

"The trace ends at the queue," Amit says. "We've lost it."

"Or we haven't looked at the links yet," Ritu says.

> **Boundary check:** a consumer span is **linked** to the producer. It is not always its child, because a message may be handled minutes later, or many times. Tools show linked spans differently from children. When a trace "stops" at the queue, check the links before you decide that propagation is broken.

### Step 5: correlation at the gateway

The trace should start at the **first part that you control**, not deep inside Ordering. For example, if Ordering starts it, you can't see the time that the request spent in APIM.

- **Azure Front Door** adds an `X-Azure-Ref` header to every request. It is not a W3C trace ID, but log it. Microsoft support uses it to find a request inside Front Door, and it helps you match edge logs with your traces.
- **API Management** can send logs to Application Insights and use the **W3C** format. So it either continues an incoming `traceparent` or starts a new one. Many teams also return a friendly ID to the client:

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

SwiftBite's mobile app now shows a short code on error screens ("Reference: 4bf92f35"), taken from the response. Support types it into a search box, which runs a KQL query on the trace ID. **Geeta's next problem will take seconds to investigate, not hours.**

**Edge cases and exceptions:**

- **Unknown callers can choose your trace ID.** A `traceparent` from the internet is only text. If you continue it, a caller can join your traces or force sampling. Many teams start a new trace at the edge for unknown callers, and keep the incoming value only as an attribute. Trusted partners can be allowed to continue theirs.
- **Two requests with the same short code.** "4bf92f35" is the first 8 hex characters of the trace ID. There are about 4 billion values, so matches are rare. But support should always search inside a time window.

### Step 6: Application Insights features you'll actually use

| Feature | What it shows | When SwiftBite uses it |
|---|---|---|
| **Application Map** | Services as boxes, calls as lines, with error rates and delay on each line | First look in any problem: "which line is red?" |
| **End-to-end transaction details** | The whole trace as a timeline chart: every request, dependency, log and error | Detailed study of one failing checkout |
| **Failures** | Failed requests and dependencies grouped by operation, result code and error type | "What changed in the last hour?" |
| **Performance** | Durations and percentiles for each operation, with details of slow samples | p95 getting worse after a release |
| **Live Metrics** | Request rate, failures and CPU of each instance, almost live | Watching a release or a problem while it happens |
| **Availability tests** | Test requests from several regions to your endpoints | "Can people reach checkout from outside?" before users complain |
| **Smart detection / anomaly alerts** | Automatic alerts on unusual failure rates or slowness | Early warning for patterns that nobody set a rule for |
| **Transaction search** | Find any telemetry by a field, such as `swiftbite.order_id = ORD-7781` | Support's "find this order" button |

### Step 7: KQL queries for the war room

Application Insights data is stored in a Log Analytics workspace. The queries below use the classic Application Insights table names (`requests`, `dependencies`, `traces`, `exceptions`, with `operation_Id` and `cloud_RoleName`). In the workspace view, the same data appears as `AppRequests`, `AppDependencies`, `AppTraces` and `AppExceptions`, with columns such as `OperationId` and `AppRoleName`.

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

> **Try this yourself:** Run query 6 on any distributed app that you have. It is the most useful query during a microservices problem. It skips the noisy errors that come later and shows where the failure *started*.

**Edge cases and exceptions:**

- **Sampled counts.** With sampling on, each stored row stands for `itemCount` original items. Use `sum(itemCount)` in place of `count()` when you need real totals. Ratios such as error rate do not change if sampling is even.
- **Data arrives late.** Telemetry usually needs a few minutes before you can query it. During a problem, a query over "the last 2 minutes" can look empty, which wrongly feels good.
- **Clock differences (skew).** Each time comes from the service's own clock. So the "first failure by time" in query 6 can be wrong by a few milliseconds between machines. The parent-child tree gives a more reliable order.

### Step 8: metrics and alerts that wake the right person

Logs and traces help you find the cause. **Metrics and alerts** tell you that there is a problem to find.

**In plain English:** alert on what customers feel, and as fast as the damage is growing.

**The everyday example:** a smoke alarm, not a thermometer. A kitchen at 28 °C is not an emergency. Smoke is. "CPU at 85%" is a thermometer. "Checkouts are failing" is smoke.

There are three ways to look, and each has a job:

| Method | For | Signals | SwiftBite example |
|---|---|---|---|
| **RED** | Services that answer requests | **R**ate, **E**rrors, **D**uration | Ordering: checkouts per minute, failed checkouts, p95 checkout time |
| **USE** | Resources (CPU, DB, queues) | **U**tilisation (how busy), **S**aturation (work waiting), **E**rrors | Azure SQL: DTU/vCore %, waits, deadlocks; Service Bus: active and dead-lettered messages |
| **Golden signals** (Google SRE) | Any system that users touch | Latency, traffic, errors, saturation | The top row of every SwiftBite dashboard |

**Alert on symptoms (what users feel), not causes.** "Checkout success rate below 99% for 5 minutes" is worth an alert call. "CPU at 85% on one instance" usually is not, because autoscale handles it.

Even better, alert on the **SLO burn rate** (how fast you use the error budget). The full SLO story is in [Chapter 11](#services-scale):

- SLO: 99.5% of checkouts succeed over 30 days → the error budget is 0.5%.
- **Fast burn**: errors use the budget 14× faster than the safe speed for 5 minutes → **alert call now**.
- **Slow burn**: 2× faster for 6 hours → **a ticket for tomorrow**.

**A worked example: what a burn rate means in days.** The budget is 0.5% of a month's checkouts. At a burn rate of 1×, it is used up in exactly 30 days. At 14×, it is gone in about 2 days (30 ÷ 14), so someone must act tonight.

At 2×, it lasts 15 days, so a ticket is fine.

> **Boundary check:** one short time window reacts too easily. Five bad minutes can wake someone for a small problem that is already over. The normal pattern uses a long window together with a short one, and alerts only when both burn fast. See [The multi-window, multi-burn-rate table](#sre-cheatsheet/h-the-multi-window-multi-burn-rate-table-99-9-slo-30-days).

> **Mini-challenge:** at 03:00 on a Tuesday, SwiftBite gets 40 checkouts an hour and 2 fail. The fast-burn alert goes off. Is checkout broken?
>
> <details><summary>Answer</summary>
>
> Maybe not. 2 of 40 is a 5% error rate, a burn rate of 10×, but it is only two customers. With little traffic, rates jump a lot. Add a minimum number of requests to the alert rule. Or at night, alert on the number of failed checkouts. Then two unlucky orders do not wake anybody.
>
> </details>

On Azure:

- **Log search alerts** run a KQL query on a schedule (good for SLO maths).
- **Metric alerts** react quickly to platform or custom metrics.
- **Action groups** decide who is told. They can send email, SMS, push or a webhook (an HTTP call) to Teams or PagerDuty-style tools. They can also run an Azure Function that fixes the problem automatically.
- **Workbooks** give interactive dashboards inside Azure. **Azure Managed Grafana** is for teams that already use Grafana and want one dashboard over Azure Monitor and other sources.

### Step 9: health checks, liveness vs readiness

Health endpoints are telemetry too: they tell the *platform* what is happening.

| Probe | Question it answers | If it fails | What to check |
|---|---|---|---|
| **Liveness** | "Is this process stuck?" | Restart the instance | Only the process itself. **Never** other systems it depends on |
| **Readiness** | "Can this instance take traffic now?" | Stop sending it traffic (load balancer) | Important dependencies (database reachable, cache loaded) |
| **Startup** | "Has it finished starting?" | Wait longer before other checks | Slow start-up work |

Seen as states, a short database problem should only move an instance to "not ready", never to "restarting":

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

Container Apps and AKS support liveness, readiness and startup probes directly. App Service has a **Health check** feature that removes unhealthy instances.

> **Boundary check:** if readiness checks a **shared** dependency, a short problem in it can still remove every instance at once. Check only what this instance needs to serve. Keep the timeout short, and let the platform's limits on removing instances do the rest.

> **Production war story:** A team put the database check in the **liveness** probe. One night Azure SQL had a short failover (switch to a standby copy). Every instance failed liveness. The platform restarted **all** of them at once. They started cold, sent too much load to the recovered database, and failed again. A 20-second problem became a 12-minute outage. Liveness checks only the process. Always.

### Step 10: Aspire dashboard for local development

You should not need Azure to see a trace. **Aspire** (earlier called ".NET Aspire") gives you an app host that starts all your services on your laptop. It sets up OpenTelemetry through a shared "service defaults" project.

It opens a **dashboard** that shows logs, traces and metrics across services. A developer can run checkout on a laptop and see the same span tree as in Application Insights. Names and packages change between Aspire releases, so check the current docs.

The idea stays the same: **observability starts on the first day, in development, not after the first outage.**

### Step 11: keeping the telemetry bill boring

"Why do we pay so much to watch ourselves?" Meera asks.

"Because we also keep every health check," Ritu says. "Every few seconds, from every instance. Nobody will ever read them."

Observability can slowly become one of the biggest costs on your Azure bill. Ritu's rules:

| Lever | What it does | Trade-off |
|---|---|---|
| **Sampling** (fixed rate or rate-limited) | Keeps only a part of the traces | Rare events may be missed; keep errors where you can |
| **Log levels for each environment** | `Information` in production, `Debug` only when switched on | Less detail by default |
| **Drop noisy telemetry** | Filter out health check requests and very frequent dependencies | Be careful not to hide real problems |
| **Retention per table** | Keep request and trace data 30 days, audit logs longer | Old problems are harder to study |
| **Table plans** | Log Analytics has cheaper plans (such as Basic and Auxiliary) for large, rarely queried logs, with limits on queries | Slower or limited queries; check current plan names and features |
| **Daily cap** | A fixed maximum for data taken in each day | When you reach it, you cannot see anything; use it as a safety net, not a strategy |
| **Archive / export** | Long-term storage in cheaper tiers or storage accounts | Getting data back takes time |

> **Watch out!** Do not "save money" by turning off telemetry in the one quiet service. You will be debugging that quiet service at 2 a.m. one day. Its missing spans will also break every trace that passes through it.

**Edge cases and exceptions:**

- **The daily cap is reached at the busiest time.** The cap starts again each day. The day's limit runs out at the busiest time, which is when you need the data. Set an alert well below the cap, as described in [Wednesday 03:06: the page with no data](#sre-otel/h-wednesday-03-06-the-page-with-no-data).
- **Health checks as telemetry.** Checks every few seconds from every instance can be more than the real requests on a quiet service. Filter them out at the source.

### Step 12: the debugging walkthrough, solving Geeta's checkout

Three weeks later, at **2 million users**, it happens again: many checkouts fail on a Saturday. This time Ritu's setup is working. Here is the whole investigation, minute by minute.

**20:52: the alert.** The SLO fast-burn alert goes off. Checkout success rate is 93.0%. That means 7% of checkouts fail, against a 0.5% error budget: a 14× burn. The on-call engineer (Amit) gets a phone notification with a link to a workbook.

**20:53: Application Map.** One line turns red: **Payments → Customer Accounts**. It has about 6% failures, and p95 has jumped from 80 ms to 2.9 s. Every other line is mostly green. Promotions → Catalog shows some failures, but they are cache misses that recover.

**20:54: the Failures screen.** Amit filters on Payments' dependencies. The failures are **timeouts** after 3 seconds when calling `GET /accounts/{id}/payment-profile`.

**20:55: one failing trace.** Amit opens one failed checkout in the end-to-end view. The timeline chart shows:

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

The Promotions and Catalog errors that confused everyone last time are **not on the failure path**. They are noise.

**20:57: why is Accounts slow only for payment profiles?** Amit runs query 5 only on Customer Accounts' own dependencies:

```kusto
dependencies
| where timestamp > ago(30m) and cloud_RoleName == "customer-accounts"
| summarize p95 = percentile(duration, 95), failures = countif(success == false) by target, name
| order by p95 desc
```

Result: a SQL query on the `PaymentProfiles` table went from 15 ms to 2.8 s.

**20:59: what changed?** Query 7 with `application_Version` shows that Customer Accounts version **3.8.0** was released at 20:41. The release notes say "added `LastUsedAt` update on read". Now every **read** of a payment profile also does a **write**. This takes row locks on a very busy table at the busiest time.

**21:01: reduce the damage.** Amit rolls Customer Accounts back to 3.7.2 (the zero-downtime ways to go back are in [Chapter 9](#services-deployments)). By 21:04 the Payments → Accounts line is green and checkout success is above 99.7% again.

**Total time from alert to fix: 12 minutes.** Last time it took 44 minutes, the wrong team rolled back the wrong service, and nobody proved the root cause.

The twelve minutes, counted from the alert at 20:52:

```mermaid
timeline
  title Alert to mitigation in 12 minutes
  Minute 0 : SLO fast-burn alert, checkout success at 93.0 percent
  Minutes 1 to 3 : Application Map shows Payments to Accounts in red : Failures blade shows 3-second timeouts : One trace shows the first failing span
  Minutes 5 to 7 : A PaymentProfiles query is at 2.8 seconds : Accounts 3.8.0 added a write on every read
  Minutes 9 to 12 : Roll Accounts back to 3.7.2 : Edge green, checkout success above 99.7 percent
```

**Monday: the next tasks.**

1. Accounts moves the `LastUsedAt` update into a background event (pattern in [Chapter 6](#services-messaging)).
2. Payments adds a proper timeout and circuit breaker around Accounts ([Chapter 5](#services-resilience)).
3. The release pipeline adds an automatic check: compare p95 and error rate for 10 minutes after each release, and roll back if they are worse ([Chapter 9](#services-deployments)).

> **Aha!** See what did *not* happen: nobody argued about whose fault it was. The trace showed the first failing span, the version history showed the change, and the fix was clear. **Good observability replaces blame with facts.**

### When the caller sees more time than the callee

A caller's timing and a callee's timing measure different things. Ordering might report that a call to Catalog takes 300 ms. Catalog reports 20 ms. Both can be right.

Catalog's clock usually starts when its code gets the request, and stops when its code finishes. Ordering's clock covers everything around that. The time can hide in several places:

- waiting in Ordering for a free connection
- name lookup and setting up a new secure connection
- retries inside one outer call
- queueing in Catalog before its code runs
- reading a large response, or waiting for a free thread to continue

Don't blame the network first. Compare both sides for the same requests, using one trace ID. Don't subtract one p99 from another, because the slowest requests on each side may differ.

Then measure the waiting. In recent .NET versions, `HttpClient` reports how long requests wait for a connection, with `http.client.request.time_in_queue`. Server metrics can show queued requests, and runtime metrics show a backlog of thread-pool work.

Fix the part that the numbers name. After the change, the gap between the two spans should shrink under the same load.

### Give every service the same dashboard

In a large system, people often read a dashboard for a service they've never seen. If each team draws its own style, they lose time while the fault runs.

**The everyday analogy:** road signs look the same in every town, so you can read them in a strange place.

Set a small standard set for every service, in the same order:

- requests per second;
- error rate;
- response time at p50, p95 and p99 (the time that 50, 95 or 99 in 100 requests beat);
- how full it is: CPU, memory, queue length or connections;
- the last deployment, marked on the charts.

Use the same names and units, and build the dashboard from a template. Teams may add their own charts below.

Also learn to split a number. An average, or one total line, can hide a few bad machines. If 2 of 20 copies fail every call, the total shows about 10 per cent errors (for illustration). Group by instance, then add where each one runs: node, zone and version. In KQL the shape is like this.

```kusto
requests
| where timestamp > ago(1h)
| summarize total = count(), failed = countif(tostring(success) =~ "false") by cloud_RoleInstance
| order by failed desc
```

If the failures sit on a few instances, ask what those share. An old node image or a missed upgrade is a common answer.

**The mistake:** you blame the code because the total looks bad everywhere.

### When CPU climbs and nothing returns errors

CPU use can jump after a change while every request still succeeds. The answers are right, but the work behind them has grown.

**The everyday analogy:** a clerk who retypes the same letter for each of 500 people still sends correct letters. The day just gets much longer.

Look for repeated work that nobody sees:

- a check or a rule object built again for each request, instead of once;
- the same object turned into JSON again for each receiver;
- a list walked inside another list;
- a setting or pattern parsed on every call.

Don't guess. Take a **CPU profile** (a record of which methods use the time) before and after the change, and compare them. In .NET, `dotnet-trace` can collect one.

The fix is often to do the work once and reuse the result. **Serialising** means turning an object into bytes. Say one price update goes to 1,000 screens. Make the bytes once, then send the same bytes to all. Don't make them 1,000 times. This works only when every receiver should get the same content. A message with private fields needs its own copy.

Check with a load test that CPU for each request went back down. Keep that number on a chart, so the next jump shows on the day it happens.

**The mistake:** you add more instances and stop there. The waste grows with your traffic.

### How to read a long stack trace

A **stack trace** is the list of method calls that were active when an error happened. It looks frightening, but you need only a few lines.

**The everyday analogy:** a parcel's tracking history. You don't read every depot. You look for the step where your part touched it.

Read in this order:

1. The **exception type and message** at the top.
2. Any **inner exception**, which is often the real cause.
3. The first line, from the top, that names **your own code**.
4. The lines below it, which show who called that method.

The sample shows the idea, with made-up names.

```text
System.NullReferenceException: Object reference not set...
   at SwiftBite.Orders.PriceBuilder.<>c.<Build>b__0_0(Line line)   <- start here
   at System.Linq.Enumerable.ToDictionary(...)
   at SwiftBite.Orders.PriceBuilder.Build(Order order)
   at SwiftBite.Orders.OrdersController.Post(...)
```

A **null reference** means code used something that was empty. The line that fails isn't always the line that's wrong. The empty value may come from an earlier step, such as a query that found no row. Follow the value backwards.

Then repeat the fault with the same input, best in a test. Fix it, and keep the test. In your logs, record the whole exception object, not only its message, with the request's trace ID.

**The mistake:** you add a null check at the failing line and move on. The error goes quiet, but the data is still missing.

### Pros, cons and trade-offs

"Head sampling is simple and cheap," Amit says. "Can't we take that everywhere?"

"For the menu, yes," Ritu says. "For checkout, I want to see every failure."

So one company can need two rows of this table at the same time:

| Choice | Pros | Cons | Choose it when |
|---|---|---|---|
| **OpenTelemetry + Azure Monitor Distro** | Code does not depend on one vendor; one-line setup; works well with Azure | Some advanced features arrive later than in vendor SDKs; versions change fast | Normal choice for new .NET services on Azure |
| **Classic Application Insights SDK** | Mature, many teams know it | Microsoft is moving to OpenTelemetry; mixing both is confusing | Only for old apps that you are not changing |
| **One shared App Insights resource per environment** | One Application Map, simple queries across services | Access control is less detailed; one noisy service affects shared limits | Most teams, up to dozens of services |
| **One resource per service or team** | Detailed control of access and cost | Queries across services need workspace queries | Very large companies with strict separation |
| **Head sampling** | Simple, cheap | May lose rare failures | A lot of similar traffic |
| **Tail sampling (with a collector)** | Keeps all errors and slow traces | Extra infrastructure (an OpenTelemetry Collector to run) | When rare failures matter and traffic is high |
| **Workbooks** | Part of Azure, no extra service | Less flexible than special dashboard tools | Teams that use only Azure |
| **Azure Managed Grafana** | Familiar Grafana screens, many data sources | One more resource to manage and pay for | Teams that already use Grafana as their standard |

## Production war stories

In all three stories, there was plenty of data. Something else was wrong with it each time.

> **Production war story: the trace that ended at a queue.** A bug in assigning deliveries only showed up in Notifications. Every trace stopped at Ordering's "publish order-placed" span. The cause: Notifications used its own message reading loop that ignored message properties, so every message started a new trace. The fix was three lines that restored the parent context. **Lesson:** test trace propagation on *every* way of sending, not only HTTP.

> **Production war story: the log line that cost 40,000 euros.** *(Illustrative.)* A developer added `LogInformation("Basket: {@Basket}", basket)` to study a price problem. It wrote the whole basket, with menu descriptions, on every request. The amount of log data grew ten times overnight. Worse, baskets had delivery notes like "door code 4471". **Lesson:** review log lines like code, set alerts on the amount of data per table, and never log whole objects.

> **Production war story: the dashboard that everyone trusted.** A team's dashboard showed "0 errors" for a week. The service was failing all the time. The code caught the error and logged it at `Information` level, and the request returned 200 with an error message inside. **Lesson:** failures must be *marked* as failures (status codes, span status), or every tool will say that everything is fine.

## Interview corner

Ritu asks Amit the last question of this list. "Twelve services log errors. Where do you start?"

"Not at the loudest one," Amit says. "We tried that once."

A good answer does the same: it names the rule, and one evening when it helped.

1. **What is the difference between a correlation ID and a trace ID?** A correlation ID is the general idea of one ID shared across services for one action. A W3C trace ID is the standard form of it. It travels in `traceparent`, and span IDs build the parent-child tree. More in the [junior and mid-level bank](#services-interview-junior).
2. **How does trace context pass through a message queue?** In message properties (for Service Bus, `Diagnostic-Id` / W3C-style properties). The reader creates a span that continues or links to the sender's context. Batches use span links.
3. **Why should liveness probes not check the database?** A short database problem would restart every instance at once, and a short outage would become a long one. Readiness checks dependencies. Liveness checks only the process.
4. **Head or tail sampling?** Head decides at the start (cheap, may miss rare errors). Tail decides after the trace ends (keeps errors and slow traces, needs a collector). See the [senior bank](#services-interview-senior).
5. **Twelve services are logging errors during a problem. Where do you start?** Find the *first* failing span in the failed traces, not the service with the most messages. Then compare with recent changes. The [principal bank](#services-interview-principal) has the full case.

## Check your understanding

1. What is the difference between a trace ID and `swiftbite.order_id`?

<details><summary>Answer</summary>

The trace ID connects one request tree, and each request gets a new one. The order ID is a business ID that people know. It can appear in several traces (retries, background steps). Put the order ID on spans, so one search finds all of them.

</details>

2. A service reads Service Bus with its own loop that ignores message properties. What happens to the traces?

<details><summary>Answer</summary>

Every message starts a new trace, so traces stop at the sender's publish span. Restore the context from the message properties, or use the SDK's processor.

</details>

3. You sample 10% of traces. Your own checkout counter shows 60,000 an hour. How many checkouts were there?

<details><summary>Answer</summary>

It depends on where the counter runs. If it counts sampled telemetry, there were about 600,000. Count real totals with unsampled metrics, or use `sum(itemCount)` in queries.

</details>

4. Why does the liveness probe check only the process?

<details><summary>Answer</summary>

Because a failed liveness probe restarts the instance. If it checked the database, a short database failover would restart every instance at once, and a small problem would become an outage.

</details>

5. A payment service has an interesting failure in 1 of 10,000 requests. Head or tail sampling?

<details><summary>Answer</summary>

Tail sampling, or at least "keep all errors". Head sampling decides before the failure happens, so it would drop most of these rare cases.

</details>

6. Twelve services log errors during a problem. Where do you look first?

<details><summary>Answer</summary>

At the first failing span in the failed traces (query 6), then at recent releases of that service. The service with the most messages is usually a victim, not the cause.

</details>

## Key takeaways

- **Without a shared ID, a large amount of logs is only noise.** The W3C trace ID is your correlation ID. Pass it on everywhere.
- **Propagation breaks at queues, background jobs, start-and-forget tasks and custom clients.** Test every way of sending.
- **Put business IDs on spans** (not personal data), so people can search by order number.
- **OpenTelemetry + the Azure Monitor Distro** is the normal choice for .NET on Azure. **Application Map** and the **end-to-end transaction view** are your first two clicks during a problem.
- **Find the first failing span**, not the service with the most messages.
- **Alert on symptoms and SLO burn rate**, not on every short CPU jump.
- **Liveness checks the process; readiness checks dependencies.**
- **Plan your telemetry cost**: sampling, retention, table plans and log reviews.

## Next steps

- [Chapter 5 · Idempotency, retries and sagas](#services-resilience)
- [Chapter 6 · Messaging and events](#services-messaging)
- [Chapter 3 · Who owns the data](#services-data)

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
