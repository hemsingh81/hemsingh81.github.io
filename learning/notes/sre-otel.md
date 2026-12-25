---
title: Chapter 2 · OpenTelemetry end to end: SDKs, the Collector and sampling
track: Observability and SRE
date: 2026-12-02
summary: How PulsePay went from three tracing SDKs, lost trace context and 100% sampling to one OpenTelemetry pipeline. Covers the API and SDK split, resources, W3C traceparent and tracestate explained hop by hop, baggage and its privacy traps, semantic conventions, the Collector's receivers, processors and exporters, agent, DaemonSet and gateway patterns on AKS and Container Apps, head vs tail sampling with the load-balancing exporter, a policy that keeps all errors and slow traces and 1% of healthy ones with the ingestion maths, and the Microsoft OpenTelemetry Distro vs the Azure Monitor Distro.
---

Seema sends the CTO one chart. PulsePay now pays four times more for its traces than in week 1, and it sees less than before. After this chapter, you can draw the way from a line of code to Azure with **OpenTelemetry**. And you can say which traces are worth their price.

## Learning objectives

After reading this page, you'll be able to:

- Explain the difference between the OpenTelemetry API and the SDK
- Describe how trace context passes from one service to the next
- Choose where to run the Collector
- Compare head sampling with tail sampling
- Keep errors and slow traces while you lower ingestion

## In short

**OpenTelemetry** (OTel) is the standard for producing telemetry (logs, metrics and traces) that works with any vendor. It gives one set of APIs, SDKs, a network format (OTLP) and naming rules, in every major language. You add the code once and send the data anywhere.

The pieces, from your code to the back end (the system that stores the data):

1. **The API** is what your code and libraries call: start a span (a timed step), add to a counter. By itself it does nothing, so libraries can safely depend on it.
2. **The SDK** is the engine you install in the application. It samples (chooses what to keep), groups and sends data. The application owner sets it up once, at start-up.
3. **Resources** say who produced the data: `service.name`, version, environment, pod, region.
4. **Context propagation** passes the trace from one process to the next in the W3C **`traceparent`** and **`tracestate`** headers. **Baggage** also carries your own name-value pairs, and leaks them to every later service if you are careless.
5. **Semantic conventions** are agreed attribute names (`http.request.method`, `db.system.name`) that let any back end understand any service.
6. **The Collector** is a separate process. It receives telemetry, processes it (memory limits, grouping, removing personal data, sampling) and sends it on. You run it as an **agent** next to each app or server (node), as a **gateway** in front of the back ends, or both.
7. **Sampling** decides which traces you keep. **Head sampling** decides at the start, cheaply, without knowing the result. **Tail sampling** decides after the trace finishes, so it can keep every error and every slow trace. It needs all of a trace's spans on one Collector, and the **load-balancing exporter** does that.

PulsePay's rule after this chapter: **keep 100% of error traces, 100% of traces slower than 800 ms, and 1% of healthy ones**. That is about 2.5% of traces and 3% of span data. It is roughly thirty times less, and nothing you need is thrown away.

On Azure, Microsoft now guides new .NET, Node.js and Python apps to the **Microsoft OpenTelemetry Distro** (a ready-made package of the SDK). Existing **Azure Monitor OpenTelemetry Distro** users need to do nothing, and Java stays on the Azure Monitor Distro. Azure Monitor also accepts **OTLP directly**.

## Words you need

| Word | Simple meaning |
|---|---|
| Trace | The path of one request through all the services |
| Span | One timed step inside a trace |
| Instrument | Add code that records telemetry |
| SDK | A library you install that does the recording and sending |
| Exporter | The part that sends data to another system |
| Back end | The system that stores and shows the data |
| Context propagation | Passing the trace ID from one service to the next |
| Header | Extra information sent with an HTTP request |
| Baggage | A header with your own values that travels with the request |
| Collector | A separate program that receives, changes and sends on telemetry |
| Sampling | Keeping only some of the traces |
| Gateway | A central service that all data passes through |
| Replica | One of several copies of the same service |
| Ingestion | Sending data into Azure Monitor, which you pay for |
| PII | Personal data, such as an email address |

## The 3:00 AM outage

Remember one time while you read: 22:41.

> [!CAUTION]
> A daily cap controls cost. When it acts, new data stops arriving, so you can't see what is happening.

It is Wednesday of week 3, 03:12. Anjali has the Application Insights transaction search open on her laptop at the kitchen table. She scrolls to the newest row: 22:41 the night before. She refreshes. Still 22:41.

Somewhere a card route is failing. A synthetic checkout (an automatic test payment) has failed three times in a row and paged her. The system PulsePay now pays four times more for than ever before shows nothing. "We turned sampling *off*," she types into the channel, "so why is there *less* data?"

This chapter answers her question. The answer is not as simple as it looks.

### Week 2: "never miss a trace again"

The review of the outage in [Chapter 1](#sre-pillars) left one sentence in everyone's mind: the trace stopped at `payments-svc`. On the Friday of week 2, two changes with good intentions were released:

- In `checkout-api` and `merchant-api`, an engineer turned off adaptive sampling (automatic keeping of only some data) in the classic Application Insights SDK. "We need every trace. We're never missing one again."
- In `fraud-svc`, the Python team set OpenCensus to always sample, for the same reason.

Nobody asked what "every trace" would cost, or whether the traces would connect.

### What PulsePay was running

In week 2 you drew PulsePay's tracing setup. It had three generations of tools, from three periods of hiring:

- **Application Insights classic SDK 2.x** in the .NET and Node.js services (`checkout-api`, `merchant-api`, `notification-worker`). It uses the W3C `traceparent` header.
- **A Jaeger client library** in `payments-svc`, brought from the team's previous job. It only reads and writes Jaeger's own `uber-trace-id` header. It sends data to a Jaeger server that PulsePay runs itself on AKS, which only that team looks at. The Jaeger client libraries have been retired in favour of OpenTelemetry.
- **OpenCensus** in `fraud-svc` (Python), which is also retired. Its Flask middleware read the incoming context. But the service called its rules engine through a hand-written `aiohttp` wrapper that sent no trace headers at all.

So every checkout produced three or four separate traces in two back ends:

```mermaid
flowchart LR
  subgraph AI["Application Insights, trace A"]
    CA["checkout-api<br/>classic SDK 2.x"]
  end
  subgraph JG["Self-hosted Jaeger, trace B"]
    PS["payments-svc<br/>Jaeger client"]
  end
  subgraph AI2["Application Insights, trace C"]
    FS["fraud-svc<br/>OpenCensus"]
  end
  subgraph AI3["Application Insights, trace D"]
    RE["rules engine<br/>new root every call"]
  end
  CA -->|"sends traceparent"| PS
  PS -.->|"ignores traceparent,<br/>starts trace B"| PS
  CA -->|"sends traceparent"| FS
  FS -->|"hand-rolled aiohttp,<br/>no headers"| RE
  PS --> Acq["Card acquirer"]
```

*One checkout, four trace IDs, two back ends. Every call worked; the context was not passed on.*

### Week 3, Tuesday 22:41: the cap

With sampling off, ingestion (data sent in) into `law-pulsepay-prod` was **4.6 times** the week-1 level (illustrative). Months earlier, **Seema**, PulsePay's FinOps (cloud cost) analyst, had set a **daily cap** (limit) on the workspace to stop surprise bills.

A daily cap does exactly what it says. When the day's ingestion reaches it, the workspace stops accepting billable data until the cap resets.

At 22:41 on Tuesday, the cap was reached. From that moment, Application Insights received nothing.

**Do the numbers agree? (illustrative check).** Suppose Seema's cap was about 1.5 times a normal day's ingestion, and it reset at 15:00. At 4.6 times the normal rate, with traffic spread evenly, the day's allowance lasts 1.5 ÷ 4.6 × 24 ≈ 7.8 hours, so until about 22:50.

Real traffic is higher in the evening than at night, so the cap was reached a little earlier, at 22:41. A limit sized for a normal day ran out before midnight on an unusual day, and stayed closed until 15:00 the next day.

### Wednesday 03:06: the page with no data

At 03:06, the synthetic checkout test that **Kiran** had added in week 2 failed three times in a row, and **Anjali** was paged. The test failed only for cards sent through the second (backup) acquirer route.

```mermaid
timeline
  title Week 3, the night the traces vanished
  section Week 2 Friday
    Sampling off : classic SDK adaptive sampling disabled, OpenCensus set to always sample
  section Week 3 Tuesday
    Ingestion 4.6x baseline : healthy spans and probe spans dominate
    22.41 : Daily cap reached, ingestion stops
  section Week 3 Wednesday
    03.06 : Synthetic checkout fails on the secondary acquirer route
    03.12 : Application Insights shows nothing after 22.41
    03.25 : payments-svc spans found in Jaeger, no link to checkout-api
    03.58 : Acquirer status page confirms a degraded route
    04.20 : Route recovers by itself
    09.30 : Seema emails the ingestion chart to Vikram
```

*When PulsePay was paying the most for traces, it had none.*

Anjali opened Application Insights: nothing after 22:41. She found the Jaeger server, which had data for `payments-svc`, but its trace IDs matched nothing anywhere else. At 03:58 the acquirer's own status page confirmed a slow, failing route; at 04:20 it recovered by itself.

PulsePay could not say how many merchants had been affected, because the data that would have told them had been stopped by the cap.

At 09:30, Seema sent **Vikram** one chart: ingestion by week, with week 3 far higher than the rest. Vikram forwarded it to you with one line: "We're paying four times more to see less."

### Where the extra ingestion came from

You and **Manoj**, who owns AKS and Grafana, studied a typical hour of trace and log ingestion in week 3:

```mermaid
pie title Week 3 trace and log ingestion by kind, illustrative
  "Healthy checkout and API spans" : 72
  "Health probe and readiness spans" : 4
  "Debug and verbose log records" : 13
  "Duplicate spans from double instrumentation" : 6
  "Error and slow spans" : 3
  "Other" : 2
```

*The 3% that mattered was hidden under 97% that looked exactly like yesterday's 97%.*

The findings were clear:

1. **100% sampling kept the boring data and lost the interesting data.** Healthy spans that all look alike filled the cap. So the error traces from 03:06 were never stored.
2. **Kubernetes probes created spans.** Every readiness and liveness probe (health check) on every pod was a traced HTTP request.
3. **No shared way to pass context.** Three SDKs, two header formats and one hand-written client.
4. **Two back ends.** Even a perfect trace would have been split between Application Insights and Jaeger.
5. **Double instrumentation.** Some .NET services had both the classic SDK's HTTP tracking and an early OpenTelemetry trial, so each outgoing call produced two spans.
6. **No place to make decisions.** Each SDK sent data straight to its back end. So there was no central place to remove data, sample or choose where it goes.

Kiran summed it up at the review: "We don't have a sampling problem or a propagation problem. We have no pipeline." **Divya** asked if fixing it would stop releases. It would not. The plan was one service at a time, using the normal deploy process.

The target you agreed with Vikram:

- **One SDK family**: OpenTelemetry everywhere, through a supported distro.
- **One format for passing context**: W3C Trace Context, with baggage limited to an approved list.
- **One pipeline**: every service sends OTLP to a Collector, and only the Collector talks to back ends.
- **One sampling rule**: all errors, all slow traces, 1% of the rest, decided in the Collector.
- **Metrics before sampling**, so RED and SLO numbers stay exact.

## How it works under the hood

Follow one span, from Amit's code to a chart in Azure.

### The pipeline in one picture

Think of OpenTelemetry like the electrical system in the UK:

- The **API** is the wall socket. Every appliance (library) is built to plug into it, and it is the same in every house.
- The **SDK** is the fuse box in each house, with its fuses and meters. The owner of the house (the application) installs and sets it up.
- **OTLP** is the standard voltage and plug shape.
- The **Collector** is the local substation, where power is adjusted and sent on.
- The **back ends** are where the power is used.

```mermaid
flowchart LR
  subgraph APP["Inside each service process"]
    Code["Your code and libraries<br/>call the API"] --> SDK["SDK<br/>sampler, processors,<br/>batching, exporter"]
  end
  SDK -->|"OTLP gRPC or HTTP"| Agent["Collector agent<br/>one per node"]
  Agent -->|"OTLP"| LB["Gateway tier 1<br/>load-balancing exporter"]
  LB -->|"by trace ID"| Samp["Gateway tier 2<br/>tail sampling, scrubbing"]
  Samp --> AppI["Application Insights<br/>appi-pulsepay"]
  LB -->|"span metrics"| Prom["Azure Monitor workspace<br/>amw-pulsepay"]
  Prom --> Graf["Managed Grafana<br/>amg-pulsepay"]
```

*Apps only talk OTLP to a nearby Collector. All the rules (sampling, removing data, routing) are in the Collector, where you can change them without deploying 40 services again.*

**In plain English:** your code describes what happened. The SDK packages it. A Collector near the app picks it up. A central Collector decides what to keep and where to send it. Each layer has one job, so you can change one without touching the others.

But electricity does not care what you plug in. The Collector does. It has to understand what passes through it well enough to drop, hide and sample it. That is why OTLP carries structured spans, not only bytes.

**Worked example: how long until you can search a span?** One `payments-svc` span at PulsePay passes through these stages:

| Stage | Typical delay | Why |
|---|---|---|
| SDK batch processor | Up to 5 s | The default sending interval for grouped spans in the specification |
| Node agent `batch` | Up to 1 s | `timeout: 1s` in Template 1 |
| Tier 2 `decision_wait` | 10 s | Waiting for the whole trace |
| Tier 2 `batch` | Up to 2 s | `timeout: 2s` |
| Azure Monitor ingestion | Usually a few minutes | It differs; check the current docs |

So you can rarely see a span in less than 20 seconds, and it usually takes minutes. That is why the burn-rate alerts in [Chapter 5](#sre-burn-rate) use metrics, and why the last few minutes of every chart are not complete.

> **Boundary check:** a pipeline adds steps, and every step can lose data when it is overloaded. The benefit is central rules. The cost is that the Collector becomes part of the live system, with its own monitoring, capacity plan and on-call owner (Manoj).

### API vs SDK: why the split matters

The **API** packages contain interfaces (the list of available calls) and a version that does nothing: `Tracer`, `Span`, `Meter`, `Counter`, the propagation interfaces and the context. If nobody installs an SDK, every call is cheap and does nothing.

The **SDK** packages do the real work behind those interfaces: the sampler, span processors, metric readers and views, exporters and resource detection. Only the **application** installs and sets up the SDK, once, at start-up.

This split is why OpenTelemetry works for everyone:

- **Library authors** (of an HTTP client, a database driver, the Azure SDK) depend only on the API. So their instrumentation costs nothing unless the app turns it on, and never clashes with the app's choice of exporter.
- **Application owners** decide where data goes, how much is sampled and which views apply, without touching library code.
- **Platform teams** can change the exporter, or point it at a Collector, with configuration only.

In .NET, part of the API is built into the runtime: `System.Diagnostics.ActivitySource` and `Activity` are the tracing API, and `System.Diagnostics.Metrics.Meter` is the metrics API. OpenTelemetry .NET's SDK listens to them. That is why Chapter 1's code uses `ActivitySource` and not a tracer with an OTel name.

> **Watch out!** Two SDKs in one process is a common cause of duplicate spans and strange gaps. PulsePay's double instrumentation came from the classic SDK and an OTel SDK both attaching to HttpClient. Always one SDK per process. The same applies to the Application Insights .NET SDK 3.x: Microsoft says not to use it together with a distro.

**In plain English:** the API is the promise ("you may record a span here"), and the SDK is the machinery that keeps the promise. Libraries only make promises. The application decides if anyone is listening.

**Worked example: the cost of a span nobody records.** A library calls `StartActivity("authorise")` on every payment.

- With no SDK listening, .NET returns `null` at once and uses no memory.
- With an SDK and a sampler that drops the trace, the call still returns quickly and records no span.
- Only when the trace is sampled does it build a full span with attributes.

So instrumentation costs real CPU only for the data you keep.

> **Boundary check:** the split protects libraries from your back end choices, but not from different versions. If a library needs a newer API than your SDK supports, its instrumentation may silently do nothing. Keep the API and SDK packages on versions that work together, and upgrade them together.

**Edge cases and exceptions:**

- **`StartActivity` can return `null`.** If nothing is listening, or the sampler drops the trace, there is no `Activity`. Code that writes `activity.SetTag(...)` without `?.` throws a `NullReferenceException`, but only where tracing is off, such as unit tests or a badly set up pod.
- **Libraries that bring their own SDK.** A library that sets up an exporter itself breaks the rule and can send data twice. Treat it as a bug and report it to the library's owners.

> **Mini-challenge:** `payments-svc` works in production but throws a `NullReferenceException` in every unit test, at `activity.SetTag("acquirer.route", route)`. Why?
>
> <details><summary>Answer</summary>
>
> The tests do not set up an OpenTelemetry SDK, so nothing listens to `PulsePay.Payments` and `StartActivity` returns `null`. Write `activity?.SetTag(...)`. Instrumentation must never be able to break the business logic.
>
> </details>

### Resources: the "who" on every record

A **resource** is the set of attributes that describe who is producing telemetry. It is attached to every batch, so every span, metric and log record from that process carries it.

The attributes that matter most at PulsePay:

| Attribute | Example | Why it matters |
|---|---|---|
| `service.name` | `payments-svc` | The most important attribute. It becomes the role name in Application Insights (`AppRoleName`). |
| `service.version` | `2026.06.3` | Lets you compare before and after a deploy. |
| `service.instance.id` | Pod name or a UUID (unique ID) | Tells copies of a service apart; becomes the role instance. |
| `deployment.environment.name` | `prod` | Keeps the test environment (staging) out of production queries. |
| `cloud.provider`, `cloud.region` | `azure`, `uksouth` | Comparing regions. |
| `k8s.namespace.name`, `k8s.pod.name`, `k8s.deployment.name`, `k8s.node.name` | `payments`, `payments-svc-7c9f-x2kq` | Investigating one pod and linking to USE data. |

Resources come from three places:

- what the code sets (`service.name`, `service.version`);
- environment variables (`OTEL_SERVICE_NAME` and `OTEL_RESOURCE_ATTRIBUTES`);
- **resource detectors** that ask the platform (the Azure VM metadata, AKS, the container runtime).

The Collector can add more with the **k8sattributes** processor. It looks up the pod that sent the data and adds its namespace, deployment and node.

> **Aha!** If `service.name` is missing, everything still "works", but your data shows up as `unknown_service:dotnet`. Make `OTEL_SERVICE_NAME` a required field in every deployment template, and fail the pipeline if it is missing.

**In plain English:** a resource is the sender's address on every piece of telemetry: which service, which version, which pod, which environment. Without it, you know *what* happened but not *where*.

**An everyday comparison:** a parcel with no sender's address still arrives. But if it is damaged, nobody can tell which depot sent it. A parcel has one sender, though, and one address.

Resources are put together from three sources (code, environment, detectors). When two of them disagree, the set order of priority decides which wins. For example, the code says version `2026.06.3` and the deployment template says `2026.06.4`. Only one of them arrives on the span.

**Worked example.** In week 2, `notification-worker` had no `service.name`. Its spans arrived as `unknown_service:dotnet`, together with two other services with the same problem. Query 1 in [Chapter 7](#sre-kql) would have shown one big "unknown" row that mixed the failures of three services. One environment variable per deployment fixed it.

> **Boundary check:** resource attributes travel on every metric series as well as every span. A value with very many options there multiplies the metric series. `k8s.pod.name` is fine on spans. As a Prometheus label on every metric, it creates a new series each time a pod restarts.

**Edge cases and exceptions:**

- **Different names for the same service.** If traces say `payments-svc` and metrics say `payments`, nothing joins. Set `OTEL_SERVICE_NAME` once, in the deployment template, and let every signal read it.
- **Detectors that time out.** A slow metadata address at start-up can delay the app or leave attributes empty. Keep detector timeouts short, as Template 1 does with `timeout: 2s`.

### Context propagation: how a trace crosses a boundary

Inside one process, the active span is kept in a **context** that moves with the work: `Activity.Current` in .NET, `contextvars` in Python, `AsyncLocalStorage` in Node.js. Between processes, a **propagator** writes the context into the outgoing request (inject) and reads it on the other side (extract).

The Services track explains the `traceparent` "passport" and what usually breaks it, in [W3C Trace Context: the passport stamp](#services-observability/h-w3c-trace-context-the-passport-stamp) and [What breaks propagation (the usual suspects)](#services-observability/h-what-breaks-propagation-the-usual-suspects). Here is the same header, explained hop by hop (call by call) for one PulsePay checkout.

**Hop 1.** The browser calls `checkout-api` without a trace header. `checkout-api` starts a new trace: trace ID `0af7651916cd43dd8448eb211c80319c`, SERVER span `b7ad6b7169203331`. It then calls `payments-svc`, creating a CLIENT span `5fb397be34d26b51`, and injects:

```plaintext
traceparent: 00-0af7651916cd43dd8448eb211c80319c-5fb397be34d26b51-01
             │  │                                │                │
             │  │                                │                └─ trace-flags: 01 = sampled bit set
             │  │                                └─ parent-id: the CLIENT span that made this call
             │  └─ trace-id: 16 bytes, the same for the whole checkout
             └─ version: 00
tracestate: congo=t61rcWkgMzE          ← an entry from a tracing vendor, as in the W3C spec's example
```

**Hop 2.** `payments-svc` reads the context. Its SERVER span gets a new span ID, `a1c3f2e4d5b60718`, with parent `5fb397be34d26b51`. When it calls the acquirer gateway, its CLIENT span `00f067aa0ba902b7` goes into the next header. The trace ID never changes. The parent ID always names the *calling* span.

```mermaid
sequenceDiagram
  participant B as Browser
  participant CA as checkout-api
  participant PS as payments-svc
  participant FS as fraud-svc
  B->>CA: POST checkouts, no traceparent
  Note over CA: new trace 0af76519, SERVER span b7ad6b71
  CA->>FS: traceparent 00-0af76519...-c2d8e1f0a9b83746-01
  Note over FS: SERVER span, parent c2d8e1f0
  FS-->>CA: 200, score 12
  CA->>PS: traceparent 00-0af76519...-5fb397be34d26b51-01
  Note over PS: SERVER span a1c3f2e4, parent 5fb397be
  PS->>PS: INTERNAL wait for acquirer connection
  PS-->>CA: 200 approved
  CA-->>B: 201 created
```

*The trace ID is the identity of the checkout. The parent ID changes at every hop and always points to the caller's CLIENT span. That is how the back end rebuilds the tree.*

Amit compares the two headers. "The long number stays and the short one changes. Why don't we send only the long one?"

"Then you'd have all the pieces of one checkout in a box," says Manoj. "The short number tells you which piece called which."

The details worth knowing:

- **trace-flags** is a set of on/off bits. Bit 0 is **sampled**: the caller recorded this trace and asks you to record it too. The W3C Trace Context Level 2 draft adds a **random** flag (bit 1). It means the last bits of the trace ID are truly random, which helps services sample in the same way. Level 2 is not a final Recommendation at the time of writing, so check its status before you depend on it.
- A trace ID or parent ID made only of zeros is not valid. The receiver must ignore the header and start a new trace.
- **`tracestate`** carries data for particular tracing systems, as a list of `key=value` entries separated by commas, at most 32. A system that updates its own entry moves it to the front. Do not put business data here. OpenTelemetry keeps the `ot` key for its own use, for example to record a sampling threshold so later tools can correct counts. SDK support differs, so check the current docs.
- **You can plug in different propagators.** OpenTelemetry includes W3C Trace Context and W3C Baggage by default, and also B3 and Jaeger propagators for moving between systems. PulsePay used W3C and Jaeger together in `payments-svc` for two weeks, so it could accept both headers while the callers changed over.

**In plain English:** propagation is how a trace's identity travels with a request. The caller writes a small header. The receiver reads it and continues the same trace instead of starting a new one.

**An everyday comparison:** a hospital wristband. Every department scans it, so the patient's record stays one record as they move from emergency to X-ray to the ward. But a wristband is fixed to the patient.

A trace context is in a header. Any proxy, queue or hand-written client that does not copy it breaks the link, and nobody notices. For example, the hand-written client in `fraud-svc` sent no trace header. The rules engine answered every call, so nothing looked broken.

> **Boundary check:** propagation carries identity, and also a decision that you cannot change later. The sampled flag set by the first service controls every later service that uses a parent-based sampler. If anything earlier uses head sampling, your tail sampler only ever sees the traces it was allowed to see.

**Edge cases and exceptions:**

- **Sampled flag `00` from an earlier service.** With `ParentBased(AlwaysOn)`, a child of a remote parent that was not sampled is *not* recorded. One head-sampling service at the front silently leaves the later tail sampler with very little data.
- **Changing threads in code.** Work started on a raw thread or a fire-and-forget task (started and not waited for) can lose `Activity.Current` or `contextvars`. Use the runtime's async tools, or pass the context yourself.
- **Proxies that rebuild requests.** Some gateways pass on only an approved list of headers. Add `traceparent` to it, then test it with the propagation contract test.

> **Mini-challenge:** after the move, `checkout-api` uses a distro with its default sampler, and `payments-svc` uses `ParentBased(AlwaysOn)`. Error traces from `payments-svc` keep going missing in Application Insights, although the Collector's tail rule keeps all errors. Why?
>
> <details><summary>Answer</summary>
>
> `checkout-api` uses head sampling at the first span (the Azure Monitor OpenTelemetry Distro for .NET limits sampling to 5 traces a second by default). Traces that are not sampled send flag `00`. So `payments-svc` never records them, and the Collector never sees the errors to keep. When a Collector does tail sampling, set the first service's sampler to always-on (or `ParentBased(AlwaysOn)`).
>
> </details>

### Baggage: useful, and a privacy hazard

**Baggage** is a second W3C header, `baggage`, that carries any name-value pairs from service to service:

```plaintext
baggage: pulsepay.merchant.tier=enterprise,pulsepay.channel=payment-link,pulsepay.synthetic=true
```

It is really useful. A value set once at the entry point can be read in every later service without changing every API. PulsePay uses it to mark **synthetic** (test) checkouts, so `fraud-svc` does not score them and dashboards can leave them out.

This is what makes it dangerous:

1. **It goes everywhere.** Instrumented HTTP clients add baggage to *every* outgoing call, including calls to the card acquirer, the email provider and any partner API. You have now sent that data to another company, with no data-processing agreement (legal contract for data) that covers it.
2. **It is not encrypted or signed.** Anyone on the way can read or change it, so never use it for security decisions.
3. **It gets copied into telemetry.** Baggage is not added to spans automatically, but many teams add a processor that copies all baggage into span attributes. Then it ends up in Application Insights and is kept for months.
4. **It costs on every hop.** Every request carries it. The specification sets size limits, and proxies have limits on header size.

In week 2, a fraud engineer suggested putting `customer.email` and `card.last4` in baggage so `fraud-svc` could log them. Kiran caught it in the design review. It would have sent customer emails to every later service and to the acquirer, and copied them into logs.

The rules you wrote into PulsePay's standard:

- **Only approved keys**, all starting with `pulsepay.`: `merchant.tier`, `channel`, `synthetic`, `experiment`. Nothing else is passed on.
- **No personal or card data, ever.** No emails, names, phone numbers, PANs (card numbers), IBANs, tokens or customer IDs.
- **Remove it on the way out.** Baggage and `tracestate` are removed from every call that leaves PulsePay's network, at the egress (exit) gateway.
- **Copy to spans only by name**, never "all baggage".

> **Watch out!** "We'll remove it in the Collector" does not help with baggage. Baggage travels in request headers between services and to other companies. The Collector only sees what you send it. Control baggage where it is written and where it leaves.

**In plain English:** baggage is a second header for your own small notes, which every later service can read. It is handy, and dangerous, because the notes go everywhere the request goes.

**An everyday comparison:** writing on the outside of an envelope. Every sorting office, every driver and the neighbour can read it. That is fine for "fragile", not for a bank PIN.

But an envelope reaches one person. Baggage is copied to *every* outgoing call, so one note spreads to dozens of services and partners.

> **Boundary check:** baggage is for small, non-sensitive labels with a limited set of values, which change behaviour or grouping. It is not a messaging system or a security token. Do not put anything in it that you would not like to see in a partner's request logs.

**Edge cases and exceptions:**

- **Header size limits.** Proxies and servers limit the total header size. A growing baggage header finally causes `431` errors far from the code that wrote it. Limit the value length, as `SafeBaggage` does.
- **Later services set baggage too.** Checking the approved list only at the entry point is not enough. Every service that writes baggage needs the same guard.

> **Mini-challenge:** a team suggests putting `pulsepay.merchant.id` in baggage so every service can add it to spans. It is not personal data. Do you accept?
>
> <details><summary>Answer</summary>
>
> Not in this form. It would leave PulsePay on every call to partners unless removed. It also has very many values, so someone will one day copy it onto metrics. Better: services that already know the merchant ID put it on their spans as a span attribute. Keep baggage for the four keys with limited values.
>
> </details>

### Semantic conventions: one vocabulary for 40 services

Before the move, PulsePay had `httpStatus`, `status_code`, `http.status_code` and `StatusCode`, depending on the SDK and the team. Every dashboard query had to check all four names with `coalesce`. **Semantic conventions** fix this. They are OpenTelemetry's agreed names, types and meanings for common attributes, span names and metrics.

"I only asked for all failed requests," says Kiran.

"You asked four times," says Manoj. "Every team has its own word for it."

```mermaid
mindmap
  root((Semantic conventions))
    Resource
      service.name
      service.version
      deployment.environment.name
      k8s.pod.name
      cloud.region
    HTTP, stable
      http.request.method
      http.route
      http.response.status_code
      url.path and url.scheme
      server.address
    Database
      db.system.name
      db.namespace
      db.operation.name
      db.query.text
    Messaging, in development
      messaging.system
      messaging.destination.name
      messaging.operation.type
    Errors and exceptions
      error.type
      exception.type
      exception.message
    PulsePay namespace
      pulsepay.merchant.id
      pulsepay.merchant.tier
      acquirer.route
```

*Use the standard name when there is one. Put your own attributes under your own prefix, so they never clash with a future standard.*

What you need to know about them:

- **Some areas are more settled than others.** The HTTP conventions are stable. The database conventions became stable more recently. Messaging and GenAI are still being developed, and the GenAI conventions have moved to their own repository (the LLMOps track covers that side in [Telemetry, tracing and drift](#llmops-telemetry)). Check the current status page for each area before you build dashboards on it.
- **Names changed when HTTP became stable.** Older instrumentation sends `http.method` and `http.status_code`. Current instrumentation sends `http.request.method` and `http.response.status_code`. While you move over, set the environment variable `OTEL_SEMCONV_STABILITY_OPT_IN=http/dup`. Supporting libraries then send **both**, so dashboards can move before the old names disappear.
- **Instrumentation libraries use them for you.** The instrumentation for ASP.NET Core, HttpClient, Flask, `aiohttp`, Express and the database drivers already follows the conventions. You only apply them yourself on your own custom spans.
- **Span names have few possible values.** The HTTP conventions name a server span `{method} {route}`, such as `POST /v1/checkouts/{id}`, never the raw URL. The cardinality rule from Chapter 1 applies to span names too, because back ends group by them.
- **Back ends translate them.** The Azure Monitor exporters turn the conventions into Application Insights columns: `http.response.status_code` becomes `ResultCode`, `service.name` becomes `AppRoleName`, and so on. Custom attributes go into the `Properties` bag.

PulsePay adds a short **attribute register** (a list) in the platform repository. It covers every custom attribute (`pulsepay.merchant.id`, `pulsepay.merchant.tier`, `acquirer.route`, `card.bin_range`).
For each, it records the type, whether it is allowed on metrics (only those with limited values), and whether it is personal data (none are allowed to be).

**In plain English:** semantic conventions are a shared dictionary of attribute names. Every service says "status code" the same way, and every dashboard can read every service.

**An everyday comparison:** road signs. A red eight-sided sign means stop in almost every country, so a driver does not need a phrase book at each border. But road signs rarely change. Conventions do, and the HTTP renaming shows that a move can double your attributes for a while.

**Worked example: the cost of `http/dup`.** During the move, each HTTP span carried both `http.status_code` and `http.response.status_code`, plus the old and new method names. On a span with about 20 attributes, that is about four extra.

So HTTP spans had around 20% more attribute data for the weeks the option was on (illustrative). PulsePay put a removal date on the ticket before turning it on.

> **Boundary check:** conventions give you names, not information you did not record. If a service never sets `http.route`, no convention can create it, and span names become something less useful.

**Edge cases and exceptions:**

- **Areas that are not stable can change.** Messaging names may change before they become stable. Fix the instrumentation versions, so a normal upgrade does not rename attributes under your dashboards.
- **Your own names that later become standard.** That is why PulsePay's own attributes start with `pulsepay.`: a future standard cannot clash with them.

### The Collector: a programmable post office

The **OpenTelemetry Collector** is a separate program that receives telemetry, processes it and sends it on. Think of it as a sorting office. Letters arrive in many formats (receivers). They are checked, stamped, have private parts blacked out and are bundled (processors). Then they leave on the right van (exporters).

Its building blocks:

- **Receivers** take data in: `otlp` (gRPC on 4317, HTTP on 4318), `prometheus` (reading metrics from services), `filelog` (container log files), `hostmetrics`, `kubeletstats` and many more.
- **Processors** change data, in order: `memory_limiter`, `batch`, `k8sattributes`, `resourcedetection`, `attributes`, `transform`, `redaction`, `filter`, `tail_sampling` and others.
- **Exporters** send data out: `otlp` and `otlphttp`, `azuremonitor`, `prometheus`, `loadbalancing`, `debug`.
- **Connectors** join two pipelines. They act as an exporter on one and a receiver on the other. **spanmetrics** turns spans into RED metrics; **routing** sends data to different pipelines based on an attribute.
- **Extensions** add features outside pipelines: `health_check`, `pprof`, `zpages` and login plug-ins (authenticators).

A **pipeline** is one signal type (traces, metrics or logs) connected from receivers, through a list of processors in order, to exporters.

```mermaid
flowchart LR
  R["otlp receiver<br/>gRPC 4317, HTTP 4318"] --> ML["memory_limiter<br/>refuse data before OOM"]
  ML --> K8["k8sattributes<br/>add pod, namespace, node"]
  K8 --> TS["tail_sampling<br/>errors, slow, 1 percent"]
  TS --> ATT["attributes<br/>delete or hash keys"]
  ATT --> TR["transform<br/>OTTL regex scrubbing"]
  TR --> BA["batch<br/>bundle for export"]
  BA --> AZ["azuremonitor exporter<br/>appi-pulsepay"]
  R --> SM["spanmetrics connector<br/>RED before sampling"]
  SM --> PE["prometheus exporter<br/>scraped into amw-pulsepay"]
```

*Order matters: protect memory first, add details, sample, then remove private data only from what you keep, and group just before sending. Span metrics are taken before sampling, so the counts stay exact. (At PulsePay these stages are split between the agent and two gateway levels, as the next sections show.)*

The processors PulsePay depends on:

- **memory_limiter** goes first in every pipeline. It checks memory use at regular times. When use passes the soft limit, it refuses new data so the Collector does not crash. Senders get an error they can retry, and they retry. It is a safety valve, not a capacity plan. If it acts often, add copies (replicas).
- **batch** groups data into larger requests, which means fewer network calls and better compression. The Collector project is moving this grouping into the exporters' sending queues, so on newer versions follow the current advice for your version.
- **k8sattributes** finds the sending pod by its IP address and adds namespace, deployment, node and labels, so apps do not need to know them.
- **attributes** does simple actions on keys: `insert`, `update`, `upsert`, `delete`, `hash` and `extract`. PulsePay deletes `http.request.header.authorization` and `enduser.id`, and hashes (scrambles one way) anything it only needs for joining.
- **transform** runs statements in **OTTL**, the OpenTelemetry Transformation Language, on spans, span events, log records or metric data points. PulsePay uses it to replace long runs of digits that look like card numbers, emails and IBAN-like text in URLs, exception messages and log bodies with `REDACTED`.
- **redaction** (in the contrib, or community, version) works the opposite way: an **approved list** of attribute keys, and everything else is dropped, plus blocked value patterns. It is stricter and good for regulated pipelines.
- **tail_sampling** is covered below.

> **Watch out!** The Collector is your **second** protection for personal data, not your first. A text pattern cannot recognise every form of a card number, or every way a name appears. Do not log or record personal data in the first place, and use the Collector to catch mistakes that get through.

**In plain English:** the Collector is a separate program between your services and your back ends. Everything you want to decide in one place (what to keep, what to hide, where to send) happens there.

But a post office never opens letters. The Collector reads every span. That is what lets it hide data and sample, and also why it must be locked down like any system that sees customer data.

**Worked example: one span through tier 2 (illustrative).** A kept error span arrives with `url.full` = `https://pay.pulsepay.example/v1/links?email=a.b@example.com&amount=40`.

1. `tail_sampling` keeps it (status ERROR).
2. `attributes/drop-sensitive` deletes `enduser.id`.
3. `transform/scrub-spans` rewrites the URL to `...?email=REDACTED&amount=40`.
4. `batch` groups it with 8,000 others.
5. Only then does `azuremonitor` send it.

A healthy span from the same minute is dropped at `tail_sampling`, so no time is spent running patterns on it.

> **Boundary check:** processors run in the order you list them, in each pipeline. A cleaner placed after the point where data splits off to an exporter, or in a pipeline that a second exporter avoids, cleans nothing for that exporter. Trust the `service.pipelines` section, not the list of processors.

**Edge cases and exceptions:**

- **`memory_limiter` not first.** If `batch` or `tail_sampling` holds data before the limiter checks memory, a sudden peak can crash the Collector before the limiter refuses anything.
- **Cleaning before sampling.** It works, but it runs text patterns on the 97% you are about to drop. Sample first, then clean what you keep, as tier 2 does.
- **A typing mistake in OTTL.** With `error_mode: ignore`, a failing statement is skipped and logged, so a broken cleaner looks like a working one. Test cleaners with the propagation contract test.

> **Mini-challenge:** someone moves `transform/scrub-spans` into tier 1, before the `loadbalancing` exporter, "to scrub earlier". What changes, good and bad?
>
> <details><summary>Answer</summary>
>
> Good: no data with private details ever passes from tier 1 to tier 2.
>
> Bad: tier 1 now runs the text patterns on every span, about 33 times more work than cleaning only kept spans, and tier 1 scales on CPU.
>
> Metrics do not change: the `spanmetrics` dimensions do not include the attributes being cleaned. A fair middle way is cheap deletes (`attributes`) in tier 1 and the expensive patterns in tier 2.
>
> </details>

### Deployment patterns: agent, DaemonSet and gateway

You can run the Collector in three places, and a mature setup usually uses two of them.

| Pattern | Where it runs | Good for | Costs and risks |
|---|---|---|---|
| **Sidecar agent** | A container inside every application pod | Strong separation per app; platforms where you cannot access the server, such as Container Apps | A Collector per pod (CPU and memory × pods); many different configs |
| **DaemonSet agent** | One per Kubernetes node (server) | Cheap; local `k8sattributes`; server and kubelet metrics; collecting container logs with `filelog` | Busy neighbours share it; if the server fails, all of its pods are affected |
| **Gateway** | A Deployment behind a Service | Central rules: tail sampling, cleaning, routing, back end passwords and keys in one place | One extra step; must grow with traffic; needs the load-balancing exporter for tail sampling |

```mermaid
flowchart TB
  subgraph NODE1["AKS node 1"]
    P1["checkout-api pods"] --> D1["Collector DaemonSet agent"]
  end
  subgraph NODE2["AKS node 2"]
    P2["payments-svc pods"] --> D2["Collector DaemonSet agent"]
  end
  subgraph ACA["Azure Container Apps environment"]
    M1["merchant-api"]
    N1["notification-worker"]
  end
  D1 --> G1["Gateway tier 1<br/>loadbalancing exporter"]
  D2 --> G1
  M1 -->|"OTLP HTTP over the VNet"| G1
  N1 -->|"OTLP HTTP over the VNet"| G1
  G1 -->|"trace ID hash"| G2["Gateway tier 2<br/>tail sampling, 4 replicas"]
  G2 --> AI["Application Insights"]
  G1 --> AMW["Azure Monitor workspace"]
```

*Agents stay small and local; the gateway levels hold the rules. Container Apps services use the same gateway, so every service gets the same sampling and cleaning.*

**On AKS**, Manoj runs the **OpenTelemetry Operator**. It manages Collectors as custom Kubernetes resources (`mode: daemonset`, `deployment`, `statefulset` or `sidecar`) and can add automatic instrumentation into pods. The DaemonSet agent receives OTLP from the pods on its server. (Apps find it through the server's IP address, from the downward API.) The agent adds Kubernetes details, drops health check spans, and sends data on to the gateway.

**On Azure Container Apps** there are no DaemonSets and no access to the servers. You have three options:

1. **The environment's managed OpenTelemetry agent.** Container Apps can run an OpenTelemetry agent for you for the whole environment. It sends traces, metrics and logs to Application Insights or an OTLP address.
   It is the least work, but you do not control its pipeline. So tail sampling and custom cleaning must happen somewhere else. Check the current docs for its status and supported signals.
2. **A sidecar Collector** in each container app. You have full control, but pay for one Collector per copy of the app.
3. **Send straight to a gateway** over the VNet (private network). PulsePay does this: `merchant-api` and `notification-worker` send OTLP over HTTP (port 4318, which is simpler than gRPC in Container Apps networking) to the AKS gateway's internal load balancer.

> 🔗 **Deep dive:** the general good and bad points of the sidecar pattern are in [Pattern: Sidecar](#dp-sidecar-ambassador/h-pattern-sidecar). Kubernetes native sidecars start before the app container and stop after it, so a sidecar Collector can send its last data on shutdown. See [Native sidecars: the helper that starts first and leaves last](#k8s-pod-lifecycle/h-native-sidecars-the-helper-that-starts-first-and-leaves-last). What Container Apps hides from you, compared with AKS, is in [What AKS shows you that ACA doesn't](#k8s-aks-vs-aca/h-what-aks-shows-you-that-aca-doesn-t).

```mermaid
quadrantChart
  title Collector patterns, isolation vs operating cost
  x-axis Low operating cost --> High operating cost
  y-axis Shared, little isolation --> Strong isolation
  quadrant-1 Isolated but costly
  quadrant-2 Ideal, rarely exists
  quadrant-3 Cheap and shared
  quadrant-4 Costly and shared
  DaemonSet agent: [0.25, 0.35]
  Sidecar agent: [0.8, 0.85]
  Single gateway: [0.3, 0.15]
  Two-tier gateway: [0.6, 0.3]
  ACA managed agent: [0.15, 0.55]
  Direct SDK export: [0.1, 0.7]
```

*No pattern is best everywhere. PulsePay combines cheap DaemonSet agents with a two-level gateway, because tail sampling needs the gateway anyway.*

**In plain English:** the Collector can run next to each app, on each server, or as a central service. Near the app is cheap and local. The central one is where the rules are. Most real systems use one of each.

**An everyday comparison:** post boxes on every street and a central sorting office. You do not send every letter to the sorting office by courier; you put it in the nearest box. But post boxes need no setup.

Every agent runs a config, so a hundred sidecars are a hundred things to upgrade.

**Worked example: sidecars against a DaemonSet (illustrative).** PulsePay's AKS clusters run about 120 application pods on 12 nodes.

- A sidecar Collector at 100 MB each costs about 12 GB of memory and 120 configs to release.
- A DaemonSet agent at 200 MB each costs about 2.4 GB and one config.

"That's five times less memory," says Seema. "Why do we even talk about sidecars?"

"Because of Container Apps," says Manoj. "I can't put an agent on each server there. I never see the servers."

Separation is the only thing sidecars add, and on AKS the namespace and resource limits already give most of it.

> **Boundary check:** with a DaemonSet agent, each server has one point of failure. If the agent crashes or its queue fills, every pod on that server loses telemetry at the same time. Alert on the agents' own metrics (refused spans, queue size), as for any live service.

**Edge cases and exceptions:**

- **Reaching the node IP.** Apps reach their agent through `status.hostIP`. Network rules that block traffic from pod to server break this silently; test it with your rule tests.
- **Container Apps scale to zero.** A copy that stops before its SDK has sent its data loses the last group. Keep sending intervals short, and send the rest on shutdown.

### Head sampling vs tail sampling

The Services track compares the methods in [Sampling: you can't keep everything](#services-observability/h-sampling-you-can-t-keep-everything). This is how they work inside the SDK and the Collector.

**Head sampling** happens in the SDK when the first (root) span starts. The usual setting is `ParentBased(TraceIdRatioBased(p))`:

- a new trace is kept with probability `p`;
- the choice is made from the bits of the trace ID, so every service that calculates it gets the same answer;
- every child follows its parent's sampled flag in `traceparent`.

It is cheap, because spans that are not sampled are never even recorded. But it is **blind**: it decides before anyone knows if the checkout will fail or take four seconds. For example, a checkout fails in `fraud-svc` after two seconds. The decision to drop its trace is already two seconds old. At 1%, you also keep only 1% of your errors.

**Tail sampling** happens in the Collector after the trace has finished. The SDK records and sends every span (`AlwaysOn`, or `ParentBased(AlwaysOn)`). The Collector holds the spans by trace ID for a `decision_wait` period.

Then it checks rules against the **whole trace**: did any span have status ERROR? Did the trace take longer than 800 ms? It keeps or drops the whole trace.

How the tail sampler sees one trace:

```mermaid
stateDiagram-v2
  [*] --> Buffering: first span arrives
  Buffering --> Buffering: more spans with the same trace ID
  Buffering --> Evaluating: decision_wait elapses
  Evaluating --> Sampled: any policy says keep
  Evaluating --> Dropped: no policy says keep
  Sampled --> Exported: whole trace sent on
  Sampled --> LateSpan: span arrives after the decision
  LateSpan --> Exported: decision cache says it was kept
  Dropped --> [*]
  Exported --> [*]
```

*Rules are checked once per trace, after the wait. Spans that arrive late are only kept if the sampler still remembers its decision.*

Tail sampling has three strict requirements:

1. **All spans of a trace must reach the same Collector copy.** If trace `0af76519` has spans on two sampler copies, each sees half a trace and decides alone. One may keep a trace with no error span in it; the other may drop the error.
2. **Memory to hold the spans.** The sampler holds every span for `decision_wait`. Memory ≈ spans per second × decision wait × bytes per held span.
3. **A wait long enough for the trace to finish.** Checkout traces end within the 10-second timeout, so PulsePay uses a 10-second wait. Long background processes such as payouts are handled differently ([Chapter 3](#sre-async-tracing)).

**In plain English:** head sampling decides "keep or drop" when a request starts, without knowing how it ends. Tail sampling waits until the request has finished and then decides, so it can keep every failure.

**An everyday comparison:** an examiner who keeps some exam papers to check the marking. Head sampling picks every hundredth paper before marking. Tail sampling marks them all first, then keeps every fail, every close result and one in a hundred of the rest.

But for examiners, marking is the expensive part. For telemetry, *recording* is cheap and *storing* is expensive, so waiting before deciding is worth it.

**Worked example: what 1% head sampling would have kept.** On a normal day PulsePay has 120,000 error traces. Head sampling at 1% keeps about 1,200 of them, chosen at random, before anyone knows they are errors.

Tail sampling keeps all 120,000. For a rare failure (one merchant, one card route), 1% head sampling may keep none at all.

> **Boundary check:** tail sampling can only judge what is in the trace when the wait ends. A trace that is still running, a span that arrives late, or a failure in a later background step looks "healthy" at decision time, and is mostly dropped.

**Edge cases and exceptions:**

- **Distros that sample by default.** The Azure Monitor OpenTelemetry Distro for .NET by default limits sampling to 5 traces a second. In front of a tail sampler, turn that off, or the Collector never sees most traces.
- **Traces longer than `decision_wait`.** Payout processes take minutes. Keep them out of the tail rules, and use span links and searches by business key (such as payout ID) instead ([Chapter 3](#sre-async-tracing/h-parent-child-or-span-link)).
- **Errors that are not `ERROR`.** By the HTTP conventions, a server span with a `4xx` is not an error. A sudden rise in `422` validation failures is invisible to the `status_code` rule. If you need them, add a rule on `http.response.status_code`.

> **Mini-challenge:** a `fraud-svc` span reports `ERROR` 12 seconds after its trace started, because a slow retry finally failed. The decision wait is 10 seconds. Is the trace kept?
>
> <details><summary>Answer</summary>
>
> Probably not as a whole. At 10 seconds the sampler saw no error, and the trace was likely dropped by the 1% rule. The late error span arrives after the decision. The decision cache (memory of past decisions) remembers "dropped", so it is dropped too. That is why the decision wait is based on the checkout timeout, and why long-running work is traced differently.
>
> </details>

### The load-balancing exporter: tail sampling at scale

The **load-balancing exporter** solves the first requirement. It runs in **tier 1** of the gateway. It uses each span's trace ID to choose one of the **tier 2** sampler copies (with consistent hashing, a method where few IDs move when copies change).

"We already have a load balancer," says Amit. "Why do we need another one?"

"That one spreads the work, so no copy gets too much," says Manoj. "This one keeps things together."

So every span of a trace goes to the same sampler, whichever agent or app sent it. It finds the tier 2 copies through a **resolver**: a fixed list, DNS for a headless Service, or the Kubernetes API.

```mermaid
sequenceDiagram
  participant A1 as Agent node 1
  participant A2 as Agent node 2
  participant LB as Tier 1 loadbalancing
  participant S1 as Sampler 1
  participant S2 as Sampler 2
  A1->>LB: span from checkout-api, trace 0af76519
  A2->>LB: span from payments-svc, trace 0af76519
  A1->>LB: span from checkout-api, trace 7c1e9d02
  LB->>S2: hash of 0af76519 maps to sampler 2
  LB->>S2: second span of 0af76519, same sampler
  LB->>S1: hash of 7c1e9d02 maps to sampler 1
  Note over S2: whole trace 0af76519 evaluated in one place
```

*Tier 1 keeps no data, so you can add copies freely. Tier 2 holds data, so every span of a trace must reach the same copy.*

Two practical details often cause problems:

- **Scaling tier 2 moves traces.** When a sampler copy is added or removed, the ring (the map of IDs to copies) changes. Traces still in progress can be split between old and new owners for up to one `decision_wait`. Scale tier 2 slowly, with long waiting windows, and set it up for peak load instead of fast autoscaling.
- **Span metrics belong in tier 1.** Tier 1 sees every span before sampling, so it is the right place for the `spanmetrics` connector. Tier 2 only sees what is left.

**In plain English:** tail sampling only works if every span of a trace reaches the same sampler. The load-balancing exporter is a router that sends spans to samplers by trace ID, so they always end up together.

**An everyday comparison:** sorting post by postcode, so every letter for one house goes to the same postal worker. But postcodes do not move. When you add a sampler, some trace IDs move to a new owner, and traces in progress at that moment can be split.

**Worked example: scaling tier 2 from 4 to 5 copies (illustrative).** Consistent hashing moves about a fifth of the ring to the new copy. At 1,200 traces a second with a 10-second wait, about 12,000 traces are in progress, so around 2,400 may be split during the change.

Most are healthy and would be dropped anyway. The risk is the few errors among them. Scale at a quiet hour, one copy at a time.

> **Boundary check:** the router balances by the number of traces, not their size. A merchant with 400-rule fraud checks makes bigger traces, and the samplers that get them work harder. Watch memory for each copy, not only the average.

**Edge cases and exceptions:**

- **Slow resolver updates.** The `k8s` resolver learns about new copies through the API. During a rolling restart, the ring changes several times in a minute; restart tier 2 slowly.
- **A sampler that dies.** The traces it was holding are lost. Their remaining spans move to other copies, which see only pieces. Keep a little spare capacity, so that losing one does not bring down the others.

### PulsePay's sampling policy, and the maths

The rule in one line: **keep 100% of traces with an error, 100% of traces slower than 800 ms, and 1% of the rest.** The 800 ms limit is the checkout p99 SLO (target). So every trace that counts against the speed SLO is kept.

The numbers below are **illustrative**, chosen for this story, not measured from any real system.

**Inputs:**

- Traces per day across checkout, payment links, merchant API and webhooks: **40 million** (about 460 a second on average, peaking near 1,200).
- Average spans per healthy trace: **18**. Error and slow traces are bigger, at about **25** spans, because of retries and longer paths.
- Average exported span size: **1.2 KB**.
- Error traces: **0.3%**. Slow (over 800 ms) but not errors: **1.2%**. Healthy: **98.5%**.

**Before, with 100% sampling:**

- 40,000,000 × 18 spans × 1.2 KB ≈ **864 GB a day** of span data. Health check spans and duplicates added even more.

**After, with the rule:**

| Category | Share of traces | Traces per day | Kept | Kept traces | Spans each | Kept spans |
|---|---|---|---|---|---|---|
| Errors | 0.3% | 120,000 | 100% | 120,000 | 25 | 3,000,000 |
| Slow, over 800 ms | 1.2% | 480,000 | 100% | 480,000 | 25 | 12,000,000 |
| Healthy | 98.5% | 39,400,000 | 1% | 394,000 | 18 | 7,092,000 |
| **Total** | | **40,000,000** | | **994,000** | | **22,092,000** |

- Kept traces: 994,000 ÷ 40,000,000 ≈ **2.5%** of traces.
- Kept spans: 22.1 million × 1.2 KB ≈ **26.5 GB a day**, compared with 864 GB: about **3%**, roughly **33 times** less.

"You throw away 99 of 100 healthy checkouts," says Divya. "What if a merchant asks about one of them?"

"Then the trace is probably gone," says Kiran. "We can still count it. We can't show every step of it."

"And if it failed?"

"Then we have all of it. That's what we pay for."

```mermaid
pie title Kept traces per day by policy, illustrative
  "Slow over 800 ms, 100 percent" : 480000
  "Healthy, 1 percent" : 394000
  "Errors, 100 percent" : 120000
```

*Six in ten kept traces are ones you would want in an investigation. With 100% sampling, they were 1.5% of a much bigger pile.*

> **Boundary check:** the rule depends on the SLO. The 800 ms limit is not just a round number; it is the checkout speed target. If you change the SLO, the amount kept changes with it, sometimes a lot.

> **Mini-challenge:** the product team asks to make the checkout speed SLO stricter, 500 ms. The share of traces that are slow but not errors rises from 1.2% to 4%. Using the formula, what happens to kept traces and span data?
>
> <details><summary>Answer</summary>
>
> Kept traces:
>
> - 40,000,000 × (0.003 + 0.04 + 0.957 × 0.01) ≈ 120,000 + 1,600,000 + 382,800 ≈ **2.1 million** (about 5.3%).
>
> Spans:
>
> - (1,720,000 × 25 + 382,800 × 18) × 1.2 KB ≈ (43.0 M + 6.9 M) × 1.2 KB ≈ **60 GB a day**. That is about 2.3 times today's 26.5 GB.
>
> It is good to know this before the SLO meeting, not after the bill.
>
> </details>

**The rise during incidents.** The rule keeps all errors, so ingestion rises during incidents, exactly when you need the data most. Plan for it. Suppose a bad hour has 5% errors and 20% slow traces, at 1.67 million traces an hour:

- errors 83,500 + slow 334,000 + healthy 0.75 × 1,670,000 × 1% ≈ 12,500 = **430,000 traces** in that hour;
- compared with about 41,000 in a normal hour: roughly **ten times more**.

The `tail_sampling` processor has a **composite** (combined) rule that limits total spans per second and shares the limit between smaller rules. PulsePay chose not to limit errors. Instead:

- the sampler level is sized for an hour with ten times the normal load;
- the exporter's sending queue is large enough to hold sudden peaks;
- Seema has an alert for unusual ingestion on the workspace, not a hard daily cap that could switch telemetry off in the middle of an incident.

**Collector memory for tier 2.** At the daytime peak:

- 1,200 traces per second × 18 spans = 21,600 spans per second;
- × 10 s decision wait = 216,000 spans buffered;
- × about 2 KB per buffered span in memory (illustrative) ≈ **430 MB** across tier 2;
- with 4 copies, about 110 MB each before spare room for peaks. PulsePay sets each copy's memory limit at 1 GiB and `num_traces` to 30,000 per copy, so an error hour ten times bigger fits.

> **Aha!** Tail sampling changes what a trace *count* means. In the kept data, errors appear a hundred times more often, compared with healthy traffic, than they really do. Never calculate request rates or error ratios from kept traces. Calculate them from metrics created before sampling.

### Metrics before sampling

This is the step teams forget. After tail sampling, the number of `AppRequests` rows no longer equals the traffic. Healthy requests are counted a hundred times too low, and errors are not. Dashboards built on trace counts will show a 12% error rate on a perfectly healthy day. For example, take 1,000 healthy requests and 10 failed ones. The sampler keeps about 10 healthy traces and all 10 failed ones. Now half of the rows are errors.

PulsePay fixes it in two ways:

1. **SDK metrics.** The HTTP server and client instrumentation sends duration histograms with the semantic-convention names. They are never sampled. Every RED panel and SLO uses them.
2. **The spanmetrics connector in tier 1.** It creates call counts and duration histograms for each service, span name and status. It uses **every** span before sampling, with exemplars (sample trace IDs) pointing to traces.
   It helps services whose SDK metrics are weak. It also means the exemplar on a slow bucket usually points to a trace that tier 2 kept, because slow traces are always kept.

When you sample in the SDK instead, the Azure Monitor exporters record the sample rate, so Application Insights can scale the counts back up (the `ItemCount` column). Tail sampling in your own Collector does not do that for you.

So check the current docs for how your exporter handles sampling weights before you trust counts in Application Insights.

**In plain English:** count things before you throw any away. Traffic, error rates and speed percentiles come from metrics recorded on every request. Kept traces are for investigating, not counting.

**An everyday comparison:** a stadium counts fans with the entry gates, not by counting faces in the photographer's best pictures. The pictures are chosen because they are interesting; the gate counts everyone. But entry gates are free.

Metrics cost money for each series, so the values you count by must stay limited.

**Worked example: the 12% that was not real.** On a normal day, kept data holds 120,000 error traces out of 994,000: about 12%. The real error rate is 0.3%. A dashboard built on `count()` of kept `AppRequests` would show a SEV1 (most serious incident) every day.

"Twelve percent errors!" says Vikram in front of such a panel. "Who's on the call?"

"Nobody," says Kiran. "We kept every error and dropped the healthy ones. Then this panel counted what was left."

The same panel built on the `spanmetrics` counts shows 0.3%.

> **Boundary check:** `spanmetrics` is only exact if tier 1 sees every span. If any service uses head sampling, its unsampled spans never reach tier 1, and that service's counts are too low. SDK metrics, recorded before any sampling decision, are the safer source for SLOs.

**Edge cases and exceptions:**

- **Too many dimensions.** Adding `pulsepay.merchant.id` to the `spanmetrics` dimensions creates Chapter 1's cardinality explosion (far too many series) inside the Collector. The `transform/metric-label-guard` deletes it as a backup.
- **Exemplars that point to dropped traces.** An exemplar on a fast bucket usually points to a healthy trace that the 1% rule dropped. Exemplars on slow buckets are reliable, because slow traces are always kept.

### Getting it into Azure: the distros, SDK 3.x and direct OTLP

Microsoft's advice changed in 2026, and the names are easy to mix up. For example, `Microsoft.OpenTelemetry` and `Azure.Monitor.OpenTelemetry.AspNetCore` are two different distros, and both can send to Azure Monitor.

| Option | What it is | Who it's for |
|---|---|---|
| **Microsoft OpenTelemetry Distro** | `Microsoft.OpenTelemetry` (.NET), `@microsoft/opentelemetry` (Node.js 22 or later), `microsoft-opentelemetry` (Python 3.10 or later). Sends to Azure Monitor, any OTLP address, or Microsoft Agent 365. | Where Microsoft now guides **new** .NET, Node.js and Python apps. Its Learn page shows no preview banner, but GA (general availability) status is not confirmed, so check the current docs. |
| **Azure Monitor OpenTelemetry Distro** | `Azure.Monitor.OpenTelemetry.AspNetCore`, `azure-monitor-opentelemetry`, `@azure/monitor-opentelemetry`, and the Java agent (3.7.9). Sends to Azure Monitor. | **Existing users need to do nothing.** All **Java** apps. |
| **Application Insights .NET SDK 3.x** | The classic SDK rebuilt on OpenTelemetry (announced February 2026), which keeps `TelemetryClient`. | .NET apps with a lot of classic `TelemetryClient` code. **Do not use it together with a distro.** |
| **Plain OTel SDK plus a Collector** | The standard open-source SDKs send OTLP to your Collector, which sends it to Azure Monitor. | Teams that need central sampling and cleaning, as PulsePay does. |

Two more facts affect the plan:

- **OpenCensus is retired**, and so are classic (non-workspace) Application Insights resources (since February 2024). `fraud-svc` must move. `appi-pulsepay` is workspace-based and stores its data in `law-pulsepay-prod`.
- **Direct OTLP ingestion into Azure Monitor is GA** (since June 2026, per Azure Updates). A Collector or SDK can send OTLP to Azure Monitor without an exporter made for Azure. Before you switch, check the current docs for the address, login method and which tables and screens it fills.

```mermaid
flowchart TB
  Start{"What is the service<br/>running today?"} -->|"classic .NET SDK 2.x<br/>heavy TelemetryClient use"| Sdk3["Application Insights<br/>.NET SDK 3.x"]
  Start -->|"Azure Monitor Distro"| Keep["Keep it<br/>no action needed"]
  Start -->|"Jaeger client, OpenCensus<br/>or nothing"| Lang{"Language?"}
  Lang -->|"Java"| JavaD["Azure Monitor Distro<br/>Java agent"]
  Lang -->|".NET, Node.js, Python"| MsD["Microsoft OpenTelemetry Distro<br/>or plain OTel SDK"]
  Sdk3 --> Col["OTLP to the Collector<br/>where supported"]
  Keep --> Col
  JavaD --> Col
  MsD --> Col
  Col --> Tail["Tail sampling and scrubbing<br/>in the gateway"]
  Tail --> AzM["Azure Monitor<br/>exporter or direct OTLP"]
```

*Whichever SDK a service uses, PulsePay's rule is the same: send OTLP to the Collector, so sampling and cleaning happen in one place.*

PulsePay's order for moving over, one service at a time through the normal deploy process:

1. **`payments-svc`**: remove the Jaeger client; add the OTel SDK, with a combined W3C and Jaeger propagator for two weeks; retire the Jaeger server that PulsePay ran itself.
2. **`fraud-svc`**: remove OpenCensus; add the Microsoft distro's Python package; instrument the hand-written `aiohttp` wrapper.
3. **`checkout-api` and `merchant-api`**: move from the classic SDK to OTel sending OTLP, with `OTEL_SEMCONV_STABILITY_OPT_IN=http/dup` while the dashboards move.
4. **Everything else**, then turn off the double instrumentation and the health check spans.

**In plain English:** there are now several ways, supported by Microsoft, to send OpenTelemetry data to Azure. The right one depends on what each service uses today. Whatever you choose, PulsePay sends it through its Collector.

> **Boundary check:** a distro is convenient, but its default settings are chosen for sending straight to Azure. One example is the .NET Azure Monitor Distro's limit of 5 sampled traces a second. Behind your own Collector, check every default the distro sets, especially sampling.

**Edge cases and exceptions:**

- **A distro and SDK 3.x in one process.** You get duplicate spans and settings that clash. Choose one per service.
- **Direct OTLP and the Collector exporter at the same time.** Sending the same trace twice doubles the bill. When you try direct OTLP, move one pipeline at a time.

### Monitor the telemetry pipeline itself

Your telemetry pipeline is the path from the app, through the Collector, to storage and alerts. When it breaks, graphs show less, not more. Silence looks like health.

Treat it as a service with its own targets. Watch three things:

- **Freshness:** how old the newest data is, for each service.
- **Completeness:** how much of what was sent arrived.
- **Alerting:** whether a page can still reach a person.

The Collector reports its own metrics, such as items received, refused, failed to send and waiting in queues. Don't send them only through the same path they watch.

Add two outside checks. A test trace, sent every minute, should be found in storage soon after. A dead man's switch is an alert that always fires as a heartbeat. An outside watcher raises the alarm when the heartbeat stops.

Also alert when a service that normally sends data goes quiet. A success rate with no requests must show "no data", not 100%.

Prove it in a test environment. Break the exporter's address, fill a queue and stop the alert route, one at a time. Each fault should reach a person.

## Boundaries, trade-offs and anti-patterns

Every part of this pipeline has a case where you don't need it.

### When to use it

- **OpenTelemetry for every new service**, through a supported distro or the plain SDK, sending OTLP.
- **A Collector** as soon as you have more than a few services or more than one back end. Also use it for any need to clean, sample or route in one place.
- **Tail sampling** when errors and slow requests are rare and matter most, which is nearly always true for APIs that users see. Add the load-balancing exporter when you run more than one sampler.
- **Head sampling** for very large amounts of low-value traffic (internal health checks, bulk batch jobs). Or use it as a first cut before tail sampling when the amount is extreme.
- **W3C Trace Context** as the only format for passing context. Accept B3 or Jaeger formats only while you are moving over.
- **Baggage** for a few non-personal values with limited options that every step needs, such as a test-traffic flag.

### When NOT to use it

- **100% sampling at large scale.** It fills caps with healthy traces and hides the errors, as week 3 showed.
- **Tail sampling with a single copy "for now".** It works until you add a second copy without the load-balancing exporter, and then traces are silently split.
- **Baggage for personal data, secrets or permission decisions.** It goes to every step and every other company, unencrypted.
- **Two SDKs in one process**, including a distro plus the Application Insights SDK 3.x.
- **The Collector as the only control for personal data.** Remove it at the source first.
- **A gateway for a system of three services.** You may have one back end and no need to clean or sample. Then an SDK that sends directly is fine. Add the Collector when you need rules.
- **Hard daily caps to control the cost of live monitoring.** They switch observability off at the worst moment. Use sampling, DCR filtering ([Chapter 6](#sre-azure-monitor)) and alerts on unusual ingestion.

### Hard boundaries and costs

- **Tail sampling needs every span of a trace on one copy.** That means a two-level gateway and careful scaling of tier 2.
- **Sampler memory** ≈ spans per second × decision wait × bytes per held span. A wait that is too short splits slow traces; too long costs memory.
- **Late spans** after the decision are only kept if the decision cache still holds the trace.
- **Sampled counts are wrong.** RED and SLOs must come from unsampled metrics, or from spanmetrics calculated before sampling.
- **memory_limiter refuses data** when overloaded, and senders retry. If it keeps refusing, telemetry is lost. Watch the Collector's own metrics (refused spans, send failures, queue size).
- **Context does not cross queues by itself.** Senders and receivers must put it in message properties ([Chapter 3](#sre-async-tracing); the client side is in [Client-side telemetry with OpenTelemetry](#messaging-operations/h-2-client-side-telemetry-with-opentelemetry)).
- **Semantic conventions change.** HTTP is stable; messaging and GenAI are not. Fix your instrumentation versions, and use the stability option while moving over.
- **The Microsoft OpenTelemetry Distro's GA status is not confirmed**, and the details of direct OTLP ingestion (addresses, tables, login) are new. Check the current docs before you depend on either in production.
- **OTel Profiles is Alpha** (Chapter 1). Do not build Collector pipelines for it in production yet.

> **How to choose:** instrument with OpenTelemetry through one supported distro per service. Pass context with W3C only. Keep baggage to a short non-personal approved list, and send OTLP to a Collector on the same server.
> Put the rules in a central gateway. Clean data, calculate span metrics, then tail-sample behind a load-balancing level (all errors, all requests slower than the SLO, a small share of the rest).
> Alert and report from metrics, never from counts of sampled traces.

## Templates, formulas and queries

Copy these pieces, and put in your own limits.

### Template 1: the full Collector configuration

PulsePay runs three Collector roles. Each block below is a full Collector configuration; on AKS, Manoj puts each one inside an OpenTelemetry Operator resource (section 4 of the implementation). Fix the contrib image to a tested version. Test every change with `otelcol validate` and the `debug` exporter in staging before production.

**Role 1: the node agent** (DaemonSet on every AKS node). It receives OTLP from local pods, drops health check spans, adds Kubernetes and Azure details, and sends everything to gateway tier 1.

```yaml
# otel-agent: one per node
extensions:
  health_check:
    endpoint: 0.0.0.0:13133

receivers:
  otlp:
    protocols:
      grpc:
        endpoint: 0.0.0.0:4317
      http:
        endpoint: 0.0.0.0:4318

processors:
  memory_limiter:
    check_interval: 1s
    limit_percentage: 80
    spike_limit_percentage: 20
  filter/probes:
    error_mode: ignore
    traces:
      span:
        - 'attributes["url.path"] == "/healthz"'
        - 'attributes["url.path"] == "/readyz"'
        - 'attributes["url.path"] == "/livez"'
  k8sattributes:
    auth_type: serviceAccount
    extract:
      metadata: [k8s.namespace.name, k8s.pod.name, k8s.deployment.name, k8s.node.name]
    pod_association:
      - sources:
          - from: resource_attribute
            name: k8s.pod.ip
      - sources:
          - from: connection
  resourcedetection:
    detectors: [env, azure, aks]
    timeout: 2s
    override: false
  batch:
    send_batch_size: 4096
    timeout: 1s

exporters:
  otlp/gateway:
    endpoint: otel-gateway-collector.observability.svc.cluster.local:4317
    tls:
      insecure: true          # in-cluster hop; use TLS or the service mesh's mTLS in production
    sending_queue:
      enabled: true
      queue_size: 5000
    retry_on_failure:
      enabled: true

service:
  extensions: [health_check]
  pipelines:
    traces:
      receivers: [otlp]
      processors: [memory_limiter, filter/probes, k8sattributes, resourcedetection, batch]
      exporters: [otlp/gateway]
    metrics:
      receivers: [otlp]
      processors: [memory_limiter, k8sattributes, resourcedetection, batch]
      exporters: [otlp/gateway]
    logs:
      receivers: [otlp]
      processors: [memory_limiter, k8sattributes, resourcedetection, batch]
      exporters: [otlp/gateway]
```

**Role 2: gateway tier 1** (a Deployment that keeps no data, scaled on CPU). It calculates span metrics from every span and sends spans to the samplers by trace ID. It cleans logs and sends them on, and offers metrics for managed Prometheus to read.

A second Service of type internal LoadBalancer opens port 4318 to the Container Apps environment over the VNet.

```yaml
# otel-gateway: tier 1
extensions:
  health_check:
    endpoint: 0.0.0.0:13133

receivers:
  otlp:
    protocols:
      grpc:
        endpoint: 0.0.0.0:4317
      http:
        endpoint: 0.0.0.0:4318

connectors:
  spanmetrics:
    histogram:
      explicit:
        buckets: [50ms, 100ms, 200ms, 400ms, 800ms, 1600ms, 3200ms, 6400ms]
    dimensions:
      - name: http.request.method
      - name: http.route
      - name: http.response.status_code
    exemplars:
      enabled: true
    metrics_flush_interval: 15s

processors:
  memory_limiter:
    check_interval: 1s
    limit_percentage: 80
    spike_limit_percentage: 20
  transform/metric-label-guard:
    error_mode: ignore
    metric_statements:
      - context: datapoint
        statements:
          - delete_key(attributes, "merchant_id")
          - delete_key(attributes, "pulsepay.merchant.id")
  transform/scrub-logs:
    error_mode: ignore
    log_statements:
      - context: log
        statements:
          - replace_pattern(body, "\\b\\d{13,19}\\b", "REDACTED-PAN")
          - replace_pattern(body, "[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\\.[A-Za-z]{2,}", "REDACTED-EMAIL")
          - replace_pattern(body, "\\b[A-Z]{2}\\d{2}[A-Z0-9]{11,30}\\b", "REDACTED-IBAN")
          - delete_key(attributes, "http.request.body")
  batch:
    send_batch_size: 8192
    timeout: 1s

exporters:
  loadbalancing:
    routing_key: traceID
    protocol:
      otlp:
        tls:
          insecure: true
        sending_queue:
          enabled: true
          queue_size: 20000
    resolver:
      k8s:
        service: otel-sampler-collector-headless.observability
        ports: [4317]
  prometheus:
    endpoint: 0.0.0.0:8889
    enable_open_metrics: true      # needed to expose exemplars
  azuremonitor:
    connection_string: ${env:APPLICATIONINSIGHTS_CONNECTION_STRING}

service:
  extensions: [health_check]
  pipelines:
    traces:
      receivers: [otlp]
      processors: [memory_limiter]
      exporters: [spanmetrics, loadbalancing]
    metrics:
      receivers: [otlp, spanmetrics]
      processors: [memory_limiter, transform/metric-label-guard, batch]
      exporters: [prometheus]
    logs:
      receivers: [otlp]
      processors: [memory_limiter, transform/scrub-logs, batch]
      exporters: [azuremonitor]
```

**Role 3: gateway tier 2, the samplers** (4 copies, scaled slowly by hand or with long waiting windows). It holds traces for 10 seconds, applies the rules, cleans what it keeps and sends it to Application Insights.

```yaml
# otel-sampler: tier 2
extensions:
  health_check:
    endpoint: 0.0.0.0:13133

receivers:
  otlp:
    protocols:
      grpc:
        endpoint: 0.0.0.0:4317

processors:
  memory_limiter:
    check_interval: 1s
    limit_percentage: 75
    spike_limit_percentage: 15
  tail_sampling:
    decision_wait: 10s
    num_traces: 30000
    expected_new_traces_per_sec: 400
    decision_cache:
      sampled_cache_size: 100000   # remembers kept traces for late spans; check the option for your version
    policies:
      - name: keep-all-errors
        type: status_code
        status_code:
          status_codes: [ERROR]
      - name: keep-slow-over-slo
        type: latency
        latency:
          threshold_ms: 800
      - name: keep-1pct-healthy
        type: probabilistic
        probabilistic:
          sampling_percentage: 1
  attributes/drop-sensitive:
    actions:
      - key: http.request.header.authorization
        action: delete
      - key: enduser.id
        action: delete
      - key: customer.email
        action: delete
      - key: pulsepay.customer.ref
        action: hash
  transform/scrub-spans:
    error_mode: ignore
    trace_statements:
      - context: span
        statements:
          - replace_pattern(attributes["url.full"], "([?&](email|card|pan)=)[^&]*", "$$1REDACTED")
          - replace_pattern(attributes["url.query"], "((email|card|pan)=)[^&]*", "$$1REDACTED")
          - replace_pattern(attributes["db.query.text"], "\\b\\d{13,19}\\b", "REDACTED-PAN")
      - context: spanevent
        statements:
          - replace_pattern(attributes["exception.message"], "\\b\\d{13,19}\\b", "REDACTED-PAN")
          - replace_pattern(attributes["exception.message"], "[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\\.[A-Za-z]{2,}", "REDACTED-EMAIL")
  batch:
    send_batch_size: 8192
    timeout: 2s

exporters:
  azuremonitor:
    connection_string: ${env:APPLICATIONINSIGHTS_CONNECTION_STRING}
  # Pilot only, shape only: direct OTLP ingestion into Azure Monitor.
  # Check the current docs for the endpoint, the authentication extension and the target tables.
  # otlphttp/azuremonitor:
  #   endpoint: https://<your-azure-monitor-otlp-endpoint>
  #   auth:
  #     authenticator: <entra-auth-extension>

service:
  extensions: [health_check]
  telemetry:
    metrics:
      level: normal                # the Collector's own metrics: refused spans, queue size, send failures
  pipelines:
    traces:
      receivers: [otlp]
      processors: [memory_limiter, tail_sampling, attributes/drop-sensitive, transform/scrub-spans, batch]
      exporters: [azuremonitor]
```

Two notes on this file:

- In Collector configuration, `$$` means a real `$` sign. So `$$1` reaches the text pattern engine as `$1`, the first captured group.
- The three rules are joined with OR: a trace is kept if **any** rule says keep. That is exactly "all errors, all slow, 1% of the rest".

> **Watch out!** The agent's `filter/probes` and the SDK filters both match exact paths. A health check set up as `/healthz?full=1` gets past both and creates spans again. In the Collector, match on `url.path` (which does not include the query string), and keep health check paths simple.

### Template 2: the sampling policy record

Every change to the rules is a reviewed pull request with this record at the top:

| Field | PulsePay value |
|---|---|
| Scope | All traces through `otel-sampler` |
| Keep rules | Status ERROR: 100%. Duration over 800 ms (checkout p99 SLO): 100%. Everything else: 1% |
| Decision wait | 10 s (checkout timeout is 10 s) |
| Expected kept share | About 2.5% of traces, 3% of spans (normal day) |
| Expected ingestion | About 26 GB of spans a day (illustrative), ten times more in a bad hour |
| Where counts come from | SDK metrics and spanmetrics in tier 1, never kept traces |
| Protection for peaks | Sampler level sized for an error hour ten times bigger; alert on unusual ingestion; no hard daily cap |
| Owner | Manoj (pipeline), Kiran (rules) |
| Review date | Quarterly, and after any SLO change |

### Template 3: the propagation contract test

Every service's CI (automated build and test) runs a contract test against a local Collector with the `debug` exporter (or an in-memory exporter):

1. Send a request with `traceparent: 00-0af7651916cd43dd8448eb211c80319c-b7ad6b7169203331-01` and `baggage: pulsepay.synthetic=true,customer.email=test@example.com`.
2. Assert the service's SERVER span has trace ID `0af76519…` and parent `b7ad6b71…`.
3. Assert every outbound call to an internal host carries the same trace ID with the service's own CLIENT span as parent.
4. Assert outbound calls to external hosts carry **no** `baggage` header.
5. Assert `customer.email` appears in no span attribute, log record or outbound header.
6. Assert the service emits `http.request.method` and `http.response.status_code`, and no attribute outside the registry.

### Formulas

```plaintext
Kept traces per day   = T × (e + s + (1 − e − s) × h)
                        T = traces per day, e = error share, s = slow-not-error share, h = healthy keep rate
                      = 40,000,000 × (0.003 + 0.012 + 0.985 × 0.01) = 994,000

Kept span bytes/day   = Σ over categories (kept traces × spans per trace) × bytes per span
                      = (600,000 × 25 + 394,000 × 18) × 1.2 KB ≈ 26.5 GB

Sampler memory        ≈ peak traces/s × spans per trace × decision_wait × bytes per buffered span
                      = 1,200 × 18 × 10 × 2 KB ≈ 430 MB across tier 2 (before surge headroom)

num_traces per replica ≥ peak traces/s × decision_wait × surge factor ÷ replicas
                      = 1,200 × 10 × 10 ÷ 4 = 30,000

Bias of kept data     = error weight ÷ healthy weight = 1.00 ÷ 0.01 = 100× over-representation of errors
```

### KQL: where is the ingestion coming from?

```kusto
// Billable ingestion by table per day, in GB (Usage.Quantity is in MB).
Usage
| where TimeGenerated > ago(30d) and IsBillable == true
| summarize GB = round(sum(Quantity) / 1024, 2) by DataType, Day = bin(TimeGenerated, 1d)
| order by Day desc, GB desc
```

```kusto
// Which services produce the bytes, using the standard _BilledSize column.
union withsource = SourceTable AppRequests, AppDependencies, AppTraces, AppExceptions
| where TimeGenerated > ago(1d)
| summarize GB = round(sum(_BilledSize) / 1e9, 2), Rows = count() by AppRoleName, SourceTable
| order by GB desc
```

### KQL: did the daily cap or ingestion problems cut anything off?

```kusto
// Workspace health and ingestion operations; check the current docs for the exact operation text.
_LogOperation
| where TimeGenerated > ago(7d)
| where Category == "Ingestion"
| project TimeGenerated, Operation, Level, Detail
| order by TimeGenerated desc
```

### KQL: find broken propagation

A request whose `ParentId` matches no dependency span is the start of a new trace. For internal services such as `payments-svc` and `fraud-svc`, that should never happen, except for real outside callers. So a rise means some step stopped passing the context on.

```kusto
let window = 1h;
let callers = AppDependencies
    | where TimeGenerated > ago(window)
    | project CallerSpanId = Id;
AppRequests
| where TimeGenerated > ago(window)
| where AppRoleName in ("payments-svc", "fraud-svc", "payout-worker")
| join kind = leftanti (callers) on $left.ParentId == $right.CallerSpanId
| summarize OrphanRequests = sum(ItemCount) by AppRoleName, bin(TimeGenerated, 5m)
| render timechart
```

### KQL: is the sampler doing what the policy says?

```kusto
// In kept data, errors should be about 12% of traces on a normal day (0.3% kept at 100% vs healthy kept at 1%).
AppRequests
| where TimeGenerated > ago(1d) and AppRoleName == "checkout-api"
| summarize Kept = count(),
            Errors = countif(Success == false),
            Slow = countif(Success == true and DurationMs > 800)
| extend ErrorShareOfKept = round(100.0 * Errors / Kept, 1),
         SlowShareOfKept = round(100.0 * Slow / Kept, 1)
```

If the share of errors among kept traces moves towards the real error rate, something earlier is using head sampling. If it is near 100%, the random (1%) rule is not running.

## Azure and code implementation

The change goes service by service, so the releases don't have to stop.

> [!IMPORTANT]
> Treat baggage as data that other services can see. Approve its keys and keep personal data out.

### 1. .NET: `payments-svc` on the OpenTelemetry SDK, with a migration propagator

```csharp
using OpenTelemetry;
using OpenTelemetry.Context.Propagation;
using OpenTelemetry.Extensions.Propagators;   // JaegerPropagator, for the migration window only
using OpenTelemetry.Resources;
using OpenTelemetry.Trace;

// Accept W3C and, for two weeks, Jaeger's uber-trace-id from callers not yet migrated.
Sdk.SetDefaultTextMapPropagator(new CompositeTextMapPropagator(new TextMapPropagator[]
{
    new TraceContextPropagator(),
    new BaggagePropagator(),
    new JaegerPropagator(),
}));

builder.Services.AddOpenTelemetry()
    .ConfigureResource(r => r
        .AddService("payments-svc", serviceVersion: AppInfo.Version, serviceInstanceId: Environment.MachineName)
        .AddAttributes([new("deployment.environment.name", builder.Environment.EnvironmentName.ToLowerInvariant())]))
    .WithTracing(t => t
        .SetSampler(new ParentBasedSampler(new AlwaysOnSampler()))   // tail sampling decides in the Collector
        .AddSource("PulsePay.Payments")
        .AddAspNetCoreInstrumentation(o =>
            o.Filter = ctx => !ctx.Request.Path.StartsWithSegments("/healthz")
                           && !ctx.Request.Path.StartsWithSegments("/readyz"))
        .AddHttpClientInstrumentation()
        .AddSqlClientInstrumentation())
    .WithMetrics(m => m
        .AddMeter("PulsePay.Payments")
        .AddAspNetCoreInstrumentation()
        .AddHttpClientInstrumentation()
        .AddRuntimeInstrumentation())
    .WithLogging()
    .UseOtlpExporter();   // OTEL_EXPORTER_OTLP_ENDPOINT = http://$(NODE_IP):4317, the node agent
```

The baggage approved list goes wherever code writes baggage, so nothing else can be set:

```csharp
public static class SafeBaggage
{
    private static readonly HashSet<string> Allowed = new(StringComparer.Ordinal)
    {
        "pulsepay.merchant.tier", "pulsepay.channel", "pulsepay.synthetic", "pulsepay.experiment",
    };

    public static void Set(string key, string value)
    {
        if (!Allowed.Contains(key))
            throw new InvalidOperationException($"Baggage key '{key}' is not on the allow-list.");
        if (value.Length > 64)
            throw new ArgumentException("Baggage values must be short, bounded tokens.", nameof(value));
        Baggage.SetBaggage(key, value);
    }
}
```

If you choose a distro instead of the plain SDK, it looks like this:

```csharp
// Azure Monitor OpenTelemetry Distro (existing apps): package Azure.Monitor.OpenTelemetry.AspNetCore
builder.Services.AddOpenTelemetry().UseAzureMonitor();   // reads APPLICATIONINSIGHTS_CONNECTION_STRING

// Microsoft OpenTelemetry Distro (new apps): dotnet add package Microsoft.OpenTelemetry
// Shape only: check the current docs for the registration method and how to add an OTLP exporter
// alongside Azure Monitor, so you can keep routing through your Collector.
```

Do not add either of these to a service that uses the Application Insights .NET SDK 3.x.

**Edge cases and exceptions:**

- **The Jaeger propagator stays after the move.** If you leave it in, it keeps accepting `uber-trace-id` from anything, and keeps adding it. The "dated ticket" in the production checklist exists because temporary migration code often becomes permanent.
- **Source names must match.** `AddSource("PulsePay.Payments")` must match the `ActivitySource` name exactly. A typing mistake means no custom spans and no error.

### 2. Python: `fraud-svc` off OpenCensus, and the hand-rolled client fixed

```bash
pip uninstall -y opencensus opencensus-ext-azure opencensus-ext-flask
pip install opentelemetry-sdk opentelemetry-exporter-otlp \
    opentelemetry-instrumentation-flask opentelemetry-instrumentation-aiohttp-client
# Or the Microsoft OpenTelemetry Distro for Python 3.10 or later: pip install microsoft-opentelemetry
# (check the current docs for its configure call and OTLP export options)
```

```python
import os
from urllib.parse import urlsplit
from opentelemetry import trace
from opentelemetry.propagate import inject
from opentelemetry.trace import SpanKind
from opentelemetry.trace.propagation.tracecontext import TraceContextTextMapPropagator
from opentelemetry.sdk.resources import Resource
from opentelemetry.sdk.trace import TracerProvider
from opentelemetry.sdk.trace.export import BatchSpanProcessor
from opentelemetry.sdk.trace.sampling import ParentBased, ALWAYS_ON
from opentelemetry.exporter.otlp.proto.grpc.trace_exporter import OTLPSpanExporter
from opentelemetry.instrumentation.flask import FlaskInstrumentor

resource = Resource.create({
    "service.name": "fraud-svc",
    "service.version": os.environ["APP_VERSION"],
    "deployment.environment.name": os.environ.get("APP_ENV", "prod"),
})
provider = TracerProvider(resource=resource, sampler=ParentBased(ALWAYS_ON))
provider.add_span_processor(BatchSpanProcessor(OTLPSpanExporter()))   # endpoint from OTEL_EXPORTER_OTLP_ENDPOINT
trace.set_tracer_provider(provider)
FlaskInstrumentor().instrument_app(app, excluded_urls="healthz,readyz")

tracer = trace.get_tracer("pulsepay.fraud")
INTERNAL_SUFFIX = ".pulsepay.internal"
_trace_context_only = TraceContextTextMapPropagator()

async def call_rules_engine(session, url, payload):
    """The old hand-rolled wrapper, now creating a CLIENT span and propagating context."""
    host = urlsplit(url).hostname or ""
    with tracer.start_as_current_span("POST rules evaluate", kind=SpanKind.CLIENT) as span:
        span.set_attribute("server.address", host)
        headers = {"content-type": "application/json"}
        if host.endswith(INTERNAL_SUFFIX):
            inject(headers)                      # traceparent, tracestate and baggage
        else:
            _trace_context_only.inject(headers)  # external host: never send baggage
        async with session.post(url, json=payload, headers=headers) as resp:
            span.set_attribute("http.response.status_code", resp.status)
            return await resp.json()
```

New code should use `AioHttpClientInstrumentor().instrument()` instead of a wrapper. This fix kept the wrapper because six places that call it depended on its retry behaviour.

> **Boundary check:** the check for an internal host looks at the end of the URL's host name, which is why `INTERNAL_SUFFIX` starts with a dot. A check on the raw URL text could be tricked by a URL that only contains `pulsepay.internal` somewhere in its path or query.

### 3. JavaScript: `merchant-api` on Container Apps

```javascript
// instrumentation.mjs, loaded with node --import ./instrumentation.mjs server.mjs
import { NodeSDK } from '@opentelemetry/sdk-node';
import { getNodeAutoInstrumentations } from '@opentelemetry/auto-instrumentations-node';
import { OTLPTraceExporter } from '@opentelemetry/exporter-trace-otlp-proto';
import { OTLPMetricExporter } from '@opentelemetry/exporter-metrics-otlp-proto';
import { PeriodicExportingMetricReader } from '@opentelemetry/sdk-metrics';
import { resourceFromAttributes } from '@opentelemetry/resources';
import { ATTR_SERVICE_NAME, ATTR_SERVICE_VERSION } from '@opentelemetry/semantic-conventions';
import { CompositePropagator, W3CTraceContextPropagator, W3CBaggagePropagator } from '@opentelemetry/core';
import { ParentBasedSampler, AlwaysOnSampler } from '@opentelemetry/sdk-trace-base';

const sdk = new NodeSDK({
  resource: resourceFromAttributes({
    [ATTR_SERVICE_NAME]: 'merchant-api',
    [ATTR_SERVICE_VERSION]: process.env.APP_VERSION,
    'deployment.environment.name': 'prod',
  }),
  sampler: new ParentBasedSampler({ root: new AlwaysOnSampler() }),
  textMapPropagator: new CompositePropagator({
    propagators: [new W3CTraceContextPropagator(), new W3CBaggagePropagator()],
  }),
  traceExporter: new OTLPTraceExporter(),          // OTLP over HTTP to the gateway's internal load balancer
  metricReader: new PeriodicExportingMetricReader({ exporter: new OTLPMetricExporter(), exportIntervalMillis: 15000 }),
  instrumentations: [getNodeAutoInstrumentations({
    '@opentelemetry/instrumentation-fs': { enabled: false },
    '@opentelemetry/instrumentation-http': {
      ignoreIncomingRequestHook: (req) => ['/healthz', '/readyz'].includes(req.url ?? ''),
    },
  })],
});
sdk.start();
```

`resourceFromAttributes` is the resources API in recent JavaScript SDK versions (older ones used `new Resource()`). Newer `NodeSDK` versions also accept a `metricReaders` array; match your installed version. The Container App's settings point it at the gateway:

```bash
az containerapp update --name merchant-api --resource-group rg-pulsepay-prod \
  --set-env-vars OTEL_SERVICE_NAME=merchant-api \
                 OTEL_EXPORTER_OTLP_PROTOCOL=http/protobuf \
                 OTEL_EXPORTER_OTLP_ENDPOINT=http://otel-gateway.observability.pulsepay.internal:4318
```

For a service that does not need PulsePay's sampling, you may prefer the Container Apps environment's managed OpenTelemetry agent. The CLI has commands under `az containerapp env telemetry` to set Application Insights or OTLP destinations. This is only the shape, so check the current docs for the commands and the agent's status.

**Edge cases and exceptions:**

- **Health check URLs with query strings.** `ignoreIncomingRequestHook` compares `req.url`, which includes any query string, so `/healthz?ready=1` would be traced. Compare only the path if your health checks add parameters.
- **Container Apps scale to zero.** A copy can stop before it has sent its last data. Call `sdk.shutdown()` on `SIGTERM` (the stop signal) so the final group is sent.

### 4. AKS: the Collectors as Operator resources

```yaml
apiVersion: opentelemetry.io/v1beta1
kind: OpenTelemetryCollector
metadata:
  name: otel-sampler
  namespace: observability
spec:
  mode: deployment
  replicas: 4
  image: otel/opentelemetry-collector-contrib:<pinned-version>
  resources:
    requests: { cpu: 500m, memory: 512Mi }
    limits: { memory: 1Gi }
  env:
    - name: APPLICATIONINSIGHTS_CONNECTION_STRING
      valueFrom:
        secretKeyRef: { name: appi-pulsepay, key: connection-string }
  config:
    # Paste the tier 2 configuration from Template 1 here, as YAML.
    receivers: {}
---
apiVersion: opentelemetry.io/v1beta1
kind: OpenTelemetryCollector
metadata:
  name: otel-agent
  namespace: observability
spec:
  mode: daemonset
  image: otel/opentelemetry-collector-contrib:<pinned-version>
  env:
    - name: K8S_NODE_NAME
      valueFrom:
        fieldRef: { fieldPath: spec.nodeName }
  config:
    # Paste the agent configuration from Template 1 here.
    receivers: {}
```

The Operator creates the headless Service (`otel-sampler-collector-headless`) that tier 1's `k8s` resolver watches. The `k8sattributes` processor and the resolver both need RBAC (access rights) to read pods and endpoints. Applications reach their server's agent through the server's IP address, given by the downward API (`status.hostIP`) as `OTEL_EXPORTER_OTLP_ENDPOINT`.

### 5. Strip baggage at the egress gateway

Calls to the acquirer and partners leave through Azure API Management, which acts as the exit (egress) gateway. An outbound policy removes context headers before they leave PulsePay:

```xml
<policies>
  <inbound>
    <base />
    <set-header name="baggage" exists-action="delete" />
    <set-header name="tracestate" exists-action="delete" />
  </inbound>
  <backend><base /></backend>
  <outbound><base /></outbound>
  <on-error><base /></on-error>
</policies>
```

The headers are removed in the `inbound` section, because that is what API Management passes on to the back end. Whether to keep `traceparent` for partners is your choice. PulsePay keeps it, because the acquirer's support team can then quote it back during incidents, and a random trace ID gives nothing away.

### Production checklist

- [ ] Every service uses one OpenTelemetry SDK family (a supported distro or the plain SDK), never two in one process.
- [ ] `OTEL_SERVICE_NAME`, `service.version` and `deployment.environment.name` are set by the deployment template, and the pipeline fails without them.
- [ ] W3C Trace Context and Baggage are the only propagators; temporary migration propagators are removed by a ticket with a date.
- [ ] Baggage keys are on an approved list, carry no personal data, and are removed on the way out.
- [ ] Health check addresses are left out of tracing in the SDK and dropped again in the agent.
- [ ] Every service sends OTLP to a Collector; only the Collector holds the back end passwords and keys.
- [ ] `memory_limiter` is first in every pipeline; the Collector's own metrics (refused spans, queue size, send failures) are collected and alerted on.
- [ ] Span metrics are calculated in tier 1, before sampling; dashboards and SLOs use metrics, never counts of kept traces.
- [ ] Tail sampling keeps all errors and all traces over the SLO limit, behind a load-balancing level; tier 2 scales slowly.
- [ ] Personal data is removed in the Collector as a second protection, tested with the propagation contract test.
- [ ] No hard daily cap on the production workspace; alerts on unusual ingestion instead (Chapter 6).
- [ ] The Microsoft OpenTelemetry Distro's status and the setup of direct OTLP ingestion are checked against the current docs before each rollout step.

## War stories

Three teams, and three good intentions.

> **War story:** *The cap that switched off the lights.* This is PulsePay's own week 3. Sampling was turned off with good intentions after the outage. Ingestion rose 4.6 times, and the workspace's daily cap stopped ingestion at 22:41. At 03:06, the one night it mattered, there were no traces at all.
>
> **Lesson:** a daily cap controls cost, but when it acts, you can no longer see. Control the amount with sampling and filtering, and alert on unusual ingestion (the cost side is in [Budgets, forecasts and anomaly alerts](#ea-finops/h-budgets-forecasts-and-anomaly-alerts)).

> **War story:** *The second sampler.* A team ran tail sampling on one Collector for a year. When traffic grew, they set the Deployment to three copies behind a normal Service. Error traces started to arrive with half their spans missing, and some errors disappeared completely, because each copy saw part of each trace and decided alone. Nobody noticed for a month, because the dashboards used metrics and looked fine.
>
> **Lesson:** when you have more than one sampler, tail sampling needs routing by trace ID. Add the load-balancing level before you scale.

> **War story:** *The email in the header.* A product team put a customer's email address in baggage, so a later personalisation service could read it. The HTTP client instrumentation added it to every outgoing call, including one to an outside analytics company. A span processor also copied all baggage into span attributes. The email was in that company's request logs, and in eleven months of traces, before a privacy review found it.
>
> **Lesson:** baggage goes everywhere. Approve keys, remove them on the way out, and never copy all baggage into spans.

## Interview corner

Practise these answers aloud. Interviewers often ask why the API and SDK are separate.

**Q1. What's the difference between the OpenTelemetry API and the SDK, and why does it matter?**

The API is a set of interfaces whose default does nothing: start a span, record a measurement, read or write context. The SDK is the working code behind it: samplers, processors, views, exporters, resources. Libraries depend only on the API.

So their instrumentation is free unless the application installs an SDK, and it never clashes with the application's choice of back end. The application owner installs and sets up one SDK at start-up. In .NET the API is mostly the runtime's own `ActivitySource` and `Meter`, which is why OTel .NET looks like normal .NET diagnostics.

**Q2. Walk me through a `traceparent` header and what happens at each hop.**

It has version, trace ID, parent ID and flags: `00-<32 hex trace ID>-<16 hex parent span ID>-<2 hex flags>`. The trace ID stays the same for the whole request. At each hop:

1. The caller creates a CLIENT span and writes its span ID as the parent ID.
2. The receiver reads it and creates a SERVER span whose parent is that CLIENT span.
3. It does the same for its own outgoing calls.

Bit 0 of the flags means "sampled", and a parent-based sampler follows it. `tracestate` carries entries for tracing systems, up to 32, newest first. Baggage is a separate header for application name-value pairs. I would control it most strictly, because it goes to every hop, including other companies.

**Q3. Head or tail sampling? Design PulsePay's policy.**

Head sampling decides at the start with a probability, so it is cheap but blind. At 1% I would also lose 99% of errors.
For a payments API, I would tail-sample in the Collector. Keep 100% of traces with an error, 100% over the 800 ms p99 SLO, and 1% of the rest.

With 40 million traces a day at 0.3% errors and 1.2% slow, that keeps about 994,000 traces, 2.5% of traces and about 3% of spans.

It needs:

- a two-level gateway, with the load-balancing exporter routing by trace ID;
- a decision wait longer than the request timeout;
- memory sized for spans per second times the wait;
- spare capacity for ten times more errors;
- RED metrics calculated before sampling, because in kept data errors appear a hundred times too often.

**Q4. Where would you run the Collector on AKS and on Azure Container Apps?**

On AKS: a DaemonSet agent on each node for cheap local collection, Kubernetes details and removing health checks. Then a gateway Deployment for the rules: span metrics and load balancing in tier 1, tail sampling and cleaning in tier 2, with back end keys only there.

On Container Apps there are no DaemonSets. So I would use the environment's managed OpenTelemetry agent when I need no custom processing, or add a sidecar Collector. Or, as PulsePay does, send OTLP over HTTP across the VNet to the same gateway, so every service gets the same sampling and cleaning.

**Q5. The Microsoft OpenTelemetry Distro or the Azure Monitor Distro?**

Microsoft now guides new .NET, Node.js and Python apps to the Microsoft OpenTelemetry Distro, which can send to Azure Monitor or any OTLP address. I would check its GA status in the current docs before I depend on it for a regulated system.

Existing Azure Monitor Distro users do not need to change. Java stays on the Azure Monitor Distro's agent. Classic .NET apps with a lot of `TelemetryClient` code can move to the Application Insights .NET SDK 3.x. It is built on OpenTelemetry, but never use it together with a distro.

Whatever the SDK, I would send OTLP to a Collector, so sampling and cleaning are central. I would also look at direct OTLP ingestion into Azure Monitor, which is now GA.

## Check your understanding

1. **Recall:** what is the difference between the OpenTelemetry API and the SDK?

<details><summary>Answer</summary>

The API is interfaces whose default does nothing, used by libraries. The SDK does the real work (sampling, processing, sending), and the application installs and sets it up once.

</details>

2. **What happens if** an earlier service uses head sampling at 1% and passes flag `00` to a service that uses `ParentBased(AlwaysOn)`?

<details><summary>Answer</summary>

The later service does not record those traces. So 99% never reach the Collector, and the tail sampler cannot keep their errors.

</details>

3. **Which would you choose** for a payments API where errors are rare and matter most: head or tail sampling?

<details><summary>Answer</summary>

Tail sampling in the Collector, keeping all errors and all requests slower than the SLO, plus a small share of the rest, behind a load-balancing level.

</details>

4. **What happens if** you run three tail-sampling copies behind a normal Kubernetes Service?

<details><summary>Answer</summary>

Spans of one trace go to different copies. Each decides on a piece, and errors can disappear or arrive half complete. Route by trace ID with the load-balancing exporter.

</details>

5. **Recall:** why must RED metrics and SLOs come from metrics generated before sampling?

<details><summary>Answer</summary>

Kept traces show errors too often (about 100 times at PulsePay), so counts from them show a 12% error rate on a day with 0.3%.

</details>

6. **Which would you choose** as the cost control for production telemetry: a hard daily cap, or sampling plus an ingestion anomaly alert?

<details><summary>Answer</summary>

Sampling plus an alert on unusual data volume. A daily cap works by switching observability off, which is exactly what happened at 22:41 in week 3.

</details>

## Key takeaways

1. **One SDK family, one format for passing context, one pipeline.** Three SDKs and two header formats gave PulsePay four trace IDs per checkout.
2. **The API is for code, the SDK is for the application owner, and the rules belong in the Collector.**
3. **`service.name` and the resource are required.** They are how every record says who it is.
4. **`traceparent` carries the trace; baggage carries risk.** Approve baggage keys, keep them non-personal and remove them on the way out.
5. **Use semantic conventions**, and your own prefix for everything else.
6. **memory_limiter first, sampling before cleaning, batch last**; span metrics before sampling.
7. **Tail-sample: all errors, all requests slower than the SLO, 1% of the rest**, behind a load-balancing level. You keep about 2.5% of traces and lose nothing important.
8. **Never count requests from sampled traces**, and never protect a production workspace with a hard daily cap.
9. **New .NET, Node.js and Python apps: the Microsoft OpenTelemetry Distro** (check its status). Existing Azure Monitor Distro users and Java: do not move.

## Next steps

- [Chapter 3 · Tracing across async boundaries](#sre-async-tracing)
- [Chapter 6 · Azure Monitor architecture and cost](#sre-azure-monitor)

## Sources

- OpenTelemetry: [Specification status summary](https://opentelemetry.io/docs/specs/status/), [API and SDK overview](https://opentelemetry.io/docs/specs/otel/overview/), [Resources](https://opentelemetry.io/docs/concepts/resources/), [Context propagation](https://opentelemetry.io/docs/concepts/context-propagation/) and [Baggage](https://opentelemetry.io/docs/concepts/signals/baggage/)
- OpenTelemetry: [Semantic conventions](https://opentelemetry.io/docs/specs/semconv/) and [HTTP semantic conventions migration](https://opentelemetry.io/docs/specs/semconv/non-normative/http-migration/)
- OpenTelemetry: [Collector configuration](https://opentelemetry.io/docs/collector/configuration/), [Deployment patterns](https://opentelemetry.io/docs/collector/deployment/), [Transforming telemetry](https://opentelemetry.io/docs/collector/transforming-telemetry/) and [Sampling](https://opentelemetry.io/docs/concepts/sampling/)
- OpenTelemetry Collector contrib: the `tail_sampling` processor, `loadbalancing` exporter, `spanmetrics` connector, `transform` and `redaction` processors and `azuremonitor` exporter READMEs, on GitHub at open-telemetry/opentelemetry-collector-contrib
- OpenTelemetry: [Operator for Kubernetes](https://opentelemetry.io/docs/platforms/kubernetes/operator/)
- W3C: [Trace Context](https://www.w3.org/TR/trace-context/), [Trace Context Level 2](https://www.w3.org/TR/trace-context-2/) and [Baggage](https://www.w3.org/TR/baggage/)
- Microsoft Learn: [Enable OpenTelemetry in Application Insights](https://learn.microsoft.com/en-us/azure/azure-monitor/app/opentelemetry-enable) and [Migrate to OpenTelemetry](https://learn.microsoft.com/azure/azure-monitor/app/migrate-to-opentelemetry)
- Microsoft Tech Community: [Announcing Application Insights SDK 3.x for .NET](https://techcommunity.microsoft.com/blog/azureobservabilityblog/announcing-application-insights-sdk-3-x-for-net/4493988)
- Microsoft Learn: [OpenTelemetry Protocol ingestion in Azure Monitor](https://learn.microsoft.com/en-us/azure/azure-monitor/fundamentals/opentelemetry-protocol-ingestion)
- Microsoft Learn: [Collect OpenTelemetry data in Azure Container Apps](https://learn.microsoft.com/azure/container-apps/opentelemetry-agents)
- Microsoft Learn: [Set a daily cap on a Log Analytics workspace](https://learn.microsoft.com/azure/azure-monitor/logs/daily-cap) and [Analyse usage in a Log Analytics workspace](https://learn.microsoft.com/azure/azure-monitor/logs/analyze-usage)
- Microsoft Learn: [API Management set-header policy](https://learn.microsoft.com/azure/api-management/set-header-policy)
- Google: *Site Reliability Engineering* and *The Site Reliability Workbook*, on monitoring distributed systems: [sre.google/books](https://sre.google/books/)
