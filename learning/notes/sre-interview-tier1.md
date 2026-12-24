---
title: Interview bank · Tier 1, signals, OpenTelemetry, SLOs and KQL basics
track: Observability and SRE
date: 2026-12-02
summary: Sixteen basic observability and SRE questions. They cover monitoring vs observability, the three signals, structured logging and metric types, traces, spans, traceparent, the OpenTelemetry API, SDK and Collector, SLIs, SLOs and SLAs, percentiles, error budget maths, KQL basics, RED and USE, health checks, good alerts and incident severity. Each has a worked PulsePay answer and follow-up questions set at 3 a.m.
---

"How long do shoppers wait at the checkout?" asks the interviewer. "120 milliseconds on average," says the candidate, after two seconds. The answer is quick and correct, and it doesn't help anybody.

Sixteen basic questions follow, and each one has a second question behind it. Practise them, and you can say in simple words what a number shows, and what it hides.

## Learning objectives

After reading this page, you'll be able to:

- Explain monitoring, observability and the three main signals
- Describe traces, spans and OpenTelemetry
- Explain SLIs, SLOs, SLAs and error budgets
- Write simple KQL queries for error rate and latency
- Describe good alerts and incident severity levels

## In short

This is part 1 of the Observability and SRE interview question bank: **Q1–Q16, the basics**. Every SRE or platform interview starts here.
The interviewer wants to know one thing. **When production breaks at 3 a.m., can you find out what is wrong from the outside, using signals that you designed on purpose?**

Each question gives you:

- a short answer you can say in 20 seconds;
- a full answer based on PulsePay, with worked numbers and diagrams;
- what great candidates add;
- the red flags (warning signs) that interviewers listen for;
- two or three follow-up questions on difficult cases, with answers.

The questions cover:

- **signals:** monitoring vs observability, logs vs metrics vs traces, structured logging and metric types;
- **tracing and OpenTelemetry:** traces and spans, the `traceparent` header, and the API vs SDK vs Collector split;
- **SLO basics:** SLI vs SLO vs SLA, percentiles vs averages, and error budget maths;
- **KQL basics:** `where`, `summarize` and `bin`, and `percentile`;
- **alerting and incidents:** the RED and USE methods, health checks vs SLIs, what makes a good alert, and incident severity.

> **Aha!** In Tier 1, the strongest answers always link **a signal** to **a user**. "We track CPU" gets no points.
> This gets points: "CPU fell to 18% during the blackout while about half of card checkouts failed. So CPU told us nothing about the merchant's customer. We now page on the checkout success ratio instead."
> Every signal describes either what a user felt or a machine. Say which.

## How to use this tier

### How answers are scored

"I said p99 four times," says a candidate at the end. "Was that good?"

"You never said who was waiting," says Kiran.

| What they score | What it sounds like when you do it well |
|---|---|
| **User focus** | You start from what the customer or merchant felt, not what the server felt. |
| **Signal skill** | You pick the right signal (log, metric, trace) for the question, and say why the others are worse for it. |
| **Number skill** | You do the error budget, percentile or rate maths out loud, with units. |
| **Failure thinking** | You say what your signal cannot see before the interviewer asks. |
| **Platform skill** | You know OpenTelemetry, Application Insights, Log Analytics and KQL, and you say "check this" about things that change often. |

### The answer framework

Use the same five steps for almost every question:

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

**PulsePay in one paragraph.** PulsePay is a UK and EU payment and checkout platform for online shops: payment links, card checkout, payouts and fraud checks. About 40 microservices run on AKS and Azure Container Apps. They talk through Service Bus and Event Hubs, with Azure SQL, Cosmos DB and Azure Managed Redis behind them.

In week 1, a settings change by Amit on `payments-svc` was released without a canary and caused a **45-minute blackout**. Fifteen engineers were on a call, every dashboard was green, and nobody could say which service had failed.

Anjali, the on-call engineer, already got **400 Slack alerts a night**. Vikram, the CTO, asked you to help. You and Kiran, the new SRE lead, build the SRE practice from that night onwards.

> **Try this yourself:** for each question, answer the follow-ups first, before you read the full answer. If you can answer the follow-ups, you know the topic. If you cannot, the full answer shows which idea you were missing.

---

## Signals and telemetry basics

### Q1. What is the difference between monitoring and observability?

> **The idea:** Monitoring answers questions you prepared before anything broke. Observability is how well you can answer new questions from the data the system already sends, without new code.

**Short answer:** **Monitoring** watches for failures that you expected. You decide the questions in advance (is CPU high? is the error rate over 5%?). Then you build dashboards and alerts for them.
**Observability** is a property of the system. It means how well you can answer **new** questions about what is happening inside it. You use the data it sends out, without releasing new code.

Monitoring handles problems you knew could happen. Observability handles problems you did not expect. For example, nobody builds a warning light for "this pod may open only 4 connections". You need both, and observability makes it cheap to add monitoring.

**Full answer:**

The comparison: monitoring is the warning lights on a car's dashboard. Each light answers one question that someone thought of in the factory. Observability is the mechanic's test port (socket). When the car does something nobody expected, the mechanic plugs in and asks whatever question the problem suggests.

PulsePay's week 1 blackout is a perfect example. The dashboards showed CPU, memory and pod restarts for 40 services. All green.

Checkouts failed for 45 minutes. The dashboards answered the question someone had expected ("is a machine sick?"). They said nothing about the question that mattered: "which step in the checkout path returns errors, for which merchants, since when?".

"40 services on the dashboards," says Vikram. "And still something was missing. What?"

"The graph for a question that nobody had asked yet," says the candidate. "You can't draw it in advance. You can only keep the data for it."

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
| **Context on every event** | Each log line and span carries `service.name`, version, region, trace ID and the business values (`pulsepay.merchant.tier`, `card.scheme`). |
| **Connected signals** | You can jump from a metric spike to an example trace (exemplar), and from a trace to the logs written inside it. |
| **Detail on many attributes** | You can filter by any attribute afterwards, not only by the labels someone put on a dashboard. |
| **Cheap new questions** | A new question is a KQL query, not a code change and a release. |

> 🔗 **Deep dive:** the Services track's [monitoring vs observability](#services-observability/h-monitoring-vs-observability) section gives the short version. [Chapter 1 · Monitoring vs observability](#sre-pillars) tells the full blackout story.

**What great candidates add:**
- Observability is not a product you buy. A vendor tool on logs with no structure and no trace context is still not observable.
- You still need monitoring: SLO alerts are monitoring. You use observability **after** the alert fires, to find out why.
- The cost of observability is the amount of data. You pay for context on every event, so you must choose on purpose what to keep (sampling, table plans). Tier 2 covers this.

**Red flags:**
- "Observability is logs, metrics and traces." (Those are the raw materials, not the property.)
- "We have 300 dashboards, so we're observable."
- Treating the two words as the same marketing term.

**Interviewer follow-up:** *It's 3 a.m. Checkout errors are up, every dashboard is green, and you can't change code tonight. What do you use first?*

**Answer:** The data you already have that carries context: Application Insights request and dependency data in `law-pulsepay-prod`. I would query `AppRequests` for failures of `checkout-api` in the last 30 minutes, grouped by `ResultCode` and by the dependency that failed (join to `AppDependencies` on `OperationId`). This usually finds the failing step in two queries.

If even that is missing, I look at the edge: Front Door logs by status and back end. I would not keep looking at CPU graphs. Green infrastructure dashboards during an outage that users feel are a sign by themselves.

The failure is in the logic (settings, a dependency, a certificate, a quota), not a lack of resources.

**Interviewer follow-up:** *Vikram asks: "So should we stop monitoring CPU?"*

**Answer:** No, but stop **paging** on it. CPU, memory and saturation (how full something is) are causes, not symptoms. They belong on a diagnosis dashboard that you open after a symptom alert fires, and in capacity planning tickets.

They should page only when they show that users will soon be harmed and nothing else will warn you. One example is a disk that will be full in two hours.

---

### Q2. Compare logs, metrics and traces. When would you use each?

> **The idea:** Each signal trades detail for cost in a different way. Metrics tell you something is wrong, traces show where, and logs help explain why.

**Short answer:**

- **Metrics** are numbers added up over time (request rate, error count, latency histograms). They are cheap, fast and very good for alerts and trends, but they lose the individual events.
- **Logs** are records of single events with a time. They have a lot of detail, are expensive in large amounts, and are only useful if they have structure.
- **Traces** follow one request across services as a tree of spans. They show *where* the time and errors went.

You alert on metrics, you find the place with traces, and you explain with logs. **Profiles** are a fourth signal that is still new (OpenTelemetry Profiles became public Alpha in March 2026). They show *which code* used the CPU.

**Full answer:**

The comparison is a hospital. Metrics are the heart monitor: one number, always on, which sounds an alarm when it crosses a line. Traces are the patient's path through the hospital: first check, X-ray, surgery, each with a time.

Logs are the doctor's notes at each step. You would never run a hospital ward only from notes, and never find an illness only from the heart monitor.

| | Metrics | Logs | Traces |
|---|---|---|---|
| **Shape** | Numbers over time with labels | Events with a time and fields | Tree of spans with one trace ID |
| **What makes it cost** | Number of different label combinations (cardinality) | Bytes taken in and kept | Number of spans kept (sampling) |
| **Best for** | Alerting, SLOs, trends, capacity | Explaining one event in detail | Locating the slow or failing hop |
| **Weak at** | Single requests | Summaries over huge amounts, cost | Long-term trends, cheap counting |
| **PulsePay example** | `http.server.request.duration` histogram for `checkout-api` | "Payout P-881 rejected: IBAN checksum failed" | Checkout to `payments-svc` to `fraud-svc` to Azure SQL, with timings |
| **Azure home** | Managed Prometheus in `amw-pulsepay`, or Azure Monitor metrics | `AppTraces` and custom tables in `law-pulsepay-prod` | `AppRequests` and `AppDependencies` in `appi-pulsepay` |

This is how they work together:

```mermaid
flowchart LR
  A["Metric alert fires<br/>checkout success ratio drops"] --> B["Exemplar or KQL<br/>finds a failing trace"]
  B --> C["Trace shows<br/>fraud-svc call timing out"]
  C --> D["Logs inside that span<br/>show connection pool exhausted"]
  D --> E["Fix and verify<br/>on the same metric"]
```

**Profiles, honestly:** OpenTelemetry Profiles is a public Alpha (March 2026). It has the OTLP profiles format, Collector support from v0.148.0 and an eBPF profiler (a tool that samples running code from the Linux kernel) as a receiver.

It is interesting because it links "this span was slow" to "this function used the CPU". It is not ready for critical production systems. At PulsePay you would try it on a staging cluster, not build on-call around it.

**What great candidates add:**
- The signals overlap. A span is a structured event with a length of time, and you can create a metric from spans or logs. The difference is mostly **cost and how you query**, not the information.
- OpenTelemetry signals are not all equally ready. Tracing is stable. The metrics API is stable, but SDK status differs between languages. Logs are stable through the Bridge API (OpenTelemetry connects your existing logging library instead of replacing it). Profiles are still being developed.
- The real gain is correlation (connecting them). With the OpenTelemetry logging bridge, a log line written inside an active span gets its trace ID automatically, so `AppTraces.OperationId` joins to `AppRequests.OperationId`.

**Red flags:**
- "We just log everything and search it." (Cost and query speed will hurt within months.)
- "Traces replace logs." (Traces show where; logs often still show why.)
- Alerting on text found in logs when a metric would do the job.

**Interviewer follow-up:** *At 3 a.m. the trace for a failed checkout simply stops at `checkout-api`. There's no child span for `payments-svc`. What are the likely causes?*

**Answer:** The causes, most likely first:

1. The outgoing call did not pass on the context (a hand-written HTTP client, or a library with no instrumentation).
2. `payments-svc` got the call, but a different sampler removed its spans (no sampling that follows the parent's decision).
3. `payments-svc` sent nothing, because it crashed or was stopped before sending its batch.
4. The call never left `checkout-api` (it failed in a circuit breaker or DNS on the client side).

The fastest way to tell them apart is `AppDependencies` for that `OperationId`. If there is a client span with a failure and no server span, the request died on the way or the context was not passed on. If there is no client span either, the caller has no instrumentation.

**Interviewer follow-up:** *Seema asks why you can't just derive everything from logs and drop metrics, to save a product.*

**Answer:** You can create metrics from logs. But you pay for every byte of every event to get a number. You could count that number inside the program for almost nothing. A counter for "checkouts by result" costs a few time series.

The same number from logs costs millions of rows a day. Metrics also stay correct with sampling. If you keep 10% of traces, counts from them must be re-weighted, but a counter inside the program is exact.

---

### Q3. What is structured logging, and why does it matter?

> **The idea:** A log is much more useful when each fact has its own named field. Then a query can filter and group by it, instead of searching sentences.

**Short answer:** Structured logging writes each event as **named fields** (JSON or a typed record), not as a sentence of free text. You can filter, group and join `{"event":"payout.rejected","payoutId":"P-881","reason":"iban_checksum","merchantTier":"gold"}`. You can only search the text of `"Payout P-881 rejected for merchant 4411 because IBAN bad"`.

In .NET you get structure with **message templates** (`"Payout {PayoutId} rejected: {Reason}"`), never string interpolation (building the text with the values inside). Every line should carry the trace and span IDs, the service name and version, and **no secrets or card data**.

**Full answer:**

The comparison: free-text logs are a diary. Structured logs are a spreadsheet. You can read a diary, but you cannot sort it by column. For example, a diary can't tell you how many payouts failed for gold merchants, hour by hour.

In week 1, PulsePay's logs looked like this:

```text
2026-01-14 02:14:07 ERROR Payment failed for order 99321 merchant 4411, err=timeout calling fraud
```

Someone wanted to count failures by merchant tier. They wrote a regex (text pattern), ran it over 40 GB, and got the wrong answer. Three services wrote the message in different ways. After the fix, the same event from `payments-svc` looks like this:

```csharp
// Message template: the placeholders become fields, not just text
logger.LogWarning(
    "Payment {PaymentId} failed calling {Dependency} after {ElapsedMs} ms",
    payment.Id, "fraud-svc", elapsed.TotalMilliseconds);

// Wrong: interpolation bakes the values into one unique string per call
logger.LogWarning($"Payment {payment.Id} failed calling fraud-svc after {elapsed.TotalMilliseconds} ms");
```

With the OpenTelemetry logging bridge, this goes into `AppTraces`, with the template values in `Properties` and the active trace in `OperationId`:

```kusto
AppTraces
| where TimeGenerated > ago(1h)
| where AppRoleName == "payments-svc" and SeverityLevel >= 2
| extend Dependency = tostring(Properties.Dependency), ElapsedMs = todouble(Properties.ElapsedMs)
| summarize Failures = count(), p95 = percentile(ElapsedMs, 95) by Dependency
```

The rules that PulsePay chose:

| Rule | Why |
|---|---|
| One event name for each kind of event (`payout.rejected`) | Lets you count events without regex |
| Message templates, never interpolation | Keeps fields searchable and the number of different message texts small |
| Trace ID and span ID on every line, automatically | Joins logs to traces |
| `service.name`, `service.version`, deployment environment as resource attributes | Lets you split by deploy |
| **Never** log a card number (PAN), CVV, full IBAN, tokens or secrets | PCI DSS scope and breach risk |
| `Information` and above in production by default; `Debug` only with a switch that turns off after a set time | Cost: Debug switched on "for a day" in month 3 and never turned off helped make the month-4 bill 3.1 times the month-1 bill |

> 🔗 **Deep dive:** the Services track covers [structured logging with scopes](#services-observability/h-structured-logging-logs-that-machines-can-query) in ASP.NET Core. [Chapter 1](#sre-pillars) covers PulsePay's logging standard, and [Chapter 6](#sre-azure-monitor) covers what those logs cost.

**What great candidates add:**
- Interpolated messages are a hidden **cardinality** problem. Every message text is different, so a tool that groups by message stops working, and pattern features cannot group them.
- Use logging **scopes** (or OpenTelemetry resource and span attributes) for context that applies to many lines, such as `MerchantTier`, instead of repeating it in every call.
- Remove sensitive data in two places. One is in code (never give the PAN to the logger). The other is in the pipeline (a Collector processor or a DCR transformation that hides anything that looks like a card number). One layer will fail one day.

**Red flags:**
- "We log the full request body for debugging." (At a payment company, this is a card data (PCI) incident waiting to happen.)
- String interpolation in log calls.
- Different field names for the same thing across services (`merchantId`, `merchant_id`, `MerchId`).

**Interviewer follow-up:** *It's 3 a.m. and a developer asks you to switch `payments-svc` to Debug logging in production to chase a bug. What do you say?*

**Answer:** Yes, with limits. Turn it on for one pod or one route (with a log level switch or a feature flag), with automatic expiry after, say, 30 minutes. Check that the Debug lines contain no card data before anyone exports them.

Even better, ask whether the trace already answers the question: span attributes and events often carry exactly the detail that people want Debug logs for. And write the decision in the incident channel, because forgotten Debug switches are how the month-4 bill became three times bigger.

**Interviewer follow-up:** *You find a PAN in `AppTraces`. What now?*

**Answer:** Treat it as a security incident, not a logging bug, and follow the security incident process (see the [secure SDLC and incident response chapter](#sec-devsecops)). In practice:

- stop the leak at the source (fix the code, add a mask in the pipeline);
- find the time range and tables affected;
- use the Log Analytics purge (delete) API for the affected records, as the compliance team directs. Purge is slow and limited on purpose, so it is not a quick fix;
- check every place the data is exported to (storage, Event Hubs, a SIEM security tool), because the PAN may have been copied there.

---

### Q4. What are the main metric types, and when do you use each?

> **The idea:** The type depends on how the value behaves. Ask whether it only goes up, goes up and down, or needs a spread of values such as durations.

**Short answer:**

- **Counter**: a value that only goes up (requests served, payouts failed); you look at its **rate**.
- **Gauge**: a value that goes up and down, read at a moment (queue depth, connections in use).
- **Histogram**: counts of values in buckets (ranges), such as request durations. From it you can estimate percentiles and count "requests under 800 ms" across many instances.

OpenTelemetry adds the **UpDownCounter** (a total that can go down, like active sessions). Prometheus has the older **summary**, which calculates quantiles (percentiles) in the client and cannot be combined across instances.

**Full answer:**

The comparison: a counter is a car's distance meter (it only goes up; you care about km per hour). A gauge is the fuel meter (up and down; you care about the current value). A histogram is a speed camera record sorted into groups: "how many cars went 20–30, 30–40, 40–50".

| Type | OpenTelemetry instrument | PulsePay example | How you query it |
|---|---|---|---|
| Counter | `Counter`, `ObservableCounter` | `payouts.completed` by `result` | `rate()` in PromQL, or difference between samples |
| UpDownCounter | `UpDownCounter` | `checkout.sessions.active` | Current value, summed across pods |
| Gauge | `ObservableGauge` (and a synchronous `Gauge` in newer SDKs) | Number of active messages in the Service Bus `payouts` queue | Current, lowest and highest values; never add them up without thinking |
| Histogram | `Histogram` | `http.server.request.duration` | Bucket counts, then a percentile estimate or a "fraction under the threshold" ratio |

```mermaid
flowchart LR
  R["Request finishes<br/>in 640 ms"] --> H["Histogram records it<br/>in bucket 500 to 750 ms"]
  H --> B1["Bucket counts summed<br/>across all pods"]
  B1 --> P["Percentile estimate<br/>p99 about 720 ms"]
  B1 --> S["SLI ratio<br/>count under 800 ms divided by total"]
```

**The bucket trap.** The SLO says p99 under **800 ms**. Suppose your histogram buckets are the common SDK defaults, which jump from 750 to 1,000 ms.

"One request is in the box from 750 to 1,000," says Kiran. "Was it in time?"

"I don't know," says the candidate.

"Good. Nobody knows. You can only estimate."

PulsePay set its own bucket limits on the duration histogram that include 800 ms. So the latency SLI is an exact ratio of bucket counts, not an estimate. Exponential (base-2) histograms make this problem smaller by creating fine buckets automatically, if your SDK and back end support them.

**Counter resets.** When a pod restarts, its counter goes back to zero. PromQL's `rate()` and `increase()` handle resets. A simple "latest minus earliest" does not, and the dashboard will show negative throughput.

**What great candidates add:**
- **Temporality**: cumulative (Prometheus style: the total since start) or delta (the change since the last send). Back ends want different kinds, and the OpenTelemetry exporter must match. If it is wrong, your graphs look like saw teeth or show double values.
- Summaries cannot be combined: you cannot mix the p99 of pod A and the p99 of pod B into a service p99. Histograms can be combined, because bucket counts add up.
- A gauge read every 60 seconds misses spikes between readings. For saturation, you often want a counter of "time spent full" or a histogram of queue waiting time instead.

**Red flags:**
- "We use a gauge for request count."
- Averaging p99 values across pods.
- Recording latency as a gauge of "last request duration".

**Interviewer follow-up:** *At 3 a.m., the `payouts.completed` rate on the dashboard drops to a large negative number for one minute, then recovers. Is money disappearing?*

**Answer:** Almost certainly not. This is the sign of a counter reset read by a query that does not handle resets. A `payout-worker` pod restarted, its counter went from 18,000 to 0, and "current minus previous" became very negative.

Check the pod restart events at the same minute, and fix the query to use `rate()` or `increase()`. Then ask the real question: why did the worker restart? (An out-of-memory kill or a failed health check deserves a ticket.)

**Interviewer follow-up:** *Manoj wants to add `MerchantId` as a label on the duration histogram "so we can see slow merchants". What do you say?*

**Answer:** No. PulsePay has about 48,000 active merchants. A histogram already multiplies the number of series by its number of buckets.

So `MerchantId` would multiply the series count by tens of thousands, for every service, route and status code. That is exactly what went wrong in week 1: about 3.8 million active series instead of 54,000.

Put `pulsepay.merchant.id` on spans and logs, where many different values cost little per event. On the metric, use a label with few values, such as `merchant_tier` (four values). Tier 2's [cardinality question](#sre-interview-tier2) has the full maths.

---

## Tracing and OpenTelemetry

### Q5. What is a trace, and what is a span?

> **The idea:** A trace is the story of one request through your services. A span is one step in that story, with its own start and end time.

**Short answer:** A **trace** is the full path of one request through a distributed system, identified by a 16-byte **trace ID**. It is made of **spans**. Each span is one piece of work (an HTTP handler, a SQL call, sending a message).

It has a span ID, a parent span ID, a name, a **kind** (server, client, producer, consumer, internal), start and end times, attributes, events, links and a status. The parent links make the spans a tree, so you can see which step took the time and which one failed.

**Full answer:**

The comparison: a trace is a parcel's tracking history. Each span is one scan at one depot, with a time in and a time out. The tracking number is the trace ID.

"Our parcel passes five depots," says Anjali. "How many traces is that?"

"Five," says the candidate. Then they stop. "No. One parcel, so one trace. Five scans, so five spans."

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

The parts of one span:

| Field | Example | Why it matters |
|---|---|---|
| Trace ID | `4bf92f3577b34da6a3ce929d0e0e4736` | Groups every span of this checkout |
| Span ID | `00f067aa0ba902b7` | Identifies this span |
| Parent span ID | ID of the `checkout-api` client span | Builds the tree |
| Name | `POST /authorise` | A name with few different values, never the full URL with IDs |
| Kind | `SERVER` | Tells the back end how to pair client and server spans |
| Attributes | `http.response.status_code=200`, `card.scheme=visa` | What you filter and group by |
| Events | `retry.attempt` at 120 ms | Notes with a time inside the span |
| Status | `Error` with a description | Drives the failure view |
| Links | Other span contexts | For batches and many-to-one cases (Tier 2) |

In Application Insights, server spans go into `AppRequests`, and client and internal spans into `AppDependencies`. They share `OperationId` (the trace ID), and `ParentId` points to the parent span.

**What great candidates add:**
- Span **names** must have few different values: `GET /merchants/{id}`, not `GET /merchants/4411`. Put the detailed values in attributes.
- For latency, what matters is the critical path (the chain of steps that decides the total time). A slow span that runs at the same time as a slower one does not change the total.
- Span status follows rules. In OpenTelemetry's naming conventions, a 4xx on a **server** span is usually not an error (the client sent a bad request). On a **client** span it usually is.

**Red flags:**
- "A trace is a log with an ID." (It has structure: parents, timing and kind.)
- Putting IDs in span names.
- Not knowing the difference between client and server spans.

**Interviewer follow-up:** *At 3 a.m. you see a child span that starts 40 ms **before** its parent. Is the instrumentation broken?*

**Answer:** Probably not. It is clock difference between two servers. Each service stamps its own spans with its own clock, and two AKS nodes can differ by tens of milliseconds.

Some back ends correct this in the view, but the raw data still looks strange. Check that the node clocks are synchronised (NTP or chrony). When you think about latency, trust the **length** of one span (measured with one clock) more than the gaps between spans on different machines.

**Interviewer follow-up:** *The trace for a failed checkout shows every span green, yet the merchant got an error. How?*

**Answer:** There are three common reasons.

1. An exception was caught and turned into a "success" response with an error in the body. So the HTTP status was 200, and nobody set the span status.
2. The failure happened outside the traced path: at Front Door, in the browser, or in a later background step such as the webhook from `notification-worker`.
3. The span that failed was never sent (a pod stopped in the middle of a request).

Fix the first with a rule that business failures set the span status and an `error.type` attribute. Catch the second with an SLI measured at the edge.

**Interviewer follow-up:** *What is a span event, and when would you use one instead of a child span?*

**Answer:** An event is a note with a time inside a span, with no length of its own: "retry attempt 2", "cache miss", "fraud score 0.82 returned". Use an event when the thing is instant or too small to need its own timing.

Use a child span when something takes real time that you want to see on the waterfall (the timeline view). Examples are a SQL call or a call to another service. Exceptions are recorded as events (`exception`) on the span where they were thrown.

---
### Q6. What is the `traceparent` header, and what does each part mean?

> **The idea:** Services need a common way to say "this call belongs to that trace". `traceparent` is that standard header, sent from one service to the next.

**Short answer:** `traceparent` is the **W3C Trace Context** header. It carries a trace from one service to the next. It has four parts separated by dashes.
They are **version** (`00`), the 32-character hex **trace ID**, and the 16-character hex **parent ID** (the caller's span ID). The last is the 2-character hex **trace flags**, where `01` means "sampled".

Example: `00-4bf92f3577b34da6a3ce929d0e0e4736-00f067aa0ba902b7-01`. Its partner **`tracestate`** carries data for particular vendors, and the separate **`baggage`** header carries the application's own name-value pairs.

**Full answer:**

The comparison: `traceparent` is a passport stamp. The passport number (trace ID) stays the same at every border. Each stamp records which border post (parent span) you came from. The "sampled" flag says whether this traveller is on the list of people who are recorded.

```text
traceparent: 00-4bf92f3577b34da6a3ce929d0e0e4736-00f067aa0ba902b7-01
             |  |                                |                |
             |  trace ID: 16 bytes, 32 hex       parent ID:       flags: 01 = sampled
             version                             8 bytes, 16 hex
```

How it moves through a PulsePay checkout:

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

Note that the parent ID changes at every step (it is the span ID of the caller's **client** span), while the trace ID never changes.

| Header | Carries | Rules of thumb |
|---|---|---|
| `traceparent` | Version, trace ID, parent span ID, flags | Always propagate; validate the format |
| `tracestate` | Vendor name-value pairs, up to a size limit | Pass it on unchanged; do not read other vendors' entries |
| `baggage` | Application name-value pairs (`pulsepay.merchant.tier=enterprise`) | Never put personal data or secrets in it: it goes to every later service, including outside companies |

In modern .NET versions, `System.Diagnostics.Activity` uses the W3C format by default, and OpenTelemetry's default propagator (the part that writes and reads headers) is `tracecontext,baggage`. You rarely write the header yourself: instrumented HTTP clients and servers add and read it.

> 🔗 **Deep dive:** the Services track explains [W3C Trace Context as a passport stamp](#services-observability/h-w3c-trace-context-the-passport-stamp) and [what breaks propagation](#services-observability/h-what-breaks-propagation-the-usual-suspects). [Chapter 3](#sre-async-tracing) covers the hard case: queues.

**What great candidates add:**
- A trace ID or parent ID of all zeros is **invalid**. The receiver must ignore the header and start a new trace.
- The **sampled flag is only a suggestion**. Accepting it without checking from the public internet is a risk: a caller who always sends `01` forces you to record all their requests. Set up the sampler for **remote** parents separately from local ones.
- Older Application Insights SDKs used `Request-Id` and the `ai_*` headers. In week 3, PulsePay had three SDKs and two formats at once, which is one reason traces broke.

**Red flags:**
- "The trace ID changes at each service."
- Putting `merchantId` or an email address in `baggage`.
- Writing your own header names (`X-Correlation-Id`) instead of using the standard, and then wondering why tools do not connect them.

**Interviewer follow-up:** *At 3 a.m., a large merchant's system starts to send every API call with the same `traceparent`. One "trace" now has 2 million spans, and the trace view times out. What happened, and what do you do?*

**Answer:** The merchant's client is using one header value again and again, probably saved at start-up. Tonight: at `merchant-api`, stop trusting incoming trace context from that client (or from the internet in general). Start a **new trace for each request**, and record the incoming context as a **span link**, so it is not lost.

OpenTelemetry instrumentation and Front Door or API Management policies can both do this at the edge. Tomorrow: make "start a new root at the public edge, and link to the caller's context" the standard, and tell the merchant.

**Interviewer follow-up:** *A later team says their service "doesn't support traceparent". Does the trace have to break?*

**Answer:** It breaks inside their service, but you can stop it breaking around it. Your client span still records the call, with time and status, so you see that step as a closed box. If they return a response header or an ID that you can log, record it as a span attribute, so you can match by hand.

If the service is inside your company, the fix is a few lines of instrumentation. So raise it as a reliability ticket, not a favour.

---

### Q7. Explain the OpenTelemetry API, the SDK and the Collector. Why are they separate?

"Three parts, to send one number," says Vikram. "Can't a service send it directly?"

"It can," says the candidate. "With one service, I'd do that. With 40, I don't want to change the address 40 times."

> **The idea:** Your code asks for telemetry through the API, the SDK does the real work, and the Collector handles data outside your app. Each part can change without rewriting the others.

**Short answer:** The **API** is the small set of interfaces that your code and libraries call (`Tracer`, `Meter`, the log bridge). Without an SDK installed it does nothing, so libraries can safely depend on it.

The **SDK** is the working part that your **application** installs. It creates the real spans and metrics and applies **samplers**, **processors**, **views** and **exporters**. The **Collector** is a separate process.

It receives telemetry (OTLP and many other formats), processes it (batching, filtering, hiding data, tail sampling) and sends it to one or more back ends. Because they are separate, library authors add instrumentation once, app owners choose the back end, and platform teams change the routing without releasing 40 services again.

**Full answer:**

The comparison: the API is the standard electric socket. Devices (libraries) are built to fit it. The SDK is the wiring in your house, with its fuse box (sampling, batching). The Collector is the power station in between: it takes power from many houses, adjusts it and sends it to the grid you choose.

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
| Collector | Manoj, platform team | Pipelines, redaction, tail sampling, routing |

**Where the Microsoft distros fit.** A distro (distribution) is an SDK already set up for a back end. Microsoft now guides **new** .NET, Node.js and Python apps to the **Microsoft OpenTelemetry Distro** (packages `Microsoft.OpenTelemetry`, `@microsoft/opentelemetry` and `microsoft-opentelemetry`).

It can send to Azure Monitor or any OTLP endpoint; check the current docs for its general availability status. Services already on the **Azure Monitor OpenTelemetry Distro** need to do nothing. Java stays on the Azure Monitor distro's agent (version 3.7.9 at the time of writing).

The Application Insights .NET SDK 3.x is itself based on OpenTelemetry and keeps `TelemetryClient`; do not use it together with a distro in the same app. OpenCensus is retired.

A minimal Collector pipeline (shape only; check the current docs for exporter names and settings):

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

Direct OTLP ingestion into Azure Monitor is generally available, so the Collector can send OTLP straight in. The current docs give the exact endpoint and authentication setup.

> 🔗 **Deep dive:** [Chapter 2 · OpenTelemetry end to end](#sre-otel) builds PulsePay's Collector. The LLMOps track compares [the Microsoft and Azure Monitor distros](#llmops-telemetry/h-the-microsoft-opentelemetry-distro-vs-the-azure-monitor-distro).

**What great candidates add:**
- `memory_limiter` goes **first** in the list of processors, and `batch` near the end. Then the Collector drops some load before it runs out of memory.
- Agent and gateway: run a Collector as a DaemonSet on each node (a short network hop, host details). It sends to a gateway Deployment (central rules, tail sampling, passwords in one place).
- You do not *need* a Collector to start: an SDK can send straight to Azure Monitor. You add one when you need central removal of sensitive data, several back ends, tail sampling, or to keep back end passwords out of 40 services.

**Red flags:**
- "OpenTelemetry is a backend." (It is a standard and a set of tools. The back end is Application Insights, Prometheus, or whatever you choose.)
- Library code that depends on the SDK instead of the API.
- A Collector with no memory limiter.

**Interviewer follow-up:** *It's 3 a.m. The gateway Collector is OOM-killing (stopped for using too much memory) every few minutes. What happens to telemetry, and what do you do?*

**Answer:** While it restarts, the SDK exporters retry with growing waits and keep data in a limited queue in memory. When the queue is full, they **drop** data. So you are losing telemetry, but the applications keep working, which is the right way to fail. Tonight:

- make the gateway bigger with more copies (replicas) behind the Service;
- confirm that `memory_limiter` is configured and first in every pipeline;
- check what changed: usually a spike in span volume (a retry storm) or a tail-sampling buffer sized for normal traffic.

Do not "fix" it by setting sampling to 100% somewhere else. Afterwards, add an alert on the Collector's own metrics for refused and dropped spans, so you know when you cannot see.

**Interviewer follow-up:** *A team asks to call the Application Insights `TelemetryClient` directly and also add the distro "to be safe". What do you say?*

**Answer:** Choose one. With the 3.x .NET SDK, `TelemetryClient` already runs on OpenTelemetry. Adding a distro too gives you two pipelines that can send data twice or fight over settings.

If they start from nothing, use the distro and the OpenTelemetry API for custom telemetry. If they have a lot of `TelemetryClient` code, upgrade to SDK 3.x and stay there.

**Interviewer follow-up:** *Why does the API do nothing without an SDK? Isn't that dangerous?*

**Answer:** It is on purpose. A library, such as a Service Bus client, can always call the API. If the application never installs an SDK, those calls do almost nothing and cost almost nothing.

That is why every library can add instrumentation without forcing a telemetry package on its users. The danger is the opposite case: an app that *thinks* it has instrumentation but never registered the SDK, or registered it after the first spans were created.

Check at start-up that the tracer provider is real, and alert on "service sends zero spans".

---

## SLO foundations

### Q8. What is the difference between an SLI, an SLO and an SLA?

> **The idea:** The first is a measurement, the second is your internal target for it, and the third is a promise to a customer with a penalty. Keep the target stricter than the promise.

**Short answer:**

- An **SLI** (service level indicator) is a measure of what users experience, usually a ratio: good events divided by valid events. An example is "checkouts that succeeded in under 800 ms, divided by all valid checkout attempts".
- An **SLO** (objective) is the target for that SLI over a period: "99.9% over 30 days".
- An **SLA** (agreement) is a **contract** with a customer. It promises a level and states a penalty, such as service credits (money back).

The SLO is an internal engineering target and should be **stricter** than any SLA, so that you notice and act before you owe anyone money. For example, an SLO of 99.9% is missed after 43.2 bad minutes in 30 days. An SLA of 99.5% leaves you 216.

**Full answer:**

The comparison: the SLI is what your car's speed meter shows. The SLO is the speed you aim to drive. The SLA is the speed limit: if you break it, you pay a fine.

| | SLI | SLO | SLA |
|---|---|---|---|
| **What** | A measurement | A target | A contract |
| **Owner** | Engineering | Engineering with Product | Legal and Sales, informed by engineering |
| **PulsePay checkout** | Good checkouts / valid checkouts | 99.9% availability per 30 days, p99 under 800 ms | Whatever Sales signs, ideally less strict than the SLO |
| **When it is missed** | It is only a number | The error budget rules start | Service credits, angry merchants, maybe questions from regulators |

"Sales promised 99.99%," says Divya. "So we have an SLO, don't we?"

"You have a promise," says the candidate. "Did you keep it last month?" Nobody in the room can say.

PulsePay's problem in month 2 was the SLA. Sales had promised merchants **99.99%**. That is 4.32 minutes of downtime a month. The week 1 blackout alone was 45 minutes, ten times more. And engineering had no SLO at all, so nobody could tell whether the promise was kept. You fixed it in this order:

```mermaid
flowchart LR
  A["Define the SLI<br/>good and valid checkouts<br/>measured at the edge"] --> B["Backfill 30 days<br/>actual: 99.82%"]
  B --> C["Set the SLO<br/>99.9% per 30 days<br/>p99 under 800 ms"]
  C --> D["Agree the error budget policy<br/>Product and Ops sign it"]
  D --> E["Renegotiate the SLA<br/>looser than the SLO<br/>with service credits"]
```

**Defining "valid" and "good".** For checkout:

- **Valid:** every checkout API call, except client errors that are the caller's fault (a 400 for a badly formed request, a 401 for a bad key). A 429 from PulsePay's own rate limiter needs judgement: if PulsePay slowed down a real merchant, count it as bad.
- **Good:** a 2xx response, or a correct decline, returned in under 800 ms. (A card declined by the card's bank is a *successful* checkout from PulsePay's point of view.)

> 🔗 **Deep dive:** [Chapter 4 · SLIs, SLOs, SLAs and error budgets](#sre-slos) builds all of PulsePay's SLOs. The Messaging track shows [SLOs for a messaging system](#messaging-operations/h-slos-for-a-messaging-system).

**What great candidates add:**
- Measure the SLI as close to the user as you can. Use edge (Front Door) logs or data from the user's device, not only server spans. A server that is down writes no spans at all.
- An SLO should be a little better than what users need, and about what you can already reach. Setting 99.99% because it sounds good only means an error budget that is always empty.
- It does not make sense for your SLA to be higher than the combined SLAs of your dependencies. The Azure track shows [the composite SLA maths](#az-bcdr/h-composite-slas-the-maths-every-architect-must-do-by-hand).

**Red flags:**
- "Our SLO is 100%."
- "SLA and SLO are the same thing."
- An SLI based on CPU, uptime pings or "the pod is running".

**Interviewer follow-up:** *At 3 a.m., the card network declines 30% of payments because of an outage at a card-issuing bank. PulsePay returns correct decline answers quickly. Is your SLO burning?*

**Answer:** By the definition above, no. PulsePay works correctly, and the declines are the bank's answer. But merchants are losing sales, and they will call.

This is why you also watch a **business** signal (approval rate by card scheme and issuing bank) with its own alert. Also run the incident process for harm that you do not own. Messages to customers still matter.

An SLO is not the only reason to open an incident.

**Interviewer follow-up:** *Divya asks: "If our SLO is 99.9%, why not promise merchants 99.9% in the SLA too?"*

**Answer:** Because then, the first time you miss the SLO, you also owe credits, with no early warning. Set the SLA lower (say 99.5% with credits). Then the SLO warns you first, and the error budget rules have time to work before money is paid.

Also, write down how the SLA is measured: whose clock, which endpoints, what is left out. Unclear SLAs become arguments.

---

### Q9. Why do SREs use percentiles instead of averages for latency?

> **The idea:** An average mixes fast and very slow requests into one number. A percentile shows what the slowest users really waited.

**Short answer:** Averages hide the tail (the slowest requests). Latency is not spread evenly: most requests are fast and a few are very slow, and the slow ones are the users who leave checkout. PulsePay's **average was 120 ms, while p99 was about 4 seconds**. 1.5 in 100 shoppers waited about 4 seconds, and the average looked healthy.

Percentiles tell you what the slowest X% experienced. Use p50 for the typical experience and p95 or p99 for the tail, and set SLOs on the tail.

**Full answer:**

The comparison: a bus is on time on 99 days out of 100 and four hours late on the 100th. Its average delay is under three minutes. Nobody who was on the 100th bus says it was "about three minutes late".

The worked numbers from month 2, for a sample of 10,000 checkouts:

| Share of checkouts | Latency |
|---|---|
| 88.5% | 50 ms, fast cache hits |
| 10% | 150 ms |
| 1.5% | about 4,050 ms (a cache miss during a Redis failover, plus a lock wait) |

- Average = (8,850 × 50 + 1,000 × 150 + 150 × 4,050) ÷ 10,000 = 1,200,000 ÷ 10,000 = **120 ms**.
- p50 = 50 ms.
- p99 = **about 4 s**.
- Share under 800 ms = 98.5%, below the latency target of 99%.

The average dashboard said "fine". One and a half shoppers in a hundred watched a loading circle.

```mermaid
pie showData
  title Where checkout time went in month 2, percent of total wait
  "88.5% of checkouts at 50 ms" : 37
  "10% of checkouts at 150 ms" : 12
  "1.5% of checkouts at about 4 s" : 51
```

That 1.5% of requests made up about half of all the time that shoppers spent waiting (607,500 of 1,200,000 ms).

**Fan-out makes the slow tail everyone's problem.** (Fan-out means calling many services at once.) A checkout page that calls 10 services at the same time waits for the slowest one.
Say each service has a 1% chance of a slow answer. The chance that **at least one** is slow is 1 − 0.99¹⁰ ≈ **9.6%**. Your p99 becomes the page's p90.

**What great candidates add:**
- You **cannot average percentiles**: the average of five pods' p99 values is not the service's p99. Combine histograms (bucket counts) or digests, then calculate the percentile.
- Percentiles need enough data. With 100 requests in a 5-minute bin, p99 is just the single slowest request, so it jumps around. Use longer periods, or an SLI of "share under the limit", for services with little traffic.
- For SLOs, "99% of requests under 800 ms" (a ratio) is usually better than "p99 under 800 ms" (a percentile). Ratios can be added across time periods and give you an error budget directly.

**Red flags:**
- "Average latency is our main KPI."
- Averaging p99s across pods or regions.
- Reporting p99.9 on a service that gets 50 requests an hour.

**Interviewer follow-up:** *It's 3 a.m. p99 jumps from 600 ms to 3 s, but p50 does not move and the request rate is normal. Where do you look?*

**Answer:** When only the slow tail changes and the middle stays the same, only **some** requests are slow, not the whole service. Split the slow requests by everything you have: route, card scheme, region, pod, dependency, merchant tier. Common causes:

- one pod on a bad node;
- one dependency with a timeout and retry pattern (the classic jump of "exactly 3 seconds");
- waiting for a lock on one busy row;
- garbage-collection (memory clean-up) pauses.

In KQL, filter `AppRequests` to `DurationMs > 2000` and `summarize count() by` each value. The one that holds most of the slow requests is your best lead. Tier 3 works through this case in full.

**Interviewer follow-up:** *Why does the slowest bump sit at almost exactly 3,000 ms?*

**Answer:** Very round numbers in latency are almost always **timeouts**: a 3-second client timeout followed by a retry that succeeds. The request is not slow; it waits for a timer. Find which client has a 3-second timeout (for example, the `fraud-svc` client in `checkout-api`), and look at what the dependency does when it does not answer.

The fix may be a shorter timeout with a hedge (a second copy of the request), a circuit breaker, or fixing the dependency. The [Design Patterns resilience chapter](#dp-resilience) covers the choices.

---

### Q10. Walk me through error budget maths for PulsePay's checkout SLO.

> **The idea:** The budget is the share of failure the target allows. Turn that share into minutes or into a number of requests, then see how much an incident used.

**Short answer:** The error budget is **1 − SLO**. For 99.9% over 30 days, that is 0.1% of the time: 30 × 24 × 60 × 0.001 = **43.2 minutes** of full outage. If the SLO counts requests, it is 0.1% of requests.

With 30 million checkout requests in 30 days (illustrative, about 1 million a day), **30,000 failed checkouts** are allowed.

Partial outages use budget in proportion: 30 minutes at 10% errors costs about 3 minutes of budget. The week 1 blackout (45 minutes, about half of checkout attempts failing) alone used **104%** of a month's budget when counted as bad minutes. Counted by requests it was much more: about 170,000 failed attempts against 30,000.

**Full answer:**

The comparison: the error budget is a monthly data limit on a phone plan. You can use it for anything (risky deploys, experiments, moving systems), but when it is gone, you stop streaming video.

The standard table, per 30 days:

| SLO | Error budget | Minutes of full outage per 30 days | Failed requests allowed per 1,000,000 |
|---|---|---|---|
| 99% | 1% | 432 (7.2 hours) | 10,000 |
| 99.5% | 0.5% | 216 (3.6 hours) | 5,000 |
| **99.9% (checkout)** | 0.1% | **43.2** | 1,000 |
| 99.95% | 0.05% | 21.6 | 500 |
| 99.99% | 0.01% | 4.32 | 100 |

Each extra nine makes the budget ten times smaller. That is why the sales team's promise of 99.99% was so dangerous: 4.32 minutes is shorter than most rollbacks.

"So I may break the checkout for 43 minutes every month?" asks Pankaj.

"You may," says the candidate. "And if only one payment in ten fails, it even lasts 432 minutes. But then you have nothing left for the next release."

**Time-based and request-based.** Time-based ("the service was up for 99.9% of minutes") is easy to explain, but it treats 3 a.m. and Black Friday as equal. Request-based ("99.9% of checkouts succeeded") gives weight by real traffic, so an outage at a busy time costs more budget than one at 3 a.m.

PulsePay uses request-based SLOs, and changes them into minutes only to explain them.

**Worked partial outage.** In month 3, a change to a `fraud-svc` timeout made about 2% of checkouts fail from Monday 09:20 to Thursday 11:40, which is 74 hours:

- Burn rate (how many times faster than allowed the budget is used): 2% ÷ 0.1% = **20**.
- Budget used: 20 × 74 ÷ 720 ≈ **2.06**, about 206% of the month's budget. In comparison, a 30-minute problem at 10% errors costs 30 × 0.10 = 3 minutes of budget, about 6.9% of 43.2 minutes.

**Payouts.** The payouts SLO is that 99.5% of payouts complete within 15 minutes, so the budget is 0.5%. With about 400,000 payouts per 30 days (illustrative), up to **2,000** payouts can be late or failed before the SLO is broken.

```mermaid
flowchart LR
  A["Budget at month start<br/>43.2 minutes"] --> B["Week 1 blackout<br/>45 minutes used"]
  B --> C["Budget at minus 1.8 minutes<br/>SLO already breached"]
  C --> D["Error budget policy<br/>feature freeze on checkout path"]
  D --> E["Reliability work<br/>canary and config validation"]
```

> 🔗 **Deep dive:** [Chapter 4](#sre-slos) covers budgets and the rules for them, and [Chapter 5](#sre-burn-rate) turns them into alerts.

**What great candidates add:**
- Use a **rolling** (moving) 30-day window for decisions and alerts, and a calendar month only for reports. A reset on the 1st of each month lets teams "spend" the whole budget again in one day.
- Planned maintenance counts against the budget if users feel it. If it does not count, people plan outages and call them maintenance.
- The budget is a **tool for decisions**. It turns "Product against Operations" into "we have 18 minutes left this month; is this deploy worth the risk?". Tier 2 covers the [error budget policy](#sre-interview-tier2).

**Red flags:**
- Getting the minutes wrong by a factor of ten.
- "We've never used our error budget, so we're doing great." (You may be releasing too slowly, or have an SLO that nobody measures.)
- Treating a used-up budget as a punishment instead of a signal to start reliability work.

**Interviewer follow-up:** *At 3 a.m., on day 29, you have used 95% of the budget and a fix for a small bug is ready. Release now or wait?*

**Answer:** Usually wait until morning. The budget is not the only reason. Releasing at 3 a.m., with a tired on-call engineer and 5% of budget left, is risky. There is little gain for a small bug.

If the bug causes errors that use budget, the answer changes: the fix *saves* budget, so release it with a canary and a rollback ready. The budget tells you how much risk you can accept.

**Interviewer follow-up:** *Pankaj asks why the budget isn't zero. "Why allow any failures at all?"*

**Answer:** Because 100% is impossible, and trying to reach it is expensive. Every extra nine costs more spare systems, more process and slower delivery, while users cannot tell 99.99% from 99.999% through their own weak Wi-Fi.

A budget honestly says that some failure is acceptable, so you can use it on purpose to release changes. Without it, the only safe rule is never to change anything. That is the deploy freeze he wanted, and freezes make each later release bigger and riskier.

---

## KQL basics

### Q11. Write a KQL query that shows the error rate for `checkout-api` over the last day in 5-minute bins. Explain each operator.

> **The idea:** Work in order: keep the rows you need, group them into time slots, then divide failures by the total. Each step passes its result to the next.

**Short answer:** Filter with `where` (time first), group and count with `summarize` `by bin(TimeGenerated, 5m)`, then calculate the ratio with `extend`:

```kusto
AppRequests
| where TimeGenerated > ago(1d)
| where AppRoleName == "checkout-api"
| summarize Total = count(), Failed = countif(Success == false) by bin(TimeGenerated, 5m)
| extend ErrorRatePct = round(100.0 * Failed / Total, 2)
| order by TimeGenerated asc
| render timechart
```

`where` filters rows. `summarize` turns rows into groups with totals. `bin()` rounds each time down to the start of its 5-minute group, so rows are grouped by time.

**Full answer:**

The comparison: KQL is a factory conveyor belt. Data enters at the top (the table), and each `|` passes it to the next machine. One machine throws rows away, the next counts them, the next adds a column.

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
| `where TimeGenerated > ago(1d)` | Keeps rows from the last 24 hours | Put the time filter **first**: it lets the engine skip whole blocks of data |
| `where AppRoleName == "checkout-api"` | Keeps one service | `==` is case-sensitive; `=~` is case-insensitive |
| `summarize ... by bin(TimeGenerated, 5m)` | One output row per 5-minute bucket | Empty buckets produce **no row**, not a zero |
| `count()`, `countif()` | Total rows, rows matching a condition | Counts **records**; with sampling, use `sum(ItemCount)` |
| `extend` | Adds a computed column | `100.0 *` forces a real number; `100 *` with integers gives integer division |
| `render timechart` | Draws a chart in the portal | Ignored by alert rules and APIs |

**The integer division trap.** `Failed / Total` with two `long` (whole number) values gives 0 for any rate under 100%. Multiply by `100.0` first, or convert with `todouble()`.

**The missing bin trap.** Suppose `checkout-api` got **no** requests for 10 minutes (it was down and Front Door returned errors). Then `summarize` gives no rows for those bins, and the chart draws a straight line over the gap.

Kiran points at the straight line. "What happened here?"

"Nothing," says the candidate.

"For ten minutes, nobody bought anything?"

The candidate looks again. "Or nobody was there to count."

A total outage can look like a quiet time. Use `make-series` (Tier 2) to fill gaps with zeros, and also measure availability at the edge.

**Sampling.** Application Insights sampling stores some records with an `ItemCount` greater than 1, meaning "this row represents N requests". If sampling is on, use `sum(ItemCount)` and `sumif(ItemCount, Success == false)` instead of `count()` and `countif()`.

> 🔗 **Deep dive:** [Chapter 7 · KQL for production forensics](#sre-kql) goes from these basics to joins, `make-series` and anomaly detection. The [cheat sheet](#sre-cheatsheet) has 30+ snippets sorted by task.

**What great candidates add:**
- How you define "failed" matters more than the syntax. `Success == false` follows the SDK's rule (usually 5xx and some 4xx). For an SLI you may want your own clear rule: `toint(ResultCode) >= 500 or toint(ResultCode) == 429`. Note that `ResultCode` is a **string** (text).
- `bin()` uses fixed limits, so 5-minute bins start at :00, :05 and so on, whenever you run the query. The first and last bins of the range are usually not complete. Ignore them, or cut them with `where TimeGenerated < bin(now(), 5m)`.
- Know both table designs. Workspace-based tables use `AppRequests` with `DurationMs`, `AppRoleName` and `OperationId`. The classic Application Insights design uses `requests` with `duration`, `cloud_RoleName` and `operation_Id`. You still see the classic one in older queries and docs.

**Red flags:**
- No time filter, or the time filter at the end.
- Integer division producing a flat zero error rate.
- Not knowing that `summarize` drops empty groups.

**Interviewer follow-up:** *At 3 a.m., your query shows a 0% error rate for the last 15 minutes, but merchants are on the phone saying checkout is down. How can both be true?*

**Answer:** In several ways, and the query alone cannot tell them apart.

1. **Ingestion delay**: telemetry can arrive minutes late, so the last few bins are not complete. Compare `ingestion_time()` with `TimeGenerated`.
2. **No rows**: if `checkout-api` is down or cannot be reached, it writes nothing, so there are no failures to count. Look at `Total`, which will have dropped sharply.
3. The failure is in front of the service (Front Door, DNS, a certificate) and never reaches it. Query the Front Door access logs.

The lesson: an error **rate** query needs a **volume** check next to it, and availability must be measured at the edge.

**Interviewer follow-up:** *How would you change the query to show the top three failing result codes per 5 minutes?*

**Answer:** Group by bin **and** result code, then keep the top three in each bin:

```kusto
AppRequests
| where TimeGenerated > ago(1d) and AppRoleName == "checkout-api" and Success == false
| summarize Failed = sum(ItemCount) by bin(TimeGenerated, 5m), ResultCode
| partition hint.strategy=native by TimeGenerated (top 3 by Failed desc)
```

For a chart, a simpler choice is `summarize ... by bin(TimeGenerated, 5m), ResultCode | render timechart`. It draws one line per code, which is fine when there are only a few codes.

---
### Q12. How do you calculate latency percentiles in KQL, and what are the pitfalls?

> **The idea:** KQL has built-in percentile functions, so the syntax is easy. The hard part is knowing when the number can mislead, such as with sampled data or little traffic.

**Short answer:** Use `percentile(DurationMs, 99)` for one value or `percentiles(DurationMs, 50, 95, 99)` for several, inside a `summarize`. KQL's percentile functions give **estimates** (based on a method called T-Digest), accurate enough for operations. The traps:

- you cannot average percentiles across bins or services;
- sampled data needs weights (`percentilesw` with `ItemCount`);
- bins with little traffic make p99 jump around;
- to check an SLO, a ratio such as "share under 800 ms" is usually better than a percentile.

**Full answer:**

The p50, p95 and p99 latency for checkout, per 5 minutes:

```kusto
AppRequests
| where TimeGenerated > ago(6h) and AppRoleName == "checkout-api"
| summarize percentiles(DurationMs, 50, 95, 99), Requests = sum(ItemCount)
    by bin(TimeGenerated, 5m)
| render timechart
```

The output columns are named `percentile_DurationMs_50`, `percentile_DurationMs_95` and `percentile_DurationMs_99`. Rename them with `project-rename`, or name them directly: `summarize (p50, p95, p99) = percentiles(DurationMs, 50, 95, 99)`.

The choice that suits SLOs better is the share of checkouts under the 800 ms limit:

```kusto
AppRequests
| where TimeGenerated > ago(30d) and AppRoleName == "checkout-api"
| summarize Fast = sumif(ItemCount, DurationMs < 800), Total = sum(ItemCount)
| extend FastPct = round(100.0 * Fast / Total, 3)
```

Why the ratio is often better: you can add it up. You can add `Fast` and `Total` over any time or any set of services and get a correct answer. For example, 90 of 100 and then 300 of 300 make 390 of 400, so 97.5%. You cannot add percentiles.

**Combining percentiles correctly.** If you need a daily p99 from data summarised per hour, store a **digest** (a compact summary of the spread), not the percentile:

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

**Sampling.** With Application Insights sampling, each kept record represents `ItemCount` requests. Plain `percentiles()` treats every record as equal. That is fine if all records are sampled at the same rate. If the rates differ (for example, a rate-limited sampler keeps a bigger share of quiet routes), use the weighted form `percentilesw(DurationMs, ItemCount, 50, 95, 99)`.

**What great candidates add:**
- Percentile accuracy differs: T-Digest is most accurate at the ends (p99, p99.9), where you care most.
- Always show the **count** next to a percentile. A p99 from 40 requests is about the second-slowest request, so it jumps a lot.
- Split the data before you summarise. A p99 for the whole service can hide one route at 5 s, because the busy fast route is most of the data. Percentiles **by route** are often the real answer.

**Red flags:**
- `avg(percentile_DurationMs_99)` anywhere.
- A latency SLO dashboard with no request counts.
- Thinking KQL percentiles are exact.

**Interviewer follow-up:** *At 3 a.m., p99 for `checkout-api` reads 12 seconds, but nobody has complained. What do you check before you wake anyone?*

**Answer:** Two things.

- **Volume**: say there were 30 requests in that bin. Then the "p99" is one request, maybe a health probe or a merchant's batch job with a very large body.
- **What the slow requests are**: filter `DurationMs > 5000` and look at the route, the caller and the result code. Long admin exports or a replay of webhooks can run on the same service without being checkout traffic.

If it is a few unusual requests, make a ticket, not a page. If the 12 seconds is real checkout traffic, the ratio SLI will be moving too.

**Interviewer follow-up:** *Why do the p99 from Application Insights and the p99 from managed Prometheus disagree for the same service?*

**Answer:** They measure in different ways. Application Insights calculates the percentile from single (maybe sampled) request records. Prometheus estimates it from **histogram buckets** with `histogram_quantile`, which assumes values are evenly spread inside a bucket.

So if the true p99 is 640 ms and the bucket is 500 to 750, Prometheus may say 720. They may also measure at different points (the server's middleware or the instrumentation library) and use different time windows.

Choose one source of truth for each SLO, write it down, and use the other only to compare.

---

## Alerting and incidents

### Q13. Explain the RED and USE methods. When do you use each?

> **The idea:** One checklist looks at services that handle requests, and the other looks at resources under them. The first finds what users feel, and the second helps explain it.

**Short answer:**

- **RED** (Rate, Errors, Duration) is for **services that handle requests**: how many requests per second, how many fail, how long they take. It describes what users feel.
- **USE** (Utilisation, Saturation, Errors) is for **resources**: CPU, memory, disks, connection pools, queues. How busy is it, how much work is waiting, is it failing?

Use RED at the front of every service to notice problems, and USE on the resources underneath to explain them. For example, a pool with 20 connections is "100% used" with 1 request in the line, and also with 500. Only saturation sees the line. Google's **four golden signals** (latency, traffic, errors, saturation) are almost the same as RED plus saturation.

The comparison: RED is how customers experience a restaurant (how many are served, how many send food back, how long they wait). USE is the kitchen (how busy the cooks are, how long the line of orders is, whether the oven has broken).

| Method | Signals | Applies to | PulsePay examples |
|---|---|---|---|
| **RED** | Rate, Errors, Duration | Services that handle requests or messages | `checkout-api` requests per second, failure ratio, p99 latency |
| **USE** | Utilisation, Saturation, Errors | Resources with a fixed limit | SQL connection pool in use, threads waiting for a connection, connection errors |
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

**Background services are a bit different.** `payout-worker` does not serve HTTP requests; it processes messages from the `payouts` queue. RED still applies (messages processed per second, failures, processing time). But the signal that users feel is **lag** (delay): the age of the oldest message not yet processed, and the total time from "payout requested" to "payout completed".

That is exactly what the payouts SLO (99.5% within 15 minutes) measures.

> 🔗 **Deep dive:** the Messaging track covers [the four shapes of consumer lag](#messaging-operations/h-consumer-lag-four-shapes-four-different-fixes). [Chapter 1](#sre-pillars) builds PulsePay's RED dashboards.

**What great candidates add:**
- Saturation warns **early**: a connection pool at 100% with threads waiting predicts a latency jump before it happens. Utilisation alone does not: 90% CPU can be completely healthy.
- Errors are in both methods for different reasons: request errors in RED, resource errors (failed disk writes, refused connections) in USE.
- On AKS, CPU **throttling** (slowing a pod because of its CPU limit) is a saturation signal that utilisation hides. A pod can be at 40% average CPU and still be throttled in every 100 ms period.

**Red flags:**
- Paging on USE metrics ("CPU over 80%") with no user-impact signal.
- No saturation signal for connection pools or queues.
- Treating a worker that reads a queue like an HTTP service, and ignoring lag.

**Interviewer follow-up:** *It's 3 a.m. RED on `payments-svc` shows p99 up from 400 ms to 3 s. USE shows CPU at 25%, memory fine, no errors. What resource would you check next?*

**Answer:** Something where requests **wait in line** without using CPU:

- the SQL connection pool (threads waiting for a connection);
- the outgoing HTTP connection pool to `fraud-svc` or the card network;
- too few free threads, because code blocks while waiting for async work;
- locks in Azure SQL.

All of these make requests wait while the CPU does nothing. The trace waterfall shows where the waiting is. A big gap before a SQL span starts means waiting for a connection. A long SQL span points at the database (see [database concurrency and locking](#db-concurrency)).

**Interviewer follow-up:** *Which method do you use for the Service Bus namespace itself?*

**Answer:** USE, from outside. Utilisation is throughput compared with the tier's capacity (for Premium, messaging units). Saturation is throttling by the server and a growing number of active messages.

Errors are server errors and dead-lettered messages. Then use RED on the senders and receivers on each side. The namespace is a resource; the services around it handle the requests.

---

### Q14. What is the difference between a health check and an SLI?

> **The idea:** A health check tells a machine whether a process can serve. An SLI tells people whether users are really getting good results.

**Short answer:** A **health check** is a yes-or-no test from inside ("can this process serve?"). **Machines** use it: Kubernetes liveness and readiness probes, load balancer probes, Front Door origin health. An **SLI** is a ratio of good user events to valid ones, measured from the user's side over time.

**People** use it to judge how good the service is. A health check can be green while the SLI falls sharply. This is exactly what happened in PulsePay's week 1 blackout: every pod answered `/healthz` with 200, while about half of the checkouts failed.

**Full answer:**

The comparison: a health check is a pilot's checklist before the flight: are the engines on? An SLI is the share of passengers who arrive on time. The checklist can pass every morning while half the flights land late.

| | Health check | SLI |
|---|---|---|
| **Question** | Should this instance get traffic, or be restarted? | What share of users got a good experience? |
| **Consumer** | Kubernetes, Front Door, load balancers | SREs, product, the error budget |
| **Shape** | Up or down, per instance, now | Ratio, per service, over a window |
| **Measured from** | Inside the cluster or the edge | As close to the user as possible |
| **How it fails** | Too simple: green while broken; too deep: restarts that spread | Too far from the user: misses failures at the edge |

Why week 1's health checks were wrong: `/healthz` of `payments-svc` returned 200 if the process was running. Amit's settings change cut the limit of acquirer connections from 200 to 4 per pod. This only harmed real authorisation calls.

They waited for a connection until `checkout-api` stopped waiting after 10 seconds. The process was healthy. The product was down.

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

"Then the health check must also call the bank," says Vikram.

"And when the bank is slow for one minute?" asks the candidate.

Vikram thinks about it. "Then Kubernetes restarts all my pods."

The fix is not "make the health check deeper". That turns a partial outage into a total one, and a probe that calls the database does the same. The fix is to keep probes simple and honest, and alert on the SLI.

> 🔗 **Deep dive:** the Kubernetes track explains [probes as three questions with three consequences](#k8s-pod-lifecycle/h-probes-three-questions-three-consequences).
> It also explains [why a liveness probe that checks the database takes the whole cluster down](#k8s-pod-lifecycle).

**What great candidates add:**
- **Synthetic checks** (automatic fake user tests) are between the two. A scripted test checkout runs every minute from outside. Use Application Insights standard availability tests, or a small job behind Front Door. It is a health signal from outside that catches edge and DNS failures that server SLIs miss.
- A readiness probe can be a little deeper than a liveness probe. "I've loaded my config and filled my cache" is a fair readiness test. "My database is up" usually is not.
- Health endpoints are also a security risk: do not show dependency details or versions to the public.

**Red flags:**
- "Our uptime is 100% because the health checks never failed."
- Liveness probes that check downstream dependencies.
- Using probe success as the SLO's SLI.

**Interviewer follow-up:** *At 3 a.m., Azure SQL has a 90-second failover. Your readiness probe checks the database. What happens to `payments-svc`, and is that what you want?*

**Answer:** Every pod fails readiness within a few checks. Kubernetes removes all of them from the Service's list of endpoints. Callers get connection errors instead of database errors, which they could have retried. A 90-second problem becomes a full outage, and then a slow return as pods become ready again.

Usually you do not want that. It is better if readiness checks only local state, the app handles database errors with retries and a circuit breaker, and the SLI shows the real harm. Removing pods from service makes sense only when *this* pod is broken and others are not.

**Interviewer follow-up:** *Vikram wants a single "health" light on the exec dashboard. What do you put behind it?*

**Answer:** The SLOs, not probes.

- **Green**: every important SLO (checkout availability and latency, payout completion) is within budget and not burning fast.
- **Amber**: any SLO is burning fast enough for a ticket.
- **Red**: any SLO is burning fast enough to page, or has no budget left.

Each light should link to the SLO view. A light based on health checks would have been green during the blackout, which is the one thing it must never do.

---

### Q15. What makes a good alert?

> **The idea:** An alert interrupts a person, so it must be worth it. Someone should need to act now, because users are affected.

**Short answer:** A good alert is:

- **actionable**: someone must do something now;
- **urgent**: it cannot wait for business hours;
- **about users**: it shows a symptom that users feel, ideally an SLO burning;
- **owned**: it goes to the right team with a link to a runbook.

Everything else should be a ticket, a dashboard, or deleted. Page on symptoms, not causes. Also measure the alerting system itself: pages per shift, and the share of pages that led to action.

**Full answer:**

The comparison: an alert is a fire alarm. A good one sounds when there is a fire and tells you which floor. A bad one sounds every time someone makes toast. After a week everyone ignores it, including on the night of a real fire.

PulsePay in month 3 had **400 Slack alerts a night**. They were CPU over 80%, single pod restarts, disk at 70%, and a jump in 4xx errors from one merchant's broken system. Anjali muted the channel to sleep.

"400 messages in one night," says Anjali. "How many of them would you read?"

"The first ten," says the candidate. "Then I'd mute the channel."

"So did I," says Anjali. "Now tell me how we make sure that nobody has to."

In the same week, a slow **2% error leak** on checkout ran for three days. The only error alert used a fixed limit of "over 5% for 10 minutes".
On a 99.9% SLO, a 2% error rate uses the budget 20 times faster than is safe. The whole month's budget would be gone in about a day and a half. Nobody was paged.

The test that every alert must pass:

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
| Card authorisation success under 85% for card scheme B for 10 minutes | Any exception written to a log |
| Has a runbook link, a dashboard link and an owner | Goes to a shared Slack channel nobody owns |

After the clean-up, PulsePay went from 400 messages a night and 212 alert rules to 31 rules and about 4 pages per on-call week, each with a runbook. The full method, multi-window burn-rate alerts, is in [Tier 2](#sre-interview-tier2) and [Chapter 5](#sre-burn-rate).

> **War story:** in the first week after the clean-up, a burn-rate alert on `payouts` paged Anjali at 02:40. It was real. A certificate on PulsePay's side of the bank connector had expired, so payouts were failing completely. Her comment in the team review: "It's the first page in a year where I believed it before I opened it."

**What great candidates add:**
- Track **alert precision**: of the pages in the last month, how many needed action? If it is below about half, the on-call engineer starts to ignore them. The Google SRE book says, in general, that an on-call shift should see only a couple of incidents, so each gets proper attention and a follow-up.
- **Review** every page: did it need action, was the runbook right, should the limit change? A weekly alert review is cheap and keeps the noise low.
- Alerts based on causes are not forbidden; they become **tickets**. "Disk will fill in 4 days" is a very good ticket and a very bad page.

**Red flags:**
- "We alert on everything, just in case."
- Alerts that go to a channel instead of a person or an on-call group.
- No runbooks, or runbooks that say "investigate".

**Interviewer follow-up:** *It's 3 a.m. and you get paged by a burn-rate alert. By the time you open the laptop, the error rate is back to normal. Close it and sleep?*

**Answer:** Check one thing first: is it really over? With a multi-window alert, the short window recovering means the problem has stopped for now. Look for the cause (a release, a short dependency problem, a node being emptied) with two queries.

If there is a clear, harmless cause, write it in the alert's ticket and sleep. If there is no explanation, leave a ticket for the morning with the time range and the queries. Unexplained problems that come back are how slow leaks start.

Do not close it without a note: the alert review needs the record.

**Interviewer follow-up:** *Pankaj wants every alert to go to both the team channel and his phone "for visibility". What do you say?*

**Answer:** Give him information, not pages. A daily or weekly SLO summary and a dashboard show him trends without waking him for every small problem. Pages should go to the people who can act, on a schedule.

If the Head of Operations is paged for everything, two things happen: he stops reading them, and engineers start to wait for his decision instead of acting. The incident process should tell him when a SEV1 is declared, which is a different and much rarer event.

**Interviewer follow-up:** *A team says their service is too new to define an SLO, so they want threshold alerts for now. Fair?*

**Answer:** It is fair for a short time, with conditions. Choose limits on symptoms (error ratio, latency at the edge), not on resources. Make them tickets, not pages, unless the harm is serious.

And put a date in the calendar, say in four weeks, to replace them with an SLO and burn-rate alerts when you have normal-level data. Temporary alerts that nobody owns are how PulsePay reached 400 a night.

---

### Q16. How would you set up incident severity levels for PulsePay?

> **The idea:** Severity is a shared label for how much harm is happening. Base it on the effect on customers and the business, and attach actions to each level.

**Short answer:** Define three to five levels by the **harm to customers and the business**, not by the cause or by how frightening the logs look. For each level, say who is paged, who leads, how often you update the status page and who must be told.

Declare a severity early, and change it freely as you learn more. For example, a SEV1 at 10:05 may be a SEV2 at 10:20, and nobody has to say sorry. A simple PulsePay scale:

- **SEV1**: checkout or payouts widely down, or money or data at risk;
- **SEV2**: a serious partial problem (one card scheme, one region, a fast SLO burn);
- **SEV3**: small harm or one merchant affected, with another way to do it;
- **SEV4**: no harm to customers.

**Full answer:**

The comparison: the colours that a hospital uses to sort patients. The nurse does not need to know the illness to decide that a patient who is not breathing goes before one with a hurt ankle. Severity is sorting, not finding the cause.

An example PulsePay matrix (the response times are choices of policy, not rules of the industry):

| Severity | Impact examples | Response | Roles | Status page |
|---|---|---|---|---|
| **SEV1** | Checkout or payouts down for most merchants; duplicate charges; suspected breach | Page now, all hands needed | Incident commander, tech lead, comms lead, scribe | Within 10 minutes, then every 30 minutes |
| **SEV2** | One card scheme or region failing; an SLO burn fast enough to page; many payouts later than 15 minutes | Page owning team now | Incident commander plus owning team; comms lead ready | If customers can notice, within 15 minutes, then every 60 minutes |
| **SEV3** | One merchant affected; a less important feature working badly; another way exists | Business hours | Owning team | Usually not |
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

"It was only one wrong setting," says Pankaj. "Isn't that a SEV3?"

"Could people pay?" asks the candidate.

"About half of them couldn't."

"Then it's a SEV1. A small cause can do big harm."

Week 1's blackout had no severity scale. Fifteen engineers joined because nobody knew whether it was "big", and nobody was in charge because nobody had declared anything. With the scale above, the first person who sees failing checkouts declares SEV1 with one command.

The incident commander on duty is paged, and the communications person starts the status page clock.

> 🔗 **Deep dive:** [Chapter 8 · Calm incident command and on-call](#sre-incident-command) builds the full process. Security incidents follow their own path: see [incident response in the Security track](#sec-devsecops). The Messaging track's [page or ticket](#messaging-operations/h-page-or-ticket) section uses the same thinking for queues.

**What great candidates add:**
- **Declare high, then lower it.** A SEV1 that turns out to be a SEV2 costs a few people 20 minutes. A SEV2 that was really a SEV1 costs 50 minutes of silence on the status page, which is what happened in month 6.
- Severity is about **harm now**, not the root cause. "It's only a config change" does not make it a SEV3 if every checkout fails.
- Payments also have legal duties. A major incident at a payment company can require reports to regulators (in the EU, DORA for financial companies, for example), with their own time limits. The severity matrix should say which levels require the compliance team to be told; check the details with your compliance team.

**Red flags:**
- Severity defined by the number of alerts firing, or by which team owns the service.
- "We'll decide severity after we find the root cause."
- A scale with eight levels nobody can remember.

**Interviewer follow-up:** *It's 3 a.m. The fraud model is approving everything, so no checkouts are failing and every SLO is green, but fraudulent payments are going through. What severity?*

**Answer:** SEV1: money is at risk, even though availability looks perfect. This is why the matrix is written in business words ("money or data at risk"), not SLOs. A mitigation may be to switch `fraud-svc` to a careful backup set of rules.

This rejects more good payments (which *will* burn the checkout SLO) to stop the losses. That choice is a business decision. The incident commander takes it higher; the on-call engineer does not decide it alone.

**Interviewer follow-up:** *A SEV2 has been "mitigated" for six hours, but nobody has closed it. Does that matter?*

**Answer:** Yes. An open incident keeps people on a call and tense, keeps the status page amber, and makes it unclear whether the next alert is new or old. Define "resolved" as "the harm to customers has ended, and we are confident it will not come back soon".

Put any remaining fix work into tickets with owners, and close the incident. The postmortem follows those tasks; the incident should not.

---

## Rapid-fire round

"Put your hand over the right column," says Anjali. "If an answer needs more than ten seconds, go back to its question."

| Question | One-line answer |
|---|---|
| Monitoring vs observability? | Monitoring answers questions you expected; observability lets you ask new ones without releasing code. |
| Which signal do you alert on? | Metrics, ideally an SLO burn rate. |
| Which signal finds the failing step? | Traces. |
| Status of OpenTelemetry Profiles? | Public Alpha since March 2026; Collector support from v0.148.0; not for critical production. |
| OTel logs status? | Stable, through the Bridge API to your existing logging library. |
| Message template or interpolation? | Template, always. |
| Counter, gauge or histogram for request latency? | Histogram, with a bucket boundary at the SLO threshold. |
| Can you average p99s? | No. Merge histograms or digests, then compute. |
| `traceparent` fields? | Version, 32-hex trace ID, 16-hex parent span ID, flags (`01` = sampled). |
| What goes in `baggage`? | Low-risk context such as `pulsepay.merchant.tier`; never personal data or secrets. |
| OTel API without an SDK? | It does nothing, on purpose. |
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
| Liveness probe that checks SQL? | Restarts that spread, waiting to happen. |
| Page on CPU? | No; ticket or dashboard. |
| Severity is based on? | Customer and business impact now, not root cause. |

## Where to go next

- [Tier 2](#sre-interview-tier2): sampling, burn rates, cardinality, Log Analytics cost and incident command.
- [Tier 3](#sre-interview-tier3): multi-region observability, chaos and live outage forensics.
- [The PulsePay story](#sre-story) and [the SRE and KQL cheat sheet](#sre-cheatsheet).
- Chapters: [monitoring vs observability](#sre-pillars), [OpenTelemetry end to end](#sre-otel), [tracing across async boundaries](#sre-async-tracing),
  [SLIs, SLOs and error budgets](#sre-slos), [burn-rate alerting](#sre-burn-rate), [Azure Monitor architecture and cost](#sre-azure-monitor),
  [KQL for production forensics](#sre-kql), [incident command](#sre-incident-command), [postmortems and chaos](#sre-postmortems-chaos).
- Related tracks: [Services: observability and correlation IDs](#services-observability), [Kubernetes: pod lifecycle and probes](#k8s-pod-lifecycle),
  [Messaging: operations and 3 AM stories](#messaging-operations), [Azure: zones, BCDR and composite SLAs](#az-bcdr),
  [Design Patterns: resilience](#dp-resilience), [LLMOps: telemetry, tracing and drift](#llmops-telemetry).

## Summary

- Monitoring checks expected failures. Observability answers new questions.
- Alert on metrics, locate with traces and explain with logs.
- An SLI is measured, an SLO is a target and an SLA is a contract.
- Use percentiles or thresholds for latency, not averages.
- A good alert is urgent, actionable, owned and about users.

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
