---
title: Interview bank · Tier 2, sampling, burn rates, cardinality, cost and incident command
track: Observability and SRE
date: 2026-12-02
summary: Twenty-two practical observability and SRE questions. They cover head vs tail sampling, tail sampling at scale, passing trace context through Service Bus and span links, the cardinality trap, exemplars, burn-rate maths, multi-window alerts, SLOs for low traffic and combined SLOs, error budget policies, Log Analytics table plans, DCR transformations, cost investigations, managed Prometheus, Grafana vs Workbooks, KQL joins, make-series and anomaly detection, incident command roles, status updates, toil and runbooks. Each has a PulsePay answer and follow-up questions set at 3 a.m.
---

"Can we also see it for each merchant?" asks Divya. "It's only one more label." It's a small wish, and she asks nicely.

In most of the twenty-two questions on this page, somebody wishes for something small. Practise them, and you can say what it costs before the bill says it.

## Learning objectives

After reading this page, you'll be able to:

- Choose a sampling method and keep traces connected through queues
- Explain the cardinality trap and burn-rate alerting
- Set SLOs and error budget policies for harder cases
- Control Azure Monitor cost with table plans and transformations
- Describe incident roles, status updates and toil

## In short

This is part 2 of the Observability and SRE interview bank: **Q17–Q38**. Tier 1 asked "do you know what the signals, SLOs and basic queries are?"
Tier 2 asks a harder question. **Can you run observability and on-call for a real platform, at a cost the business accepts, without exhausting the people?**
These questions test senior engineers. They show if you have run a system at 3 a.m., or have only built dashboards.

The questions cover:

- **sampling and trace continuity:** head vs tail sampling, tail sampling at scale, passing context through Service Bus, and span links;
- **metrics at scale:** the cardinality trap and exemplars;
- **SLO engineering:** burn-rate maths, multi-window alerts, SLOs for low traffic, error budget policies and combined SLOs;
- **Azure Monitor cost and platform:** Log Analytics table plans, DCR transformations, a cost investigation, managed Prometheus, and Grafana vs Workbooks;
- **KQL beyond the basics:** joins, `make-series` and anomaly (unusual value) detection;
- **incident command and operations:** ICS roles, status updates, toil and runbooks.

> **Aha!** In Tier 2, every good answer names **a trade-off** and **a failure mode**. The trade-off is what you give up: sampled traces, a less detailed metric, a slower query, a later alert. The failure mode is what hurts at 3 a.m. when you get it wrong: the trace you needed was dropped, the alert stopped when the table moved, the war room had no leader. "We use tail sampling" scores little. This scores well: "We tail-sample in a second Collector layer keyed by trace ID. We keep every error and every trace over 800 ms. We limit the rate of the error policy, so a retry storm cannot make the gateway run out of memory."

## How to use this tier

### How answers are scored

| What they score | What it sounds like when you do it well |
|---|---|
| **Trade-off thinking** | You say what each choice costs: data, money, delay, people's sleep. |
| **Maths under pressure** | You do burn-rate, budget and cardinality sums out loud, with the right units. |
| **Honest about failure** | You describe what breaks at 3 a.m., in the order it breaks. |
| **Platform depth** | You know the Collector, Azure Monitor, Log Analytics plans, DCRs, managed Prometheus and Grafana, and you say "check this" about things that change often. |
| **People and process** | You treat incident command, updates and toil as engineering problems, not as "soft skills". |

### The answer framework

The same five steps as [Tier 1](#sre-interview-tier1), with a cost and a failure at every step:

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

**Where PulsePay is now.** The checkout SLO is **99.9% per 30 days with p99 under 800 ms**. The payouts SLO is **99.5% completed within 15 minutes**. Telemetry goes through Manoj's OpenTelemetry Collector into `appi-pulsepay` and `law-pulsepay-prod`. Prometheus metrics are in `amw-pulsepay` and dashboards in `amg-pulsepay`.

Still broken:

- a trace bill that jumped (week 3);
- a payout lost at the `payouts` queue (month 1);
- Divya against Pankaj (month 2);
- Anjali's 400 alerts a night (month 3);
- Seema's bill that became three times bigger (month 4);
- 50 minutes of silence on the status page during a SEV1 (month 6).

> **Try this yourself:** for each question, answer the 3 a.m. follow-ups first, before you read the full answer. If you can answer the follow-ups, you know the topic.

---

## Sampling and trace continuity

### Q17. Head sampling vs tail sampling: how do they differ, and which would you use at PulsePay?

> **The idea:** The difference is when you decide what to keep. Deciding at the start is cheap but blind, while deciding at the end can keep every error and slow trace.

**Short answer:** **Head sampling** decides at the **start** of a trace. It usually turns the trace ID into a number and compares it with a ratio (`ParentBased(TraceIdRatioBased(0.1))` keeps 10%). It is cheap and needs no memory of the trace. It gives the same answer in every service.

But it is **blind**: it keeps only 10% of errors and 10% of slow requests, which are the traces you most need. **Tail sampling** decides **after** the trace has finished, in the Collector. So it can keep every error and every slow trace, and a small share of the rest.

It is smarter, but it must hold data, uses much memory and is harder to scale.

PulsePay uses both: light head sampling where the volume is extreme, tail sampling in a Collector gateway, and RED metrics calculated **before** any sampling, so counts stay exact.

**Full answer:**

The comparison: head sampling is like a newspaper choosing which stories to cover before anything has happened, by throwing a die. Tail sampling is like choosing which stories to print at the end of the day, when you know which ones mattered.

"We keep one trace in ten, and we pay a tenth," says Seema. "What's wrong with that?"

"You also keep one error in ten," says the candidate. "And the merchant always calls about one of the other nine."

Week 3 at PulsePay was the worst of both. There were three tracing SDKs: the classic Application Insights 2.x SDK, a Jaeger client in `payments-svc` and OpenCensus in `fraud-svc`. There was **100% sampling** everywhere, and no consistent passing of context.

Data sent in rose to 4.6 times the normal level, until the workspace's daily cap stopped it at 22:41 on Tuesday. Yet traces were still **missing**. Each SDK started its own traces, so one checkout became three pieces, and nobody could follow a request from start to end.

Sampling everything did not make the system observable; it only made it expensive.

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

This is the standard head sampling setup, using environment variables that any OpenTelemetry SDK reads:

```bash
OTEL_TRACES_SAMPLER=parentbased_traceidratio
OTEL_TRACES_SAMPLER_ARG=0.25
```

The Azure Monitor and Microsoft distros also have their own sampling settings (a fixed ratio, and in newer versions a limit of traces per second). Check the current docs for the setting names in your language.

**Keep metrics unsampled.** This is the key design choice: calculate RED metrics from spans **before** sampling. Do it either inside the program (the HTTP instrumentation records `http.server.request.duration` for every request) or with the Collector's `spanmetrics` connector placed before the sampler. Then the SLO is exact, and sampling only affects which single traces you can open.

> 🔗 **Deep dive:** the Services track introduces [why you can't keep everything](#services-observability/h-sampling-you-can-t-keep-everything). [Chapter 2](#sre-otel) builds PulsePay's sampling pipeline.

**What great candidates add:**
- `ParentBased` is what makes head sampling consistent: every later service follows the decision of the first one, so you never get half a trace. Without it, each service throws its own die and you get pieces. That is what three SDKs did in week 3.
- Sampling changes how you count. In Application Insights, kept records carry an `ItemCount` weight, so queries must use `sum(ItemCount)`, not `count()`. Check pipelines that sample before Azure Monitor: does the weight get through?

**Red flags:**
- "We sample 100% so we never miss anything." (You still miss things, and you pay for all of it.)
- Head sampling at 1% with no way to keep errors, and then wondering why no failed checkout has a trace.
- Computing error rates from sampled traces without re-weighting.

**Interviewer follow-up:** *It's 3 a.m. A merchant reports one particular failed payment, with a time. You search for its trace and it isn't there. Why, and how do you stop that happening again?*

**Answer:** With head sampling at 25%, there is a 75% chance the trace was never recorded. With tail sampling, the error rule should have kept it, so its absence suggests a broken trace (context lost at one step) or a dropped batch.

Tonight: use the logs. They are not sampled at Warning level and above, and they carry the trace ID. Also use `AppRequests` if that row survived.
For the future: tail-sample with an "always keep errors" rule. Make sure every log line carries the trace ID. Record a business value such as `payment.id` as a span attribute, so you can find the trace with what the merchant gives you.

**Interviewer follow-up:** *A partner calls PulsePay's API with `traceparent` flags set to `01` on every request. Does that force you to keep 100% of their traces?*

**Answer:** Only if you let it. By default, `ParentBased` follows the sampled flag of a **remote** parent. At the public edge (`merchant-api`, behind API Management), set the sampler for remote parents to use your own ratio.

Or start a new root trace and record the partner's context as a span link. Inside PulsePay, follow the flag. From the internet, treat it as a suggestion.

---

### Q18. How do you run tail sampling at scale on AKS, and what goes wrong?

> **The idea:** A sampler can only judge a whole trace if it sees all of its spans. So you first send spans with the same trace ID to the same place.

**Short answer:** Run **two layers of Collectors**. The first layer (agents, or a gateway that holds no state) receives spans and passes them on with the **load-balancing exporter**, which chooses the target by **trace ID**.

So every span of a trace reaches the same instance. The second layer runs the **`tail_sampling` processor**. It holds each trace for a `decision_wait` (say 10 seconds), applies rules (keep errors, keep slow traces, keep a random share) and sends on what is kept.

What goes wrong:

- it runs out of memory during traffic spikes;
- traces are split when the second layer changes size;
- late spans arrive after the decision;
- an "always keep errors" rule keeps **everything** during a retry storm.

The comparison: a post sorting office. The first room only reads the address code (trace ID) and puts each letter in the right sack. The second room opens each sack after the day's post for that address has arrived, and decides what to keep.

If the first room ever sends letters for one address to two different rooms, nobody sees the whole picture.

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

The layer-2 processor (shape only; check the current Collector contrib docs for the exact field names in your version):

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

**Sizing, with illustrative numbers.**

- At the daytime peak, PulsePay creates about 1,200 traces a second. At 18 spans per trace, that is about 21,600 spans a second.
- With a `decision_wait` of 10 seconds, about 216,000 spans are held at once.
- At about 2 KB per held span in memory, the whole layer needs about 430 MB. That is about 110 MB on each of the four `otel-sampler` replicas.
- Manoj gives each replica a memory limit of 1 GiB, so an hour with ten times more errors still fits. `memory_limiter` is set, so a Collector drops load instead of being OOM-killed.
- The rules keep about 2.5% of traces: 26.5 GB of spans a day instead of 864 GB.

**What goes wrong, in the order it usually happens:**

| Failure | What you see | Mitigation |
|---|---|---|
| Retry storm: every trace is an error | The error rule keeps 100%; memory and data sent out grow very fast | Put a rate limit on the error rule (a composite or rate-limiting rule), and alert on the Collector's metrics for dropped spans |
| Layer 2 adds replicas or a pod restarts | The hash ring (the map of which instance gets which trace) changes, so traces in progress split across two instances, and each decides with half a trace | Change the size of layer 2 carefully (not every minute based on CPU), accept a short problem, and use a stable way to find instances (a headless Service for the StatefulSet) |
| Late spans | `payout-worker` spans arrive 2 minutes after the API spans, after the decision | Keep queue steps as separate traces joined by span links, so each trace finishes quickly; newer versions can remember recent decisions (check the docs) |
| One huge trace | A batch job creates a trace with 500,000 spans | Split it with links; limit spans per trace at the source |

**What great candidates add:**
- The Collector's own telemetry is part of the SLO for observability. Refused spans, dropped spans, queue size and send failures should all have alerts that go to the platform team, not to the service's on-call engineer.
- Set `decision_wait` from real data: first measure how long your traces take to finish. Too short splits slow traces; too long wastes memory.

**Red flags:**
- Tail sampling in a single Deployment with a simple round-robin Service (each request to the next instance) in front.
- Scaling the sampling layer quickly up and down based on CPU.
- No limit on the "keep errors" policy.

**Interviewer follow-up:** *At 3 a.m., during an incident, one layer-2 Collector restarts. What have you lost, and does it matter?*

**Answer:** You have lost the traces it was holding: about a quarter of the last `decision_wait` (around 10 seconds) of traces, because it is one of four replicas. You also lose the traces split by the ring change for a minute or so.

For debugging, that is fine: you have thousands of other error traces from the same incident. For SLOs, it does not matter at all **if** RED metrics are calculated before sampling. It only matters if someone uses traces to count things, which is a design mistake to fix after the incident.

**Interviewer follow-up:** *Why not just send 100% of spans to Application Insights and let it sample?*

**Answer:** You can, and for a smaller system it is simpler. The costs are network traffic out of the cluster and ingestion of everything. You also lose control over *which* traces are kept: sampling at ingestion usually cannot see whole traces, so it cannot keep all errors and slow requests.

At PulsePay's volume, week 3's trace bill was the reason for a Collector layer. It throws away the boring 97% of span data before it leaves the cluster.

---

### Q19. A payout disappears between the API, Service Bus, a worker and SQL. How do you make the trace survive the queue?

> **The idea:** A queue breaks the chain unless the message carries the context. The sender writes it into the message, and the receiver reads it back.

**Short answer:** The trace context must travel **inside the message**. The producer (sender) puts `traceparent` (and `tracestate`) into the message's **application properties** and records a **producer** span. The consumer (receiver) reads that context and starts a **consumer** span.

That span either has the producer as its parent, or (for batches and long delays) **links** to it. The Azure SDK for Service Bus does much of this for you with its built-in tracing. It adds a `Diagnostic-Id` property in W3C format (check the current docs for the property names and the OpenTelemetry setting your SDK version needs).

Traces break when something in between copies the body but drops the properties: a custom wrapper, a forwarding function, or a dead-letter replay tool.

**Full answer:**

The comparison: a parcel's tracking number must be printed **on the parcel**, not kept on the sender's desk. If someone repacks the parcel into a new box and forgets to copy the label, the tracking history ends at that depot.

"Every service has traces," says Pankaj. "So why can't anybody show me my payout?"

"You have all the pieces," says the candidate. "But no piece says which parcel it belongs to."

Month 1 at PulsePay: a florist chain's payout of £18,420 was accepted by `merchant-api` but never reached the bank. Every service had tracing, but no trace went further than one step. There were four breaks:

1. The browser's CORS rule blocked `traceparent`, so traces started at the API.
2. The outbox row in `payments-svc` (a table of messages waiting to be sent) stored no trace context. So the relay that sends them used a new trace that it starts every two seconds.
3. `payout-worker`, a Python service, called `receive_messages(max_message_count=50)` in its own loop. It wrapped the whole batch in one span and never read `Diagnostic-Id`.
4. The worker's warning log line had no payout ID and no trace ID.

A later check of every service-to-service link found 41 broken trace links across PulsePay's 40 services.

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

Doing it by hand, for code that the SDK does not cover (shape only):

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
- Check that the consumer's **library** has instrumentation, not only the producer's. The Azure SDKs create spans under their own `ActivitySource` names. You must add these to the OpenTelemetry tracer provider (`AddSource("Azure.*")` in .NET), and in some versions also turn on a feature switch.
- Every forwarding step is a risk: Logic Apps, Azure Functions with custom bindings, a script that sends dead letters again. Test context passing in CI with a contract test that sends a message through the real path and checks that the trace ID arrives.

**Red flags:**
- "Service Bus doesn't support tracing."
- Putting the trace ID in the message body as a business field instead of using the standard properties.
- Making one parent-child trace that covers a payout scheduled 3 days later.

**Interviewer follow-up:** *It's 3 a.m. You replay 5,000 dead-lettered payouts after fixing a bug. Should the replayed messages rejoin their original traces?*

**Answer:** No, not as children. The original traces finished hours ago. Adding spans to them makes them confusing, and with tail sampling they are judged as new, partial traces anyway.

Start a **new** trace for the replay job. Give the processing of each replayed message a **link** to its original context (from the properties of the dead-lettered message). Add an attribute such as `pulsepay.replay=true`.

Make sure the replay tool **copies the application properties**, or the links will be empty too. And replay slowly: 5,000 payouts at once can go over the limits of the bank connector.

**Interviewer follow-up:** *The trace shows the message was sent, and the worker's span starts 14 minutes later. Is the worker slow?*

**Answer:** Not necessarily. The gap is **queue time**: the message waited in `payouts` for a worker. Look at the queue's active message count and the age of the oldest message at that time, and at the worker's number of replicas and processing speed.

A 14-minute wait with a healthy worker points to one of two things. One is too few consumers (a KEDA scaler with a limit set too low, see [Kubernetes autoscaling](#k8s-autoscaling)). The other is a lock on a session. Record the time the message entered the queue as a span attribute (the `messaging` attributes include it).

Then the wait shows on the span itself, not as a mystery gap.

---

### Q20. What is a span link, and when do you use one instead of a parent?

"50 messages in one batch," says Kiran. "Which one is the parent?"

"The first one," says the candidate.

"Why?"

"Because it was first." The candidate has to laugh. "All right. None of them. The batch gets 50 links."

> **The idea:** A span can have only one parent. A link records a relationship when there are many causes, or when the cause is far away in time.

**Short answer:** A **span link** connects a span to another span **without** making it the parent. A span has at most one parent, but it can have many links. Use links when:

- one operation is caused by **many** others (a consumer processes a batch of 50 messages from 50 different traces);
- the cause is far away in time (a payout scheduled for tomorrow);
- you start a new trace on purpose but want to remember where the request came from. Examples are a public API call with a `traceparent` you do not trust, or a dead-letter replay.

Parents build a tree; links connect trees.

**Full answer:**

The comparison: a parent is your birth certificate: one mother, one record. Links are the references on a job application: several people who explain how you got here, without being your parents.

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

When PulsePay uses each one:

| Situation | Parent or link | Why |
|---|---|---|
| HTTP call from `checkout-api` to `payments-svc` | Parent | One cause, same request, milliseconds apart |
| `payout-worker` processes one message within seconds | Parent | One cause; a single end-to-end trace is easier to read |
| `payout-worker` processes a batch of 50 | Links | 50 causes; choosing any one as parent would be random and misleading |
| Public API call with an incoming `traceparent` from a merchant | New root plus a link | Do not let outsiders control your traces, but keep the reference |
| Dead-letter replay | New root plus a link per message | The original traces are long finished |

**Back ends show links in different ways.** So check how Application Insights shows them in your version. Practise going from a worker batch to its causes **before** you need to at 3 a.m.

**What great candidates add:**
- SDKs limit the number of links per span (128 by default in OpenTelemetry, set by `OTEL_SPAN_LINK_COUNT_LIMIT`). A batch of 500 messages silently loses the links above the limit. Choose batch sizes to fit, or raise the limit on purpose.
- Links make **tail sampling** easier: each trace stays short and finishes quickly, so the sampler does not wait minutes for late spans.

**Red flags:**
- Picking the first message in a batch as the parent "because there has to be one".
- One trace that runs from an API call through a 3-day scheduled job.
- Not knowing that a span can have only one parent.

**Interviewer follow-up:** *It's 3 a.m. A batch span in `payout-worker` failed. The trace view shows the batch but no way to see which merchants' payouts were in it. How do you find them quickly?*

**Answer:** There are two ways. If the batch span recorded its links, query them: the Azure Monitor exporter keeps links as a property on the span (check the property name in your version). A KQL query can take out the linked operation IDs and join them back to the `merchant-api` requests.

If links were not recorded (or went over the limit), use business data: the worker should log each `payout.id` that it processed, with the batch's trace ID. Then `AppTraces` filtered on that trace ID gives the list.

The lesson for the postmortem: a batch span should always carry, or log, the IDs of what it processed.

**Interviewer follow-up:** *Should a link affect whether the linked trace is sampled?*

**Answer:** It can. A sampler can see a span's links at the start. So you could keep a consumer span if any linked producer was sampled.
With tail sampling, a simpler rule works. Keep consumer traces that contain errors, and keep the producer traces their links point to if you can. (Some teams tag both with a business value and use a rule on attributes.)
Without care, you keep a consumer batch whose linked producer traces were all dropped. That leads nowhere at 3 a.m.

---
## Metrics at scale

### Q21. What is the cardinality trap, and how did a `MerchantId` label nearly break PulsePay's metrics?

> **The idea:** Every new combination of label values creates a new time series. A label with no limit multiplies the whole number.

**Short answer:** Every different combination of a metric's label values is a separate **time series**. Metric systems charge per series: in memory, storage, ingestion and query time. The number of series is each label's number of values **multiplied** together. So one label with no limit (user ID, merchant ID, full URL, trace ID) multiplies everything.

In week 1, someone added `MerchantId` to PulsePay's checkout metrics. There were about 48,000 active merchants. The number of active series went from about 54,000 to about 3.8 million, about seventy times more. The possible number was in billions.

Keep metric labels **limited** (tens of values, not thousands). For example, a label with the 4 merchant tiers makes at most 4 × 54,000 = 216,000 series. Put detail with very many values on traces and logs, where you pay per event, not per series.

**Full answer:**

The comparison: a metric is a wall of small boxes for letters. Each label combination needs its own box, kept for ever. "By service and status" needs a small cupboard. "By merchant" needs a warehouse, mostly empty boxes for merchants who made one request last Tuesday.

The maths for `http.server.request.duration` (a histogram) before and after the label (illustrative):

| Label | Distinct values | Running product |
|---|---|---|
| `service.name` | 40 | 40 |
| `http.route` | about 15 per service | 600 |
| `http.response.status_code` | about 5 in practice | 3,000 |
| Histogram buckets plus `_sum` and `_count` | about 18 | **54,000 series** |
| `MerchantId` | 48,000 active merchants | **about 2.6 billion potential series** |

Not every combination happens, but even 1% of this is about 26 million series. In week 1, about 3.8 million series were active, ingestion costs rose, and the queries behind the sales team's "Checkout health" panel timed out. The panel quietly showed "No data" for two weeks, including the night of the blackout.

```mermaid
flowchart LR
  A["Developer adds<br/>MerchantId label"] --> B["Series count multiplies<br/>by active merchants"]
  B --> C["Backend memory climbs<br/>queries slow down"]
  C --> D["Ingestion and query<br/>costs jump"]
  C --> E["Panel queries time out<br/>Checkout health shows No data"]
  E --> F["Blind during<br/>the blackout"]
```

Where each kind of detail should go:

| Detail | Metric label? | Where instead |
|---|---|---|
| Service, route template, status class, region | Yes, bounded | |
| Merchant tier (`enterprise`, `large`, `standard`, `trial`) | Yes, 4 values | |
| Merchant ID | **No** | Span attribute `pulsepay.merchant.id`, log field |
| Full URL with IDs (`/payouts/P-881`) | **No** | Use the route template `/payouts/{id}` as the label |
| User, card, payment or trace ID | **Never** | Spans and logs; exemplars for the trace link |
| Pod name | Careful: it changes on every release | Prefer the deployment or node pool |

**How to enforce it.** In the SDK, an OpenTelemetry **view** can allow only a fixed list of attribute names on a metric. In the Collector, a `transform` or `attributes` processor can remove or group attributes before sending.

For Prometheus, `metric_relabel_configs` with `labeldrop` removes a label when the metrics are collected (scraped). PulsePay does all three. It has views in the shared service template and a Collector rule as a safety net. A CI check rejects new metric attributes that are not on the list.

> 🔗 **Deep dive:** [Chapter 1](#sre-pillars) tells the week 1 story of the label, and [the cheat sheet](#sre-cheatsheet) has the cardinality rules on one card.

**What great candidates add:**
- **Churn** (constant change) is cardinality over time. A label whose values change all the time (pod names on a service that releases 20 times a day) creates new series that stay until retention ends. A 30-day query reads every one.
- Many different values are **fine in logs and traces**, because you pay per event, not per combination. That is why tools built on detailed events handle "group by merchant" well, and metric systems do not.

**Red flags:**
- "Labels are free, add whatever's useful."
- Using the raw URL path as a label.
- Fixing cardinality by giving the agent more memory.

**Interviewer follow-up:** *It's 3 a.m. The metrics agent on AKS is OOM-killing every few minutes after this evening's deploy. How do you find the cause fast?*

**Answer:** Ask the metrics back end which metric names have the most series. In PromQL, `topk(10, count by (__name__)({__name__=~".+"}))` does this (it is expensive, so run it once, over a short time). Then, for the top suspect, use `count by` on each label to find the one that is growing.

Compare with what changed in the release: a new attribute on an instrument, or a route that no longer uses a template. Tonight, remove the label with `labeldrop` at scrape time or with a Collector rule, which needs no app release. Fix the code tomorrow.

**Interviewer follow-up:** *Customer success insists on per-merchant latency for the top 50 enterprise merchants. Can you give them a metric?*

**Answer:** Yes, with a limited label. Add `pulsepay.merchant.key` with a fixed list of 50 named large merchants and the value `other` for everyone else. That is at most 51 values.

It multiplies the series count by 51 on **one** metric, not on all of them. Preferably use a counter or a histogram with few buckets, not the full one. For one-off questions about any merchant, KQL on traces is cheaper than a metric: `AppRequests | where Properties["pulsepay.merchant.id"] == "..."`.

---

### Q22. What are exemplars, and how do they help at 3 a.m.?

> **The idea:** A metric tells you something is slow but not which request. An exemplar attaches an example trace ID, so you can open a real one.

**Short answer:** An **exemplar** is one example trace ID (with its value and time) attached to a metric data point, usually to a histogram bucket. It answers "show me a real request behind this spike".

You click a dot on the p99 latency chart and open the trace of a request that fell into the slow bucket. Exemplars connect metrics to traces **without** adding a label with very many values. They are only a few examples per series in each time period, not new series.

**Full answer:**

The comparison: a metric is a weather map that shows a jump in rain in one area. An exemplar is a photo pinned on the map, from someone standing in that rain, with their address.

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

How the parts fit together:

| Piece | What it does | Notes |
|---|---|---|
| OpenTelemetry SDK | Records exemplars on measurements made inside a span | By default it records only when the span is **sampled**, so the trace should exist |
| Exposition or export | The OpenMetrics format or OTLP carries the exemplars | The plain Prometheus text format does not |
| Metric store | Keeps a few exemplars per series | Self-managed Prometheus needs exemplar storage switched on; for managed Prometheus, check the current docs for exemplar support |
| Grafana | Draws exemplars as dots and links them to a trace data source | You configure the link from the trace ID to your trace viewer |

**The Azure choice.** If your metrics are in Application Insights instead of Prometheus, a query gives the same result. When a latency alert fires for a 5-minute window, take a few `OperationId` values from `AppRequests` in that window with `DurationMs` over the limit, and open them.

PulsePay puts this query in the runbook that every latency alert links to.

**What great candidates add:**
- **Exemplars and tail sampling can disagree.** The SDK attaches an exemplar based on the **head** sampling decision. If the tail sampler later drops that trace, the exemplar points to nothing. A tail rule that keeps all slow and failed traces covers most cases, because those are exactly the buckets that people click.
- Exemplars do not help with "which merchant?" questions over many requests; they are only examples. For totals, use traces and KQL.

**Red flags:**
- "Exemplars are a label with the trace ID." (That would be a cardinality disaster.)
- Expecting exemplars to work with every data format and back end without checking.
- Not knowing how to get from a metric spike to a trace without them.

**Interviewer follow-up:** *At 3 a.m., you click an exemplar on the p99 chart and get "trace not found". What are the likely causes?*

**Answer:** In order:

1. Tail sampling dropped the trace after the exemplar was attached (the head decision said "sampled", the tail decision said "drop").
2. The trace has not arrived yet (a delay of a minute or two, so try again).
3. The Grafana link points to the wrong trace data source or workspace.
4. The metric back end and the trace store write the trace ID in different formats (hex or another).

Tonight, use the KQL query for slow `OperationId` values in that window. Tomorrow, check that the tail rule keeps slow traces. Then "not found" should be rare for the buckets people click.

**Interviewer follow-up:** *Do exemplars add cost?*

**Answer:** A little. Each series stores a small, limited number of exemplars in each export period. So the cost grows with the number of series, not with the number of requests.

It is much cheaper than a trace ID label and much cheaper than keeping every trace. The bigger cost is in the trace store: exemplars are only useful if the traces they point to are kept.

---

## Burn rates and SLO engineering

### Q23. Explain burn rate. Work through the maths for PulsePay's checkout SLO.

> **The idea:** Burn rate compares the errors you have with the errors you're allowed. A rate of 1 spends the budget exactly over the whole period.

**Short answer:** **Burn rate** is how fast you use error budget compared with the safe speed: **measured error rate ÷ (1 − SLO)**. A burn rate of 1 uses exactly the whole budget over the SLO period (30 days).

A burn rate of 14.4 for 1 hour uses 14.4 × 1 / 720 = **2%** of a 30-day budget. For checkout at 99.9%, the allowed error rate is 0.1%, so a burn rate of 14.4 means an error rate of **1.44%**.

The slow leak of 2% errors over 3 days that nobody noticed was a burn rate of **20**. That is enough to use up the month's budget in about 36 hours.

**Full answer:**

The comparison: the error budget is a tank of fuel that should last 30 days. Burn rate is how many times faster than that you use it. At burn rate 2, the tank lasts 15 days. At burn rate 720, it lasts an hour.

"2% of the checkouts fail," says Anjali. "It's night. Do I get up?"

"What's the target?" asks the candidate.

"99.9%."

"Then you use the budget 20 times too fast. Get up. In 36 hours, a whole month is gone."

**The three formulas:**

- Burn rate = error rate ÷ (1 − SLO).
- Budget consumed in a window = burn rate × window length ÷ SLO period.
- Time to exhaustion = SLO period ÷ burn rate.

For example, a burn rate of 10 empties a full budget in 720 ÷ 10 = 72 hours.

For checkout (SLO 99.9%, 30 days = 720 hours):

| Burn rate | Error rate | Budget used in 1 hour | Time to empty a full budget |
|---|---|---|---|
| 1 | 0.1% | 0.14% | 30 days |
| 6 | 0.6% | 0.83% | 5 days |
| 14.4 | 1.44% | 2% | 50 hours |
| 20 (the month 3 leak) | 2% | 2.8% | 36 hours |
| 1,000 (full outage) | 100% | 139% | 43.2 minutes |

For payouts (SLO 99.5%, allowed rate 0.5%), the same burn rates mean higher error rates. 14.4 means 7.2% of payouts late or failed. 6 means 3%, and 1 means 0.5%.

**Where 14.4 comes from.** It is not magic. The Google SRE Workbook chooses "page if 2% of the monthly budget is used in one hour". Solve for the burn rate: 0.02 × 720 hours ÷ 1 hour = **14.4**.

In the same way, "5% in 6 hours" gives 0.05 × 720 ÷ 6 = **6**. And "10% in 3 days" gives 0.10 × 720 ÷ 72 = **1**.

```mermaid
flowchart LR
  A["Month 3 leak<br/>2% of checkouts failing"] --> B["Burn rate<br/>2% / 0.1% = 20"]
  B --> C["Budget used per hour<br/>20 / 720 = 2.8%"]
  C --> D["Old static rule<br/>over 5% errors: silent"]
  C --> E["New 1 h burn rule<br/>over 14.4: pages after about 43 minutes"]
```

Calculating a live burn rate in KQL:

```kusto
let slo = 0.999;
AppRequests
| where TimeGenerated > ago(1h) and AppRoleName == "checkout-api"
| summarize Bad = sumif(ItemCount, Success == false), Total = sum(ItemCount)
| extend ErrorRate = todouble(Bad) / Total
| extend BurnRate = round(ErrorRate / (1 - slo), 1)
```

> 🔗 **Deep dive:** [Chapter 5 · Multi-window, multi-burn-rate alerting](#sre-burn-rate) explains every number, and [Chapter 4](#sre-slos) defines the SLIs that the burn rate is measured on.

**What great candidates add:**
- Burn rate has no unit, and that is its strength. The same alert limits work for a 99.9% and a 99.5% SLO, because the error rate limit grows with the budget.
- The SLI definition goes directly into the burn rate. If "bad" includes client 4xx errors, one merchant's broken system can use your budget. Get the SLI right first.

**Red flags:**
- Confusing burn rate with error rate.
- "We alert when the error budget hits zero." (By then the month is over. Burn-rate alerts exist to warn while there is still budget.)
- Not knowing why 14.4.

**Interviewer follow-up:** *At 3 a.m., checkout has a burn rate of 50 for exactly 5 minutes, then recovers. Should the 1-hour, 14.4 page fire?*

**Answer:** Do the maths. Over the 1-hour window, the average burn rate is 50 × 5 ÷ 60 ≈ **4.2**, below 14.4, so the 1-hour rule does not fire. The budget used is 50 × 5 minutes ÷ 43,200 minutes ≈ **0.58%**.

This is real, but not worth waking someone. If short problems like this repeat, the slower rules (6 hours at burn 6, 3 days at burn 1) catch the pattern as a ticket. That is the design working: short spikes do not page; long burns do.

**Interviewer follow-up:** *At 3 a.m., traffic is very small: 12 checkouts in the last 5 minutes, and 1 failed. The burn rate reads 83. Page?*

**Answer:** The short window alone should not page. That is why burn-rate alerts also use a **long** window. Over the last hour, one failure among, say, 150 checkouts is a burn rate of about 6.7, under 14.4, so there is no page.

If your traffic is so low that even the hour is unreliable, you need the low-traffic methods in Q25. These are a minimum number of events, longer windows or synthetic (test) traffic.

---

### Q24. Why do burn-rate alerts use two windows? Show PulsePay's rules.

> **The idea:** One window can't be both careful and quick to clear. The long one shows the problem is serious, and the short one shows it's still happening.

**Short answer:** Each rule checks the burn rate over two windows. The **long** window proves the problem is serious. The **short** window, 1/12 of the long one, proves it is still happening. The long window avoids false alarms: one bad minute does not page.

The short window makes the alert **clear** fast: when the problem stops, the alert stops within minutes instead of staying red for an hour.

PulsePay uses the three rules of the Google SRE Workbook for 99.9%:

- **page** at burn 14.4 over 1 hour and 5 minutes (2% of budget);
- **page** at burn 6 over 6 hours and 30 minutes (5%);
- **ticket** at burn 1 over 3 days and 6 hours (10%).

**Full answer:**

The comparison: a smoke alarm that sounds only if it has smelled smoke for the last ten minutes **and** still smells it now. The first condition avoids false alarms from burnt toast. The second stops it ringing for ten minutes after the fire is out.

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

**Detection time for a full outage** at 100% errors: the 1-hour window goes above 1.44% after 0.0144 × 60 ≈ **52 seconds** of outage. The 5-minute window does so almost at once. Add how often the rule runs and the data delay. You are paged within a few minutes.

**Building it on Azure.** There are two common ways:

- **Prometheus rules** in `amw-pulsepay`: recording rules calculate error ratios for each window (`5m`, `30m`, `1h`, `6h`, `3d`), and alert rules combine them. This runs fast and makes long windows cheap.
- **Log search alert rules** on `law-pulsepay-prod`: one KQL query calculates both windows. It is simple to start, but the 3-day query is expensive to run every few minutes, and log alerts add data delay and checking delay.

A fast-burn rule in Prometheus form (shape only):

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
- You trade between false alarms, missed problems, detection time and clearing time. One window cannot be best at all four. Two windows and three rules come close, which is why the Workbook chooses them.
- People delete the 3-day ticket rule because it "never fires". It is the only rule that catches slow leaks. Keep it, and run it every hour, not every five minutes.

**Red flags:**
- A single window with a single threshold.
- The long and short windows checked as **or** instead of **and**.
- Paging on the 3-day rule.

**Interviewer follow-up:** *It's 3 a.m. The fast-burn page fired at 02:14, but the outage started at 02:06. Where did 8 minutes go?*

**Answer:** Add up the steps. First, the telemetry send period and batching (under a minute). Second, the delay for data to arrive in Log Analytics (often a couple of minutes, sometimes more). Third, how often the alert rule runs (every 5 minutes for a log alert). Last, the delivery by the action group.

For a log alert, 8 minutes is normal. That may be too slow for checkout. Then move the fast-burn rule to Prometheus or Azure Monitor metrics, which run every minute with less delay. Keep the slower rules on logs.

**Interviewer follow-up:** *A team asks for the 14.4 rule on a 99% SLO "because that's the standard". Does it transfer?*

**Answer:** The burn rates transfer, because they are relative to the budget. 14.4 on a 99% SLO means a 14.4% error rate, and it still means "2% of the monthly budget in an hour". What does not transfer automatically is whether those budget shares suit the service.

For an internal tool that matters little, maybe only the ticket rule should exist. For checkout, use the full set. Choose the response for each rule, not only the numbers.

---

### Q25. How do you set and alert on SLOs for low-traffic services?

> **The idea:** With few requests, one failure looks huge. You need more events, longer windows or a rule that counts failures.

**Short answer:** With few events, each failure is a very large share of the window, so burn rates jump around and alerts are noise. There are five tools, usually used together:

- **synthetic traffic** (scripted test requests that add a steady, known volume);
- **longer windows** (tickets over days, not pages over minutes);
- **grouping** (one SLO over several small endpoints or services that share one user journey);
- a **minimum number of events** in the alert rule;
- **alerts that count** ("3 failed payouts in an hour") instead of ratios.

Sometimes the right answer is a lower target, or no SLO at all.

**Full answer:**

The comparison: judging a restaurant by its last two meals. One bad meal is 50% failure. You need more meals (synthetic traffic, longer windows) or a different test (count the complaints).

PulsePay's cases with little traffic:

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

"One request in four fails!" says Pankaj. "Wake somebody up!"

"How many requests were there?" asks the candidate.

Pankaj looks again. "Four."

**The minimum-volume rule, and its trap.** Adding `Total >= 50` to the burn-rate condition stops one failure from paging. But it also stops a **total outage** from paging, if the outage means no requests arrive at all.

So this rule must come with synthetic traffic. A test every minute guarantees at least 60 events an hour. If the tests fail, the minimum is met and the page fires.

```kusto
let slo = 0.999;
AppRequests
| where TimeGenerated > ago(1h) and AppRoleName == "merchant-api" and Name has "onboarding"
| summarize Bad = sumif(ItemCount, Success == false), Total = sum(ItemCount)
| extend Burn = iff(Total == 0, 0.0, (todouble(Bad) / Total) / (1 - slo))
| where Total >= 50 and Burn > 14.4
```

**Payouts in particular.** The payouts SLO is already measured over 30 days, so there is enough volume overall. The problem is only at night.
PulsePay pages on the **age of the oldest message** in `payouts`. Over 10 minutes means the 15-minute SLO is in danger now. It also pages on "3 or more payouts to the bank failed in an hour". The ratio-based burn rules are for the busy daytime.

> 🔗 **Deep dive:** [Chapter 5](#sre-burn-rate) works through the low-traffic cases, and the Messaging track shows [SLOs for a messaging system](#messaging-operations/h-slos-for-a-messaging-system).

**What great candidates add:**
- Synthetic traffic must be **realistic and harmless**. Use a test merchant and a test card from the card network's sandbox. Tag it clearly (`synthetic=true`), so that business reports and fraud models can leave it out.
- Grouping is honest only if the grouped paths share a user and a way of failing. If you group a busy endpoint with a quiet one, the quiet one disappears completely.

**Red flags:**
- Using the same 5-minute burn rules on a service with 10 requests an hour.
- A minimum-volume guard with no synthetic traffic.
- Leaving synthetic traffic out of the SLI completely (then it adds no volume), or including it in income reports.

**Interviewer follow-up:** *At 3 a.m., the onboarding synthetic test starts to fail, but real merchants are fine. Page or not?*

**Answer:** It depends on what is failing. Maybe the test's own dependency broke (an expired test password, a sandbox outage at the card network). Then it is a test problem, and paging on it teaches people to ignore tests.

Send failures of the test setup to a ticket and fix the test in the morning. But the test may fail at the same step that real merchants use. If real traffic is too low to show it yet, this is a real outage that you see early.

Make the test say which step failed, so the on-call engineer can decide in 30 seconds.

**Interviewer follow-up:** *Is it ever right to have no SLO on a service?*

**Answer:** Yes. An internal report used once a week does not need an SLO; it needs a "did it finish?" check and an owner. SLOs are worth their cost on journeys that users see, and on the dependencies of those journeys.

Forty services do not need forty SLOs. PulsePay has SLOs on a few user journeys, and uses dependency metrics to explain them.

---

### Q26. What is an error budget policy, and how did it end PulsePay's Product vs Ops war?

> **The idea:** The argument about speed and safety gets easier when the response is agreed in advance. The budget then decides what happens.

**Short answer:** An **error budget policy** is a short written agreement. The leaders of product, engineering and operations sign it. It says **what happens automatically** as the error budget is used. It covers when to slow down and when to stop risky changes. It also covers what reliability work comes first, who can allow exceptions, and how it is reviewed.

It turns an argument about opinions ("ship faster!" against "freeze deploys!") into a rule about data. While budget remains, Divya's teams release every day. When it runs out, Pankaj's freeze (stop on releases) happens automatically, for that service only, until reliability recovers.

**Full answer:**

The comparison: a family budget agreed in advance. Nobody argues about each thing they buy. Everyone agreed that when the account falls below a line, optional spending stops until it recovers.

Month 2 at PulsePay: Divya (Product) wanted daily releases. Pankaj (Operations) wanted a deploy freeze after the blackout. Both were partly right, and neither had data. You wrote a one-page policy with Kiran, and Vikram, Divya and Pankaj signed it.

PulsePay's policy (illustrative limits, based on budget left over a moving 30 days):

| State | What happens |
|---|---|
| **Healthy** (over 50% left) | Daily releases, through the canary with automatic rollback |
| **Caution** (25 to 50% left) | Releases continue; changes to payment logic need a second reviewer and a longer canary; one reliability task in every team's sprint |
| **Restricted** (0 to 25% left) | Only low-risk changes and reliability fixes, plus features with Kiran's sign-off |
| **Frozen** (budget used up) | New features stop on that service; only reliability fixes, security patches and changes required by law are released. Every incident that used over 20% of the budget gets a postmortem with dated actions |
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

"And who has to tell Divya that she can't release?" asks Vikram.

"Nobody," says the candidate. "She signed the rule on a calm day. Now she reads the state on the dashboard, like everybody else."

What made it work, apart from the table:

- **It is per service**, not for the whole company. A freeze on `checkout-api` does not stop `notification-worker` from releasing.
- **It is automatic.** Nobody "calls" a freeze. The dashboard shows the state. The pipeline enforces it with a deployment gate that checks the budget before it allows changes to the checkout path that are not fixes.

> 🔗 **Deep dive:** [Chapter 4](#sre-slos) includes the full policy template.

**What great candidates add:**
- The policy must say what counts: does an outage at an outside company use budget? (Usually yes, because users felt it, but the response may be different; see the follow-up.)
- The week-1 blackout would have been the first test of the policy. It used 104% of the month's budget in one incident, counted in bad minutes. That meant a freeze on the payments path.
  The postmortem action that mattered was canaries and checks for every config change. So the system can no longer release a bad config to 100% at once.

**Red flags:**
- A policy that exists only in a slide deck, with no signatures.
- Freezes that apply to the whole company because one service burned its budget.
- A freeze with no list of what *can* still be released (fixes, security patches).

**Interviewer follow-up:** *Suppose a card network outage at 3 a.m. uses 60% of checkout's budget, and PulsePay changed nothing. Does the freeze apply?*

**Answer:** The budget counts the harm, because merchants felt it. The policy should say how to respond to **outside** causes. PulsePay's policy drops the change freeze when the postmortem shows that no internal change would have helped.

But it still requires a reliability action, such as a second acquirer for that card scheme, or failing faster with a clear decline code. Stopping releases would not fix a card network; investing in backup paths might.

**Interviewer follow-up:** *Divya wants to release a feature that is very important for income while checkout is frozen. What happens?*

**Answer:** Use the exception path in the policy. She uses one of her two special exceptions ("silver bullets") for the quarter. She does it in writing, with Vikram's agreement, the risk and the protections.
A reasonable approval: release it hidden behind a feature flag. Turn it on for 1% of merchants with automatic rollback on burn rate. Do this only after the freeze's most important reliability fix is released.

If exceptions become normal, the SLO or the policy is wrong. The quarterly review should change it, instead of everyone ignoring it.

---

### Q27. How do composite SLOs work across dependencies?

> **The idea:** When a request needs several services in a row, their availability multiplies. The result is lower than any single one.

**Short answer:** If a request needs several services **one after another** (in series), its availability is about the **product** of theirs. Four dependencies at 99.95% each give about 0.9995⁴ ≈ **99.80%**, below a 99.9% target.

Spare paths side by side (in **parallel**) combine as 1 − (1 − a)(1 − b), if they fail independently, which they rarely do. Use the maths to set targets for dependencies and to find impossible promises.

But measure the SLO of the **user journey** directly, from start to end, because the formula misses shared failures, timeouts and the connections between services.

**Full answer:**

The comparison: a string of lights in series. If any bulb fails, the whole string goes dark, so the string is less reliable than any single bulb. Two strings in parallel stay lit unless both fail.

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

"Each of my four suppliers promises 99.95%," says Divya. "So I can promise 99.9% and still have some room."

"You need all four at the same time," says the candidate. "Then you have 99.80%, and no room."

**Sharing out the error budget.** The checkout journey has a budget of 0.1%. Say PulsePay wants the journey at 99.9%. Each internal dependency on the required path must then be better than 99.9%. Or the design must take it off that path (backups, caches, background work).

That is why `fraud-svc` got a fallback in month 2: a simpler fraud check with saved rules is better than a failed checkout.

> 🔗 **Deep dive:** the Azure track's [composite SLA maths](#az-bcdr/h-composite-slas-the-maths-every-architect-must-do-by-hand) covers the platform side, and the Design Patterns track covers [fallbacks and other resilience patterns](#dp-resilience/h-pattern-fallback).

**What great candidates add:**
- **Shared causes break the formulas.** Two acquirers that share a card network, a region or a DNS provider fail together. The parallel formula's 99.99% is the best possible case, not a forecast.
- Measure the journey SLO at the edge, and use dependency SLOs as internal agreements between teams. When the journey burns and every dependency is green, the failure is in the gaps: timeouts set too short, retry storms, or a dependency that nobody listed.

**Red flags:**
- Promising 99.99% on a journey with five serial 99.9% dependencies.
- Adding availabilities instead of multiplying them.
- Treating the formula as the measurement instead of the plan.

**Interviewer follow-up:** *At 3 a.m., the checkout journey SLO is burning at 6, but every dependency's own SLO is green. How?*

**Answer:** Each dependency is measured from its own side; the journey is measured from the user's side. Common gaps:

- The caller's timeout is shorter than the dependency's latency SLO allows. The dependency counts a 900 ms answer as good, but `payments-svc` stopped waiting at 800 ms and returned an error.
- Retries add load during a small problem.
- A dependency that nobody listed (DNS, Key Vault for a certificate, Redis).
- The failure is at the edge, before any service sees the request.

Start from the failing traces of the journey and find which client span failed. Do not start from the dependency dashboards.

**Interviewer follow-up:** *Should `payments-svc`'s team own a share of checkout's error budget?*

**Answer:** Yes, as an internal agreement: an SLO between teams, stricter than the journey's, with its own budget and policy. It gives the team a number to protect and stops "it's checkout's problem" arguments. But the journey SLO is still the one that matters to merchants, and the journey's error budget policy applies to every team on its required path.

---
## Azure Monitor cost and platform

### Q28. Explain the Log Analytics table plans. Which PulsePay tables go where?

> **The idea:** Plans trade ingestion price against what you can do with the data. Choose by how the table is read, especially if it has alerts.

**Short answer:** Each Log Analytics table has a plan.

- **Analytics** (the default) gives full KQL, alerts and interactive (quick) queries, and costs the most to ingest (take in).
- **Basic** is cheaper to ingest, keeps **30 days of interactive retention**, and also **charges for each query**.
- **Auxiliary / Lake** (the portal's current name; the REST value is `Auxiliary`) is the cheapest, for large amounts of data that are rarely queried. Queries are slower, and **moving a table to it stops that table's alerts**.

You can change a table's plan only **once a week**. PulsePay keeps anything that drives alerts, SLOs or dashboards on Analytics, detailed and debug data on Basic, and large audit or compliance data on Auxiliary.

**Full answer:**

The comparison: a library. Analytics is the open shelves: anything, at any time, but the space is expensive. Basic is the reference room: you can read there for a month, and you pay a small fee each time you ask for something.

Auxiliary is a store far away: cheap to keep, slow to fetch, and nobody watches those boxes for fires.

| | Analytics | Basic | Auxiliary / Lake |
|---|---|---|---|
| **Typical use** | Data you alert on and build SLOs and dashboards from | Detailed troubleshooting data that you query sometimes | Large audit, compliance and rarely read data |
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

"Auxiliary is the cheapest," says Seema. "Nobody ever opens this table. Let's move it."

"No person opens it," says the candidate. "Does an alert?"

Seema puts the pen down. "How do I find that out?"

**Month 4 at PulsePay, two mistakes in one month:**

1. **Debug logs on the Analytics plan, stored twice.** During the month-3 investigations, five teams set their services to Debug "for a day", and nobody set it back. The same lines went into `ContainerLogV2` (from the console output) and `AppTraces` (through the OpenTelemetry log bridge), and no DCR removed anything. Seema's bill reached **3.1 times** the bill of month 1.
2. **The silent alert.** To show a quick saving, one Friday evening Manoj moved `PayoutAudit_CL`, a large custom table, to Auxiliary. Nothing told him that the `payouts-bank-ack-missing` alert read it, and Auxiliary tables do not support alerts. At 01:10 the next Tuesday, a partner bank rejected the night's batch because a certificate on the bank's side had expired. 312 payouts waited with no confirmation, and nobody was paged. The plan could not be changed back for a week. So a split DCR now copies the bank events into a small `PayoutBankEvents_CL` table on Analytics, which the alert reads. `PayoutAudit_CL` stays on Auxiliary on purpose.

The PulsePay plan after the clean-up (illustrative):

| Table | Plan | Why |
|---|---|---|
| `AppRequests`, `AppDependencies`, `AppExceptions` | Analytics | SLOs, burn-rate alerts, finding causes |
| `AppTraces` (Information and above; a transformation drops detailed lines) | Analytics | Investigations and one alert |
| `ContainerLogV2` (pods without the log bridge; debug dropped) | Basic | Crash and startup debugging, rarely queried otherwise |
| `PayoutBankEvents_CL` (fed by the split DCR) | Analytics | The `payouts-bank-ack-missing` alert reads it |
| `PayoutAudit_CL` (every change of payout state) | Auxiliary / Lake | Audit record required by law, kept long, rarely queried |

Changing a plan (shape only; check the current CLI docs for parameter names):

```bash
az monitor log-analytics workspace table update \
  --resource-group rg-observability \
  --workspace-name law-pulsepay-prod \
  --name ContainerLogV2 \
  --plan Basic
```

> 🔗 **Deep dive:** [Chapter 6 · Azure Monitor architecture and cost](#sre-azure-monitor) tells the month 4 story in full. The Azure track covers [workspace design: central vs per team](#az-ops-hybrid/h-log-analytics-workspace-design-central-vs-per-team).

**What great candidates add:**
- Before you move any table off Analytics, **list every alert rule, workbook and saved query that reads it**. Azure Resource Graph can find scheduled query rules that mention a table name; make that check part of the change.
- The once-a-week limit matters during incidents: you cannot switch a table to Analytics for an hour and back. Plan so that the data you need in an incident is already where you need it.

**Red flags:**
- "Move everything to Basic to save money." (Your alerts and SLO queries move with it.)
- Not knowing that Auxiliary stops alerts.
- Choosing a plan for each table without asking who queries it and how.

**Interviewer follow-up:** *It's 3 a.m., in the middle of an incident, and the evidence you need is in an Auxiliary table. What do you do?*

**Answer:** Query it directly, knowing that it is slower and you pay per query. Keep the time range narrow and filter early, so the query reads as little as possible.
You may need the data many times or with full KQL. Then copy the part you need into an Analytics table. Search jobs and similar features exist for this; check the current docs for what works on Auxiliary.

Do not try to change the table's plan during the incident: it does not help with data already stored, and you cannot change it again for a week. Note it for the postmortem: if responders needed it, maybe it belongs in Basic.

**Interviewer follow-up:** *How would you stop a table move from silently killing an alert again?*

**Answer:** Use three layers.

- Make plan changes through infrastructure as code (Bicep in a PR). Add a CI check that asks Resource Graph for alert rules that use the table, and fails if there are any.
- Add a "dead man's switch" for critical alerts. This is a second alert. It fires if the critical rule's source table has had no new rows for too long, or if the rule has not run.
- Check the health of alert rules in Azure Monitor regularly, because a disabled or failing rule does not page anyone by itself.

---

### Q29. What are DCR transformations, and how did PulsePay use them?

> **The idea:** The cheapest data is the data you never store. A transformation changes or drops it on the way in.

**Short answer:** A **data collection rule** (DCR) says what data Azure Monitor collects, its shape (schema) and where it goes. It also has an optional **KQL transformation** that runs on the data **before it is stored**.
The transformation (`transformKql`, which always starts from the virtual table `source`) can drop rows, and drop or hide columns. It can split up fields and send data to different tables.

Standard DCRs cover the Azure Monitor Agent, the Logs Ingestion API and other sources. A **workspace transformation DCR** applies to supported tables that receive data through other paths. Multi-stage transformations are in preview.

PulsePay used them to drop useless Debug lines, hide anything that looked like a card number, and split the payout audit stream. The few bank events an alert needs go to a small Analytics table, and the rest stays on Auxiliary.

**Full answer:**

The comparison: a DCR transformation is the sorting belt at a recycling plant. It runs before anything goes into the expensive bin: it takes out the rubbish, cuts off labels with personal details, and sends glass and paper to different bins.

```mermaid
flowchart LR
  S["Source<br/>agent, Logs Ingestion API<br/>or diagnostic data"] --> T["DCR transformation<br/>KQL on source"]
  T -->|"Warning and above,<br/>PAN masked"| A["AppTraces style table<br/>Analytics plan"]
  T -->|"Bank events only,<br/>copied"| B["PayoutBankEvents_CL<br/>Analytics plan, alert reads it"]
  T -->|"Dropped"| X["Health check noise<br/>never stored"]
```

A transformation (shape only; the exact JSON layout of data flows and stream names is in the current docs):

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

For example, a health check that writes "ok" every ten seconds makes 8,640 lines a day for each pod. Nobody ever reads one of them.

What transformations are good for, and what they are not:

| Good at | Not for |
|---|---|
| Dropping rows you never want (health checks, Debug from a noisy library) | Complex joins or lookups across tables (the KQL subset is limited; check the docs) |
| Masking or dropping sensitive columns | Replacing sampling in the app or Collector, which saves network and CPU earlier |
| Routing rows to different tables and plans | Being your only PII control (mask at source too) |
| Splitting a string into typed columns | Business rules that change often |

**Where should you filter: Collector or DCR?** Both, for different data. PulsePay filters the OpenTelemetry data from its services in the Collector, before it leaves the cluster. This saves network traffic and ingestion.

Some data never passes through the Collector (Azure Monitor Agent logs from virtual machines, diagnostic settings from Azure resources, the Logs Ingestion API). DCRs filter that. The DCR is also the last chance to hide sensitive data.

**What great candidates add:**
- A transformation that throws away **everything** is a silent loss of your telemetry. Treat DCR changes like code: in Bicep, reviewed, tested on sample data, and followed by a check of the data volume.
- Hiding data with a regex catches the obvious runs of 13–19 digits. It does not catch a card number (PAN) split by spaces or hidden in JSON keys. Use several layers: never log it at the source, hide it in the Collector, hide it in the DCR.

**Red flags:**
- "We'll clean up the data after it's stored." (You have already paid for it, and sensitive data has already arrived.)
- Writing transformations directly in the portal without version control.
- No row-count check after a transformation change.

**Interviewer follow-up:** *It's 3 a.m. Burn-rate alerts went quiet at 22:00, and so did every dashboard for the bank connector that runs on a virtual machine. Nothing is red. What do you suspect first?*

**Answer:** That the data stopped, not that the system became healthy. Check the number of rows per table over the last day (`summarize count() by bin(TimeGenerated, 15m)`). If the connector's table falls to zero at 22:00, look at what changed then.

The main suspect is a release of a DCR or transformation (a `where` condition that matches nothing, a renamed column). Next check the agent's health (`Heartbeat` table) and the link to the DCR. Tonight, undo the DCR change.

Tomorrow, add a "no data" alert on every table that feeds a critical alert: silence must be loud.

**Interviewer follow-up:** *Seema asks why you don't just set a daily cap on the workspace to stop bills tripling.*

**Answer:** Because a daily cap stops **ingestion** when the limit is reached. The day you reach it is usually the day something is going wrong. A retry storm or an incident creates more logs, the cap stops them, and you cannot see during the incident.

Use a cap only on workspaces that are not production. In production, alert on unusual ingestion for each table instead (the anomaly query in Q34 works well), and fix the source.

---

### Q30. Seema's Log Analytics bill tripled. Walk me through the investigation.

> **The idea:** Investigate cost like an incident, from the big number to the small cause. Find the table, then the service, then the message.

**Short answer:** Work from the bill down to one line of code.

1. **Which tables** grew: query the `Usage` table for charged volume by `DataType` per day.
2. **Which services and levels**: query `_BilledSize` of the growing table by `AppRoleName` and `SeverityLevel`.
3. **Which messages**: group by message pattern to find the few log lines that make most of the bytes.
4. **When and why**: compare the growth with releases.

Then fix at the cheapest point (stop logging it, sample it, filter it). Move what is left to the right plan. Add a guard so it cannot happen silently again.

**Full answer:**

The comparison: a water bill that became three times bigger. You do not start by replacing the boiler. You read the meter room by room, find the room, find the tap, then find out who left it running.

```mermaid
sequenceDiagram
  participant A as Seema, FinOps
  participant Y as You
  participant L as law-pulsepay-prod
  participant N as Manoj, platform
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

**Step 3: which messages?** Group by the start of the message, which is close to the message template:

```kusto
AppTraces
| where TimeGenerated > ago(1d) and AppRoleName == "payments-svc"
| summarize GB = round(sum(_BilledSize) / 1e9, 3), Rows = count() by Pattern = substring(Message, 0, 60)
| top 20 by GB desc
```

**Step 4: when?** Compare the daily volume with the list of changes. At PulsePay, the volume rose slowly in month 2. Services started to use the OpenTelemetry log bridge while still writing to the console (stdout), so every line arrived twice.

Then it rose steeply in month 3, when five teams switched to Debug "for a day" during the alert and leak investigations and never switched back.

So look at the number of checkouts too. For example, twice the checkouts and twice the bytes is growth. The same checkouts and twice the bytes is a forgotten switch.

**The fix, ordered by money saved per hour of work:**

| Action | Saving (illustrative) | Notes |
|---|---|---|
| Set the five services back to Information | Most of it | Config changes, and every future Debug switch must have an end time |
| Stop collecting console output from pods that use the log bridge | A large share of the rest | Removes the second `ContainerLogV2` copy |
| Collector rule and DCR transformation: drop Debug and Verbose unless a time-limited exception is on | Stops it happening again | Owned by the platform team |
| Move what is left of `ContainerLogV2` to Basic | Medium | First check that no alert reads it |
| Unusual-ingestion alert for each table | Prevents the next surprise | See Q34 |

> 🔗 **Deep dive:** [Chapter 6](#sre-azure-monitor) has the full cost plan. The Enterprise Architecture track covers [why FinOps is a shared practice](#ea-finops), including showing each team its costs (showback).

**What great candidates add:**
- `_BilledSize` by `AppRoleName` gives you **showback**: each team sees what its telemetry costs. This changes behaviour faster than any policy.
- Compare **bytes per request** over time, not only total bytes. Growth from more traffic is fine; growth per request means something got worse.

**Red flags:**
- "Turn off logging on the busiest service."
- A daily cap in production as the fix.
- Not knowing about the `Usage` table or `_BilledSize`.

**Interviewer follow-up:** *At 3 a.m., during a SEV2, an engineer turns on Debug logging for `payments-svc` to diagnose it. The ingestion anomaly alert then fires. Do you turn Debug off?*

**Answer:** Not at once. The incident comes first. If the Debug logs help to find the cause of a SEV2, a few hours of extra data is a fair price.

Confirm the cost alert. Write in the incident channel that Debug is on and will be turned off by a set time. Make sure the switch has an end time. If Debug is not helping (nobody reads it), turn it off.

The job of the cost alert is to stop forgotten switches, not to overrule the people handling the incident.

**Interviewer follow-up:** *Seema wants to charge each team for its own telemetry. Good idea?*

**Answer:** Show the costs first, charge later. Show each team its `_BilledSize` by service every month, with a trend. This makes people aware without an argument about how to divide costs.

Charging works after teams have the tools to control their costs: log levels, sampling settings and a clear standard. If you charge a team for telemetry it cannot control, people are only unhappy. If you charge too hard, teams may cut the telemetry they need at 3 a.m.

---

### Q31. How does Prometheus work on Azure, and when would you use it?

> **The idea:** Azure can run the storage side of Prometheus for you. You still collect with scraping or remote write, and you query with PromQL.

**Short answer:** **Azure Monitor managed service for Prometheus** (generally available since May 2023) stores Prometheus metrics in an **Azure Monitor workspace** (`amw-pulsepay`). It keeps them for **18 months**, and you pay for ingestion and queries.

On AKS, you turn on a managed metrics add-on that collects (scrapes) metrics from pods and nodes. You can also send data from your own Prometheus or other agents (remote write). You query with **PromQL**, usually from Azure Managed Grafana.

You define **recording rules** and **alert rules** as Prometheus rule groups.

Use it for frequent infrastructure and service metrics, RED dashboards and fast SLO alerts. Keep request detail and investigation data in Application Insights and Log Analytics.

**Full answer:**

The comparison: running your own Prometheus is like owning a car: you service it, insure it and fix it at 3 a.m. Managed Prometheus is like a lease: someone else keeps it running and keeps the data; you still choose where to drive.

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

Turning it on for a cluster (shape only):

```bash
az aks update \
  --resource-group rg-pulsepay-aks \
  --name aks-pulsepay-prod \
  --enable-azure-monitor-metrics \
  --azure-monitor-workspace-resource-id "$AMW_ID" \
  --grafana-resource-id "$AMG_ID"
```

How PulsePay divides metrics and logs:

| Question | Where it's answered |
|---|---|
| Is checkout burning its budget right now? | Managed Prometheus recording and alert rules |
| What's the p99 of `payments-svc` by route over 6 months? | Managed Prometheus (18-month retention) |
| Which merchant's request failed, and why? | Application Insights and Log Analytics |
| How many pods are throttled on CPU? | Managed Prometheus (cAdvisor and kube-state metrics) |
| What did the bank connector log at 02:14? | Log Analytics |

**Changing what is scraped.** The add-on scrapes a standard set of targets. You add your own with configuration maps or monitor custom resources (check the current docs for their names, which differ from those of the open-source Prometheus Operator). The AKS add-on does not scrape Azure Container Apps, so send data from there with OpenTelemetry.

**What great candidates add:**
- **Recording rules** make long-window SLO queries cheap: calculate `slo:checkout_errors:ratio_rate1h` once a minute and alert on it, instead of running a raw 3-day query every time.
- OpenTelemetry metrics can reach the same workspace through the Collector's Prometheus remote-write exporter, so services do not need to offer scrape endpoints. Choose one path for each metric to avoid copies.

**Red flags:**
- "Managed Prometheus replaces Application Insights." (It doesn't do traces or logs.)
- Scraping every pod every 5 seconds "for accuracy".
- Running alert rules on raw queries over many days with no recording rules.

**Interviewer follow-up:** *At 3 a.m. a new service's metrics are missing from Grafana, while every other service is fine. Where do you look?*

**Answer:** Follow the path step by step.

1. Is the target being scraped? Query `up{job=...}` for the service. If there is no result, the scrape configuration does not include it. Causes: a missing annotation, a monitor resource in the wrong namespace, or a port name that does not match.
2. If `up` is 0, the scrape is failing (wrong path, network policy, TLS).
3. Check the add-on's own pods for errors or OOM kills. These often point to a cardinality problem from another service.
4. Check the dashboard's query, data source and label names.

Missing metrics on one service are almost always a configuration problem, not a platform problem.

**Interviewer follow-up:** *Why not run your own Prometheus and Thanos instead?*

**Answer:** You can, and some teams do, for full control, the newest features or the same setup on several clouds. The cost is running it: high availability, long-term storage, upgrades, capacity and its own on-call.

This is exactly the toil that an SRE team should avoid unless it gets something for it. For PulsePay, managed Prometheus is enough, with its 18 months of history and links with Grafana and Azure alerts. So Manoj spends his time on the Collector and SLOs instead.

---

### Q32. Azure Managed Grafana or Azure Workbooks: which would you use, and for what?

> **The idea:** The two tools overlap but have different strengths. Think about where your data is and whether you need dashboards or investigation reports.

**Short answer:** Both, for different jobs.

- **Azure Managed Grafana** is the dashboard and chart layer for many data sources. It shows PromQL on managed Prometheus, KQL on Log Analytics and Application Insights, and other sources in one place. Dashboards are JSON in Git. Use it for SLO, RED and leadership dashboards.
- **Azure Workbooks** are Azure's own interactive reports built on KQL, Azure Resource Graph and Azure metrics. They have input fields, are released as Azure resources, and are good for investigation guides, views of one resource and runbook pages linked from alerts.

For Grafana, choose the **Standard** tier: **Essential is deprecated** (no new Essential workspaces, and it ends completely by 31 March 2027). Grafana 12 is available for new and upgraded instances.

**Full answer:**

The comparison: Grafana is the departure board at an airport, showing flights of every airline on one screen. Workbooks are one airline's own staff tablet: it goes deeper into that airline's systems, with buttons that lead you through procedures.

| | Azure Managed Grafana | Azure Workbooks |
|---|---|---|
| **Strength** | Many data sources, PromQL and KQL side by side, detailed time charts | Built into Azure, Resource Graph, guided investigations with input fields |
| **Best for** | SLO and RED dashboards, leadership overview, views across sources | Runbook pages, resource health and lists, step-by-step troubleshooting |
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

Month 5 at PulsePay needed two dashboards.

- Vikram's **leadership board** was built in Azure Workbooks. Six tiles answer "can merchants take money, and how much room do we have?" They show checkout availability, budget left, payouts on time, success by card scheme, incidents and changes. It reads SLI data that is already summarised, so it loads fast.
- The **on-call board**, which answers "what do I do next?", was built in Azure Managed Grafana (`amg-pulsepay`).

The guides that the on-call engineer opens from each alert are also Workbooks. They mix KQL, Resource Graph ("which pods and nodes are in this region?") and links to Azure resources.

**What great candidates add:**
- Dashboards made to look good are a mistake in either tool: a dashboard that nobody opens during incidents is a cost, not a help. Each dashboard should answer named questions for named readers.
- Grafana usually reads data as the **managed identity of the Grafana workspace**. So "no data" at 3 a.m. can be a permission problem (the identity lost a role on the workspace), not a data problem.

**Red flags:**
- "Workbooks are just worse Grafana." (They are built for a different job.)
- 200 dashboards with no owners.
- Creating new Grafana instances on the Essential tier.

**Interviewer follow-up:** *At 3 a.m., Grafana is unavailable. Can the on-call engineer still work?*

**Answer:** They must be able to. Every runbook includes the raw KQL queries and a direct link to the Workbook and to Log Analytics in the portal. So the on-call engineer can run the same queries without Grafana.

Alert messages should carry enough information (service, SLO, burn rate, a link to a query) to start without any dashboard. Then check Grafana's status and the role assignments of its managed identity. A dashboard tool is a help during an incident, never something you depend on.

**Interviewer follow-up:** *Since this evening, every Grafana panel that queries Log Analytics shows "No data", but the portal shows the data. What changed?*

**Answer:** Almost certainly access, not data. Grafana queries as its managed identity. Check whether that identity still has a reader role on `law-pulsepay-prod` (a clean-up of roles or a policy change may have removed it).

Or check whether the workspace's network access changed (public access turned off with no private endpoint for Grafana). The portal works because you query as yourself. Give the role back, then put the role assignment in Bicep so it cannot change again unnoticed.

---

## KQL beyond the basics

### Q33. Show how you'd use joins and `make-series` in KQL during an incident, and their traps.

> **The idea:** Joins connect tables and `make-series` builds a full timeline. Both have defaults that can mislead you if you don't set them on purpose.

**Short answer:** **Joins** connect data across tables: joining failed `AppRequests` with failed `AppDependencies` on `OperationId` tells you which dependency broke which checkouts. The trap: the **default join type in KQL is `innerunique`**, which removes duplicate keys on the left side.

So write `kind=inner` (or another type) on purpose. Also filter both sides by time first, remove empty keys, and put the smaller table on the left. **`make-series`** builds regular time series with **gaps filled** (with 0 by default).

This fixes the "missing bins" problem of `summarize` and feeds the `series_*` functions, such as anomaly detection.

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

In the live outage of month 5, this query found the cause in under a minute. `checkout-api` was timing out on `fraud-svc`. Inside `fraud-svc`, Cosmos DB calls returned `429` after release 2.14.0 added a cross-partition query.

The join traps, all of which have hurt PulsePay:

| Trap | What happens | Fix |
|---|---|---|
| Default `innerunique` | Duplicate keys on the left are merged, so counts come out lower than the truth | Always write `kind=inner`, `leftouter` or another type |
| Empty keys | Every row with an empty `OperationId` matches every other, so the number of rows explodes | `where isnotempty(OperationId)` on both sides |
| No time filter on the right | The right side reads all the stored data | Filter both sides by time |
| Large left side | Slow or failed queries | Put the smaller side on the left; consider `hint.strategy=shuffle` for big keys |
| Small lookup table | A join is more work than needed | Use `lookup` to add details from a small reference table |

**A request series with no gaps:**

```kusto
AppRequests
| where TimeGenerated > ago(1d) and AppRoleName == "checkout-api"
| make-series Requests = sum(ItemCount) default = 0
    on TimeGenerated from ago(1d) to now() step 5m
| render timechart
```

Unlike `summarize ... by bin()`, a 5-minute period with **no** requests shows as **0**. So a total outage appears as a sharp drop, not as a straight line drawn across a gap.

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

Details of `make-series` to know:

- The syntax is `make-series [kind=nonempty] Agg [default=0] on Axis from start to end step step [by ...]`.
- Sometimes you plan to fill gaps by estimating between points with the `series_fill_*` functions. Then use `default = double(null)`, because a 0 would be treated as a real value.
- A series can hold at most 2²⁰ (about 1 million) values.

> 🔗 **Deep dive:** [Chapter 7 · KQL for production forensics](#sre-kql) runs the month 5 outage query by query.

**What great candidates add:**
- Use `dcount(OperationId)`, not `count()`, after a join. One checkout can have several failed dependency calls (retries), and you want to count checkouts, not calls.
- Joining on `OperationId` alone is exact within a trace, but `OperationId` only exists if context was passed on. If the join returns little, suspect broken context passing, not a healthy system.

**Red flags:**
- Writing `join` with no `kind=` and not knowing the default.
- Using `summarize` with `bin()` for availability charts and trusting the gaps.
- Joining two full tables over 30 days in the middle of an incident.

**Interviewer follow-up:** *At 3 a.m., your join returns 40 million rows from two tables that each had 50,000 rows in the window. What happened?*

**Answer:** A key with many duplicates on both sides. Almost always these are **empty** `OperationId` values (spans from a service with broken context passing, or rows from a library that does not set it). Thousands of empty keys on each side match each other, so the number of rows explodes.

Add `where isnotempty(OperationId)` on both sides. Then check why so many rows have no operation ID: you have just found a context bug for free.

**Interviewer follow-up:** *You want a 1-second resolution series over 30 days for a latency chart. Will `make-series` do it?*

**Answer:** No. 30 days at 1-second steps is 2,592,000 points, more than the limit of 2²⁰ (1,048,576), so the query fails. You also do not need it: a chart cannot show 2.5 million points. Use 1-minute steps over 30 days (43,200 points), or 1-second steps over a short time around the incident.

---

### Q34. How would you use anomaly detection in KQL, and where does it fit next to SLO alerts?

> **The idea:** Anomaly detection asks whether a value is unusual for its own history. That is a different question from whether users are being harmed.

**Short answer:** Build a regular series with `make-series`, then call **`series_decompose_anomalies(series, threshold, seasonality, trend)`**. The defaults are:

- threshold 1.5;
- seasonality (a repeating pattern) −1, which means detect it automatically;
- trend `'avg'` (or `'linefit'` or `'none'`).

You can also set the number of test points, the anomaly method (`'ctukey'` by default, or `'tukey'`) and a seasonality threshold. It returns an **anomaly flag** (+1, −1 or 0), a **score** and a **baseline** (the expected value).

Use it for signals **without** an obvious fixed limit: checkout volume, approval rates by card scheme, data volume per table. It is a tool for tickets and early hints, not a replacement for SLO burn-rate pages.

**Full answer:**

The comparison: an SLO alert is a speed limit, a fixed line you must not cross. Anomaly detection is a friend who knows how you normally drive and says "you're driving strangely tonight". That is useful, but not the same thing. For example, 200 checkouts in five minutes can be few on a Friday evening and very many on a Sunday at 4 a.m.

Finding an unusual drop in checkout volume, taking the daily and weekly pattern into account:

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

The threshold is raised from the default 1.5 to 2.5 to reduce noise. 14 days of history gives two full weeks to learn the weekly pattern.

Where PulsePay uses it, and where it does not:

| Signal | Anomaly detection? | Why |
|---|---|---|
| Checkout request volume | Yes, as a ticket and as an early sign of an outage | A drop in volume catches failures at the edge that error rates miss |
| Approval rate of authorisations per card scheme | Yes, paging only for large drops | Problems at the card-issuing bank or network appear here first |
| Charged GB per table per day | Yes, a ticket to Seema and the owning team | The Debug switch of month 3 would have been caught the next day, not on the bill in month 4 |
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

Azure Monitor also has **dynamic thresholds** on metric alerts, which learn the normal level without any KQL. They are a fast win for platform metrics. The KQL way gives you more control and works on any table.

**What great candidates add:**
- Finding repeating patterns needs enough history: at least a couple of full cycles (two weeks for a weekly pattern). Holidays, sales and Black Friday will look unusual; turn off the alert for known events or accept a ticket.
- Unusual **inputs** (traffic volume, data bytes) are as useful as unusual outputs: they catch silent failures and cost jumps that no SLO measures.

**Red flags:**
- Paging on every anomaly flag.
- Using anomaly detection instead of defining an SLO.
- Running it on three days of data and trusting the seasonality.

**Interviewer follow-up:** *At 3 a.m., anomaly detection says checkout volume is 40% below normal, while error rate and latency are perfect. Real or noise?*

**Answer:** Treat it as possibly real. Errors and latency look perfect, but volume is low. That is exactly what a failure **in front of** the service looks like.
Requests never arrive. The cause could be Front Door, DNS, a certificate on the public address, a broken checkout page script, or a large merchant whose system broke.

Check the edge logs and the synthetic checkout test first. If those are healthy, check for a known event (planned maintenance at a big merchant, a bank holiday in a large market). A drop in volume is one of the few signals that catches "nobody can reach us", so look at it even at 3 a.m.

**Interviewer follow-up:** *Why does the anomaly query sometimes flag the first few hours after midnight every Sunday?*

**Answer:** Probably the pattern was not detected well. If the weekly pattern is not found (too little history, or the seasonality threshold is not met), the model treats the normal Sunday drop as unusual. Compare the detected baseline with a simple chart of the last two Sundays laid on top of each other.

Fixes: more history, a set seasonality value (for 15-minute steps, a week is 672 points), or trend `'none'` if `'linefit'` bends the baseline.

---
## Incident command and operations

### Q35. Explain the incident command roles. How would you have run PulsePay's SEV1 war room?

> **The idea:** An incident goes better when each job has one owner. The person in charge organises and decides, and does not debug.

**Short answer:** These roles come from the **Incident Command System** (ICS) used by emergency services. The main ones are:

- the **incident commander** (IC), who organises, decides and gives out tasks, but does **not** debug;
- the **tech lead** (also called the ops lead), who directs the technical people and is the only route for changes to production;
- the **communications lead**, who owns internal updates and the status page;
- the **scribe**, who writes the timeline;
- for long SEV1s, an **executive liaison**, who protects the room from leaders' questions.

Experts join when the tech lead asks for them. In a small incident, one person can have several roles; in a SEV1, separate them early. Authority comes from the **role**, not from rank: the CTO in the room is not the IC unless someone gives him the role.

**Full answer:**

The comparison: a fire. One officer is in charge and stands back with a radio, not holding a hose. Teams fight the fire. Someone talks to the press. Someone writes down what happened and when. A more senior officer who arrives later does not take a hose either.

"You're the commander, and you see the wrong line in the code yourself," says Kiran. "What do you do?"

"I correct it."

"And who leads the other 21 people now?"

The candidate thinks. "Then I tell Amit which line it is."

Month 6 at PulsePay: a payday SEV1 **card network slowdown**.

- From 17:48, acquirer 1's connection to card scheme B became slow, and checkout technical success fell to 84%.
- Twenty-two people joined one call, and nobody was in charge.
- Pankaj ordered an unrelated rollback that made things worse.
- Divya asked for an estimated fix time every five minutes.
- Vikram, the CTO, joined and questioned engineers directly, which took them away from the problem each time.
- Nobody told Kavya what was broken. So the status page was silent from the 17:52 page until **18:42, 50 minutes**, while merchants sent many support requests.
- Scheme B was finally sent to acquirer 2 at 18:58.

```mermaid
flowchart TB
  IC["Incident commander<br/>Kiran, coordinates and decides"]
  OPS["Tech lead<br/>Amit, directs the responders"]
  COM["Communications lead<br/>Kavya"]
  SCR["Scribe<br/>Anjali, timeline and actions"]
  LIA["Executive liaison<br/>Pankaj, shields the room"]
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

How you would run it with roles:

| Time | What happens |
|---|---|
| Minute 0 | Anjali gets the fast-burn page and acknowledges it |
| Minute 3 | Anjali declares the incident with one command; the IC rotation is paged |
| Minutes 4–6 | Kiran becomes IC, names Amit tech lead, Kavya comms lead and Anjali scribe, and states the goal: get card authorisations working again |
| By minute 10 | Kavya posts the first status update from a template (Q36) |
| Every 30 minutes | Status update and IC check: what we know, what we are trying, what we need, time of the next check |
| Mitigation | Amit proposes sending scheme B to acquirer 2; the IC decides and announces it |
| Close | The harm has ended; the scribe's timeline goes to the postmortem owner; the IC declares it resolved |

**Handling Vikram.** By default, leaders do not join the call. When the CTO arrives, the IC gives a 30-second summary and sends him to the leadership channel, where Kavya posts every 15 minutes in a SEV1.

Pankaj, as **executive liaison**, keeps leaders' questions away from the room. He also takes on actions that need authority, such as calling the acquirer's account team. So senior authority is used where it helps, and the interruptions stop.

> 🔗 **Deep dive:** [Chapter 8 · Calm incident command and on-call](#sre-incident-command) tells the month 6 story and gives the full role cards. The Agentic SDLC track's [deployment, SRE and incident response chapter](#agentic-deploy-sre) uses the same roles for AI systems.

**What great candidates add:**
- **The IC does not use the keyboard** to find the fault. As soon as the IC starts debugging, nobody watches the whole incident: updates stop, people do the same work twice and decisions wait.
- **Clear handovers**: "I'm handing IC to Kiran; the current state is…; Kiran, please confirm." In long incidents, the IC changes every few hours to avoid exhaustion.

**Red flags:**
- "The most senior person runs the incident."
- An IC who is also the main debugger.
- No one assigned to customer communication.

**Interviewer follow-up:** *It's 3 a.m. You are on call, alone, and checkout is failing. Who is the IC?*

**Answer:** You are, until someone takes over. Declare the incident and page the IC rota and the owning team. Meanwhile, do the IC's most important jobs.
Reduce the harm if there is a known safe action (roll back the last release). Post a first status update or ask the comms person to.

When the IC arrives, hand over clearly with a summary, then become the scribe or a responder. Being alone does not remove the roles; one person holds them for a short time.

**Interviewer follow-up:** *Two senior engineers disagree loudly about the fix in the middle of a SEV1. What does the IC do?*

**Answer:** Give it a time limit. Ask each for their idea in one sentence, its risk, and how quickly you would know if it worked. Prefer the option that can be **undone** and is fastest to check.

If both are like that, try one with a clear check time ("we'll know in 5 minutes; if errors don't fall, we roll back and try the other"). The IC decides and says so on the call. Agreement is nice; a decision is required.

---

### Q36. How should a payments company communicate during an outage? What went wrong in month 6?

> **The idea:** People need to know what is happening to them and when they'll hear more. A regular, honest update matters even with no news.

**Short answer:** Communicate fast, honestly, on a schedule, and in the customer's language.

- Post the **first update quickly**, even if you can only say "we're investigating failed card payments". PulsePay's rule: within 10 minutes of declaring a SEV1, then every 30 minutes.
- Say **what customers see**, not internal causes.
- Always give the **time of the next update**, and keep that promise even with no news.
- Use templates approved in advance, so updates do not wait for the legal team.
- Finish with a clear "resolved" and a summary.

In month 6, the status page was silent for **50 minutes** (from the 17:52 page to 18:42). Nobody told Kavya what was broken, three people had to approve the words, and engineers did not want to post before they knew the root cause.

**Full answer:**

The comparison: a delayed train. Passengers forgive a delay much more easily than silence. "We're held at a signal; next update in 10 minutes" calms people. Ten minutes of nothing fills social media with complaints.

Kavya, who leads customer communications and the status page, rebuilt the process after month 6:

```mermaid
sequenceDiagram
  participant IC as Incident commander
  participant CL as Comms lead Kavya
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

A template for the first update (illustrative words):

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
| Always give the **time of the next update** | It stops support requests and people reloading the page again and again |
| Templates approved in advance | Removes the approval delay that caused the silence of month 6 |

**Automation, with care.** PulsePay's burn-rate pages now **write a draft** status page incident in the "investigating" state automatically. The comms lead publishes it after a 30-second check. Publishing fully automatically risks posting about a false alarm. Doing it fully by hand risks another 50 minutes of silence.

**What great candidates add:**
- Payments have extra audiences: account managers of large merchants, the card networks and maybe regulators. The severity matrix should say who calls whom. Reports to regulators have their own time limits and content rules, so the compliance team owns them, not the status page.
- **Internal updates** matter as much as external ones: a short update in the company-wide channel every 30 minutes stops 50 people sending messages to the responders.

**Red flags:**
- "We don't post until we know the root cause."
- Status updates written by the engineer who is debugging.
- "All systems operational" during a partial outage, because only one card scheme is affected.

**Interviewer follow-up:** *It's 3 a.m., 25 minutes into a SEV1, and you still don't know what's wrong. The next update is due. What do you post?*

**Answer:** The truth, with the next time: "We're still investigating failed card payments on one card scheme. Other payment methods are working. Merchants may want to suggest other payment methods to customers for now. Next update by 03:30 UTC." An update with no new facts still tells merchants that you are working on it and helps them act. Silence tells them that you have forgotten them.

**Interviewer follow-up:** *Legal insists on approving every status update. How do you handle it?*

**Answer:** Agree the **templates** with legal in advance, not during the incident. Use approved words for investigating, identified, monitoring and resolved, with blank fields for component, impact and times. Then the comms lead can publish without a review.

Anything outside the templates (a data breach, words for regulators, naming a partner) goes to legal, with a named on-call contact and a target response time. Waiting for approvals was part of the 50 minutes of silence in month 6.

---

### Q37. What is toil, how do you measure it, and how did PulsePay reduce it?

> **The idea:** Toil is work that keeps coming back and leaves nothing lasting behind. You can only reduce it if you measure it first.

**Short answer:** **Toil** is operations work that is **manual, repeated, possible to automate and reactive**. It has **no lasting value** and it **grows in line with** the service. This is the Google SRE book's definition, in general terms.
It is not "work I dislike". A design review is overhead (general work), not toil. A new kind of incident is not toil either.

Google's advice is to keep toil **under about 50%** of an SRE's time. Measure it by tagging time and tickets. Rank it by how often × how long × how risky. Remove the biggest items with automation, self-service, or by fixing the cause.

At PulsePay, the biggest toil was replaying dead letters by hand, restarting stuck workers, renewing certificates by hand and sorting 400 alerts a night.

**Full answer:**

The comparison: toil is throwing water out of a leaking boat. You must do it now, it is the same every time, it never makes the boat better, and a bigger boat means more work. The engineering answer is to fix the hole.

"I clean up the stuck messages every single night," says Anjali. "Isn't that good work?"

"What's better the next morning?" asks the candidate.

"Nothing. There are new ones."

Anjali's on-call week in month 6, before the programme to reduce toil (illustrative split of on-call hours):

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

Of 40 hours, 32 were toil and only 2 were engineering. The test for each task:

| Task | Manual? | Repetitive? | Automatable? | Enduring value? | Grows with scale? | Toil? |
|---|---|---|---|---|---|---|
| Triaging noisy alerts | Yes | Yes | Yes (fix the alerts) | No | Yes | **Yes** |
| Replaying DLQ payouts | Yes | Yes | Yes, with guards | No | Yes | **Yes** |
| Renewing the bank connector certificate | Yes | Yes, yearly | Yes (Key Vault auto-rotation) | No | Yes | **Yes** |
| Designing the SLO policy | Yes | No | No | Yes | No | No |

What PulsePay did, ordered by hours saved:

1. **Alerts.** The burn-rate alert work (Q23 and Q24) removed most of the 14 hours.
2. **Dead-letter replays.** A self-service replay tool for the payments team replaced scripts run by hand. It has rate limits, idempotency checks (safe to run twice) and an audit log.
3. **Stuck workers.** The root cause was that the call to the bank connector had no timeout, which left consumers hanging. Adding a timeout removed the restarts completely, which is better than automating them.
4. **Certificates.** Moved to Key Vault with automatic renewal and an alert 30 days before they expire. This also prevents the 02:40 page from the war story in Tier 1.

> 🔗 **Deep dive:** the Messaging track covers [the retry and dead-letter patterns](#messaging-failures) that safe automatic replay depends on. [Chapter 8](#sre-incident-command) covers on-call health, and [Chapter 9](#sre-postmortems-chaos) covers using postmortem actions to reduce toil.

**What great candidates add:**
- **Fix the cause before you automate the symptom.** Automatic pod restarts would have hidden the missing timeout. Removing the cause removed both the toil and a reliability risk.
- Automation is software: it needs tests, owners, rate limits and an off switch. A bad automatic replay can do more damage in a minute than a person in a week.

**Red flags:**
- Calling all operational work toil.
- Automating a broken process instead of fixing it.
- No measurement, just a feeling.

**Interviewer follow-up:** *It's 3 a.m. The new automatic dead-letter replay is sending the same 200 payouts again and again, and the bank connector is limiting PulsePay's rate. What happened, and what do you do?*

**Answer:** The automation is replaying **poison** messages, which will never succeed. So each replay fails, goes to the dead-letter queue again and is replayed again. Tonight: use the off switch of the automation (if there is none, turn off its trigger), and check that the bank connector recovers.

Tomorrow: improve the replay. It must sort failures by type (replay only temporary ones) and limit the attempts per message. It must limit its own rate and rely on idempotency, so a payout is never sent twice. The Messaging track's [why "just retry" turns into an infinite loop](#messaging-failures/h-why-just-retry-turns-into-an-infinite-loop) is exactly this.

**Interviewer follow-up:** *Divya asks why she should give up feature time to reduce toil. What do you say?*

**Answer:** Show the numbers. Show the on-call hours spent on toil, and the incidents that toil caused or slowed (the expired certificate, the missed page). Show the trend as traffic grows, because toil grows with the business but the number of engineers does not.

Then make a clear offer: one sprint of toil work removes about 20 hours of on-call toil a week. That gives the time back to features and lowers the risk of the incidents that stop her releases under the error budget policy. Reducing toil protects her release speed.

---

### Q38. What makes a good runbook, and how far should you automate it?

> **The idea:** A runbook helps a tired person act safely at night. Automate reading and checking before you automate changes.

**Short answer:** A good runbook (written steps for handling a problem):

- is **linked from the alert**;
- starts with **what the alert means for users**;
- gives **diagnosis steps you can copy and paste** (KQL queries, dashboards);
- lists **safe mitigations** in order, with how to check each one;
- says **when to escalate (ask for more help) and whom**;
- has an **owner and a review date**.

It is tested in GameDays (practice failures), not only written. Automate in stages: first the diagnosis (queries that run and summarise themselves), then the safe, undoable, frequent mitigations, with a person approving anything that changes something.

AI tools for operations such as the **Azure SRE Agent** (generally available since March 2026) can help run diagnostics and suggest steps. Keep a person in control of actions, and check the current docs for what it can do.

**Full answer:**

The comparison: a pilot's checklist for an engine fire. It is short and in the order you need it. It tells you how to check that each step worked. Pilots practise it in a simulator. They do not read it for the first time during the fire.

PulsePay's runbook template, for the fast-burn alert on checkout:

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

**How far to automate.** A useful set of levels:

| Level | Example at PulsePay | Who acts |
|---|---|---|
| 1. Written steps | The text above | Human |
| 2. Linked queries and dashboards | One-click KQL and Grafana links | Human |
| 3. Automated diagnosis | The alert posts the top failing dependency and recent deploys into the incident channel | Machine, read-only |
| 4. One-click mitigation | "Roll back the last `checkout-api` release" button with approval | Human approves, machine acts |
| 5. Automatic mitigation | Automatic canary rollback when the canary's burn rate spikes | Machine, within strict limits |

Level 5 is right only for actions that are **safe, undoable, frequent and well understood**, such as rolling back a canary. Moving a card scheme to another acquirer has business effects, so it stays at level 4.

**AI help, with care.** The Azure SRE Agent became generally available in March 2026 (some Learn pages may still say preview; check the current docs). Used well, it is a level-3 tool: it runs diagnostic queries, links recent changes to the problem and writes a draft summary.

By default, give it a limited, read-only identity, and have a person approve and log every action it suggests.

**What great candidates add:**
- Every runbook step must say **how to check** that it worked, using the SLI, not the pod status. "Restart the pods" without "then check that the burn rate falls" leads to fixes done out of habit that do not work.
- Runbooks go out of date. Give each one an owner and a review date, test them in GameDays ([Chapter 9](#sre-postmortems-chaos)), and update them after every incident that used them. A runbook that names a renamed resource is worse than none.

**Red flags:**
- Runbooks that say "investigate the issue".
- Automated mitigations with no kill switch or audit trail.
- Letting an AI agent change things in production with wide permissions and no approval.

**Interviewer follow-up:** *It's 3 a.m. You follow the runbook, and step 3a says to roll back with a pipeline that was renamed last month. What do you do?*

**Answer:** Use your judgement. The aim is clear (undo the last release), so find the current pipeline or use the history in the deployment tool directly. Say what you did in the incident channel, so the scribe records it.

Do not stop the incident to fix the document. After the incident, update the runbook. Add a check that catches this next time, such as a CI step that tests every link in the runbooks, or a runbook practice every quarter.

**Interviewer follow-up:** *Vikram asks whether the SRE Agent can handle the 3 a.m. pages so Anjali can sleep. What do you say?*

**Answer:** It can take part of the work, not the responsibility. Let it run diagnosis automatically on every page and post a summary. This shortens the time Anjali needs to understand the problem.

For well-understood, low-risk patterns, it could suggest a mitigation for approval with one click. But a person still owns the decision for anything that changes production or affects merchants, at least until it has a good record on PulsePay's own incidents.

The bigger help for Anjali's sleep is work already done: fewer, better alerts and less toil.

---

## Rapid-fire round

"Must I learn all of these by heart?" asks a candidate.

"The reasons, not the lines," says Kiran. "14.4 without its sum is only a lucky number."

| Question | One-line answer |
|---|---|
| Head sampling decides when? | At the root span, before anything is known about errors or latency. |
| Tail sampling needs what to scale? | A load-balancing exporter that sends by trace ID to a second Collector layer. |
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
| Error budget policy needs? | Limits, actions, a way to make exceptions, signatures, a review every quarter. |
| Four serial 99.95% dependencies? | About 99.80%. |
| Log Analytics plans? | Analytics, Basic (30 days interactive, billed per query), Auxiliary / Lake. |
| Table moved to Auxiliary? | Its alerts stop. |
| Plan switches? | Once per table per week. |
| DCR transformation starts from? | The virtual table `source`. |
| Daily cap in production? | No: you cannot see during incidents. |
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
| Runbook must include? | Meaning, diagnosis, safe mitigations with checks, escalation, owner and review date. |
| Azure SRE Agent? | GA March 2026; use it for diagnosis, a person approves actions; check the current docs. |

## Where to go next

- [Tier 1](#sre-interview-tier1): signals, structured logging, metric types, traces, `traceparent`, the OpenTelemetry API, SDK and Collector, SLOs, percentiles, KQL basics and alerting basics.
- [Tier 3](#sre-interview-tier3): multi-region observability, chaos engineering and live outage forensics.
- [The PulsePay story](#sre-story) and [the SRE and KQL cheat sheet](#sre-cheatsheet).
- Chapters: [OpenTelemetry end to end](#sre-otel), [tracing across async boundaries](#sre-async-tracing), [SLIs, SLOs and error budgets](#sre-slos),
  [burn-rate alerting](#sre-burn-rate), [Azure Monitor architecture and cost](#sre-azure-monitor), [KQL for production forensics](#sre-kql),
  [incident command](#sre-incident-command), [postmortems and chaos](#sre-postmortems-chaos).
- Related tracks: [Services: observability](#services-observability), [Messaging: poison messages and DLQs](#messaging-failures), [Messaging: operations](#messaging-operations), [Kubernetes: autoscaling](#k8s-autoscaling), [Azure: composite SLAs](#az-bcdr), [Azure: operations baseline](#az-ops-hybrid), [Design Patterns: resilience](#dp-resilience), [EA: FinOps](#ea-finops), [LLMOps: telemetry](#llmops-telemetry).

## Summary

- Tail sampling keeps the traces you need, but it needs routing by trace ID.
- Carry trace context inside messages, and use links for many causes.
- Never put a value with no limit on a metric label.
- Burn-rate alerts use a long and a short window together.
- Cut data before you store it, and check alerts before you change a table plan.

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
