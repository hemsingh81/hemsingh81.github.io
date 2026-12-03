---
title: Chapter 1 · Monitoring vs observability: logs, metrics, traces and profiles
track: Observability and SRE
date: 2026-12-02
summary: Why PulsePay's green dashboards hid a 45-minute checkout blackout, how monitoring differs from observability, the data model, strengths and failure modes of structured logs, metrics, traces and continuous profiles, the series maths behind the MerchantId cardinality trap, RED and USE, wide events, and how trace IDs and exemplars join the signals into one investigation.
---

## In short

**Monitoring** tells you whether the things you already thought of are healthy. **Observability** lets you ask a question you didn't think of in advance, about a system you can't step through with a debugger, and get an answer from the telemetry you already have. The first is a set of warning lights. The second is a flight recorder plus a good analyst.

You get observability from four signals, and each one is good at a different job:

1. **Structured logs** record discrete events as typed fields, not sentences. They answer "what exactly happened to this request?"
2. **Metrics** are numbers aggregated over time: counters, gauges and histograms. They are cheap, fast and perfect for alerts and trends. They answer "how much, how often, how fast, overall?"
3. **Traces** record the path of one unit of work across services as a tree of timed **spans**, with attributes, events and links. They answer "where did the time go, and which hop failed?"
4. **Continuous profiles** sample stack traces across the whole fleet all the time. They answer "which line of code is burning the CPU or holding the lock?" OpenTelemetry's Profiles signal entered **public Alpha in March 2026**, so treat it as promising, not production-critical.

Three ideas tie them together:

- **Cardinality** is the number of distinct label combinations a metric has, and each one is a separate time series to index. Put an unbounded identifier such as `MerchantId` on a metric and the series count explodes from tens of thousands to millions. High-cardinality detail belongs on spans and log records, stored as rows, not index keys.
- **RED** (Rate, Errors, Duration) shows how a *service* treats its callers. **USE** (Utilisation, Saturation, Errors) shows how a *resource* copes. A connection pool counts as a resource.
- **Correlation**: every signal carries the same **trace ID**, and histograms carry **exemplars**, sample trace IDs attached to buckets. You go from an alert to a slow bucket to one real trace to its logs in a few clicks.

This chapter is about the signals themselves. [Chapter 2](#sre-otel) is about producing them with OpenTelemetry, shipping them through the Collector and sampling them so you can afford to keep the interesting ones.

> 🔗 **Deep dive:** the Services track already teaches correlation IDs, the `traceparent` header and basic structured logging for one app team in [Observability and correlation IDs](#services-observability), including [Correlation ID, trace ID, span ID, request ID: untangling the words](#services-observability/h-correlation-id-trace-id-span-id-request-id-untangling-the-words). This chapter assumes that vocabulary and goes underneath it: the data models, the costs and the maths.

## The 3:00 AM outage

### Week 1, Thursday 02:44: a small change

You start at PulsePay on a Monday. By Thursday morning you have a story to tell.

**Mandar Bhagwat** is a careful backend engineer on `payments-svc`, the service that calls PulsePay's card acquirer to authorise payments. On Wednesday, the acquirer's sandbox team had complained that PulsePay's test environment opened too many sockets to them. Mandar added a setting to the shared configuration file:

```json
{
  "AcquirerClient": {
    "MaxConnectionsPerServer": 4,
    "TimeoutSeconds": 10
  }
}
```

He meant it for the sandbox profile. The configuration system merged profiles in an order nobody had written down, so the value landed in production as well. Configuration changes at PulsePay didn't go through the deployment pipeline. They were pushed by a script, with no canary, no automatic rollback and no deployment marker on any dashboard. At 02:44 the script rolled the change out to all six `payments-svc` pods at once.

Before the change, each pod could hold up to 200 connections to the acquirer. After it, each pod could hold four.

### 02:47: the queue nobody could see

At three in the morning, PulsePay's traffic is low but not zero. That night, a fashion merchant was running a midnight flash sale for customers across several European time zones, and overnight EU traffic added the rest. Checkout demand was about **140 authorisations a second**.

An authorisation call to the acquirer takes about 350 ms. You can work out what four connections per pod can carry with **Little's Law**, which says that the average number of things in a system equals their arrival rate times the time each one spends inside:

- concurrency = throughput × latency, so throughput = concurrency ÷ latency;
- per pod: 4 connections ÷ 0.35 s = about **11.4 authorisations a second**;
- six pods: about **69 a second**;
- demand: about **140 a second**.

Roughly half the requests could be served. The other half queued inside `payments-svc`, waiting for one of the four connections. The queue grew every second, so waiting time grew too, until requests hit the 10-second timeout in `checkout-api` and the shopper saw "Something went wrong, please try again". Many shoppers pressed the button again, which added more demand to the queue.

Here's the important part. **Waiting doesn't use CPU.** A request parked on a semaphore, waiting for a socket, costs almost nothing. CPU on `payments-svc` dropped from 31% to 18% because the pods were doing *less* work. Memory stayed flat at 41%.

```mermaid
flowchart LR
  Shop["Shoppers<br/>about 140 per second"] --> CA["checkout-api<br/>10 s timeout"]
  CA --> PS["payments-svc<br/>6 pods"]
  subgraph POOL["Inside each payments-svc pod"]
    Q["Requests waiting<br/>for a connection"] --> C4["4 connections<br/>to the acquirer"]
  end
  PS --> Q
  C4 --> Acq["Card acquirer<br/>about 350 ms per call"]
  CA -->|"after 10 s"| Fail["504 to the shopper<br/>shopper retries"]
  Fail --> Shop
  Dash["Infrastructure dashboard<br/>CPU 18 percent, memory 41 percent<br/>all green"] -.-> PS
```

*The failure lived in a queue inside a healthy-looking process. Nothing on the dashboard measured the queue, so nothing turned red.*

### 03:09: fifteen people, one call, no answers

The first person to notice wasn't anyone at PulsePay. At 02:58 the flash-sale merchant rang PulsePay's support line, and support escalated to the on-call engineer, **Anjali Wagh**, at 03:04. Anjali had muted the alerts channel weeks ago: it posted about 400 alerts a night, nearly all noise ([Chapter 5](#sre-burn-rate) deals with that).

Anjali opened a bridge call at 03:09. By 03:15 fifteen engineers had joined. Here's what they could see:

- **Infrastructure dashboards**: CPU, memory, restarts and node health for all 40 services. All green.
- **A "Checkout health" dashboard** built for the sales team two weeks earlier, whose main panel showed "No data", and had for two weeks.
- **Container logs**: free text from every service, mixed together. `payments-svc` was writing `Error calling acquirer: The operation was canceled.` 500 times a minute, with no merchant, no trace ID, no pool name and no wait time.
- **Application Insights** for `checkout-api` showed 504s from `payments-svc`, but the trace stopped at that boundary because `payments-svc` used a different tracing SDK ([Chapter 2](#sre-otel)'s crisis).

So the call argued. The `checkout-api` team said the problem was in `payments-svc`. The `payments-svc` team pointed at CPU 18% and said they were barely working. Someone blamed the acquirer. Someone else suggested restarting `checkout-api`, which happened at 03:22 and made things worse for two minutes while new pods warmed up.

At 03:27, Mandar joined the call, read the chat history and said quietly: "I pushed a config change to `payments-svc` at 02:44. It touched the acquirer client. Could that be it?" It was. The config was rolled back at 03:29, the pods picked it up, the queue drained and checkouts recovered at 03:32.

**Forty-five minutes** from first failure to recovery.

```mermaid
timeline
  title Week 1 Thursday, the checkout blackout
  section Before
    02.44 : Config change reaches all six payments-svc pods
    02.47 : First checkout timeouts, the queue starts to grow
  section Detection
    02.58 : A merchant phones support
    03.04 : Support escalates to Anjali by phone
  section Mobilisation
    03.09 : Bridge call opens
    03.15 : Fifteen engineers on the call, every dashboard green
  section Diagnosis
    03.22 : checkout-api restarted, briefly worse
    03.27 : Mandar links his 02.44 change to the symptoms
  section Recovery
    03.29 : Config rolled back
    03.32 : Queue drained, checkouts recover
```

*The fix took two minutes. Finding where to apply it took most of the rest.*

### What the 45 minutes were spent on

**Sayali Jog**, PulsePay's new SRE lead, took the timeline apart the next morning with you. She split it into phases:

```mermaid
pie title Where the 45 minutes went
  "Detection, nobody at PulsePay noticed" : 11
  "Mobilisation, getting people on a call" : 11
  "Diagnosis, arguing about which service" : 18
  "Fix, rolling back the config" : 2
  "Recovery, queue draining" : 3
```

*Diagnosis and detection were 29 of the 45 minutes. Both are observability problems, not engineering-skill problems.*

The blameless review was led by Sayali. She opened it by saying, before anyone else could: "Mandar raised his own change at 03:27, which is what ended this. The system let a config change reach production with no canary, no marker on any dashboard and no signal that would have shown its effect. We're here to fix the system." Nobody argued.

### What the review found

The review produced six findings. Four of them are this chapter's subject:

1. **Every dashboard measured the machines, not the work.** Nothing measured checkout success rate, authorisation latency or the acquirer pool. The system was failing at its job while the servers were idle.
2. **The one dashboard about the work was broken by cardinality.** To give the sales team per-merchant charts, a developer had added `merchant_id` as a label on the checkout metrics. With about 48,000 active merchants, the series count grew about seventyfold, the queries behind the panel timed out, and it quietly showed "No data". The developer did what they'd been asked; nothing warned them it was dangerous.
3. **Logs were sentences, not data.** You could only grep, across 40 services, during an outage.
4. **There was no way to ask a new question.** "Are authorisation calls waiting before they're sent?" would have solved the outage in two minutes. No signal could answer it, because nobody had thought to ask it in advance.
5. Traces broke at service boundaries because three different tracing SDKs were in use (Chapter 2).
6. Config changes bypassed the pipeline, with no canary and no rollback (Chapter 9 covers how the GameDays expose this).

### Sharad's question

**Sharad Gharpure**, the CTO, read the review on Friday and called you, Sayali and the two heads of department into his office. **Vidya Panse**, Head of Product, wanted to know whether this meant another month of no features. **Chandrakant Mahale**, Head of Operations, wanted a deploy freeze until "the monitoring is fixed".

Sharad asked one question: "If the next outage is something none of us has imagined yet, how long will it take us to find it?"

That's the definition of observability in one sentence. You wrote the target on his whiteboard:

> **Any new question about a checkout, answered from existing telemetry in under five minutes, without deploying code.**

The rest of this chapter is how you get there: what each signal is made of, what it's good and bad at, why the `merchant_id` label broke the dashboard, and how the signals join up so an engineer can walk from an alert to the line of code.

## How it works under the hood

### Monitoring vs observability: the warning light and the flight recorder

Think about a car. The dashboard has a few warning lights: oil pressure, engine temperature, battery. Each light was designed in advance by an engineer who knew that particular failure was common and dangerous. That's **monitoring**: you decide ahead of time what "broken" looks like, measure it, and alert when the measurement crosses a line.

Now think about an aircraft's flight recorder. It doesn't decide in advance what will go wrong. It records hundreds of parameters, all the time, with enough detail and enough context that investigators can reconstruct any failure afterwards, including ones nobody has ever seen. That's closer to **observability**: you record rich, connected data about every unit of work, so that you can ask any question later.

The term comes from control theory: a system is *observable* if you can work out its internal state from its outputs. Monitoring isn't old-fashioned; an SLO burn-rate alert is monitoring, and it's the best alert you'll ever write. The difference is what happens *after* the light comes on. Monitoring tells you *that* checkout is failing. Observability lets you find out *why*, even when the why is new.

> **Aha!** Monitoring is a set of answers you prepared. Observability is the ability to ask new questions. PulsePay had answers prepared for "is the CPU high?" and nobody had asked that question in years.

### Known unknowns and unknown unknowns

A useful way to see the difference is to sort the questions an on-call engineer might need to answer:

- **Known knowns** are facts you track and understand: the checkout SLO is 99.9%.
- **Known unknowns** are questions you know you'll need to ask, so you prepare an answer in advance: "is the error rate above 1%?", "is the queue depth above 10,000?" Monitoring handles these well. You build a dashboard panel and an alert.
- **Unknown unknowns** are questions you didn't know you'd need: "are authorisation calls for merchants on the new acquirer route waiting more than 2 seconds for a connection, only on pods that started after 02:44?" Nobody builds a dashboard for that in advance. You can only answer it if every authorisation recorded its wait time, its route, its merchant, its pod and its trace ID as data you can slice freely.

Distributed systems fail mostly in the third way. The failures you can predict, you usually design away; the ones that reach production are the ones nobody predicted.

```mermaid
quadrantChart
  title Questions on the night, by how predictable and how detailed
  x-axis Predictable in advance --> Not predictable
  y-axis Coarse, low cardinality --> Fine, high cardinality
  quadrant-1 Observability territory
  quadrant-2 Prepared drill-downs
  quadrant-3 Classic monitoring
  quadrant-4 Exploratory aggregates
  CPU per pod: [0.1, 0.2]
  Checkout error rate: [0.2, 0.15]
  Error rate per acquirer route: [0.55, 0.35]
  Pool wait time per pod since 02.44: [0.85, 0.7]
  One merchant p99 latency: [0.3, 0.85]
  Failed checkouts by card BIN and app version: [0.9, 0.9]
```

*Classic monitoring lives in the bottom-left. The question that would have ended the blackout sat in the top-right, where only rich, connected events can answer it.*

> **Interview tip:** when asked "monitoring vs observability", don't say "observability is logs, metrics and traces". Those are data types, and you can have all three and still be unobservable. Say: "monitoring checks known failure modes; observability is the property that lets me debug *unknown* failure modes from existing telemetry, which needs high-cardinality, high-dimensional, connected data."

### The four signals at a glance

Each signal is a different trade-off between **detail** and **cost**. Here's the summary before we look at each one:

| Signal | Unit of data | Cost grows with | Best at | Worst at |
|---|---|---|---|---|
| Structured logs | One record per event | Number of events × size | Exact detail of one event | Trends; volume at scale |
| Metrics | One number per time series per interval | Number of **series**, not traffic | Alerts, trends, SLOs, cheap long retention | Explaining one request; high-cardinality slicing |
| Traces | One span per operation, grouped by trace ID | Number of spans × size, before sampling | Latency breakdown and causality across services | Long-term aggregates once sampled |
| Profiles | Stack samples aggregated over a window | Sampling frequency × fleet size | Which code uses CPU, memory or locks | Anything outside one process's code |

The surprising column is "cost grows with". A counter of a million checkouts a second costs the same as one of a single checkout: one number per interval. Metrics cost per **distinct series**; logs and spans cost per event. That difference explains most of this chapter's advice.

### The data model underneath

OpenTelemetry defines a data model for each signal. You don't need to memorise them, but you do need to know what each record *contains*, because that's what you can query later.

```mermaid
classDiagram
  class Resource {
    service.name
    service.version
    deployment.environment.name
    k8s.pod.name
    cloud.region
  }
  class LogRecord {
    Timestamp
    SeverityNumber
    Body
    Attributes
    TraceId
    SpanId
  }
  class MetricPoint {
    Name and unit
    Attributes as labels
    StartTime and Time
    Value or Buckets
    Exemplars
  }
  class Span {
    TraceId and SpanId
    ParentSpanId
    Name and Kind
    Start and End
    Attributes
    Events
    Links
    Status
  }
  class ProfileSample {
    Stack of frames
    Value such as CPU ns
    Attributes
    Link to TraceId and SpanId
  }
  Resource "1" --> "many" LogRecord : emitted by
  Resource "1" --> "many" MetricPoint : emitted by
  Resource "1" --> "many" Span : emitted by
  Resource "1" --> "many" ProfileSample : emitted by
  Span "1" --> "many" LogRecord : same TraceId and SpanId
  MetricPoint "1" --> "few" Span : exemplar points to
```

*Every signal is attached to a **resource** (which service, which pod, which region), and the trace and span IDs are the threads that tie records from different signals together.*

The **resource** is the "who": the service, version, environment, pod and region that produced the data. It's attached once per batch, so it's cheap to make rich; [Chapter 2](#sre-otel) covers it.

### Structured logs: events as data, not sentences

A **log record** is the oldest signal: something happened, and the code wrote it down. The problem at PulsePay wasn't that there were no logs. It was that the logs were **sentences**:

```text
02:51:07 ERROR Error calling acquirer: The operation was canceled.
```

A sentence is written for a human reading one line. During an outage, nobody reads one line. They need to ask questions across millions of lines: how many, for which merchants, on which pods, after which deploy, with what wait time. To answer those from a sentence, you need a regular expression for every phrasing every developer ever used.

A **structured log** records the same event as typed fields:

```json
{
  "timestamp": "…T02:51:07.412Z",
  "severity": "WARN",
  "body": "Acquirer call cancelled after waiting {WaitMs} ms for a connection",
  "attributes": {
    "event.name": "acquirer.call.cancelled",
    "pulsepay.merchant.id": "m_81723",
    "acquirer.route": "eu-primary",
    "pool.max_connections": 4,
    "pool.wait_ms": 9870,
    "error.type": "TaskCanceledException"
  },
  "trace_id": "4bf92f3577b34da6a3ce929d0e0e4736",
  "span_id": "a3ce929d0e0e4736",
  "resource": { "service.name": "payments-svc", "service.version": "2026.02.11.3", "k8s.pod.name": "payments-svc-7c9f-x2kq" }
}
```

Now "average pool wait time by pod since 02:44" is a one-line query, and so is "which merchants were affected". The `body` keeps a **message template** with placeholders, not a formatted string, so all records of this kind share the same body and can be grouped.

The OpenTelemetry log data model holds timestamps, a **SeverityNumber** (1 to 24, banded TRACE to FATAL), the **Body**, **Attributes**, the **TraceId** and **SpanId** (filled in automatically inside an active span), and the **Resource**.

You don't call a new "log API". Logs are **stable through the Bridge API**: your existing library (`ILogger`, Python `logging`, pino) stays the API, and an OpenTelemetry handler bridges its records into the OTel model with the trace context. Nobody wanted a fifth logging API.

Logs are good at exact detail about one event (the decline code, the stack trace), at events that don't fit in a span (start-up configuration, a job summary) and at audit trails. They fail in four ways:

- **Volume.** Cost is proportional to traffic. A debug line inside a loop becomes the biggest line on the bill (that's [Chapter 6](#sre-azure-monitor), when **Aparna Deo**'s Log Analytics bill triples).
- **Free text.** Every question becomes a regex, and it breaks silently when someone rewords a message.
- **No context.** A log line without a trace ID is an island.
- **Personal data.** Request bodies in a payments company contain card numbers, emails and IBANs. Chapter 2's Collector scrubs on the way out; the first defence is never logging the body.

> **Watch out!** "Log everything at INFO and filter later" is the most expensive sentence in observability. Filtering later means you've already paid to ingest it. Decide at the source what an event is worth.

> 🔗 **Deep dive:** the mechanics of structured logging with message templates and scopes in ASP.NET Core are in [Structured logging: logs that machines can query](#services-observability/h-structured-logging-logs-that-machines-can-query) and [Step 3: structured logs with scopes](#services-observability/h-step-3-structured-logs-with-scopes). This chapter's code section adds the source-generated pattern and the field standard.

### Metrics: numbers that are cheap because they forget

A **metric** is a number measured repeatedly over time. The trick that makes metrics cheap is **aggregation at the source**: instead of sending one record per checkout, the service adds each checkout to a running number in memory, and every 15 or 60 seconds it sends the current value. A million checkouts become one number per interval.

Aggregation is also what metrics give up. Once you've added 140 checkouts into one number, you can't ask which merchant each was for. The detail is gone by design.

OpenTelemetry has these instrument kinds:

| Instrument | What it measures | Example at PulsePay | Aggregated as |
|---|---|---|---|
| **Counter** | Something that only goes up | Checkout attempts, authorisations declined | Sum (monotonic) |
| **UpDownCounter** | Something that goes up and down, tracked by changes | Requests in flight, items in a local queue | Sum (non-monotonic) |
| **Gauge** | A current value you read or set | Connections in use in the acquirer pool, queue depth | Last value |
| **Histogram** | A distribution of measured values | Checkout duration, acquirer call duration, pool wait time | Buckets, count, sum, min, max |

Counters and gauges also come in **asynchronous** (observable) forms, where the SDK calls your callback at collection time to read the value. That's the right shape for things you read rather than count, such as "connections in use".

#### What makes a time series

A **time series** is identified by its metric name plus its full set of **attributes** (Prometheus calls them **labels**). These two are different series:

```text
pulsepay_checkout_requests_total{route="/v1/checkouts", status_code="200", region="uksouth"}
pulsepay_checkout_requests_total{route="/v1/checkouts", status_code="504", region="uksouth"}
```

The backend keeps an **index** from every distinct label set to its stored samples. Index entries live in memory on the ingestion and query side, because queries must find them fast. This is why metrics are cheap per data point and expensive per series. We'll come back to this in the cardinality section.

#### Histograms and why averages lie

A **histogram** counts how many measurements fell into each **bucket**. With buckets at 50, 100, 200, 400, 800, 1,600 and 3,200 ms, a checkout that took 620 ms adds one to the 800 ms bucket (Prometheus buckets are cumulative "less than or equal to" counters). From the bucket counts you can estimate any percentile at query time, and you can add histograms from many pods together correctly. You *can't* average averages, and you can't add percentiles from different pods.

Histograms matter because the **average hides the tail**. If 98 checkouts take 100 ms and 2 take 4 seconds, the average is 178 ms, which looks fine, while 2% of shoppers waited four seconds. [Chapter 4](#sre-slos) makes this the centre of the Product vs Ops argument ("average latency 120 ms" hides a p99 of 4 s). The SLO for checkout is **p99 under 800 ms**, so the histogram must have a bucket boundary *at* 800 ms. Otherwise you can't tell 790 ms from 1,500 ms.

OpenTelemetry also defines **exponential histograms**, whose boundaries the SDK scales automatically; check that your backend accepts them before switching.

One configuration detail causes many "the numbers look weird" tickets: **temporality**. Prometheus expects cumulative values (totals since start); some backends prefer deltas. The SDK can produce either and the Collector can convert, but a mismatch shows up as sawtooth graphs.

#### Exemplars: a door from a number to a request

An **exemplar** is a sample measurement attached to a metric data point, together with the **trace ID and span ID** of the request that produced it. When the checkout duration histogram records a 3.9-second checkout into the 3,200 ms-plus bucket, it can keep that one measurement's trace ID as an exemplar.

On a Grafana panel, exemplars show as dots on top of the latency line. Click a dot in the bad minute, and you open that exact trace. That's the bridge from "p99 went up" to "here's a request that was slow, and here's where its time went".

Exemplars are cheap because only a few per bucket per interval are kept. The OpenTelemetry SDKs keep them when an **exemplar filter** allows it. The usual setting is **trace-based**: keep exemplars only from requests whose trace is sampled, so the trace you click actually exists in your trace store.

> **Aha!** The exemplar is what lets you keep metrics low-cardinality without losing the path to detail. The metric says "the 3.2 s-plus bucket got 41 hits this minute". The exemplar says "here's one of them". The trace says everything else.

### Traces: the timeline of one unit of work

A **trace** is the record of one unit of work, such as one checkout, as it moves through services. It's a tree of **spans**. Each span is one timed operation: an incoming HTTP request, a database query, a call to the acquirer, a message published to Service Bus.

The analogy that works: a trace is a **parcel's tracking history**. The tracking number (trace ID) is the same everywhere. Each depot scan (span) records where the parcel was, when it arrived, when it left and which depot passed it on (the parent span).

A span contains:

- **Trace ID** (16 bytes) shared by every span in the trace, and **span ID** (8 bytes) unique to this span.
- **Parent span ID**, which builds the tree. The root span has none.
- **Name**: a low-cardinality description such as `POST /v1/checkouts` or `acquirer authorise`. Never put IDs in the name.
- **Kind**: SERVER (handling an incoming request), CLIENT (making an outgoing call), PRODUCER and CONSUMER (messaging), or INTERNAL.
- **Start and end timestamps**.
- **Attributes**: key-value pairs about the whole operation, such as `http.response.status_code`, `pulsepay.merchant.id` or `acquirer.route`. This is where high-cardinality detail lives safely.
- **Events**: timestamped moments *during* the span, each with its own attributes. "Retry 2 started", "exception thrown", "connection acquired after 9,870 ms". An exception is recorded as an event named `exception` with `exception.type`, `exception.message` and `exception.stacktrace`.
- **Links**: references to *other* spans that are related but aren't the parent. A batch job that processes 50 messages has one span linked to the 50 producer spans. A retry from a dead-letter queue links back to the original attempt.
- **Status**: Unset, Ok or Error, with an optional description.

Here's the blackout checkout, as it would have looked if `payments-svc` had been traced correctly and the pool wait had been its own span:

```mermaid
gantt
  title One failed checkout during the blackout, milliseconds from start
  dateFormat x
  axisFormat %S.%L s
  section checkout-api
  SERVER POST v1 checkouts          :a1, 0, 10012
  CLIENT fraud-svc score            :a2, 4, 96
  CLIENT payments-svc authorise     :a3, 101, 10010
  section fraud-svc
  SERVER POST score                 :b1, 9, 92
  section payments-svc
  SERVER POST authorise             :c1, 106, 10008
  INTERNAL wait for acquirer connection :crit, c2, 110, 9980
  CLIENT acquirer authorise         :c3, 9981, 10006
```

*One look at the waterfall answers the question the call spent 18 minutes on: the time was spent waiting for a connection inside `payments-svc`, not calling the acquirer.*

Traces are good at latency breakdown, causality across services and rich per-operation context: because a span is a record, not an index key, it can carry 50 attributes, including merchant ID and card BIN range, at no extra indexing cost. They fail in four ways:

- **Broken propagation.** One hop that doesn't pass the context on splits the trace into fragments (Chapter 2's crisis).
- **Async boundaries.** Context doesn't flow through a queue by itself ([Chapter 3](#sre-async-tracing)).
- **Volume.** You can't keep every span, so you **sample**, and the trace you need might be gone unless you sample well.
- **Wrong aggregates.** Keep 1% of healthy traces and a trace count gives a request rate 100 times too low. Compute rates from metrics.

### Continuous profiling: where the code spends its time

Traces tell you *which operation* was slow. They don't tell you *which line of code* inside that operation burned the CPU. If a span says "`fraud-svc` scoring took 900 ms" and there are no child spans, you're left guessing.

A **profiler** samples the call stack of a running process many times a second and counts which functions appear. Aggregate the samples and you get a **flame graph**: the wider a box, the more time that function used. **Continuous profiling** runs a low-overhead profiler all the time across the fleet, so you can open last Tuesday's flame graph for the pod that was slow last Tuesday. Profiles can measure CPU, wall-clock time, allocations or lock contention; a contention profile of `payments-svc` during the blackout would have shown threads parked in the pool wait.

The OpenTelemetry **Profiles** signal is the newest. It entered **public Alpha in March 2026** with an OTLP profiles format; Collector support starts at **v0.148.0**, and the eBPF profiler can run as a Collector receiver, profiling every process on a node without code changes. The project says it isn't for critical production yet, and no GA date is confirmed, so check the current status before you plan around it.

The design's best idea is **correlation**: profile samples can carry the active trace and span IDs, so "the flame graph for only the slow `fraud-svc` scoring spans" becomes one query. On Azure today, the established option for .NET is the **Application Insights Profiler**; check the current docs for supported hosts.

> **Watch out!** Don't build an on-call runbook that depends on an Alpha signal. Use profiles for performance work and post-incident analysis now; promote them into incident response only when the signal is stable and your backend supports it properly.

### The cardinality trap: why `MerchantId` broke the dashboard

This is the most expensive mistake in metrics, and PulsePay made it in good faith. The sales team wanted a chart per merchant. A developer added the merchant ID as a label on the checkout metrics. Two weeks later the dashboard that would have shown the blackout was blank.

To see why, you need to do the series maths.

#### Before: a sensible label set

Take two checkout metrics, as `checkout-api` exported them before the change:

- `pulsepay_checkout_requests_total`, a counter, labelled by `route` (12 routes), `status_code` (8 codes seen in practice), `payment_method` (4: card, Apple Pay, Google Pay, pay-by-link) and `region` (2: UK South and West Europe).
- `pulsepay_checkout_duration_seconds`, a histogram, labelled by `route` (12), `status_class` (5: 1xx to 5xx) and `region` (2). The histogram has 14 buckets, so each label set produces 14 bucket series plus `_sum` and `_count`: **16 series per label set**.

Every series is also labelled automatically with the pod that exported it, and `checkout-api` runs on 20 pods.

The **series formula** is the product of the distinct values of every label, times the series per label set, times the number of exporting targets:

| Metric | Label product | Series per label set | Per pod | × 20 pods |
|---|---|---|---|---|
| Requests counter | 12 × 8 × 4 × 2 = 768 | 1 | 768 | 15,360 |
| Duration histogram | 12 × 5 × 2 = 120 | 16 | 1,920 | 38,400 |
| **Total** | | | **2,688** | **53,760** |

That's an upper bound, but the right order of magnitude, and fine for any modern backend.

#### After: one more label

Now add `merchant_id`. PulsePay has about **48,000 active merchants** (an illustrative figure for this story). The theoretical upper bound is brutal:

- histogram: 1,920 × 48,000 = **92,160,000 series per pod**.

Nobody hits the upper bound, because not every merchant uses every route, status and region. So estimate what's **active** in one hour at a busy time:

- about 9,000 merchants take at least one payment in the hour;
- each one touches about 4 of the 120 histogram label combinations (mostly the checkout route, success and a couple of errors);
- the load balancer spreads each merchant's traffic across about 6 of the 20 pods in an hour;
- 16 series per label set.

So: 9,000 × 4 × 6 × 16 = **3,456,000 active histogram series**. Add the counter (9,000 merchants × about 6 counter combinations × 6 pods = 324,000) and you're at about **3.8 million active series**, up from 54,000. That's about **70 times** more, for two metrics.

And it gets worse over a day, because of **churn**. Series for merchants who sold something at 09:00 stay in the index until they go stale, and the next hour brings a different set of merchants. Over 24 hours, close to all 48,000 merchants appear, so the number of series *created* per day is several times the hourly active figure. Every new series costs index memory and ingestion work even if it only ever receives one sample.

```mermaid
flowchart LR
  Base["route 12 × status 5 × region 2<br/>120 label sets"] --> Hist["× 16 histogram series<br/>1,920 per pod"]
  Hist --> Pods["× 20 pods<br/>38,400 series"]
  Pods --> Fine["Healthy<br/>queries fast"]
  Hist --> Merch["× merchant_id<br/>about 9,000 active per hour<br/>4 combinations each"]
  Merch --> Spread["× about 6 pods each<br/>3.5 million series"]
  Spread --> Churn["Daily churn<br/>new merchants every hour"]
  Churn --> Symptoms["Index memory pressure<br/>query timeouts<br/>panels show No data"]
```

*One unbounded label multiplies everything above it. The damage is invisible until queries start timing out.*

#### What actually breaks

The symptoms arrive in order. **Ingestion cost rises**, because managed Prometheus bills on samples ingested. **Limits are hit**: Azure Monitor workspaces limit active series and ingestion rate (check the current docs for values), and beyond them samples are throttled. **Queries time out**, because "success rate over 24 hours" now reads millions of series, and many dashboards render the error as "No data". Finally, **everyone stops trusting the dashboards**. Application Insights custom metric dimensions have their own value limits, so the trap exists there too.

#### Where high-cardinality data belongs

The sales team's question ("how is merchant m_81723 doing?") was legitimate. It just can't be answered from a **metric label**. Put it where cardinality is cheap:

| Need | Wrong place | Right place |
|---|---|---|
| Per-merchant success rate and latency | Metric label `merchant_id` | Span attribute `pulsepay.merchant.id` on the SERVER span, queried with KQL over the request table |
| A few big merchants watched closely | Metric label for all merchants | A bounded label such as `merchant_tier` (4 values: enterprise, large, standard, trial), plus KQL for the specific merchant |
| "Which merchants are affected right now?" | Dashboard per merchant | A KQL top-N over the last 15 minutes of spans or wide events |
| Merchant-level reporting for sales | Live metrics | A daily aggregate from the logs into a reporting store |
| A path from a slow bucket to a merchant | Label on the histogram | An **exemplar** pointing to a trace, whose root span carries the merchant |

The rule of thumb that you write into PulsePay's standard: **a metric label must have a small, known, bounded set of values, decided at design time.** "Small" means tens, not thousands. User IDs, merchant IDs, order IDs, session IDs, trace IDs, email addresses, full URLs with query strings, raw error messages and timestamps are never labels. Route templates (`/v1/checkouts/{id}`), status classes, regions, tiers and booleans are.

> **Watch out!** URL paths are the sneakiest version of this trap. `/v1/checkouts/ck_8812` as a label creates one series per checkout. Always label with the **route template**, which the HTTP semantic conventions call `http.route`, never the raw path.

> **Mini-challenge:** `notification-worker` exports `pulsepay_notifications_sent_total` labelled by `channel` (email, SMS, webhook), `template` (35 templates), `locale` (11) and `outcome` (success, retry, failed), from 8 pods. A developer wants to add `merchant_id` "just for webhooks". Roughly how many series is that before and after, if about 3,000 merchants receive webhooks each hour, each through 2 templates, 1 locale and 2 outcomes, spread over 4 pods?
>
> <details><summary>Answer</summary>
>
> Before: 3 × 35 × 11 × 3 = 3,465 label sets per pod, × 8 pods = 27,720 series at most. After, for webhooks alone: 3,000 merchants × 2 templates × 1 locale × 2 outcomes × 4 pods = 48,000 extra active series per hour, more than the whole metric had before, plus daily churn. Put `pulsepay.merchant.id` on the webhook delivery span instead, and if sales need a merchant view, give them a KQL query.
>
> </details>

### RED and USE: two checklists for two kinds of thing

When the blackout call opened, nobody knew which numbers to look at first. Two simple methods solve that, and they look at different kinds of thing.

**RED** is for **services**: anything that receives requests and does work for a caller. For each service, measure:

- **Rate**: requests per second.
- **Errors**: failed requests per second, or the fraction that fail.
- **Duration**: the distribution of response times, as a histogram, so you can read p50, p95 and p99.

RED is what the customer experiences. A checkout RED dashboard would have shown Errors climbing and p99 pinned at 10 seconds from 02:47.

**USE** is for **resources**: anything with finite capacity that work consumes. For each resource, measure:

- **Utilisation**: the share of time, or of capacity, in use.
- **Saturation**: how much work is waiting because the resource is full (a queue length or wait time).
- **Errors**: failures of the resource itself.

USE tells you *why* a service is slow. Everyone applies it to CPU, memory, disk and network. The blackout's lesson is that **a connection pool is a resource too**, and so are thread pools, semaphores, rate limiters and SNAT ports (a deliberately sized pool is a [bulkhead](#dp-resilience/h-pattern-bulkhead)). The acquirer pool ran at 100% utilisation with a growing wait queue, and none of it was measured. Google's SRE book's **four golden signals** (latency, traffic, errors, saturation) are essentially RED plus the most important part of USE.

```mermaid
mindmap
  root((What to measure))
    RED for every service
      Rate
      Errors
      Duration as a histogram
      Customer view
    USE for every resource
      Utilisation
      Saturation and wait time
      Errors of the resource
      Pools are resources too
    Golden signals
      Latency
      Traffic
      Errors
      Saturation
    Business signals
      Checkout success rate
      Authorisations per minute
      Payout completion time
```

*RED says something is wrong for users. USE says which resource ran out. Business signals say whether it matters.*

> **Aha!** CPU is a resource, so it gets USE. But a service whose bottleneck is a pool of four connections will show **low** CPU utilisation precisely because it's saturated somewhere else. A green CPU graph during an incident isn't reassurance. It's a hint to look for the resource you aren't measuring.

The practical rule PulsePay adopts: **every service has a RED dashboard generated from the same template, and every bounded resource in the code (every pool, semaphore and queue) exports utilisation and saturation as metrics.** The code section shows the acquirer pool gauge.

### Wide events: one rich record per unit of work

Instead of scattering 30 log lines, 12 metrics and a thin span through a checkout's code path, emit **one wide event per unit of work per service**: a single record with every piece of context you might want, often 50 to 200 fields (merchant, payment method, BIN range, acquirer route, pool wait, retries, fraud score, feature flags, version, pod, phase durations, outcome).

The idea is associated with the authors of *Observability Engineering* (Majors, Fong-Jones and Miranda, O'Reilly, 2022). Every pre-aggregated metric is a question decided in advance; a wide event lets you group and filter on any combination of fields later, so unknown unknowns become queries. In OpenTelemetry, the natural wide event is each service's **SERVER span**: you **enrich it** with attributes as the request progresses. One span, many attributes, one row.

```mermaid
erDiagram
  CHECKOUT_SPAN {
    string trace_id
    string service_name
    string http_route
    int status_code
    float duration_ms
    string merchant_id
    string merchant_tier
    string payment_method
    string card_bin_range
    string acquirer_route
    float pool_wait_ms
    int retry_count
    float fraud_score
    string feature_flags
    string app_version
    string pod_name
  }
  CHECKOUT_SPAN ||--o{ SPAN_EVENT : contains
  SPAN_EVENT {
    string name
    string timestamp
    string detail
  }
  CHECKOUT_SPAN ||--o{ CHILD_SPAN : parent_of
  CHILD_SPAN {
    string name
    float duration_ms
  }
```

*A wide event is the SERVER span with everything attached. Merchant ID is a column here, not an index key, so 48,000 merchants cost nothing extra.*

Wide events aren't free. A 4 KB span per request at 140 requests a second is about 48 GB a day for one service, so you sample healthy ones (Chapter 2). They don't replace metrics for alerting: metrics detect, events diagnose. And field names need a standard (semantic conventions, Chapter 2), or every team invents its own `merchantId`, `merchant_id` and `MerchantID`. Log Analytics copes well with wide rows, because the `Properties` column is a dynamic bag you can extract fields from at query time.

> **Interview tip:** if asked "logs or wide events?", say: "for request-scoped data, I enrich one SERVER span per service with all the context, and log separately only for events that aren't request-scoped or need their own record, such as audit. I alert on metrics and diagnose with the enriched spans."

### Signal correlation: walking from an alert to a line of code

The signals are only powerful together. Each one is the right tool for one step of an investigation, and the **trace ID** is the thread that lets you walk between them without guessing.

You already know correlation IDs and W3C Trace Context from the Services track; here's the recap in two sentences. Every request gets a trace ID at the edge, and every service passes it on in the `traceparent` header and stamps it on every span and log record it writes. [Chapter 2](#sre-otel) goes into the header in detail, and the Services track [walks one checkout through it hop by hop](#services-observability/h-watch-ananya-s-checkout-carry-its-passport).

What this chapter adds is the **investigation path** across signals:

```mermaid
sequenceDiagram
  participant Alert as Burn-rate alert
  participant Graf as Grafana RED panel
  participant Ex as Exemplar dot
  participant Tr as Trace waterfall
  participant Logs as Logs for the trace
  participant Prof as Profile for the span
  Alert->>Graf: checkout SLO burning fast, open the panel
  Graf->>Ex: p99 jumped at 02.47, click a dot in the slow bucket
  Ex->>Tr: open trace 4bf92f35 by trace ID
  Tr->>Tr: 9.87 s in INTERNAL wait for acquirer connection
  Tr->>Logs: filter logs on trace ID and span ID
  Logs-->>Tr: pool.max_connections is 4, config version 02.44
  Tr->>Prof: optional, profile samples tagged with the span ID
  Prof-->>Tr: threads parked in the pool semaphore
```

*Metrics detect, exemplars choose a request, traces locate the hop, logs explain the event, profiles explain the code. Each step is one click because every signal shares the trace ID.*

The links that make this work: log records written inside a span carry its `TraceId` and `SpanId` (the `OperationId` column in Application Insights); histogram exemplars carry trace IDs; the Collector's **spanmetrics** connector builds RED metrics from spans before sampling, with exemplars pointing back (Chapter 2); and resource attributes such as `service.version` and `k8s.pod.name` let you pivot to "what else happened on this pod in this version". Add one more: **deployment and config changes as annotations** on every graph. A "02:44 config change" marker alone would have saved most of the blackout's diagnosis time.

> **Try this yourself:** pick any request in a service you own. Starting from its trace ID only, can you find (1) its span tree, (2) every log line it produced in every service, (3) the metric bucket it fell into, and (4) the deployment version of every service it touched? Time yourself. Every gap you hit is a missing link, and every missing link will cost you minutes in the next incident.

## Boundaries, trade-offs and anti-patterns

### When to use it

- **Metrics** for anything you alert on, anything with an SLO, long-term trends and every bounded resource. RED for every service, USE for every resource. Cheapest per question, never sampled.
- **Structured logs** for events that aren't request-scoped, audit records that must be complete, and detail that doesn't fit in a span. Always with a trace ID when one exists.
- **Traces** for every synchronous and asynchronous hop of user-facing work, with the SERVER span enriched as a wide event and sampled intelligently (Chapter 2).
- **Exemplars** on every SLO latency histogram.
- **Continuous profiling** for performance work and post-incident analysis; OTel Profiles only in non-critical environments while it's Alpha.

### When NOT to use it

- **High-cardinality metric labels.** No merchant, user, order or trace IDs, raw URLs or error messages on a metric. That was the blackout's hidden cause.
- **100% trace sampling at scale.** It buys a bill and, as Chapter 2 shows, a daily cap that cuts off the traces you need.
- **Vanity dashboards.** Forty panels of CPU per service answer nothing about customers. A wall of green during an outage is worse than no dashboard, because it makes people argue that nothing is wrong.
- **Logs as metrics, or metrics as logs.** Counting log lines for an error rate is slow and fragile; a gauge with a label per request is a log record with the costs of both.
- **99.999% observability ambitions.** Instrumenting every function and keeping every span is the observability version of five nines for an internal report. Instrument boundaries and bounded resources; add depth where incidents ask for it.

### Hard boundaries and costs

- **Metrics cost per series:** label values multiplied, × (buckets + 2) for histograms, × pods. Review new labels like schema changes.
- **Logs and traces cost per event:** events per second × bytes per event × retention. Halving bytes is as good as halving traffic.
- **Aggregation is irreversible.** Store histograms, not precomputed percentiles; you can't add percentiles.
- **Sampling biases counts.** Correct for the sample rate, or count from metrics.
- **Clock skew distorts traces.** A child that starts before its parent means skewed clocks, not time travel.
- **One uninstrumented hop breaks the trace** for everything downstream.
- **Telemetry hides personal data.** Attributes, bodies, URLs and exception messages fall under GDPR and PCI DSS scope; scrub at source and in the Collector.
- **Managed backends have limits** on series, ingestion, query time and dimension values. Check the current docs and alert well before them.

> **How to choose:** detect with metrics (RED, USE, SLO burn), locate with traces (exemplars, waterfalls), explain with logs and span events, and optimise with profiles. Keep metric labels bounded and put everything unbounded on spans. If you can't walk from an alert to a log line by trace ID in one minute, fix that before adding any new signal.

## Templates, formulas and queries

### Template 1: the signal chooser

PulsePay's engineers keep this table next to their IDE. For each question, it names the cheapest signal that answers it.

| Question | Signal | Example |
|---|---|---|
| Is the service meeting its SLO? | Metric (histogram plus counter) | `checkout-api` p99 and error ratio over 30 days |
| Should someone be woken up? | Metric (burn rate) | 14.4× burn over 1 h and 5 m (Chapter 5) |
| Is a resource running out? | Metric (gauge or UpDownCounter) | Acquirer pool in use ÷ max, pool wait p99 |
| Where did this request's time go? | Trace | Waterfall for one slow checkout |
| Which merchants are affected? | Trace attributes or wide events | KQL top-N over SERVER spans |
| Which code is burning CPU? | Profile | Flame graph for `fraud-svc` pods |
| What changed just before it broke? | Deployment events and annotations | Config 02:44 marker on every panel |

### Template 2: the cardinality review (before adding any metric label)

Every new metric or label goes through these questions in code review:

1. **How many distinct values will this label have, today and in two years?** If you can't write the list, it's unbounded. Reject.
2. **What's the series formula?** Multiply the values of every label, times series per label set (histograms: buckets + 2), times exporting pods. Write the number in the pull request.
3. **Does the series count stay under the service's budget?** PulsePay sets a budget of 50,000 active series per service per region as an internal guideline (an illustrative internal number, not a platform limit).
4. **Could this be a span attribute instead?** If the question is "which one?", it's a span attribute. If it's "how many, overall?", it's a metric.
5. **Is the label value controlled by an external party?** Merchant names, user agents and URLs come from outside. Never label with them.
6. **Is there a bounded proxy?** `merchant_tier` instead of `merchant_id`; `status_class` instead of `status_code` if you have many codes; `http.route` instead of the URL.

The series formula, written out:

```text
series(metric) = (Π distinct values of each label) × series_per_label_set × exporting_targets

series_per_label_set = 1                  for counters, gauges, UpDownCounters
                     = buckets + 2        for explicit-bucket histograms (_bucket per le, _sum, _count)

active_series_per_hour ≈ active_entities × combinations_per_entity × targets_per_entity × series_per_label_set
```

Worked against the blackout's histogram: 9,000 × 4 × 6 × 16 = 3,456,000.

### Template 3: the RED and USE dashboard for every service

Each service's Grafana dashboard in `amg-pulsepay` is generated from one template with these rows:

| Row | Panels | Source |
|---|---|---|
| 1. RED | Requests per second by route; error ratio by route; duration p50, p95, p99 with exemplars | OTel HTTP server metrics, histogram with an 800 ms bucket boundary |
| 2. SLO | Availability and latency SLIs, error budget remaining, burn rate | Chapter 4 and 5 recording rules |
| 3. Dependencies | Outbound call rate, errors and duration per dependency | OTel HTTP client and database metrics |
| 4. USE: pools | Utilisation and wait time for every connection, thread and semaphore pool | Custom gauges and histograms |
| 5. USE: runtime | CPU, memory, GC pauses, thread pool queue length | Runtime instrumentation |
| 6. Changes | Deployments and config changes as annotations | Pipeline events |

Row 6 is the cheapest panel you'll ever build and the one that would have saved most of the 45 minutes.

### KQL: RED from the request table

Workspace-based Application Insights stores server spans in the `AppRequests` table of `law-pulsepay-prod`. This query gives RED per service per five minutes:

```kusto
AppRequests
| where TimeGenerated > ago(1h)
| summarize
    Rate = count() / 300.0,
    ErrorRatio = round(100.0 * countif(Success == false) / count(), 2),
    P50 = percentile(DurationMs, 50),
    P99 = percentile(DurationMs, 99)
    by AppRoleName, bin(TimeGenerated, 5m)
| order by TimeGenerated desc, AppRoleName asc
```

If traces are sampled, multiply counts by `ItemCount` (`sum(ItemCount)` instead of `count()`) so the rate reflects real traffic. Better still, alert on metrics, and use this query for investigation.

### KQL: which merchants are affected, from wide spans

```kusto
// Set the window to the incident, here 02:40 to 03:35 yesterday.
let IncidentStart = startofday(ago(1d)) + 2h + 40m;
let IncidentEnd = IncidentStart + 55m;
AppRequests
| where TimeGenerated between (IncidentStart .. IncidentEnd)
| where AppRoleName == "checkout-api"
| extend Merchant = tostring(Properties["pulsepay.merchant.id"]),
         Tier = tostring(Properties["pulsepay.merchant.tier"])
| summarize Total = sum(ItemCount),
            Failed = sumif(ItemCount, Success == false),
            P99 = percentile(DurationMs, 99)
    by Merchant, Tier
| extend FailedPct = round(100.0 * Failed / Total, 1)
| top 20 by Failed desc
```

This is the per-merchant view the sales team wanted, built without a single new metric series.

### KQL: from a trace ID to every log line in every service

```kusto
let op = "4bf92f3577b34da6a3ce929d0e0e4736";
union AppRequests, AppDependencies, AppTraces, AppExceptions
| where OperationId == op
| project TimeGenerated, Type, AppRoleName, Name, DurationMs, Success,
          Message, SeverityLevel, ExceptionType, Properties
| order by TimeGenerated asc
```

Columns that don't exist in a table come back empty, so the union is safe. [Chapter 7](#sre-kql) builds a full forensic toolkit on this pattern.

### KQL: the pool wait time that would have ended the blackout

```kusto
AppDependencies
| where TimeGenerated > ago(2h)
| where AppRoleName == "payments-svc" and Name == "wait for acquirer connection"
| summarize P50 = percentile(DurationMs, 50),
            P99 = percentile(DurationMs, 99),
            Waits = sum(ItemCount)
    by bin(TimeGenerated, 1m), PodName = tostring(Properties["k8s.pod.name"])
| render timechart
```

Internal spans are stored in `AppDependencies` in workspace-based Application Insights. Check how your exporter maps span kinds to tables, because INTERNAL spans can be configured differently.

### PromQL: find the cardinality offenders

In Grafana against `amw-pulsepay`, these queries find which metrics and labels are creating the most series:

```promql
# Top 10 metric names by active series
topk(10, count by (__name__) ({__name__=~".+"}))

# How many distinct merchant_id values does a metric carry?
count(count by (merchant_id) (pulsepay_checkout_duration_seconds_bucket))

# Series per pod for one metric, to see the pod multiplier
count by (pod) (pulsepay_checkout_duration_seconds_bucket)
```

The first query is expensive on a large workspace, so run it over a short range and not on a dashboard that refreshes every 30 seconds.

### Formula: Little's Law for any pool

```text
L = λ × W
  L = average items in the system (connections in use, requests in flight)
  λ = arrival rate (requests per second)
  W = average time each item spends inside (seconds)

Maximum throughput of a pool of N with service time S: λ_max = N ÷ S
Blackout: 4 ÷ 0.35 s ≈ 11.4 per pod; 6 pods ≈ 69 per second; demand ≈ 140 per second
Required pool per pod for 140 per second with 50% headroom: (140 × 1.5 ÷ 6) × 0.35 ≈ 12.3, so at least 13
```

Use it in design reviews for every pool, and export the pool's utilisation and wait time so you can see when you're wrong.

## Azure and code implementation

The code uses the plain OpenTelemetry APIs, exporting OTLP to the node-local Collector that [Chapter 2](#sre-otel) builds; Chapter 2 also explains which distro to wire up.

### 1. .NET: the acquirer pool as a measured resource

This is the fix that matters most for `payments-svc`: the pool becomes a resource with USE metrics and its own span, so the blackout's question has an answer.

```csharp
// Telemetry.cs: one ActivitySource and one Meter per service, names stable across releases.
using System.Diagnostics;
using System.Diagnostics.Metrics;

public static class Telemetry
{
    public const string Name = "PulsePay.Payments";
    public static readonly ActivitySource Source = new(Name);
    public static readonly Meter Meter = new(Name);

    // RED for the business operation. Labels are bounded: route, outcome, method.
    public static readonly Counter<long> Authorisations =
        Meter.CreateCounter<long>("pulsepay.authorisations", unit: "{authorisation}");

    public static readonly Histogram<double> AuthDuration =
        Meter.CreateHistogram<double>("pulsepay.authorisation.duration", unit: "s");

    // USE for the pool: saturation as a wait-time histogram.
    public static readonly Histogram<double> PoolWait =
        Meter.CreateHistogram<double>("pulsepay.acquirer.pool.wait", unit: "s");
}

public sealed class AcquirerPool
{
    private readonly SemaphoreSlim _slots;
    private readonly string _route;
    private int _inUse;
    private int _waiting;

    public AcquirerPool(int maxConnections, string route)
    {
        _slots = new SemaphoreSlim(maxConnections, maxConnections);
        _route = route;
        var tags = new KeyValuePair<string, object?>[] { new("acquirer.route", route) };

        // Utilisation and saturation as observable gauges, read at collection time.
        Telemetry.Meter.CreateObservableGauge("pulsepay.acquirer.pool.in_use",
            () => new Measurement<int>(Volatile.Read(ref _inUse), tags), unit: "{connection}");
        Telemetry.Meter.CreateObservableGauge("pulsepay.acquirer.pool.max",
            () => new Measurement<int>(maxConnections, tags), unit: "{connection}");
        Telemetry.Meter.CreateObservableGauge("pulsepay.acquirer.pool.waiting",
            () => new Measurement<int>(Volatile.Read(ref _waiting), tags), unit: "{request}");
    }

    public async Task<T> RunAsync<T>(Func<CancellationToken, Task<T>> call, CancellationToken ct)
    {
        var started = Stopwatch.GetTimestamp();
        Interlocked.Increment(ref _waiting);
        using (var wait = Telemetry.Source.StartActivity("wait for acquirer connection", ActivityKind.Internal))
        {
            try { await _slots.WaitAsync(ct); }
            finally { Interlocked.Decrement(ref _waiting); }

            var waited = Stopwatch.GetElapsedTime(started);
            wait?.SetTag("pool.wait_ms", waited.TotalMilliseconds);
            Telemetry.PoolWait.Record(waited.TotalSeconds, new KeyValuePair<string, object?>("acquirer.route", _route));
        }

        Interlocked.Increment(ref _inUse);
        try { return await call(ct); }
        finally { Interlocked.Decrement(ref _inUse); _slots.Release(); }
    }
}
```

The authorisation itself enriches the SERVER span (the wide event), adds an event for retries, records an exception properly and logs with a source-generated, structured message:

```csharp
public sealed partial class AuthorisationHandler(AcquirerPool pool, AcquirerClient acquirer, ILogger<AuthorisationHandler> log)
{
    public async Task<AuthResult> AuthoriseAsync(AuthRequest req, CancellationToken ct)
    {
        // Enrich the current SERVER span: high-cardinality data goes here, never on metrics.
        var span = Activity.Current;
        span?.SetTag("pulsepay.merchant.id", req.MerchantId);
        span?.SetTag("pulsepay.merchant.tier", req.MerchantTier);
        span?.SetTag("payment.method", req.Method);
        span?.SetTag("card.bin_range", req.BinRange);          // first six digits bucketed, never the PAN
        span?.SetTag("acquirer.route", acquirer.Route);

        var started = Stopwatch.GetTimestamp();
        string outcome = "error";
        try
        {
            var result = await pool.RunAsync(token => acquirer.AuthoriseAsync(req, token), ct);
            outcome = result.Approved ? "approved" : "declined";
            if (result.Retries > 0)
                span?.AddEvent(new ActivityEvent("acquirer.retried",
                    tags: new ActivityTagsCollection { ["retry.count"] = result.Retries }));
            if (!result.Approved) AuthDeclined(log, req.MerchantId, result.DeclineCode);
            return result;
        }
        catch (OperationCanceledException ex)
        {
            span?.SetStatus(ActivityStatusCode.Error, "acquirer call cancelled");
            span?.AddException(ex);                                  // .NET 9 or later: records an "exception" span event
            AcquirerCancelled(log, req.MerchantId, acquirer.Route);
            throw;
        }
        finally
        {
            var tags = new TagList { { "acquirer.route", acquirer.Route }, { "outcome", outcome }, { "payment.method", req.Method } };
            Telemetry.Authorisations.Add(1, tags);
            Telemetry.AuthDuration.Record(Stopwatch.GetElapsedTime(started).TotalSeconds, tags);
        }
    }

    [LoggerMessage(EventId = 4101, Level = LogLevel.Information,
        Message = "Authorisation declined for {MerchantId} with {DeclineCode}")]
    private static partial void AuthDeclined(ILogger logger, string merchantId, string declineCode);

    [LoggerMessage(EventId = 4102, Level = LogLevel.Warning,
        Message = "Acquirer call cancelled for {MerchantId} on {AcquirerRoute}")]
    private static partial void AcquirerCancelled(ILogger logger, string merchantId, string acquirerRoute);
}
```

The SDK set-up adds bucket boundaries that include the 800 ms SLO line, turns on trace-based exemplars, and uses a **view** to strip any label not on the allow-list, which is the guard that would have stopped the `merchant_id` label at source:

```csharp
builder.Services.AddOpenTelemetry()
    .ConfigureResource(r => r.AddService("payments-svc", serviceVersion: AppInfo.Version))
    .WithTracing(t => t
        .AddSource(Telemetry.Name)
        .AddAspNetCoreInstrumentation()
        .AddHttpClientInstrumentation())
    .WithMetrics(m => m
        .AddMeter(Telemetry.Name)
        .AddAspNetCoreInstrumentation()
        .AddHttpClientInstrumentation()
        .AddRuntimeInstrumentation()
        .SetExemplarFilter(ExemplarFilterType.TraceBased)
        .AddView("pulsepay.authorisation.duration", new ExplicitBucketHistogramConfiguration
        {
            Boundaries = [0.05, 0.1, 0.2, 0.4, 0.8, 1.6, 3.2, 6.4, 10],
            TagKeys = ["acquirer.route", "outcome", "payment.method"]   // allow-list: anything else is dropped
        })
        .AddView("pulsepay.acquirer.pool.wait", new ExplicitBucketHistogramConfiguration
        {
            Boundaries = [0.001, 0.01, 0.05, 0.1, 0.5, 1, 2, 5, 10]
        }))
    .WithLogging()
    .UseOtlpExporter();   // OTLP to the node-local Collector; endpoint from OTEL_EXPORTER_OTLP_ENDPOINT
```

> **Aha!** The view's `TagKeys` allow-list re-aggregates in the SDK, so dropping a label there gives correct numbers. Deleting a label later in the Collector doesn't re-aggregate on its own and can produce duplicate points for what is now the same series. Fix cardinality at the source; use the Collector only as a safety net.

### 2. Python: `fraud-svc` scoring with events and links

`fraud-svc` scores payments and sometimes rescans a batch of earlier payments when a rule changes. The rescan span **links** to the original payment spans instead of pretending to be their child.

```python
import logging, time
from opentelemetry import trace, metrics
from opentelemetry.trace import Link, SpanKind, Status, StatusCode

tracer = trace.get_tracer("pulsepay.fraud")
meter = metrics.get_meter("pulsepay.fraud")
log = logging.getLogger("pulsepay.fraud")

score_duration = meter.create_histogram(
    "pulsepay.fraud.score.duration", unit="s",
    explicit_bucket_boundaries_advisory=[0.01, 0.025, 0.05, 0.1, 0.2, 0.4, 0.8])
rules_matched = meter.create_counter("pulsepay.fraud.rules_matched", unit="{rule}")

def score(payment):
    span = trace.get_current_span()            # the SERVER span created by the Flask instrumentation
    span.set_attribute("pulsepay.merchant.id", payment.merchant_id)
    span.set_attribute("card.bin_range", payment.bin_range)
    started = time.perf_counter()
    try:
        result = engine.evaluate(payment)
        for rule in result.matched:
            span.add_event("rule.matched", {"rule.id": rule.id, "rule.weight": rule.weight})
            rules_matched.add(1, {"rule.family": rule.family})      # bounded: about 12 families
        span.set_attribute("fraud.score", result.score)
        log.info("Payment scored", extra={"fraud.score": result.score, "rule.count": len(result.matched)})
        return result
    except Exception as exc:
        span.record_exception(exc)
        span.set_status(Status(StatusCode.ERROR, type(exc).__name__))
        raise
    finally:
        score_duration.record(time.perf_counter() - started, {"model.version": engine.model_version})

def rescan(batch):
    # One span for the batch, linked to each original payment's span context.
    links = [Link(p.span_context, {"pulsepay.payment.id": p.id}) for p in batch[:128]]
    with tracer.start_as_current_span("fraud rescan", kind=SpanKind.CONSUMER, links=links) as span:
        span.set_attribute("batch.size", len(batch))
        for p in batch:
            score(p)
```

The `explicit_bucket_boundaries_advisory` parameter needs a recent `opentelemetry-api`; on older versions, set the buckets with an SDK `View`. The logging bridge that adds trace IDs to `log.info` records is switched on by the distro or by `opentelemetry-instrument` with logging auto-instrumentation enabled; check the current docs for the exact setting in your distro.

### 3. JavaScript: `merchant-api` with pino and trace IDs

```javascript
// telemetry.js: shared by the merchant-api routes
import { trace, metrics, SpanStatusCode } from '@opentelemetry/api';
import pino from 'pino';

export const tracer = trace.getTracer('pulsepay.merchant-api');
const meter = metrics.getMeter('pulsepay.merchant-api');

// @opentelemetry/instrumentation-pino adds trace_id and span_id to every record automatically.
export const log = pino({ level: process.env.LOG_LEVEL ?? 'info' });

export const payoutRequestDuration = meter.createHistogram('pulsepay.payout.request.duration', {
  unit: 's',
  advice: { explicitBucketBoundaries: [0.05, 0.1, 0.2, 0.4, 0.8, 1.6, 3.2] },
});

export async function requestPayout(req, res) {
  const span = trace.getActiveSpan();                 // SERVER span from the HTTP instrumentation
  span?.setAttributes({
    'pulsepay.merchant.id': req.auth.merchantId,      // on the span: fine
    'pulsepay.merchant.tier': req.auth.tier,
    'payout.currency': req.body.currency,
  });
  const started = performance.now();
  let outcome = 'error';
  try {
    const payout = await payouts.submit(req.auth.merchantId, req.body);
    outcome = 'accepted';
    span?.addEvent('payout.enqueued', { 'messaging.destination.name': 'payouts' });
    log.info({ event: 'payout.submitted', payoutId: payout.id }, 'Payout submitted');
    res.status(202).json({ id: payout.id });
  } catch (err) {
    span?.recordException(err);
    span?.setStatus({ code: SpanStatusCode.ERROR, message: err.name });
    log.warn({ event: 'payout.rejected', err: err.name }, 'Payout rejected');
    res.status(err.status ?? 500).end();
  } finally {
    // Labels: tier and outcome only, 4 × 3 = 12 label sets.
    payoutRequestDuration.record((performance.now() - started) / 1000, {
      'pulsepay.merchant.tier': req.auth.tier,
      outcome,
    });
  }
}
```

### 4. Collector safety net: drop unbounded labels from metrics

Even with views at source, one service will eventually ship a bad label. The Collector on each node drops known unbounded keys from metric data points before they reach `amw-pulsepay`:

```yaml
processors:
  transform/metric-label-guard:
    error_mode: ignore
    metric_statements:
      - context: datapoint
        statements:
          - delete_key(attributes, "merchant_id")
          - delete_key(attributes, "pulsepay.merchant.id")
          - delete_key(attributes, "url.full")
          - delete_key(attributes, "user.id")
```

Points that differed only by the deleted key now collide, so treat this as a safety net: newer Collector versions can re-aggregate with an OTTL function (check the current transform processor docs), and you should alert when it fires so the owning team fixes the source.

### 5. Managed Prometheus and Managed Grafana

PulsePay runs Azure Monitor managed service for Prometheus (GA, with 18-month retention in the Azure Monitor workspace) and Azure Managed Grafana on the **Standard** tier with Grafana 12. The **Essential** tier is deprecated, with full deprecation by 31 March 2027, so don't start there.

```bash
# Azure Monitor workspace for Prometheus metrics, and the Grafana instance (Standard tier).
az monitor account create --name amw-pulsepay --resource-group rg-pulsepay-observability --location uksouth
az grafana create --name amg-pulsepay --resource-group rg-pulsepay-observability --location uksouth --sku-tier Standard

AMW_ID=$(az monitor account show -n amw-pulsepay -g rg-pulsepay-observability --query id -o tsv)
AMG_ID=$(az grafana show -n amg-pulsepay -g rg-pulsepay-observability --query id -o tsv)

# Turn on managed Prometheus metrics collection for the AKS cluster and link Grafana.
az aks update --name aks-pulsepay-prod --resource-group rg-pulsepay-prod \
  --enable-azure-monitor-metrics \
  --azure-monitor-workspace-resource-id "$AMW_ID" \
  --grafana-resource-id "$AMG_ID"
```

The same in Bicep, shape only — check the current docs for API versions and the Grafana version property:

```bicep
resource amw 'Microsoft.Monitor/accounts@2023-04-03' = {
  name: 'amw-pulsepay'
  location: location
}

resource amg 'Microsoft.Dashboard/grafana@2024-10-01' = {
  name: 'amg-pulsepay'
  location: location
  sku: { name: 'Standard' }
  identity: { type: 'SystemAssigned' }
  properties: {
    grafanaMajorVersion: '12'
    grafanaIntegrations: {
      azureMonitorWorkspaceIntegrations: [ { azureMonitorWorkspaceResourceId: amw.id } ]
    }
  }
}
```

For targets scraped by the managed add-on, `metric_relabel_configs` with `action: labeldrop` does the same job as the Collector guard; check the current docs for the configuration format.

### 6. Change markers on every panel

The cheapest fix from the blackout review: every deployment and config push writes a Grafana annotation tagged with the service and version. The pipeline step, shape only (the token is a Grafana service account token held in Key Vault, or an Entra token; check the current docs for Managed Grafana authentication):

```bash
curl -sS -X POST "$GRAFANA_URL/api/annotations" \
  -H "Authorization: Bearer $GRAFANA_TOKEN" -H "Content-Type: application/json" \
  -d "{\"tags\":[\"deploy\",\"payments-svc\",\"config\"],\"text\":\"payments-svc config $CONFIG_VERSION by pipeline\"}"
```

### Production checklist

- [ ] Every service has a generated RED dashboard with a duration histogram that has a bucket boundary at its SLO threshold (800 ms for checkout).
- [ ] Every pool, semaphore and bounded queue in code exports utilisation, waiting count and wait-time histogram (USE).
- [ ] Metric labels are on an allow-list per instrument (views at source), with a series estimate in every pull request that adds a label.
- [ ] No merchant, user, order, payment or trace IDs, raw URLs or error messages on any metric; a Collector guard drops known offenders and alerts.
- [ ] Trace-based exemplars are on for every SLO histogram and visible in Grafana.
- [ ] SERVER spans are enriched as wide events with merchant, tier, method, route, version and outcome.
- [ ] Logs are structured, use message templates, carry trace and span IDs, and contain no personal or card data.
- [ ] Deployments and config changes appear as annotations on every dashboard.
- [ ] Active series per service and per workspace are tracked, with an alert well below the managed service's limits.
- [ ] OpenTelemetry Profiles is trialled outside critical paths only, while it's Alpha.
- [ ] The "trace ID to every log line" query is in the on-call runbook and has been rehearsed.

## War stories

> **War story:** *The dashboard that said "No data" for two weeks.* This is PulsePay's own. A `merchant_id` label added for the sales team turned 54,000 series into about 3.8 million, the checkout panel's query timed out, and the panel showed "No data". Because "No data" isn't red, nobody noticed until the blackout, when it was the one panel that would have shown the failure. **Lesson:** treat "No data" on a critical panel as an alert in its own right, and review metric labels like schema changes.

> **War story:** *The green CPU.* A common pattern in public incident write-ups: thread-pool starvation sends latency to 30 seconds while CPU goes *down*. The team scales out by hand (CPU-based [autoscaling](#k8s-autoscaling) sees nothing to do), and nothing improves, because new pods starve too. The fix is async I/O instead of synchronous waits. **Lesson:** low CPU during high latency means work is waiting, not working. Look for the saturated resource, and measure thread-pool queue length as a USE metric.

> **War story:** *The debug line that cost more than the service.* A team added a log line inside a per-item loop to debug a pricing issue, at INFO level, "just for a day". It stayed for three months. Each request processed about 200 items, so one request produced 200 lines. The line became the largest single cost in the team's monitoring bill. **Lesson:** never log per item in a loop; summarise per batch, put the detail on the span as an event or attribute, and give every debug change an expiry date.

## Interview corner

**Q1. What's the difference between monitoring and observability?**

Monitoring checks for failure modes you anticipated: you choose metrics and thresholds in advance and alert when they're crossed. Observability is the property of a system that lets you explain behaviour you *didn't* anticipate, from telemetry you already collect, without shipping new code. In practice that needs high-cardinality, high-dimensional, connected data, usually enriched spans and structured events joined by trace ID, plus cheap metrics for detection. You still need monitoring (SLO burn-rate alerts are monitoring), but in a distributed system most incidents are unknown unknowns, so monitoring alone tells you *that* something's wrong, not *why*.

**Q2. Why is putting a customer ID on a metric label dangerous, and what do you do instead?**

Every distinct label combination is a separate time series that the backend has to index, usually in memory. Series count is the product of the distinct values of each label, times the series per label set (buckets plus two for a histogram), times the exporting pods. With 48,000 merchants, a 1,920-series-per-pod histogram becomes millions of active series, ingestion costs rise, limits throttle, and queries time out. Instead, keep labels bounded (tier, route template, region, outcome), put the customer ID on the SERVER span as an attribute, attach exemplars to the histogram so a slow bucket links to real traces, and answer per-customer questions with a query over spans or wide events.

**Q3. RED or USE?**

Both, on different things. RED (rate, errors, duration) is for services: it measures how callers experience you. USE (utilisation, saturation, errors) is for resources: CPU, memory, and also connection pools, thread pools, semaphores and queues. RED tells you that a service is slow; USE tells you which resource ran out. A classic trap is a service that's slow because a pool is saturated, which shows *low* CPU. I'd add that every bounded resource in your own code needs USE metrics, because the platform won't give them to you.

**Q4. How do you get from an alert to the root cause across signals?**

The alert fires on a metric (ideally an SLO burn rate). On the RED panel, I pick the bad interval and click an exemplar in the slow bucket, which opens a real trace. The waterfall shows which hop took the time or failed first. I filter logs by that trace ID to read the exact events, check deployment annotations for what changed, and if the time is spent inside one span with no children, I look at a profile for that service and period. This only works if every signal carries the trace ID and resource attributes, and if the trace I click was kept by sampling.

## Key takeaways

1. **Monitoring answers the questions you prepared; observability answers the ones you didn't.** Distributed systems mostly fail in ways nobody prepared for.
2. **Each signal has a job.** Metrics detect, traces locate, logs and span events explain, profiles point at code.
3. **Metrics cost per series, logs and traces cost per event.** That one difference drives most design decisions.
4. **Cardinality is multiplication.** Labels × buckets × pods. Keep labels bounded and decided at design time; put unbounded IDs on spans.
5. **RED for services, USE for resources, and pools are resources.** Low CPU during high latency means something is waiting.
6. **Enrich one SERVER span per service as a wide event**, alert on metrics, and diagnose with the events.
7. **Trace IDs and exemplars join everything.** If you can't walk from an alert to a log line by trace ID in a minute, fix that first.

## Sources

- Google: *Site Reliability Engineering* and *The Site Reliability Workbook*, in particular the chapters on monitoring distributed systems and the four golden signals: [sre.google/books](https://sre.google/books/)
- OpenTelemetry: [Signals overview](https://opentelemetry.io/docs/concepts/signals/), [Specification status summary](https://opentelemetry.io/docs/specs/status/), [Logs data model](https://opentelemetry.io/docs/specs/otel/logs/data-model/), [Metrics data model](https://opentelemetry.io/docs/specs/otel/metrics/data-model/) and [Traces API](https://opentelemetry.io/docs/specs/otel/trace/api/)
- OpenTelemetry blog: [Profiles enters public Alpha](https://opentelemetry.io/blog/2026/profiles-alpha)
- Prometheus: [Metric and label naming](https://prometheus.io/docs/practices/naming/) and [Histograms and summaries](https://prometheus.io/docs/practices/histograms/)
- Brendan Gregg: [The USE Method](https://www.brendangregg.com/usemethod.html)
- Tom Wilkie, Grafana Labs: [The RED Method](https://grafana.com/blog/2018/08/02/the-red-method-how-to-instrument-your-services/)
- Charity Majors, Liz Fong-Jones and George Miranda: *Observability Engineering* (O'Reilly, 2022)
- Microsoft Learn: [Azure Monitor managed service for Prometheus](https://learn.microsoft.com/azure/azure-monitor/metrics/prometheus-metrics-overview) and [Azure Managed Grafana overview](https://learn.microsoft.com/azure/managed-grafana/overview)
- Microsoft Learn: [Enable OpenTelemetry in Application Insights](https://learn.microsoft.com/en-us/azure/azure-monitor/app/opentelemetry-enable)
- Microsoft Learn: [Kusto Query Language overview](https://learn.microsoft.com/kusto/query/)
- Microsoft Learn: [High-performance logging in .NET](https://learn.microsoft.com/dotnet/core/extensions/high-performance-logging)
- John Little: "A proof for the queuing formula L = λW", *Operations Research*, 1961
