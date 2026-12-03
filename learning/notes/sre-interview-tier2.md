---
title: Interview bank · Tier 2, sampling, burn rates, cardinality, cost and incident command
track: Observability and SRE
date: 2026-12-02
summary: Twenty-two applied observability and SRE questions, from head vs tail sampling, tail sampling at scale, Service Bus context propagation and span links to the cardinality trap, exemplars, burn-rate maths, multi-window alerts, low-traffic and composite SLOs, error budget policies, Log Analytics table plans, DCR transformations, cost investigations, managed Prometheus, Grafana vs Workbooks, KQL joins, make-series and anomaly detection, incident command roles, status comms, toil and runbooks, each with a PulsePay answer and 3 a.m. follow-ups.
---

## In short

This is part 2 of the Observability and SRE interview bank: **Q17–Q38**. Tier 1 asked "do you know what the signals, SLOs and basic queries are?" Tier 2 asks the harder question: **can you run observability and on-call for a real platform, at a cost the business accepts, without burning out the people?** These are the questions where senior engineers show they've operated a system at 3 a.m., or reveal they've only built dashboards.

The questions cover:

- **sampling and trace continuity:** head vs tail sampling, tail sampling at scale, context propagation across Service Bus, and span links;
- **metrics at scale:** the cardinality trap and exemplars;
- **SLO engineering:** burn-rate maths, multi-window alerts, low-traffic SLOs, error budget policies and composite SLOs;
- **Azure Monitor cost and platform:** Log Analytics table plans, DCR transformations, a cost investigation, managed Prometheus, and Grafana vs Workbooks;
- **KQL beyond the basics:** joins, `make-series` and anomaly detection;
- **incident command and operations:** ICS roles, status comms, toil and runbooks.

> **Aha!** In Tier 2, every good answer names **a trade-off** and **a failure mode**. The trade-off is what you give up: sampled traces, a coarser metric, a slower query, a delayed alert. The failure mode is what bites at 3 a.m. when you get it wrong: the trace you needed was dropped, the alert stopped when the table moved, the war room had no commander. "We use tail sampling" scores little. "We tail-sample in a second Collector tier keyed by trace ID, keep every error and every trace over 800 ms, and cap the error policy's rate so a retry storm can't OOM the gateway" scores well.

## How to use this tier

### How answers are scored

| What they score | What it sounds like when you get it right |
|---|---|
| **Trade-off thinking** | You say what each choice costs: data, money, latency, people's sleep. |
| **Maths under pressure** | You do burn-rate, budget and cardinality sums out loud and get the units right. |
| **Failure realism** | You describe what breaks at 3 a.m., in the order it breaks. |
| **Platform depth** | You know the Collector, Azure Monitor, Log Analytics plans, DCRs, managed Prometheus and Grafana, and hedge what changes often. |
| **People and process** | You treat incident command, comms and toil as engineering problems, not soft skills. |

### The answer framework

Same five beats as [Tier 1](#sre-interview-tier1), with a cost and a failure on every step:

```mermaid
flowchart TB
  U["1 · Impact<br/>Which users, which SLO, how much budget?"]
  M["2 · Mechanism<br/>The exact pipeline, query or process"]
  T["3 · Trade-off<br/>What you give up and why it is worth it"]
  F["4 · 3 a.m. failure<br/>How this breaks, and how you would notice"]
  E["5 · Evidence<br/>The KQL, config or policy you would show"]
  U --> M --> T --> F --> E
```

### The three parts of the bank

| Part | Questions | Level |
|---|---|---|
| [Tier 1](#sre-interview-tier1) | Q1–Q16 | Signals, OpenTelemetry basics, SLOs, KQL basics and alerting basics |
| **Tier 2 (this page)** | Q17–Q38 | Sampling, burn rates, cardinality, cost and incident command |
| [Tier 3](#sre-interview-tier3) | Q39–Q56 | Multi-region observability, chaos and live outage forensics |

```mermaid
quadrantChart
  title Where PulsePay's Tier 2 problems sat by month 4
  x-axis Rarely hurts --> Hurts every week
  y-axis Low impact --> High impact
  quadrant-1 Fix first
  quadrant-2 Design out
  quadrant-3 Note it
  quadrant-4 Hygiene
  Alert noise: [0.92, 0.85]
  Log bill tripled: [0.75, 0.70]
  Trace breaks at queue: [0.55, 0.82]
  MerchantId label: [0.40, 0.75]
  No error budget policy: [0.70, 0.90]
  Silent stopped alert: [0.20, 0.88]
  War room chaos: [0.30, 0.92]
  Manual DLQ replays: [0.85, 0.45]
```

Keep the [SRE and KQL cheat sheet](#sre-cheatsheet) open. For the story behind every answer, start with [the PulsePay story](#sre-story).

**Where PulsePay is by now.** The checkout SLO is **99.9% per 30 days with p99 under 800 ms**, and the payouts SLO is **99.5% completed within 15 minutes**. Telemetry flows through Ninad Sapre's OpenTelemetry Collector into `appi-pulsepay` and `law-pulsepay-prod`, with Prometheus metrics in `amw-pulsepay` and dashboards in `amg-pulsepay`. Still broken: a trace bill that jumped (week 3), a payout lost at the `payouts` queue (month 1), Vidya Panse vs Chandrakant Mahale (month 2), Anjali Wagh's 400 alerts a night (month 3), Aparna Deo's tripled bill (month 4), and 50 minutes of status page silence in a SEV1 (month 6).

> **Try this yourself:** for each question, answer the 3 a.m. follow-ups first, before reading the full answer. If you can handle the follow-ups, you own the topic.

---

## Sampling and trace continuity

### Q17. Head sampling vs tail sampling: how do they differ, and which would you use at PulsePay?

**Short answer:** **Head sampling** decides at the **start** of a trace, usually by hashing the trace ID against a ratio (`ParentBased(TraceIdRatioBased(0.1))` keeps 10%). It's cheap, stateless and consistent across services, but it's **blind**: it keeps 10% of errors and 10% of slow requests, the traces you most need. **Tail sampling** decides **after** the trace has finished, in the Collector, so it can keep every error and every slow trace and a small share of the rest. It's smarter but stateful, memory-hungry and harder to scale. PulsePay uses both: light head sampling where volume is extreme, tail sampling in a Collector gateway, and RED metrics computed **before** any sampling so counts stay exact.

**Full answer:**

The analogy: head sampling is a newspaper deciding which stories to cover before anything has happened, by rolling a die. Tail sampling is deciding which stories to print at the end of the day, when you know which ones mattered.

Week 3 at PulsePay was the worst of both worlds. Three tracing SDKs (the classic Application Insights 2.x SDK, a Jaeger client in `payments-svc` and OpenCensus in `fraud-svc`), **100% sampling** everywhere, and no consistent context propagation. Ingestion rose to 4.6 times the baseline until the workspace's daily cap stopped it at 22:41 on Tuesday, yet traces were still **missing**: each SDK started its own traces, so one checkout became three fragments, and nobody could follow a request end to end. Sampling everything didn't make the system observable; it just made it expensive.

```mermaid
flowchart LR
  subgraph head["Head sampling: decide at the root"]
    H1["checkout-api starts trace<br/>hash of trace ID under 0.1?"]
    H2["Sampled flag 01 or 00<br/>sent in traceparent"]
    H3["Every service obeys<br/>the parent's decision"]
    H1 --> H2 --> H3
  end
  subgraph tail["Tail sampling: decide at the end"]
    T1["All spans sent<br/>to the Collector"]
    T2["Buffer the whole trace<br/>for about 10 seconds"]
    T3["Keep if error, if slow,<br/>or 1% of the rest"]
    T1 --> T2 --> T3
  end
```

The standard head-sampling configuration, through environment variables any OpenTelemetry SDK reads:

```bash
OTEL_TRACES_SAMPLER=parentbased_traceidratio
OTEL_TRACES_SAMPLER_ARG=0.25
```

The Azure Monitor and Microsoft distros also offer their own sampling settings (a fixed ratio, and in newer versions a rate limit in traces per second); check the current docs for the option names in your language.

**Keep metrics unsampled.** The key design move: compute RED metrics from spans **before** sampling, either in-process (the HTTP instrumentation records `http.server.request.duration` for every request) or with the Collector's `spanmetrics` connector placed ahead of the sampler. Then the SLO is exact, and sampling only affects which individual traces you can open.

> 🔗 **Deep dive:** the Services track introduces [why you can't keep everything](#services-observability/h-sampling-you-can-t-keep-everything). [Chapter 2](#sre-otel) builds PulsePay's sampling pipeline.

**What great candidates add:**
- `ParentBased` is what makes head sampling consistent: every downstream service honours the root's decision, so you never get half a trace. Without it, each service rolls its own die and you get fragments, which is what three SDKs did in week 3.
- Sampled data changes counting. In Application Insights, kept records carry an `ItemCount` weight; queries must use `sum(ItemCount)`, not `count()`. Pipelines that sample before Azure Monitor need checking: does the weight survive?

**Red flags:**
- "We sample 100% so we never miss anything." (You still miss things, and you pay for all of it.)
- Head sampling at 1% with no error-keeping strategy, then wondering why no failed checkout has a trace.
- Computing error rates from sampled traces without re-weighting.

**Interviewer follow-up:** *It's 3 a.m. A merchant escalates one specific failed payment, with a timestamp. You search for its trace and it isn't there. Why, and how do you stop that happening again?*

**Answer:** With head sampling at 25%, there's a 75% chance the trace was never recorded; with tail sampling, the error policy should have kept it, so its absence points to a broken trace (context lost at a hop) or a dropped batch. Tonight: fall back to the logs, which are kept unsampled at Warning and above and carry the trace ID, and to `AppRequests` if that row survived. Going forward: tail-sample with an "always keep errors" policy; make sure every log line carries the trace ID; and record a business key such as `payment.id` as a span attribute so you can find the trace by what the merchant gives you.

**Interviewer follow-up:** *A partner calls PulsePay's API with `traceparent` flags set to `01` on every request. Does that force you to keep 100% of their traces?*

**Answer:** Only if you let it. `ParentBased` by default honours a **remote** parent's sampled flag. At the public edge (`merchant-api`, behind API Management), configure the remote-parent sampler to apply your own ratio, or start a new root trace and record the partner's context as a span link. Inside PulsePay, honour the flag; from the internet, treat it as a suggestion.

---

### Q18. How do you run tail sampling at scale on AKS, and what goes wrong?

**Short answer:** Run **two Collector tiers**. The first tier (agents or a stateless gateway) receives spans and forwards them with the **load-balancing exporter**, routing by **trace ID**, so every span of a trace lands on the same instance. The second tier runs the **`tail_sampling` processor**, buffers each trace for a `decision_wait` (say 10 seconds), applies policies (keep errors, keep slow traces, keep a probabilistic share) and exports the survivors. What goes wrong: memory exhaustion during spikes, traces split when the second tier scales, late spans arriving after the decision, and an "always keep errors" policy that keeps **everything** during a retry storm.

**Full answer:**

The analogy: a sorting office. The first room only reads the postcode (trace ID) and puts each letter in the right sack. The second room opens each sack once the day's post for that address has arrived, and decides what to keep. If the first room ever sends letters for one address to two different rooms, nobody sees the full picture.

```mermaid
flowchart LR
  subgraph pods["Service pods"]
    A["checkout-api"]
    B["payments-svc"]
    C["payout-worker"]
  end
  subgraph t1["Tier 1: otel-gateway, after the otel-agent DaemonSet"]
    L["Load-balancing exporter<br/>routing key: trace ID"]
  end
  subgraph t2["Tier 2: otel-sampler StatefulSet, 4 replicas"]
    G1["otel-sampler 0<br/>tail_sampling"]
    G2["otel-sampler 1<br/>tail_sampling"]
    G3["otel-sampler 2 and 3<br/>tail_sampling"]
  end
  A --> L
  B --> L
  C --> L
  L --> G1
  L --> G2
  L --> G3
  G1 --> AI["Application Insights<br/>appi-pulsepay"]
  G2 --> AI
  G3 --> AI
```

The tier-2 processor, shape only (check the current Collector contrib docs for exact field names in your version):

```yaml
processors:
  tail_sampling:
    decision_wait: 10s
    num_traces: 30000              # per replica
    expected_new_traces_per_sec: 400
    policies:
      - name: keep-errors
        type: status_code
        status_code: { status_codes: [ERROR] }
      - name: keep-slow-checkouts
        type: latency
        latency: { threshold_ms: 800 }
      - name: baseline-share
        type: probabilistic
        probabilistic: { sampling_percentage: 1 }
```

**Sizing, with illustrative numbers.** At the daytime peak, PulsePay generates about 1,200 traces a second, or about 21,600 spans a second at 18 spans a trace. With `decision_wait` of 10 seconds, about 216,000 spans are buffered at once. At roughly 2 KB per buffered span in memory, that's about 430 MB across the tier, or about 110 MB on each of the four `otel-sampler` replicas. Ninad gives each replica a 1 GiB memory limit so a tenfold error hour fits, with `memory_limiter` set so a Collector sheds load rather than being OOM-killed. The policy keeps about 2.5% of traces: 26.5 GB of spans a day instead of 864 GB.

**What goes wrong, in the order it usually bites:**

| Failure | What you see | Mitigation |
|---|---|---|
| Retry storm: every trace is an error | The error policy keeps 100%, memory and export volume explode | Put a rate limit on the error policy (a composite or rate-limiting policy), and alert on the Collector's dropped-span metrics |
| Tier 2 scales out or a pod restarts | The hash ring changes, so in-flight traces split across two instances, and each decides on half a trace | Scale tier 2 deliberately (not on CPU every minute), accept a short blip, and use a stable resolver (a headless Service for the StatefulSet) |
| Late spans | `payout-worker` spans arrive 2 minutes after the API spans, after the decision | Keep queue hops as separate traces joined by span links, so each trace finishes quickly; newer versions can cache recent decisions (check the docs) |
| One giant trace | A batch job creates a trace with 500,000 spans | Split it with links; cap spans per trace at the source |

**What great candidates add:**
- The Collector's own telemetry is part of the SLO for observability: refused spans, dropped spans, queue size and export failures should all have alerts that go to the platform team, not the service on-call.
- Set `decision_wait` from real data: measure how long your traces take to complete first. Too short splits slow traces; too long wastes memory.

**Red flags:**
- Tail sampling in a single Deployment with a plain round-robin Service in front.
- Autoscaling the sampling tier aggressively on CPU.
- No limit on the "keep errors" policy.

**Interviewer follow-up:** *At 3 a.m., during an incident, one tier-2 Collector restarts. What have you lost, and does it matter?*

**Answer:** You've lost the traces it was buffering: about a quarter of the last `decision_wait` (around 10 seconds) of traces, since it's one of four replicas, plus the traces that were split by the ring change for a minute or so. For debugging, that's fine: you'll have thousands of other error traces from the same incident. For SLOs, it doesn't matter at all **if** RED metrics are computed before sampling. It only matters if someone is relying on traces for counts, which is a design mistake to fix after the incident.

**Interviewer follow-up:** *Why not just send 100% of spans to Application Insights and let it sample?*

**Answer:** You can, and for a smaller system it's simpler. The costs are network egress and ingestion of everything, and you lose control over *which* traces are kept: ingestion-side sampling generally can't see whole traces to keep all errors and slow requests. At PulsePay's volume, the trace bill in week 3 was the argument for a Collector tier that throws away the boring 97% of span volume before it leaves the cluster.

---

### Q19. A payout disappears between the API, Service Bus, a worker and SQL. How do you make the trace survive the queue?

**Short answer:** The trace context has to travel **inside the message**. The producer injects `traceparent` (and `tracestate`) into the message's **application properties** and records a **producer** span. The consumer extracts that context and starts a **consumer** span that either has the producer as its parent, or (for batches and long delays) **links** to it. The Azure SDK for Service Bus does much of this for you through its built-in tracing (it stamps a `Diagnostic-Id` property in W3C format; check the current docs for the property names and the OpenTelemetry switch your SDK version needs). Traces break when something between the two copies the body but drops the properties: a custom wrapper, a forwarding function, or a dead-letter replay tool.

**Full answer:**

The analogy: a parcel's tracking number has to be printed **on the parcel**, not kept on the sender's desk. If someone repacks the parcel into a new box and forgets to copy the label, the tracking history ends at the repacking depot.

Month 1 at PulsePay: a florist chain's £18,420 payout was accepted by `merchant-api`, but it never reached the bank. Every service had tracing, and no trace crossed more than one hop. There were four breaks. The browser's CORS policy blocked `traceparent`, so traces started at the API. The outbox row in `payments-svc` stored no trace context, so the relay sent the payout under a fresh trace it starts every two seconds. `payout-worker`, a Python service, called `receive_messages(max_message_count=50)` in its own loop, wrapped the whole batch in one span and never read `Diagnostic-Id`. And the worker's warning log line carried no payout ID and no trace ID. Walking every service-to-service edge afterwards found 41 broken trace edges across PulsePay's 40 services.

```mermaid
sequenceDiagram
  participant API as merchant-api
  participant SB as Service Bus payouts queue
  participant W as payout-worker
  participant DB as Azure SQL
  API->>API: Server span POST /payouts, trace T1
  API->>SB: Send, with traceparent T1 in application properties
  Note over SB: Message waits, maybe seconds, maybe hours
  SB->>W: Receive message with properties
  W->>W: Extract T1, start consumer span with parent or link
  W->>DB: Insert payout row, client span in T1
  W->>W: Call bank connector, client span in T1
```

Doing it by hand, for code paths the SDK doesn't cover (shape only):

```csharp
// Producer: inject the current context into the message properties
var message = new ServiceBusMessage(body);
Propagators.DefaultTextMapPropagator.Inject(
    new PropagationContext(Activity.Current?.Context ?? default, Baggage.Current),
    message.ApplicationProperties,
    (props, key, value) => props[key] = value);
await sender.SendMessageAsync(message);

// Consumer: extract and start a consumer span
var parent = Propagators.DefaultTextMapPropagator.Extract(default,
    received.ApplicationProperties,
    (props, key) => props.TryGetValue(key, out var v) ? new[] { v?.ToString() ?? "" } : Array.Empty<string>());
using var activity = PayoutSource.StartActivity(
    "payouts process", ActivityKind.Consumer, parent.ActivityContext);
activity?.SetTag("pulsepay.business_key", $"payout:{payoutId}");
```

> 🔗 **Deep dive:** [Chapter 3 · Tracing across async boundaries](#sre-async-tracing) is the full chapter on this crisis. The Messaging track covers [poison messages and dead-letter queues](#messaging-failures), and the Services track lists [what breaks propagation](#services-observability/h-what-breaks-propagation-the-usual-suspects).

**What great candidates add:**
- Check that the consumer's **library** is instrumented, not just the producer's. The Azure SDKs emit spans through their own `ActivitySource` names, which you must add to the OpenTelemetry tracer provider (`AddSource("Azure.*")` in .NET), and in some versions behind a feature switch.
- Every forwarding hop is a risk: Logic Apps, Azure Functions with custom bindings, a dead-letter "resubmit" script. Test propagation in CI with a contract test that sends a message through the real path and asserts the trace ID arrives.

**Red flags:**
- "Service Bus doesn't support tracing."
- Putting the trace ID in the message body as a business field instead of using standard properties.
- Making one parent-child trace that spans a 3-day scheduled payout.

**Interviewer follow-up:** *It's 3 a.m. You replay 5,000 dead-lettered payouts after fixing a bug. Should the replayed messages rejoin their original traces?*

**Answer:** No, not as children. The original traces finished hours ago; adding spans to them makes them confusing and, with tail sampling, they'll be judged as new, partial traces anyway. Start a **new** trace for the replay job, give each replayed message's processing a **link** to its original context (from the dead-lettered message's properties), and add an attribute such as `pulsepay.replay=true`. Make sure the replay tool **copies the application properties**, or the links will be empty too. And replay at a controlled rate: 5,000 payouts at once can trip the bank connector's limits.

**Interviewer follow-up:** *The trace shows the message was sent, and the worker's span starts 14 minutes later. Is the worker slow?*

**Answer:** Not necessarily. The gap is **queue time**: the message sat in `payouts` waiting for a worker. Look at the queue's active message count and the oldest message age for that period, and at the worker's replica count and processing rate. A 14-minute wait with a healthy worker points to too few consumers (a KEDA scaler capped too low, see [Kubernetes autoscaling](#k8s-autoscaling)) or a lock on a session. Record the enqueued time as a span attribute (`messaging` attributes include it), so the wait shows up on the span itself rather than as a mysterious gap.

---

### Q20. What is a span link, and when do you use one instead of a parent?

**Short answer:** A **span link** connects a span to another span context **without** making it the parent. A span has at most one parent, but it can have many links. Use links when one operation is caused by **many** others (a consumer processing a batch of 50 messages from 50 different traces), when the cause is far away in time (a scheduled payout processed tomorrow), or when you deliberately start a new trace but want to remember where the request came from (a public API call carrying an untrusted `traceparent`, or a dead-letter replay). Parents build a tree; links connect trees.

**Full answer:**

The analogy: a parent is your birth certificate: one mother, one record. Links are your references on a job application: several people who explain how you got here, without being your parents.

```mermaid
flowchart TB
  subgraph p1["Trace A: payout request 1"]
    A1["merchant-api<br/>POST /payouts"] --> A2["Send to payouts"]
  end
  subgraph p2["Trace B: payout request 2"]
    B1["merchant-api<br/>POST /payouts"] --> B2["Send to payouts"]
  end
  subgraph p3["Trace C: payout request 3"]
    C1["merchant-api<br/>POST /payouts"] --> C2["Send to payouts"]
  end
  subgraph w["Trace W: payout-worker batch"]
    W1["Process batch of 3<br/>links to A, B and C"] --> W2["Bulk insert<br/>Azure SQL"]
  end
  A2 -.->|"link"| W1
  B2 -.->|"link"| W1
  C2 -.->|"link"| W1
```

When PulsePay uses each:

| Situation | Parent or link | Why |
|---|---|---|
| HTTP call from `checkout-api` to `payments-svc` | Parent | One cause, same request, milliseconds apart |
| `payout-worker` processes one message within seconds | Parent | One cause; a single end-to-end trace is easier to read |
| `payout-worker` processes a batch of 50 | Links | 50 causes; any one of them as parent would be arbitrary and misleading |
| Public API call with an incoming `traceparent` from a merchant | New root plus a link | Don't let outsiders control your traces, but keep the reference |
| Dead-letter replay | New root plus a link per message | The original traces are long finished |

**How backends show links varies**, so check how Application Insights displays them in your version and practise navigating from a worker batch to its causes **before** you need to at 3 a.m.

**What great candidates add:**
- SDKs cap the number of links per span (128 by default in OpenTelemetry, set by `OTEL_SPAN_LINK_COUNT_LIMIT`). A batch of 500 messages will silently lose links past the cap; size batches or raise the limit deliberately.
- Links make **tail sampling** easier: each trace stays short and finishes quickly, so the sampler isn't waiting minutes for late spans.

**Red flags:**
- Picking the first message in a batch as the parent "because there has to be one".
- One trace that runs from an API call through a 3-day scheduled job.
- Not knowing that a span can have only one parent.

**Interviewer follow-up:** *It's 3 a.m. A batch span in `payout-worker` failed. The trace view shows the batch but no way to see which merchants' payouts were in it. How do you find them quickly?*

**Answer:** Two routes. If the batch span recorded its links, query them: the Azure Monitor exporter keeps links as a property on the span (check the property name in your version), so a KQL query can extract the linked operation IDs and join them back to the `merchant-api` requests. If links weren't recorded (or were capped), fall back to business data: the worker should log each `payout.id` it processed with the batch's trace ID, so `AppTraces` filtered on that trace ID gives the list. The lesson for the postmortem: a batch span should always carry, or log, the IDs of what it processed.

**Interviewer follow-up:** *Should a link affect whether the linked trace is sampled?*

**Answer:** It can. A sampler can see a span's links at start time, so you could choose to keep a consumer span if any linked producer was sampled. With tail sampling, a simpler rule works: keep consumer traces that contain errors, and keep the producer traces their links point to if you can (some teams tag both with a business key and use an attribute policy). Without care, you end up with a kept consumer batch whose linked producer traces were all dropped, which is a dead end at 3 a.m.

---
## Metrics at scale

### Q21. What is the cardinality trap, and how did a `MerchantId` label nearly break PulsePay's metrics?

**Short answer:** Every unique combination of a metric's label values is a separate **time series**, and metric systems pay per series: in memory, storage, ingestion and query time. The series count is the **product** of each label's distinct values, so one unbounded label (user ID, merchant ID, full URL, trace ID) multiplies everything. In week 1, someone added `MerchantId` to PulsePay's checkout metrics; with about 48,000 active merchants, the active series count went from about 54,000 to about 3.8 million, roughly seventy times more, and the potential count ran into billions. Keep metric labels **bounded** (tens of values, not thousands), and put high-cardinality detail on traces and logs, where it costs per event rather than per series.

**Full answer:**

The analogy: a metric is a set of pigeonholes. Each label combination needs its own hole, open forever. "By service and status" needs a small cabinet. "By merchant" needs a warehouse, mostly holding empty holes for merchants who made one request last Tuesday.

The illustrative maths for `http.server.request.duration` (a histogram) before and after the label:

| Label | Distinct values | Running product |
|---|---|---|
| `service.name` | 40 | 40 |
| `http.route` | about 15 per service | 600 |
| `http.response.status_code` | about 5 in practice | 3,000 |
| Histogram buckets plus `_sum` and `_count` | about 18 | **54,000 series** |
| `MerchantId` | 48,000 active merchants | **about 2.6 billion potential series** |

Not every combination occurs, but even 1% of that is about 26 million series. In week 1, about 3.8 million series were active, ingestion costs rose, and the queries behind the sales team's "Checkout health" panel timed out. The panel quietly showed "No data" for two weeks, including the night of the blackout.

```mermaid
flowchart LR
  A["Developer adds<br/>MerchantId label"] --> B["Series count multiplies<br/>by active merchants"]
  B --> C["Backend memory climbs<br/>queries slow down"]
  C --> D["Ingestion and query<br/>costs jump"]
  C --> E["Panel queries time out<br/>Checkout health shows No data"]
  E --> F["Blind during<br/>the blackout"]
```

Where each kind of detail belongs:

| Detail | Metric label? | Where instead |
|---|---|---|
| Service, route template, status class, region | Yes, bounded | |
| Merchant tier (`enterprise`, `large`, `standard`, `trial`) | Yes, 4 values | |
| Merchant ID | **No** | Span attribute `pulsepay.merchant.id`, log field |
| Full URL with IDs (`/payouts/P-881`) | **No** | Use the route template `/payouts/{id}` as the label |
| User, card, payment or trace ID | **Never** | Spans and logs; exemplars for the trace link |
| Pod name | Careful: churns on every deploy | Prefer the deployment or node pool |

**How to enforce it.** In the SDK, an OpenTelemetry **view** can restrict a metric to an allow-list of attribute keys. In the Collector, a `transform` or `attributes` processor can drop or bucket attributes before export. For Prometheus scraping, `metric_relabel_configs` with `labeldrop` removes a label at scrape time. PulsePay does all three: views in the shared service template, a Collector rule as a safety net, and a CI check that rejects new metric attributes not on the allow-list.

> 🔗 **Deep dive:** [Chapter 1](#sre-pillars) tells the week 1 story of the label, and [the cheat sheet](#sre-cheatsheet) has the cardinality rules on one card.

**What great candidates add:**
- **Churn** is cardinality over time: a label whose values change constantly (pod names on a service that deploys 20 times a day) creates new series that live until retention expires. A query over 30 days touches every one of them.
- High cardinality is **fine in logs and traces**, because you pay per event, not per unique combination. That's why observability tools built on wide events handle "group by merchant" well, and metric systems don't.

**Red flags:**
- "Labels are free, add whatever's useful."
- Using the raw URL path as a label.
- Fixing cardinality by raising memory limits on the agent.

**Interviewer follow-up:** *It's 3 a.m. The metrics agent on AKS is OOM-killing every few minutes after this evening's deploy. How do you find the culprit fast?*

**Answer:** Ask the metrics backend which metric names have the most series: in PromQL, `topk(10, count by (__name__)({__name__=~".+"}))` (expensive, so run it once, over a short range), then for the top suspect, `count by` each label to find the exploding one. Compare with the deploy diff: a new attribute on an instrument, or a route that stopped being templated. Mitigate tonight by dropping the label with a scrape-time `labeldrop` or a Collector rule, which needs no app redeploy; fix the code tomorrow.

**Interviewer follow-up:** *Customer success insists on per-merchant latency for the top 50 enterprise merchants. Can you give them a metric?*

**Answer:** Yes, with a bounded label. Add `pulsepay.merchant.key` with an allow-list of 50 named enterprise merchants and the value `other` for everyone else. That's at most 51 values, which multiplies the series count by 51 on **one** metric, not on all of them, and preferably on a counter or a coarse histogram rather than the full one. For ad-hoc questions about any merchant, KQL over traces is cheaper than a metric: `AppRequests | where Properties["pulsepay.merchant.id"] == "..."`.

---

### Q22. What are exemplars, and how do they help at 3 a.m.?

**Short answer:** An **exemplar** is a sample trace ID (with its value and timestamp) attached to a metric data point, typically to a histogram bucket. It answers "show me an actual request behind this spike": click a dot on the p99 latency chart and open the trace of a request that landed in the slow bucket. Exemplars give metrics a path to traces **without** adding a high-cardinality label, because they're a few samples per series per interval, not new series.

**Full answer:**

The analogy: a metric is a weather map showing that rainfall in one region spiked. An exemplar is a photo pinned to the map from someone standing in that rain, with their address.

```mermaid
sequenceDiagram
  participant P as payments-svc
  participant SDK as OTel SDK
  participant M as Metric backend
  participant G as Grafana amg-pulsepay
  participant T as Trace store
  P->>SDK: Record 3,100 ms in duration histogram inside sampled span S
  SDK->>SDK: Attach exemplar with trace ID and span ID of S
  SDK->>M: Export histogram with exemplars
  G->>M: Query p99 for payments-svc
  M-->>G: Series plus exemplar dots
  G->>T: On click, open trace by ID
  T-->>G: Waterfall shows fraud-svc timeout
```

How it fits together:

| Piece | What it does | Notes |
|---|---|---|
| OpenTelemetry SDK | Records exemplars on measurements made inside a span | The default filter records only when the span is **sampled**, so the trace should exist |
| Exposition or export | OpenMetrics format or OTLP carries the exemplars | Plain Prometheus text format doesn't |
| Metric store | Keeps a few exemplars per series | Self-managed Prometheus needs exemplar storage switched on; for managed Prometheus, check the current docs for exemplar support |
| Grafana | Draws exemplars as dots and links them to a trace data source | You configure the link from the trace ID to your trace viewer |

**The Azure-native alternative.** If your metrics live in Application Insights rather than Prometheus, you get the same effect with a query: when a latency alert fires for a 5-minute window, pull a handful of `OperationId`s from `AppRequests` in that window with `DurationMs` over the threshold, and open them. PulsePay puts that query in the runbook linked from every latency alert.

**What great candidates add:**
- **Exemplars and tail sampling can disagree.** The SDK attaches an exemplar based on the **head** sampling decision; if the tail sampler later drops that trace, the exemplar points at nothing. Keeping all slow and failed traces in the tail policy covers most cases, because those are exactly the buckets people click.
- Exemplars don't help with "which merchant?"-type questions across many requests; they're samples. For aggregates, use traces and KQL.

**Red flags:**
- "Exemplars are a label with the trace ID." (That would be a cardinality disaster.)
- Expecting exemplars to work with every exposition format and backend without checking.
- Not knowing how to get from a metric spike to a trace without them.

**Interviewer follow-up:** *At 3 a.m., you click an exemplar on the p99 chart and get "trace not found". What are the likely causes?*

**Answer:** In order: the trace was dropped by tail sampling after the exemplar was attached (the head decision said "sampled", the tail decision said "drop"); the trace hasn't been ingested yet (ingestion lag of a minute or two, so try again); the Grafana link points at the wrong trace data source or workspace; or the trace ID format differs between the metric backend and the trace store (hex vs another encoding). Tonight, fall back to the KQL query for slow `OperationId`s in that window. Tomorrow, check the tail policy keeps slow traces, which should make "not found" rare for the buckets people click.

**Interviewer follow-up:** *Do exemplars add cost?*

**Answer:** A little. Each series stores a small, bounded number of exemplars per export interval, so the cost is proportional to series count, not to request volume. It's far cheaper than a trace-ID label and far cheaper than storing every trace. The bigger cost is in the trace store: exemplars are only useful if the traces they point to are kept.

---

## Burn rates and SLO engineering

### Q23. Explain burn rate. Work through the maths for PulsePay's checkout SLO.

**Short answer:** **Burn rate** is how fast you're spending error budget relative to the sustainable pace: **observed error rate ÷ (1 − SLO)**. A burn rate of 1 spends exactly the whole budget over the SLO window (30 days). A burn rate of 14.4 sustained for 1 hour spends 14.4 × 1 / 720 = **2%** of a 30-day budget. For checkout at 99.9%, the budget rate is 0.1%, so a burn rate of 14.4 means an error rate of **1.44%**, and the 3-day slow leak at 2% errors that nobody noticed was a burn rate of **20**: enough to empty the month's budget in about 36 hours.

**Full answer:**

The analogy: the error budget is a tank of fuel meant to last 30 days. Burn rate is how many times faster than "30 days" you're using it. At burn rate 2, the tank lasts 15 days. At burn rate 720, it lasts an hour.

**The three formulas:**

- Burn rate = error rate ÷ (1 − SLO).
- Budget consumed in a window = burn rate × window length ÷ SLO period.
- Time to exhaustion = SLO period ÷ burn rate.

For checkout (SLO 99.9%, 30 days = 720 hours):

| Burn rate | Error rate | Budget used in 1 hour | Time to empty a full budget |
|---|---|---|---|
| 1 | 0.1% | 0.14% | 30 days |
| 6 | 0.6% | 0.83% | 5 days |
| 14.4 | 1.44% | 2% | 50 hours |
| 20 (the month 3 leak) | 2% | 2.8% | 36 hours |
| 1,000 (full outage) | 100% | 139% | 43.2 minutes |

For payouts (SLO 99.5%, budget rate 0.5%), the same burn rates correspond to higher error rates: 14.4 means 7.2% of payouts late or failed, 6 means 3%, and 1 means 0.5%.

**Where 14.4 comes from.** It's not magic. The Google SRE Workbook picks "page if 2% of the monthly budget is consumed in one hour". Solve for the burn rate: 0.02 × 720 hours ÷ 1 hour = **14.4**. Likewise "5% in 6 hours" gives 0.05 × 720 ÷ 6 = **6**, and "10% in 3 days" gives 0.10 × 720 ÷ 72 = **1**.

```mermaid
flowchart LR
  A["Month 3 leak<br/>2% of checkouts failing"] --> B["Burn rate<br/>2% / 0.1% = 20"]
  B --> C["Budget used per hour<br/>20 / 720 = 2.8%"]
  C --> D["Old static rule<br/>over 5% errors: silent"]
  C --> E["New 1 h burn rule<br/>over 14.4: pages after about 43 minutes"]
```

Computing a live burn rate in KQL:

```kusto
let slo = 0.999;
AppRequests
| where TimeGenerated > ago(1h) and AppRoleName == "checkout-api"
| summarize Bad = sumif(ItemCount, Success == false), Total = sum(ItemCount)
| extend ErrorRate = todouble(Bad) / Total
| extend BurnRate = round(ErrorRate / (1 - slo), 1)
```

> 🔗 **Deep dive:** [Chapter 5 · Multi-window, multi-burn-rate alerting](#sre-burn-rate) derives every number, and [Chapter 4](#sre-slos) defines the SLIs the burn rate is measured on.

**What great candidates add:**
- Burn rate is unit-free, which is its power: the same alert thresholds work for a 99.9% and a 99.5% SLO, because the error-rate threshold scales with the budget.
- The SLI definition flows straight into the burn rate. If "bad" includes client 4xx errors, a merchant's broken integration can burn your budget. Get the SLI right first.

**Red flags:**
- Confusing burn rate with error rate.
- "We alert when the error budget hits zero." (By then the month is over; burn-rate alerts exist to warn while there's still budget.)
- Not knowing why 14.4.

**Interviewer follow-up:** *At 3 a.m., checkout has a burn rate of 50 for exactly 5 minutes, then recovers. Should the 1-hour, 14.4 page fire?*

**Answer:** Do the maths. Over the 1-hour window, the average burn rate is 50 × 5 ÷ 60 ≈ **4.2**, below 14.4, so the 1-hour rule doesn't fire. The budget spent is 50 × 5 minutes ÷ 43,200 minutes ≈ **0.58%**, which is real but not worth waking someone for. If blips like this repeat, the slower rules (6 hours at burn 6, 3 days at burn 1) catch the pattern as a ticket. That's the design working: brief spikes don't page; sustained burns do.

**Interviewer follow-up:** *At 3 a.m., traffic is tiny: 12 checkouts in the last 5 minutes, and 1 failed. The burn rate reads 83. Page?*

**Answer:** The short window alone shouldn't page, which is why burn-rate alerts use a **long** window as well: over the last hour, one failure among, say, 150 checkouts is a burn rate of about 6.7, under 14.4, so no page. If your traffic is so low that even the hour is noisy, you need the low-traffic techniques in Q25: a minimum event count, longer windows or synthetic traffic.

---

### Q24. Why do burn-rate alerts use two windows? Show PulsePay's rules.

**Short answer:** Each rule checks the burn rate over a **long** window (to prove the problem is significant) **and** a **short** window, 1/12 of the long one (to prove it's still happening). The long window gives precision: one bad minute doesn't page. The short window gives a fast **reset**: once the problem stops, the alert clears within minutes instead of staying red for an hour. PulsePay uses the Google SRE Workbook's three rules for 99.9%: **page** at burn 14.4 over 1 hour and 5 minutes (2% of budget), **page** at burn 6 over 6 hours and 30 minutes (5%), and **ticket** at burn 1 over 3 days and 6 hours (10%).

**Full answer:**

The analogy: a smoke alarm that only triggers if it has smelled smoke for the last ten minutes **and** still smells it now. The first condition avoids false alarms from burnt toast; the second stops it ringing for ten minutes after the fire is out.

| Response | Long window | Short window | Burn rate | Budget consumed | Checkout error rate | Payouts error rate |
|---|---|---|---|---|---|---|
| Page | 1 h | 5 m | 14.4 | 2% | 1.44% | 7.2% |
| Page | 6 h | 30 m | 6 | 5% | 0.6% | 3% |
| Ticket | 3 d | 6 h | 1 | 10% | 0.1% | 0.5% |

```mermaid
flowchart TB
  A["Every 5 minutes<br/>compute burn rates"] --> B{"1 h over 14.4<br/>and 5 m over 14.4?"}
  B -->|"Yes"| P1["Page on-call<br/>fast burn"]
  B -->|"No"| C{"6 h over 6<br/>and 30 m over 6?"}
  C -->|"Yes"| P2["Page on-call<br/>medium burn"]
  C -->|"No"| D{"3 d over 1<br/>and 6 h over 1?"}
  D -->|"Yes"| T["Ticket for<br/>business hours"]
  D -->|"No"| OK["No action"]
```

**Detection time for a full outage** at 100% errors: the 1-hour window crosses 1.44% after 0.0144 × 60 ≈ **52 seconds** of outage, and the 5-minute window almost immediately. Add evaluation frequency and ingestion delay, and you're paged within a few minutes.

**Implementation on Azure.** Two common shapes:

- **Prometheus rules** in `amw-pulsepay`: recording rules compute error ratios at each window (`5m`, `30m`, `1h`, `6h`, `3d`), and alert rules combine them. This gives fast evaluation and cheap long windows.
- **Log search alert rules** on `law-pulsepay-prod`: one KQL query computes both windows; simple to start, but the 3-day query is expensive to run every few minutes, and log alerts add ingestion and evaluation delay.

A fast-burn rule in Prometheus form, shape only:

```yaml
groups:
  - name: checkout-slo
    rules:
      - alert: CheckoutFastBurn
        expr: |
          (slo:checkout_errors:ratio_rate1h > (14.4 * 0.001))
          and
          (slo:checkout_errors:ratio_rate5m > (14.4 * 0.001))
        labels:
          severity: page
        annotations:
          runbook_url: https://example.internal/runbooks/checkout-fast-burn
```

**What great candidates add:**
- The trade-offs are precision, recall, detection time and reset time. One window can't win on all four; two windows and three rules get close, which is why the Workbook settles there.
- The 3-day ticket rule is the one people delete because it "never fires". It's the only rule that catches slow leaks. Keep it, and evaluate it hourly, not every five minutes.

**Red flags:**
- A single window with a single threshold.
- The long and short windows checked as **or** instead of **and**.
- Paging on the 3-day rule.

**Interviewer follow-up:** *It's 3 a.m. The fast-burn page fired at 02:14, but the outage started at 02:06. Where did 8 minutes go?*

**Answer:** Add up the pipeline: telemetry export interval and batching (under a minute), ingestion latency into Log Analytics (often a couple of minutes, sometimes more), the alert rule's evaluation frequency (5 minutes for a log alert), and the action group's delivery. For a log alert, 8 minutes is plausible. If that's too slow for checkout, move the fast-burn rule to Prometheus or Azure Monitor metrics, which evaluate every minute with less lag, and keep the slower rules on logs.

**Interviewer follow-up:** *A team asks for the 14.4 rule on a 99% SLO "because that's the standard". Does it transfer?*

**Answer:** The burn rates transfer, because they're relative to the budget: 14.4 on a 99% SLO means a 14.4% error rate, and it still means "2% of the monthly budget in an hour". What doesn't automatically transfer is whether those budget fractions suit the service. For a low-stakes internal tool, maybe only the ticket rule should exist. For checkout, the full set. Choose the response per rule, not just the numbers.

---

### Q25. How do you set and alert on SLOs for low-traffic services?

**Short answer:** With few events, each failure is a huge share of the window, so burn rates swing wildly and alerts are noise. Five tools, usually combined: **synthetic traffic** (scripted probes that add steady, known-good volume), **longer windows** (tickets over days, not pages over minutes), **grouping** (one SLO across several small endpoints or services that share a user journey), a **minimum event count** in the alert condition, and **count-based alerts** ("3 failed payouts in an hour") instead of ratios. Sometimes the right answer is a lower target, or no SLO at all.

**Full answer:**

The analogy: judging a restaurant by its last two meals. One bad meal is 50% failure. You either need more meals (synthetic traffic, longer windows) or a different test (count the complaints).

PulsePay's low-traffic cases:

| Service or path | Night-time traffic (illustrative) | Problem |
|---|---|---|
| `merchant-api` onboarding | About 40 requests an hour | One failure in 5 minutes is a 25% error rate |
| Payouts to a small EU corridor | About 20 an hour | One late payout is a 5% miss |
| Refund API | About 60 an hour | Burn rates of 100+ from single failures |

```mermaid
flowchart TB
  A["Low-traffic SLO"] --> B{"Is a full outage<br/>likely to go unseen?"}
  B -->|"Yes"| S["Add synthetic traffic<br/>every minute"]
  B -->|"No"| C{"Do several small paths<br/>share one user journey?"}
  S --> C
  C -->|"Yes"| G["Group them<br/>into one SLO"]
  C -->|"No"| D["Alert on count<br/>with a minimum volume"]
  G --> D
  D --> E["Page only for sustained<br/>loss, ticket the rest"]
```

**The minimum-volume guard, and its trap.** Adding `Total >= 50` to the burn-rate condition stops one failure from paging. But it also stops a **total outage** from paging, if the outage means no requests arrive at all. That's why the guard comes with synthetic traffic: a probe every minute guarantees at least 60 events an hour, and if the probes fail, the guard is satisfied and the page fires.

```kusto
let slo = 0.999;
AppRequests
| where TimeGenerated > ago(1h) and AppRoleName == "merchant-api" and Name has "onboarding"
| summarize Bad = sumif(ItemCount, Success == false), Total = sum(ItemCount)
| extend Burn = iff(Total == 0, 0.0, (todouble(Bad) / Total) / (1 - slo))
| where Total >= 50 and Burn > 14.4
```

**Payouts, specifically.** The payouts SLO is already measured over 30 days, so it has volume overall; the problem is only at night. PulsePay pages on the **age of the oldest message** in `payouts` (over 10 minutes means the 15-minute SLO is in danger right now) and on "3 or more payouts failed to the bank in an hour", and leaves the ratio-based burn rules for the daytime volume.

> 🔗 **Deep dive:** [Chapter 5](#sre-burn-rate) works through the low-traffic variants, and the Messaging track shows [SLOs for a messaging system](#messaging-operations/h-slos-for-a-messaging-system).

**What great candidates add:**
- Synthetic traffic must be **realistic and harmless**: a test merchant, a test card from the card network's sandbox, clearly tagged (`synthetic=true`) so it can be excluded from business reporting and fraud models.
- Grouping is honest only if the grouped paths share a user and a failure mode. Grouping a busy endpoint with a quiet one hides the quiet one completely.

**Red flags:**
- Using the same 5-minute burn rules on a service with 10 requests an hour.
- A minimum-volume guard with no synthetic traffic.
- Excluding synthetic traffic from the SLI completely (then it adds no volume) or including it in revenue reports.

**Interviewer follow-up:** *At 3 a.m., the onboarding synthetic probe starts failing, but real merchants are fine. Page or not?*

**Answer:** It depends what's failing. If the probe's own dependency broke (an expired test credential, a sandbox outage at the card network), it's a probe problem, and paging on it teaches people to ignore probes; route probe-infrastructure failures to a ticket and fix the probe in the morning. If the probe is failing at the same step real merchants use, and real traffic is simply too low to show it yet, it's a real outage arriving early. Make the probe's failure tell you which step failed, so the on-call can decide in 30 seconds.

**Interviewer follow-up:** *Is it ever right to have no SLO on a service?*

**Answer:** Yes. An internal batch report used once a week doesn't need an SLO; it needs a "did it finish?" check and an owner. SLOs are worth their cost on user-facing journeys and on dependencies those journeys rely on. Forty services don't need forty SLOs; PulsePay has SLOs on a handful of user journeys and uses dependency metrics to explain them.

---

### Q26. What is an error budget policy, and how did it end PulsePay's Product vs Ops war?

**Short answer:** An **error budget policy** is a short written agreement, signed by product, engineering and operations leaders, that says **what happens automatically** as the error budget is spent: when to slow down, when to freeze risky changes, what reliability work takes priority, who can grant exceptions, and how it's reviewed. It turns an argument about opinions ("ship faster!" vs "freeze deploys!") into a rule about data. While budget remains, Vidya's teams release daily. When it runs out, Chandrakant's freeze happens automatically, for that service only, until reliability recovers.

**Full answer:**

The analogy: a household budget agreed in advance. Nobody argues about each purchase; everyone agreed that when the account dips below a line, discretionary spending stops until it recovers.

Month 2 at PulsePay: Vidya Panse (Product) wanted daily releases; Chandrakant Mahale (Operations) wanted a deploy freeze after the blackout. Both were right about something, and neither had data. You wrote a one-page policy with Sayali Jog, and Sharad Gharpure, Vidya and Chandrakant signed it.

The PulsePay policy (illustrative thresholds, budget left over a rolling 30 days):

| State | What happens |
|---|---|
| **Healthy** (over 50% left) | Daily releases, through the canary with automatic rollback |
| **Caution** (25 to 50% left) | Releases continue; changes to payment logic need a second reviewer and a longer canary; one reliability item in every team's sprint |
| **Restricted** (0 to 25% left) | Only low-risk changes and reliability fixes, plus features with Sayali's sign-off |
| **Frozen** (budget exhausted) | Feature releases stop on that service; only reliability fixes, security patches and legally required changes ship. Every incident that spent over 20% of the budget gets a postmortem with dated actions |
| **Recovering** (budget positive again, fixes landed) | As Restricted, until 7 days of burn rate under 1 |

```mermaid
stateDiagram-v2
  [*] --> Healthy
  Healthy --> Caution: under 50 percent left
  Caution --> Healthy: back above 50 percent
  Caution --> Restricted: under 25 percent left
  Restricted --> Caution: back above 25 percent
  Restricted --> Frozen: budget exhausted
  Frozen --> Recovering: budget positive, fixes landed
  Recovering --> Healthy: 7 days with burn rate under 1
```

What made it work, beyond the table:

- **It's per service**, not company-wide. A freeze on `checkout-api` doesn't stop `notification-worker` from shipping.
- **It's automatic.** Nobody "calls" a freeze. The dashboard shows the state, and the pipeline enforces it with a deployment gate that checks budget state before allowing non-fix changes to the checkout path.

> 🔗 **Deep dive:** [Chapter 4](#sre-slos) includes the full policy template.

**What great candidates add:**
- The policy must define what counts: does a third-party outage consume budget? (Usually yes, because users felt it, but the response may differ; see the follow-up.)
- The week-1 blackout would have been the policy's first test: 104% of the month's budget in one incident, counted in bad minutes, a freeze on the payments path, and the postmortem action that mattered: canaries and config validation for every config change, so the system no longer lets a bad config ship to 100% at once.

**Red flags:**
- A policy that exists only in a slide deck, with no signatures.
- Freezes that apply to the whole company because one service burned its budget.
- A freeze with no list of what *can* still ship (fixes, security patches).

**Interviewer follow-up:** *Suppose a card-network outage at 3 a.m. uses 60% of checkout's budget, and PulsePay changed nothing. Does the freeze apply?*

**Answer:** The budget counts the impact, because merchants felt it. The policy should say how to respond to **external** causes: here, PulsePay's policy waives the change freeze when the postmortem shows no internal change would have helped, but requires a reliability action anyway, such as routing to a second acquirer for that scheme or failing faster with a clear decline code. Freezing deploys wouldn't fix a card network; investing in redundancy might.

**Interviewer follow-up:** *Vidya wants to ship a revenue-critical feature while checkout is frozen. What happens?*

**Answer:** The policy's exception path: she spends one of her two "silver bullets" for the quarter, in writing, with Sharad's agreement, the risk and the safeguards. A reasonable approval: ship it dark behind a feature flag, enable it for 1% of merchants with automated rollback on burn rate, and only after the freeze's top reliability fix has landed. If exceptions become routine, the SLO or the policy is wrong, and the quarterly review should change it rather than everyone ignoring it.

---

### Q27. How do composite SLOs work across dependencies?

**Short answer:** If a request needs several services **in series**, its availability is roughly the **product** of theirs: four dependencies at 99.95% each give about 0.9995⁴ ≈ **99.80%**, below a 99.9% target. Redundant paths in **parallel** combine as 1 − (1 − a)(1 − b), assuming independent failures, which they rarely are. Use the maths to set dependency targets and to spot impossible promises, but measure the **user journey** SLO directly, end to end, because the product formula misses correlated failures, timeouts and the glue between services.

**Full answer:**

The analogy: a chain of lights in series. If any bulb fails, the whole string goes dark, so the string is less reliable than any single bulb. Two strings wired in parallel stay lit unless both fail.

```mermaid
flowchart LR
  U["Shopper"] --> FD["Azure Front Door"]
  FD --> CO["checkout-api<br/>99.95%"]
  CO --> PS["payments-svc<br/>99.95%"]
  PS --> FR["fraud-svc<br/>99.95%"]
  PS --> SQL["Azure SQL Database<br/>99.95%"]
  PS --> AQ1["Acquirer A"]
  PS --> AQ2["Acquirer B<br/>failover"]
```

The worked numbers (illustrative targets, not Azure's published SLA figures):

| Combination | Formula | Result |
|---|---|---|
| Four serial dependencies at 99.95% | 0.9995⁴ | **99.80%**, which misses a 99.9% journey target |
| Same, but `fraud-svc` has a rule-based fallback, so it drops out of the chain | 0.9995³ | 99.85% |
| Three serial at 99.99% | 0.9999³ | 99.97% |
| Two acquirers at 99% each, in parallel, if independent | 1 − 0.01 × 0.01 | 99.99% |

**Turning it into error budget allocation.** The checkout journey has 0.1% of budget. If PulsePay wants the journey at 99.9%, internal dependencies on the hard path must be better than 99.9% each, or the design must remove them from the hard path (fallbacks, caches, async). That's why `fraud-svc` got a fallback in month 2: a degraded fraud check that uses cached rules is better than a failed checkout.

> 🔗 **Deep dive:** the Azure track's [composite SLA maths](#az-bcdr/h-composite-slas-the-maths-every-architect-must-do-by-hand) covers the platform side, and the Design Patterns track covers [fallbacks and other resilience patterns](#dp-resilience/h-pattern-fallback).

**What great candidates add:**
- **Correlation breaks the formulas.** Two acquirers that share a card network, a region or a DNS provider fail together. The parallel formula's 99.99% is a ceiling, not a forecast.
- Measure the journey SLO at the edge, and use dependency SLOs as internal contracts between teams. When the journey burns and every dependency is green, the failure is in the gaps: timeouts set too short, retry storms, or a dependency nobody listed.

**Red flags:**
- Promising 99.99% on a journey with five serial 99.9% dependencies.
- Adding availabilities instead of multiplying them.
- Treating the composite formula as the measurement instead of the plan.

**Interviewer follow-up:** *At 3 a.m., the checkout journey SLO is burning at 6, but every dependency's own SLO is green. How?*

**Answer:** The dependencies are measured from their own side; the journey from the user's. Common gaps: the caller's timeout is shorter than the dependency's latency SLO allows (the dependency counts a 900 ms answer as good, `payments-svc` gave up at 800 ms and returned an error); retries amplify load during a small blip; a dependency nobody put in the chain (DNS, Key Vault for a certificate, Redis); or the failure is at the edge before any service sees the request. Start from the journey's failing traces and find which client span failed, not from the dependency dashboards.

**Interviewer follow-up:** *Should `payments-svc`'s team own a share of checkout's error budget?*

**Answer:** Yes, as an internal agreement: an SLO between teams, tighter than the journey's, with its own budget and policy. It gives the team a number to defend and stops "it's checkout's problem" arguments. But the journey SLO stays the one that matters to merchants, and the error budget policy for the journey applies to every team on its hard path.

---
## Azure Monitor cost and platform

### Q28. Explain the Log Analytics table plans. Which PulsePay tables go where?

**Short answer:** Each Log Analytics table has a plan. **Analytics** (the default) gives full KQL, alerts and interactive queries, and costs the most to ingest. **Basic** is cheaper to ingest, keeps **30 days of interactive retention**, and is **billed per query** on top. **Auxiliary / Lake** (the portal's current label; the REST value is `Auxiliary`) is the cheapest for high-volume, rarely queried data, with slower queries, and **moving a table to it stops that table's alerts**. You can change a table's plan only **once a week**. PulsePay keeps anything that drives alerts, SLOs or dashboards in Analytics, verbose and debug data in Basic, and audit or compliance volume in Auxiliary.

**Full answer:**

The analogy: a library. Analytics is the open shelves: anything, any time, but expensive floor space. Basic is the reference room: you can read there for a month, and you pay a small fee each time you ask for something. Auxiliary is the off-site archive: cheap to store, slow to fetch, and nobody watches those boxes for fires.

| | Analytics | Basic | Auxiliary / Lake |
|---|---|---|---|
| **Typical use** | Data you alert on, build SLOs and dashboards from | Verbose troubleshooting data you query occasionally | High-volume audit, compliance and rarely read data |
| **Interactive retention** | Configurable | 30 days | Check the current docs |
| **Query cost** | Included in ingestion | Billed per query | Billed per query |
| **Alerts** | Yes | Check the current docs for what's supported | **No: moving a table here stops its alerts** |
| **Plan changes** | Once per table per week | Once per table per week | Once per table per week |
| **Which tables** | All tables | Supported built-in tables and all DCR-based custom tables | Supported built-in tables and all DCR-based custom tables |

```mermaid
flowchart TB
  A["New log stream"] --> B{"Does any alert, SLO<br/>or dashboard read it?"}
  B -->|"Yes"| AN["Analytics plan"]
  B -->|"No"| C{"Do engineers query it<br/>during incidents?"}
  C -->|"Yes, within 30 days"| BA["Basic plan"]
  C -->|"Rarely, for audit"| AU["Auxiliary / Lake plan"]
  AN --> D["Filter it first<br/>with a DCR transformation"]
  BA --> D
  AU --> D
```

**Month 4 at PulsePay, two mistakes in one month:**

1. **Debug logs on the Analytics plan, stored twice.** During the month-3 investigations, five teams switched their services to Debug "for a day", and nobody switched back. The same lines reached `ContainerLogV2` (from stdout) and `AppTraces` (through the OpenTelemetry log bridge), and no DCR trimmed anything. Aparna Deo's bill reached **3.1 times** month 1.
2. **The silent alert.** To show a quick saving, Ninad moved `PayoutAudit_CL`, a high-volume custom table, to Auxiliary on a Friday evening. Nothing told him that the `payouts-bank-ack-missing` alert read it, and Auxiliary tables don't support alerts. At 01:10 the next Tuesday a partner bank rejected the overnight batch because of an expired certificate on the bank's side; 312 payouts sat unacknowledged and nobody was paged. The plan couldn't switch back for a week, so a split DCR now copies the bank events into a small `PayoutBankEvents_CL` table on Analytics, which the alert reads, and `PayoutAudit_CL` stays on Auxiliary on purpose.

The PulsePay layout after the clean-up (illustrative):

| Table | Plan | Why |
|---|---|---|
| `AppRequests`, `AppDependencies`, `AppExceptions` | Analytics | SLOs, burn-rate alerts, forensics |
| `AppTraces` (Information and above; a transformation drops verbose lines) | Analytics | Investigations and one alert |
| `ContainerLogV2` (pods without the log bridge; debug dropped) | Basic | Crash and startup debugging, rarely queried otherwise |
| `PayoutBankEvents_CL` (fed by the split DCR) | Analytics | The `payouts-bank-ack-missing` alert reads it |
| `PayoutAudit_CL` (every payout state change) | Auxiliary / Lake | Regulatory audit trail, long retention, rare queries |

Changing a plan, shape only (check the current CLI docs for parameter names):

```bash
az monitor log-analytics workspace table update \
  --resource-group rg-observability \
  --workspace-name law-pulsepay-prod \
  --name ContainerLogV2 \
  --plan Basic
```

> 🔗 **Deep dive:** [Chapter 6 · Azure Monitor architecture and cost](#sre-azure-monitor) tells the month 4 story in full. The Azure track covers [workspace design: central vs per team](#az-ops-hybrid/h-log-analytics-workspace-design-central-vs-per-team).

**What great candidates add:**
- Before moving any table off Analytics, **list every alert rule, workbook and saved query that reads it**. Azure Resource Graph can find scheduled query rules that reference a table name; make that check part of the change.
- The once-a-week limit matters during incidents: you can't flip a table to Analytics for an hour and back. Plan the layout so incident-critical data is already where you need it.

**Red flags:**
- "Move everything to Basic to save money." (Your alerts and SLO queries go with it.)
- Not knowing that Auxiliary stops alerts.
- Choosing plans per table without asking who queries the table and how.

**Interviewer follow-up:** *It's 3 a.m., mid-incident, and the evidence you need is in an Auxiliary table. What do you do?*

**Answer:** Query it directly, accepting that it's slower and billed per query; scope the time range tightly and filter early, so the query scans as little as possible. If you need the data repeatedly or with full KQL, pull the relevant slice into an Analytics table (search jobs and similar features exist for this; check the current docs for what's available on Auxiliary). Don't try to switch the table's plan mid-incident: it won't help the data already stored, and you'll lose the ability to switch again for a week. Note it for the postmortem: if incident responders needed it, maybe it belongs in Basic.

**Interviewer follow-up:** *How would you stop a table move from silently killing an alert again?*

**Answer:** Three layers. Make plan changes go through infrastructure as code (Bicep in a PR), with a CI check that queries Resource Graph for alert rules referencing the table and fails if any exist. Add a "dead man's switch" for critical alerts: a separate alert that fires if the critical rule's source table has had no new rows for an unexpected period, or if the rule hasn't evaluated. And review alert rules' health in Azure Monitor regularly, because disabled or failing rules don't page anyone by themselves.

---

### Q29. What are DCR transformations, and how did PulsePay use them?

**Short answer:** A **data collection rule** (DCR) defines what data Azure Monitor collects, its schema, where it goes, and an optional **KQL transformation** that runs on the data **before it's stored**. The transformation (`transformKql`, always starting from the virtual table `source`) can drop rows, drop or mask columns, parse fields and route data to different tables. Standard DCRs cover the Azure Monitor Agent, the Logs Ingestion API and other sources; a **workspace transformation DCR** applies to supported tables that receive data through other paths. Multi-stage transformations are in preview. PulsePay used them to drop Debug noise, mask anything that looked like a card number, and split the payout audit stream so the few bank events an alert needs land in a small Analytics table while the rest stays on Auxiliary.

**Full answer:**

The analogy: a DCR transformation is the sorting belt at a recycling plant. It runs before anything goes into the expensive skip: picking out the rubbish, cutting off the labels with personal details, and sending glass and paper to different bins.

```mermaid
flowchart LR
  S["Source<br/>agent, Logs Ingestion API<br/>or diagnostic data"] --> T["DCR transformation<br/>KQL on source"]
  T -->|"Warning and above,<br/>PAN masked"| A["AppTraces style table<br/>Analytics plan"]
  T -->|"Bank events only,<br/>copied"| B["PayoutBankEvents_CL<br/>Analytics plan, alert reads it"]
  T -->|"Dropped"| X["Health check noise<br/>never stored"]
```

A transformation, shape only (the exact JSON layout of data flows and stream names is in the current docs):

```json
{
  "dataFlows": [
    {
      "streams": ["Custom-PulsePayLogs"],
      "destinations": ["law-pulsepay-prod"],
      "transformKql": "source | where Level in ('Warning','Error','Critical') | where Url !has '/healthz' | extend Message = replace_regex(Message, @'\\b\\d{13,19}\\b', 'PAN-REDACTED')",
      "outputStream": "Custom-PulsePayAppLogs_CL"
    },
    {
      "streams": ["Custom-PayoutAudit"],
      "destinations": ["law-pulsepay-prod"],
      "transformKql": "source | where EventType in ('BankSubmitted','BankAcknowledged','BankRejected') | project TimeGenerated, PayoutId, BatchId, BankId, EventType",
      "outputStream": "Custom-PayoutBankEvents_CL"
    }
  ]
}
```

What transformations are good at, and not:

| Good at | Not for |
|---|---|
| Dropping rows you never want (health checks, Debug from a noisy library) | Complex joins or lookups across tables (the KQL subset is limited; check the docs) |
| Masking or dropping sensitive columns | Replacing sampling in the app or Collector, which saves network and CPU earlier |
| Routing rows to different tables and plans | Being your only PII control (mask at source too) |
| Parsing a string into typed columns | Business logic that changes often |

**Where to filter: Collector or DCR?** Both, for different data. OpenTelemetry data from PulsePay's services is filtered in the Collector, before it leaves the cluster, which saves network and ingestion. Data that never passes through the Collector (Azure Monitor Agent logs from VMs, diagnostic settings from Azure resources, the Logs Ingestion API) is filtered by DCRs. The DCR is also the last line of defence for masking.

**What great candidates add:**
- A transformation that throws away **everything** is a silent outage of your telemetry. Treat DCR changes like code: in Bicep, reviewed, tested against sample data, and followed by a volume check.
- Masking with a regex catches the obvious 13–19 digit runs; it doesn't catch a PAN split by spaces or embedded in JSON keys. Defence in depth: never log it at source, mask in the Collector, mask in the DCR.

**Red flags:**
- "We'll clean up the data after it's stored." (You've already paid for it, and sensitive data has already landed.)
- Writing transformations directly in the portal with no version control.
- No row-count check after a transformation change.

**Interviewer follow-up:** *It's 3 a.m. Burn-rate alerts went quiet at 22:00, and so did every dashboard for the VM-hosted bank connector. Nothing is red. What's your first suspicion?*

**Answer:** That the data stopped, not that the system got healthy. Check row counts per table over the last day (`summarize count() by bin(TimeGenerated, 15m)`), and if the connector's table drops to zero at 22:00, look at what changed then: a DCR or transformation deployment is the prime suspect (a `where` clause that matches nothing, a renamed column), then the agent's health (`Heartbeat` table) and the DCR association. Tonight, roll back the DCR change. Tomorrow, add a "no data" alert on every table that feeds a critical alert: silence must be loud.

**Interviewer follow-up:** *Aparna asks why you don't just set a daily cap on the workspace to stop bills tripling.*

**Answer:** Because a daily cap stops **ingestion** when it's reached, and the day you hit it is usually the day something is going wrong: a retry storm or an incident produces more logs, the cap trips, and you're blind during the incident. Use a cap only on non-production workspaces. In production, alert on ingestion anomalies per table instead (Q34's anomaly query works well), and fix the source.

---

### Q30. Aparna's Log Analytics bill tripled. Walk me through the investigation.

**Short answer:** Work from the bill down to a line of code. First, **which tables** grew: query the `Usage` table for billable volume by `DataType` per day. Second, **which services and levels**: query the growing table's `_BilledSize` by `AppRoleName` and `SeverityLevel`. Third, **which messages**: group by message pattern to find the few log lines producing most of the bytes. Fourth, **when and why**: line up the growth with deploys. Then fix at the cheapest point (stop logging it, sample it, filter it), move what's left to the right plan, and add a guard so it can't happen silently again.

**Full answer:**

The analogy: a water bill that tripled. You don't start by replacing the boiler. You read the meter room by room, find the room, find the tap, then find out who left it running.

```mermaid
sequenceDiagram
  participant A as Aparna Deo, FinOps
  participant Y as You
  participant L as law-pulsepay-prod
  participant N as Ninad Sapre, platform
  A->>Y: Month 3 bill is 3.1 times month 1
  Y->>L: Usage by DataType per day
  L-->>Y: ContainerLogV2 41 percent, AppTraces 19 percent of billable volume
  Y->>L: Billed size by service and severity level
  L-->>Y: checkout-api, payments-svc, fraud-svc at Debug
  Y->>L: Top message patterns by bytes
  L-->>Y: The same lines in both tables
  Y->>N: When did Debug go on, and why two copies
  N-->>Y: Debug for a day in month 3, stdout still collected after the log bridge
```

**Step 1: which tables?** (`Quantity` is in MB.)

```kusto
Usage
| where TimeGenerated > ago(31d) and IsBillable == true
| summarize BillableGB = round(sum(Quantity) / 1000, 1) by DataType, bin(TimeGenerated, 1d)
| render columnchart
```

**Step 2: which services and severity levels?**

```kusto
AppTraces
| where TimeGenerated > ago(7d)
| summarize GB = round(sum(_BilledSize) / 1e9, 2), Rows = count() by AppRoleName, SeverityLevel
| top 10 by GB desc
```

**Step 3: which messages?** Group by the start of the message, which approximates the template:

```kusto
AppTraces
| where TimeGenerated > ago(1d) and AppRoleName == "payments-svc"
| summarize GB = round(sum(_BilledSize) / 1e9, 3), Rows = count() by Pattern = substring(Message, 0, 60)
| top 20 by GB desc
```

**Step 4: when?** Overlay the daily volume with the change history. At PulsePay, volume rose gently through month 2 as services adopted the OpenTelemetry log bridge (while still writing to stdout, so every line landed twice), then climbed steeply in month 3, when five teams switched to Debug "for a day" during the alert and leak investigations and never switched back.

**The fix, in order of cost saved per hour of work:**

| Action | Saving (illustrative) | Notes |
|---|---|---|
| Switch the five services back to Information | Most of it | Config changes, with an expiry on any future Debug switch |
| Stop collecting stdout from pods that use the log bridge | A large share of the rest | Removes the duplicate `ContainerLogV2` copy |
| Collector rule and DCR transformation: drop Debug and Verbose unless a time-boxed override is on | Prevents recurrence | Platform-owned |
| Move what's left of `ContainerLogV2` to Basic | Moderate | Check no alert reads it first |
| Ingestion anomaly alert per table | Prevents the next surprise | See Q34 |

> 🔗 **Deep dive:** [Chapter 6](#sre-azure-monitor) has the full cost playbook. The Enterprise Architecture track covers [why FinOps is a shared practice](#ea-finops), including showback by team.

**What great candidates add:**
- `_BilledSize` by `AppRoleName` gives you **showback**: each team sees what its telemetry costs. That changes behaviour faster than any policy.
- Compare **bytes per request** over time, not just total bytes. Growth from traffic is fine; growth per request is a regression.

**Red flags:**
- "Turn off logging on the busiest service."
- A daily cap in production as the fix.
- Not knowing about the `Usage` table or `_BilledSize`.

**Interviewer follow-up:** *At 3 a.m., during a SEV2, an engineer turns on Debug logging for `payments-svc` to diagnose it. The ingestion anomaly alert then fires. Do you turn Debug off?*

**Answer:** Not immediately. The incident comes first: if Debug logs are helping diagnose a SEV2, a few hours of extra ingestion is a reasonable price. Acknowledge the cost alert, note in the incident channel that Debug is on and will be switched off by a set time, and make sure the switch has an expiry. If Debug isn't helping (nobody's reading it), turn it off. The cost alert's job is to stop forgotten switches, not to override incident responders.

**Interviewer follow-up:** *Aparna wants to charge each team for its own telemetry. Good idea?*

**Answer:** Showback first, chargeback later. Show each team its `_BilledSize` by service every month with a trend, which creates awareness without an argument about allocation. Chargeback works once teams have the tools to control their costs: log levels, sampling settings and a clear standard. Charging a team for telemetry it can't control just produces resentment, and charging too aggressively can push teams to cut the telemetry they need at 3 a.m.

---

### Q31. How does Prometheus work on Azure, and when would you use it?

**Short answer:** **Azure Monitor managed service for Prometheus** (GA since May 2023) stores Prometheus metrics in an **Azure Monitor workspace** (`amw-pulsepay`), with **18 months** of retention, billed on ingestion and queries. On AKS, you enable a managed metrics add-on that scrapes pods and nodes; you can also remote-write from your own Prometheus or other agents. You query with **PromQL**, usually from Azure Managed Grafana, and define **recording rules** and **alert rules** as Prometheus rule groups. Use it for high-frequency infrastructure and service metrics, RED dashboards and fast SLO alerts; keep request-level detail and forensics in Application Insights and Log Analytics.

**Full answer:**

The analogy: running your own Prometheus is owning a car: you service it, insure it and fix it at 3 a.m. Managed Prometheus is a lease: someone else keeps it running and storing data; you still choose where to drive.

```mermaid
flowchart LR
  subgraph aks["AKS cluster"]
    P1["checkout-api pods<br/>metrics endpoint"]
    P2["payout-worker pods"]
    AG["Managed metrics add-on<br/>scrapes targets"]
    P1 --> AG
    P2 --> AG
  end
  OC["OTel Collector<br/>remote write"] --> AMW["Azure Monitor workspace<br/>amw-pulsepay"]
  AG --> AMW
  AMW --> RR["Recording rules<br/>error ratios per window"]
  RR --> AR["Alert rules<br/>burn rates"]
  AMW --> G["Azure Managed Grafana<br/>amg-pulsepay"]
  AR --> ACT["Action group<br/>on-call page"]
```

Enabling it on a cluster, shape only:

```bash
az aks update \
  --resource-group rg-pulsepay-aks \
  --name aks-pulsepay-prod \
  --enable-azure-monitor-metrics \
  --azure-monitor-workspace-resource-id "$AMW_ID" \
  --grafana-resource-id "$AMG_ID"
```

How PulsePay splits metrics and logs:

| Question | Where it's answered |
|---|---|
| Is checkout burning its budget right now? | Managed Prometheus recording and alert rules |
| What's the p99 of `payments-svc` by route over 6 months? | Managed Prometheus (18-month retention) |
| Which merchant's request failed, and why? | Application Insights and Log Analytics |
| How many pods are throttled on CPU? | Managed Prometheus (cAdvisor and kube-state metrics) |
| What did the bank connector log at 02:14? | Log Analytics |

**Customising scraping.** The add-on scrapes a default set of targets; you add your own with configuration maps or monitor custom resources (check the current docs for their names, which differ from the open-source Prometheus Operator's). Azure Container Apps isn't scraped by the AKS add-on, so export from there through OpenTelemetry.

**What great candidates add:**
- **Recording rules** are how you make long-window SLO queries cheap: compute `slo:checkout_errors:ratio_rate1h` once a minute and alert on it, rather than evaluating a raw 3-day range query every time.
- OpenTelemetry metrics can reach the same workspace through the Collector's Prometheus remote-write exporter, so services don't have to expose scrape endpoints. Pick one path per metric to avoid duplicates.

**Red flags:**
- "Managed Prometheus replaces Application Insights." (It doesn't do traces or logs.)
- Scraping every pod every 5 seconds "for accuracy".
- Running alert rules on raw multi-day range queries with no recording rules.

**Interviewer follow-up:** *At 3 a.m. a new service's metrics are missing from Grafana, while every other service is fine. Where do you look?*

**Answer:** Work down the path. Is the target being scraped? Query `up{job=...}` for the service: if it's absent, the scrape configuration doesn't include it (missing annotation, monitor resource in the wrong namespace, port name mismatch); if `up` is 0, the scrape is failing (wrong path, network policy, TLS). Then check the add-on's own pods for errors or OOM kills, which often point to a cardinality problem from another service. Finally, check the dashboard's query, data source and label names. Missing metrics on one service are almost always configuration, not the platform.

**Interviewer follow-up:** *Why not run your own Prometheus and Thanos instead?*

**Answer:** You can, and some teams do, for full control, the newest features or multi-cloud consistency. The cost is operating it: high availability, long-term storage, upgrades, capacity and its own on-call, which is exactly the toil an SRE team should avoid unless it buys something. For PulsePay, managed Prometheus's 18-month retention and integration with Grafana and Azure alerting cover the need, and Ninad's time goes into the Collector and SLOs instead.

---

### Q32. Azure Managed Grafana or Azure Workbooks: which would you use, and for what?

**Short answer:** Both, for different jobs. **Azure Managed Grafana** is the multi-source dashboard and visualisation layer: PromQL against managed Prometheus, KQL against Log Analytics and Application Insights, and other sources in one place, with dashboards as JSON in Git. Use it for SLO, RED and exec dashboards. **Azure Workbooks** are Azure-native interactive reports built on KQL, Azure Resource Graph and Azure metrics, with parameters, deployed as Azure resources, and good for investigation guides, resource-centric views and runbook pages linked from alerts. On Grafana, choose the **Standard** tier: **Essential is deprecated** (no new Essential workspaces, and fully deprecated by 31 March 2027). Grafana 12 is available for new and upgraded instances.

**Full answer:**

The analogy: Grafana is the airport's departure board, pulling flights from every airline onto one screen. Workbooks are the airline's own staff tablet: deeper into that airline's systems, with buttons that walk you through procedures.

| | Azure Managed Grafana | Azure Workbooks |
|---|---|---|
| **Strength** | Many data sources, PromQL and KQL side by side, rich time-series panels | Native Azure integration, Resource Graph, guided investigations with parameters |
| **Best for** | SLO and RED dashboards, exec overview, cross-source views | Runbook pages, resource health and inventory, step-by-step troubleshooting |
| **As code** | Dashboard JSON in Git, provisioned via API | ARM or Bicep templates |
| **Access** | Grafana roles mapped to Microsoft Entra ID; Grafana's managed identity reads data | Azure RBAC on the workbook and on the underlying data |
| **Tier notes** | Standard recommended; Essential deprecated, fully by 31 March 2027 | Check the current docs for any changes |

```mermaid
flowchart LR
  ALERT["Burn-rate alert"] --> RB["Runbook link"]
  RB --> WB["Workbook<br/>guided triage for checkout<br/>parameters: time, region"]
  RB --> GD["Grafana dashboard<br/>checkout SLO and RED"]
  GD --> TR["Trace view<br/>appi-pulsepay"]
  WB --> KQ["Log Analytics<br/>law-pulsepay-prod"]
  EX["Exec board in Workbooks<br/>six tiles, SLOs and budget"] --> KQ
```

Month 5 at PulsePay needed two boards. Sharad's **exec board** went in Azure Workbooks: six tiles answering "can merchants take money, and how much room do we have?" (checkout availability, budget left, payouts on time, success by card scheme, incidents and changes), fed from pre-aggregated SLI data so it loads quickly. The **on-call board**, which answers "what do I do next?", went in Azure Managed Grafana (`amg-pulsepay`). The triage guides that the on-call opens from each alert are Workbooks too, because they mix KQL, Resource Graph ("which pods and nodes are in this region?") and links to Azure resources.

**What great candidates add:**
- Vanity dashboards are an anti-pattern in either tool: a dashboard nobody opens during incidents is a cost, not an asset. Each dashboard should answer named questions for a named audience.
- Grafana's data access usually runs as the **Grafana workspace's managed identity**, so "no data" at 3 a.m. can be a permissions problem (the identity lost a role on the workspace), not a data problem.

**Red flags:**
- "Workbooks are just worse Grafana." (They're built for a different job.)
- 200 dashboards with no owners.
- Creating new Grafana instances on the Essential tier.

**Interviewer follow-up:** *At 3 a.m., Grafana is unavailable. Can the on-call still work?*

**Answer:** They must be able to. Every runbook includes the raw KQL queries and a direct link to the Workbook and to Log Analytics in the portal, so the on-call can run the same queries without Grafana. Alert notifications should carry enough context (service, SLO, burn rate, link to a query) to start without any dashboard. Then check Grafana's status and its managed identity's role assignments. A dashboard tool is a convenience during an incident, never a dependency.

**Interviewer follow-up:** *Every Grafana panel that queries Log Analytics shows "No data" since this evening, but the portal shows data fine. What changed?*

**Answer:** Almost certainly access, not data. Grafana queries as its managed identity; check whether that identity still has a reader role on `law-pulsepay-prod` (a role assignment cleanup or a policy change may have removed it), or whether the workspace's network access changed (public access disabled without a private endpoint for Grafana). The portal works because you're querying as yourself. Restore the role, then put the role assignment in Bicep so it can't drift again.

---

## KQL beyond the basics

### Q33. Show how you'd use joins and `make-series` in KQL during an incident, and their traps.

**Short answer:** **Joins** connect telemetry across tables: failed `AppRequests` joined to failed `AppDependencies` on `OperationId` tells you which dependency broke which checkouts. The trap: KQL's **default join kind is `innerunique`**, which de-duplicates the left side on the join key, so use `kind=inner` (or another explicit kind) on purpose; also filter both sides by time first, drop empty keys, and put the smaller table on the left. **`make-series`** builds regular time series with **gaps filled** (by default with 0), which fixes the "missing bins" problem of `summarize` and feeds the `series_*` functions such as anomaly detection.

**Full answer:**

**Which dependency is breaking checkouts?**

```kusto
let window = 30m;
let failedCheckouts =
    AppRequests
    | where TimeGenerated > ago(window) and AppRoleName == "checkout-api" and Success == false
    | where isnotempty(OperationId)
    | project OperationId, ResultCode;
failedCheckouts
| join kind=inner (
    AppDependencies
    | where TimeGenerated > ago(window) and Success == false
    | where isnotempty(OperationId)
    | project OperationId, DepService = AppRoleName, Target, DepType = Type, DepResult = ResultCode
  ) on OperationId
| summarize FailedCheckouts = dcount(OperationId) by DepService, Target, DepType, DepResult
| top 10 by FailedCheckouts desc
```

In month 5's live outage, this query named the culprit in under a minute: `checkout-api` timing out on `fraud-svc`, and inside `fraud-svc`, Cosmos DB calls returning `429` after release 2.14.0 introduced a cross-partition query.

The join traps, all of which have bitten PulsePay:

| Trap | What happens | Fix |
|---|---|---|
| Default `innerunique` | Duplicate keys on the left are collapsed, so counts come out lower than reality | Always write `kind=inner`, `leftouter` or another explicit kind |
| Empty keys | Every row with an empty `OperationId` matches every other, a near-Cartesian explosion | `where isnotempty(OperationId)` on both sides |
| No time filter on the right | The right side scans the whole retention | Filter both sides by time |
| Large left side | Slow or failed queries | Put the smaller side on the left; consider `hint.strategy=shuffle` for big keys |
| Small dimension table | A join is heavier than needed | Use `lookup` to enrich with a small reference table |

**A gap-free request series:**

```kusto
AppRequests
| where TimeGenerated > ago(1d) and AppRoleName == "checkout-api"
| make-series Requests = sum(ItemCount) default = 0
    on TimeGenerated from ago(1d) to now() step 5m
| render timechart
```

Unlike `summarize ... by bin()`, a 5-minute period with **no** requests shows as **0**, so a total outage appears as a cliff instead of a straight line drawn across a gap.

```mermaid
flowchart LR
  subgraph sm["summarize by bin"]
    S1["02:00 940 rows"] --> S2["02:05 no row"]
    S2 --> S3["02:10 no row"]
    S3 --> S4["02:15 910 rows"]
    S4 --> S5["Chart draws a line<br/>from 940 to 910"]
  end
  subgraph ms["make-series default 0"]
    M1["02:00 940"] --> M2["02:05 0"]
    M2 --> M3["02:10 0"]
    M3 --> M4["02:15 910"]
    M4 --> M5["Chart shows<br/>the outage cliff"]
  end
```

`make-series` details worth knowing: the syntax is `make-series [kind=nonempty] Agg [default=0] on Axis from start to end step step [by ...]`; use `default = double(null)` when you plan to fill gaps by interpolation with the `series_fill_*` functions, because a 0 would be treated as a real value; and a series can hold at most 2²⁰ (about 1 million) values.

> 🔗 **Deep dive:** [Chapter 7 · KQL for production forensics](#sre-kql) runs the month 5 outage query by query.

**What great candidates add:**
- `dcount(OperationId)` rather than `count()` after a join, because one checkout can have several failed dependency calls (retries), and you want checkouts, not calls.
- Joining on `OperationId` alone is exact within a trace, but `OperationId` only exists if context propagated. If the join returns little, suspect broken propagation, not a healthy system.

**Red flags:**
- Writing `join` with no `kind=` and not knowing the default.
- Using `summarize` with `bin()` for availability charts and trusting the gaps.
- Joining two full tables over 30 days in the middle of an incident.

**Interviewer follow-up:** *At 3 a.m., your join returns 40 million rows from two tables that each had 50,000 rows in the window. What happened?*

**Answer:** A key with many duplicates on both sides, almost always **empty** `OperationId` values (spans from a service with broken propagation, or rows from a library that doesn't set it), producing a near-Cartesian product: thousands of empty keys on each side matched to each other. Add `where isnotempty(OperationId)` on both sides. Then check why so many rows have no operation ID: that's a propagation bug you've just discovered for free.

**Interviewer follow-up:** *You want a 1-second resolution series over 30 days for a latency chart. Will `make-series` do it?*

**Answer:** No. 30 days at 1-second steps is 2,592,000 points, more than the 2²⁰ (1,048,576) limit, so the query fails. You also don't need it: a chart can't show 2.5 million points. Use 1-minute steps over 30 days (43,200 points), or 1-second steps over a short window around the incident.

---

### Q34. How would you use anomaly detection in KQL, and where does it fit next to SLO alerts?

**Short answer:** Build a regular series with `make-series`, then call **`series_decompose_anomalies(series, threshold, seasonality, trend)`**: defaults are threshold 1.5, seasonality −1 (auto-detect), trend `'avg'` (or `'linefit'` or `'none'`), with an optional test-points count, anomaly method (`'ctukey'` by default, or `'tukey'`) and seasonality threshold. It returns an **anomaly flag** (+1, −1 or 0), a **score** and a **baseline**. Use it for signals **without** an obvious fixed threshold: checkout volume, approval rates by card scheme, ingestion volume per table. It's a tool for tickets and early hints, not a replacement for SLO burn-rate pages.

**Full answer:**

The analogy: an SLO alert is a speed limit, a fixed line you mustn't cross. Anomaly detection is a friend who knows your normal driving and says "you're driving strangely tonight", which is useful but not the same thing.

Detecting an unusual drop in checkout volume, accounting for the daily and weekly cycle:

```kusto
let lookback = 14d;
let step = 15m;
AppRequests
| where TimeGenerated > ago(lookback) and AppRoleName == "checkout-api"
| make-series Checkouts = sum(ItemCount) default = 0
    on TimeGenerated from ago(lookback) to now() step step
| extend (Flag, Score, Baseline) = series_decompose_anomalies(Checkouts, 2.5, -1, 'linefit')
| mv-expand TimeGenerated to typeof(datetime), Checkouts to typeof(long),
            Flag to typeof(int), Score to typeof(double), Baseline to typeof(double)
| where TimeGenerated > ago(2h) and Flag == -1
| project TimeGenerated, Checkouts, Baseline = round(Baseline, 0), Score = round(Score, 2)
```

The threshold is raised from the default 1.5 to 2.5 to reduce noise; 14 days of history gives the seasonality detection two full weeks to learn from.

Where PulsePay uses it, and where it doesn't:

| Signal | Anomaly detection? | Why |
|---|---|---|
| Checkout request volume | Yes, as a ticket and as an early outage hint | A drop in volume catches edge failures that error rates miss |
| Authorisation approval rate per card scheme | Yes, paging only for large drops | Issuer and network problems show up here first |
| Billable GB per table per day | Yes, ticket to Aparna and the owning team | The month-3 Debug switch-on would have been caught the next day, not on the month-4 bill |
| Checkout availability against the SLO | **No** | The SLO and burn rates already define "bad" precisely |
| p99 latency of `payments-svc` | Usually no | The latency SLO covers it |

```mermaid
flowchart LR
  A["make-series<br/>14 days at 15 minutes"] --> B["series_decompose_anomalies<br/>threshold 2.5, auto seasonality"]
  B --> C["Flag, score, baseline"]
  C --> D{"Flag in<br/>the last 2 hours?"}
  D -->|"Yes"| E["Ticket or log alert<br/>with baseline in the text"]
  D -->|"No"| F["Nothing to do"]
```

Azure Monitor also offers **dynamic thresholds** on metric alerts, which learn a baseline without you writing KQL. They're a quick win for platform metrics; the KQL approach gives you more control and works on any table.

**What great candidates add:**
- Seasonality needs enough history: at least a couple of full cycles (two weeks for a weekly pattern). Holidays, sales and Black Friday will look anomalous; suppress known events or accept a ticket.
- Anomalies in **inputs** (traffic volume, ingestion bytes) are as useful as anomalies in outputs: they catch silent failures and cost spikes that no SLO measures.

**Red flags:**
- Paging on every anomaly flag.
- Using anomaly detection instead of defining an SLO.
- Running it on three days of data and trusting the seasonality.

**Interviewer follow-up:** *At 3 a.m., anomaly detection flags checkout volume 40% below baseline, while error rate and latency are perfect. Real or noise?*

**Answer:** Treat it as possibly real: perfect errors and latency with low volume is exactly the signature of a failure **in front of** the service, where requests never arrive (Front Door, DNS, a certificate on the public endpoint, a broken checkout page script, a large merchant whose integration broke). Check the edge logs and the synthetic checkout probe first. If those are healthy, check for a known event (a big merchant's planned maintenance, a bank holiday in a major market). A volume drop is one of the few signals that catches "nobody can reach us", so it deserves a look even at 3 a.m.

**Interviewer follow-up:** *Why does the anomaly query sometimes flag the first few hours after midnight every Sunday?*

**Answer:** Likely a seasonality or trend artefact: if the weekly pattern isn't detected (too little history, or the seasonality threshold isn't met), the model treats the normal Sunday dip as unusual. Check the detected baseline against a plain overlay of the last two Sundays. Fixes: more history, an explicit seasonality value (for 15-minute steps, a week is 672 points), or `'none'` trend if `'linefit'` is distorting the baseline.

---
## Incident command and operations

### Q35. Explain the incident command roles. How would you have run PulsePay's SEV1 war room?

**Short answer:** Borrowed from the **Incident Command System** (ICS) used by emergency services, the core roles are: the **incident commander** (IC), who coordinates, decides and delegates but does **not** debug; the **tech lead** (also called the ops lead), who directs the technical responders and is the only route for changes to production; the **communications lead**, who owns internal updates and the status page; the **scribe**, who keeps the timeline; and, for long SEV1s, an **executive liaison** who shields the room from executive questions. Subject-matter experts join when the tech lead asks for them. One person can hold several roles in a small incident; in a SEV1, separate them early. Authority comes from the **role**, not seniority: the CTO in the room is not the IC unless handed the role.

**Full answer:**

The analogy: a fire scene. One officer in charge, standing back with a radio, not holding a hose. Crews fight the fire. Someone talks to the press. Someone writes down what happened and when. The most senior officer who arrives later doesn't grab a hose either.

Month 6 at PulsePay: a payday SEV1 **card-network degradation**. From 17:48, acquirer 1's connection to card scheme B slowed and checkout technical success fell to 84%. Twenty-two people joined one call and nobody was in charge. Chandrakant ordered an unrelated rollback that made things worse, Vidya asked for an ETA every five minutes, and Sharad, the CTO, joined and questioned engineers directly, which pulled them off the problem each time. Nobody told Ashwini what was broken, so the status page stayed silent from the 17:52 page until **18:42, 50 minutes**, while merchants flooded support. Scheme B was finally routed to acquirer 2 at 18:58.

```mermaid
flowchart TB
  IC["Incident commander<br/>Sayali, coordinates and decides"]
  OPS["Tech lead<br/>Mandar, directs the responders"]
  COM["Communications lead<br/>Ashwini Kher"]
  SCR["Scribe<br/>Anjali, timeline and actions"]
  LIA["Executive liaison<br/>Chandrakant, shields the room"]
  R1["Responder<br/>payments-svc"]
  R2["Responder<br/>network and edge"]
  SP["Status page<br/>and merchant updates"]
  IC --> OPS
  IC --> COM
  IC --> SCR
  IC --> LIA
  OPS --> R1
  OPS --> R2
  COM --> SP
```

How you'd run it with roles:

| Time | What happens |
|---|---|
| Minute 0 | Anjali gets the fast-burn page and acknowledges it |
| Minute 3 | Anjali declares the incident with one command; the IC rotation is paged |
| Minutes 4–6 | Sayali takes IC, names Mandar tech lead, Ashwini Kher comms lead and Anjali scribe, and states the objective: restore card authorisations |
| By minute 10 | Ashwini posts the first status update from a template (Q36) |
| Every 30 minutes | Status update and IC checkpoint: what we know, what we're trying, what we need, next checkpoint |
| Mitigation | Mandar proposes routing scheme B to acquirer 2; the IC decides and announces |
| Close | Impact has ended; the scribe's timeline goes to the postmortem owner; the IC declares resolved |

**Handling Sharad.** Executives don't join the bridge by default. When the CTO turns up, the IC gives a 30-second summary and points him to the exec channel, where Ashwini posts every 15 minutes in a SEV1. Chandrakant, as **executive liaison**, shields the room from executive questions and carries decisions that need authority, such as calling the acquirer's account team. That keeps senior authority where it helps and removes the interruptions.

> 🔗 **Deep dive:** [Chapter 8 · Calm incident command and on-call](#sre-incident-command) tells the month 6 story and gives the full role cards. The Agentic SDLC track's [deployment, SRE and incident response chapter](#agentic-deploy-sre) applies the same roles to AI systems.

**What great candidates add:**
- **The IC doesn't touch a keyboard** for diagnosis. The moment the IC starts debugging, nobody is watching the whole incident: comms lapse, people duplicate work and decisions stall.
- **Explicit handovers**: "I'm handing IC to Sayali; current state is…; Sayali, please confirm." Long incidents rotate the IC every few hours to avoid exhaustion.

**Red flags:**
- "The most senior person runs the incident."
- An IC who is also the main debugger.
- No one assigned to customer communication.

**Interviewer follow-up:** *It's 3 a.m. You're the on-call, alone, and checkout is failing. Who's the IC?*

**Answer:** You are, until someone takes over. Declare the incident, page the IC rotation and the owning team, and in the meantime do the IC's most important jobs: mitigate if a known safe action exists (roll back the last deploy), and post a first status update or ask comms to. When the IC arrives, hand over explicitly with a summary, then become the scribe or a responder. Being alone doesn't remove the roles; it means one person holds them briefly.

**Interviewer follow-up:** *Two senior engineers disagree loudly about the fix in the middle of a SEV1. What does the IC do?*

**Answer:** Time-box it. Ask each for their proposal in one sentence, its risk, and how quickly you'd know if it worked. Prefer the option that's **reversible** and fastest to verify; if both are, try one with a clear check-in time ("we'll know in 5 minutes; if errors don't drop, we roll back and try the other"). The IC decides and says so on the call. Consensus is nice; a decision is required.

---

### Q36. How should a payments company communicate during an outage? What went wrong in month 6?

**Short answer:** Fast, honest, on a schedule, and in the customer's language. Post the **first update quickly** (PulsePay's policy: within 10 minutes of declaring a SEV1, then every 30 minutes) even if all you can say is "we're investigating failed card payments"; say **what customers experience**, not internal causes; always give the **time of the next update**, and keep that promise even when there's no news; post from pre-approved templates so updates don't wait for legal; and finish with a clear "resolved" and a follow-up summary. In month 6, the status page was silent for **50 minutes** (from the 17:52 page to 18:42) because nobody told Ashwini what was broken, the wording needed approval from three people, and engineers didn't want to post until they knew the root cause.

**Full answer:**

The analogy: a delayed train. Passengers forgive the delay far more readily than silence. "We're held at a signal; next update in 10 minutes" calms a carriage. Ten minutes of nothing fills Twitter.

Ashwini Kher, who leads customer communications and the status page, rebuilt the process after month 6:

```mermaid
sequenceDiagram
  participant IC as Incident commander
  participant CL as Comms lead Ashwini
  participant SP as Status page
  participant M as Merchants and support
  IC->>CL: SEV1 declared, card payments failing for card scheme B
  CL->>CL: Pick the pre-approved template
  CL->>SP: Investigating, with impact and next update time
  SP-->>M: Email and webhook to subscribers
  loop Every 30 minutes until resolved
    IC->>CL: Current impact and mitigation status
    CL->>SP: Update, even if no change
  end
  IC->>CL: Impact ended
  CL->>SP: Resolved, with summary and postmortem promise
```

A first-update template (illustrative wording):

```text
Investigating: card payments partly failing
Since 17:48 UK time, some card payments on one card scheme through PulsePay
checkout are failing. Payment links, payouts and other card schemes are working
normally. Our engineers are working on it. Next update by 18:35 UK time.
```

The rules behind it:

| Rule | Why |
|---|---|
| Name the **affected component** (card checkout, payment links, payouts, dashboard) | Merchants need to know whether to switch payment methods or wait |
| Describe **impact**, not cause | Early causes are often wrong; impact is what merchants act on |
| Always state the **next update time** | It stops support tickets and refresh-hammering |
| Pre-approved templates | Removes the approval bottleneck that caused month 6's silence |

**Automation, carefully.** PulsePay's burn-rate pages now **draft** a status page incident in the "investigating" state automatically; the comms lead publishes it after a 30-second check. Fully automatic publishing risks posting about a false alarm, and fully manual publishing risks another 50-minute silence.

**What great candidates add:**
- Payments have extra audiences: large merchants' account managers, the card networks and possibly regulators. The severity matrix should say who calls whom; regulatory notifications have their own clocks and content rules, so compliance owns them, not the status page.
- **Internal comms** matter as much as external: a short update in the company-wide channel every 30 minutes stops 50 people messaging the responders.

**Red flags:**
- "We don't post until we know the root cause."
- Status updates written by the engineer who's debugging.
- "All systems operational" during a partial outage, because only one card scheme is affected.

**Interviewer follow-up:** *It's 3 a.m., 25 minutes into a SEV1, and you still don't know what's wrong. The next update is due. What do you post?*

**Answer:** The truth, with the next time: "We're still investigating failed card payments on one card scheme. Other payment methods are working. Merchants may want to suggest alternative payment methods to customers for now. Next update by 03:30 UTC." An update with no new facts still tells merchants you're on it and helps them act. Silence tells them you've forgotten them.

**Interviewer follow-up:** *Legal insists on approving every status update. How do you handle it?*

**Answer:** Agree the **templates** with legal in advance, not during the incident. Pre-approved wording for investigating, identified, monitoring and resolved, with fill-in fields for component, impact and times, means the comms lead can publish without a review loop. Anything outside the templates (a data breach, regulatory language, naming a partner) escalates to legal, with a named on-call contact and a response target. Approval loops were part of month 6's 50 minutes of silence.

---

### Q37. What is toil, how do you measure it, and how did PulsePay reduce it?

**Short answer:** **Toil** is operational work that is **manual, repetitive, automatable, tactical, with no enduring value, and that grows linearly** as the service grows (the Google SRE book's definition, in general terms). It isn't "work I dislike": a design review is overhead, not toil; a novel incident is not toil either. Google's guidance is to keep toil **under about 50%** of an SRE's time. Measure it by tagging time and tickets, rank it by frequency × time × risk, and eliminate the top items with automation, self-service, or by fixing the cause. At PulsePay, the biggest toil was manual dead-letter replays, restarting stuck workers, hand-renewing certificates and triaging 400 alerts a night.

**Full answer:**

The analogy: toil is bailing water out of a leaky boat. It's necessary right now, it's the same every time, it never makes the boat better, and the bigger the boat, the more bailing. The engineering answer is to fix the hull.

Anjali Wagh's on-call week in month 6, before the toil programme (illustrative split of on-call hours):

```mermaid
pie showData
  title Anjali's on-call hours in one week, before
  "Triaging noisy alerts" : 14
  "Replaying dead-lettered payouts by hand" : 9
  "Restarting stuck payout-worker pods" : 5
  "Webhook re-sends for merchants" : 4
  "Real incidents" : 6
  "Engineering work" : 2
```

Of 40 hours, 32 were toil and only 2 were engineering. The test for each item:

| Task | Manual? | Repetitive? | Automatable? | Enduring value? | Grows with scale? | Toil? |
|---|---|---|---|---|---|---|
| Triaging noisy alerts | Yes | Yes | Yes (fix the alerts) | No | Yes | **Yes** |
| Replaying DLQ payouts | Yes | Yes | Yes, with guards | No | Yes | **Yes** |
| Renewing the bank connector certificate | Yes | Yes, yearly | Yes (Key Vault auto-rotation) | No | Yes | **Yes** |
| Designing the SLO policy | Yes | No | No | Yes | No | No |

What PulsePay did, ranked by hours saved:

1. **Alerts.** The burn-rate alerting work (Q23 and Q24) removed most of the 14 hours.
2. **Dead-letter replays.** A self-service replay tool for the payments team, with rate limits, idempotency checks and an audit log, replaced hand-run scripts.
3. **Stuck workers.** The root cause was a missing timeout on the bank connector call that left consumers hanging; adding it removed the restarts entirely, which beats automating them.
4. **Certificates.** Moved to Key Vault with automatic renewal and an expiry alert 30 days out, which also prevents the 02:40 page from Tier 1's war story.

> 🔗 **Deep dive:** the Messaging track covers [the retry and dead-letter patterns](#messaging-failures) that safe replay automation depends on. [Chapter 8](#sre-incident-command) covers on-call health, and [Chapter 9](#sre-postmortems-chaos) covers turning postmortem actions into toil reduction.

**What great candidates add:**
- **Fix the cause before automating the symptom.** Automating pod restarts would have hidden the missing timeout; removing the cause removed the toil and a reliability risk.
- Automation is software: it needs tests, owners, rate limits and a kill switch. A bad automated replay can do more damage in a minute than a human in a week.

**Red flags:**
- Calling all operational work toil.
- Automating a broken process instead of fixing it.
- No measurement, just a feeling.

**Interviewer follow-up:** *It's 3 a.m. The new automatic dead-letter replay is resubmitting the same 200 payouts in a loop, and the bank connector is rate-limiting PulsePay. What happened, and what do you do?*

**Answer:** The automation is replaying **poison** messages, ones that will never succeed, so each replay fails, dead-letters again and is replayed again. Tonight: hit the automation's kill switch (if it doesn't have one, disable its trigger), and confirm the bank connector recovers. Tomorrow: the replay must classify failures (only replay transient ones), cap attempts per message, rate-limit itself and rely on idempotency so a payout is never sent twice. The Messaging track's [why "just retry" turns into an infinite loop](#messaging-failures/h-why-just-retry-turns-into-an-infinite-loop) is exactly this.

**Interviewer follow-up:** *Vidya asks why she should give up feature time for toil reduction. What do you say?*

**Answer:** Show the numbers: on-call hours spent on toil, the incidents toil caused or slowed (the expired certificate, the missed page), and the trend as traffic grows, because toil scales with the business and engineers don't. Then make a specific offer: one sprint of toil work removes about 20 hours a week of on-call toil, which returns that time to features and lowers the risk of the incidents that freeze her releases under the error budget policy. Toil reduction protects her release speed.

---

### Q38. What makes a good runbook, and how far should you automate it?

**Short answer:** A good runbook is **linked from the alert**, starts with **what the alert means for users**, gives **copy-paste diagnosis steps** (KQL queries, dashboards), lists **safe mitigations** in order with how to verify each, says **when to escalate and to whom**, and has an **owner and a review date**. It's tested in GameDays, not just written. Automate in stages: first the diagnosis (queries that run and summarise themselves), then the safe, reversible, frequent mitigations, with a human approving anything that writes. AI-assisted operations tools such as the **Azure SRE Agent** (GA since March 2026) can help run diagnostics and propose steps; keep a human in the loop for actions, and check the current docs for its capabilities.

**Full answer:**

The analogy: a pilot's checklist for an engine fire. It's short, it's in the order you need it, it tells you how to confirm each step worked, and it's practised in the simulator, not first read during the fire.

The PulsePay runbook template, for the checkout fast-burn alert:

```text
Runbook: CheckoutFastBurn                    Owner: Payments SRE   Review by: month 9
What it means: checkout is failing fast enough to spend 2% of the monthly
  error budget in an hour. Merchants' customers cannot pay.
1. Declare: if burn is still over 14.4 after 5 minutes, declare SEV2 or SEV1.
2. Diagnose (copy-paste):
   a. Failing checkouts by dependency: KQL link "checkout-failures-by-dependency"
   b. Recent deploys and config changes: deployment history link
   c. Errors by card scheme and region: Grafana "Checkout RED" dashboard
3. Mitigate, in order:
   a. Deploy or config change in the last 2 hours? Roll it back. Verify: burn under 6 in 10 minutes.
   b. One card scheme failing? Route it to the secondary acquirer. Verify: scheme success rate.
   c. fraud-svc failing? Switch to the cached rule fallback. Verify: fraud-svc errors stop.
4. Escalate: no improvement in 20 minutes, page Payments engineering lead.
5. Communicate: the comms lead posts from the "card checkout" template.
```

```mermaid
flowchart LR
  A["Alert fires<br/>with runbook link"] --> B["Automated diagnosis<br/>queries run, summary posted"]
  B --> C{"Known pattern<br/>with a safe fix?"}
  C -->|"Yes"| D["Proposed mitigation<br/>human approves"]
  C -->|"No"| E["Human investigates<br/>with runbook steps"]
  D --> F["Verify on the SLI<br/>burn rate falling?"]
  E --> F
  F --> G["Update the runbook<br/>after the incident"]
```

**How far to automate.** A useful ladder:

| Level | Example at PulsePay | Who acts |
|---|---|---|
| 1. Written steps | The text above | Human |
| 2. Linked queries and dashboards | One-click KQL and Grafana links | Human |
| 3. Automated diagnosis | The alert posts the top failing dependency and recent deploys into the incident channel | Machine, read-only |
| 4. One-click mitigation | "Roll back the last `checkout-api` release" button with approval | Human approves, machine acts |
| 5. Automatic mitigation | Automatic canary rollback when the canary's burn rate spikes | Machine, within strict limits |

Level 5 is right only for actions that are **safe, reversible, frequent and well understood**, such as rolling back a canary. Routing a card scheme to another acquirer has commercial consequences, so it stays at level 4.

**AI assistance, hedged.** The Azure SRE Agent reached general availability in March 2026 (some Learn pages may still say preview; check the current docs). Used well, it's a level-3 tool: it runs diagnostic queries, correlates recent changes and drafts a summary. Give it a scoped, read-only identity by default, and have a human approve and log every action it proposes.

**What great candidates add:**
- Every runbook step must say **how to verify** it worked, on the SLI, not on a pod status. "Restart the pods" without "then check the burn rate falls" invites cargo-cult fixes.
- Runbooks rot. Tie each to an owner and a review date, test them in GameDays ([Chapter 9](#sre-postmortems-chaos)), and update them after every incident that used them. A runbook that references a renamed resource is worse than none.

**Red flags:**
- Runbooks that say "investigate the issue".
- Automated mitigations with no kill switch or audit trail.
- Letting an AI agent take write actions in production with broad permissions and no approval.

**Interviewer follow-up:** *It's 3 a.m. You follow the runbook, and step 3a says to roll back with a pipeline that was renamed last month. What do you do?*

**Answer:** Use judgement: the intent is clear (roll back the last release), so find the current pipeline or use the deployment tool's history directly, and say what you did in the incident channel so the scribe records it. Don't stop the incident to fix the document. After the incident, update the runbook, and add a check that catches it next time, such as a CI step that validates every link in the runbooks, or a quarterly runbook drill.

**Interviewer follow-up:** *Sharad asks whether the SRE Agent can handle the 3 a.m. pages so Anjali can sleep. What do you say?*

**Answer:** It can take a share of the work, not the responsibility. Let it run diagnosis automatically on every page and post a summary, which shortens Anjali's time to understand the problem. For well-understood, low-risk patterns, it could propose a mitigation for one-click approval. But a human still owns the decision for anything that changes production or affects merchants, at least until it has a track record on PulsePay's own incidents. The bigger win for Anjali's sleep is the work already done: fewer, better alerts and less toil.

---

## Rapid-fire round

| Question | One-line answer |
|---|---|
| Head sampling decides when? | At the root span, before anything is known about errors or latency. |
| Tail sampling needs what to scale? | A load-balancing exporter routing by trace ID to a second Collector tier. |
| Keep SLO counts exact with sampling? | Compute RED metrics before sampling (in-process or `spanmetrics`). |
| Biggest tail-sampling 3 a.m. risk? | A retry storm makes every trace an error, so cap the error policy. |
| Where does trace context travel on Service Bus? | In the message's application properties. |
| Batch consumer: parent or links? | Links, one per message (default cap 128 per span). |
| Untrusted incoming `traceparent`? | New root trace plus a span link. |
| Series count formula? | Product of each label's distinct values (times buckets for histograms). |
| `MerchantId` as a metric label? | Never; use spans and logs, or a bounded tier label. |
| Exemplar? | A sample trace ID on a metric point, not a label. |
| Burn rate formula? | Error rate ÷ (1 − SLO). |
| Why 14.4? | 2% of a 30-day budget in 1 hour: 0.02 × 720 ÷ 1. |
| Page rules for 99.9%? | 14.4 over 1 h and 5 m; 6 over 6 h and 30 m. |
| Ticket rule? | Burn 1 over 3 d and 6 h (10% of budget). |
| A 2% error rate on checkout is burn rate? | 20: the month's budget gone in about 36 hours. |
| Low-traffic SLO tools? | Synthetic traffic, longer windows, grouping, minimum counts, count-based alerts. |
| Error budget policy needs? | Thresholds, actions, exceptions path, signatures, quarterly review. |
| Four serial 99.95% dependencies? | About 99.80%. |
| Log Analytics plans? | Analytics, Basic (30 days interactive, billed per query), Auxiliary / Lake. |
| Table moved to Auxiliary? | Its alerts stop. |
| Plan switches? | Once per table per week. |
| DCR transformation starts from? | The virtual table `source`. |
| Daily cap in production? | No: it blinds you during incidents. |
| Find the bill's growth? | `Usage` by `DataType`, then `_BilledSize` by service and level. |
| Managed Prometheus retention? | 18 months, in an Azure Monitor workspace. |
| Managed Grafana tier? | Standard; Essential deprecated, fully by 31 March 2027. |
| Default KQL join kind? | `innerunique`, so write the kind explicitly. |
| `make-series` gap value? | 0 by default; `double(null)` before `series_fill_*`. |
| `make-series` size limit? | 2²⁰ values per series. |
| `series_decompose_anomalies` returns? | Flag (+1, −1, 0), score and baseline. |
| Does the IC debug? | No. |
| First SEV1 status update? | Within 10 minutes of declaring it, then every 30 minutes, always with the next update time. |
| Toil cap? | Under about 50% of SRE time. |
| Runbook must include? | Meaning, diagnosis, safe mitigations with verification, escalation, owner and review date. |
| Azure SRE Agent? | GA March 2026; use for diagnosis, human approves actions; check the current docs. |

## Where to go next

- [Tier 1](#sre-interview-tier1): signals, structured logging, metric types, traces, `traceparent`, the OpenTelemetry API, SDK and Collector, SLOs, percentiles, KQL basics and alerting basics.
- [Tier 3](#sre-interview-tier3): multi-region observability, chaos engineering and live outage forensics.
- [The PulsePay story](#sre-story) and [the SRE and KQL cheat sheet](#sre-cheatsheet).
- Chapters: [OpenTelemetry end to end](#sre-otel), [tracing across async boundaries](#sre-async-tracing), [SLIs, SLOs and error budgets](#sre-slos), [burn-rate alerting](#sre-burn-rate), [Azure Monitor architecture and cost](#sre-azure-monitor), [KQL for production forensics](#sre-kql), [incident command](#sre-incident-command), [postmortems and chaos](#sre-postmortems-chaos).
- Related tracks: [Services: observability](#services-observability), [Messaging: poison messages and DLQs](#messaging-failures), [Messaging: operations](#messaging-operations), [Kubernetes: autoscaling](#k8s-autoscaling), [Azure: composite SLAs](#az-bcdr), [Azure: operations baseline](#az-ops-hybrid), [Design Patterns: resilience](#dp-resilience), [EA: FinOps](#ea-finops), [LLMOps: telemetry](#llmops-telemetry).

## Sources

- Google, *The Site Reliability Workbook*, "Alerting on SLOs" (multi-window, multi-burn-rate table): https://sre.google/workbook/alerting-on-slos/
- Google, *Site Reliability Engineering* (in general terms: eliminating toil, being on call, managing incidents): https://sre.google/sre-book/table-of-contents/
- OpenTelemetry sampling concepts: https://opentelemetry.io/docs/concepts/sampling/
- OpenTelemetry Collector contrib, tail sampling processor and load-balancing exporter: https://github.com/open-telemetry/opentelemetry-collector-contrib
- OpenTelemetry trace API, links and span limits: https://opentelemetry.io/docs/specs/otel/trace/api/ and https://opentelemetry.io/docs/specs/otel/trace/sdk/
- OpenTelemetry messaging semantic conventions: https://opentelemetry.io/docs/specs/semconv/messaging/
- OpenTelemetry metrics data model and exemplars: https://opentelemetry.io/docs/specs/otel/metrics/data-model/
- Enable OpenTelemetry in Application Insights (Microsoft OpenTelemetry Distro and Azure Monitor Distro): https://learn.microsoft.com/en-us/azure/azure-monitor/app/opentelemetry-enable
- Log Analytics table plans: https://learn.microsoft.com/en-us/azure/azure-monitor/logs/logs-table-plans
- Data collection transformations: https://learn.microsoft.com/en-us/azure/azure-monitor/essentials/data-collection-transformations
- Azure Monitor pricing (check current plans and tiers): https://azure.microsoft.com/pricing/details/monitor/
- Azure Monitor managed service for Prometheus: https://learn.microsoft.com/azure/azure-monitor/metrics/prometheus-metrics-overview
- Azure Managed Grafana overview and tiers: https://learn.microsoft.com/azure/managed-grafana/overview
- Introducing Azure Managed Grafana 12: https://techcommunity.microsoft.com/blog/azureobservabilityblog/introducing-azure-managed-grafana-12/4500673
- Azure Workbooks overview: https://learn.microsoft.com/azure/azure-monitor/visualize/workbooks-overview
- Kusto `make-series`: https://learn.microsoft.com/en-us/kusto/query/make-series-operator
- Kusto `series_decompose_anomalies`: https://learn.microsoft.com/en-us/kusto/query/series-decompose-anomalies-function
- Kusto `join` operator and join kinds: https://learn.microsoft.com/en-us/kusto/query/join-operator
- Azure SRE Agent general availability: https://techcommunity.microsoft.com/blog/appsonazureblog/announcing-general-availability-for-the-azure-sre-agent/4500682
- FEMA, National Incident Management System and the Incident Command System (background for incident roles): https://www.fema.gov/emergency-managers/nims
