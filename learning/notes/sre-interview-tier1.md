---
title: Interview bank · Tier 1, signals, OpenTelemetry, SLOs and KQL basics
track: Observability and SRE
date: 2026-12-02
summary: Sixteen foundation observability and SRE questions, from monitoring vs observability, the three signals, structured logging and metric types to traces, spans, traceparent, the OpenTelemetry API, SDK and Collector, SLIs, SLOs and SLAs, percentiles, error budget maths, KQL basics, RED and USE, health checks, good alerts and incident severity, each with a worked PulsePay answer and 3 a.m. follow-ups.
---

## In short

This is part 1 of the Observability and SRE interview bank: **Q1–Q16, the foundations**. Every SRE or platform interview starts here, and plenty of candidates stumble here. The interviewer wants to know one thing: **when production breaks at 3 a.m., can you find out what is wrong from the outside, using signals you designed on purpose?**

Each question gives you:

- a short answer you can say in 20 seconds;
- a full answer anchored in PulsePay, with worked numbers and diagrams;
- what great candidates add;
- the red flags interviewers listen for;
- two or three follow-ups that test the awkward edge cases, with answers.

The questions cover:

- **signals:** monitoring vs observability, logs vs metrics vs traces, structured logging and metric types;
- **tracing and OpenTelemetry:** traces and spans, the `traceparent` header, and the API vs SDK vs Collector split;
- **SLO foundations:** SLI vs SLO vs SLA, percentiles vs averages, and error budget maths;
- **KQL basics:** `where`, `summarize` and `bin`, and `percentile`;
- **alerting and incidents:** the RED and USE methods, health checks vs SLIs, what makes a good alert, and incident severity.

> **Aha!** In Tier 1, the strongest answers always tie **a signal** to **a user**. "We track CPU" scores nothing. "CPU fell to 18% during the blackout while about half of card checkouts failed, so CPU told us nothing about the merchant's customer, and we now page on the checkout success ratio instead" scores well. Every signal either describes what a user felt, or it describes a machine. Say which.

## How to use this tier

### How answers are scored

| What they score | What it sounds like when you get it right |
|---|---|
| **User focus** | You start from what the customer or merchant felt, not from what the server felt. |
| **Signal fluency** | You pick the right signal (log, metric, trace) for the question, and say why the others are worse for it. |
| **Numeracy** | You do the error budget, percentile or rate maths out loud, with units. |
| **Failure thinking** | You say what your signal can't see before the interviewer asks. |
| **Platform fluency** | You know OpenTelemetry, Application Insights, Log Analytics and KQL, and hedge what changes often. |

### The answer framework

Use the same five beats for almost every question:

```mermaid
flowchart TB
  U["1 · User<br/>Who feels the failure, and how?"]
  S["2 · Signal<br/>Which log, metric or trace shows it?"]
  N["3 · Number<br/>What threshold, ratio or budget, with units?"]
  B["4 · Blind spot<br/>What does this signal miss?"]
  A["5 · Azure and OTel<br/>Where it lives and how you would query it"]
  U --> S --> N --> B --> A
```

### The three parts of the bank

| Part | Questions | Level |
|---|---|---|
| **Tier 1 (this page)** | Q1–Q16 | Signals, OpenTelemetry basics, SLOs, KQL basics and alerting basics |
| [Tier 2](#sre-interview-tier2) | Q17–Q38 | Sampling, burn rates, cardinality, cost and incident command |
| [Tier 3](#sre-interview-tier3) | Q39–Q56 | Multi-region observability, chaos and live outage forensics |

```mermaid
quadrantChart
  title Where PulsePay's Tier 1 gaps sat in week 1
  x-axis Rarely hurts --> Hurts every week
  y-axis Low impact --> High impact
  quadrant-1 Fix first
  quadrant-2 Design out
  quadrant-3 Note it
  quadrant-4 Hygiene
  No user facing SLI: [0.88, 0.95]
  Unstructured logs: [0.80, 0.72]
  Paging on CPU: [0.92, 0.60]
  Averages not percentiles: [0.70, 0.78]
  Broken trace context: [0.55, 0.85]
  No severity scale: [0.40, 0.70]
  Liveness probe hits SQL: [0.25, 0.80]
  Default histogram buckets: [0.35, 0.40]
```

Keep the [SRE and KQL cheat sheet](#sre-cheatsheet) open. For the story behind every answer, start with [the PulsePay story](#sre-story).

**PulsePay in one paragraph.** PulsePay is a UK and EU payment and checkout platform for online merchants: payment links, card checkout, payouts and fraud screening. About 40 microservices run on AKS and Azure Container Apps, talking through Service Bus and Event Hubs, with Azure SQL, Cosmos DB and Azure Managed Redis behind them. In week 1, a config change by Mandar Bhagwat on `payments-svc` shipped without a canary and caused a **45-minute blackout**: 15 engineers on a call, every dashboard green, nobody able to say which service had failed. On-call engineer Anjali Wagh was already drowning in **400 Slack alerts a night**. Sharad Gharpure, the CTO, called you in. You and Sayali Jog, the new SRE lead, are building the practice from that night onwards.

> **Try this yourself:** for each question, answer the follow-ups first, before reading the full answer. If you can handle the follow-ups, you own the topic. If you can't, the full answer tells you which idea you were missing.

---

## Signals and telemetry basics

### Q1. What is the difference between monitoring and observability?

**Short answer:** **Monitoring** watches for failures you predicted: you decide the questions in advance (is CPU high? is the error rate over 5%?) and build dashboards and alerts for them. **Observability** is a property of the system: how well you can answer **new** questions about its internal state from its outputs, without shipping new code. Monitoring handles known unknowns. Observability handles unknown unknowns. You need both, and observability is what makes monitoring cheap to extend.

**Full answer:**

The analogy: monitoring is the warning lights on a car dashboard. Each light answers one question somebody thought of at the factory. Observability is the mechanic's diagnostic port. When the car does something nobody predicted, the mechanic plugs in and asks whatever question the symptom suggests.

PulsePay's week 1 blackout is the textbook case. The dashboards showed CPU, memory and pod restarts for 40 services. All green. Checkouts failed for 45 minutes. The dashboards answered the questions somebody had predicted ("is a machine sick?") and had nothing to say about the question that mattered ("which hop in the checkout path is returning errors, for which merchants, since when?").

```mermaid
flowchart LR
  subgraph mon["Monitoring: questions decided in advance"]
    Q1["Is CPU over 80%?"]
    Q2["Is memory over 90%?"]
    Q3["Did a pod restart?"]
  end
  subgraph obs["Observability: ask anything after the fact"]
    E["Wide structured events<br/>and traces with context"]
    Q4["Which service returned<br/>the first error?"]
    Q5["Only card scheme B?<br/>Only enterprise merchants?"]
    Q6["What changed at 02:14?"]
  end
  E --> Q4
  E --> Q5
  E --> Q6
```

What makes a system observable in practice:

| Property | What it means at PulsePay |
|---|---|
| **Context on every event** | Each log line and span carries `service.name`, version, region, trace ID and the business keys (`pulsepay.merchant.tier`, `card.scheme`). |
| **Connected signals** | You can jump from a metric spike to an exemplar trace, and from a trace to the logs written inside it. |
| **High-dimensional detail** | You can slice by any attribute after the fact, not just by the labels someone put on a dashboard. |
| **Cheap new questions** | A new question is a KQL query, not a code change and a deploy. |

> 🔗 **Deep dive:** the Services track's [monitoring vs observability](#services-observability/h-monitoring-vs-observability) section gives the short version. [Chapter 1 · Monitoring vs observability](#sre-pillars) tells the full blackout story.

**What great candidates add:**
- Observability is not a product you buy. A vendor tool on top of unstructured logs and no trace context is still unobservable.
- Monitoring is still essential: SLO alerts are monitoring. Observability is what you use **after** the alert fires, to find out why.
- The cost of observability is data volume. You pay for context on every event, so you have to choose what to keep (sampling, table plans) on purpose. Tier 2 covers this.

**Red flags:**
- "Observability is logs, metrics and traces." (Those are the raw materials, not the property.)
- "We have 300 dashboards, so we're observable."
- Treating the two words as marketing synonyms.

**Interviewer follow-up:** *It's 3 a.m. Checkout errors are up, every dashboard is green, and you can't change code tonight. What do you reach for first?*

**Answer:** The data you already have that carries context: Application Insights request and dependency telemetry in `law-pulsepay-prod`. I'd query `AppRequests` for `checkout-api` failures in the last 30 minutes, grouped by `ResultCode` and by the dependency that failed (join to `AppDependencies` on `OperationId`). That usually names the failing hop in two queries. If even that's missing, the fallback is the edge: Front Door logs by status and backend. What I wouldn't do is stare harder at CPU graphs. Green infrastructure dashboards during a user-facing outage are a signal in themselves: the failure is logical (config, a dependency, a certificate, a quota), not a resource problem.

**Interviewer follow-up:** *Sharad asks: "So should we stop monitoring CPU?"*

**Answer:** No, but stop **paging** on it. CPU, memory and saturation are causes, not symptoms. They belong on a diagnostic dashboard you open after a symptom alert fires, and in capacity planning tickets. They should page only when they predict imminent user impact with no other warning, for example a disk that will fill in two hours.

---

### Q2. Compare logs, metrics and traces. When would you use each?

**Short answer:** **Metrics** are numbers aggregated over time (request rate, error count, latency histograms): cheap, fast, great for alerting and trends, but they lose individual events. **Logs** are timestamped records of discrete events: rich detail, expensive at volume, and only useful if they are structured. **Traces** follow one request across services as a tree of spans: they show *where* time and errors went in a distributed call. You alert on metrics, you locate with traces, and you explain with logs. **Profiles** are an emerging fourth signal (OpenTelemetry Profiles entered public Alpha in March 2026), which shows *which code* burned the CPU.

**Full answer:**

The analogy is a hospital. Metrics are the heart-rate monitor: one number, always on, alarms when it crosses a line. Traces are the patient's journey through the hospital: triage, X-ray, surgery, each with a timestamp. Logs are the doctor's notes at each step. You'd never run a ward on notes alone, and you'd never diagnose from the heart-rate monitor alone.

| | Metrics | Logs | Traces |
|---|---|---|---|
| **Shape** | Numeric time series with labels | Timestamped events with fields | Tree of spans sharing one trace ID |
| **Cost driver** | Number of unique label combinations (cardinality) | Bytes ingested and retained | Number of spans kept (sampling) |
| **Best for** | Alerting, SLOs, trends, capacity | Explaining one event in detail | Locating the slow or failing hop |
| **Weak at** | Individual requests | Aggregates at scale, cost | Long-term trends, cheap counting |
| **PulsePay example** | `http.server.request.duration` histogram for `checkout-api` | "Payout P-881 rejected: IBAN checksum failed" | Checkout to `payments-svc` to `fraud-svc` to Azure SQL, with timings |
| **Azure home** | Managed Prometheus in `amw-pulsepay`, or Azure Monitor metrics | `AppTraces` and custom tables in `law-pulsepay-prod` | `AppRequests` and `AppDependencies` in `appi-pulsepay` |

The workflow that ties them together:

```mermaid
flowchart LR
  A["Metric alert fires<br/>checkout success ratio drops"] --> B["Exemplar or KQL<br/>finds a failing trace"]
  B --> C["Trace shows<br/>fraud-svc call timing out"]
  C --> D["Logs inside that span<br/>show connection pool exhausted"]
  D --> E["Fix and verify<br/>on the same metric"]
```

**Profiles, honestly:** OpenTelemetry Profiles is a public Alpha (March 2026), with the OTLP profiles format, Collector support from v0.148.0 and an eBPF profiler as a receiver. It's exciting because it links "this span was slow" to "this function burned the CPU". It's not ready for critical production, so at PulsePay you'd trial it on a staging cluster, not build your on-call around it.

**What great candidates add:**
- The signals overlap. A span is a structured event with a duration; a metric can be derived from spans or logs. The difference is mostly **cost and query shape**, not information.
- OpenTelemetry signal maturity differs: tracing is stable; the metrics API is stable but SDK status is mixed across languages; logs are stable through the Bridge API (OpenTelemetry bridges your existing logging library rather than replacing it); profiles are in development.
- Correlation is the real win: a log line written inside an active span carries its trace ID automatically when you use the OpenTelemetry logging bridge, so `AppTraces.OperationId` joins to `AppRequests.OperationId`.

**Red flags:**
- "We just log everything and search it." (Cost and query speed will hurt within months.)
- "Traces replace logs." (Traces show where; logs often still show why.)
- Alerting on log text matches when a metric would do.

**Interviewer follow-up:** *At 3 a.m. the trace for a failed checkout simply stops at `checkout-api`. There's no child span for `payments-svc`. What are the likely causes?*

**Answer:** In order of likelihood: the outgoing call didn't propagate context (a hand-rolled HTTP client, or a library that isn't instrumented); `payments-svc` received it but its spans were sampled out by a different sampler (no parent-based sampling); `payments-svc` exported nothing because it crashed or was killed before flushing its batch; or the call never left `checkout-api` at all (failed in a client-side circuit breaker or DNS). The quickest discriminator is `AppDependencies` for that `OperationId`: if there's a client span with a failure and no server span, the request died on the way or wasn't propagated; if there's no client span either, instrumentation is missing on the caller.

**Interviewer follow-up:** *Aparna asks why you can't just derive everything from logs and drop metrics, to save a product.*

**Answer:** You can derive metrics from logs, but you pay for every byte of every event to get a number you could have counted in-process for almost nothing. A counter for "checkouts by result" costs a handful of time series. The same number from logs costs millions of rows a day. Metrics also survive sampling: if you sample traces at 10%, counts derived from them need re-weighting, while an in-process counter is exact.

---

### Q3. What is structured logging, and why does it matter?

**Short answer:** Structured logging writes each event as **named fields** (JSON or a typed record), not as a free-text sentence. `{"event":"payout.rejected","payoutId":"P-881","reason":"iban_checksum","merchantTier":"gold"}` can be filtered, grouped and joined; `"Payout P-881 rejected for merchant 4411 because IBAN bad"` can only be grepped. In .NET you get it with **message templates** (`"Payout {PayoutId} rejected: {Reason}"`), never string interpolation. Every line should carry the trace and span IDs, the service name and version, and **no secrets or card data**.

**Full answer:**

The analogy: free-text logs are a diary. Structured logs are a spreadsheet. You can read a diary, but you can't sort it by column.

In week 1, PulsePay's logs looked like this:

```text
2026-01-14 02:14:07 ERROR Payment failed for order 99321 merchant 4411, err=timeout calling fraud
```

To count failures by merchant tier, someone wrote a regex, ran it over 40 GB, and got the wrong answer because three services phrased the message differently. After the fix, the same event from `payments-svc` looks like this:

```csharp
// Message template: the placeholders become fields, not just text
logger.LogWarning(
    "Payment {PaymentId} failed calling {Dependency} after {ElapsedMs} ms",
    payment.Id, "fraud-svc", elapsed.TotalMilliseconds);

// Wrong: interpolation bakes the values into one unique string per call
logger.LogWarning($"Payment {payment.Id} failed calling fraud-svc after {elapsed.TotalMilliseconds} ms");
```

With the OpenTelemetry logging bridge, that lands in `AppTraces` with the template values in `Properties` and the active trace in `OperationId`:

```kusto
AppTraces
| where TimeGenerated > ago(1h)
| where AppRoleName == "payments-svc" and SeverityLevel >= 2
| extend Dependency = tostring(Properties.Dependency), ElapsedMs = todouble(Properties.ElapsedMs)
| summarize Failures = count(), p95 = percentile(ElapsedMs, 95) by Dependency
```

The rules PulsePay adopted:

| Rule | Why |
|---|---|
| One event name per thing that happened (`payout.rejected`) | Lets you count events without regex |
| Message templates, never interpolation | Keeps fields queryable and the message text low-cardinality |
| Trace ID and span ID on every line, automatically | Joins logs to traces |
| `service.name`, `service.version`, deployment environment as resource attributes | Lets you split by deploy |
| **Never** log a card number (PAN), CVV, full IBAN, tokens or secrets | PCI DSS scope and breach risk |
| `Information` and above in production by default; `Debug` only behind a time-boxed switch | Cost: Debug switched on "for a day" in month 3 and never off helped push the month-4 bill to 3.1 times month 1 |

> 🔗 **Deep dive:** the Services track covers [structured logging with scopes](#services-observability/h-structured-logging-logs-that-machines-can-query) in ASP.NET Core. [Chapter 1](#sre-pillars) covers PulsePay's logging standard, and [Chapter 6](#sre-azure-monitor) covers what those logs cost.

**What great candidates add:**
- Interpolated messages are a hidden **cardinality** problem: every message text is unique, so any tool that groups by message breaks, and pattern-based features can't cluster them.
- Use logging **scopes** (or OpenTelemetry resource and span attributes) for context that applies to many lines, such as `MerchantTier`, instead of repeating it on every call.
- Redaction belongs in two places: in code (never pass the PAN to the logger) and in the pipeline (a Collector processor or a DCR transformation that masks anything that looks like a card number), because one layer will eventually fail.

**Red flags:**
- "We log the full request body for debugging." (At a payment company, that's a PCI incident waiting to happen.)
- String interpolation in log calls.
- Different field names for the same thing across services (`merchantId`, `merchant_id`, `MerchId`).

**Interviewer follow-up:** *It's 3 a.m. and a developer asks you to switch `payments-svc` to Debug logging in production to chase a bug. What do you say?*

**Answer:** Yes, with a fence. Turn it on for one pod or one route (a dynamic log-level switch or a feature flag), with an automatic expiry of, say, 30 minutes, and confirm the Debug lines contain no card data before anyone exports them. Better still, ask whether the trace already answers the question: span attributes and events often carry exactly the detail people reach for Debug logs to get. And log the decision in the incident channel, because forgotten Debug switches are how month 4's bill tripled.

**Interviewer follow-up:** *You find a PAN in `AppTraces`. What now?*

**Answer:** Treat it as a security incident, not a logging bug, and follow the security incident process (see the [secure SDLC and incident response chapter](#sec-devsecops)). Practically: stop the leak at source (fix the code, add a pipeline mask), work out the time range and tables affected, and use the Log Analytics purge API for the affected records under the compliance team's direction; purge is slow and deliberately restricted, so it isn't a quick fix. Then check every export destination (storage, Event Hubs, a SIEM), because the PAN may have been copied out.

---

### Q4. What are the main metric types, and when do you use each?

**Short answer:** **Counter**: a value that only goes up (requests served, payouts failed); you look at its **rate**. **Gauge**: a value that goes up and down, sampled at a point in time (queue depth, pool connections in use). **Histogram**: counts of observations in buckets (request durations), which lets you estimate percentiles and count "requests under 800 ms" across many instances. OpenTelemetry adds the **UpDownCounter** (a sum that can go down, like active sessions); Prometheus has the older **summary**, which computes quantiles in the client and can't be aggregated across instances.

**Full answer:**

The analogy: a counter is a car's odometer (always up, you care about miles per hour). A gauge is the fuel gauge (up and down, you care about the current value). A histogram is a speed camera log sorted into bands: "how many cars went 20–30, 30–40, 40–50".

| Type | OpenTelemetry instrument | PulsePay example | How you query it |
|---|---|---|---|
| Counter | `Counter`, `ObservableCounter` | `payouts.completed` by `result` | `rate()` in PromQL, or difference between samples |
| UpDownCounter | `UpDownCounter` | `checkout.sessions.active` | Current value, summed across pods |
| Gauge | `ObservableGauge` (and a synchronous `Gauge` in newer SDKs) | Service Bus `payouts` active message count | Current, min and max values; never sum blindly |
| Histogram | `Histogram` | `http.server.request.duration` | Bucket counts, then a percentile estimate or a "fraction under the threshold" ratio |

```mermaid
flowchart LR
  R["Request finishes<br/>in 640 ms"] --> H["Histogram records it<br/>in bucket 500 to 750 ms"]
  H --> B1["Bucket counts summed<br/>across all pods"]
  B1 --> P["Percentile estimate<br/>p99 about 720 ms"]
  B1 --> S["SLI ratio<br/>count under 800 ms divided by total"]
```

**The bucket trap.** The SLO says p99 under **800 ms**. If your histogram buckets are the common SDK defaults, which jump from 750 to 1,000 ms, you can't count "requests under 800 ms" exactly; you can only interpolate. PulsePay set explicit bucket boundaries on the duration histogram that include 800 ms, so the latency SLI is an exact ratio of bucket counts, not an estimate. Exponential (base-2) histograms reduce the problem by giving fine buckets automatically, where your SDK and backend support them.

**Counter resets.** When a pod restarts, its counter goes back to zero. PromQL's `rate()` and `increase()` handle resets; a naive "latest minus earliest" doesn't, and you'll see negative throughput on the dashboard.

**What great candidates add:**
- **Temporality**: cumulative (Prometheus style, the total since start) vs delta (the change since the last export). Backends differ in which they want, and the OpenTelemetry exporter must match; getting it wrong gives you sawtooth or doubled graphs.
- Summaries can't be aggregated: the p99 of pod A and the p99 of pod B can't be combined into a service p99. Histograms can, because bucket counts add up.
- A gauge sampled every 60 seconds misses spikes in between. For saturation, you often want a counter of "time spent saturated" or a histogram of queue wait instead.

**Red flags:**
- "We use a gauge for request count."
- Averaging p99 values across pods.
- Recording latency as a gauge of "last request duration".

**Interviewer follow-up:** *At 3 a.m., the `payouts.completed` rate on the dashboard drops to a large negative number for one minute, then recovers. Is money disappearing?*

**Answer:** Almost certainly not. That's the signature of a counter reset being read by a query that doesn't handle resets: a `payout-worker` pod restarted, its counter went from 18,000 to 0, and "current minus previous" went sharply negative. Check the pod restart events at the same minute, fix the query to use `rate()` or `increase()`, and then ask the real question: why did the worker restart? (An OOM kill or a failed liveness probe is worth a ticket.)

**Interviewer follow-up:** *Ninad wants to add `MerchantId` as a label on the duration histogram "so we can see slow merchants". What do you say?*

**Answer:** No. PulsePay has about 48,000 active merchants, and a histogram already multiplies series by its bucket count, so `MerchantId` would multiply the series count by tens of thousands for every service, route and status code. That's exactly what blew up in week 1: about 3.8 million active series instead of 54,000. Put `pulsepay.merchant.id` on spans and logs, where high cardinality is cheap per event, and use a bounded label such as `merchant_tier` (four values) on the metric. Tier 2's [cardinality question](#sre-interview-tier2) has the full maths.

---

## Tracing and OpenTelemetry

### Q5. What is a trace, and what is a span?

**Short answer:** A **trace** is the full journey of one request through a distributed system, identified by a 16-byte **trace ID**. It's made of **spans**: each span is one unit of work (an HTTP handler, a SQL call, a message publish) with a span ID, a parent span ID, a name, a **kind** (server, client, producer, consumer, internal), start and end times, attributes, events, links and a status. Parent links make the spans a tree, so you can see which hop took the time and which one failed.

**Full answer:**

The analogy: a trace is a parcel's tracking history. Each span is one scan at one depot, with a time in and a time out. The tracking number is the trace ID.

A PulsePay card checkout as a trace:

```mermaid
flowchart TB
  A["SERVER span<br/>checkout-api POST /checkouts<br/>0 to 412 ms"]
  B["CLIENT span<br/>call payments-svc<br/>18 to 395 ms"]
  C["SERVER span<br/>payments-svc POST /authorise<br/>22 to 390 ms"]
  D["CLIENT span<br/>call fraud-svc<br/>30 to 160 ms"]
  E["CLIENT span<br/>Azure SQL insert payment<br/>165 to 190 ms"]
  F["CLIENT span<br/>card network authorise<br/>195 to 385 ms"]
  A --> B --> C
  C --> D
  C --> E
  C --> F
```

The anatomy of one span:

| Field | Example | Why it matters |
|---|---|---|
| Trace ID | `4bf92f3577b34da6a3ce929d0e0e4736` | Groups every span of this checkout |
| Span ID | `00f067aa0ba902b7` | Identifies this span |
| Parent span ID | ID of the `checkout-api` client span | Builds the tree |
| Name | `POST /authorise` | Low-cardinality name, never the full URL with IDs |
| Kind | `SERVER` | Tells the backend how to pair client and server spans |
| Attributes | `http.response.status_code=200`, `card.scheme=visa` | What you filter and group by |
| Events | `retry.attempt` at 120 ms | Timestamped notes inside the span |
| Status | `Error` with a description | Drives the failure view |
| Links | Other span contexts | For batches and fan-in (Tier 2) |

In Application Insights, server spans land in `AppRequests`, client and internal spans in `AppDependencies`, and they share `OperationId` (the trace ID) with `ParentId` pointing at the parent span.

**What great candidates add:**
- Span **names** must be low-cardinality: `GET /merchants/{id}`, not `GET /merchants/4411`. High-cardinality detail goes in attributes.
- The trace's critical path is what matters for latency: a slow span running in parallel with a slower one doesn't change the total.
- Span status follows rules: by OpenTelemetry semantic conventions, a 4xx on a **server** span is usually not an error (the client sent a bad request), while on a **client** span it usually is.

**Red flags:**
- "A trace is a log with an ID." (It has structure: parentage, timing and kind.)
- Putting IDs in span names.
- Not knowing the difference between client and server spans.

**Interviewer follow-up:** *At 3 a.m. you see a child span that starts 40 ms **before** its parent. Is the instrumentation broken?*

**Answer:** Probably not. It's clock skew between two nodes: each service timestamps its own spans with its own clock, and two AKS nodes can disagree by tens of milliseconds. Some backends adjust for it in the view; the raw data still looks odd. Check the node clocks' sync (NTP or chrony), and when reasoning about latency, trust **durations** within one span (measured on one clock) more than gaps between spans on different machines.

**Interviewer follow-up:** *The trace for a failed checkout shows every span green, yet the merchant got an error. How?*

**Answer:** Three common reasons. First, an exception was caught and turned into a "success" response with an error body, so the HTTP status was 200 and nobody set the span status. Second, the failure happened outside the traced path: at Front Door, in the browser, or in an async step such as the webhook from `notification-worker`. Third, the span that failed was never exported (a pod killed mid-request). Fix the first with a rule that domain failures set span status and an `error.type` attribute, and catch the second with an SLI measured at the edge.

**Interviewer follow-up:** *What is a span event, and when would you use one instead of a child span?*

**Answer:** An event is a timestamped note inside a span with no duration of its own: "retry attempt 2", "cache miss", "fraud score 0.82 returned". Use an event when the thing is instantaneous or too small to deserve its own timing. Use a child span when it has a meaningful duration you'd want to see on the waterfall, such as a SQL call or a call to another service. Exceptions are recorded as events (`exception`) on the span where they were thrown.

---
### Q6. What is the `traceparent` header, and what does each part mean?

**Short answer:** `traceparent` is the **W3C Trace Context** header that carries a trace from one service to the next. It has four dash-separated fields: **version** (`00`), the 32-hex-character **trace ID**, the 16-hex-character **parent ID** (the caller's span ID) and the 2-hex-character **trace flags**, where `01` means "sampled". Example: `00-4bf92f3577b34da6a3ce929d0e0e4736-00f067aa0ba902b7-01`. Its companion **`tracestate`** carries vendor-specific data, and the separate **`baggage`** header carries application key-value pairs.

**Full answer:**

The analogy: `traceparent` is a passport stamp. The passport number (trace ID) stays the same through every border; each stamp records which border post (parent span) you came from; and the "sampled" flag says whether this traveller is on the watch list that gets recorded.

```text
traceparent: 00-4bf92f3577b34da6a3ce929d0e0e4736-00f067aa0ba902b7-01
             |  |                                |                |
             |  trace ID: 16 bytes, 32 hex       parent ID:       flags: 01 = sampled
             version                             8 bytes, 16 hex
```

How it flows through a PulsePay checkout:

```mermaid
sequenceDiagram
  participant FD as Azure Front Door
  participant CO as checkout-api
  participant PS as payments-svc
  participant FR as fraud-svc
  FD->>CO: POST /checkouts with no traceparent from the browser
  CO->>CO: Start trace 4bf9..4736, root span a1
  CO->>PS: POST /authorise with traceparent 00-4bf9..4736-a1-01
  PS->>PS: Server span b2, parent a1
  PS->>FR: POST /score with traceparent 00-4bf9..4736-c3-01
  FR->>FR: Server span d4, parent c3
  FR-->>PS: 200 score 0.12
  PS-->>CO: 200 authorised
```

Note that the parent ID changes at every hop (it's the caller's **client** span ID), while the trace ID never does.

| Header | Carries | Rules of thumb |
|---|---|---|
| `traceparent` | Version, trace ID, parent span ID, flags | Always propagate; validate the format |
| `tracestate` | Vendor key-value pairs, up to a size limit | Pass through untouched; don't parse other vendors' entries |
| `baggage` | Application key-value pairs (`pulsepay.merchant.tier=enterprise`) | Never put personal data or secrets in it: it travels to every downstream, including third parties |

In .NET, `System.Diagnostics.Activity` uses W3C format by default in modern versions, and OpenTelemetry's default propagator is `tracecontext,baggage`. You rarely write the header yourself: instrumented HTTP clients and servers inject and extract it.

> 🔗 **Deep dive:** the Services track explains [W3C Trace Context as a passport stamp](#services-observability/h-w3c-trace-context-the-passport-stamp) and [what breaks propagation](#services-observability/h-what-breaks-propagation-the-usual-suspects). [Chapter 3](#sre-async-tracing) covers the hard case: queues.

**What great candidates add:**
- An all-zero trace ID or parent ID is **invalid**, and a receiver must ignore the header and start a new trace.
- The **sampled flag is a hint**, and accepting it blindly from the public internet is a risk: a caller who always sends `01` forces you to record every one of their requests. Configure the sampler for **remote** parents separately from local ones.
- Older Application Insights SDKs used `Request-Id` and the `ai_*` headers. Mixed fleets in week 3 had three SDKs and two formats, which is one reason traces broke.

**Red flags:**
- "The trace ID changes at each service."
- Putting `merchantId` or an email address in `baggage`.
- Writing custom header names (`X-Correlation-Id`) instead of using the standard, then wondering why tools don't join them.

**Interviewer follow-up:** *At 3 a.m., a large merchant integration starts sending every API call with the same `traceparent`, so one "trace" now has 2 million spans and the trace view times out. What happened, and what do you do?*

**Answer:** The merchant's client is reusing one header value, probably cached at start-up. Tonight: at `merchant-api`, stop trusting incoming trace context from that client (or from the internet generally) and start a **new trace per request**, recording the incoming context as a **span link** so it's not lost. OpenTelemetry instrumentation and Front Door or API Management policies can both do this at the edge. Tomorrow: make "new root at the public edge, link to the caller's context" the standard, and tell the merchant.

**Interviewer follow-up:** *A downstream team says their service "doesn't support traceparent". Does the trace have to break?*

**Answer:** It breaks inside their service, but you can stop it breaking around it. Your client span still records the call, with timing and status, so you see the hop as a black box. If they return a response header or an ID you can log, record it as a span attribute so you can correlate by hand. And if the service is internal, the fix is a few lines of instrumentation, so raise it as a reliability ticket, not a favour.

---

### Q7. Explain the OpenTelemetry API, the SDK and the Collector. Why are they separate?

**Short answer:** The **API** is the thin set of interfaces your code and libraries call (`Tracer`, `Meter`, the log bridge); without an SDK installed it does nothing, so libraries can depend on it safely. The **SDK** is the implementation your **application** installs: it creates the real spans and metrics and applies **samplers**, **processors**, **views** and **exporters**. The **Collector** is a separate process that receives telemetry (OTLP and many other formats), processes it (batching, filtering, redacting, tail sampling) and exports it to one or more backends. The split lets library authors instrument once, app owners choose the backend, and platform teams change routing without redeploying 40 services.

**Full answer:**

The analogy: the API is the electrical socket standard. Appliances (libraries) are built to it. The SDK is the wiring in your house, with its fuse box (sampling, batching). The Collector is the substation: it takes power from many houses, conditions it and sends it on the grid you choose.

```mermaid
flowchart LR
  subgraph app["Inside each PulsePay pod"]
    L["Libraries call the API<br/>ASP.NET Core, HttpClient, SqlClient"]
    C["Your code calls the API<br/>custom spans and metrics"]
    S["SDK<br/>sampler, processors, exporter"]
    L --> S
    C --> S
  end
  subgraph col["OTel Collector on AKS"]
    RX["Receivers<br/>OTLP"]
    PR["Processors<br/>memory limit, batch, redact"]
    EX["Exporters"]
    RX --> PR --> EX
  end
  S -->|"OTLP"| RX
  EX --> AI["Application Insights"]
  EX --> AMW["Azure Monitor workspace<br/>managed Prometheus"]
```

| Layer | Who owns it at PulsePay | Typical settings |
|---|---|---|
| API | Library authors and service code | Span names, attributes, metric instruments |
| SDK or distro | Each service team, from a shared template | Resource attributes, sampler, exporter endpoint |
| Collector | Ninad Sapre, platform team | Pipelines, redaction, tail sampling, routing |

**Where the Microsoft distros fit.** A distro is an SDK pre-configured for a backend. Microsoft now steers **new** .NET, Node.js and Python apps to the **Microsoft OpenTelemetry Distro** (packages `Microsoft.OpenTelemetry`, `@microsoft/opentelemetry` and `microsoft-opentelemetry`), which can export to Azure Monitor or any OTLP endpoint; check the current docs for its GA status. Services already on the **Azure Monitor OpenTelemetry Distro** need no action. Java stays on the Azure Monitor distro's agent (3.7.9 at the time of writing). The Application Insights .NET SDK 3.x is itself OpenTelemetry-based and keeps `TelemetryClient`; don't mix it with a distro in the same app. OpenCensus is retired.

A minimal Collector pipeline, shape only (check the current docs for exporter names and settings):

```yaml
receivers:
  otlp:
    protocols:
      grpc: {}
      http: {}
processors:
  memory_limiter:
    check_interval: 1s
    limit_percentage: 80
    spike_limit_percentage: 20
  batch: {}
exporters:
  otlphttp/azuremonitor:
    endpoint: https://example-otlp-ingestion-endpoint   # placeholder, shape only
service:
  pipelines:
    traces:
      receivers: [otlp]
      processors: [memory_limiter, batch]
      exporters: [otlphttp/azuremonitor]
```

Direct OTLP ingestion into Azure Monitor is GA, so the Collector can send OTLP straight in; the exact endpoint and authentication set-up are in the current docs.

> 🔗 **Deep dive:** [Chapter 2 · OpenTelemetry end to end](#sre-otel) builds PulsePay's Collector, and the LLMOps track compares [the Microsoft and Azure Monitor distros](#llmops-telemetry/h-the-microsoft-opentelemetry-distro-vs-the-azure-monitor-distro).

**What great candidates add:**
- `memory_limiter` goes **first** in the processor list, and `batch` near the end, so that the Collector sheds load before it runs out of memory.
- Agent vs gateway: a DaemonSet Collector per node (cheap hops, host metadata) feeding a gateway Deployment (central policy, tail sampling, credentials in one place).
- You don't *need* a Collector to start: an SDK can export straight to Azure Monitor. You add one when you need central redaction, multiple backends, tail sampling, or to keep backend credentials out of 40 services.

**Red flags:**
- "OpenTelemetry is a backend." (It's a specification and toolkit; the backend is Application Insights, Prometheus, or whatever you choose.)
- Library code that depends on the SDK instead of the API.
- A Collector with no memory limiter.

**Interviewer follow-up:** *It's 3 a.m. The gateway Collector is OOM-killing every few minutes. What happens to telemetry, and what do you do?*

**Answer:** While it restarts, SDK exporters retry with backoff and buffer in a bounded in-memory queue; once that's full, they **drop** data. So you're losing telemetry, but applications keep serving, which is the right failure mode. Tonight: scale the gateway out (more replicas behind the Service), confirm `memory_limiter` is configured and first in every pipeline, and check what changed: usually a spike in span volume (a retry storm) or a tail-sampling buffer sized for normal traffic. Don't "fix" it by turning sampling to 100% elsewhere. Afterwards, alert on the Collector's own refused and dropped span metrics, so you know when you're blind.

**Interviewer follow-up:** *A team asks to call the Application Insights `TelemetryClient` directly and also add the distro "to be safe". What do you say?*

**Answer:** Pick one. With the 3.x .NET SDK, `TelemetryClient` sits on top of OpenTelemetry already; adding a distro as well gives you two pipelines that can double-export or fight over configuration. If they're starting fresh, use the distro and the OpenTelemetry API for custom telemetry; if they have a lot of `TelemetryClient` code, upgrade to SDK 3.x and stay there.

**Interviewer follow-up:** *Why does the API do nothing without an SDK? Isn't that dangerous?*

**Answer:** It's deliberate. A library such as a Service Bus client can call the API unconditionally, and if the application never installs an SDK, those calls are near-free no-ops. That's what lets every library instrument itself without forcing a telemetry dependency on its users. The danger is the opposite case: an app that *thinks* it's instrumented but never registered the SDK, or registered it after the first spans were created. Check at start-up that the tracer provider is real, and alert on "service sends zero spans".

---

## SLO foundations

### Q8. What is the difference between an SLI, an SLO and an SLA?

**Short answer:** An **SLI** (service level indicator) is a measurement of user experience, usually a ratio: good events divided by valid events, such as "checkouts that succeeded in under 800 ms, divided by all valid checkout attempts". An **SLO** (objective) is the target for that SLI over a window: "99.9% over 30 days". An **SLA** (agreement) is a **contract** with a customer that promises a level and states a penalty, such as service credits. The SLO is an internal engineering target and should be **stricter** than any SLA, so you notice and act before you owe anyone money.

**Full answer:**

The analogy: the SLI is your car's speedometer reading. The SLO is the speed you aim to drive at. The SLA is the speed limit, where breaking it costs you a fine.

| | SLI | SLO | SLA |
|---|---|---|---|
| **What** | A measurement | A target | A contract |
| **Owner** | Engineering | Engineering with Product | Legal and Sales, informed by engineering |
| **PulsePay checkout** | Good checkouts / valid checkouts | 99.9% availability per 30 days, p99 under 800 ms | Whatever Sales signs, ideally looser than the SLO |
| **When it's missed** | It's just a number | The error budget policy kicks in | Service credits, angry merchants, possibly regulatory questions |

PulsePay's month 2 problem was the SLA. Sales had promised merchants **99.99%**. That's 4.32 minutes of downtime a month. The week 1 blackout alone was 45 minutes, ten times that. Meanwhile engineering had no SLO at all, so nobody could tell whether the promise was kept. You fixed it in this order:

```mermaid
flowchart LR
  A["Define the SLI<br/>good and valid checkouts<br/>measured at the edge"] --> B["Backfill 30 days<br/>actual: 99.82%"]
  B --> C["Set the SLO<br/>99.9% per 30 days<br/>p99 under 800 ms"]
  C --> D["Agree the error budget policy<br/>Product and Ops sign it"]
  D --> E["Renegotiate the SLA<br/>looser than the SLO<br/>with service credits"]
```

**Defining "valid" and "good".** For checkout:

- **Valid:** every checkout API call, except client errors that are the caller's fault (a 400 for a malformed request, a 401 for a bad key). A 429 from PulsePay's own rate limiter is a judgement call: if PulsePay throttled a legitimate merchant, count it as bad.
- **Good:** a 2xx response, or a correct decline (a card declined by the issuer is a *successful* checkout from PulsePay's point of view), returned in under 800 ms.

> 🔗 **Deep dive:** [Chapter 4 · SLIs, SLOs, SLAs and error budgets](#sre-slos) builds all of PulsePay's SLOs. The Messaging track shows [SLOs for a messaging system](#messaging-operations/h-slos-for-a-messaging-system).

**What great candidates add:**
- Measure the SLI as close to the user as you can: edge (Front Door) logs or client-side telemetry, not just server spans, because a server that's down writes no spans at all.
- An SLO should be a little better than what users need and roughly what you can already achieve. Setting it at 99.99% because it sounds good just means a permanently empty error budget.
- Your SLA can't sensibly beat the composite of your dependencies' SLAs. The Azure track shows [the composite SLA maths](#az-bcdr/h-composite-slas-the-maths-every-architect-must-do-by-hand).

**Red flags:**
- "Our SLO is 100%."
- "SLA and SLO are the same thing."
- An SLI based on CPU, uptime pings or "the pod is running".

**Interviewer follow-up:** *At 3 a.m., the card network is declining 30% of transactions because of an issuer outage. PulsePay is returning correct decline responses fast. Is your SLO burning?*

**Answer:** By the definition above, no: PulsePay is working correctly and the declines are the issuer's answer. But merchants are losing sales, and they'll call. So this is why you also watch a **business** signal (authorisation approval rate by card scheme and issuer) with its own alert, and run the incident process for impact you don't own. Customer comms still matter. An SLO is not the only reason to open an incident.

**Interviewer follow-up:** *Vidya asks: "If our SLO is 99.9%, why not promise merchants 99.9% in the SLA too?"*

**Answer:** Because then the first time you miss the SLO, you also owe credits, with no early-warning margin. Set the SLA looser (say 99.5% with credits) so the SLO is your tripwire and the error budget policy has time to work before money changes hands. Also, the SLA measurement method must be written down: whose clock, which endpoints, excluding what. Ambiguous SLAs become arguments.

---

### Q9. Why do SREs use percentiles instead of averages for latency?

**Short answer:** Averages hide the tail. Latency distributions are skewed: most requests are fast and a few are very slow, and the slow ones are the users who abandon checkout. PulsePay's **average was 120 ms while p99 was about 4 seconds**: 1.5 in 100 shoppers waited about 4 seconds, and the average looked healthy. Percentiles tell you what the slowest X% experienced. Use p50 for typical experience and p95 or p99 for the tail, and set SLOs on the tail.

**Full answer:**

The analogy: if a bus is on time 99 days out of 100 and four hours late on the 100th, its average lateness is under three minutes. Nobody who was on the 100th bus describes it as "about three minutes late".

The worked numbers from month 2, for a sample of 10,000 checkouts:

| Share of checkouts | Latency |
|---|---|
| 88.5% | 50 ms, fast cache hits |
| 10% | 150 ms |
| 1.5% | about 4,050 ms (a cache miss during a Redis failover, plus a lock wait) |

Average = (8,850 × 50 + 1,000 × 150 + 150 × 4,050) ÷ 10,000 = 1,200,000 ÷ 10,000 = **120 ms**. p50 = 50 ms. p99 = **about 4 s**. Share under 800 ms = 98.5%, below the 99% latency target. The average dashboard said "fine". One and a half shoppers in a hundred stared at a spinner.

```mermaid
pie showData
  title Where checkout time went in month 2, percent of total wait
  "88.5% of checkouts at 50 ms" : 37
  "10% of checkouts at 150 ms" : 12
  "1.5% of checkouts at about 4 s" : 51
```

That 1.5% of requests accounted for about half of all the time shoppers spent waiting (607,500 of 1,200,000 ms).

**Fan-out makes the tail everyone's problem.** A checkout page that calls 10 services in parallel waits for the slowest one. If each service has a 1% chance of a slow response, the chance that **at least one** is slow is 1 − 0.99¹⁰ ≈ **9.6%**. Your p99 becomes the page's p90.

**What great candidates add:**
- You **can't average percentiles**: the mean of five pods' p99s is not the service p99. Combine histograms (bucket counts) or digests, then compute the percentile.
- Percentiles need enough data. With 100 requests in a 5-minute bin, p99 is effectively the single slowest request; it'll be noisy. Use longer windows or a "fraction under threshold" SLI for low-traffic services.
- For SLOs, "99% of requests under 800 ms" (a ratio) is usually better than "p99 under 800 ms" (a percentile), because ratios add up across time windows and give you an error budget directly.

**Red flags:**
- "Average latency is our main KPI."
- Averaging p99s across pods or regions.
- Reporting p99.9 on a service that gets 50 requests an hour.

**Interviewer follow-up:** *It's 3 a.m. p99 jumps from 600 ms to 3 s, but p50 doesn't move and the request rate is normal. Where do you look?*

**Answer:** A tail-only shift with a stable median means a **subset** of requests is slow, not the whole service. Split the slow requests by every dimension you have: route, card scheme, region, pod, dependency, merchant tier. Common culprits: one pod on a bad node, one dependency with a timeout-and-retry pattern (the classic "exactly 3 seconds" bump), lock contention on one hot row, or garbage-collection pauses. In KQL, filter `AppRequests` to `DurationMs > 2000` and `summarize count() by` each dimension; the one that concentrates the slow requests is your lead. Tier 3 works this case in full.

**Interviewer follow-up:** *Why does the slowest bump sit at almost exactly 3,000 ms?*

**Answer:** Suspiciously round numbers in latency are almost always **timeouts**: a 3-second client timeout followed by a retry that succeeds. The request isn't slow, it's waiting for a timer. Find which client has a 3-second timeout (for example, the `fraud-svc` client in `checkout-api`) and look at what the dependency is doing when it doesn't answer. The fix might be a shorter timeout with a hedge, a circuit breaker, or fixing the dependency; the [Design Patterns resilience chapter](#dp-resilience) covers the options.

---

### Q10. Walk me through error budget maths for PulsePay's checkout SLO.

**Short answer:** The error budget is **1 − SLO**. For 99.9% over 30 days: 0.1% of the window, which is 30 × 24 × 60 × 0.001 = **43.2 minutes** of full outage, or 0.1% of requests if the SLO is request-based. With 30 million checkout requests in 30 days (an illustrative figure, about 1 million a day), that's **30,000 failed checkouts** allowed. Partial outages consume budget in proportion: 30 minutes at 10% errors costs about 3 minutes' worth. The week 1 blackout (45 minutes, with about half of checkout attempts failing) consumed **104%** of a month's budget on its own counted as bad minutes, and far more counted by requests: about 170,000 failed attempts against 30,000.

**Full answer:**

The analogy: the error budget is a monthly data allowance on a phone plan. You can spend it on whatever you like (risky deploys, experiments, migrations), but when it's gone, you stop streaming.

The standard table, per 30 days:

| SLO | Error budget | Minutes of full outage per 30 days | Failed requests allowed per 1,000,000 |
|---|---|---|---|
| 99% | 1% | 432 (7.2 hours) | 10,000 |
| 99.5% | 0.5% | 216 (3.6 hours) | 5,000 |
| **99.9% (checkout)** | 0.1% | **43.2** | 1,000 |
| 99.95% | 0.05% | 21.6 | 500 |
| 99.99% | 0.01% | 4.32 | 100 |

Each extra nine cuts the budget by ten. That's why the sales team's 99.99% promise was so dangerous: 4.32 minutes is shorter than most rollbacks.

**Time-based vs request-based.** Time-based ("the service was up for 99.9% of minutes") is easy to explain but treats 3 a.m. and Black Friday equally. Request-based ("99.9% of checkouts succeeded") weights by real traffic, so an outage during peak costs more budget than one at 3 a.m. PulsePay uses request-based SLOs and converts to minutes only for explanations.

**Worked partial outage.** In month 3, a `fraud-svc` timeout change failed about 2% of checkouts from Monday 09:20 to Thursday 11:40, 74 hours:

- Burn rate: 2% ÷ 0.1% = **20**.
- Budget used: 20 × 74 ÷ 720 ≈ **2.06**, about 206% of the month's budget. A 30-minute blip at 10% errors, by contrast, costs 30 × 0.10 = 3 minutes' worth, about 6.9% of 43.2 minutes.

**Payouts.** The payouts SLO is 99.5% of payouts completed within 15 minutes, a budget of 0.5%. With an illustrative 400,000 payouts per 30 days, up to **2,000** payouts can be late or failed before the SLO is breached.

```mermaid
flowchart LR
  A["Budget at month start<br/>43.2 minutes"] --> B["Week 1 blackout<br/>45 minutes used"]
  B --> C["Budget at minus 1.8 minutes<br/>SLO already breached"]
  C --> D["Error budget policy<br/>feature freeze on checkout path"]
  D --> E["Reliability work<br/>canary and config validation"]
```

> 🔗 **Deep dive:** [Chapter 4](#sre-slos) covers budgets and the policy, and [Chapter 5](#sre-burn-rate) turns them into alerts.

**What great candidates add:**
- Use a **rolling** 30-day window for decisions and alerts, and a calendar month only for reporting, because a calendar reset on the 1st lets teams "spend" the whole budget again in one day.
- Planned maintenance counts against the budget if users feel it. If it doesn't count, people schedule outages and call them maintenance.
- The budget is a **decision tool**: it turns "Product vs Ops" into "we have 18 minutes left this month; is this deploy worth the risk?". Tier 2 covers the [error budget policy](#sre-interview-tier2).

**Red flags:**
- Getting the minutes wrong by a factor of ten.
- "We've never used our error budget, so we're doing great." (You might be shipping too slowly or have an SLO nobody measures.)
- Treating budget exhaustion as a punishment rather than a trigger for reliability work.

**Interviewer follow-up:** *At 3 a.m., on day 29, you're at 95% of the budget used and a fix for a minor bug is ready. Deploy now or wait?*

**Answer:** Usually wait until morning, and the reason isn't the budget alone: it's that a deploy at 3 a.m. with a tired on-call and 5% of budget left has a poor risk-reward ratio for a minor bug. If the bug is causing errors that consume budget, the maths flips: the fix *saves* budget, so deploy it with a canary and a rollback ready. The budget tells you how much risk you can afford; the size of the problem tells you whether the risk buys anything.

**Interviewer follow-up:** *Chandrakant asks why the budget isn't zero. "Why allow any failures at all?"*

**Answer:** Because 100% is impossible and chasing it is expensive: every extra nine costs more redundancy, more process and slower delivery, while users can't tell 99.99% from 99.999% through their own flaky Wi-Fi. A budget is an honest statement that some failure is acceptable, so you can spend it deliberately on shipping. Without it, the only safe policy is never to change anything, which is the deploy freeze he wanted, and freezes make each eventual release bigger and riskier.

---

## KQL basics

### Q11. Write a KQL query that shows the error rate for `checkout-api` over the last day in 5-minute bins. Explain each operator.

**Short answer:** Filter with `where` (time first), aggregate with `summarize` grouped `by bin(TimeGenerated, 5m)`, then compute the ratio with `extend`:

```kusto
AppRequests
| where TimeGenerated > ago(1d)
| where AppRoleName == "checkout-api"
| summarize Total = count(), Failed = countif(Success == false) by bin(TimeGenerated, 5m)
| extend ErrorRatePct = round(100.0 * Failed / Total, 2)
| order by TimeGenerated asc
| render timechart
```

`where` filters rows, `summarize` collapses rows into groups with aggregates, and `bin()` rounds each timestamp down to the start of its 5-minute bucket so rows group by time.

**Full answer:**

The analogy: KQL is a factory conveyor belt. Data enters at the top (the table), and each `|` passes it to the next machine: one machine throws away rows, the next counts them, the next adds a column.

```mermaid
flowchart LR
  T["AppRequests<br/>millions of rows"] --> W1["where TimeGenerated<br/>last day only"]
  W1 --> W2["where AppRoleName<br/>checkout-api only"]
  W2 --> S["summarize by bin 5m<br/>288 rows"]
  S --> X["extend<br/>error rate column"]
  X --> R["render timechart"]
```

Operator by operator:

| Operator | What it does | Watch out for |
|---|---|---|
| `where TimeGenerated > ago(1d)` | Keeps rows from the last 24 hours | Put the time filter **first**: it lets the engine skip whole data shards |
| `where AppRoleName == "checkout-api"` | Keeps one service | `==` is case-sensitive; `=~` is case-insensitive |
| `summarize ... by bin(TimeGenerated, 5m)` | One output row per 5-minute bucket | Empty buckets produce **no row**, not a zero |
| `count()`, `countif()` | Total rows, rows matching a condition | Counts **records**; with sampling, use `sum(ItemCount)` |
| `extend` | Adds a computed column | `100.0 *` forces a real number; `100 *` with integers gives integer division |
| `render timechart` | Draws a chart in the portal | Ignored by alert rules and APIs |

**The integer division trap.** `Failed / Total` with two `long` values gives 0 for any rate under 100%. Multiply by `100.0` first, or convert with `todouble()`.

**The missing bin trap.** If `checkout-api` received **no** requests for 10 minutes (because it was down and Front Door returned errors), `summarize` produces no rows for those bins, and the chart draws a straight line across the gap. A total outage can look like a quiet period. Use `make-series` (Tier 2) to fill gaps with zeros, and measure availability at the edge too.

**Sampling.** Application Insights sampling stores some records with an `ItemCount` greater than 1, meaning "this row represents N requests". If sampling is on, use `sum(ItemCount)` and `sumif(ItemCount, Success == false)` instead of `count()` and `countif()`.

> 🔗 **Deep dive:** [Chapter 7 · KQL for production forensics](#sre-kql) goes from these basics to joins, `make-series` and anomaly detection. The [cheat sheet](#sre-cheatsheet) has 30+ snippets by task.

**What great candidates add:**
- Defining "failed" matters more than the syntax. `Success == false` follows the SDK's rule (usually 5xx and some 4xx). For an SLI you may want an explicit rule: `toint(ResultCode) >= 500 or toint(ResultCode) == 429`. Note that `ResultCode` is a **string**.
- `bin()` aligns to fixed boundaries from the epoch, so 5-minute bins start at :00, :05 and so on, regardless of when you ran the query. The first and last bins of the range are usually partial; ignore them or trim with `where TimeGenerated < bin(now(), 5m)`.
- Know the two table schemas: workspace-based tables (`AppRequests` with `DurationMs`, `AppRoleName`, `OperationId`) and the classic Application Insights schema (`requests` with `duration`, `cloud_RoleName`, `operation_Id`), which you'll still see in older queries and docs.

**Red flags:**
- No time filter, or the time filter at the end.
- Integer division producing a flat zero error rate.
- Not knowing that `summarize` drops empty groups.

**Interviewer follow-up:** *At 3 a.m., your query shows a 0% error rate for the last 15 minutes, but merchants are on the phone saying checkout is down. How can both be true?*

**Answer:** Several ways, and the query can't distinguish them on its own. First, **ingestion delay**: telemetry can arrive minutes late, so the last few bins are incomplete. Check `ingestion_time()` against `TimeGenerated`. Second, **no rows**: if `checkout-api` is down or unreachable, it writes nothing, so there are no failures to count; look at `Total`, which will have collapsed. Third, the failure is in front of the service (Front Door, DNS, a certificate) and never reaches it; query the Front Door access logs. The lesson: an error **rate** query needs a **volume** check beside it, and availability needs measuring at the edge.

**Interviewer follow-up:** *How would you change the query to show the top three failing result codes per 5 minutes?*

**Answer:** Summarise by bin **and** result code, then keep the top three per bin:

```kusto
AppRequests
| where TimeGenerated > ago(1d) and AppRoleName == "checkout-api" and Success == false
| summarize Failed = sum(ItemCount) by bin(TimeGenerated, 5m), ResultCode
| partition hint.strategy=native by TimeGenerated (top 3 by Failed desc)
```

A simpler alternative for a chart is `summarize ... by bin(TimeGenerated, 5m), ResultCode | render timechart`, which draws one line per code; fine when there are only a handful of codes.

---
### Q12. How do you calculate latency percentiles in KQL, and what are the pitfalls?

**Short answer:** Use `percentile(DurationMs, 99)` for one value or `percentiles(DurationMs, 50, 95, 99)` for several, inside a `summarize`. KQL's percentile functions are **approximations** (based on T-Digest), accurate enough for operations. The pitfalls: you can't average percentiles across bins or services; sampled data needs weighting (`percentilesw` with `ItemCount`); low-volume bins make p99 noisy; and for SLO compliance, a ratio such as "share under 800 ms" is usually better than a percentile.

**Full answer:**

The p50, p95 and p99 latency for checkout, per 5 minutes:

```kusto
AppRequests
| where TimeGenerated > ago(6h) and AppRoleName == "checkout-api"
| summarize percentiles(DurationMs, 50, 95, 99), Requests = sum(ItemCount)
    by bin(TimeGenerated, 5m)
| render timechart
```

The output columns are named `percentile_DurationMs_50`, `percentile_DurationMs_95` and `percentile_DurationMs_99`. Rename them with `project-rename` or by assigning: `summarize (p50, p95, p99) = percentiles(DurationMs, 50, 95, 99)`.

The SLO-friendly alternative, the share of checkouts under the 800 ms threshold:

```kusto
AppRequests
| where TimeGenerated > ago(30d) and AppRoleName == "checkout-api"
| summarize Fast = sumif(ItemCount, DurationMs < 800), Total = sum(ItemCount)
| extend FastPct = round(100.0 * Fast / Total, 3)
```

Why the ratio is often better: it adds up. You can sum `Fast` and `Total` over any window or any set of services and get a correct answer. Percentiles can't be added.

**Combining percentiles correctly.** If you need a daily p99 from hourly pre-aggregated data, store a **digest**, not the percentile:

```kusto
// Hourly digests, then a correct daily p99 from them
AppRequests
| where TimeGenerated > ago(1d) and AppRoleName == "checkout-api"
| summarize Digest = tdigest(DurationMs) by bin(TimeGenerated, 1h)
| summarize Merged = tdigest_merge(Digest)
| extend DailyP99 = percentile_tdigest(Merged, 99)
```

```mermaid
flowchart TB
  subgraph wrong["Wrong: average of hourly p99s"]
    W1["24 hourly p99 values"] --> W2["avg of them<br/>meaningless number"]
  end
  subgraph right["Right: merge the distributions"]
    R1["24 hourly digests"] --> R2["tdigest_merge"] --> R3["percentile_tdigest 99<br/>true daily p99 estimate"]
  end
```

**Sampling.** With Application Insights sampling, each kept record represents `ItemCount` requests. Plain `percentiles()` treats every record equally. If all records are sampled at the same rate, that's fine; if rates differ (for example, a rate-limited sampler keeps a bigger share of quiet routes), use the weighted form `percentilesw(DurationMs, ItemCount, 50, 95, 99)`.

**What great candidates add:**
- Percentile accuracy is relative: T-Digest is most accurate at the extremes (p99, p99.9), which is where you care most.
- Always show the **count** next to a percentile. A p99 from 40 requests is the second-slowest request, give or take; it'll swing wildly.
- Split before you average: a service-wide p99 can hide one route at 5 s, because the busy fast route dominates. Percentiles **by route** are often the actual answer.

**Red flags:**
- `avg(percentile_DurationMs_99)` anywhere.
- A latency SLO dashboard with no request counts.
- Thinking KQL percentiles are exact.

**Interviewer follow-up:** *At 3 a.m., p99 for `checkout-api` reads 12 seconds, but nobody has complained. What do you check before you wake anyone?*

**Answer:** Two things. **Volume**: if there were 30 requests in that bin, the "p99" is one request, maybe a health probe or a merchant's batch job with a huge payload. **What the slow requests are**: filter `DurationMs > 5000` and look at the route, the caller and the result code. Long-running admin exports or a webhook replay can sit on the same service without being checkout traffic. If it's a few unusual requests, it's a ticket, not a page. If the 12 seconds is real checkout traffic, the ratio SLI will be moving too.

**Interviewer follow-up:** *Why do the p99 from Application Insights and the p99 from managed Prometheus disagree for the same service?*

**Answer:** They measure differently. Application Insights computes the percentile from individual (possibly sampled) request records; Prometheus estimates it from **histogram buckets** with `histogram_quantile`, which interpolates linearly inside a bucket, so if the true p99 is 640 ms and the bucket is 500 to 750, Prometheus might say 720. They may also measure at different points (server middleware vs the instrumentation library) and over different window alignments. Pick one source of truth for each SLO, write it down, and treat the other as a cross-check.

---

## Alerting and incidents

### Q13. Explain the RED and USE methods. When do you use each?

**Short answer:** **RED** (Rate, Errors, Duration) is for **request-driven services**: how many requests per second, how many fail, how long they take. It describes what users feel. **USE** (Utilisation, Saturation, Errors) is for **resources**: CPU, memory, disks, connection pools, queues. How busy is it, how much work is waiting, is it failing? Use RED on every service's front door to detect problems, and USE on the resources underneath to explain them. Google's **four golden signals** (latency, traffic, errors, saturation) are essentially RED plus saturation.

**Full answer:**

The analogy: RED is how customers experience a restaurant (how many are served, how many send food back, how long they wait). USE is the kitchen (how busy the chefs are, how long the queue of tickets is, whether the oven has failed).

| Method | Signals | Applies to | PulsePay examples |
|---|---|---|---|
| **RED** | Rate, Errors, Duration | Services that handle requests or messages | `checkout-api` requests per second, failure ratio, p99 latency |
| **USE** | Utilisation, Saturation, Errors | Resources with finite capacity | SQL connection pool in use, threads waiting for a connection, connection errors |
| **Golden signals** | Latency, Traffic, Errors, Saturation | Any user-facing system | The checkout dashboard's top row |

```mermaid
flowchart TB
  subgraph red["RED: detect, at the service edge"]
    R1["checkout-api<br/>rate, errors, duration"]
    R2["payments-svc<br/>rate, errors, duration"]
  end
  subgraph use["USE: explain, on the resources"]
    U1["SQL connection pool<br/>in use, waiting, errors"]
    U2["Node CPU<br/>busy, run queue, throttling"]
    U3["Service Bus payouts queue<br/>depth, oldest message age"]
  end
  R1 --> R2
  R2 --> U1
  R2 --> U2
  R2 --> U3
```

**Async services need a twist.** `payout-worker` doesn't serve HTTP requests; it processes messages from the `payouts` queue. RED still applies (messages processed per second, failures, processing duration), but the user-facing signal is **lag**: the age of the oldest unprocessed message and the end-to-end time from "payout requested" to "payout completed". That's exactly what the payouts SLO (99.5% within 15 minutes) measures.

> 🔗 **Deep dive:** the Messaging track covers [the four shapes of consumer lag](#messaging-operations/h-consumer-lag-four-shapes-four-different-fixes). [Chapter 1](#sre-pillars) builds PulsePay's RED dashboards.

**What great candidates add:**
- Saturation is the **leading** indicator: a connection pool at 100% with threads queuing predicts the latency spike before it happens. Utilisation alone doesn't: 90% CPU can be perfectly healthy.
- Errors appear in both methods for different reasons: request errors in RED, resource errors (failed disk writes, refused connections) in USE.
- On AKS, CPU **throttling** (from CPU limits) is a saturation signal that utilisation hides: a pod can be at 40% average CPU and still be throttled in every 100 ms period.

**Red flags:**
- Paging on USE metrics ("CPU over 80%") with no user-impact signal.
- No saturation signal for connection pools or queues.
- Treating a queue-based worker like an HTTP service and ignoring lag.

**Interviewer follow-up:** *It's 3 a.m. RED on `payments-svc` shows p99 up from 400 ms to 3 s. USE shows CPU at 25%, memory fine, no errors. What resource would you check next?*

**Answer:** Something that **queues** without burning CPU: the SQL connection pool (threads waiting for a connection), the outbound HTTP connection pool to `fraud-svc` or the card network, thread-pool starvation from sync-over-async code, or locks in Azure SQL. All of these make requests wait while CPU idles. The trace waterfall tells you where the wait sits: a big gap before a SQL span starts means waiting for a connection; a long SQL span itself points at the database (see [database concurrency and locking](#db-concurrency)).

**Interviewer follow-up:** *Which method do you use for the Service Bus namespace itself?*

**Answer:** USE, from the outside: utilisation as throughput against the tier's capacity (for Premium, messaging units), saturation as server-side throttling and the growing active message count, and errors as server errors and dead-lettered messages. Then RED on the producers and consumers either side. The namespace is a resource; the services around it are the request handlers.

---

### Q14. What is the difference between a health check and an SLI?

**Short answer:** A **health check** is a binary, inside-out probe ("can this process serve?") used by **machines**: Kubernetes liveness and readiness probes, load balancer probes, Front Door origin health. An **SLI** is a ratio of good user events to valid ones, measured from the user's side and aggregated over time, used by **humans** to judge service quality. A health check can be green while the SLI collapses, which is exactly what happened in PulsePay's week 1 blackout: every pod answered `/healthz` with 200 while every card checkout failed.

**Full answer:**

The analogy: a health check is a pilot's pre-flight checklist: are the engines on? An SLI is the passengers' on-time arrival rate. The checklist can pass every morning while half the flights land late.

| | Health check | SLI |
|---|---|---|
| **Question** | Should this instance get traffic, or be restarted? | What share of users got a good experience? |
| **Consumer** | Kubernetes, Front Door, load balancers | SREs, product, the error budget |
| **Shape** | Up or down, per instance, now | Ratio, per service, over a window |
| **Measured from** | Inside the cluster or the edge | As close to the user as possible |
| **Failure mode** | Too shallow: green while broken; too deep: cascading restarts | Too far from the user: misses edge failures |

Why week 1's health checks lied: `payments-svc`'s `/healthz` returned 200 if the process was running. Mandar's config change cut the acquirer connection limit from 200 to 4 per pod, which only hurt real authorisation calls: they queued for a connection until `checkout-api` gave up after 10 seconds. The process was healthy. The product was down.

```mermaid
sequenceDiagram
  participant K as Kubernetes kubelet
  participant P as payments-svc pod
  participant U as Shopper checkout
  participant N as Card acquirer
  K->>P: GET /healthz
  P-->>K: 200 OK, process is running
  U->>P: Authorise card payment
  Note over P: Waits for one of only 4 connections per pod
  P-->>U: 504 after the 10 second timeout
  P->>N: Other requests get a connection, about 350 ms each
  Note over K,U: Every probe green, about half of checkouts failing
```

The fix is not "make the health check deeper". A liveness probe that calls the card acquirer or the database will restart every pod when that dependency blips, turning a partial outage into a total one. The fix is to keep probes shallow and honest, and alert on the SLI.

> 🔗 **Deep dive:** the Kubernetes track explains [probes as three questions with three consequences](#k8s-pod-lifecycle/h-probes-three-questions-three-consequences) and [why a liveness probe that checks the database takes the whole cluster down](#k8s-pod-lifecycle).

**What great candidates add:**
- **Synthetic checks** sit between the two: a scripted test checkout every minute from outside (Application Insights standard availability tests, or a small job behind Front Door) is an outside-in health signal that catches edge and DNS failures that server SLIs miss.
- Readiness can be a little deeper than liveness: "I've loaded my config and warmed my cache" is a fair readiness test; "my database is up" is usually not.
- Health endpoints are also a security surface: don't expose dependency details or versions publicly.

**Red flags:**
- "Our uptime is 100% because the health checks never failed."
- Liveness probes that check downstream dependencies.
- Using probe success as the SLO's SLI.

**Interviewer follow-up:** *At 3 a.m., Azure SQL has a 90-second failover. Your readiness probe checks the database. What happens to `payments-svc`, and is that what you want?*

**Answer:** Every pod fails readiness within a few probe periods, Kubernetes removes all of them from the Service endpoints, and callers get connection errors instead of the retry-able database errors they'd have handled. A 90-second blip becomes a full outage plus a slow return as pods go ready again. Usually that's not what you want. Better: readiness checks local state only, the app handles database errors with retries and a circuit breaker, and the SLI shows the real impact. Removing pods from service makes sense only when *this* pod is broken and others aren't.

**Interviewer follow-up:** *Sharad wants a single "health" light on the exec dashboard. What do you put behind it?*

**Answer:** The SLOs, not probes. Green if every critical SLO (checkout availability and latency, payouts completion) is within budget and not burning fast; amber if any is burning at a ticket-level rate; red if any is at a paging burn rate or out of budget. Each light should click through to the SLO view. A light driven by health checks would have been green during the blackout, which is the one thing it must never do.

---

### Q15. What makes a good alert?

**Short answer:** A good alert is **actionable** (someone must do something now), **urgent** (it can't wait for business hours), **user-impacting** (it reflects a symptom users feel, ideally an SLO burning), and **owned** (it routes to the right team with a runbook link). Everything else should be a ticket, a dashboard or deleted. Page on symptoms, not causes. Measure the alerting system itself: pages per shift, and the share of pages that led to action.

**Full answer:**

The analogy: an alert is a fire alarm. A good one goes off when there's a fire and tells you which floor. A bad one goes off every time someone makes toast, and after a week everyone ignores it, including the night there's a real fire.

PulsePay in month 3: **400 Slack alerts a night**. CPU over 80%, single pod restarts, a 4xx spike from one merchant's broken integration, disk at 70%. Anjali muted the channel to sleep. The same week, a slow **2% error leak** on checkout ran for three days, because the only error alert used a static "over 5% for 10 minutes" threshold. On a 99.9% SLO, a 2% error rate burns the budget 20 times faster than sustainable: the whole month's budget would be gone in about a day and a half. Nobody was paged.

The test every alert must pass:

```mermaid
flowchart TB
  A["Proposed alert"] --> B{"Is a user or merchant<br/>affected or about to be?"}
  B -->|"No"| T1["Dashboard or<br/>capacity ticket"]
  B -->|"Yes"| C{"Must a human act<br/>within the hour?"}
  C -->|"No"| T2["Ticket for<br/>business hours"]
  C -->|"Yes"| D{"Is there a runbook<br/>and an owner?"}
  D -->|"No"| T3["Write them first,<br/>then make it a page"]
  D -->|"Yes"| P["Page the owning<br/>on-call"]
```

| Good alert | Bad alert |
|---|---|
| Checkout SLO burning at 14.4 times the sustainable rate over 1 hour and 5 minutes | CPU over 80% on one node |
| Oldest message in `payouts` older than 10 minutes | One `payout-worker` pod restarted |
| Card authorisation success under 85% for card scheme B for 10 minutes | Any exception logged |
| Has a runbook link, a dashboard link and an owner | Goes to a shared Slack channel nobody owns |

After the clean-up, PulsePay went from 400 notifications a night and 212 alert rules to 31 rules and about 4 pages per on-call week, each with a runbook. The full method, multi-window burn-rate alerts, is in [Tier 2](#sre-interview-tier2) and [Chapter 5](#sre-burn-rate).

> **War story:** the first week after the clean-up, Anjali got paged at 02:40 by a burn-rate alert on `payouts`. It was real: a certificate on PulsePay's side of the bank connector had expired, so payouts were failing outright. Her comment in the retro: "It's the first page in a year where I believed it before I opened it."

**What great candidates add:**
- Track **alert precision**: of the pages in the last month, how many required action? Below roughly half, the on-call will start ignoring them. The Google SRE book, in general terms, suggests an on-call shift should see only a couple of incidents, so that each gets proper attention and a follow-up.
- Every page should be **reviewed**: was it actionable, was the runbook right, should the threshold change? A weekly alert review is cheap and keeps the noise down.
- Cause-based alerts aren't banned; they're **tickets**. "Disk will fill in 4 days" is a great ticket and a terrible page.

**Red flags:**
- "We alert on everything, just in case."
- Alerts that go to a channel instead of a person or rotation.
- No runbooks, or runbooks that say "investigate".

**Interviewer follow-up:** *It's 3 a.m. and you get paged by a burn-rate alert, but by the time you open the laptop, the error rate is back to normal. Close it and sleep?*

**Answer:** Check one thing first: is it really over? With a multi-window alert, the short window recovering means the problem has stopped for now. Look at what caused it (a deploy, a dependency blip, a node drain) in two queries. If there's a clear, benign cause, note it in the alert's ticket and sleep. If there's no explanation, leave a ticket for the morning with the time range and the queries, because unexplained blips that recur are how slow leaks start. Don't silently close it: the alert review needs the record.

**Interviewer follow-up:** *Chandrakant wants every alert to go to both the team channel and his phone "for visibility". What do you say?*

**Answer:** Give him visibility, not pages. A daily or weekly SLO summary and a dashboard show him trends without waking him for every blip. Pages should go to the people who can act, on a rotation. If the Head of Operations is paged for everything, two things happen: he stops reading them, and engineers start waiting for him to decide instead of acting. He should be notified by the incident process when a SEV1 is declared, which is a different and much rarer event.

**Interviewer follow-up:** *A team says their service is too new to define an SLO, so they want threshold alerts for now. Fair?*

**Answer:** Fair as a stop-gap, with conditions. Pick symptom thresholds (error ratio, latency at the edge), not resource ones; set them as tickets, not pages, unless the impact is severe; and put a date in the calendar, say four weeks, to replace them with an SLO and burn-rate alerts once there's baseline data. Unowned temporary alerts are how PulsePay got to 400 a night.

---

### Q16. How would you set up incident severity levels for PulsePay?

**Short answer:** Define three to five levels by **customer and business impact**, not by cause or by how scary the logs look. For each level, state who's paged, who leads, how often you update the status page and who must be told. Declare a severity early, and change it freely as you learn more. A simple PulsePay scale: **SEV1**: checkout or payouts broadly down, or money or data at risk; **SEV2**: significant partial degradation (one card scheme, one region, a fast SLO burn); **SEV3**: minor or single-merchant impact with a workaround; **SEV4**: no customer impact.

**Full answer:**

The analogy: a hospital's triage colours. The nurse doesn't need the diagnosis to decide that a patient who isn't breathing goes ahead of a sprained ankle. Severity is triage, not diagnosis.

An illustrative PulsePay matrix (the response times are policy choices, not industry rules):

| Severity | Impact examples | Response | Roles | Status page |
|---|---|---|---|---|
| **SEV1** | Checkout or payouts down for most merchants; duplicate charges; suspected breach | Page now, all hands needed | Incident commander, tech lead, comms lead, scribe | Within 10 minutes, then every 30 minutes |
| **SEV2** | One card scheme or region failing; a paging-level SLO burn; payouts delayed past 15 minutes at scale | Page owning team now | Incident commander plus owning team; comms lead on standby | If customers can notice, within 15 minutes, then every 60 minutes |
| **SEV3** | One merchant affected; a degraded non-critical feature; a workaround exists | Business hours | Owning team | Usually not |
| **SEV4** | No customer impact; near miss; internal tooling | Ticket | Owning team | No |

```mermaid
stateDiagram-v2
  [*] --> Detected
  Detected --> Triage: alert or report
  Triage --> SEV3: limited impact
  Triage --> SEV2: partial outage
  Triage --> SEV1: broad outage or money at risk
  SEV3 --> SEV2: impact grows
  SEV2 --> SEV1: impact grows
  SEV1 --> SEV2: mitigated, partial impact remains
  SEV2 --> Resolved: impact ended
  SEV1 --> Resolved: impact ended
  SEV3 --> Resolved: impact ended
  Resolved --> Postmortem: SEV1 and SEV2 always
  Postmortem --> [*]
```

Week 1's blackout had no severity scale. Fifteen engineers joined because nobody knew whether it was "big", and nobody was in charge because nobody had declared anything. With the scale above, the first person to see failing checkouts declares SEV1 in one command, the incident commander rotation is paged, and comms starts the status page clock.

> 🔗 **Deep dive:** [Chapter 8 · Calm incident command and on-call](#sre-incident-command) builds the full process. Security incidents follow their own path: see [incident response in the Security track](#sec-devsecops). The Messaging track's [page or ticket](#messaging-operations/h-page-or-ticket) section shows the same thinking applied to queues.

**What great candidates add:**
- **Over-declare, then downgrade.** A SEV1 that turns out to be a SEV2 costs a few people 20 minutes. A SEV2 that was really a SEV1 costs 50 minutes of silence on the status page, which is what happened in month 6.
- Severity is about **impact now**, not root cause. "It's only a config change" doesn't make it a SEV3 if every checkout fails.
- Payments has a regulatory dimension: major incidents at a payment institution can trigger reporting duties to regulators (in the EU, DORA for financial entities, for example), with their own clocks. The severity matrix should say which levels require compliance to be told; check the details with your compliance team.

**Red flags:**
- Severity defined by the number of alerts firing, or by which team owns the service.
- "We'll decide severity after we find the root cause."
- A scale with eight levels nobody can remember.

**Interviewer follow-up:** *It's 3 a.m. The fraud model is approving everything, so no checkouts are failing, every SLO is green, but fraudulent payments are going through. What severity?*

**Answer:** SEV1: money is at risk, even though availability looks perfect. This is why the matrix is written in terms of business impact ("money or data at risk"), not SLOs. Mitigation might be switching `fraud-svc` to a conservative fallback rule set, accepting more false declines (which *will* burn the checkout SLO) to stop the losses. That trade-off is a business decision the incident commander escalates, not one the on-call engineer makes alone.

**Interviewer follow-up:** *A SEV2 has been "mitigated" for six hours, but nobody has closed it. Does that matter?*

**Answer:** Yes. An open incident keeps people on a call and on edge, keeps the status page amber and blurs whether the next alert is new or old. Define "resolved" as "customer impact has ended and we're confident it won't immediately return", hand any remaining fix work to tickets with owners, and close the incident. The postmortem tracks the follow-ups; the incident shouldn't.

---

## Rapid-fire round

| Question | One-line answer |
|---|---|
| Monitoring vs observability? | Monitoring answers questions you predicted; observability lets you ask new ones without shipping code. |
| Which signal do you alert on? | Metrics, ideally an SLO burn rate. |
| Which signal locates the failing hop? | Traces. |
| Status of OpenTelemetry Profiles? | Public Alpha since March 2026; Collector support from v0.148.0; not for critical production. |
| OTel logs status? | Stable, through the Bridge API to your existing logging library. |
| Message template or interpolation? | Template, always. |
| Counter, gauge or histogram for request latency? | Histogram, with a bucket boundary at the SLO threshold. |
| Can you average p99s? | No. Merge histograms or digests, then compute. |
| `traceparent` fields? | Version, 32-hex trace ID, 16-hex parent span ID, flags (`01` = sampled). |
| What goes in `baggage`? | Low-risk context such as `pulsepay.merchant.tier`; never personal data or secrets. |
| OTel API without an SDK? | A no-op, by design. |
| First processor in a Collector pipeline? | `memory_limiter`. |
| Which distro for a new .NET app? | The Microsoft OpenTelemetry Distro (check its current GA status); existing Azure Monitor Distro users need no action. |
| SLO vs SLA? | SLO is the internal target; SLA is the contract with penalties, and should be looser. |
| Error budget for 99.9% over 30 days? | 43.2 minutes, or 0.1% of requests. |
| For 99.99%? | 4.32 minutes. |
| Average 120 ms, p99 4 s: what's wrong? | The average hides a slow 1.5%; set SLOs on the tail. |
| Chance one of 10 parallel calls hits its p99? | About 9.6%. |
| Empty `bin()` in `summarize`? | No row at all; use `make-series` for zeros. |
| Sampled App Insights data? | Use `sum(ItemCount)` and weighted percentiles. |
| RED is for? | Request-driven services: rate, errors, duration. |
| USE is for? | Resources: utilisation, saturation, errors. |
| Liveness probe that checks SQL? | A cascading restart waiting to happen. |
| Page on CPU? | No; ticket or dashboard. |
| Severity is based on? | Customer and business impact now, not root cause. |

## Where to go next

- [Tier 2](#sre-interview-tier2): sampling, burn rates, cardinality, Log Analytics cost and incident command.
- [Tier 3](#sre-interview-tier3): multi-region observability, chaos and live outage forensics.
- [The PulsePay story](#sre-story) and [the SRE and KQL cheat sheet](#sre-cheatsheet).
- Chapters: [monitoring vs observability](#sre-pillars), [OpenTelemetry end to end](#sre-otel), [tracing across async boundaries](#sre-async-tracing), [SLIs, SLOs and error budgets](#sre-slos), [burn-rate alerting](#sre-burn-rate), [Azure Monitor architecture and cost](#sre-azure-monitor), [KQL for production forensics](#sre-kql), [incident command](#sre-incident-command), [postmortems and chaos](#sre-postmortems-chaos).
- Related tracks: [Services: observability and correlation IDs](#services-observability), [Kubernetes: pod lifecycle and probes](#k8s-pod-lifecycle), [Messaging: operations and 3 AM stories](#messaging-operations), [Azure: zones, BCDR and composite SLAs](#az-bcdr), [Design Patterns: resilience](#dp-resilience), [LLMOps: telemetry, tracing and drift](#llmops-telemetry).

## Sources

- Google, *Site Reliability Engineering* and *The Site Reliability Workbook* (in general terms: SLOs, error budgets, alerting on SLOs, being on call): https://sre.google/books/
- OpenTelemetry specification status: https://opentelemetry.io/docs/specs/status/
- OpenTelemetry Profiles Alpha announcement (March 2026): https://opentelemetry.io/blog/2026/profiles-alpha
- OpenTelemetry concepts (signals, API and SDK, Collector): https://opentelemetry.io/docs/concepts/
- OpenTelemetry Collector configuration: https://opentelemetry.io/docs/collector/configuration/
- W3C Trace Context: https://www.w3.org/TR/trace-context/
- W3C Baggage: https://www.w3.org/TR/baggage/
- Enable OpenTelemetry in Application Insights (Microsoft OpenTelemetry Distro and Azure Monitor Distro): https://learn.microsoft.com/en-us/azure/azure-monitor/app/opentelemetry-enable
- Migrate from Application Insights SDKs to OpenTelemetry: https://learn.microsoft.com/azure/azure-monitor/app/migrate-to-opentelemetry
- Application Insights SDK 3.x for .NET announcement: https://techcommunity.microsoft.com/blog/azureobservabilityblog/announcing-application-insights-sdk-3-x-for-net/4493988
- OTLP ingestion into Azure Monitor: https://learn.microsoft.com/en-us/azure/azure-monitor/fundamentals/opentelemetry-protocol-ingestion
- Kusto query language: `summarize`, `bin()`, `percentiles()`, `tdigest()`: https://learn.microsoft.com/en-us/kusto/query/
- Tom Wilkie, the RED method, and Brendan Gregg, the USE method: https://www.brendangregg.com/usemethod.html
