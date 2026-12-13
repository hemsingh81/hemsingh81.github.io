---
title: Chapter 2 · OpenTelemetry end to end: SDKs, the Collector and sampling
track: Observability and SRE
date: 2026-12-02
summary: How PulsePay went from three tracing SDKs, broken propagation and 100% sampling to one OpenTelemetry pipeline, covering the API and SDK split, resources, W3C traceparent and tracestate decoded hop by hop, baggage and its privacy traps, semantic conventions, the Collector's receivers, processors and exporters, agent, DaemonSet and gateway patterns on AKS and Container Apps, head vs tail sampling with the load-balancing exporter, a keep-all-errors-and-slow, 1%-of-healthy policy with the ingestion maths, and the Microsoft OpenTelemetry Distro vs the Azure Monitor Distro.
---

## In short

**OpenTelemetry** (OTel) is the vendor-neutral standard for producing telemetry: one set of APIs, SDKs, wire protocol (OTLP) and naming rules for traces, metrics and logs, in every major language. You instrument once and send the data anywhere.

The pieces, from code to backend:

1. **The API** is what your code and libraries call: start a span, add to a counter. On its own it does nothing, so libraries can depend on it safely.
2. **The SDK** is the engine you install in the application: it samples, batches and exports. It's configured once, at start-up, by the application owner.
3. **Resources** say who produced the data: `service.name`, version, environment, pod, region.
4. **Context propagation** carries the trace across process boundaries in the W3C **`traceparent`** and **`tracestate`** headers. **Baggage** carries your own key-value pairs too, and leaks them to everyone downstream if you're careless.
5. **Semantic conventions** are the agreed attribute names (`http.request.method`, `db.system.name`) that let any backend understand any service.
6. **The Collector** is a separate process that receives telemetry, processes it (memory limits, batching, PII scrubbing, sampling) and exports it. You run it as an **agent** next to each app or node, as a **gateway** in front of the backends, or both.
7. **Sampling** decides which traces you keep. **Head sampling** decides at the start, cheaply and blindly. **Tail sampling** decides after the trace finishes, so it can keep every error and every slow trace, but needs all of a trace's spans on one Collector, which is what the **load-balancing exporter** is for.

PulsePay's policy after this chapter: **keep 100% of error traces, 100% of traces slower than 800 ms, and 1% of healthy ones**. That's about 2.5% of traces and 3% of span volume, roughly a thirty-fold cut, with nothing you need thrown away.

On Azure, Microsoft now steers new .NET, Node.js and Python apps to the **Microsoft OpenTelemetry Distro**; existing **Azure Monitor OpenTelemetry Distro** users need no action, and Java stays on the Azure Monitor Distro. Azure Monitor also accepts **OTLP directly**.

## The 3:00 AM outage

Wednesday of week 3, 03:12. Anjali Wagh has the Application Insights transaction search open on her laptop at the kitchen table. She scrolls to the newest row: 22:41 the night before. She refreshes. Still 22:41. Somewhere a card route is failing, a synthetic checkout has just paged her three times, and the system PulsePay is paying four times more for than ever before has nothing to say. "We turned sampling *off*," she types into the channel, "so why is there *less* data?"

This chapter answers her question, and the answer is less obvious than it looks.

### Week 2: "never miss a trace again"

The blackout review in [Chapter 1](#sre-pillars) left a sentence on everyone's mind: the trace stopped at `payments-svc`. On the Friday of week 2, two well-meaning changes went out:

- In `checkout-api` and `merchant-api`, an engineer turned off adaptive sampling in the classic Application Insights SDK. "We need every trace. We're never missing one again."
- In `fraud-svc`, the Python team switched OpenCensus to always sample, for the same reason.

Nobody asked what "every trace" would cost, or whether the traces would join up.

### What PulsePay was running

You spent week 2 drawing PulsePay's tracing estate. It had three generations of tooling, from three eras of hiring:

- **Application Insights classic SDK 2.x** in the .NET and Node.js services (`checkout-api`, `merchant-api`, `notification-worker`). It speaks W3C `traceparent`.
- **A Jaeger client library** in `payments-svc`, from the team's previous job. It only reads and writes Jaeger's own `uber-trace-id` header, and it exports to a self-hosted Jaeger on AKS that only that team looks at. The Jaeger client libraries have been retired in favour of OpenTelemetry.
- **OpenCensus** in `fraud-svc` (Python), which is also retired. Its Flask middleware read incoming context, but the service called its rules engine through a hand-rolled `aiohttp` wrapper that sent no trace headers at all.

So every checkout produced three or four disconnected traces in two backends:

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

*One checkout, four trace IDs, two backends. Every hop worked; the context didn't travel.*

### Week 3, Tuesday 22:41: the cap

With sampling off, ingestion into `law-pulsepay-prod` was **4.6 times** the week-1 baseline (illustrative). Months earlier, **Aparna Deo**, PulsePay's FinOps analyst, had set a **daily cap** on the workspace as a guardrail against runaway bills. A daily cap does exactly what it says: when the day's ingestion reaches it, the workspace stops accepting billable data until the cap resets.

At 22:41 on Tuesday, the cap was reached. From that moment, Application Insights received nothing.

**Do the numbers agree? (illustrative check).** Suppose Aparna's cap was about 1.5 times a normal day's ingestion, resetting at 15:00. At 4.6 times the normal rate, and assuming traffic spread evenly, the day's allowance lasts 1.5 ÷ 4.6 × 24 ≈ 7.8 hours: until about 22:50. Real traffic is heavier in the evening than at night, so the cap was hit a little sooner, at 22:41. A guardrail sized for a normal day ran out before midnight on an abnormal one, and stayed shut until 15:00 the next day.

### Wednesday 03:06: the page with no data

At 03:06, the synthetic checkout probe that **Sayali Jog** had added in week 2 failed three times in a row, and **Anjali Wagh** was paged. The probe failed only for cards routed to the secondary acquirer route.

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
    09.30 : Aparna emails the ingestion chart to Sharad
```

*At the moment PulsePay was paying most for traces, it had none.*

Anjali opened Application Insights: nothing after 22:41. She found the Jaeger instance, which had data for `payments-svc`, but its trace IDs matched nothing anywhere else. At 03:58 the acquirer's own status page confirmed a degraded route; at 04:20 it recovered by itself. PulsePay could not say how many merchants had been affected, because the telemetry that would have told them had been switched off by the cap.

At 09:30, Aparna sent **Sharad Gharpure** one chart: ingestion by week, with week 3 towering over the rest. Sharad forwarded it to you with one line: "We're paying four times more to see less."

### Where the extra ingestion came from

You and **Ninad Sapre**, who owns AKS and Grafana, broke down a typical hour of week-3 trace and log ingestion:

```mermaid
pie title Week 3 trace and log ingestion by kind, illustrative
  "Healthy checkout and API spans" : 72
  "Health probe and readiness spans" : 4
  "Debug and verbose log records" : 13
  "Duplicate spans from double instrumentation" : 6
  "Error and slow spans" : 3
  "Other" : 2
```

*The 3% that mattered was buried under 97% that looked exactly like yesterday's 97%.*

The findings were blunt:

1. **100% sampling kept the boring and lost the interesting.** Healthy spans that all look alike filled the cap, so the error traces from 03:06 were never stored.
2. **Kubernetes probes created spans.** Every readiness and liveness probe on every pod was a traced HTTP request.
3. **No shared propagation.** Three SDKs, two header formats and one hand-rolled client.
4. **Two backends.** Even a perfect trace would have been split between Application Insights and Jaeger.
5. **Double instrumentation.** Some .NET services had both the classic SDK's HTTP tracking and an early OpenTelemetry experiment, so outgoing calls produced two spans.
6. **No place to make decisions.** Each SDK exported directly to its backend, so there was nowhere to scrub, sample or route centrally.

Sayali summed it up at the review: "We don't have a sampling problem or a propagation problem. We have no pipeline." **Vidya Panse** asked whether fixing it would freeze releases. It wouldn't: the plan was service by service, behind the existing deploy process.

The target you agreed with Sharad:

- **One SDK family**: OpenTelemetry everywhere, through a supported distro.
- **One propagation format**: W3C Trace Context, with baggage on an allow-list.
- **One pipeline**: every service exports OTLP to a Collector, and only the Collector talks to backends.
- **One sampling policy**: all errors, all slow traces, 1% of the rest, decided in the Collector.
- **Metrics before sampling**, so RED and SLO numbers stay exact.

## How it works under the hood

### The pipeline in one picture

Think of OpenTelemetry like the UK's electrical system. The **API** is the wall socket: every appliance (library) is built to plug into it, and it's the same in every house. The **SDK** is the consumer unit in each house, with its fuses and meters: the homeowner (the application) installs and configures it. **OTLP** is the standard voltage and plug shape. The **Collector** is the local substation, where power is conditioned and routed. The **backends** are where it's used.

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

*Apps only ever talk OTLP to a nearby Collector. Everything that's policy (sampling, scrubbing, routing) lives in the Collector, where you can change it without redeploying 40 services.*

**In plain English:** your code describes what happened; the SDK packages it; a Collector near the app picks it up; a central Collector decides what to keep and where to send it. Each layer has one job, so you can change one without touching the others.

Where the analogy breaks: electricity doesn't care what you plug in. Telemetry does: the substation (Collector) has to understand what flows through it well enough to drop, redact and sample it, which is why OTLP carries structured spans, not just bytes.

**Worked example: how long until a span is queryable?** One `payments-svc` span at PulsePay passes through:

| Stage | Typical delay | Why |
|---|---|---|
| SDK batch processor | Up to 5 s | The default export interval for batched spans in the spec |
| Node agent `batch` | Up to 1 s | `timeout: 1s` in Template 1 |
| Tier 2 `decision_wait` | 10 s | Waiting for the whole trace |
| Tier 2 `batch` | Up to 2 s | `timeout: 2s` |
| Azure Monitor ingestion | Usually a few minutes | Varies; check the current docs |

So a span is rarely visible in under 20 seconds, and usually takes minutes. That's why the burn-rate alerts in [Chapter 5](#sre-burn-rate) use metrics, and why the last few minutes of every chart are incomplete.

> **Boundary check:** a pipeline adds hops, and every hop can drop data under pressure. The win is central policy; the cost is that the Collector becomes production infrastructure, with its own monitoring, capacity plan and on-call owner (Ninad).

### API vs SDK: why the split matters

The **API** packages contain interfaces and a no-op implementation: `Tracer`, `Span`, `Meter`, `Counter`, the propagation interfaces and the context. If nothing installs an SDK, every call is a cheap no-op.

The **SDK** packages implement those interfaces: the sampler, span processors, metric readers and views, exporters and resource detection. Only the **application** installs and configures the SDK, once, at start-up.

This split is why OpenTelemetry works as an ecosystem:

- **Library authors** (an HTTP client, a database driver, the Azure SDK) depend only on the API, so their instrumentation costs nothing unless the app turns it on, and never conflicts with the app's choice of exporter.
- **Application owners** decide where data goes, how much is sampled and which views apply, without touching library code.
- **Platform teams** can swap the exporter, or point it at a Collector, by configuration.

In .NET, the API is partly built into the runtime: `System.Diagnostics.ActivitySource` and `Activity` are the tracing API, and `System.Diagnostics.Metrics.Meter` is the metrics API. OpenTelemetry .NET's SDK listens to them. That's why Chapter 1's code uses `ActivitySource` rather than an OTel-branded tracer.

> **Watch out!** Two SDKs in one process is a classic source of duplicate spans and confusing gaps. PulsePay's double instrumentation came from the classic SDK and an OTel SDK both hooking HttpClient. One SDK per process, always. The same applies to the Application Insights .NET SDK 3.x: Microsoft says not to combine it with a distro.

**In plain English:** the API is the promise ("you may record a span here"), and the SDK is the machinery that keeps the promise. Libraries only make promises; the application decides whether anyone is listening.

**Worked example: the cost of a span nobody records.** A library calls `StartActivity("authorise")` on every payment. In a process with no SDK listening, .NET returns `null` immediately and allocates nothing. Install the SDK with a sampler that drops the trace, and the call still returns quickly with no recorded span. Only when the trace is sampled does it build a full span with attributes. Instrumentation costs real CPU only for the data you keep.

> **Boundary check:** the split protects libraries from your backend choices, but not from version skew. If a library needs a newer API than your SDK supports, its instrumentation may silently do nothing. Keep the API and SDK packages on compatible versions, and upgrade them together.

**Edge cases and exceptions:**

- **`StartActivity` can return `null`.** No listener, or a sampler that drops the trace, means no `Activity`. Code that writes `activity.SetTag(...)` without `?.` throws a `NullReferenceException` only in environments where tracing is off, such as unit tests or a misconfigured pod.
- **Libraries that bring their own SDK.** A library that configures an exporter itself breaks the rule and can double-export. Treat it as a bug and raise it with the library's owners.

> **Mini-challenge:** `payments-svc` works in production but throws a `NullReferenceException` in every unit test, at `activity.SetTag("acquirer.route", route)`. Why?
>
> <details><summary>Answer</summary>
>
> The tests don't configure an OpenTelemetry SDK, so nothing listens to `PulsePay.Payments` and `StartActivity` returns `null`. Write `activity?.SetTag(...)`. Instrumentation must never be able to break the business logic.
>
> </details>

### Resources: the "who" on every record

A **resource** is the set of attributes that describe the entity producing telemetry. It's attached to every batch, so every span, metric and log record from that process carries it.

The attributes that matter most at PulsePay:

| Attribute | Example | Why it matters |
|---|---|---|
| `service.name` | `payments-svc` | The single most important attribute. Becomes the role name in Application Insights (`AppRoleName`). |
| `service.version` | `2026.06.3` | Lets you compare before and after a deploy. |
| `service.instance.id` | Pod name or a UUID | Distinguishes replicas; maps to the role instance. |
| `deployment.environment.name` | `prod` | Keeps staging out of production queries. |
| `cloud.provider`, `cloud.region` | `azure`, `uksouth` | Multi-region comparisons. |
| `k8s.namespace.name`, `k8s.pod.name`, `k8s.deployment.name`, `k8s.node.name` | `payments`, `payments-svc-7c9f-x2kq` | Pod-level forensics and USE correlation. |

Resources come from three places: what the code sets (`service.name`, `service.version`), environment variables (`OTEL_SERVICE_NAME` and `OTEL_RESOURCE_ATTRIBUTES`), and **resource detectors** that ask the platform (the Azure VM metadata, AKS, the container runtime). The Collector can add more with the **k8sattributes** processor, which looks up the sending pod and attaches its namespace, deployment and node.

> **Aha!** If `service.name` is missing, everything still "works", but your data shows up as `unknown_service:dotnet`. Make `OTEL_SERVICE_NAME` a required field in every deployment template, and fail the pipeline if it's absent.

**In plain English:** a resource is the return address on every piece of telemetry: which service, which version, which pod, which environment. Without it, you know *what* happened but not *where*.

**The everyday analogy:** a parcel with no return address still arrives, but when it's damaged, nobody can tell which depot sent it. Where the analogy breaks: a return address is written once by the sender. Resources are assembled from three sources (code, environment, detectors), and when two disagree, the configured precedence decides which wins.

**Worked example.** In week 2, `notification-worker` had no `service.name`. Its spans arrived as `unknown_service:dotnet`, alongside two other services with the same problem. Query 1 in [Chapter 7](#sre-kql) would have shown one big "unknown" row mixing three services' failures. One environment variable per deployment fixed it.

> **Boundary check:** resource attributes ride on every metric series as well as every span. Anything high-cardinality there multiplies metric series. `k8s.pod.name` is fine on spans; as a Prometheus label on every metric, it creates a new series each time a pod restarts.

**Edge cases and exceptions:**

- **Different names for the same service.** If traces say `payments-svc` and metrics say `payments`, nothing joins. Set `OTEL_SERVICE_NAME` once, in the deployment template, and let every signal read it.
- **Detectors that time out.** A slow metadata endpoint at start-up can delay the app or leave attributes empty. Keep detector timeouts short, as Template 1 does with `timeout: 2s`.

### Context propagation: how a trace crosses a boundary

Inside one process, the active span lives in a **context** that flows with the work: `Activity.Current` in .NET, `contextvars` in Python, `AsyncLocalStorage` in Node.js. Across processes, a **propagator** writes the context into the outgoing request (inject) and reads it on the other side (extract).

The Services track explains the `traceparent` "passport" and what usually breaks it, in [W3C Trace Context: the passport stamp](#services-observability/h-w3c-trace-context-the-passport-stamp) and [What breaks propagation (the usual suspects)](#services-observability/h-what-breaks-propagation-the-usual-suspects). Here's the same header, decoded hop by hop for one PulsePay checkout.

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

**Hop 2.** `payments-svc` extracts the context. Its SERVER span gets a new span ID, `a1c3f2e4d5b60718`, with parent `5fb397be34d26b51`. When it calls the acquirer gateway, its CLIENT span `00f067aa0ba902b7` goes into the next header. The trace ID never changes; the parent ID always names the *calling* span.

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

*The trace ID is the checkout's identity. The parent ID changes at every hop and always points to the caller's CLIENT span, which is how the backend rebuilds the tree.*

The details worth knowing:

- **trace-flags** is a bit field. Bit 0 is **sampled**: the caller recorded this trace and is asking you to record it too. The W3C Trace Context Level 2 draft adds a **random** flag (bit 1) meaning the trace ID's right-most bits are truly random, which helps consistent sampling. Level 2 isn't a final Recommendation at the time of writing, so check its status before depending on it.
- An all-zero trace ID or parent ID is invalid; a receiver must ignore the header and start a new trace.
- **`tracestate`** carries tracing-system-specific data as a comma-separated list of `key=value` entries, at most 32. A system updating its own entry moves it to the front. You don't put business data here. OpenTelemetry reserves the `ot` key for its own use, for example to record a sampling threshold so downstream tools can re-weight counts; SDK support varies, so check the current docs.
- **Propagators are pluggable.** OpenTelemetry ships W3C Trace Context and W3C Baggage by default, and also B3 and Jaeger propagators for migrations. PulsePay used a composite of W3C and Jaeger in `payments-svc` for two weeks, so it could accept both headers while callers moved.

**In plain English:** propagation is how a trace's identity travels with a request. The caller writes a small header; the receiver reads it and carries on the same trace instead of starting a new one.

**The everyday analogy:** a hospital wristband. Every department scans it, so the patient's record stays one record as they move from A&E to X-ray to the ward. Where the analogy breaks: a wristband is attached to the patient. A trace context lives in a header, and any proxy, queue or hand-written client that doesn't copy it cuts the band off without anyone noticing.

> **Boundary check:** propagation carries identity, not decisions you can override later. The sampled flag set at the root rules everyone downstream who uses a parent-based sampler. If anything upstream head-samples, your tail sampler only ever sees the traces it was allowed to see.

**Edge cases and exceptions:**

- **Sampled flag `00` from an upstream service.** With `ParentBased(AlwaysOn)`, a child of an unsampled remote parent is *not* recorded. One head-sampling service at the edge silently starves the tail sampler downstream.
- **Thread hops in code.** Work started on a raw thread or a fire-and-forget task can lose `Activity.Current` or `contextvars`. Use the runtime's async primitives, or pass the context explicitly.
- **Proxies that rebuild requests.** Some gateways forward only an allow-list of headers. Add `traceparent` to it, then test it with the propagation contract test.

> **Mini-challenge:** after the migration, `checkout-api` uses a distro with its default sampler, and `payments-svc` uses `ParentBased(AlwaysOn)`. Error traces from `payments-svc` keep going missing in Application Insights, though the Collector's tail policy keeps all errors. Why?
>
> <details><summary>Answer</summary>
>
> `checkout-api` is head-sampling at the root (the Azure Monitor OpenTelemetry Distro for .NET defaults to rate-limited sampling, 5 traces a second). Unsampled roots send flag `00`, so `payments-svc` never records those traces, and the Collector never sees the errors to keep. Set the root's sampler to always-on (or `ParentBased(AlwaysOn)`) when a Collector tail-samples.
>
> </details>

### Baggage: useful, and a privacy hazard

**Baggage** is a second W3C header, `baggage`, carrying arbitrary key-value pairs from service to service:

```plaintext
baggage: pulsepay.merchant.tier=enterprise,pulsepay.channel=payment-link,pulsepay.synthetic=true
```

It's genuinely useful. A value set once at the edge is readable in every downstream service without changing every API. PulsePay uses it to mark **synthetic** checkouts, so `fraud-svc` doesn't score them and dashboards can exclude them.

Here's what makes it dangerous:

1. **It goes everywhere.** Instrumented HTTP clients inject baggage on *every* outgoing call, including calls to the card acquirer, the email provider and any partner API. You've now sent that data to a third party, without a data-processing agreement covering it.
2. **It isn't encrypted or signed.** Anyone in the path can read or change it, so never use it for security decisions.
3. **It's copied into telemetry.** Baggage isn't added to spans automatically, but many teams add a processor that copies all baggage into span attributes. Then it lands in Application Insights, retained for months.
4. **It costs on every hop.** Every request carries it; the spec sets size limits and proxies have header-size limits.

In week 2, a fraud engineer proposed putting `customer.email` and `card.last4` in baggage so `fraud-svc` could log them. Sayali caught it in design review. It would have sent customer emails to every downstream service and to the acquirer, and copied them into logs.

The rules you wrote into PulsePay's standard:

- **Allow-list keys**, all in the `pulsepay.` namespace: `merchant.tier`, `channel`, `synthetic`, `experiment`. Nothing else is propagated.
- **No personal or card data, ever.** No emails, names, phone numbers, PANs, IBANs, tokens or customer IDs.
- **Strip at egress.** Baggage and `tracestate` are removed on every call leaving PulsePay's network, at the egress gateway.
- **Copy to spans only by name**, never "all baggage".

> **Watch out!** "We'll scrub it in the Collector" doesn't help with baggage. Baggage travels in request headers between services and to third parties; the Collector only sees what you export. Control it where it's written and where it leaves.

**In plain English:** baggage is a second header for your own little notes that every downstream service can read. Handy, and dangerous, because the notes go everywhere the request goes.

**The everyday analogy:** writing on the outside of an envelope. Every sorting office, every van driver and the recipient's neighbour can read it. Fine for "fragile"; not fine for a bank PIN. Where the analogy breaks: an envelope reaches one recipient. Baggage is copied to *every* outgoing call, so one note fans out to dozens of services and partners.

> **Boundary check:** baggage is for small, bounded, non-sensitive labels that change behaviour or grouping. It's not a message bus, a security token or a place for anything you'd mind seeing in a partner's request logs.

**Edge cases and exceptions:**

- **Header size limits.** Proxies and servers cap total header size. A growing baggage header eventually causes `431` errors far from the code that wrote it. Cap value length, as `SafeBaggage` does.
- **Downstream services set baggage too.** Allow-listing only at the edge isn't enough; every service that writes baggage needs the same guard.

> **Mini-challenge:** a team proposes `pulsepay.merchant.id` in baggage so every service can tag spans with it. It's not personal data. Accept?
>
> <details><summary>Answer</summary>
>
> Not as proposed. It would leave PulsePay on every call to partners unless stripped, and it's high-cardinality, so someone will eventually copy it onto metrics. Better: put the merchant ID on the spans of services that already know it, as a span attribute, and keep baggage for the four bounded keys.
>
> </details>

### Semantic conventions: one vocabulary for 40 services

Before the migration, PulsePay had `httpStatus`, `status_code`, `http.status_code` and `StatusCode`, depending on which SDK and which team. Every dashboard query needed a `coalesce` of four names. **Semantic conventions** fix this: they're OpenTelemetry's agreed names, types and meanings for common attributes, span names and metrics.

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

*Use the standard name whenever one exists; put your own attributes under your own namespace so they never collide with a future standard.*

What you need to know about them:

- **Stability varies by area.** The HTTP conventions are stable. The database conventions reached stability more recently. Messaging and GenAI are still in development, and the GenAI conventions have moved to their own repository (the LLM side is covered in [Telemetry, tracing and drift](#llmops-telemetry) in the LLMOps track). Check the current status page for each area before you build dashboards on it.
- **Names changed when HTTP went stable.** Older instrumentation emits `http.method` and `http.status_code`; current instrumentation emits `http.request.method` and `http.response.status_code`. During a migration, the environment variable `OTEL_SEMCONV_STABILITY_OPT_IN=http/dup` makes supporting instrumentations emit **both**, so dashboards can move before the old names disappear.
- **Instrumentation libraries apply them for you.** ASP.NET Core, HttpClient, Flask, `aiohttp`, Express and the database drivers' instrumentations already emit the conventions. You only apply them by hand for custom spans.
- **Span names are low-cardinality.** The HTTP conventions name a server span `{method} {route}`, such as `POST /v1/checkouts/{id}`, never the raw URL. The same Chapter 1 cardinality rule applies to span names, because backends group by them.
- **Backends map them.** The Azure Monitor exporters map conventions to Application Insights columns: `http.response.status_code` becomes `ResultCode`, `service.name` becomes `AppRoleName`, and so on. Custom attributes land in the `Properties` bag.

PulsePay's addition is a short **attribute registry** in the platform repository: every custom attribute (`pulsepay.merchant.id`, `pulsepay.merchant.tier`, `acquirer.route`, `card.bin_range`), its type, whether it's allowed on metrics (only the bounded ones), and whether it's personal data (none are allowed to be).

**In plain English:** semantic conventions are a shared dictionary of attribute names, so every service says "status code" the same way and every dashboard can read every service.

**The everyday analogy:** road signs. A red octagon means stop in almost every country, so a driver doesn't need a phrasebook at each border. Where the analogy breaks: road signs rarely change. Conventions do, and HTTP's rename shows a migration can double your attributes for a while.

**Worked example: the cost of `http/dup`.** During the migration, each HTTP span carried both `http.status_code` and `http.response.status_code`, plus the old and new method names. On a span with about 20 attributes, that's roughly four extra, around 20% more attribute data on HTTP spans for the weeks the opt-in ran (illustrative). PulsePay put a removal date on the ticket before switching it on.

> **Boundary check:** conventions give you names, not meaning you didn't record. If a service never sets `http.route`, no convention can conjure it, and span names fall back to something less useful.

**Edge cases and exceptions:**

- **Unstable areas move.** Messaging names may change before they're stable. Pin instrumentation versions so a routine upgrade doesn't rename attributes under your dashboards.
- **Custom names that later become standard.** That's why PulsePay's own attributes live under `pulsepay.`: a future standard can't collide with them.

### The Collector: a programmable post office

The **OpenTelemetry Collector** is a standalone binary that receives telemetry, processes it and sends it on. Think of it as a sorting office. Letters arrive in many formats (receivers), get checked, stamped, redacted and bundled (processors), and leave by the right van (exporters).

Its building blocks:

- **Receivers** take data in: `otlp` (gRPC on 4317, HTTP on 4318), `prometheus` (scraping), `filelog` (container log files), `hostmetrics`, `kubeletstats` and many more.
- **Processors** transform data in order: `memory_limiter`, `batch`, `k8sattributes`, `resourcedetection`, `attributes`, `transform`, `redaction`, `filter`, `tail_sampling` and others.
- **Exporters** send data out: `otlp` and `otlphttp`, `azuremonitor`, `prometheus`, `loadbalancing`, `debug`.
- **Connectors** join two pipelines, acting as an exporter on one and a receiver on the other. **spanmetrics** turns spans into RED metrics; **routing** sends data to different pipelines by attribute.
- **Extensions** add capabilities outside pipelines: `health_check`, `pprof`, `zpages` and authenticators.

A **pipeline** is one signal type (traces, metrics or logs) wired from receivers, through an ordered list of processors, to exporters.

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

*Order matters: protect memory first, enrich, sample, then scrub only what you keep, and batch just before export. Span metrics branch off before sampling so the counts stay exact. (At PulsePay these stages are split across the agent and two gateway tiers, as the next sections show.)*

The processors PulsePay relies on:

- **memory_limiter** goes first in every pipeline. It checks memory use at an interval and, when usage passes the soft limit, refuses new data so the Collector doesn't crash. Senders get a retryable error and retry. It's a pressure valve, not a capacity plan; if it fires often, add replicas.
- **batch** groups data into larger requests, which cuts network calls and improves compression. The Collector project is moving batching into exporters' sending queues, so on newer versions follow the current guidance for your version.
- **k8sattributes** looks up the sending pod by its IP and adds namespace, deployment, node and labels, so apps don't need to know them.
- **attributes** performs simple actions on keys: `insert`, `update`, `upsert`, `delete`, `hash` and `extract`. PulsePay deletes `http.request.header.authorization` and `enduser.id`, and hashes anything that's only needed for joining.
- **transform** runs statements in **OTTL**, the OpenTelemetry Transformation Language, against spans, span events, log records or metric data points. PulsePay uses it to replace card-number-like digit runs, emails and IBAN-shaped strings in URLs, exception messages and log bodies with `REDACTED`.
- **redaction** (in the contrib distribution) takes the opposite approach: an **allow-list** of attribute keys, dropping everything else, plus blocked value patterns. It's stricter and good for regulated pipelines.
- **tail_sampling** is covered below.

> **Watch out!** The Collector is your **second** line of defence for personal data, not your first. A regex can't recognise every card number variant or every way a name appears. Don't log or attribute personal data at source, and scrub in the Collector for the mistakes that slip through.

**In plain English:** the Collector is a separate program that sits between your services and your backends. Everything you want to decide centrally (what to keep, what to redact, where to send) happens there.

Where the analogy breaks: a post office never opens letters. The Collector reads every span, which is exactly what lets it redact and sample, and exactly why it must be locked down like any system that sees customer data.

**Worked example: one span through tier 2 (illustrative).** A kept error span arrives with `url.full` = `https://pay.pulsepay.example/v1/links?email=a.b@example.com&amount=40`. `tail_sampling` keeps it (status ERROR). `attributes/drop-sensitive` deletes `enduser.id`. `transform/scrub-spans` rewrites the URL to `...?email=REDACTED&amount=40`. `batch` bundles it with 8,000 others. Only then does `azuremonitor` send it. A healthy span from the same minute is dropped at `tail_sampling`, so it never costs a regex.

> **Boundary check:** processors run in the order you list them, per pipeline. A scrubber placed after the exporter's branch point, or in a pipeline that a second exporter bypasses, scrubs nothing for that exporter. Read the `service.pipelines` section as the truth, not the processor list.

**Edge cases and exceptions:**

- **`memory_limiter` not first.** If `batch` or `tail_sampling` buffers data before the limiter checks memory, a burst can crash the Collector before the limiter refuses anything.
- **Scrubbing before sampling.** It works, but runs regexes on the 97% you're about to drop. Sample first, then scrub what you keep, as tier 2 does.
- **A typo in OTTL.** With `error_mode: ignore`, a failing statement is skipped and logged, so a broken scrubber looks like a working one. Test scrubbers with the propagation contract test.

> **Mini-challenge:** someone moves `transform/scrub-spans` into tier 1, before the `loadbalancing` exporter, "to scrub earlier". What changes, good and bad?
>
> <details><summary>Answer</summary>
>
> Good: nothing unscrubbed ever crosses the tier 1 to tier 2 hop. Bad: tier 1 now runs the regexes on every span, about 33 times more work than scrubbing only kept spans, and tier 1 scales on CPU. Metrics don't change: the `spanmetrics` dimensions don't include the attributes being scrubbed. A reasonable compromise is cheap deletes (`attributes`) in tier 1 and the expensive regexes in tier 2.
>
> </details>

### Deployment patterns: agent, DaemonSet and gateway

You can run the Collector in three places, and a mature setup usually uses two of them.

| Pattern | Where it runs | Good for | Costs and risks |
|---|---|---|---|
| **Sidecar agent** | A container in every application pod | Strong isolation per app; platforms without node access, such as Container Apps | A Collector per pod (CPU and memory × pods); config sprawl |
| **DaemonSet agent** | One per Kubernetes node | Cheap; local `k8sattributes`; host and kubelet metrics; collecting container logs with `filelog` | Noisy neighbours share it; a node-level failure domain |
| **Gateway** | A Deployment behind a Service | Central policy: tail sampling, scrubbing, routing, credentials to backends in one place | An extra hop; must scale with traffic; needs the load-balancing exporter for tail sampling |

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

*Agents stay small and local; the gateway tiers hold the policy. Container Apps services join the same gateway, so every service gets the same sampling and scrubbing.*

**On AKS**, Ninad runs the **OpenTelemetry Operator**, which manages Collectors as custom resources (`mode: daemonset`, `deployment`, `statefulset` or `sidecar`) and can inject auto-instrumentation into pods. The DaemonSet agent receives OTLP from pods on its node (apps find it through the node IP, from the downward API), adds Kubernetes metadata, drops probe spans, and forwards to the gateway.

**On Azure Container Apps** there are no DaemonSets and no node access. You have three options:

1. **The environment's managed OpenTelemetry agent.** Container Apps can run an OpenTelemetry agent for you at the environment level and send traces, metrics and logs to Application Insights or an OTLP endpoint. It's the least work, but you don't control its pipeline, so tail sampling and custom scrubbing must happen elsewhere. Check the current docs for its status and supported signals.
2. **A sidecar Collector** in each container app. Full control, at the cost of one Collector per replica.
3. **Export straight to a gateway** over the VNet. PulsePay does this: `merchant-api` and `notification-worker` send OTLP over HTTP (port 4318, which is simpler than gRPC through Container Apps networking) to the AKS gateway's internal load balancer.

> 🔗 **Deep dive:** the sidecar pattern's general trade-offs are in [Pattern: Sidecar](#dp-sidecar-ambassador/h-pattern-sidecar). Kubernetes native sidecars, which start before and stop after the app container (so a sidecar Collector can flush on shutdown), are in [Native sidecars: the helper that starts first and leaves last](#k8s-pod-lifecycle/h-native-sidecars-the-helper-that-starts-first-and-leaves-last). What Container Apps hides from you compared with AKS is in [What AKS shows you that ACA doesn't](#k8s-aks-vs-aca/h-what-aks-shows-you-that-aca-doesn-t).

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

*No pattern wins everywhere. PulsePay pairs cheap DaemonSet agents with a two-tier gateway, because tail sampling needs the gateway anyway.*

**In plain English:** the Collector can run next to each app, on each node, or as a central service. Near the app is cheap and local; central is where policy lives. Most real systems use one of each.

**The everyday analogy:** post boxes on every street and a central sorting office. You don't send every letter to the sorting office by courier; you drop it in the nearest box. Where the analogy breaks: post boxes don't need configuring. Every agent runs config, so a hundred sidecars are a hundred things to upgrade.

**Worked example: sidecars against a DaemonSet (illustrative).** PulsePay's AKS clusters run about 120 application pods on 12 nodes. A sidecar Collector at 100 MB each costs about 12 GB of memory and 120 configs to roll out. A DaemonSet agent at 200 MB each costs about 2.4 GB and one config. Isolation is the only thing the sidecars buy, and on AKS the namespace and resource limits already give most of it.

> **Boundary check:** a DaemonSet agent is one failure domain per node. If it crashes or its queue fills, every pod on that node loses telemetry together. Alert on the agents' own metrics (refused spans, queue size) like any production service.

**Edge cases and exceptions:**

- **Node IP reachability.** Apps reach their agent through `status.hostIP`. Network policies that block pod-to-node traffic break this silently; test it in the policy suite.
- **Container Apps scale to zero.** A replica that stops before its SDK flushes loses its last batch. Keep export intervals short and flush on shutdown.

### Head sampling vs tail sampling

The Services track compares the strategies in [Sampling: you can't keep everything](#services-observability/h-sampling-you-can-t-keep-everything). Here's how they behave inside the SDK and the Collector.

**Head sampling** happens in the SDK when the root span starts. The standard configuration is `ParentBased(TraceIdRatioBased(p))`: a root span is kept with probability `p`, decided from the trace ID's bits so every service computing it gets the same answer, and every child follows its parent's sampled flag in `traceparent`. It's cheap, because unsampled spans are never even recorded. But it's **blind**: the decision is made before anyone knows whether the checkout will fail or take four seconds. At 1%, you keep 1% of your errors too.

**Tail sampling** happens in the Collector after the trace has finished. The SDK records and exports every span (`AlwaysOn`, or `ParentBased(AlwaysOn)`), the Collector buffers spans by trace ID for a `decision_wait` period, and then evaluates policies against the **whole trace**: did any span have status ERROR? Did the trace take longer than 800 ms? It keeps or drops the entire trace.

The tail sampler's view of one trace:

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

*Policies are evaluated once per trace, after the wait. Spans that arrive late are only kept if the sampler still remembers the decision.*

Tail sampling has three hard requirements:

1. **All spans of a trace must reach the same Collector instance.** If trace `0af76519` has spans on two sampler replicas, each sees half a trace and makes its own decision. One may keep a trace with no error span in it; the other may drop the error.
2. **Memory for the buffer.** The sampler holds every span for `decision_wait`. Memory ≈ spans per second × decision wait × bytes per buffered span.
3. **A wait long enough for the trace to finish.** Checkout traces end within the 10-second timeout, so PulsePay uses a 10-second wait. Long asynchronous workflows such as payouts are handled differently ([Chapter 3](#sre-async-tracing)).

**In plain English:** head sampling decides "keep or drop" when a request starts, without knowing how it ends. Tail sampling waits until the request has finished and then decides, so it can keep every failure.

**The everyday analogy:** an examiner keeping a sample of scripts for moderation. Head sampling picks every hundredth script before marking. Tail sampling marks them all first, then keeps every fail, every borderline and one in a hundred of the rest. Where the analogy breaks: marking is the expensive part for examiners. For telemetry, *recording* is cheap and *storing* is expensive, which is why waiting before deciding pays.

**Worked example: what 1% head sampling would have kept.** On a normal day PulsePay has 120,000 error traces. Head sampling at 1% keeps about 1,200 of them, chosen at random, before anyone knows they're errors. Tail sampling keeps all 120,000. For a rare failure (one merchant, one card route), 1% head sampling can keep none at all.

> **Boundary check:** tail sampling can only judge what's in the trace when the wait ends. A trace that's still running, a span that arrives late, or a failure that happens in a later asynchronous step looks "healthy" at decision time and is mostly dropped.

**Edge cases and exceptions:**

- **Distros that sample by default.** The Azure Monitor OpenTelemetry Distro for .NET defaults to rate-limited sampling at 5 traces a second. Behind a tail sampler, turn that off, or the Collector never sees most traces.
- **Traces longer than `decision_wait`.** Payout workflows span minutes. Keep them out of the tail policy and use span links and business-key queries instead ([Chapter 3](#sre-async-tracing/h-parent-child-or-span-link)).
- **Errors that aren't `ERROR`.** By the HTTP conventions, a server span with a `4xx` isn't an error. A spike of `422` validation failures is invisible to the `status_code` policy; add a policy on `http.response.status_code` if you need them.

> **Mini-challenge:** a `fraud-svc` span reports `ERROR` 12 seconds after its trace started, because a slow retry finally failed. The decision wait is 10 seconds. Is the trace kept?
>
> <details><summary>Answer</summary>
>
> Probably not as a whole. At 10 seconds the sampler saw no error and the trace was likely dropped by the 1% policy. The late error span arrives after the decision; the decision cache remembers "dropped", so it's dropped too. That's why the decision wait is set from the checkout timeout, and why long-running work is traced differently.
>
> </details>

### The load-balancing exporter: tail sampling at scale

The first requirement is what the **load-balancing exporter** solves. It runs in **tier 1** of the gateway. It hashes each span's trace ID onto a consistent-hash ring of **tier 2** sampler instances, so every span of a trace goes to the same sampler, whichever agent or app sent it. It discovers the tier 2 instances through a **resolver**: a static list, DNS for a headless Service, or the Kubernetes API.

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

*Tier 1 is stateless and scales freely. Tier 2 holds state, so every span of a trace must land on the same replica.*

Two operational details catch teams out:

- **Scaling tier 2 moves traces.** When a sampler replica is added or removed, the ring changes and in-flight traces can be split between old and new owners for up to one `decision_wait`. Scale tier 2 slowly, with stabilisation windows, and provision for peak rather than autoscaling aggressively.
- **Span metrics belong in tier 1.** Tier 1 sees every span before sampling, so it's the right place for the `spanmetrics` connector. Tier 2 only sees what survives.

**In plain English:** tail sampling only works if every span of a trace reaches the same sampler. The load-balancing exporter is a router that sends spans to samplers by trace ID, so they always meet.

**The everyday analogy:** sorting post by postcode, so every letter for one house goes to the same postal worker. Where the analogy breaks: postcodes don't move. When you add a sampler, some trace IDs move to a new owner, and the traces in flight at that moment can be split.

**Worked example: scaling tier 2 from 4 to 5 replicas (illustrative).** Consistent hashing moves roughly a fifth of the hash ring to the new replica. At 1,200 traces a second with a 10-second wait, about 12,000 traces are in flight, so around 2,400 may be split during the change. Most are healthy and would be dropped anyway; the risk is the handful of errors among them. Scale at a quiet hour, one replica at a time.

> **Boundary check:** the router balances by trace count, not by trace size. One merchant's 400-rule fraud checks make bigger traces, and their samplers run hotter. Watch memory per replica, not just the average.

**Edge cases and exceptions:**

- **Resolver lag.** The `k8s` resolver learns about new replicas through the API. During a rolling restart, the ring changes several times in a minute; restart tier 2 slowly.
- **A sampler that dies.** Its buffered traces are lost, and their remaining spans move to other replicas, which see only fragments. Keep a little spare capacity so one loss isn't a cascade.

### PulsePay's sampling policy, and the maths

The policy, in one line: **keep 100% of traces with an error, 100% of traces slower than 800 ms, and 1% of the rest.** The 800 ms threshold is the checkout p99 SLO, so every trace that counts against the latency SLO is kept.

The numbers below are **illustrative**, chosen for this story, not measured from any real system.

**Inputs:**

- Traces per day across checkout, payment links, merchant API and webhooks: **40 million** (about 460 a second on average, peaking near 1,200).
- Average spans per healthy trace: **18**. Error and slow traces are bigger, at about **25** spans, because of retries and longer paths.
- Average exported span size: **1.2 KB**.
- Error traces: **0.3%**. Slow (over 800 ms) but not errors: **1.2%**. Healthy: **98.5%**.

**Before, with 100% sampling:**

- 40,000,000 × 18 spans × 1.2 KB ≈ **864 GB a day** of span data. Probe spans and duplicates added more on top.

**After, with the policy:**

| Category | Share of traces | Traces per day | Kept | Kept traces | Spans each | Kept spans |
|---|---|---|---|---|---|---|
| Errors | 0.3% | 120,000 | 100% | 120,000 | 25 | 3,000,000 |
| Slow, over 800 ms | 1.2% | 480,000 | 100% | 480,000 | 25 | 12,000,000 |
| Healthy | 98.5% | 39,400,000 | 1% | 394,000 | 18 | 7,092,000 |
| **Total** | | **40,000,000** | | **994,000** | | **22,092,000** |

- Kept traces: 994,000 ÷ 40,000,000 ≈ **2.5%** of traces.
- Kept spans: 22.1 million × 1.2 KB ≈ **26.5 GB a day**, against 864 GB: about **3%**, a cut of roughly **33 times**.

```mermaid
pie title Kept traces per day by policy, illustrative
  "Slow over 800 ms, 100 percent" : 480000
  "Healthy, 1 percent" : 394000
  "Errors, 100 percent" : 120000
```

*Six in ten kept traces are ones you'd want in an investigation. With 100% sampling, they were 1.5% of a much bigger pile.*

> **Boundary check:** the policy is tied to the SLO. The 800 ms threshold isn't a nice round number; it's the checkout latency objective. Change the SLO and the kept volume changes with it, sometimes a lot.

> **Mini-challenge:** product asks to tighten the checkout latency SLO to 500 ms, and the share of slow-but-not-error traces rises from 1.2% to 4%. Using the formula, what happens to kept traces and span volume?
>
> <details><summary>Answer</summary>
>
> Kept traces = 40,000,000 × (0.003 + 0.04 + 0.957 × 0.01) ≈ 120,000 + 1,600,000 + 382,800 ≈ **2.1 million** (about 5.3%). Spans = (1,720,000 × 25 + 382,800 × 18) × 1.2 KB ≈ (43.0 M + 6.9 M) × 1.2 KB ≈ **60 GB a day**, about 2.3 times today's 26.5 GB. Worth knowing before the SLO meeting, not after the bill.
>
> </details>

**The incident surge.** The policy keeps all errors, so ingestion rises during incidents, exactly when you need it most. Size for it. Suppose a bad hour has 5% errors and 20% slow traces, at 1.67 million traces an hour:

- errors 83,500 + slow 334,000 + healthy 0.75 × 1,670,000 × 1% ≈ 12,500 = **430,000 traces** in that hour;
- against about 41,000 in a normal hour: roughly a **tenfold surge**.

The `tail_sampling` processor has a **composite** policy that caps total spans per second and shares the cap between sub-policies. PulsePay chose not to cap errors. Instead the sampler tier is sized for a tenfold hour, the exporter's sending queue is sized to absorb bursts, and Aparna has an ingestion anomaly alert on the workspace rather than a hard daily cap that could switch telemetry off mid-incident.

**Collector memory for tier 2.** At the daytime peak:

- 1,200 traces per second × 18 spans = 21,600 spans per second;
- × 10 s decision wait = 216,000 spans buffered;
- × about 2 KB per buffered span in memory (illustrative) ≈ **430 MB** across tier 2;
- with 4 replicas, about 110 MB each before surge headroom. PulsePay sets each replica's memory limit at 1 GiB and `num_traces` to 30,000 per replica, so a tenfold error hour fits.

> **Aha!** Tail sampling changes what a trace *count* means. In the kept data, errors are over-represented a hundredfold relative to healthy traffic. Never compute request rates or error ratios from kept traces. Compute them from metrics generated before sampling.

### Metrics before sampling

This is the step teams forget. Once traces are tail-sampled, a count of `AppRequests` rows no longer equals traffic: healthy requests are under-counted a hundredfold, and errors are not. Dashboards built on trace counts will show a 12% error rate during a perfectly healthy day.

PulsePay fixes it in two ways:

1. **SDK metrics.** The HTTP server and client instrumentations emit duration histograms with the semantic-convention names. They're never sampled. Every RED panel and SLO uses them.
2. **The spanmetrics connector in tier 1.** It derives call counts and duration histograms per service, span name and status from **every** span before sampling, with exemplars pointing at trace IDs. It's useful for services whose SDK metrics are thin, and it means the exemplar on a slow bucket usually points at a trace that tier 2 kept, because slow traces are always kept.

When you sample in the SDK instead, the Azure Monitor exporters record the sample rate so Application Insights can scale counts back up (the `ItemCount` column). Tail sampling in your own Collector doesn't do that for you, so check the current docs for how your exporter handles sampling weights before trusting counts in Application Insights.

**In plain English:** count things before you throw any away. Traffic, error rates and latency percentiles come from metrics recorded on every request; kept traces are for investigating, not counting.

**The everyday analogy:** a stadium counts fans with the turnstiles, not by counting faces in the photographer's best shots. The photos are chosen for being interesting; the turnstile counts everyone. Where the analogy breaks: turnstiles are free. Metrics cost money per series, so the dimensions you count by must stay bounded.

**Worked example: the 12% that wasn't.** On a normal day, kept data holds 120,000 error traces out of 994,000: about 12%. The real error rate is 0.3%. A dashboard built on `count()` of kept `AppRequests` would show a SEV1 every day. The same panel built on the `spanmetrics` counts shows 0.3%.

> **Boundary check:** `spanmetrics` is only exact if tier 1 sees every span. If any service head-samples, its unsampled spans never reach tier 1, and the counts are low for that service. SDK metrics, recorded before any sampling decision, are the safer source for SLOs.

**Edge cases and exceptions:**

- **Dimension creep.** Adding `pulsepay.merchant.id` to the `spanmetrics` dimensions recreates Chapter 1's cardinality explosion inside the Collector. The `transform/metric-label-guard` deletes it as a safety net.
- **Exemplars point at dropped traces.** An exemplar on a fast bucket usually points at a healthy trace the 1% policy dropped. Exemplars on slow buckets are reliable, because slow traces are always kept.

### Getting it into Azure: the distros, SDK 3.x and direct OTLP

Microsoft's guidance changed in 2026, and it's easy to be confused by the names.

| Option | What it is | Who it's for |
|---|---|---|
| **Microsoft OpenTelemetry Distro** | `Microsoft.OpenTelemetry` (.NET), `@microsoft/opentelemetry` (Node.js 22 or later), `microsoft-opentelemetry` (Python 3.10 or later). Exports to Azure Monitor, any OTLP endpoint, or Microsoft Agent 365. | Where Microsoft now steers **new** .NET, Node.js and Python apps. Its Learn page shows no preview banner, but GA status isn't confirmed, so check the current docs. |
| **Azure Monitor OpenTelemetry Distro** | `Azure.Monitor.OpenTelemetry.AspNetCore`, `azure-monitor-opentelemetry`, `@azure/monitor-opentelemetry`, and the Java agent (3.7.9). Exports to Azure Monitor. | **Existing users need no action.** All **Java** apps. |
| **Application Insights .NET SDK 3.x** | The classic SDK rebuilt on OpenTelemetry (announced February 2026), keeping `TelemetryClient`. | .NET apps with lots of classic `TelemetryClient` code. **Don't combine it with a distro.** |
| **Plain OTel SDK plus a Collector** | Upstream SDKs exporting OTLP to your Collector, which exports to Azure Monitor. | Teams that need central sampling and scrubbing, as PulsePay does. |

Two more facts shape the plan:

- **OpenCensus is retired**, and so are classic (non-workspace) Application Insights resources (since February 2024). `fraud-svc` must move, and `appi-pulsepay` is workspace-based, storing its data in `law-pulsepay-prod`.
- **Direct OTLP ingestion into Azure Monitor is GA** (since June 2026, per Azure Updates). A Collector or SDK can send OTLP to Azure Monitor without an Azure-specific exporter. Check the current docs for the endpoint, authentication and which tables and experiences it populates before you switch.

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

*Whichever SDK a service lands on, PulsePay's rule is the same: export OTLP to the Collector, so sampling and scrubbing happen in one place.*

PulsePay's migration order, one service at a time behind the normal deploy process:

1. **`payments-svc`**: the Jaeger client out; the OTel SDK in, with a composite W3C and Jaeger propagator for two weeks; the self-hosted Jaeger retired.
2. **`fraud-svc`**: OpenCensus out; the Microsoft distro's Python package in; the hand-rolled `aiohttp` wrapper instrumented.
3. **`checkout-api` and `merchant-api`**: from the classic SDK to OTel exporting OTLP, with `OTEL_SEMCONV_STABILITY_OPT_IN=http/dup` while dashboards move.
4. **Everything else**, then turn off the double instrumentation and the probe spans.

**In plain English:** there are now several Microsoft-supported ways to send OpenTelemetry data to Azure, and the right one depends on what each service runs today. Whatever the choice, PulsePay routes through its Collector.

> **Boundary check:** a distro is convenient, but it comes with defaults chosen for direct export, such as the .NET Azure Monitor Distro's rate-limited sampling at 5 traces a second. Behind your own Collector, review every default the distro sets, especially sampling.

**Edge cases and exceptions:**

- **A distro and SDK 3.x in one process.** Duplicate spans and conflicting configuration. Pick one per service.
- **Direct OTLP and the Collector exporter at once.** Exporting the same trace twice doubles the bill. When you pilot direct OTLP, move one pipeline at a time.

## Boundaries, trade-offs and anti-patterns

### When to use it

- **OpenTelemetry for every new service**, through a supported distro or the plain SDK, exporting OTLP.
- **A Collector** as soon as you have more than a handful of services, more than one backend, or any need to scrub, sample or route centrally.
- **Tail sampling** when errors and slow requests are rare and matter most, which is nearly always for user-facing APIs. Pair it with the load-balancing exporter once you run more than one sampler.
- **Head sampling** for very high-volume, low-value traffic (internal health checks, bulk batch jobs), or as a first cut before tail sampling when volume is extreme.
- **W3C Trace Context** as the only propagation format, with B3 or Jaeger propagators accepted only during migrations.
- **Baggage** for a few bounded, non-personal values that every hop needs, such as a synthetic-traffic flag.

### When NOT to use it

- **100% sampling at scale.** It fills caps with healthy traces and buries the errors, as week 3 proved.
- **Tail sampling with a single replica "for now".** It works until you add a second replica without the load-balancing exporter, and then traces silently split.
- **Baggage for personal data, secrets or authorisation decisions.** It goes to every hop and every third party, unencrypted.
- **Two SDKs in one process**, including a distro plus the Application Insights SDK 3.x.
- **The Collector as the only PII control.** Scrub at source first.
- **A gateway for a three-service system.** If you have one backend and no scrubbing or sampling needs, an SDK exporting directly is fine. Add the Collector when you need policy.
- **Hard daily caps as the cost control for production telemetry.** They switch observability off at the worst moment. Use sampling, DCR filtering ([Chapter 6](#sre-azure-monitor)) and anomaly alerts on ingestion.

### Hard boundaries and costs

- **Tail sampling needs every span of a trace on one instance.** That means a two-tier gateway and careful scaling of tier 2.
- **Sampler memory** ≈ spans per second × decision wait × bytes per buffered span. Too short a wait splits slow traces; too long a wait costs memory.
- **Late spans** after the decision are only kept if the decision cache still holds the trace.
- **Sampled counts are biased.** RED and SLOs must come from unsampled metrics or from spanmetrics computed before sampling.
- **memory_limiter refuses data** under pressure, and senders retry; sustained refusal means lost telemetry. Watch the Collector's own metrics (refused spans, send failures, queue size).
- **Context doesn't cross queues on its own.** Producers and consumers must carry it in message properties ([Chapter 3](#sre-async-tracing); the client-side view is in [Client-side telemetry with OpenTelemetry](#messaging-operations/h-2-client-side-telemetry-with-opentelemetry)).
- **Semantic conventions evolve.** HTTP is stable; messaging and GenAI aren't. Pin instrumentation versions and use the stability opt-in during migrations.
- **The Microsoft OpenTelemetry Distro's GA status isn't confirmed**, and direct OTLP ingestion's details (endpoints, tables, auth) are new. Check the current docs before relying on either for production.
- **OTel Profiles is Alpha** (Chapter 1). Don't build Collector pipelines for it in production yet.

> **How to choose:** instrument with OpenTelemetry through one supported distro per service, propagate W3C only, keep baggage to a short non-personal allow-list, and export OTLP to a node-local Collector. Centralise policy in a gateway: scrub, compute span metrics, then tail-sample (all errors, all SLO-breaching latency, a small share of the rest) behind a load-balancing tier. Alert and report from metrics, never from sampled trace counts.

## Templates, formulas and queries

### Template 1: the full Collector configuration

PulsePay runs three Collector roles. Each block below is a complete Collector configuration; on AKS, Ninad wraps each one in an OpenTelemetry Operator resource (section 4 of the implementation). Pin the contrib image to a tested version, and validate every change with `otelcol validate` and the `debug` exporter in staging before production.

**Role 1: the node agent** (DaemonSet on every AKS node). It receives OTLP from local pods, drops probe spans, adds Kubernetes and Azure metadata, and forwards everything to gateway tier 1.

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

**Role 2: gateway tier 1** (stateless Deployment, scaled on CPU). It computes span metrics from every span, routes spans by trace ID to the samplers, scrubs logs and sends them on, and exposes metrics for managed Prometheus to scrape. A second Service of type internal LoadBalancer exposes port 4318 to the Container Apps environment over the VNet.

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

**Role 3: gateway tier 2, the samplers** (4 replicas, scaled slowly by hand or with long stabilisation windows). It holds traces for 10 seconds, applies the policy, scrubs what it keeps and exports to Application Insights.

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

Two notes on this file. In Collector configuration, `$$` escapes a literal `$`, so `$$1` reaches the regex engine as the capture-group reference `$1`. And the three policies are OR'ed: a trace is kept if **any** policy says keep, which is exactly "all errors, all slow, 1% of the rest".

> **Watch out!** The agent's `filter/probes` and the SDK filters both match exact paths. A probe configured as `/healthz?full=1` slips past both and produces spans again. Match on `url.path` (which excludes the query string) in the Collector, and keep probe paths simple.

### Template 2: the sampling policy record

Every policy change is a reviewed pull request with this record at the top:

| Field | PulsePay value |
|---|---|
| Scope | All traces through `otel-sampler` |
| Keep rules | Status ERROR: 100%. Duration over 800 ms (checkout p99 SLO): 100%. Everything else: 1% |
| Decision wait | 10 s (checkout timeout is 10 s) |
| Expected kept share | About 2.5% of traces, 3% of spans (normal day) |
| Expected ingestion | About 26 GB of spans a day (illustrative), tenfold in a bad hour |
| Where counts come from | SDK metrics and spanmetrics in tier 1, never kept traces |
| Surge guard | Sampler tier sized for a tenfold error hour; ingestion anomaly alert; no hard daily cap |
| Owner | Ninad Sapre (pipeline), Sayali Jog (policy) |
| Review date | Quarterly, and after any SLO change |

### Template 3: the propagation contract test

Every service's CI runs a contract test against a local Collector with the `debug` exporter (or an in-memory exporter):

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

A request whose `ParentId` matches no dependency span is the root of a new trace. For internal services such as `payments-svc` and `fraud-svc`, that should never happen except for genuine external callers, so a rise means a hop stopped propagating.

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

If the error share of kept traces drifts towards the real error rate, something upstream is head-sampling. If it's near 100%, the probabilistic policy isn't running.

## Azure and code implementation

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

The baggage allow-list sits wherever code writes baggage, so nothing else can be set:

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

If you choose a distro instead of the plain SDK, the shape is:

```csharp
// Azure Monitor OpenTelemetry Distro (existing apps): package Azure.Monitor.OpenTelemetry.AspNetCore
builder.Services.AddOpenTelemetry().UseAzureMonitor();   // reads APPLICATIONINSIGHTS_CONNECTION_STRING

// Microsoft OpenTelemetry Distro (new apps): dotnet add package Microsoft.OpenTelemetry
// Shape only: check the current docs for the registration method and how to add an OTLP exporter
// alongside Azure Monitor, so you can keep routing through your Collector.
```

Don't add either of these to a service that uses the Application Insights .NET SDK 3.x.

**Edge cases and exceptions:**

- **The Jaeger propagator outlives the migration.** Left in place, it keeps accepting `uber-trace-id` from anything, and keeps injecting it. The production checklist's "dated ticket" exists because migration code tends to become permanent.
- **Source names must match.** `AddSource("PulsePay.Payments")` must match the `ActivitySource` name exactly. A typo means no custom spans and no error.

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

New code should use `AioHttpClientInstrumentor().instrument()` instead of a wrapper; this fix kept the wrapper because six call sites depended on its retry behaviour.

> **Boundary check:** the internal-host check is a suffix match on the URL's host, which is why `INTERNAL_SUFFIX` starts with a dot. A host check on the raw URL string would be fooled by a URL that merely contains `pulsepay.internal` somewhere in its path or query.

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

`resourceFromAttributes` is the resources API in recent JavaScript SDK versions (older ones used `new Resource()`), and newer `NodeSDK` versions also accept a `metricReaders` array; match your installed version. The Container App's settings point it at the gateway:

```bash
az containerapp update --name merchant-api --resource-group rg-pulsepay-prod \
  --set-env-vars OTEL_SERVICE_NAME=merchant-api \
                 OTEL_EXPORTER_OTLP_PROTOCOL=http/protobuf \
                 OTEL_EXPORTER_OTLP_ENDPOINT=http://otel-gateway.observability.pulsepay.internal:4318
```

If you'd rather use the Container Apps environment's managed OpenTelemetry agent for a service that doesn't need PulsePay's sampling, the CLI has commands under `az containerapp env telemetry` to set Application Insights or OTLP destinations; shape only, so check the current docs for the commands and the agent's status.

**Edge cases and exceptions:**

- **Probe URLs with query strings.** `ignoreIncomingRequestHook` compares `req.url`, which includes any query string, so `/healthz?ready=1` would be traced. Compare the path only if your probes add parameters.
- **Container Apps scale to zero.** A replica can stop before its last export. Call `sdk.shutdown()` on `SIGTERM` so the final batch is flushed.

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

The Operator creates the headless Service (`otel-sampler-collector-headless`) that tier 1's `k8s` resolver watches; the `k8sattributes` processor and the resolver both need RBAC to read pods and endpoints. Applications reach their node's agent through the node IP, injected with the downward API (`status.hostIP`) as `OTEL_EXPORTER_OTLP_ENDPOINT`.

### 5. Strip baggage at the egress gateway

Calls to the acquirer and partners leave through Azure API Management acting as an egress gateway. An outbound policy removes context headers before they leave PulsePay:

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

The headers are removed in the `inbound` section because that's what API Management forwards to the backend. Whether to keep `traceparent` for partners is a policy choice; PulsePay keeps it, because the acquirer's support team can then quote it back during incidents, and a random trace ID reveals nothing.

### Production checklist

- [ ] Every service uses one OpenTelemetry SDK family (a supported distro or the plain SDK), never two in one process.
- [ ] `OTEL_SERVICE_NAME`, `service.version` and `deployment.environment.name` are set by the deployment template, and the pipeline fails without them.
- [ ] W3C Trace Context and Baggage are the only propagators, with migration propagators removed by a dated ticket.
- [ ] Baggage keys are on an allow-list, carry no personal data, and are stripped at egress.
- [ ] Probe endpoints are excluded from tracing in the SDK and dropped again in the agent.
- [ ] Every service exports OTLP to a Collector; only the Collector holds backend credentials.
- [ ] `memory_limiter` is first in every pipeline; the Collector's own metrics (refused spans, queue size, send failures) are scraped and alerted on.
- [ ] Span metrics are computed in tier 1, before sampling; dashboards and SLOs use metrics, never kept-trace counts.
- [ ] Tail sampling keeps all errors and all traces over the SLO threshold, behind a load-balancing tier; tier 2 scales slowly.
- [ ] PII scrubbing runs in the Collector as a second line of defence, tested with the propagation contract test.
- [ ] No hard daily cap on the production workspace; ingestion anomaly alerts instead (Chapter 6).
- [ ] The Microsoft OpenTelemetry Distro's status and direct OTLP ingestion's setup are checked against the current docs before each rollout step.

## War stories

> **War story:** *The cap that switched off the lights.* PulsePay's own week 3. Sampling was turned off in good faith after the blackout, ingestion rose 4.6-fold, and the workspace's daily cap stopped ingestion at 22:41. At 03:06, the one night it mattered, there were no traces at all. **Lesson:** a daily cap is a cost control that fails by blinding you. Control volume with sampling and filtering, and alert on ingestion anomalies (the FinOps side is in [Budgets, forecasts and anomaly alerts](#ea-finops/h-budgets-forecasts-and-anomaly-alerts)).

> **War story:** *The second sampler.* A team ran tail sampling on one Collector for a year. When traffic grew they set the Deployment to three replicas behind a normal Service. Error traces started arriving with half their spans missing, and some errors vanished entirely, because each replica saw part of each trace and decided independently. Nobody noticed for a month, because the dashboards came from metrics and looked fine. **Lesson:** tail sampling needs trace-ID-aware routing the moment you have more than one sampler. Add the load-balancing tier before you scale.

> **War story:** *The email in the header.* A product team put a customer's email address in baggage so a downstream personalisation service could read it. The HTTP client instrumentation added it to every outgoing call, including one to an analytics vendor, and a span processor copied all baggage into span attributes. The email was in a third party's request logs and in eleven months of traces before a privacy review found it. **Lesson:** baggage goes everywhere. Allow-list keys, strip at egress, and never copy baggage into spans wholesale.

## Interview corner

**Q1. What's the difference between the OpenTelemetry API and the SDK, and why does it matter?**

The API is a set of interfaces with a no-op default: start a span, record a measurement, read or write context. The SDK is the implementation: samplers, processors, views, exporters, resources. Libraries depend only on the API, so their instrumentation is free unless the application installs an SDK, and it never fights the application's choice of backend. The application owner installs and configures one SDK at start-up. In .NET the API is largely the runtime's own `ActivitySource` and `Meter`, which is why OTel .NET looks like plain .NET diagnostics.

**Q2. Walk me through a `traceparent` header and what happens at each hop.**

It's version, trace ID, parent ID and flags: `00-<32 hex trace ID>-<16 hex parent span ID>-<2 hex flags>`. The trace ID stays the same for the whole request. At each hop, the caller creates a CLIENT span and injects its span ID as the parent ID; the callee extracts it, creates a SERVER span whose parent is that CLIENT span, and repeats on its own outbound calls. Bit 0 of the flags is "sampled", which a parent-based sampler follows. `tracestate` carries tracing-system entries, up to 32, most recent first. Baggage is a separate header for application key-values, and the thing I'd police hardest because it goes to every hop, including third parties.

**Q3. Head or tail sampling? Design PulsePay's policy.**

Head sampling decides at the root with a probability, so it's cheap but blind; at 1% I'd also lose 99% of errors. For a payments API, I'd tail-sample in the Collector: keep 100% of traces with an error, 100% over the 800 ms p99 SLO, and 1% of the rest. With 40 million traces a day at 0.3% errors and 1.2% slow, that keeps about 994,000 traces, 2.5% of traces and about 3% of spans. It needs a two-tier gateway with the load-balancing exporter routing by trace ID, a decision wait longer than the request timeout, memory sized for spans per second times the wait, capacity for a tenfold error surge, and RED metrics computed before sampling, because kept data over-represents errors a hundredfold.

**Q4. Where would you run the Collector on AKS and on Azure Container Apps?**

On AKS, a DaemonSet agent per node for cheap local collection, Kubernetes metadata and probe filtering, plus a gateway Deployment for policy: span metrics and load balancing in tier 1, tail sampling and scrubbing in tier 2, with backend credentials only there. On Container Apps there are no DaemonSets, so I'd either use the environment's managed OpenTelemetry agent when I don't need custom processing, add a sidecar Collector, or, as PulsePay does, export OTLP over HTTP across the VNet to the same gateway, so every service gets the same sampling and scrubbing.

**Q5. The Microsoft OpenTelemetry Distro or the Azure Monitor Distro?**

Microsoft now steers new .NET, Node.js and Python apps to the Microsoft OpenTelemetry Distro, which can export to Azure Monitor or any OTLP endpoint; I'd confirm its GA status in the current docs before betting a regulated workload on it. Existing Azure Monitor Distro users don't need to change, and Java stays on the Azure Monitor Distro's agent. Classic .NET apps with lots of `TelemetryClient` code can move to the Application Insights .NET SDK 3.x, which is OpenTelemetry-based, but never alongside a distro. Whatever the SDK, I'd export OTLP to a Collector so sampling and scrubbing are central, and evaluate direct OTLP ingestion into Azure Monitor, which is now GA.

## Check your understanding

1. **Recall:** what's the difference between the OpenTelemetry API and the SDK?

<details><summary>Answer</summary>

The API is interfaces with a no-op default, used by libraries. The SDK implements them (sampling, processing, exporting) and is installed and configured once by the application.

</details>

2. **What happens if** an upstream service head-samples at 1% and passes flag `00` to a service using `ParentBased(AlwaysOn)`?

<details><summary>Answer</summary>

The downstream service doesn't record those traces, so 99% never reach the Collector, and the tail sampler can't keep their errors.

</details>

3. **Which would you choose** for a payments API where errors are rare and matter most: head or tail sampling?

<details><summary>Answer</summary>

Tail sampling in the Collector, keeping all errors and all SLO-breaching latency plus a small share of the rest, behind a load-balancing tier.

</details>

4. **What happens if** you run three tail-sampling replicas behind a normal Kubernetes Service?

<details><summary>Answer</summary>

Spans of one trace land on different replicas, each decides on a fragment, and errors can vanish or arrive half-complete. Route by trace ID with the load-balancing exporter.

</details>

5. **Recall:** why must RED metrics and SLOs come from metrics generated before sampling?

<details><summary>Answer</summary>

Kept traces over-represent errors (about 100 times at PulsePay), so counts from them show a 12% error rate on a 0.3% day.

</details>

6. **Which would you choose** as the cost control for production telemetry: a hard daily cap, or sampling plus an ingestion anomaly alert?

<details><summary>Answer</summary>

Sampling plus an anomaly alert. A daily cap fails by switching observability off, which is exactly what happened at 22:41 in week 3.

</details>

## Key takeaways

1. **One SDK family, one propagation format, one pipeline.** Three SDKs and two header formats gave PulsePay four trace IDs per checkout.
2. **The API is for code, the SDK is for the application owner, and policy belongs in the Collector.**
3. **`service.name` and the resource are not optional.** They're how every record says who it is.
4. **`traceparent` carries the trace; baggage carries risk.** Allow-list baggage, keep it non-personal and strip it at egress.
5. **Use semantic conventions**, and your own namespace for everything else.
6. **memory_limiter first, sampling before scrubbing, batch last**; span metrics before sampling.
7. **Tail-sample: all errors, all SLO-breaching latency, 1% of the rest**, behind a load-balancing tier. About 2.5% of traces, nothing important lost.
8. **Never count requests from sampled traces**, and never protect a production workspace with a hard daily cap.
9. **New .NET, Node.js and Python apps: the Microsoft OpenTelemetry Distro** (check its status); existing Azure Monitor Distro users and Java: stay put.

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
