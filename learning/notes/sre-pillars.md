---
title: Chapter 1 · Monitoring vs observability: logs, metrics, traces and profiles
track: Observability and SRE
date: 2026-12-02
summary: Why PulsePay's green dashboards hid a 45-minute checkout outage, how monitoring differs from observability, the data model, good points and weak points of structured logs, metrics, traces and continuous profiles, the series maths behind the MerchantId cardinality trap, RED and USE, wide events, and how trace IDs and exemplars join the signals into one investigation.
---

PulsePay has about forty services, and every one of them is measured. CPU, memory, restarts: there's a green line for each. Fifteen engineers look at all of it, and nobody can say where the problem is. After this chapter, you know what a wall of green lines leaves out. And you can pick the log, the metric, the trace or the profile that answers your question.

## Learning objectives

After reading this page, you'll be able to:

- Explain how monitoring differs from observability
- Choose the right signal for a question
- Calculate how labels multiply the number of time series
- Apply the RED and USE checklists
- Follow one trace ID across logs, metrics and traces

## In short

**Monitoring** tells you if the things you already thought of are healthy. **Observability** lets you ask a question you did not think of before. You get the answer from the data the system already sends out, without stepping through it with a debugger.

Monitoring is like a set of warning lights. Observability is like a flight recorder plus a good investigator.

You get observability from four signals (types of data). Each one is good at a different job:

1. **Structured logs** record single events as named fields, not sentences. They answer "what exactly happened to this request?"
2. **Metrics** are numbers added up over time: counters, gauges and histograms. They are cheap, fast and very good for alerts and trends. They answer "how much, how often, how fast, overall?"
3. **Traces** record the path of one piece of work across services, as a tree of timed **spans** (steps), with attributes, events and links. They answer "where did the time go, and which step failed?"
4. **Continuous profiles** take samples of what the code is running, on all servers, all the time. They answer "which line of code is using the CPU or holding the lock?" OpenTelemetry's Profiles signal entered **public Alpha** (early test release) **in March 2026**. So it looks promising, but do not depend on it in production yet.

Three ideas join them:

- **Cardinality** is the number of different label combinations a metric has. Each one is a separate time series that must be indexed. If you put an ID with no limit, such as `MerchantId`, on a metric, the series count jumps from tens of thousands to millions. Very detailed values belong on spans and log records, stored as rows, not as index keys.
- **RED** (Rate, Errors, Duration) shows how a *service* treats the people who call it. **USE** (Utilisation, Saturation, Errors) shows how a *resource* copes. A connection pool (a fixed set of shared connections) counts as a resource.
- **Correlation** (linking): every signal carries the same **trace ID**. Histograms carry **exemplars**, which are sample trace IDs attached to buckets. In a few clicks you go from an alert, to a slow bucket, to one real trace, to its logs.

This chapter is about the signals themselves. [Chapter 2](#sre-otel) is about creating them with OpenTelemetry, sending them through the Collector and sampling them (keeping only some), so you can afford to keep the useful ones.

> 🔗 **Deep dive:** the Services track already teaches correlation IDs, the `traceparent` header and basic structured logging for one app team in [Observability and correlation IDs](#services-observability). It includes [Correlation ID, trace ID, span ID, request ID: untangling the words](#services-observability/h-correlation-id-trace-id-span-id-request-id-untangling-the-words). This chapter expects you to know those words, and goes deeper: the data models, the costs and the maths.

## Words you need

| Word | Simple meaning |
|---|---|
| Telemetry | The logs, metrics and traces that software sends out |
| Signal | One type of telemetry: log, metric, trace or profile |
| Structured log | A record of one event, stored as named fields |
| Metric | A number measured again and again over time |
| Time series | One metric with one exact set of label values |
| Label | A name and value on a metric, such as `region` |
| Cardinality | The number of different values or combinations |
| Trace | The path of one request through all the services |
| Span | One timed step inside a trace |
| Profile | A record of which code uses the CPU or memory |
| Exemplar | One sample trace ID attached to a metric |
| Histogram | Counts of how many values fall in each range |
| p99 | 99 out of 100 requests are faster than this time |
| Connection pool | A fixed set of open connections that requests share |
| Saturation | A resource is full, and work must wait |

## The 3:00 AM outage

Listen to what the people on the call ask each other. Every question without an answer comes back later in this chapter.

### Week 1, Thursday 02:44: a small change

On your fourth day, at 03:15, fifteen people are on video in the incident call (the bridge call). Someone has shared a Grafana screen: forty services, every CPU line green, every memory line green, not one red dot.

In the chat, support has pasted a message from a fashion merchant (a shop) in the middle of a flash sale. It says: "Your checkout is broken and we're losing sales every minute."

Somebody unmutes and says the sentence this chapter is about: "But everything's green." It is. And for another twelve minutes, nobody on the call can say which of 40 services is failing.

Here is how it happened.

You start at PulsePay on a Monday. By Thursday morning you have a story to tell.

**Amit** is a careful backend engineer on `payments-svc`. This service calls PulsePay's card acquirer (the company that processes card payments) to authorise (approve) payments. On Wednesday, the acquirer's test team had complained that PulsePay's test environment opened too many sockets (connections) to them. Amit added a setting to the shared configuration file:

```json
{
  "AcquirerClient": {
    "MaxConnectionsPerServer": 4,
    "TimeoutSeconds": 10
  }
}
```

He meant it for the test (sandbox) profile. The configuration system joined profiles in an order nobody had written down, so the value also reached production.

At PulsePay, configuration changes did not go through the deployment pipeline. A script pushed them, with no canary (small first test), no automatic rollback and no deployment marker on any dashboard. At 02:44 the script sent the change to all six `payments-svc` pods at once.

Before the change, each pod could hold up to 200 connections to the acquirer. After it, each pod could hold four.

### 02:47: the queue nobody could see

At three in the morning, PulsePay has little traffic, but not zero. That night, a fashion merchant was running a midnight flash sale for customers in several European time zones. Normal overnight EU traffic added the rest. Checkout demand was about **140 authorisations a second**.

An authorisation call to the acquirer takes about 350 ms. **Little's Law** shows how much work four connections per pod can handle. The law says: the average number of things inside a system = how many arrive per second × the time each one spends inside.

- concurrency = throughput × latency, so throughput = concurrency ÷ latency;
- per pod: 4 connections ÷ 0.35 s = about **11.4 authorisations a second**;
- six pods: about **69 a second**;
- demand: about **140 a second**.

Only about half of the requests could be served. The other half waited in a queue inside `payments-svc` for one of the four connections. The queue grew every second, so the waiting time grew too.

Then requests reached the 10-second timeout in `checkout-api`, and the shopper saw "Something went wrong, please try again". Many shoppers pressed the button again, which added more requests to the queue.

This is the important part. **Waiting does not use CPU.** A request that is waiting for a connection costs almost nothing. CPU on `payments-svc` fell from 31% to 18% because the pods were doing *less* work. Memory stayed at 41%.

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

*The problem was a queue inside a process that looked healthy. Nothing on the dashboard measured the queue, so nothing turned red.*

### 03:09: fifteen people, one call, no answers

Nobody at PulsePay noticed first. At 02:58 the flash-sale merchant phoned PulsePay's support line. At 03:04 support passed it to the on-call engineer, **Anjali**. Anjali had muted the alerts channel weeks ago. It sent about 400 alerts a night, and almost all were useless ([Chapter 5](#sre-burn-rate) fixes that).

Anjali opened a bridge call at 03:09. By 03:15 fifteen engineers had joined. This is what they could see:

- **Infrastructure dashboards**: CPU, memory, restarts and server health for all 40 services. All green.
- **A "Checkout health" dashboard**, built for the sales team two weeks earlier. Its main panel showed "No data", and it had done so for two weeks.
- **Container logs**: free text from every service, all mixed together. `payments-svc` was writing `Error calling acquirer: The operation was canceled.` 500 times a minute, with no merchant, no trace ID, no pool name and no wait time.
- **Application Insights** for `checkout-api` showed 504s (timeout errors) from `payments-svc`. But the trace stopped there, because `payments-svc` used a different tracing SDK (the problem in [Chapter 2](#sre-otel)).

So the people on the call argued. The `checkout-api` team said the problem was in `payments-svc`. The `payments-svc` team pointed at CPU 18% and said they were hardly working.

Someone blamed the acquirer. Someone else suggested a restart of `checkout-api`. This happened at 03:22 and made things worse for two minutes while new pods warmed up.

At 03:27, Amit joined the call, read the chat history and said quietly: "I pushed a config change to `payments-svc` at 02:44. It touched the acquirer client. Could that be it?" It was.

The change was rolled back at 03:29, the pods picked up the old value, the queue emptied, and checkouts worked again at 03:32.

**Forty-five minutes** from the first failure to recovery.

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
    03.27 : Amit links his 02.44 change to the symptoms
  section Recovery
    03.29 : Config rolled back
    03.32 : Queue drained, checkouts recover
```

*The fix took two minutes. Finding where to apply it took most of the rest of the time.*

### What the 45 minutes were spent on

**Kiran**, PulsePay's new SRE lead, went through the timeline with you the next morning. She divided it into stages:

```mermaid
pie title Where the 45 minutes went
  "Detection, nobody at PulsePay noticed" : 11
  "Mobilisation, getting people on a call" : 11
  "Diagnosis, arguing about which service" : 18
  "Fix, rolling back the config" : 2
  "Recovery, queue draining" : 3
```

*Noticing the problem and finding the cause took 29 of the 45 minutes. Both are observability problems, not problems of engineering skill.*

Kiran led the blameless review (a review that does not blame people). She started by saying, before anyone else could: "Amit raised his own change at 03:27, which is what ended this. The system let a config change reach production with no canary, no marker on any dashboard and no signal that would have shown its effect. We're here to fix the system." Nobody argued.

### What the review found

The review found six problems. Four of them are the topic of this chapter:

1. **Every dashboard measured the machines, not the work.** Nothing measured checkout success rate, authorisation time or the acquirer connection pool. The system was failing at its job while the servers had little to do.
2. **The one dashboard about the work was broken by cardinality.** A developer wanted to give the sales team a chart for each merchant. So the developer added `merchant_id` as a label on the checkout metrics. With about 48,000 active merchants, the number of series grew about seventy times.
   The queries behind the panel timed out, and it quietly showed "No data". The developer did what they were asked. Nothing warned them that it was dangerous.
3. **Logs were sentences, not data.** You could only search the text, across 40 services, during an outage.
4. **There was no way to ask a new question.** "Are authorisation calls waiting before they're sent?" would have solved the outage in two minutes. No signal could answer it, because nobody had thought to ask it before.
5. Traces broke between services, because three different tracing SDKs were in use (Chapter 2).
6. Config changes did not go through the pipeline, with no canary and no rollback (Chapter 9 covers how the GameDays, or planned failure tests, show this).

### Vikram's question

**Vikram**, the CTO, read the review on Friday. He called you, Kiran and two department heads into one room. **Divya**, Head of Product, wanted to know if this meant another month with no new features. **Pankaj**, Head of Operations, wanted a deploy freeze (no releases) until "the monitoring is fixed".

Vikram asked one question: "If the next outage is something none of us has imagined yet, how long will it take us to find it?"

That is observability in one sentence. You wrote the target on his whiteboard:

> **Any new question about a checkout, answered from existing telemetry in under five minutes, without deploying code.**

The rest of this chapter is how to get there:

- what each signal is made of;
- what it is good and bad at;
- why the `merchant_id` label broke the dashboard;
- how the signals join, so an engineer can go from an alert to the line of code.

## How it works under the hood

There are four signals, and two questions for each one: what can it answer, and what does it cost?

> [!IMPORTANT]
> Metrics cost per series. Logs and traces cost per event. This difference drives many design choices.

### Monitoring vs observability: the warning light and the flight recorder

Think about a car. The dashboard has a few warning lights: oil pressure, engine temperature, battery. An engineer designed each light in advance, knowing that this failure was common and dangerous. That is **monitoring**. You decide before what "broken" looks like, measure it, and alert when the number crosses a line.

Now think about a plane's flight recorder. It does not decide in advance what will go wrong. It records hundreds of values, all the time, with enough detail that investigators can rebuild any failure later, even a new one.

That is closer to **observability**. You record rich, connected data about every piece of work, so you can ask any question later.

The word comes from control theory (the engineering of control systems). A system is *observable* if you can work out what is happening inside it from what it sends out.

Monitoring is not old-fashioned. An SLO burn-rate alert (how fast you use up your allowed failures) is monitoring, and it is the best alert you will ever write. The difference is what happens *after* the warning. Monitoring tells you *that* checkout is failing. Observability lets you find *why*, even when the reason is new.

> **Aha!** Monitoring is a set of answers you prepared. Observability is the ability to ask new questions. PulsePay had an answer ready for "is the CPU high?", and nobody had asked that question in years.

**In plain English:** monitoring is checking the things you already know can break. Observability is being able to work out what broke when you have never seen it before, using only the data the system already gives.

But people read a flight recorder after the crash, and they have weeks. Your data must answer while the outage is still running, in minutes, for a tired engineer at 3 AM. So observability also means the data is quick to search, not only recorded.

**A worked example: the outage, asked both ways.** These are the questions the call needed answers to, and which kind of tool could have answered them that night:

| Question at 03:15 | Monitoring (prepared panels) | Observability (rich, linked events) |
|---|---|---|
| Is checkout failing? | Yes, if there was a panel for checkout errors. PulsePay's was empty | Yes: count failed SERVER spans on `checkout-api` |
| Which service is the failure coming from? | Only if someone had built a panel for each dependency | The trace waterfall (timeline view): 9.87 s inside `payments-svc` |
| Is it the acquirer or us? | No prepared panel | Split `payments-svc` time by step: nearly all of it waiting for a connection |
| What changed at 02:44? | Not on any dashboard | Group failures by version and config: everything after 02:44 |

A checkout SLI (a measured share of good checkouts, [Chapter 4](#sre-slos)) would have answered the first row and woken someone. Only linked, detailed events answer the other three. Those three were the 18 minutes of arguing.

> **Boundary check:** observability is something you build into a system, not a product you buy. A tool that says "observability" on the box still answers only from the fields you recorded. If no span records the pool wait time, no query can find it.
>
> Monitoring is still necessary. You cannot discover an outage at 3 AM by exploring. Something prepared must wake you.

**Edge cases and exceptions:**

- **Outside systems you cannot see into.** You cannot see inside the acquirer. You can record your side of the call exactly: time to connect, time in the queue, time on the network, response codes and the acquirer's own reference number. Put a lot of detail on that span.

### Known unknowns and unknown unknowns

A useful way to see the difference is to sort the questions an on-call engineer may need to answer:

- **Known knowns** are facts you track and understand: the checkout SLO (target) is 99.9%.
- **Known unknowns** are questions you know you will need to ask, so you prepare the answer in advance. Examples: "is the error rate above 1%?", "is the queue length above 10,000?" Monitoring handles these well. You build a dashboard panel and an alert.
- **Unknown unknowns** are questions you did not know you would need. For example, on the new acquirer route: "are merchant authorisation calls waiting more than 2 seconds for a connection, only on pods that started after 02:44?"
  Nobody builds a dashboard for that in advance. You can only answer it if every authorisation recorded its wait time, route, merchant, pod and trace ID. That data must be something you can split in any way.

Systems made of many services mostly fail in the third way. You usually design out the failures you can predict. The ones that reach production are the ones nobody predicted.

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

*Classic monitoring lives in the bottom-left. The question that would have ended the outage was in the top-right. Only rich, linked events can answer it.*

> **Interview tip:** when they ask "monitoring vs observability", do not say "observability is logs, metrics and traces". Those are types of data. You can have all three and still not be observable. Say: "monitoring checks known failure types; observability lets me debug *unknown* failure types from data I already have. That needs connected data with many fields and many different values."

**An everyday comparison:** a doctor's routine check measures blood pressure, weight and cholesterol. Those are known unknowns, each with a prepared chart.
A patient with a new, strange symptom needs something else. The doctor needs a full history to question freely, from "when did it start?" to "what changed in your routine?" Unknown unknowns need the history, not more charts.

> **Boundary check:** you can only ask new questions about things you recorded. You can answer an unknown unknown when its *answer* is in fields you already save, even if nobody predicted the *question*. If pool wait time was never recorded, no query can create it. So the habit is "record a lot of detail about every piece of work", not "predict every failure".

> **Mini-challenge:** sort these three questions from the week after the outage into known known, known unknown or unknown unknown.
> (a) "What's checkout's SLO target?" (b) "Is the checkout error rate above 1% right now?"
> (c) "Do declines rise only for Apple Pay payments on the EU acquirer route from Android app version 6.2?"
>
> <details><summary>Answer</summary>
>
> (a) is a known known: a fact you track. (b) is a known unknown: you knew you would ask, so it gets a panel and an alert. (c) is an unknown unknown: nobody builds a panel for that combination. You can only answer it if every checkout's span carries payment method, acquirer route, platform and app version as attributes you can group by.
>
> </details>

### The four signals at a glance

Each signal gives a different balance between **detail** and **cost**. This is the summary before we look at each one:

| Signal | Unit of data | Cost grows with | Best at | Worst at |
|---|---|---|---|---|
| Structured logs | One record per event | Number of events × size | Exact detail of one event | Trends; volume at scale |
| Metrics | One number per time series per interval | Number of **series**, not traffic | Alerts, trends, SLOs, cheap long storage | Explaining one request; splitting by values with many options |
| Traces | One span per operation, grouped by trace ID | Number of spans × size, before sampling | Where time goes and what caused what, across services | Long-term totals after sampling |
| Profiles | Code samples added up over a time window | Sampling frequency × number of servers | Which code uses CPU, memory or locks | Anything outside one process's code |

The surprising column is "cost grows with". A counter of a million checkouts a second costs the same as a counter of one checkout: one number per interval. Metrics cost money for each **different series**. Logs and spans cost money for each event. This difference explains most of the advice in this chapter.

**An everyday comparison:** a hospital ward uses all four:

- The bedside monitor shows a few numbers all the time and beeps when one crosses a line: metrics.
- The nurse's notes record what happened and when, in detail: logs.
- The patient's journey from emergency to X-ray to surgery, with a time at every handover, is a trace.
- The MRI scan shows what is happening inside one organ: a profile.

No doctor decides from the beeping alone, and nobody gives every patient an MRI every minute.

**A worked example: one minute of the outage in each signal.** At about 140 checkout attempts a second, one minute is about 8,400 checkouts (sizes illustrative):

| Signal | What one minute of the outage produced | How cost behaves |
|---|---|---|
| Metrics | The same few thousand series, one sample each, whether 8,400 or 8 million checkouts happened | Flat |
| Logs | 500 cancel lines from `payments-svc` alone, plus the lines from every other service | Grows with traffic and with errors |
| Traces | About 8,400 traces of 6 to 10 spans each, before sampling | Grows with traffic × number of steps |
| Profiles | A few code samples per pod per second, added up | Grows with number of servers, not traffic |

The failure *increased* the number of log lines at the exact moment everyone needed to search them, while metric cost stayed flat. Remember this difference when you decide where alerts come from.

> **Boundary check:** these are the usual cost patterns, not laws. A label with no limit makes metrics expensive, and filtering at the source makes logs cheap.

### The data model underneath

OpenTelemetry defines a data model (record shape) for each signal.

"Do I have to learn all these fields?" asks Anjali, in front of the diagram.

"No," says Kiran. "Just look at what each box *contains*. At 3 AM, you can only search for what's in the box."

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

*Every signal is attached to a **resource** (which service, which pod, which region). The trace ID and span ID link records from different signals.*

The **resource** says "who": the service, version, environment, pod and region that produced the data. It is attached once for each group of records sent, so it is cheap to add a lot of detail; [Chapter 2](#sre-otel) covers it. For example, "`payments-svc`, production, UK South, this pod" belongs on the resource. "This checkout waited 9,870 ms" belongs in the record.

**In plain English:** every piece of monitoring data answers two questions: *who* sent it (the resource) and *what* happened (the record). Trace and span IDs are the reference numbers that let you join related records.

**An everyday comparison:** the resource is the sender's address on a parcel, and the records are the items inside. You write the address once, however many items there are. That is why detailed resource attributes are cheap.

> **Boundary check:** resource attributes describe the *process*, so they must not change while it runs. Do not put a merchant ID on the resource. It is set once at start-up, so every record from that pod would carry the first merchant it saw. Data about one request goes on spans, log records and, only if the values are limited, metric attributes.

**Edge cases and exceptions:**

- **Missing `service.name`.** The SDK uses `unknown_service` instead (some languages add the process name), and every unnamed service ends up in one group. Set the name yourself, and fail the deployment if it is missing.
- **Resource attributes can become labels.** Some metric back ends turn resource attributes into labels, so a pod name multiplies the series like any other label. Only turn into labels the ones you search by.

### Structured logs: events as data, not sentences

A **log record** is the oldest signal: something happened, and the code wrote it down. PulsePay had logs. The problem was that the logs were **sentences**:

```plaintext
02:51:07 ERROR Error calling acquirer: The operation was canceled.
```

A sentence is written for a person reading one line. During an outage, nobody reads one line. They need to ask questions across millions of lines: how many, for which merchants, on which pods, after which deploy, with what wait time.

To get those answers from sentences, you need a text-matching pattern (regular expression) for every way every developer ever wrote the message.

A **structured log** records the same event as named fields, each with a type:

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

Now "average pool wait time by pod since 02:44" is a one-line query, and so is "which merchants were affected". The `body` keeps a **message template** with placeholders, not the finished text. So all records of this kind have the same body and can be grouped.

The OpenTelemetry log data model holds timestamps and a **SeverityNumber** (1 to 24, in groups from TRACE to FATAL). It also holds the **Body**, **Attributes**, the **TraceId** and **SpanId** (filled in automatically inside an active span), and the **Resource**.

You do not need to learn a new "log API". Logs are **stable through the Bridge API**. Your existing library (`ILogger`, Python `logging`, pino) stays the API. An OpenTelemetry handler moves its records into the OTel model and adds the trace context. Nobody wanted a fifth logging API.

Logs are good at:

- exact detail about one event (the decline code, the stack trace);
- events that do not fit in a span (start-up configuration, a job summary);
- audit records (proof of who did what).

They fail in four ways:

- **Volume.** Cost grows with traffic. A debug line inside a loop becomes the biggest item on the bill (in [Chapter 6](#sre-azure-monitor), **Seema**'s Log Analytics bill grows three times).
- **Free text.** Every question becomes a regex (text pattern), and it stops working without any warning when someone rewrites a message.
- **No context.** A log line without a trace ID cannot be linked to anything.
- **Personal data.** Request bodies in a payments company contain card numbers, emails and IBANs (bank account numbers). Chapter 2's Collector removes them on the way out. The first protection is never to log the body.

> **Watch out!** "Log everything at INFO and filter later" is the most expensive sentence in observability. If you filter later, you have already paid to store it. Decide in the code what each event is worth.

**In plain English:** a structured log is like a form, not a diary. Every event fills in the same named boxes. So a computer can count, filter and group them without guessing what a sentence meant.

**An everyday comparison:** compare a shop receipt with a thank-you letter. The receipt has columns (item, quantity, price, time, till number), and you can add up a thousand of them in a spreadsheet. The letter says "we bought rather a lot of bread on Tuesday", which is nice and impossible to add up.

**A worked example: one question, two kinds of log.** At 03:15 the question is "how long were authorisations waiting for a connection, per pod, since 02:44?"

| | Sentence logs (what PulsePay had) | Structured logs (after the fix) |
|---|---|---|
| Find the records | Search 40 services for "acquirer", then for "canceled" and "cancelled", because both spellings exist | Filter on `event.name == "acquirer.call.cancelled"` |
| Get the wait time | Not in the message, so impossible | `pool.wait_ms` is a number: take its p50 and p99 |
| Split by pod | Read the container name from the label added by the log sender, if it kept one | `k8s.pod.name` is on the resource |
| Time to answer | No answer that night | One query, a few seconds |

> **Boundary check:** structure does not make a log cheap or safe. A structured debug line in a loop is still the biggest item on the bill. A structured field called `card.number` still breaks PCI DSS (the card data security rules). Structure only makes logs easy to search.

**Edge cases and exceptions:**

- **Building the text yourself breaks the template.** `log.LogInformation($"Declined {merchantId}")` creates a different body for every merchant. So records cannot be grouped, and the merchant is not a field. Pass values as template arguments, or use the `[LoggerMessage]` pattern from the code section.
- **Stack traces on many lines.** A plain-text error spread over 40 lines becomes 40 records in a simple log sender. Record exceptions as fields (`exception.type`, `exception.stacktrace`) or as span events, so one exception is one record.
- **Sampling affects logs too.** The Azure Monitor OpenTelemetry Distro for .NET turns on trace-based log sampling by default. When a trace is not kept, its log records are dropped with it. This is usually right for request logs. It is never right for audit records, which must not depend on sampling.

> 🔗 **Deep dive:** how does structured logging with message templates and scopes work in ASP.NET Core? See [Structured logging: logs that machines can query](#services-observability/h-structured-logging-logs-that-machines-can-query) and [Step 3: structured logs with scopes](#services-observability/h-step-3-structured-logs-with-scopes).
> The code section of this chapter adds the `[LoggerMessage]` pattern and the standard field names.

### Metrics: numbers that are cheap because they forget

A **metric** is a number measured again and again over time. Metrics are cheap because the service **adds up the values itself** (aggregation). It does not send one record per checkout.

It adds each checkout to a running number in memory, and every 15 or 60 seconds it sends the current value. A million checkouts become one number per interval.

Adding up also loses something. Once you have added 140 checkouts into one number, you cannot ask which merchant each one was for. The detail is gone on purpose.

**In plain English:** a metric is a running total. The service keeps adding to a few numbers in memory and reports them now and then. It is the cheapest way to know "how much" and "how fast", and no use for "which one".

**An everyday comparison:** the counter on a ticket gate at a railway station. It says 41,200 people came through by 09:00, and the station manager can chart it every minute for years at almost no cost. It cannot say if your friend came through, or where anyone went next.

OpenTelemetry has these instrument kinds:

| Instrument | What it measures | Example at PulsePay | Aggregated as |
|---|---|---|---|
| **Counter** | Something that only goes up | Checkout attempts, authorisations declined | Sum (only goes up) |
| **UpDownCounter** | Something that goes up and down, tracked by changes | Requests in progress, items in a local queue | Sum (goes up and down) |
| **Gauge** | A current value you read or set | Connections in use in the acquirer pool, queue length | Last value |
| **Histogram** | How measured values are spread | Checkout duration, acquirer call duration, pool wait time | Buckets, count, sum, min, max |

Counters and gauges also come in **asynchronous** (observable) forms. In these, the SDK calls your function when it collects data, to read the value. This is the right form for things you read, not count, such as "connections in use".

#### What makes a time series

A **time series** is identified by its metric name plus its full set of **attributes** (Prometheus calls them **labels**). These two are different series:

```promql
pulsepay_checkout_requests_total{route="/v1/checkouts", status_code="200", region="uksouth"}
pulsepay_checkout_requests_total{route="/v1/checkouts", status_code="504", region="uksouth"}
```

The back end keeps an **index** from every different set of labels to its stored values. Index entries are kept in memory where data comes in and where it is searched, because queries must find them fast.

This is why metrics are cheap for each data point but expensive for each series. We will come back to this in the cardinality section.

#### Histograms and why averages lie

A **histogram** counts how many measurements fell into each **bucket** (value range). Suppose the bucket limits are 50, 100, 200, 400, 800, 1,600 and 3,200 ms. A checkout that took 620 ms adds one to the 800 ms bucket. (Prometheus buckets are cumulative "less than or equal to" counters.) From the bucket counts you can estimate any percentile when you query.

You can also add histograms from many pods together correctly. You *cannot* average averages, and you cannot add percentiles from different pods. For example, one pod has a p99 of 1 second and another has 3 seconds. That does not make 2 seconds, because the first pod may have served ten shoppers and the second ten thousand.

Histograms matter because the **average hides the slow few**. Suppose 98 checkouts take 100 ms and 2 take 4 seconds. The average is 178 ms, which looks fine, but 2% of shoppers waited four seconds.

[Chapter 4](#sre-slos) puts this at the centre of the Product vs Ops argument ("average latency 120 ms" hides a p99 of 4 s). The SLO for checkout is **p99 under 800 ms**. So the histogram must have a bucket limit *at* 800 ms.

If it does not, you cannot tell 790 ms from 1,500 ms.

OpenTelemetry also defines **exponential histograms**, where the SDK sets the bucket limits automatically. Check that your back end accepts them before you switch.

One setting causes many "the numbers look strange" tickets: **temporality** (whether values are totals or changes). Prometheus expects cumulative values (totals since start). Some back ends prefer deltas (changes since last time). For example, a pod has counted 500 checkouts, and a minute later 540. A cumulative counter sends 540. A delta counter sends 40.

The SDK can produce either, and the Collector can convert. If they do not match, the graphs go up and down like saw teeth.

**A worked example: reading a percentile from buckets.** In one busy minute, `checkout-api` records 10,000 checkouts. The cumulative bucket counts are (illustrative):

| Bucket `le` | Cumulative count |
|---|---|
| 400 ms | 9,700 |
| 800 ms | 9,880 |
| 1,600 ms | 9,960 |
| 3,200 ms | 9,995 |
| +Inf | 10,000 |

The p99 is the 9,900th fastest checkout. 9,880 finished at or under 800 ms. So the 9,900th is in the 800 to 1,600 ms bucket. Prometheus's `histogram_quantile` assumes values are spread evenly inside the bucket:

- (9,900 − 9,880) ÷ (9,960 − 9,880) = 0.25 of the way through;
- so it reports 800 + 0.25 × 800 = **1,000 ms**.

The true value could be anywhere from 800 to 1,600 ms. The possible error is as wide as the bucket. One thing *is* exact: 120 checkouts (1.2%) took longer than 800 ms, so "99% under 800 ms" was missed.

That is why the SLO limit must be a bucket limit. Counting against a bucket limit is exact. Guessing inside a bucket is not.

> **Boundary check:** histograms answer "how many were slower than X?" exactly, but only when X is a bucket limit. Percentiles between limits are estimates. Wide buckets can make p99 look better or worse than it really is. Exponential histograms make the error smaller, if your back end supports them.

**Edge cases and exceptions:**

- **Counter resets.** When a pod restarts, its counters go back to zero. Prometheus's `rate()` and `increase()` notice the drop and correct for it. A "latest minus earliest" sum written by hand gives nonsense. Always use the rate functions on counters.
- **Gauges miss short peaks.** A gauge is read only when data is collected. A pool that is full for 3 seconds between two 30-second reads may never show it. For every limited resource gauge, also record a wait-time histogram, which records every wait. The code section does this.
- **No data is not zero.** A pod that stops sending leaves a gap, and many alert rules treat a gap as healthy. Decide clearly what "no data" means for each alert.

> **Mini-challenge:** Amit suggests buckets of 100, 250, 500, 1,000 and 2,500 ms for `pulsepay.authorisation.duration`, because "they're round numbers". Checkout's SLO line is 800 ms. What goes wrong, and what is the smallest fix?
>
> <details><summary>Answer</summary>
>
> There is no bucket limit at 800 ms. So you cannot count "slower than 800 ms" exactly. Everything from 501 to 1,000 ms is in one bucket, and meeting the SLO becomes a guess. The smallest fix is to add 800 ms as a limit. Choose buckets around the limits you alert and report on, then fill in the rest.
>
> </details>

#### Exemplars: a door from a number to a request

An **exemplar** is one sample measurement attached to a metric data point, with the **trace ID and span ID** of the request that produced it. Suppose the checkout duration histogram puts a 3.9-second checkout into the 3,200 ms-plus bucket. It can keep that one measurement's trace ID as an exemplar.

On a Grafana panel, exemplars show as dots on top of the latency line. Click a dot in the bad minute, and you open that exact trace. That takes you from "p99 went up" to "here is a slow request, and here is where its time went".

Exemplars are cheap because only a few are kept for each bucket in each interval. The OpenTelemetry SDKs keep them when an **exemplar filter** allows it. The usual setting is **trace-based**: keep exemplars only from requests whose trace is sampled (kept). Then the trace you click really exists in your trace store.

> **Aha!** With exemplars, you can keep metric labels few and still reach the detail. The metric says "the 3.2 s-plus bucket got 41 hits this minute". The exemplar says "here's one of them". The trace says everything else.

> **Boundary check:** an exemplar is a sample, not a full list. You get a few trace IDs for each bucket in each interval. So it shows you *a* slow request, not *the* slowest, and not a fair mix. For "what do all the slow ones have in common?", search the spans.

**Edge cases and exceptions:**

- **Tail sampling can leave an exemplar with no trace.** The SDK picks the exemplar when the measurement happens. A tail-sampling Collector (one that decides after the trace ends) decides seconds later whether to keep the trace. If it drops the trace, the dot opens "trace not found". Make sure the tail sampler keeps slow and failed traces. Those are the ones that exemplars in high buckets point to.

### Traces: the timeline of one unit of work

A **trace** is the record of one piece of work, such as one checkout, as it moves through services. It is a tree of **spans**. Each span is one timed step: an incoming HTTP request, a database query, a call to the acquirer, a message sent to Service Bus.

A comparison that works well: a trace is a **parcel's tracking history**. The tracking number (trace ID) is the same everywhere. Each depot scan (span) records where the parcel was, when it arrived, when it left and which depot sent it on (the parent span).

A span contains:

- **Trace ID** (16 bytes), shared by every span in the trace, and **span ID** (8 bytes), used by this span only.
- **Parent span ID**, which builds the tree. The first (root) span has none.
- **Name**: a short description with few possible values, such as `POST /v1/checkouts` or `acquirer authorise`. Never put IDs in the name.
- **Kind**: SERVER (handling an incoming request), CLIENT (making an outgoing call), PRODUCER and CONSUMER (messaging), or INTERNAL.
- **Start and end timestamps**.
- **Attributes**: name and value pairs about the whole step, such as `http.response.status_code`, `pulsepay.merchant.id` or `acquirer.route`. Values with very many options are safe here.
- **Events**: moments with a time *during* the span, each with its own attributes. "Retry 2 started", "exception thrown", "connection acquired after 9,870 ms". An exception (error) is recorded as an event named `exception` with `exception.type`, `exception.message` and `exception.stacktrace`.
- **Links**: pointers to *other* spans that are related but are not the parent. A batch job that processes 50 messages has one span linked to the 50 sender spans. A retry from a dead-letter queue (the queue for failed messages) links back to the first attempt.
- **Status**: Unset, Ok or Error, with an optional description.

This is the failed checkout, as it would have looked if `payments-svc` had been traced correctly, with the pool wait as its own span:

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

*One look at this timeline answers the question the call spent 18 minutes on. The time was spent waiting for a connection inside `payments-svc`, not calling the acquirer.*

Traces are good at showing where time goes, what caused what across services, and detail about each step. A span is a record, not an index key. So it can carry 50 attributes, including merchant ID and card BIN range (the first digits of the card), with no extra indexing cost. Traces fail in four ways:

- **Lost context.** If one step does not pass the context on, the trace breaks into pieces (the problem in Chapter 2).
- **Queues and background work.** Context does not pass through a queue by itself ([Chapter 3](#sre-async-tracing)).
- **Volume.** You cannot keep every span, so you **sample**. If you sample badly, the trace you need may be gone.
- **Wrong totals.** If you keep 1% of healthy traces, counting traces gives a request rate 100 times too low. Calculate rates from metrics.

But a parcel is in one place at a time, and a checkout can split: `checkout-api` can call `fraud-svc` and the tax service at the same time.

So a trace is a tree with branches that overlap. If you add the times of overlapping spans, the total is too big. Read the **critical path**: the chain of spans that really made the parent wait.

> **Boundary check:** a trace explains one request. It does not tell you how common that story is. Ten slow traces you happened to click might all be the rare 0.1%. Ask "how often?" of metrics or a query over many spans. Ask "how exactly?" of a trace.

**Edge cases and exceptions:**

- **Spans that never end.** A span is never sent if the code throws an error before ending it, or if an `Activity` is never disposed. The trace then has a gap exactly where the slow work was. Use `using` (C#), `with` (Python) or `try`/`finally`.
- **Limits for each span.** The OpenTelemetry SDKs limit attributes, events and links per span (128 each by default) and silently drop the rest. A loop that adds an event for each item loses the last ones. That is why the Python rescan in the code section links at most 128 payments.

> **Mini-challenge:** in the timeline above, the `payments-svc` SERVER span lasts 9,902 ms and its CLIENT call to the acquirer lasts 25 ms. Someone on the call says, "the acquirer is slow, look at the 10-second checkouts". What does the timeline say instead? Why is the acquirer span so short, when calls normally take about 350 ms?
>
> <details><summary>Answer</summary>
>
> 9,870 ms of the 9,902 were spent on the INTERNAL wait for one of the pod's four connections. The CLIENT call only started at 9,981 ms. `checkout-api` gave up at its 10-second timeout about 25 ms later. So the acquirer call was cancelled, not slow. The critical path ends at the wait span: the slow point was inside `payments-svc`, and the acquirer never had the chance to be slow.
>
> </details>

### Continuous profiling: where the code spends its time

Traces tell you *which step* was slow. They do not tell you *which line of code* inside that step used the CPU. Suppose a span says "`fraud-svc` scoring took 900 ms" and there are no child spans. Then you can only guess.

A **profiler** looks at the call stack (which functions are running) of a process many times a second, and counts which functions appear. Add up the samples and you get a **flame graph**: the wider a box, the more time that function used.

**Continuous profiling** runs a light profiler all the time on all servers. So you can open last Tuesday's flame graph for the pod that was slow last Tuesday. Profiles can measure CPU, real elapsed time (wall-clock), memory allocations or lock waiting.

A wall-clock or lock profile of `payments-svc` during the outage would have shown time building up in the pool wait. But this works only if that wait blocked threads (see the edge cases below).

The OpenTelemetry **Profiles** signal is the newest. It entered **public Alpha in March 2026** with an OTLP profiles format. Collector support starts at **v0.148.0**.

The eBPF profiler (it runs inside the Linux kernel) can run as a Collector receiver and profile every process on a server with no code changes. The project says it is not for important production use yet, and no GA date is confirmed.

So check the current status before you plan around it.

The best idea in the design is **correlation**: profile samples can carry the active trace and span IDs. Then "the flame graph for only the slow `fraud-svc` scoring spans" becomes one query. On Azure today, the usual choice for .NET is the **Application Insights Profiler**; check the current docs for supported hosts.

> **Watch out!** Do not build on-call steps that depend on an Alpha signal. Use profiles now for speed work and for study after an incident. Use them in incident response only when the signal is stable and your back end supports it well.

**In plain English:** a profiler looks at what every thread is doing, many times a second, and counts. What appears most often is where the time goes.

**An everyday comparison:** a factory supervisor walks the floor every ten seconds with a notepad and marks what each worker is doing at that moment. By evening, 40% of the marks say "waiting for the forklift". Nobody used a stopwatch, but the notepad is right about where the day went.

But the supervisor only sees workers on the floor. In the same way, a CPU profiler only sees threads that are running on a CPU, so it cannot see work that is *waiting*. To see waits you need a wall-clock or lock profile, and even those only see waits that block a thread.

**A worked example: reading the width of a flame graph.** The profiler samples a `fraud-svc` pod 100 times a second (100 Hz) for 60 seconds while scoring is slow. That gives 6,000 samples (illustrative). Suppose a function appears in 2,400 of them.

It accounts for about 40% of the sampled time, and its box is 40% of the graph's width. If `RuleEngine.Evaluate` is 40% wide and a regular expression inside it is 35% wide, the regular expression is the cause.

No span would have told you, because nobody puts a span around a regular expression.

> **Boundary check:** profiles are based on samples. A function that runs for 2 ms once a minute may never be sampled, and a short profile of a quiet pod tells you little. A profile says where time goes overall, not why one request was slow, unless its samples carry trace and span IDs.

**Edge cases and exceptions:**

- **Async waits do not hold threads.** In .NET, awaiting `SemaphoreSlim.WaitAsync` or `HttpClient`'s internal connection queue frees the thread. A CPU or lock profile of such a service shows very little. The wait only shows in span times and wait-time histograms. Profiles find waits that *block* threads: `.Result`, `lock`, synchronous I/O.

### The cardinality trap: why `MerchantId` broke the dashboard

This is the most expensive mistake in metrics, and PulsePay made it with good intentions. The sales team wanted a chart for each merchant. A developer added the merchant ID as a label on the checkout metrics. Two weeks later, the dashboard that would have shown the outage was empty.

To see why, you need to do the maths for the number of series.

#### Before: a sensible label set

Take two checkout metrics, as `checkout-api` exported them before the change:

- `pulsepay_checkout_requests_total`, a counter. Its labels are `route` (12 routes), `status_code` (8 codes seen in practice), `payment_method` (4: card, Apple Pay, Google Pay, pay-by-link) and `region` (2: UK South and West Europe).
- `pulsepay_checkout_duration_seconds`, a histogram, labelled by `route` (12), `status_class` (5: 1xx to 5xx) and `region` (2). The histogram has 14 buckets, so each label set produces 14 bucket series plus `_sum` and `_count`: **16 series per label set**.

Every series is also labelled automatically with the pod that exported it, and `checkout-api` runs on 20 pods.

The **series formula** multiplies the number of different values of every label, times the series for each label set, times the number of pods that send data:

| Metric | Label product | Series per label set | Per pod | × 20 pods |
|---|---|---|---|---|
| Requests counter | 12 × 8 × 4 × 2 = 768 | 1 | 768 | 15,360 |
| Duration histogram | 12 × 5 × 2 = 120 | 16 | 1,920 | 38,400 |
| **Total** | | | **2,688** | **53,760** |

This is the highest possible number, but it is roughly the right size, and any modern back end can handle it.

#### After: one more label

Now add `merchant_id`. PulsePay has about **48,000 active merchants** (an illustrative figure for this story). The highest possible number is huge:

- histogram: 1,920 × 48,000 = **92,160,000 series per pod**.

Nobody reaches that number, because not every merchant uses every route, status and region. So estimate what is **active** in one busy hour:

- about 9,000 merchants take at least one payment in the hour;
- each one touches about 4 of the 120 histogram label combinations (mostly the checkout route, success and a few errors);
- the load balancer spreads each merchant's traffic over about 6 of the 20 pods in an hour;
- 16 series per label set.

So:

- histogram: 9,000 × 4 × 6 × 16 = **3,456,000 active series**;
- counter: 9,000 merchants × about 6 counter combinations × 6 pods = 324,000.

Together that is about **3.8 million active series**, up from 54,000. That is about **70 times** more, for two metrics.

It gets worse over a day, because of **churn** (old series replaced by new ones). Series for merchants who sold something at 09:00 stay in the index until they go old. The next hour brings a different set of merchants.

Over 24 hours, almost all 48,000 merchants appear. So the number of series *created* per day is several times the active number per hour. Every new series costs index memory and work, even if it only gets one value.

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

*One label with no limit multiplies everything above it. You do not see the damage until queries start to time out.*

#### What actually breaks

The problems arrive in order:

1. **Ingestion cost rises**, because managed Prometheus charges for samples received.
2. **Limits are reached.** Azure Monitor workspaces limit active series and ingestion rate (check the current docs for values). Above the limits, samples are slowed or dropped.
3. **Queries time out**, because "success rate over 24 hours" now reads millions of series. Many dashboards show this error as "No data".
4. At last, **everyone stops trusting the dashboards**.

Application Insights custom metric dimensions have their own value limits, so the same trap exists there too.

#### Where high-cardinality data belongs

The sales team's question ("how is merchant m_81723 doing?") was fair. A **metric label** just cannot answer it. Put the value where many different values are cheap:

| Need | Wrong place | Right place |
|---|---|---|
| Success rate and speed for each merchant | Metric label `merchant_id` | Span attribute `pulsepay.merchant.id` on the SERVER span, searched with KQL over the request table |
| A few big merchants watched closely | Metric label for all merchants | A label with few values, such as `merchant_tier` (4 values: enterprise, large, standard, trial), plus KQL for the one merchant |
| "Which merchants are affected right now?" | A dashboard for each merchant | A KQL top-N (the N highest) over the last 15 minutes of spans or wide events |
| Merchant reports for sales | Live metrics | A daily total from the logs, saved in a reporting store |
| A path from a slow bucket to a merchant | Label on the histogram | An **exemplar** pointing to a trace, whose first span carries the merchant |

You write this quick rule into PulsePay's standard. **A metric label must have a small, known, limited set of values, decided when you design it.** "Small" means tens, not thousands.

- **Never labels:** user IDs, merchant IDs, order IDs, session IDs, trace IDs, email addresses, full URLs with query strings, raw error messages and timestamps.
- **Fine as labels:** route templates (`/v1/checkouts/{id}`), status classes, regions, tiers and true/false values.

> **Watch out!** URL paths are the most hidden form of this trap. `/v1/checkouts/ck_8812` as a label creates one series for each checkout. Always use the **route template** as the label, which the HTTP naming standard calls `http.route`, never the raw path.

**In plain English:** every different combination of label values is a separate line that the metrics database must index and keep. If you add a label with 48,000 possible values, you may get up to 48,000 times as many lines.

**An everyday comparison:** a library card index. One card for each book is fine. Then someone asks for one card for each book *for each borrower*, "so we can see who reads what".

The drawers are full by lunchtime, finding any card takes all afternoon, and the books have not changed at all. Only the index has.

> **Boundary check:** "limited" is not the same as "small". Five labels with 20 values each are all limited, but multiplied they give 3.2 million label sets. Always multiply. Churn counts too, not only the live total. A label with ten live values that change every hour, such as a deployment ID, also fills the index badly over a day.

**Edge cases and exceptions:**

- **Pod churn is cardinality too.** Every rollout and scale-out brings new pod names. A service that deploys 20 times a day on 20 pods creates 400 new pod values a day, for every series. Remove `pod` in recording rules for long-term panels.
- **Error messages get in.** `error="timeout after 10012 ms"` looks limited until you see the number changes every time. Use `error.type` (the exception class or a short code) as the label, never the message.
- **Buckets multiply too.** Going from 14 to 28 buckets takes a histogram from 16 to 30 series for each label set. Choose buckets with care. Do not copy a 40-bucket default everywhere.

> **Mini-challenge:** `notification-worker` sends `pulsepay_notifications_sent_total` with the labels `channel` (email, SMS, webhook), `template` (35 templates), `locale` (11) and `outcome` (success, retry, failed), from 8 pods. A developer wants to add `merchant_id` "just for webhooks". About how many series is that before and after? Assume about 3,000 merchants receive webhooks each hour, each with 2 templates, 1 locale and 2 outcomes, spread over 4 pods.
>
> <details><summary>Answer</summary>
>
> Before: 3 × 35 × 11 × 3 = 3,465 label sets per pod, × 8 pods = 27,720 series at most.
>
> After, for webhooks alone: 3,000 merchants × 2 templates × 1 locale × 2 outcomes × 4 pods = 48,000 extra active series per hour. That is more than the whole metric had before, plus daily churn.
>
> Put `pulsepay.merchant.id` on the webhook delivery span instead. If sales need a view by merchant, give them a KQL query.
>
> </details>

### RED and USE: two checklists for two kinds of thing

When the incident call started, nobody knew which numbers to look at first. Two simple methods solve that, and they look at different kinds of thing.

**RED** is for **services**: anything that receives requests and does work for a caller. For each service, measure:

- **Rate**: requests per second.
- **Errors**: failed requests per second, or the fraction that fail.
- **Duration**: how response times are spread, as a histogram, so you can read p50, p95 and p99.

RED is what the customer experiences. A checkout RED dashboard would have shown errors climbing and p99 stuck at 10 seconds from 02:47.

**USE** is for **resources**: anything with a fixed capacity that work uses up. For each resource, measure:

- **Utilisation**: the share of time, or of capacity, in use.
- **Saturation**: how much work is waiting because the resource is full (a queue length or wait time).
- **Errors**: failures of the resource itself.

USE tells you *why* a service is slow. Everyone uses it for CPU, memory, disk and network. The lesson of the outage is that **a connection pool is a resource too**.

So are thread pools, semaphores (limits on how many can run at once), rate limiters and SNAT ports (ports used for outgoing connections). A pool that is sized on purpose is a [bulkhead](#dp-resilience/h-pattern-bulkhead).

The acquirer pool was 100% used with a growing queue, and none of it was measured. Google's SRE book has **four golden signals** (latency, traffic, errors, saturation). These are basically RED plus the most important part of USE.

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

> **Aha!** CPU is a resource, so it gets USE. But suppose a service is blocked by a pool of four connections. It will show **low** CPU use, exactly because something else is full. A green CPU graph during an incident does not mean all is well. It is a sign to look for the resource you are not measuring.

The practical rule PulsePay chooses: **every service has a RED dashboard made from the same template. Every limited resource in the code (every pool, semaphore and queue) sends utilisation and saturation as metrics.** The code section shows the acquirer pool gauge.

**In plain English:** RED asks "how is this service treating the people who call it?" USE asks "is anything this service depends on running out?" You need both. The first shows the harm, the second finds the cause.

**An everyday comparison:** a restaurant. RED is the dining room: guests per hour, plates sent back, how long diners wait. USE is the kitchen: how busy the ovens are, how many orders are waiting to go out, whether the fryer is broken.

A restaurant with empty ovens can still have a 40-minute wait if only one person is putting food on plates.

**A worked example: the outage in RED and USE.** This is what a RED and USE dashboard would have shown at 03:00. Demand and capacity come from this page. The waiting count is an estimate from Little's Law (illustrative).

| View | Signal | At 03:00 | What it says |
|---|---|---|---|
| RED, `checkout-api` | Rate | About 140 a second, rising as shoppers retry | Demand is normal |
| RED, `checkout-api` | Errors | About half failing with 504 | Something is very wrong |
| RED, `checkout-api` | Duration | p99 stuck at 10 s, the timeout | Requests are waiting, not failing fast |
| USE, acquirer pool | Utilisation | 4 of 4 connections on every pod | The pool is full |
| USE, acquirer pool | Saturation | About 70 a second cannot be served. At about 10 s each, L = λ × W gives about 700 waiting across six pods | A queue is the cause |
| USE, CPU | Utilisation | 18%, down from 31% | Not the cause, and a sign that work is waiting |

Read from top to bottom, that is a diagnosis in under a minute: users are harmed, requests are waiting, one pool is full.

> **Boundary check:** RED suits services that answer requests. For a queue consumer such as `payout-worker`, change the meaning.
> Measure messages processed per second, failures, total time from joining the queue to done, and the age of the oldest message. And USE only covers resources that you know exist.

**Edge cases and exceptions:**

- **Errors that return 200.** A declined card is a successful request and a normal business result. Count declines separately from errors. If not, a wave of fraud looks like an outage, and a real outage hides inside normal decline rates.
- **Averaging across routes.** A RED panel for the whole service can look healthy while one rarely used route, such as refunds, fails completely. Split RED by route template.
- **Library pools send metrics too.** Since .NET 8, `HttpClient` sends its own connection metrics. These include open connections and the time requests wait in a queue for a connection (`http.client.request.time_in_queue`).
  Check the current docs for names and for which meters your distro collects. Collecting them would have shown the outage's queue with no custom code.

> **Mini-challenge:** RED or USE for each:
> (a) the `payouts` Service Bus queue, (b) `merchant-api`, (c) SNAT ports on the AKS outbound load balancer, (d) the database connection pool in `checkout-api`?
>
> <details><summary>Answer</summary>
>
> (b) is a service, so RED. (c) and (d) are limited resources, so USE: in use, waiting or failed requests for one, and errors. (a) is both: USE for the queue itself (length, age of the oldest message, dead-letters). The RED-style view goes to its consumer, `payout-worker`.
>
> </details>

### Wide events: one rich record per unit of work

A checkout could write 30 log lines, 12 metrics and one span with little in it. Instead, send **one wide event per piece of work per service**. This is a single record with every piece of context you might want, often 50 to 200 fields.

For example: merchant, payment method, BIN range, acquirer route, pool wait, retries, fraud score, feature flags, version, pod, time for each step and result.

The idea comes from the authors of *Observability Engineering* (Majors, Fong-Jones and Miranda, O'Reilly, 2022). Every metric added up in advance is a question you chose before. A wide event lets you group and filter on any combination of fields later, so unknown unknowns become queries.

In OpenTelemetry, the natural wide event is each service's **SERVER span**: you **add attributes to it** while the request runs. One span, many attributes, one row.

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

Wide events are not free. A 4 KB span per request at 140 requests a second is about 48 GB a day for one service, so you sample the healthy ones (Chapter 2). They do not replace metrics for alerts: metrics detect, events explain.

And field names need one standard (semantic conventions, Chapter 2). If not, every team makes its own `merchantId`, `merchant_id` and `MerchantID`. Log Analytics handles rows with many fields well, because the `Properties` column is a flexible bag, and you can take fields out of it when you query.

> **Interview tip:** if they ask "logs or wide events?", say: "for data about one request, I add all the context to one SERVER span per service. I log separately only for events that are not about one request, or that need their own record, such as audit. I alert on metrics and find causes with the detailed spans."

**In plain English:** do not leave 30 small notes spread through the code. Write one detailed receipt per request with every fact you might want later, then search the receipts.

**An everyday comparison:** a hospital discharge summary (the report when a patient leaves). One document per stay: who, why they came, what was done, how long each step took, how it ended. A senior doctor checking a strange case reads one record, not 30 sticky notes from different wards.

**A worked example: the unknown unknown as two groupings.** Suppose `payments-svc`'s SERVER span carries `pool.wait_ms` (copied up from the wait span), `acquirer.route`, the version and the pod. The question is "Are authorisations waiting for connections, since when, and where?"

1. Filter spans where `pool.wait_ms` is above 2,000, and count them by pod per minute. The answer: all six pods, starting minutes after 02:44, none before.
2. Group again by `acquirer.route`: every route is affected, so it is not one bad acquirer link.

Two queries, under a minute, no new code.

> **Boundary check:** a wide event is only as good as its fields, and every field costs bytes on every request. With hundreds of attributes, storage and sampling decide the bill. The SDK's limit per span (128 attributes by default) starts to drop fields silently. Wide events also do not replace audit logs: a sampled span can disappear, and an audit record must not.

**Edge cases and exceptions:**

- **`Activity.Current` is not always the SERVER span.** Deep in the code, the current activity may be a child span. Attributes set there go on the child. In ASP.NET Core, get the request's span through `HttpContext.Features.Get<IHttpActivityFeature>()?.Activity`, or add the attributes early in the handler, as the code section does.

### Signal correlation: walking from an alert to a line of code

The signals are only strong when used together. Each one is the right tool for one step of an investigation. The **trace ID** is the link that lets you move between them without guessing.

You already know correlation IDs and W3C Trace Context from the Services track; here they are again in two sentences. Every request gets a trace ID where it enters the system. Every service passes it on in the `traceparent` header and writes it on every span and log record it creates.

[Chapter 2](#sre-otel) explains the header in detail, and the Services track [walks one checkout through it hop by hop](#services-observability/h-watch-geeta-s-checkout-carry-its-passport).

This chapter adds the **investigation path** across the signals:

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
  Prof-->>Tr: stacks in the pool wait, if it blocks threads
```

*Metrics detect, exemplars choose a request, traces find the step, logs explain the event, profiles explain the code. Each step is one click, because every signal shares the trace ID.*

These are the links that make it work:

- Log records written inside a span carry its `TraceId` and `SpanId` (the `OperationId` column in Application Insights).
- Histogram exemplars carry trace IDs.
- The Collector's **spanmetrics** connector builds RED metrics from spans before sampling, with exemplars pointing back (Chapter 2).
- Resource attributes such as `service.version` and `k8s.pod.name` let you ask "what else happened on this pod in this version?"

Add one more: **marks for deployment and config changes** on every graph. A "02:44 config change" mark alone would have saved most of the time spent finding the cause.

> **Try this yourself:** pick any request in a service you own. Start from its trace ID only. Can you find (1) its span tree and (2) every log line it produced in every service? Can you find (3) the metric bucket it fell into, and (4) the deployment version of every service it touched?
> Time yourself. Every gap you find is a missing link, and every missing link will cost you minutes in the next incident.

**In plain English:** correlation means every piece of data about one request carries the same reference number. So you can jump from any one of them to all the others.

**An everyday comparison:** the barcode on a hospital wristband. The pharmacy, the lab, X-ray and the ward all scan the same code, so anyone can get the whole record from any single result. A blood sample with no label is useless, however good the test is.

> **Boundary check:** correlation only links data that was kept. If a trace was sampled out but its logs were kept, the trace ID in the logs leads nowhere, and the other way round too. Use the same sampling choice across signals (trace-based log sampling does this for request logs). And accept that an exemplar or a log line will sometimes point to a trace that no longer exists.

**Edge cases and exceptions:**

- **Work outside a request has no trace ID.** Timers, start-up code and background loops log with an empty trace ID. Start a span for each piece of background work so it gets one.
- **Outside companies start their own trace.** The acquirer will not send your trace ID back. Save its reference number from the response as a span attribute. Then their support ticket can be linked to your trace.

> **Mini-challenge:** in month 2, during a latency spike, Anjali clicks an exemplar in the 3.2 s-plus bucket and gets "trace not found". The exemplar filter is trace-based. Say that the Collector's tail sampling keeps only errors and 1% of everything else. Why is the trace missing, and what is the fix?
>
> <details><summary>Answer</summary>
>
> The trace-based filter only checks the head-sampling flag (the choice made at the start) when the measurement is recorded. The tail decision comes later, in the Collector. A slow request that *succeeded* is not an error, so it had only a 1% chance of being kept, but the exemplar still points to it. Fix: add a latency rule to the tail sampler (keep every trace slower than the SLO limit). Then the traces that exemplars in high buckets point to are always kept.
>
> </details>

### How a metrics storage system works inside

A metrics system stores time series. A series is one metric name with one set of label values, sampled again and again. Knowing its parts helps you design or choose one, even if PulsePay buys a managed service.

```mermaid
flowchart LR
  A["Collectors"] --> Q["Durable buffer"]
  Q --> I["Ingesters"]
  I --> S["Block storage"]
  S --> R["Query service"]
  I --> R
  R --> E["Alert evaluator"]
```

The drawing shows the path from collection to alerts. Collectors gather points and send them in batches. A buffer, such as a partitioned log, absorbs bursts. Ingesters keep recent points in memory and write a log to disk, so a crash loses little. Then they save compressed blocks to cheap object storage.

**Downsampling** keeps summaries, such as one minute or one hour, for old data. It makes long queries faster. Keep sum, count, minimum and maximum, or buckets for percentiles, because you can't rebuild them from an average.

**Cardinality**, the number of different series, drives memory and cost. Limit labels, and reject or cap a source that explodes.

Alerts must keep working when the main system struggles. Evaluate them separately, and watch the metrics system from outside. Test with a traffic burst and a lost ingester.

### Read a trace to find where time goes

Before you change a design for speed, find out how much time each part really takes. A trace shows it as bars on a timeline.

**An everyday example:** your journey to work feels slow. You time each leg before you buy a faster bike, and find that most time is waiting at the station.

Look at two things.

**Calls in a row.** Six calls that wait for each other add up. For illustration, six calls of 40 ms to an on-premises system take 240 ms, and each can have a slow day. A staircase of short bars is the sign. You can ask for all the data in one call, run independent calls in parallel, or keep a local copy that's refreshed by events.

**The share you can change.** A new protocol such as gRPC can cut the time spent turning objects into bytes and sending them. It can't make a database query faster.

This table shows one request of 200 ms, with illustrative numbers.

| Part | Time | Would gRPC help? |
|---|---|---|
| Database query | 150 ms | No |
| Other service logic | 38 ms | No |
| Converting and sending JSON | 12 ms | Partly |

Here a perfect change saves less than 12 ms of 200 ms. With large messages and very frequent calls, the share can be much bigger. Measure it with a trace and a CPU profile, then decide.

**The mistake people make:** quoting a speed test of the protocol alone. Your request is mostly something else.

### When everything slows at the same moment

If many unrelated services slow together, look for something they share. If it happens at a steady interval, look for a timer.

**An everyday example:** every tap in a building loses pressure at seven o'clock. The fault isn't in your tap; everyone showers at once.

Plot one-second or ten-second values, because a one-minute average hides short spikes. Then measure the gap between spikes and match it to timers:

- scheduled jobs and health checks;
- metric collection and log flushing;
- cache entries with the same lifetime;
- access tokens that were fetched together and expire together;
- configuration or certificate refresh.

A spike every 60 seconds points to a 60-second setting. A spike every hour points to something with an hour's life, such as some tokens.

Lifetimes get **synchronised** easily. For illustration, 400 pods start in one deploy, and each gets a one-hour token. An hour later, all 400 ask for a new one in the same seconds. They ask together again the next hour.

The cure is to spread them out. Refresh before expiry, at a random moment in a window, for example between 5 and 15 minutes early. That random part is called **jitter**. Use one shared token cache in each process, so many requests don't all refresh at once. Give scheduled jobs different start offsets.

After the change, the spikes should become a low, steady line. If they don't, your timer was not the cause.

**The mistake people make:** adding capacity to survive the spike. You pay all day for a problem that lasts seconds.

### Logging costs time, not only money

Each log line takes work inside your request: building the text, creating objects and writing it out. One line is cheap. Hundreds in each request are not.

**An everyday example:** a cashier who writes down every item by hand is very thorough, and the queue grows.

Detailed levels such as `Debug` can multiply the number of lines. The service then uses more CPU and memory. If the logger writes while the request waits, a slow disk or network slows the response. You also pay to store the lines.

Protect yourself in these ways:

1. Run production at `Information` or higher, and use sampling for noisy events.
2. Make detailed logging **temporary**: it turns itself off after a set time.
3. Turn it on for a small scope, such as one service, one instance or one merchant.
4. Use logging that skips the work when the level is off. In .NET, message templates and source-generated logging help. An interpolated string (`$"..."`) is built even when nothing is written.
5. Alert when log volume jumps.

For illustration, checkout normally writes 5 lines for each request. With `Debug` on, it writes 120. At 500 requests a second, that's 60,000 lines a second instead of 2,500.

So when latency rises without a release, ask what else changed. A log level is a change too. Record it with other changes, so you can see it on the timeline.

**The mistake people make:** switching debug on during an incident and leaving it on after everyone goes to bed.

## Boundaries, trade-offs and anti-patterns

Every signal is the wrong one for some question.

> [!CAUTION]
> Never put a merchant, user, order or trace ID on a metric label. Put those values on spans instead.

### When to use it

- **Metrics** for anything you alert on, anything with an SLO, long-term trends and every limited resource. RED for every service, USE for every resource. They are the cheapest per question and are never sampled.
- **Structured logs** for events that are not about one request, audit records that must be complete, and detail that does not fit in a span. Always with a trace ID when there is one.
- **Traces** for every step of work that users see, both direct calls and queued work. Add detail to the SERVER span as a wide event, and sample with care (Chapter 2).
- **Exemplars** on every SLO latency histogram.
- **Continuous profiling** for speed work and study after incidents. Use OTel Profiles only in less important environments while it is Alpha.

"Why don't we use traces for everything?" asks Amit. "They know the most."

"Not to wake me up," says Anjali. "You keep only a few of the healthy ones. I want to be woken by a number that counts every shopper."

### When NOT to use it

- **Metric labels with too many values.** No merchant, user, order or trace IDs, raw URLs or error messages on a metric. In week 1, one such label emptied the only useful dashboard.
- **100% trace sampling at large scale.** It gives you a big bill and, as Chapter 2 shows, a daily cap that cuts off the traces you need.
- **Dashboards that only look good.** Forty panels of CPU per service tell you nothing about customers. A wall of green during an outage is worse than no dashboard, because it makes people argue that nothing is wrong.
- **Logs used as metrics, or metrics used as logs.** Counting log lines to get an error rate is slow and breaks easily. A gauge with a label per request is a log record with the costs of both.
- **Aiming for 99.999% observability.** Instrumenting every function and keeping every span is like asking for five nines on an internal report. Instrument the edges and the limited resources. Add depth where incidents show you need it.

### Hard boundaries and costs

Seema looks for the price first. "So a new label and a new log field don't cost the same?"

"A label like `merchant_tier` has four values," says Manoj. "So it makes at most four times the series, on a quiet day and on a sale day. A new log field is one more field on every event. On a sale night, that's about 140 checkouts a second."

- **Metrics cost per series:** all label values multiplied, × (buckets + 2) for histograms, × pods. Review new labels as carefully as database changes.
- **Logs and traces cost per event:** events per second × bytes per event × time kept. Halving the bytes is as good as halving the traffic.
- **Adding up cannot be undone.** Store histograms, not ready-made percentiles; you cannot add percentiles.
- **Sampling changes counts.** Correct for the sample rate, or count from metrics.
- **Clock differences distort traces.** A child that starts before its parent means the clocks do not agree, not time travel.
- **One step with no instrumentation breaks the trace** for everything after it.
- **Monitoring data can hide personal data.** Attributes, bodies, URLs and exception messages are covered by GDPR and PCI DSS rules. Remove it at the source and in the Collector.
- **Managed back ends have limits** on series, ingestion, query time and dimension values. Check the current docs and alert well before you reach them.

> **How to choose:** detect with metrics (RED, USE, SLO burn). Find the place with traces (exemplars, timelines). Explain with logs and span events, and improve speed with profiles.
> Keep metric labels limited and put everything with no limit on spans. Can you get from an alert to a log line by trace ID in one minute? If not, fix that before you add any new signal.

## Templates, formulas and queries

Copy these, then change the numbers to your own.

### Template 1: the signal chooser

PulsePay's engineers keep this table next to their code editor. For each question, it names the cheapest signal that answers it.

| Question | Signal | Example |
|---|---|---|
| Is the service meeting its SLO? | Metric (histogram plus counter) | `checkout-api` p99 and error ratio over 30 days |
| Should someone be woken up? | Metric (burn rate) | 14.4× burn over 1 h and 5 m (Chapter 5) |
| Is a resource running out? | Metric (gauge or UpDownCounter) | Acquirer pool in use ÷ max, pool wait p99 |
| Where did this request's time go? | Trace | Waterfall for one slow checkout |
| Which merchants are affected? | Trace attributes or wide events | KQL top-N over SERVER spans |
| Which code is burning CPU? | Profile | Flame graph for `fraud-svc` pods |
| What changed just before it broke? | Deployment events and annotations | Config 02:44 marker on every panel |

For example, a support agent asks, "Is it one shop or all of them?" That is the fifth row. No metric has the answer, but a query over the SERVER spans does.

### Template 2: the cardinality review (before adding any metric label)

Every new metric or label goes through these questions in code review:

1. **How many different values will this label have, today and in two years?** If you cannot write the list, it has no limit. Reject it.
2. **What is the series formula?** Multiply the values of every label, times the series per label set (histograms: buckets + 2), times the number of pods sending. Write the number in the pull request.
3. **Does the series count stay inside the service's budget?** PulsePay sets a budget of 50,000 active series per service per region as an internal guide. It is an illustrative internal number, not a platform limit.
4. **Could this be a span attribute instead?** If the question is "which one?", it is a span attribute. If it is "how many in total?", it is a metric.
5. **Is the label value controlled by someone outside?** Merchant names, user agents and URLs come from outside. Never use them as labels.
6. **Is there a smaller substitute?** `merchant_tier` instead of `merchant_id`; `status_class` instead of `status_code` if you have many codes; `http.route` instead of the URL.

The series formula, written out:

```plaintext
series(metric) = (Π distinct values of each label) × series_per_label_set × exporting_targets

series_per_label_set = 1                  for counters, gauges, UpDownCounters
                     = buckets + 2        for explicit-bucket histograms (_bucket per le, _sum, _count)

active_series_per_hour ≈ active_entities × combinations_per_entity × targets_per_entity × series_per_label_set
```

Worked for the outage histogram: 9,000 × 4 × 6 × 16 = 3,456,000.

### Template 3: the RED and USE dashboard for every service

Each service's Grafana dashboard in `amg-pulsepay` is made from one template with these rows:

| Row | Panels | Source |
|---|---|---|
| 1. RED | Requests per second by route; error ratio by route; duration p50, p95, p99 with exemplars | OTel HTTP server metrics, histogram with an 800 ms bucket boundary |
| 2. SLO | Availability and latency SLIs, error budget remaining, burn rate | Chapter 4 and 5 recording rules |
| 3. Dependencies | Outbound call rate, errors and duration per dependency | OTel HTTP client and database metrics |
| 4. USE: pools | Utilisation and wait time for every connection, thread and semaphore pool | Custom gauges and histograms |
| 5. USE: runtime | CPU, memory, GC pauses, thread pool queue length | Runtime instrumentation |
| 6. Changes | Deployments and config changes as annotations | Pipeline events |

"Why is CPU in row 5?" asks Pankaj. "On the old screen, it came first."

"On Thursday, it was the calmest chart we had," says Kiran. "Read from the top. Are shoppers hurt? What is full? And what did we change?"

Row 6 is the cheapest panel you will ever build, and the one that would have saved most of the 45 minutes.

### KQL: RED from the request table

Workspace-based Application Insights stores server spans in the `AppRequests` table of `law-pulsepay-prod`. With it, you get RED per service per five minutes:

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

If traces are sampled, multiply counts by `ItemCount` (`sum(ItemCount)` instead of `count()`) so the rate shows real traffic. It is better to alert on metrics, and use this query to investigate.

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

This is the view by merchant that the sales team wanted, built without one new metric series.

### KQL: from a trace ID to every log line in every service

```kusto
let op = "4bf92f3577b34da6a3ce929d0e0e4736";
union AppRequests, AppDependencies, AppTraces, AppExceptions
| where OperationId == op
| project TimeGenerated, Type, AppRoleName, Name, DurationMs, Success,
          Message, SeverityLevel, ExceptionType, Properties
| order by TimeGenerated asc
```

Columns that do not exist in a table come back empty, so the union (joining of the tables' rows) is safe. [Chapter 7](#sre-kql) builds a full set of investigation queries on this pattern.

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

In workspace-based Application Insights, internal spans are stored in `AppDependencies`. Check how your exporter puts span kinds into tables, because INTERNAL spans can be set up differently.

### PromQL: find the cardinality offenders

In Grafana against `amw-pulsepay`, these queries find which metrics and labels create the most series:

```promql
# Top 10 metric names by active series
topk(10, count by (__name__) ({__name__=~".+"}))

# How many distinct merchant_id values does a metric carry?
count(count by (merchant_id) (pulsepay_checkout_duration_seconds_bucket))

# Series per pod for one metric, to see the pod multiplier
count by (pod) (pulsepay_checkout_duration_seconds_bucket)
```

The first query is heavy on a large workspace. So run it over a short time range, and not on a dashboard that refreshes every 30 seconds.

### Formula: Little's Law for any pool

```plaintext
L = λ × W
  L = average items in the system (connections in use, requests in flight)
  λ = arrival rate (requests per second)
  W = average time each item spends inside (seconds)

Maximum throughput of a pool of N with service time S: λ_max = N ÷ S
Blackout: 4 ÷ 0.35 s ≈ 11.4 per pod; 6 pods ≈ 69 per second; demand ≈ 140 per second
Required pool per pod for 140 per second with 50% headroom: (140 × 1.5 ÷ 6) × 0.35 ≈ 12.3, so at least 13
```

Use it in design reviews for every pool. For example, 4 connections and 0.35 seconds per call give about 11 calls a second per pod. That sum fits on a sticky note, and it shows at once that 4 is a test number. Send the pool's use and wait time as metrics, so you can see when your estimate is wrong.

> **Mini-challenge:** for the peak sale weekend, Divya expects 300 authorisations a second. Under load, the acquirer's average latency rises to 400 ms and its p99 to 600 ms. With six pods, how large should each pod's pool be, and which latency goes into Little's Law?
>
> <details><summary>Answer</summary>
>
> Little's Law uses the *average* time inside:
>
> - 300 × 0.4 = 120 connections busy on average, which is 20 per pod.
> - With 50% spare room, use 30 per pod.
> - Check the slow case too: if latency stayed at 600 ms for a while, 300 × 0.6 = 180. That is exactly 30 per pod with nothing spare.
>
> So 30 is the minimum, not a comfortable number. Agree the total with the acquirer, who has limits on their side too.
>
> </details>

## Azure and code implementation

The code uses the plain OpenTelemetry APIs and sends OTLP to the Collector on the same server (node), which [Chapter 2](#sre-otel) builds. Chapter 2 also explains which distro to set up.

### 1. .NET: the acquirer pool as a measured resource

This is the most important fix for `payments-svc`. The pool becomes a measured resource with USE metrics and its own span, so the outage question has an answer.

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

The authorisation code itself adds detail to the SERVER span (the wide event). It adds an event for retries, records an exception correctly, and writes a structured log message using .NET source generation:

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

The SDK set-up does three things:

- adds bucket limits that include the 800 ms SLO line;
- turns on trace-based exemplars;
- uses a **view** to remove any label that is not on the allow-list.

The view is the guard that would have stopped the `merchant_id` label at the source:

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

> **Aha!** The view's `TagKeys` allow-list adds the values up again inside the SDK, so removing a label there gives correct numbers. Deleting a label later in the Collector does not add them up again by itself. It can create duplicate points for what is now the same series. Fix cardinality at the source; use the Collector only as a backup.

### 2. Python: `fraud-svc` scoring with events and links

`fraud-svc` scores payments. Sometimes it checks a batch of earlier payments again when a rule changes. The rescan span **links** to the original payment spans. It does not pretend to be their child.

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

The `explicit_bucket_boundaries_advisory` setting needs a recent `opentelemetry-api`. On older versions, set the buckets with an SDK `View`. The logging bridge that adds trace IDs to `log.info` records is turned on by the distro, or by `opentelemetry-instrument` with logging auto-instrumentation enabled. Check the current docs for the exact setting in your distro.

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

Even with views at the source, one service will one day release a bad label. The Collector on each server removes known no-limit keys from metric data points before they reach `amw-pulsepay`:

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

Points that were different only because of the removed key are now duplicates. So treat this as a backup only. Newer Collector versions can add them up again with an OTTL function (the Collector's transform language; check the current transform processor docs). Alert when this rule acts, so the owning team fixes the source.

### 5. Managed Prometheus and Managed Grafana

PulsePay runs Azure Monitor managed service for Prometheus (GA, with 18-month retention in the Azure Monitor workspace) and Azure Managed Grafana on the **Standard** tier with Grafana 12. The **Essential** tier is deprecated (being removed), with full deprecation by 31 March 2027, so do not start there.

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

The same in Bicep. This shows the shape only; check the current docs for API versions and the Grafana version property:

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

For targets that the managed add-on reads, `metric_relabel_configs` with `action: labeldrop` does the same job as the Collector guard. Check the current docs for the configuration format.

### 6. Change markers on every panel

This is the cheapest fix from the outage review: every deployment and config push writes a Grafana annotation (a mark on the graph) with the service and version. This is the pipeline step, shape only.

The token is a Grafana service account token kept in Key Vault, or an Entra token; check the current docs for Managed Grafana login.

```bash
curl -sS -X POST "$GRAFANA_URL/api/annotations" \
  -H "Authorization: Bearer $GRAFANA_TOKEN" -H "Content-Type: application/json" \
  -d "{\"tags\":[\"deploy\",\"payments-svc\",\"config\"],\"text\":\"payments-svc config $CONFIG_VERSION by pipeline\"}"
```

### Production checklist

- [ ] Every service has a ready-made RED dashboard with a duration histogram that has a bucket limit at its SLO limit (800 ms for checkout).
- [ ] Every pool, semaphore and limited queue in code sends use, waiting count and wait-time histogram (USE).
- [ ] Metric labels are on an allow-list for each instrument (views at source), with a series estimate in every pull request that adds a label.
- [ ] No merchant, user, order, payment or trace IDs, raw URLs or error messages on any metric; a Collector guard drops known bad labels and alerts.
- [ ] Trace-based exemplars are on for every SLO histogram and visible in Grafana.
- [ ] SERVER spans carry extra detail as wide events: merchant, tier, method, route, version and result.
- [ ] Logs are structured, use message templates, carry trace and span IDs, and contain no personal or card data.
- [ ] Deployments and config changes appear as marks on every dashboard.
- [ ] Active series for each service and workspace are tracked, with an alert well below the managed service's limits.
- [ ] OpenTelemetry Profiles is tried only outside important paths, while it is Alpha.
- [ ] The "trace ID to every log line" query is in the on-call runbook (steps to follow) and has been practised.

## War stories

One empty panel, one calm chart and one line of code. Nobody looked at them twice.

> **War story:** *The dashboard that said "No data" for two weeks.* This is PulsePay's own. A `merchant_id` label added for the sales team turned 54,000 series into about 3.8 million. The checkout panel's query timed out, and the panel showed "No data". Because "No data" is not red, nobody noticed until the outage, when it was the one panel that would have shown the failure.
>
> **Lesson:** treat "No data" on an important panel as an alert of its own, and review metric labels as carefully as database changes.

> **War story:** *The green CPU.* This is a common pattern in public incident reports. The thread pool runs out of free threads (thread-pool starvation). Latency goes up to 30 seconds while CPU goes *down*. The team adds more servers by hand (CPU-based [autoscaling](#k8s-autoscaling) sees nothing to do), and nothing improves, because new pods get stuck too. The fix is async I/O instead of blocking waits.
>
> **Lesson:** low CPU with high latency means work is waiting, not working. Look for the full resource, and measure thread-pool queue length as a USE metric.

> **War story:** *The debug line that cost more than the service.* A team added a log line inside a loop over items, to debug a pricing problem. It was at INFO level, "just for a day". It stayed for three months.
> Each request processed about 200 items, so one request produced 200 lines. The line became the largest single cost in the team's monitoring bill.
>
> **Lesson:** never log each item inside a loop. Write one summary per batch, put the detail on the span as an event or attribute, and give every debug change an end date.

## Interview corner

Try each answer aloud before you read the model. Amit practises on Kiran.

"Observability is logs, metrics and traces," he begins.

"We had logs, metrics and traces on Thursday," says Kiran. "What did we see?"

Amit starts again.

**Q1. What's the difference between monitoring and observability?**

Monitoring checks for failure types you expected: you choose metrics and limits in advance and alert when they are crossed. Observability is a property of a system. It lets you explain behaviour you *did not* expect, using data you already collect, without releasing new code.

In practice that needs connected data with many fields and many different values. Usually this means detailed spans and structured events joined by trace ID, plus cheap metrics to detect problems. You still need monitoring (SLO burn-rate alerts are monitoring).

But in a system of many services, most incidents are unknown unknowns. So monitoring alone tells you *that* something is wrong, not *why*.

**Q2. Why is putting a customer ID on a metric label dangerous, and what do you do instead?**

Every different combination of labels is a separate time series. The back end must index it, usually in memory. To get the series count, multiply the number of different values of each label together. Then multiply by the series per label set (buckets plus two for a histogram), and by the pods sending.

With 48,000 merchants, a histogram with 1,920 series per pod becomes millions of active series. Ingestion cost rises, limits slow or drop data, and queries time out.

Instead, keep labels limited (tier, route template, region, result). Put the customer ID on the SERVER span as an attribute. Attach exemplars to the histogram, so a slow bucket links to real traces. Answer questions about one customer with a query over spans or wide events.

**Q3. RED or USE?**

Both, on different things. RED (rate, errors, duration) is for services: it measures what callers experience. USE (utilisation, saturation, errors) is for resources: CPU, memory, and also connection pools, thread pools, semaphores and queues.

RED tells you that a service is slow. USE tells you which resource ran out. A common trap is a service that is slow because a pool is full, which shows *low* CPU.

Every limited resource in your own code needs USE metrics, because the platform will not give them to you.

**Q4. How do you get from an alert to the root cause across signals?**

The alert fires on a metric (best of all an SLO burn rate). Then:

1. On the RED panel, I pick the bad time range and click an exemplar in the slow bucket, which opens a real trace.
2. The timeline shows which step took the time or failed first.
3. I filter logs by that trace ID to read the exact events.
4. I check the deployment marks for what changed.
5. If the time is inside one span with no child spans, I look at a profile for that service and time.

This only works if every signal carries the trace ID and resource attributes, and if sampling kept the trace I click.

## Check your understanding

1. During an incident, checkout p99 climbs to 10 seconds while CPU on the busiest service *falls*. What does that pattern suggest, and which signals do you open next?

<details><summary>Answer</summary>

Work is waiting, not working: a resource such as a pool, semaphore, lock or queue is full. Check USE saturation for every limited resource (waiting counts and wait-time histograms). Then open the trace timeline of a slow request to see which span holds the time.

</details>

2. A developer wants `customer_email` as a metric label "only for our 200 VIP customers". Do you approve it?

<details><summary>Answer</summary>

No. Outsiders control the set of values, it will grow, and it is personal data kept in a metrics store for a long time. Use a label with few values, like `merchant_tier`, for the VIP group, and put the ID on the span, where questions about one customer belong.

</details>

3. Your checkout histogram has buckets at 500 ms and 1,000 ms, and the SLO is "99% under 800 ms". What can and can't you say about compliance?

<details><summary>Answer</summary>

You can count exactly how many were under 500 ms and under 1,000 ms. Anything about 800 ms is an estimate inside the 500 to 1,000 ms bucket, so you only estimate whether the SLO is met. Add an 800 ms bucket limit.

</details>

4. Which signal answers "which merchants were affected in the last 15 minutes?", and why not a metric?

<details><summary>Answer</summary>

SERVER spans with extra detail (or wide events), with a top-N query by merchant. A metric would need `merchant_id` as a label, which is the cardinality trap that emptied PulsePay's dashboard.

</details>

5. Is an SLO burn-rate alert monitoring or observability?

<details><summary>Answer</summary>

Monitoring: a question prepared in advance with a limit prepared in advance, and the best kind there is. Observability is what you use after it fires, to find out why.

</details>

6. A Collector rule deletes `merchant_id` from metric points, but the source SDK still sends it. What goes wrong, and where should the fix live?

<details><summary>Answer</summary>

Points that differed only by merchant become duplicates of the same series, and nothing adds them up again unless the Collector is set to do so. Fix it at the source with an SDK view's label allow-list, which adds them up correctly. Keep the Collector rule as a backup that raises an alert.

</details>

## Key takeaways

1. **Monitoring answers the questions you prepared; observability answers the ones you did not.** Systems of many services mostly fail in ways nobody prepared for.
2. **Each signal has a job.** Metrics detect, traces find the place, logs and span events explain, profiles point to code.
3. **Metrics cost per series; logs and traces cost per event.** This one difference drives most design choices.
4. **Cardinality is multiplication.** Labels × buckets × pods. Keep labels limited and choose them at design time; put IDs with no limit on spans.
5. **RED for services, USE for resources, and pools are resources.** Low CPU with high latency means something is waiting.
6. **Add detail to one SERVER span per service as a wide event**, alert on metrics, and find causes with the events.
7. **Trace IDs and exemplars join everything.** If you cannot get from an alert to a log line by trace ID in a minute, fix that first.

## Next steps

- [Chapter 2 · OpenTelemetry end to end: SDKs, the Collector and sampling](#sre-otel)
- [Chapter 4 · SLIs, SLOs, SLAs and error budgets](#sre-slos)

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
